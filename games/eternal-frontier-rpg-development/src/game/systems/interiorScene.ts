import * as THREE from "three";
import { makeRng } from "../core/random";
import { box, cyl, disposeTree, merge, toon, ball, type Part } from "../render/geo";
import type { Collider, ServiceType } from "../render/structures";

export type InteriorKind = "house" | "shop" | "lighthouse";

export interface InteriorSpec {
  kind: InteriorKind;
  /** Shown as the place name while inside. */
  name: string;
  /** Decides the furniture and the layout. */
  seed: number;
  /** Wall colour, from the surrounding town. */
  wall: number;
  /** Trim and rug colour, from the surrounding town. */
  accent: number;
  /** Shops: the counter service run from inside. */
  service?: ServiceType;
}

/** Something the player can use inside: leave, speak at the counter, or read. */
export interface InteriorTarget {
  kind: "exit" | "counter" | "look";
  x: number;
  z: number;
  label: string;
  service?: ServiceType;
  text?: string;
}

/** Lighthouse geometry: a ramp winds once around the tower up to a gallery open to the sky. */
export const LIGHTHOUSE = { top: 8, rampIn: 2.4, rampOut: 5.4, tower: 6 };

const NOTES = [
  "A letter, half written: \"the harvest is late again, tell Mother not to worry...\"",
  "A sketch of a ship pinned to the wall, signed with a crooked star.",
  "A cup of cold tea and a book about the stars, open at the constellation of the hare.",
  "A calendar with every day crossed off except one, circled twice.",
  "A child's drawing of a dragon, labelled in careful letters: FRIEND.",
];

/** Whether an angle lies within `span` radians of the entrance (angle 0). */
function nearEntrance(a: number, span: number) {
  const d = Math.abs(((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  return d < span;
}

/** A room you can walk into: a house, a shop, or the lighthouse. Built like the dungeon scene. */
export class InteriorScene {
  scene = new THREE.Scene();
  colliders: Collider[] = [];
  targets: InteriorTarget[] = [];
  /** Where the player appears when they step in. */
  entry: [number, number] = [0, 0];
  private rng: () => number;

  constructor(public spec: InteriorSpec) {
    this.rng = makeRng(spec.seed);
    this.scene.background = new THREE.Color(0x1b1713);
    this.scene.add(new THREE.HemisphereLight(0xfff1dc, 0x4a3a2a, 1.3));
    const parts: Part[] = [];
    const glow: Part[] = [];
    if (spec.kind === "lighthouse") this.buildLighthouse(parts, glow);
    else this.buildRoom(parts, glow, spec.kind === "shop");
    this.scene.add(new THREE.Mesh(merge(parts), toon({ vertexColors: true })));
    if (glow.length) this.scene.add(new THREE.Mesh(merge(glow), new THREE.MeshBasicMaterial({ vertexColors: true })));
  }

  /** Height of the floor under (x, z). Only the lighthouse ramp rises. */
  floorAt(x: number, z: number): number {
    if (this.spec.kind !== "lighthouse") return 0;
    const r = Math.hypot(x, z);
    if (r < LIGHTHOUSE.rampIn) return LIGHTHOUSE.top;
    if (r <= LIGHTHOUSE.rampOut) {
      let a = Math.atan2(z, x);
      if (a < 0) a += Math.PI * 2;
      return (LIGHTHOUSE.top * a) / (Math.PI * 2);
    }
    return 0;
  }

  /** Interiors have no hazards; the engine calls this only so the dungeon hook stays uniform. */
  update(): boolean {
    return false;
  }

  dispose() {
    disposeTree(this.scene);
  }

  private wall(parts: Part[], color: number, x: number, z: number, w: number, d: number, h: number) {
    parts.push({ geo: box(w, h, d), color, pos: [x, h / 2, z] });
    this.colliders.push({ x, z, r: Math.hypot(w, d) / 2, hw: w / 2, hd: d / 2, rot: 0 });
  }

  private solid(parts: Part[], color: number, x: number, z: number, w: number, h: number, d: number, y = 0) {
    parts.push({ geo: box(w, h, d), color, pos: [x, y + h / 2, z] });
    this.colliders.push({ x, z, r: Math.hypot(w, d) / 2, hw: w / 2, hd: d / 2, rot: 0 });
  }

  private buildRoom(parts: Part[], glow: Part[], shop: boolean) {
    const W = shop ? 10 : 8, D = shop ? 8 : 7, H = shop ? 4.4 : 3.8;
    const { wall, accent } = this.spec;
    const t = 0.4, gap = 1.8;
    parts.push({ geo: box(W, 0.2, D), color: shop ? 0x8a6a48 : 0x9a7a5a, pos: [0, -0.1, 0] });
    parts.push({ geo: box(W + 0.4, 0.2, D + 0.4), color: wall, pos: [0, H + 0.1, 0] });
    this.wall(parts, wall, 0, -D / 2, W, t, H);
    this.wall(parts, wall, -W / 2, 0, t, D, H);
    this.wall(parts, wall, W / 2, 0, t, D, H);
    // front wall with a doorway in the middle
    this.wall(parts, wall, -(W / 4 + gap / 4), D / 2, W / 2 - gap / 2, t, H);
    this.wall(parts, wall, W / 4 + gap / 4, D / 2, W / 2 - gap / 2, t, H);
    parts.push({ geo: box(gap, H - 2.4, t), color: wall, pos: [0, 2.4 + (H - 2.4) / 2, D / 2] });
    for (const sx of [-1, 1]) parts.push({ geo: box(0.2, 2.4, t + 0.1), color: 0x5a3a24, pos: [sx * gap / 2, 1.2, D / 2] });
    // windows on the side walls
    glow.push({ geo: box(0.1, 1, 1.4), color: 0xffd28a, pos: [-W / 2 + 0.2, 1.8, 0] });
    glow.push({ geo: box(0.1, 1, 1.4), color: 0xffd28a, pos: [W / 2 - 0.2, 1.8, 0] });
    parts.push({ geo: box(3, 0.03, 2), color: accent, pos: [0, 0.02, 0.6] });

    if (shop) {
      // counter across the back, shelves behind it, barrels by the door
      this.solid(parts, accent, 0, -D / 2 + 2.2, 6, 1.1, 0.9, 0);
      const jars = [accent, 0xe8604c, 0x4d8fcb, 0xf2c14e, 0x6fae4a];
      for (const y of [1.6, 2.9]) {
        parts.push({ geo: box(W - 1.2, 0.15, 0.5), color: 0x6e4c34, pos: [0, y, -D / 2 + 0.4] });
        for (let x = -W / 2 + 1; x < W / 2 - 0.8; x += 0.9) {
          parts.push({ geo: cyl(0.14, 0.16, 0.4, 6), color: jars[Math.floor(this.rng() * jars.length)], pos: [x, y + 0.3, -D / 2 + 0.4] });
        }
      }
      for (const x of [W / 2 - 0.8, W / 2 - 1.6]) this.solid(parts, 0x7a5232, x, 1.5, 0.8, 1, 0.8, 0);
      glow.push({ geo: ball(0.25, 0), color: 0xffd28a, pos: [-W / 2 + 1, 3.2, 0] });
      this.colliders.push({ x: W / 2 - 1.2, z: 1.5, r: 0.8 });
      this.targets.push({ kind: "counter", x: 0, z: -D / 2 + 3.4, label: "Speak at the counter", service: this.spec.service });
    } else {
      // bed with a pillow at the head, a table and stool, and a chest
      this.solid(parts, 0x7a4a6a, -W / 2 + 1.5, -D / 2 + 1.5, 2.2, 0.6, 1.2, 0.2);
      parts.push({ geo: box(0.8, 0.2, 0.9), color: 0xfbf3df, pos: [-W / 2 + 0.9, 0.9, -D / 2 + 1.5] });
      this.solid(parts, 0x7a5232, 1.2, -0.6, 1.4, 0.8, 0.9, 0);
      parts.push({ geo: cyl(0.3, 0.3, 0.5, 8), color: 0x6e4c34, pos: [1.2, 0.25, 0.9] });
      this.colliders.push({ x: 1.2, z: 0.9, r: 0.35 });
      this.solid(parts, 0x6e4c34, W / 2 - 0.9, -D / 2 + 0.9, 1, 0.7, 0.6, 0);
      glow.push({ geo: ball(0.2, 0), color: 0xffd28a, pos: [1.2, 2.6, -0.6] });
      this.targets.push({ kind: "look", x: 1.2, z: 0.2, label: "Read the letters on the table", text: NOTES[Math.floor(this.rng() * NOTES.length)] });
    }
    this.entry = [0, D / 2 - 1.6];
    this.targets.push({ kind: "exit", x: 0, z: D / 2 - 0.7, label: "Step outside" });
  }

  private buildLighthouse(parts: Part[], glow: Part[]) {
    const { top, rampIn, rampOut, tower } = LIGHTHOUSE;
    const stone = 0xd9d4c8, dark = 0x7a7468, wood = 0x8a6a48, brass = 0xe8bd55;
    // the tower's base floor, and an outer wall with a gap at the entrance (angle 0)
    parts.push({ geo: cyl(tower, tower, 0.2, 32), color: dark, pos: [0, -0.1, 0] });
    const segs = 26, len = (Math.PI * 2 * tower) / segs + 0.3;
    for (let i = 0; i < segs; i++) {
      const a = ((i + 0.5) / segs) * Math.PI * 2;
      if (nearEntrance(a, 0.34)) continue;
      const x = Math.cos(a) * tower, z = Math.sin(a) * tower;
      const rot = -a - Math.PI / 2;
      parts.push({ geo: box(len, 10, 0.8), color: stone, pos: [x, 5, z], rot: [0, rot, 0] });
      this.colliders.push({ x, z, r: len / 2, hw: len / 2, hd: 0.4, rot });
    }
    // the ramp: one turn from the ground up to the gallery
    const N = 64;
    const verts: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, y = (top * i) / N;
      verts.push(Math.cos(a) * rampIn, y, Math.sin(a) * rampIn, Math.cos(a) * rampOut, y, Math.sin(a) * rampOut);
    }
    for (let i = 0; i < N; i++) {
      const a = 2 * i, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    const rampGeo = new THREE.BufferGeometry();
    rampGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    rampGeo.setIndex(idx);
    rampGeo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(rampGeo, toon({ color: wood, side: THREE.DoubleSide })));
    // a stone cliff at angle 0 separates the top of the ramp from its bottom
    this.colliders.push({ x: (rampIn + rampOut) / 2, z: 0, r: 1.5, hw: (rampOut - rampIn) / 2, hd: 0.2, rot: 0 });
    // the gallery floor, and a rail around it that is open where the ramp arrives
    parts.push({ geo: cyl(rampIn, rampIn, 0.3, 24), color: wood, pos: [0, top - 0.15, 0] });
    const rails = 14, rlen = (Math.PI * 2 * rampIn) / rails + 0.2;
    for (let i = 0; i < rails; i++) {
      const a = (i / rails) * Math.PI * 2;
      if (a > Math.PI * 2 - 0.8) continue;
      const x = Math.cos(a) * rampIn, z = Math.sin(a) * rampIn;
      const rot = -a - Math.PI / 2;
      parts.push({ geo: box(rlen, 1, 0.12), color: brass, pos: [x, top + 0.5, z], rot: [0, rot, 0] });
      this.colliders.push({ x, z, r: rlen / 2, hw: rlen / 2, hd: 0.2, rot });
    }
    // the lamp in the middle of the gallery
    parts.push({ geo: cyl(0.9, 1.1, 2.4, 10), color: brass, pos: [0, top + 1.2, 0] });
    this.colliders.push({ x: 0, z: 0, r: 1.1 });
    glow.push({ geo: ball(0.9, 1), color: 0xfff1b8, pos: [0, top + 3.1, 0] });
    this.entry = [4.2, 0.9];
    this.targets.push({ kind: "exit", x: 4.6, z: 2.0, label: "Step outside" });
    this.targets.push({ kind: "look", x: 0, z: 0, label: "Look out over the sea", text: "From the gallery the whole coast lies open: sand, reef, and the far grey line of the horizon." });
  }
}
