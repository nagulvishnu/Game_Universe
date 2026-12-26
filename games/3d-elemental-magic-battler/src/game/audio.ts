/* Fully procedural WebAudio: every element has its own "voice"; fusions layer both. */
import type { Style } from './types';

interface Voice { wave: OscillatorType; f: number; slide: number; noise: number; nf: number; filter: BiquadFilterType; dur: number }

const V: Record<Style, Voice> = {
  fire: { wave: 'sawtooth', f: 140, slide: 0.5, noise: 1, nf: 900, filter: 'lowpass', dur: 0.35 },
  water: { wave: 'sine', f: 420, slide: 0.35, noise: 0.5, nf: 1400, filter: 'bandpass', dur: 0.3 },
  earth: { wave: 'triangle', f: 80, slide: 0.5, noise: 0.9, nf: 320, filter: 'lowpass', dur: 0.35 },
  wind: { wave: 'sine', f: 620, slide: 1.6, noise: 1, nf: 2200, filter: 'bandpass', dur: 0.32 },
  lightning: { wave: 'square', f: 900, slide: 0.12, noise: 0.9, nf: 4200, filter: 'highpass', dur: 0.2 },
  ice: { wave: 'triangle', f: 1500, slide: 1.3, noise: 0.35, nf: 6000, filter: 'highpass', dur: 0.28 },
  nature: { wave: 'triangle', f: 260, slide: 1.8, noise: 0.5, nf: 1800, filter: 'bandpass', dur: 0.25 },
  metal: { wave: 'square', f: 1100, slide: 0.95, noise: 0.25, nf: 5000, filter: 'bandpass', dur: 0.3 },
  light: { wave: 'sine', f: 880, slide: 2, noise: 0.15, nf: 7000, filter: 'highpass', dur: 0.4 },
  shadow: { wave: 'sawtooth', f: 90, slide: 1.8, noise: 0.5, nf: 500, filter: 'lowpass', dur: 0.45 },
  sound: { wave: 'sine', f: 330, slide: 3, noise: 0.1, nf: 2000, filter: 'bandpass', dur: 0.3 },
  poison: { wave: 'sawtooth', f: 200, slide: 0.6, noise: 0.7, nf: 1100, filter: 'bandpass', dur: 0.3 },
  crystal: { wave: 'sine', f: 1760, slide: 1.02, noise: 0.15, nf: 8000, filter: 'highpass', dur: 0.45 },
  gravity: { wave: 'sine', f: 160, slide: 0.25, noise: 0.3, nf: 250, filter: 'lowpass', dur: 0.55 },
  time: { wave: 'triangle', f: 700, slide: 0.5, noise: 0.15, nf: 3000, filter: 'bandpass', dur: 0.4 },
  arcane: { wave: 'sine', f: 520, slide: 2.4, noise: 0.25, nf: 2600, filter: 'bandpass', dur: 0.36 },
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private amb!: GainNode;
  private noiseBuf!: AudioBuffer;
  private ambNodes: AudioScheduledSourceNode[] = [];
  private last: Record<string, number> = {};
  volume = 0.7;
  private quiet = false;
  ambience = 0.5;

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const C = window.AudioContext;
      if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.connect(this.master);
      this.amb = this.ctx.createGain();
      this.amb.connect(this.master);
      this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setVolume(this.volume, this.ambience);
      this.duck(this.quiet);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(v: number, a: number) {
    this.volume = v; this.ambience = a;
    if (this.ctx) { this.master.gain.value = v; this.amb.gain.value = a * 0.6; }
  }

  /** soften combat effects, e.g. for the duel behind the menus */
  duck(on: boolean) {
    this.quiet = on;
    if (this.ctx) this.sfx.gain.value = on ? 0.2 : 1;
  }

  private throttle(k: string, ms: number) {
    const now = Date.now();
    if (now - (this.last[k] ?? 0) < ms) return true;
    this.last[k] = now;
    return false;
  }

  private tone(wave: OscillatorType, f: number, f2: number, dur: number, gain: number, delay = 0) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfx);
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noise(type: BiquadFilterType, f: number, f2: number, dur: number, gain: number, delay = 0) {
    const c = this.ctx!;
    const t = c.currentTime + delay;
    const s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf;
    flt.type = type;
    flt.frequency.setValueAtTime(f, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(this.sfx);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  cast(style: Style, charge = 0, delay = 0) {
    if (!this.ctx || this.throttle('c' + style, 60)) return;
    const v = V[style], k = 1 + charge * 0.6;
    this.tone(v.wave, v.f, v.f * v.slide, v.dur * k, 0.09 * k, delay);
    this.noise(v.filter, v.nf, v.nf * v.slide, v.dur * k, 0.1 * v.noise * k, delay);
    if (style === 'crystal' || style === 'light' || style === 'metal') this.tone('sine', v.f * 1.5, v.f * 1.5, v.dur, 0.04, delay + 0.03);
  }

  impact(style: Style, size = 1) {
    if (!this.ctx || this.throttle('i' + style, 70)) return;
    const v = V[style], s = Math.min(2, size);
    this.noise('lowpass', 1200 + v.nf * 0.2, 80, 0.25 + 0.2 * s, 0.16 * s);
    this.tone('sine', 110 + v.f * 0.08, 35, 0.22 + 0.15 * s, 0.2 * s);
    this.tone(v.wave, v.f * 0.75, v.f * v.slide * 0.5, v.dur, 0.05);
    this.noise(v.filter, v.nf, v.nf * 0.5, v.dur, 0.08 * v.noise);
  }

  /** Two voices rise toward each other, then collide. */
  fusion(a: Style, b: Style) {
    if (!this.ctx) return;
    const A = V[a], B = V[b];
    this.tone(A.wave, A.f * 0.5, 600, 0.45, 0.09);
    this.tone(B.wave, B.f * 1.6, 600, 0.45, 0.09);
    this.noise(A.filter, A.nf * 0.4, A.nf, 0.45, 0.08);
    this.tone('sine', 90, 30, 0.6, 0.35, 0.45);
    this.noise('lowpass', 3000, 100, 0.6, 0.25, 0.45);
    this.tone(B.wave, B.f, B.f * B.slide, 0.5, 0.08, 0.47);
  }

  ultimate(style: Style) {
    if (!this.ctx) return;
    const v = V[style];
    for (let i = 0; i < 4; i++) this.tone(v.wave, v.f * (0.5 + i * 0.25), v.f * (1 + i * 0.3), 0.7, 0.07, i * 0.08);
    this.noise('bandpass', 200, 4000, 0.6, 0.18);
    this.tone('sine', 70, 28, 1.2, 0.35, 0.55);
    this.noise(v.filter, v.nf, v.nf * 0.3, 1, 0.14, 0.55);
  }

  explosion(size = 1) {
    if (!this.ctx || this.throttle('boom', 90)) return;
    this.noise('lowpass', 2000, 60, 0.5 * size, 0.22);
    this.tone('sine', 95, 28, 0.55 * size, 0.3);
  }

  hurt() {
    if (!this.ctx || this.throttle('hurt', 130)) return;
    this.tone('square', 220, 70, 0.16, 0.07);
  }
  enemy() {
    if (!this.ctx || this.throttle('enemy', 180)) return;
    this.tone('sawtooth', 130, 60, 0.25, 0.07);
    this.noise('bandpass', 500, 200, 0.2, 0.08);
  }
  dodge() {
    if (!this.ctx) return;
    this.noise('bandpass', 700, 2600, 0.18, 0.12);
  }
  ui(high = false) {
    this.unlock();
    if (!this.ctx) return;
    this.tone('triangle', high ? 880 : 520, high ? 1320 : 660, 0.09, 0.08);
  }
  discovery() {
    if (!this.ctx) return;
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone('triangle', f, f * 1.005, 0.7, 0.1, i * 0.09));
    this.noise('highpass', 5000, 9000, 1.1, 0.04, 0.3);
  }
  fanfare(win: boolean) {
    if (!this.ctx) return;
    (win ? [392, 523, 659, 784] : [392, 330, 262, 196]).forEach((f, i) => this.tone('sawtooth', f, f, 0.45, 0.07, i * 0.16));
  }
  beep(final = false) {
    if (!this.ctx) return;
    this.tone('square', final ? 880 : 440, final ? 880 : 440, final ? 0.35 : 0.12, 0.07);
  }

  startAmbience(root: number, wind: number) {
    this.stopAmbience();
    if (!this.ctx) return;
    const c = this.ctx;
    for (const [mult, g] of [[1, 0.06], [1.5, 0.03], [2.01, 0.018]] as const) {
      const o = c.createOscillator(), gn = c.createGain();
      o.type = 'sine'; o.frequency.value = root * mult; gn.gain.value = g;
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 0.07 * mult; lg.gain.value = g * 0.7;
      lfo.connect(lg); lg.connect(gn.gain);
      o.connect(gn); gn.connect(this.amb);
      o.start(); lfo.start();
      this.ambNodes.push(o, lfo);
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = wind; f.Q.value = 0.6; g.gain.value = 0.035;
    s.connect(f); f.connect(g); g.connect(this.amb);
    s.start();
    this.ambNodes.push(s);
  }
  stopAmbience() {
    for (const n of this.ambNodes) { try { n.stop(); n.disconnect(); } catch { /* already stopped */ } }
    this.ambNodes = [];
  }
}

export const audio = new AudioManager();
