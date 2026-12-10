import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Monaco from 'monaco-editor';
import {
  Command,
  Cookie,
  Eye,
  Files,
  GitBranch,
  Mic,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Search,
  Settings,
  Snowflake,
  Sparkles,
  Terminal as TerminalIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CodeWorkbench } from './components/CodeWorkbench';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import { LinuxTerminal, type LinuxTerminalHandle } from './components/LinuxTerminal';
import { NovaChatPanel } from './components/NovaChatPanel';
import { SettingsModal } from './components/SettingsModal';
import { SidebarPanels } from './components/SidebarPanels';
import { SnowOverlay } from './components/SnowOverlay';
import {
  createWorkspaceDir,
  deleteWorkspacePath,
  editWorkspaceFile,
  execCommand,
  fetchFileTree,
  fetchFishStatus,
  fetchGitDiff,
  fetchGitStatus,
  fetchInceptionServerStatus,
  fetchNvidiaServerStatus,
  fetchOpenRouterServerStatus,
  fetchSystemInfo,
  readWorkspaceFile,
  renameWorkspacePath,
  writeWorkspaceFile,
} from './lib/api';
import { novaVoiceEngine, type FishPlayResult } from './lib/fishAudio';
import { detectLanguage, getRunCommandForFile } from './lib/languages';
import {
  buildSystemPrompt,
  DEFAULT_AI_MODEL,
  DEFAULT_NVIDIA_MODEL,
  getDisplayModelSlug,
  IDE_AGENT_TOOLS,
  isCustomModelId,
  isInceptionModelId,
  isNvidiaModelId,
  LEGACY_MODEL_MIGRATION,
  parseCustomModelId,
  streamOpenRouterCompletion,
  type ORMessage,
} from './lib/openrouter';
import type {
  CenterViewMode,
  ChatMessage,
  ChatSession,
  DiffState,
  FileTreeNode,
  FishStatusData,
  GitStatusData,
  IdeSettings,
  InceptionStatusData,
  NovaPose,
  NvidiaStatusData,
  OpenTab,
  SidebarTab,
  SystemInfo,
  ToastItem,
  ToolExecutionRecord,
} from './types';

const SETTINGS_STORAGE_KEY = 'gingerbread_nova_ide_settings_v1';
const SESSIONS_STORAGE_KEY = 'gingerbread_nova_ide_sessions_v1';

const DEFAULT_SETTINGS: IdeSettings = {
  openRouterKey: '',
  openRouterBaseUrl: 'https://openrouter.ai/api/v1',
  openRouterRoute: 'auto',
  selectedModel: DEFAULT_AI_MODEL,
  agentMode: true,
  personaMode: 'nova',
  temperature: 0.35,
  maxTokens: 4096,

  inceptionKey: '',
  inceptionBaseUrl: 'https://api.inceptionlabs.ai/v1',
  inceptionReasoningEffort: 'medium',

  nvidiaApiKey: '',
  nvidiaBaseUrl: 'auto',

  customProviders: [],

  fishApiKey: '',
  fishVoiceId: '805bcacfee884b78a1e70ce753346454',
  fishModel: 's3-pro-free',
  fishSpeed: 1.02,
  fishTemperature: 0.72,
  fishVolume: 0,
  autoSpeakReplies: false,
  allowWebSpeechFallback: true,

  theme: 'gingerbread-starr-dark',
  fontSize: 13.5,
  tabSize: 2,
  minimap: true,
  wordWrap: true,
  snowfall: true,
  workspaceMode: 'sandbox',
};

function loadSettings(): IdeSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const merged: IdeSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    if (merged.selectedModel && LEGACY_MODEL_MIGRATION[merged.selectedModel]) {
      merged.selectedModel = LEGACY_MODEL_MIGRATION[merged.selectedModel];
    }
    if (!merged.openRouterKey && merged.selectedModel === 'anthropic/claude-sonnet-5.5') {
      merged.selectedModel = DEFAULT_AI_MODEL;
    }
    if (!Array.isArray(merged.customProviders)) {
      merged.customProviders = [];
    }
    if (merged.fishModel === 's2.1-pro-free' || merged.fishModel === 'speech-1.6') {
      merged.fishModel = 's3-pro-free';
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatSession[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return [
    {
      id: `chat-${Date.now()}`,
      title: '★ New Starr Session',
      createdAt: Date.now(),
      messages: [],
    },
  ];
}

function flattenTreeList(nodes: FileTreeNode[], max = 80): string[] {
  const out: string[] = [];
  const walk = (arr: FileTreeNode[]) => {
    for (const n of arr) {
      if (out.length >= max) return;
      if (n.type === 'file') out.push(n.path);
      else if (n.children) walk(n.children);
    }
  };
  walk(nodes);
  return out;
}

export default function App() {
  const [settings, setSettings] = useState<IdeSettings>(loadSettings);
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => loadSessions()[0].id);

  // Layout visibility & sizes
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('files');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [novaOpen, setNovaOpen] = useState(true);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [terminalExpanded, setTerminalExpanded] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(268);
  const [novaWidth, setNovaWidth] = useState(390);
  const [terminalHeight, setTerminalHeight] = useState(235);

  // Workspace & Editor state
  const [tree, setTree] = useState<FileTreeNode[]>([]);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [secondaryPath, setSecondaryPath] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<CenterViewMode>('editor');
  const [diffState, setDiffState] = useState<DiffState | null>(null);
  const [previewPath, setPreviewPath] = useState('index.html');
  const [previewNonce, setPreviewNonce] = useState(1);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [selectedCode, setSelectedCode] = useState('');
  const [jumpRequest, setJumpRequest] = useState<{ path: string; line: number; col: number; nonce: number } | null>(null);

  // Backend telemetry
  const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
  const [gitStatus, setGitStatus] = useState<GitStatusData | null>(null);
  const [fishStatus, setFishStatus] = useState<FishStatusData | null>(null);
  const [inceptionStatus, setInceptionStatus] = useState<InceptionStatusData | null>(null);
  const [nvidiaStatus, setNvidiaStatus] = useState<NvidiaStatusData | null>(null);
  const [serverHasOrKey, setServerHasOrKey] = useState(false);
  const [termConnected, setTermConnected] = useState(false);

  // Nova companion & Audio state
  const [novaPose, setNovaPose] = useState<NovaPose>('idle');
  const [novaStatusLine, setNovaStatusLine] = useState('Sparkling & ready to code!');
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  // Modals & Toasts
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<
    'inception' | 'nvidia' | 'openrouter' | 'custom' | 'fish' | 'editor' | 'workspace'
  >('inception');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<'files' | 'commands'>('files');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const terminalRef = useRef<LinuxTerminalHandle | null>(null);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const bootedStarterRef = useRef(false);

  const notify = useCallback((kind: ToastItem['kind'], title: string, detail?: string) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const updateSettings = useCallback((patch: Partial<IdeSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota issues
      }
      return next;
    });
  }, []);

  // Persist sessions
  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions.slice(-15)));
    } catch {
      // ignore
    }
  }, [sessions]);

  // Apply theme CSS data-attribute on root
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  // Subscribe to Fish Audio / voice playback levels
  useEffect(() => {
    return novaVoiceEngine.subscribe((speaking, level) => {
      setIsSpeaking(speaking);
      setAudioLevel(level);
    });
  }, []);

  const refreshTree = useCallback(async () => {
    try {
      const data = await fetchFileTree(settings.workspaceMode);
      setTree(data.tree);
      return data.tree;
    } catch (err) {
      notify('error', 'Failed to load workspace', err instanceof Error ? err.message : String(err));
      return [];
    }
  }, [settings.workspaceMode, notify]);

  const refreshGit = useCallback(async () => {
    try {
      const data = await fetchGitStatus(settings.workspaceMode);
      setGitStatus(data);
    } catch {
      setGitStatus(null);
    }
  }, [settings.workspaceMode]);

  const refreshFishStatus = useCallback(async () => {
    try {
      const data = await fetchFishStatus();
      setFishStatus(data);
    } catch {
      // ignore
    }
  }, []);

  const openFile = useCallback(
    async (filePath: string, line?: number, col?: number) => {
      const existing = tabs.find((t) => t.path === filePath);
      if (existing) {
        setActivePath(filePath);
        if (viewMode === 'preview' || viewMode === 'diff') setViewMode('editor');
        if (line) {
          setJumpRequest({ path: filePath, line, col: col || 1, nonce: Date.now() });
        }
        return;
      }

      try {
        const res = await readWorkspaceFile(filePath, settings.workspaceMode);
        const tab: OpenTab = {
          path: filePath,
          name: filePath.split('/').pop() || filePath,
          content: res.content,
          savedContent: res.content,
          language: detectLanguage(filePath),
          binary: res.binary,
        };
        setTabs((prev) => [...prev, tab]);
        setActivePath(filePath);
        if (filePath.endsWith('.html') || filePath.endsWith('.htm')) {
          setPreviewPath(filePath);
        }
        if (viewMode === 'preview' || viewMode === 'diff') setViewMode('editor');
        if (line) {
          setTimeout(() => {
            setJumpRequest({ path: filePath, line, col: col || 1, nonce: Date.now() });
          }, 80);
        }
      } catch (err) {
        notify('error', `Could not open ${filePath}`, err instanceof Error ? err.message : String(err));
      }
    },
    [tabs, settings.workspaceMode, viewMode, notify]
  );

  // Initial boot & workspace-mode change reload
  useEffect(() => {
    setTabs([]);
    setActivePath(null);
    setSecondaryPath(null);
    bootedStarterRef.current = false;

    void (async () => {
      const loadedTree = await refreshTree();
      void refreshGit();
      void refreshFishStatus();
      fetchSystemInfo(settings.workspaceMode).then(setSysInfo).catch(() => undefined);
      fetchOpenRouterServerStatus()
        .then((s) => setServerHasOrKey(s.configured))
        .catch(() => undefined);
      fetchInceptionServerStatus()
        .then(setInceptionStatus)
        .catch(() => undefined);
      fetchNvidiaServerStatus()
        .then(setNvidiaStatus)
        .catch(() => undefined);

      // Auto-open starter files in sandbox mode
      if (!bootedStarterRef.current && settings.workspaceMode === 'sandbox') {
        bootedStarterRef.current = true;
        const allFiles = flattenTreeList(loadedTree);
        const firstToOpen = ['hello_nova.py', 'index.html', 'README.md'].filter((f) => allFiles.includes(f));
        const opened: OpenTab[] = [];
        for (const p of firstToOpen) {
          try {
            const res = await readWorkspaceFile(p, 'sandbox');
            opened.push({
              path: p,
              name: p.split('/').pop() || p,
              content: res.content,
              savedContent: res.content,
              language: detectLanguage(p),
              binary: res.binary,
            });
          } catch {
            // ignore
          }
        }
        if (opened.length > 0) {
          setTabs(opened);
          setActivePath(opened[0].path);
          if (opened.length > 1) setSecondaryPath(opened[1].path);
        }
      }
    })();
  }, [settings.workspaceMode, refreshTree, refreshGit, refreshFishStatus]);

  const handleChangeContent = useCallback((filePath: string, value: string) => {
    setTabs((prev) => prev.map((t) => (t.path === filePath ? { ...t, content: value } : t)));
  }, []);

  const handleSaveFile = useCallback(
    async (filePath: string) => {
      const target = tabs.find((t) => t.path === filePath);
      if (!target) return;
      try {
        await writeWorkspaceFile(target.path, target.content, settings.workspaceMode);
        setTabs((prev) =>
          prev.map((t) => (t.path === filePath ? { ...t, savedContent: target.content } : t))
        );
        setPreviewNonce((n) => n + 1);
        void refreshGit();
        notify('success', `Saved ${target.name}`);
      } catch (err) {
        notify('error', `Save failed (${target.name})`, err instanceof Error ? err.message : String(err));
      }
    },
    [tabs, settings.workspaceMode, refreshGit, notify]
  );

  const handleCloseTab = useCallback(
    (filePath: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.path !== filePath);
        if (activePath === filePath) {
          setActivePath(next.length > 0 ? next[next.length - 1].path : null);
        }
        return next;
      });
    },
    [activePath]
  );

  const handleCreateFile = useCallback(
    async (relPath: string, content = '') => {
      try {
        await writeWorkspaceFile(relPath, content, settings.workspaceMode);
        await refreshTree();
        void refreshGit();
        const existing = tabs.find((t) => t.path === relPath);
        if (existing) {
          setTabs((prev) =>
            prev.map((t) => (t.path === relPath ? { ...t, content, savedContent: content } : t))
          );
          setActivePath(relPath);
        } else {
          await openFile(relPath);
        }
        setPreviewNonce((n) => n + 1);
      } catch (err) {
        notify('error', 'Could not create file', err instanceof Error ? err.message : String(err));
      }
    },
    [settings.workspaceMode, refreshTree, refreshGit, tabs, openFile, notify]
  );

  const handleCreateFolder = useCallback(
    async (relPath: string) => {
      try {
        await createWorkspaceDir(relPath, settings.workspaceMode);
        await refreshTree();
        notify('success', `Created folder ${relPath}`);
      } catch (err) {
        notify('error', 'Could not create folder', err instanceof Error ? err.message : String(err));
      }
    },
    [settings.workspaceMode, refreshTree, notify]
  );

  const handleDeletePath = useCallback(
    async (relPath: string) => {
      try {
        await deleteWorkspacePath(relPath, settings.workspaceMode);
        handleCloseTab(relPath);
        await refreshTree();
        void refreshGit();
        notify('info', `Deleted ${relPath}`);
      } catch (err) {
        notify('error', 'Delete failed', err instanceof Error ? err.message : String(err));
      }
    },
    [settings.workspaceMode, handleCloseTab, refreshTree, refreshGit, notify]
  );

  const handleRenamePath = useCallback(
    async (oldPath: string, newPath: string) => {
      try {
        await renameWorkspacePath(oldPath, newPath, settings.workspaceMode);
        setTabs((prev) =>
          prev.map((t) =>
            t.path === oldPath
              ? { ...t, path: newPath, name: newPath.split('/').pop() || newPath, language: detectLanguage(newPath) }
              : t
          )
        );
        if (activePath === oldPath) setActivePath(newPath);
        await refreshTree();
        void refreshGit();
        notify('success', `Renamed to ${newPath}`);
      } catch (err) {
        notify('error', 'Rename failed', err instanceof Error ? err.message : String(err));
      }
    },
    [settings.workspaceMode, activePath, refreshTree, refreshGit, notify]
  );

  const handleRunTerminalCommand = useCallback((cmd: string) => {
    setTerminalOpen(true);
    setNovaPose('excited');
    setNovaStatusLine(`Running: ${cmd.slice(0, 48)}`);
    setTimeout(() => {
      terminalRef.current?.runCommand(cmd);
    }, 80);
  }, []);

  const handleRunActiveFile = useCallback(async () => {
    if (!activePath) return;
    const tab = tabs.find((t) => t.path === activePath);
    if (tab && tab.content !== tab.savedContent) {
      await handleSaveFile(activePath);
    }
    const info = getRunCommandForFile(activePath);
    if (!info) {
      notify('info', 'No direct runner for this file type', 'Run a custom command in the Linux Terminal below.');
      return;
    }
    if (info.isPreview) {
      setPreviewPath(activePath);
      setPreviewNonce((n) => n + 1);
      setViewMode('preview');
      setNovaPose('playful');
      setNovaStatusLine(`Previewing ${activePath} live!`);
      return;
    }
    handleRunTerminalCommand(info.cmd);
  }, [activePath, tabs, handleSaveFile, handleRunTerminalCommand, notify]);

  const handleOpenGitDiff = useCallback(
    async (filePath: string) => {
      try {
        const res = await fetchGitDiff(filePath, settings.workspaceMode);
        const cur = await readWorkspaceFile(filePath, settings.workspaceMode).catch(() => ({ content: '' }));
        setDiffState({
          path: filePath,
          original: res.diff || '(No unstaged diff — file may be untracked or staged)',
          modified: cur.content,
          label: 'Git Diff vs Working Copy',
        });
        setViewMode('diff');
      } catch (err) {
        notify('error', 'Could not load Git diff', err instanceof Error ? err.message : String(err));
      }
    },
    [settings.workspaceMode, notify]
  );

  // Fish Audio Speak helper
  const speakText = useCallback(
    async (text: string, opts?: { bypassCache?: boolean }): Promise<FishPlayResult | null> => {
      setNovaPose('excited');
      setNovaStatusLine('Synthesizing Fish Audio voice...');
      try {
        const result = await novaVoiceEngine.synthesizeAndPlay({
          text,
          voiceId: settings.fishVoiceId || '805bcacfee884b78a1e70ce753346454',
          model: settings.fishModel || 's3-pro-free',
          speed: settings.fishSpeed,
          temperature: settings.fishTemperature,
          volume: settings.fishVolume,
          apiKeyOverride: settings.fishApiKey,
          allowWebSpeechFallback: settings.allowWebSpeechFallback,
          bypassCache: opts?.bypassCache,
        });
        setNovaStatusLine(
          result.engine === 'web-speech'
            ? 'Speaking (Web Speech fallback — Fish server ready for live deploy)'
            : `Speaking via Fish Audio (${result.model} • ${result.cache || 'LIVE'})`
        );
        if (result.notice) {
          notify('info', 'Voice Fallback Active', result.notice);
        }
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setNovaStatusLine('Voice synthesis failed');
        notify('error', 'Fish Audio TTS failed', msg);
        return null;
      }
    },
    [settings, notify]
  );

  const stopSpeech = useCallback(() => {
    novaVoiceEngine.stop();
    setNovaStatusLine('Audio stopped');
  }, []);

  // Insert / Apply code from Nova Chat directly into Monaco Editor
  const handleInsertCode = useCallback(
    (code: string) => {
      const ed = editorRef.current;
      if (ed && activePath) {
        const selection = ed.getSelection();
        if (selection) {
          ed.executeEdits('nova-insert', [{ range: selection, text: code, forceMoveMarkers: true }]);
          ed.focus();
          notify('success', 'Inserted snippet into editor');
          return;
        }
      }
      if (activePath) {
        const tab = tabs.find((t) => t.path === activePath);
        if (tab) {
          handleChangeContent(activePath, `${tab.content}\n${code}`);
          notify('success', 'Appended snippet to active file');
        }
      }
    },
    [activePath, tabs, handleChangeContent, notify]
  );

  const handleApplyCode = useCallback(
    (code: string) => {
      if (!activePath) {
        notify('warn', 'Open a file first to apply code');
        return;
      }
      const tab = tabs.find((t) => t.path === activePath);
      if (tab) {
        setDiffState({
          path: activePath,
          original: tab.content,
          modified: code,
          label: 'Before → After Nova Apply',
        });
      }
      handleChangeContent(activePath, code);
      setNovaPose('peace');
      notify('success', `Applied code to ${activePath}`, 'Press Ctrl+S to save, or click Diff icon to compare.');
    },
    [activePath, tabs, handleChangeContent, notify]
  );

  // Sync an AI-written file into open editor tabs smoothly
  const syncOpenTabFromDisk = useCallback(
    async (relPath: string, openIfClosed = false) => {
      try {
        const res = await readWorkspaceFile(relPath, settings.workspaceMode);
        setTabs((prev) => {
          const exists = prev.some((t) => t.path === relPath);
          if (exists) {
            return prev.map((t) =>
              t.path === relPath ? { ...t, content: res.content, savedContent: res.content } : t
            );
          }
          if (openIfClosed) {
            return [
              ...prev,
              {
                path: relPath,
                name: relPath.split('/').pop() || relPath,
                content: res.content,
                savedContent: res.content,
                language: detectLanguage(relPath),
                binary: res.binary,
              },
            ];
          }
          return prev;
        });
        if (openIfClosed) {
          setActivePath(relPath);
          if (relPath.endsWith('.html')) setPreviewPath(relPath);
        }
        setPreviewNonce((n) => n + 1);
      } catch {
        // ignore
      }
    },
    [settings.workspaceMode]
  );

  // Execute a single Agent Tool Call against our real Linux backend
  const executeAgentTool = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<string> => {
      const mode = settings.workspaceMode;
      switch (name) {
        case 'list_files': {
          const { tree: t } = await fetchFileTree(mode);
          setTree(t);
          return JSON.stringify(flattenTreeList(t, 200), null, 2);
        }
        case 'read_file': {
          const p = String(args.path || '');
          const res = await readWorkspaceFile(p, mode);
          return res.binary ? `[Binary file: ${p}, ${res.size} bytes]` : res.content;
        }
        case 'write_file': {
          const p = String(args.path || '');
          const content = String(args.content ?? '');
          const prev = tabs.find((t) => t.path === p)?.content;
          await writeWorkspaceFile(p, content, mode);
          if (prev !== undefined) {
            setDiffState({ path: p, original: prev, modified: content, label: 'Nova Agent Edit' });
          }
          await refreshTree();
          await syncOpenTabFromDisk(p, true);
          void refreshGit();
          return `Wrote ${content.length} characters to ${p}`;
        }
        case 'edit_file': {
          const p = String(args.path || '');
          const oldText = String(args.old_text ?? '');
          const newText = String(args.new_text ?? '');
          const prev = tabs.find((t) => t.path === p)?.content;
          const res = await editWorkspaceFile(p, oldText, newText, mode);
          if (prev !== undefined) {
            setDiffState({ path: p, original: prev, modified: res.content, label: 'Nova Agent Edit' });
          }
          await syncOpenTabFromDisk(p, true);
          void refreshGit();
          return `Successfully edited ${p}`;
        }
        case 'delete_file': {
          const p = String(args.path || '');
          await deleteWorkspacePath(p, mode);
          handleCloseTab(p);
          await refreshTree();
          void refreshGit();
          return `Deleted ${p}`;
        }
        case 'search_files': {
          const q = String(args.query || '');
          const res = await fetch(`/api/fs/search?q=${encodeURIComponent(q)}&mode=${mode}`).then((r) => r.json());
          return JSON.stringify(res.hits?.slice(0, 40) || [], null, 2);
        }
        case 'run_terminal_command': {
          const command = String(args.command || '');
          const res = await execCommand(command, mode, 25000);
          return [
            `exit_code: ${res.exitCode} (${res.durationMs}ms)`,
            res.stdout ? `stdout:\n${res.stdout}` : '',
            res.stderr ? `stderr:\n${res.stderr}` : '',
          ]
            .filter(Boolean)
            .join('\n\n');
        }
        default:
          return `Unknown tool: ${name}`;
      }
    },
    [settings.workspaceMode, tabs, refreshTree, syncOpenTabFromDisk, refreshGit, handleCloseTab]
  );

  // Main OpenRouter Chat + Agentic Multi-Step Loop
  const handleSendPrompt = useCallback(
    async (
      userPrompt: string,
      attachments: { activeFile: boolean; selection: boolean; terminal: boolean; tree: boolean }
    ) => {
      const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
      if (!activeSession) return;

      const userMsgId = `u-${Date.now()}`;
      const assistantMsgId = `a-${Date.now() + 1}`;

      // Build rich IDE context blocks
      const contextSections: string[] = [];
      const activeTab = tabs.find((t) => t.path === activePath);
      if (attachments.activeFile && activeTab && !activeTab.binary) {
        contextSections.push(
          `[Active File: ${activeTab.path}]\n\`\`\`${activeTab.language}\n${activeTab.content.slice(0, 12000)}\n\`\`\``
        );
      }
      if (attachments.selection && selectedCode.trim()) {
        contextSections.push(`[Highlighted Selection]\n\`\`\`\n${selectedCode.slice(0, 4000)}\n\`\`\``);
      }
      if (attachments.terminal) {
        const tail = terminalRef.current?.getRecentOutput() || '';
        if (tail) contextSections.push(`[Recent Linux Terminal Output]\n\`\`\`text\n${tail.slice(-3000)}\n\`\`\``);
      }
      if (attachments.tree) {
        contextSections.push(`[Workspace Files]\n${flattenTreeList(tree, 120).join('\n')}`);
      }

      const fullUserContent =
        contextSections.length > 0 ? `${userPrompt}\n\n---\n${contextSections.join('\n\n')}` : userPrompt;

      const userMessage: ChatMessage = {
        id: userMsgId,
        role: 'user',
        content: userPrompt,
        timestamp: Date.now(),
      };
      const assistantShell: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        model: settings.selectedModel,
        timestamp: Date.now(),
        pose: 'excited',
        toolExecutions: [],
      };

      const sessionTitle =
        activeSession.messages.length === 0
          ? userPrompt.slice(0, 32) + (userPrompt.length > 32 ? '…' : '')
          : activeSession.title;

      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? { ...s, title: sessionTitle, messages: [...s.messages, userMessage, assistantShell] }
            : s
        )
      );

      setIsThinking(true);
      setNovaPose('excited');
      setNovaStatusLine(`Thinking with ${settings.selectedModel.split('/').pop()}...`);

      const controller = new AbortController();
      abortRef.current = controller;

      const workspaceSummary = [
        `Mode: ${settings.workspaceMode} (${sysInfo?.workspaceRoot || 'workspace/'})`,
        `Open file: ${activePath || 'none'}`,
        `Files: ${flattenTreeList(tree, 40).join(', ') || '(empty)'}`,
      ].join('\n');

      const apiMessages: ORMessage[] = [
        {
          role: 'system',
          content: buildSystemPrompt(settings.personaMode, settings.agentMode, workspaceSummary),
        },
        ...activeSession.messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user', content: fullUserContent },
      ];

      const allToolExecs: ToolExecutionRecord[] = [];
      let finalVisibleText = '';
      let finalReasoning = '';

      const updateAssistantMsg = (patch: Partial<ChatMessage>) => {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSession.id
              ? {
                  ...s,
                  messages: s.messages.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m)),
                }
              : s
          )
        );
      };

      try {
        const maxRounds = settings.agentMode ? 8 : 1;
        for (let round = 0; round < maxRounds; round++) {
          const turn = await streamOpenRouterCompletion({
            apiKey: settings.openRouterKey,
            baseUrl: settings.openRouterBaseUrl,
            inceptionKey: settings.inceptionKey,
            inceptionBaseUrl: settings.inceptionBaseUrl,
            inceptionReasoningEffort: settings.inceptionReasoningEffort,
            nvidiaApiKey: settings.nvidiaApiKey,
            nvidiaBaseUrl: settings.nvidiaBaseUrl,
            customProviders: settings.customProviders,
            route: settings.openRouterRoute,
            model: settings.selectedModel,
            messages: apiMessages,
            temperature: settings.temperature,
            maxTokens: settings.maxTokens,
            tools: settings.agentMode ? IDE_AGENT_TOOLS : undefined,
            signal: controller.signal,
            onToken: (contentSoFar, reasoningSoFar) => {
              const combined = finalVisibleText ? `${finalVisibleText}\n\n${contentSoFar}` : contentSoFar;
              const combinedReason = finalReasoning
                ? `${finalReasoning}\n${reasoningSoFar}`
                : reasoningSoFar;
              updateAssistantMsg({
                content: combined,
                reasoning: combinedReason || undefined,
              });
            },
          });

          if (turn.content) {
            finalVisibleText = finalVisibleText ? `${finalVisibleText}\n\n${turn.content}` : turn.content;
          }
          if (turn.reasoning) {
            finalReasoning = finalReasoning ? `${finalReasoning}\n${turn.reasoning}` : turn.reasoning;
          }

          if (!turn.toolCalls || turn.toolCalls.length === 0) {
            break;
          }

          // Append assistant tool-call turn for OpenRouter loop
          apiMessages.push({
            role: 'assistant',
            content: turn.content || null,
            tool_calls: turn.toolCalls,
          });

          setNovaPose('peace');

          for (const tc of turn.toolCalls) {
            let parsedArgs: Record<string, unknown> = {};
            try {
              parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
            } catch {
              parsedArgs = { raw: tc.function.arguments };
            }

            const rec: ToolExecutionRecord = {
              id: tc.id || `tool-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: tc.function.name,
              args: parsedArgs,
              status: 'running',
            };
            allToolExecs.push(rec);
            setNovaStatusLine(`Running tool: ${tc.function.name}...`);
            updateAssistantMsg({ toolExecutions: [...allToolExecs], pose: 'peace' });

            const t0 = Date.now();
            let toolOutput = '';
            try {
              toolOutput = await executeAgentTool(tc.function.name, parsedArgs);
              rec.status = 'done';
              rec.output = toolOutput;
              rec.durationMs = Date.now() - t0;
            } catch (toolErr) {
              toolOutput = `Error: ${toolErr instanceof Error ? toolErr.message : String(toolErr)}`;
              rec.status = 'error';
              rec.output = toolOutput;
              rec.durationMs = Date.now() - t0;
            }

            updateAssistantMsg({ toolExecutions: [...allToolExecs] });
            apiMessages.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: tc.function.name,
              content: toolOutput.slice(0, 14000),
            });
          }
        }

        const endPose: NovaPose = allToolExecs.length > 0 ? 'playful' : 'peace';
        setNovaPose(endPose);
        setNovaStatusLine(allToolExecs.length > 0 ? `Baked with ${allToolExecs.length} tool call(s)!` : 'Ready for your next idea!');
        updateAssistantMsg({
          content: finalVisibleText || 'All done! ★',
          reasoning: finalReasoning || undefined,
          toolExecutions: [...allToolExecs],
          pose: endPose,
        });

        if (settings.autoSpeakReplies && finalVisibleText.trim()) {
          void speakText(finalVisibleText);
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          setNovaPose('idle');
          setNovaStatusLine('Generation stopped.');
          updateAssistantMsg({ content: finalVisibleText || '(Stopped)' });
        } else {
          const message = err instanceof Error ? err.message : String(err);
          const customParsed = parseCustomModelId(settings.selectedModel);
          const customProv = customParsed
            ? settings.customProviders.find((p) => p.id === customParsed.providerId)
            : undefined;
          const providerLabel = customParsed
            ? customProv?.name || 'Custom Provider'
            : isNvidiaModelId(settings.selectedModel)
            ? 'NVIDIA NIM'
            : isInceptionModelId(settings.selectedModel)
            ? 'Inception Labs'
            : 'OpenRouter';
          setNovaPose('idle');
          setNovaStatusLine(`${providerLabel} error — check Settings`);
          updateAssistantMsg({ error: message, pose: 'idle' });
          notify('error', `${providerLabel} request failed`, message);
        }
      } finally {
        setIsThinking(false);
        abortRef.current = null;
      }
    },
    [
      sessions,
      activeSessionId,
      tabs,
      activePath,
      selectedCode,
      tree,
      settings,
      sysInfo,
      executeAgentTool,
      speakText,
      notify,
    ]
  );

  const handleAskNovaWithSelection = useCallback(
    (action: 'explain' | 'refactor' | 'fix' | 'tests' | 'speak', code: string) => {
      setNovaOpen(true);
      if (action === 'speak') {
        void speakText(`Here is a quick code read-through from ${activePath || 'your editor'}: ${code.slice(0, 400)}`);
        return;
      }
      const promptMap = {
        explain: `Explain clearly what this selected code from \`${activePath}\` does step by step.`,
        refactor: `Refactor this selected code from \`${activePath}\` to be cleaner, safer, and more idiomatic.`,
        fix: `Find any bugs, edge cases, or security issues in this selected code from \`${activePath}\` and fix them.`,
        tests: `Write comprehensive unit tests for this selected code from \`${activePath}\`.`,
      };
      void handleSendPrompt(promptMap[action], {
        activeFile: true,
        selection: true,
        terminal: false,
        tree: false,
      });
    },
    [activePath, speakText, handleSendPrompt]
  );

  // Command Palette commands
  const paletteCommands: PaletteCommand[] = useMemo(
    () => [
      { id: 'save', label: 'Save Active File', category: 'File', shortcut: 'Ctrl+S', run: () => activePath && void handleSaveFile(activePath) },
      { id: 'run', label: 'Run Active File in Linux Terminal', category: 'Run', run: () => void handleRunActiveFile() },
      { id: 'preview', label: 'Toggle Live Web Preview', category: 'View', run: () => setViewMode((m) => (m === 'preview' ? 'editor' : 'preview')) },
      { id: 'split', label: 'Toggle Split Editor View', category: 'View', run: () => setViewMode((m) => (m === 'split' ? 'editor' : 'split')) },
      { id: 'terminal', label: 'Toggle Linux Terminal', category: 'Terminal', shortcut: 'Ctrl+`', run: () => setTerminalOpen((v) => !v) },
      { id: 'sidebar', label: 'Toggle Left Sidebar', category: 'View', shortcut: 'Ctrl+B', run: () => setSidebarOpen((v) => !v) },
      { id: 'nova', label: 'Toggle Gingerbread Starr Nova Panel', category: 'AI', run: () => setNovaOpen((v) => !v) },
      { id: 'voice-studio', label: 'Open Fish Audio Voice Studio', category: 'Voice', run: () => { setSidebarOpen(true); setSidebarTab('voice'); } },
      { id: 'voice-greet', label: 'Speak Nova Greeting (Fish Audio)', category: 'Voice', run: () => void speakText("Hey there! Gingerbread Starr Nova's AI IDE is live and ready to code!") },
      { id: 'use-mercury3', label: 'Switch AI Model to Inception Mercury 3 (1,068 tok/s)', category: 'AI', run: () => updateSettings({ selectedModel: 'mercury-3' }) },
      { id: 'use-nim', label: 'Switch AI Model to NVIDIA NIM (Nemotron 3.5 Super)', category: 'AI', run: () => updateSettings({ selectedModel: DEFAULT_NVIDIA_MODEL }) },
      { id: 'settings-inc', label: 'Configure Inception Labs API (Mercury 3)', category: 'Settings', run: () => { setSettingsInitialTab('inception'); setSettingsOpen(true); } },
      { id: 'settings-nim', label: 'Configure NVIDIA NIM API & Auto Base URL', category: 'Settings', run: () => { setSettingsInitialTab('nvidia'); setSettingsOpen(true); } },
      { id: 'settings-custom', label: 'Add / Manage Custom AI Providers', category: 'Settings', run: () => { setSettingsInitialTab('custom'); setSettingsOpen(true); } },
      { id: 'settings-or', label: 'Configure OpenRouter API Key', category: 'Settings', run: () => { setSettingsInitialTab('openrouter'); setSettingsOpen(true); } },
      { id: 'settings-fish', label: 'Configure Fish Audio Server', category: 'Settings', run: () => { setSettingsInitialTab('fish'); setSettingsOpen(true); } },
      { id: 'snow', label: 'Toggle Festive Starlight Snowfall', category: 'Theme', run: () => updateSettings({ snowfall: !settings.snowfall }) },
      { id: 'theme-gb', label: 'Theme: Gingerbread Starr Dark', category: 'Theme', run: () => updateSettings({ theme: 'gingerbread-starr-dark' }) },
      { id: 'theme-pm', label: 'Theme: Peppermint Midnight', category: 'Theme', run: () => updateSettings({ theme: 'peppermint-midnight' }) },
      { id: 'theme-fc', label: 'Theme: Frosted Cream Light', category: 'Theme', run: () => updateSettings({ theme: 'frosted-cream-light' }) },
    ],
    [activePath, handleSaveFile, handleRunActiveFile, speakText, settings.snowfall, updateSettings]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaletteMode('commands');
        setPaletteOpen(true);
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaletteMode('files');
        setPaletteOpen(true);
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activePath) void handleSaveFile(activePath);
      } else if (mod && e.key === '`') {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePath, handleSaveFile]);

  // Smooth drag resizers
  const startDrag = (kind: 'sidebar' | 'nova' | 'terminal', startEvent: React.MouseEvent) => {
    startEvent.preventDefault();
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    const initSidebar = sidebarWidth;
    const initNova = novaWidth;
    const initTerm = terminalHeight;

    const onMove = (e: MouseEvent) => {
      if (kind === 'sidebar') {
        setSidebarWidth(Math.min(460, Math.max(200, initSidebar + (e.clientX - startX))));
      } else if (kind === 'nova') {
        setNovaWidth(Math.min(580, Math.max(300, initNova - (e.clientX - startX))));
      } else if (kind === 'terminal') {
        setTerminalHeight(Math.min(540, Math.max(120, initTerm - (e.clientY - startY))));
      }
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const activeTabObj = tabs.find((t) => t.path === activePath);

  return (
    <div className="ide-shell">
      <div className="candy-top-rail" aria-hidden="true" />
      <SnowOverlay enabled={settings.snowfall} />

      {/* TOP TITLE / ACTION BAR */}
      <header className="ide-topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <img src="/nova/nova-idle.png" alt="Gingerbread Starr Nova" className="brand-avatar" />
            <div className="brand-text">
              <span className="brand-title">Gingerbread Starr Nova</span>
              <span className="brand-sub">AI IDE</span>
            </div>
          </div>

          <select
            className="workspace-pill-select"
            value={settings.workspaceMode}
            onChange={(e) => updateSettings({ workspaceMode: e.target.value as IdeSettings['workspaceMode'] })}
            title="Switch workspace root"
          >
            <option value="sandbox">🍪 workspace/ (Sandbox)</option>
            <option value="repo">📦 repo/ (Full Repo)</option>
          </select>
        </div>

        <div className="topbar-center">
          <button
            className="command-search-bar"
            onClick={() => {
              setPaletteMode('files');
              setPaletteOpen(true);
            }}
            title="Quick Open files (Ctrl+P) or Commands (Ctrl+Shift+P)"
          >
            <Command size={13} />
            <span>Search files or run command…</span>
            <kbd>Ctrl+P</kbd>
          </button>
        </div>

        <div className="topbar-right">
          <button className="top-pill-btn run" onClick={() => void handleRunActiveFile()} title="Run active file">
            <Play size={13} /> Run
          </button>
          <button
            className={`top-pill-btn ${viewMode === 'preview' ? 'active' : ''}`}
            onClick={() => setViewMode((m) => (m === 'preview' ? 'editor' : 'preview'))}
            title="Toggle Live Web Preview"
          >
            <Eye size={13} /> Preview
          </button>
          <button
            className={`top-pill-btn ${isSpeaking ? 'speaking' : ''}`}
            onClick={() => {
              if (isSpeaking) stopSpeech();
              else {
                setSidebarOpen(true);
                setSidebarTab('voice');
              }
            }}
            title="Open Fish Audio Voice Studio / Stop Speech"
          >
            {isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
            <span>{isSpeaking ? 'Stop Voice' : 'Fish Voice'}</span>
          </button>

          <div className="top-icon-group">
            <button
              className={`icon-btn ${settings.snowfall ? 'active' : ''}`}
              onClick={() => updateSettings({ snowfall: !settings.snowfall })}
              title="Toggle Starlight Snowfall"
            >
              <Snowflake size={14} />
            </button>
            <button
              className={`icon-btn ${sidebarOpen ? 'active' : ''}`}
              onClick={() => setSidebarOpen((v) => !v)}
              title="Toggle Sidebar (Ctrl+B)"
            >
              <PanelLeft size={14} />
            </button>
            <button
              className={`icon-btn ${terminalOpen ? 'active' : ''}`}
              onClick={() => setTerminalOpen((v) => !v)}
              title="Toggle Linux Terminal (Ctrl+`)"
            >
              <PanelBottom size={14} />
            </button>
            <button
              className={`icon-btn ${novaOpen ? 'active' : ''}`}
              onClick={() => setNovaOpen((v) => !v)}
              title="Toggle Nova AI Panel"
            >
              <PanelRight size={14} />
            </button>
            <button
              className="icon-btn"
              onClick={() => {
                setSettingsInitialTab('openrouter');
                setSettingsOpen(true);
              }}
              title="IDE Settings"
            >
              <Settings size={14} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN IDE BODY */}
      <div className="ide-main">
        {/* LEFT ACTIVITY BAR */}
        <nav className="activity-bar" aria-label="IDE Panels">
          {(
            [
              { id: 'files', icon: Files, label: 'File Explorer' },
              { id: 'search', icon: Search, label: 'Search Workspace' },
              { id: 'git', icon: GitBranch, label: 'Git Source Control' },
              { id: 'voice', icon: Mic, label: 'Fish Audio Voice Studio' },
              { id: 'tools', icon: Cookie, label: 'Bakery Tools & Templates' },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = sidebarOpen && sidebarTab === item.id;
            return (
              <button
                key={item.id}
                className={`activity-btn ${active ? 'active' : ''}`}
                onClick={() => {
                  if (sidebarOpen && sidebarTab === item.id) {
                    setSidebarOpen(false);
                  } else {
                    setSidebarTab(item.id);
                    setSidebarOpen(true);
                  }
                }}
                title={item.label}
              >
                <Icon size={18} />
                {item.id === 'git' && gitStatus && gitStatus.files.length > 0 && (
                  <span className="activity-badge">{gitStatus.files.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* LEFT SIDEBAR DRAWER */}
        {sidebarOpen && (
          <>
            <div className="sidebar-slot" style={{ width: `${sidebarWidth}px` }}>
              <SidebarPanels
                activeTab={sidebarTab}
                workspaceMode={settings.workspaceMode}
                tree={tree}
                activeFilePath={activePath}
                gitStatus={gitStatus}
                fishStatus={fishStatus}
                settings={settings}
                isSpeaking={isSpeaking}
                onUpdateSettings={updateSettings}
                onOpenFile={openFile}
                onCreateFile={handleCreateFile}
                onCreateFolder={handleCreateFolder}
                onDeletePath={handleDeletePath}
                onRenamePath={handleRenamePath}
                onRefreshTree={refreshTree}
                onRefreshGit={refreshGit}
                onRefreshFishStatus={refreshFishStatus}
                onOpenGitDiff={handleOpenGitDiff}
                onRunTerminalCommand={handleRunTerminalCommand}
                onSpeakText={speakText}
                onStopSpeech={stopSpeech}
                onNotify={notify}
              />
            </div>
            <div className="resizer-v" onMouseDown={(e) => startDrag('sidebar', e)} />
          </>
        )}

        {/* CENTER COLUMN: MONACO EDITOR + LINUX TERMINAL */}
        <div className="center-column">
          <div className="editor-slot" style={{ display: terminalOpen && terminalExpanded ? 'none' : 'flex' }}>
            <CodeWorkbench
              tabs={tabs}
              activePath={activePath}
              secondaryPath={secondaryPath}
              viewMode={viewMode}
              diffState={diffState}
              previewPath={previewPath}
              previewNonce={previewNonce}
              settings={settings}
              workspaceMode={settings.workspaceMode}
              onSelectTab={setActivePath}
              onSelectSecondary={setSecondaryPath}
              onCloseTab={handleCloseTab}
              onChangeContent={handleChangeContent}
              onSaveFile={handleSaveFile}
              onRunActiveFile={handleRunActiveFile}
              onChangeViewMode={setViewMode}
              onRefreshPreview={() => setPreviewNonce((n) => n + 1)}
              onCloseDiff={() => setViewMode('editor')}
              onCursorChange={(line, col) => setCursorPos({ line, col })}
              onSelectionChange={setSelectedCode}
              onAskNovaWithSelection={handleAskNovaWithSelection}
              editorInstanceRef={editorRef}
              jumpRequest={jumpRequest}
            />
          </div>

          {terminalOpen && (
            <>
              {!terminalExpanded && (
                <div className="resizer-h" onMouseDown={(e) => startDrag('terminal', e)} />
              )}
              <div
                className="terminal-slot"
                style={{ height: terminalExpanded ? '100%' : `${terminalHeight}px` }}
              >
                <LinuxTerminal
                  ref={terminalRef}
                  workspaceMode={settings.workspaceMode}
                  theme={settings.theme}
                  expanded={terminalExpanded}
                  onToggleExpand={() => setTerminalExpanded((v) => !v)}
                  onStatusChange={setTermConnected}
                  onSendOutputToNova={(output) => {
                    setNovaOpen(true);
                    void handleSendPrompt(
                      `Analyze this Linux terminal output and help fix any errors or suggest next steps:\n\n\`\`\`text\n${output.slice(-2600)}\n\`\`\``,
                      { activeFile: true, selection: false, terminal: false, tree: false }
                    );
                  }}
                />
              </div>
            </>
          )}
        </div>

        {/* RIGHT PANEL: GINGERBREAD STARR NOVA OPENROUTER AGENT */}
        {novaOpen && (
          <>
            <div className="resizer-v" onMouseDown={(e) => startDrag('nova', e)} />
            <div className="nova-slot" style={{ width: `${novaWidth}px` }}>
              <NovaChatPanel
                sessions={sessions}
                activeSessionId={activeSessionId}
                pose={novaPose}
                statusLine={novaStatusLine}
                isThinking={isThinking}
                isSpeaking={isSpeaking}
                audioLevel={audioLevel}
                settings={settings}
                serverHasOpenRouterKey={serverHasOrKey}
                inceptionStatus={inceptionStatus}
                nvidiaStatus={nvidiaStatus}
                activeFilePath={activePath}
                hasSelection={selectedCode.trim().length > 2}
                onSelectSession={setActiveSessionId}
                onNewSession={() => {
                  const s: ChatSession = {
                    id: `chat-${Date.now()}`,
                    title: `★ Session #${sessions.length + 1}`,
                    createdAt: Date.now(),
                    messages: [],
                  };
                  setSessions((prev) => [...prev, s]);
                  setActiveSessionId(s.id);
                }}
                onDeleteSession={(id) => {
                  setSessions((prev) => {
                    const remaining = prev.filter((s) => s.id !== id);
                    if (remaining.length === 0) return prev;
                    if (activeSessionId === id) setActiveSessionId(remaining[remaining.length - 1].id);
                    return remaining;
                  });
                }}
                onChangePose={setNovaPose}
                onUpdateSettings={updateSettings}
                onSendPrompt={handleSendPrompt}
                onStopGeneration={() => abortRef.current?.abort()}
                onOpenSettings={(tab) => {
                  setSettingsInitialTab(tab);
                  setSettingsOpen(true);
                }}
                onSpeakText={(txt) => void speakText(txt)}
                onStopSpeech={stopSpeech}
                onInsertCode={handleInsertCode}
                onApplyCode={handleApplyCode}
                onRunCommand={handleRunTerminalCommand}
              />
            </div>
          </>
        )}
      </div>

      {/* BOTTOM STATUS BAR */}
      <footer className="ide-statusbar">
        <div className="status-left">
          <button
            className="status-item"
            onClick={() => {
              setSidebarOpen(true);
              setSidebarTab('git');
            }}
            title="Git Source Control"
          >
            <GitBranch size={12} />
            <span>{gitStatus?.initialized ? gitStatus.branch : 'no-git'}</span>
          </button>

          <button
            className="status-item"
            onClick={() => setTerminalOpen((v) => !v)}
            title="Linux PTY Terminal Status"
          >
            <TerminalIcon size={12} />
            <span className={`status-dot-sm ${termConnected ? 'online' : 'warn'}`} />
            <span>Linux bash ({sysInfo?.pythonVersion ? sysInfo.pythonVersion.replace('Python ', 'Py ') : 'PTY'})</span>
          </button>

          {activeTabObj && (
            <span className="status-item muted">
              Ln {cursorPos.line}, Col {cursorPos.col} • {activeTabObj.language.toUpperCase()}
            </span>
          )}
        </div>

        <div className="status-right">
          <button
            className="status-item"
            onClick={() => {
              setSettingsInitialTab(
                isCustomModelId(settings.selectedModel)
                  ? 'custom'
                  : isNvidiaModelId(settings.selectedModel)
                  ? 'nvidia'
                  : isInceptionModelId(settings.selectedModel)
                  ? 'inception'
                  : 'openrouter'
              );
              setSettingsOpen(true);
            }}
            title="AI Model & Provider Settings"
          >
            <Sparkles size={12} />
            <span>
              {(() => {
                const cp = parseCustomModelId(settings.selectedModel);
                if (cp) {
                  const found = settings.customProviders.find((p) => p.id === cp.providerId);
                  return found?.name || 'Custom AI';
                }
                if (isNvidiaModelId(settings.selectedModel)) return 'NVIDIA NIM';
                if (isInceptionModelId(settings.selectedModel)) return 'Inception Labs';
                return 'OpenRouter';
              })()}
              : {getDisplayModelSlug(settings.selectedModel).split('/').pop()} ({settings.agentMode ? 'Agent' : 'Chat'})
            </span>
          </button>

          <button
            className="status-item"
            onClick={() => {
              setSidebarOpen(true);
              setSidebarTab('voice');
            }}
            title="Fish Audio Voice Server"
          >
            <span className={`status-dot-sm ${fishStatus?.configured || settings.fishApiKey ? 'online' : 'warn'}`} />
            <span>Fish Audio • {settings.fishModel}</span>
          </button>
        </div>
      </footer>

      {/* MODALS & TOASTS */}
      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        settings={settings}
        fishStatus={fishStatus}
        inceptionStatus={inceptionStatus}
        nvidiaStatus={nvidiaStatus}
        serverHasOpenRouterKey={serverHasOrKey}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onTestFishVoice={() =>
          void speakText("Hi! This is Gingerbread Starr Nova testing your Fish Audio server! Everything sounds starry and bright!")
        }
        onWorkspaceReset={() => {
          void refreshTree();
          void refreshGit();
        }}
        onNotify={notify}
      />

      <CommandPalette
        open={paletteOpen}
        mode={paletteMode}
        tree={tree}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
        onOpenFile={(p) => void openFile(p)}
      />

      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-card ${t.kind}`}>
            <strong>{t.title}</strong>
            {t.detail && <span>{t.detail}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
