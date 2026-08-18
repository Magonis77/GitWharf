import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  archiveTaskValue,
  commitTaskChanges,
  createRepositoryBranch,
  createTask,
  detectGitBinary,
  discardTaskPaths,
  fetchRepositoryRemotes,
  getAppSettings,
  getGitHubAuthState,
  getRepositorySnapshot,
  getTaskFileDiff,
  getTaskPullRequestLink,
  getTaskWorkspaceSnapshot,
  linkExistingWorktree,
  openExternalUrl,
  openRepositoryInEditor,
  listRepositories,
  listTasks,
  openRepositoryInSystem,
  openTaskWorktreeInEditor,
  openTaskWorktreeInSystem,
  pollGitHubDeviceFlow,
  pullTaskRemote,
  pushTaskRemote,
  registerRepository,
  reopenTaskValue,
  removeGitHubAccountValue,
  setActiveGitHubAccountValue,
  setGitHubClientIdValue,
  setRepositoryGitHubAccountValue,
  stageTaskPaths,
  startGitHubDeviceFlow,
  switchRepositoryBranch,
  unstageTaskPaths,
  updateAppSettings
} from "./lib/api";
import { BranchCreationForm } from "./components/BranchCreationForm";
import { GitHubAccountsPanel } from "./components/GitHubAccountsPanel";
import { PullRequestPanel } from "./components/PullRequestPanel";
import { RecentCommitsPanel } from "./components/RecentCommitsPanel";
import { RepoRegistrationForm } from "./components/RepoRegistrationForm";
import { RemoteActionsPanel } from "./components/RemoteActionsPanel";
import { RepositoryDetail } from "./components/RepositoryDetail";
import { RepositoryList } from "./components/RepositoryList";
import { SettingsPanel } from "./components/SettingsPanel";
import { TaskCreationForm } from "./components/TaskCreationForm";
import { TaskChangesPanel } from "./components/TaskChangesPanel";
import { TaskDetail } from "./components/TaskDetail";
import { TaskList } from "./components/TaskList";
import type { GitHubDeviceFlowPollResult, GitHubDeviceFlowStart } from "./types";

export function App() {
  const queryClient = useQueryClient();
  const [activeView, setActiveView] = useState<"workspace" | "repository" | "accounts" | "settings">(
    "workspace"
  );
  const [selectedRepositoryId, setSelectedRepositoryId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedDiffPath, setSelectedDiffPath] = useState<string | null>(null);
  const [deviceFlow, setDeviceFlow] = useState<GitHubDeviceFlowStart | null>(null);
  const [deviceFlowPollResult, setDeviceFlowPollResult] = useState<GitHubDeviceFlowPollResult | null>(null);

  const gitQuery = useQuery({
    queryKey: ["git-binary"],
    queryFn: detectGitBinary
  });

  const repositoriesQuery = useQuery({
    queryKey: ["repositories"],
    queryFn: listRepositories
  });

  const githubAuthQuery = useQuery({
    queryKey: ["github-auth"],
    queryFn: getGitHubAuthState
  });

  const settingsQuery = useQuery({
    queryKey: ["app-settings"],
    queryFn: getAppSettings
  });

  useEffect(() => {
    if (!selectedRepositoryId && repositoriesQuery.data?.[0]) {
      setSelectedRepositoryId(repositoriesQuery.data[0].id);
    }
  }, [repositoriesQuery.data, selectedRepositoryId]);

  const snapshotQuery = useQuery({
    queryKey: ["repository-snapshot", selectedRepositoryId],
    queryFn: () => getRepositorySnapshot(selectedRepositoryId as string),
    enabled: Boolean(selectedRepositoryId)
  });

  const tasksQuery = useQuery({
    queryKey: ["tasks", selectedRepositoryId],
    queryFn: () => listTasks(selectedRepositoryId),
    enabled: Boolean(selectedRepositoryId)
  });

  const taskWorkspaceQuery = useQuery({
    queryKey: ["task-workspace", selectedTaskId],
    queryFn: () => getTaskWorkspaceSnapshot(selectedTaskId as string),
    enabled: Boolean(selectedTaskId)
  });

  const taskDiffQuery = useQuery({
    queryKey: ["task-diff", selectedTaskId, selectedDiffPath],
    queryFn: () =>
      getTaskFileDiff({
        taskId: selectedTaskId as string,
        path: selectedDiffPath as string
      }),
    enabled: Boolean(selectedTaskId && selectedDiffPath)
  });

  const taskPullRequestQuery = useQuery({
    queryKey: ["task-pr-link", selectedTaskId],
    queryFn: () => getTaskPullRequestLink(selectedTaskId as string),
    enabled: Boolean(selectedTaskId)
  });

  const registerMutation = useMutation({
    mutationFn: registerRepository,
    onSuccess: async (repository) => {
      await queryClient.invalidateQueries({ queryKey: ["repositories"] });
      setSelectedRepositoryId(repository.id);
    }
  });

  useEffect(() => {
    if (!selectedTaskId && tasksQuery.data?.[0]) {
      setSelectedTaskId(tasksQuery.data[0].id);
    }
  }, [selectedTaskId, tasksQuery.data]);

  useEffect(() => {
    setSelectedTaskId(null);
  }, [selectedRepositoryId]);

  useEffect(() => {
    setSelectedDiffPath(null);
  }, [selectedTaskId]);

  const createTaskMutation = useMutation({
    mutationFn: createTask,
    onSuccess: async (task) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tasks", selectedRepositoryId] }),
        queryClient.invalidateQueries({ queryKey: ["repository-snapshot", selectedRepositoryId] })
      ]);
      setSelectedTaskId(task.id);
    }
  });

  const createBranchMutation = useMutation({
    mutationFn: createRepositoryBranch,
    onSuccess: async (repository) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["repositories"] }),
        queryClient.invalidateQueries({ queryKey: ["repository-snapshot", repository.id] })
      ]);
      setSelectedRepositoryId(repository.id);
    }
  });

  const switchBranchMutation = useMutation({
    mutationFn: switchRepositoryBranch,
    onSuccess: async (repository) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["repositories"] }),
        queryClient.invalidateQueries({ queryKey: ["repository-snapshot", repository.id] })
      ]);
      setSelectedRepositoryId(repository.id);
    }
  });

  const openRepositoryMutation = useMutation({
    mutationFn: openRepositoryInSystem
  });

  const openRepositoryInEditorMutation = useMutation({
    mutationFn: openRepositoryInEditor
  });

  const openTaskMutation = useMutation({
    mutationFn: openTaskWorktreeInSystem
  });

  const openTaskInEditorMutation = useMutation({
    mutationFn: openTaskWorktreeInEditor
  });

  const openExternalUrlMutation = useMutation({
    mutationFn: openExternalUrl
  });

  const setGitHubClientIdMutation = useMutation({
    mutationFn: setGitHubClientIdValue,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["github-auth"] });
    }
  });

  const startGitHubLoginMutation = useMutation({
    mutationFn: startGitHubDeviceFlow,
    onSuccess: (flow) => {
      setDeviceFlow(flow);
      setDeviceFlowPollResult(null);
    }
  });

  const pollGitHubLoginMutation = useMutation({
    mutationFn: pollGitHubDeviceFlow,
    onSuccess: async (result) => {
      setDeviceFlowPollResult(result);
      if (result.status === "authorized") {
        await queryClient.invalidateQueries({ queryKey: ["github-auth"] });
      }
    }
  });

  const setActiveGitHubAccountMutation = useMutation({
    mutationFn: setActiveGitHubAccountValue,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["github-auth"] });
    }
  });

  const removeGitHubAccountMutation = useMutation({
    mutationFn: removeGitHubAccountValue,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["github-auth"] });
    }
  });

  const setRepositoryGitHubAccountMutation = useMutation({
    mutationFn: setRepositoryGitHubAccountValue,
    onSuccess: async (snapshot) => {
      await queryClient.invalidateQueries({ queryKey: ["github-auth"] });
      queryClient.setQueryData(["repository-snapshot", snapshot.repository.id], snapshot);
    }
  });

  const archiveTaskMutation = useMutation({
    mutationFn: archiveTaskValue,
    onSuccess: refreshTaskState
  });

  const reopenTaskMutation = useMutation({
    mutationFn: reopenTaskValue,
    onSuccess: refreshTaskState
  });

  const linkExistingWorktreeMutation = useMutation({
    mutationFn: linkExistingWorktree,
    onSuccess: refreshTaskState
  });

  const updateSettingsMutation = useMutation({
    mutationFn: updateAppSettings,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["app-settings"] }),
        queryClient.invalidateQueries({ queryKey: ["git-binary"] })
      ]);
    }
  });

  async function refreshTaskState() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tasks", selectedRepositoryId] }),
      queryClient.invalidateQueries({ queryKey: ["repository-snapshot", selectedRepositoryId] }),
      queryClient.invalidateQueries({ queryKey: ["task-workspace", selectedTaskId] }),
      queryClient.invalidateQueries({ queryKey: ["task-diff", selectedTaskId, selectedDiffPath] })
    ]);
  }

  const stageMutation = useMutation({
    mutationFn: stageTaskPaths,
    onSuccess: refreshTaskState
  });

  const unstageMutation = useMutation({
    mutationFn: unstageTaskPaths,
    onSuccess: refreshTaskState
  });

  const discardMutation = useMutation({
    mutationFn: discardTaskPaths,
    onSuccess: refreshTaskState
  });

  const commitMutation = useMutation({
    mutationFn: commitTaskChanges,
    onSuccess: refreshTaskState
  });

  const fetchMutation = useMutation({
    mutationFn: fetchRepositoryRemotes,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["repository-snapshot", selectedRepositoryId] });
    }
  });

  const pullMutation = useMutation({
    mutationFn: pullTaskRemote,
    onSuccess: refreshTaskState
  });

  const pushMutation = useMutation({
    mutationFn: pushTaskRemote,
    onSuccess: refreshTaskState
  });

  const headerStatus = useMemo(() => {
    if (gitQuery.isLoading) {
      return "Checking Git environment...";
    }

    if (gitQuery.isError) {
      return "Unable to inspect the Git environment.";
    }

    if (!gitQuery.data?.detected) {
      return gitQuery.data?.message ?? "Git not detected.";
    }

    return `Git ready: ${gitQuery.data.version} at ${gitQuery.data.path}`;
  }, [gitQuery.data, gitQuery.isError, gitQuery.isLoading]);

  const selectedTask = tasksQuery.data?.find((task) => task.id === selectedTaskId) ?? null;
  const activeGitHubAccount =
    githubAuthQuery.data?.accounts.find((account) => account.isActive) ?? null;
  const repositoryCount = repositoriesQuery.data?.length ?? 0;
  const activeTaskCount = tasksQuery.data?.filter((task) => task.status !== "archived").length ?? 0;
  const currentSnapshot = snapshotQuery.data ?? null;
  const visibleCommits =
    taskWorkspaceQuery.data?.recentCommits ?? currentSnapshot?.recentCommits ?? [];
  const workspacePending =
    stageMutation.isPending ||
    unstageMutation.isPending ||
    discardMutation.isPending ||
    commitMutation.isPending ||
    fetchMutation.isPending ||
    pullMutation.isPending ||
    pushMutation.isPending ||
    taskDiffQuery.isFetching ||
    taskWorkspaceQuery.isFetching;

  return (
    <div className="app-frame">
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand-block">
            <span className="eyebrow">GitWharf</span>
            <h1>Modern Git desktop, built for parallel work</h1>
            <p>{headerStatus}</p>
          </div>
          <div className="sidebar-summary">
            <div className="sidebar-summary-card">
              <span>Repositories</span>
              <strong>{repositoryCount}</strong>
            </div>
            <div className="sidebar-summary-card">
              <span>Active Tasks</span>
              <strong>{activeTaskCount}</strong>
            </div>
            <div className="sidebar-summary-card">
              <span>Current Branch</span>
              <strong>{selectedTask?.branchName ?? currentSnapshot?.repository.headBranch ?? "none"}</strong>
            </div>
          </div>
          <RepositoryList
            repositories={repositoriesQuery.data ?? []}
            selectedId={selectedRepositoryId}
            onSelect={setSelectedRepositoryId}
          />
          <TaskList
            tasks={tasksQuery.data ?? []}
            selectedTaskId={selectedTaskId}
            onSelect={setSelectedTaskId}
            pending={archiveTaskMutation.isPending || reopenTaskMutation.isPending}
            onArchive={async (taskId) => {
              await archiveTaskMutation.mutateAsync({ taskId });
            }}
            onReopen={async (taskId) => {
              await reopenTaskMutation.mutateAsync({ taskId });
            }}
          />
        </aside>
        <main className="main-pane">
        <div className="page-header">
          <div>
            <span className="eyebrow">Desktop Preview</span>
            <h2>Windowed workspace with clear Git actions</h2>
            <p className="page-subtitle">
              Keep diffs, commits, pushes, repository context, and account switching one click away.
            </p>
          </div>
          <div className="header-actions">
            {snapshotQuery.isFetching ? <span className="status-pill">Refreshing…</span> : null}
            <button
              className={activeView === "workspace" ? "tab-button tab-button-active" : "tab-button"}
              onClick={() => setActiveView("workspace")}
              type="button"
            >
              Workspace
            </button>
            <button
              className={activeView === "repository" ? "tab-button tab-button-active" : "tab-button"}
              onClick={() => setActiveView("repository")}
              type="button"
            >
              Repository
            </button>
            <button
              className={activeView === "accounts" ? "tab-button tab-button-active" : "tab-button"}
              onClick={() => setActiveView("accounts")}
              type="button"
            >
              Accounts
            </button>
            <button
              className={activeView === "settings" ? "tab-button tab-button-active" : "tab-button"}
              onClick={() => setActiveView("settings")}
              type="button"
            >
              Settings
            </button>
          </div>
        </div>
        {registerMutation.isError ? (
          <div className="error-banner">
            {(registerMutation.error as Error).message}
          </div>
        ) : null}
        {repositoriesQuery.isError ? (
          <div className="error-banner">
            {(repositoriesQuery.error as Error).message}
          </div>
        ) : null}
        {githubAuthQuery.isError ? (
          <div className="error-banner">
            {(githubAuthQuery.error as Error).message}
          </div>
        ) : null}
        {settingsQuery.isError ? (
          <div className="error-banner">
            {(settingsQuery.error as Error).message}
          </div>
        ) : null}
        {snapshotQuery.isError ? (
          <div className="error-banner">
            {(snapshotQuery.error as Error).message}
          </div>
        ) : null}
        {tasksQuery.isError ? (
          <div className="error-banner">
            {(tasksQuery.error as Error).message}
          </div>
        ) : null}
        {createTaskMutation.isError ? (
          <div className="error-banner">
            {(createTaskMutation.error as Error).message}
          </div>
        ) : null}
        {createBranchMutation.isError ? (
          <div className="error-banner">
            {(createBranchMutation.error as Error).message}
          </div>
        ) : null}
        {switchBranchMutation.isError ? (
          <div className="error-banner">
            {(switchBranchMutation.error as Error).message}
          </div>
        ) : null}
        {openRepositoryMutation.isError ? (
          <div className="error-banner">
            {(openRepositoryMutation.error as Error).message}
          </div>
        ) : null}
        {openRepositoryInEditorMutation.isError ? (
          <div className="error-banner">
            {(openRepositoryInEditorMutation.error as Error).message}
          </div>
        ) : null}
        {openTaskMutation.isError ? (
          <div className="error-banner">
            {(openTaskMutation.error as Error).message}
          </div>
        ) : null}
        {openTaskInEditorMutation.isError ? (
          <div className="error-banner">
            {(openTaskInEditorMutation.error as Error).message}
          </div>
        ) : null}
        {setGitHubClientIdMutation.isError ? (
          <div className="error-banner">
            {(setGitHubClientIdMutation.error as Error).message}
          </div>
        ) : null}
        {startGitHubLoginMutation.isError ? (
          <div className="error-banner">
            {(startGitHubLoginMutation.error as Error).message}
          </div>
        ) : null}
        {pollGitHubLoginMutation.isError ? (
          <div className="error-banner">
            {(pollGitHubLoginMutation.error as Error).message}
          </div>
        ) : null}
        {setActiveGitHubAccountMutation.isError ? (
          <div className="error-banner">
            {(setActiveGitHubAccountMutation.error as Error).message}
          </div>
        ) : null}
        {removeGitHubAccountMutation.isError ? (
          <div className="error-banner">
            {(removeGitHubAccountMutation.error as Error).message}
          </div>
        ) : null}
        {openExternalUrlMutation.isError ? (
          <div className="error-banner">
            {(openExternalUrlMutation.error as Error).message}
          </div>
        ) : null}
        {setRepositoryGitHubAccountMutation.isError ? (
          <div className="error-banner">
            {(setRepositoryGitHubAccountMutation.error as Error).message}
          </div>
        ) : null}
        {archiveTaskMutation.isError ? (
          <div className="error-banner">
            {(archiveTaskMutation.error as Error).message}
          </div>
        ) : null}
        {reopenTaskMutation.isError ? (
          <div className="error-banner">
            {(reopenTaskMutation.error as Error).message}
          </div>
        ) : null}
        {linkExistingWorktreeMutation.isError ? (
          <div className="error-banner">
            {(linkExistingWorktreeMutation.error as Error).message}
          </div>
        ) : null}
        {updateSettingsMutation.isError ? (
          <div className="error-banner">
            {(updateSettingsMutation.error as Error).message}
          </div>
        ) : null}
        {taskWorkspaceQuery.isError ? (
          <div className="error-banner">
            {(taskWorkspaceQuery.error as Error).message}
          </div>
        ) : null}
        {taskDiffQuery.isError ? (
          <div className="error-banner">
            {(taskDiffQuery.error as Error).message}
          </div>
        ) : null}
        {taskPullRequestQuery.isError ? (
          <div className="error-banner">
            {(taskPullRequestQuery.error as Error).message}
          </div>
        ) : null}
        {stageMutation.isError ? (
          <div className="error-banner">
            {(stageMutation.error as Error).message}
          </div>
        ) : null}
        {unstageMutation.isError ? (
          <div className="error-banner">
            {(unstageMutation.error as Error).message}
          </div>
        ) : null}
        {discardMutation.isError ? (
          <div className="error-banner">
            {(discardMutation.error as Error).message}
          </div>
        ) : null}
        {commitMutation.isError ? (
          <div className="error-banner">
            {(commitMutation.error as Error).message}
          </div>
        ) : null}
        {fetchMutation.isError ? (
          <div className="error-banner">
            {(fetchMutation.error as Error).message}
          </div>
        ) : null}
        {pullMutation.isError ? (
          <div className="error-banner">
            {(pullMutation.error as Error).message}
          </div>
        ) : null}
        {pushMutation.isError ? (
          <div className="error-banner">
            {(pushMutation.error as Error).message}
          </div>
        ) : null}
        {activeView === "workspace" ? (
          <>
            <div className="hero-strip">
              <div className="hero-card">
                <span>Selected Repository</span>
                <strong>{currentSnapshot?.repository.displayName ?? "None selected"}</strong>
                <p>{currentSnapshot?.repository.path ?? "Choose a repository from the left rail."}</p>
              </div>
              <div className="hero-card">
                <span>Selected Task</span>
                <strong>{selectedTask?.title ?? "No task selected"}</strong>
                <p>{selectedTask?.branchName ?? "Pick or create a task to start working."}</p>
              </div>
              <div className="hero-card">
                <span>Remote Actions</span>
                <p>Fetch, pull, push, diff review, and commit are grouped below in one workspace.</p>
              </div>
            </div>
            <div className="workspace-grid">
              <div className="workspace-column workspace-column-wide">
                <RemoteActionsPanel
                  hasRepository={Boolean(selectedRepositoryId)}
                  hasTask={Boolean(selectedTaskId)}
                  pending={fetchMutation.isPending || pullMutation.isPending || pushMutation.isPending}
                  onFetch={async () => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await fetchMutation.mutateAsync(selectedRepositoryId);
                  }}
                  onPull={async () => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await pullMutation.mutateAsync(selectedTaskId);
                  }}
                  onPush={async () => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await pushMutation.mutateAsync(selectedTaskId);
                  }}
                />
                <TaskChangesPanel
                  snapshot={taskWorkspaceQuery.data ?? null}
                  pending={workspacePending}
                  selectedDiffPath={selectedDiffPath}
                  diff={taskDiffQuery.data ?? null}
                  onStage={async (path) => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await stageMutation.mutateAsync({
                      taskId: selectedTaskId,
                      paths: [path]
                    });
                  }}
                  onUnstage={async (path) => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await unstageMutation.mutateAsync({
                      taskId: selectedTaskId,
                      paths: [path]
                    });
                  }}
                  onDiscard={async (path) => {
                    if (!selectedTaskId) {
                      return;
                    }

                    if (!window.confirm(`Discard changes for ${path}?`)) {
                      return;
                    }

                    await discardMutation.mutateAsync({
                      taskId: selectedTaskId,
                      paths: [path]
                    });
                  }}
                  onCommit={async (message) => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await commitMutation.mutateAsync({
                      taskId: selectedTaskId,
                      message
                    });
                  }}
                  onSelectDiff={(path) => {
                    setSelectedDiffPath(path);
                  }}
                />
              </div>
              <div className="workspace-column">
                <TaskDetail
                  task={selectedTask}
                  openPending={openTaskMutation.isPending}
                  openEditorPending={openTaskInEditorMutation.isPending}
                  onOpenWorktree={async () => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await openTaskMutation.mutateAsync(selectedTaskId);
                  }}
                  onOpenInEditor={async () => {
                    if (!selectedTaskId) {
                      return;
                    }

                    await openTaskInEditorMutation.mutateAsync(selectedTaskId);
                  }}
                />
                <PullRequestPanel
                  link={taskPullRequestQuery.data ?? null}
                  loading={taskPullRequestQuery.isFetching}
                  activeAccount={activeGitHubAccount}
                  openPending={openExternalUrlMutation.isPending}
                  onOpenCompareUrl={async (url) => {
                    await openExternalUrlMutation.mutateAsync(url);
                  }}
                />
                <RecentCommitsPanel
                  commits={visibleCommits}
                  title="Recent Commits"
                  subtitle={
                    selectedTask
                      ? "Latest commits for the selected task branch."
                      : "Latest commits for the selected repository."
                  }
                />
                <RepositoryDetail
                  snapshot={snapshotQuery.data ?? null}
                  tasks={tasksQuery.data ?? []}
                  githubAccounts={githubAuthQuery.data?.accounts ?? []}
                  branchSwitchPending={switchBranchMutation.isPending}
                  openPending={openRepositoryMutation.isPending}
                  openEditorPending={openRepositoryInEditorMutation.isPending}
                  githubPreferencePending={setRepositoryGitHubAccountMutation.isPending}
                  linkWorktreePending={linkExistingWorktreeMutation.isPending}
                  onSwitchBranch={async (branchName) => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await switchBranchMutation.mutateAsync({
                      repositoryId: selectedRepositoryId,
                      branchName
                    });
                  }}
                  onOpenRepository={async () => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await openRepositoryMutation.mutateAsync(selectedRepositoryId);
                  }}
                  onOpenInEditor={async () => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await openRepositoryInEditorMutation.mutateAsync(selectedRepositoryId);
                  }}
                  onSetPreferredGitHubAccount={async (accountId) => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await setRepositoryGitHubAccountMutation.mutateAsync({
                      repositoryId: selectedRepositoryId,
                      accountId
                    });
                  }}
                  onLinkWorktree={async (worktreePath) => {
                    if (!selectedRepositoryId) {
                      return;
                    }

                    await linkExistingWorktreeMutation.mutateAsync({
                      repositoryId: selectedRepositoryId,
                      worktreePath
                    });
                  }}
                />
              </div>
            </div>
          </>
        ) : null}
        {activeView === "repository" ? (
          <div className="workspace-grid">
            <div className="workspace-column">
              <RepoRegistrationForm
                onSubmit={async (path) => {
                  await registerMutation.mutateAsync(path);
                }}
                pending={registerMutation.isPending}
              />
              <BranchCreationForm
                baseRef={snapshotQuery.data?.repository.headBranch ?? null}
                disabled={!selectedRepositoryId || createBranchMutation.isPending}
                onSubmit={async ({ branchName, baseRef, checkout }) => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await createBranchMutation.mutateAsync({
                    repositoryId: selectedRepositoryId,
                    branchName,
                    baseRef,
                    checkout
                  });
                }}
              />
              <TaskCreationForm
                baseBranch={snapshotQuery.data?.repository.headBranch ?? null}
                disabled={!selectedRepositoryId || createTaskMutation.isPending}
                onSubmit={async ({ title, baseBranch, branchName }) => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await createTaskMutation.mutateAsync({
                    repositoryId: selectedRepositoryId,
                    title,
                    baseBranch,
                    branchName
                  });
                }}
              />
            </div>
            <div className="workspace-column workspace-column-wide">
              <RepositoryDetail
                snapshot={snapshotQuery.data ?? null}
                tasks={tasksQuery.data ?? []}
                githubAccounts={githubAuthQuery.data?.accounts ?? []}
                branchSwitchPending={switchBranchMutation.isPending}
                openPending={openRepositoryMutation.isPending}
                openEditorPending={openRepositoryInEditorMutation.isPending}
                githubPreferencePending={setRepositoryGitHubAccountMutation.isPending}
                linkWorktreePending={linkExistingWorktreeMutation.isPending}
                onSwitchBranch={async (branchName) => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await switchBranchMutation.mutateAsync({
                    repositoryId: selectedRepositoryId,
                    branchName
                  });
                }}
                onOpenRepository={async () => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await openRepositoryMutation.mutateAsync(selectedRepositoryId);
                }}
                onOpenInEditor={async () => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await openRepositoryInEditorMutation.mutateAsync(selectedRepositoryId);
                }}
                onSetPreferredGitHubAccount={async (accountId) => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await setRepositoryGitHubAccountMutation.mutateAsync({
                    repositoryId: selectedRepositoryId,
                    accountId
                  });
                }}
                onLinkWorktree={async (worktreePath) => {
                  if (!selectedRepositoryId) {
                    return;
                  }

                  await linkExistingWorktreeMutation.mutateAsync({
                    repositoryId: selectedRepositoryId,
                    worktreePath
                  });
                }}
              />
              <RecentCommitsPanel
                commits={currentSnapshot?.recentCommits ?? []}
                title="Repository History"
                subtitle="Latest commits on the selected repository worktree."
              />
            </div>
          </div>
        ) : null}
        {activeView === "accounts" ? (
          <GitHubAccountsPanel
            authState={githubAuthQuery.data ?? null}
            deviceFlow={deviceFlow}
            pollResult={deviceFlowPollResult}
            pending={
              setGitHubClientIdMutation.isPending ||
              startGitHubLoginMutation.isPending ||
              pollGitHubLoginMutation.isPending ||
              setActiveGitHubAccountMutation.isPending ||
              removeGitHubAccountMutation.isPending ||
              openExternalUrlMutation.isPending
            }
            onSaveClientId={async (clientId) => {
              await setGitHubClientIdMutation.mutateAsync({ clientId });
            }}
            onStartLogin={async () => {
              await startGitHubLoginMutation.mutateAsync();
            }}
            onPollLogin={async () => {
              if (!deviceFlow) {
                return;
              }

              const result = await pollGitHubLoginMutation.mutateAsync({
                deviceCode: deviceFlow.deviceCode
              });

              if (result.status === "authorized" || result.status === "expired" || result.status === "denied") {
                setDeviceFlow(null);
              }
            }}
            onOpenVerificationUrl={async (url) => {
              await openExternalUrlMutation.mutateAsync(url);
            }}
            onActivateAccount={async (accountId) => {
              await setActiveGitHubAccountMutation.mutateAsync({ accountId });
            }}
            onRemoveAccount={async (accountId) => {
              await removeGitHubAccountMutation.mutateAsync({ accountId });
            }}
          />
        ) : null}
        {activeView === "settings" ? (
          <SettingsPanel
            settings={settingsQuery.data ?? null}
            pending={updateSettingsMutation.isPending}
            onSave={async (input) => {
              await updateSettingsMutation.mutateAsync(input);
            }}
          />
        ) : null}
      </main>
      </div>
    </div>
  );
}
