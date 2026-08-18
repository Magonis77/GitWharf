mod app;
mod db;
mod git;
mod github;
mod models;
mod system;

use std::sync::Mutex;

use app::{
    apply_runtime_settings, archive_task_value, commit_task_changes, create_repository_branch,
    create_task, detect_git_binary, discard_task_paths, fetch_repository_remotes,
    get_app_settings, get_github_auth_state, get_repository_snapshot, get_task_file_diff,
    get_task_pull_request_link, get_task_workspace_snapshot, link_existing_worktree,
    list_repositories, list_tasks, open_external_url, open_repository_in_editor,
    open_repository_in_system, open_task_worktree_in_editor, open_task_worktree_in_system,
    poll_github_device_flow, pull_task_remote, push_task_remote, register_repository,
    remove_github_account_value, reopen_task_value, set_active_github_account_value,
    set_github_client_id_value, set_repository_github_account_value, stage_task_paths,
    start_github_device_flow, switch_repository_branch, unstage_task_paths, update_app_settings,
};
use db::Database;
use tauri::Manager;

pub struct AppState {
    pub database: Mutex<Database>,
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .map_err(|error| format!("Unable to resolve app data directory: {error}"))?;

            std::fs::create_dir_all(&app_dir)
                .map_err(|error| format!("Unable to create app data directory: {error}"))?;

            let database = Database::open(app_dir.join("gitwharf.db"))
                .map_err(|error| format!("Unable to open database: {error}"))?;

            apply_runtime_settings(&database)
                .map_err(|error| format!("Unable to apply runtime settings: {error}"))?;

            app.manage(AppState {
                database: Mutex::new(database),
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_git_binary,
            list_repositories,
            register_repository,
            get_repository_snapshot,
            list_tasks,
            create_task,
            get_task_workspace_snapshot,
            stage_task_paths,
            unstage_task_paths,
            discard_task_paths,
            commit_task_changes,
            fetch_repository_remotes,
            pull_task_remote,
            push_task_remote,
            create_repository_branch,
            switch_repository_branch,
            get_task_file_diff,
            get_task_pull_request_link,
            open_repository_in_system,
            open_repository_in_editor,
            open_task_worktree_in_system,
            open_task_worktree_in_editor,
            open_external_url,
            get_github_auth_state,
            set_github_client_id_value,
            start_github_device_flow,
            poll_github_device_flow,
            set_active_github_account_value,
            remove_github_account_value,
            set_repository_github_account_value,
            archive_task_value,
            reopen_task_value,
            link_existing_worktree,
            get_app_settings,
            update_app_settings
        ])
        .run(tauri::generate_context!())
        .expect("error while running GitWharf");
}
