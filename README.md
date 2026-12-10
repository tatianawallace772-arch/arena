# ★ Gingerbread Starr Nova's AI IDE

A full-stack, festive-crafted AI Code IDE powered by **Inception Labs (Mercury 3 Diffusion LLMs)**, **NVIDIA NIM (Auto Base URL Cloud & Self-Hosted Microservices)**, **OpenRouter API**, a dedicated **Fish Audio TTS Server**, **Monaco Editor (VS Code engine)**, **Live Web Preview**, **Git Source Control**, and a **Real Interactive Linux PTY Terminal**.

## Highlights

- **Inception Labs Diffusion LLMs (`https://api.inceptionlabs.ai/v1`)**:
  - First-class backend proxy & streaming SSE integration (`/api/inception/status`, `/api/inception/models`, `/api/inception/chat`, `/api/inception/apply`, `/api/inception/fim`) plus direct browser fallback.
  - Default flagship **Mercury 3 (`mercury-3`)** running at ~1,068 tok/s with a 1M token context window, native IDE tool calling, and inline **Diffusion Reasoning Effort** (`instant` / `low` / `medium` / `high`), alongside `mercury-2.5`, `mercury-2`, and live model discovery.
- **NVIDIA NIM Accelerated Inference (`auto` → `https://integrate.api.nvidia.com/v1`)**:
  - Dedicated backend proxy (`/api/nvidia/status`, `/api/nvidia/models`, `/api/nvidia/chat`) with automatic cloud base URL resolution (`auto` → `https://integrate.api.nvidia.com/v1`) and custom self-hosted NIM URL support.
  - Live catalog syncing across NVIDIA Nemotron 3 (Super 120B, Ultra 550B), DeepSeek V4 Pro/Flash, Qwen3 Coder 480B, Kimi, Mistral Large 3, and Llama models with streaming SSE, thinking tokens (`reasoning_content`), and IDE Agent Mode tool calling.
- **Custom AI Providers (`/api/custom/{models,test,chat}`)**:
  - Add unlimited custom **OpenAI-compatible** (OpenAI Direct, Google Gemini, Groq, xAI Grok, DeepSeek Direct, Together AI, Cerebras, Fireworks, Mistral, Ollama, LM Studio, vLLM, LiteLLM) or **Anthropic Messages API** endpoints right in **Settings → Custom Providers**.
  - Includes 12 one-click presets, live `/models` auto-discovery, latency-timed **Test Connection**, custom HTTP headers, smart auto routing (server proxy for remote HTTPS to eliminate CORS; direct browser for `localhost` Ollama/LM Studio), full SSE streaming, thinking tokens, and IDE Agent Mode tool calling (including full Anthropic ↔ OpenAI streaming & tool-use translation).
- **OpenRouter AI Agent & Chat (Late-2026 Model Catalog + Live Stealth Radar)**:
  - Curated late-2026 OpenRouter catalog across **Stealth** (live auto-discovery of active `stealth/*` previews + revealed alumni `meta/muse-ember`, `z-ai/glm-5.3-flash`, `minimax/minimax-m3.1-flash`), **Recursive** (`recursive/flint-v1.0:free`, `ricursiveAI/Ripple-65B-Preview`), **Frontier** (Claude Fable 5.2 / Opus 5.5 / Sonnet 5.5 / Haiku 5.5, GPT-6.2 Astra / Sol, GPT-6.1 Terra, GPT-6 Luna, Gemini 4 Carbon / Neon / Hydrogen / Argon, Grok 4.7), **Coding** (DeepSeek V4.1 Flash 1017, Kimi K3.1 Pro, Z.ai GLM-5.3, Tencent Hy4 / Hy4 Flash, Qwen4 Max, Thinking Machines Inkling / Inkling 2 Mini, MiniMax M3), **Free** (`:free` tiers across Recursive, Cohere North Mini Code, Inkling, Qwen 3.8, Gemma 4, NVIDIA Nemotron 3 Ultra / 3.5, Particle 1, ERNIE 5.5, Liquid LFM-3), and **Smart Routers** (`openrouter/auto`, `openrouter/free`).
  - Automatic live sync against `GET https://openrouter.ai/api/v1/models` on boot with category filter pills (`All`, `Stealth`, `Recursive`, `Frontier`, `Coding`, `Free`, `Newest Live`, `Routers`) and custom slug support.
  - Real streaming SSE responses, reasoning/thinking token disclosure, and multi-step **Agent Mode** tool calling (`list_files`, `read_file`, `write_file`, `edit_file`, `delete_file`, `search_files`, `run_terminal_command`).
  - Context chips (`@active-file`, `@selection`, `@terminal`, `@files`), inline code-selection AI toolbar (Explain / Refactor / Fix / Speak), and one-click Insert / Apply / Run on every code block.
- **Working Fish Audio TTS Server (`/api/fish/tts`)**:
  - Dedicated Express backend proxy (and Vercel-ready serverless route) calling `https://api.fish.audio/v1/tts` with `Authorization: Bearer $FISH_AUDIO_API_KEY`, `model` header (`s3-pro-free` default + automatic 402 fallback, supporting `s3-pro`, `drama-3`, `s2.1-pro`, `s2-pro`, `s1`), and Voice Reference ID (`805bcacfee884b78a1e70ce753346454`).
  - Includes an in-memory LRU audio cache, real-time Web Audio frequency equalizer around Nova's portrait and inside the **Voice Studio** drawer, downloadable MP3 clips, and graceful Web Speech fallback when running in network-restricted sandboxes.
- **Working Interactive Linux Terminal (`/ws/terminal`)**:
  - Genuine Linux pseudo-terminal (`bash` over Python 3 stdlib `pty` + `termios` + `TIOCSWINSZ`) streamed over WebSocket to `xterm.js` with multi-tab shells, live resizing, ANSI colors, quick commands, and one-click **"Ask Nova"** terminal debugging.
- **Pro IDE Workbench**:
  - Bundled offline **Monaco Editor** with 3 custom themes (*Gingerbread Starr Dark*, *Peppermint Midnight*, *Frosted Cream Light*), multi-tab editing, Split Editor, Monaco Diff Viewer, Live HTML/CSS/JS Web Preview, File Explorer, Global Regex Search, Git Source Control, Bakery Templates, and Command Palette (`Ctrl+P` / `Ctrl+Shift+P`).
- **Reactive Gingerbread Starr Nova Companion**:
  - Features all 4 transparent character poses (*Idle*, *Coding Peace*, *Excited Building*, *Playful Celebration*) reacting live to AI reasoning, tool calls, and Fish Audio speech!

## Quick Start

```bash
cp .env.example .env.local
# Add INCEPTION_API_KEY, NVIDIA_NIM_API_KEY, FISH_AUDIO_API_KEY, and optional OPENROUTER_API_KEY to .env.local
npm install
npm run dev        # Starts Express backend (:3001) + Vite frontend (:5173)
```

For production:

```bash
npm run build
npm start
```
