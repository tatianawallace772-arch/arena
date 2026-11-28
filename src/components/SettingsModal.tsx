import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FolderCog,
  KeyRound,
  Palette,
  RefreshCw,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { resetStarterWorkspace } from '../lib/api';
import {
  DEFAULT_NVIDIA_MODEL,
  fetchLiveInceptionModels,
  fetchLiveNvidiaModels,
  fetchLiveOpenRouterModels,
  resolveNvidiaBaseUrl,
} from '../lib/openrouter';
import type {
  FishStatusData,
  IdeSettings,
  InceptionReasoningEffort,
  InceptionStatusData,
  NvidiaStatusData,
  ThemeId,
} from '../types';

interface SettingsModalProps {
  open: boolean;
  initialTab: 'inception' | 'nvidia' | 'openrouter' | 'fish' | 'editor' | 'workspace';
  settings: IdeSettings;
  fishStatus: FishStatusData | null;
  inceptionStatus: InceptionStatusData | null;
  nvidiaStatus: NvidiaStatusData | null;
  serverHasOpenRouterKey: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<IdeSettings>) => void;
  onTestFishVoice: () => void;
  onWorkspaceReset: () => void;
  onNotify: (kind: 'info' | 'success' | 'warn' | 'error', title: string, detail?: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  settings,
  fishStatus,
  inceptionStatus,
  nvidiaStatus,
  serverHasOpenRouterKey,
  onClose,
  onUpdateSettings,
  onTestFishVoice,
  onWorkspaceReset,
  onNotify,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [showOrKey, setShowOrKey] = useState(false);
  const [showIncKey, setShowIncKey] = useState(false);
  const [showNvKey, setShowNvKey] = useState(false);
  const [showFishKey, setShowFishKey] = useState(false);
  const [testingOr, setTestingOr] = useState(false);
  const [orTestMsg, setOrTestMsg] = useState<string | null>(null);
  const [testingInc, setTestingInc] = useState(false);
  const [incTestMsg, setIncTestMsg] = useState<string | null>(null);
  const [testingNv, setTestingNv] = useState(false);
  const [nvTestMsg, setNvTestMsg] = useState<string | null>(null);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  if (!open) return null;

  const testOpenRouter = async () => {
    setTestingOr(true);
    setOrTestMsg(null);
    try {
      const models = await fetchLiveOpenRouterModels(settings.openRouterKey, settings.openRouterBaseUrl);
      const stealthCount = models.filter((m) => m.isStealth).length;
      const recursiveCount = models.filter((m) => m.isRecursive).length;
      const summary = `${models.length} live models (${stealthCount} stealth, ${recursiveCount} recursive)`;
      setOrTestMsg(`Connected! Loaded ${summary}.`);
      onNotify('success', 'OpenRouter live catalog synced', summary);
    } catch (err) {
      setOrTestMsg(`Connection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTestingOr(false);
    }
  };

  const testInception = async () => {
    setTestingInc(true);
    setIncTestMsg(null);
    try {
      const models = await fetchLiveInceptionModels(settings.inceptionKey, settings.inceptionBaseUrl);
      const ids = models.map((m) => m.id).join(', ');
      const summary = models.length > 0 ? `${models.length} model(s): ${ids}` : 'Connected (0 models returned)';
      setIncTestMsg(`Connected! ${summary}`);
      onNotify('success', 'Inception Labs connected', summary);
    } catch (err) {
      setIncTestMsg(`Connection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTestingInc(false);
    }
  };

  const testNvidia = async () => {
    setTestingNv(true);
    setNvTestMsg(null);
    try {
      const models = await fetchLiveNvidiaModels(settings.nvidiaApiKey, settings.nvidiaBaseUrl);
      const summary = `${models.length} live chat NIM model(s) via ${resolveNvidiaBaseUrl(settings.nvidiaBaseUrl)}`;
      setNvTestMsg(`Connected! ${summary}`);
      onNotify('success', 'NVIDIA NIM connected', summary);
    } catch (err) {
      setNvTestMsg(`Connection failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setTestingNv(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog settings-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <img src="/nova/nova-idle.png" alt="Nova" className="modal-nova-ico" />
            <div>
              <h2>Gingerbread Starr Nova IDE Settings</h2>
              <p>Configure Inception Labs, NVIDIA NIM, OpenRouter AI, Fish Audio Voice Server &amp; Workspace</p>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} title="Close Settings">
            <X size={16} />
          </button>
        </div>

        <div className="settings-layout">
          <nav className="settings-nav">
            <button className={tab === 'inception' ? 'active' : ''} onClick={() => setTab('inception')}>
              <Zap size={15} /> Inception Labs
            </button>
            <button className={tab === 'nvidia' ? 'active' : ''} onClick={() => setTab('nvidia')}>
              <Cpu size={15} /> NVIDIA NIM
            </button>
            <button className={tab === 'openrouter' ? 'active' : ''} onClick={() => setTab('openrouter')}>
              <KeyRound size={15} /> OpenRouter API
            </button>
            <button className={tab === 'fish' ? 'active' : ''} onClick={() => setTab('fish')}>
              <Volume2 size={15} /> Fish Audio Server
            </button>
            <button className={tab === 'editor' ? 'active' : ''} onClick={() => setTab('editor')}>
              <Palette size={15} /> Editor &amp; Theme
            </button>
            <button className={tab === 'workspace' ? 'active' : ''} onClick={() => setTab('workspace')}>
              <FolderCog size={15} /> Workspace
            </button>
          </nav>

          <div className="settings-body">
            {tab === 'inception' && (
              <div className="settings-group">
                <h3>Inception Labs Diffusion LLMs (Mercury 3)</h3>
                <p className="settings-hint">
                  Ultra-fast parallel-decoding diffusion models via{' '}
                  <code>https://api.inceptionlabs.ai/v1</code> — including flagship{' '}
                  <strong>Mercury 3</strong> (1,068 tok/s, 1M context, native tool calling) and{' '}
                  <strong>Mercury Edit 2</strong>.
                </p>

                <div className="server-badge-card">
                  <CheckCircle2 size={15} className="ok-ico" />
                  <div>
                    <strong>
                      Server Key:{' '}
                      {inceptionStatus?.configured
                        ? `Pre-loaded from server env (${inceptionStatus.keyPreview})`
                        : 'Not set in server env'}
                    </strong>
                    <div className="sub-note">
                      Endpoint: <code>{inceptionStatus?.endpoint || 'https://api.inceptionlabs.ai/v1/chat/completions'}</code>
                    </div>
                  </div>
                </div>

                <label className="field-label">
                  Optional Browser API Key Override (leave blank to use server key securely)
                  <div className="secret-input-row">
                    <input
                      type={showIncKey ? 'text' : 'password'}
                      value={settings.inceptionKey}
                      onChange={(e) => onUpdateSettings({ inceptionKey: e.target.value })}
                      placeholder="sk_... (optional override)"
                    />
                    <button type="button" className="icon-btn" onClick={() => setShowIncKey((v) => !v)}>
                      {showIncKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </label>

                <div className="two-col">
                  <label className="field-label">
                    Inception Base URL
                    <input
                      value={settings.inceptionBaseUrl}
                      onChange={(e) => onUpdateSettings({ inceptionBaseUrl: e.target.value })}
                      placeholder="https://api.inceptionlabs.ai/v1"
                    />
                  </label>

                  <label className="field-label">
                    Mercury Reasoning Effort
                    <select
                      value={settings.inceptionReasoningEffort}
                      onChange={(e) =>
                        onUpdateSettings({
                          inceptionReasoningEffort: e.target.value as InceptionReasoningEffort,
                        })
                      }
                    >
                      <option value="instant">instant (Fastest — 1,000+ tok/s)</option>
                      <option value="low">low (Fast coding)</option>
                      <option value="medium">medium (Balanced reasoning)</option>
                      <option value="high">high (Deepest reasoning)</option>
                    </select>
                  </label>
                </div>

                <div className="settings-action-row">
                  <button className="primary-btn" onClick={testInception} disabled={testingInc}>
                    <RefreshCw size={13} className={testingInc ? 'spin' : ''} /> Test Inception Connection
                  </button>
                  <button
                    className="secondary-btn"
                    onClick={() => {
                      onUpdateSettings({ selectedModel: 'mercury-3' });
                      onNotify('success', 'Switched to Inception Mercury 3');
                    }}
                  >
                    <Zap size={13} /> Use mercury-3 Now
                  </button>
                  {incTestMsg && <span className="test-feedback">{incTestMsg}</span>}
                </div>
              </div>
            )}

            {tab === 'nvidia' && (
              <div className="settings-group">
                <h3>NVIDIA NIM Accelerated Inference</h3>
                <p className="settings-hint">
                  OpenAI-compatible cloud &amp; self-hosted NVIDIA NIM microservices (Nemotron 3, DeepSeek V4,
                  Qwen3 Coder, Kimi, Mistral Large, Llama). Leave Base URL set to <code>auto</code> to
                  automatically route to <code>https://integrate.api.nvidia.com/v1</code>.
                </p>

                <div className="server-badge-card">
                  <CheckCircle2 size={15} className="ok-ico" />
                  <div>
                    <strong>
                      Server Key:{' '}
                      {nvidiaStatus?.configured
                        ? `Pre-loaded from server env (${nvidiaStatus.keyPreview})`
                        : 'Not set in server env'}
                    </strong>
                    <div className="sub-note">
                      Resolved Base URL ({(!settings.nvidiaBaseUrl || settings.nvidiaBaseUrl.toLowerCase() === 'auto') ? 'auto' : 'custom'}):{' '}
                      <code>{resolveNvidiaBaseUrl(settings.nvidiaBaseUrl)}</code>
                    </div>
                  </div>
                </div>

                <label className="field-label">
                  Optional Browser API Key Override (leave blank to use server key securely)
                  <div className="secret-input-row">
                    <input
                      type={showNvKey ? 'text' : 'password'}
                      value={settings.nvidiaApiKey}
                      onChange={(e) => onUpdateSettings({ nvidiaApiKey: e.target.value })}
                      placeholder="nvapi-... (optional override)"
                    />
                    <button type="button" className="icon-btn" onClick={() => setShowNvKey((v) => !v)}>
                      {showNvKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </label>

                <label className="field-label">
                  NVIDIA NIM Base URL (use “auto” for NVIDIA Cloud API)
                  <div className="secret-input-row">
                    <input
                      value={settings.nvidiaBaseUrl}
                      onChange={(e) => onUpdateSettings({ nvidiaBaseUrl: e.target.value })}
                      placeholder="auto (→ https://integrate.api.nvidia.com/v1)"
                    />
                    <button
                      type="button"
                      className="mini-action-btn"
                      onClick={() => onUpdateSettings({ nvidiaBaseUrl: 'auto' })}
                      title="Reset to automatic NVIDIA NIM cloud URL"
                    >
                      Auto
                    </button>
                  </div>
                </label>

                <div className="settings-action-row">
                  <button className="primary-btn" onClick={testNvidia} disabled={testingNv}>
                    <RefreshCw size={13} className={testingNv ? 'spin' : ''} /> Test NVIDIA NIM Connection
                  </button>
                  <button
                    className="secondary-btn"
                    onClick={() => {
                      onUpdateSettings({ selectedModel: DEFAULT_NVIDIA_MODEL });
                      onNotify('success', 'Switched to NVIDIA NIM (Nemotron 3.5 Super)');
                    }}
                  >
                    <Cpu size={13} /> Use Nemotron 3.5 Super Now
                  </button>
                  {nvTestMsg && <span className="test-feedback">{nvTestMsg}</span>}
                </div>
              </div>
            )}

            {tab === 'openrouter' && (
              <div className="settings-group">
                <h3>OpenRouter API Gateway</h3>
                <p className="settings-hint">
                  Use one API key from <code>openrouter.ai/keys</code> to unlock late-2026 frontier models (Claude Fable
                  5.2 / 5.5, GPT-6.2 Astra/Sol, Gemini 4, DeepSeek V4.1, Kimi K3.1, GLM-5.3, Tencent Hy4, Qwen4),{' '}
                  <strong>Recursive</strong> models (<code>recursive/flint-v1.0:free</code>,{' '}
                  <code>ricursiveAI/Ripple-65B-Preview</code>), live auto-discovered <strong>Stealth</strong> previews,
                  and smart routers. Keys stay strictly in your browser&apos;s local storage.
                </p>

                <label className="field-label">
                  OpenRouter API Key {serverHasOpenRouterKey && <span className="pill-ok">Server .env also set</span>}
                  <div className="secret-input-row">
                    <input
                      type={showOrKey ? 'text' : 'password'}
                      value={settings.openRouterKey}
                      onChange={(e) => onUpdateSettings({ openRouterKey: e.target.value })}
                      placeholder="sk-or-v1-..."
                    />
                    <button type="button" className="icon-btn" onClick={() => setShowOrKey((v) => !v)}>
                      {showOrKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </label>

                <label className="field-label">
                  API Base URL (OpenAI-compatible)
                  <input
                    value={settings.openRouterBaseUrl}
                    onChange={(e) => onUpdateSettings({ openRouterBaseUrl: e.target.value })}
                    placeholder="https://openrouter.ai/api/v1"
                  />
                </label>

                <div className="two-col">
                  <label className="field-label">
                    Request Routing
                    <select
                      value={settings.openRouterRoute}
                      onChange={(e) =>
                        onUpdateSettings({ openRouterRoute: e.target.value as IdeSettings['openRouterRoute'] })
                      }
                    >
                      <option value="auto">Auto (Browser Direct → Server Proxy)</option>
                      <option value="direct">Browser Direct (CORS — best in preview)</option>
                      <option value="proxy">Backend Server Proxy (/api/openrouter/chat)</option>
                    </select>
                  </label>

                  <label className="field-label">
                    Nova Persona Style
                    <select
                      value={settings.personaMode}
                      onChange={(e) =>
                        onUpdateSettings({ personaMode: e.target.value as IdeSettings['personaMode'] })
                      }
                    >
                      <option value="nova">Full Gingerbread Starr Nova ★</option>
                      <option value="balanced">Warm Senior Engineer</option>
                      <option value="concise">Ultra-Concise Pro</option>
                    </select>
                  </label>
                </div>

                <div className="two-col">
                  <label className="field-label">
                    Temperature: <strong>{settings.temperature.toFixed(2)}</strong>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.05}
                      value={settings.temperature}
                      onChange={(e) => onUpdateSettings({ temperature: Number(e.target.value) })}
                    />
                  </label>

                  <label className="field-label">
                    Max Output Tokens
                    <input
                      type="number"
                      min={256}
                      max={32000}
                      step={256}
                      value={settings.maxTokens}
                      onChange={(e) => onUpdateSettings({ maxTokens: Number(e.target.value) || 4096 })}
                    />
                  </label>
                </div>

                <div className="settings-action-row">
                  <button className="primary-btn" onClick={testOpenRouter} disabled={testingOr}>
                    <RefreshCw size={13} className={testingOr ? 'spin' : ''} /> Test OpenRouter Connection
                  </button>
                  {orTestMsg && <span className="test-feedback">{orTestMsg}</span>}
                </div>
              </div>
            )}

            {tab === 'fish' && (
              <div className="settings-group">
                <h3>Fish Audio TTS Server</h3>
                <p className="settings-hint">
                  Backed by our Express Fish Audio proxy (<code>POST /api/fish/tts</code> →{' '}
                  <code>https://api.fish.audio/v1/tts</code>) with automatic LRU audio caching and automatic
                  <code>s2.1-pro-free</code> fallback on 402 responses.
                </p>

                <div className="server-badge-card">
                  <CheckCircle2 size={15} className="ok-ico" />
                  <div>
                    <strong>
                      Server Key:{' '}
                      {fishStatus?.configured
                        ? `Pre-loaded from .env.local (${fishStatus.keyPreview})`
                        : 'Not set in server .env.local'}
                    </strong>
                    <div className="sub-note">
                      Default Voice ID: <code>{fishStatus?.defaultVoiceId || '805bcacfee884b78a1e70ce753346454'}</code>
                    </div>
                  </div>
                </div>

                <label className="field-label">
                  Optional Fish Audio API Key Override (leave blank to use server .env.local key)
                  <div className="secret-input-row">
                    <input
                      type={showFishKey ? 'text' : 'password'}
                      value={settings.fishApiKey}
                      onChange={(e) => onUpdateSettings({ fishApiKey: e.target.value })}
                      placeholder="sk-fish-... (optional override)"
                    />
                    <button type="button" className="icon-btn" onClick={() => setShowFishKey((v) => !v)}>
                      {showFishKey ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </label>

                <div className="two-col">
                  <label className="field-label">
                    Voice Reference ID
                    <input
                      value={settings.fishVoiceId}
                      onChange={(e) => onUpdateSettings({ fishVoiceId: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Fish Model Header
                    <select
                      value={settings.fishModel}
                      onChange={(e) => onUpdateSettings({ fishModel: e.target.value })}
                    >
                      <option value="s2.1-pro-free">s2.1-pro-free (Free Default)</option>
                      <option value="s2-pro">s2-pro</option>
                      <option value="s1">s1</option>
                      <option value="speech-1.6">speech-1.6</option>
                    </select>
                  </label>
                </div>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.autoSpeakReplies}
                    onChange={(e) => onUpdateSettings({ autoSpeakReplies: e.target.checked })}
                  />
                  <span>Automatically speak Nova&apos;s AI responses aloud</span>
                </label>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.allowWebSpeechFallback}
                    onChange={(e) => onUpdateSettings({ allowWebSpeechFallback: e.target.checked })}
                  />
                  <span>Use Browser Web Speech fallback if sandbox blocks outbound api.fish.audio</span>
                </label>

                <div className="settings-action-row">
                  <button className="primary-btn" onClick={onTestFishVoice}>
                    <Volume2 size={14} /> Test Nova&apos;s Fish Audio Voice
                  </button>
                </div>
              </div>
            )}

            {tab === 'editor' && (
              <div className="settings-group">
                <h3>Monaco Editor &amp; Theme</h3>
                <div className="theme-cards">
                  {(
                    [
                      { id: 'gingerbread-starr-dark', title: 'Gingerbread Starr Dark', swatch: ['#181210', '#F5B942', '#2CE08D'] },
                      { id: 'peppermint-midnight', title: 'Peppermint Midnight', swatch: ['#0F171A', '#2CE08D', '#FF5C77'] },
                      { id: 'frosted-cream-light', title: 'Frosted Cream Light', swatch: ['#FFFBF2', '#C42B49', '#0E7A65'] },
                    ] as Array<{ id: ThemeId; title: string; swatch: string[] }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      className={`theme-card ${settings.theme === t.id ? 'active' : ''}`}
                      onClick={() => onUpdateSettings({ theme: t.id })}
                    >
                      <div className="theme-swatches">
                        {t.swatch.map((c) => (
                          <span key={c} style={{ background: c }} />
                        ))}
                      </div>
                      <span>{t.title}</span>
                    </button>
                  ))}
                </div>

                <div className="two-col">
                  <label className="field-label">
                    Font Size: <strong>{settings.fontSize}px</strong>
                    <input
                      type="range"
                      min={11}
                      max={20}
                      value={settings.fontSize}
                      onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                    />
                  </label>
                  <label className="field-label">
                    Tab Size
                    <select
                      value={settings.tabSize}
                      onChange={(e) => onUpdateSettings({ tabSize: Number(e.target.value) })}
                    >
                      <option value={2}>2 spaces</option>
                      <option value={4}>4 spaces</option>
                    </select>
                  </label>
                </div>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.minimap}
                    onChange={(e) => onUpdateSettings({ minimap: e.target.checked })}
                  />
                  <span>Show Monaco Minimap</span>
                </label>
                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.wordWrap}
                    onChange={(e) => onUpdateSettings({ wordWrap: e.target.checked })}
                  />
                  <span>Enable Word Wrap</span>
                </label>
                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={settings.snowfall}
                    onChange={(e) => onUpdateSettings({ snowfall: e.target.checked })}
                  />
                  <span>Subtle Festive Starlight Snowfall</span>
                </label>
              </div>
            )}

            {tab === 'workspace' && (
              <div className="settings-group">
                <h3>Linux Workspace Root</h3>
                <p className="settings-hint">
                  Choose whether the File Explorer, AI Agent Tools, Live Preview, and Linux Terminal open in the
                  safe <code>workspace/</code> project sandbox or the IDE&apos;s own repository root.
                </p>
                <label className="field-label">
                  Active Workspace Scope
                  <select
                    value={settings.workspaceMode}
                    onChange={(e) =>
                      onUpdateSettings({ workspaceMode: e.target.value as IdeSettings['workspaceMode'] })
                    }
                  >
                    <option value="sandbox">Workspace Sandbox (workspace/ — Recommended)</option>
                    <option value="repo">Full Repository Root (/home/user/arena)</option>
                  </select>
                </label>

                <div className="settings-action-row">
                  <button
                    className="secondary-btn"
                    onClick={async () => {
                      await resetStarterWorkspace();
                      onWorkspaceReset();
                      onNotify('success', 'Starter files restored in workspace/');
                    }}
                  >
                    <RefreshCw size={13} /> Restore Gingerbread Starter Files
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
