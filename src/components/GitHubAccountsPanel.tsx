import { FormEvent, useEffect, useState } from "react";
import type {
  GitHubAuthState,
  GitHubDeviceFlowPollResult,
  GitHubDeviceFlowStart
} from "../types";

type GitHubAccountsPanelProps = {
  authState: GitHubAuthState | null;
  deviceFlow: GitHubDeviceFlowStart | null;
  pollResult: GitHubDeviceFlowPollResult | null;
  pending: boolean;
  onSaveClientId: (clientId: string) => Promise<void>;
  onStartLogin: () => Promise<void>;
  onPollLogin: () => Promise<void>;
  onOpenVerificationUrl: (url: string) => Promise<void>;
  onActivateAccount: (accountId: string) => Promise<void>;
  onRemoveAccount: (accountId: string) => Promise<void>;
};

export function GitHubAccountsPanel({
  authState,
  deviceFlow,
  pollResult,
  pending,
  onSaveClientId,
  onStartLogin,
  onPollLogin,
  onOpenVerificationUrl,
  onActivateAccount,
  onRemoveAccount
}: GitHubAccountsPanelProps) {
  const [clientId, setClientId] = useState(authState?.clientId ?? "");
  const activeAccount = authState?.accounts.find((account) => account.isActive) ?? null;

  useEffect(() => {
    setClientId(authState?.clientId ?? "");
  }, [authState?.clientId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clientId.trim()) {
      return;
    }

    await onSaveClientId(clientId.trim());
  }

  return (
    <div className="panel">
      <div className="panel-header">
        <h3>GitHub Accounts</h3>
        <p>Device-flow login and local account switching for personal and work GitHub identities.</p>
      </div>
      <div className="account-summary-card">
        {activeAccount ? (
          <>
            <span className="eyebrow">Active Account</span>
            <strong>{activeAccount.displayName || activeAccount.login}</strong>
            <code>@{activeAccount.login}</code>
          </>
        ) : (
          <>
            <span className="eyebrow">Active Account</span>
            <strong>No active GitHub account</strong>
            <p className="helper-text">Sign in once and switch between personal and work identities locally.</p>
          </>
        )}
      </div>
      <form className="repo-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>GitHub OAuth App Client ID</span>
          <input
            autoComplete="off"
            disabled={pending}
            placeholder="Iv1.0123456789abcdef"
            value={clientId}
            onChange={(event) => setClientId(event.target.value)}
          />
        </label>
        <div className="action-row">
          <button disabled={pending || !clientId.trim()} type="submit">
            Save Client ID
          </button>
          <button
            disabled={pending || !authState?.clientId}
            onClick={() => void onStartLogin()}
            type="button"
          >
            Start GitHub Login
          </button>
          <button
            disabled={pending || !deviceFlow}
            onClick={() => void onPollLogin()}
            type="button"
          >
            Check Authorization
          </button>
          <button
            disabled={pending || !deviceFlow}
            onClick={() => (deviceFlow ? void onOpenVerificationUrl(deviceFlow.verificationUri) : undefined)}
            type="button"
          >
            Open Verification
          </button>
        </div>
      </form>

      {deviceFlow ? (
        <div className="device-flow-panel">
          <div className="stat-card">
            <span>User code</span>
            <strong>{deviceFlow.userCode}</strong>
          </div>
          <label className="field">
            <span>Verification URL</span>
            <a className="pr-link" href={deviceFlow.verificationUri} rel="noreferrer" target="_blank">
              {deviceFlow.verificationUri}
            </a>
          </label>
          <p className="helper-text">
            Enter the code above at the GitHub verification URL, then click `Check Authorization`.
          </p>
        </div>
      ) : null}

      {pollResult?.message ? <div className="empty-state">{pollResult.message}</div> : null}

      <div className="repo-list">
        {authState?.accounts.length ? (
          authState.accounts.map((account) => (
            <div className="repo-card" key={account.id}>
              <div className="repo-card-title-row">
                <strong>{account.displayName || account.login}</strong>
                {account.isActive ? (
                  <span className="status-pill">Active</span>
                ) : (
                  <div className="inline-actions">
                    <button
                      className="inline-action-button"
                      disabled={pending}
                      onClick={() => void onActivateAccount(account.id)}
                      type="button"
                    >
                      Use Account
                    </button>
                    <button
                      className="inline-action-button destructive"
                      disabled={pending}
                      onClick={() => void onRemoveAccount(account.id)}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
              <code>@{account.login}</code>
              {account.isActive ? (
                <div className="inline-actions">
                  <button
                    className="inline-action-button destructive"
                    disabled={pending}
                    onClick={() => void onRemoveAccount(account.id)}
                    type="button"
                  >
                    Sign Out
                  </button>
                </div>
              ) : null}
            </div>
          ))
        ) : (
          <div className="empty-state">No GitHub accounts stored yet.</div>
        )}
      </div>
    </div>
  );
}
