import { FormEvent, useEffect, useState } from "react";

type BranchCreationFormProps = {
  baseRef: string | null;
  disabled: boolean;
  onSubmit: (input: {
    branchName: string;
    baseRef: string | null;
    checkout: boolean;
  }) => Promise<void>;
};

export function BranchCreationForm({
  baseRef,
  disabled,
  onSubmit
}: BranchCreationFormProps) {
  const [branchName, setBranchName] = useState("");
  const [selectedBaseRef, setSelectedBaseRef] = useState(baseRef ?? "");
  const [checkout, setCheckout] = useState(false);

  useEffect(() => {
    setSelectedBaseRef(baseRef ?? "");
  }, [baseRef]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!branchName.trim()) {
      return;
    }

    await onSubmit({
      branchName: branchName.trim(),
      baseRef: selectedBaseRef.trim() || null,
      checkout
    });

    setBranchName("");
    setCheckout(false);
  }

  return (
    <form className="panel repo-form" onSubmit={handleSubmit}>
      <div className="panel-header">
        <h2>Create Branch</h2>
        <p>Optionally switch the current repo worktree if it is clean.</p>
      </div>
      <label className="field">
        <span>Branch name</span>
        <input
          autoComplete="off"
          disabled={disabled}
          placeholder="feature/branch-management"
          value={branchName}
          onChange={(event) => setBranchName(event.target.value)}
        />
      </label>
      <label className="field">
        <span>Base ref</span>
        <input
          autoComplete="off"
          disabled={disabled}
          placeholder="main"
          value={selectedBaseRef}
          onChange={(event) => setSelectedBaseRef(event.target.value)}
        />
      </label>
      <label className="checkbox-row">
        <input
          checked={checkout}
          disabled={disabled}
          type="checkbox"
          onChange={(event) => setCheckout(event.target.checked)}
        />
        <span>Switch current repo worktree after creating the branch</span>
      </label>
      <button disabled={disabled || !branchName.trim()} type="submit">
        Create Branch
      </button>
    </form>
  );
}
