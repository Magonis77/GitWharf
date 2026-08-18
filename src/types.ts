export type GitBinaryStatus = {
  detected: boolean;
  version: string | null;
  path: string | null;
  message: string;
};

export type RepositoryRecord = {
  id: string;
  displayName: string;
  path: string;
  gitDir: string;
  headBranch: string | null;
  lastScannedAt: string;
};

export type BranchSummary = {
  name: string;
  isCurrent: boolean;
  upstream: string | null;
};

export type WorktreeSummary = {
  path: string;
  branch: string | null;
  head: string;
  isCurrent: boolean;
  isLocked: boolean;
  lockReason: string | null;
};

export type StatusSummary = {
  staged: number;
  unstaged: number;
  untracked: number;
  conflicted: number;
  isClean: boolean;
};

export type RepositorySnapshot = {
  repository: RepositoryRecord;
  branches: BranchSummary[];
  worktrees: WorktreeSummary[];
  status: StatusSummary;
  remotes: string[];
};

export type TaskRecord = {
  id: string;
  repositoryId: string;
  title: string;
  branchName: string;
  worktreePath: string;
  status: string;
  createdAt: string;
};

export type ChangedFile = {
  path: string;
  stagedCode: string;
  unstagedCode: string;
  isUntracked: boolean;
  isConflicted: boolean;
};

export type FileDiff = {
  path: string;
  stagedPatch: string;
  unstagedPatch: string;
};

export type TaskWorkspaceSnapshot = {
  task: TaskRecord;
  status: StatusSummary;
  changes: ChangedFile[];
};

export type CreateTaskInput = {
  repositoryId: string;
  title: string;
  baseBranch?: string | null;
  branchName?: string | null;
};

export type StagePathsInput = {
  taskId: string;
  paths: string[];
};

export type CommitTaskInput = {
  taskId: string;
  message: string;
};

export type CreateBranchInput = {
  repositoryId: string;
  branchName: string;
  baseRef?: string | null;
  checkout: boolean;
};

export type SwitchBranchInput = {
  repositoryId: string;
  branchName: string;
};

export type TaskFileDiffInput = {
  taskId: string;
  path: string;
};

export type PullRequestLink = {
  provider: string;
  compareUrl: string;
  branchName: string;
  baseBranch: string;
};
