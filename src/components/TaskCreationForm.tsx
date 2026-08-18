import { FormEvent, useEffect, useState } from "react";

type TaskCreationFormProps = {
  baseBranch: string | null;
  disabled: boolean;
  onSubmit: (input: { title: string; baseBranch: string | null; branchName: string | null }) => Promise<void>;
};

export function TaskCreationForm({ baseBranch, disabled, onSubmit }: TaskCreationFormProps) {
  const [title, setTitle] = useState("");
  const [branchName, setBranchName] = useState("");
  const [selectedBaseBranch, setSelectedBaseBranch] = useState(baseBranch ?? "");

  useEffect(() => {
    setSelectedBaseBranch(baseBranch ?? "");
  }, [baseBranch]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      return;
    }

    await onSubmit({
      title: title.trim(),
      baseBranch: selectedBaseBranch.trim() || null,
      branchName: branchName.trim() || null
    });

    setTitle("");
    setBranchName("");
  }

  return (
    <form className="panel repo-form" onSubmit={handleSubmit}>
      <div className="panel-header">
        <h2>Create Task</h2>
        <p>Create a dedicated branch and worktree for a parallel stream of work.</p>
      </div>
      <label className="field">
        <span>Task title</span>
        <input
          autoComplete="off"
          disabled={disabled}
          placeholder="Implement task board"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Base branch</span>
        <input
          autoComplete="off"
          disabled={disabled}
          placeholder="main"
          value={selectedBaseBranch}
          onChange={(event) => setSelectedBaseBranch(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Branch name override</span>
        <input
          autoComplete="off"
          disabled={disabled}
          placeholder="task/implement-task-board"
          value={branchName}
          onChange={(event) => setBranchName(event.target.value)}
        />
      </label>
      <button disabled={disabled || !title.trim()} type="submit">
        {disabled ? "Select a repo first" : "Create Task"}
      </button>
    </form>
  );
}
