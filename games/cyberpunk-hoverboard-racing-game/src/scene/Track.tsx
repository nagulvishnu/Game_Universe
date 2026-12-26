/** Road, obstacles, coins and power-up pickups. All pooled into a handful of instanced draw calls. */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { ENVS, LANES, POWERS, envIndexAt, hash, hillAt } from "../game/config";
import { HALF_DEPTH } from "../game/generator";
import { world, type Obstacle, type Pickup } from "../game/runtime";
import { GEO, MAT, useBatch, type Batch } from "./batch";

interface Pens {
  s: Batch; // solid box
  g: Batch; // glowing box
  a: Batch; // additive translucent box
  cyl: Batch;
  ring: Batch;
  orb: Batch;
  gem: Batch;
  cone: Batch;
}

const TILE = 2;

function drawRoad(P: Pens, pd: number, draw: number) {
  const base = hillAt(pd);
  const k0 = Math.floor((pd - 14) / TILE);
  const rows = Math.ceil((draw + 14) / TILE);
  const gaps = world.obstacles.filter((o) => o.kind === "gap" || o.kind === "collapse");
  for (let k = k0; k < k0 + rows; k++) {
    const d = (k + 0.5) * TILE;
    const env = ENVS[envIndexAt(d)];
    const y = hillAt(d) - base;
    const pitch = Math.atan((hillAt(d + 1) - hillAt(d - 1)) / 2);
    const z = pd - d;
    for (let l = 0; l < 3; l++) {
      let drop = 0;
      let cracked = false;
      let hole = false;
      for (const o of gaps) {
        if (o.lane !== l || Math.abs(d - o.d) > HALF_DEPTH[o.kind]) continue;
        if (o.kind === "gap") hole = true;
        else {
          cracked = true;
          const t = Math.max(0, (48 - (o.d - pd)) / 26);
          drop = t * t * (5 + hash(k + l * 9) * 4);
        }
      }
      if (hole || drop > 14) continue;
      const wob = drop * 0.12;
      P.s.add(LANES[l], y - 0.2 - drop, z, 2.98, 0.4, TILE + 0.02, cracked ? "#4a2a1c" : env.road, 1, pitch + wob, 0, wob * (hash(k * 3 + l) - 0.5) * 3);
      if (cracked) P.g.add(LANES[l] + (hash(k + l) - 0.5), y + 0.02 - drop, z, 1.8, 0.02, 0.08, "#ff7a1a", 1.6, pitch, hash(k) * 2 - 1, 0);
    }
    // lane dividers
    if (k % 3 !== 0) for (const x of [-1.5, 1.5]) P.g.add(x, y + 0.015, z, 0.08, 0.02, TILE * 0.9, env.line, 0.9, pitch);
    // edge strips, rails and under-structure
    for (const x of [-4.6, 4.6]) {
      P.g.add(x, y + 0.03, z, 0.16, 0.05, TILE + 0.02, env.edge, 1.9, pitch);
      P.s.add(x * 1.1, y - 0.1, z, 0.35, 0.6, TILE + 0.02, "#1c2233", 1, pitch);
      if (k % 2 === 0) P.g.add(x * 1.14, y - 0.2, z, 0.05, 0.08, TILE, env.edge, 0.8, pitch);
    }
    P.s.add(0, y - 0.75, z, 7, 0.5, TILE + 0.02, "#0b0e17", 1, pitch);
    // forward-pointing chevrons
    if (k % 14 === 0) {
      for (const x of LANES) {
        P.g.add(x - 0.28, y + 0.02, z, 0.75, 0.02, 0.1, env.line, 0.55, 0, -0.65);
        P.g.add(x + 0.28, y + 0.02, z, 0.75, 0.02, 0.1, env.line, 0.55, 0, 0.65);
      }
    }
  }
  // warning strips around holes
  for (const o of gaps) {
    for (const e of [-1, 1]) {
      const d = o.d + e * (HALF_DEPTH[o.kind] + 0.35);
      P.g.add(LANES[o.lane], hillAt(d) - base + 0.04, pd - d, 2.7, 0.05, 0.3, "#ff8a1f", 2.2);
      P.a.add(LANES[o.lane], hillAt(d) - base + 0.35, pd - d, 2.7, 0.6, 0.05, "#ff6a00", 0.8);
    }
  }
}

function drawObstacle(P: Pens, o: Obstacle, y: number, z: number, t: number, rem: number) {
  const x = o.x;
  const off = o.disabled;
  const lit = off ? 0.12 : 1;
  const flick = 0.8 + Math.sin(t * 22 + o.seed * 9) * 0.2;
  switch (o.kind) {
    case "barrier": {
      P.s.add(x, y + 0.5, z, 2.3, 0.55, 0.45, "#353b52");
      P.g.add(x, y + 0.92, z, 2.35, 0.13, 0.5, "#ff9a1f", 2 * lit);
      for (let i = -2; i <= 2; i++) P.g.add(x + i * 0.42, y + 0.5, z + 0.24, 0.14, 0.55, 0.02, "#ffc93d", 1.1, 0, 0, -0.6);
      for (const s of [-1, 1]) P.s.add(x + s * 1.05, y + 0.2, z, 0.25, 0.45, 0.8, "#1b1f2e");
      break;
    }
    case "block": {
      P.s.add(x, y + 0.33, z, 2.3, 0.65, 1.3, "#c99a12");
      P.s.add(x - 0.5, y + 0.82, z, 1, 0.36, 1, "#3d3a35");
      P.s.add(x + 0.6, y + 0.82, z, 0.9, 0.36, 0.9, "#3d3a35");
      for (let i = -3; i <= 3; i++) P.s.add(x + i * 0.33, y + 0.33, z + 0.66, 0.14, 0.72, 0.02, "#111111", 1, 0, 0, 0.6);
      P.g.add(x, y + 1.04, z, 0.25, 0.12, 0.25, "#ffb000", t % 0.6 < 0.3 ? 3 : 0.6);
      break;
    }
    case "energywall": {
      for (const s of [-1, 1]) {
        P.s.add(x + s * 1.2, y + 1.9, z, 0.3, 3.8, 0.5, "#2b2030");
        P.g.add(x + s * 1.2, y + 3.9, z, 0.36, 0.25, 0.56, "#ff2b4e", 2.5 * lit);
      }
      if (!off) {
        P.a.add(x, y + 1.9, z, 2.1, 3.7, 0.08, "#ff1f55", 1.5 * flick);
        for (let i = 0; i < 4; i++) P.g.add(x, y + ((t * 1.4 + i * 0.95) % 3.6) + 0.1, z, 2.15, 0.06, 0.1, "#ff5a78", 2);
        P.g.add(x - 0.3, y + 1.9, z + 0.07, 0.12, 1.2, 0.02, "#ffffff", 1.4, 0, 0, 0.7);
        P.g.add(x + 0.3, y + 1.9, z + 0.07, 0.12, 1.2, 0.02, "#ffffff", 1.4, 0, 0, -0.7);
      }
      break;
    }
    case "laser": {
      for (const s of [-1, 1]) {
        P.s.add(x + s * 1.35, y + 1.7, z, 0.18, 3.4, 0.25, "#2e2a44");
        for (const h of [1.4, 2.0, 2.6]) P.g.add(x + s * 1.3, y + h, z, 0.2, 0.2, 0.3, "#ff2bd6", 2 * lit);
      }
      if (!off)
        for (const h of [1.4, 2.0, 2.6]) {
          P.g.add(x, y + h, z, 2.7, 0.07, 0.07, "#ff2bd6", 3 * flick);
          P.a.add(x, y + h, z, 2.7, 0.16, 0.16, "#ff2bd6", 0.7 * flick);
        }
      break;
    }
    case "roadblock": {
      P.s.add(x, y + 1.4, z, 2.3, 2.8, 1.1, "#3b2630");
      P.g.add(x, y + 2.85, z, 2.35, 0.14, 1.15, "#ff2b4e", 2.2);
      for (let i = -2; i <= 2; i++) P.g.add(x + i * 0.46, y + 0.55, z + 0.57, 0.18, 0.8, 0.02, "#ff3b3b", 1.3, 0, 0, -0.65);
      // X marker: go around
      for (const s of [-1, 1]) P.g.add(x, y + 1.85, z + 0.57, 0.16, 1.4, 0.02, "#ff2b4e", 2, 0, 0, s * 0.78);
      break;
    }
    case "container": {
      const c = ["#8a2f52", "#1f5f8b", "#7a4a12", "#3d2f7a"][Math.floor(o.seed * 4)];
      P.s.add(x, y + 1.65, z, 2.35, 3.2, 6, c);
      for (let i = -2; i <= 2; i++) P.s.add(x, y + 1.65, z + i * 1.15, 2.45, 3.05, 0.14, "#151826");
      for (const s of [-1, 1]) P.g.add(x + s * 1.18, y + 1.65, z + 3.02, 0.08, 3.2, 0.04, "#ff4d6d", 2);
      P.g.add(x, y + 3.27, z + 3.02, 2.4, 0.08, 0.04, "#ff4d6d", 2);
      for (const s of [-1, 1]) P.g.add(x, y + 1.7, z + 3.03, 0.14, 1.3, 0.02, "#ffffff", 0.9, 0, 0, s * 0.78);
      break;
    }
    case "collapsed": {
      P.s.add(x - 0.3, y + 1.1, z, 0.9, 2.9, 0.9, "#474b59", 1, 0.2, 0.4, 0.45);
      P.s.add(x + 0.4, y + 0.7, z + 0.3, 1.5, 1.4, 1.4, "#353846", 1, 0.3, o.seed * 3, -0.25);
      P.s.add(x, y + 2.3, z - 0.2, 2.6, 0.35, 0.6, "#565b6b", 1, 0, 0.2, -0.32);
      P.g.add(x, y + 2.52, z - 0.2, 2.6, 0.07, 0.65, "#ff3b3b", 1.8, 0, 0.2, -0.32);
      for (let i = 0; i < 4; i++) P.g.add(x + (hash(Math.floor(t * 12) + i) - 0.5) * 2, y + hash(i + Math.floor(t * 9)) * 2.4, z + 0.7, 0.07, 0.07, 0.07, "#ffb347", 3);
      break;
    }
    case "drone": {
      const fall = off ? 1.55 : 0;
      const h = y + 1.95 + Math.sin(t * 5 + o.seed * 7) * 0.13 - fall;
      P.orb.add(x, h, z, 1.5, 0.75, 1.2, "#59607a");
      P.s.add(x, h + 0.1, z, 2.2, 0.12, 0.25, "#2a2f42");
      for (const s of [-1, 1]) {
        P.ring.add(x + s * 1.05, h + 0.18, z, 0.75, 0.75, 1, "#ff3b6b", 2 * lit, Math.PI / 2);
        P.s.add(x + s * 1.05, h + 0.2, z, 0.72, 0.03, 0.08, "#aab4d4", 1, 0, off ? 0 : t * 30);
      }
      P.orb.add(x, h - 0.02, z + 0.58, 0.34, 0.34, 0.2, "#2a0008");
      P.g.add(x, h - 0.02, z + 0.69, 0.22, 0.12, 0.04, "#ff1744", 3 * lit);
      if (!off) P.a.add(x, y + 0.7, z, 0.18, 1.6, 0.18, "#ff1744", 0.9);
      break;
    }
    case "beam": {
      P.s.add(x, y + 0.15, z, 1.9, 0.3, 0.9, "#30283c");
      P.s.add(x, y + 3.5, z, 1.9, 0.35, 0.7, "#30283c");
      P.g.add(x, y + 3.75, z, 0.4, 0.15, 0.4, "#ff3b3b", t % 0.4 < 0.2 ? 3 * lit : 0.5);
      if (!off)
        for (const s of [-0.65, 0, 0.65]) {
          P.g.add(x + s, y + 1.8, z, 0.08, 3.1, 0.08, "#ff2b4e", 3 * flick);
          P.a.add(x + s, y + 1.8, z, 0.3, 3.1, 0.3, "#ff2b4e", flick);
        }
      break;
    }
    case "swing": {
      const sw = off ? 0 : Math.sin(t * 3.4 + o.seed * 6) * 0.55;
      for (const s of [-1, 1]) P.s.add(x + s * 1.4, y + 2.3, z, 0.14, 4.6, 0.2, "#4a3b2a");
      P.s.add(x, y + 4.6, z, 2.95, 0.24, 0.3, "#4a3b2a");
      P.s.add(x + sw * 0.5, y + 3.35, z, 0.14, 2.5, 0.14, "#8b93a8", 1, 0, 0, sw * 0.4);
      P.s.add(x + sw, y + 1.85, z, 1.7, 1.1, 0.6, "#5a4020", 1, 0, 0, sw * 0.25);
      P.g.add(x + sw, y + 1.36, z, 1.75, 0.11, 0.65, "#ff2bd6", 2.3 * lit, 0, 0, sw * 0.25);
      P.g.add(x + sw, y + 1.9, z + 0.32, 0.5, 0.5, 0.02, "#ffb000", 1.6 * lit, 0, 0, Math.PI / 4);
      break;
    }
    case "traffic": {
      const c = ["#c2185b", "#1565c0", "#ef6c00", "#6a1b9a", "#00897b"][Math.floor(o.seed * 5)];
      const h = y + Math.sin(t * 4 + o.seed * 5) * 0.08;
      P.s.add(x, h + 1, z, 2.2, 0.85, 3.9, c);
      P.s.add(x, h + 1.75, z - 0.35, 1.85, 0.75, 2, "#10131f");
      P.g.add(x, h + 2.17, z - 0.35, 1.5, 0.08, 1.6, c, 1.5);
      for (const s of [-1, 1]) {
        P.g.add(x + s * 0.75, h + 1.05, z + 1.97, 0.45, 0.2, 0.05, "#fff6d5", 3);
        P.g.add(x + s * 1.12, h + 0.8, z, 0.05, 0.1, 3.6, c, 2.2);
      }
      P.g.add(x, h + 0.5, z, 1.5, 0.08, 3, "#2ee6ff", 2);
      P.a.add(x, h + 0.3, z, 1.8, 0.3, 3.2, "#2ee6ff", 0.8);
      break;
    }
    case "train": {
      P.s.add(x, y + 1.85, z, 2.4, 3.4, 14, "#56617c");
      P.s.add(x, y + 0.25, z, 2.1, 0.3, 13.5, "#141824");
      P.g.add(x, y + 2.35, z + 7.02, 1.8, 0.8, 0.04, "#7dfce0", 1.3);
      for (const s of [-1, 1]) {
        P.g.add(x + s * 1.22, y + 2.3, z, 0.03, 0.75, 13, "#7dfce0", 1.4);
        P.g.add(x + s * 0.7, y + 0.95, z + 7.03, 0.4, 0.22, 0.04, "#fff6d5", 3.2);
        P.g.add(x + s * 1.22, y + 1.15, z, 0.03, 0.14, 14, "#ff2b4e", 2);
      }
      P.g.add(x, y + 1.5, z + 7.03, 2.3, 0.16, 0.04, "#ff2b4e", 2.2);
      break;
    }
    case "blade": {
      const a = off ? o.seed : t * 9;
      P.cyl.add(x, y + 0.3, z, 0.35, 0.6, 0.35, "#3a3f55");
      for (let i = 0; i < 3; i++) P.g.add(x, y + 0.62, z, 2.3, 0.09, 0.16, "#ff8a1f", 2.4 * lit, 0, a + (i * Math.PI) / 3);
      P.ring.add(x, y + 0.62, z, 2.3, 2.3, 2, "#ffd23f", 2 * lit, Math.PI / 2);
      P.cyl.add(x, y + 0.72, z, 0.5, 0.2, 0.5, "#c9d1e8");
      break;
    }
    case "platform": {
      P.s.add(x, y + 0.55, z, 2.4, 0.55, 2, "#3b4463");
      P.g.add(x, y + 0.86, z + 0.95, 2.45, 0.09, 0.14, "#ffb000", 2.4);
      P.g.add(x, y + 0.86, z - 0.95, 2.45, 0.09, 0.14, "#ffb000", 2.4);
      for (const s of [-1, 1]) {
        P.cyl.add(x + s * 0.8, y + 0.18, z, 0.5, 0.25, 0.5, "#171b29");
        P.a.add(x + s * 0.8, y + 0.05, z, 0.6, 0.12, 0.6, "#2ee6ff", 2);
      }
      break;
    }
    case "robot": {
      const w = off ? 0 : Math.sin(t * 8) * 0.14;
      const sink = off ? -0.5 : 0;
      for (const s of [-1, 1]) {
        P.s.add(x + s * 0.55, y + 0.55 + Math.max(0, s * w), z, 0.4, 1.1, 0.55, "#4a5068");
        P.s.add(x + s * 0.55, y + 0.1 + Math.max(0, s * w), z + 0.1, 0.6, 0.22, 0.85, "#23273a");
        P.s.add(x + s * 1.12, y + 1.55 + sink, z, 0.32, 1.25, 0.4, "#6d7590", 1, s * w * 2, 0, s * 0.15);
      }
      P.s.add(x, y + 1.75 + sink, z, 1.75, 1.3, 0.95, "#8a6418");
      P.g.add(x, y + 1.75 + sink, z + 0.49, 0.45, 0.45, 0.03, "#ff5a1f", 2.6 * lit, 0, 0, t * 2);
      P.s.add(x, y + 2.7 + sink, z, 0.85, 0.55, 0.7, "#3d4358");
      P.g.add(x, y + 2.74 + sink, z + 0.37, 0.6, 0.13, 0.03, "#ff1744", 3 * lit);
      break;
    }
    case "collapse": {
      for (const s of [-1, 1]) {
        P.g.add(x + s * 1.2, y + 1, pdz(z, 3.6), 0.1, 2, 0.1, "#ff8a1f", 0.8);
        P.g.add(x + s * 1.2, y + 2.1, pdz(z, 3.6), 0.3, 0.3, 0.3, "#ffb000", t % 0.4 < 0.2 ? 3 : 0.5);
      }
      break;
    }
    case "gap":
      break;
    case "ceiling": {
      P.s.add(x, y + 2.15, z, 3.02, 1.7, 8, "#242a3f");
      P.g.add(x, y + 1.33, z + 4.02, 3, 0.12, 0.05, "#ff2bd6", 2.6);
      for (let i = -1; i <= 1; i++) P.g.add(x, y + 1.28, z + i * 2.8, 2.2, 0.03, 0.14, "#2ee6ff", 2);
      P.g.add(x - 0.25, y + 2.1, z + 4.03, 0.55, 0.09, 0.02, "#ffd23f", 2, 0, 0, -0.7);
      P.g.add(x + 0.25, y + 2.1, z + 4.03, 0.55, 0.09, 0.02, "#ffd23f", 2, 0, 0, 0.7);
      if (o.lane !== 1) P.s.add(x + (o.lane === 0 ? -1.65 : 1.65), y + 1.5, z, 0.3, 3, 8, "#161b2b");
      break;
    }
    case "debris": {
      const h = Math.min(18, Math.max(0, rem - 30) * 0.4);
      const spin = h * 0.2;
      P.s.add(x - 0.3, y + 0.8 + h, z, 1.5, 1.5, 1.4, "#4d4650", 1, o.seed * 3 + spin, o.seed * 5, spin);
      P.s.add(x + 0.55, y + 0.6 + h * 1.15, z + 0.3, 1.1, 1.1, 1.1, "#625760", 1, spin, o.seed * 2, o.seed);
      P.s.add(x, y + 1.8 + h * 0.9, z - 0.2, 1, 1.1, 0.9, "#3b3540", 1, o.seed, spin, 0.5);
      P.g.add(x, y + 1.2 + h, z + 0.55, 0.9, 0.12, 0.6, "#ff5a1f", 2.2, o.seed, spin, 0.4);
      if (h > 0.2) {
        P.ring.add(x, y + 0.08, z, 2.2, 2.2, 3, "#ff2b4e", 2.5, Math.PI / 2);
        P.a.add(x, y + 4, z, 0.2, 8, 0.2, "#ff2b4e", 0.8);
      }
      break;
    }
    case "electric": {
      P.s.add(x, y + 0.04, z, 2.9, 0.08, 5.2, "#0d2a3a");
      for (const s of [-1, 1]) P.g.add(x, y + 0.13, z + s * 2.6, 2.9, 0.16, 0.18, "#ffe11a", 2);
      if (!off) {
        const f = Math.floor(t * 18) + o.id * 7;
        for (let i = 0; i < 9; i++) P.g.add(x + (hash(f + i) - 0.5) * 2.4, y + 0.12 + hash(f - i) * 0.18, z + (hash(f * 2 + i) - 0.5) * 4.8, 0.7, 0.04, 0.05, "#7df3ff", 3, 0, hash(f + i * 5) * 3.14, (hash(i + f * 3) - 0.5) * 0.8);
        P.a.add(x, y + 0.2, z, 2.8, 0.3, 5, "#2ee6ff", 0.7 * flick);
      }
      break;
    }
    case "narrow": {
      P.s.add(x, y + 1.8, z, 2.55, 3.6, 12, "#272f49");
      P.g.add(x, y + 3.63, z, 2.6, 0.08, 12, "#ff4d6d", 1.6);
      for (const s of [-1, 1]) P.g.add(x + s * 1.29, y + 1.1, z, 0.04, 0.16, 12, "#2ee6ff", 2);
      for (let i = 0; i < 3; i++) P.g.add(x, y + 0.8 + i * 0.8, z + 6.02, 1.7, 0.18, 0.04, "#ff4d6d", 2);
      break;
    }
  }
}
const pdz = (z: number, offset: number) => z + offset;

function drawCoins(P: Pens, pd: number, base: number, t: number) {
  for (const c of world.coins) {
    if (c.taken) continue;
    const z = pd - c.d;
    if (z < -world.drawDist) continue;
    const y = hillAt(c.d) - base + c.y;
    const a = t * 3.2 + c.d * 0.35;
    if (c.token) {
      P.gem.add(c.x, y, z, 0.85, 1.15, 0.85, "#ff4df0", 2.2, 0, a);
      P.ring.add(c.x, y, z, 1.4, 1.4, 1.4, "#7df3ff", 2.2, a * 0.7, a);
    } else {
      P.cyl.add(c.x, y, z, 0.6, 0.09, 0.6, "#ffc21a", 1.35, Math.PI / 2, 0, a);
      P.ring.add(c.x, y, z, 0.72, 0.72, 1.2, "#fff0a0", 1.8, 0, a);
    }
  }
}

function drawPickup(P: Pens, u: Pickup, y: number, z: number, t: number) {
  const x = LANES[u.lane];
  const c = POWERS[u.id].color;
  const h = y + 1.15 + Math.sin(t * 3) * 0.14;
  P.ring.add(x, h, z, 1.7, 1.7, 1.5, c, 2.4, 0, t * 2);
  P.ring.add(x, h, z, 1.45, 1.45, 1.5, c, 1.6, t * 2.6, 0.8);
  P.a.add(x, y + 3, z, 0.22, 6, 0.22, c, 0.9);
  P.ring.add(x, y + 0.08, z, 2, 2, 2, c, 1.6, Math.PI / 2);
  switch (u.id) {
    case "shield":
      P.orb.add(x, h, z, 0.8, 0.8, 0.8, c, 0.9);
      P.g.add(x, h, z + 0.4, 0.12, 0.45, 0.05, "#ffffff", 2);
      P.g.add(x, h, z + 0.4, 0.45, 0.12, 0.05, "#ffffff", 2);
      break;
    case "magnet":
      for (const s of [-1, 1]) {
        P.g.add(x + s * 0.27, h + 0.05, z, 0.2, 0.55, 0.2, c, 2);
        P.g.add(x + s * 0.27, h + 0.42, z, 0.21, 0.18, 0.21, "#ffffff", 1.6);
      }
      P.g.add(x, h - 0.27, z, 0.74, 0.2, 0.2, c, 2);
      break;
    case "boost":
      for (const k of [-0.22, 0.22]) P.cone.add(x, h + k, z, 0.6, 0.45, 0.3, c, 2.4);
      break;
    case "double":
      P.cyl.add(x - 0.18, h - 0.1, z, 0.6, 0.12, 0.6, c, 1.8, Math.PI / 2);
      P.cyl.add(x + 0.18, h + 0.12, z + 0.15, 0.6, 0.12, 0.6, "#ffe98a", 1.8, Math.PI / 2);
      break;
    case "emp":
      for (let i = 0; i < 3; i++) P.g.add(x, h, z, 0.9, 0.11, 0.11, c, 2.8, t * 4, 0, (i * Math.PI) / 3);
      P.orb.add(x, h, z, 0.42, 0.42, 0.42, "#ffffff", 1.8);
      break;
    case "slowmo":
      P.cone.add(x, h + 0.23, z, 0.55, 0.45, 0.55, c, 1.8, Math.PI);
      P.cone.add(x, h - 0.23, z, 0.55, 0.45, 0.55, c, 1.8);
      break;
    case "multi":
      P.gem.add(x, h, z, 0.5, 1.15, 0.5, c, 2.4, 0, t * 2);
      P.gem.add(x, h, z, 1.15, 0.5, 0.5, c, 2.4, 0, t * 2);
      break;
  }
}

export default function Track() {
  const s = useBatch(GEO.box, MAT.solid, 1500);
  const g = useBatch(GEO.box, MAT.glow, 2200);
  const a = useBatch(GEO.box, MAT.ghost, 250);
  const cyl = useBatch(GEO.cyl, MAT.glow, 260);
  const cylSolid = useBatch(GEO.cyl, MAT.solid, 80);
  const ring = useBatch(GEO.torus, MAT.glow, 320);
  const orb = useBatch(GEO.sphere, MAT.solid, 40);
  const gem = useBatch(GEO.octa, MAT.glow, 30);
  const cone = useBatch(GEO.cone, MAT.glow, 20);
  const pens = useMemo<Pens>(() => ({ s, g, a, cyl, ring, orb, gem, cone }), [s, g, a, cyl, ring, orb, gem, cone]);
  const group = useMemo(() => {
    const grp = new THREE.Group();
    [s, g, a, cyl, cylSolid, ring, orb, gem, cone].forEach((b) => grp.add(b.mesh));
    return grp;
  }, [s, g, a, cyl, cylSolid, ring, orb, gem, cone]);

  useFrame(() => {
    const all = [s, g, a, cyl, cylSolid, ring, orb, gem, cone];
    all.forEach((b) => b.begin());
    const pd = world.dist;
    const base = hillAt(pd);
    const t = world.time;
    drawRoad(pens, pd, world.drawDist);
    // obstacle cylinders are metallic, coin cylinders glow
    const obstaclePens = { ...pens, cyl: cylSolid };
    for (const o of world.obstacles) {
      const z = pd - o.cd;
      if (z < -world.drawDist) continue;
      drawObstacle(obstaclePens, o, hillAt(o.cd) - base, z, t, o.d - pd);
    }
    drawCoins(pens, pd, base, t);
    for (const u of world.pickups) if (!u.taken) drawPickup(pens, u, hillAt(u.d) - base, pd - u.d, t);
    all.forEach((b) => b.end());
  });

  return <primitive object={group} />;
}
