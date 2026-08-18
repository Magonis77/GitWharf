import type { GitHubAccount, RepositorySnapshot, TaskRecord } from "../types";

type RepositoryDetailProps = {
  snapshot: RepositorySnapshot | null;
  tasks: TaskRecord[];
  githubAccounts: GitHubAccount[];
  branchSwitchPending: boolean;
  openPending: boolean;
  openEditorPending: boolean;
  githubPreferencePending: boolean;
  linkWorktreePending: boolean;
  onSwitchBranch: (branchName: string) => Promise<void>;
  onOpenRepository: () => Promise<void>;
  onOpenInEditor: () => Promise<void>;
  onSetPreferredGitHubAccount: (accountId: string) => Promise<void>;
  onLinkWorktree: (worktreePath: string) => Promise<void>;
};

export function RepositoryDetail({
  snapshot,
  tasks,
  githubAccounts,
  branchSwitchPending,
  openPending,
  openEditorPending,
  githubPreferencePending,
  linkWorktreePending,
  onSwitchBranch,
  onOpenRepository,
  onOpenInEditor,
  onSetPreferredGitHubAccount,
  onLinkWorktree
}: RepositoryDetailProps) {
  if (!snapshot) {
    return (
      <div className="panel repo-detail-empty">
        <div className="empty-state">Select a repository to inspect its branches, worktrees, and status.</div>
      </div>
    );
  }

  return (
    <div className="repo-detail">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>{snapshot.repository.displayName}</h2>
            <code>{snapshot.repository.path}</code>
          </div>
          <div className="inline-meta">
            <span className={snapshot.status.isClean ? "badge clean" : "badge dirty"}>
              {snapshot.status.isClean ? "Clean" : "Dirty"}
            </span>
            <div className="inline-actions">
              <button
                className="inline-action-button"
                disabled={openEditorPending}
                onClick={() => void onOpenInEditor()}
                type="button"
              >
                Open In Editor
              </button>
              <button
                className="inline-action-button"
                disabled={openPending}
                onClick={() => void onOpenRepository()}
                type="button"
              >
                Open Folder
              </button>
            </div>
          </div>
        </div>
        {snapshot.operationState ? (
          <div className="attention-banner">
            <strong>{formatOperationKind(snapshot.operationState.kind)} in progress</strong>
            <span>
              {snapshot.operationState.conflictedFiles.length
                ? `${snapshot.operationState.conflictedFiles.length} conflicted file(s) need resolution before continuing.`
                : "Resolve the interrupted Git operation before treating this worktree as normal."}
            </span>
          </div>
        ) : null}
        <div className="stats-grid">
          <div className="stat-card">
            <span>Staged</span>
            <strong>{snapshot.status.staged}</strong>
          </div>
          <div className="stat-card">
            <span>Unstaged</span>
            <strong>{snapshot.status.unstaged}</strong>
          </div>
          <div className="stat-card">
            <span>Untracked</span>
            <strong>{snapshot.status.untracked}</strong>
          </div>
          <div className="stat-card">
            <span>Conflicted</span>
            <strong>{snapshot.status.conflicted}</strong>
          </div>
        </div>
        {snapshot.branchDivergence ? (
          <div className="detail-grid branch-context-grid">
            <div className="stat-card">
              <span>Current Branch</span>
              <strong>{snapshot.branchDivergence.currentBranch}</strong>
            </div>
            <div className="stat-card">
              <span>Tracking</span>
              <strong>{snapshot.branchDivergence.targetBranch}</strong>
            </div>
            <div className="stat-card">
              <span>Ahead</span>
              <strong>{snapshot.branchDivergence.ahead}</strong>
            </div>
            <div className="stat-card">
              <span>Behind</span>
              <strong>{snapshot.branchDivergence.behind}</strong>
            </div>
          </div>
        ) : null}
      </div>

      {snapshot.githubContext ? (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>GitHub Context</h3>
              <p>Match each repository to the GitHub account you want to use by default.</p>
            </div>
            <span className={`badge ${snapshot.githubContext.status}`}>
              {formatGitHubContextStatus(snapshot.githubContext.status)}
            </span>
          </div>
          <div className="detail-grid">
            <div className="stat-card">
              <span>Remote Owner</span>
              <strong>{snapshot.githubContext.owner}</strong>
              <code>{snapshot.githubContext.repoSlug}</code>
            </div>
            <div className="stat-card">
              <span>Active GitHub Account</span>
              <strong>{snapshot.githubContext.activeAccountLogin ?? "None"}</strong>
              <code>{snapshot.githubContext.originUrl}</code>
            </div>
          </div>
          <label className="field repository-account-field">
            <span>Preferred GitHub account for this repository</span>
            <select
              disabled={githubPreferencePending || githubAccounts.length === 0}
              value={snapshot.githubContext.preferredAccountId ?? ""}
              onChange={(event) => {
                if (!event.target.value) {
                  return;
                }

                void onSetPreferredGitHubAccount(event.target.value);
              }}
            >
              <option value="" disabled>
                {githubAccounts.length ? "Select an account" : "No stored accounts"}
              </option>
              {githubAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  @{account.login}
                  {account.isActive ? " (active)" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <div className="detail-grid">
        <div className="panel">
          <div className="panel-header">
            <h3>Branches</h3>
            <p>{snapshot.branches.length} local branches</p>
          </div>
          <ul className="plain-list">
            {snapshot.branches.map((branch) => (
              <li key={branch.name}>
                <div className="list-row">
                  <span>{branch.name}</span>
                  <div className="inline-meta">
                    {branch.upstream ? <span>{branch.upstream}</span> : null}
                    {branch.isCurrent ? <span className="status-pill">Current</span> : null}
                    {!branch.isCurrent ? (
                      <button
                        className="inline-action-button"
                        disabled={branchSwitchPending}
                        onClick={() => void onSwitchBranch(branch.name)}
                        type="button"
                      >
                        Switch
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3>Worktrees</h3>
            <p>{snapshot.worktrees.length} linked trees</p>
          </div>
          <ul className="plain-list">
            {snapshot.worktrees.map((worktree) => (
              <li key={worktree.path}>
                <div className="list-row">
                  <div>
                    <strong>{worktree.branch ?? "detached"}</strong>
                    <code>{worktree.path}</code>
                  </div>
                  <div className="inline-meta">
                    {worktree.isCurrent ? <span className="status-pill">Current</span> : null}
                    {worktree.isLocked ? <span className="badge locked">Locked</span> : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {linkableWorktrees(snapshot, tasks).length ? (
        <div className="panel">
          <div className="panel-header">
            <h3>Link Existing Worktrees</h3>
            <p>Bring externally created branch worktrees into the task workflow.</p>
          </div>
          <div className="repo-list">
            {linkableWorktrees(snapshot, tasks).map((worktree) => (
              <div className="repo-card" key={worktree.path}>
                <div className="repo-card-title-row">
                  <strong>{worktree.branch}</strong>
                  <button
                    className="inline-action-button"
                    disabled={linkWorktreePending}
                    onClick={() => void onLinkWorktree(worktree.path)}
                    type="button"
                  >
                    Link Task
                  </button>
                </div>
                <code>{worktree.path}</code>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function linkableWorktrees(snapshot: RepositorySnapshot, tasks: TaskRecord[]) {
  const linkedPaths = new Set(tasks.map((task) => task.worktreePath));
  return snapshot.worktrees.filter(
    (worktree) => !worktree.isCurrent && Boolean(worktree.branch) && !linkedPaths.has(worktree.path)
  );
}

function formatGitHubContextStatus(status: string): string {
  switch (status) {
    case "preferred-active":
      return "Preferred Active";
    case "preferred-mismatch":
      return "Needs Switch";
    case "owner-match":
      return "Owner Match";
    case "owner-mismatch":
      return "Owner Mismatch";
    case "no-active-account":
      return "No Active Account";
    default:
      return status;
  }
}

function formatOperationKind(kind: string): string {
  switch (kind) {
    case "cherry-pick":
      return "Cherry-pick";
    default:
      return kind.charAt(0).toUpperCase() + kind.slice(1);
  }
}
