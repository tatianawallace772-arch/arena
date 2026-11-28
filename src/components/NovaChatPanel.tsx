import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  EyeOff,
  FolderTree,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Plug,
  Plus,
  Radar,
  RefreshCw,
  Repeat2,
  Send,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Volume2,
  Wrench,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  buildCustomProviderModelOptions,
  CURATED_OPENROUTER_MODELS,
  fetchLiveCustomProviderModels,
  fetchLiveInceptionModels,
  fetchLiveNvidiaModels,
  fetchLiveOpenRouterModels,
  formatContextLength,
  getAiBackendForModel,
  getDisplayModelSlug,
  mergeCuratedWithLiveModels,
  parseCustomModelId,
} from '../lib/openrouter';
import type {
  ChatMessage,
  ChatSession,
  IdeSettings,
  InceptionReasoningEffort,
  InceptionStatusData,
  NovaPose,
  NvidiaStatusData,
  OpenRouterModelOption,
} from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { NovaStage } from './NovaStage';

interface NovaChatPanelProps {
  sessions: ChatSession[];
  activeSessionId: string;
  pose: NovaPose;
  statusLine: string;
  isThinking: boolean;
  isSpeaking: boolean;
  audioLevel: number;
  settings: IdeSettings;
  serverHasOpenRouterKey: boolean;
  inceptionStatus: InceptionStatusData | null;
  nvidiaStatus: NvidiaStatusData | null;
  activeFilePath: string | null;
  hasSelection: boolean;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  onChangePose: (pose: NovaPose) => void;
  onUpdateSettings: (patch: Partial<IdeSettings>) => void;
  onSendPrompt: (
    prompt: string,
    attachments: { activeFile: boolean; selection: boolean; terminal: boolean; tree: boolean }
  ) => void;
  onStopGeneration: () => void;
  onOpenSettings: (
    tab: 'inception' | 'nvidia' | 'openrouter' | 'custom' | 'fish' | 'editor' | 'workspace'
  ) => void;
  onSpeakText: (text: string) => void;
  onStopSpeech: () => void;
  onInsertCode: (code: string) => void;
  onApplyCode: (code: string) => void;
  onRunCommand: (cmd: string) => void;
}

type ModelFilterTab =
  | 'all'
  | 'inception'
  | 'nvidia'
  | 'custom'
  | 'stealth'
  | 'recursive'
  | 'frontier'
  | 'coding'
  | 'free'
  | 'newest'
  | 'router';

const MODEL_FILTER_TABS: Array<{ id: ModelFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'inception', label: 'Inception' },
  { id: 'nvidia', label: 'NVIDIA NIM' },
  { id: 'custom', label: 'Custom' },
  { id: 'stealth', label: 'Stealth' },
  { id: 'recursive', label: 'Recursive' },
  { id: 'frontier', label: 'Frontier' },
  { id: 'coding', label: 'Coding' },
  { id: 'free', label: 'Free' },
  { id: 'newest', label: 'Newest Live' },
  { id: 'router', label: 'Routers' },
];

const STARTER_PROMPTS = [
  'Inspect the workspace files and explain how the project is structured.',
  'Run hello_nova.py in the Linux terminal and upgrade it with colorful animated output!',
  'Build a new festive Pomodoro timer web app (pomodoro.html) and tell me how to preview it.',
  'Review my active file for bugs, edge cases, and cleaner architecture.',
];

interface SpeechRecLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const NovaChatPanel: React.FC<NovaChatPanelProps> = ({
  sessions,
  activeSessionId,
  pose,
  statusLine,
  isThinking,
  isSpeaking,
  audioLevel,
  settings,
  serverHasOpenRouterKey,
  inceptionStatus,
  nvidiaStatus,
  activeFilePath,
  hasSelection,
  onSelectSession,
  onNewSession,
  onDeleteSession,
  onChangePose,
  onUpdateSettings,
  onSendPrompt,
  onStopGeneration,
  onOpenSettings,
  onSpeakText,
  onStopSpeech,
  onInsertCode,
  onApplyCode,
  onRunCommand,
}) => {
  const [input, setInput] = useState('');
  const [attachFile, setAttachFile] = useState(true);
  const [attachSel, setAttachSel] = useState(false);
  const [attachTerm, setAttachTerm] = useState(false);
  const [attachTree, setAttachTree] = useState(false);

  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [modelFilter, setModelFilter] = useState<ModelFilterTab>('all');
  const [allModels, setAllModels] = useState<OpenRouterModelOption[]>(CURATED_OPENROUTER_MODELS);
  const [loadingModels, setLoadingModels] = useState(false);
  const [liveSyncedCount, setLiveSyncedCount] = useState<number | null>(null);
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());
  const [expandedReasoning, setExpandedReasoning] = useState<Set<string>>(new Set());
  const [listening, setListening] = useState(false);

  const recRef = useRef<SpeechRecLike | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const modelPickerRef = useRef<HTMLDivElement | null>(null);
  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const messages = activeSession?.messages || [];

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isThinking]);

  useEffect(() => {
    if (hasSelection) setAttachSel(true);
  }, [hasSelection]);

  // Close model dropdown on click outside
  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (modelPickerRef.current && !modelPickerRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [modelMenuOpen]);

  const [liveCustomModels, setLiveCustomModels] = useState<OpenRouterModelOption[]>([]);

  const configuredCustomModels = useMemo(
    () => buildCustomProviderModelOptions(settings.customProviders || []),
    [settings.customProviders]
  );

  const combinedAllModels = useMemo(() => {
    const enabledProviderIds = new Set(
      (settings.customProviders || []).filter((p) => p.enabled).map((p) => p.id)
    );
    const activeLiveCustom = liveCustomModels.filter(
      (m) => m.customProviderId && enabledProviderIds.has(m.customProviderId)
    );
    const seen = new Set<string>();
    const mergedCustom: OpenRouterModelOption[] = [];
    for (const m of [...configuredCustomModels, ...activeLiveCustom]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        mergedCustom.push(m);
      }
    }
    const baseNonCustom = allModels.filter((m) => !m.isCustom);
    return [...baseNonCustom, ...mergedCustom];
  }, [allModels, configuredCustomModels, liveCustomModels, settings.customProviders]);

  const loadLiveModels = useCallback(async () => {
    setLoadingModels(true);
    try {
      const enabledCustom = (settings.customProviders || []).filter((p) => p.enabled && p.baseUrl);
      const [orRes, incRes, nvRes, ...customResults] = await Promise.allSettled([
        fetchLiveOpenRouterModels(settings.openRouterKey, settings.openRouterBaseUrl),
        fetchLiveInceptionModels(settings.inceptionKey, settings.inceptionBaseUrl),
        fetchLiveNvidiaModels(settings.nvidiaApiKey, settings.nvidiaBaseUrl),
        ...enabledCustom.map((p) => fetchLiveCustomProviderModels(p)),
      ]);
      const liveOr = orRes.status === 'fulfilled' ? orRes.value : [];
      const liveInc = incRes.status === 'fulfilled' ? incRes.value : [];
      const liveNv = nvRes.status === 'fulfilled' ? nvRes.value : [];
      const fetchedCustom = customResults.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      setLiveCustomModels(fetchedCustom);

      if (liveOr.length > 0 || liveInc.length > 0 || liveNv.length > 0) {
        setAllModels(mergeCuratedWithLiveModels(liveOr, liveInc, liveNv));
        setLiveSyncedCount(liveOr.length + liveInc.length + liveNv.length + fetchedCustom.length);
      } else if (fetchedCustom.length > 0) {
        setLiveSyncedCount(fetchedCustom.length);
      }
    } catch {
      // Keep curated late-2026 catalog if offline/blocked
    } finally {
      setLoadingModels(false);
    }
  }, [
    settings.openRouterKey,
    settings.openRouterBaseUrl,
    settings.inceptionKey,
    settings.inceptionBaseUrl,
    settings.nvidiaApiKey,
    settings.nvidiaBaseUrl,
    settings.customProviders,
  ]);

  // Silently sync live OpenRouter + Inception Labs + NVIDIA NIM + Custom catalogs on mount
  useEffect(() => {
    void loadLiveModels();
  }, [loadLiveModels]);

  const liveActiveStealthModels = useMemo(
    () => combinedAllModels.filter((m) => m.isStealth && m.isLiveDiscovered),
    [combinedAllModels]
  );

  const customModelsCount = useMemo(
    () => combinedAllModels.filter((m) => m.isCustom || m.apiBackend === 'custom').length,
    [combinedAllModels]
  );

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    let list = combinedAllModels;

    if (modelFilter === 'inception') {
      list = combinedAllModels.filter((m) => m.isInception || m.apiBackend === 'inception' || m.category === 'inception');
    } else if (modelFilter === 'nvidia') {
      list = combinedAllModels.filter((m) => m.isNvidia || m.apiBackend === 'nvidia' || m.category === 'nvidia');
    } else if (modelFilter === 'custom') {
      list = combinedAllModels.filter((m) => m.isCustom || m.apiBackend === 'custom' || m.category === 'custom');
    } else if (modelFilter === 'stealth') {
      list = combinedAllModels.filter((m) => m.isStealth || m.category === 'stealth');
    } else if (modelFilter === 'recursive') {
      list = combinedAllModels.filter((m) => m.isRecursive || m.category === 'recursive');
    } else if (modelFilter === 'frontier') {
      list = combinedAllModels.filter((m) => m.category === 'frontier');
    } else if (modelFilter === 'coding') {
      list = combinedAllModels.filter(
        (m) => m.category === 'coding' || m.isRecursive || m.isInception || m.isNvidia || m.isCustom
      );
    } else if (modelFilter === 'free') {
      list = combinedAllModels.filter((m) => m.free);
    } else if (modelFilter === 'router') {
      list = combinedAllModels.filter((m) => m.category === 'router');
    } else if (modelFilter === 'newest') {
      list = [...combinedAllModels]
        .filter((m) => (m.created || 0) > 0 || m.isLiveDiscovered)
        .sort((a, b) => (b.created || 0) - (a.created || 0));
      if (list.length === 0) {
        list = combinedAllModels.filter(
          (m) => m.tag?.includes('NOV') || m.isInception || m.isNvidia || m.isCustom || m.isRecursive || m.isStealth
        );
      }
    }

    return list
      .filter(
        (m) =>
          !q ||
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q) ||
          (m.description || '').toLowerCase().includes(q) ||
          (m.tag || '').toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [combinedAllModels, modelSearch, modelFilter]);

  const currentModelInfo = useMemo(() => {
    const found = combinedAllModels.find((m) => m.id === settings.selectedModel);
    if (found) return found;
    const custom = parseCustomModelId(settings.selectedModel);
    if (custom) {
      const prov = (settings.customProviders || []).find((p) => p.id === custom.providerId);
      return {
        id: settings.selectedModel,
        name: custom.modelId.split('/').pop() || custom.modelId,
        provider: prov?.name || custom.providerId,
        isCustom: true,
      } as OpenRouterModelOption;
    }
    return {
      id: settings.selectedModel,
      name: getDisplayModelSlug(settings.selectedModel).split('/').pop() || settings.selectedModel,
      provider: settings.selectedModel.split('/')[0] || 'OpenRouter',
    } as OpenRouterModelOption;
  }, [combinedAllModels, settings.selectedModel, settings.customProviders]);

  const toggleVoiceInput = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;
    setInput('');
    onSendPrompt(trimmed, {
      activeFile: attachFile,
      selection: attachSel && hasSelection,
      terminal: attachTerm,
      tree: attachTree,
    });
  };

  const toggleToolDetail = (id: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleReasoning = (id: string) => {
    setExpandedReasoning((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getTagClass = (m: OpenRouterModelOption) => {
    if (m.isInception || m.apiBackend === 'inception') return 'model-tag inception';
    if (m.isNvidia || m.apiBackend === 'nvidia') return 'model-tag nvidia';
    if (m.isCustom || m.apiBackend === 'custom') return 'model-tag custom';
    if (m.isStealth && m.isLiveDiscovered) return 'model-tag stealth-live';
    if (m.isStealth) return 'model-tag stealth';
    if (m.isRecursive) return 'model-tag recursive';
    if (m.category === 'router') return 'model-tag router';
    if (m.free) return 'model-tag free';
    return 'model-tag';
  };

  const activeBackend = getAiBackendForModel(settings.selectedModel, combinedAllModels);
  const isInceptionActive = activeBackend === 'inception';
  const isNvidiaActive = activeBackend === 'nvidia';
  const isCustomActive = activeBackend === 'custom';
  const hasActiveBackendKey = isCustomActive
    ? true
    : isInceptionActive
    ? Boolean(settings.inceptionKey.trim() || inceptionStatus?.configured)
    : isNvidiaActive
    ? Boolean(settings.nvidiaApiKey.trim() || nvidiaStatus?.configured)
    : Boolean(settings.openRouterKey.trim() || serverHasOpenRouterKey);

  const renderMessage = (msg: ChatMessage) => {
    const isUser = msg.role === 'user';
    return (
      <div key={msg.id} className={`chat-msg ${isUser ? 'user' : 'assistant'}`}>
        <div className="chat-msg-head">
          <div className="chat-msg-author">
            {isUser ? (
              <span>You</span>
            ) : (
              <>
                <img
                  src={`/nova/nova-${msg.pose || 'idle'}.png`}
                  alt="Nova"
                  className="chat-avatar-tiny"
                />
                <span>Nova</span>
                {msg.model && (
                  <span className="chat-model-chip">{getDisplayModelSlug(msg.model).split('/').pop()}</span>
                )}
              </>
            )}
          </div>
          {!isUser && msg.content && (
            <button
              className="chat-speak-btn"
              onClick={() => onSpeakText(msg.content)}
              title="Read aloud with Fish Audio"
            >
              <Volume2 size={12} /> Speak
            </button>
          )}
        </div>

        {/* Reasoning disclosure (Claude thinking, GPT-6.2, DeepSeek, etc.) */}
        {msg.reasoning && (
          <div className="reasoning-card">
            <button className="reasoning-toggle" onClick={() => toggleReasoning(msg.id)}>
              {expandedReasoning.has(msg.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <Brain size={12} /> Thinking process ({msg.reasoning.length} chars)
            </button>
            {expandedReasoning.has(msg.id) && (
              <pre className="reasoning-text">{msg.reasoning}</pre>
            )}
          </div>
        )}

        {/* Agentic Tool Executions */}
        {msg.toolExecutions && msg.toolExecutions.length > 0 && (
          <div className="tool-cards-stack">
            {msg.toolExecutions.map((tool) => {
              const open = expandedTools.has(tool.id);
              const argPreview =
                typeof tool.args?.path === 'string'
                  ? tool.args.path
                  : typeof tool.args?.command === 'string'
                  ? tool.args.command
                  : typeof tool.args?.query === 'string'
                  ? tool.args.query
                  : '';
              return (
                <div key={tool.id} className={`tool-card ${tool.status}`}>
                  <button className="tool-card-head" onClick={() => toggleToolDetail(tool.id)}>
                    {tool.status === 'running' ? (
                      <Loader2 size={12} className="spin" />
                    ) : tool.status === 'done' ? (
                      <CheckCircle2 size={12} className="ok-ico" />
                    ) : (
                      <XCircle size={12} className="err-ico" />
                    )}
                    <Wrench size={11} />
                    <strong>{tool.name}</strong>
                    {argPreview && <code className="tool-arg-preview">{argPreview}</code>}
                    <span className="tool-chevron">
                      {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    </span>
                  </button>
                  {open && (
                    <div className="tool-card-body">
                      <div className="tool-section-lbl">Arguments</div>
                      <pre>{JSON.stringify(tool.args, null, 2)}</pre>
                      {tool.output && (
                        <>
                          <div className="tool-section-lbl">Output</div>
                          <pre>{tool.output.slice(0, 2200)}</pre>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {msg.error && <div className="chat-error-banner">{msg.error}</div>}

        {msg.content && (
          <MarkdownRenderer
            content={msg.content}
            onInsertCode={onInsertCode}
            onApplyCode={onApplyCode}
            onRunCommand={onRunCommand}
          />
        )}
      </div>
    );
  };

  return (
    <section className="nova-panel">
      {/* Reactive Gingerbread Starr Nova Stage */}
      <NovaStage
        pose={pose}
        onChangePose={onChangePose}
        isThinking={isThinking}
        isSpeaking={isSpeaking}
        audioLevel={audioLevel}
        statusLine={statusLine}
        onSpeakGreeting={onSpeakText}
        onStopSpeech={onStopSpeech}
      />

      {/* Mode, Session & OpenRouter Model Controls */}
      <div className="nova-toolbar">
        <div className="nova-mode-row">
          <div className="segmented-toggle" role="group" aria-label="AI Mode">
            <button
              className={!settings.agentMode ? 'active' : ''}
              onClick={() => onUpdateSettings({ agentMode: false })}
              title="Chat Mode: Answers with copyable/applicable code"
            >
              Chat
            </button>
            <button
              className={settings.agentMode ? 'active' : ''}
              onClick={() => onUpdateSettings({ agentMode: true })}
              title="Agent Mode: Nova reads/edits workspace files & runs Linux commands"
            >
              <Sparkles size={11} /> Agent
            </button>
          </div>

          <div className="session-controls">
            <select
              className="session-select"
              value={activeSessionId}
              onChange={(e) => onSelectSession(e.target.value)}
              title="Switch conversation"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <button className="icon-btn" onClick={onNewSession} title="New Chat Session">
              <MessageSquarePlus size={14} />
            </button>
            {sessions.length > 1 && (
              <button
                className="icon-btn"
                onClick={() => onDeleteSession(activeSessionId)}
                title="Delete current chat"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Unified Inception Labs + NVIDIA NIM + Custom + OpenRouter Model Picker */}
        <div className="model-picker-wrap" ref={modelPickerRef}>
          <button
            className="model-picker-trigger"
            onClick={() => setModelMenuOpen((v) => !v)}
            title={`Selected AI model (${
              isCustomActive
                ? currentModelInfo.provider
                : isInceptionActive
                ? 'Inception Labs'
                : isNvidiaActive
                ? 'NVIDIA NIM'
                : 'OpenRouter'
            }): ${getDisplayModelSlug(settings.selectedModel)}`}
          >
            {isInceptionActive ? (
              <Zap size={13} className="inception-ico" />
            ) : isNvidiaActive ? (
              <Cpu size={13} className="nvidia-ico" />
            ) : isCustomActive ? (
              <Plug size={13} className="custom-ico" />
            ) : currentModelInfo.isStealth ? (
              <EyeOff size={13} className="stealth-ico" />
            ) : currentModelInfo.isRecursive ? (
              <Repeat2 size={13} className="recursive-ico" />
            ) : (
              <Bot size={13} />
            )}
            <span className="model-trigger-name">{currentModelInfo.name}</span>
            {liveActiveStealthModels.length > 0 && (
              <span
                className="stealth-radar-pill"
                title={`${liveActiveStealthModels.length} live Stealth preview model(s) detected on OpenRouter`}
              >
                <Radar size={10} /> {liveActiveStealthModels.length}
              </span>
            )}
            <span className="model-trigger-id">{currentModelInfo.provider}</span>
            <ChevronDown size={13} />
          </button>
          <button
            className="icon-btn"
            onClick={() =>
              onOpenSettings(
                isCustomActive
                  ? 'custom'
                  : isInceptionActive
                  ? 'inception'
                  : isNvidiaActive
                  ? 'nvidia'
                  : 'openrouter'
              )
            }
            title={
              isCustomActive
                ? 'Manage Custom AI Providers'
                : isInceptionActive
                ? 'Inception Labs API & Reasoning Settings'
                : isNvidiaActive
                ? 'NVIDIA NIM API & Auto Base URL Settings'
                : 'OpenRouter API Key & Model Settings'
            }
          >
            <Settings2 size={14} />
          </button>

          {modelMenuOpen && (
            <div className="model-dropdown">
              <div className="model-dropdown-top">
                <input
                  autoFocus
                  value={modelSearch}
                  onChange={(e) => setModelSearch(e.target.value)}
                  placeholder="Search models or paste any slug (e.g. stealth/...)"
                />
                <button
                  className="icon-btn"
                  onClick={() => void loadLiveModels()}
                  title="Sync full live OpenRouter catalog & scan for active Stealth models"
                  disabled={loadingModels}
                >
                  <RefreshCw size={13} className={loadingModels ? 'spin' : ''} />
                </button>
              </div>

              {/* Category Filter Pills */}
              <div className="model-category-pills" role="tablist" aria-label="Model categories">
                {MODEL_FILTER_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={modelFilter === t.id}
                    className={`model-cat-pill ${modelFilter === t.id ? 'active' : ''} ${
                      t.id === 'stealth' && liveActiveStealthModels.length > 0 ? 'has-live-stealth' : ''
                    }`}
                    onClick={() => setModelFilter(t.id)}
                  >
                    {t.label}
                    {t.id === 'stealth' && liveActiveStealthModels.length > 0 && (
                      <span className="stealth-count-dot">{liveActiveStealthModels.length}</span>
                    )}
                    {t.id === 'custom' && customModelsCount > 0 && (
                      <span className="custom-count-dot">{customModelsCount}</span>
                    )}
                  </button>
                ))}
              </div>

              {/* Custom Providers Quick-Manage Banner */}
              {modelFilter === 'custom' && (
                <div className="custom-picker-banner">
                  <Plug size={13} className="custom-ico" />
                  <div className="stealth-radar-copy">
                    <strong>
                      {(settings.customProviders || []).length > 0
                        ? `${(settings.customProviders || []).filter((p) => p.enabled).length} Custom Provider(s) Active`
                        : 'Add Any Custom AI Provider'}
                    </strong>
                    <span>
                      OpenAI-compatible (OpenAI, Gemini, Groq, xAI, DeepSeek, Ollama, LM Studio, vLLM) or Anthropic API.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => {
                      setModelMenuOpen(false);
                      onOpenSettings('custom');
                    }}
                  >
                    <Plus size={11} /> Manage
                  </button>
                </div>
              )}

              {/* Stealth Radar / Sync Telemetry Bar */}
              {modelFilter === 'stealth' && (
                <div className="stealth-radar-banner">
                  <Radar size={13} className={loadingModels ? 'spin' : ''} />
                  <div className="stealth-radar-copy">
                    <strong>
                      {liveActiveStealthModels.length > 0
                        ? `${liveActiveStealthModels.length} Active Stealth Preview(s) Live!`
                        : 'Stealth Radar Ready'}
                    </strong>
                    <span>
                      {liveActiveStealthModels.length > 0
                        ? 'Auto-discovered from OpenRouter live API + revealed stealth alumni below.'
                        : 'Click refresh to scan live stealth/* drops, or pick revealed stealth alumni below.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => void loadLiveModels()}
                    disabled={loadingModels}
                  >
                    {loadingModels ? 'Scanning…' : 'Scan'}
                  </button>
                </div>
              )}

              {/* Custom slug shortcut & live catalog status */}
              <div className="model-filter-row">
                <span className="model-catalog-meta">
                  {liveSyncedCount
                    ? `Live synced: ${liveSyncedCount} models (Inception + NIM + OpenRouter)`
                    : `Curated Nov 2026 catalog (${CURATED_OPENROUTER_MODELS.length} models)`}
                </span>
                {(modelSearch.trim().includes('/') ||
                  modelSearch.trim().toLowerCase().startsWith('mercury') ||
                  modelSearch.trim().toLowerCase().startsWith('nim:')) && (
                  <button
                    type="button"
                    className="mini-action-btn"
                    onClick={() => {
                      const raw = modelSearch.trim();
                      const chosen =
                        modelFilter === 'nvidia' && !raw.toLowerCase().startsWith('nim:')
                          ? `nim:${raw}`
                          : raw;
                      onUpdateSettings({ selectedModel: chosen });
                      setModelMenuOpen(false);
                    }}
                  >
                    Use “{modelSearch.trim().slice(0, 26)}”
                  </button>
                )}
              </div>

              <div className="model-list">
                {filteredModels.length === 0 ? (
                  <div className="model-empty-row">
                    No matching models. Type any <code>provider/model-slug</code> above to use it directly!
                  </div>
                ) : (
                  filteredModels.map((m) => {
                    const ctxLabel = formatContextLength(m.contextLength);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`model-option ${m.id === settings.selectedModel ? 'selected' : ''}`}
                        onClick={() => {
                          onUpdateSettings({ selectedModel: m.id });
                          setModelMenuOpen(false);
                        }}
                      >
                        <div className="model-opt-main">
                          <strong className="model-opt-title">{m.name}</strong>
                          {m.tag && <span className={getTagClass(m)}>{m.tag}</span>}
                        </div>
                        {m.description && <div className="model-opt-desc">{m.description}</div>}
                        <div className="model-opt-foot">
                          <span className="model-opt-id">{getDisplayModelSlug(m.id)}</span>
                          <span className="model-opt-specs">
                            {ctxLabel && <span>{ctxLabel}</span>}
                            {m.pricingLabel && <span className={m.free ? 'spec-free' : ''}>{m.pricingLabel}</span>}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
        {/* Inception Diffusion Reasoning Effort Strip */}
        {isInceptionActive && (
          <div className="inception-effort-bar">
            <span className="inception-effort-lbl">
              <Zap size={11} className="inception-ico" /> Diffusion Effort
            </span>
            <div className="inception-effort-pills">
              {(['instant', 'low', 'medium', 'high'] as InceptionReasoningEffort[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className={settings.inceptionReasoningEffort === lvl ? 'active' : ''}
                  onClick={() => onUpdateSettings({ inceptionReasoningEffort: lvl })}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* API Key Onboarding Banner when active provider is unset */}
      {!hasActiveBackendKey && (
        <div className="or-key-banner">
          <KeyRound size={14} />
          <div className="or-key-banner-text">
            <strong>
              {isInceptionActive
                ? 'Connect Inception Labs API'
                : isNvidiaActive
                ? 'Connect NVIDIA NIM API'
                : 'Connect OpenRouter API'}
            </strong>
            <span>
              {isInceptionActive
                ? 'Add your Inception API key for 1,068 tok/s Mercury 3 diffusion models.'
                : isNvidiaActive
                ? 'Add your NVIDIA NIM key (nvapi-...) with auto base URL integrate.api.nvidia.com/v1.'
                : 'Add your OpenRouter key for Claude 5.5/Fable 5.2, GPT-6.2, Gemini 4, Recursive & Stealth models.'}
            </span>
          </div>
          <button
            className="mini-action-btn"
            onClick={() =>
              onOpenSettings(isInceptionActive ? 'inception' : isNvidiaActive ? 'nvidia' : 'openrouter')
            }
          >
            Add Key
          </button>
        </div>
      )}

      {/* Conversation Stream */}
      <div className="chat-stream">
        {messages.length === 0 ? (
          <div className="chat-empty-state">
            <div className="chat-empty-title">★ Ask Gingerbread Starr Nova</div>
            <p>
              {settings.agentMode
                ? 'Agent Mode is ON — Nova can read & edit your files and execute real Linux terminal commands via OpenRouter tool calling!'
                : 'Chat Mode is ON — ask questions, generate code, or switch to Agent Mode for autonomous edits.'}
            </p>
            <div className="starter-prompts">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  className="starter-chip"
                  onClick={() => setInput(sp)}
                >
                  <Sparkles size={11} />
                  <span>{sp}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map(renderMessage)
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Context Chips + Composer */}
      <form className="chat-composer" onSubmit={handleSubmit}>
        <div className="context-chips">
          <button
            type="button"
            className={`ctx-chip ${attachFile && activeFilePath ? 'on' : ''}`}
            disabled={!activeFilePath}
            onClick={() => setAttachFile((v) => !v)}
            title={activeFilePath ? `Attach active file: ${activeFilePath}` : 'No file open'}
          >
            <Code2 size={11} /> {activeFilePath ? activeFilePath.split('/').pop() : 'No file'}
          </button>
          <button
            type="button"
            className={`ctx-chip ${attachSel && hasSelection ? 'on' : ''}`}
            disabled={!hasSelection}
            onClick={() => setAttachSel((v) => !v)}
            title="Attach highlighted code selection"
          >
            @selection
          </button>
          <button
            type="button"
            className={`ctx-chip ${attachTerm ? 'on' : ''}`}
            onClick={() => setAttachTerm((v) => !v)}
            title="Attach recent Linux terminal output"
          >
            <Terminal size={11} /> @terminal
          </button>
          <button
            type="button"
            className={`ctx-chip ${attachTree ? 'on' : ''}`}
            onClick={() => setAttachTree((v) => !v)}
            title="Attach full workspace file list"
          >
            <FolderTree size={11} /> @files
          </button>
        </div>

        <div className="composer-input-wrap">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              settings.agentMode
                ? 'Tell Nova what to build, debug, or run in Linux... (Enter to send)'
                : 'Ask Nova about your code... (Enter to send)'
            }
          />
          <div className="composer-btns">
            <button
              type="button"
              className={`icon-btn ${listening ? 'recording' : ''}`}
              onClick={toggleVoiceInput}
              title={listening ? 'Stop dictation' : 'Voice input (Speech-to-Text)'}
            >
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
            {isThinking ? (
              <button
                type="button"
                className="send-btn stop"
                onClick={onStopGeneration}
                title="Stop generation"
              >
                <Square size={14} />
              </button>
            ) : (
              <button
                type="submit"
                className="send-btn"
                disabled={!input.trim()}
                title="Send to OpenRouter"
              >
                <Send size={14} />
              </button>
            )}
          </div>
        </div>
      </form>
    </section>
  );
};
