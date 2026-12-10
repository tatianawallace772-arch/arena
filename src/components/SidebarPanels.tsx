import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  clearFishCache,
  commitGit,
  initGitRepo,
  searchWorkspace,
  stageGitPath,
  unstageGitPath,
} from '../lib/api';
import { novaVoiceEngine, type FishPlayResult } from '../lib/fishAudio';
import { getFileBadge } from '../lib/languages';
import type {
  FileTreeNode,
  FishStatusData,
  GitStatusData,
  IdeSettings,
  SearchHit,
  SidebarTab,
  WorkspaceMode,
} from '../types';

interface SidebarPanelsProps {
  activeTab: SidebarTab;
  workspaceMode: WorkspaceMode;
  tree: FileTreeNode[];
  activeFilePath: string | null;
  gitStatus: GitStatusData | null;
  fishStatus: FishStatusData | null;
  settings: IdeSettings;
  isSpeaking: boolean;
  onUpdateSettings: (patch: Partial<IdeSettings>) => void;
  onOpenFile: (path: string, line?: number, col?: number) => void;
  onCreateFile: (path: string, initialContent?: string) => void;
  onCreateFolder: (path: string) => void;
  onDeletePath: (path: string) => void;
  onRenamePath: (oldPath: string, newPath: string) => void;
  onRefreshTree: () => void;
  onRefreshGit: () => void;
  onRefreshFishStatus: () => void;
  onOpenGitDiff: (path: string) => void;
  onRunTerminalCommand: (cmd: string) => void;
  onSpeakText: (text: string, opts?: { bypassCache?: boolean }) => Promise<FishPlayResult | null>;
  onStopSpeech: () => void;
  onNotify: (kind: 'info' | 'success' | 'warn' | 'error', title: string, detail?: string) => void;
}

const NOVA_PRESET_LINES = [
  {
    label: '★ Welcome Greeting',
    text: "Welcome to Gingerbread Starr Nova's AI IDE! OpenRouter is plugged in, Linux terminal is live, and your Fish Audio voice server is sparkling!",
  },
  {
    label: '✦ Build Complete',
    text: 'Ding! Fresh out of the gingerbread oven! Zero errors, all checks green, and your code is ready to ship!',
  },
  {
    label: '❄ Debugging Pep Talk',
    text: 'No worries about that bug — put on your starry mint goggles and let us trace that stack trace together!',
  },
  {
    label: '🍪 Coffee & Code',
    text: 'Grab a warm cup of peppermint cocoa, hit run in the terminal, and let us build something magical tonight!',
  },
];

const BAKERY_TEMPLATES = [
  {
    name: 'Python Fast CLI Tool',
    fileName: 'nova_cli.py',
    desc: 'Argparse Python utility with colored terminal output',
    content: `#!/usr/bin/env python3
import argparse

def main():
    parser = argparse.ArgumentParser(description="Gingerbread Starr Nova CLI")
    parser.add_argument("--name", default="Coder", help="Your name")
    parser.add_argument("--stars", type=int, default=5, help="Number of stars")
    args = parser.parse_args()
    print(f"\\033[93m{'★ ' * args.stars}\\033[0m Hello, {args.name}! Ready to code!")

if __name__ == "__main__":
    main()
`,
  },
  {
    name: 'Node HTTP Micro-API',
    fileName: 'mini_api.mjs',
    desc: 'Zero-dependency Node.js JSON HTTP endpoint demo',
    content: `import http from 'node:http';

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    ide: "Gingerbread Starr Nova's AI IDE",
    path: req.url,
    timestamp: new Date().toISOString(),
  }, null, 2));
});

const port = 4321;
server.listen(port, () => console.log(\`★ Mini API listening on http://localhost:\${port}\`));
`,
  },
  {
    name: 'HTML5 Gingerbread Game',
    fileName: 'star_catcher.html',
    desc: 'Playable canvas mini-game for Live Web Preview!',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Nova Star Catcher</title>
  <style>
    body { margin: 0; background: #181210; color: #fff6e5; font-family: system-ui; display: grid; place-items: center; height: 100vh; }
    canvas { border: 2px solid #f5b942; border-radius: 16px; background: radial-gradient(#2d1f18, #140e0c); cursor: none; }
    .hud { position: fixed; top: 14px; font-weight: 700; color: #f5b942; font-size: 18px; }
  </style>
</head>
<body>
  <div class="hud">★ Score: <span id="score">0</span></div>
  <canvas id="c" width="520" height="360"></canvas>
  <script>
    const c = document.getElementById('c'), ctx = c.getContext('2d');
    let px = 260, score = 0;
    const stars = Array.from({ length: 7 }, () => ({ x: Math.random() * 480 + 20, y: Math.random() * -300, vy: 1.6 + Math.random() * 2 }));
    c.addEventListener('mousemove', e => { const r = c.getBoundingClientRect(); px = e.clientX - r.left; });
    function loop() {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#2ce08d';
      ctx.fillRect(px - 36, 326, 72, 12);
      for (const s of stars) {
        s.y += s.vy;
        ctx.fillStyle = '#f5b942';
        ctx.beginPath(); ctx.arc(s.x, s.y, 8, 0, Math.PI * 2); ctx.fill();
        if (s.y > 320 && Math.abs(s.x - px) < 42) {
          score++; document.getElementById('score').textContent = score;
          s.y = -10; s.x = Math.random() * 480 + 20;
        } else if (s.y > 370) {
          s.y = -10; s.x = Math.random() * 480 + 20;
        }
      }
      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>
`,
  },
  {
    name: 'Linux System Audit Script',
    fileName: 'sys_audit.sh',
    desc: 'Bash script showing CPU, memory, disk & tool versions',
    content: `#!/usr/bin/env bash
set -euo pipefail
echo "★ Gingerbread Starr Nova — Linux Diagnostics"
echo "---------------------------------------------"
echo "Kernel : $(uname -srm)"
echo "Node   : $(node -v)"
echo "Python : $(python3 --version)"
echo "Git    : $(git --version)"
echo "Disk   : $(df -h . | tail -n 1)"
`,
  },
];

export const SidebarPanels: React.FC<SidebarPanelsProps> = ({
  activeTab,
  workspaceMode,
  tree,
  activeFilePath,
  gitStatus,
  fishStatus,
  settings,
  isSpeaking,
  onUpdateSettings,
  onOpenFile,
  onCreateFile,
  onCreateFolder,
  onDeletePath,
  onRenamePath,
  onRefreshTree,
  onRefreshGit,
  onRefreshFishStatus,
  onOpenGitDiff,
  onRunTerminalCommand,
  onSpeakText,
  onStopSpeech,
  onNotify,
}) => {
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(() => new Set(['src', 'public']));
  const [creatingKind, setCreatingKind] = useState<'file' | 'folder' | null>(null);
  const [newItemName, setNewItemName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Search state
  const [searchQ, setSearchQ] = useState('');
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchCase, setSearchCase] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Git state
  const [commitMsg, setCommitMsg] = useState('');
  const [gitBusy, setGitBusy] = useState(false);

  // Voice Studio state
  const [voiceText, setVoiceText] = useState(NOVA_PRESET_LINES[0].text);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [lastVoiceResult, setLastVoiceResult] = useState<FishPlayResult | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Live waveform animation inside Voice Studio
  useEffect(() => {
    if (activeTab !== 'voice') return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let phase = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = novaVoiceEngine.getAnalyser();
      const speaking = novaVoiceEngine.isSpeaking();
      const bars = 32;
      const barW = w / bars;

      let freq: Uint8Array | null = null;
      if (analyser && speaking) {
        freq = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(freq);
      }

      phase += speaking ? 0.14 : 0.03;
      for (let i = 0; i < bars; i++) {
        let amp = 0.08;
        if (freq) {
          amp = Math.max(0.08, freq[i % freq.length] / 255);
        } else if (speaking) {
          amp = 0.22 + Math.abs(Math.sin(phase + i * 0.42)) * 0.65;
        } else {
          amp = 0.08 + Math.abs(Math.sin(phase + i * 0.3)) * 0.08;
        }
        const bh = Math.max(4, amp * (h - 10));
        const x = i * barW + 2;
        const y = (h - bh) / 2;
        const grad = ctx.createLinearGradient(0, y, 0, y + bh);
        grad.addColorStop(0, '#F5B942');
        grad.addColorStop(0.55, '#2CE08D');
        grad.addColorStop(1, '#6FE3D2');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, barW - 4), bh, 3);
        ctx.fill();
      }
      animId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animId);
  }, [activeTab]);

  const toggleDir = (p: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const submitNewItem = () => {
    const clean = newItemName.trim().replace(/^\/+/, '');
    if (!clean) {
      setCreatingKind(null);
      return;
    }
    if (creatingKind === 'file') onCreateFile(clean, '');
    else if (creatingKind === 'folder') onCreateFolder(clean);
    setNewItemName('');
    setCreatingKind(null);
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    for (const f of Array.from(files)) {
      const txt = await f.text();
      onCreateFile(f.name, txt);
    }
    e.target.value = '';
  };

  const renderTreeNodes = (nodes: FileTreeNode[], depth = 0) =>
    nodes.map((node) => {
      const isDir = node.type === 'dir';
      const expanded = expandedDirs.has(node.path);
      const isActive = !isDir && node.path === activeFilePath;
      const badge = !isDir ? getFileBadge(node.path) : null;

      return (
        <div key={node.path}>
          {renamingPath === node.path ? (
            <div className="tree-inline-input" style={{ paddingLeft: `${10 + depth * 14}px` }}>
              <input
                autoFocus
                value={renameVal}
                onChange={(e) => setRenameVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && renameVal.trim()) {
                    onRenamePath(node.path, renameVal.trim());
                    setRenamingPath(null);
                  } else if (e.key === 'Escape') {
                    setRenamingPath(null);
                  }
                }}
                onBlur={() => setRenamingPath(null)}
              />
            </div>
          ) : (
            <div
              className={`tree-row ${isActive ? 'active' : ''}`}
              style={{ paddingLeft: `${10 + depth * 14}px` }}
              onClick={() => (isDir ? toggleDir(node.path) : onOpenFile(node.path))}
              onDoubleClick={() => {
                setRenamingPath(node.path);
                setRenameVal(node.path);
              }}
              title={`${node.path} (double-click to rename)`}
            >
              {isDir ? (
                <>
                  {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  {expanded ? <FolderOpen size={14} className="folder-ico" /> : <Folder size={14} className="folder-ico" />}
                </>
              ) : (
                <span className="tree-ext-tag" style={{ color: badge?.color }}>
                  {badge?.label}
                </span>
              )}
              <span className="tree-name">{node.name}</span>
              <button
                className="tree-del-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Delete "${node.path}"?`)) {
                    onDeletePath(node.path);
                  }
                }}
                title={`Delete ${node.name}`}
              >
                <Trash2 size={12} />
              </button>
            </div>
          )}

          {isDir && expanded && node.children && renderTreeNodes(node.children, depth + 1)}
        </div>
      );
    });

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQ.trim()) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    try {
      const res = await searchWorkspace(searchQ, workspaceMode, {
        regex: searchRegex,
        caseSensitive: searchCase,
      });
      setSearchHits(res.hits);
    } catch (err) {
      onNotify('error', 'Search failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

  const handleGitAction = async (fn: () => Promise<void>, successTitle: string) => {
    setGitBusy(true);
    try {
      await fn();
      onRefreshGit();
      onNotify('success', successTitle);
    } catch (err) {
      onNotify('error', 'Git operation failed', err instanceof Error ? err.message : String(err));
    } finally {
      setGitBusy(false);
    }
  };

  const handleVoiceSynthesize = async (textToSpeak: string, bypassCache = false) => {
    if (!textToSpeak.trim()) return;
    setVoiceBusy(true);
    setVoiceError(null);
    try {
      const res = await onSpeakText(textToSpeak, { bypassCache });
      if (res) setLastVoiceResult(res);
      onRefreshFishStatus();
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : String(err));
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <aside className="sidebar-drawer">
      {/* 1. FILE EXPLORER */}
      {activeTab === 'files' && (
        <div className="drawer-section">
          <div className="drawer-header">
            <span>EXPLORER • {workspaceMode === 'repo' ? 'REPO' : 'SANDBOX'}</span>
            <div className="drawer-header-actions">
              <button className="icon-btn" onClick={() => setCreatingKind('file')} title="New File">
                <FilePlus2 size={14} />
              </button>
              <button className="icon-btn" onClick={() => setCreatingKind('folder')} title="New Folder">
                <FolderPlus size={14} />
              </button>
              <button className="icon-btn" onClick={() => uploadInputRef.current?.click()} title="Upload File">
                <Upload size={14} />
              </button>
              <button className="icon-btn" onClick={onRefreshTree} title="Refresh Explorer">
                <RefreshCw size={13} />
              </button>
              <input
                ref={uploadInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={handleUploadFiles}
              />
            </div>
          </div>

          {creatingKind && (
            <div className="tree-create-box">
              <input
                autoFocus
                placeholder={creatingKind === 'file' ? 'e.g. notes.py or src/util.ts' : 'e.g. components'}
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitNewItem();
                  else if (e.key === 'Escape') setCreatingKind(null);
                }}
              />
              <button className="mini-ok" onClick={submitNewItem}>
                <Check size={13} />
              </button>
            </div>
          )}

          <div className="drawer-scroll">{renderTreeNodes(tree)}</div>
        </div>
      )}

      {/* 2. GLOBAL SEARCH */}
      {activeTab === 'search' && (
        <div className="drawer-section">
          <div className="drawer-header">
            <span>SEARCH WORKSPACE</span>
          </div>
          <form className="search-form" onSubmit={handleSearch}>
            <div className="search-input-row">
              <Search size={13} />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search across all files..."
              />
            </div>
            <div className="search-opts">
              <label>
                <input type="checkbox" checked={searchCase} onChange={(e) => setSearchCase(e.target.checked)} /> Aa
              </label>
              <label>
                <input type="checkbox" checked={searchRegex} onChange={(e) => setSearchRegex(e.target.checked)} /> .*
              </label>
              <button type="submit" className="mini-action-btn" disabled={searching}>
                {searching ? 'Searching...' : 'Find'}
              </button>
            </div>
          </form>
          <div className="drawer-scroll search-hits">
            {searchHits.length === 0 ? (
              <div className="drawer-empty">
                {searchQ ? 'No matching lines found.' : 'Type text or regex to search workspace files.'}
              </div>
            ) : (
              searchHits.map((hit, idx) => (
                <button
                  key={`${hit.path}:${hit.line}:${idx}`}
                  className="search-hit-row"
                  onClick={() => onOpenFile(hit.path, hit.line, hit.column)}
                >
                  <div className="hit-loc">
                    <strong>{hit.path}</strong>
                    <span>:{hit.line}</span>
                  </div>
                  <code className="hit-snippet">{hit.text}</code>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* 3. GIT SOURCE CONTROL */}
      {activeTab === 'git' && (
        <div className="drawer-section">
          <div className="drawer-header">
            <span>SOURCE CONTROL</span>
            <button className="icon-btn" onClick={onRefreshGit} title="Refresh Git status">
              <RefreshCw size={13} />
            </button>
          </div>
          <div className="drawer-scroll git-body">
            {!gitStatus || !gitStatus.initialized ? (
              <div className="git-init-card">
                <GitBranch size={22} />
                <p>Initialize a real Git repository inside your workspace to track changes and commit!</p>
                <button
                  className="primary-btn"
                  disabled={gitBusy}
                  onClick={() => handleGitAction(() => initGitRepo(workspaceMode), 'Initialized Git repo!')}
                >
                  Initialize Git Repository
                </button>
              </div>
            ) : (
              <>
                <div className="git-branch-pill">
                  <GitBranch size={13} /> <strong>{gitStatus.branch}</strong>
                  <span>{gitStatus.files.length} changed</span>
                </div>

                <div className="git-commit-box">
                  <textarea
                    rows={2}
                    placeholder="Commit message (e.g. feat: add gingerbread sparkles)"
                    value={commitMsg}
                    onChange={(e) => setCommitMsg(e.target.value)}
                  />
                  <div className="git-commit-actions">
                    <button
                      className="secondary-btn"
                      disabled={gitBusy}
                      onClick={() => handleGitAction(() => stageGitPath('.', workspaceMode), 'Staged all changes')}
                    >
                      <Plus size={12} /> Stage All
                    </button>
                    <button
                      className="primary-btn"
                      disabled={gitBusy || !commitMsg.trim()}
                      onClick={() =>
                        handleGitAction(async () => {
                          await commitGit(commitMsg.trim(), workspaceMode);
                          setCommitMsg('');
                        }, 'Committed successfully!')
                      }
                    >
                      <GitCommitHorizontal size={13} /> Commit
                    </button>
                  </div>
                </div>

                <div className="git-subhead">CHANGES ({gitStatus.files.length})</div>
                {gitStatus.files.length === 0 ? (
                  <div className="drawer-empty">Working tree clean ★</div>
                ) : (
                  gitStatus.files.map((f) => {
                    const staged = f.index !== ' ' && f.index !== '?';
                    const badge = f.index === '?' ? 'U' : staged ? f.index : f.worktree;
                    return (
                      <div key={f.path} className="git-file-row">
                        <span className={`git-badge ${staged ? 'staged' : 'unstaged'}`}>{badge}</span>
                        <button className="git-file-name" onClick={() => onOpenGitDiff(f.path)} title="View Diff">
                          {f.path}
                        </button>
                        <button
                          className="icon-btn"
                          onClick={() =>
                            handleGitAction(
                              () => (staged ? unstageGitPath(f.path, workspaceMode) : stageGitPath(f.path, workspaceMode)),
                              staged ? `Unstaged ${f.path}` : `Staged ${f.path}`
                            )
                          }
                          title={staged ? 'Unstage' : 'Stage'}
                        >
                          {staged ? '−' : '+'}
                        </button>
                      </div>
                    );
                  })
                )}

                {gitStatus.commits.length > 0 && (
                  <>
                    <div className="git-subhead">RECENT COMMITS</div>
                    <div className="git-commits-list">
                      {gitStatus.commits.map((c) => (
                        <div key={c.hash} className="git-commit-item">
                          <span className="commit-hash">{c.hash}</span>
                          <span className="commit-msg">{c.message}</span>
                          <span className="commit-date">{c.date}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. FISH AUDIO VOICE STUDIO */}
      {activeTab === 'voice' && (
        <div className="drawer-section">
          <div className="drawer-header">
            <span>FISH AUDIO VOICE STUDIO</span>
            <button className="icon-btn" onClick={onRefreshFishStatus} title="Refresh Fish Server Status">
              <RefreshCw size={13} />
            </button>
          </div>
          <div className="drawer-scroll voice-studio">
            <div className="fish-status-card">
              <div className="fish-status-row">
                <span className={`status-dot ${fishStatus?.configured || settings.fishApiKey ? 'online' : 'warn'}`} />
                <strong>Fish Audio Server</strong>
                <span className="fish-badge">
                  {fishStatus?.configured || settings.fishApiKey ? 'KEY READY' : 'UNSET'}
                </span>
              </div>
              <div className="fish-meta-grid">
                <div><span>Endpoint</span><code>/api/fish/tts</code></div>
                <div><span>Voice ID</span><code>{settings.fishVoiceId.slice(0, 14)}…</code></div>
                <div><span>Key</span><code>{fishStatus?.keyPreview || (settings.fishApiKey ? 'UI override' : 'Not set')}</code></div>
                <div><span>Cache</span><code>{fishStatus?.cacheEntries ?? 0} clips</code></div>
              </div>
            </div>

            <div className="waveform-box">
              <canvas ref={waveCanvasRef} width={260} height={54} className="waveform-canvas" />
            </div>

            <label className="field-label">
              Voice Model Header
              <select
                value={settings.fishModel}
                onChange={(e) => onUpdateSettings({ fishModel: e.target.value })}
              >
                <option value="s3-pro-free">s3-pro-free (S3 Pro Free Default)</option>
                <option value="s3-pro">s3-pro (Auto-fallback to free on 402)</option>
                <option value="drama-3">drama-3 (Expressive Scoped Tags)</option>
                <option value="s2.1-pro">s2.1-pro</option>
                <option value="s2-pro">s2-pro</option>
                <option value="s1">s1 (Legacy)</option>
              </select>
            </label>

            <label className="field-label">
              Voice Reference ID
              <input
                value={settings.fishVoiceId}
                onChange={(e) => onUpdateSettings({ fishVoiceId: e.target.value })}
                placeholder="805bcacfee884b78a1e70ce753346454"
              />
            </label>

            <div className="slider-row">
              <label>
                Speed <strong>{settings.fishSpeed.toFixed(2)}x</strong>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={settings.fishSpeed}
                  onChange={(e) => onUpdateSettings({ fishSpeed: Number(e.target.value) })}
                />
              </label>
              <label>
                Expressiveness <strong>{settings.fishTemperature.toFixed(2)}</strong>
                <input
                  type="range"
                  min={0.2}
                  max={1.0}
                  step={0.05}
                  value={settings.fishTemperature}
                  onChange={(e) => onUpdateSettings({ fishTemperature: Number(e.target.value) })}
                />
              </label>
            </div>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={settings.autoSpeakReplies}
                onChange={(e) => onUpdateSettings({ autoSpeakReplies: e.target.checked })}
              />
              <span>Auto-speak Nova&apos;s AI replies</span>
            </label>

            <label className="field-label">
              Synthesize Script
              <textarea
                rows={4}
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder="Type what Gingerbread Starr Nova should say..."
              />
            </label>

            <div className="voice-action-row">
              <button
                className="primary-btn"
                disabled={voiceBusy || !voiceText.trim()}
                onClick={() => handleVoiceSynthesize(voiceText)}
              >
                <Volume2 size={14} /> {voiceBusy ? 'Synthesizing...' : 'Speak via Fish Audio'}
              </button>
              {isSpeaking && (
                <button className="danger-btn" onClick={onStopSpeech} title="Stop playback">
                  <Square size={13} />
                </button>
              )}
            </div>

            {lastVoiceResult && (
              <div className="voice-result-box">
                <div className="voice-result-head">
                  <span>Engine: <strong>{lastVoiceResult.engine}</strong></span>
                  <span>{lastVoiceResult.durationMs}ms</span>
                </div>
                {lastVoiceResult.notice && <p className="voice-notice">{lastVoiceResult.notice}</p>}
                {lastVoiceResult.blobUrl && (
                  <a
                    className="secondary-btn full-w"
                    href={lastVoiceResult.blobUrl}
                    download="gingerbread-nova-voice.mp3"
                  >
                    <Download size={13} /> Download MP3 Clip
                  </a>
                )}
              </div>
            )}

            {voiceError && <div className="voice-error-box">{voiceError}</div>}

            <div className="git-subhead">NOVA VOICE PRESETS</div>
            <div className="preset-list">
              {NOVA_PRESET_LINES.map((p) => (
                <button
                  key={p.label}
                  className="preset-btn"
                  onClick={() => {
                    setVoiceText(p.text);
                    handleVoiceSynthesize(p.text);
                  }}
                >
                  <Sparkles size={12} /> {p.label}
                </button>
              ))}
            </div>

            <button
              className="secondary-btn full-w"
              onClick={async () => {
                await clearFishCache();
                onRefreshFishStatus();
                onNotify('info', 'Cleared Fish Audio cache');
              }}
            >
              Clear Audio Cache
            </button>
          </div>
        </div>
      )}

      {/* 5. BAKERY TOOLS & TEMPLATES */}
      {activeTab === 'tools' && (
        <div className="drawer-section">
          <div className="drawer-header">
            <span>BAKERY TOOLS &amp; TEMPLATES</span>
          </div>
          <div className="drawer-scroll tools-panel">
            <div className="git-subhead">ONE-CLICK FILE TEMPLATES</div>
            {BAKERY_TEMPLATES.map((tpl) => (
              <div key={tpl.fileName} className="template-card">
                <div className="template-top">
                  <strong>{tpl.name}</strong>
                  <code>{tpl.fileName}</code>
                </div>
                <p>{tpl.desc}</p>
                <button
                  className="mini-action-btn"
                  onClick={() => {
                    onCreateFile(tpl.fileName, tpl.content);
                    onNotify('success', `Baked ${tpl.fileName}!`);
                  }}
                >
                  <Wand2 size={12} /> Bake into Workspace
                </button>
              </div>
            ))}

            <div className="git-subhead">QUICK LINUX COMMANDS</div>
            <div className="quick-cmd-grid">
              <button onClick={() => onRunTerminalCommand('python3 hello_nova.py')}>
                <Play size={11} /> Run hello_nova.py
              </button>
              <button onClick={() => onRunTerminalCommand('node bakery_server.mjs')}>
                <Play size={11} /> Run bakery_server.mjs
              </button>
              <button onClick={() => onRunTerminalCommand('ls -lah && pwd')}>
                <Play size={11} /> Inspect Workspace
              </button>
              <button onClick={() => onRunTerminalCommand('python3 -c "import math; print(\'★ pi =\', math.pi)"')}>
                <Play size={11} /> Python One-Liner
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
