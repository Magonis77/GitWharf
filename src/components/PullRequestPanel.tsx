import type { GitHubAccount, PullRequestLink } from "../types";

type PullRequestPanelProps = {
  link: PullRequestLink | null;
  loading: boolean;
  activeAccount: GitHubAccount | null;
  openPending: boolean;
  onOpenCompareUrl: (url: string) => Promise<void>;
};

export function PullRequestPanel({
  link,
  loading,
  activeAccount,
  openPending,
  onOpenCompareUrl
}: PullRequestPanelProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h3>Pull Request</h3>
        <p>GitHub-first compare link for the selected task branch.</p>
      </div>
      {loading ? (
        <div className="empty-state">Loading PR link…</div>
      ) : !link ? (
        <div className="empty-state">Select a task with a GitHub remote to build a PR link.</div>
      ) : (
        <div className="pr-panel">
          <div className="stat-card">
            <span>Base</span>
            <strong>{link.baseBranch}</strong>
          </div>
          <div className="stat-card">
            <span>Branch</span>
            <strong>{link.branchName}</strong>
          </div>
          <label className="field">
            <span>Compare URL</span>
            <a className="pr-link" href={link.compareUrl} target="_blank" rel="noreferrer">
              {link.compareUrl}
            </a>
          </label>
          <div className="account-and-actions-row">
            <div className="inline-meta">
              <span>GitHub account</span>
              <strong>{activeAccount ? `@${activeAccount.login}` : "none selected"}</strong>
            </div>
            <button disabled={openPending} onClick={() => void onOpenCompareUrl(link.compareUrl)} type="button">
              Open Compare
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
