/* Fully synthesised audio: no external assets. */
import { settings } from "../state/settings";
import type { DamageType } from "../data/elements";

export interface MusicTheme { root: number; scale: number[]; bpm: number }

class AudioSys {
  ctx: AudioContext | null = null;
  private master!: GainNode; private musicBus!: GainNode; private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private amb: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private theme: MusicTheme = { root: 57, scale: [0, 2, 4, 7, 9], bpm: 78 };
  private intensity = 0;
  private step = 0;
  private nextNote = 0;
  private timer = 0;
  private last: Record<string, number> = {};

  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const filter = c.createBiquadFilter(); const gain = c.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfxBus); src.start();
    this.amb = { src, gain, filter };
    this.applyVolume();
    this.nextNote = c.currentTime;
    this.timer = window.setInterval(() => this.schedule(), 80);
  }
  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = settings.master; this.musicBus.gain.value = settings.music * 0.5; this.sfxBus.gain.value = settings.sfx;
  }
  setTheme(t: MusicTheme, intensity: number) { this.theme = t; this.intensity = intensity; }
  ambience(kind: string) {
    if (!this.ctx || !this.amb) return;
    const table: Record<string, [BiquadFilterType, number, number]> = {
      clear: ["bandpass", 500, 0.015], rain: ["highpass", 1800, 0.09], storm: ["highpass", 900, 0.14], snow: ["lowpass", 500, 0.04], fog: ["lowpass", 300, 0.04],
      wind: ["bandpass", 420, 0.14], blizzard: ["bandpass", 700, 0.22], ash: ["lowpass", 200, 0.14], underwater: ["lowpass", 180, 0.25], none: ["lowpass", 100, 0],
    };
    const [type, f, g] = table[kind] || table.clear;
    this.amb.filter.type = type;
    this.amb.filter.frequency.setTargetAtTime(f, this.ctx.currentTime, 1);
    this.amb.gain.gain.setTargetAtTime(g, this.ctx.currentTime, 1);
  }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, bus: GainNode, at = 0, slide = 0, attack = 0.005) {
    const c = this.ctx!; const t = at || c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  private burst(dur: number, freq: number, vol: number, type: BiquadFilterType = "bandpass", slide = 1, at = 0, bus?: GainNode) {
    const c = this.ctx!; const t = at || c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(bus || this.sfxBus); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
  private schedule() {
    const c = this.ctx; if (!c || c.state !== "running") return;
    const bpm = this.theme.bpm * (this.intensity === 2 ? 1.55 : this.intensity === 1 ? 1.3 : 1);
    const spb = 60 / bpm / 2;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime;
    while (this.nextNote < c.currentTime + 0.25) {
      const t = this.nextNote, s = this.step, { root, scale } = this.theme;
      const note = (deg: number) => this.midi(root + scale[((deg % scale.length) + scale.length) % scale.length] + 12 * Math.floor(deg / scale.length));
      const prog = [0, 3, 1, 2][Math.floor(s / 16) % 4];
      if (s % 16 === 0) for (const d of [0, 2, 4]) this.tone(note(prog + d) / 2, spb * 15, "triangle", 0.09, this.musicBus, t, 0, 1.2);
      const pattern = [0, -1, 2, -1, 4, 2, -1, 3, 5, -1, 4, -1, 2, -1, 1, -1];
      const p = pattern[(s + Math.floor(s / 32) * 3) % 16];
      if (p >= 0 && (this.intensity > 0 || s % 64 < 48)) this.tone(note(prog + p + scale.length), spb * 2.4, "sine", 0.1, this.musicBus, t);
      if (this.intensity > 0) {
        if (s % 2 === 0) this.tone(note(prog) / 4, spb * 1.4, "sawtooth", 0.11, this.musicBus, t);
        if (s % 4 === 0) this.tone(120, 0.16, "sine", 0.45, this.musicBus, t, 0.3);
        if (s % 4 === 2) this.burst(0.09, 2500, 0.16, "highpass", 1, t, this.musicBus);
      }
      if (this.intensity === 2) {
        this.burst(0.03, 7000, 0.06, "highpass", 1, t, this.musicBus);
        if (s % 8 === 6) this.tone(note(prog + 4), spb * 1.8, "square", 0.05, this.musicBus, t);
      }
      this.nextNote += spb; this.step++;
    }
  }
  private throttle(k: string, ms: number) {
    const n = performance.now(); if (n - (this.last[k] || 0) < ms) return false; this.last[k] = n; return true;
  }
  sfx(name: string, vol = 1) {
    if (!this.ctx || this.ctx.state !== "running" || !this.throttle(name, 45)) return;
    const s = this.sfxBus, r = 0.92 + Math.random() * 0.16;
    switch (name) {
      case "sword": this.burst(0.16, 2600 * r, 0.3 * vol, "bandpass", 0.4); break;
      case "daggers": this.burst(0.09, 4200 * r, 0.25 * vol, "bandpass", 0.5); break;
      case "greatsword": this.burst(0.34, 900 * r, 0.55 * vol, "bandpass", 0.35); this.tone(90, 0.25, "sine", 0.2, s, 0, 0.5); break;
      case "spear": this.burst(0.12, 1800 * r, 0.3 * vol, "bandpass", 2); break;
      case "bow": this.tone(320 * r, 0.14, "triangle", 0.25 * vol, s, 0, 0.4); this.burst(0.1, 3000, 0.12, "highpass"); break;
      case "pistols": this.burst(0.09, 1400 * r, 0.45 * vol, "lowpass", 0.3); this.tone(180, 0.07, "square", 0.12, s, 0, 0.3); break;
      case "staff": this.tone(600 * r, 0.22, "sine", 0.2 * vol, s, 0, 1.8); break;
      case "hit": this.burst(0.1, 1100 * r, 0.4 * vol, "lowpass", 0.3); this.tone(150 * r, 0.09, "square", 0.1, s, 0, 0.4); break;
      case "crit": this.burst(0.16, 2400, 0.5 * vol, "bandpass", 0.3); this.tone(900, 0.2, "triangle", 0.18, s, 0, 0.5); break;
      case "parry": this.tone(1500, 0.35, "triangle", 0.3, s); this.tone(2250, 0.3, "sine", 0.2, s); break;
      case "block": this.tone(300, 0.12, "square", 0.15, s, 0, 0.6); break;
      case "hurt": this.tone(220, 0.22, "sawtooth", 0.18, s, 0, 0.5); break;
      case "die": this.tone(200 * r, 0.6, "sawtooth", 0.15 * vol, s, 0, 0.25); break;
      case "growl": this.tone(90 * r, 0.45, "sawtooth", 0.14 * vol, s, 0, 1.3, 0.1); this.burst(0.4, 300, 0.12 * vol, "lowpass"); break;
      case "chirp": this.tone(1200 * r, 0.1, "sine", 0.08 * vol, s, 0, 1.5); break;
      case "roar": this.tone(70, 1.5, "sawtooth", 0.35, s, 0, 0.6, 0.15); this.burst(1.4, 600, 0.45, "lowpass", 0.4); break;
      case "jump": this.burst(0.1, 600, 0.12, "bandpass", 2); break;
      case "dodge": this.burst(0.2, 800, 0.2, "bandpass", 2.5); break;
      case "step": this.burst(0.05, 320 * r, 0.11 * vol, "lowpass"); break;
      case "splash": this.burst(0.35, 1200, 0.25 * vol, "bandpass", 0.4); break;
      case "pickup": this.tone(880, 0.1, "sine", 0.15, s); this.tone(1320, 0.16, "sine", 0.15, s, this.ctx.currentTime + 0.07); break;
      case "ui": this.tone(660, 0.07, "triangle", 0.1, s, 0, 1.3); break;
      case "error": this.tone(180, 0.15, "square", 0.08, s); break;
      case "level": [0, 4, 7, 12, 16].forEach((n, i) => this.tone(this.midi(69 + n), 0.5, "triangle", 0.18, s, this.ctx!.currentTime + i * 0.09)); break;
      case "quest": [0, 7, 12].forEach((n, i) => this.tone(this.midi(64 + n), 0.6, "sine", 0.16, s, this.ctx!.currentTime + i * 0.14)); break;
      case "thunder": this.burst(1.6, 500, 0.6 * vol, "lowpass", 0.15); break;
      case "boom": this.burst(0.7, 700, 0.6 * vol, "lowpass", 0.12); this.tone(70, 0.5, "sine", 0.45 * vol, s, 0, 0.4); break;
    }
  }
  element(el: DamageType, vol = 1) {
    if (!this.ctx || this.ctx.state !== "running" || !this.throttle("el" + el, 70)) return;
    const s = this.sfxBus, now = this.ctx.currentTime;
    switch (el) {
      case "fire": this.burst(0.45, 700, 0.4 * vol, "lowpass", 2.5); this.tone(110, 0.3, "sawtooth", 0.1 * vol, s, 0, 0.5); break;
      case "water": this.burst(0.4, 900, 0.3 * vol, "bandpass", 2.2); this.tone(420, 0.25, "sine", 0.15 * vol, s, 0, 2); break;
      case "earth": this.burst(0.5, 260, 0.6 * vol, "lowpass", 0.4); this.tone(55, 0.4, "square", 0.2 * vol, s, 0, 0.6); break;
      case "ice": [1800, 2400, 3100].forEach((f, i) => this.tone(f, 0.22, "sine", 0.08 * vol, s, now + i * 0.03, 0.8)); break;
      case "lightning": this.burst(0.25, 5000, 0.4 * vol, "highpass"); this.tone(1400, 0.18, "sawtooth", 0.1 * vol, s, 0, 0.15); break;
      case "wind": this.burst(0.5, 500, 0.35 * vol, "bandpass", 4); break;
      case "shadow": this.tone(240, 0.5, "sawtooth", 0.12 * vol, s, 0, 0.25); this.tone(246, 0.5, "sawtooth", 0.1 * vol, s, 0, 0.25); break;
      case "light": [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, "sine", 0.1 * vol, s, now + i * 0.025)); break;
      default: this.sfx("hit", vol);
    }
  }
  dispose() { clearInterval(this.timer); void this.ctx?.close(); this.ctx = null; this.amb = null; }
}
export const audio = new AudioSys();
