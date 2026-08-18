import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  commitTaskChanges,
  createRepositoryBranch,
  createTask,
  detectGitBinary,
  discardTaskPaths,
  fetchRepositoryRemotes,
  getRepositorySnapshot,
  getTaskFileDiff,
  getTaskPullRequestLink,
  getTaskWorkspaceSnapshot,
  listRepositories,
  listTasks,
  openRepositoryInSystem,
  openTaskWorktreeInSystem,
  pullTaskRemote,
  pushTaskRemote,
  registerRepository,
  stageTaskPaths,
  switchRepositoryBranch,
  unstageTaskPaths
} from "./lib/api";
import { BranchCreationForm } from "./components/BranchCreationForm";
import { PullRequestPanel } from "./components/PullRequestPanel";
import { RepoRegistrationForm } from "./components/RepoRegistrationForm";
import { RemoteActionsPanel } from "./components/RemoteActionsPanel";
import { RepositoryDetail } from "./components/RepositoryDetail";
import { RepositoryList } from "./components/RepositoryList";
import { TaskCreationForm } from "./components/TaskCreationForm";
import { TaskChangesPanel } from "./components/TaskChangesPanel";
import { TaskDetail } from "./components/TaskDetail";
import { TaskList } from "./components/TaskList";

export function App() {
  const queryClient = useQueryClient();
  const [selectedRepositoryId, setSelectedRepositoryId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedDiffPath, setSelectedDiffPath] = useState<string | null>(null);

  const gitQuery = useQuery({
    queryKey: ["git-binary"],
    queryFn: detectGitBinary
  });

  const repositoriesQuery = useQuery({
    queryKey: ["repositories"],
    queryFn: listRepositories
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

  const openTaskMutation = useMutation({
    mutationFn: openTaskWorktreeInSystem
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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-block">
          <span className="eyebrow">GitWharf</span>
          <h1>Repository control for parallel work</h1>
          <p>{headerStatus}</p>
        </div>
        <RepoRegistrationForm
          onSubmit={async (path) => {
            await registerMutation.mutateAsync(path);
          }}
          pending={registerMutation.isPending}
        />
        <RepositoryList
          repositories={repositoriesQuery.data ?? []}
          selectedId={selectedRepositoryId}
          onSelect={setSelectedRepositoryId}
        />
        <TaskList
          tasks={tasksQuery.data ?? []}
          selectedTaskId={selectedTaskId}
          onSelect={setSelectedTaskId}
        />
      </aside>
      <main className="main-pane">
        <div className="page-header">
          <div>
            <span className="eyebrow">Milestone 2</span>
            <h2>Repository and task worktree flow</h2>
          </div>
          {snapshotQuery.isFetching ? <span className="status-pill">Refreshing…</span> : null}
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
        {openTaskMutation.isError ? (
          <div className="error-banner">
            {(openTaskMutation.error as Error).message}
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
        <RemoteActionsPanel
          hasRepository={Boolean(selectedRepositoryId)}
          hasTask={Boolean(selectedTaskId)}
          pending={
            fetchMutation.isPending ||
            pullMutation.isPending ||
            pushMutation.isPending
          }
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
        <TaskDetail
          task={selectedTask}
          openPending={openTaskMutation.isPending}
          onOpenWorktree={async () => {
            if (!selectedTaskId) {
              return;
            }

            await openTaskMutation.mutateAsync(selectedTaskId);
          }}
        />
        <PullRequestPanel
          link={taskPullRequestQuery.data ?? null}
          loading={taskPullRequestQuery.isFetching}
        />
        <TaskChangesPanel
          snapshot={taskWorkspaceQuery.data ?? null}
          pending={
            stageMutation.isPending ||
            unstageMutation.isPending ||
            discardMutation.isPending ||
            commitMutation.isPending ||
            fetchMutation.isPending ||
            pullMutation.isPending ||
            pushMutation.isPending ||
            taskDiffQuery.isFetching ||
            taskWorkspaceQuery.isFetching
          }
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
        <RepositoryDetail
          snapshot={snapshotQuery.data ?? null}
          branchSwitchPending={switchBranchMutation.isPending}
          openPending={openRepositoryMutation.isPending}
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
        />
      </main>
    </div>
  );
}
