use std::path::{Path, PathBuf};

use rusqlite::{Connection, OptionalExtension, params};

use crate::models::{RepositoryRecord, TaskRecord};

pub struct Database {
    path: PathBuf,
}

impl Database {
    pub fn open(path: PathBuf) -> Result<Self, rusqlite::Error> {
        let database = Self { path };
        database.migrate()?;
        Ok(database)
    }

    fn connection(&self) -> Result<Connection, rusqlite::Error> {
        Connection::open(&self.path)
    }

    fn migrate(&self) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS repositories (
              id TEXT PRIMARY KEY,
              display_name TEXT NOT NULL,
              path TEXT NOT NULL UNIQUE,
              git_dir TEXT NOT NULL,
              head_branch TEXT,
              last_scanned_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tasks (
              id TEXT PRIMARY KEY,
              repository_id TEXT NOT NULL,
              title TEXT NOT NULL,
              branch_name TEXT NOT NULL,
              worktree_path TEXT NOT NULL UNIQUE,
              status TEXT NOT NULL,
              created_at TEXT NOT NULL,
              FOREIGN KEY (repository_id) REFERENCES repositories(id)
            );
            ",
        )?;

        Ok(())
    }

    pub fn list_repositories(&self) -> Result<Vec<RepositoryRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "
            SELECT id, display_name, path, git_dir, head_branch, last_scanned_at
            FROM repositories
            ORDER BY display_name COLLATE NOCASE
            ",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(RepositoryRecord {
                id: row.get(0)?,
                display_name: row.get(1)?,
                path: row.get(2)?,
                git_dir: row.get(3)?,
                head_branch: row.get(4)?,
                last_scanned_at: row.get(5)?,
            })
        })?;

        rows.collect()
    }

    pub fn get_repository(&self, id: &str) -> Result<Option<RepositoryRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "
                SELECT id, display_name, path, git_dir, head_branch, last_scanned_at
                FROM repositories
                WHERE id = ?1
                ",
                [id],
                |row| {
                    Ok(RepositoryRecord {
                        id: row.get(0)?,
                        display_name: row.get(1)?,
                        path: row.get(2)?,
                        git_dir: row.get(3)?,
                        head_branch: row.get(4)?,
                        last_scanned_at: row.get(5)?,
                    })
                },
            )
            .optional()
    }

    pub fn get_repository_by_path(
        &self,
        path: &Path,
    ) -> Result<Option<RepositoryRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "
                SELECT id, display_name, path, git_dir, head_branch, last_scanned_at
                FROM repositories
                WHERE path = ?1
                ",
                [path.to_string_lossy().to_string()],
                |row| {
                    Ok(RepositoryRecord {
                        id: row.get(0)?,
                        display_name: row.get(1)?,
                        path: row.get(2)?,
                        git_dir: row.get(3)?,
                        head_branch: row.get(4)?,
                        last_scanned_at: row.get(5)?,
                    })
                },
            )
            .optional()
    }

    pub fn upsert_repository(&self, repository: &RepositoryRecord) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "
            INSERT INTO repositories (id, display_name, path, git_dir, head_branch, last_scanned_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ON CONFLICT(path) DO UPDATE SET
              display_name = excluded.display_name,
              git_dir = excluded.git_dir,
              head_branch = excluded.head_branch,
              last_scanned_at = excluded.last_scanned_at
            ",
            params![
                repository.id,
                repository.display_name,
                repository.path,
                repository.git_dir,
                repository.head_branch,
                repository.last_scanned_at
            ],
        )?;

        Ok(())
    }

    pub fn list_tasks(&self, repository_id: Option<&str>) -> Result<Vec<TaskRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        let sql = if repository_id.is_some() {
            "
            SELECT id, repository_id, title, branch_name, worktree_path, status, created_at
            FROM tasks
            WHERE repository_id = ?1
            ORDER BY created_at DESC
            "
        } else {
            "
            SELECT id, repository_id, title, branch_name, worktree_path, status, created_at
            FROM tasks
            ORDER BY created_at DESC
            "
        };

        let mut statement = connection.prepare(sql)?;
        let rows = if let Some(repository_id) = repository_id {
            statement.query_map([repository_id], map_task_record)?
        } else {
            statement.query_map([], map_task_record)?
        };

        rows.collect()
    }

    pub fn insert_task(&self, task: &TaskRecord) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "
            INSERT INTO tasks (id, repository_id, title, branch_name, worktree_path, status, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
            ",
            params![
                task.id,
                task.repository_id,
                task.title,
                task.branch_name,
                task.worktree_path,
                task.status,
                task.created_at
            ],
        )?;

        Ok(())
    }

    pub fn get_task(&self, id: &str) -> Result<Option<TaskRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "
                SELECT id, repository_id, title, branch_name, worktree_path, status, created_at
                FROM tasks
                WHERE id = ?1
                ",
                [id],
                map_task_record,
            )
            .optional()
    }
}

fn map_task_record(row: &rusqlite::Row<'_>) -> Result<TaskRecord, rusqlite::Error> {
    Ok(TaskRecord {
        id: row.get(0)?,
        repository_id: row.get(1)?,
        title: row.get(2)?,
        branch_name: row.get(3)?,
        worktree_path: row.get(4)?,
        status: row.get(5)?,
        created_at: row.get(6)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use uuid::Uuid;

    fn test_db_path() -> PathBuf {
        std::env::temp_dir().join(format!("gitwharf-test-{}.db", Uuid::new_v4()))
    }

    #[test]
    fn repository_and_task_round_trip() {
        let path = test_db_path();
        let database = Database::open(path.clone()).expect("db should open");

        let repository = RepositoryRecord {
            id: "repo-1".to_string(),
            display_name: "GitWharf".to_string(),
            path: "/tmp/gitwharf".to_string(),
            git_dir: "/tmp/gitwharf/.git".to_string(),
            head_branch: Some("main".to_string()),
            last_scanned_at: "123".to_string(),
        };

        database
            .upsert_repository(&repository)
            .expect("repo should insert");

        let task = TaskRecord {
            id: "task-1".to_string(),
            repository_id: repository.id.clone(),
            title: "Implement worktree flow".to_string(),
            branch_name: "task/implement-worktree-flow".to_string(),
            worktree_path: "/tmp/.gitwharf-worktrees/gitwharf/task-implement-worktree-flow"
                .to_string(),
            status: "active".to_string(),
            created_at: "456".to_string(),
        };

        database.insert_task(&task).expect("task should insert");

        let repositories = database
            .list_repositories()
            .expect("repos should list");
        let tasks = database.list_tasks(Some("repo-1")).expect("tasks should list");
        let fetched_task = database.get_task("task-1").expect("task should fetch");

        assert_eq!(repositories.len(), 1);
        assert_eq!(repositories[0].display_name, "GitWharf");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].branch_name, "task/implement-worktree-flow");
        assert_eq!(fetched_task.expect("task exists").title, "Implement worktree flow");

        let _ = std::fs::remove_file(path);
    }
}
