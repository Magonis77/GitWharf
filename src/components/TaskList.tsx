import type { TaskRecord } from "../types";

type TaskListProps = {
  tasks: TaskRecord[];
  selectedTaskId: string | null;
  onSelect: (taskId: string) => void;
};

export function TaskList({ tasks, selectedTaskId, onSelect }: TaskListProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h2>Tasks</h2>
        <p>{tasks.length} active</p>
      </div>
      <div className="repo-list">
        {tasks.length === 0 ? (
          <div className="empty-state">No tasks created for this repository yet.</div>
        ) : (
          tasks.map((task) => (
            <button
              key={task.id}
              className={task.id === selectedTaskId ? "repo-card repo-card-selected" : "repo-card"}
              onClick={() => onSelect(task.id)}
              type="button"
            >
              <div className="repo-card-title-row">
                <strong>{task.title}</strong>
                <span className="status-pill">{task.branchName}</span>
              </div>
              <code>{task.worktreePath}</code>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
