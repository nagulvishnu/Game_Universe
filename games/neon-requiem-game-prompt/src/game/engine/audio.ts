import { SPEAKERS } from "../data/story";
import type { Settings } from "../types";

/** All audio is synthesised at runtime (original, no asset files). */
export type MusicMood = "menu" | "neon" | "industrial" | "undercity" | "skyline" | "research" | "core" | "titan" | "mother" | "seraph" | "ren" | "axiom" | "ending";

interface Theme {
  bpm: number;
  root: number;
  scale: number[];
  chords: number[];
  wave: OscillatorType;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYG = [0, 1, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const HARM = [0, 2, 3, 5, 7, 8, 11];

const THEMES: Record<MusicMood, Theme> = {
  menu: { bpm: 76, root: 45, scale: MINOR, chords: [0, 5, 2, 6], wave: "triangle" },
  neon: { bpm: 96, root: 45, scale: DORIAN, chords: [0, 3, 5, 4], wave: "square" },
  industrial: { bpm: 104, root: 40, scale: PHRYG, chords: [0, 1, 0, 6], wave: "sawtooth" },
  undercity: { bpm: 84, root: 38, scale: HARM, chords: [0, 3, 4, 0], wave: "triangle" },
  skyline: { bpm: 110, root: 48, scale: LYDIAN, chords: [0, 1, 4, 5], wave: "triangle" },
  research: { bpm: 72, root: 41, scale: PHRYG, chords: [0, 4, 1, 0], wave: "sine" },
  core: { bpm: 100, root: 43, scale: HARM, chords: [0, 5, 3, 4], wave: "sawtooth" },
  titan: { bpm: 126, root: 36, scale: PHRYG, chords: [0, 0, 1, 3], wave: "sawtooth" },
  mother: { bpm: 118, root: 39, scale: HARM, chords: [0, 1, 4, 3], wave: "square" },
  seraph: { bpm: 148, root: 50, scale: MINOR, chords: [0, 5, 6, 4], wave: "square" },
  ren: { bpm: 164, root: 45, scale: HARM, chords: [0, 5, 3, 4], wave: "sawtooth" },
  axiom: { bpm: 138, root: 37, scale: HARM, chords: [0, 3, 5, 6], wave: "sawtooth" },
  ending: { bpm: 70, root: 48, scale: LYDIAN, chords: [0, 3, 4, 0], wave: "triangle" },
};

const BOSS: MusicMood[] = ["titan", "mother", "seraph", "ren", "axiom"];
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: { music: GainNode; sfx: GainNode; ambient: GainNode };
  private noise!: AudioBuffer;
  private mood: MusicMood = "menu";
  intensity = 0;
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  private rain: GainNode | null = null;
  private hum: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private lastSfx: Record<string, number> = {};

  constructor(private settings: Settings) {}

  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(comp);
    this.buses = { music: c.createGain(), sfx: c.createGain(), ambient: c.createGain() };
    Object.values(this.buses).forEach((b) => b.connect(this.master));
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.apply(this.settings);

    // rain bed
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2600;
    f.Q.value = 0.4;
    this.rain = c.createGain();
    this.rain.gain.value = 0.06;
    src.connect(f).connect(this.rain).connect(this.buses.ambient);
    src.start();
    // city hum
    this.hum = c.createOscillator();
    this.hum.type = "sawtooth";
    this.hum.frequency.value = 55;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 160;
    this.humGain = c.createGain();
    this.humGain.gain.value = 0.08;
    this.hum.connect(lp).connect(this.humGain).connect(this.buses.ambient);
    this.hum.start();

    this.nextTime = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  apply(s: Settings) {
    this.settings = s;
    if (!this.ctx) return;
    this.buses.music.gain.value = s.music * 0.5;
    this.buses.sfx.gain.value = s.sfx;
    this.buses.ambient.gain.value = s.ambient;
  }

  setMood(m: MusicMood) {
    if (m === this.mood) return;
    this.mood = m;
    this.step = 0;
    if (this.hum) this.hum.frequency.value = hz(THEMES[m].root - 12);
  }

  setAmbient(rain: number, hum: number) {
    if (!this.ctx || !this.rain || !this.humGain) return;
    this.rain.gain.setTargetAtTime(rain, this.ctx.currentTime, 1);
    this.humGain.gain.setTargetAtTime(hum, this.ctx.currentTime, 1);
  }

  private tone(bus: GainNode, type: OscillatorType, freq: number, t: number, dur: number, vol: number, slide?: number, cutoff?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cutoff) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = cutoff;
      o.connect(f).connect(g).connect(bus);
    } else o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(bus: GainNode, t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, sweep?: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const th = THEMES[this.mood];
    const s16 = 60 / th.bpm / 4;
    if (this.nextTime < c.currentTime - 0.5) this.nextTime = c.currentTime;
    const boss = BOSS.includes(this.mood);
    const energy = boss ? 1 : this.intensity;
    while (this.nextTime < c.currentTime + 0.18) {
      const t = this.nextTime;
      const i = this.step % 16;
      const bar = Math.floor(this.step / 16);
      const degree = th.chords[bar % th.chords.length];
      const note = (d: number, oct = 0) => th.root + th.scale[((degree + d) % 7 + 7) % 7] + 12 * (oct + Math.floor((degree + d) / 7));
      const m = this.buses.music;
      if (i === 0) for (const d of [0, 2, 4]) this.tone(m, "sawtooth", hz(note(d, 1)), t, s16 * 16, 0.045, undefined, 900 + energy * 1600);
      // arpeggio / melody
      if (i % (energy > 0.5 ? 2 : 4) === 0) {
        const pat = [0, 2, 4, 7, 4, 2, 6, 4];
        const d = pat[(this.step / 2 + bar * 3) % 8 | 0];
        this.tone(m, th.wave, hz(note(d, 2)), t, s16 * 2.5, 0.035, undefined, 3200);
      }
      if (i % (energy > 0.4 ? 2 : 8) === 0) this.tone(m, "sawtooth", hz(note(0, -1)), t, s16 * 1.8, energy > 0.4 ? 0.13 : 0.08, undefined, 380);
      if (energy > 0.35) {
        if (i === 0 || i === 8 || (boss && i === 10)) this.tone(m, "sine", 130, t, 0.22, 0.45, 40);
        if (i === 4 || i === 12) this.burst(m, t, 0.14, 0.2, "highpass", 1500);
        if (i % 2 === 0) this.burst(m, t, 0.03, 0.07, "highpass", 8000);
      } else if (i === 0 && this.mood !== "menu" && this.mood !== "ending") this.tone(m, "sine", 90, t, 0.3, 0.2, 40);
      this.nextTime += s16;
      this.step++;
    }
  }

  sfx(name: string, vol = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime;
    if (t - (this.lastSfx[name] ?? -1) < 0.035) return;
    this.lastSfx[name] = t;
    const s = this.buses.sfx;
    const T = (type: OscillatorType, f: number, dur: number, v: number, slide?: number, at = 0) => this.tone(s, type, f, t + at, dur, v * vol, slide);
    const N = (dur: number, v: number, type: BiquadFilterType, f: number, sweep?: number, at = 0) => this.burst(s, t + at, dur, v * vol, type, f, sweep);
    switch (name) {
      case "swing_katana": N(0.16, 0.35, "bandpass", 3500, 900); break;
      case "swing_dual": N(0.09, 0.3, "bandpass", 5200, 2200); break;
      case "swing_heavy": N(0.32, 0.5, "lowpass", 1200, 200); T("sawtooth", 110, 0.25, 0.12, 60); break;
      case "swing_scythe": N(0.3, 0.4, "bandpass", 2000, 500); T("sine", 600, 0.3, 0.12, 180); break;
      case "pistols": T("square", 900, 0.09, 0.18, 180); N(0.05, 0.25, "highpass", 3000); break;
      case "rifle": T("sawtooth", 500, 0.22, 0.25, 60); N(0.18, 0.4, "lowpass", 2500, 300); break;
      case "charge": T("sine", 180, 0.4, 0.15, 720); break;
      case "hit": N(0.1, 0.55, "lowpass", 2400, 300); T("square", 180, 0.08, 0.16, 70); break;
      case "crit": N(0.14, 0.6, "lowpass", 4000, 300); T("square", 320, 0.14, 0.2, 80); T("triangle", 1500, 0.18, 0.15, 900); break;
      case "hurt": T("sawtooth", 220, 0.2, 0.3, 80); N(0.12, 0.3, "lowpass", 900); break;
      case "block": T("square", 700, 0.08, 0.18, 500); N(0.08, 0.25, "highpass", 2500); break;
      case "parry": T("triangle", 1800, 0.35, 0.35, 1400); T("triangle", 2700, 0.3, 0.2); break;
      case "perfect": T("sine", 660, 0.4, 0.3, 1320); T("sine", 990, 0.4, 0.2, 1980, 0.05); break;
      case "jump": N(0.12, 0.18, "bandpass", 700, 1800); break;
      case "land": N(0.1, 0.3, "lowpass", 500); break;
      case "step": N(0.05, 0.12, "lowpass", 700 + Math.random() * 400); break;
      case "dodge": N(0.2, 0.3, "bandpass", 1400, 400); break;
      case "slide": N(0.5, 0.2, "lowpass", 1100, 300); break;
      case "splash": N(0.35, 0.35, "lowpass", 1800, 200); break;
      case "grapple": T("sawtooth", 200, 0.25, 0.14, 1200); N(0.1, 0.2, "highpass", 4000); break;
      case "bolt": T("sawtooth", 1200, 0.3, 0.2, 200); break;
      case "qdash": T("sine", 200, 0.25, 0.3, 1600); N(0.2, 0.3, "bandpass", 3000, 600); break;
      case "timeslow": T("sine", 880, 0.9, 0.35, 90); break;
      case "shockwave": N(0.6, 0.7, "lowpass", 3000, 80); T("sine", 140, 0.5, 0.5, 30); break;
      case "barrier": T("triangle", 330, 0.5, 0.25, 660); T("triangle", 495, 0.5, 0.2, 990); break;
      case "gravity": T("sine", 60, 1, 0.45, 220); T("sawtooth", 90, 0.8, 0.12, 40); break;
      case "overdrive": T("sawtooth", 110, 0.8, 0.25, 880); N(0.8, 0.3, "bandpass", 500, 5000); break;
      case "nova": N(1.6, 0.9, "lowpass", 6000, 60); T("sine", 80, 1.6, 0.7, 25); T("sawtooth", 200, 1.2, 0.25, 1600); break;
      case "explosion": N(0.55, 0.7, "lowpass", 1800, 80); T("sine", 110, 0.4, 0.4, 30); break;
      case "enemyshot": T("square", 420, 0.14, 0.1, 140); break;
      case "telegraph": T("square", 520, 0.12, 0.1); T("square", 520, 0.12, 0.1, undefined, 0.16); break;
      case "alert": T("square", 660, 0.1, 0.12); T("square", 880, 0.14, 0.12, undefined, 0.1); break;
      case "enemydie": T("sawtooth", 300, 0.45, 0.2, 40); N(0.3, 0.35, "lowpass", 2000, 200); break;
      case "finisher": N(0.5, 0.7, "highpass", 1200); T("sine", 90, 0.6, 0.6, 30); T("triangle", 1200, 0.5, 0.2, 2400); break;
      case "ui": T("triangle", 880, 0.06, 0.12); break;
      case "ui_back": T("triangle", 520, 0.07, 0.12); break;
      case "ui_buy": T("triangle", 700, 0.08, 0.15); T("triangle", 1050, 0.12, 0.15, undefined, 0.08); break;
      case "ui_error": T("square", 160, 0.15, 0.12); break;
      case "pickup": T("sine", 900, 0.1, 0.18, 1500); break;
      case "chest": [523, 659, 784, 1046].forEach((f, i) => T("triangle", f, 0.3, 0.14, undefined, i * 0.07)); break;
      case "quest": [392, 523, 659].forEach((f, i) => T("triangle", f, 0.5, 0.18, undefined, i * 0.12)); break;
      case "levelup": [523, 659, 784, 1046, 1318].forEach((f, i) => T("square", f, 0.35, 0.09, undefined, i * 0.08)); break;
      case "heal": T("sine", 440, 0.5, 0.22, 880); break;
      case "engine": T("sawtooth", 70 + Math.random() * 10, 0.16, 0.08, 75); break;
      case "teleport": T("sine", 300, 0.7, 0.25, 2000); break;
      case "door": T("sawtooth", 80, 0.6, 0.18, 160); N(0.5, 0.2, "lowpass", 600); break;
    }
  }

  /** NPC speech through the browser's synthesiser, shaped per character. */
  speak(who: string, text: string) {
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    if (this.settings.dialogue <= 0) return;
    const sp = SPEAKERS[who];
    if (!sp) return;
    const u = new SpeechSynthesisUtterance(text.replace(/^\(.*?\)\s*/, ""));
    u.pitch = Math.min(2, Math.max(0, sp.pitch));
    u.rate = sp.rate;
    u.volume = this.settings.dialogue;
    u.lang = "en-US";
    speechSynthesis.speak(u);
    // syllable blips so voices exist even where no system voice is installed
    if (this.ctx?.state === "running") {
      for (let i = 0; i < 3; i++) this.tone(this.buses.sfx, "triangle", 260 * sp.pitch + Math.random() * 60, this.ctx.currentTime + i * 0.07, 0.05, 0.05 * this.settings.dialogue);
    }
  }
  hush() {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  dispose() {
    this.hush();
    if (this.timer !== null) window.clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }
}
