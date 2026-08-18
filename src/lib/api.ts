import { invokeCommand } from "./tauri";
import type {
  CommitTaskInput,
  CreateBranchInput,
  CreateTaskInput,
  FileDiff,
  GitBinaryStatus,
  PullRequestLink,
  RepositoryRecord,
  RepositorySnapshot,
  StagePathsInput,
  SwitchBranchInput,
  TaskFileDiffInput,
  TaskRecord,
  TaskWorkspaceSnapshot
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
