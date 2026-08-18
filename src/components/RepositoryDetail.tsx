import type { RepositorySnapshot } from "../types";

type RepositoryDetailProps = {
  snapshot: RepositorySnapshot | null;
  branchSwitchPending: boolean;
  openPending: boolean;
  onSwitchBranch: (branchName: string) => Promise<void>;
  onOpenRepository: () => Promise<void>;
};

export function RepositoryDetail({
  snapshot,
  branchSwitchPending,
  openPending,
  onSwitchBranch,
  onOpenRepository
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
      </div>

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
    </div>
  );
}
