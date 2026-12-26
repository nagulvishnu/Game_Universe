import { useStore } from "./store";
import type { BaseId } from "./types";

interface Tone { type?: OscillatorType; f0: number; f1?: number; dur: number; vol?: number; delay?: number; attack?: number; lp?: number }
interface Noise { dur: number; vol?: number; delay?: number; f0?: number; f1?: number; q?: number; type?: BiquadFilterType }

class AudioManager {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfx!: GainNode;
  amb!: GainNode;
  noiseBuf!: AudioBuffer;
  last: Record<string, number> = {};
  active = 0;
  ambNodes: AudioNode[] = [];

  init() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new C();
    } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(comp);
    this.amb = c.createGain(); this.amb.connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolume();
  }
  applyVolume() {
    if (!this.ctx) return;
    const s = useStore.getState().profile.settings;
    this.master.gain.value = s.volume;
    this.amb.gain.value = s.ambient * 0.5;
  }
  throttle(key: string, ms = 45) {
    const now = performance.now();
    if (now - (this.last[key] ?? 0) < ms) return false;
    this.last[key] = now;
    return this.active < 28;
  }
  tone(o: Tone) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + (o.delay ?? 0);
    const osc = c.createOscillator(); const g = c.createGain();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    const v = (o.vol ?? 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + (o.attack ?? 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out: AudioNode = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; osc.connect(f); out = f; }
    out.connect(g); g.connect(this.sfx);
    osc.start(t); osc.stop(t + o.dur + 0.05);
    this.active++; osc.onended = () => { this.active--; };
  }
  noise(o: Noise) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = o.type ?? "bandpass";
    f.frequency.setValueAtTime(o.f0 ?? 1000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
    f.Q.value = o.q ?? 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.vol ?? 0.3, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(this.sfx);
    src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
    this.active++; src.onended = () => { this.active--; };
  }

  boom(i = 1, delay = 0) {
    this.noise({ dur: 0.5 * i + 0.2, vol: 0.5 * Math.min(i, 1.6), f0: 700, f1: 80, type: "lowpass", delay });
    this.tone({ type: "sine", f0: 110, f1: 30, dur: 0.45 * i + 0.15, vol: 0.6 * Math.min(i, 1.5), delay });
  }

  castBase(id: BaseId, i: number, d = 0) {
    const v = 0.22 * Math.min(i, 1.8);
    switch (id) {
      case "fire": this.noise({ dur: 0.35, vol: v * 1.6, f0: 600, f1: 2600, q: 0.8, delay: d }); this.tone({ type: "sawtooth", f0: 150, f1: 70, dur: 0.3, vol: v, delay: d, lp: 900 }); break;
      case "water": this.tone({ f0: 300, f1: 900, dur: 0.22, vol: v, delay: d }); this.tone({ f0: 500, f1: 1300, dur: 0.18, vol: v * 0.8, delay: d + 0.07 }); this.noise({ dur: 0.2, vol: v * 0.6, f0: 3000, type: "highpass", delay: d }); break;
      case "earth": this.tone({ type: "square", f0: 80, f1: 40, dur: 0.3, vol: v, delay: d, lp: 400 }); this.noise({ dur: 0.25, vol: v * 1.2, f0: 400, type: "lowpass", delay: d }); break;
      case "wind": this.noise({ dur: 0.5, vol: v * 1.5, f0: 400, f1: 1800, q: 2.5, delay: d }); break;
      case "lightning": this.tone({ type: "sawtooth", f0: 2400, f1: 200, dur: 0.12, vol: v, delay: d }); for (let k = 0; k < 3; k++) this.noise({ dur: 0.05, vol: v * 1.4, f0: 3500, type: "highpass", delay: d + k * 0.04 }); break;
      case "ice": this.tone({ type: "triangle", f0: 1800, f1: 900, dur: 0.2, vol: v, delay: d }); this.tone({ f0: 2600, f1: 2000, dur: 0.35, vol: v * 0.6, delay: d }); break;
      case "nature": this.tone({ f0: 220, f1: 340, dur: 0.3, vol: v, delay: d }); this.noise({ dur: 0.18, vol: v, f0: 1600, delay: d }); break;
      case "metal": this.tone({ type: "square", f0: 900, f1: 400, dur: 0.1, vol: v * 0.8, delay: d }); this.tone({ f0: 1800, f1: 1500, dur: 0.4, vol: v * 0.6, delay: d }); break;
      case "light": this.tone({ f0: 880, f1: 1760, dur: 0.4, vol: v, delay: d }); this.tone({ f0: 1320, f1: 2640, dur: 0.5, vol: v * 0.6, delay: d + 0.05 }); break;
      case "shadow": this.tone({ type: "sawtooth", f0: 100, f1: 45, dur: 0.5, vol: v, delay: d, lp: 300 }); this.noise({ dur: 0.4, vol: v, f0: 300, type: "lowpass", delay: d }); break;
      case "sound": this.tone({ f0: 200, f1: 2200, dur: 0.15, vol: v, delay: d }); this.tone({ f0: 100, dur: 0.25, vol: v, delay: d + 0.1 }); break;
      case "poison": this.noise({ dur: 0.3, vol: v, f0: 900, q: 3, delay: d }); this.tone({ f0: 160, f1: 90, dur: 0.3, vol: v, delay: d }); break;
      case "crystal": [1500, 2000, 2500].forEach((f, k) => this.tone({ f0: f, dur: 0.25, vol: v * 0.7, delay: d + k * 0.05 })); break;
      case "gravity": this.tone({ f0: 220, f1: 40, dur: 0.6, vol: v * 1.3, delay: d }); this.noise({ dur: 0.5, vol: v, f0: 150, type: "lowpass", delay: d }); break;
      case "time": for (let k = 0; k < 3; k++) this.tone({ type: "square", f0: 800 - k * 80, dur: 0.05, vol: v * 0.5, delay: d + k * 0.09 }); this.tone({ f0: 600, f1: 300, dur: 0.4, vol: v * 0.6, delay: d }); break;
      case "arcane": this.tone({ f0: 500, f1: 1000, dur: 0.3, vol: v, delay: d }); this.tone({ type: "triangle", f0: 750, f1: 1520, dur: 0.3, vol: v * 0.7, delay: d }); break;
    }
  }
  impactBase(id: BaseId, i: number, d = 0) {
    const v = 0.25 * Math.min(i, 1.8);
    this.noise({ dur: 0.25 + 0.1 * i, vol: v * 1.5, f0: 900, f1: 120, type: "lowpass", delay: d });
    switch (id) {
      case "fire": this.tone({ type: "sawtooth", f0: 200, f1: 50, dur: 0.35, vol: v, delay: d, lp: 700 }); break;
      case "water": this.noise({ dur: 0.35, vol: v, f0: 2500, type: "highpass", delay: d }); break;
      case "earth": this.tone({ type: "square", f0: 90, f1: 35, dur: 0.35, vol: v * 1.2, delay: d, lp: 300 }); break;
      case "wind": this.noise({ dur: 0.5, vol: v, f0: 1800, f1: 300, q: 2, delay: d }); break;
      case "lightning": this.noise({ dur: 0.2, vol: v * 1.5, f0: 4000, type: "highpass", delay: d }); this.tone({ type: "sawtooth", f0: 1200, f1: 80, dur: 0.2, vol: v, delay: d }); break;
      case "ice": [2200, 3000, 3600].forEach((f, k) => this.tone({ f0: f, f1: f * 0.6, dur: 0.2, vol: v * 0.5, delay: d + k * 0.03 })); break;
      case "nature": this.noise({ dur: 0.3, vol: v, f0: 1200, q: 2, delay: d }); break;
      case "metal": this.tone({ f0: 1400, f1: 1200, dur: 0.5, vol: v * 0.8, delay: d }); this.tone({ type: "square", f0: 700, dur: 0.06, vol: v, delay: d }); break;
      case "light": this.tone({ f0: 1760, f1: 880, dur: 0.5, vol: v, delay: d }); break;
      case "shadow": this.tone({ f0: 70, f1: 30, dur: 0.6, vol: v * 1.3, delay: d, lp: 200 }); break;
      case "sound": this.tone({ f0: 400, f1: 80, dur: 0.4, vol: v * 1.2, delay: d }); break;
      case "poison": this.noise({ dur: 0.3, vol: v, f0: 600, q: 4, delay: d }); break;
      case "crystal": [1800, 2400, 3200, 4000].forEach((f, k) => this.tone({ f0: f, dur: 0.3, vol: v * 0.4, delay: d + k * 0.02 })); break;
      case "gravity": this.tone({ f0: 40, f1: 160, dur: 0.15, vol: v * 1.2, delay: d }); this.tone({ f0: 160, f1: 30, dur: 0.5, vol: v, delay: d + 0.15 }); break;
      case "time": this.tone({ f0: 1200, f1: 200, dur: 0.5, vol: v * 0.7, delay: d }); break;
      case "arcane": this.tone({ f0: 1200, f1: 400, dur: 0.4, vol: v * 0.8, delay: d }); this.tone({ type: "triangle", f0: 600, f1: 200, dur: 0.4, vol: v * 0.8, delay: d }); break;
    }
  }

  cast(a: BaseId, b?: BaseId, intensity = 1) {
    if (!this.ctx || !this.throttle(`c${a}${b ?? ""}`, 50)) return;
    this.castBase(a, intensity);
    if (b && b !== a) this.castBase(b, intensity * 0.9, 0.08);
  }
  impact(a: BaseId, b?: BaseId, intensity = 1) {
    if (!this.ctx || !this.throttle(`i${a}${b ?? ""}`, 60)) return;
    this.impactBase(a, intensity);
    if (b && b !== a) this.impactBase(b, intensity * 0.8, 0.05);
    if (intensity > 1.2) this.boom(intensity - 0.5);
  }
  fusion(a: BaseId, b: BaseId) {
    if (!this.ctx) return;
    this.castBase(a, 1.4, 0); this.castBase(b, 1.4, 0.02);
    this.tone({ type: "sawtooth", f0: 120, f1: 900, dur: 0.6, vol: 0.18, lp: 2000 });
    this.tone({ f0: 300, f1: 1800, dur: 0.6, vol: 0.14, delay: 0.05 });
    this.boom(1.1, 0.58);
  }
  ultimate() { if (!this.ctx) return; this.tone({ type: "sawtooth", f0: 60, f1: 400, dur: 0.7, vol: 0.25, lp: 1500 }); this.noise({ dur: 0.7, vol: 0.3, f0: 200, f1: 3000, q: 1 }); this.boom(1.6, 0.7); }
  hurt(heavy = false) { if (!this.ctx || !this.throttle("hurt", 90)) return; this.tone({ type: "sawtooth", f0: heavy ? 220 : 300, f1: 80, dur: 0.18, vol: 0.2, lp: 1200 }); this.noise({ dur: 0.1, vol: 0.2, f0: 1500 }); }
  enemyAttack() { if (!this.ctx || !this.throttle("ea", 80)) return; this.noise({ dur: 0.18, vol: 0.2, f0: 500, f1: 1500 }); }
  dodge() { if (!this.ctx || !this.throttle("dodge", 100)) return; this.noise({ dur: 0.25, vol: 0.2, f0: 800, f1: 3000, q: 1.5 }); }
  charge(p: number) { if (!this.ctx || !this.throttle("charge", 120)) return; this.tone({ f0: 180 + p * 500, f1: 220 + p * 700, dur: 0.14, vol: 0.08 + p * 0.07 }); }
  status(kind: string) {
    if (!this.ctx || !this.throttle("st" + kind, 200)) return;
    if (kind === "freeze") [2400, 3200].forEach((f, k) => this.tone({ f0: f, dur: 0.2, vol: 0.12, delay: k * 0.04 }));
    else if (kind === "paralyze") this.noise({ dur: 0.15, vol: 0.2, f0: 4000, type: "highpass" });
    else if (kind === "burn") this.noise({ dur: 0.2, vol: 0.15, f0: 1500, f1: 600 });
    else this.tone({ f0: 300, f1: 200, dur: 0.12, vol: 0.1 });
  }
  discovery() { if (!this.ctx) return; [523, 659, 784, 1047, 1319].forEach((f, k) => { this.tone({ f0: f, dur: 0.6, vol: 0.18, delay: k * 0.11 }); this.tone({ type: "triangle", f0: f * 2, dur: 0.5, vol: 0.06, delay: k * 0.11 }); }); this.boom(0.8, 0.1); }
  levelUp() { if (!this.ctx) return; [440, 554, 659, 880].forEach((f, k) => this.tone({ f0: f, dur: 0.35, vol: 0.15, delay: k * 0.08 })); }
  win() { if (!this.ctx) return; [523, 659, 784, 1047].forEach((f, k) => this.tone({ f0: f, dur: 0.5, vol: 0.18, delay: k * 0.13 })); }
  lose() { if (!this.ctx) return; [392, 330, 262, 196].forEach((f, k) => this.tone({ type: "triangle", f0: f, dur: 0.6, vol: 0.18, delay: k * 0.18 })); }
  ui(kind: "click" | "hover" | "ok" | "back" = "click") {
    if (!this.ctx) this.init();
    if (!this.ctx || !this.throttle("ui" + kind, 40)) return;
    if (kind === "hover") this.tone({ f0: 900, dur: 0.04, vol: 0.04 });
    else if (kind === "click") this.tone({ type: "triangle", f0: 620, f1: 880, dur: 0.08, vol: 0.12 });
    else if (kind === "ok") { this.tone({ f0: 660, dur: 0.1, vol: 0.12 }); this.tone({ f0: 990, dur: 0.18, vol: 0.12, delay: 0.08 }); }
    else this.tone({ f0: 500, f1: 300, dur: 0.12, vol: 0.1 });
  }
  roundStart() { if (!this.ctx) return; this.tone({ type: "square", f0: 440, dur: 0.15, vol: 0.12 }); this.tone({ type: "square", f0: 880, dur: 0.3, vol: 0.14, delay: 0.7 }); }

  stopAmbience() {
    this.ambNodes.forEach((n) => { try { (n as any).stop?.(); n.disconnect(); } catch { /* */ } });
    this.ambNodes = [];
  }
  ambience(base: number, noiseHz: number) {
    if (!this.ctx) return;
    this.stopAmbience();
    const c = this.ctx;
    const mk = (f: number, type: OscillatorType, vol: number) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f;
      const g = c.createGain(); g.gain.value = vol;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.1 + Math.random() * 0.2;
      const lg = c.createGain(); lg.gain.value = vol * 0.5; lfo.connect(lg); lg.connect(g.gain);
      o.connect(lp); lp.connect(g); g.connect(this.amb); o.start(); lfo.start();
      this.ambNodes.push(o, lfo, g, lp, lg);
    };
    mk(base, "sine", 0.18); mk(base * 1.5, "triangle", 0.1); mk(base * 2.01, "sine", 0.06);
    const n = c.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = noiseHz; f.Q.value = 0.6;
    const g = c.createGain(); g.gain.value = 0.12;
    n.connect(f); f.connect(g); g.connect(this.amb); n.start();
    this.ambNodes.push(n, f, g);
  }
}

export const audio = new AudioManager();
