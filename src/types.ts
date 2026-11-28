export type WorkspaceMode = 'sandbox' | 'repo';
export type ThemeId = 'gingerbread-starr-dark' | 'peppermint-midnight' | 'frosted-cream-light';
export type NovaPose = 'idle' | 'peace' | 'excited' | 'playful';
export type SidebarTab = 'files' | 'search' | 'git' | 'voice' | 'tools';
export type CenterViewMode = 'editor' | 'split' | 'preview' | 'diff';
export type OpenRouterRoute = 'auto' | 'direct' | 'proxy';
export type PersonaMode = 'nova' | 'balanced' | 'concise';
export type AiBackend = 'openrouter' | 'inception' | 'nvidia' | 'custom';
export type CustomProviderProtocol = 'openai' | 'anthropic';
export type InceptionReasoningEffort = 'instant' | 'low' | 'medium' | 'high';

export interface CustomAiProvider {
  id: string;
  name: string;
  protocol: CustomProviderProtocol;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  models: string[];
  customHeaders?: Record<string, string>;
  route?: OpenRouterRoute;
  enabled: boolean;
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
  children?: FileTreeNode[];
}

export interface OpenTab {
  path: string;
  name: string;
  content: string;
  savedContent: string;
  language: string;
  binary?: boolean;
  cursorLine?: number;
  cursorCol?: number;
}

export interface DiffState {
  path: string;
  original: string;
  modified: string;
  label?: string;
}

export interface SearchHit {
  path: string;
  line: number;
  column: number;
  text: string;
}

export interface GitFileEntry {
  index: string;
  worktree: string;
  path: string;
}

export interface GitCommitEntry {
  hash: string;
  message: string;
  author: string;
  date: string;
}

export interface GitStatusData {
  initialized: boolean;
  branch: string;
  files: GitFileEntry[];
  commits: GitCommitEntry[];
}

export interface SystemInfo {
  ide: string;
  hostname: string;
  platform: string;
  nodeVersion: string;
  pythonVersion: string;
  shell: string;
  workspaceMode: WorkspaceMode;
  workspaceRoot: string;
  uptimeSec: number;
}

export interface FishStatusData {
  ok: boolean;
  configured: boolean;
  keyPreview: string | null;
  defaultVoiceId: string;
  defaultModel: string;
  endpoint: string;
  availableModels: string[];
  cacheEntries: number;
  stats: {
    requests: number;
    cacheHits: number;
    upstreamSuccess: number;
    upstreamErrors: number;
    lastError: string | null;
    lastModel: string;
    lastSuccessAt: number | null;
  };
}

export interface ToolExecutionRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'running' | 'done' | 'error';
  output?: string;
  durationMs?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  model?: string;
  timestamp: number;
  toolExecutions?: ToolExecutionRecord[];
  pose?: NovaPose;
  error?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
}

export interface InceptionStatusData {
  ok: boolean;
  configured: boolean;
  keyPreview: string | null;
  baseUrl: string;
  defaultModel: string;
  endpoint: string;
}

export interface NvidiaStatusData {
  ok: boolean;
  configured: boolean;
  keyPreview: string | null;
  baseUrlMode: 'auto' | 'custom';
  baseUrl: string;
  defaultModel: string;
  endpoint: string;
}

export type OpenRouterModelCategory =
  | 'inception'
  | 'nvidia'
  | 'custom'
  | 'stealth'
  | 'recursive'
  | 'frontier'
  | 'coding'
  | 'free'
  | 'router'
  | 'live';

export interface OpenRouterModelOption {
  id: string;
  name: string;
  provider: string;
  apiBackend?: AiBackend;
  category?: OpenRouterModelCategory;
  tag?: string;
  description?: string;
  pricingLabel?: string;
  contextLength?: number;
  free?: boolean;
  isStealth?: boolean;
  isRecursive?: boolean;
  isInception?: boolean;
  isNvidia?: boolean;
  isCustom?: boolean;
  customProviderId?: string;
  isLiveDiscovered?: boolean;
  created?: number;
}

export interface IdeSettings {
  // OpenRouter
  openRouterKey: string;
  openRouterBaseUrl: string;
  openRouterRoute: OpenRouterRoute;
  selectedModel: string;
  agentMode: boolean;
  personaMode: PersonaMode;
  temperature: number;
  maxTokens: number;

  // Inception Labs (Mercury Diffusion LLMs)
  inceptionKey: string;
  inceptionBaseUrl: string;
  inceptionReasoningEffort: InceptionReasoningEffort;

  // NVIDIA NIM (Auto Base URL → https://integrate.api.nvidia.com/v1)
  nvidiaApiKey: string;
  nvidiaBaseUrl: string;

  // Custom AI Providers (OpenAI-compatible & Anthropic Messages endpoints)
  customProviders: CustomAiProvider[];

  // Fish Audio TTS
  fishApiKey: string;
  fishVoiceId: string;
  fishModel: string;
  fishSpeed: number;
  fishTemperature: number;
  fishVolume: number;
  autoSpeakReplies: boolean;
  allowWebSpeechFallback: boolean;

  // Editor & Appearance
  theme: ThemeId;
  fontSize: number;
  tabSize: number;
  minimap: boolean;
  wordWrap: boolean;
  snowfall: boolean;
  workspaceMode: WorkspaceMode;
}

export interface ToastItem {
  id: string;
  kind: 'info' | 'success' | 'warn' | 'error';
  title: string;
  detail?: string;
}
