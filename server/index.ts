import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  app,
  DEFAULT_FISH_MODEL,
  DEFAULT_FISH_VOICE_ID,
  DEFAULT_INCEPTION_BASE_URL,
  DEFAULT_INCEPTION_MODEL,
  DEFAULT_NVIDIA_MODEL,
  getRootForMode,
  REPO_ROOT,
  resolveNvidiaBaseUrl,
  WORKSPACE_SANDBOX,
} from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PTY_BRIDGE_PATH = path.join(__dirname, 'pty-bridge.py');

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';

// Serve built client in self-hosted production
const DIST_DIR = path.join(REPO_ROOT, 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((_req: Request, res: Response) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Create HTTP server + attach WebSocket server for Real Linux PTY Terminal
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/terminal' });

wss.on('connection', (ws: WebSocket, req) => {
  const url = new URL(req.url || '/ws/terminal', 'http://localhost');
  const mode = url.searchParams.get('mode') === 'repo' ? 'repo' : 'sandbox';
  const cols = Number(url.searchParams.get('cols') || 100);
  const rows = Number(url.searchParams.get('rows') || 26);
  const cwd = getRootForMode(mode);

  const ptyProc: ChildProcessWithoutNullStreams = spawn(
    'python3',
    [PTY_BRIDGE_PATH, cwd, String(cols), String(rows)],
    {
      cwd,
      env: { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' },
    }
  );

  const banner = [
    '\x1b[38;5;214m╭──────────────────────────────────────────────────────────────────╮\x1b[0m',
    '\x1b[38;5;214m│\x1b[0m  \x1b[1;38;5;221m★ Gingerbread Starr Nova Linux Terminal\x1b[0m  \x1b[38;5;48m● PTY bash active\x1b[0m       \x1b[38;5;214m│\x1b[0m',
    `\x1b[38;5;214m│\x1b[0m  \x1b[38;5;180mWorkspace:\x1b[0m \x1b[38;5;116m${cwd.slice(-50).padEnd(52, ' ')}\x1b[0m \x1b[38;5;214m│\x1b[0m`,
    '\x1b[38;5;214m╰──────────────────────────────────────────────────────────────────╯\x1b[0m\r\n',
  ].join('\r\n');

  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ type: 'output', data: banner }));
  }

  ptyProc.stdout.on('data', (chunk: Buffer) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'output', data: chunk.toString('utf8') }));
    }
  });

  ptyProc.stderr.on('data', (chunk: Buffer) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'output', data: chunk.toString('utf8') }));
    }
  });

  ptyProc.on('close', (code) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'exit', code: code ?? 0 }));
      ws.close();
    }
  });

  ptyProc.on('error', (err) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'output', data: `\r\n\x1b[31m[PTY error] ${err.message}\x1b[0m\r\n` }));
    }
  });

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'input' && typeof msg.data === 'string') {
        const b64 = Buffer.from(msg.data, 'utf8').toString('base64');
        ptyProc.stdin.write(`I:${b64}\n`);
      } else if (msg.type === 'resize' && Number.isFinite(msg.cols) && Number.isFinite(msg.rows)) {
        ptyProc.stdin.write(`R:${Math.round(msg.cols)}:${Math.round(msg.rows)}\n`);
      }
    } catch {
      // ignore malformed frames
    }
  });

  const cleanup = () => {
    try {
      ptyProc.stdin.write('K\n');
    } catch {
      // ignore
    }
    setTimeout(() => {
      try {
        ptyProc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }, 150);
  };

  ws.on('close', cleanup);
  ws.on('error', cleanup);
});

server.listen(PORT, HOST, () => {
  console.log(`★ Gingerbread Starr Nova IDE Backend listening on http://${HOST}:${PORT}`);
  console.log(`  • Workspace Sandbox : ${WORKSPACE_SANDBOX}`);
  console.log(
    `  • Fish Audio Server : ${process.env.FISH_AUDIO_API_KEY ? 'CONFIGURED' : 'NOT SET'} (voice ${DEFAULT_FISH_VOICE_ID}, model ${DEFAULT_FISH_MODEL})`
  );
  console.log(
    `  • Inception Labs    : ${process.env.INCEPTION_API_KEY ? 'CONFIGURED' : 'NOT SET'} (${DEFAULT_INCEPTION_BASE_URL}, model ${DEFAULT_INCEPTION_MODEL})`
  );
  const nimResolved = resolveNvidiaBaseUrl();
  console.log(
    `  • NVIDIA NIM        : ${process.env.NVIDIA_NIM_API_KEY || process.env.NVIDIA_API_KEY ? 'CONFIGURED' : 'NOT SET'} (${nimResolved.mode} → ${nimResolved.baseUrl}, model ${DEFAULT_NVIDIA_MODEL})`
  );
  console.log(`  • Linux PTY Bridge  : ${PTY_BRIDGE_PATH}`);
});
