use std::path::Path;
use std::process::Command;

use crate::git::{AppResult, GitWharfError};

pub fn open_path(path: &Path) -> AppResult<()> {
    let path_str = path
        .to_str()
        .ok_or_else(|| GitWharfError::Message("Invalid path".to_string()))?;

    open_target(path_str)
}

pub fn open_url(url: &str) -> AppResult<()> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err(GitWharfError::Message(
            "Only http and https URLs are supported.".to_string(),
        ));
    }

    open_target(url)
}

pub fn open_path_in_editor(path: &Path) -> AppResult<()> {
    let path_str = path
        .to_str()
        .ok_or_else(|| GitWharfError::Message("Invalid path".to_string()))?;

    let editor_command = std::env::var("GITWHARF_DEFAULT_EDITOR").map_err(|_| {
        GitWharfError::Message("Set a default editor command in Settings first.".to_string())
    })?;

    let mut parts = editor_command.split_whitespace();
    let program = parts
        .next()
        .ok_or_else(|| GitWharfError::Message("Default editor command is empty.".to_string()))?;
    let mut args = parts.map(str::to_string).collect::<Vec<_>>();
    args.push(path_str.to_string());

    let output = Command::new(program).args(args).output()?;
    if !output.status.success() {
        return Err(GitWharfError::Message(format!(
            "Failed to open in editor: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }

    Ok(())
}

fn open_target(target: &str) -> AppResult<()> {
    let (program, args) = build_open_command(target);
    let output = Command::new(program).args(args).output()?;

    if !output.status.success() {
        return Err(GitWharfError::Message(format!(
            "Failed to open target: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }

    Ok(())
}

fn build_open_command(target: &str) -> (&'static str, Vec<String>) {
    #[cfg(target_os = "macos")]
    {
        return ("open", vec![target.to_string()]);
    }

    #[cfg(target_os = "windows")]
    {
        return (
            "cmd",
            vec![
                "/C".to_string(),
                "start".to_string(),
                "".to_string(),
                target.to_string(),
            ],
        );
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        ("xdg-open", vec![target.to_string()])
    }
}

#[cfg(test)]
mod tests {
    use super::{build_open_command, open_url};

    #[test]
    fn build_open_command_returns_platform_launcher() {
        let (program, args) = build_open_command("/tmp/gitwharf");

        #[cfg(target_os = "macos")]
        {
            assert_eq!(program, "open");
            assert_eq!(args, vec!["/tmp/gitwharf"]);
        }

        #[cfg(target_os = "windows")]
        {
            assert_eq!(program, "cmd");
            assert_eq!(args, vec!["/C", "start", "", "/tmp/gitwharf"]);
        }

        #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
        {
            assert_eq!(program, "xdg-open");
            assert_eq!(args, vec!["/tmp/gitwharf"]);
        }
    }

    #[test]
    fn open_url_rejects_non_http_targets() {
        let error = open_url("file:///tmp/gitwharf").expect_err("non-http url should fail");
        assert!(
            error
                .to_string()
                .contains("Only http and https URLs are supported.")
        );
    }
}
