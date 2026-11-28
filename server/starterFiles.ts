export interface StarterFile {
  path: string;
  content: string;
}

export const STARTER_FILES: StarterFile[] = [
  {
    path: 'README.md',
    content: `# ★ Gingerbread Starr Nova's Workshop

Welcome to your live workspace inside **Gingerbread Starr Nova's AI IDE**!

## What you can do right here
- **Edit & Run Code**: Open \`hello_nova.py\` or \`bakery_server.mjs\` and press **Run** (or \`Ctrl+Enter\`) to run it in the live Linux terminal.
- **Live Web Preview**: Open \`index.html\` and click **Preview** to see your interactive Gingerbread Starfield running live!
- **Agentic OpenRouter AI**: Open the **Nova AI** panel on the right, add your OpenRouter API key in **Settings**, choose any model (Claude, GPT, Gemini, DeepSeek, Qwen, Kimi, Llama, or \`:free\` models), and switch to **Agent Mode** so Nova can read, write, edit files, and run Linux commands for you!
- **Fish Audio Voice Server**: Click the speaker icon on any Nova reply — or open the **Voice Studio** tab — to synthesize Gingerbread Starr Nova's custom Fish Audio voice (\`805bcacfee884b78a1e70ce753346454\`).
- **Real Linux Terminal**: Full interactive \`bash\` PTY below — try \`ls -la\`, \`python3 hello_nova.py\`, \`git status\`, or \`node bakery_server.mjs\`.
`,
  },
  {
    path: 'hello_nova.py',
    content: `#!/usr/bin/env python3
"""Gingerbread Starr Nova — Festive Star Workshop Diagnostics"""

import os
import platform
import sys
from datetime import datetime

STAR_ART = r"""
        ★
       /|\\
     ★--*--★   Gingerbread Starr Nova's AI IDE
      \\ | /    Baked fresh with OpenRouter + Fish Audio
       \\|/
        ✦
"""


def gingerbread_sparkle(name: str = "Developer") -> str:
    stars = "✦ ★ ✧"
    return f"{stars} Happy coding, {name}! Ready to build something starry! {stars}"


def main() -> None:
    print(STAR_ART)
    print(gingerbread_sparkle("Starr Coder"))
    print("-" * 54)
    print(f"  Python   : {sys.version.split()[0]}")
    print(f"  Platform : {platform.system()} {platform.release()} ({platform.machine()})")
    print(f"  CWD      : {os.getcwd()}")
    print(f"  Time UTC : {datetime.utcnow().strftime('%Y-%m-%d %H:%M:%S UTC')}")
    print("-" * 54)


if __name__ == "__main__":
    main()
`,
  },
  {
    path: 'index.html',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gingerbread Starfield — Live Preview</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <canvas id="sky"></canvas>
  <main class="card">
    <div class="badge">★ LIVE IDE PREVIEW</div>
    <h1>Gingerbread Starfield</h1>
    <p>Edit <code>index.html</code>, <code>style.css</code>, or <code>app.js</code> and press <strong>Ctrl+S</strong> to watch this preview refresh live!</p>
    <div class="controls">
      <button id="burstBtn">✦ Sparkle Burst</button>
      <button id="candyBtn" class="alt">❄ Toggle Candy Mode</button>
    </div>
    <div class="stats">
      <span>Stars: <strong id="starCount">0</strong></span>
      <span>Sparkles: <strong id="burstCount">0</strong></span>
    </div>
  </main>
  <script src="app.js"></script>
</body>
</html>
`,
  },
  {
    path: 'style.css',
    content: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(circle at top, #312119 0%, #17100d 72%);
  color: #fff6e5;
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  overflow: hidden;
}

#sky {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
}

.card {
  position: relative;
  z-index: 2;
  max-width: 440px;
  padding: 28px 30px;
  border-radius: 20px;
  background: rgba(34, 24, 19, 0.86);
  border: 1px solid rgba(245, 185, 66, 0.35);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55), 0 0 36px rgba(44, 224, 141, 0.12);
  backdrop-filter: blur(12px);
  text-align: center;
}

.badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(245, 185, 66, 0.16);
  border: 1px solid rgba(245, 185, 66, 0.45);
  color: #f5b942;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.12em;
  margin-bottom: 14px;
}

h1 {
  font-size: 28px;
  margin-bottom: 10px;
  background: linear-gradient(120deg, #fff6e5, #f5b942 60%, #6fe3d2);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

p {
  color: #d6b89c;
  font-size: 14px;
  line-height: 1.6;
  margin-bottom: 20px;
}

code {
  background: rgba(255, 246, 229, 0.1);
  color: #6fe3d2;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 12px;
}

.controls {
  display: flex;
  gap: 10px;
  justify-content: center;
  margin-bottom: 18px;
}

button {
  cursor: pointer;
  border: none;
  border-radius: 11px;
  padding: 10px 16px;
  font-weight: 700;
  font-size: 13px;
  color: #1a120e;
  background: linear-gradient(135deg, #f5b942, #ffd97d);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

button:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 20px rgba(245, 185, 66, 0.35);
}

button.alt {
  background: linear-gradient(135deg, #2ce08d, #6fe3d2);
}

.stats {
  display: flex;
  justify-content: center;
  gap: 20px;
  font-size: 12px;
  color: #c9a78a;
}

.stats strong {
  color: #fff6e5;
}
`,
  },
  {
    path: 'app.js',
    content: `const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const starCountEl = document.getElementById('starCount');
const burstCountEl = document.getElementById('burstCount');

let candyMode = false;
let burstTotal = 0;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

const paletteDefault = ['#FFF6E5', '#F5B942', '#2CE08D', '#6FE3D2'];
const paletteCandy = ['#E63956', '#FFF6E5', '#2CE08D', '#F5B942'];

const stars = Array.from({ length: 80 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  r: 1 + Math.random() * 2.5,
  vy: 0.25 + Math.random() * 0.7,
  vx: (Math.random() - 0.5) * 0.3,
  phase: Math.random() * Math.PI * 2,
  colorIdx: Math.floor(Math.random() * 4),
}));

const bursts = [];

function spawnBurst(cx, cy) {
  burstTotal += 1;
  burstCountEl.textContent = String(burstTotal);
  const colors = candyMode ? paletteCandy : paletteDefault;
  for (let i = 0; i < 28; i++) {
    const angle = (Math.PI * 2 * i) / 28 + Math.random() * 0.2;
    const speed = 1.8 + Math.random() * 4.2;
    bursts.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      size: 2 + Math.random() * 3,
      color: colors[i % colors.length],
    });
  }
}

document.getElementById('burstBtn').addEventListener('click', () => {
  spawnBurst(canvas.width / 2, canvas.height / 2);
});

document.getElementById('candyBtn').addEventListener('click', () => {
  candyMode = !candyMode;
  spawnBurst(canvas.width / 2, canvas.height / 2);
});

canvas.addEventListener('click', (e) => spawnBurst(e.clientX, e.clientY));

function tick() {
  ctx.fillStyle = candyMode ? 'rgba(30, 14, 18, 0.24)' : 'rgba(23, 16, 13, 0.25)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const colors = candyMode ? paletteCandy : paletteDefault;
  starCountEl.textContent = String(stars.length + bursts.length);

  for (const s of stars) {
    s.y += s.vy;
    s.x += s.vx;
    s.phase += 0.04;
    if (s.y > canvas.height + 5) {
      s.y = -5;
      s.x = Math.random() * canvas.width;
    }
    const alpha = 0.45 + Math.sin(s.phase) * 0.45;
    ctx.globalAlpha = Math.max(0.15, alpha);
    ctx.fillStyle = colors[s.colorIdx];
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = bursts.length - 1; i >= 0; i--) {
    const p = bursts[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.04;
    p.life -= 0.018;
    if (p.life <= 0) {
      bursts.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  requestAnimationFrame(tick);
}

tick();
`,
  },
  {
    path: 'bakery_server.mjs',
    content: `// Quick Node.js demo script — run with: node bakery_server.mjs
import os from 'node:os';

const recipes = [
  { name: 'Starlight Gingerbread Cookie', prepMins: 12, rating: '★★★★★' },
  { name: 'Peppermint Emerald Cocoa', prepMins: 5, rating: '★★★★★' },
  { name: 'OpenRouter Agent Soufflé', prepMins: 3, rating: '★★★★★' },
  { name: 'Fish Audio Voice Macaron', prepMins: 2, rating: '★★★★★' },
];

console.log('\\n★ Gingerbread Starr Nova — Bakery CLI Demo ★');
console.log(\`Host: \${os.hostname()} | Node: \${process.version}\\n\`);
console.table(recipes);
`,
  },
];
