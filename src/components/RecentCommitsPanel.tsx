import type { CommitSummary } from "../types";

type RecentCommitsPanelProps = {
  commits: CommitSummary[];
  title: string;
  subtitle: string;
};

export function RecentCommitsPanel({ commits, title, subtitle }: RecentCommitsPanelProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </div>
      {commits.length === 0 ? (
        <div className="empty-state">No commits available for this selection yet.</div>
      ) : (
        <div className="plain-list">
          {commits.map((commit) => (
            <div className="commit-row" key={commit.id}>
              <div className="commit-graph-marker" aria-hidden="true">
                <span className={commit.isHead ? "commit-dot commit-dot-active" : "commit-dot"} />
              </div>
              <div className="commit-row-main">
                <strong>{commit.summary}</strong>
                {commit.refs.length ? (
                  <div className="commit-ref-list">
                    {commit.isHead ? <span className="commit-ref-badge commit-ref-head">HEAD</span> : null}
                    {commit.refs.map((ref) => (
                      <span className="commit-ref-badge" key={`${commit.id}-${ref}`}>
                        {ref}
                      </span>
                    ))}
                  </div>
                ) : null}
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
  );
}
