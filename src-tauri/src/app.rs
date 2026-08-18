use tauri::State;

use crate::{
    AppState,
    git::{
        AppResult, GitWharfError, build_pull_request_link, build_repository_record,
        build_task_record_from_worktree, canonicalize_repo_path, commit_task, create_branch,
        create_task_worktree, detect_git_binary_status, discard_paths_for_task, fetch_repository,
        get_task_file_diff as build_task_file_diff,
        get_task_workspace_snapshot as build_task_workspace_snapshot, inspect_github_remote,
        list_branches, list_recent_commits, list_remotes, list_worktrees, pull_task, push_task,
        read_branch_divergence, read_interrupted_operation, read_status_summary,
        stage_paths_for_task, switch_branch, unstage_paths_for_task,
    },
    github::remove_account,
    github::{
        get_github_auth_state as load_github_auth_state, poll_device_flow, set_active_account,
        set_github_client_id, start_device_flow,
    },
    models::{
        AppSettings, CommitTaskInput, CreateBranchInput, CreateTaskInput, FileDiff,
        GitBinaryStatus, GitHubAuthState, GitHubDeviceFlowPollInput,
        GitHubDeviceFlowPollResult, GitHubDeviceFlowStart, LinkExistingWorktreeInput,
        PullRequestLink, RemoveGitHubAccountInput, RepositoryGitHubContext, RepositoryRecord,
        RepositorySnapshot, SetActiveGitHubAccountInput, SetGitHubClientIdInput,
        SetRepositoryGitHubAccountInput, StagePathsInput, SwitchBranchInput, TaskFileDiffInput,
        TaskRecord, TaskWorkspaceSnapshot, UpdateAppSettingsInput, UpdateTaskStatusInput,
    },
    system::{open_path, open_path_in_editor, open_url},
};

#[tauri::command]
pub fn detect_git_binary() -> GitBinaryStatus {
    detect_git_binary_status()
}

#[tauri::command]
pub fn list_repositories(state: State<'_, AppState>) -> Result<Vec<RepositoryRecord>, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    database
        .list_repositories()
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn register_repository(
    path: String,
    state: State<'_, AppState>,
) -> Result<RepositoryRecord, String> {
    register_repository_impl(&path, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_repository_snapshot(
    repository_id: String,
    state: State<'_, AppState>,
) -> Result<RepositorySnapshot, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let repository = database
        .get_repository(&repository_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| {
            GitWharfError::Message(format!("Unknown repository id: {repository_id}")).to_string()
        })?;

    let path = std::path::PathBuf::from(&repository.path);
    let github_context = build_repository_github_context(&database, &repository, &path)
        .map_err(|error| error.to_string())?;

    Ok(RepositorySnapshot {
        repository,
        branches: list_branches(&path).map_err(|error| error.to_string())?,
        worktrees: list_worktrees(&path).map_err(|error| error.to_string())?,
        status: read_status_summary(&path).map_err(|error| error.to_string())?,
        branch_divergence: read_branch_divergence(&path, None).map_err(|error| error.to_string())?,
        operation_state: read_interrupted_operation(&path).map_err(|error| error.to_string())?,
        recent_commits: list_recent_commits(&path, 10).map_err(|error| error.to_string())?,
        remotes: list_remotes(&path).map_err(|error| error.to_string())?,
        github_context,
    })
}

#[tauri::command]
pub fn list_tasks(
    repository_id: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<TaskRecord>, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    database
        .list_tasks(repository_id.as_deref())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn create_task(
    input: CreateTaskInput,
    state: State<'_, AppState>,
) -> Result<TaskRecord, String> {
    create_task_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_task_workspace_snapshot(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<TaskWorkspaceSnapshot, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let task = database
        .get_task(&task_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown task id: {task_id}"))?;

    build_task_workspace_snapshot(&task).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn stage_task_paths(input: StagePathsInput, state: State<'_, AppState>) -> Result<(), String> {
    update_task_paths_impl(input, state, true).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn unstage_task_paths(
    input: StagePathsInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    update_task_paths_impl(input, state, false).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn discard_task_paths(
    input: StagePathsInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    discard_task_paths_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn commit_task_changes(
    input: CommitTaskInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    commit_task_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn fetch_repository_remotes(
    repository_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let repository = database
        .get_repository(&repository_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown repository id: {repository_id}"))?;

    fetch_repository(&repository).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn pull_task_remote(task_id: String, state: State<'_, AppState>) -> Result<(), String> {
    update_task_remote_impl(task_id, state, true).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn push_task_remote(task_id: String, state: State<'_, AppState>) -> Result<(), String> {
    update_task_remote_impl(task_id, state, false).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn create_repository_branch(
    input: CreateBranchInput,
    state: State<'_, AppState>,
) -> Result<RepositoryRecord, String> {
    create_repository_branch_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn switch_repository_branch(
    input: SwitchBranchInput,
    state: State<'_, AppState>,
) -> Result<RepositoryRecord, String> {
    switch_repository_branch_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_task_file_diff(
    input: TaskFileDiffInput,
    state: State<'_, AppState>,
) -> Result<FileDiff, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let task = database
        .get_task(&input.task_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown task id: {}", input.task_id))?;

    build_task_file_diff(&task, &input.path).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_task_pull_request_link(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<PullRequestLink, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let task = database
        .get_task(&task_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown task id: {task_id}"))?;

    build_pull_request_link(&task).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_repository_in_system(
    repository_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let repository = database
        .get_repository(&repository_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown repository id: {repository_id}"))?;

    open_path(std::path::Path::new(&repository.path)).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_repository_in_editor(
    repository_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    apply_runtime_settings(&database).map_err(|error| error.to_string())?;

    let repository = database
        .get_repository(&repository_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown repository id: {repository_id}"))?;

    open_path_in_editor(std::path::Path::new(&repository.path)).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_task_worktree_in_system(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let task = database
        .get_task(&task_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown task id: {task_id}"))?;

    open_path(std::path::Path::new(&task.worktree_path)).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_task_worktree_in_editor(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    apply_runtime_settings(&database).map_err(|error| error.to_string())?;

    let task = database
        .get_task(&task_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown task id: {task_id}"))?;

    open_path_in_editor(std::path::Path::new(&task.worktree_path))
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    open_url(&url).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_github_auth_state(state: State<'_, AppState>) -> Result<GitHubAuthState, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    load_github_auth_state(&database).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_github_client_id_value(
    input: SetGitHubClientIdInput,
    state: State<'_, AppState>,
) -> Result<GitHubAuthState, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    set_github_client_id(&database, &input.client_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn start_github_device_flow(
    state: State<'_, AppState>,
) -> Result<GitHubDeviceFlowStart, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    start_device_flow(&database).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn poll_github_device_flow(
    input: GitHubDeviceFlowPollInput,
    state: State<'_, AppState>,
) -> Result<GitHubDeviceFlowPollResult, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    poll_device_flow(&database, &input.device_code).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_active_github_account_value(
    input: SetActiveGitHubAccountInput,
    state: State<'_, AppState>,
) -> Result<GitHubAuthState, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    set_active_account(&database, &input.account_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn remove_github_account_value(
    input: RemoveGitHubAccountInput,
    state: State<'_, AppState>,
) -> Result<GitHubAuthState, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    remove_account(&database, &input.account_id).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_repository_github_account_value(
    input: SetRepositoryGitHubAccountInput,
    state: State<'_, AppState>,
) -> Result<RepositorySnapshot, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    let repository = database
        .get_repository(&input.repository_id)
        .map_err(|error| error.to_string())?
        .ok_or_else(|| format!("Unknown repository id: {}", input.repository_id))?;

    let account_exists = database
        .list_github_accounts()
        .map_err(|error| error.to_string())?
        .iter()
        .any(|account| account.id == input.account_id);

    if !account_exists {
        return Err("Unknown GitHub account.".to_string());
    }

    database
        .set_repository_github_account(&repository.id, &input.account_id)
        .map_err(|error| error.to_string())?;

    let path = std::path::PathBuf::from(&repository.path);
    let github_context = build_repository_github_context(&database, &repository, &path)
        .map_err(|error| error.to_string())?;

    Ok(RepositorySnapshot {
        repository,
        branches: list_branches(&path).map_err(|error| error.to_string())?,
        worktrees: list_worktrees(&path).map_err(|error| error.to_string())?,
        status: read_status_summary(&path).map_err(|error| error.to_string())?,
        branch_divergence: read_branch_divergence(&path, None).map_err(|error| error.to_string())?,
        operation_state: read_interrupted_operation(&path).map_err(|error| error.to_string())?,
        recent_commits: list_recent_commits(&path, 10).map_err(|error| error.to_string())?,
        remotes: list_remotes(&path).map_err(|error| error.to_string())?,
        github_context,
    })
}

#[tauri::command]
pub fn archive_task_value(
    input: UpdateTaskStatusInput,
    state: State<'_, AppState>,
) -> Result<TaskRecord, String> {
    update_task_status_impl(input, "archived", state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn reopen_task_value(
    input: UpdateTaskStatusInput,
    state: State<'_, AppState>,
) -> Result<TaskRecord, String> {
    update_task_status_impl(input, "active", state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn link_existing_worktree(
    input: LinkExistingWorktreeInput,
    state: State<'_, AppState>,
) -> Result<TaskRecord, String> {
    link_existing_worktree_impl(input, state).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn get_app_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    load_app_settings(&database).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn update_app_settings(
    input: UpdateAppSettingsInput,
    state: State<'_, AppState>,
) -> Result<AppSettings, String> {
    let database = state
        .database
        .lock()
        .map_err(|_| "Database lock poisoned".to_string())?;

    if let Some(git_binary_path) = input.git_binary_path.as_deref() {
        database
            .set_setting("git_binary_path", git_binary_path.trim())
            .map_err(|error| error.to_string())?;
    }

    if let Some(default_editor_command) = input.default_editor_command.as_deref() {
        database
            .set_setting("default_editor_command", default_editor_command.trim())
            .map_err(|error| error.to_string())?;
    }

    apply_runtime_settings(&database).map_err(|error| error.to_string())?;
    load_app_settings(&database).map_err(|error| error.to_string())
}

fn register_repository_impl(path: &str, state: State<'_, AppState>) -> AppResult<RepositoryRecord> {
    let canonical_path = canonicalize_repo_path(path)?;
    let mut record = build_repository_record(&canonical_path)?;

    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    if let Some(existing) = database.get_repository_by_path(&canonical_path)? {
        record.id = existing.id;
    }

    database.upsert_repository(&record)?;

    Ok(record)
}

fn create_task_impl(input: CreateTaskInput, state: State<'_, AppState>) -> AppResult<TaskRecord> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let repository = database
        .get_repository(&input.repository_id)?
        .ok_or_else(|| {
            GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id))
        })?;

    let task = create_task_worktree(
        &repository,
        &input.title,
        input.base_branch.as_deref(),
        input.branch_name.as_deref(),
    )?;

    database.insert_task(&task)?;

    Ok(task)
}

fn update_task_paths_impl(
    input: StagePathsInput,
    state: State<'_, AppState>,
    stage: bool,
) -> AppResult<()> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let task = database
        .get_task(&input.task_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown task id: {}", input.task_id)))?;

    if stage {
        stage_paths_for_task(&task, &input.paths)
    } else {
        unstage_paths_for_task(&task, &input.paths)
    }
}

fn discard_task_paths_impl(input: StagePathsInput, state: State<'_, AppState>) -> AppResult<()> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let task = database
        .get_task(&input.task_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown task id: {}", input.task_id)))?;

    discard_paths_for_task(&task, &input.paths)
}

fn commit_task_impl(input: CommitTaskInput, state: State<'_, AppState>) -> AppResult<()> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let task = database
        .get_task(&input.task_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown task id: {}", input.task_id)))?;

    commit_task(&task, &input.message)
}

fn create_repository_branch_impl(
    input: CreateBranchInput,
    state: State<'_, AppState>,
) -> AppResult<RepositoryRecord> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let existing = database
        .get_repository(&input.repository_id)?
        .ok_or_else(|| {
            GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id))
        })?;

    create_branch(
        &existing,
        &input.branch_name,
        input.base_ref.as_deref(),
        input.checkout,
    )?;

    let mut refreshed = build_repository_record(std::path::Path::new(&existing.path))?;
    refreshed.id = existing.id;
    database.upsert_repository(&refreshed)?;

    Ok(refreshed)
}

fn switch_repository_branch_impl(
    input: SwitchBranchInput,
    state: State<'_, AppState>,
) -> AppResult<RepositoryRecord> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let existing = database
        .get_repository(&input.repository_id)?
        .ok_or_else(|| {
            GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id))
        })?;

    switch_branch(&existing, &input.branch_name)?;

    let mut refreshed = build_repository_record(std::path::Path::new(&existing.path))?;
    refreshed.id = existing.id;
    database.upsert_repository(&refreshed)?;

    Ok(refreshed)
}

fn update_task_remote_impl(
    task_id: String,
    state: State<'_, AppState>,
    pull: bool,
) -> AppResult<()> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let task = database
        .get_task(&task_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown task id: {task_id}")))?;

    if pull {
        pull_task(&task)
    } else {
        push_task(&task)
    }
}

fn update_task_status_impl(
    input: UpdateTaskStatusInput,
    status: &str,
    state: State<'_, AppState>,
) -> AppResult<TaskRecord> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let mut task = database
        .get_task(&input.task_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown task id: {}", input.task_id)))?;

    database.update_task_status(&task.id, status)?;
    task.status = status.to_string();

    Ok(task)
}

fn link_existing_worktree_impl(
    input: LinkExistingWorktreeInput,
    state: State<'_, AppState>,
) -> AppResult<TaskRecord> {
    let database = state
        .database
        .lock()
        .map_err(|_| GitWharfError::Message("Database lock poisoned".to_string()))?;

    let repository = database
        .get_repository(&input.repository_id)?
        .ok_or_else(|| GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id)))?;

    if database
        .get_task_by_worktree_path(&input.worktree_path)?
        .is_some()
    {
        return Err(GitWharfError::Message(
            "That worktree is already linked to a task.".to_string(),
        ));
    }

    let repository_path = std::path::PathBuf::from(&repository.path);
    let worktrees = list_worktrees(&repository_path)?;
    let worktree = worktrees
        .into_iter()
        .find(|item| item.path == input.worktree_path)
        .ok_or_else(|| GitWharfError::Message("Unknown worktree path for this repository.".to_string()))?;

    let task = build_task_record_from_worktree(&repository, &worktree)?;
    database.insert_task(&task)?;

    Ok(task)
}

fn load_app_settings(database: &crate::db::Database) -> AppResult<AppSettings> {
    Ok(AppSettings {
        git_binary_path: database.get_setting("git_binary_path")?,
        default_editor_command: database.get_setting("default_editor_command")?,
    })
}

pub fn apply_runtime_settings(database: &crate::db::Database) -> AppResult<()> {
    if let Some(git_binary_path) = database.get_setting("git_binary_path")? {
        let trimmed = git_binary_path.trim();
        if trimmed.is_empty() {
            unsafe { std::env::remove_var("GITWHARF_GIT_BINARY") };
        } else {
            unsafe { std::env::set_var("GITWHARF_GIT_BINARY", trimmed) };
        }
    }

    if let Some(default_editor_command) = database.get_setting("default_editor_command")? {
        let trimmed = default_editor_command.trim();
        if trimmed.is_empty() {
            unsafe { std::env::remove_var("GITWHARF_DEFAULT_EDITOR") };
        } else {
            unsafe { std::env::set_var("GITWHARF_DEFAULT_EDITOR", trimmed) };
        }
    }

    Ok(())
}

fn build_repository_github_context(
    database: &crate::db::Database,
    repository: &RepositoryRecord,
    path: &std::path::Path,
) -> AppResult<Option<RepositoryGitHubContext>> {
    let remote = match inspect_github_remote(path)? {
        Some(remote) => remote,
        None => return Ok(None),
    };

    let accounts = database.list_github_accounts()?;
    let active_account = accounts.iter().find(|account| account.is_active);
    let preferred_account_id = database.get_repository_github_account_id(&repository.id)?;
    let preferred_account = preferred_account_id
        .as_deref()
        .and_then(|account_id| accounts.iter().find(|account| account.id == account_id));

    let status = derive_repository_github_status(
        &remote.owner,
        active_account.map(|account| (account.id.as_str(), account.login.as_str())),
        preferred_account.map(|account| (account.id.as_str(), account.login.as_str())),
    )
    .to_string();

    Ok(Some(RepositoryGitHubContext {
        origin_url: remote.origin_url,
        repo_slug: remote.repo_slug,
        owner: remote.owner,
        active_account_id: active_account.map(|account| account.id.clone()),
        active_account_login: active_account.map(|account| account.login.clone()),
        preferred_account_id: preferred_account.map(|account| account.id.clone()),
        preferred_account_login: preferred_account.map(|account| account.login.clone()),
        status,
    }))
}

fn derive_repository_github_status(
    remote_owner: &str,
    active_account: Option<(&str, &str)>,
    preferred_account: Option<(&str, &str)>,
) -> &'static str {
    if let Some((preferred_id, _)) = preferred_account {
        if active_account
            .map(|(active_id, _)| active_id == preferred_id)
            .unwrap_or(false)
        {
            "preferred-active"
        } else {
            "preferred-mismatch"
        }
    } else if active_account
        .map(|(_, login)| login.eq_ignore_ascii_case(remote_owner))
        .unwrap_or(false)
    {
        "owner-match"
    } else if active_account.is_some() {
        "owner-mismatch"
    } else {
        "no-active-account"
    }
}

#[cfg(test)]
mod tests {
    use super::derive_repository_github_status;

    #[test]
    fn derive_repository_github_status_prefers_explicit_repo_binding() {
        let status = derive_repository_github_status(
            "Magonis77",
            Some(("gh-active", "someone-else")),
            Some(("gh-preferred", "Magonis77")),
        );

        assert_eq!(status, "preferred-mismatch");
    }

    #[test]
    fn derive_repository_github_status_marks_preferred_active_when_ids_match() {
        let status = derive_repository_github_status(
            "Magonis77",
            Some(("gh-1", "someone-else")),
            Some(("gh-1", "Magonis77")),
        );

        assert_eq!(status, "preferred-active");
    }

    #[test]
    fn derive_repository_github_status_matches_owner_case_insensitively_without_preference() {
        let status =
            derive_repository_github_status("magonis77", Some(("gh-1", "Magonis77")), None);

        assert_eq!(status, "owner-match");
    }

    #[test]
    fn derive_repository_github_status_marks_owner_mismatch_without_preference() {
        let status =
            derive_repository_github_status("Magonis77", Some(("gh-1", "git-crego")), None);

        assert_eq!(status, "owner-mismatch");
    }

    #[test]
    fn derive_repository_github_status_marks_no_active_account_without_any_binding() {
        let status = derive_repository_github_status("Magonis77", None, None);

        assert_eq!(status, "no-active-account");
    }
}
