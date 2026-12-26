import type { RegionDef } from "./data/world";
import type { Settings } from "./state";

/** Fully procedural Web Audio: every sound and music track is synthesised at runtime (no third-party assets). */
class AudioSystem {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private noise!: AudioBuffer;
  private wind!: GainNode;
  private rain!: GainNode;
  private water!: GainNode;
  private timer = 0;
  private nextNote = 0;
  private beat = 0;
  private theme: RegionDef["music"] = { root: 196, scale: [0, 2, 4, 7, 9], tempo: 72 };
  private intensity: 0 | 1 | 2 = 0;

  init(s: Settings) {
    if (this.ctx) {
      void this.ctx.resume();
      this.apply(s);
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    const bus = () => {
      const g = ctx.createGain();
      g.connect(this.master);
      return g;
    };
    this.musicBus = bus();
    this.sfxBus = bus();
    this.ambBus = bus();
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, freq: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.ambBus);
      src.start();
      return g;
    };
    this.wind = loop("lowpass", 320);
    this.rain = loop("highpass", 2400);
    this.water = loop("bandpass", 700);
    this.apply(s);
    this.nextNote = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 120);
  }

  apply(s: Settings) {
    if (!this.ctx) return;
    this.master.gain.value = s.master;
    this.musicBus.gain.value = s.music * 0.6;
    this.sfxBus.gain.value = s.sfx;
    this.ambBus.gain.value = s.ambience;
  }

  dispose() {
    window.clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }

  setTheme(m: RegionDef["music"]) {
    this.theme = m;
  }
  setIntensity(i: 0 | 1 | 2) {
    this.intensity = i;
  }
  ambience(wind: number, rain: number, water: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(wind * 0.18, t, 0.8);
    this.rain.gain.setTargetAtTime(rain * 0.12, t, 0.8);
    this.water.gain.setTargetAtTime(water * 0.14, t, 0.5);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, bus: GainNode, when = 0, endFreq?: number, attack = 0.005) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = when || ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, vol: number, bus: GainNode, when = 0, endFreq?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = when || ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    if (this.nextNote < ctx.currentTime) this.nextNote = ctx.currentTime + 0.05;
    const { root, scale } = this.theme;
    const tempo = this.theme.tempo * (this.intensity === 2 ? 1.7 : this.intensity === 1 ? 1.4 : 1);
    const step = 60 / tempo / 2;
    const note = (deg: number, oct = 0) => root * Math.pow(2, (scale[((deg % scale.length) + scale.length) % scale.length] + 12 * oct) / 12);
    while (this.nextNote < ctx.currentTime + 0.5) {
      const b = this.beat++;
      const t = this.nextNote;
      const chord = [0, 3, 1, 4][Math.floor(b / 16) % 4];
      if (b % 16 === 0) for (const d of [0, 2, 4]) this.tone(note(chord + d, -1), step * 16, "triangle", 0.07, this.musicBus, t, undefined, step * 3);
      if (this.intensity === 0) {
        const pattern = [0, -1, 2, -1, 4, -1, 2, 5, -1, 3, -1, 1, 4, -1, -1, -1];
        const d = pattern[(b + Math.floor(b / 32) * 3) % 16];
        if (d >= 0) this.tone(note(chord + d, 1), step * 3, "sine", 0.09, this.musicBus, t);
      } else {
        this.tone(note(chord, -2), step * 0.9, "sawtooth", 0.07, this.musicBus, t);
        if (b % 4 === 0) this.tone(130, 0.22, "sine", 0.35, this.musicBus, t, 40);
        if (b % 4 === 2) this.burst(0.12, 1800, "bandpass", 0.2, this.musicBus, t);
        if (this.intensity === 2) {
          this.burst(0.04, 7000, "highpass", 0.09, this.musicBus, t);
          this.tone(note(chord + [0, 4, 2, 5, 1, 4, 3, 6][b % 8], 1), step * 0.8, "square", 0.035, this.musicBus, t);
        } else if (b % 3 === 0) this.tone(note(chord + (b % 7), 1), step, "triangle", 0.06, this.musicBus, t);
      }
      this.nextNote += step;
    }
  }

  weapon(kind: "blade" | "dagger" | "heavy" | "spear" | "bow" | "gun" | "magic") {
    const b = this.sfxBus;
    if (!this.ctx) return;
    if (kind === "blade") this.burst(0.16, 900, "bandpass", 0.35, b, 0, 3500);
    else if (kind === "dagger") this.burst(0.08, 2500, "bandpass", 0.3, b, 0, 5000);
    else if (kind === "heavy") {
      this.burst(0.35, 250, "bandpass", 0.6, b, 0, 1100);
      this.tone(90, 0.3, "sawtooth", 0.12, b, 0, 50);
    } else if (kind === "spear") this.burst(0.14, 600, "bandpass", 0.35, b, 0, 4200);
    else if (kind === "bow") {
      this.tone(420, 0.18, "triangle", 0.2, b, 0, 110);
      this.burst(0.1, 3000, "highpass", 0.15, b);
    } else if (kind === "gun") {
      this.burst(0.09, 2200, "lowpass", 0.45, b, 0, 300);
      this.tone(220, 0.07, "square", 0.08, b, 0, 80);
    } else {
      this.tone(520, 0.25, "sine", 0.16, b, 0, 1100);
      this.tone(780, 0.2, "triangle", 0.08, b, 0, 1500);
    }
  }

  sfx(name: "hit" | "crit" | "hurt" | "magic" | "boom" | "jump" | "dodge" | "step" | "splash" | "ui" | "pickup" | "level" | "roar" | "parry" | "warn" | "thunder" | "ice" | "heal" | "bite" | "die") {
    if (!this.ctx) return;
    const b = this.sfxBus;
    const t = this.ctx.currentTime;
    switch (name) {
      case "hit": this.burst(0.09, 1200, "lowpass", 0.5, b); this.tone(180, 0.08, "square", 0.08, b, 0, 70); break;
      case "crit": this.burst(0.18, 3000, "lowpass", 0.6, b); this.tone(900, 0.15, "square", 0.08, b, 0, 200); break;
      case "hurt": this.tone(240, 0.2, "sawtooth", 0.18, b, 0, 90); this.burst(0.1, 700, "lowpass", 0.4, b); break;
      case "magic": this.tone(300, 0.45, "sine", 0.2, b, 0, 900); this.burst(0.35, 800, "bandpass", 0.25, b, 0, 3000); break;
      case "boom": this.tone(110, 0.6, "sine", 0.5, b, 0, 28); this.burst(0.55, 900, "lowpass", 0.7, b, 0, 90); break;
      case "jump": this.tone(260, 0.12, "sine", 0.1, b, 0, 420); break;
      case "dodge": this.burst(0.18, 500, "bandpass", 0.25, b, 0, 1600); break;
      case "step": this.burst(0.05, 500, "lowpass", 0.12, b); break;
      case "splash": this.burst(0.35, 1500, "bandpass", 0.35, b, 0, 400); break;
      case "ui": this.tone(660, 0.07, "sine", 0.1, b); break;
      case "pickup": this.tone(660, 0.1, "triangle", 0.15, b); this.tone(990, 0.16, "triangle", 0.12, b, t + 0.07); break;
      case "level": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.16, b, t + i * 0.1)); break;
      case "roar": this.tone(95, 1.2, "sawtooth", 0.22, b, 0, 45, 0.15); this.burst(1.1, 500, "lowpass", 0.45, b, 0, 180); break;
      case "parry": this.tone(1500, 0.35, "square", 0.1, b, 0, 1200); this.tone(2200, 0.25, "sine", 0.12, b); break;
      case "warn": this.tone(440, 0.18, "square", 0.06, b); break;
      case "thunder": this.burst(1.4, 3000, "lowpass", 0.7, b, 0, 60); break;
      case "ice": [1800, 2400, 2000].forEach((f, i) => this.tone(f, 0.18, "sine", 0.08, b, t + i * 0.04)); this.burst(0.2, 5000, "highpass", 0.2, b); break;
      case "heal": [440, 554, 660].forEach((f, i) => this.tone(f, 0.4, "sine", 0.12, b, t + i * 0.08)); break;
      case "bite": this.tone(1000, 0.1, "square", 0.12, b); this.burst(0.2, 900, "bandpass", 0.3, b); break;
      case "die": this.tone(200, 0.4, "sawtooth", 0.1, b, 0, 40); break;
    }
  }
}

export const audio = new AudioSystem();
