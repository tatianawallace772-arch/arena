import type {
  FileTreeNode,
  FishStatusData,
  GitStatusData,
  InceptionStatusData,
  NvidiaStatusData,
  SearchHit,
  SystemInfo,
  WorkspaceMode,
} from '../types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const errObj = data as { error?: string; detail?: string };
    throw new Error(errObj?.error || errObj?.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchSystemInfo(mode: WorkspaceMode): Promise<SystemInfo> {
  return jsonFetch<SystemInfo>(`/api/system/info?mode=${mode}`);
}

export async function fetchFileTree(mode: WorkspaceMode): Promise<{ root: string; tree: FileTreeNode[] }> {
  return jsonFetch<{ root: string; tree: FileTreeNode[] }>(`/api/fs/tree?mode=${mode}`);
}

export async function readWorkspaceFile(
  path: string,
  mode: WorkspaceMode
): Promise<{ path: string; content: string; binary: boolean; size: number }> {
  return jsonFetch(`/api/fs/file?path=${encodeURIComponent(path)}&mode=${mode}`);
}

export async function writeWorkspaceFile(
  path: string,
  content: string,
  mode: WorkspaceMode
): Promise<{ ok: boolean; path: string; size: number }> {
  return jsonFetch('/api/fs/file', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, content, mode }),
  });
}

export async function editWorkspaceFile(
  path: string,
  oldText: string,
  newText: string,
  mode: WorkspaceMode
): Promise<{ ok: boolean; path: string; content: string }> {
  return jsonFetch('/api/fs/edit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, oldText, newText, mode }),
  });
}

export async function createWorkspaceDir(path: string, mode: WorkspaceMode): Promise<void> {
  await jsonFetch('/api/fs/mkdir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, mode }),
  });
}

export async function renameWorkspacePath(
  oldPath: string,
  newPath: string,
  mode: WorkspaceMode
): Promise<void> {
  await jsonFetch('/api/fs/rename', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldPath, newPath, mode }),
  });
}

export async function deleteWorkspacePath(path: string, mode: WorkspaceMode): Promise<void> {
  await jsonFetch(`/api/fs/file?path=${encodeURIComponent(path)}&mode=${mode}`, {
    method: 'DELETE',
  });
}

export async function resetStarterWorkspace(): Promise<void> {
  await jsonFetch('/api/fs/reset-starter', { method: 'POST' });
}

export async function searchWorkspace(
  q: string,
  mode: WorkspaceMode,
  opts: { regex?: boolean; caseSensitive?: boolean } = {}
): Promise<{ hits: SearchHit[]; truncated?: boolean }> {
  const params = new URLSearchParams({
    q,
    mode,
    regex: String(Boolean(opts.regex)),
    caseSensitive: String(Boolean(opts.caseSensitive)),
  });
  return jsonFetch(`/api/fs/search?${params.toString()}`);
}

export async function execCommand(
  command: string,
  mode: WorkspaceMode,
  timeoutMs = 25000,
  cwdRel?: string
): Promise<{
  ok: boolean;
  exitCode: number;
  timedOut?: boolean;
  cwdRel?: string;
  durationMs: number;
  stdout: string;
  stderr: string;
}> {
  return jsonFetch('/api/exec', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command, mode, timeoutMs, cwdRel }),
  });
}

export async function fetchGitStatus(mode: WorkspaceMode): Promise<GitStatusData> {
  return jsonFetch<GitStatusData>(`/api/git/status?mode=${mode}`);
}

export async function initGitRepo(mode: WorkspaceMode): Promise<void> {
  await jsonFetch('/api/git/init', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  });
}

export async function stageGitPath(path: string, mode: WorkspaceMode): Promise<void> {
  await jsonFetch('/api/git/stage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, mode }),
  });
}

export async function unstageGitPath(path: string, mode: WorkspaceMode): Promise<void> {
  await jsonFetch('/api/git/unstage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, mode }),
  });
}

export async function commitGit(message: string, mode: WorkspaceMode): Promise<{ output: string }> {
  return jsonFetch('/api/git/commit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, mode }),
  });
}

export async function fetchGitDiff(path: string, mode: WorkspaceMode): Promise<{ diff: string }> {
  return jsonFetch(`/api/git/diff?path=${encodeURIComponent(path)}&mode=${mode}`);
}

export async function fetchFishStatus(): Promise<FishStatusData> {
  return jsonFetch<FishStatusData>('/api/fish/status');
}

export async function clearFishCache(): Promise<void> {
  await jsonFetch('/api/fish/clear-cache', { method: 'POST' });
}

export async function fetchOpenRouterServerStatus(): Promise<{ configured: boolean; endpoint: string }> {
  return jsonFetch('/api/openrouter/status');
}

export async function fetchInceptionServerStatus(): Promise<InceptionStatusData> {
  return jsonFetch<InceptionStatusData>('/api/inception/status');
}

export async function fetchNvidiaServerStatus(baseUrl?: string): Promise<NvidiaStatusData> {
  const qs = baseUrl ? `?baseUrl=${encodeURIComponent(baseUrl)}` : '';
  return jsonFetch<NvidiaStatusData>(`/api/nvidia/status${qs}`);
}
