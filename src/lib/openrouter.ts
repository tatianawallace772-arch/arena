import type {
  AiBackend,
  InceptionReasoningEffort,
  OpenRouterModelCategory,
  OpenRouterModelOption,
  OpenRouterRoute,
  PersonaMode,
} from '../types';

export const DEFAULT_INCEPTION_MODEL = 'mercury-3';
export const DEFAULT_NVIDIA_MODEL = 'nim:nvidia/nemotron-3.5-super-vl-120b-a12b';
export const NVIDIA_CLOUD_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const DEFAULT_OPENROUTER_MODEL = 'anthropic/claude-sonnet-5.5';
export const DEFAULT_AI_MODEL = DEFAULT_INCEPTION_MODEL;

export function resolveNvidiaBaseUrl(raw?: string): string {
  const input = (raw || 'auto').trim();
  if (!input || input.toLowerCase() === 'auto') return NVIDIA_CLOUD_BASE_URL;
  const trimmed = input.replace(/\/+$/, '');
  return /\/v\d+$/i.test(trimmed) ? trimmed : `${trimmed}/v1`;
}

/** Automatically migrates saved settings from older pre-late-2026 default IDs */
export const LEGACY_MODEL_MIGRATION: Record<string, string> = {
  'anthropic/claude-sonnet-4.5': 'anthropic/claude-sonnet-5.5',
  'anthropic/claude-opus-4.6': 'anthropic/claude-fable-5.2',
  'openai/gpt-5': 'openai/gpt-6.2-astra',
  'openai/gpt-4.1': 'openai/gpt-6.2-sol',
  'google/gemini-2.5-pro': 'google/gemini-4-carbon',
  'google/gemini-2.5-flash': 'google/gemini-4-neon',
  'deepseek/deepseek-r1': 'deepseek/deepseek-v4.1-flash-1017',
  'deepseek/deepseek-chat-v3-0324': 'deepseek/deepseek-v4.1-flash-1017',
  'deepseek/deepseek-chat-v3-0324:free': 'recursive/flint-v1.0:free',
  'qwen/qwen3-coder': 'qwen/qwen4-max',
  'qwen/qwen3-coder:free': 'qwen/qwen3.8-27b:free',
  'moonshotai/kimi-k2': 'moonshotai/kimi-k3.1-pro',
  'meta-llama/llama-4-maverick': 'meta/muse-ember',
  'meta-llama/llama-4-maverick:free': 'cohere/north-mini-code:free',
  'google/gemini-2.0-flash-exp:free': 'google/gemma-4-31b-it:free',
};

export const INCEPTION_CURATED_MODELS: OpenRouterModelOption[] = [
  {
    id: 'mercury-3',
    name: 'Inception Mercury 3',
    provider: 'Inception Labs',
    apiBackend: 'inception',
    category: 'inception',
    tag: 'DIFFUSION • 1,068 tok/s',
    description: 'Flagship Oct 2026 diffusion LLM · 1M context, parallel decoding, tools & reasoning effort',
    pricingLabel: '$0.10 / $0.35',
    contextLength: 1000000,
    isInception: true,
  },
  {
    id: 'mercury-2.5',
    name: 'Inception Mercury 2.5',
    provider: 'Inception Labs',
    apiBackend: 'inception',
    category: 'inception',
    tag: 'DIFFUSION • 1,107 tok/s',
    description: '260K-context reasoning diffusion LLM (existing Inception accounts)',
    pricingLabel: '$0.20 / $0.75',
    contextLength: 260000,
    isInception: true,
  },
  {
    id: 'mercury-2',
    name: 'Inception Mercury 2',
    provider: 'Inception Labs',
    apiBackend: 'inception',
    category: 'inception',
    tag: 'DIFFUSION',
    description: '128K-context diffusion chat & tool-calling model (50K max output)',
    pricingLabel: '$0.25 / $0.75',
    contextLength: 128000,
    isInception: true,
  },
];

export const NVIDIA_CURATED_MODELS: OpenRouterModelOption[] = [
  {
    id: 'nim:nvidia/nemotron-3.5-super-vl-120b-a12b',
    name: 'Nemotron 3.5 Super 120B (NIM)',
    provider: 'NVIDIA NIM',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • NOV 2026',
    description: 'Latest Nemotron 3.5 Super 120B (12B active) multimodal & agentic coding model on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 1000000,
    isNvidia: true,
  },
  {
    id: 'nim:nvidia/nemotron-3-ultra-550b-a55b',
    name: 'Nemotron 3 Ultra 550B (NIM)',
    provider: 'NVIDIA NIM',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • ULTRA',
    description: 'Flagship 550B LatentMoE (55B active) frontier reasoning & architecture model on NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 1000000,
    isNvidia: true,
  },
  {
    id: 'nim:moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro (NIM)',
    provider: 'NVIDIA NIM · moonshotai',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • 1M TOOLS',
    description: '1M-context Kimi K3.1 Pro with native thinking, structured output & tool calling on NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 1048576,
    isNvidia: true,
  },
  {
    id: 'nim:mistralai/mistral-large-4-1t-a52b',
    name: 'Mistral Large 4 1T (NIM)',
    provider: 'NVIDIA NIM · mistralai',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • 1T MOE',
    description: 'Flagship 1-trillion-parameter Mistral Large 4 (52B active) hosted on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 262144,
    isNvidia: true,
  },
  {
    id: 'nim:z-ai/glm-5.3-flash',
    name: 'GLM-5.3 Flash (NIM)',
    provider: 'NVIDIA NIM · z-ai',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • FAST',
    description: 'Blazing-fast Z.ai GLM-5.3 Flash coding & agent model hosted on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 202752,
    isNvidia: true,
  },
  {
    id: 'nim:minimaxai/minimax-m3.1-flash',
    name: 'MiniMax M3.1 Flash (NIM)',
    provider: 'NVIDIA NIM · minimaxai',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • FLASH',
    description: 'High-speed MiniMax M3.1 Flash software-engineering model on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 204800,
    isNvidia: true,
  },
  {
    id: 'nim:nvidia/nemotron-3.5-lightning-30b-a3b',
    name: 'Nemotron 3.5 Lightning 30B (NIM)',
    provider: 'NVIDIA NIM',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • SPEED',
    description: 'Ultra-low-latency 30B/3B active Nemotron 3.5 Lightning model on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    contextLength: 262144,
    isNvidia: true,
  },
  {
    id: 'nim:nvidia/nemotron-3.5-bolt-e4b',
    name: 'Nemotron 3.5 Bolt E4B (NIM)',
    provider: 'NVIDIA NIM',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • BOLT',
    description: 'Instant-response Nemotron 3.5 Bolt edge-class assistant hosted on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    isNvidia: true,
  },
  {
    id: 'nim:nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
    name: 'Nemotron 3 Nano Omni Reasoning (NIM)',
    provider: 'NVIDIA NIM',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • REASON',
    description: '30B/3B active Nemotron 3 Nano Omni reasoning model with thinking traces',
    pricingLabel: 'NVIDIA NIM',
    isNvidia: true,
  },
  {
    id: 'nim:poolside/laguna-xs-2.1',
    name: 'Poolside Laguna XS 2.1 (NIM)',
    provider: 'NVIDIA NIM · poolside',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • CODER',
    description: 'Poolside software-engineering specialist Laguna XS 2.1 hosted on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    isNvidia: true,
  },
  {
    id: 'nim:stepfun-ai/step-5-preview',
    name: 'StepFun Step-5 Preview (NIM)',
    provider: 'NVIDIA NIM · stepfun-ai',
    apiBackend: 'nvidia',
    category: 'nvidia',
    tag: 'NIM • PREVIEW',
    description: 'Next-gen Step-5 Preview frontier model hosted on NVIDIA NIM',
    pricingLabel: 'NVIDIA NIM',
    isNvidia: true,
  },
];

export const CURATED_OPENROUTER_MODELS: OpenRouterModelOption[] = [
  // ── INCEPTION LABS (DIRECT API: api.inceptionlabs.ai/v1) ───────────────────
  ...INCEPTION_CURATED_MODELS,

  // ── NVIDIA NIM (AUTO BASE URL: integrate.api.nvidia.com/v1) ────────────────
  ...NVIDIA_CURATED_MODELS,

  // ── RECURSIVE MODELS ───────────────────────────────────────────────────────
  {
    id: 'recursive/flint-v1.0:free',
    name: 'Recursive Flint v1.0',
    provider: 'Recursive',
    category: 'recursive',
    tag: 'RECURSIVE • FREE',
    description: '40B/2.5B MoE coding agent by Eureka Machine · 74.2% SWE-bench Verified',
    pricingLabel: 'FREE',
    contextLength: 262144,
    free: true,
    isRecursive: true,
  },
  {
    id: 'ricursiveAI/Ripple-65B-Preview',
    name: 'RicursiveAI Ripple 65B Preview',
    provider: 'RicursiveAI',
    category: 'recursive',
    tag: 'RECURSIVE',
    description: 'Nov 2026 65B BF16 model with native agentic tool calling',
    pricingLabel: '$0.20 / $0.60',
    contextLength: 16384,
    isRecursive: true,
  },

  // ── STEALTH REVEALED ALUMNI (Active live stealth/* auto-discovered on boot) ──
  {
    id: 'meta/muse-ember',
    name: 'Meta Muse Ember (ex-Crouton Alpha)',
    provider: 'Meta',
    category: 'stealth',
    tag: 'EX-STEALTH',
    description: 'Revealed Nov 2026 stealth/crouton-alpha · 1M multimodal coding & agent subtasks',
    pricingLabel: '$0.10 / $0.50',
    contextLength: 1048576,
    isStealth: true,
  },
  {
    id: 'z-ai/glm-5.3-flash',
    name: 'GLM-5.3 Flash (ex-Ox Alpha)',
    provider: 'Z.ai',
    category: 'stealth',
    tag: 'EX-STEALTH',
    description: 'Revealed stealth/ox-alpha · 1M reasoning & sustained coding agents',
    pricingLabel: '$0.15 / $0.50',
    contextLength: 1048576,
    isStealth: true,
  },
  {
    id: 'minimax/minimax-m3.1-flash',
    name: 'MiniMax M3.1 Flash (ex-Space Bunny)',
    provider: 'MiniMax',
    category: 'stealth',
    tag: 'EX-STEALTH',
    description: 'Revealed stealth/space-bunny-alpha · 23B/428B MoE agentic coding & UI',
    pricingLabel: 'Low Cost',
    contextLength: 1048576,
    isStealth: true,
  },

  // ── LATE-2026 FRONTIER FLAGSHIPS ───────────────────────────────────────────
  {
    id: 'anthropic/claude-fable-5.2',
    name: 'Claude Fable 5.2',
    provider: 'Anthropic',
    category: 'frontier',
    tag: 'NOV 2026',
    description: 'Anthropic peak engineering flagship · 1M context, deepest coding reasoning',
    pricingLabel: '$8 / $40',
    contextLength: 1000000,
  },
  {
    id: 'anthropic/claude-sonnet-5.5',
    name: 'Claude Sonnet 5.5',
    provider: 'Anthropic',
    category: 'frontier',
    tag: 'BEST DAILY',
    description: 'Fast 1M-context daily coding & multi-step IDE agent powerhouse',
    pricingLabel: '$2 / $10',
    contextLength: 1000000,
  },
  {
    id: 'anthropic/claude-opus-5.5',
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    category: 'frontier',
    tag: 'FRONTIER',
    description: 'Deep multi-file architecture, refactoring & long-horizon reasoning',
    pricingLabel: '$4 / $20',
    contextLength: 1000000,
  },
  {
    id: 'anthropic/claude-haiku-5.5',
    name: 'Claude Haiku 5.5',
    provider: 'Anthropic',
    category: 'frontier',
    tag: 'ULTRA FAST',
    description: 'Instant low-latency 1M-context edits & high-frequency tool calls',
    pricingLabel: '$0.10 / $0.50',
    contextLength: 1000000,
  },
  {
    id: 'openai/gpt-6.2-astra',
    name: 'GPT-6.2 Astra',
    provider: 'OpenAI',
    category: 'frontier',
    tag: 'NOV 2026',
    description: 'OpenAI flagship Nov 2026 reasoner for complex software engineering',
    pricingLabel: '$8 / $40',
    contextLength: 1048576,
  },
  {
    id: 'openai/gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    category: 'frontier',
    tag: 'NOV 2026',
    description: 'Balanced GPT-6.2 workhorse for agentic coding & fast iteration',
    pricingLabel: '$2 / $10',
    contextLength: 1048576,
  },
  {
    id: 'openai/gpt-6.1-terra',
    name: 'GPT-6.1 Terra',
    provider: 'OpenAI',
    category: 'frontier',
    tag: 'VALUE',
    description: '1M-context development & structured agent tool execution',
    pricingLabel: '$1 / $5',
    contextLength: 1048576,
  },
  {
    id: 'openai/gpt-6-luna',
    name: 'GPT-6 Luna',
    provider: 'OpenAI',
    category: 'frontier',
    tag: 'FAST',
    description: 'High-speed low-cost 1M-context coding & quick debugging',
    pricingLabel: '$0.10 / $0.50',
    contextLength: 1048576,
  },
  {
    id: 'google/gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    provider: 'Google',
    category: 'frontier',
    tag: 'FLAGSHIP',
    description: 'Google flagship Gemini 4 multimodal reasoner · 1M context',
    pricingLabel: 'Frontier',
    contextLength: 1048576,
  },
  {
    id: 'google/gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'Google',
    category: 'frontier',
    tag: 'NOV 2026',
    description: 'High-speed Gemini 4 built for coding agents & rich frontend builds',
    pricingLabel: '$3 / $15',
    contextLength: 1048576,
  },
  {
    id: 'google/gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'Google',
    category: 'frontier',
    tag: 'NOV 2026',
    description: 'Nov 2026 high-throughput 1M-context engineering workhorse',
    pricingLabel: '$1.50 / $7.50',
    contextLength: 1048576,
  },
  {
    id: 'google/gemini-4-argon',
    name: 'Gemini 4 Argon',
    provider: 'Google',
    category: 'frontier',
    tag: '1M CTX',
    description: '1M-context codebase analysis & multi-file synthesis',
    pricingLabel: '$2 / $10',
    contextLength: 1048576,
  },
  {
    id: 'x-ai/grok-4.7',
    name: 'Grok 4.7',
    provider: 'xAI',
    category: 'frontier',
    tag: 'FRONTIER',
    description: 'Fast xAI frontier reasoning & systems engineering',
    pricingLabel: '$2 / $6',
    contextLength: 500000,
  },

  // ── CODING & AGENT POWERHOUSES (LATE 2026) ─────────────────────────────────
  {
    id: 'deepseek/deepseek-v4.1-flash-1017',
    name: 'DeepSeek V4.1 Flash (1017)',
    provider: 'DeepSeek',
    category: 'coding',
    tag: '#1 VOLUME',
    description: 'Top-volume Nov 2026 1M-context coding & tool-calling model',
    pricingLabel: '$0.15 / $0.60',
    contextLength: 1048576,
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    name: 'Kimi K3.1 Pro',
    provider: 'Moonshot AI',
    category: 'coding',
    tag: 'AGENTIC',
    description: 'Long-horizon 1M-context coding agents & repository refactors',
    pricingLabel: '$2 / $10',
    contextLength: 1048576,
  },
  {
    id: 'z-ai/glm-5.3',
    name: 'Z.ai GLM-5.3',
    provider: 'Z.ai',
    category: 'coding',
    tag: 'AGENTIC',
    description: 'Full flagship GLM-5.3 1M-context coding & reasoning',
    pricingLabel: '$1.40 / $4.40',
    contextLength: 1000000,
  },
  {
    id: 'tencent/hy4',
    name: 'Tencent Hy4',
    provider: 'Tencent',
    category: 'coding',
    tag: 'NOV 2026',
    description: 'Nov 2026 flagship reasoning & high-volume code synthesis',
    pricingLabel: 'Competitive',
    contextLength: 1048576,
  },
  {
    id: 'tencent/hy4-flash',
    name: 'Tencent Hy4 Flash',
    provider: 'Tencent',
    category: 'coding',
    tag: 'FAST',
    description: 'Nov 2026 high-throughput fast coding variant of Hy4',
    pricingLabel: 'Low Cost',
    contextLength: 1048576,
  },
  {
    id: 'qwen/qwen4-max',
    name: 'Qwen4 Max',
    provider: 'Qwen',
    category: 'coding',
    tag: 'CODE',
    description: 'Latest Qwen4 flagship for software engineering & tool calling',
    pricingLabel: 'Flagship',
    contextLength: 1000000,
  },
  {
    id: 'qwen/qwen3.8-max-0902',
    name: 'Qwen 3.8 Max',
    provider: 'Qwen',
    category: 'coding',
    tag: '1M CTX',
    description: 'Battle-tested 1M-context agentic coding & structured edits',
    pricingLabel: '$2 / $6',
    contextLength: 1000000,
  },
  {
    id: 'thinkingmachines/inkling-2-mini',
    name: 'Thinking Machines Inkling 2 Mini',
    provider: 'Thinking Machines',
    category: 'coding',
    tag: 'NOV 21',
    description: 'Looped MoE transformer (3.4B active / 26.4B) · 261 tok/s · 1M ctx',
    pricingLabel: '$0.03 / $0.11',
    contextLength: 1048576,
  },
  {
    id: 'thinkingmachines/inkling',
    name: 'Thinking Machines Inkling',
    provider: 'Thinking Machines',
    category: 'coding',
    tag: '975B MoE',
    description: 'Open-weight multimodal MoE · 77.6% SWE-bench · 1M context',
    pricingLabel: '$0.95 / $4.05',
    contextLength: 1048576,
  },
  {
    id: 'minimax/minimax-m3',
    name: 'MiniMax M3',
    provider: 'MiniMax',
    category: 'coding',
    tag: 'SPARSE 1M',
    description: 'MiniMax Sparse Attention 1M-context multimodal coding & agents',
    pricingLabel: '$0.23 / $0.96',
    contextLength: 1048576,
  },

  // ── FREE LATE-2026 MODELS (:free) ──────────────────────────────────────────
  {
    id: 'cohere/north-mini-code:free',
    name: 'Cohere North Mini Code',
    provider: 'Cohere',
    category: 'free',
    tag: 'FREE CODE',
    description: 'Dedicated $0 agentic coding & tool-calling model',
    pricingLabel: 'FREE',
    contextLength: 262144,
    free: true,
  },
  {
    id: 'thinkingmachines/inkling:free',
    name: 'Thinking Machines Inkling (Free)',
    provider: 'Thinking Machines',
    category: 'free',
    tag: 'FREE 1M',
    description: 'Free 1M-context tier of Inkling · strong SWE-bench coding',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'qwen/qwen3.8-27b:free',
    name: 'Qwen 3.8 27B (Free)',
    provider: 'Qwen',
    category: 'free',
    tag: 'FREE',
    description: 'Fast open-weight 27B coding & chat model · 262K context',
    pricingLabel: 'FREE',
    contextLength: 262144,
    free: true,
  },
  {
    id: 'google/gemma-4-31b-it:free',
    name: 'Gemma 4 31B IT (Free)',
    provider: 'Google',
    category: 'free',
    tag: 'FREE',
    description: 'Free multimodal Gemma 4 instruction & code model',
    pricingLabel: 'FREE',
    contextLength: 262144,
    free: true,
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    name: 'NVIDIA Nemotron 3 Ultra 550B',
    provider: 'NVIDIA',
    category: 'free',
    tag: 'FREE 550B',
    description: '550B/55B MoE deep reasoning model · 1M context at $0',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    name: 'NVIDIA Nemotron 3.5 Super VL',
    provider: 'NVIDIA',
    category: 'free',
    tag: 'FREE VL',
    description: '1M-context multimodal vision + coding assistant',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    name: 'NVIDIA Nemotron 3.5 Lightning',
    provider: 'NVIDIA',
    category: 'free',
    tag: 'FREE FAST',
    description: 'Ultra-low-latency 1M-context coding helper',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'particle-ai/particle-1:free',
    name: 'Particle 1 (Free)',
    provider: 'Particle AI',
    category: 'free',
    tag: 'FREE 1M',
    description: '1M-context reasoning & software engineering preview',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'baidu/ernie-5.5-flash-preview:free',
    name: 'ERNIE 5.5 Flash Preview (Free)',
    provider: 'Baidu',
    category: 'free',
    tag: 'FREE 1M',
    description: 'Fast 1M-context multilingual coding preview',
    pricingLabel: 'FREE',
    contextLength: 1048576,
    free: true,
  },
  {
    id: 'liquid/lfm-3-1.7b:free',
    name: 'Liquid LFM-3 1.7B (Free)',
    provider: 'LiquidAI',
    category: 'free',
    tag: 'FREE TINY',
    description: 'Ultra-fast 1.7B Liquid Foundation Model · 262K context',
    pricingLabel: 'FREE',
    contextLength: 262144,
    free: true,
  },

  // ── OPENROUTER SMART ROUTERS ───────────────────────────────────────────────
  {
    id: 'openrouter/auto',
    name: 'OpenRouter Auto Router',
    provider: 'OpenRouter',
    category: 'router',
    tag: 'AUTO ROUTER',
    description: 'Automatically routes each prompt to the optimal model for the task',
    pricingLabel: 'Dynamic',
  },
  {
    id: 'openrouter/free',
    name: 'OpenRouter Free Router',
    provider: 'OpenRouter',
    category: 'router',
    tag: 'FREE ROUTER',
    description: 'Automatically picks the best available $0 free model right now',
    pricingLabel: 'FREE',
    free: true,
  },
];

export function formatContextLength(ctx?: number): string | null {
  if (!ctx || ctx <= 0) return null;
  if (ctx >= 950000) return `${(ctx / 1000000).toFixed(ctx >= 1040000 ? 1 : 0).replace(/\.0$/, '')}M`;
  if (ctx >= 1000) return `${Math.round(ctx / 1000)}K`;
  return String(ctx);
}

function formatPerMillion(raw?: string): string | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return null;
  const perM = num * 1_000_000;
  if (perM === 0) return '$0';
  if (perM < 0.05) return `$${perM.toFixed(3)}`;
  if (perM < 1) return `$${perM.toFixed(2)}`;
  if (Number.isInteger(perM)) return `$${perM}`;
  return `$${perM.toFixed(2).replace(/0$/, '')}`;
}

export function isStealthModelId(id: string, name = ''): boolean {
  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();
  return (
    lowerId.startsWith('stealth/') ||
    (lowerId.startsWith('openrouter/') && lowerId.includes('alpha')) ||
    lowerName.includes('stealth') ||
    /\balpha\b/.test(lowerName) && lowerId.startsWith('openrouter/')
  );
}

export function isInceptionModelId(id: string): boolean {
  const lower = id.trim().toLowerCase();
  if (!lower || lower.includes('/') || lower.startsWith('nim:')) return false;
  return lower.startsWith('mercury') || lower.startsWith('inception');
}

export function isNvidiaModelId(id: string): boolean {
  return id.trim().toLowerCase().startsWith('nim:');
}

export function stripNvidiaPrefix(id: string): string {
  return id.replace(/^nim:/i, '');
}

export function getAiBackendForModel(id: string, knownModels?: OpenRouterModelOption[]): AiBackend {
  if (isNvidiaModelId(id)) return 'nvidia';
  const match = knownModels?.find((m) => m.id === id);
  if (match?.apiBackend) return match.apiBackend;
  return isInceptionModelId(id) ? 'inception' : 'openrouter';
}

export function isRecursiveModelId(id: string, name = ''): boolean {
  const lowerId = id.toLowerCase();
  const lowerName = name.toLowerCase();
  return (
    lowerId.startsWith('recursive/') ||
    lowerId.startsWith('ricursiveai/') ||
    lowerId.includes('recursive') ||
    lowerName.includes('recursive')
  );
}

export const IDE_AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List all files and directories currently in the IDE workspace.',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read the full text content of a workspace file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative workspace file path (e.g. "hello_nova.py" or "src/app.js").' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create a new file or overwrite an existing workspace file with full updated contents.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative workspace file path.' },
          content: { type: 'string', description: 'Full text content to write to the file.' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace an exact snippet of text inside an existing workspace file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative workspace file path.' },
          old_text: { type: 'string', description: 'Exact existing text to match.' },
          new_text: { type: 'string', description: 'Replacement text.' },
        },
        required: ['path', 'old_text', 'new_text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file or directory inside the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative workspace path to delete.' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search for a text pattern across all files in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Text or regex query to search for.' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_terminal_command',
      description: 'Run a real Linux bash command inside the workspace (e.g. python3, node, ls, git, tests) and inspect stdout/stderr.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'The bash command to execute.' },
        },
        required: ['command'],
      },
    },
  },
];

export function buildSystemPrompt(persona: PersonaMode, agentMode: boolean, workspaceSummary: string): string {
  const personaLine =
    persona === 'nova'
      ? `You are **Gingerbread Starr Nova**, the energetic, warm, clever, festive-spirited AI coding companion inside Gingerbread Starr Nova's AI IDE! Sprinkle occasional playful star/gingerbread warmth (without ever sacrificing crisp technical accuracy or cluttering code blocks).`
      : persona === 'balanced'
      ? `You are **Gingerbread Starr Nova**, a friendly, sharp senior software engineer inside Gingerbread Starr Nova's AI IDE. Be encouraging, clear, and deeply practical.`
      : `You are **Gingerbread Starr Nova**, a concise, ultra-focused software engineering AI inside Gingerbread Starr Nova's AI IDE. Keep explanations brief, direct, and high-signal.`;

  const agentGuidance = agentMode
    ? `\n\nYou are in **AGENT MODE** with real IDE tools (\`list_files\`, \`read_file\`, \`write_file\`, \`edit_file\`, \`delete_file\`, \`search_files\`, \`run_terminal_command\`).\n- Actively inspect files and run Linux commands to verify your changes instead of guessing.\n- When creating or editing code, write clean, complete, runnable code.\n- After finishing edits, briefly summarize what you changed and any command output.`
    : `\n\nYou are in **CHAT MODE**. Provide clear explanations and clean fenced code blocks with language tags so the user can apply or run them with one click.`;

  return `${personaLine}${agentGuidance}\n\nCurrent workspace snapshot:\n${workspaceSummary}`;
}

export interface ORMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

export interface StreamTurnResult {
  content: string;
  reasoning: string;
  toolCalls: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

interface RawOpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  created?: number;
  context_length?: number;
  context_window?: number;
  pricing?: { prompt?: string; completion?: string };
  supported_endpoints?: string[];
}

export async function fetchLiveOpenRouterModels(
  apiKey: string,
  baseUrl: string
): Promise<OpenRouterModelOption[]> {
  const cleanBase = (baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const tryFetch = async (url: string, headers: Record<string, string>) => {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { data?: RawOpenRouterModel[] };
    return (json.data || []).map((m) => {
      const providerSlug = m.id.includes('/') ? m.id.split('/')[0] : 'openrouter';
      const provider = providerSlug.charAt(0).toUpperCase() + providerSlug.slice(1);
      const isFree =
        m.id.endsWith(':free') ||
        m.id === 'openrouter/free' ||
        (m.pricing?.prompt === '0' && m.pricing?.completion === '0');
      const stealth = isStealthModelId(m.id, m.name || '');
      const recursive = isRecursiveModelId(m.id, m.name || '');
      const isRouter = m.id === 'openrouter/auto' || m.id === 'openrouter/free';

      const promptPrice = formatPerMillion(m.pricing?.prompt);
      const completionPrice = formatPerMillion(m.pricing?.completion);
      const pricingLabel = isFree
        ? 'FREE'
        : promptPrice && completionPrice
        ? `${promptPrice} / ${completionPrice}`
        : undefined;

      let category: OpenRouterModelCategory = 'live';
      let tag: string | undefined;
      if (stealth) {
        category = 'stealth';
        tag = 'LIVE STEALTH';
      } else if (recursive) {
        category = 'recursive';
        tag = isFree ? 'RECURSIVE • FREE' : 'RECURSIVE';
      } else if (isRouter) {
        category = 'router';
        tag = isFree ? 'FREE ROUTER' : 'ROUTER';
      } else if (isFree) {
        category = 'free';
        tag = 'FREE';
      }

      const cleanDesc = m.description
        ? m.description.replace(/\s+/g, ' ').trim().slice(0, 120)
        : undefined;

      return {
        id: m.id,
        name: m.name || m.id,
        provider,
        category,
        tag,
        description: cleanDesc,
        pricingLabel,
        contextLength: m.context_length,
        free: isFree,
        isStealth: stealth,
        isRecursive: recursive,
        isLiveDiscovered: true,
        created: m.created,
      } satisfies OpenRouterModelOption;
    });
  };

  try {
    return await tryFetch(`${cleanBase}/models`, apiKey ? { Authorization: `Bearer ${apiKey}` } : {});
  } catch {
    return await tryFetch('/api/openrouter/models', apiKey ? { 'x-openrouter-key': apiKey } : {});
  }
}

export async function fetchLiveInceptionModels(
  apiKey: string,
  baseUrl: string
): Promise<OpenRouterModelOption[]> {
  const cleanBase = (baseUrl || 'https://api.inceptionlabs.ai/v1').replace(/\/+$/, '');
  const mapList = (data: RawOpenRouterModel[]): OpenRouterModelOption[] =>
    data
      .filter(
        (m) =>
          !Array.isArray(m.supported_endpoints) ||
          m.supported_endpoints.includes('chat.completions')
      )
      .map((m) => {
      const promptPrice = formatPerMillion(m.pricing?.prompt);
      const completionPrice = formatPerMillion(m.pricing?.completion);
      const isFree = m.pricing?.prompt === '0' && m.pricing?.completion === '0';
      const pricingLabel = isFree
        ? 'FREE'
        : promptPrice && completionPrice
        ? `${promptPrice} / ${completionPrice}`
        : undefined;
      return {
        id: m.id,
        name: m.name || m.id,
        provider: 'Inception Labs',
        apiBackend: 'inception',
        category: 'inception',
        tag: m.id === 'mercury-3' ? 'DIFFUSION • 1,068 tok/s' : 'INCEPTION LIVE',
        description: m.description ? m.description.replace(/\s+/g, ' ').trim().slice(0, 120) : undefined,
        pricingLabel,
        contextLength: m.context_length,
        free: isFree,
        isInception: true,
        isLiveDiscovered: true,
        created: m.created,
      };
    });

  // Prefer server proxy first (so pre-configured server INCEPTION_API_KEY works cleanly on Vercel)
  try {
    const res = await fetch(`/api/inception/models?baseUrl=${encodeURIComponent(cleanBase)}`, {
      headers: apiKey.trim() ? { 'x-inception-key': apiKey.trim() } : {},
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: RawOpenRouterModel[] };
      if (Array.isArray(json.data) && json.data.length > 0) return mapList(json.data);
    }
  } catch {
    // fallback to browser direct if user supplied key
  }

  if (apiKey.trim()) {
    const res = await fetch(`${cleanBase}/models`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (!res.ok) throw new Error(`Inception HTTP ${res.status}`);
    const json = (await res.json()) as { data?: RawOpenRouterModel[] };
    return mapList(json.data || []);
  }

  return [];
}

const NON_CHAT_NIM_PATTERN =
  /(embed|rerank|bge-|e5-|clip|nvclip|riva|parakeet|whisper|canary|tts|asr|magpie|fastpitch|hifigan|cosmos|edify|stable-diffusion|flux|sdxl|svd|trellis|alphafold|esm|openfold|diffdock|molmim|bionemo|fourcastnet|corrdiff|parse|ocr|paddleocr|deplot|neva-22b|grounding|yolox|retinanet|ocdnet|shieldgemma|content-safety|topic-control|jailbreak|safety|guard|reward|gliner|pii|detector|ising-calibration)/i;

function formatNvidiaDisplayName(rawId: string): string {
  const slug = rawId.includes('/') ? rawId.split('/').slice(1).join('/') : rawId;
  return (
    slug
      .split(/[-_]+/)
      .map((part) => (part.length <= 3 ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
      .join(' ') + ' (NIM)'
  );
}

export async function fetchLiveNvidiaModels(
  apiKey: string,
  baseUrl: string
): Promise<OpenRouterModelOption[]> {
  const rawBase = (baseUrl || 'auto').trim();
  const resolvedBase = resolveNvidiaBaseUrl(rawBase);

  const mapList = (data: RawOpenRouterModel[]): OpenRouterModelOption[] =>
    data
      .filter((m) => Boolean(m.id) && !NON_CHAT_NIM_PATTERN.test(m.id))
      .map((m) => {
        const org = m.id.includes('/') ? m.id.split('/')[0] : 'nvidia';
        const isNemotron = m.id.toLowerCase().includes('nemotron');
        return {
          id: `nim:${m.id}`,
          name: m.name && m.name !== m.id ? `${m.name} (NIM)` : formatNvidiaDisplayName(m.id),
          provider: `NVIDIA NIM · ${org}`,
          apiBackend: 'nvidia',
          category: 'nvidia',
          tag: isNemotron ? 'NIM • NEMOTRON' : 'NIM LIVE',
          description: m.description
            ? m.description.replace(/\s+/g, ' ').trim().slice(0, 120)
            : `Hosted on NVIDIA NIM (${resolvedBase})`,
          pricingLabel: 'NVIDIA NIM',
          contextLength: m.context_length || m.context_window,
          isNvidia: true,
          isLiveDiscovered: true,
          created: m.created,
        } satisfies OpenRouterModelOption;
      });

  // Prefer server proxy first (so pre-configured server NVIDIA_NIM_API_KEY + auto baseUrl works on Vercel)
  try {
    const res = await fetch(`/api/nvidia/models?baseUrl=${encodeURIComponent(rawBase)}`, {
      headers: apiKey.trim() ? { 'x-nvidia-key': apiKey.trim() } : {},
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: RawOpenRouterModel[] };
      if (Array.isArray(json.data) && json.data.length > 0) return mapList(json.data);
    }
  } catch {
    // fallback to browser direct if user supplied key
  }

  if (apiKey.trim()) {
    const res = await fetch(`${resolvedBase}/models`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
    });
    if (!res.ok) throw new Error(`NVIDIA NIM HTTP ${res.status}`);
    const json = (await res.json()) as { data?: RawOpenRouterModel[] };
    return mapList(json.data || []);
  }

  return [];
}

/**
 * Merges live OpenRouter, Inception Labs & NVIDIA NIM models with our late-2026 curated catalog:
 * 1. Newly discovered LIVE stealth/* models bubble straight to the top!
 * 2. Curated Inception Labs, NVIDIA NIM & OpenRouter models inherit live metadata.
 * 3. Newly discovered Inception, NVIDIA NIM & Recursive models surface right beside curated picks.
 * 4. Remaining live OpenRouter models are sorted newest-first by `created` timestamp.
 */
export function mergeCuratedWithLiveModels(
  liveOpenRouter: OpenRouterModelOption[],
  liveInception: OpenRouterModelOption[] = [],
  liveNvidia: OpenRouterModelOption[] = []
): OpenRouterModelOption[] {
  const combinedLive = [...liveInception, ...liveNvidia, ...liveOpenRouter];
  const liveMap = new Map(combinedLive.map((m) => [m.id, m]));
  const curatedIds = new Set(CURATED_OPENROUTER_MODELS.map((m) => m.id));

  const liveActiveStealth = liveOpenRouter
    .filter((m) => m.isStealth && !curatedIds.has(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0));

  const liveNewInception = liveInception
    .filter((m) => !curatedIds.has(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0));

  const liveNewNvidia = liveNvidia
    .filter((m) => !curatedIds.has(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0) || a.id.localeCompare(b.id));

  const liveNewRecursive = liveOpenRouter
    .filter((m) => m.isRecursive && !m.isStealth && !curatedIds.has(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0));

  // If live NVIDIA catalog returned models, keep curated NIM entries that exist live OR fallback if offline
  const liveNvidiaIds = new Set(liveNvidia.map((m) => m.id));
  const enrichedCurated = CURATED_OPENROUTER_MODELS.filter((c) => {
    if (c.isNvidia && liveNvidiaIds.size > 0 && !liveNvidiaIds.has(c.id)) {
      return false;
    }
    return true;
  }).map((c) => {
    const match = liveMap.get(c.id);
    if (!match) return c;
    return {
      ...c,
      contextLength: match.contextLength || c.contextLength,
      created: match.created,
      pricingLabel: match.pricingLabel || c.pricingLabel,
    };
  });

  const usedIds = new Set<string>([
    ...liveActiveStealth.map((m) => m.id),
    ...liveNewInception.map((m) => m.id),
    ...liveNewRecursive.map((m) => m.id),
    ...enrichedCurated.map((m) => m.id),
    ...liveNewNvidia.map((m) => m.id),
  ]);

  const remainingLiveNewest = liveOpenRouter
    .filter((m) => !usedIds.has(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0));

  return [
    ...liveActiveStealth,
    ...liveNewInception,
    ...liveNewRecursive,
    ...enrichedCurated,
    ...liveNewNvidia,
    ...remainingLiveNewest,
  ];
}

export async function streamOpenRouterCompletion(params: {
  apiBackend?: AiBackend;
  apiKey: string;
  baseUrl: string;
  inceptionKey?: string;
  inceptionBaseUrl?: string;
  inceptionReasoningEffort?: InceptionReasoningEffort;
  nvidiaApiKey?: string;
  nvidiaBaseUrl?: string;
  route: OpenRouterRoute;
  model: string;
  messages: ORMessage[];
  temperature: number;
  maxTokens: number;
  tools?: typeof IDE_AGENT_TOOLS;
  signal?: AbortSignal;
  onToken?: (contentSoFar: string, reasoningSoFar: string) => void;
}): Promise<StreamTurnResult> {
  const backend: AiBackend =
    params.apiBackend ||
    (isNvidiaModelId(params.model)
      ? 'nvidia'
      : isInceptionModelId(params.model)
      ? 'inception'
      : 'openrouter');
  const isInception = backend === 'inception';
  const isNvidia = backend === 'nvidia';

  const cleanBase = isInception
    ? (params.inceptionBaseUrl || 'https://api.inceptionlabs.ai/v1').replace(/\/+$/, '')
    : isNvidia
    ? resolveNvidiaBaseUrl(params.nvidiaBaseUrl)
    : (params.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');

  const browserKey = (
    isInception ? params.inceptionKey || '' : isNvidia ? params.nvidiaApiKey || '' : params.apiKey || ''
  ).trim();

  const upstreamModel = isNvidia ? stripNvidiaPrefix(params.model) : params.model;

  const payload: Record<string, unknown> = {
    model: upstreamModel,
    messages: params.messages,
    temperature: params.temperature,
    max_tokens: params.maxTokens,
    stream: true,
  };
  if (isInception && params.inceptionReasoningEffort && !params.model.includes('edit')) {
    payload.reasoning_effort = params.inceptionReasoningEffort;
  }
  if (params.tools && params.tools.length > 0) {
    payload.tools = params.tools;
    payload.tool_choice = 'auto';
  }

  const providerName = isInception ? 'Inception Labs' : isNvidia ? 'NVIDIA NIM' : 'OpenRouter';

  const doDirect = () => {
    if (!browserKey) {
      throw new Error(
        isInception
          ? 'Inception Labs API key is missing. Configure INCEPTION_API_KEY on the server or enter it in Settings → Inception Labs.'
          : isNvidia
          ? 'NVIDIA NIM API key is missing. Configure NVIDIA_NIM_API_KEY on the server or enter it in Settings → NVIDIA NIM.'
          : 'OpenRouter API key is missing. Open Settings (⚙) and enter your OpenRouter key (sk-or-v1-...).'
      );
    }
    const headers: Record<string, string> = {
      Authorization: `Bearer ${browserKey}`,
      'Content-Type': 'application/json',
    };
    if (!isInception && !isNvidia) {
      headers['HTTP-Referer'] = window.location.origin;
      headers['X-Title'] = "Gingerbread Starr Nova's AI IDE";
    }
    return fetch(`${cleanBase}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: params.signal,
    });
  };

  const proxyEndpoint = isInception
    ? '/api/inception/chat'
    : isNvidia
    ? '/api/nvidia/chat'
    : '/api/openrouter/chat';
  const proxyKeyHeader = isInception
    ? 'x-inception-key'
    : isNvidia
    ? 'x-nvidia-key'
    : 'x-openrouter-key';

  const doProxy = () =>
    fetch(proxyEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(browserKey ? { [proxyKeyHeader]: browserKey } : {}),
      },
      body: JSON.stringify({
        ...payload,
        baseUrl: isNvidia ? params.nvidiaBaseUrl || 'auto' : cleanBase,
      }),
      signal: params.signal,
    });

  let res: Response;
  if (params.route === 'direct') {
    res = await doDirect();
  } else if (params.route === 'proxy') {
    res = await doProxy();
  } else {
    // Prefer server proxy automatically for NVIDIA NIM & Inception when server key is used (avoids CORS on integrate.api.nvidia.com!)
    if (isNvidia || !browserKey) {
      try {
        res = await doProxy();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        res = await doDirect();
      }
    } else {
      try {
        res = await doDirect();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        res = await doProxy();
      }
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = `${providerName} HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(errText);
      msg = parsed?.error?.message || parsed?.error || parsed?.detail || msg;
    } catch {
      if (errText) msg = `${msg}: ${errText.slice(0, 240)}`;
    }
    throw new Error(msg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const json = await res.json();
    const msg = json?.choices?.[0]?.message;
    const content = msg?.content || '';
    const reasoning = msg?.reasoning || '';
    const toolCalls = msg?.tool_calls || [];
    params.onToken?.(content, reasoning);
    return { content, reasoning, toolCalls };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';
  let fullReasoning = '';

  const toolMap = new Map<
    number,
    { id: string; type: 'function'; function: { name: string; arguments: string } }
  >();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let nlIdx: number;
    while ((nlIdx = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nlIdx).trim();
      buffer = buffer.slice(nlIdx + 1);
      if (!line || line.startsWith(':')) continue;
      if (!line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') continue;

      try {
        const chunk = JSON.parse(dataStr);
        if (chunk?.error?.message) {
          throw new Error(chunk.error.message);
        }
        const delta = chunk?.choices?.[0]?.delta;
        if (!delta) continue;

        if (typeof delta.content === 'string') {
          fullContent += delta.content;
        }
        if (typeof delta.reasoning === 'string') {
          fullReasoning += delta.reasoning;
        } else if (typeof delta.reasoning_content === 'string') {
          fullReasoning += delta.reasoning_content;
        }

        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = typeof tc.index === 'number' ? tc.index : 0;
            const existing = toolMap.get(idx) || {
              id: tc.id || `call_${idx}_${Date.now()}`,
              type: 'function' as const,
              function: { name: '', arguments: '' },
            };
            if (tc.id) existing.id = tc.id;
            if (tc.function?.name) existing.function.name += tc.function.name;
            if (tc.function?.arguments) existing.function.arguments += tc.function.arguments;
            toolMap.set(idx, existing);
          }
        }

        params.onToken?.(fullContent, fullReasoning);
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }

  const toolCalls = Array.from(toolMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);

  return { content: fullContent, reasoning: fullReasoning, toolCalls };
}
