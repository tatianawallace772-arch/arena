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
export const DEFAULT_FISH_MODEL =
  process.env.FISH_AUDIO_MODEL === 's2.1-pro-free'
    ? 's3-pro-free'
    : process.env.FISH_AUDIO_MODEL || 's3-pro-free';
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
    availableModels: ['s3-pro-free', 's3-pro', 'drama-3', 's2.1-pro', 's2-pro', 's1'],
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
  const body: Record<string, unknown> = {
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
  };
  // Fish Audio docs: omit latency for s3-pro-free (latency: "low" is unavailable on the free tier)
  if (params.model !== 's3-pro-free') {
    body.latency = 'balanced';
  }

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
  if (model === 's2.1-pro-free') {
    model = 's3-pro-free';
  }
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

    if (upstream.status === 402 && model !== 's3-pro-free') {
      model = 's3-pro-free';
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

// --- Custom AI Providers Proxy (/api/custom/*) ---
const BLOCKED_CUSTOM_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata.goog',
  'metadata.azure.com',
  'fd00:ec2::254',
  '[fd00:ec2::254]',
]);

const FORBIDDEN_HEADER_NAMES = new Set([
  'host',
  'content-length',
  'connection',
  'transfer-encoding',
  'upgrade',
  'keep-alive',
]);

function validateCustomBaseUrl(rawUrl: unknown): string {
  const str = String(rawUrl || '').trim();
  if (!str) throw new Error('Base URL is required');
  let parsed: URL;
  try {
    parsed = new URL(str);
  } catch {
    throw new Error('Invalid Base URL — must start with http:// or https://');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Base URL must use http:// or https://');
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_CUSTOM_HOSTS.has(host) || host.startsWith('169.254.')) {
    throw new Error('Blocked metadata host address');
  }
  return str.replace(/\/+$/, '');
}

function sanitizeCustomHeaders(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = k.trim();
    if (!key || FORBIDDEN_HEADER_NAMES.has(key.toLowerCase())) continue;
    if (v === undefined || v === null) continue;
    out[key] = String(v);
  }
  return out;
}

function resolveCustomOpenAiUrl(baseUrl: string, kind: 'chat' | 'models'): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (kind === 'chat') {
    if (/\/chat\/completions$/i.test(clean)) return clean;
    return `${clean}/chat/completions`;
  }
  const withoutChat = clean.replace(/\/chat\/completions$/i, '');
  if (/\/models$/i.test(withoutChat)) return withoutChat;
  return `${withoutChat}/models`;
}

function resolveCustomAnthropicUrl(baseUrl: string, kind: 'messages' | 'models'): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (kind === 'messages') {
    if (/\/messages$/i.test(clean)) return clean;
    return /\/v\d+$/i.test(clean) ? `${clean}/messages` : `${clean}/v1/messages`;
  }
  const withoutMsg = clean.replace(/\/messages$/i, '');
  if (/\/models$/i.test(withoutMsg)) return withoutMsg;
  return /\/v\d+$/i.test(withoutMsg) ? `${withoutMsg}/models` : `${withoutMsg}/v1/models`;
}

interface NormalizedCustomModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  created?: number;
}

function extractCustomModelList(payload: unknown): NormalizedCustomModel[] {
  const pick = (arr: unknown[]): NormalizedCustomModel[] =>
    arr
      .map((item): NormalizedCustomModel | null => {
        if (typeof item === 'string') return { id: item };
        if (!item || typeof item !== 'object') return null;
        const m = item as Record<string, unknown>;
        const id = String(m.id || m.model || m.name || '').trim();
        if (!id) return null;
        const name = typeof m.display_name === 'string'
          ? m.display_name
          : typeof m.name === 'string'
          ? m.name
          : undefined;
        const ctx =
          typeof m.context_length === 'number'
            ? m.context_length
            : typeof m.context_window === 'number'
            ? m.context_window
            : typeof m.max_context_length === 'number'
            ? m.max_context_length
            : undefined;
        return {
          id,
          name,
          description: typeof m.description === 'string' ? m.description : undefined,
          context_length: ctx,
          created: typeof m.created === 'number' ? m.created : undefined,
        };
      })
      .filter((x): x is NormalizedCustomModel => Boolean(x));

  if (Array.isArray(payload)) return pick(payload);
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.data)) return pick(obj.data);
    if (Array.isArray(obj.models)) return pick(obj.models);
  }
  return [];
}

interface OpenAiLikeMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

interface OpenAiLikeTool {
  type: 'function';
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

function convertOpenAiToAnthropicPayload(body: Record<string, unknown>): Record<string, unknown> {
  const rawMessages = Array.isArray(body.messages) ? (body.messages as OpenAiLikeMessage[]) : [];
  const systemParts: string[] = [];
  const anthMessages: Array<{ role: 'user' | 'assistant'; content: unknown }> = [];

  const pushMessage = (role: 'user' | 'assistant', blocks: Array<Record<string, unknown>>) => {
    if (blocks.length === 0) return;
    const prev = anthMessages[anthMessages.length - 1];
    if (prev && prev.role === role && Array.isArray(prev.content)) {
      (prev.content as Array<Record<string, unknown>>).push(...blocks);
    } else {
      anthMessages.push({ role, content: blocks });
    }
  };

  for (const m of rawMessages) {
    if (m.role === 'system') {
      if (m.content) systemParts.push(m.content);
      continue;
    }
    if (m.role === 'user') {
      pushMessage('user', [{ type: 'text', text: m.content || '' }]);
      continue;
    }
    if (m.role === 'assistant') {
      const blocks: Array<Record<string, unknown>> = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      if (Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          let parsedInput: Record<string, unknown> = {};
          try {
            const parsed = JSON.parse(tc.function.arguments || '{}');
            if (parsed && typeof parsed === 'object') parsedInput = parsed as Record<string, unknown>;
          } catch {
            // keep empty object
          }
          blocks.push({
            type: 'tool_use',
            id: tc.id || `toolu_${Math.random().toString(36).slice(2, 10)}`,
            name: tc.function.name,
            input: parsedInput,
          });
        }
      }
      pushMessage('assistant', blocks.length > 0 ? blocks : [{ type: 'text', text: '' }]);
      continue;
    }
    if (m.role === 'tool') {
      pushMessage('user', [
        {
          type: 'tool_result',
          tool_use_id: m.tool_call_id || 'tool_0',
          content: m.content || '',
        },
      ]);
    }
  }

  const out: Record<string, unknown> = {
    model: body.model,
    max_tokens: typeof body.max_tokens === 'number' && body.max_tokens > 0 ? body.max_tokens : 4096,
    messages: anthMessages,
    stream: Boolean(body.stream),
  };
  if (systemParts.length > 0) out.system = systemParts.join('\n\n');
  if (typeof body.temperature === 'number') out.temperature = body.temperature;

  if (Array.isArray(body.tools) && body.tools.length > 0) {
    out.tools = (body.tools as OpenAiLikeTool[]).map((t) => ({
      name: t.function.name,
      description: t.function.description || '',
      input_schema: t.function.parameters || { type: 'object', properties: {} },
    }));
  }
  return out;
}

function buildCustomAuthHeaders(
  protocol: 'openai' | 'anthropic',
  apiKey: string,
  extra: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const hasAuthAlready = Object.keys(headers).some(
    (k) => k.toLowerCase() === 'authorization' || k.toLowerCase() === 'x-api-key'
  );
  if (protocol === 'anthropic') {
    if (apiKey && !hasAuthAlready) headers['x-api-key'] = apiKey;
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'anthropic-version')) {
      headers['anthropic-version'] = '2023-06-01';
    }
  } else if (apiKey && !hasAuthAlready) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

app.post('/api/custom/models', async (req: Request, res: Response) => {
  const protocol = req.body?.protocol === 'anthropic' ? 'anthropic' : 'openai';
  const apiKey = String(req.body?.apiKey || req.headers['x-custom-api-key'] || '').trim();
  const customHeaders = sanitizeCustomHeaders(req.body?.customHeaders);

  let baseUrl: string;
  try {
    baseUrl = validateCustomBaseUrl(req.body?.baseUrl);
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Base URL' });
  }

  const targetUrl =
    protocol === 'anthropic'
      ? resolveCustomAnthropicUrl(baseUrl, 'models')
      : resolveCustomOpenAiUrl(baseUrl, 'models');

  try {
    const upstream = await fetch(targetUrl, {
      headers: buildCustomAuthHeaders(protocol, apiKey, customHeaders),
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).json({
        error: errText.slice(0, 300) || `Upstream HTTP ${upstream.status}`,
      });
    }

    const json = await upstream.json();
    const models = extractCustomModelList(json);
    return res.json({ ok: true, data: models, endpoint: targetUrl });
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? `Server egress to ${new URL(targetUrl).host} is restricted in this sandbox — try Direct Browser route or deploy to Vercel.`
        : `Custom models fetch error: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/custom/test', async (req: Request, res: Response) => {
  const protocol = req.body?.protocol === 'anthropic' ? 'anthropic' : 'openai';
  const apiKey = String(req.body?.apiKey || req.headers['x-custom-api-key'] || '').trim();
  const defaultModel = String(req.body?.defaultModel || '').trim();
  const customHeaders = sanitizeCustomHeaders(req.body?.customHeaders);

  let baseUrl: string;
  try {
    baseUrl = validateCustomBaseUrl(req.body?.baseUrl);
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Base URL' });
  }

  const startedAt = Date.now();
  const modelsUrl =
    protocol === 'anthropic'
      ? resolveCustomAnthropicUrl(baseUrl, 'models')
      : resolveCustomOpenAiUrl(baseUrl, 'models');
  const authHeaders = buildCustomAuthHeaders(protocol, apiKey, customHeaders);

  try {
    const modelsRes = await fetch(modelsUrl, {
      headers: authHeaders,
      signal: AbortSignal.timeout(12000),
    });

    if (modelsRes.ok) {
      const json = await modelsRes.json().catch(() => ({}));
      const models = extractCustomModelList(json);
      return res.json({
        ok: true,
        method: 'models',
        latencyMs: Date.now() - startedAt,
        modelCount: models.length,
        models: models.slice(0, 100),
        endpoint: modelsUrl,
      });
    }

    // Some custom gateways omit /models (404/405); fall back to a minimal 1-token chat ping
    if ((modelsRes.status === 404 || modelsRes.status === 405) && defaultModel) {
      const chatUrl =
        protocol === 'anthropic'
          ? resolveCustomAnthropicUrl(baseUrl, 'messages')
          : resolveCustomOpenAiUrl(baseUrl, 'chat');
      const pingBody =
        protocol === 'anthropic'
          ? {
              model: defaultModel,
              max_tokens: 4,
              messages: [{ role: 'user', content: 'Hi' }],
            }
          : {
              model: defaultModel,
              max_tokens: 4,
              messages: [{ role: 'user', content: 'Hi' }],
              stream: false,
            };

      const chatRes = await fetch(chatUrl, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(pingBody),
        signal: AbortSignal.timeout(15000),
      });

      if (chatRes.ok) {
        return res.json({
          ok: true,
          method: 'chat-ping',
          latencyMs: Date.now() - startedAt,
          modelCount: 1,
          models: [{ id: defaultModel }],
          endpoint: chatUrl,
        });
      }

      const chatErr = await chatRes.text().catch(() => '');
      return res.status(chatRes.status).json({
        error: chatErr.slice(0, 300) || `HTTP ${chatRes.status}`,
      });
    }

    const errText = await modelsRes.text().catch(() => '');
    return res.status(modelsRes.status).json({
      error: errText.slice(0, 300) || `HTTP ${modelsRes.status}`,
    });
  } catch (err) {
    const info = classifyNetworkError(err);
    return res.status(503).json({
      error: info.isNetworkBlocked
        ? `Server egress to ${new URL(modelsUrl).host} is restricted in this sandbox — works via Direct Browser route or on Vercel.`
        : `Connection failed: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});

app.post('/api/custom/chat', async (req: Request, res: Response) => {
  const protocol = req.body?.protocol === 'anthropic' ? 'anthropic' : 'openai';
  const apiKey = String(req.body?.apiKey || req.headers['x-custom-api-key'] || '').trim();
  const customHeaders = sanitizeCustomHeaders(req.body?.customHeaders);

  let baseUrl: string;
  try {
    baseUrl = validateCustomBaseUrl(req.body?.baseUrl);
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Base URL' });
  }

  const {
    baseUrl: _b,
    apiKey: _k,
    protocol: _p,
    customHeaders: _h,
    ...chatPayload
  } = (req.body || {}) as Record<string, unknown>;

  const authHeaders = {
    ...buildCustomAuthHeaders(protocol, apiKey, customHeaders),
    'Content-Type': 'application/json',
  };

  try {
    if (protocol === 'anthropic') {
      const targetUrl = resolveCustomAnthropicUrl(baseUrl, 'messages');
      const anthBody = convertOpenAiToAnthropicPayload(chatPayload);
      let upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(anthBody),
      });

      if ((upstream.status === 400 || upstream.status === 422) && 'tools' in anthBody) {
        const { tools: _t, ...noToolsBody } = anthBody;
        upstream = await fetch(targetUrl, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(noToolsBody),
        });
      }

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        return res.status(upstream.status).send(errText);
      }

      if (anthBody.stream && upstream.body) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();

        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        let sseBuf = '';
        let toolCounter = 0;
        const blockIdxToToolIdx = new Map<number, number>();

        const emitDelta = (delta: Record<string, unknown>) => {
          res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta }] })}\n\n`);
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            sseBuf += decoder.decode(value, { stream: true });
            const lines = sseBuf.split('\n');
            sseBuf = lines.pop() || '';
            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const dataStr = line.slice(5).trim();
              if (!dataStr || dataStr === '[DONE]') continue;
              let ev: Record<string, unknown>;
              try {
                ev = JSON.parse(dataStr) as Record<string, unknown>;
              } catch {
                continue;
              }
              const evType = ev.type;
              if (evType === 'content_block_start') {
                const block = ev.content_block as Record<string, unknown> | undefined;
                const bIdx = typeof ev.index === 'number' ? ev.index : 0;
                if (block?.type === 'tool_use') {
                  const tIdx = toolCounter++;
                  blockIdxToToolIdx.set(bIdx, tIdx);
                  emitDelta({
                    tool_calls: [
                      {
                        index: tIdx,
                        id: String(block.id || `tool_${tIdx}`),
                        type: 'function',
                        function: { name: String(block.name || ''), arguments: '' },
                      },
                    ],
                  });
                }
              } else if (evType === 'content_block_delta') {
                const delta = ev.delta as Record<string, unknown> | undefined;
                const bIdx = typeof ev.index === 'number' ? ev.index : 0;
                if (delta?.type === 'text_delta' && typeof delta.text === 'string') {
                  emitDelta({ content: delta.text });
                } else if (delta?.type === 'thinking_delta' && typeof delta.thinking === 'string') {
                  emitDelta({ reasoning: delta.thinking });
                } else if (
                  delta?.type === 'input_json_delta' &&
                  typeof delta.partial_json === 'string'
                ) {
                  const tIdx = blockIdxToToolIdx.get(bIdx) ?? 0;
                  emitDelta({
                    tool_calls: [
                      {
                        index: tIdx,
                        function: { arguments: delta.partial_json },
                      },
                    ],
                  });
                }
              }
            }
          }
          res.write('data: [DONE]\n\n');
        } finally {
          res.end();
        }
        return;
      }

      // Non-streaming Anthropic JSON -> OpenAI JSON shape
      const anthJson = (await upstream.json()) as {
        content?: Array<Record<string, unknown>>;
      };
      const blocks = Array.isArray(anthJson.content) ? anthJson.content : [];
      const textParts: string[] = [];
      const reasoningParts: string[] = [];
      const toolCalls: Array<{
        id: string;
        type: 'function';
        function: { name: string; arguments: string };
      }> = [];
      for (const b of blocks) {
        if (b.type === 'text' && typeof b.text === 'string') textParts.push(b.text);
        else if (b.type === 'thinking' && typeof b.thinking === 'string') reasoningParts.push(b.thinking);
        else if (b.type === 'tool_use') {
          toolCalls.push({
            id: String(b.id || `tool_${toolCalls.length}`),
            type: 'function',
            function: {
              name: String(b.name || ''),
              arguments: JSON.stringify(b.input || {}),
            },
          });
        }
      }
      return res.json({
        choices: [
          {
            index: 0,
            message: {
              role: 'assistant',
              content: textParts.join(''),
              reasoning: reasoningParts.join(''),
              ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
            },
          },
        ],
      });
    }

    // OpenAI-compatible custom endpoint
    const targetUrl = resolveCustomOpenAiUrl(baseUrl, 'chat');
    let upstream = await fetch(targetUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(chatPayload),
    });

    // Clean retry without tools if the custom OpenAI-compatible endpoint rejects function schemas
    if ((upstream.status === 400 || upstream.status === 422) && 'tools' in chatPayload) {
      const { tools: _t, tool_choice: _tc, ...noToolsPayload } = chatPayload;
      upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(noToolsPayload),
      });
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).send(errText);
    }

    if (chatPayload.stream && upstream.body) {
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
        ? `Server egress to ${new URL(baseUrl).host} is restricted in this sandbox — try Direct Browser route or Vercel deployment.`
        : `Custom provider error: ${info.message}`,
      code: info.isNetworkBlocked ? 'EGRESS_BLOCKED' : 'NETWORK_ERROR',
    });
  }
});
