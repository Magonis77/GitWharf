type RemoteActionsPanelProps = {
  hasRepository: boolean;
  hasTask: boolean;
  pending: boolean;
  onFetch: () => Promise<void>;
  onPull: () => Promise<void>;
  onPush: () => Promise<void>;
};

export function RemoteActionsPanel({
  hasRepository,
  hasTask,
  pending,
  onFetch,
  onPull,
  onPush
}: RemoteActionsPanelProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <h3>Remote Actions</h3>
        <p>Use conservative defaults while the daily Git workflow is still being built out.</p>
      </div>
      <div className="action-row">
        <button disabled={!hasRepository || pending} onClick={() => void onFetch()} type="button">
          Fetch All
        </button>
        <button disabled={!hasTask || pending} onClick={() => void onPull()} type="button">
          Pull Task
        </button>
        <button disabled={!hasTask || pending} onClick={() => void onPush()} type="button">
          Push Task
        </button>
      </div>
    </div>
  );
}
