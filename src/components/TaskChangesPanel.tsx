import { FormEvent, useState } from "react";
import type { ChangedFile, FileDiff, TaskWorkspaceSnapshot } from "../types";

type TaskChangesPanelProps = {
  snapshot: TaskWorkspaceSnapshot | null;
  pending: boolean;
  selectedDiffPath: string | null;
  diff: FileDiff | null;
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
          <div className="changes-list">
            {snapshot.changes.length === 0 ? (
              <div className="empty-state">No file changes in this task worktree.</div>
            ) : (
              snapshot.changes.map((change) => (
                <div className="change-row" key={change.path}>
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
          {selectedDiffPath ? (
            <div className="diff-panel">
              <div className="panel-header">
                <h3>Diff</h3>
                <p>{selectedDiffPath}</p>
              </div>
              {!diff ? (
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
          ) : null}
          <form className="commit-form" onSubmit={handleCommit}>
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
        </>
      )}
    </div>
  );
}
