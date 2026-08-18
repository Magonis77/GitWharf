use std::path::Path;
use std::process::Command;

use crate::git::{AppResult, GitWharfError};

pub fn open_path(path: &Path) -> AppResult<()> {
    let path_str = path
        .to_str()
        .ok_or_else(|| GitWharfError::Message("Invalid path".to_string()))?;

    let (program, args) = build_open_command(path_str);
    let output = Command::new(program).args(args).output()?;

    if !output.status.success() {
        return Err(GitWharfError::Message(format!(
            "Failed to open path: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }

    Ok(())
}

fn build_open_command(path: &str) -> (&'static str, Vec<String>) {
    #[cfg(target_os = "macos")]
    {
        return ("open", vec![path.to_string()]);
    }

    #[cfg(target_os = "windows")]
    {
        return (
            "cmd",
            vec!["/C".to_string(), "start".to_string(), "".to_string(), path.to_string()],
        );
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        ("xdg-open", vec![path.to_string()])
    }
}

#[cfg(test)]
mod tests {
    use super::build_open_command;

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
}
