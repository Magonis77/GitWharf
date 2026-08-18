use tauri::State;

use crate::{
    AppState,
    git::{AppResult, GitWharfError, build_pull_request_link, build_repository_record, canonicalize_repo_path, commit_task, create_branch, create_task_worktree, detect_git_binary_status, discard_paths_for_task, fetch_repository, get_task_file_diff as build_task_file_diff, get_task_workspace_snapshot as build_task_workspace_snapshot, list_branches, list_remotes, list_worktrees, pull_task, push_task, read_status_summary, stage_paths_for_task, switch_branch, unstage_paths_for_task},
    models::{CommitTaskInput, CreateBranchInput, CreateTaskInput, FileDiff, GitBinaryStatus, PullRequestLink, RepositoryRecord, RepositorySnapshot, StagePathsInput, SwitchBranchInput, TaskFileDiffInput, TaskRecord, TaskWorkspaceSnapshot},
    system::open_path,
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

    database.list_repositories().map_err(|error| error.to_string())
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
        .ok_or_else(|| GitWharfError::Message(format!("Unknown repository id: {repository_id}")).to_string())?;

    let path = std::path::PathBuf::from(&repository.path);

    Ok(RepositorySnapshot {
        repository,
        branches: list_branches(&path).map_err(|error| error.to_string())?,
        worktrees: list_worktrees(&path).map_err(|error| error.to_string())?,
        status: read_status_summary(&path).map_err(|error| error.to_string())?,
        remotes: list_remotes(&path).map_err(|error| error.to_string())?,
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
pub fn stage_task_paths(
    input: StagePathsInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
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
pub fn pull_task_remote(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    update_task_remote_impl(task_id, state, true).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn push_task_remote(
    task_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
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
        .ok_or_else(|| GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id)))?;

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
        .ok_or_else(|| GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id)))?;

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
        .ok_or_else(|| GitWharfError::Message(format!("Unknown repository id: {}", input.repository_id)))?;

    switch_branch(&existing, &input.branch_name)?;

    let mut refreshed = build_repository_record(std::path::Path::new(&existing.path))?;
    refreshed.id = existing.id;
    database.upsert_repository(&refreshed)?;

    Ok(refreshed)
}

fn update_task_remote_impl(task_id: String, state: State<'_, AppState>, pull: bool) -> AppResult<()> {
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
