import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import cors from 'cors';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { STARTER_FILES } from './starterFiles.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const REPO_ROOT = path.resolve(__dirname, '..');
export const IS_VERCEL = Boolean(process.env.VERCEL);

// Load .env.local first, then .env (local development; Vercel injects env vars directly)
if (!IS_VERCEL) {
  dotenv.config({ path: path.join(REPO_ROOT, '.env.local') });
  dotenv.config({ path: path.join(REPO_ROOT, '.env') });
}

export const DEFAULT_FISH_VOICE_ID =
  process.env.FISH_AUDIO_VOICE_ID || '805bcacfee884b78a1e70ce753346454';
export const DEFAULT_FISH_MODEL = process.env.FISH_AUDIO_MODEL || 's2.1-pro-free';
export const DEFAULT_INCEPTION_BASE_URL = (
  process.env.INCEPTION_BASE_URL || 'https://api.inceptionlabs.ai/v1'
).replace(/\/+$/, '');
export const DEFAULT_INCEPTION_MODEL = process.env.INCEPTION_MODEL || 'mercury-3';

export const NVIDIA_CLOUD_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_NVIDIA_MODEL =
  process.env.NVIDIA_NIM_MODEL || 'nim:nvidia/nemotron-3.5-super-vl-120b-a12b';

export function resolveNvidiaBaseUrl(raw?: unknown): {
  mode: 'auto' | 'custom';
  baseUrl: string;
} {
  const input = String(raw ?? process.env.NVIDIA_NIM_BASE_URL ?? 'auto').trim();
  if (!input || input.toLowerCase() === 'auto') {
    return { mode: 'auto', baseUrl: NVIDIA_CLOUD_BASE_URL };
  }
  const trimmed = input.replace(/\/+$/, '');
  const withV1 = /\/v\d+$/i.test(trimmed) ? trimmed : `${trimmed}/v1`;
  return { mode: 'custom', baseUrl: withV1 };
}

function getNvidiaServerKey(): string {
  return (process.env.NVIDIA_NIM_API_KEY || process.env.NVIDIA_API_KEY || '').trim();
}
export const WORKSPACE_SANDBOX = IS_VERCEL
  ? path.join(os.tmpdir(), 'gingerbread-nova-workspace')
  : path.join(REPO_ROOT, 'workspace');

// Ensure sandbox workspace exists & seed starter project
export function ensureStarterWorkspace(force = false): void {
  fs.mkdirSync(WORKSPACE_SANDBOX, { recursive: true });
  const existing = fs.readdirSync(WORKSPACE_SANDBOX).filter((n) => n !== '.git');
  if (existing.length === 0 || force) {
    for (const file of STARTER_FILES) {
      const target = path.join(WORKSPACE_SANDBOX, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, file.content, 'utf8');
    }
  }
}

ensureStarterWorkspace(false);

// Resolve root based on workspace mode ('sandbox' | 'repo')
export function getRootForMode(mode?: unknown): string {
  if (mode === 'repo') return REPO_ROOT;
  ensureStarterWorkspace(false);
  return WORKSPACE_SANDBOX;
}

// Guard against path traversal outside active root
function resolveSafePath(root: string, relPath: string): string {
  const cleaned = (relPath || '').replace(/^[/\\]+/, '');
  const resolved = path.resolve(root, cleaned);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error('Access denied: path escapes workspace root');
  }
  return resolved;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-ssr',
  '__pycache__',
  '.venv',
  '.vite',
  '.cache',
  '.next',
]);

interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
  children?: FileTreeNode[];
}

function buildFileTree(root: string, dir: string, depth = 0): FileTreeNode[] {
  if (depth > 8) return [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }

  const nodes: FileTreeNode[] = [];
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    if (entry.name === '.env.local' || entry.name === '.env') continue;

    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(root, fullPath).split(path.sep).join('/');

    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: relPath,
        type: 'dir',
        children: buildFileTree(root, fullPath, depth + 1),
      });
    } else if (entry.isFile()) {
      let size = 0;
      try {
        size = fs.statSync(fullPath).size;
      } catch {
        size = 0;
      }
      nodes.push({
        name: entry.name,
        path: relPath,
        type: 'file',
        size,
      });
    }
  }

  nodes.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  return nodes;
}

function isLikelyBinary(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
};

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

// Fish Audio LRU Cache + telemetry
interface CachedAudio {
  buffer: Buffer;
  contentType: string;
  model: string;
  voiceId: string;
  createdAt: number;
}
const fishCache = new Map<string, CachedAudio>();
const MAX_FISH_CACHE = 40;
const fishStats = {
  requests: 0,
  cacheHits: 0,
  upstreamSuccess: 0,
  upstreamErrors: 0,
  lastError: null as string | null,
  lastModel: DEFAULT_FISH_MODEL,
  lastSuccessAt: null as number | null,
};

function cacheFishAudio(key: string, entry: CachedAudio): void {
  if (fishCache.size >= MAX_FISH_CACHE) {
    const oldestKey = fishCache.keys().next().value;
    if (oldestKey) fishCache.delete(oldestKey);
  }
  fishCache.set(key, entry);
}

function classifyNetworkError(err: unknown): { isNetworkBlocked: boolean; message: string } {
  const e = err as { message?: string; code?: string; cause?: { code?: string; message?: string } };
  const code = e?.cause?.code || e?.code || '';
  const msg = e?.cause?.message || e?.message || String(err);
  const blockedCodes = new Set([
    'ECONNRESET',
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNREFUSED',
    'ETIMEDOUT',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'ERR_SSL_SSL_ERROR_SYSCALL',
  ]);
  const isBlocked =
    blockedCodes.has(code) ||
    /ECONNRESET|socket disconnected|SSL_ERROR_SYSCALL|fetch failed|ENOTFOUND|EAI_AGAIN/i.test(msg);
  return { isNetworkBlocked: isBlocked, message: `${code ? `[${code}] ` : ''}${msg}` };
}

export const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

// --- System Health & Info ---
app.get('/api/system/info', async (req: Request, res: Response) => {
  const mode = req.query.mode === 'repo' ? 'repo' : 'sandbox';
  let pythonVersion = 'unavailable';
  try {
    const { stdout } = await execFileAsync('python3', ['--version'], { timeout: 3000 });
    pythonVersion = stdout.trim();
  } catch {
    // ignore
  }
  res.json({
    ok: true,
    ide: "Gingerbread Starr Nova's AI IDE",
    serverless: IS_VERCEL,
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()} (${os.arch()})`,
    nodeVersion: process.version,
    pythonVersion,
    shell: process.env.SHELL || '/bin/bash',
    workspaceMode: mode,
    workspaceRoot: getRootForMode(mode),
    uptimeSec: Math.round(process.uptime()),
  });
});

// --- Filesystem REST API ---
app.get('/api/fs/tree', (req: Request, res: Response) => {
  const root = getRootForMode(req.query.mode);
  const tree = buildFileTree(root, root, 0);
  res.json({ ok: true, root, tree });
});

app.get('/api/fs/file', (req: Request, res: Response) => {
  try {
    const root = getRootForMode(req.query.mode);
    const relPath = String(req.query.path || '');
    if (!relPath) return res.status(400).json({ error: 'Missing path parameter' });
    const fullPath = resolveSafePath(root, relPath);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File not found' });
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) return res.status(400).json({ error: 'Path is a directory' });
    if (stat.size > 4 * 1024 * 1024) {
      return res.status(413).json({ error: 'File exceeds 4 MB editor limit' });
    }
    const buf = fs.readFileSync(fullPath);
    if (isLikelyBinary(buf)) {
      return res.json({
        ok: true,
        path: relPath,
        binary: true,
        size: stat.size,
        content: '',
      });
    }
    return res.json({
      ok: true,
      path: relPath,
      binary: false,
      size: stat.size,
      mtime: stat.mtimeMs,
      content: buf.toString('utf8'),
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.put('/api/fs/file', (req: Request, res: Response) => {
  try {
    const { path: relPath, content, mode } = req.body || {};
    if (typeof relPath !== 'string' || !relPath.trim()) {
      return res.status(400).json({ error: 'Invalid file path' });
    }
    const root = getRootForMode(mode);
    const fullPath = resolveSafePath(root, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, String(content ?? ''), 'utf8');
    const stat = fs.statSync(fullPath);
    return res.json({ ok: true, path: relPath, size: stat.size, mtime: stat.mtimeMs });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/fs/edit', (req: Request, res: Response) => {
  try {
    const { path: relPath, oldText, newText, mode } = req.body || {};
    if (typeof relPath !== 'string' || typeof oldText !== 'string' || typeof newText !== 'string') {
      return res.status(400).json({ error: 'path, oldText, and newText are required' });
    }
    const root = getRootForMode(mode);
    const fullPath = resolveSafePath(root, relPath);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: `File not found: ${relPath}` });
    const original = fs.readFileSync(fullPath, 'utf8');
    const firstIdx = original.indexOf(oldText);
    if (firstIdx === -1) {
      return res.status(409).json({ error: 'oldText was not found in the file' });
    }
    const updated = original.slice(0, firstIdx) + newText + original.slice(firstIdx + oldText.length);
    fs.writeFileSync(fullPath, updated, 'utf8');
    return res.json({ ok: true, path: relPath, content: updated });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/fs/mkdir', (req: Request, res: Response) => {
  try {
    const { path: relPath, mode } = req.body || {};
    const root = getRootForMode(mode);
    const fullPath = resolveSafePath(root, String(relPath || ''));
    fs.mkdirSync(fullPath, { recursive: true });
    return res.json({ ok: true, path: relPath });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/fs/rename', (req: Request, res: Response) => {
  try {
    const { oldPath, newPath, mode } = req.body || {};
    const root = getRootForMode(mode);
    const src = resolveSafePath(root, String(oldPath || ''));
    const dst = resolveSafePath(root, String(newPath || ''));
    if (!fs.existsSync(src)) return res.status(404).json({ error: 'Source path not found' });
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.renameSync(src, dst);
    return res.json({ ok: true, oldPath, newPath });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/fs/file', (req: Request, res: Response) => {
  try {
    const root = getRootForMode(req.query.mode);
    const relPath = String(req.query.path || '');
    if (!relPath) return res.status(400).json({ error: 'Missing path' });
    const fullPath = resolveSafePath(root, relPath);
    if (fullPath === root) return res.status(400).json({ error: 'Cannot delete workspace root' });
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Path not found' });
    fs.rmSync(fullPath, { recursive: true, force: true });
    return res.json({ ok: true, path: relPath });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/fs/reset-starter', (_req: Request, res: Response) => {
  ensureStarterWorkspace(true);
  res.json({ ok: true });
});

// Workspace-wide search
interface SearchHit {
  path: string;
  line: number;
  column: number;
  text: string;
}

app.get('/api/fs/search', (req: Request, res: Response) => {
  try {
    const root = getRootForMode(req.query.mode);
    const query = String(req.query.q || '');
    const caseSensitive = req.query.caseSensitive === 'true';
    const useRegex = req.query.regex === 'true';
    if (!query.trim()) return res.json({ ok: true, hits: [] });

    let matcher: RegExp;
    try {
      const pattern = useRegex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      matcher = new RegExp(pattern, caseSensitive ? 'g' : 'gi');
    } catch (e) {
      return res.status(400).json({ error: `Invalid regex: ${e instanceof Error ? e.message : String(e)}` });
    }

    const hits: SearchHit[] = [];
    const maxHits = 250;

    const walk = (dir: string, depth = 0) => {
      if (depth > 8 || hits.length >= maxHits) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (hits.length >= maxHits) break;
        if (IGNORED_DIRS.has(entry.name) || entry.name === '.env.local' || entry.name === '.env') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full, depth + 1);
        } else if (entry.isFile()) {
          try {
            const stat = fs.statSync(full);
            if (stat.size > 1024 * 1024) continue;
            const buf = fs.readFileSync(full);
            if (isLikelyBinary(buf)) continue;
            const rel = path.relative(root, full).split(path.sep).join('/');
            const lines = buf.toString('utf8').split(/\r?\n/);
            for (let i = 0; i < lines.length && hits.length < maxHits; i++) {
              matcher.lastIndex = 0;
              const m = matcher.exec(lines[i]);
              if (m) {
                hits.push({
                  path: rel,
                  line: i + 1,
                  column: m.index + 1,
                  text: lines[i].trim().slice(0, 220),
                });
              }
            }
          } catch {
            // skip unreadable files
          }
        }
      }
    };

    walk(root);
    return res.json({ ok: true, hits, truncated: hits.length >= maxHits });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// --- Live Preview Static Server (/api/preview/:mode/*) ---
app.use('/api/preview', (req: Request, res: Response) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).send('Method not allowed');
  }
  try {
    const rawPath = decodeURIComponent((req.path || '').replace(/^\/+/, ''));
    let mode: unknown = req.query.mode;
    let rel = rawPath;
    if (rawPath.startsWith('sandbox/')) {
      mode = 'sandbox';
      rel = rawPath.slice('sandbox/'.length);
    } else if (rawPath.startsWith('repo/')) {
      mode = 'repo';
      rel = rawPath.slice('repo/'.length);
    }
    const root = getRootForMode(mode);
    const fullPath = resolveSafePath(root, rel || 'index.html');
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      return res.status(404).send(`Preview file not found: ${rel}`);
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(fs.readFileSync(fullPath));
  } catch (err) {
    return res.status(400).send(err instanceof Error ? err.message : String(err));
  }
});

// --- Real Linux Command Executor (Agent Tool Calls, Quick Run & Vercel HTTP Shell) ---
app.post('/api/exec', async (req: Request, res: Response) => {
  const { command, mode, cwdRel, timeoutMs } = req.body || {};
  if (typeof command !== 'string' || !command.trim()) {
    return res.status(400).json({ error: 'command is required' });
  }
  const root = getRootForMode(mode);
  let cwd = root;
  if (typeof cwdRel === 'string' && cwdRel.trim()) {
    try {
      const candidate = resolveSafePath(root, cwdRel);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        cwd = candidate;
      }
    } catch {
      cwd = root;
    }
  }
  const timeout = Math.min(Math.max(Number(timeoutMs || 25000), 1000), 50000);
  const start = Date.now();
  const shellBin = fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh';
  const shellArgs = shellBin === '/bin/bash' ? ['-lc', command] : ['-c', command];
  try {
    const { stdout, stderr } = await execFileAsync(shellBin, shellArgs, {
      cwd,
      timeout,
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, TERM: 'xterm-256color', FORCE_COLOR: '0' },
    });
    return res.json({
      ok: true,
      exitCode: 0,
      cwdRel: path.relative(root, cwd).split(path.sep).join('/'),
      durationMs: Date.now() - start,
      stdout: stdout.slice(0, 40000),
      stderr: stderr.slice(0, 20000),
    });
  } catch (err) {
    const e = err as { code?: number | string; stdout?: string; stderr?: string; killed?: boolean; message?: string };
    return res.json({
      ok: false,
      exitCode: typeof e.code === 'number' ? e.code : 1,
      timedOut: Boolean(e.killed),
      cwdRel: path.relative(root, cwd).split(path.sep).join('/'),
      durationMs: Date.now() - start,
      stdout: String(e.stdout || '').slice(0, 40000),
      stderr: String(e.stderr || e.message || '').slice(0, 20000),
    });
  }
});

// --- Git Source Control API ---
async function runGit(cwd: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync('git', args, { cwd, timeout: 10000, maxBuffer: 2 * 1024 * 1024 });
}

app.get('/api/git/status', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.query.mode);
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    return res.json({ ok: true, initialized: false, branch: '', files: [], commits: [] });
  }
  try {
    let branch = 'main';
    try {
      const b = await runGit(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
      branch = b.stdout.trim() || 'main';
    } catch {
      branch = 'main (no commits)';
    }

    const st = await runGit(cwd, ['status', '--porcelain=v1']);
    const files = st.stdout
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => ({
        index: line[0] || ' ',
        worktree: line[1] || ' ',
        path: line.slice(3).trim(),
      }));

    let commits: Array<{ hash: string; message: string; author: string; date: string }> = [];
    try {
      const log = await runGit(cwd, ['log', '-n', '10', '--pretty=format:%h|%s|%an|%ar']);
      commits = log.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [hash, message, author, date] = line.split('|');
          return { hash, message, author, date };
        });
    } catch {
      commits = [];
    }

    return res.json({ ok: true, initialized: true, branch, files, commits });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/git/init', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.body?.mode);
  try {
    await runGit(cwd, ['init', '-b', 'main']);
    await runGit(cwd, ['config', 'user.name', 'Gingerbread Starr Nova']);
    await runGit(cwd, ['config', 'user.email', 'nova@gingerbread.ide']);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/git/stage', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.body?.mode);
  const target = req.body?.path || '.';
  try {
    await runGit(cwd, ['add', target]);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/git/unstage', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.body?.mode);
  const target = req.body?.path || '.';
  try {
    await runGit(cwd, ['reset', 'HEAD', '--', target]);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/git/commit', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.body?.mode);
  const message = String(req.body?.message || '').trim();
  if (!message) return res.status(400).json({ error: 'Commit message required' });
  try {
    const out = await runGit(cwd, ['commit', '-m', message]);
    return res.json({ ok: true, output: out.stdout.trim() });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/git/diff', async (req: Request, res: Response) => {
  const cwd = getRootForMode(req.query.mode);
  const filePath = String(req.query.path || '');
  try {
    const args = filePath ? ['diff', '--', filePath] : ['diff'];
    const out = await runGit(cwd, args);
    return res.json({ ok: true, diff: out.stdout });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

// --- Working Fish Audio TTS Server (/api/fish/*) ---
app.get('/api/fish/status', (_req: Request, res: Response) => {
  const envKey = (process.env.FISH_AUDIO_API_KEY || '').trim();
  const masked = envKey ? `${envKey.slice(0, 8)}••••${envKey.slice(-4)}` : null;
  res.json({
    ok: true,
    configured: Boolean(envKey),
    keyPreview: masked,
    defaultVoiceId: DEFAULT_FISH_VOICE_ID,
    defaultModel: DEFAULT_FISH_MODEL,
    endpoint: 'https://api.fish.audio/v1/tts',
    availableModels: ['s2.1-pro-free', 's2-pro', 's1', 'speech-1.6'],
    cacheEntries: fishCache.size,
    stats: fishStats,
  });
});

app.post('/api/fish/clear-cache', (_req: Request, res: Response) => {
  fishCache.clear();
  res.json({ ok: true, cacheEntries: 0 });
});

async function callFishUpstream(params: {
  apiKey: string;
  text: string;
  voiceId: string;
  model: string;
  speed: number;
  volume: number;
  temperature: number;
  topP: number;
  format: string;
}): Promise<globalThis.Response> {
  const body = {
    text: params.text,
    reference_id: params.voiceId,
    format: params.format,
    temperature: params.temperature,
    top_p: params.topP,
    prosody: {
      speed: params.speed,
      volume: params.volume,
    },
    normalize: true,
    latency: 'balanced',
  };

  return fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      'Content-Type': 'application/json',
      model: params.model,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
}

app.post('/api/fish/tts', async (req: Request, res: Response) => {
  fishStats.requests += 1;

  const headerKey = String(req.headers['x-fish-api-key'] || '').trim();
  const apiKey = headerKey || (process.env.FISH_AUDIO_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(400).json({
      error: 'Fish Audio API key is not configured. Add FISH_AUDIO_API_KEY in .env.local or Settings.',
      code: 'NO_API_KEY',
    });
  }

  const rawText = String(req.body?.text || '').trim();
  const cleanMarkdown = req.body?.cleanMarkdown !== false;
  const text = cleanMarkdown ? cleanTextForSpeech(rawText) : rawText.slice(0, 1800);
  if (!text) {
    return res.status(400).json({ error: 'Text to synthesize is empty', code: 'EMPTY_TEXT' });
  }

  const voiceId = String(req.body?.voiceId || DEFAULT_FISH_VOICE_ID).trim();
  let model = String(req.body?.model || DEFAULT_FISH_MODEL).trim();
  const speed = Math.min(2.0, Math.max(0.5, Number(req.body?.speed ?? 1.0)));
  const volume = Math.min(10, Math.max(-10, Number(req.body?.volume ?? 0)));
  const temperature = Math.min(1.0, Math.max(0.1, Number(req.body?.temperature ?? 0.7)));
  const topP = Math.min(1.0, Math.max(0.1, Number(req.body?.topP ?? 0.7)));
  const format = req.body?.format === 'wav' ? 'wav' : 'mp3';
  const bypassCache = Boolean(req.body?.bypassCache);

  const cacheKey = crypto
    .createHash('sha1')
    .update(JSON.stringify({ text, voiceId, model, speed, volume, temperature, format }))
    .digest('hex');

  if (!bypassCache && fishCache.has(cacheKey)) {
    const hit = fishCache.get(cacheKey)!;
    fishStats.cacheHits += 1;
    res.setHeader('Content-Type', hit.contentType);
    res.setHeader('X-Fish-Cache', 'HIT');
    res.setHeader('X-Fish-Model', hit.model);
    res.setHeader('X-Fish-Voice', hit.voiceId);
    return res.send(hit.buffer);
  }

  try {
    let upstream = await callFishUpstream({
      apiKey,
      text,
      voiceId,
      model,
      speed,
      volume,
      temperature,
      topP,
      format,
    });

    if (upstream.status === 402 && model !== 's2.1-pro-free') {
      model = 's2.1-pro-free';
      upstream = await callFishUpstream({
        apiKey,
        text,
        voiceId,
        model,
        speed,
        volume,
        temperature,
        topP,
        format,
      });
    }

    if (!upstream.ok) {
      const errBody = await upstream.text().catch(() => '');
      fishStats.upstreamErrors += 1;
      fishStats.lastError = `HTTP ${upstream.status}: ${errBody.slice(0, 300)}`;
      return res.status(upstream.status).json({
        error: `Fish Audio API returned HTTP ${upstream.status}`,
        detail: errBody.slice(0, 500),
        code:
          upstream.status === 401
            ? 'UNAUTHORIZED'
            : upstream.status === 402
            ? 'INSUFFICIENT_CREDIT'
            : 'UPSTREAM_ERROR',
      });
    }

    const arrayBuf = await upstream.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const contentType = upstream.headers.get('content-type') || (format === 'wav' ? 'audio/wav' : 'audio/mpeg');

    fishStats.upstreamSuccess += 1;
    fishStats.lastModel = model;
    fishStats.lastSuccessAt = Date.now();
    fishStats.lastError = null;

    cacheFishAudio(cacheKey, {
      buffer,
      contentType,
      model,
      voiceId,
      createdAt: Date.now(),
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Fish-Cache', 'MISS');
    res.setHeader('X-Fish-Model', model);
    res.setHeader('X-Fish-Voice', voiceId);
    return res.send(buffer);
  } catch (err) {
    const info = classifyNetworkError(err);
    fishStats.upstreamErrors += 1;
    fishStats.lastError = info.message;
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? 'Fish Audio server cannot reach api.fish.audio from this restricted sandbox environment (works directly when deployed locally or on Vercel).'
        : `Fish Audio request failed: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
      fallbackAvailable: true,
      voiceId,
      model,
    });
  }
});

// --- OpenRouter Server Proxy (/api/openrouter/*) ---
app.get('/api/openrouter/status', (_req: Request, res: Response) => {
  const key = (process.env.OPENROUTER_API_KEY || '').trim();
  res.json({
    ok: true,
    configured: Boolean(key),
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
  });
});

app.get('/api/openrouter/models', async (req: Request, res: Response) => {
  const key = String(req.headers['x-openrouter-key'] || process.env.OPENROUTER_API_KEY || '').trim();
  try {
    const upstream = await fetch('https://openrouter.ai/api/v1/models', {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      signal: AbortSignal.timeout(15000),
    });
    const data = await upstream.json();
    return res.status(upstream.status).json(data);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.message,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/openrouter/chat', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-openrouter-key'] || '').trim();
  const apiKey = headerKey || (process.env.OPENROUTER_API_KEY || '').trim();
  const baseUrl = String(req.body?.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');

  if (!apiKey) {
    return res.status(400).json({
      error: 'OpenRouter API key required. Set OPENROUTER_API_KEY in .env.local or enter your key in Settings.',
      code: 'NO_API_KEY',
    });
  }

  const { baseUrl: _ignored, ...payload } = req.body || {};

  try {
    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://gingerbread-starr-nova.ide',
        'X-Title': "Gingerbread Starr Nova's AI IDE",
      },
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).send(errText);
    }

    if (payload.stream && upstream.body) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } finally {
        res.end();
      }
      return;
    }

    const json = await upstream.json();
    return res.json(json);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? 'Server egress to OpenRouter is restricted in this sandbox — switching to Direct Browser OpenRouter mode.'
        : `OpenRouter proxy error: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

// --- Inception Labs Diffusion LLM Proxy (/api/inception/*) ---
app.get('/api/inception/status', (_req: Request, res: Response) => {
  const key = (process.env.INCEPTION_API_KEY || '').trim();
  const masked = key ? `${key.slice(0, 8)}••••${key.slice(-4)}` : null;
  res.json({
    ok: true,
    configured: Boolean(key),
    keyPreview: masked,
    baseUrl: DEFAULT_INCEPTION_BASE_URL,
    defaultModel: DEFAULT_INCEPTION_MODEL,
    endpoint: `${DEFAULT_INCEPTION_BASE_URL}/chat/completions`,
  });
});

app.get('/api/inception/models', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-inception-key'] || '').trim();
  const apiKey = headerKey || (process.env.INCEPTION_API_KEY || '').trim();
  const baseUrl = String(req.query.baseUrl || DEFAULT_INCEPTION_BASE_URL).replace(/\/+$/, '');
  if (!apiKey) {
    return res.status(400).json({ error: 'INCEPTION_API_KEY is not configured', code: 'NO_API_KEY' });
  }
  try {
    const upstream = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.message,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/inception/chat', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-inception-key'] || '').trim();
  const apiKey = headerKey || (process.env.INCEPTION_API_KEY || '').trim();
  const baseUrl = String(req.body?.baseUrl || DEFAULT_INCEPTION_BASE_URL).replace(/\/+$/, '');

  if (!apiKey) {
    return res.status(400).json({
      error: 'Inception Labs API key required. Set INCEPTION_API_KEY in .env.local / Vercel or Settings.',
      code: 'NO_API_KEY',
    });
  }

  const { baseUrl: _ignored, ...payload } = req.body || {};

  try {
    let upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    // If a specific Mercury model rejects reasoning_effort (HTTP 400/422), retry cleanly without it
    if ((upstream.status === 400 || upstream.status === 422) && 'reasoning_effort' in payload) {
      const { reasoning_effort: _dropEffort, ...fallbackPayload } = payload;
      upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fallbackPayload),
      });
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).send(errText);
    }

    if (payload.stream && upstream.body) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } finally {
        res.end();
      }
      return;
    }

    const json = await upstream.json();
    return res.json(json);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? 'Server egress to api.inceptionlabs.ai is restricted in this sandbox (works natively on Vercel or local host).'
        : `Inception Labs proxy error: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

// Inception Mercury Edit Apply / FIM helper endpoints
app.post('/api/inception/apply', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-inception-key'] || '').trim();
  const apiKey = headerKey || (process.env.INCEPTION_API_KEY || '').trim();
  const baseUrl = String(req.body?.baseUrl || DEFAULT_INCEPTION_BASE_URL).replace(/\/+$/, '');
  if (!apiKey) {
    return res.status(400).json({ error: 'INCEPTION_API_KEY is not configured', code: 'NO_API_KEY' });
  }
  const { baseUrl: _ignored, ...payload } = req.body || {};
  try {
    const upstream = await fetch(`${baseUrl}/apply/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'mercury-edit-2', ...payload }),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.message,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/inception/fim', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-inception-key'] || '').trim();
  const apiKey = headerKey || (process.env.INCEPTION_API_KEY || '').trim();
  const baseUrl = String(req.body?.baseUrl || DEFAULT_INCEPTION_BASE_URL).replace(/\/+$/, '');
  if (!apiKey) {
    return res.status(400).json({ error: 'INCEPTION_API_KEY is not configured', code: 'NO_API_KEY' });
  }
  const { baseUrl: _ignored, ...payload } = req.body || {};
  try {
    const upstream = await fetch(`${baseUrl}/fim/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: 'mercury-edit-2', ...payload }),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.message,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

// --- NVIDIA NIM OpenAI-Compatible Proxy (/api/nvidia/*) ---
app.get('/api/nvidia/status', (req: Request, res: Response) => {
  const key = getNvidiaServerKey();
  const masked = key ? `${key.slice(0, 8)}••••${key.slice(-4)}` : null;
  const resolved = resolveNvidiaBaseUrl(req.query.baseUrl || process.env.NVIDIA_NIM_BASE_URL);
  res.json({
    ok: true,
    configured: Boolean(key),
    keyPreview: masked,
    baseUrlMode: resolved.mode,
    baseUrl: resolved.baseUrl,
    defaultModel: DEFAULT_NVIDIA_MODEL,
    endpoint: `${resolved.baseUrl}/chat/completions`,
  });
});

app.get('/api/nvidia/models', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-nvidia-key'] || '').trim();
  const apiKey = headerKey || getNvidiaServerKey();
  const { baseUrl } = resolveNvidiaBaseUrl(req.query.baseUrl);
  if (!apiKey) {
    return res.status(400).json({ error: 'NVIDIA_NIM_API_KEY is not configured', code: 'NO_API_KEY' });
  }
  try {
    const upstream = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(15000),
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    return res.send(text);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.message,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/nvidia/chat', async (req: Request, res: Response) => {
  const headerKey = String(req.headers['x-nvidia-key'] || '').trim();
  const apiKey = headerKey || getNvidiaServerKey();
  const { baseUrl } = resolveNvidiaBaseUrl(req.body?.baseUrl);

  if (!apiKey) {
    return res.status(400).json({
      error: 'NVIDIA NIM API key required. Set NVIDIA_NIM_API_KEY in .env.local / Vercel or Settings.',
      code: 'NO_API_KEY',
    });
  }

  const { baseUrl: _ignored, ...rawPayload } = req.body || {};
  const payload: Record<string, unknown> = {
    ...rawPayload,
    model: typeof rawPayload.model === 'string' ? rawPayload.model.replace(/^nim:/, '') : rawPayload.model,
  };

  try {
    let upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    // Graceful retry if a specific NIM model rejects tools or extra chat_template_kwargs
    if (
      (upstream.status === 400 || upstream.status === 422) &&
      ('tools' in payload || 'chat_template_kwargs' in payload)
    ) {
      const { tools: _t, tool_choice: _tc, chat_template_kwargs: _ctk, ...fallbackPayload } = payload;
      upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(fallbackPayload),
      });
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).send(errText);
    }

    if (payload.stream && upstream.body) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      const reader = upstream.body.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(Buffer.from(value));
        }
      } finally {
        res.end();
      }
      return;
    }

    const json = await upstream.json();
    return res.json(json);
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? 'Server egress to integrate.api.nvidia.com is restricted in this sandbox (works natively on Vercel or local host).'
        : `NVIDIA NIM proxy error: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});
