import { FormEvent, useState } from "react";
import type { ChangedFile, CommitSummary, FileDiff, TaskWorkspaceSnapshot } from "../types";

type TaskChangesPanelProps = {
  snapshot: TaskWorkspaceSnapshot | null;
  pending: boolean;
  selectedDiffPath: string | null;
  diff: FileDiff | null;
  recentCommits: CommitSummary[];
  onStage: (path: string) => Promise<void>;
  onUnstage: (path: string) => Promise<void>;
  onDiscard: (path: string) => Promise<void>;
  onCommit: (message: string) => Promise<void>;
  onSelectDiff: (path: string) => void;
};

function fileStateLabel(change: ChangedFile): string {
  if (change.isConflicted) {
    return "Conflicted";
  }

  if (change.isUntracked) {
    return "Untracked";
  }

  if (change.stagedCode !== " " && change.unstagedCode !== " ") {
    return "Staged + Modified";
  }

  if (change.stagedCode !== " ") {
    return "Staged";
  }

  if (change.unstagedCode !== " ") {
    return "Modified";
  }

  return "Changed";
}

function formatOperationKind(kind: string): string {
  switch (kind) {
    case "cherry-pick":
      return "Cherry-pick";
    default:
      return kind.charAt(0).toUpperCase() + kind.slice(1);
  }
}

export function TaskChangesPanel({
  snapshot,
  pending,
  selectedDiffPath,
  diff,
  recentCommits,
  onStage,
  onUnstage,
  onDiscard,
  onCommit,
  onSelectDiff
}: TaskChangesPanelProps) {
  const [message, setMessage] = useState("");

  async function handleCommit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!message.trim()) {
      return;
    }

    await onCommit(message.trim());
    setMessage("");
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <h3>Changes</h3>
        <p>Stage files and commit directly from the task worktree.</p>
      </div>
      {!snapshot ? (
        <div className="empty-state">Select a task to inspect and commit its worktree changes.</div>
      ) : (
        <>
          {snapshot.operationState ? (
            <div className="attention-banner">
              <strong>{formatOperationKind(snapshot.operationState.kind)} in progress</strong>
              <span>
                {snapshot.operationState.conflictedFiles.length
                  ? `${snapshot.operationState.conflictedFiles.length} conflicted file(s) must be resolved before continue or abort.`
                  : "This worktree has an interrupted Git operation that needs attention."}
              </span>
            </div>
          ) : null}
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
          <div className="stats-grid task-status-grid">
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
          <div className="changes-workspace">
            <div className="changes-pane">
              <div className="changes-pane-header">
                <div>
                  <h4>Changed Files</h4>
                  <p>{snapshot.changes.length} files in this task worktree</p>
                </div>
              </div>
              <div className="changes-list">
                {snapshot.changes.length === 0 ? (
                  <div className="empty-state">No file changes in this task worktree.</div>
                ) : (
                  snapshot.changes.map((change) => (
                    <div
                      className={selectedDiffPath === change.path ? "change-row change-row-selected" : "change-row"}
                      key={change.path}
                    >
                      <div className="change-row-main">
                        <strong>{change.path}</strong>
                        <span className="status-pill">{fileStateLabel(change)}</span>
                      </div>
                      <div className="inline-meta">
                        <button
                          disabled={pending}
                          onClick={() => onSelectDiff(change.path)}
                          type="button"
                        >
                          {selectedDiffPath === change.path ? "Viewing" : "View Diff"}
                        </button>
                        <code>{change.stagedCode}{change.unstagedCode}</code>
                        <button disabled={pending} onClick={() => onDiscard(change.path)} type="button">
                          Discard
                        </button>
                        {change.stagedCode !== " " ? (
                          <button disabled={pending} onClick={() => onUnstage(change.path)} type="button">
                            Unstage
                          </button>
                        ) : (
                          <button disabled={pending} onClick={() => onStage(change.path)} type="button">
                            Stage
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="changes-detail-pane">
              <div className="diff-panel diff-panel-embedded">
                <div className="panel-header">
                  <h3>Diff</h3>
                  <p>{selectedDiffPath ?? "Select a file to inspect changes"}</p>
                </div>
                {!selectedDiffPath ? (
                  <div className="empty-state">Select a changed file to inspect its staged and unstaged diff.</div>
                ) : !diff ? (
                  <div className="empty-state">Loading diff…</div>
                ) : (
                  <div className="diff-grid">
                    <div className="diff-block">
                      <span className="diff-label">Staged</span>
                      <pre>{diff.stagedPatch || "No staged diff."}</pre>
                    </div>
                    <div className="diff-block">
                      <span className="diff-label">Unstaged</span>
                      <pre>{diff.unstagedPatch || "No unstaged diff."}</pre>
                    </div>
                  </div>
                )}
              </div>
              <div className="commit-sidebar">
                <form className="commit-form commit-form-embedded" onSubmit={handleCommit}>
                  <label className="field">
                    <span>Commit message</span>
                    <input
                      disabled={pending}
                      placeholder="Implement task worktree changes panel"
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                    />
                  </label>
                  <button
                    disabled={pending || !message.trim() || snapshot.status.staged === 0}
                    type="submit"
                  >
                    Commit Staged Changes
                  </button>
                </form>
                <div className="commit-history-card">
                  <div className="panel-header compact-header">
                    <div>
                      <h3>Recent Commits</h3>
                      <p>Latest branch history for this workspace.</p>
                    </div>
                  </div>
                  {recentCommits.length === 0 ? (
                    <div className="empty-state">No commits available for this task yet.</div>
                  ) : (
                    <div className="plain-list">
                      {recentCommits.map((commit) => (
                        <div className="commit-row" key={commit.id}>
                          <div className="commit-row-main">
                            <strong>{commit.summary}</strong>
                            <code>{commit.shortId}</code>
                          </div>
                          <div className="commit-row-meta">
                            <span>{commit.authorName}</span>
                            <span>{commit.authoredDate}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
