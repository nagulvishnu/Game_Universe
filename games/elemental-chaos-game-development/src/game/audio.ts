// Procedural WebAudio engine – no external assets required (graceful when audio is unavailable).
type Wave = OscillatorType;

class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  sfxBus: GainNode | null = null;
  musicBus: GainNode | null = null;
  noiseBuf: AudioBuffer | null = null;
  vols = { master: 0.8, music: 0.5, sfx: 0.8 };
  musicTimer: ReturnType<typeof setInterval> | null = null;
  intensity = 0;
  root = 55;
  step = 0;
  lastPlay: Record<string, number> = {};

  init() {
    if (this.ctx || typeof window === "undefined") return;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.sfxBus = this.ctx.createGain(); this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.master); this.musicBus.connect(this.master); this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    } catch { this.ctx = null; }
  }
  resume() { this.init(); if (this.ctx?.state === "suspended") void this.ctx.resume(); }
  setVolumes(v: { master: number; music: number; sfx: number }) { this.vols = v; this.applyVolumes(); }
  private applyVolumes() {
    if (!this.master || !this.sfxBus || !this.musicBus) return;
    this.master.gain.value = this.vols.master; this.sfxBus.gain.value = this.vols.sfx; this.musicBus.gain.value = this.vols.music * 0.5;
  }
  private throttle(key: string, ms: number) {
    const now = performance.now();
    if (now - (this.lastPlay[key] ?? 0) < ms) return false;
    this.lastPlay[key] = now; return true;
  }
  tone(f0: number, f1: number, dur: number, type: Wave = "sine", vol = 0.2, delay = 0, bus: GainNode | null = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus ?? this.sfxBus!); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur: number, f0: number, f1: number, q = 1, vol = 0.2, type: BiquadFilterType = "bandpass", delay = 0, bus: GainNode | null = null) {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus ?? this.sfxBus!); s.start(t); s.stop(t + dur + 0.05);
  }

  /** element-specific cast sounds */
  cast(el: string, big = false) {
    if (!this.ctx || !this.throttle("cast" + el, 60)) return;
    const v = big ? 1.5 : 1;
    switch (el) {
      case "fire": this.noise(0.3, 1800, 400, 0.8, 0.18 * v); this.tone(300, 120, 0.25, "sawtooth", 0.06 * v); break;
      case "water": this.tone(400, 900, 0.18, "sine", 0.14 * v); this.tone(600, 1200, 0.12, "sine", 0.08, 0.05); break;
      case "earth": this.tone(110, 50, 0.3, "square", 0.14 * v); this.noise(0.2, 400, 100, 1, 0.12); break;
      case "wind": this.noise(0.35, 500, 3000, 1.5, 0.16 * v); break;
      case "lightning": this.noise(0.12, 4000, 1000, 2, 0.2 * v, "highpass"); this.tone(1500, 300, 0.12, "square", 0.08); break;
      case "ice": this.tone(1400, 2200, 0.2, "triangle", 0.1 * v); this.tone(2100, 3000, 0.15, "sine", 0.06, 0.04); break;
      case "nature": this.tone(330, 440, 0.2, "sine", 0.12 * v); this.tone(495, 660, 0.18, "triangle", 0.06, 0.05); break;
      case "metal": this.tone(1200, 1190, 0.3, "square", 0.05 * v); this.tone(1800, 1750, 0.25, "triangle", 0.06); break;
      case "light": [880, 1100, 1320].forEach((f, i) => this.tone(f, f * 1.01, 0.2, "sine", 0.07 * v, i * 0.04)); break;
      case "shadow": this.tone(220, 70, 0.4, "sawtooth", 0.1 * v); break;
      case "sound": this.tone(500, 500, 0.08, "sine", 0.16 * v); this.tone(500, 500, 0.08, "sine", 0.16 * v, 0.1); break;
      case "poison": this.tone(200, 330, 0.25, "sawtooth", 0.07 * v); this.noise(0.2, 900, 300, 3, 0.1); break;
      case "crystal": this.tone(1600, 1600, 0.3, "triangle", 0.09 * v); this.tone(2400, 2400, 0.25, "sine", 0.06, 0.03); break;
      case "gravity": this.tone(180, 40, 0.45, "sine", 0.2 * v); break;
      case "time": this.tone(900, 900, 0.04, "square", 0.08); this.tone(700, 700, 0.04, "square", 0.08, 0.08); this.tone(400, 800, 0.3, "sine", 0.06, 0.1); break;
      case "arcane": this.tone(500, 1000, 0.25, "sine", 0.1 * v); this.tone(503, 1006, 0.25, "sine", 0.1 * v); break;
      default: this.tone(440, 880, 0.2, "triangle", 0.1 * v); this.noise(0.15, 1500, 600, 1, 0.08);
    }
  }
  hit(big = false) { if (!this.ctx || !this.throttle("hit", 40)) return; this.noise(0.08, 2000, 500, 1, big ? 0.2 : 0.1); this.tone(160, 70, 0.1, "sine", big ? 0.2 : 0.1); }
  explosion(r = 4) { if (!this.ctx || !this.throttle("boom", 80)) return; const v = Math.min(1.5, r / 5); this.noise(0.5, 900, 60, 0.6, 0.25 * v, "lowpass"); this.tone(90, 30, 0.45, "sine", 0.3 * v); }
  hurt() { if (!this.throttle("hurt", 120)) return; this.tone(240, 90, 0.2, "sawtooth", 0.14); }
  block() { if (!this.throttle("block", 80)) return; this.tone(900, 700, 0.1, "square", 0.08); this.noise(0.06, 3000, 2000, 2, 0.1); }
  ui(kind: "click" | "hover" | "back" = "click") { if (!this.ctx) return; if (kind === "hover") { if (this.throttle("uh", 50)) this.tone(900, 900, 0.03, "sine", 0.03); } else if (kind === "back") this.tone(500, 300, 0.08, "triangle", 0.08); else this.tone(700, 1100, 0.07, "triangle", 0.09); }
  dodge() { this.noise(0.18, 1200, 3500, 1, 0.1, "bandpass"); }
  jump() { this.tone(200, 400, 0.1, "sine", 0.06); }
  fusion(gen = 1) { if (!this.ctx) return; const base = 330; for (let i = 0; i < 3 + gen; i++) this.tone(base * Math.pow(1.26, i), base * Math.pow(1.26, i) * 1.02, 0.25, "triangle", 0.1, i * 0.06); this.noise(0.4, 400, 4000, 1, 0.1, "bandpass"); }
  fizzle() { if (!this.throttle("fz", 150)) return; this.tone(200, 110, 0.2, "sawtooth", 0.07); }
  discover() { if (!this.ctx) return; [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(f, f, 0.9, "sine", 0.12, i * 0.12); this.tone(f * 2, f * 2, 0.6, "triangle", 0.04, i * 0.12 + 0.05); }); this.noise(1.2, 300, 6000, 0.7, 0.12, "bandpass"); }
  ultimate() { this.tone(80, 400, 0.8, "sawtooth", 0.18); this.noise(0.9, 200, 5000, 0.5, 0.2, "bandpass"); this.tone(55, 55, 1.2, "sine", 0.25); }
  levelUp() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, f, 0.5, "triangle", 0.12, i * 0.1)); }
  victory() { [523, 659, 784, 1047].forEach((f, i) => { this.tone(f, f, 0.5, "triangle", 0.14, i * 0.14); this.tone(f / 2, f / 2, 0.5, "sine", 0.1, i * 0.14); }); }
  defeat() { [392, 349, 294, 220].forEach((f, i) => this.tone(f, f * 0.98, 0.6, "sawtooth", 0.09, i * 0.2)); }
  boss() { this.tone(60, 40, 1.5, "sawtooth", 0.25); this.noise(1.2, 200, 100, 0.8, 0.2, "lowpass"); this.tone(90, 85, 1.5, "square", 0.08); }
  enemyDie() { if (!this.throttle("ed", 50)) return; this.tone(300, 80, 0.25, "triangle", 0.1); }
  reaction() { if (!this.throttle("re", 80)) return; this.tone(660, 990, 0.12, "square", 0.07); this.tone(990, 1320, 0.15, "triangle", 0.07, 0.06); }

  // ── music ──
  startMusic(root: number) {
    this.resume();
    if (!this.ctx) return;
    this.stopMusic(); this.root = root; this.step = 0;
    const scale = [0, 3, 5, 7, 10, 12, 15, 17];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || !this.musicBus) return;
      const f = (n: number) => this.root * Math.pow(2, n / 12);
      const s = this.step++;
      if (s % 16 === 0) { // pad
        this.tone(f(0) * 2, f(0) * 2, 4, "sine", 0.1, 0, this.musicBus); this.tone(f(7) * 2, f(7) * 2, 4, "sine", 0.07, 0, this.musicBus); this.tone(f(scale[(s / 16) % 4 | 0] + 12) , f(scale[(s / 16) % 4 | 0] + 12), 4, "triangle", 0.04, 0, this.musicBus);
      }
      if (s % 2 === 0 && Math.random() < 0.5 + this.intensity * 0.4) { const n = scale[Math.floor(Math.random() * scale.length)]; this.tone(f(n + 24), f(n + 24), 0.4, "triangle", 0.03 + this.intensity * 0.02, 0, this.musicBus); }
      if (this.intensity > 0.3) {
        if (s % 4 === 0) { this.tone(f(0), f(0) * 0.5, 0.2, "sine", 0.18 * this.intensity, 0, this.musicBus); }
        if (s % 4 === 2) this.noise(0.05, 5000, 4000, 1, 0.05 * this.intensity, "highpass", 0, this.musicBus);
        if (s % 2 === 1 && this.intensity > 0.6) this.tone(f(scale[s % 3] - 12), f(scale[s % 3] - 12), 0.15, "sawtooth", 0.04, 0, this.musicBus);
      }
    }, 250);
  }
  setIntensity(v: number) { this.intensity = v; }
  stopMusic() { if (this.musicTimer) clearInterval(this.musicTimer); this.musicTimer = null; }
}

export const audio = new AudioEngine();
