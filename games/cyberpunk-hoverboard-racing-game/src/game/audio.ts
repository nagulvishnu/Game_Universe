/** Fully synthesised audio: no external assets required. */
import { boardById, type PowerId } from "./config";

let ctx: AudioContext | null = null;
let master: GainNode;
let musicBus: GainNode;
let sfxBus: GainNode;
let noise: AudioBuffer;
let engine: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode; wind: GainNode; windFilter: BiquadFilterNode; base: number } | null = null;
let vol = { music: 0.5, sfx: 0.7 };
let musicTimer = 0;
let nextNote = 0;
let step = 0;
let coinChain = 0;
let lastCoin = 0;

export function initAudio() {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.connect(comp);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master);
  sfxBus.connect(master);
  setVolumes(vol.music, vol.sfx);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  nextNote = ctx.currentTime + 0.1;
  musicTimer = window.setInterval(scheduleMusic, 60);
}

export function setVolumes(music: number, sfx: number) {
  vol = { music, sfx };
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(music * 0.55, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(sfx, ctx.currentTime, 0.05);
}

function tone(freq: number, dur: number, type: OscillatorType, peak: number, opts: { to?: number; at?: number; pan?: number; bus?: AudioNode; attack?: number; lp?: number } = {}) {
  if (!ctx) return;
  const t = opts.at ?? ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = o;
  if (opts.lp) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = opts.lp;
    node.connect(f);
    node = f;
  }
  node.connect(g);
  let out: AudioNode = g;
  if (opts.pan !== undefined && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, opts.pan));
    g.connect(p);
    out = p;
  }
  out.connect(opts.bus ?? sfxBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(dur: number, peak: number, from: number, to: number, opts: { at?: number; pan?: number; bus?: AudioNode; type?: BiquadFilterType } = {}) {
  if (!ctx) return;
  const t = opts.at ?? ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = opts.type ?? "bandpass";
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f);
  f.connect(g);
  if (opts.pan !== undefined && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, opts.pan));
    g.connect(p);
    p.connect(opts.bus ?? sfxBus);
  } else g.connect(opts.bus ?? sfxBus);
  s.start(t);
  s.stop(t + dur + 0.05);
}

export const sfx = {
  click: () => tone(720, 0.07, "square", 0.08, { to: 1100 }),
  lane: (dir: number) => burst(0.18, 0.12, 600, 2400, { pan: dir * 0.6 }),
  jump: () => {
    tone(180, 0.28, "sine", 0.22, { to: 620 });
    burst(0.3, 0.12, 400, 3000);
  },
  land: () => {
    tone(150, 0.2, "sine", 0.3, { to: 45 });
    burst(0.18, 0.14, 900, 120, { type: "lowpass" });
  },
  slide: () => burst(0.55, 0.18, 3000, 300),
  coin: (pan = 0) => {
    if (!ctx) return;
    coinChain = ctx.currentTime - lastCoin < 0.4 ? Math.min(coinChain + 1, 12) : 0;
    lastCoin = ctx.currentTime;
    const f = 988 * Math.pow(2, coinChain / 24);
    tone(f, 0.09, "square", 0.05, { pan });
    tone(f * 1.5, 0.18, "triangle", 0.1, { pan, at: ctx.currentTime + 0.045 });
  },
  token: () => {
    if (!ctx) return;
    [660, 880, 1320, 1760].forEach((f, i) => tone(f, 0.25, "triangle", 0.14, { at: ctx!.currentTime + i * 0.06 }));
  },
  power: (id: PowerId) => {
    if (!ctx) return;
    const root = { shield: 330, magnet: 294, double: 440, multi: 392, boost: 220, emp: 196, slowmo: 262 }[id];
    [1, 1.25, 1.5, 2].forEach((m, i) => tone(root * m, 0.3, "sawtooth", 0.08, { at: ctx!.currentTime + i * 0.05, lp: 2600 }));
  },
  boost: () => {
    tone(80, 1.1, "sawtooth", 0.2, { to: 620, lp: 1800, attack: 0.1 });
    burst(1.3, 0.25, 200, 5000);
  },
  shield: () => {
    tone(220, 0.6, "triangle", 0.2, { to: 880 });
    tone(330, 0.6, "sine", 0.15, { to: 1320 });
  },
  shieldBreak: () => {
    burst(0.45, 0.35, 6000, 600);
    tone(900, 0.4, "square", 0.12, { to: 100 });
  },
  emp: () => {
    tone(900, 1.0, "sawtooth", 0.25, { to: 30, lp: 2000 });
    burst(0.9, 0.3, 4000, 80, { type: "lowpass" });
  },
  slowmo: () => tone(600, 1.0, "sine", 0.25, { to: 90 }),
  crash: () => {
    burst(0.8, 0.6, 3000, 60, { type: "lowpass" });
    tone(160, 0.7, "sawtooth", 0.35, { to: 28 });
  },
  gameover: () => {
    if (!ctx) return;
    [440, 349, 294, 220].forEach((f, i) => tone(f, 0.55, "sawtooth", 0.12, { at: ctx!.currentTime + i * 0.22, lp: 1400 }));
  },
  flyby: (pan: number) => {
    burst(0.6, 0.14, 1800, 300, { pan });
    tone(520, 0.5, "sawtooth", 0.04, { to: 260, pan });
  },
  reward: () => {
    if (!ctx) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, "square", 0.06, { at: ctx!.currentTime + i * 0.08 }));
  },
};

/* ---------- engine hum ---------- */
export function startEngine(boardId: string) {
  if (!ctx) return;
  stopEngine();
  const { sound } = boardById(boardId);
  const a = ctx.createOscillator();
  const b = ctx.createOscillator();
  a.type = sound.wave;
  b.type = "sine";
  a.frequency.value = sound.base;
  b.frequency.value = sound.base * 2;
  b.detune.value = sound.detune;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 300;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  a.connect(filter);
  b.connect(filter);
  filter.connect(gain);
  gain.connect(sfxBus);
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 500;
  const wind = ctx.createGain();
  wind.gain.value = 0;
  src.connect(windFilter);
  windFilter.connect(wind);
  wind.connect(sfxBus);
  a.start();
  b.start();
  src.start();
  a.onended = () => src.stop();
  engine = { a, b, filter, gain, wind, windFilter, base: sound.base };
}

/** speed01: 0..1+, x: -1..1 lateral position for panning feel */
export function updateEngine(speed01: number, boosting: boolean, airborne: boolean) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  const f = engine.base * (1 + speed01 * 0.9 + (boosting ? 0.5 : 0) + (airborne ? 0.15 : 0));
  engine.a.frequency.setTargetAtTime(f, t, 0.15);
  engine.b.frequency.setTargetAtTime(f * 2.01, t, 0.15);
  engine.filter.frequency.setTargetAtTime(260 + speed01 * 600 + (boosting ? 900 : 0), t, 0.15);
  engine.gain.gain.setTargetAtTime(0.09, t, 0.2);
  engine.wind.gain.setTargetAtTime(0.015 + speed01 * 0.05 + (boosting ? 0.09 : 0), t, 0.2);
  engine.windFilter.frequency.setTargetAtTime(400 + speed01 * 900 + (boosting ? 1200 : 0), t, 0.2);
}

export function muteEngine() {
  if (!ctx || !engine) return;
  engine.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  engine.wind.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}

export function stopEngine() {
  if (!engine) return;
  muteEngine();
  const e = engine;
  engine = null;
  const stopAt = (ctx?.currentTime ?? 0) + 0.3;
  e.a.stop(stopAt);
  e.b.stop(stopAt);
}

/* ---------- synthwave sequencer ---------- */
const ROOTS = [45, 41, 48, 43]; // A F C G
const ARP = [0, 7, 12, 15, 19, 12, 7, 15];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function scheduleMusic() {
  if (!ctx || ctx.state !== "running") return;
  const len = 60 / 112 / 4;
  if (nextNote < ctx.currentTime - 0.3) nextNote = ctx.currentTime + 0.05;
  while (nextNote < ctx.currentTime + 0.2) {
    if (vol.music > 0.01) {
      const bar = Math.floor(step / 16) % 8;
      const root = ROOTS[bar % 4];
      const s = step % 16;
      const at = nextNote;
      if (s % 4 === 0) tone(130, 0.16, "sine", 0.5, { to: 42, at, bus: musicBus });
      if (s === 4 || s === 12) burst(0.14, 0.16, 2400, 1200, { at, bus: musicBus });
      if (s % 2 === 1) burst(0.04, 0.06, 9000, 7000, { at, bus: musicBus, type: "highpass" });
      if (s % 2 === 0) tone(mtof(root - 12 + (s % 8 === 6 ? 12 : 0)), len * 1.8, "sawtooth", 0.16, { at, bus: musicBus, lp: 520 });
      if (bar >= 2) {
        const minor = bar % 4 === 0;
        let n = ARP[(s + bar) % ARP.length];
        if (!minor && n === 15) n = 16;
        tone(mtof(root + 12 + n), len * 1.3, "square", 0.035, { at, bus: musicBus, lp: 2400, pan: Math.sin(step / 5) * 0.6 });
      }
      if (s === 0) [0, 7, bar % 4 === 0 ? 15 : 16].forEach((n) => tone(mtof(root + 12 + n), len * 15, "sawtooth", 0.028, { at, bus: musicBus, lp: 1100, attack: 0.3 }));
    }
    nextNote += len;
    step++;
  }
}

export function disposeAudio() {
  window.clearInterval(musicTimer);
}
