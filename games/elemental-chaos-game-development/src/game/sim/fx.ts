// Pooled, CPU-simulated effects. No rendering imports – the renderer reads these buffers.
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class Particles {
  max: number;
  head = 0;
  px: Float32Array; py: Float32Array; pz: Float32Array;
  vx: Float32Array; vy: Float32Array; vz: Float32Array;
  life: Float32Array; maxLife: Float32Array; size: Float32Array;
  cr: Float32Array; cg: Float32Array; cb: Float32Array; grav: Float32Array;
  constructor(max: number) {
    this.max = max;
    const f = () => new Float32Array(max);
    this.px = f(); this.py = f(); this.pz = f(); this.vx = f(); this.vy = f(); this.vz = f();
    this.life = f(); this.maxLife = f(); this.size = f(); this.cr = f(); this.cg = f(); this.cb = f(); this.grav = f();
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: [number, number, number], life: number, size: number, grav = 0) {
    const i = this.head;
    this.head = (this.head + 1) % this.max;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size;
    this.cr[i] = color[0]; this.cg[i] = color[1]; this.cb[i] = color[2]; this.grav[i] = grav;
  }
  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vy[i] -= this.grav[i] * dt;
      const d = 1 - 1.5 * dt;
      this.vx[i] *= d; this.vz[i] *= d;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (this.py[i] < 0.02 && this.grav[i] > 0) { this.py[i] = 0.02; this.vy[i] *= -0.3; }
    }
  }
}

export interface RingFx { x: number; y: number; z: number; color: string; r0: number; r1: number; t: number; dur: number; kind: "ring" | "telegraph" | "pillar" }
export interface ArcFx { ax: number; ay: number; az: number; bx: number; by: number; bz: number; color: string; t: number }
export interface NumFx { x: number; y: number; z: number; text: string; color: string; t: number; crit: boolean; big: boolean }

export class FxState {
  particles: Particles;
  rings: RingFx[] = [];
  arcs: ArcFx[] = [];
  numbers: NumFx[] = [];
  quality: number;
  constructor(max: number) {
    this.particles = new Particles(max);
    this.quality = max >= 3000 ? 1 : max >= 1500 ? 0.7 : 0.4;
  }
  burst(x: number, y: number, z: number, color: string, count: number, speed: number, life: number, size: number, grav = 0, up = 0) {
    const c = hexToRgb(color);
    const n = Math.max(1, Math.round(count * this.quality));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.3) * Math.PI * 0.8;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.spawn(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up, Math.sin(a) * Math.cos(e) * s, c, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), grav);
    }
  }
  trail(x: number, y: number, z: number, color: string, size: number, life = 0.35) {
    if (Math.random() > this.quality + 0.2) return;
    this.particles.spawn(x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6 + 0.2, (Math.random() - 0.5) * 0.6, hexToRgb(color), life, size);
  }
  ring(x: number, y: number, z: number, color: string, r0: number, r1: number, dur = 0.5, kind: RingFx["kind"] = "ring") {
    if (this.rings.length > 48) this.rings.shift();
    this.rings.push({ x, y, z, color, r0, r1, t: 0, dur, kind });
  }
  arc(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: string) {
    if (this.arcs.length > 40) this.arcs.shift();
    this.arcs.push({ ax, ay, az, bx, by, bz, color, t: 0.18 });
  }
  number(x: number, y: number, z: number, text: string, color: string, crit = false, big = false) {
    if (this.numbers.length > 40) this.numbers.shift();
    this.numbers.push({ x, y, z, text, color, t: 0.9, crit, big });
  }
  update(dt: number) {
    this.particles.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) { this.rings[i].t += dt; if (this.rings[i].t >= this.rings[i].dur) this.rings.splice(i, 1); }
    for (let i = this.arcs.length - 1; i >= 0; i--) { this.arcs[i].t -= dt; if (this.arcs[i].t <= 0) this.arcs.splice(i, 1); }
    for (let i = this.numbers.length - 1; i >= 0; i--) { const n = this.numbers[i]; n.t -= dt; n.y += dt * 1.8; if (n.t <= 0) this.numbers.splice(i, 1); }
  }
}
