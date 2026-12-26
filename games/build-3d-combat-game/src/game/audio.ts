/* Fully procedural WebAudio sound effects and adaptive music. */

type Osc = OscillatorType;

class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private echo!: DelayNode;
  private last: Record<string, number> = {};
  private vols = { master: 0.8, music: 0.5, sfx: 0.8 };
  private step = 0;
  private nextTime = 0;
  private timer: number | null = null;
  /** 0 = calm, 1 = combat, 2 = boss */
  intensity = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.3;
    this.echo.connect(fb);
    fb.connect(this.echo);
    this.echo.connect(this.musicBus);
    this.apply();
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 90);
  }

  setVolumes(master: number, music: number, sfx: number) {
    this.vols = { master, music, sfx };
    this.apply();
  }

  private apply() {
    if (!this.ctx) return;
    this.master.gain.value = this.vols.master;
    this.musicBus.gain.value = this.vols.music * 0.55;
    this.sfxBus.gain.value = this.vols.sfx;
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    void this.ctx?.close();
    this.ctx = null;
  }

  private tone(freq: number, dur: number, type: Osc, vol: number, to?: number, delay = 0, bus?: AudioNode, attack = 0.004, at?: number) {
    const ctx = this.ctx!;
    const t = (at ?? ctx.currentTime) + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, to?: number, q = 1, delay = 0, bus?: AudioNode, attack = 0.003, at?: number) {
    const ctx = this.ctx!;
    const t = (at ?? ctx.currentTime) + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(bus ?? this.sfxBus);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  play(name: string) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.035) return;
    this.last[name] = now;
    const r = 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'swing_blade': this.noise(0.18, 0.35, 'bandpass', 900 * r, 3800, 2.5, 0, undefined, 0.04); this.tone(520 * r, 0.12, 'sine', 0.06, 900); break;
      case 'swing_dagger': this.noise(0.09, 0.3, 'bandpass', 2500 * r, 6000, 3); break;
      case 'swing_heavy': this.noise(0.38, 0.55, 'bandpass', 220 * r, 1100, 1.6, 0, undefined, 0.12); this.tone(110, 0.3, 'sawtooth', 0.07, 60); break;
      case 'swing_spear': this.noise(0.16, 0.4, 'bandpass', 1500 * r, 600, 4); this.tone(300 * r, 0.14, 'triangle', 0.08, 700); break;
      case 'swing_gun': this.noise(0.12, 0.5, 'lowpass', 5000 * r, 500); this.tone(900 * r, 0.09, 'square', 0.1, 120); break;
      case 'swing_magic': this.tone(440 * r, 0.25, 'sine', 0.18, 1320); this.tone(660 * r, 0.3, 'triangle', 0.09, 220); break;
      case 'hit_blade': this.noise(0.12, 0.6, 'highpass', 2200 * r); this.tone(1800 * r, 0.14, 'square', 0.06, 700); this.tone(150, 0.16, 'sine', 0.5, 50); break;
      case 'hit_dagger': this.noise(0.07, 0.45, 'highpass', 3500 * r); this.tone(230 * r, 0.08, 'sine', 0.3, 80); break;
      case 'hit_heavy': this.tone(110 * r, 0.42, 'sine', 0.95, 32); this.noise(0.3, 0.7, 'lowpass', 1800, 150); this.noise(0.08, 0.3, 'highpass', 2500); break;
      case 'hit_spear': this.noise(0.1, 0.55, 'bandpass', 2600 * r, 800, 2); this.tone(200 * r, 0.14, 'triangle', 0.45, 55); break;
      case 'hit_gun': this.noise(0.06, 0.35, 'bandpass', 3200 * r, 1200, 2); this.tone(320 * r, 0.06, 'triangle', 0.2, 90); break;
      case 'hit_magic': this.tone(300 * r, 0.22, 'sine', 0.4, 60); this.tone(1200 * r, 0.18, 'triangle', 0.1, 300); this.noise(0.15, 0.25, 'bandpass', 1400, 400); break;
      case 'crit': this.tone(1568, 0.22, 'triangle', 0.22, 1568); this.tone(2350, 0.3, 'sine', 0.14, 2350, 0.04); this.tone(90, 0.25, 'sine', 0.6, 40); break;
      case 'block': this.tone(820 * r, 0.3, 'square', 0.14, 780); this.tone(1237 * r, 0.35, 'triangle', 0.12); this.noise(0.08, 0.4, 'highpass', 3000); break;
      case 'explosion': this.tone(90, 0.8, 'sine', 0.95, 24); this.noise(0.9, 0.85, 'lowpass', 2600 * r, 70); this.noise(0.15, 0.4, 'highpass', 2000); break;
      case 'bigboom': this.tone(65, 1.6, 'sine', 1, 20); this.noise(1.7, 0.95, 'lowpass', 1800, 40); this.tone(130, 0.7, 'sawtooth', 0.2, 30); break;
      case 'thunder': this.noise(0.08, 0.9, 'highpass', 1500); this.noise(0.9, 0.7, 'lowpass', 900, 60, 1, 0.04); this.tone(1400, 0.1, 'sawtooth', 0.18, 100); break;
      case 'fire': this.noise(0.7, 0.6, 'bandpass', 300, 1800, 0.8, 0, undefined, 0.08); this.tone(160, 0.5, 'sawtooth', 0.1, 50); break;
      case 'ice': for (let i = 0; i < 6; i++) this.tone(1400 + Math.random() * 2200, 0.35, 'triangle', 0.08, 900, i * 0.035); this.noise(0.5, 0.3, 'highpass', 5000, 2000); break;
      case 'wind': this.noise(0.6, 0.55, 'bandpass', 600, 3000, 4, 0, undefined, 0.1); break;
      case 'void': this.tone(50, 1.1, 'sawtooth', 0.22, 220, 0, undefined, 0.6); this.noise(1.1, 0.35, 'bandpass', 100, 1400, 3, 0, undefined, 0.8); break;
      case 'meteor': this.tone(900, 1.1, 'sawtooth', 0.09, 70, 0, undefined, 0.6); this.noise(1.15, 0.5, 'bandpass', 2000, 200, 1, 0, undefined, 0.9); break;
      case 'dragon': this.tone(70, 1.8, 'sawtooth', 0.3, 190, 0, undefined, 0.15); this.tone(104, 1.8, 'square', 0.12, 260, 0, undefined, 0.2); this.noise(1.8, 0.6, 'bandpass', 250, 1600, 1.2, 0, undefined, 0.3); break;
      case 'dash': this.noise(0.25, 0.45, 'bandpass', 400, 4000, 2, 0, undefined, 0.05); break;
      case 'jump': this.tone(220, 0.14, 'sine', 0.12, 440); break;
      case 'land': this.noise(0.12, 0.25, 'lowpass', 500, 100); break;
      case 'step': this.noise(0.05, 0.07, 'lowpass', 800 * r, 200); break;
      case 'hurt': this.tone(240 * r, 0.22, 'sawtooth', 0.22, 80); this.noise(0.15, 0.45, 'lowpass', 900); break;
      case 'enemy_swing': this.noise(0.2, 0.22, 'bandpass', 500 * r, 1500, 2, 0, undefined, 0.08); break;
      case 'enemy_shot': this.tone(280 * r, 0.3, 'sawtooth', 0.1, 90); this.noise(0.3, 0.25, 'bandpass', 800, 300); break;
      case 'enemy_die': this.tone(420 * r, 0.3, 'sawtooth', 0.14, 60); this.noise(0.35, 0.35, 'lowpass', 3000, 200); break;
      case 'teleport': this.tone(200, 0.2, 'sine', 0.2, 1600); this.tone(1600, 0.2, 'sine', 0.1, 200, 0.1); break;
      case 'boss_roar': this.tone(55, 1.7, 'sawtooth', 0.4, 38, 0, undefined, 0.2); this.tone(83, 1.7, 'sawtooth', 0.25, 50, 0, undefined, 0.2); this.noise(1.7, 0.55, 'bandpass', 400, 150, 1.5, 0, undefined, 0.3); break;
      case 'warning': this.tone(660, 0.14, 'square', 0.1); this.tone(660, 0.14, 'square', 0.1, 660, 0.19); break;
      case 'break': this.noise(0.25, 0.5, 'bandpass', 1200 * r, 300, 1.2); this.tone(130, 0.14, 'triangle', 0.3, 60); break;
      case 'pickup': this.tone(880, 0.09, 'sine', 0.14); this.tone(1320, 0.14, 'sine', 0.12, 1320, 0.06); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.2, f, i * 0.09)); break;
      case 'ready': this.tone(784, 0.25, 'sine', 0.18); this.tone(1175, 0.4, 'sine', 0.16, 1175, 0.09); break;
      case 'deny': this.tone(160, 0.12, 'square', 0.08, 120); break;
      case 'ui': this.tone(700, 0.07, 'triangle', 0.18, 1000); break;
      case 'ui_hover': this.tone(1200, 0.03, 'sine', 0.05); break;
      case 'victory': [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, i === 6 ? 1.4 : 0.3, 'triangle', 0.24, f, i * 0.16)); break;
      case 'defeat': [392, 370, 311, 196].forEach((f, i) => this.tone(f, 0.8, 'sawtooth', 0.1, f * 0.97, i * 0.35)); break;
    }
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextTime < ctx.currentTime) this.nextTime = ctx.currentTime + 0.05;
    const bpm = this.intensity === 2 ? 142 : this.intensity === 1 ? 124 : 96;
    const s16 = 60 / bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.3) {
      this.note(this.step, this.nextTime, s16);
      this.nextTime += s16;
      this.step++;
    }
  }

  private note(step: number, t: number, s16: number) {
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    // D minor: i - VI - III - VII (boss uses a darker phrygian turn)
    const chords = this.intensity === 2 ? [[38, 41, 45], [39, 43, 46], [38, 41, 45], [36, 39, 43]] : [[38, 41, 45], [34, 38, 41], [41, 45, 48], [36, 40, 43]];
    const bar = Math.floor(step / 16) % 4;
    const i = step % 16;
    const c = chords[bar];
    const bus = this.musicBus;
    if (i === 0) for (const n of c) {
      this.tone(mtof(n + 12), s16 * 17, 'sawtooth', 0.022, undefined, 0, bus, s16 * 5, t);
      this.tone(mtof(n + 24) * 1.004, s16 * 17, 'triangle', 0.045, undefined, 0, bus, s16 * 6, t);
    }
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    if (i % 2 === 0 && (this.intensity > 0 || i % 4 === 0)) {
      const n = c[arp[(i / 2) % 8]] + 36 + (i === 14 ? 12 : 0);
      this.tone(mtof(n), s16 * 1.8, 'triangle', 0.05, undefined, 0, this.echo, 0.01, t);
      this.tone(mtof(n), s16 * 1.8, 'triangle', 0.05, undefined, 0, bus, 0.01, t);
    }
    if (this.intensity > 0) {
      if (i % 2 === 0) this.tone(mtof(c[0] + (i % 8 === 6 ? 12 : 0)), s16 * 1.6, 'sawtooth', 0.07, undefined, 0, bus, 0.01, t);
      if (i === 0 || i === 8 || (this.intensity === 2 && (i === 6 || i === 11))) this.tone(120, 0.22, 'sine', 0.55, 40, 0, bus, 0.003, t);
      if (i === 4 || i === 12) this.noise(0.14, 0.2, 'bandpass', 1900, 900, 0.8, 0, bus, 0.003, t);
      if (i % 2 === 0 || this.intensity === 2) this.noise(0.035, i % 4 === 2 ? 0.1 : 0.05, 'highpass', 7000, undefined, 1, 0, bus, 0.002, t);
    } else if (i === 0 && bar % 2 === 0) {
      this.tone(80, 0.9, 'sine', 0.25, 35, 0, bus, 0.01, t);
    }
  }
}

export const audio = new AudioEngine();
