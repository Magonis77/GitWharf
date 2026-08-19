import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, beforeEach, vi } from "vitest";

import { App } from "./App";
import * as api from "./lib/api";
import type {
  FileDiff,
  GitBinaryStatus,
  GitHubAuthState,
  PullRequestLink,
  RepositoryRecord,
  RepositorySnapshot,
  TaskRecord,
  TaskWorkspaceSnapshot
} from "./types";

vi.mock("./lib/api", () => ({
  archiveTaskValue: vi.fn(),
  commitTaskChanges: vi.fn(),
  createRepositoryBranch: vi.fn(),
  createTask: vi.fn(),
  detectGitBinary: vi.fn(),
  discardTaskPaths: vi.fn(),
  fetchRepositoryRemotes: vi.fn(),
  getAppSettings: vi.fn(),
  getGitHubAuthState: vi.fn(),
  getRepositorySnapshot: vi.fn(),
  getTaskFileDiff: vi.fn(),
  getTaskPullRequestLink: vi.fn(),
  getTaskWorkspaceSnapshot: vi.fn(),
  linkExistingWorktree: vi.fn(),
  listRepositories: vi.fn(),
  listTasks: vi.fn(),
  openExternalUrl: vi.fn(),
  openRepositoryInEditor: vi.fn(),
  openRepositoryInSystem: vi.fn(),
  openTaskWorktreeInEditor: vi.fn(),
  openTaskWorktreeInSystem: vi.fn(),
  pollGitHubDeviceFlow: vi.fn(),
  pullTaskRemote: vi.fn(),
  pushTaskRemote: vi.fn(),
  registerRepository: vi.fn(),
  reopenTaskValue: vi.fn(),
  removeGitHubAccountValue: vi.fn(),
  setActiveGitHubAccountValue: vi.fn(),
  setGitHubClientIdValue: vi.fn(),
  setRepositoryGitHubAccountValue: vi.fn(),
  stageTaskPaths: vi.fn(),
  startGitHubDeviceFlow: vi.fn(),
  switchRepositoryBranch: vi.fn(),
  unstageTaskPaths: vi.fn(),
  updateAppSettings: vi.fn()
}));

describe("App", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("confirm", vi.fn(() => true));
    setupDefaultApiMocks();
  });

  it("loads the first repository and task on app boot", async () => {
    renderApp();

    expect(await screen.findByText("Git ready: git version 2.45.1 at /usr/bin/git")).toBeInTheDocument();
    expect(await screen.findByText("Repository Alpha")).toBeInTheDocument();
    expect(await screen.findByText("Task Alpha")).toBeInTheDocument();
    expect((await screen.findAllByText("feature-alpha")).length).toBeGreaterThan(0);
    expect(await screen.findByText("Owner Match")).toBeInTheDocument();

    await waitFor(() => {
      expect(api.getRepositorySnapshot).toHaveBeenCalledWith("repo-1");
      expect(api.listTasks).toHaveBeenCalledWith("repo-1");
      expect(api.getTaskWorkspaceSnapshot).toHaveBeenCalledWith("task-1");
      expect(api.getTaskPullRequestLink).toHaveBeenCalledWith("task-1");
    });
  });

  it("switches repositories and refreshes repository-scoped queries", async () => {
    renderApp();

    expect(await screen.findByText("Repository Alpha")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Repository Beta/ }));

    expect(await screen.findByText("Repository Beta")).toBeInTheDocument();
    expect(await screen.findByText("Needs Switch")).toBeInTheDocument();

    await waitFor(() => {
      expect(api.getRepositorySnapshot).toHaveBeenCalledWith("repo-2");
      expect(api.listTasks).toHaveBeenCalledWith("repo-2");
    });
  });

  it("routes repository account preference changes through the mutation layer", async () => {
    renderApp();

    const select = await screen.findByRole("combobox");

    fireEvent.change(select, {
      target: { value: "gh-work" }
    });

    await waitFor(() => {
      expect(vi.mocked(api.setRepositoryGitHubAccountValue).mock.calls[0]?.[0]).toEqual({
        repositoryId: "repo-1",
        accountId: "gh-work"
      });
    });
  });

  it("runs the GitHub device flow from the app shell", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Accounts" }));

    const startLoginButton = await screen.findByRole("button", { name: "Start GitHub Login" });

    await waitFor(() => {
      expect(startLoginButton).not.toBeDisabled();
    });

    fireEvent.click(startLoginButton);

    await waitFor(() => {
      expect(api.startGitHubDeviceFlow).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Open Verification" })).not.toBeDisabled();
      expect(screen.getByRole("button", { name: "Check Authorization" })).not.toBeDisabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Open Verification" }));
    fireEvent.click(screen.getByRole("button", { name: "Check Authorization" }));

    await waitFor(() => {
      expect(vi.mocked(api.openExternalUrl).mock.calls[0]?.[0]).toBe("https://github.com/login/device");
      expect(vi.mocked(api.pollGitHubDeviceFlow).mock.calls[0]?.[0]).toEqual({
        deviceCode: "device-code-1"
      });
    });
  });

  it("routes task file actions and diff loading through the app mutations", async () => {
    renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "View Diff" }));

    await waitFor(() => {
      expect(api.getTaskFileDiff).toHaveBeenCalledWith({
        taskId: "task-1",
        path: "src/App.tsx"
      });
    });

    const stageButton = await screen.findByRole("button", { name: "Stage" });
    const discardButton = await screen.findByRole("button", { name: "Discard" });

    await waitFor(() => {
      expect(stageButton).not.toBeDisabled();
      expect(discardButton).not.toBeDisabled();
    });

    fireEvent.click(stageButton);
    fireEvent.click(discardButton);

    await waitFor(() => {
      expect(vi.mocked(api.stageTaskPaths).mock.calls[0]?.[0]).toEqual({
        taskId: "task-1",
        paths: ["src/App.tsx"]
      });
      expect(vi.mocked(api.discardTaskPaths).mock.calls[0]?.[0]).toEqual({
        taskId: "task-1",
        paths: ["src/App.tsx"]
      });
    });
  });

  it("submits commit, fetch, pull, and push actions through the correct app handlers", async () => {
    renderApp();

    fireEvent.change(await screen.findByPlaceholderText("Implement task worktree changes panel"), {
      target: { value: "Implement smoke-tested task actions" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Commit Staged Changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Fetch All" }));
    fireEvent.click(screen.getByRole("button", { name: "Pull Task" }));
    fireEvent.click(screen.getByRole("button", { name: "Push Task" }));

    await waitFor(() => {
      expect(vi.mocked(api.commitTaskChanges).mock.calls[0]?.[0]).toEqual({
        taskId: "task-1",
        message: "Implement smoke-tested task actions"
      });
      expect(vi.mocked(api.fetchRepositoryRemotes).mock.calls[0]?.[0]).toBe("repo-1");
      expect(vi.mocked(api.pullTaskRemote).mock.calls[0]?.[0]).toBe("task-1");
      expect(vi.mocked(api.pushTaskRemote).mock.calls[0]?.[0]).toBe("task-1");
    });
  });

  it("opens repository and task folders through the app-level mutations", async () => {
    renderApp();

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Open Folder" })).toHaveLength(2);
    });

    const openButtons = screen.getAllByRole("button", { name: "Open Folder" });
    fireEvent.click(openButtons[0]);
    fireEvent.click(openButtons[1]);

    await waitFor(() => {
      expect(vi.mocked(api.openTaskWorktreeInSystem).mock.calls[0]?.[0]).toBe("task-1");
      expect(vi.mocked(api.openRepositoryInSystem).mock.calls[0]?.[0]).toBe("repo-1");
    });
  });

  it("archives and reopens tasks through the task list actions", async () => {
    renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));

    await waitFor(() => {
      expect(vi.mocked(api.archiveTaskValue).mock.calls[0]?.[0]).toEqual({
        taskId: "task-1"
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: "Reopen" }));

    await waitFor(() => {
      expect(vi.mocked(api.reopenTaskValue).mock.calls[0]?.[0]).toEqual({
        taskId: "task-1"
      });
    });
  });

  it("saves settings, links external worktrees, and opens editor actions", async () => {
    renderApp();

    fireEvent.click(await screen.findByRole("button", { name: "Settings" }));
    fireEvent.change(await screen.findByPlaceholderText("/opt/homebrew/bin/git"), {
      target: { value: "/custom/git" }
    });
    fireEvent.change(screen.getByPlaceholderText("code -n"), {
      target: { value: "code -n" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Settings" }));

    fireEvent.click(screen.getByRole("button", { name: "Repository" }));
    fireEvent.click(await screen.findByRole("button", { name: "Link Task" }));

    fireEvent.click(screen.getByRole("button", { name: "Workspace" }));
    const openInEditorButtons = await screen.findAllByRole("button", { name: "Open In Editor" });
    fireEvent.click(openInEditorButtons[0]);
    fireEvent.click(openInEditorButtons[1]);

    await waitFor(() => {
      expect(vi.mocked(api.updateAppSettings).mock.calls[0]?.[0]).toEqual({
        gitBinaryPath: "/custom/git",
        defaultEditorCommand: "code -n"
      });
      expect(vi.mocked(api.linkExistingWorktree).mock.calls[0]?.[0]).toEqual({
        repositoryId: "repo-1",
        worktreePath: "/tmp/repository-alpha-linked"
      });
      expect(vi.mocked(api.openTaskWorktreeInEditor).mock.calls[0]?.[0]).toBe("task-1");
      expect(vi.mocked(api.openRepositoryInEditor).mock.calls[0]?.[0]).toBe("repo-1");
    });
  });
});

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false
      },
      mutations: {
        retry: false
      }
    }
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  );
}

function setupDefaultApiMocks() {
  const taskState: Record<string, TaskRecord[]> = {
    all: [taskAlpha()],
    "repo-1": [taskAlpha()],
    "repo-2": []
  };

  vi.mocked(api.detectGitBinary).mockResolvedValue(gitBinaryStatus());
  vi.mocked(api.getAppSettings).mockResolvedValue({
    gitBinaryPath: null,
    defaultEditorCommand: null
  });
  vi.mocked(api.listRepositories).mockResolvedValue(repositories());
  vi.mocked(api.getGitHubAuthState).mockResolvedValue(githubAuthState());
  vi.mocked(api.getRepositorySnapshot).mockImplementation(async (repositoryId: string) =>
    repositorySnapshots()[repositoryId]
  );
  vi.mocked(api.listTasks).mockImplementation(async (repositoryId?: string | null) =>
    taskState[repositoryId ?? "all"] ?? []
  );
  vi.mocked(api.getTaskWorkspaceSnapshot).mockImplementation(async (taskId: string) =>
    taskWorkspaceSnapshots()[taskId]
  );
  vi.mocked(api.getTaskPullRequestLink).mockImplementation(async (taskId: string) =>
    pullRequestLinks()[taskId]
  );
  vi.mocked(api.getTaskFileDiff).mockResolvedValue(fileDiff());
  vi.mocked(api.registerRepository).mockResolvedValue(repositories()[0]);
  vi.mocked(api.createTask).mockResolvedValue(taskState["repo-1"][0]);
  vi.mocked(api.createRepositoryBranch).mockResolvedValue(repositories()[0]);
  vi.mocked(api.switchRepositoryBranch).mockResolvedValue(repositories()[0]);
  vi.mocked(api.openRepositoryInSystem).mockResolvedValue(undefined);
  vi.mocked(api.openRepositoryInEditor).mockResolvedValue(undefined);
  vi.mocked(api.openTaskWorktreeInSystem).mockResolvedValue(undefined);
  vi.mocked(api.openTaskWorktreeInEditor).mockResolvedValue(undefined);
  vi.mocked(api.openExternalUrl).mockResolvedValue(undefined);
  vi.mocked(api.setGitHubClientIdValue).mockResolvedValue(githubAuthState());
  vi.mocked(api.startGitHubDeviceFlow).mockResolvedValue({
    deviceCode: "device-code-1",
    userCode: "ZXCV-BNML",
    verificationUri: "https://github.com/login/device",
    expiresIn: 900,
    interval: 5
  });
  vi.mocked(api.pollGitHubDeviceFlow).mockResolvedValue({
    status: "pending",
    account: null,
    retryAfterSeconds: 5,
    message: "Still waiting for GitHub authorization."
  });
  vi.mocked(api.setActiveGitHubAccountValue).mockResolvedValue(githubAuthState());
  vi.mocked(api.removeGitHubAccountValue).mockResolvedValue(githubAuthState());
  vi.mocked(api.setRepositoryGitHubAccountValue).mockImplementation(
    async ({ repositoryId, accountId }) => ({
      ...repositorySnapshots()[repositoryId],
      githubContext: {
        ...repositorySnapshots()[repositoryId].githubContext!,
        preferredAccountId: accountId,
        preferredAccountLogin: accountId === "gh-work" ? "git-crego" : "magonis77"
      }
    })
  );
  vi.mocked(api.stageTaskPaths).mockResolvedValue(undefined);
  vi.mocked(api.unstageTaskPaths).mockResolvedValue(undefined);
  vi.mocked(api.discardTaskPaths).mockResolvedValue(undefined);
  vi.mocked(api.commitTaskChanges).mockResolvedValue(undefined);
  vi.mocked(api.fetchRepositoryRemotes).mockResolvedValue(undefined);
  vi.mocked(api.pullTaskRemote).mockResolvedValue(undefined);
  vi.mocked(api.pushTaskRemote).mockResolvedValue(undefined);
  vi.mocked(api.archiveTaskValue).mockImplementation(async ({ taskId }) => {
    const task = taskState.all.find((item) => item.id === taskId);

    if (!task) {
      throw new Error(`Unknown task ${taskId}`);
    }

    task.status = "archived";
    taskState["repo-1"][0].status = "archived";

    return { ...task };
  });
  vi.mocked(api.reopenTaskValue).mockImplementation(async ({ taskId }) => {
    const task = taskState.all.find((item) => item.id === taskId);

    if (!task) {
      throw new Error(`Unknown task ${taskId}`);
    }

    task.status = "active";
    taskState["repo-1"][0].status = "active";

    return { ...task };
  });
  vi.mocked(api.linkExistingWorktree).mockResolvedValue({
    id: "task-linked",
    repositoryId: "repo-1",
    title: "Linked Feature",
    branchName: "feature-linked",
    worktreePath: "/tmp/repository-alpha-linked",
    status: "active",
    createdAt: "201"
  });
  vi.mocked(api.updateAppSettings).mockResolvedValue({
    gitBinaryPath: "/custom/git",
    defaultEditorCommand: "code -n"
  });
}

function gitBinaryStatus(): GitBinaryStatus {
  return {
    detected: true,
    version: "git version 2.45.1",
    path: "/usr/bin/git",
    message: "Git is available."
  };
}

function repositories(): RepositoryRecord[] {
  return [
    {
      id: "repo-1",
      displayName: "Repository Alpha",
      path: "/tmp/repository-alpha",
      gitDir: "/tmp/repository-alpha/.git",
      headBranch: "main",
      lastScannedAt: "100"
    },
    {
      id: "repo-2",
      displayName: "Repository Beta",
      path: "/tmp/repository-beta",
      gitDir: "/tmp/repository-beta/.git",
      headBranch: "develop",
      lastScannedAt: "101"
    }
  ];
}

function githubAuthState(): GitHubAuthState {
  return {
    clientId: "Iv1.testclientid",
    accounts: [
      {
        id: "gh-personal",
        login: "magonis77",
        displayName: "Magonis",
        avatarUrl: null,
        isActive: true,
        createdAt: "100"
      },
      {
        id: "gh-work",
        login: "git-crego",
        displayName: "Crego",
        avatarUrl: null,
        isActive: false,
        createdAt: "101"
      }
    ]
  };
}

function repositorySnapshots(): Record<string, RepositorySnapshot> {
  return {
    "repo-1": {
      repository: repositories()[0],
      branches: [
        {
          name: "main",
          isCurrent: true,
          upstream: "origin/main"
        },
        {
          name: "feature-alpha",
          isCurrent: false,
          upstream: null
        }
      ],
      worktrees: [
        {
          path: "/tmp/repository-alpha",
          branch: "main",
          head: "abc123",
          isCurrent: true,
          isLocked: false,
          lockReason: null
        },
        {
          path: "/tmp/repository-alpha-linked",
          branch: "feature-linked",
          head: "fed987",
          isCurrent: false,
          isLocked: false,
          lockReason: null
        }
      ],
      status: {
        staged: 0,
        unstaged: 0,
        untracked: 0,
        conflicted: 0,
        isClean: true
      },
      branchDivergence: {
        currentBranch: "main",
        targetBranch: "origin/main",
        ahead: 0,
        behind: 0
      },
      operationState: null,
      recentCommits: recentCommits("main"),
      remotes: ["origin"],
      githubContext: {
        originUrl: "git@github.com:Magonis77/RepositoryAlpha.git",
        repoSlug: "Magonis77/RepositoryAlpha",
        owner: "Magonis77",
        activeAccountId: "gh-personal",
        activeAccountLogin: "magonis77",
        preferredAccountId: null,
        preferredAccountLogin: null,
        status: "owner-match"
      }
    },
    "repo-2": {
      repository: repositories()[1],
      branches: [
        {
          name: "develop",
          isCurrent: true,
          upstream: "origin/develop"
        }
      ],
      worktrees: [
        {
          path: "/tmp/repository-beta",
          branch: "develop",
          head: "def456",
          isCurrent: true,
          isLocked: false,
          lockReason: null
        }
      ],
      status: {
        staged: 1,
        unstaged: 2,
        untracked: 0,
        conflicted: 0,
        isClean: false
      },
      branchDivergence: {
        currentBranch: "develop",
        targetBranch: "origin/develop",
        ahead: 2,
        behind: 1
      },
      operationState: {
        kind: "merge",
        conflictedFiles: ["src/conflict.ts"]
      },
      recentCommits: recentCommits("develop"),
      remotes: ["origin"],
      githubContext: {
        originUrl: "git@github.com:Company/RepositoryBeta.git",
        repoSlug: "Company/RepositoryBeta",
        owner: "Company",
        activeAccountId: "gh-personal",
        activeAccountLogin: "magonis77",
        preferredAccountId: "gh-work",
        preferredAccountLogin: "git-crego",
        status: "preferred-mismatch"
      }
    }
  };
}

function tasksByRepository(): Record<string, TaskRecord[]> {
  return {
    all: [taskAlpha()],
    "repo-1": [taskAlpha()],
    "repo-2": []
  };
}

function taskAlpha(): TaskRecord {
  return {
    id: "task-1",
    repositoryId: "repo-1",
    title: "Task Alpha",
    branchName: "feature-alpha",
    worktreePath: "/tmp/repository-alpha/.gitwharf-worktrees/feature-alpha",
    status: "active",
    createdAt: "200"
  };
}

function taskWorkspaceSnapshots(): Record<string, TaskWorkspaceSnapshot> {
  return {
    "task-1": {
      task: taskAlpha(),
      status: {
        staged: 1,
        unstaged: 1,
        untracked: 0,
        conflicted: 0,
        isClean: false
      },
      branchDivergence: {
        currentBranch: "feature-alpha",
        targetBranch: "main",
        ahead: 1,
        behind: 0
      },
      operationState: null,
      recentCommits: recentCommits("feature-alpha"),
      changes: [
        {
          path: "src/App.tsx",
          stagedCode: " ",
          unstagedCode: "M",
          isUntracked: false,
          isConflicted: false
        }
      ]
    }
  };
}

function recentCommits(branchName: string) {
  return [
    {
      id: `${branchName}-1`,
      shortId: "abc1234",
      authorName: "Magonis",
      authoredDate: "2026-08-18",
      refs: [branchName, `origin/${branchName}`],
      isHead: true,
      summary: `Latest ${branchName} commit`
    },
    {
      id: `${branchName}-2`,
      shortId: "def5678",
      authorName: "Magonis",
      authoredDate: "2026-08-17",
      refs: [`origin/${branchName}`],
      isHead: false,
      summary: `Previous ${branchName} commit`
    }
  ];
}

function pullRequestLinks(): Record<string, PullRequestLink> {
  return {
    "task-1": {
      provider: "github",
      compareUrl: "https://github.com/Magonis77/RepositoryAlpha/compare/main...feature-alpha?expand=1",
      branchName: "feature-alpha",
      baseBranch: "main"
    }
  };
}

function fileDiff(): FileDiff {
  return {
    path: "src/App.tsx",
    stagedPatch: "",
    unstagedPatch: "@@ -1 +1 @@"
  };
}
