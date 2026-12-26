/** Every sound is synthesised at runtime with WebAudio, so no licensed assets are needed. */
export type Sfx = "swing" | "hit" | "crit" | "block" | "hurt" | "jump" | "step" | "splash" | "arrow" | "magic" | "pickup" | "level" | "quest" | "ui" | "roar" | "growl" | "die" | "thunder" | "chest" | "heal";
export type Mood = "explore" | "night" | "town" | "combat" | "boss" | "dungeon" | "menu";

export class Audio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private beds: Record<string, GainNode> = {};
  private mood: Mood = "menu";
  private nextNote = 0;
  private step = 0;
  volume = 0.7;
  music = 0.5;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { void this.ctx.resume(); return; }
    if (typeof AudioContext === "undefined") return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bed = (name: string, type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      this.beds[name] = g;
    };
    bed("wind", "lowpass", 420, 0.8);
    bed("rain", "highpass", 1800, 0.4);
    bed("water", "bandpass", 700, 0.7);
  }

  setVolume(v: number, music: number) {
    this.volume = v;
    this.music = music;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slide = 0, delay = 0, bus?: AudioNode, attack = 0.008) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(dur: number, freq: number, gain: number, type: BiquadFilterType = "bandpass", slide = 0, delay = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  play(sfx: Sfx, pitch = 1, loud = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const v = loud;
    switch (sfx) {
      case "swing": this.burst(0.18, 900 * pitch, 0.22 * v, "bandpass", 1800); break;
      case "hit": this.burst(0.12, 500 * pitch, 0.5 * v, "lowpass"); this.tone(150 * pitch, 0.12, "square", 0.12 * v, -90); break;
      case "crit": this.burst(0.2, 900, 0.5 * v, "lowpass"); this.tone(880, 0.18, "square", 0.1 * v, -500); this.tone(110, 0.25, "sine", 0.4 * v, -70); break;
      case "block": this.tone(1300, 0.15, "square", 0.08 * v, -200); this.tone(1960, 0.2, "triangle", 0.1 * v); break;
      case "hurt": this.tone(240 * pitch, 0.22, "sawtooth", 0.16 * v, -120); break;
      case "jump": this.burst(0.1, 500, 0.12 * v); break;
      case "step": this.burst(0.07, 350 * pitch, 0.1 * v, "lowpass"); break;
      case "splash": this.burst(0.35, 1200, 0.25 * v, "lowpass", -900); break;
      case "arrow": this.burst(0.25, 2500, 0.16 * v, "highpass"); this.tone(220, 0.1, "triangle", 0.14 * v, -100); break;
      case "magic": [0, 4, 7].forEach((n, i) => this.tone(520 * pitch * 2 ** (n / 12), 0.35, "sine", 0.1 * v, 200, i * 0.035)); break;
      case "heal": [0, 4, 7, 12].forEach((n, i) => this.tone(440 * 2 ** (n / 12), 0.6, "sine", 0.11, 0, i * 0.08)); break;
      case "pickup": this.tone(760, 0.09, "triangle", 0.14 * v); this.tone(1140, 0.14, "triangle", 0.14 * v, 0, 0.07); break;
      case "chest": [0, 3, 7, 10, 12].forEach((n, i) => this.tone(392 * 2 ** (n / 12), 0.4, "triangle", 0.11, 0, i * 0.09)); break;
      case "level": [0, 4, 7, 12, 16, 19].forEach((n, i) => this.tone(330 * 2 ** (n / 12), 0.7, "triangle", 0.13, 0, i * 0.09)); break;
      case "quest": [7, 12, 16].forEach((n, i) => this.tone(294 * 2 ** (n / 12), 0.6, "sine", 0.15, 0, i * 0.14)); break;
      case "ui": this.tone(620, 0.06, "sine", 0.08); break;
      case "roar": this.tone(95 * pitch, 1.1, "sawtooth", 0.22 * v, -40, 0, undefined, 0.15); this.burst(1.0, 420 * pitch, 0.3 * v, "lowpass", -200); break;
      case "growl": this.tone(130 * pitch, 0.45, "sawtooth", 0.1 * v, -45, 0, undefined, 0.08); this.burst(0.35, 500 * pitch, 0.1 * v, "lowpass"); break;
      case "die": this.tone(200 * pitch, 0.6, "sawtooth", 0.13 * v, -150); break;
      case "thunder": this.burst(2.4, 220, 0.6, "lowpass", -170); break;
    }
  }

  /** Ambient beds, wildlife and a generative score. Call every frame. */
  update(mood: Mood, wind: number, rain: number, water: number, birds: boolean, crickets: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volume, now, 0.1);
    this.musicBus.gain.setTargetAtTime(this.music, now, 0.4);
    const inside = mood === "dungeon";
    this.beds.wind.gain.setTargetAtTime(inside ? 0.03 : 0.03 + wind * 0.11, now, 0.8);
    this.beds.rain.gain.setTargetAtTime(inside ? 0 : rain * 0.13, now, 0.8);
    this.beds.water.gain.setTargetAtTime(inside ? 0 : water * 0.12, now, 0.5);
    if (birds && !inside && Math.random() < 0.006) {
      const f = 2200 + Math.random() * 1500;
      for (let i = 0; i < 3; i++) this.tone(f, 0.09, "sine", 0.025, 500, i * 0.11);
    }
    if (crickets && !inside && Math.random() < 0.025) for (let i = 0; i < 4; i++) this.tone(4300, 0.03, "sine", 0.012, 0, i * 0.045);
    if (mood !== this.mood) { this.mood = mood; this.nextNote = now + 0.2; this.step = 0; }
    if (now < this.nextNote) return;
    const scores: Record<Mood, { root: number; scale: number[]; beat: number; density: number; chords: number[]; wave: OscillatorType }> = {
      menu: { root: 220, scale: [0, 2, 4, 7, 9], beat: 0.55, density: 0.7, chords: [0, 5, -3, 2], wave: "triangle" },
      explore: { root: 261.6, scale: [0, 2, 4, 7, 9], beat: 0.6, density: 0.45, chords: [0, -3, 5, 2], wave: "triangle" },
      night: { root: 196, scale: [0, 3, 5, 7, 10], beat: 0.85, density: 0.35, chords: [0, 3, -2, 5], wave: "sine" },
      town: { root: 293.7, scale: [0, 2, 4, 5, 7, 9], beat: 0.34, density: 0.7, chords: [0, 5, 7, 0], wave: "triangle" },
      combat: { root: 220, scale: [0, 3, 5, 7, 8, 10], beat: 0.19, density: 0.75, chords: [0, -2, -4, -2], wave: "square" },
      boss: { root: 146.8, scale: [0, 1, 3, 7, 8], beat: 0.17, density: 0.85, chords: [0, 1, -4, -2], wave: "sawtooth" },
      dungeon: { root: 164.8, scale: [0, 1, 5, 7, 8], beat: 0.9, density: 0.3, chords: [0, 0, 1, -2], wave: "sine" },
    };
    const s = scores[mood];
    const chord = s.chords[Math.floor(this.step / 16) % s.chords.length];
    const root = s.root * 2 ** (chord / 12);
    if (this.step % 16 === 0) for (const n of [-12, -5, 0]) this.tone(root * 2 ** (n / 12), s.beat * 17, "sine", 0.045, 0, 0, this.musicBus, s.beat * 3);
    if ((mood === "combat" || mood === "boss") && this.step % 2 === 0) {
      this.tone(root / 4, s.beat * 1.5, "sawtooth", 0.07, 0, 0, this.musicBus);
      if (this.step % 4 === 0) this.tone(70, 0.18, "sine", 0.3, -40, 0, this.musicBus);
    }
    if (Math.random() < s.density) {
      const n = s.scale[Math.floor(Math.random() * s.scale.length)] + (Math.random() < 0.3 ? 12 : 0);
      this.tone(root * 2 ** (n / 12), s.beat * 2.4, s.wave, s.wave === "square" || s.wave === "sawtooth" ? 0.018 : 0.05, 0, 0, this.musicBus, 0.02);
    }
    this.step++;
    this.nextNote = Math.max(this.nextNote + s.beat, now);
  }

  dispose() {
    void this.ctx?.close();
    this.ctx = null;
  }
}
