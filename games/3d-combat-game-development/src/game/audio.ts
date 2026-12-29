// Tiny procedural WebAudio synth — no asset files needed.
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last: Record<string, number> = {};
  muted = false;

  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.45;
      this.master.connect(comp);
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.45;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, delay = 0, q = 1) {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.3);
    s.stop(t + dur + 0.02);
  }

  /** prevents dozens of identical sounds stacking on the same frame */
  private gate(key: string, ms: number) {
    const now = performance.now();
    if (now - (this.last[key] ?? 0) < ms) return false;
    this.last[key] = now;
    return true;
  }

  swing(pitch = 1) {
    this.noise(0.18, 0.5, "bandpass", 600 * pitch, 2800 * pitch, 0, 2);
  }
  heavySwing() {
    this.noise(0.32, 0.6, "bandpass", 200, 1200, 0, 1.5);
  }
  hit(crit = false) {
    if (!this.gate("hit", 35)) return;
    this.tone("sine", 190, 45, 0.14, 0.8);
    this.noise(0.08, 0.6, "highpass", 1800, 900);
    if (crit) {
      this.tone("square", 1400, 500, 0.12, 0.18);
      this.tone("triangle", 2200, 1800, 0.2, 0.2, 0.02);
    }
  }
  kill() {
    if (!this.gate("kill", 60)) return;
    this.tone("sawtooth", 260, 40, 0.25, 0.25);
    this.noise(0.25, 0.4, "lowpass", 3000, 200);
  }
  explosion() {
    if (!this.gate("boom", 60)) return;
    this.tone("sine", 110, 28, 0.55, 1);
    this.noise(0.6, 0.9, "lowpass", 2500, 80);
  }
  slam() {
    this.tone("sine", 90, 30, 0.45, 1);
    this.noise(0.3, 0.7, "lowpass", 900, 60);
  }
  shoot() {
    this.tone("triangle", 700, 160, 0.12, 0.35);
    this.noise(0.1, 0.25, "highpass", 3000, 1500);
  }
  fire() {
    this.noise(0.3, 0.4, "lowpass", 400, 2400);
    this.tone("sawtooth", 180, 90, 0.2, 0.12);
  }
  zap() {
    this.noise(0.25, 0.6, "bandpass", 5000, 800, 0, 4);
    this.tone("square", 900, 80, 0.22, 0.22);
  }
  frost() {
    [1800, 2400, 3200, 2700].forEach((f, i) => this.tone("sine", f, f * 0.7, 0.4, 0.15, i * 0.04));
    this.noise(0.6, 0.4, "highpass", 6000, 2000);
  }
  dash() {
    this.noise(0.22, 0.45, "bandpass", 2500, 400, 0, 1);
  }
  whirl() {
    if (!this.gate("whirl", 180)) return;
    this.noise(0.22, 0.4, "bandpass", 500, 1800, 0, 3);
  }
  hurt() {
    this.tone("square", 180, 60, 0.22, 0.35);
    this.noise(0.15, 0.4, "lowpass", 1200, 200);
  }
  perfect() {
    [660, 990, 1320].forEach((f, i) => this.tone("triangle", f, f, 0.25, 0.25, i * 0.06));
  }
  pickup() {
    this.tone("sine", 600, 1200, 0.12, 0.25);
  }
  rift() {
    this.tone("sine", 120, 420, 0.55, 0.3);
    this.tone("triangle", 840, 420, 0.35, 0.15, 0.08);
    this.noise(0.3, 0.22, "bandpass", 500, 2400, 0, 3);
  }
  swap() {
    this.tone("triangle", 300, 700, 0.08, 0.2);
    this.noise(0.06, 0.2, "highpass", 4000, 4000);
  }
  ultimate() {
    this.tone("sawtooth", 55, 440, 1.1, 0.35);
    this.tone("sine", 110, 880, 1.1, 0.35);
    this.noise(1.2, 0.4, "bandpass", 200, 6000, 0, 2);
  }
  wave() {
    [220, 330, 440].forEach((f, i) => this.tone("sawtooth", f, f, 0.5, 0.14, i * 0.14));
  }
  gameOver() {
    [330, 262, 196, 131].forEach((f, i) => this.tone("sawtooth", f, f * 0.95, 0.6, 0.2, i * 0.28));
  }
}

export const sfx = new Sfx();
