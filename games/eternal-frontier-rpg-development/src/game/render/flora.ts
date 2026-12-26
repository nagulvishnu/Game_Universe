import * as THREE from "three";
import { makeRng, type Rng } from "../core/random";
import type { FloraKind } from "../world/biomes";
import { ball, box, cone, cyl, merge, type Part } from "./geo";

export const FLORA_COLLIDER: Record<FloraKind, number> = {
  oak: 0.55, pine: 0.5, birch: 0.35, snowpine: 0.5, palm: 0.4, cactus: 0.5, deadtree: 0.4, emberTree: 0.5,
  crystal: 0.8, blossom: 0.45, giant: 2.3, rock: 1.0, bush: 0, flower: 0, mushroom: 0.3, fern: 0,
};

function lumpy(r: number, rng: Rng, detail = 1) {
  const g = ball(r, detail);
  const p = g.attributes.position;
  const seed = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + Math.sin(x * 4.1 + seed) * Math.cos(y * 3.7 + seed) * Math.sin(z * 4.9) * 0.28;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

function crown(rng: Rng, colors: number[], y: number, spread: number, size: number, count: number): Part[] {
  return Array.from({ length: count }, (_, i) => {
    const a = rng() * Math.PI * 2;
    const d = i === 0 ? 0 : spread * (0.45 + rng() * 0.6);
    return {
      geo: lumpy(size * (i === 0 ? 1.2 : 0.65 + rng() * 0.35), rng),
      color: colors[i % colors.length],
      pos: [Math.cos(a) * d, y + (i === 0 ? size * 0.5 : (rng() - 0.3) * size * 1.3), Math.sin(a) * d] as [number, number, number],
      scale: [1, 0.78, 1] as [number, number, number],
      sway: 0.35 + rng() * 0.2,
    };
  });
}

function pine(rng: Rng, leaf: number[], trunk: number, cap?: number): Part[] {
  const parts: Part[] = [{ geo: cyl(0.18, 0.4, 3), color: trunk, pos: [0, 1.5, 0] }];
  for (let i = 0; i < 4; i++) {
    const r = 2.5 - i * 0.48 + rng() * 0.3;
    const y = 2.8 + i * 1.45;
    parts.push({ geo: cone(r, 2.3, 8), color: leaf[i % leaf.length], pos: [0, y, 0], rot: [0, rng() * 3, 0], sway: 0.12 + i * 0.1 });
    if (cap) parts.push({ geo: cone(r * 0.62, 1.1, 8), color: cap, pos: [0, y + 0.66, 0], sway: 0.12 + i * 0.1 });
  }
  return parts;
}

function build(kind: FloraKind, variant: number): THREE.BufferGeometry {
  const rng = makeRng(variant * 977 + kind.length * 131 + kind.charCodeAt(0));
  const parts: Part[] = [];
  switch (kind) {
    case "oak":
      parts.push({ geo: cyl(0.25, 0.55, 4), color: 0x6b4a32, pos: [0, 2, 0] });
      parts.push({ geo: cyl(0.1, 0.18, 2.2), color: 0x6b4a32, pos: [0.7, 3.6, 0], rot: [0, 0, -0.8] });
      parts.push(...crown(rng, [0x4fae45, 0x6cc650, 0x3f9243], 4.4, 1.9, 1.7, 6));
      break;
    case "giant":
      parts.push({ geo: cyl(1.3, 2.6, 14, 9), color: 0x5a3f2e, pos: [0, 7, 0] });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rng();
        parts.push({ geo: cone(0.8, 4.5, 5), color: 0x5a3f2e, pos: [Math.cos(a) * 2.1, 1.3, Math.sin(a) * 2.1], rot: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55] });
      }
      parts.push(...crown(rng, [0x2f7a46, 0x48985a, 0x25633e], 14, 6, 4.4, 8));
      break;
    case "blossom":
      parts.push({ geo: cyl(0.18, 0.42, 3.6), color: 0x5d4038, pos: [0, 1.8, 0], rot: [0, 0, 0.08] });
      parts.push(...crown(rng, [0xffa9c8, 0xffc4da, 0xf28ab5], 3.8, 1.7, 1.45, 6));
      break;
    case "birch":
      parts.push({ geo: cyl(0.16, 0.26, 5.6), color: 0xe8e4d6, pos: [0, 2.8, 0] });
      for (let i = 0; i < 4; i++) parts.push({ geo: box(0.36, 0.09, 0.36), color: 0x3b3a38, pos: [0, 0.8 + i * 1.15 + rng() * 0.4, 0] });
      parts.push(...crown(rng, [0xa8d65a, 0xc4e46b], 5.2, 1.1, 1.2, 5));
      break;
    case "pine":
      parts.push(...pine(rng, [0x2f7d52, 0x388d59], 0x5b3f2c));
      break;
    case "snowpine":
      parts.push(...pine(rng, [0x35666a, 0x3f7577], 0x4a382d, 0xf2f8ff));
      break;
    case "palm": {
      let x = 0;
      for (let i = 0; i < 6; i++) {
        x += i * 0.06;
        parts.push({ geo: cyl(0.2, 0.26, 1.1), color: i % 2 ? 0x9a7145 : 0x86603a, pos: [x, 0.5 + i, 0], rot: [0, 0, -i * 0.055], sway: i * 0.03 });
      }
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
        parts.push({ geo: cone(0.55, 3.4, 4), color: i % 2 ? 0x4cb355 : 0x3b9a4b, pos: [x + Math.cos(a) * 1.5, 6.1, Math.sin(a) * 1.5], rot: [Math.sin(a) * 1.85, 0, -Math.cos(a) * 1.85], scale: [1, 1, 0.3], sway: 0.6 });
      }
      break;
    }
    case "cactus":
      parts.push({ geo: cyl(0.4, 0.46, 3.6), color: 0x4f9c5c, pos: [0, 1.8, 0] });
      parts.push({ geo: ball(0.4), color: 0x4f9c5c, pos: [0, 3.6, 0] });
      for (const side of [-1, 1]) {
        const y = 1.4 + rng() * 0.9;
        parts.push({ geo: cyl(0.22, 0.22, 0.9), color: 0x458a52, pos: [side * 0.7, y, 0], rot: [0, 0, Math.PI / 2] });
        parts.push({ geo: cyl(0.22, 0.24, 1.3), color: 0x458a52, pos: [side * 1.1, y + 0.65, 0] });
        parts.push({ geo: ball(0.22), color: 0xff8fb0, pos: [side * 1.1, y + 1.35, 0] });
      }
      break;
    case "deadtree":
    case "emberTree": {
      const c = kind === "deadtree" ? 0x6d5d50 : 0x2b2023;
      parts.push({ geo: cyl(0.15, 0.45, 4.4), color: c, pos: [0, 2.2, 0] });
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + rng();
        parts.push({ geo: cyl(0.04, 0.14, 2.1, 5), color: c, pos: [Math.cos(a) * 0.65, 2.6 + i * 0.55, Math.sin(a) * 0.65], rot: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], sway: 0.1 });
        if (kind === "emberTree") parts.push({ geo: ball(0.22, 0), color: 0xff7a2f, pos: [Math.cos(a) * 1.45, 3.2 + i * 0.55, Math.sin(a) * 1.45], sway: 0.2 });
      }
      break;
    }
    case "crystal":
      for (let i = 0; i < 5; i++) {
        const a = rng() * Math.PI * 2, d = i ? 0.5 + rng() * 0.7 : 0, h = i ? 1.2 + rng() * 2 : 4.2;
        const c = [0x8fe9ff, 0xc59bff, 0x78a8ff][i % 3];
        const rot: [number, number, number] = [Math.sin(a) * d * 0.45, rng(), -Math.cos(a) * d * 0.45];
        parts.push({ geo: cyl(0.3 + h * 0.06, 0.4 + h * 0.07, h, 6), color: c, pos: [Math.cos(a) * d, h / 2 - 0.2, Math.sin(a) * d], rot });
        parts.push({ geo: cone(0.3 + h * 0.06, h * 0.35, 6), color: 0xe6fbff, pos: [Math.cos(a) * d * (1 + h * 0.2), h * 1.13 - 0.2, Math.sin(a) * d * (1 + h * 0.2)], rot });
      }
      break;
    case "rock":
      parts.push({ geo: lumpy(1.1, rng), color: 0x8d8b84, pos: [0, 0.35, 0], scale: [1.2, 0.75, 1] });
      parts.push({ geo: lumpy(0.55, rng, 0), color: 0xa19d92, pos: [1, 0.15, 0.3] });
      parts.push({ geo: lumpy(0.7, rng), color: 0x6fa05a, pos: [-0.1, 0.9, 0], scale: [1, 0.25, 0.9] });
      break;
    case "bush":
      for (let i = 0; i < 4; i++)
        parts.push({ geo: lumpy(0.5 + rng() * 0.2, rng), color: i % 2 ? 0x57a848 : 0x438c42, pos: [(rng() - 0.5) * 1.1, 0.35, (rng() - 0.5) * 1.1], sway: 0.08 });
      break;
    case "flower": {
      const hues = [0xffd54a, 0xff7fa8, 0xbfa2ff, 0xffffff, 0x7fc8ff];
      const hue = hues[variant % hues.length];
      for (let i = 0; i < 8; i++) {
        const x = (rng() - 0.5) * 1.8, z = (rng() - 0.5) * 1.8, h = 0.3 + rng() * 0.3;
        parts.push({ geo: cyl(0.02, 0.02, h, 3), color: 0x3f8f3f, pos: [x, h / 2, z], sway: 0.12 });
        parts.push({ geo: ball(0.1, 0), color: hue, pos: [x, h, z], scale: [1, 0.5, 1], sway: 0.15 });
      }
      break;
    }
    case "mushroom":
      for (let i = 0; i < 3; i++) {
        const x = i * 0.6 - 0.6, z = (rng() - 0.5) * 0.8, h = i === 1 ? 1.4 : 0.55;
        parts.push({ geo: cyl(h * 0.1, h * 0.15, h), color: 0xe9e1ee, pos: [x, h / 2, z] });
        parts.push({ geo: ball(h * 0.45), color: i % 2 ? 0x8f7cff : 0x4fd2d8, pos: [x, h, z], scale: [1, 0.55, 1] });
      }
      break;
    case "fern":
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        parts.push({ geo: cone(0.22, 1.5, 4), color: i % 2 ? 0x3f9a55 : 0x55b066, pos: [Math.cos(a) * 0.5, 0.45, Math.sin(a) * 0.5], rot: [Math.sin(a) * 0.95, 0, -Math.cos(a) * 0.95], scale: [1, 1, 0.3], sway: 0.18 });
      }
      break;
  }
  return merge(parts);
}

const cache = new Map<string, THREE.BufferGeometry>();
export const FLORA_VARIANTS = 3;

export function floraGeometry(kind: FloraKind, variant: number): THREE.BufferGeometry {
  const key = `${kind}:${variant}`;
  let g = cache.get(key);
  if (!g) {
    g = build(kind, variant);
    cache.set(key, g);
  }
  return g;
}
