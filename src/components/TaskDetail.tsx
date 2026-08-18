import type { TaskRecord } from "../types";

type TaskDetailProps = {
  task: TaskRecord | null;
  openPending: boolean;
  onOpenWorktree: () => Promise<void>;
};

export function TaskDetail({ task, openPending, onOpenWorktree }: TaskDetailProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Task Worktree</h3>
          <p>GitWharf-created branch workspace</p>
        </div>
        <button
          className="inline-action-button"
          disabled={!task || openPending}
          onClick={() => void onOpenWorktree()}
          type="button"
        >
          Open Folder
        </button>
      </div>
      {!task ? (
        <div className="empty-state">Select a task to inspect its linked worktree.</div>
      ) : (
        <div className="task-detail-grid">
          <div className="stat-card">
            <span>Title</span>
            <strong>{task.title}</strong>
          </div>
          <div className="stat-card">
            <span>Branch</span>
            <strong>{task.branchName}</strong>
          </div>
          <div className="stat-card stat-card-wide">
            <span>Worktree path</span>
            <code>{task.worktreePath}</code>
          </div>
          <div className="stat-card">
            <span>Status</span>
            <strong>{task.status}</strong>
          </div>
        </div>
      )}
    </div>
  );
}
