import * as THREE from "three";
import { ENV_ORDER, type CircuitDef, type EnvId, ENVS } from "./world-data";

export const STEP = 2;
const CELL = 40;

export interface Sample {
  x: number;
  y: number;
  z: number;
  heading: number; // yaw; forward = (sin h, 0, cos h). Unwrapped.
  curv: number; // positive = turning right
  slope: number; // dy/ds
  bank: number; // positive = right side lower
  env: EnvId;
  tunnel: boolean;
  bridge: boolean;
}

export interface RoadPoint extends Sample {}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class Track {
  samples: Sample[] = [];
  closed: boolean;
  length = 0;
  halfWidth: number;
  shoulder: number;
  private grid = new Map<string, number[]>();
  // open-road generator state
  private rng: () => number = Math.random;
  private gen = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0, kT: 0, slopeT: 0, left: 120, tunnel: 0, bridge: 0, sinceSpecial: 0, landing: false };
  private envMode: EnvId | "tour" = "highway";

  private constructor(closed: boolean, halfWidth: number, shoulder: number) {
    this.closed = closed;
    this.halfWidth = halfWidth;
    this.shoulder = shoulder;
  }

  static open(env: EnvId | "tour", seed: number, initialLength = 1600) {
    const t = new Track(false, 7.4, 2.6);
    t.rng = mulberry32(seed);
    t.envMode = env;
    t.ensure(initialLength);
    return t;
  }

  static circuit(def: CircuitDef) {
    const t = new Track(true, 7.2, 2.8);
    t.buildClosed(def.points, () => def.env, def.tunnel, def.bridge);
    return t;
  }

  static tour() {
    const t = new Track(true, 7.4, 6);
    const pts: [number, number, number][] = [];
    const n = 36;
    const rng = mulberry32(99);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 1250 + Math.sin(a * 5) * 170 + Math.sin(a * 9 + 1) * 70 + (rng() - 0.5) * 70;
      const mountain = i / n > 3 / 6 && i / n < 4 / 6;
      const y = (Math.sin(a * 6) + 1) * (mountain ? 16 : 3.5);
      pts.push([Math.sin(a) * r, Math.cos(a) * r, y]);
    }
    t.buildClosed(pts, (f) => ENV_ORDER[Math.min(5, Math.floor(f * 6))], [0.56, 0.595], [0.39, 0.42]);
    return t;
  }

  private buildClosed(points: [number, number, number][], env: (f: number) => EnvId, tunnel?: [number, number], bridge?: [number, number]) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, "centripetal");
    curve.arcLengthDivisions = 4000;
    const total = curve.getLength();
    const n = Math.round(total / STEP);
    const pts = curve.getSpacedPoints(n).slice(0, n);
    this.length = n * STEP;
    const headings: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n];
      const b = pts[(i + 1) % n];
      let h = Math.atan2(b.x - a.x, b.z - a.z);
      if (i > 0) {
        while (h - headings[i - 1] > Math.PI) h -= Math.PI * 2;
        while (h - headings[i - 1] < -Math.PI) h += Math.PI * 2;
      }
      headings.push(h);
    }
    const raw = headings.map((h, i) => {
      let dh = headings[(i + 1) % n] - h;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      return -dh / STEP;
    });
    const smooth = (arr: number[], w: number) =>
      arr.map((_, i) => {
        let s = 0;
        for (let j = -w; j <= w; j++) s += arr[(i + j + n) % n];
        return s / (w * 2 + 1);
      });
    const curv = smooth(raw, 4);
    const slope = smooth(pts.map((p, i) => (pts[(i + 1) % n].y - p.y) / STEP), 6);
    const bank = smooth(curv.map((k) => clamp(k * 3.2, -0.11, 0.11)), 8);
    for (let i = 0; i < n; i++) {
      const f = i / n;
      this.push({
        x: pts[i].x, y: pts[i].y, z: pts[i].z, heading: headings[i], curv: curv[i], slope: slope[i], bank: bank[i], env: env(f),
        tunnel: !!tunnel && f >= tunnel[0] && f <= tunnel[1],
        bridge: !!bridge && f >= bridge[0] && f <= bridge[1],
      });
    }
  }

  private push(s: Sample) {
    const i = this.samples.push(s) - 1;
    if (i % 3 === 0) {
      const key = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`;
      let list = this.grid.get(key);
      if (!list) this.grid.set(key, (list = []));
      list.push(i);
    }
  }

  envAtDistance(s: number): EnvId {
    if (this.envMode === "tour") return ENV_ORDER[Math.floor(Math.max(0, s) / 2200) % ENV_ORDER.length];
    return this.envMode;
  }

  /** Extend an open road until it reaches distance s. */
  ensure(s: number) {
    if (this.closed) return;
    const g = this.gen;
    const rng = this.rng;
    while (this.length < s) {
      const dist = this.length;
      const env = this.envAtDistance(dist);
      if (g.left <= 0) {
        const twisty = env === "mountain" ? 1.8 : env === "coast" ? 1.2 : env === "country" ? 1.1 : env === "city" ? 0.7 : 0.75;
        const r = rng();
        let radius = 0;
        if (r > 0.34) radius = r > 0.85 ? 90 + rng() * 60 : 180 + rng() * 320;
        let k = radius ? (1 / radius) * Math.min(1.3, twisty) * (rng() < 0.5 ? -1 : 1) : 0;
        // keep the road heading broadly "north" so it never loops into itself
        if (g.h > 0.75) k = Math.abs(k || 0.005);
        if (g.h < -0.75) k = -Math.abs(k || 0.005);
        g.kT = k;
        g.left = radius && radius < 150 ? 70 + rng() * 60 : 90 + rng() * 200;
        const hill = env === "mountain" ? 0.1 : env === "country" ? 0.065 : env === "coast" ? 0.045 : env === "city" ? 0.012 : env === "desert" ? 0.05 : 0.03;
        let slope = rng() < 0.4 ? 0 : (rng() * 2 - 1) * hill;
        if (g.y > 45) slope = -Math.abs(slope) - 0.02;
        if (g.y < 2) slope = Math.abs(slope);
        g.slopeT = slope;
        if (env === "desert") {
          // deliberate jump crest: a short ramp followed by a falling landing
          if (g.landing) {
            g.slopeT = -0.07;
            g.left = 80;
            g.landing = false;
          } else if (dist > 400 && rng() < 0.3 && g.y < 35) {
            g.slopeT = 0.085;
            g.left = 60;
            g.kT = 0;
            g.landing = true;
          }
        }
        if (dist > 500 && g.sinceSpecial > 700 && rng() < 0.3) {
          if ((env === "highway" || env === "mountain") && rng() < 0.55) g.tunnel = 160 + rng() * 140;
          else if (env !== "desert") g.bridge = 120 + rng() * 100;
          g.sinceSpecial = 0;
        }
      }
      // ease toward targets so curves & hills are always continuous
      g.k += clamp(g.kT - g.k, -0.00022 * STEP, 0.00022 * STEP);
      // desert dunes have sharper crests that can launch a fast vehicle
      const crest = env === "desert" ? 0.0055 : 0.0022;
      g.slope += clamp(g.slopeT - g.slope, -crest * STEP, crest * STEP);
      if (g.h > 1.1 && g.k < 0.004) g.k += 0.0006;
      if (g.h < -1.1 && g.k > -0.004) g.k -= 0.0006;
      this.push({
        x: g.x, y: g.y, z: g.z, heading: g.h, curv: g.k, slope: g.slope, bank: clamp(g.k * 6, -0.07, 0.07), env,
        tunnel: g.tunnel > 0, bridge: g.bridge > 0,
      });
      g.x += Math.sin(g.h) * STEP;
      g.z += Math.cos(g.h) * STEP;
      g.y += g.slope * STEP;
      g.h -= g.k * STEP;
      g.left -= STEP;
      g.sinceSpecial += STEP;
      g.tunnel -= STEP;
      g.bridge -= STEP;
      this.length += STEP;
    }
  }

  wrap(s: number) {
    if (!this.closed) return Math.max(0, s);
    return ((s % this.length) + this.length) % this.length;
  }

  sample(i: number): Sample {
    const n = this.samples.length;
    if (this.closed) return this.samples[((i % n) + n) % n];
    return this.samples[clamp(i, 0, n - 1)];
  }

  /** Interpolated road centre at distance s. */
  at(s: number, out: RoadPoint = {} as RoadPoint): RoadPoint {
    if (!this.closed && s + 20 > this.length) this.ensure(s + 200);
    const w = this.wrap(s) / STEP;
    const i = Math.floor(w);
    const f = w - i;
    const a = this.sample(i);
    const b = this.sample(i + 1);
    let dh = b.heading - a.heading;
    if (Math.abs(dh) > Math.PI) dh -= Math.round(dh / (Math.PI * 2)) * Math.PI * 2;
    out.x = a.x + (b.x - a.x) * f;
    out.y = a.y + (b.y - a.y) * f;
    out.z = a.z + (b.z - a.z) * f;
    out.heading = a.heading + dh * f;
    out.curv = a.curv + (b.curv - a.curv) * f;
    out.slope = a.slope + (b.slope - a.slope) * f;
    out.bank = a.bank + (b.bank - a.bank) * f;
    out.env = a.env;
    out.tunnel = a.tunnel;
    out.bridge = a.bridge;
    return out;
  }

  /** World position for road coordinates (distance, lateral offset to the right). */
  place(s: number, d: number, out: THREE.Vector3, lift = 0) {
    const p = this.at(s, tmp);
    out.set(p.x - Math.cos(p.heading) * d, p.y - d * p.bank + lift, p.z + Math.sin(p.heading) * d);
    return p;
  }

  /** Highest allowed terrain height at (x,z) so terrain never buries any piece of road. Also returns distance to road. */
  clearance(x: number, z: number) {
    let limit = Infinity;
    let dist = Infinity;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const list = this.grid.get(`${cx + i},${cz + j}`);
        if (!list) continue;
        for (const k of list) {
          const s = this.samples[k];
          const dd = Math.hypot(s.x - x, s.z - z);
          if (dd < dist) dist = dd;
          const l = s.y - 0.35 - Math.abs(s.bank) * this.halfWidth + Math.max(0, dd - this.halfWidth - 9) * 0.75;
          if (l < limit) limit = l;
        }
      }
    return { limit, dist };
  }

  theme(s: number) {
    return ENVS[this.at(s, tmp2).env];
  }
}

const tmp = {} as RoadPoint;
const tmp2 = {} as RoadPoint;
