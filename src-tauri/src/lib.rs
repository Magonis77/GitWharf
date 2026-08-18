mod app;
mod db;
mod git;
mod models;
mod system;

use std::sync::Mutex;

use app::{
    commit_task_changes, create_task, detect_git_binary, get_repository_snapshot,
    get_task_workspace_snapshot, list_repositories, list_tasks, register_repository,
    stage_task_paths, unstage_task_paths, discard_task_paths, fetch_repository_remotes, pull_task_remote, push_task_remote, create_repository_branch, switch_repository_branch, get_task_file_diff,
    get_task_pull_request_link, open_repository_in_system, open_task_worktree_in_system,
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
            open_task_worktree_in_system
        ])
        .run(tauri::generate_context!())
        .expect("error while running GitWharf");
}
