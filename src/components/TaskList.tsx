import type { TaskRecord } from "../types";

type TaskListProps = {
  tasks: TaskRecord[];
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
  pending: boolean;
  onArchive: (taskId: string) => Promise<void>;
  onReopen: (taskId: string) => Promise<void>;
};

export function TaskList({ tasks, selectedTaskId, onSelect, pending, onArchive, onReopen }: TaskListProps) {
  const activeTasks = tasks.filter((task) => task.status !== "archived");
  const archivedTasks = tasks.filter((task) => task.status === "archived");

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>Tasks</h2>
        <p>{activeTasks.length} active</p>
      </div>
      <div className="repo-list">
        {activeTasks.length === 0 ? (
          <div className="empty-state">No tasks created for this repository yet.</div>
        ) : (
          activeTasks.map((task) => (
            <div
              key={task.id}
              className={task.id === selectedTaskId ? "repo-card repo-card-selected" : "repo-card"}
            >
              <div className="repo-card-title-row">
                <button className="task-select-button" onClick={() => onSelect(task.id)} type="button">
                  <strong>{task.title}</strong>
                </button>
                <div className="inline-actions">
                  <span className="status-pill">{task.branchName}</span>
                  <button
                    className="inline-action-button destructive"
                    disabled={pending}
                    onClick={() => void onArchive(task.id)}
                    type="button"
                  >
                    Archive
                  </button>
                </div>
              </div>
              <code>{task.worktreePath}</code>
            </div>
          ))
        )}
        {archivedTasks.length ? (
          <div className="archived-task-section">
            <div className="panel-header compact-header">
              <h3>Archived</h3>
              <p>{archivedTasks.length}</p>
            </div>
            {archivedTasks.map((task) => (
              <div className="repo-card archived-task-card" key={task.id}>
                <div className="repo-card-title-row">
                  <strong>{task.title}</strong>
                  <button
                    className="inline-action-button"
                    disabled={pending}
                    onClick={() => void onReopen(task.id)}
                    type="button"
                  >
                    Reopen
                  </button>
                </div>
                <code>{task.branchName}</code>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
