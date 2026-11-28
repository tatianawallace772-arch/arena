import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal as XTerm } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import {
  Eraser,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Send,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react';
import { execCommand } from '../lib/api';
import type { ThemeId, WorkspaceMode } from '../types';

export interface LinuxTerminalHandle {
  runCommand: (command: string) => void;
  getRecentOutput: () => string;
  focus: () => void;
}

interface LinuxTerminalProps {
  workspaceMode: WorkspaceMode;
  theme: ThemeId;
  expanded: boolean;
  onToggleExpand: () => void;
  onSendOutputToNova: (output: string) => void;
  onStatusChange?: (connected: boolean) => void;
}

interface TermSession {
  id: string;
  label: string;
  connected: boolean;
  transport: 'pty' | 'cloud';
}

function getXtermTheme(theme: ThemeId) {
  if (theme === 'frosted-cream-light') {
    return {
      background: '#FBF4E7',
      foreground: '#2E1F18',
      cursor: '#C42B49',
      selectionBackground: '#F5B94255',
      black: '#2E1F18',
      red: '#C42B49',
      green: '#0E8A58',
      yellow: '#B8720C',
      blue: '#26679C',
      magenta: '#9B4177',
      cyan: '#0F7E7A',
      white: '#7D6350',
      brightBlack: '#7D6350',
      brightRed: '#E63956',
      brightGreen: '#19A86D',
      brightYellow: '#D48A18',
      brightBlue: '#3D88C4',
      brightMagenta: '#BD5693',
      brightCyan: '#1CA39C',
      brightWhite: '#2E1F18',
    };
  }
  if (theme === 'peppermint-midnight') {
    return {
      background: '#0C1316',
      foreground: '#ECF9F4',
      cursor: '#2CE08D',
      selectionBackground: '#2CE08D38',
      black: '#162226',
      red: '#FF5C77',
      green: '#2CE08D',
      yellow: '#FFD479',
      blue: '#62B6FF',
      magenta: '#E08CFF',
      cyan: '#6FE3D2',
      white: '#D8EBE4',
    };
  }
  return {
    background: '#140F0D',
    foreground: '#FFF4E4',
    cursor: '#F5B942',
    cursorAccent: '#140F0D',
    selectionBackground: '#6E452B99',
    black: '#241A16',
    red: '#FF5C77',
    green: '#2CE08D',
    yellow: '#F5B942',
    blue: '#69B4FF',
    magenta: '#E88ED8',
    cyan: '#6FE3D2',
    white: '#EFE0CE',
    brightBlack: '#806452',
    brightRed: '#FF7D92',
    brightGreen: '#5CF0A9',
    brightYellow: '#FFD673',
    brightBlue: '#8EC9FF',
    brightMagenta: '#F5ACE8',
    brightCyan: '#95EFE2',
    brightWhite: '#FFF9F0',
  };
}

interface TermRuntime {
  term: XTerm;
  fit: FitAddon;
  ws: WebSocket | null;
  transport: 'pty' | 'cloud';
  bufferTail: string;
  container: HTMLDivElement | null;
  // Cloud Linux HTTP shell state (used on serverless platforms like Vercel)
  lineBuffer: string;
  history: string[];
  historyIdx: number;
  cwdRel: string;
  runningCloudCmd: boolean;
}

function normalizeTextForXterm(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

export const LinuxTerminal = forwardRef<LinuxTerminalHandle, LinuxTerminalProps>(
  ({ workspaceMode, theme, expanded, onToggleExpand, onSendOutputToNova, onStatusChange }, ref) => {
    const [sessions, setSessions] = useState<TermSession[]>([
      { id: 'term-1', label: 'bash #1', connected: false, transport: 'pty' },
    ]);
    const [activeId, setActiveId] = useState('term-1');
    const runtimesRef = useRef<Map<string, TermRuntime>>(new Map());
    const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
    const counterRef = useRef(1);
    const modeRef = useRef(workspaceMode);
    modeRef.current = workspaceMode;

    const writeCloudPrompt = (rt: TermRuntime) => {
      const dirLabel = rt.cwdRel ? `~/workspace/${rt.cwdRel}` : '~/workspace';
      rt.term.write(
        `\x1b[1;38;5;214m★ nova\x1b[0m\x1b[38;5;244m@\x1b[0m\x1b[38;5;48mlinux\x1b[0m:\x1b[38;5;116m${dirLabel}\x1b[0m$ `
      );
    };

    const appendTail = (rt: TermRuntime, text: string) => {
      const stripped = text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');
      rt.bufferTail = (rt.bufferTail + stripped).slice(-6000);
    };

    const runCloudShellCommand = async (id: string, rawCmd: string) => {
      const rt = runtimesRef.current.get(id);
      if (!rt) return;
      const cmd = rawCmd.trim();
      if (!cmd) {
        writeCloudPrompt(rt);
        return;
      }

      if (rt.history[rt.history.length - 1] !== cmd) {
        rt.history.push(cmd);
        if (rt.history.length > 100) rt.history.shift();
      }
      rt.historyIdx = rt.history.length;

      if (cmd === 'clear') {
        rt.term.clear();
        writeCloudPrompt(rt);
        return;
      }

      if (cmd === 'help') {
        const msg =
          'Cloud Linux Shell executes real Linux commands via /api/exec (bash, node, ls, cat, uname, grep, etc.).\r\n';
        rt.term.write(`\x1b[38;5;116m${msg}\x1b[0m`);
        appendTail(rt, msg);
        writeCloudPrompt(rt);
        return;
      }

      // Handle `cd <dir>` smoothly across stateless HTTP calls
      if (cmd === 'cd' || cmd.startsWith('cd ')) {
        const arg = cmd.slice(2).trim();
        if (!arg || arg === '~' || arg === '/') {
          rt.cwdRel = '';
          writeCloudPrompt(rt);
          return;
        }
        const joined = rt.cwdRel ? `${rt.cwdRel}/${arg}` : arg;
        const parts = joined.split('/').filter(Boolean);
        const stack: string[] = [];
        for (const p of parts) {
          if (p === '.') continue;
          if (p === '..') stack.pop();
          else stack.push(p);
        }
        rt.cwdRel = stack.join('/');
        writeCloudPrompt(rt);
        return;
      }

      rt.runningCloudCmd = true;
      appendTail(rt, `$ ${cmd}\n`);
      try {
        const result = await execCommand(cmd, modeRef.current, 25000, rt.cwdRel);
        if (result.stdout) {
          rt.term.write(normalizeTextForXterm(result.stdout));
          if (!result.stdout.endsWith('\n')) rt.term.write('\r\n');
          appendTail(rt, result.stdout + '\n');
        }
        if (result.stderr) {
          rt.term.write(`\x1b[38;5;210m${normalizeTextForXterm(result.stderr)}\x1b[0m`);
          if (!result.stderr.endsWith('\n')) rt.term.write('\r\n');
          appendTail(rt, result.stderr + '\n');
        }
        if (!result.ok && result.exitCode !== 0 && !result.stderr) {
          rt.term.writeln(`\x1b[33m[exit ${result.exitCode}]\x1b[0m`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        rt.term.writeln(`\x1b[31m[exec error] ${msg}\x1b[0m`);
        appendTail(rt, `[exec error] ${msg}\n`);
      } finally {
        rt.runningCloudCmd = false;
        writeCloudPrompt(rt);
      }
    };

    const activateCloudShell = (id: string) => {
      const rt = runtimesRef.current.get(id);
      if (!rt || rt.transport === 'cloud') return;
      rt.transport = 'cloud';
      rt.ws = null;

      const banner = [
        '\x1b[38;5;214m╭──────────────────────────────────────────────────────────────────╮\x1b[0m',
        '\x1b[38;5;214m│\x1b[0m  \x1b[1;38;5;221m★ Gingerbread Starr Nova Linux Terminal\x1b[0m  \x1b[38;5;48m● Cloud bash active\x1b[0m    \x1b[38;5;214m│\x1b[0m',
        '\x1b[38;5;214m│\x1b[0m  \x1b[38;5;180mRuntime:\x1b[0m \x1b[38;5;116mServerless Linux (/api/exec) — bash, node, ls, cat\x1b[0m   \x1b[38;5;214m│\x1b[0m',
        '\x1b[38;5;214m╰──────────────────────────────────────────────────────────────────╯\x1b[0m\r\n',
      ].join('\r\n');

      rt.term.write(banner);
      writeCloudPrompt(rt);

      setSessions((prev) =>
        prev.map((s) => (s.id === id ? { ...s, connected: true, transport: 'cloud' } : s))
      );
      if (id === activeId) onStatusChange?.(true);
    };

    const connectSession = (id: string) => {
      const rt = runtimesRef.current.get(id);
      if (!rt) return;

      if (rt.ws) {
        try {
          rt.ws.close();
        } catch {
          // ignore
        }
      }

      rt.transport = 'pty';
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const cols = rt.term.cols || 100;
      const rows = rt.term.rows || 24;
      const wsUrl = `${proto}//${window.location.host}/ws/terminal?mode=${modeRef.current}&cols=${cols}&rows=${rows}`;

      let everOpened = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        activateCloudShell(id);
        return;
      }
      rt.ws = ws;

      const fallbackTimer = window.setTimeout(() => {
        if (!everOpened && rt.transport !== 'cloud') {
          try {
            ws.close();
          } catch {
            // ignore
          }
          activateCloudShell(id);
        }
      }, 2800);

      ws.onopen = () => {
        everOpened = true;
        window.clearTimeout(fallbackTimer);
        setSessions((prev) =>
          prev.map((s) => (s.id === id ? { ...s, connected: true, transport: 'pty' } : s))
        );
        if (id === activeId) onStatusChange?.(true);
        try {
          rt.fit.fit();
          ws.send(JSON.stringify({ type: 'resize', cols: rt.term.cols, rows: rt.term.rows }));
        } catch {
          // ignore
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'output' && typeof msg.data === 'string') {
            rt.term.write(msg.data);
            appendTail(rt, msg.data);
          } else if (msg.type === 'exit') {
            rt.term.writeln(
              `\r\n\x1b[33m[Shell exited with code ${msg.code}. Click Reconnect to start a fresh bash session.]\x1b[0m`
            );
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        window.clearTimeout(fallbackTimer);
        if (!everOpened) {
          activateCloudShell(id);
          return;
        }
        setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, connected: false } : s)));
        if (id === activeId) onStatusChange?.(false);
      };

      ws.onerror = () => {
        if (!everOpened) {
          window.clearTimeout(fallbackTimer);
          activateCloudShell(id);
        } else {
          setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, connected: false } : s)));
        }
      };
    };

    const handleCloudInput = (id: string, rt: TermRuntime, data: string) => {
      if (rt.runningCloudCmd) return;

      // Arrow keys & control sequences
      if (data === '\x1b[A') {
        // Up arrow (previous command)
        if (rt.history.length > 0 && rt.historyIdx > 0) {
          rt.historyIdx -= 1;
          const prevCmd = rt.history[rt.historyIdx] || '';
          rt.term.write('\b \b'.repeat(rt.lineBuffer.length));
          rt.lineBuffer = prevCmd;
          rt.term.write(prevCmd);
        }
        return;
      }
      if (data === '\x1b[B') {
        // Down arrow (next command)
        if (rt.historyIdx < rt.history.length) {
          rt.historyIdx += 1;
          const nextCmd = rt.history[rt.historyIdx] || '';
          rt.term.write('\b \b'.repeat(rt.lineBuffer.length));
          rt.lineBuffer = nextCmd;
          rt.term.write(nextCmd);
        }
        return;
      }
      if (data === '\x03') {
        // Ctrl+C
        rt.lineBuffer = '';
        rt.term.write('^C\r\n');
        writeCloudPrompt(rt);
        return;
      }
      if (data === '\x0c') {
        // Ctrl+L
        rt.term.clear();
        writeCloudPrompt(rt);
        rt.term.write(rt.lineBuffer);
        return;
      }

      for (const ch of data) {
        if (ch === '\r' || ch === '\n') {
          const cmd = rt.lineBuffer;
          rt.lineBuffer = '';
          rt.term.write('\r\n');
          void runCloudShellCommand(id, cmd);
        } else if (ch === '\x7f' || ch === '\b') {
          if (rt.lineBuffer.length > 0) {
            rt.lineBuffer = rt.lineBuffer.slice(0, -1);
            rt.term.write('\b \b');
          }
        } else if (ch >= ' ') {
          rt.lineBuffer += ch;
          rt.term.write(ch);
        }
      }
    };

    const mountSession = (id: string, el: HTMLDivElement | null) => {
      if (!el) return;
      containersRef.current.set(id, el);
      if (runtimesRef.current.has(id)) return;

      const term = new XTerm({
        cursorBlink: true,
        fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
        fontSize: 13,
        lineHeight: 1.32,
        scrollback: 4000,
        theme: getXtermTheme(theme),
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.loadAddon(new WebLinksAddon());
      term.open(el);
      fit.fit();

      const runtime: TermRuntime = {
        term,
        fit,
        ws: null,
        transport: 'pty',
        bufferTail: '',
        container: el,
        lineBuffer: '',
        history: [],
        historyIdx: 0,
        cwdRel: '',
        runningCloudCmd: false,
      };
      runtimesRef.current.set(id, runtime);

      term.onData((data) => {
        if (runtime.transport === 'cloud') {
          handleCloudInput(id, runtime, data);
        } else if (runtime.ws && runtime.ws.readyState === WebSocket.OPEN) {
          runtime.ws.send(JSON.stringify({ type: 'input', data }));
        }
      });

      term.onResize(({ cols, rows }) => {
        if (runtime.transport === 'pty' && runtime.ws && runtime.ws.readyState === WebSocket.OPEN) {
          runtime.ws.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      });

      connectSession(id);
    };

    // Update theme dynamically across all terminals
    useEffect(() => {
      const nextTheme = getXtermTheme(theme);
      for (const rt of runtimesRef.current.values()) {
        rt.term.options.theme = nextTheme;
      }
    }, [theme]);

    // Refit active terminal on container resize or tab switch
    useEffect(() => {
      const fitActive = () => {
        const rt = runtimesRef.current.get(activeId);
        if (!rt) return;
        try {
          rt.fit.fit();
          if (rt.transport === 'pty' && rt.ws && rt.ws.readyState === WebSocket.OPEN) {
            rt.ws.send(JSON.stringify({ type: 'resize', cols: rt.term.cols, rows: rt.term.rows }));
          }
        } catch {
          // ignore
        }
      };

      const t = setTimeout(fitActive, 60);
      const container = containersRef.current.get(activeId);
      let obs: ResizeObserver | null = null;
      if (container && typeof ResizeObserver !== 'undefined') {
        obs = new ResizeObserver(fitActive);
        obs.observe(container);
      }
      window.addEventListener('resize', fitActive);
      return () => {
        clearTimeout(t);
        obs?.disconnect();
        window.removeEventListener('resize', fitActive);
      };
    }, [activeId, expanded, sessions.length]);

    // Cleanup all PTY connections on unmount
    useEffect(() => {
      return () => {
        for (const rt of runtimesRef.current.values()) {
          try {
            rt.ws?.close();
          } catch {
            // ignore
          }
          rt.term.dispose();
        }
        runtimesRef.current.clear();
      };
    }, []);

    const executeInActive = (command: string) => {
      const rt = runtimesRef.current.get(activeId);
      if (!rt) return;
      if (rt.transport === 'cloud') {
        rt.term.write(`${command}\r\n`);
        rt.term.focus();
        void runCloudShellCommand(activeId, command);
        return;
      }
      if (!rt.ws || rt.ws.readyState !== WebSocket.OPEN) {
        connectSession(activeId);
        setTimeout(() => {
          const r2 = runtimesRef.current.get(activeId);
          if (!r2) return;
          if (r2.transport === 'cloud') {
            r2.term.write(`${command}\r\n`);
            void runCloudShellCommand(activeId, command);
          } else if (r2.ws && r2.ws.readyState === WebSocket.OPEN) {
            r2.ws.send(JSON.stringify({ type: 'input', data: `${command}\n` }));
            r2.term.focus();
          }
        }, 500);
        return;
      }
      rt.ws.send(JSON.stringify({ type: 'input', data: `${command}\n` }));
      rt.term.focus();
    };

    useImperativeHandle(ref, () => ({
      runCommand(command: string) {
        executeInActive(command);
      },
      getRecentOutput() {
        const rt = runtimesRef.current.get(activeId);
        return rt?.bufferTail.trim() || '';
      },
      focus() {
        runtimesRef.current.get(activeId)?.term.focus();
      },
    }));

    const addTerminal = () => {
      counterRef.current += 1;
      const id = `term-${counterRef.current}`;
      setSessions((prev) => [
        ...prev,
        { id, label: `bash #${counterRef.current}`, connected: false, transport: 'pty' },
      ]);
      setActiveId(id);
    };

    const closeTerminal = (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      if (sessions.length <= 1) return;
      const rt = runtimesRef.current.get(id);
      if (rt) {
        rt.ws?.close();
        rt.term.dispose();
        runtimesRef.current.delete(id);
      }
      containersRef.current.delete(id);
      const remaining = sessions.filter((s) => s.id !== id);
      setSessions(remaining);
      if (activeId === id) {
        setActiveId(remaining[remaining.length - 1].id);
      }
    };

    const clearActive = () => {
      const rt = runtimesRef.current.get(activeId);
      if (!rt) return;
      rt.term.clear();
      if (rt.transport === 'cloud') writeCloudPrompt(rt);
    };

    return (
      <div className="terminal-panel">
        <div className="terminal-header">
          <div className="terminal-tabs">
            <span className="terminal-title">
              <TerminalIcon size={13} /> LINUX TERMINAL
            </span>
            {sessions.map((s) => (
              <div
                key={s.id}
                role="tab"
                tabIndex={0}
                className={`term-tab ${s.id === activeId ? 'active' : ''}`}
                onClick={() => setActiveId(s.id)}
                onKeyDown={(e) => e.key === 'Enter' && setActiveId(s.id)}
              >
                <span className={`term-dot ${s.connected ? 'online' : 'offline'}`} />
                <span>{s.label}</span>
                {sessions.length > 1 && (
                  <button
                    className="term-close"
                    onClick={(e) => closeTerminal(s.id, e)}
                    title="Close terminal"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            ))}
            <button className="icon-btn" onClick={addTerminal} title="New Linux bash terminal">
              <Plus size={14} />
            </button>
          </div>

          <div className="terminal-actions">
            <div className="terminal-quick-cmds">
              <button className="quick-pill" onClick={() => executeInActive('ls -la')} title="List workspace files">
                ls -la
              </button>
              <button
                className="quick-pill"
                onClick={() => executeInActive('python3 hello_nova.py')}
                title="Run starter Python script"
              >
                python3
              </button>
              <button
                className="quick-pill"
                onClick={() => executeInActive('uname -a && node -v')}
                title="Show Linux + Node info"
              >
                sysinfo
              </button>
            </div>
            <button
              className="mini-action-btn"
              onClick={() => {
                const tail = runtimesRef.current.get(activeId)?.bufferTail.trim() || '';
                onSendOutputToNova(tail || '(Terminal output is empty)');
              }}
              title="Send recent terminal output to Nova AI to debug"
            >
              <Send size={12} /> Ask Nova
            </button>
            <button className="icon-btn" onClick={() => connectSession(activeId)} title="Reconnect shell">
              <RefreshCw size={13} />
            </button>
            <button className="icon-btn" onClick={clearActive} title="Clear terminal">
              <Eraser size={13} />
            </button>
            <button
              className="icon-btn"
              onClick={onToggleExpand}
              title={expanded ? 'Restore terminal height' : 'Maximize terminal'}
            >
              {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            </button>
          </div>
        </div>

        <div className="terminal-body">
          {sessions.map((s) => (
            <div
              key={s.id}
              ref={(el) => mountSession(s.id, el)}
              className={`xterm-host ${s.id === activeId ? 'visible' : 'hidden'}`}
            />
          ))}
        </div>
      </div>
    );
  }
);

LinuxTerminal.displayName = 'LinuxTerminal';
