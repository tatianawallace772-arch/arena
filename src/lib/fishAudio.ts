export interface FishSynthesizeOptions {
  text: string;
  voiceId: string;
  model: string;
  speed: number;
  temperature: number;
  volume: number;
  apiKeyOverride?: string;
  allowWebSpeechFallback?: boolean;
  bypassCache?: boolean;
}

export interface FishPlayResult {
  engine: 'fish-server' | 'fish-direct' | 'web-speech';
  model: string;
  voiceId: string;
  cache?: string;
  blobUrl?: string;
  durationMs: number;
  notice?: string;
}

class NovaVoiceEngine {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private currentBlobUrl: string | null = null;
  private speaking = false;
  private listeners = new Set<(speaking: boolean, level: number) => void>();
  private rafId: number | null = null;
  private syntheticLevel = 0;

  subscribe(cb: (speaking: boolean, level: number) => void): () => void {
    this.listeners.add(cb);
    cb(this.speaking, 0);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(speaking: boolean, level: number): void {
    this.speaking = speaking;
    for (const cb of this.listeners) {
      cb(speaking, level);
    }
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.emit(false, 0);
  }

  private startAudioLevelLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    const freqData = this.analyser ? new Uint8Array(this.analyser.frequencyBinCount) : null;

    const step = () => {
      if (!this.speaking) return;
      let level = 0.25;
      if (this.analyser && freqData) {
        this.analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const bins = Math.min(32, freqData.length);
        for (let i = 0; i < bins; i++) sum += freqData[i];
        level = Math.min(1, sum / (bins * 170));
      } else {
        // Gentle expressive bounce when using Web Speech fallback
        this.syntheticLevel = (this.syntheticLevel + 0.19) % (Math.PI * 2);
        level = 0.35 + Math.abs(Math.sin(this.syntheticLevel * 2.1)) * 0.55;
      }
      this.emit(true, level);
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private async playBlob(blob: Blob): Promise<string> {
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
    }
    const url = URL.createObjectURL(blob);
    this.currentBlobUrl = url;

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
    }

    if (!this.audioCtx && typeof AudioContext !== 'undefined') {
      try {
        this.audioCtx = new AudioContext();
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 128;
        this.sourceNode = this.audioCtx.createMediaElementSource(this.audioEl);
        this.sourceNode.connect(this.analyser);
        this.analyser.connect(this.audioCtx.destination);
      } catch {
        // Proceed with direct audio playback without analyser
      }
    }

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume().catch(() => undefined);
    }

    this.audioEl.src = url;
    this.audioEl.onended = () => {
      this.emit(false, 0);
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
    this.audioEl.onerror = () => {
      this.emit(false, 0);
    };

    this.emit(true, 0.3);
    this.startAudioLevelLoop();
    await this.audioEl.play();
    return url;
  }

  private speakWithBrowserFallback(text: string, speed: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        reject(new Error('Browser speech synthesis unavailable'));
        return;
      }
      window.speechSynthesis.cancel();
      const cleaned = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[`*_~#>]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 900);

      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.rate = Math.min(1.8, Math.max(0.6, speed));
      utter.pitch = 1.15;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /samantha|aria|jenny|zira|google us english|female|victoria/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utter.voice = preferred;

      utter.onstart = () => {
        this.emit(true, 0.45);
        this.startAudioLevelLoop();
      };
      utter.onend = () => {
        this.emit(false, 0);
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        resolve();
      };
      utter.onerror = () => {
        this.emit(false, 0);
        resolve();
      };
      window.speechSynthesis.speak(utter);
    });
  }

  async synthesizeAndPlay(opts: FishSynthesizeOptions): Promise<FishPlayResult> {
    this.stop();
    const start = Date.now();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (opts.apiKeyOverride?.trim()) {
      headers['x-fish-api-key'] = opts.apiKeyOverride.trim();
    }

    // 1. Primary path: Fish Audio Backend Server (/api/fish/tts)
    let serverErrorMsg = '';
    try {
      const res = await fetch('/api/fish/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: opts.text,
          voiceId: opts.voiceId,
          model: opts.model,
          speed: opts.speed,
          temperature: opts.temperature,
          volume: opts.volume,
          format: 'mp3',
          bypassCache: Boolean(opts.bypassCache),
        }),
      });

      if (res.ok) {
        const blob = await res.blob();
        const blobUrl = await this.playBlob(blob);
        return {
          engine: 'fish-server',
          model: res.headers.get('X-Fish-Model') || opts.model,
          voiceId: res.headers.get('X-Fish-Voice') || opts.voiceId,
          cache: res.headers.get('X-Fish-Cache') || 'MISS',
          blobUrl,
          durationMs: Date.now() - start,
        };
      }

      const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      serverErrorMsg = errData.error || `Fish server returned HTTP ${res.status}`;
    } catch (err) {
      serverErrorMsg = err instanceof Error ? err.message : String(err);
    }

    // 2. Secondary path: Direct Browser -> Fish Audio API if user entered an API key override
    if (opts.apiKeyOverride?.trim()) {
      try {
        const directRes = await fetch('https://api.fish.audio/v1/tts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${opts.apiKeyOverride.trim()}`,
            'Content-Type': 'application/json',
            model: opts.model || 's2.1-pro-free',
          },
          body: JSON.stringify({
            text: opts.text.slice(0, 1400),
            reference_id: opts.voiceId,
            format: 'mp3',
            temperature: opts.temperature,
            prosody: { speed: opts.speed, volume: opts.volume },
          }),
        });
        if (directRes.ok) {
          const blob = await directRes.blob();
          const blobUrl = await this.playBlob(blob);
          return {
            engine: 'fish-direct',
            model: opts.model,
            voiceId: opts.voiceId,
            blobUrl,
            durationMs: Date.now() - start,
          };
        }
      } catch {
        // Likely browser CORS restriction on api.fish.audio; continue to fallback
      }
    }

    // 3. Graceful Fallback: Browser Web Speech Synthesis so Nova still speaks in restricted sandboxes
    if (opts.allowWebSpeechFallback !== false) {
      await this.speakWithBrowserFallback(opts.text, opts.speed);
      return {
        engine: 'web-speech',
        model: 'browser-web-speech',
        voiceId: opts.voiceId,
        durationMs: Date.now() - start,
        notice: serverErrorMsg || 'Using browser Web Speech fallback while sandbox blocks outbound Fish Audio API.',
      };
    }

    throw new Error(serverErrorMsg || 'Fish Audio TTS failed');
  }
}

export const novaVoiceEngine = new NovaVoiceEngine();
