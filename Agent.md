# GitWharf Agent Instructions

You are working in the `GitWharf` repository.

Rules:
- Read the prompt files from `prompts/`.
- Execute prompts in batches of 5 unless told otherwise.
- For each prompt file, write the result into `prompt_output/`.
- Output file naming rule: if the prompt is `prompts/01-product-vision.md`, write to `prompt_output/01-product-vision.md`.
- Keep outputs concrete and implementation-focused.
- Do not overwrite an existing output file unless explicitly asked; if an output already exists, review it and update it in place only when the task says to refine it.
- After writing each output, quickly self-check that it answers the source prompt completely.
- If a prompt implies assumptions, state them clearly inside the output file.

Expected project context:
- GitWharf is a better desktop Git client.
- It should cover everyday Git operations like fetch, pull, push, branch management, staging, commits, and diffs.
- A key differentiator is better support for parallel work, task-based flows, multiple branches, worktrees, and AI-assisted development sessions.
