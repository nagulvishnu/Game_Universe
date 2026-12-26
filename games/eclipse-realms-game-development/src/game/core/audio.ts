/** Fully synthesised audio: no external assets required. */
export interface MusicTheme { root: number; scale: number[]; bpm: number }

export type Sfx =
  | 'swing' | 'heavySwing' | 'hit' | 'crit' | 'bow' | 'gun' | 'cast' | 'fire' | 'ice' | 'lightning' | 'wind' | 'shadow' | 'light'
  | 'dodge' | 'parry' | 'hurt' | 'jump' | 'splash' | 'ui' | 'pickup' | 'levelup' | 'roar' | 'slam' | 'warn' | 'death' | 'step' | 'mine' | 'growl' | 'chirp';

export class AudioEngine {
  private ctx?: AudioContext;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private ambience?: { gain: GainNode; filter: BiquadFilterNode };
  private theme: MusicTheme = { root: 220, scale: [0, 2, 4, 7, 9], bpm: 70 };
  private intensity = 0; // 0 explore, 1 combat, 2 boss
  private beat = 0;
  private nextNote = 0;
  private timer = 0;
  private last: Record<string, number> = {};
  volumes = { master: 0.7, music: 0.5, sfx: 0.8 };

  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start();
    this.ambience = { gain, filter };
    this.applyVolumes();
    this.nextNote = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.sfxBus.gain.value = this.volumes.sfx;
    this.musicBus.gain.value = this.volumes.music * 0.55;
  }

  setMusic(theme: MusicTheme, intensity: number) {
    this.theme = theme;
    this.intensity = intensity;
  }

  setAmbience(level: number, freq: number) {
    if (!this.ambience || !this.ctx) return;
    this.ambience.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 1);
    this.ambience.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 1);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, bus: GainNode, at = 0, slide = 0, attack = 0.008) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass', slide = 1, at = 0) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random());
    src.stop(t + dur);
  }

  play(s: Sfx, vol = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    if (now - (this.last[s] ?? 0) < 45) return;
    this.last[s] = now;
    const b = this.sfxBus;
    const v = 0.25 * vol;
    switch (s) {
      case 'swing': this.noise(0.16, 900, v, 'bandpass', 3); break;
      case 'heavySwing': this.noise(0.3, 350, v * 1.6, 'bandpass', 3); break;
      case 'hit': this.noise(0.1, 1800, v * 1.3, 'lowpass', 0.2); this.tone(150, 0.12, 'square', v * 0.6, b, 0, 0.4); break;
      case 'crit': this.noise(0.18, 3000, v * 1.5, 'highpass', 0.5); this.tone(880, 0.18, 'triangle', v, b, 0, 0.5); this.tone(110, 0.2, 'sawtooth', v, b, 0, 0.4); break;
      case 'bow': this.tone(420, 0.14, 'triangle', v, b, 0, 0.3); this.noise(0.12, 2500, v * 0.6); break;
      case 'gun': this.noise(0.08, 1200, v * 1.4, 'lowpass', 0.3); this.tone(220, 0.06, 'square', v * 0.5, b, 0, 0.3); break;
      case 'cast': this.tone(520, 0.3, 'sine', v, b, 0, 2); break;
      case 'fire': this.noise(0.6, 500, v * 1.8, 'lowpass', 0.3); this.tone(90, 0.4, 'sawtooth', v * 0.5, b, 0, 0.6); break;
      case 'ice': [1200, 1600, 2100].forEach((f, i) => this.tone(f, 0.25, 'triangle', v * 0.6, b, i * 0.05)); break;
      case 'lightning': this.noise(0.25, 4000, v * 1.7, 'highpass', 0.3); this.tone(60, 0.3, 'sawtooth', v, b); break;
      case 'wind': this.noise(0.7, 600, v * 1.5, 'bandpass', 3); break;
      case 'shadow': this.tone(180, 0.6, 'sawtooth', v * 0.7, b, 0, 0.25); this.noise(0.4, 300, v, 'lowpass', 2); break;
      case 'light': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'sine', v * 0.6, b, i * 0.04)); break;
      case 'dodge': this.noise(0.18, 1500, v * 0.7, 'bandpass', 0.4); break;
      case 'parry': this.tone(1500, 0.35, 'triangle', v * 1.3, b); this.tone(2250, 0.3, 'sine', v, b); break;
      case 'hurt': this.tone(200, 0.2, 'sawtooth', v, b, 0, 0.5); break;
      case 'jump': this.tone(300, 0.12, 'sine', v * 0.5, b, 0, 1.6); break;
      case 'splash': this.noise(0.4, 1000, v, 'lowpass', 0.4); break;
      case 'ui': this.tone(700, 0.08, 'sine', v * 0.6, b); break;
      case 'pickup': this.tone(660, 0.1, 'triangle', v, b); this.tone(990, 0.16, 'triangle', v, b, 0.08); break;
      case 'levelup': [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.35, 'triangle', v, b, i * 0.1)); break;
      case 'roar': this.tone(95, 1.1, 'sawtooth', v * 1.6, b, 0, 0.5, 0.1); this.noise(1, 250, v * 2, 'lowpass', 0.5); break;
      case 'slam': this.noise(0.45, 220, v * 2.6, 'lowpass', 0.4); this.tone(65, 0.4, 'sine', v * 1.6, b, 0, 0.5); break;
      case 'warn': this.tone(440, 0.18, 'square', v * 0.4, b, 0, 1.5); break;
      case 'death': this.tone(220, 0.9, 'sawtooth', v, b, 0, 0.2); break;
      case 'step': this.noise(0.05, 300, v * 0.35, 'lowpass'); break;
      case 'mine': this.tone(1100, 0.12, 'square', v * 0.4, b, 0, 0.6); this.noise(0.1, 2000, v); break;
      case 'growl': this.tone(120, 0.35, 'sawtooth', v * 0.6, b, 0, 0.7); break;
      case 'chirp': this.tone(2100, 0.07, 'sine', v * 0.3, b, 0, 1.4); this.tone(2500, 0.07, 'sine', v * 0.3, b, 0.1, 0.8); break;
    }
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextNote < ctx.currentTime - 1) this.nextNote = ctx.currentTime;
    while (this.nextNote < ctx.currentTime + 0.25) {
      const { root, scale, bpm } = this.theme;
      const spb = 60 / (bpm * (this.intensity === 0 ? 1 : this.intensity === 1 ? 1.4 : 1.7)) / 2;
      const at = Math.max(0, this.nextNote - ctx.currentTime);
      const i = this.beat;
      const f = (deg: number, oct = 0) => root * Math.pow(2, (scale[((deg % scale.length) + scale.length) % scale.length] + 12 * (oct + Math.floor(deg / scale.length))) / 12);
      const bar = Math.floor(i / 16);
      const chord = [0, 3, 1, 4][bar % 4];
      const m = this.musicBus;
      if (i % 16 === 0) {
        [0, 2, 4].forEach((n) => this.tone(f(chord + n, -1), spb * 16, 'sine', 0.07, m, at, 0, spb * 4));
      }
      const pattern = [0, 2, 4, 2, 5, 4, 2, 1];
      if (i % 2 === 0 && (this.intensity > 0 || (i * 7 + bar) % 5 !== 0)) {
        this.tone(f(chord + pattern[(i / 2 + bar) % 8], this.intensity === 0 ? 1 : 0), spb * 2.4, 'triangle', 0.06, m, at);
      }
      if (this.intensity > 0) {
        if (i % 4 === 0) this.tone(70, 0.18, 'sine', 0.35, m, at, 0.5);
        if (i % 2 === 0) this.tone(f(chord, -2), spb * 1.4, 'sawtooth', 0.05, m, at);
        if (this.intensity === 2 && i % 4 === 2) this.tone(180, 0.1, 'square', 0.08, m, at, 0.4);
        if (this.intensity === 2 && i % 8 === 0) this.tone(f(chord + 4, 0), spb * 6, 'sawtooth', 0.045, m, at, 0, 0.1);
      }
      this.nextNote += spb;
      this.beat++;
    }
  }

  dispose() {
    clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = undefined;
  }
}
