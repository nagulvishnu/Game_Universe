// Fully procedural Web Audio sound design: SFX, ambience, weather, adaptive music
import * as THREE from 'three';

export type MusicMode = 'off' | 'explore' | 'combat' | 'boss';

export class AudioSys {
  ctx: AudioContext | null = null;
  master!: GainNode; sfxBus!: GainNode; musicBus!: GainNode; ambBus!: GainNode;
  noise!: AudioBuffer;
  listener = new THREE.Vector3();
  vols = { master: 0.7, sfx: 1, music: 0.45 };
  mode: MusicMode = 'off';
  private step = 0;
  private timer = 0;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private lastPlay: Record<string, number> = {};
  private ugMute = 1;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new C();
    } catch { return; }
    const c = this.ctx!;
    this.master = c.createGain(); this.master.connect(c.destination);
    const comp = c.createDynamicsCompressor(); comp.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.connect(comp);
    this.musicBus = c.createGain(); this.musicBus.connect(comp);
    this.ambBus = c.createGain(); this.ambBus.connect(comp);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    // ambience: city hum + wind + rain
    const loop = (f: number, type: BiquadFilterType, q = 0.7) => {
      const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.ambBus); s.start();
      return g;
    };
    const hum = loop(160, 'lowpass'); hum.gain.value = 0.05;
    this.windGain = loop(600, 'bandpass', 0.4);
    this.rainGain = loop(3500, 'bandpass', 0.5);
    this.timer = window.setInterval(() => this.musicTick(), 230);
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.vols.master;
    this.sfxBus.gain.value = this.vols.sfx;
    this.musicBus.gain.value = this.vols.music * 0.5;
    this.ambBus.gain.value = 1 * this.ugMute;
  }
  setVolumes(m: number, s: number, mu: number) { this.vols = { master: m, sfx: s, music: mu }; this.applyVolumes(); }
  setRain(v: number, wind = 0.2) {
    if (!this.ctx) return;
    this.rainGain!.gain.value = v * 0.16; this.windGain!.gain.value = 0.015 + wind * 0.05;
  }
  setUnderground(u: boolean) { this.ugMute = u ? 0.2 : 1; this.applyVolumes(); }

  // ---- primitives ----
  tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0, bus?: GainNode) {
    const c = this.ctx!; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  nz(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, delay = 0, q = 0.8) {
    const c = this.ctx!; const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(Math.max(30, f0), t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  play(name: string, pos?: THREE.Vector3 | null, vol = 1, pitch = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (pos) {
      const d = pos.distanceTo(this.listener);
      vol *= 1 / (1 + d * 0.035);
      if (vol < 0.03) return;
    }
    const now = performance.now();
    if (now - (this.lastPlay[name] || 0) < 35) return; // voice throttling
    this.lastPlay[name] = now;
    const v = vol, p = pitch;
    switch (name) {
      case 'thwip': this.nz(0.13, 0.4 * v, 'bandpass', 4200, 900, 0, 2.2); this.tone('triangle', 1800 * p, 480, 0.11, 0.16 * v); break;
      case 'repulsor': this.tone('sawtooth', 1100 * p, 220, 0.14, 0.2 * v); this.tone('square', 2000 * p, 500, 0.07, 0.06 * v); break;
      case 'beam': this.tone('sawtooth', 160, 80, 0.5, 0.22 * v); this.nz(0.5, 0.18 * v, 'highpass', 2500, 1800); this.tone('sine', 60, 50, 0.5, 0.3 * v); break;
      case 'missile': this.nz(0.6, 0.3 * v, 'bandpass', 500, 2500, 0, 1.2); this.tone('sawtooth', 200, 600, 0.4, 0.1 * v); break;
      case 'explosion': this.nz(1.3, 0.9 * v, 'lowpass', 1500 * p, 50, 0, 0.5); this.tone('sine', 100, 28, 0.9, 0.7 * v); this.nz(0.3, 0.4 * v, 'highpass', 3000, 800); break;
      case 'punch': this.nz(0.14, 0.45 * v, 'lowpass', 1000, 200); this.tone('sine', 140 * p, 50, 0.15, 0.5 * v); break;
      case 'smash': this.nz(0.6, 0.8 * v, 'lowpass', 900, 70); this.tone('sine', 80, 22, 0.7, 0.8 * v); this.nz(0.2, 0.3 * v, 'highpass', 2000, 1000); break;
      case 'shield_throw': this.tone('triangle', 600, 1500, 0.2, 0.25 * v); this.tone('sine', 2400, 2000, 0.3, 0.1 * v); this.nz(0.25, 0.15 * v, 'bandpass', 800, 2500); break;
      case 'shield_hit': this.tone('square', 1500, 1100, 0.08, 0.2 * v); this.tone('sine', 3200 * p, 2800, 0.6, 0.18 * v); this.tone('sine', 1900 * p, 1800, 0.7, 0.1 * v); this.nz(0.1, 0.3 * v, 'highpass', 4000, 2000); break;
      case 'shield_catch': this.tone('sine', 900, 600, 0.18, 0.3 * v); this.nz(0.1, 0.4 * v, 'lowpass', 1200, 300); this.tone('sine', 3000, 2900, 0.5, 0.1 * v); break;
      case 'lightning': this.nz(0.35, 0.7 * v, 'highpass', 5000, 800); this.tone('sawtooth', 2400, 70, 0.35, 0.25 * v); this.tone('square', 90, 60, 0.4, 0.3 * v); break;
      case 'thunder': this.nz(2.2, 0.9 * v, 'lowpass', 500, 35, 0, 0.4); this.tone('sine', 60, 25, 1.6, 0.6 * v); break;
      case 'hammer': this.nz(0.35, 0.7 * v, 'lowpass', 900, 80); this.tone('sine', 90, 30, 0.45, 0.7 * v); this.tone('square', 480 * p, 320, 0.12, 0.12 * v); break;
      case 'bow': this.tone('triangle', 750 * p, 150, 0.14, 0.3 * v); this.nz(0.1, 0.2 * v, 'bandpass', 2200, 1200); break;
      case 'draw': this.nz(0.3, 0.06 * v, 'bandpass', 300, 600); break;
      case 'arrowhit': this.nz(0.07, 0.35 * v, 'highpass', 2500, 1200); this.tone('sine', 220, 90, 0.1, 0.3 * v); break;
      case 'electric': for (let i = 0; i < 7; i++) this.tone('square', 90 + Math.random() * 500, 60 + Math.random() * 100, 0.05, 0.12 * v, i * 0.04); this.nz(0.3, 0.2 * v, 'highpass', 4000, 3000); break;
      case 'pistol': this.nz(0.07, 0.4 * v, 'bandpass', 1800, 900); this.tone('square', 450, 90, 0.07, 0.15 * v); break;
      case 'enemyshot': this.nz(0.09, 0.28 * v, 'bandpass', 1000, 500); this.tone('sawtooth', 260, 90, 0.08, 0.1 * v); break;
      case 'laser': this.tone('sawtooth', 1500, 280, 0.16, 0.15 * v); this.tone('sine', 600, 200, 0.2, 0.1 * v); break;
      case 'step': this.nz(0.07, 0.12 * v, 'lowpass', 400 * p, 150); break;
      case 'hulkstep': this.nz(0.28, 0.5 * v, 'lowpass', 220, 60); this.tone('sine', 55, 28, 0.3, 0.45 * v); break;
      case 'glass': for (let i = 0; i < 5; i++) this.nz(0.1, 0.22 * v, 'highpass', 4500 + Math.random() * 3000, 3000, i * 0.03 * Math.random() * 3); break;
      case 'switch': [392, 523, 659, 880].forEach((f, i) => this.tone('triangle', f, f * 1.02, 0.14, 0.18 * v, i * 0.045)); this.nz(0.25, 0.12 * v, 'bandpass', 500, 3000); break;
      case 'mission': [523, 659, 784, 1047].forEach((f, i) => { this.tone('triangle', f, f, 0.6, 0.22 * v, i * 0.12); this.tone('sine', f / 2, f / 2, 0.7, 0.2 * v, i * 0.12); }); break;
      case 'ui': this.tone('sine', 820, 1050, 0.06, 0.12 * v); break;
      case 'hurt': this.tone('sawtooth', 220, 70, 0.2, 0.25 * v); this.nz(0.12, 0.3 * v, 'lowpass', 800, 200); break;
      case 'hit': this.nz(0.06, 0.25 * v, 'lowpass', 1500, 300); this.tone('sine', 200, 90, 0.08, 0.2 * v); break;
      case 'takedown': this.nz(0.2, 0.3 * v, 'lowpass', 600, 120); this.tone('sine', 110, 50, 0.2, 0.3 * v); break;
      case 'pickup': this.tone('sine', 880, 1800, 0.18, 0.2 * v); this.tone('triangle', 1320, 2400, 0.2, 0.1 * v, 0.06); break;
      case 'ult': this.tone('sawtooth', 70, 900, 1.0, 0.25 * v); this.nz(1, 0.3 * v, 'bandpass', 200, 4000, 0, 1.5); this.tone('sine', 50, 40, 1.2, 0.5 * v); break;
      case 'whoosh': this.nz(0.35, 0.22 * v, 'bandpass', 300, 1800, 0, 0.9); break;
      case 'scan': this.tone('sine', 300, 1600, 0.8, 0.18 * v); this.tone('triangle', 600, 3000, 0.8, 0.07 * v); break;
      case 'shield': this.tone('sine', 300, 700, 0.4, 0.25 * v); this.tone('triangle', 900, 1400, 0.4, 0.1 * v); break;
      case 'alert': this.tone('square', 900, 900, 0.08, 0.1 * v); this.tone('square', 1200, 1200, 0.1, 0.1 * v, 0.1); break;
      case 'robot': this.tone('square', 90, 60, 0.3, 0.2 * v); this.nz(0.25, 0.2 * v, 'bandpass', 700, 300); break;
      case 'boss': this.tone('sawtooth', 55, 40, 2.0, 0.5 * v); this.tone('sawtooth', 82, 55, 2.0, 0.3 * v); this.nz(2, 0.3 * v, 'lowpass', 300, 60); break;
      case 'siren': this.tone('sine', 700, 1000, 0.8, 0.05 * v); this.tone('sine', 1000, 700, 0.8, 0.05 * v, 0.8); break;
      case 'horn': this.tone('square', 330, 330, 0.35, 0.05 * v); this.tone('square', 415, 415, 0.35, 0.04 * v); break;
    }
  }

  setMode(m: MusicMode) { this.mode = m; }
  private musicTick() {
    if (!this.ctx || this.ctx.state !== 'running' || this.mode === 'off' || this.vols.music <= 0.01) return;
    const s = this.step++;
    const root = [55, 55, 49, 52][Math.floor(s / 16) % 4];
    const scale = [0, 3, 5, 7, 10, 12, 15, 17];
    const f = (n: number, oct = 1) => root * Math.pow(2, n / 12) * oct;
    const mb = this.musicBus;
    if (this.mode === 'explore') {
      if (s % 16 === 0) { this.tone('sine', f(0, 2), f(0, 2), 3.2, 0.18, 0, mb); this.tone('triangle', f(7, 2), f(7, 2), 3.2, 0.1, 0, mb); this.tone('sine', f(12, 2), f(12, 2), 3.2, 0.08, 0, mb); }
      if (s % 4 === 2 && Math.random() < 0.55) { const n = scale[Math.floor(Math.random() * scale.length)]; this.tone('triangle', f(n, 4), f(n, 4), 0.9, 0.07, 0, mb); }
    } else {
      const fast = this.mode === 'boss';
      if (s % 2 === 0) this.tone('sawtooth', f(s % 8 === 6 ? 7 : 0, 1), f(0, 1) * 0.98, 0.2, 0.14, 0, mb);
      if (s % 4 === 0) { this.tone('sine', 120, 40, 0.22, 0.4, 0, mb); }
      if (s % 8 === 4) this.nz(0.15, 0.1, 'highpass', 5000, 3000);
      if (s % 2 === 1 || fast) { const n = scale[(s * 3) % scale.length]; this.tone('square', f(n, 4), f(n, 4), 0.15, 0.04, 0, mb); }
      if (s % 16 === 0) this.tone('sawtooth', f(0, 2), f(0, 2), 3, 0.08, 0, mb);
    }
  }
  dispose() { if (this.timer) clearInterval(this.timer); this.ctx?.close(); this.ctx = null; }
}
