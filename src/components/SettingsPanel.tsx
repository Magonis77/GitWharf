import { FormEvent, useEffect, useState } from "react";
import type { AppSettings } from "../types";

type SettingsPanelProps = {
  settings: AppSettings | null;
  pending: boolean;
  onSave: (input: { gitBinaryPath: string | null; defaultEditorCommand: string | null }) => Promise<void>;
};

export function SettingsPanel({ settings, pending, onSave }: SettingsPanelProps) {
  const [gitBinaryPath, setGitBinaryPath] = useState(settings?.gitBinaryPath ?? "");
  const [defaultEditorCommand, setDefaultEditorCommand] = useState(
    settings?.defaultEditorCommand ?? ""
  );

  useEffect(() => {
    setGitBinaryPath(settings?.gitBinaryPath ?? "");
    setDefaultEditorCommand(settings?.defaultEditorCommand ?? "");
  }, [settings?.gitBinaryPath, settings?.defaultEditorCommand]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await onSave({
      gitBinaryPath: gitBinaryPath.trim() || "",
      defaultEditorCommand: defaultEditorCommand.trim() || ""
    });
  }

  return (
    <form className="panel repo-form" onSubmit={handleSubmit}>
      <div className="panel-header">
        <h2>Settings</h2>
        <p>Set the Git binary override and a default editor command for open-in-editor actions.</p>
      </div>
      <label className="field">
        <span>Git binary path override</span>
        <input
          autoComplete="off"
          disabled={pending}
          placeholder="/opt/homebrew/bin/git"
          value={gitBinaryPath}
          onChange={(event) => setGitBinaryPath(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Default editor command</span>
        <input
          autoComplete="off"
          disabled={pending}
          placeholder="code -n"
          value={defaultEditorCommand}
          onChange={(event) => setDefaultEditorCommand(event.target.value)}
        />
      </label>
      <button disabled={pending} type="submit">
        Save Settings
      </button>
    </form>
  );
}
