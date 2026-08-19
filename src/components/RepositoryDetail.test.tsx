import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RepositoryDetail } from "./RepositoryDetail";
import type { GitHubAccount, RepositorySnapshot } from "../types";

describe("RepositoryDetail", () => {
  it("shows GitHub context and forwards preferred account changes", () => {
    const onSetPreferredGitHubAccount = vi.fn().mockResolvedValue(undefined);

    render(
      <RepositoryDetail
        snapshot={buildSnapshot()}
        tasks={[]}
        githubAccounts={buildAccounts()}
        branchSwitchPending={false}
        openPending={false}
        openEditorPending={false}
        githubPreferencePending={false}
        linkWorktreePending={false}
        onSwitchBranch={vi.fn().mockResolvedValue(undefined)}
        onOpenRepository={vi.fn().mockResolvedValue(undefined)}
        onOpenInEditor={vi.fn().mockResolvedValue(undefined)}
        onSetPreferredGitHubAccount={onSetPreferredGitHubAccount}
        onLinkWorktree={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(screen.getByText("GitHub Context")).toBeInTheDocument();
    expect(screen.getByText("Needs Switch")).toBeInTheDocument();
    expect(screen.getByText("Magonis77")).toBeInTheDocument();
    expect(screen.getByText("Rebase in progress")).toBeInTheDocument();
    expect(screen.getAllByText("origin/main").length).toBeGreaterThan(0);
    expect(screen.getByText("Behind")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "gh-personal" }
    });

    expect(onSetPreferredGitHubAccount).toHaveBeenCalledWith("gh-personal");
  });

  it("renders the empty state when no repository is selected", () => {
    render(
      <RepositoryDetail
        snapshot={null}
        tasks={[]}
        githubAccounts={[]}
        branchSwitchPending={false}
        openPending={false}
        openEditorPending={false}
        githubPreferencePending={false}
        linkWorktreePending={false}
        onSwitchBranch={vi.fn().mockResolvedValue(undefined)}
        onOpenRepository={vi.fn().mockResolvedValue(undefined)}
        onOpenInEditor={vi.fn().mockResolvedValue(undefined)}
        onSetPreferredGitHubAccount={vi.fn().mockResolvedValue(undefined)}
        onLinkWorktree={vi.fn().mockResolvedValue(undefined)}
      />
    );

    expect(
      screen.getByText("Select a repository to inspect its branches, worktrees, and status.")
    ).toBeInTheDocument();
  });
});

function buildAccounts(): GitHubAccount[] {
  return [
    {
      id: "gh-personal",
      login: "magonis77",
      displayName: "Magonis",
      avatarUrl: null,
      isActive: false,
      createdAt: "100"
    },
    {
      id: "gh-work",
      login: "git-crego",
      displayName: "Crego",
      avatarUrl: null,
      isActive: true,
      createdAt: "101"
    }
  ];
}

function buildSnapshot(): RepositorySnapshot {
  return {
    repository: {
      id: "repo-1",
      displayName: "GitWharf",
      path: "/tmp/GitWharf",
      gitDir: "/tmp/GitWharf/.git",
      headBranch: "main",
      lastScannedAt: "100"
    },
    branches: [
      {
        name: "main",
        isCurrent: true,
        upstream: "origin/main"
      }
    ],
    worktrees: [
      {
        path: "/tmp/GitWharf",
        branch: "main",
        head: "abc123",
        isCurrent: true,
        isLocked: false,
        lockReason: null
      }
    ],
    status: {
      staged: 0,
      unstaged: 1,
      untracked: 0,
      conflicted: 0,
      isClean: false
    },
    branchDivergence: {
      currentBranch: "main",
      targetBranch: "origin/main",
      ahead: 1,
      behind: 2
    },
    operationState: {
      kind: "rebase",
      conflictedFiles: ["src/App.tsx"]
    },
    recentCommits: [
      {
        id: "commit-1",
        shortId: "abc1234",
        authorName: "Magonis",
        authoredDate: "2026-08-18",
        refs: ["main", "origin/main"],
        isHead: true,
        summary: "Add compact history panel"
      }
    ],
    remotes: ["origin"],
    githubContext: {
      originUrl: "git@github.com:Magonis77/GitWharf.git",
      repoSlug: "Magonis77/GitWharf",
      owner: "Magonis77",
      activeAccountId: "gh-work",
      activeAccountLogin: "git-crego",
      preferredAccountId: "gh-work",
      preferredAccountLogin: "git-crego",
      status: "preferred-mismatch"
    }
  };
}
