use std::{
    path::{Path, PathBuf},
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};

use sha1::{Digest, Sha1};
use thiserror::Error;
use uuid::Uuid;

use crate::models::{
    BranchDivergence, BranchSummary, ChangedFile, CommitSummary, FileDiff, GitBinaryStatus,
    InterruptedOperationState, PullRequestLink, RepositoryRecord, StatusSummary, TaskRecord,
    TaskWorkspaceSnapshot, WorktreeSummary,
};

#[derive(Debug, Error)]
pub enum GitWharfError {
    #[error("{0}")]
    Message(String),
    #[error("Git command failed: {0}")]
    Git(String),
    #[error("Filesystem error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Database error: {0}")]
    Database(#[from] rusqlite::Error),
}

pub type AppResult<T> = Result<T, GitWharfError>;

pub fn detect_git_binary_status() -> GitBinaryStatus {
    detect_git_binary_status_with_override(std::env::var("GITWHARF_GIT_BINARY").ok())
}

pub fn detect_git_binary_status_with_override(git_binary_path: Option<String>) -> GitBinaryStatus {
    match run_git_command(None, &["--version"]) {
        Ok(output) => GitBinaryStatus {
            detected: true,
            version: Some(output.stdout.trim().to_string()),
            path: git_binary_path.or_else(find_git_path),
            message: "Git is available.".to_string(),
        },
        Err(error) => GitBinaryStatus {
            detected: false,
            version: None,
            path: git_binary_path,
            message: error.to_string(),
        },
    }
}

pub fn canonicalize_repo_path(input: &str) -> AppResult<PathBuf> {
    let path = PathBuf::from(input);
    if !path.exists() {
        return Err(GitWharfError::Message(format!(
            "Path does not exist: {input}"
        )));
    }

    let canonical = std::fs::canonicalize(&path)?;
    if !canonical.join(".git").exists() && !is_git_worktree(&canonical)? {
        return Err(GitWharfError::Message(format!(
            "Path is not a Git working tree: {}",
            canonical.display()
        )));
    }

    Ok(canonical)
}

pub fn build_repository_record(path: &Path) -> AppResult<RepositoryRecord> {
    let git_dir = run_git_command(Some(path), &["rev-parse", "--absolute-git-dir"])?;
    let branch = run_git_command(Some(path), &["branch", "--show-current"])?;
    let id = derive_repository_id(path);
    let last_scanned_at = unix_timestamp_string();
    let display_name = path
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());

    Ok(RepositoryRecord {
        id,
        display_name,
        path: path.display().to_string(),
        git_dir: git_dir.stdout.trim().to_string(),
        head_branch: empty_to_none(branch.stdout.trim()),
        last_scanned_at,
    })
}

pub fn list_branches(path: &Path) -> AppResult<Vec<BranchSummary>> {
    let output = run_git_command(
        Some(path),
        &[
            "for-each-ref",
            "--format=%(refname:short)|%(HEAD)|%(upstream:short)",
            "refs/heads",
        ],
    )?;

    let branches = output
        .stdout
        .lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| {
            let mut parts = line.split('|');
            let name = parts.next().unwrap_or_default().to_string();
            let head_marker = parts.next().unwrap_or_default();
            let upstream = empty_to_none(parts.next().unwrap_or_default().trim());

            BranchSummary {
                name,
                is_current: head_marker == "*",
                upstream,
            }
        })
        .collect();

    Ok(branches)
}

pub fn list_worktrees(path: &Path) -> AppResult<Vec<WorktreeSummary>> {
    let output = run_git_command(Some(path), &["worktree", "list", "--porcelain"])?;

    let mut worktrees = Vec::new();
    let mut current_path: Option<String> = None;
    let mut current_head = String::new();
    let mut current_branch: Option<String> = None;
    let mut is_locked = false;
    let mut lock_reason: Option<String> = None;

    for line in output.stdout.lines().chain(std::iter::once("")) {
        if let Some(rest) = line.strip_prefix("worktree ") {
            current_path = Some(rest.to_string());
            current_head.clear();
            current_branch = None;
            is_locked = false;
            lock_reason = None;
            continue;
        }

        if let Some(rest) = line.strip_prefix("HEAD ") {
            current_head = rest.to_string();
            continue;
        }

        if let Some(rest) = line.strip_prefix("branch refs/heads/") {
            current_branch = Some(rest.to_string());
            continue;
        }

        if let Some(rest) = line.strip_prefix("locked") {
            is_locked = true;
            let trimmed = rest.trim();
            lock_reason = empty_to_none(trimmed);
            continue;
        }

        if line.is_empty() {
            if let Some(worktree_path) = current_path.take() {
                worktrees.push(WorktreeSummary {
                    is_current: PathBuf::from(&worktree_path) == path,
                    path: worktree_path,
                    branch: current_branch.clone(),
                    head: current_head.clone(),
                    is_locked,
                    lock_reason: lock_reason.clone(),
                });
            }
        }
    }

    Ok(worktrees)
}

pub fn read_status_summary(path: &Path) -> AppResult<StatusSummary> {
    let output = run_git_command(Some(path), &["status", "--porcelain"])?;
    Ok(parse_status_summary(&output.stdout))
}

pub fn read_branch_divergence(
    path: &Path,
    fallback_target: Option<&str>,
) -> AppResult<Option<BranchDivergence>> {
    let current_branch = run_git_command(Some(path), &["branch", "--show-current"])?
        .stdout
        .trim()
        .to_string();
    if current_branch.is_empty() {
        return Ok(None);
    }

    let target_branch = current_branch_upstream(path, &current_branch)?.or_else(|| {
        fallback_target
            .map(str::trim)
            .filter(|target| !target.is_empty() && *target != current_branch)
            .map(str::to_string)
    });

    let Some(target_branch) = target_branch else {
        return Ok(None);
    };

    let output = run_git_command(
        Some(path),
        &[
            "rev-list",
            "--left-right",
            "--count",
            &format!("{current_branch}...{target_branch}"),
        ],
    )?;
    let Some((ahead, behind)) = parse_divergence_counts(&output.stdout) else {
        return Ok(None);
    };

    Ok(Some(BranchDivergence {
        current_branch,
        target_branch,
        ahead,
        behind,
    }))
}

pub fn read_interrupted_operation(path: &Path) -> AppResult<Option<InterruptedOperationState>> {
    let git_dir_output = run_git_command(Some(path), &["rev-parse", "--git-dir"])?;
    let git_dir = resolve_git_dir(path, git_dir_output.stdout.trim());

    let kind = if git_dir.join("MERGE_HEAD").exists() {
        Some("merge")
    } else if git_dir.join("rebase-merge").exists() || git_dir.join("rebase-apply").exists() {
        Some("rebase")
    } else if git_dir.join("CHERRY_PICK_HEAD").exists() {
        Some("cherry-pick")
    } else if git_dir.join("REVERT_HEAD").exists() {
        Some("revert")
    } else {
        None
    };

    let Some(kind) = kind else {
        return Ok(None);
    };

    let conflicted_files = list_changed_files(path)?
        .into_iter()
        .filter(|change| change.is_conflicted)
        .map(|change| change.path)
        .collect();

    Ok(Some(InterruptedOperationState {
        kind: kind.to_string(),
        conflicted_files,
    }))
}

pub fn list_remotes(path: &Path) -> AppResult<Vec<String>> {
    let output = run_git_command(Some(path), &["remote"])?;
    Ok(output
        .stdout
        .lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| line.trim().to_string())
        .collect())
}

pub fn list_recent_commits(path: &Path, limit: usize) -> AppResult<Vec<CommitSummary>> {
    let limit = limit.max(1).to_string();
    let output = run_git_command(
        Some(path),
        &[
            "log",
            "--date=short",
            "--decorate=short",
            "--pretty=format:%H|%h|%an|%ad|%D|%s",
            "-n",
            &limit,
        ],
    )?;

    Ok(output
        .stdout
        .lines()
        .filter_map(parse_commit_summary_line)
        .collect())
}

pub fn create_task_worktree(
    repository: &RepositoryRecord,
    title: &str,
    base_branch: Option<&str>,
    requested_branch_name: Option<&str>,
) -> AppResult<TaskRecord> {
    let repository_path = PathBuf::from(&repository.path);
    let base_branch = base_branch
        .and_then(|value| empty_to_none(value))
        .or_else(|| repository.head_branch.clone())
        .ok_or_else(|| {
            GitWharfError::Message("A base branch is required to create a task.".to_string())
        })?;

    let branch_name = requested_branch_name
        .and_then(|value| empty_to_none(value))
        .unwrap_or_else(|| build_branch_name(title));

    if branch_exists(&repository_path, &branch_name)? {
        return Err(GitWharfError::Message(format!(
            "Branch already exists: {branch_name}"
        )));
    }

    let worktree_path =
        build_worktree_path(&repository_path, &repository.display_name, &branch_name);
    if worktree_path.exists() {
        return Err(GitWharfError::Message(format!(
            "Worktree path already exists: {}",
            worktree_path.display()
        )));
    }

    if let Some(parent) = worktree_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    run_git_command(
        Some(&repository_path),
        &[
            "worktree",
            "add",
            "-b",
            &branch_name,
            worktree_path
                .to_str()
                .ok_or_else(|| GitWharfError::Message("Invalid worktree path".to_string()))?,
            &base_branch,
        ],
    )?;

    Ok(TaskRecord {
        id: format!("task-{}", Uuid::new_v4().simple()),
        repository_id: repository.id.clone(),
        title: title.trim().to_string(),
        branch_name,
        worktree_path: worktree_path.display().to_string(),
        status: "active".to_string(),
        created_at: unix_timestamp_string(),
    })
}

pub fn build_task_record_from_worktree(
    repository: &RepositoryRecord,
    worktree: &WorktreeSummary,
) -> AppResult<TaskRecord> {
    let branch_name = worktree.branch.clone().ok_or_else(|| {
        GitWharfError::Message("Only branch-backed worktrees can be linked as tasks.".to_string())
    })?;

    Ok(TaskRecord {
        id: format!("task-{}", Uuid::new_v4().simple()),
        repository_id: repository.id.clone(),
        title: humanize_branch_name(&branch_name),
        branch_name,
        worktree_path: worktree.path.clone(),
        status: "active".to_string(),
        created_at: unix_timestamp_string(),
    })
}

pub fn create_branch(
    repository: &RepositoryRecord,
    branch_name: &str,
    base_ref: Option<&str>,
    checkout: bool,
) -> AppResult<()> {
    let repository_path = Path::new(&repository.path);
    let branch_name = branch_name.trim();
    if branch_name.is_empty() {
        return Err(GitWharfError::Message(
            "Branch name is required.".to_string(),
        ));
    }

    if branch_exists(repository_path, branch_name)? {
        return Err(GitWharfError::Message(format!(
            "Branch already exists: {branch_name}"
        )));
    }

    let base_ref = base_ref
        .and_then(empty_to_none)
        .or_else(|| repository.head_branch.clone())
        .ok_or_else(|| {
            GitWharfError::Message("A base ref is required to create a branch.".to_string())
        })?;

    if checkout {
        let status = read_status_summary(repository_path)?;
        if !status.is_clean {
            return Err(GitWharfError::Message(
                "Cannot switch the current repo worktree while it has local changes.".to_string(),
            ));
        }

        run_git_command(
            Some(repository_path),
            &["switch", "-c", branch_name, &base_ref],
        )?;
    } else {
        run_git_command(Some(repository_path), &["branch", branch_name, &base_ref])?;
    }

    Ok(())
}

pub fn switch_branch(repository: &RepositoryRecord, branch_name: &str) -> AppResult<()> {
    let repository_path = Path::new(&repository.path);
    let branch_name = branch_name.trim();
    if branch_name.is_empty() {
        return Err(GitWharfError::Message(
            "Branch name is required.".to_string(),
        ));
    }

    if !branch_exists(repository_path, branch_name)? {
        return Err(GitWharfError::Message(format!(
            "Unknown branch: {branch_name}"
        )));
    }

    let status = read_status_summary(repository_path)?;
    if !status.is_clean {
        return Err(GitWharfError::Message(
            "Cannot switch the current repo worktree while it has local changes.".to_string(),
        ));
    }

    run_git_command(Some(repository_path), &["switch", branch_name])?;

    Ok(())
}

pub fn get_task_workspace_snapshot(task: &TaskRecord) -> AppResult<TaskWorkspaceSnapshot> {
    let worktree_path = PathBuf::from(&task.worktree_path);
    let default_base_branch = detect_default_base_branch(&worktree_path)?;

    Ok(TaskWorkspaceSnapshot {
        task: task.clone(),
        status: read_status_summary(&worktree_path)?,
        changes: list_changed_files(&worktree_path)?,
        branch_divergence: read_branch_divergence(&worktree_path, default_base_branch.as_deref())?,
        operation_state: read_interrupted_operation(&worktree_path)?,
        recent_commits: list_recent_commits(&worktree_path, 8)?,
    })
}

pub fn get_task_file_diff(task: &TaskRecord, file_path: &str) -> AppResult<FileDiff> {
    let worktree_path = Path::new(&task.worktree_path);
    let file_path = file_path.trim();
    if file_path.is_empty() {
        return Err(GitWharfError::Message(
            "A file path is required.".to_string(),
        ));
    }

    let staged_patch =
        run_git_command(Some(worktree_path), &["diff", "--cached", "--", file_path])?.stdout;

    let unstaged_patch = run_git_command(Some(worktree_path), &["diff", "--", file_path])?.stdout;

    Ok(FileDiff {
        path: file_path.to_string(),
        staged_patch,
        unstaged_patch,
    })
}

pub fn stage_paths_for_task(task: &TaskRecord, paths: &[String]) -> AppResult<()> {
    run_git_paths_command(Path::new(&task.worktree_path), &["add", "--"], paths)
}

pub fn unstage_paths_for_task(task: &TaskRecord, paths: &[String]) -> AppResult<()> {
    run_git_paths_command(
        Path::new(&task.worktree_path),
        &["restore", "--staged", "--"],
        paths,
    )
}

pub fn discard_paths_for_task(task: &TaskRecord, paths: &[String]) -> AppResult<()> {
    if paths.is_empty() {
        return Err(GitWharfError::Message(
            "At least one path is required.".to_string(),
        ));
    }

    let worktree_path = Path::new(&task.worktree_path);

    for path in paths {
        if is_tracked_path(worktree_path, path)? {
            run_git_paths_command(
                worktree_path,
                &["restore", "--worktree", "--source=HEAD", "--"],
                &[path.clone()],
            )?;
        } else {
            run_git_paths_command(worktree_path, &["clean", "-f", "--"], &[path.clone()])?;
        }
    }

    Ok(())
}

pub fn commit_task(task: &TaskRecord, message: &str) -> AppResult<()> {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return Err(GitWharfError::Message(
            "Commit message is required.".to_string(),
        ));
    }

    run_git_command(
        Some(Path::new(&task.worktree_path)),
        &["commit", "-m", trimmed],
    )?;

    Ok(())
}

pub fn fetch_repository(repository: &RepositoryRecord) -> AppResult<()> {
    run_git_command(
        Some(Path::new(&repository.path)),
        &["fetch", "--all", "--prune"],
    )?;

    Ok(())
}

pub fn pull_task(task: &TaskRecord) -> AppResult<()> {
    run_git_command(Some(Path::new(&task.worktree_path)), &["pull", "--ff-only"])?;

    Ok(())
}

pub fn push_task(task: &TaskRecord) -> AppResult<()> {
    let worktree_path = Path::new(&task.worktree_path);
    let has_upstream = branch_has_upstream(worktree_path, &task.branch_name)?;

    if has_upstream {
        run_git_command(Some(worktree_path), &["push"])?;
    } else {
        run_git_command(
            Some(worktree_path),
            &["push", "-u", "origin", &task.branch_name],
        )?;
    }

    Ok(())
}

pub fn build_pull_request_link(task: &TaskRecord) -> AppResult<PullRequestLink> {
    let worktree_path = Path::new(&task.worktree_path);
    let remote = inspect_github_remote(worktree_path)?.ok_or_else(|| {
        GitWharfError::Message(
            "Only GitHub remotes are supported for PR links right now.".to_string(),
        )
    })?;

    let base_branch =
        detect_default_base_branch(worktree_path)?.unwrap_or_else(|| "main".to_string());

    Ok(PullRequestLink {
        provider: "github".to_string(),
        compare_url: format!(
            "https://github.com/{}/compare/{base_branch}...{}?expand=1",
            remote.repo_slug, task.branch_name
        ),
        branch_name: task.branch_name.clone(),
        base_branch,
    })
}

pub fn inspect_github_remote(path: &Path) -> AppResult<Option<GitHubRemoteInfo>> {
    let origin_url = match run_git_command(Some(path), &["remote", "get-url", "origin"]) {
        Ok(output) => output.stdout.trim().to_string(),
        Err(GitWharfError::Git(_)) => return Ok(None),
        Err(error) => return Err(error),
    };

    let repo_slug = match parse_github_repo(&origin_url) {
        Some(repo_slug) => repo_slug,
        None => return Ok(None),
    };
    let owner = repo_slug.split('/').next().unwrap_or_default().to_string();

    Ok(Some(GitHubRemoteInfo {
        origin_url,
        repo_slug,
        owner,
    }))
}

fn run_git_command(path: Option<&Path>, args: &[&str]) -> AppResult<GitCommandOutput> {
    let mut command = Command::new(resolve_git_binary());
    command.args(args);

    if let Some(path) = path {
        command.current_dir(path);
    }

    let output = command.output()?;
    if !output.status.success() {
        return Err(GitWharfError::Git(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ));
    }

    Ok(GitCommandOutput {
        stdout: String::from_utf8_lossy(&output.stdout).to_string(),
    })
}

fn run_git_paths_command(path: &Path, prefix_args: &[&str], paths: &[String]) -> AppResult<()> {
    if paths.is_empty() {
        return Err(GitWharfError::Message(
            "At least one path is required.".to_string(),
        ));
    }

    let mut command = Command::new(resolve_git_binary());
    command.args(prefix_args);
    command.args(paths);
    command.current_dir(path);

    let output = command.output()?;
    if !output.status.success() {
        return Err(GitWharfError::Git(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ));
    }

    Ok(())
}

fn list_changed_files(path: &Path) -> AppResult<Vec<ChangedFile>> {
    let output = run_git_command(Some(path), &["status", "--porcelain"])?;
    Ok(parse_changed_files(&output.stdout))
}

fn parse_status_summary(output: &str) -> StatusSummary {
    let mut staged = 0;
    let mut unstaged = 0;
    let mut untracked = 0;
    let mut conflicted = 0;

    for line in output.lines() {
        if line.len() < 2 {
            continue;
        }

        let index = line.chars().nth(0).unwrap_or(' ');
        let worktree = line.chars().nth(1).unwrap_or(' ');

        if index == '?' && worktree == '?' {
            untracked += 1;
            continue;
        }

        if matches!((index, worktree), ('U', _) | (_, 'U')) || (index == 'A' && worktree == 'A') {
            conflicted += 1;
        }

        if index != ' ' {
            staged += 1;
        }

        if worktree != ' ' {
            unstaged += 1;
        }
    }

    StatusSummary {
        staged,
        unstaged,
        untracked,
        conflicted,
        is_clean: staged == 0 && unstaged == 0 && untracked == 0 && conflicted == 0,
    }
}

fn parse_changed_files(output: &str) -> Vec<ChangedFile> {
    let mut changes = Vec::new();

    for line in output.lines() {
        if line.len() < 4 {
            continue;
        }

        let staged_code = line.chars().nth(0).unwrap_or(' ').to_string();
        let unstaged_code = line.chars().nth(1).unwrap_or(' ').to_string();
        let file_path = line[3..].trim().to_string();
        let is_untracked = staged_code == "?" && unstaged_code == "?";
        let is_conflicted = matches!(
            (staged_code.as_str(), unstaged_code.as_str()),
            ("U", _) | (_, "U") | ("A", "A")
        );

        changes.push(ChangedFile {
            path: file_path,
            staged_code,
            unstaged_code,
            is_untracked,
            is_conflicted,
        });
    }

    changes
}

fn parse_divergence_counts(output: &str) -> Option<(u32, u32)> {
    let mut parts = output.split_whitespace();
    let ahead = parts.next()?.parse().ok()?;
    let behind = parts.next()?.parse().ok()?;
    Some((ahead, behind))
}

fn parse_commit_summary_line(line: &str) -> Option<CommitSummary> {
    let mut parts = line.splitn(6, '|');
    let id = parts.next()?.to_string();
    let short_id = parts.next()?.to_string();
    let author_name = parts.next()?.to_string();
    let authored_date = parts.next()?.to_string();
    let decorations = parts.next().unwrap_or_default();
    let (refs, is_head) = parse_commit_refs(decorations);
    let summary = parts.next()?.to_string();

    Some(CommitSummary {
        id,
        short_id,
        author_name,
        authored_date,
        refs,
        is_head,
        summary,
    })
}

fn parse_commit_refs(value: &str) -> (Vec<String>, bool) {
    let mut refs = Vec::new();
    let mut is_head = false;

    for token in value
        .split(',')
        .map(str::trim)
        .filter(|token| !token.is_empty())
    {
        if let Some(branch_name) = token.strip_prefix("HEAD -> ") {
            is_head = true;
            refs.push(branch_name.to_string());
            continue;
        }

        if let Some(tag_name) = token.strip_prefix("tag: ") {
            refs.push(tag_name.to_string());
            continue;
        }

        refs.push(token.to_string());
    }

    (refs, is_head)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{fs, process::Command};

    #[test]
    fn slugify_normalizes_titles() {
        assert_eq!(slugify("Implement Task Board!"), "implement-task-board");
        assert_eq!(
            slugify("  fix___branch   switching "),
            "fix-branch-switching"
        );
        assert_eq!(slugify(""), "");
    }

    #[test]
    fn build_branch_name_uses_task_prefix() {
        assert_eq!(
            build_branch_name("Implement Task Board"),
            "task/implement-task-board"
        );
    }

    #[test]
    fn build_worktree_path_uses_hidden_gitwharf_root() {
        let path = build_worktree_path(
            Path::new("/Users/test/code/GitWharf"),
            "GitWharf",
            "task/implement-task-board",
        );

        assert_eq!(
            path,
            PathBuf::from(
                "/Users/test/code/.gitwharf-worktrees/gitwharf/task-implement-task-board"
            )
        );
    }

    #[test]
    fn parse_status_summary_counts_git_states() {
        let status =
            parse_status_summary("M  staged.txt\n M modified.txt\n?? new.txt\nUU conflict.txt\n");

        assert_eq!(status.staged, 2);
        assert_eq!(status.unstaged, 2);
        assert_eq!(status.untracked, 1);
        assert_eq!(status.conflicted, 1);
        assert!(!status.is_clean);
    }

    #[test]
    fn parse_changed_files_extracts_codes_and_flags() {
        let changes =
            parse_changed_files("M  staged.txt\n M modified.txt\n?? new.txt\nUU conflict.txt\n");

        assert_eq!(changes.len(), 4);
        assert_eq!(changes[0].path, "staged.txt");
        assert_eq!(changes[0].staged_code, "M");
        assert_eq!(changes[1].unstaged_code, "M");
        assert!(changes[2].is_untracked);
        assert!(changes[3].is_conflicted);
    }

    #[test]
    fn parse_divergence_counts_reads_ahead_and_behind() {
        assert_eq!(parse_divergence_counts("3\t1\n"), Some((3, 1)));
        assert_eq!(parse_divergence_counts(""), None);
    }

    #[test]
    fn parse_commit_summary_line_extracts_refs_and_head_state() {
        let commit = parse_commit_summary_line(
            "abc123|abc123|Magonis|2026-08-19|HEAD -> main, origin/main, tag: v0.1.0|Refine history panel",
        )
        .expect("commit should parse");

        assert_eq!(commit.short_id, "abc123");
        assert_eq!(commit.summary, "Refine history panel");
        assert!(commit.is_head);
        assert_eq!(commit.refs, vec!["main", "origin/main", "v0.1.0"]);
    }

    #[test]
    fn create_branch_and_switch_branch_work_on_real_repo() {
        let repo_dir = make_temp_dir("branch-switch");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("README.md"), "hello\n");
        git(&repo_dir, &["add", "README.md"]);
        git(&repo_dir, &["commit", "-m", "initial"]);

        let repository = build_repository_record(&repo_dir).expect("repo record should build");

        create_branch(&repository, "feature/test-branch", Some("main"), false)
            .expect("branch should be created");

        let branches = list_branches(&repo_dir).expect("branches should list");
        assert!(
            branches
                .iter()
                .any(|branch| branch.name == "feature/test-branch")
        );
        assert!(
            branches
                .iter()
                .any(|branch| branch.name == "main" && branch.is_current)
        );

        switch_branch(&repository, "feature/test-branch").expect("branch should switch");

        let refreshed = build_repository_record(&repo_dir).expect("repo should refresh");
        assert_eq!(
            refreshed.head_branch.as_deref(),
            Some("feature/test-branch")
        );

        fs::remove_dir_all(repo_dir).ok();
    }

    #[test]
    fn create_task_worktree_and_commit_flow_work_on_real_repo() {
        let repo_dir = make_temp_dir("task-worktree");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("README.md"), "hello\n");
        git(&repo_dir, &["add", "README.md"]);
        git(&repo_dir, &["commit", "-m", "initial"]);

        let repository = build_repository_record(&repo_dir).expect("repo record should build");
        let task = create_task_worktree(&repository, "Implement Task Flow", Some("main"), None)
            .expect("task worktree should create");

        let task_path = PathBuf::from(&task.worktree_path);
        assert!(task_path.exists());
        assert_eq!(task.branch_name, "task/implement-task-flow");

        write_file(&task_path.join("feature.txt"), "new feature\n");
        let status = read_status_summary(&task_path).expect("status should read");
        assert_eq!(status.untracked, 1);

        stage_paths_for_task(&task, &[String::from("feature.txt")]).expect("stage should work");
        let staged_status = read_status_summary(&task_path).expect("status should read");
        assert_eq!(staged_status.staged, 1);

        commit_task(&task, "Add feature file").expect("commit should work");
        let clean_status = read_status_summary(&task_path).expect("status should read");
        assert!(clean_status.is_clean);

        let head = git_output(&task_path, &["rev-parse", "--abbrev-ref", "HEAD"]);
        assert_eq!(head.trim(), "task/implement-task-flow");

        fs::remove_dir_all(repo_dir.parent().unwrap()).ok();
    }

    #[test]
    fn discard_paths_for_task_restores_tracked_and_untracked_files() {
        let repo_dir = make_temp_dir("discard-paths");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("tracked.txt"), "before\n");
        git(&repo_dir, &["add", "tracked.txt"]);
        git(&repo_dir, &["commit", "-m", "initial"]);

        let repository = build_repository_record(&repo_dir).expect("repo record should build");
        let task = create_task_worktree(&repository, "Discard Flow", Some("main"), None)
            .expect("task worktree should create");
        let task_path = PathBuf::from(&task.worktree_path);

        write_file(&task_path.join("tracked.txt"), "after\n");
        write_file(&task_path.join("scratch.txt"), "temp\n");

        discard_paths_for_task(
            &task,
            &[String::from("tracked.txt"), String::from("scratch.txt")],
        )
        .expect("discard should work");

        assert_eq!(
            fs::read_to_string(task_path.join("tracked.txt")).unwrap(),
            "before\n"
        );
        assert!(!task_path.join("scratch.txt").exists());

        fs::remove_dir_all(repo_dir.parent().unwrap()).ok();
    }

    #[test]
    fn get_task_file_diff_returns_staged_and_unstaged_patches() {
        let repo_dir = make_temp_dir("file-diff");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("tracked.txt"), "before\n");
        git(&repo_dir, &["add", "tracked.txt"]);
        git(&repo_dir, &["commit", "-m", "initial"]);

        let repository = build_repository_record(&repo_dir).expect("repo record should build");
        let task = create_task_worktree(&repository, "Diff Flow", Some("main"), None)
            .expect("task worktree should create");
        let task_path = PathBuf::from(&task.worktree_path);

        write_file(&task_path.join("tracked.txt"), "after-one\n");
        stage_paths_for_task(&task, &[String::from("tracked.txt")]).expect("stage should work");
        write_file(&task_path.join("tracked.txt"), "after-two\n");

        let diff = get_task_file_diff(&task, "tracked.txt").expect("diff should load");

        assert!(diff.staged_patch.contains("-before"));
        assert!(diff.staged_patch.contains("+after-one"));
        assert!(diff.unstaged_patch.contains("-after-one"));
        assert!(diff.unstaged_patch.contains("+after-two"));

        fs::remove_dir_all(repo_dir.parent().unwrap()).ok();
    }

    #[test]
    fn read_branch_divergence_reports_counts_against_fallback_target() {
        let repo_dir = make_temp_dir("branch-divergence");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("README.md"), "hello\n");
        git(&repo_dir, &["add", "README.md"]);
        git(&repo_dir, &["commit", "-m", "initial"]);
        git(&repo_dir, &["switch", "-c", "feature/divergence"]);
        write_file(&repo_dir.join("feature.txt"), "feature\n");
        git(&repo_dir, &["add", "feature.txt"]);
        git(&repo_dir, &["commit", "-m", "feature"]);

        let divergence = read_branch_divergence(&repo_dir, Some("main"))
            .expect("divergence should read")
            .expect("divergence should exist");

        assert_eq!(divergence.current_branch, "feature/divergence");
        assert_eq!(divergence.target_branch, "main");
        assert_eq!(divergence.ahead, 1);
        assert_eq!(divergence.behind, 0);

        fs::remove_dir_all(repo_dir).ok();
    }

    #[test]
    fn read_interrupted_operation_detects_merge_conflicts() {
        let repo_dir = make_temp_dir("merge-conflict");
        init_git_repo(&repo_dir);
        write_file(&repo_dir.join("shared.txt"), "base\n");
        git(&repo_dir, &["add", "shared.txt"]);
        git(&repo_dir, &["commit", "-m", "initial"]);

        git(&repo_dir, &["switch", "-c", "feature/conflict"]);
        write_file(&repo_dir.join("shared.txt"), "feature\n");
        git(&repo_dir, &["commit", "-am", "feature change"]);

        git(&repo_dir, &["switch", "main"]);
        write_file(&repo_dir.join("shared.txt"), "main\n");
        git(&repo_dir, &["commit", "-am", "main change"]);

        let output = Command::new("git")
            .args(["merge", "feature/conflict"])
            .current_dir(&repo_dir)
            .output()
            .expect("merge should run");
        assert!(!output.status.success());

        let operation = read_interrupted_operation(&repo_dir)
            .expect("operation should read")
            .expect("operation should exist");

        assert_eq!(operation.kind, "merge");
        assert_eq!(operation.conflicted_files, vec!["shared.txt".to_string()]);

        fs::remove_dir_all(repo_dir).ok();
    }

    #[test]
    fn parse_github_repo_handles_common_remote_formats() {
        assert_eq!(
            parse_github_repo("git@github.com:Magonis77/GitWharf.git").as_deref(),
            Some("Magonis77/GitWharf")
        );
        assert_eq!(
            parse_github_repo("https://github.com/Magonis77/GitWharf.git").as_deref(),
            Some("Magonis77/GitWharf")
        );
        assert_eq!(
            parse_github_repo("ssh://git@github.com/Magonis77/GitWharf.git").as_deref(),
            Some("Magonis77/GitWharf")
        );
        assert_eq!(parse_github_repo("git@gitlab.com:foo/bar.git"), None);
    }

    #[test]
    fn inspect_github_remote_reads_origin_owner_and_slug() {
        let repository_path = make_temp_dir("inspect-remote");
        init_git_repo(&repository_path);
        git(
            &repository_path,
            &[
                "remote",
                "add",
                "origin",
                "git@github.com:Magonis77/GitWharf.git",
            ],
        );

        let remote = inspect_github_remote(&repository_path)
            .expect("remote inspection should succeed")
            .expect("github remote should be detected");

        assert_eq!(remote.owner, "Magonis77");
        assert_eq!(remote.repo_slug, "Magonis77/GitWharf");
        assert_eq!(remote.origin_url, "git@github.com:Magonis77/GitWharf.git");

        fs::remove_dir_all(repository_path.parent().unwrap()).ok();
    }

    fn make_temp_dir(label: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("gitwharf-{label}-{}", Uuid::new_v4()));
        let repo = root.join("repo");
        fs::create_dir_all(&repo).expect("temp dir should create");
        repo
    }

    fn init_git_repo(path: &Path) {
        git(path, &["init", "-b", "main"]);
        git(path, &["config", "user.name", "GitWharf Tests"]);
        git(path, &["config", "user.email", "tests@gitwharf.local"]);
    }

    fn write_file(path: &Path, contents: &str) {
        fs::write(path, contents).expect("file should write");
    }

    fn git(path: &Path, args: &[&str]) {
        let output = Command::new("git")
            .args(args)
            .current_dir(path)
            .output()
            .expect("git command should run");

        assert!(
            output.status.success(),
            "git {:?} failed: {}",
            args,
            String::from_utf8_lossy(&output.stderr)
        );
    }

    fn git_output(path: &Path, args: &[&str]) -> String {
        let output = Command::new("git")
            .args(args)
            .current_dir(path)
            .output()
            .expect("git command should run");

        assert!(
            output.status.success(),
            "git {:?} failed: {}",
            args,
            String::from_utf8_lossy(&output.stderr)
        );

        String::from_utf8_lossy(&output.stdout).to_string()
    }
}

fn branch_exists(path: &Path, branch_name: &str) -> AppResult<bool> {
    let output = Command::new(resolve_git_binary())
        .args([
            "show-ref",
            "--verify",
            "--quiet",
            &format!("refs/heads/{branch_name}"),
        ])
        .current_dir(path)
        .output()?;

    Ok(output.status.success())
}

fn branch_has_upstream(path: &Path, branch_name: &str) -> AppResult<bool> {
    let output = Command::new(resolve_git_binary())
        .args([
            "rev-parse",
            "--abbrev-ref",
            &format!("{branch_name}@{{upstream}}"),
        ])
        .current_dir(path)
        .output()?;

    Ok(output.status.success())
}

fn current_branch_upstream(path: &Path, branch_name: &str) -> AppResult<Option<String>> {
    let output = Command::new(resolve_git_binary())
        .args([
            "rev-parse",
            "--abbrev-ref",
            &format!("{branch_name}@{{upstream}}"),
        ])
        .current_dir(path)
        .output()?;

    if !output.status.success() {
        return Ok(None);
    }

    Ok(empty_to_none(String::from_utf8_lossy(&output.stdout).trim()))
}

fn detect_default_base_branch(path: &Path) -> AppResult<Option<String>> {
    match run_git_command(Some(path), &["symbolic-ref", "refs/remotes/origin/HEAD"]) {
        Ok(output) => Ok(output
            .stdout
            .trim()
            .strip_prefix("refs/remotes/origin/")
            .map(str::to_string)),
        Err(_) => Ok(None),
    }
}

fn resolve_git_dir(path: &Path, git_dir_output: &str) -> PathBuf {
    let git_dir = PathBuf::from(git_dir_output);
    if git_dir.is_absolute() {
        git_dir
    } else {
        path.join(git_dir)
    }
}

fn parse_github_repo(remote: &str) -> Option<String> {
    let trimmed = remote.trim().trim_end_matches(".git");
    trimmed
        .strip_prefix("git@github.com:")
        .or_else(|| trimmed.strip_prefix("https://github.com/"))
        .or_else(|| trimmed.strip_prefix("ssh://git@github.com/"))
        .map(str::to_string)
}

fn is_tracked_path(path: &Path, file_path: &str) -> AppResult<bool> {
    let output = Command::new(resolve_git_binary())
        .args(["ls-files", "--error-unmatch", "--", file_path])
        .current_dir(path)
        .output()?;

    Ok(output.status.success())
}

fn is_git_worktree(path: &Path) -> AppResult<bool> {
    let output = Command::new(resolve_git_binary())
        .args(["rev-parse", "--is-inside-work-tree"])
        .current_dir(path)
        .output()?;

    Ok(output.status.success())
}

fn find_git_path() -> Option<String> {
    let binary = resolve_git_binary();
    let output = Command::new("which").arg(binary).output().ok()?;
    if !output.status.success() {
        return None;
    }

    Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn resolve_git_binary() -> String {
    std::env::var("GITWHARF_GIT_BINARY").unwrap_or_else(|_| "git".to_string())
}

fn derive_repository_id(path: &Path) -> String {
    let mut hasher = Sha1::new();
    hasher.update(path.display().to_string().as_bytes());
    let digest = format!("{:x}", hasher.finalize());
    format!("repo-{}-{}", &digest[..10], Uuid::new_v4().simple())
}

fn build_worktree_path(repository_path: &Path, display_name: &str, branch_name: &str) -> PathBuf {
    let parent = repository_path
        .parent()
        .map(PathBuf::from)
        .unwrap_or_else(|| repository_path.to_path_buf());
    let repo_slug = slugify(display_name);
    let branch_slug = slugify(branch_name);

    parent
        .join(".gitwharf-worktrees")
        .join(repo_slug)
        .join(branch_slug)
}

fn build_branch_name(title: &str) -> String {
    let slug = slugify(title);
    if slug.is_empty() {
        format!("task-{}", &Uuid::new_v4().simple().to_string()[..8])
    } else {
        format!("task/{slug}")
    }
}

fn slugify(value: &str) -> String {
    let mut slug = String::new();
    let mut last_was_dash = false;

    for character in value.chars().flat_map(|character| character.to_lowercase()) {
        if character.is_ascii_alphanumeric() {
            slug.push(character);
            last_was_dash = false;
        } else if !last_was_dash {
            slug.push('-');
            last_was_dash = true;
        }
    }

    slug.trim_matches('-').to_string()
}

fn humanize_branch_name(branch_name: &str) -> String {
    branch_name
        .split('/')
        .next_back()
        .unwrap_or(branch_name)
        .split('-')
        .filter(|part| !part.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn unix_timestamp_string() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

fn empty_to_none(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

struct GitCommandOutput {
    stdout: String,
}

#[derive(Debug, Clone)]
pub struct GitHubRemoteInfo {
    pub origin_url: String,
    pub repo_slug: String,
    pub owner: String,
}
