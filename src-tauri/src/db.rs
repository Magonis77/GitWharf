use std::path::{Path, PathBuf};

use rusqlite::{Connection, OptionalExtension, params};

use crate::models::{GitHubAccount, RepositoryRecord, TaskRecord};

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

            CREATE TABLE IF NOT EXISTS app_settings (
              key TEXT PRIMARY KEY,
              value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS github_accounts (
              id TEXT PRIMARY KEY,
              login TEXT NOT NULL UNIQUE,
              display_name TEXT,
              avatar_url TEXT,
              access_token TEXT NOT NULL,
              is_active INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS repository_github_accounts (
              repository_id TEXT PRIMARY KEY,
              account_id TEXT NOT NULL,
              FOREIGN KEY (repository_id) REFERENCES repositories(id),
              FOREIGN KEY (account_id) REFERENCES github_accounts(id)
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

    pub fn list_tasks(
        &self,
        repository_id: Option<&str>,
    ) -> Result<Vec<TaskRecord>, rusqlite::Error> {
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

    pub fn update_task_status(&self, task_id: &str, status: &str) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "UPDATE tasks SET status = ?2 WHERE id = ?1",
            params![task_id, status],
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

    pub fn get_task_by_worktree_path(
        &self,
        worktree_path: &str,
    ) -> Result<Option<TaskRecord>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "
                SELECT id, repository_id, title, branch_name, worktree_path, status, created_at
                FROM tasks
                WHERE worktree_path = ?1
                ",
                [worktree_path],
                map_task_record,
            )
            .optional()
    }

    pub fn get_setting(&self, key: &str) -> Result<Option<String>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "SELECT value FROM app_settings WHERE key = ?1",
                [key],
                |row| row.get(0),
            )
            .optional()
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "
            INSERT INTO app_settings (key, value)
            VALUES (?1, ?2)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            ",
            params![key, value],
        )?;

        Ok(())
    }

    pub fn list_github_accounts(&self) -> Result<Vec<GitHubAccount>, rusqlite::Error> {
        let connection = self.connection()?;
        let mut statement = connection.prepare(
            "
            SELECT id, login, display_name, avatar_url, access_token, is_active, created_at
            FROM github_accounts
            ORDER BY is_active DESC, created_at ASC
            ",
        )?;

        let rows = statement.query_map([], |row| {
            Ok(GitHubAccount {
                id: row.get(0)?,
                login: row.get(1)?,
                display_name: row.get(2)?,
                avatar_url: row.get(3)?,
                access_token: row.get(4)?,
                is_active: row.get::<_, i64>(5)? != 0,
                created_at: row.get(6)?,
            })
        })?;

        rows.collect()
    }

    pub fn upsert_github_account(&self, account: &GitHubAccount) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "
            INSERT INTO github_accounts (id, login, display_name, avatar_url, access_token, is_active, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
            ON CONFLICT(login) DO UPDATE SET
              display_name = excluded.display_name,
              avatar_url = excluded.avatar_url,
              access_token = excluded.access_token,
              is_active = excluded.is_active
            ",
            params![
                account.id,
                account.login,
                account.display_name,
                account.avatar_url,
                account.access_token,
                if account.is_active { 1 } else { 0 },
                account.created_at
            ],
        )?;

        Ok(())
    }

    pub fn set_active_github_account(&self, account_id: &str) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute("UPDATE github_accounts SET is_active = 0", [])?;
        connection.execute(
            "UPDATE github_accounts SET is_active = 1 WHERE id = ?1",
            [account_id],
        )?;
        Ok(())
    }

    pub fn delete_github_account(&self, account_id: &str) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "DELETE FROM repository_github_accounts WHERE account_id = ?1",
            [account_id],
        )?;
        connection.execute("DELETE FROM github_accounts WHERE id = ?1", [account_id])?;
        Ok(())
    }

    pub fn get_repository_github_account_id(
        &self,
        repository_id: &str,
    ) -> Result<Option<String>, rusqlite::Error> {
        let connection = self.connection()?;
        connection
            .query_row(
                "SELECT account_id FROM repository_github_accounts WHERE repository_id = ?1",
                [repository_id],
                |row| row.get(0),
            )
            .optional()
    }

    pub fn set_repository_github_account(
        &self,
        repository_id: &str,
        account_id: &str,
    ) -> Result<(), rusqlite::Error> {
        let connection = self.connection()?;
        connection.execute(
            "
            INSERT INTO repository_github_accounts (repository_id, account_id)
            VALUES (?1, ?2)
            ON CONFLICT(repository_id) DO UPDATE SET account_id = excluded.account_id
            ",
            params![repository_id, account_id],
        )?;
        Ok(())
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

        let repositories = database.list_repositories().expect("repos should list");
        let tasks = database
            .list_tasks(Some("repo-1"))
            .expect("tasks should list");
        let fetched_task = database.get_task("task-1").expect("task should fetch");

        assert_eq!(repositories.len(), 1);
        assert_eq!(repositories[0].display_name, "GitWharf");
        assert_eq!(tasks.len(), 1);
        assert_eq!(tasks[0].branch_name, "task/implement-worktree-flow");
        assert_eq!(
            fetched_task.expect("task exists").title,
            "Implement worktree flow"
        );

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn github_settings_and_accounts_round_trip() {
        let path = test_db_path();
        let database = Database::open(path.clone()).expect("db should open");

        database
            .set_setting("github_client_id", "Iv1.testclientid")
            .expect("setting should save");

        let personal = GitHubAccount {
            id: "gh-1".to_string(),
            login: "magonis77".to_string(),
            display_name: Some("Magonis".to_string()),
            avatar_url: Some("https://example.com/avatar-1.png".to_string()),
            access_token: "token-1".to_string(),
            is_active: true,
            created_at: "100".to_string(),
        };

        let work = GitHubAccount {
            id: "gh-2".to_string(),
            login: "git-crego".to_string(),
            display_name: Some("Crego".to_string()),
            avatar_url: Some("https://example.com/avatar-2.png".to_string()),
            access_token: "token-2".to_string(),
            is_active: false,
            created_at: "101".to_string(),
        };

        database
            .upsert_github_account(&personal)
            .expect("personal account should save");
        database
            .upsert_github_account(&work)
            .expect("work account should save");
        database
            .set_active_github_account("gh-2")
            .expect("active account should switch");

        let stored_client_id = database
            .get_setting("github_client_id")
            .expect("setting should load");
        let mut accounts = database
            .list_github_accounts()
            .expect("accounts should list");

        assert_eq!(stored_client_id.as_deref(), Some("Iv1.testclientid"));
        assert_eq!(accounts.len(), 2);
        assert_eq!(accounts[0].id, "gh-2");
        assert!(accounts[0].is_active);
        assert!(!accounts[1].is_active);

        database
            .delete_github_account("gh-2")
            .expect("account should delete");

        accounts = database
            .list_github_accounts()
            .expect("accounts should list after delete");

        assert_eq!(accounts.len(), 1);
        assert_eq!(accounts[0].id, "gh-1");

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn repository_github_account_preference_round_trip() {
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

        let account = GitHubAccount {
            id: "gh-1".to_string(),
            login: "magonis77".to_string(),
            display_name: Some("Magonis".to_string()),
            avatar_url: None,
            access_token: "token-1".to_string(),
            is_active: true,
            created_at: "100".to_string(),
        };

        database
            .upsert_repository(&repository)
            .expect("repo should insert");
        database
            .upsert_github_account(&account)
            .expect("account should insert");
        database
            .set_repository_github_account(&repository.id, &account.id)
            .expect("preference should save");

        let preferred = database
            .get_repository_github_account_id(&repository.id)
            .expect("preference should load");

        assert_eq!(preferred.as_deref(), Some("gh-1"));

        database
            .delete_github_account("gh-1")
            .expect("account should delete");

        let preferred_after_delete = database
            .get_repository_github_account_id(&repository.id)
            .expect("preference should load after delete");

        assert_eq!(preferred_after_delete, None);

        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn task_status_and_worktree_lookup_round_trip() {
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

        let task = TaskRecord {
            id: "task-1".to_string(),
            repository_id: "repo-1".to_string(),
            title: "Linked worktree".to_string(),
            branch_name: "feature/linked".to_string(),
            worktree_path: "/tmp/gitwharf-linked".to_string(),
            status: "active".to_string(),
            created_at: "123".to_string(),
        };

        database
            .upsert_repository(&repository)
            .expect("repo should insert");
        database.insert_task(&task).expect("task should insert");
        database
            .update_task_status("task-1", "archived")
            .expect("task status should update");

        let fetched = database
            .get_task("task-1")
            .expect("task should fetch")
            .expect("task should exist");
        let fetched_by_worktree = database
            .get_task_by_worktree_path("/tmp/gitwharf-linked")
            .expect("task should fetch by worktree")
            .expect("task should exist by worktree");

        assert_eq!(fetched.status, "archived");
        assert_eq!(fetched_by_worktree.id, "task-1");

        let _ = std::fs::remove_file(path);
    }
}
