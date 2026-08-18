# GitWharf

GitWharf is a desktop Git client focused on parallel local work.

The current prototype is built with:
- Tauri
- Rust
- React
- TypeScript
- SQLite

## Current Scope

This repository already includes a working milestone-two prototype with:
- local repository registration
- repository status, branch, remote, and worktree inspection
- branch creation
- safe branch switching for the main repo worktree
- task/worktree creation
- linking externally created worktrees into tracked tasks
- task archive and reopen flows
- task-local staging, unstaging, discard, and commit flows
- fetch, pull, and push actions
- staged and unstaged diff viewing
- GitHub compare-link generation for task branches
- open-folder actions for repos and task worktrees
- open-in-editor actions for repos and task worktrees
- persisted Git binary override and default editor settings
- GitHub account foundation with device-flow login state, account switching, and multi-account groundwork

## Product Direction

GitWharf is intended to be a better desktop Git client, not only a worktree tool.

The product thesis is:
- keep everyday Git actions easy
- make parallel work first-class
- treat task worktrees as a normal workflow instead of an advanced edge case
- support developers who move between personal and work Git contexts
- make account switching practical when one desktop app is used across multiple GitHub identities

## Repository Layout

```text
src/          React frontend
src-tauri/    Tauri + Rust backend
```

Important backend files:
- `src-tauri/src/app.rs` command layer
- `src-tauri/src/git.rs` Git operations
- `src-tauri/src/db.rs` SQLite persistence
- `src-tauri/src/github.rs` GitHub auth/device flow
- `src-tauri/src/system.rs` OS handoff helpers

Important frontend files:
- `src/App.tsx` top-level app orchestration
- `src/components/*` UI panels and flows
- `src/lib/api.ts` frontend-to-backend bindings

## Local Development

Requirements:
- Node.js
- npm
- Rust toolchain
- native Git installed

Install frontend dependencies:

```bash
npm install
```

Run the frontend build:

```bash
npm run build
```

Run backend tests:

```bash
cd src-tauri
cargo test
```

Run the Tauri app in development:

```bash
npm run tauri dev
```

## Testing

Current backend coverage includes:
- parser and naming logic tests
- SQLite repository/task persistence test
- real temp-repo Git integration tests for:
  - branch create and switch
  - task worktree create
  - stage and commit flow
  - discard flow
  - file diff generation

Run tests with:

```bash
cd src-tauri
cargo test
```

## GitHub Login

GitWharf currently uses GitHub device flow as the planned desktop login model.

To use it, you need your own GitHub OAuth app client ID with device flow enabled.

Current account support is local-first:
- store multiple GitHub accounts locally
- switch the active account in the app
- prepare the app for personal/work account workflows

This is foundation work, not a complete GitHub integration layer yet.

## Status

As of August 18, 2026, this repo contains a working prototype milestone rather than a polished release.

Major next steps:
- repo-level change handling outside task worktrees
- deeper GitHub-aware actions beyond compare links
- stronger UX polish and onboarding
- conflict-resolution, merge, and rebase flows
