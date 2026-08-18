use serde::Deserialize;
use uuid::Uuid;

use crate::{
    db::Database,
    git::{AppResult, GitWharfError},
    models::{GitHubAccount, GitHubAuthState, GitHubDeviceFlowPollResult, GitHubDeviceFlowStart},
};

const GITHUB_CLIENT_ID_KEY: &str = "github_client_id";

#[derive(Debug, Deserialize)]
struct DeviceCodeResponse {
    device_code: String,
    user_code: String,
    verification_uri: String,
    expires_in: u64,
    interval: u64,
}

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: Option<String>,
    error: Option<String>,
    error_description: Option<String>,
    interval: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct GitHubUserResponse {
    login: String,
    name: Option<String>,
    avatar_url: Option<String>,
}

pub fn get_github_auth_state(database: &Database) -> AppResult<GitHubAuthState> {
    Ok(GitHubAuthState {
        client_id: database.get_setting(GITHUB_CLIENT_ID_KEY)?,
        accounts: database.list_github_accounts()?,
    })
}

pub fn set_github_client_id(database: &Database, client_id: &str) -> AppResult<GitHubAuthState> {
    let trimmed = client_id.trim();
    if trimmed.is_empty() {
        return Err(GitWharfError::Message(
            "GitHub client ID is required.".to_string(),
        ));
    }

    database.set_setting(GITHUB_CLIENT_ID_KEY, trimmed)?;
    get_github_auth_state(database)
}

pub fn start_device_flow(database: &Database) -> AppResult<GitHubDeviceFlowStart> {
    let client_id = database.get_setting(GITHUB_CLIENT_ID_KEY)?.ok_or_else(|| {
        GitWharfError::Message("Set a GitHub OAuth app client ID first.".to_string())
    })?;

    let mut response = ureq::post("https://github.com/login/device/code")
        .header("Accept", "application/json")
        .send_form([
            ("client_id", client_id.as_str()),
            ("scope", "read:user repo"),
        ])
        .map_err(map_http_error)?;

    let payload: DeviceCodeResponse = response.body_mut().read_json().map_err(|error| {
        GitWharfError::Message(format!("Failed to parse GitHub response: {error}"))
    })?;

    Ok(GitHubDeviceFlowStart {
        device_code: payload.device_code,
        user_code: payload.user_code,
        verification_uri: payload.verification_uri,
        expires_in: payload.expires_in,
        interval: payload.interval,
    })
}

pub fn poll_device_flow(
    database: &Database,
    device_code: &str,
) -> AppResult<GitHubDeviceFlowPollResult> {
    let client_id = database.get_setting(GITHUB_CLIENT_ID_KEY)?.ok_or_else(|| {
        GitWharfError::Message("Set a GitHub OAuth app client ID first.".to_string())
    })?;

    let mut response = ureq::post("https://github.com/login/oauth/access_token")
        .header("Accept", "application/json")
        .send_form([
            ("client_id", client_id.as_str()),
            ("device_code", device_code),
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
        ])
        .map_err(map_http_error)?;

    let payload: TokenResponse = response.body_mut().read_json().map_err(|error| {
        GitWharfError::Message(format!("Failed to parse GitHub token response: {error}"))
    })?;

    if let Some(token) = payload.access_token {
        let account = fetch_user_account(&token)?;
        let stored = GitHubAccount {
            id: format!("gh-{}", Uuid::new_v4().simple()),
            login: account.login,
            display_name: account.name,
            avatar_url: account.avatar_url,
            access_token: token,
            is_active: true,
            created_at: unix_timestamp_string(),
        };

        database.set_active_github_account("")?;
        database.upsert_github_account(&stored)?;
        database.set_active_github_account(&stored.id)?;
        let active = database
            .list_github_accounts()?
            .into_iter()
            .find(|account| account.login == stored.login)
            .ok_or_else(|| {
                GitWharfError::Message("Failed to reload saved GitHub account.".to_string())
            })?;

        return Ok(GitHubDeviceFlowPollResult {
            status: "authorized".to_string(),
            account: Some(active),
            retry_after_seconds: None,
            message: None,
        });
    }

    let error = payload.error.unwrap_or_else(|| "unknown_error".to_string());
    let message = payload.error_description.clone();

    let (status, retry_after_seconds) = match error.as_str() {
        "authorization_pending" => ("pending".to_string(), payload.interval),
        "slow_down" => ("pending".to_string(), payload.interval.or(Some(5))),
        "expired_token" => ("expired".to_string(), None),
        "access_denied" => ("denied".to_string(), None),
        _ => ("error".to_string(), None),
    };

    Ok(GitHubDeviceFlowPollResult {
        status,
        account: None,
        retry_after_seconds,
        message,
    })
}

pub fn set_active_account(database: &Database, account_id: &str) -> AppResult<GitHubAuthState> {
    database.set_active_github_account(account_id)?;
    get_github_auth_state(database)
}

pub fn remove_account(database: &Database, account_id: &str) -> AppResult<GitHubAuthState> {
    let accounts = database.list_github_accounts()?;
    let target = accounts
        .iter()
        .find(|account| account.id == account_id)
        .cloned()
        .ok_or_else(|| GitWharfError::Message("Unknown GitHub account.".to_string()))?;

    database.delete_github_account(account_id)?;

    if target.is_active {
        let remaining = database.list_github_accounts()?;
        if let Some(next_account) = remaining.first() {
            database.set_active_github_account(&next_account.id)?;
        }
    }

    get_github_auth_state(database)
}

fn fetch_user_account(token: &str) -> AppResult<GitHubUserResponse> {
    let response = ureq::get("https://api.github.com/user")
        .header("Accept", "application/vnd.github+json")
        .header("Authorization", &format!("Bearer {token}"))
        .header("User-Agent", "GitWharf")
        .call()
        .map_err(map_http_error)?;

    response.into_body().read_json().map_err(|error| {
        GitWharfError::Message(format!("Failed to parse GitHub user response: {error}"))
    })
}

fn map_http_error(error: ureq::Error) -> GitWharfError {
    GitWharfError::Message(format!("GitHub request failed: {error}"))
}

fn unix_timestamp_string() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};

    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}
