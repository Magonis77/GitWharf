import type { RepositoryRecord } from "../types";

type RepositoryListProps = {
  repositories: RepositoryRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

export function RepositoryList({ repositories, selectedId, onSelect }: RepositoryListProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h2>Repositories</h2>
        <p>{repositories.length} registered</p>
      </div>
      <div className="repo-list">
        {repositories.length === 0 ? (
          <div className="empty-state">No repositories registered yet.</div>
        ) : (
          repositories.map((repository) => (
            <button
              key={repository.id}
              className={repository.id === selectedId ? "repo-card repo-card-selected" : "repo-card"}
              onClick={() => onSelect(repository.id)}
              type="button"
            >
              <div className="repo-card-title-row">
                <strong>{repository.displayName}</strong>
                <span className="status-pill">{repository.headBranch ?? "detached"}</span>
              </div>
              <code>{repository.path}</code>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
