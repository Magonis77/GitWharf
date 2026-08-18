import { FormEvent, useState } from "react";

type RepoRegistrationFormProps = {
  onSubmit: (path: string) => Promise<void>;
  pending: boolean;
};

export function RepoRegistrationForm({ onSubmit, pending }: RepoRegistrationFormProps) {
  const [path, setPath] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmed = path.trim();
    if (!trimmed) {
      return;
    }

    await onSubmit(trimmed);
    setPath("");
  }

  return (
    <form className="panel repo-form" onSubmit={handleSubmit}>
      <div className="panel-header">
        <h2>Register Repository</h2>
        <p>Add a local Git repo to GitWharf without changing its files.</p>
      </div>
      <label className="field">
        <span>Repository path</span>
        <input
          autoComplete="off"
          placeholder="/Users/you/code/project"
          value={path}
          onChange={(event) => setPath(event.target.value)}
        />
      </label>
      <button disabled={pending || !path.trim()} type="submit">
        {pending ? "Registering..." : "Register Repo"}
      </button>
    </form>
  );
}
