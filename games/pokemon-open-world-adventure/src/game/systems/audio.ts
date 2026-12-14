import { useGame } from '../store';
import { rt } from '../rt';

let ctx: AudioContext | null = null;
let master: GainNode, sfxG: GainNode, musG: GainNode, ambG: GainNode;
let noise: AudioBuffer | null = null;
let ambSrc: AudioBufferSourceNode | null = null, ambFilter: BiquadFilterNode | null = null, ambGain: GainNode | null = null;
let musicT = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
  } catch { return; }
  master = ctx.createGain(); sfxG = ctx.createGain(); musG = ctx.createGain(); ambG = ctx.createGain();
  sfxG.connect(master); musG.connect(master); ambG.connect(master); master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  ambSrc = ctx.createBufferSource(); ambSrc.buffer = noise; ambSrc.loop = true;
  ambFilter = ctx.createBiquadFilter(); ambFilter.type = 'lowpass'; ambFilter.frequency.value = 600;
  ambGain = ctx.createGain(); ambGain.gain.value = 0.05;
  ambSrc.connect(ambFilter); ambFilter.connect(ambGain); ambGain.connect(ambG); ambSrc.start();
  applyVolumes();
}
export function applyVolumes() {
  if (!ctx) return;
  const s = useGame.getState().settings;
  master.gain.value = s.master; sfxG.gain.value = s.sfx; musG.gain.value = s.music * 0.5; ambG.gain.value = s.amb;
}
type SfxAt = { x: number; y: number; z: number };
let sfxVolMul = 1;
function sfxAtten(at?: SfxAt) {
  if (!ctx || !at) return 1;
  const p = rt.player;
  if (!p) return 1;
  const dx = at.x - p.pos.x, dy = (at.y - p.pos.y) * 0.5, dz = at.z - p.pos.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return dist < 6 ? 1 : Math.max(0.12, Math.min(1, 1 / (1 + (dist - 6) * 0.045)));
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, delay = 0, dest?: AudioNode) {
  if (!ctx) return;
  const v = vol * sfxVolMul;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest ?? sfxG); o.start(t); o.stop(t + dur + 0.05);
}
function burstNoise(dur: number, f0: number, f1: number, vol = 0.2, delay = 0) {
  if (!ctx || !noise) return;
  const v = vol * sfxVolMul;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(Math.max(0.0001, v), t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
export type Sfx = 'hit' | 'crit' | 'fire' | 'water' | 'leaf' | 'zap' | 'swing' | 'jump' | 'land' | 'pick' | 'ui' | 'evolve' | 'capture' | 'shake' | 'caught' | 'roar' | 'dodge' | 'switch' | 'quest' | 'mega' | 'boom' | 'cry' | 'hurt' | 'heal' | 'ice' | 'wing';
export function sfx(n: Sfx, pitch = 1, at?: { x: number; y: number; z: number }) {
  if (!ctx) return;
  sfxVolMul = sfxAtten(at);
  switch (n) {
    case 'hit': burstNoise(0.12, 900 * pitch, 200, 0.3); tone(140 * pitch, 0.1, 'square', 0.15, -60); break;
    case 'crit': burstNoise(0.2, 1800, 200, 0.4); tone(300, 0.15, 'sawtooth', 0.2, -200); break;
    case 'fire': burstNoise(0.4, 600, 1600, 0.2); tone(110, 0.4, 'sawtooth', 0.06, 40); break;
    case 'water': burstNoise(0.35, 1500, 700, 0.18); break;
    case 'leaf': burstNoise(0.18, 3000, 4500, 0.12); tone(600, 0.1, 'triangle', 0.06, 300); break;
    case 'zap': tone(900, 0.2, 'sawtooth', 0.12, -700); burstNoise(0.12, 4000, 2000, 0.2); break;
    case 'ice': tone(1400, 0.3, 'triangle', 0.1, -500); break;
    case 'swing': burstNoise(0.14, 500, 2000, 0.12); break;
    case 'jump': tone(300, 0.15, 'sine', 0.1, 300); break;
    case 'land': burstNoise(0.08, 300, 100, 0.12); break;
    case 'wing': burstNoise(0.18, 400, 900, 0.07); break;
    case 'pick': tone(880, 0.1, 'triangle', 0.14); tone(1320, 0.15, 'triangle', 0.14, 0, 0.08); break;
    case 'ui': tone(660, 0.06, 'triangle', 0.1); break;
    case 'heal': tone(523, 0.15, 'sine', 0.14); tone(659, 0.15, 'sine', 0.14, 0, 0.1); tone(784, 0.25, 'sine', 0.14, 0, 0.2); break;
    case 'evolve': for (let i = 0; i < 8; i++) tone(330 * Math.pow(1.122, i * 2), 0.5, 'triangle', 0.14, 0, i * 0.28); break;
    case 'mega': for (let i = 0; i < 6; i++) tone(220 * Math.pow(1.26, i), 0.6, 'sawtooth', 0.08, 80, i * 0.18); burstNoise(1.4, 200, 3000, 0.25, 0.4); break;
    case 'capture': tone(500, 0.2, 'square', 0.1, -300); break;
    case 'shake': tone(220, 0.08, 'square', 0.12); tone(180, 0.08, 'square', 0.12, 0, 0.1); break;
    case 'caught': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, 0, i * 0.12)); break;
    case 'roar': tone(90, 1, 'sawtooth', 0.22, -30); tone(130, 1, 'square', 0.1, -50); burstNoise(0.9, 400, 100, 0.25); break;
    case 'dodge': burstNoise(0.12, 2000, 600, 0.12); break;
    case 'switch': tone(700, 0.12, 'triangle', 0.14, 500); break;
    case 'quest': [392, 523, 659].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, 0, i * 0.1)); break;
    case 'boom': burstNoise(0.9, 800, 50, 0.5); tone(60, 0.7, 'sine', 0.4, -30); break;
    case 'cry': tone(500 * pitch, 0.25, 'triangle', 0.12, 250 * pitch); tone(700 * pitch, 0.2, 'sine', 0.08, -100, 0.1); break;
    case 'hurt': tone(220, 0.2, 'sawtooth', 0.14, -120); break;
  }
  sfxVolMul = 1;
}
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17];
export function updateAudio(dt: number) {
  if (!ctx) return;
  const s = useGame.getState();
  const p = rt.player;
  const w = rt.weather;
  const under = rt.cam.under;
  if (ambFilter && ambGain && p) {
    const alt = Math.max(0, p.pos.y - 30);
    const base = under ? 250 : rt.region === 'azure' || p.pos.y < 3 ? 900 : 500 + alt * 6;
    ambFilter.frequency.value += (base + w.k * 800 - ambFilter.frequency.value) * Math.min(1, dt * 2);
    const target = (under ? 0.04 : 0.025 + Math.min(0.12, alt * 0.0006) + w.k * 0.09 + (rt.region === 'azure' ? 0.05 : 0));
    ambGain.gain.value += (target - ambGain.gain.value) * Math.min(1, dt * 2);
  }
  musicT -= dt;
  if (musicT <= 0 && s.screen === 'play') {
    const calm = !(rt.siege || rt.target);
    musicT = calm ? 2.4 + Math.random() * 2.5 : 0.5;
    const root = rt.region === 'flame' ? 110 : rt.region === 'azure' ? 147 : rt.region === 'skylands' ? 174 : rt.region === 'metropolis' ? 131 : 123;
    const night = rt.time > 19 || rt.time < 5;
    const n = SCALE[Math.floor(Math.random() * 8)] - (night ? 12 : 0);
    const f = root * Math.pow(2, n / 12) * 2;
    if (musG) {
      tone(f, calm ? 2.6 : 0.5, calm ? 'sine' : 'triangle', calm ? 0.12 : 0.12, 0, 0, musG);
      if (calm && Math.random() < 0.5) tone(f * 1.5, 3, 'sine', 0.05, 0, 0.3, musG);
      if (!calm) tone(root, 0.6, 'sawtooth', 0.04, 0, 0, musG);
    }
  }
}
