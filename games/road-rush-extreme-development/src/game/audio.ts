import type { VehicleSpec } from "./vehicles";
import type { EnvId } from "./world-data";

/** Fully synthesised audio so the game never depends on asset downloads. */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private engine: { oscs: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode; lfo: OscillatorNode; lfoGain: GainNode; spec: VehicleSpec } | null = null;
  private loops: Record<string, { gain: GainNode; filter: BiquadFilterNode; src: AudioBufferSourceNode }> = {};
  private musicTimer: number | null = null;
  private step = 0;
  private nextNote = 0;
  private shiftDip = 0;
  private nextAmbient = 0;
  private vol = { music: 0.35, sfx: 0.7 };

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      this.master = ctx.createGain();
      this.master.connect(comp);
      this.sfx = ctx.createGain();
      this.music = ctx.createGain();
      this.sfx.connect(this.master);
      this.music.connect(this.master);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.setVolumes(this.vol.music, this.vol.sfx);
      this.startMusic();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setVolumes(music: number, sfx: number) {
    this.vol = { music, sfx };
    if (!this.ctx) return;
    this.music.gain.value = music * 0.5;
    this.sfx.gain.value = sfx;
  }

  private loop(type: BiquadFilterType, freq: number, q = 1) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start(0, Math.random());
    return { gain, filter, src };
  }

  startVehicle(spec: VehicleSpec) {
    this.stopVehicle();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = spec.engine.electric ? 0.5 : 3;
    filter.connect(gain).connect(this.sfx);
    const mults = spec.engine.electric ? [1, 2.01, 3.02] : spec.cat === "bike" ? [1, 1.5, 0.5] : [1, 0.5, 2.02];
    const oscs = mults.map((_, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? "triangle" : spec.engine.wave;
      const g = ctx.createGain();
      g.gain.value = [0.5, 0.4, 0.2][i];
      o.connect(g).connect(filter);
      o.start();
      return o;
    });
    // amplitude wobble gives V-engines their lumpy idle
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    this.engine = { oscs, gain, filter, lfo, lfoGain, spec };
    this.loops = {
      wind: this.loop("bandpass", 500, 0.6),
      skid: this.loop("bandpass", 1500, 7),
      nitro: this.loop("highpass", 2200, 0.7),
      brake: this.loop("bandpass", 3400, 12),
      road: this.loop("lowpass", 220),
      ambient: this.loop("lowpass", 500),
      traffic: this.loop("lowpass", 320, 1.2),
    };
  }

  stopVehicle() {
    if (this.engine) {
      this.engine.oscs.forEach((o) => o.stop());
      this.engine.lfo.stop();
      this.engine.gain.disconnect();
      this.engine = null;
    }
    Object.values(this.loops).forEach((l) => {
      l.src.stop();
      l.gain.disconnect();
    });
    this.loops = {};
  }

  drive(o: { rpm: number; throttle: number; speed: number; skid: number; nitro: boolean; braking: boolean; offroad: boolean; traffic: number; env: EnvId; paused: boolean }) {
    const e = this.engine;
    if (!this.ctx || !e) return;
    const t = this.ctx.currentTime;
    const set = (p: AudioParam, v: number, k = 0.04) => p.setTargetAtTime(v, t, k);
    if (o.paused) {
      set(e.gain.gain, 0);
      set(e.lfoGain.gain, 0);
      Object.values(this.loops).forEach((l) => set(l.gain.gain, 0));
      return;
    }
    const { base, range, growl, electric } = e.spec.engine;
    const freq = base + range * o.rpm * (o.nitro ? 1.08 : 1);
    const mults = electric ? [1, 2.01, 3.02] : e.spec.cat === "bike" ? [1, 1.5, 0.5] : [1, 0.5, 2.02];
    e.oscs.forEach((osc, i) => set(osc.frequency, freq * mults[i], 0.035));
    set(e.filter.frequency, electric ? 3000 : 260 + o.rpm * 1700 + o.throttle * 700 + (o.nitro ? 900 : 0));
    const dip = t < this.shiftDip ? 0.4 : 1;
    const level = (electric ? 0.04 + o.rpm * 0.06 : 0.09 + o.throttle * 0.08 + o.rpm * 0.04) * dip;
    set(e.gain.gain, level, 0.03);
    set(e.lfo.frequency, 9 + o.rpm * 30);
    set(e.lfoGain.gain, level * growl * 0.45 * (1 - o.rpm * 0.7));
    const l = this.loops;
    const sp = Math.min(1, o.speed / 90);
    set(l.wind.gain.gain, sp * sp * 0.28);
    set(l.wind.filter.frequency, 350 + sp * 900);
    set(l.skid.gain.gain, Math.min(0.22, o.skid));
    set(l.skid.filter.frequency, 1200 + Math.sin(t * 23) * 150);
    set(l.nitro.gain.gain, o.nitro ? 0.16 : 0);
    set(l.brake.gain.gain, o.braking && o.speed > 25 ? 0.025 : 0);
    set(l.road.gain.gain, sp * (o.offroad ? 0.7 : 0.12));
    set(l.road.filter.frequency, o.offroad ? 600 : 200);
    set(l.traffic.gain.gain, Math.min(0.3, o.traffic), 0.1);
    const amb = o.env === "city" ? 0.09 : o.env === "coast" ? 0.06 + Math.max(0, Math.sin(t * 0.7)) * 0.1 : o.env === "desert" ? 0.05 : o.env === "highway" ? 0.04 : 0.025;
    set(l.ambient.gain.gain, amb, 0.3);
    set(l.ambient.filter.frequency, o.env === "coast" ? 700 : o.env === "city" ? 400 : 260, 0.5);
    if (t > this.nextAmbient) {
      this.nextAmbient = t + 1.5 + Math.random() * 5;
      if (o.env === "city" && Math.random() < 0.5) {
        this.tone(392, 0.25, "square", 0.02);
        this.tone(494, 0.25, "square", 0.015);
      } else if ((o.env === "country" || o.env === "mountain") && o.speed < 45) {
        for (let i = 0; i < 3; i++) this.tone(2600 + Math.random() * 1200, 0.07, "sine", 0.03, i * 0.11, 600);
      }
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slide = 0, bus?: GainNode) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(freq: number, dur: number, vol: number, type: BiquadFilterType = "lowpass", delay = 0, bus?: GainNode) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus ?? this.sfx);
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  beep(freq: number, dur: number) {
    this.tone(freq, dur, "square", 0.12);
  }
  click() {
    this.tone(620, 0.07, "triangle", 0.12, 0, 200);
  }
  shift() {
    if (!this.ctx) return;
    this.shiftDip = this.ctx.currentTime + 0.11;
    this.burst(900, 0.08, 0.16, "bandpass");
  }
  impact(k: number) {
    this.burst(700, 0.45, 0.8 * k);
    this.tone(90, 0.3, "sine", 0.5 * k, 0, -50);
  }
  scrape() {
    if (Math.random() < 0.15) this.burst(2500, 0.12, 0.12, "bandpass");
  }
  coin(big = false) {
    this.tone(988, 0.08, "square", 0.07);
    this.tone(1319, big ? 0.35 : 0.16, "square", 0.07, 0.07);
  }
  whoosh() {
    this.burst(1100, 0.35, 0.25, "bandpass");
  }
  fanfare(good: boolean) {
    (good ? [523, 659, 784, 1047] : [392, 330, 262]).forEach((f, i) => this.tone(f, 0.4, "triangle", 0.16, i * 0.14));
  }

  private startMusic() {
    if (this.musicTimer !== null) return;
    const bass = [45, 45, 41, 43]; // A, A, F, G
    const chords = [[57, 60, 64], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
    const beat = 60 / 118 / 4;
    this.musicTimer = window.setInterval(() => {
      const ctx = this.ctx!;
      if (ctx.state !== "running" || this.vol.music <= 0) return;
      if (this.nextNote < ctx.currentTime) this.nextNote = ctx.currentTime + 0.05;
      while (this.nextNote < ctx.currentTime + 0.2) {
        const s = this.step % 16;
        const bar = Math.floor(this.step / 16) % 4;
        const d = this.nextNote - ctx.currentTime;
        if (s % 4 === 0) this.tone(130, 0.16, "sine", 0.45, d, -90, this.music);
        if (s % 8 === 4) this.burst(1800, 0.12, 0.2, "bandpass", d, this.music);
        if (s % 2 === 0) this.burst(8000, 0.035, s % 4 === 2 ? 0.12 : 0.05, "highpass", d, this.music);
        if (s % 2 === 0) this.tone(hz(bass[bar] + (s % 8 === 6 ? 12 : 0)), beat * 1.6, "sawtooth", 0.09, d, 0, this.music);
        if (s === 0) chords[bar].forEach((n) => this.tone(hz(n), beat * 15, "triangle", 0.05, d, 0, this.music));
        if (s % 3 === 0 && Math.floor(this.step / 64) % 2 === 1) this.tone(hz(chords[bar][(s / 3) % 3 | 0] + 12), beat * 2, "square", 0.025, d, 0, this.music);
        this.nextNote += beat;
        this.step++;
      }
    }, 60);
  }
}

export const audio = new AudioEngine();
