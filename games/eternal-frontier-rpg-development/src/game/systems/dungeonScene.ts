import * as THREE from "three";
import { hashString, makeRng } from "../core/random";
import { ball, box, cone, cyl, disposeTree, merge, toon, type Part } from "../render/geo";
import type { Collider } from "../render/structures";
import { generateDungeon, ROOM, RUNE_NAMES, type DungeonLayout, type Room } from "../world/dungeon";
import type { DungeonType, WorldLocation } from "../world/locations";

const THEME: Record<DungeonType, { floor: number; wall: number; glow: number; fog: number; prop: number }> = {
  ruins: { floor: 0x6f7263, wall: 0x8b8d7c, glow: 0xffb35a, fog: 0x1a2018, prop: 0x5a8a48 },
  labyrinth: { floor: 0x6a5f55, wall: 0x93826c, glow: 0xffa040, fog: 0x1c1510, prop: 0x7a6a50 },
  castle: { floor: 0x55566a, wall: 0x7d7f95, glow: 0xff8a50, fog: 0x141420, prop: 0x8a3040 },
  nest: { floor: 0x55453a, wall: 0x6e5848, glow: 0xb8ff6a, fog: 0x17120c, prop: 0xd8d4c8 },
  cave: { floor: 0x4d5266, wall: 0x656b85, glow: 0x6fe0ff, fog: 0x0d1220, prop: 0x8fe9ff },
  temple: { floor: 0xb08f62, wall: 0xc9a574, glow: 0xffcf5a, fog: 0x2a1c0e, prop: 0x2f9c95 },
  arcane: { floor: 0x514a80, wall: 0x7469aa, glow: 0xc48bff, fog: 0x141030, prop: 0x8fe9ff },
  sunken: { floor: 0x3f6a70, wall: 0x558a8c, glow: 0x6affd8, fog: 0x06343c, prop: 0xff8a7a },
};

export interface Interactable { id: string; kind: "exit" | "chest" | "rune" | "mural"; x: number; z: number; label: string; rune?: number; object?: THREE.Object3D; loot?: "key" | "treasure" | "vault" | "secret" | "boss" }
export interface Gate { kind: "locked" | "cracked" | "sealed"; x: number; z: number; mesh: THREE.Mesh; collider: Collider; open: boolean }
export interface Trap { x: number; z: number; phase: number; spikes: THREE.Group; active: boolean }

export class DungeonScene {
  layout: DungeonLayout;
  scene = new THREE.Scene();
  colliders: Collider[] = [];
  interactables: Interactable[] = [];
  gates: Gate[] = [];
  traps: Trap[] = [];
  private runeProgress = 0;
  private lights: THREE.PointLight[] = [];
  private torchSpots: THREE.Vector3[] = [];

  constructor(public loc: WorldLocation, opened: Set<string>) {
    this.layout = generateDungeon(loc);
    const theme = THEME[this.layout.type];
    const rng = makeRng(hashString(loc.id) + 1);
    this.scene.background = new THREE.Color(theme.fog);
    this.scene.fog = new THREE.Fog(theme.fog, 18, 62);
    this.scene.add(new THREE.HemisphereLight(0xc8d0ff, 0x403028, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0dd, 0.8);
    sun.position.set(8, 20, 6);
    this.scene.add(sun);
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(theme.glow, 16, 20, 1.6);
      this.lights.push(l);
      this.scene.add(l);
    }
    const parts: Part[] = [];
    const glow: Part[] = [];
    const center = (r: Room) => [r.gx * ROOM, r.gz * ROOM] as const;
    const H = 4.5, half = ROOM / 2;

    const wall = (x: number, z: number, w: number, d: number) => {
      parts.push({ geo: box(w, H, d), color: theme.wall, pos: [x, H / 2, z] });
      parts.push({ geo: box(w + 0.2, 0.4, d + 0.2), color: theme.floor, pos: [x, H + 0.1, z] });
      this.colliders.push({ x, z, r: Math.hypot(w, d) / 2, hw: w / 2, hd: d / 2, rot: 0 });
    };
    const done = new Set<string>();
    this.layout.rooms.forEach((room, index) => {
      const [cx, cz] = center(room);
      parts.push({ geo: box(ROOM, 0.4, ROOM), color: theme.floor, pos: [cx, -0.2, cz] });
      for (let i = 0; i < 22; i++) parts.push({ geo: box(1.4 + rng(), 0.04, 1.4 + rng()), color: theme.wall, pos: [cx + (rng() - 0.5) * (ROOM - 3), 0.01, cz + (rng() - 0.5) * (ROOM - 3)], rot: [0, rng() * 0.2, 0] });
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ex = cx + dx * half, ez = cz + dz * half;
        const key = `${ex},${ez}`;
        if (done.has(key)) continue;
        done.add(key);
        const other = this.layout.rooms.findIndex((r) => r.gx === room.gx + dx && r.gz === room.gz + dz);
        const link = this.layout.links.find((l) => (l.a === index && l.b === other) || (l.b === index && l.a === other));
        const span = dx ? [1, ROOM] : [ROOM, 1];
        if (other < 0 || !link) { wall(ex, ez, span[0], span[1]); continue; }
        const side = (ROOM - 5) / 2, off = 2.5 + side / 2;
        for (const s of [-1, 1]) wall(ex + (dx ? 0 : s * off), ez + (dx ? s * off : 0), dx ? 1 : side, dx ? side : 1);
        if (link.kind !== "open") {
          const color = link.kind === "locked" ? 0xc9962f : link.kind === "cracked" ? theme.wall : 0x7a4fd0;
          const mesh = new THREE.Mesh(box(dx ? 0.8 : 5, H, dx ? 5 : 0.8), toon({ color, emissive: link.kind === "sealed" ? 0x3a1a80 : 0x000000 }));
          mesh.position.set(ex, H / 2, ez);
          this.scene.add(mesh);
          if (link.kind === "cracked") for (let i = 0; i < 6; i++) {
            const crack = new THREE.Mesh(box(dx ? 0.84 : 0.08, 1.1, dx ? 0.08 : 0.84), toon({ color: 0x14101a }));
            crack.position.set(dx ? 0 : Math.sin(i * 2.3) * 1.2, -1.2 + i * 0.5, dx ? Math.sin(i * 2.3) * 1.2 : 0);
            crack.rotation.set(dx ? (i % 2 ? 0.7 : -0.7) : 0, 0, dx ? 0 : i % 2 ? 0.7 : -0.7);
            mesh.add(crack);
          }
          const collider: Collider = { x: ex, z: ez, r: 2.8, hw: dx ? 0.5 : 2.6, hd: dx ? 2.6 : 0.5, rot: 0 };
          this.colliders.push(collider);
          this.gates.push({ kind: link.kind, x: ex, z: ez, mesh, collider, open: false });
        }
      }
      // torches in the corners
      for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
        const x = cx + sx * (half - 1.3), z = cz + sz * (half - 1.3);
        parts.push({ geo: cyl(0.15, 0.25, 1.8), color: 0x3a3028, pos: [x, 0.9, z] });
        glow.push({ geo: ball(0.3, 0), color: theme.glow, pos: [x, 2.1, z] });
        this.torchSpots.push(new THREE.Vector3(x, 2.6, z));
      }
      // themed dressing
      for (let i = 0; i < 6; i++) {
        const sx = i % 2 ? 1 : -1;
        const x = cx + sx * (half - 1.6 - rng()), z = cz + (rng() - 0.5) * (ROOM - 6);
        if (Math.abs(z - cz) < 3) continue;
        const t = this.layout.type;
        if (t === "cave" || t === "arcane") parts.push({ geo: new THREE.OctahedronGeometry(0.5 + rng()), color: theme.prop, pos: [x, 0.7, z], scale: [0.5, 1.6, 0.5] });
        else if (t === "nest") parts.push({ geo: ball(0.45 + rng() * 0.4, 1), color: theme.prop, pos: [x, 0.4, z], scale: [1, 1.3, 1] });
        else if (t === "sunken") parts.push({ geo: cone(0.3 + rng() * 0.3, 1.5 + rng(), 5), color: theme.prop, pos: [x, 0.8, z] });
        else {
          parts.push({ geo: cyl(0.45, 0.55, 1 + rng() * 3, 8), color: theme.wall, pos: [x, 1, z] });
          parts.push({ geo: ball(0.5, 0), color: theme.prop, pos: [x + 0.6, 0.15, z + 0.4], scale: [1, 0.3, 1] });
        }
        this.colliders.push({ x, z, r: 0.55 });
      }

      const chest = (loot: NonNullable<Interactable["loot"]>, x: number, z: number) => {
        const id = `${loc.id}:${index}:${loot}`;
        const g = new THREE.Group();
        const base = new THREE.Mesh(merge([
          { geo: box(1.3, 0.7, 0.85), color: loot === "key" ? 0x7a5232 : 0x6a3a8a, pos: [0, 0.35, 0] },
          { geo: box(1.36, 0.1, 0.9), color: 0xe8bd55, pos: [0, 0.68, 0] },
          { geo: box(0.2, 0.25, 0.1), color: 0xe8bd55, pos: [0, 0.55, 0.45] },
        ]), toon({ vertexColors: true }));
        const lid = new THREE.Mesh(cyl(0.43, 0.43, 1.3, 10).rotateZ(Math.PI / 2), toon({ color: 0x8a5c34 }));
        lid.scale.y = 0.7;
        lid.position.y = 0.75;
        g.add(base, lid);
        g.position.set(x, 0, z);
        this.scene.add(g);
        this.colliders.push({ x, z, r: 0.75 });
        const taken = opened.has(id);
        if (taken) { lid.position.set(0, 0.9, -0.5); lid.rotation.x = -1.2; }
        this.interactables.push({ id, kind: "chest", x, z, label: "Open chest", loot, object: lid });
      };

      if (room.kind === "entry") {
        const portal = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.2, 8, 28), toon({ color: 0x9fe8ff, emissive: 0x3fb8ff, emissiveIntensity: 1 }));
        portal.position.set(cx, 1.8, cz + half - 1.2);
        this.scene.add(portal);
        this.interactables.push({ id: "exit", kind: "exit", x: cx, z: cz + half - 1.8, label: "Leave the dungeon" });
      }
      if (room.kind === "key") chest("key", cx, cz - 3);
      if (room.kind === "secret") chest("secret", cx, cz);
      if (room.kind === "vault") chest("vault", cx, cz);
      if (room.kind === "trap" || room.kind === "key") {
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) {
            if (room.kind === "key" && j === -1) continue;
            const x = cx + i * 3.4, z = cz + j * 3.4 + (room.kind === "key" ? 1 : 0);
            parts.push({ geo: box(2.4, 0.06, 2.4), color: 0x35303a, pos: [x, 0.03, z] });
            const spikes = new THREE.Group();
            spikes.add(new THREE.Mesh(merge(Array.from({ length: 9 }, (_, k) => ({ geo: cone(0.16, 1, 4), color: 0xcfd4dc, pos: [((k % 3) - 1) * 0.7, 0.5, (Math.floor(k / 3) - 1) * 0.7] as [number, number, number] }))), toon({ vertexColors: true })));
            spikes.position.set(x, -1.1, z);
            this.scene.add(spikes);
            this.traps.push({ x, z, phase: ((i + j + 4) % 3) * 1.1, spikes, active: false });
          }
      }
      if (room.kind === "puzzle") {
        [0, 1, 2, 3].forEach((rune) => {
          const x = cx + (rune - 1.5) * 3.2, z = cz - 2;
          const stone = new THREE.Mesh(cyl(0.45, 0.6, 1.5, 6), toon({ color: 0x777088, emissive: [0xffb020, 0x9fb8ff, 0xffffff, 0x5fdc6a][rune], emissiveIntensity: 0.15 }));
          stone.position.set(x, 0.75, z);
          this.scene.add(stone);
          this.colliders.push({ x, z, r: 0.6 });
          this.interactables.push({ id: `rune${rune}`, kind: "rune", x, z, rune, label: `Touch the ${RUNE_NAMES[rune]} stone`, object: stone });
        });
        // the answer is carved in the entry hall: observation is rewarded
        const [ex, ez] = center(this.layout.rooms[0]);
        parts.push({ geo: box(3.4, 2.2, 0.3), color: 0xd9c79a, pos: [ex - half + 1, 1.6, ez], rot: [0, Math.PI / 2, 0] });
        this.interactables.push({ id: "mural", kind: "mural", x: ex - half + 1.8, z: ez, label: "Read the mural" });
      }
    });

    const solid = new THREE.Mesh(merge(parts), toon({ vertexColors: true }));
    const lit = new THREE.Mesh(merge(glow), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.scene.add(solid, lit);
  }

  get entry(): [number, number] {
    return [0, ROOM / 2 - 4];
  }

  /** Returns "solved", "advance" or "reset". */
  touchRune(rune: number): "solved" | "advance" | "reset" {
    const stones = this.interactables.filter((i) => i.kind === "rune");
    const paint = (i: Interactable, v: number) => (((i.object as THREE.Mesh).material as THREE.MeshToonMaterial).emissiveIntensity = v);
    if (this.layout.runeOrder[this.runeProgress] !== rune) {
      this.runeProgress = 0;
      stones.forEach((s) => paint(s, 0.15));
      return "reset";
    }
    this.runeProgress++;
    paint(stones[rune], 1);
    if (this.runeProgress === 4) {
      this.gates.filter((g) => g.kind === "sealed").forEach((g) => this.openGate(g));
      return "solved";
    }
    return "advance";
  }

  openGate(gate: Gate) {
    if (gate.open) return;
    gate.open = true;
    this.colliders.splice(this.colliders.indexOf(gate.collider), 1);
    this.scene.remove(gate.mesh);
  }

  /** Animates traps and keeps the point lights on the torches closest to the player. */
  update(t: number, player: THREE.Vector3): boolean {
    let hurt = false;
    for (const trap of this.traps) {
      const k = (t + trap.phase) % 3.3;
      const up = k < 1;
      trap.spikes.position.y += ((up ? 0 : -1.1) - trap.spikes.position.y) * 0.35;
      if (up && !trap.active && k > 0.1 && Math.abs(player.x - trap.x) < 1.2 && Math.abs(player.z - trap.z) < 1.2 && player.y < 0.9) hurt = true;
      trap.active = up && (trap.active || hurt);
    }
    const near = [...this.torchSpots].sort((a, b) => a.distanceToSquared(player) - b.distanceToSquared(player));
    this.lights.forEach((l, i) => {
      l.position.copy(near[i]);
      l.intensity = 16 + Math.sin(t * 9 + i * 2) * 2;
    });
    return hurt;
  }

  dispose() {
    disposeTree(this.scene);
  }
}
