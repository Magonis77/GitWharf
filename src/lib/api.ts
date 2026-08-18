import { invokeCommand } from "./tauri";
import type {
  AppSettings,
  CommitTaskInput,
  CreateBranchInput,
  CreateTaskInput,
  FileDiff,
  GitBinaryStatus,
  GitHubAuthState,
  GitHubDeviceFlowPollInput,
  GitHubDeviceFlowPollResult,
  GitHubDeviceFlowStart,
  LinkExistingWorktreeInput,
  RemoveGitHubAccountInput,
  PullRequestLink,
  RepositoryRecord,
  RepositorySnapshot,
  SetActiveGitHubAccountInput,
  SetGitHubClientIdInput,
  SetRepositoryGitHubAccountInput,
  StagePathsInput,
  SwitchBranchInput,
  TaskFileDiffInput,
  TaskRecord,
  TaskWorkspaceSnapshot,
  UpdateAppSettingsInput,
  UpdateTaskStatusInput
} from "../types";

export async function detectGitBinary(): Promise<GitBinaryStatus> {
  return invokeCommand<GitBinaryStatus>("detect_git_binary");
}

export async function listRepositories(): Promise<RepositoryRecord[]> {
  return invokeCommand<RepositoryRecord[]>("list_repositories");
}

export async function registerRepository(path: string): Promise<RepositoryRecord> {
  return invokeCommand<RepositoryRecord>("register_repository", { path });
}

export async function getRepositorySnapshot(repositoryId: string): Promise<RepositorySnapshot> {
  return invokeCommand<RepositorySnapshot>("get_repository_snapshot", { repositoryId });
}

export async function listTasks(repositoryId?: string | null): Promise<TaskRecord[]> {
  return invokeCommand<TaskRecord[]>("list_tasks", {
    repositoryId: repositoryId ?? null
  });
}

export async function createTask(input: CreateTaskInput): Promise<TaskRecord> {
  return invokeCommand<TaskRecord>("create_task", { input });
}

export async function getTaskWorkspaceSnapshot(taskId: string): Promise<TaskWorkspaceSnapshot> {
  return invokeCommand<TaskWorkspaceSnapshot>("get_task_workspace_snapshot", { taskId });
}

export async function stageTaskPaths(input: StagePathsInput): Promise<void> {
  return invokeCommand<void>("stage_task_paths", { input });
}

export async function unstageTaskPaths(input: StagePathsInput): Promise<void> {
  return invokeCommand<void>("unstage_task_paths", { input });
}

export async function discardTaskPaths(input: StagePathsInput): Promise<void> {
  return invokeCommand<void>("discard_task_paths", { input });
}

export async function commitTaskChanges(input: CommitTaskInput): Promise<void> {
  return invokeCommand<void>("commit_task_changes", { input });
}

export async function fetchRepositoryRemotes(repositoryId: string): Promise<void> {
  return invokeCommand<void>("fetch_repository_remotes", { repositoryId });
}

export async function pullTaskRemote(taskId: string): Promise<void> {
  return invokeCommand<void>("pull_task_remote", { taskId });
}

export async function pushTaskRemote(taskId: string): Promise<void> {
  return invokeCommand<void>("push_task_remote", { taskId });
}

export async function createRepositoryBranch(input: CreateBranchInput): Promise<RepositoryRecord> {
  return invokeCommand<RepositoryRecord>("create_repository_branch", { input });
}

export async function switchRepositoryBranch(input: SwitchBranchInput): Promise<RepositoryRecord> {
  return invokeCommand<RepositoryRecord>("switch_repository_branch", { input });
}

export async function getTaskFileDiff(input: TaskFileDiffInput): Promise<FileDiff> {
  return invokeCommand<FileDiff>("get_task_file_diff", { input });
}

export async function getTaskPullRequestLink(taskId: string): Promise<PullRequestLink> {
  return invokeCommand<PullRequestLink>("get_task_pull_request_link", { taskId });
}

export async function openRepositoryInSystem(repositoryId: string): Promise<void> {
  return invokeCommand<void>("open_repository_in_system", { repositoryId });
}

export async function openTaskWorktreeInSystem(taskId: string): Promise<void> {
  return invokeCommand<void>("open_task_worktree_in_system", { taskId });
}

export async function openExternalUrl(url: string): Promise<void> {
  return invokeCommand<void>("open_external_url", { url });
}

export async function getGitHubAuthState(): Promise<GitHubAuthState> {
  return invokeCommand<GitHubAuthState>("get_github_auth_state");
}

export async function setGitHubClientIdValue(input: SetGitHubClientIdInput): Promise<GitHubAuthState> {
  return invokeCommand<GitHubAuthState>("set_github_client_id_value", { input });
}

export async function startGitHubDeviceFlow(): Promise<GitHubDeviceFlowStart> {
  return invokeCommand<GitHubDeviceFlowStart>("start_github_device_flow");
}

export async function pollGitHubDeviceFlow(
  input: GitHubDeviceFlowPollInput
): Promise<GitHubDeviceFlowPollResult> {
  return invokeCommand<GitHubDeviceFlowPollResult>("poll_github_device_flow", { input });
}

export async function setActiveGitHubAccountValue(
  input: SetActiveGitHubAccountInput
): Promise<GitHubAuthState> {
  return invokeCommand<GitHubAuthState>("set_active_github_account_value", { input });
}

export async function removeGitHubAccountValue(
  input: RemoveGitHubAccountInput
): Promise<GitHubAuthState> {
  return invokeCommand<GitHubAuthState>("remove_github_account_value", { input });
}

export async function setRepositoryGitHubAccountValue(
  input: SetRepositoryGitHubAccountInput
): Promise<RepositorySnapshot> {
  return invokeCommand<RepositorySnapshot>("set_repository_github_account_value", { input });
}

export async function archiveTaskValue(input: UpdateTaskStatusInput): Promise<TaskRecord> {
  return invokeCommand<TaskRecord>("archive_task_value", { input });
}

export async function reopenTaskValue(input: UpdateTaskStatusInput): Promise<TaskRecord> {
  return invokeCommand<TaskRecord>("reopen_task_value", { input });
}

export async function linkExistingWorktree(input: LinkExistingWorktreeInput): Promise<TaskRecord> {
  return invokeCommand<TaskRecord>("link_existing_worktree", { input });
}

export async function getAppSettings(): Promise<AppSettings> {
  return invokeCommand<AppSettings>("get_app_settings");
}

export async function updateAppSettings(input: UpdateAppSettingsInput): Promise<AppSettings> {
  return invokeCommand<AppSettings>("update_app_settings", { input });
}

export async function openRepositoryInEditor(repositoryId: string): Promise<void> {
  return invokeCommand<void>("open_repository_in_editor", { repositoryId });
}

export async function openTaskWorktreeInEditor(taskId: string): Promise<void> {
  return invokeCommand<void>("open_task_worktree_in_editor", { taskId });
}
