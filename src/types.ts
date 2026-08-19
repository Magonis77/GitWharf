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

export type BranchDivergence = {
  currentBranch: string;
  targetBranch: string;
  ahead: number;
  behind: number;
};

export type InterruptedOperationState = {
  kind: string;
  conflictedFiles: string[];
};

export type CommitSummary = {
  id: string;
  shortId: string;
  authorName: string;
  authoredDate: string;
  refs: string[];
  isHead: boolean;
  summary: string;
};

export type RepositorySnapshot = {
  repository: RepositoryRecord;
  branches: BranchSummary[];
  worktrees: WorktreeSummary[];
  status: StatusSummary;
  branchDivergence: BranchDivergence | null;
  operationState: InterruptedOperationState | null;
  recentCommits: CommitSummary[];
  remotes: string[];
  githubContext: RepositoryGitHubContext | null;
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
  branchDivergence: BranchDivergence | null;
  operationState: InterruptedOperationState | null;
  recentCommits: CommitSummary[];
};

export type AppSettings = {
  gitBinaryPath: string | null;
  defaultEditorCommand: string | null;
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

export type RepositoryGitHubContext = {
  originUrl: string;
  repoSlug: string;
  owner: string;
  activeAccountId: string | null;
  activeAccountLogin: string | null;
  preferredAccountId: string | null;
  preferredAccountLogin: string | null;
  status: string;
};

export type GitHubAccount = {
  id: string;
  login: string;
  displayName: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: string;
};

export type GitHubAuthState = {
  clientId: string | null;
  accounts: GitHubAccount[];
};

export type SetGitHubClientIdInput = {
  clientId: string;
};

export type GitHubDeviceFlowStart = {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
};

export type GitHubDeviceFlowPollInput = {
  deviceCode: string;
};

export type GitHubDeviceFlowPollResult = {
  status: string;
  account: GitHubAccount | null;
  retryAfterSeconds: number | null;
  message: string | null;
};

export type SetActiveGitHubAccountInput = {
  accountId: string;
};

export type RemoveGitHubAccountInput = {
  accountId: string;
};

export type SetRepositoryGitHubAccountInput = {
  repositoryId: string;
  accountId: string;
};

export type UpdateTaskStatusInput = {
  taskId: string;
};

export type LinkExistingWorktreeInput = {
  repositoryId: string;
  worktreePath: string;
};

export type UpdateAppSettingsInput = {
  gitBinaryPath?: string | null;
  defaultEditorCommand?: string | null;
};
