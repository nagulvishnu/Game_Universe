import * as THREE from "three";
import { ELEMENT_INFO, type DamageType, type Element, type Mods, type Stage } from "../data/elements";
import { passiveRank, type Effective } from "../state/character";
import { audio } from "./audio";
import { Actor, strike, type Hit } from "./combat";
import { Box, Cone, Cyl, Ico, Ball, Torus, creatureModel, humanoid, type Model } from "./models";
import { height, surface } from "./worldgen";
import type { Prop } from "./world";
import type { Game } from "./game";

const col = (el: DamageType) => (el === "physical" ? 0xffffff : ELEMENT_INFO[el].color);
const col2 = (el: DamageType) => (el === "physical" ? 0xfff0c0 : ELEMENT_INFO[el].color2);
const mats = new Map<string, THREE.MeshBasicMaterial>();
const mat = (color: number, opacity = 1) => {
  const k = color + ":" + opacity;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: opacity < 1 ? THREE.DoubleSide : THREE.FrontSide }); mats.set(k, m); }
  return m;
};
const lit = new Map<number, THREE.MeshLambertMaterial>();
const solid = (color: number) => { let m = lit.get(color); if (!m) { m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25, flatShading: true }); lit.set(color, m); } return m; };
const shared = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.Mesh(g, m); mesh.userData.shared = true; return mesh; };

export interface Projectile {
  mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; el: DamageType; team: "player" | "enemy"; dmg: number; radius: number; life: number; pierce: number;
  hit: Set<Actor | "player">; mods?: Mods; ability?: string; weapon?: Hit["weapon"]; homing: number; stagger: number; knock?: number; gravity: number; crit?: boolean;
}
export type ZoneKind = "fire" | "water" | "ice" | "steam" | "mud" | "electric" | "sand" | "void" | "holy" | "molten" | "blizzard" | "wind" | "earth";
interface Zone { kind: ZoneKind; el: DamageType; pos: THREE.Vector3; r: number; t: number; tick: number; dmg: number; team: "player" | "enemy"; mods: Mods; vel?: THREE.Vector3; ability?: string; mesh: THREE.Mesh; vortex?: THREE.Group }
interface Wall { el: Element; pts: THREE.Vector3[]; t: number; dmg: number; mesh: THREE.Group; tick: number; ability?: string; rise: number }
interface Clone { model: Model; pos: THREE.Vector3; t: number; atk: number; dmg: number; explode: number; yaw: number }
interface IcePlate { x: number; z: number; r: number; t: number; mesh: THREE.Mesh }

const ZONE_OF: Record<string, ZoneKind> = { fire: "fire", water: "water", ice: "ice", lightning: "electric", earth: "earth", wind: "wind", shadow: "void", light: "holy" };
const ZONE_COLOR: Record<ZoneKind, number> = { fire: 0xff5010, water: 0x2080ff, ice: 0xa0ecff, steam: 0xdde8f0, mud: 0x6a4a28, electric: 0xc0a0ff, sand: 0xd0a860, void: 0x50108a, holy: 0xffe880, molten: 0xff3000, blizzard: 0xe0f8ff, wind: 0x90ffd0, earth: 0x9a7a40 };

export class Magic {
  shots: Projectile[] = [];
  zones: Zone[] = [];
  walls: Wall[] = [];
  clones: Clone[] = [];
  plates: IcePlate[] = [];
  constructor(private g: Game) {}

  clear() {
    this.shots.forEach((s) => this.g.scene.remove(s.mesh)); this.shots = [];
    this.zones.forEach((z) => this.removeZone(z)); this.zones = [];
    this.walls.forEach((w) => this.g.scene.remove(w.mesh)); this.walls = [];
    this.clones.forEach((c) => c.model.dispose()); this.clones = [];
    this.plates.forEach((p) => this.g.scene.remove(p.mesh)); this.plates = [];
  }

  /* ───── Projectiles ───── */
  shoot(o: { pos: THREE.Vector3; dir: THREE.Vector3; speed: number; el: DamageType; team?: "player" | "enemy"; dmg: number; radius?: number; range?: number; pierce?: number; mods?: Mods; ability?: string; weapon?: Hit["weapon"]; homing?: number; stagger?: number; knock?: number; gravity?: number; shape?: "orb" | "arrow" | "bullet" | "crescent" | "rock" | "spear" | "shard"; size?: number }) {
    const team = o.team || "player";
    const g = new THREE.Group();
    const c = col(o.el), shape = o.shape || "orb", sz = o.size || 1;
    if (shape === "arrow") { const a = shared(Cyl(0.03, 0.03, 1.1), mat(0x8a6a40)); a.rotation.x = Math.PI / 2; const tip = shared(Cone(0.08, 0.25), mat(o.el === "physical" ? 0xddeeff : c)); tip.position.z = 0.65; tip.rotation.x = Math.PI / 2; g.add(a, tip); }
    else if (shape === "bullet") { const a = shared(Ball(0.1, 6), mat(o.el === "physical" ? 0xffe090 : c)); a.scale.z = 3; g.add(a); }
    else if (shape === "crescent") { const a = shared(Torus(1, 0.12), mat(c, 0.85)); a.rotation.x = Math.PI / 2; a.scale.set(1, 0.45, 1); g.add(a); }
    else if (shape === "rock") g.add(shared(Ico(0.45), solid(0x8a7050)));
    else if (shape === "spear" || shape === "shard") { const a = shared(Cone(0.16, shape === "spear" ? 2 : 1, 6), mat(c)); a.rotation.x = Math.PI / 2; const core = shared(Cone(0.07, shape === "spear" ? 2.3 : 1.2, 6), mat(0xffffff)); core.rotation.x = Math.PI / 2; g.add(a, core); }
    else { g.add(shared(Ico(0.28, 1), mat(0xffffff)), shared(Ico(0.48, 1), mat(c, 0.6))); }
    g.scale.setScalar(sz);
    g.position.copy(o.pos);
    const vel = o.dir.clone().normalize().multiplyScalar(o.speed);
    g.lookAt(o.pos.clone().add(vel));
    this.g.scene.add(g);
    this.shots.push({ mesh: g, pos: o.pos.clone(), vel, el: o.el, team, dmg: o.dmg, radius: o.radius || 0.5, life: (o.range || 45) / o.speed, pierce: o.pierce || 0, hit: new Set(), mods: o.mods, ability: o.ability, weapon: o.weapon, homing: o.homing || 0, stagger: o.stagger ?? 10, knock: o.knock, gravity: o.gravity || 0 });
  }

  /** Damage every enemy within r of p. Returns the number hit. */
  area(p: THREE.Vector3, r: number, hit: Omit<Hit, "from" | "source">, from?: THREE.Vector3) {
    let n = 0;
    for (const a of this.g.actors) {
      if (!a.alive || a.untargetable) continue;
      if (Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < r + a.radius && Math.abs(a.pos.y - p.y) < 9) {
        strike(this.g, a, { ...hit, from: from || p, source: "player" }); n++;
      }
    }
    if (hit.el !== "physical" || (hit.stagger || 0) >= 30) this.interact(p, r, hit.el);
    if (n && hit.ability) this.g.abilityHit(hit.ability, n);
    return n;
  }

  /* ───── World interactions ───── */
  interact(p: THREE.Vector3, r: number, el: DamageType) {
    const g = this.g;
    for (const pr of g.world.props) {
      if (!pr.alive || Math.hypot(pr.x - p.x, pr.z - p.z) > r + pr.r) continue;
      if (el === "fire" && (pr.kind === "bush" || pr.kind === "wood" || pr.kind === "herb" || pr.kind === "crate")) pr.burning = pr.burning || 4;
      else if (el === "water" && pr.burning) { pr.burning = 0; this.steam(new THREE.Vector3(pr.x, pr.y, pr.z), 2.5); }
      else if ((el === "earth" || el === "physical" || el === "lightning") && pr.kind === "rock") g.breakProp(pr);
      else if ((el === "physical" || el === "earth" || el === "fire") && pr.kind === "crate") g.breakProp(pr);
      else if (el === "light" && pr.kind === "corrupt") g.purify(pr);
      else if (el === "wind" && (pr.kind === "crate" || pr.kind === "wood")) { const dx = pr.x - p.x, dz = pr.z - p.z, l = Math.hypot(dx, dz) || 1; pr.vx += (dx / l) * 14; pr.vz += (dz / l) * 14; }
    }
    if (el === "ice") this.freezeWater(p, r);
    if (el === "lightning") {
      const s = surface(p.x, p.z);
      if (s.water && s.y < 0) {
        g.fx.ring(new THREE.Vector3(p.x, 0, p.z), r * 2, 0xc0a0ff, 0.7);
        for (const a of g.actors) if (a.alive && a.pos.y < 0.5 && a.pos.distanceTo(p) < r * 2) strike(g, a, { amount: 25 * g.player.d.magicMult, el: "lightning", from: p, source: "player", noReact: true });
        if (g.player.swimming && g.player.pos.distanceTo(p) < r * 2) g.player.damage({ amount: g.player.d.maxHp * 0.06, el: "lightning", from: p, source: "env" });
      }
    }
    if (el !== "physical") g.elementAt(p, r, el);
  }
  freezeWater(p: THREE.Vector3, r: number) {
    const s = surface(p.x, p.z);
    if (!s.water) return;
    const radius = Math.max(3, Math.min(9, r));
    const mesh = shared(Cyl(1, 0.85, 0.5, 9), mat(0xd8f6ff, 0.85));
    mesh.scale.set(radius, 1, radius); mesh.position.set(p.x, 0, p.z); this.g.scene.add(mesh);
    this.plates.push({ x: p.x, z: p.z, r: radius, t: 12, mesh });
  }
  onPlate(x: number, z: number) { return this.plates.some((p) => Math.hypot(p.x - x, p.z - z) < p.r); }

  steam(p: THREE.Vector3, r: number) {
    this.spawnZone({ kind: "steam", el: "water", pos: p.clone(), r, t: 4, dmg: 0, team: "player", mods: {} });
  }

  spawnZone(z: { kind: ZoneKind; el: DamageType; pos: THREE.Vector3; r: number; t: number; dmg: number; team: "player" | "enemy"; mods: Mods; vel?: THREE.Vector3; ability?: string; vortex?: boolean }) {
    let kind = z.kind, dmg = z.dmg, r = z.r;
    // zone combinations
    if (z.team === "player") for (const o of this.zones) {
      if (o.team !== "player" || o.pos.distanceTo(z.pos) > (o.r + z.r) * 0.75) continue;
      const pair = new Set([o.kind, kind]);
      const is = (a: ZoneKind, b: ZoneKind) => pair.has(a) && pair.has(b);
      let combo: ZoneKind | null = null;
      if (is("fire", "water")) combo = "steam";
      else if (is("water", "earth")) combo = "mud";
      else if (is("water", "electric")) { combo = "electric"; dmg *= 1.5; r *= 1.2; }
      else if (is("water", "ice")) combo = "ice";
      else if (is("earth", "wind")) combo = "sand";
      else if (is("fire", "earth")) { combo = "molten"; dmg *= 1.3; }
      else if (is("ice", "wind")) { combo = "blizzard"; r *= 1.35; z.t *= 1.3; }
      else if (is("fire", "wind")) { combo = "fire"; r *= 1.4; }
      else if (is("earth", "electric")) { combo = "electric"; dmg *= 1.3; }
      else if (is("water", "holy")) { combo = "holy"; z.mods = { ...z.mods, heal: (z.mods.heal || 0) + 5 }; }
      if (combo) {
        kind = combo; dmg = Math.max(dmg, o.dmg * (combo === "steam" ? 0.3 : 1)); o.t = 0;
        this.g.fx.flashSphere(z.pos, r, ZONE_COLOR[combo]);
        break;
      }
    }
    const el: DamageType = kind === "steam" || kind === "mud" ? "water" : kind === "molten" ? "fire" : kind === "sand" ? "earth" : kind === "blizzard" ? "ice" : z.el;
    const mesh = shared(Cyl(1, 1, 0.08, 28), new THREE.MeshBasicMaterial({ color: ZONE_COLOR[kind], transparent: true, opacity: 0.14, depthWrite: false }));
    mesh.position.copy(z.pos); mesh.position.y += 0.2; mesh.scale.set(r, 1, r);
    this.g.scene.add(mesh);
    let vortex: THREE.Group | undefined;
    if (z.vortex) {
      vortex = new THREE.Group();
      for (let i = 0; i < 6; i++) { const ring = shared(Torus(1, 0.07), mat(ZONE_COLOR[kind], 0.7)); ring.rotation.x = Math.PI / 2 + (i % 2 ? 0.12 : -0.12); const s = r * (0.25 + i * 0.13); ring.scale.set(s, s, s * 0.6); ring.position.y = 0.4 + i * r * 0.22; vortex.add(ring); }
      vortex.position.copy(z.pos); this.g.scene.add(vortex);
    }
    this.zones.push({ kind, el, pos: z.pos.clone(), r, t: z.t, tick: 0, dmg, team: z.team, mods: z.mods, vel: z.vel, ability: z.ability, mesh, vortex });
  }
  private removeZone(z: Zone) { this.g.scene.remove(z.mesh); (z.mesh.material as THREE.Material).dispose(); if (z.vortex) this.g.scene.remove(z.vortex); }

  /* ───── Casting ───── */
  cast(def: Effective) {
    const stages: (Stage & { mods?: Mods })[] = def.stages || [def];
    const g = this.g;
    audio.element(def.el);
    stages.forEach((st, i) => {
      const mods: Mods = def.stages ? { ...(st.mods || {}), ...stripMul(def.m) } : def.m;
      const run = () => {
        if (i) audio.element(st.el);
        this.run(def, st, mods);
      };
      if (st.delay) g.after(st.delay, run); else run();
    });
  }

  private run(def: Effective, st: Stage, mods: Mods) {
    const g = this.g, pl = g.player, d = pl.d;
    const el = st.el;
    const staff = pl.weapon === "staff" ? 1.25 : 1;
    const power = st.dmg * d.magicMult * d.elemMult(el) * staff;
    const radius = st.radius ?? def.radius ?? 3, range = st.range ?? def.range ?? 20, duration = st.duration ?? def.duration ?? 4, speed = (st.speed ?? def.speed ?? 30) * (1 + passiveRank(g.char, "projSpeed") * 0.15);
    const aim = pl.aim(range);
    const origin = pl.pos.clone(); origin.y += 1.3;
    const base = { amount: power, el, ability: def.id, mods, stagger: 12 + (def.tier * 6) } as const;
    const echo = (mods.echo || 0);
    const repeat = (fn: () => void) => { fn(); for (let i = 1; i <= echo; i++) g.after(0.45 * i, fn); };
    const zoneAfter = (p: THREE.Vector3, r: number, t: number) => this.spawnZone({ kind: ZONE_OF[el], el, pos: this.ground(p), r, t, dmg: power * 0.18, team: "player", mods: { pull: mods.pull ? 4 : 0 }, ability: def.id });

    switch (st.kind) {
      case "bolt": case "cutter": {
        const count = 1 + (mods.count || 0) + (def.mastery >= 10 ? 1 : 0);
        const shape = st.kind === "cutter" ? "crescent" : def.id === "boulder" || def.id === "stoneshot" ? "rock" : def.id === "iceshard" ? "shard" : def.id === "radiantspear" || def.id === "stormspear" ? "spear" : "orb";
        repeat(() => {
          const a = pl.aim(range);
          for (let i = 0; i < count; i++) {
            const dir = a.dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (i - (count - 1) / 2) * 0.16);
            const o = pl.pos.clone(); o.y += 1.3; o.addScaledVector(dir, 0.8);
            this.shoot({ pos: o, dir, speed, el, dmg: power, radius: st.kind === "cutter" ? radius : Math.max(0.5, st.radius || 0.5), range, pierce: mods.pierce || 0, mods, ability: def.id, homing: mods.homing || (a.target ? 2 : 0), stagger: base.stagger, knock: mods.knock, shape, size: st.kind === "cutter" ? radius : def.id === "boulder" ? 2.8 : def.mastery >= 5 ? 1.3 : 1 });
          }
        });
        break;
      }
      case "nova":
        repeat(() => {
          const p = pl.pos.clone();
          g.fx.ring(p, radius, col(el), 0.55); g.fx.ring(p, radius * 0.6, col2(el), 0.4);
          g.fx.flashSphere(p.clone().setY(p.y + 1), radius * 0.55, col(el));
          g.fx.burst(p.clone().setY(p.y + 0.8), col(el), 50, radius * 1.6, 0.7, 0.5, el === "earth" ? 16 : 2);
          if (el === "earth") this.spikes(p, radius * 0.9, 14, 0x8a6a44);
          if (el === "ice") this.spikes(p, radius * 0.85, 14, 0xc8f2ff);
          if (el === "wind") this.shots = this.shots.filter((s) => { const gone = s.team === "enemy" && s.pos.distanceTo(p) < radius + 3; if (gone) g.scene.remove(s.mesh); return !gone; });
          g.fx.shake = Math.min(1, radius / 14);
          this.area(p, radius, base);
          if (mods.heal) pl.heal(mods.heal * d.healPower);
          if (mods.zone) zoneAfter(p, radius * 0.8, mods.zone);
        });
        break;
      case "meteor": {
        const count = 1 + (mods.count || 0);
        const center = aim.point;
        for (let i = 0; i < count; i++) {
          const p = center.clone();
          if (i) { const a = i * 2.4, off = radius * (0.7 + (i % 3) * 0.45); p.x += Math.cos(a) * off; p.z += Math.sin(a) * off; }
          g.after(i * 0.22, () => this.meteor(def, el, this.ground(p), radius, power, mods));
        }
        break;
      }
      case "beam":
        repeat(() => {
          const a = pl.aim(range);
          const o = pl.pos.clone(); o.y += 1.2;
          const yaw = Math.atan2(a.dir.x, a.dir.z);
          g.fx.beam(o, yaw, range, radius, col(el));
          g.fx.shake = 0.35;
          const fx = Math.sin(yaw), fz = Math.cos(yaw);
          let n = 0;
          for (const e of g.actors) {
            if (!e.alive) continue;
            const dx = e.pos.x - o.x, dz = e.pos.z - o.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
            if (along > 0 && along < range && side < radius + e.radius) { strike(g, e, { ...base, from: pl.pos, source: "player" }); n++; }
          }
          if (n) g.abilityHit(def.id, n);
          for (let s = 4; s < range; s += 5) { const p = new THREE.Vector3(o.x + fx * s, pl.pos.y, o.z + fz * s); this.interact(p, radius + 1, el); if (mods.zone && s % 10 < 5) zoneAfter(p, 3, mods.zone); }
        });
        break;
      case "cone": {
        const ticks = Math.round(duration / 0.2);
        for (let i = 0; i < ticks; i++) g.after(i * 0.2, () => {
          const a = pl.aim(range); pl.face(a.dir);
          const o = pl.pos.clone(); o.y += 1.5;
          for (let k = 0; k < 22; k++) {
            const dir = a.dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (Math.random() - 0.5) * radius * 1.6);
            dir.y += (Math.random() - 0.5) * 0.25;
            const v = range * 1.7 * (0.6 + Math.random() * 0.5);
            g.fx.particle(o.x, o.y, o.z, dir.x * v, dir.y * v, dir.z * v, Math.random() < 0.4 ? col2(el) : col(el), 0.55, 0.9);
          }
          const yaw = Math.atan2(a.dir.x, a.dir.z);
          for (const e of g.actors) {
            if (!e.alive) continue;
            const dx = e.pos.x - pl.pos.x, dz = e.pos.z - pl.pos.z, dist = Math.hypot(dx, dz);
            if (dist < range + e.radius && Math.abs(angleDiff(Math.atan2(dx, dz), yaw)) < radius + 0.15) { strike(g, e, { ...base, stagger: 6, from: pl.pos, source: "player" }); g.abilityHit(def.id, 1); }
          }
          if (i % 2 === 0) { const p = pl.pos.clone().addScaledVector(a.dir, range * 0.7); this.interact(p, range * 0.35, el); if (mods.zone && i % 4 === 0) zoneAfter(p, 3.5, mods.zone); }
        });
        break;
      }
      case "wave":
        repeat(() => {
          const a = pl.aim(range);
          const yaw = Math.atan2(a.dir.x, a.dir.z), start = pl.pos.clone();
          const fx = Math.sin(yaw), fz = Math.cos(yaw);
          const wall = new THREE.Group();
          const crest = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true, -0.9, 1.8), mat(col(el), 0.6));
          crest.scale.set(radius, radius * 0.55, radius * 0.45); crest.position.z = -radius * 0.45; wall.add(crest);
          wall.rotation.y = yaw; wall.position.copy(start);
          const done = new Set<Actor>();
          let last = 0;
          const life = range / speed;
          g.fx.custom(wall, life, (k, dt) => {
            const s = k * range + 1.5;
            const px = start.x + fx * s, pz = start.z + fz * s, py = Math.max(0, height(px, pz));
            wall.position.set(px, py + radius * 0.18, pz);
            for (let n = 0; n < 4; n++) { const off = (Math.random() - 0.5) * radius * 1.6; g.fx.particle(px + fz * off, py + Math.random() * radius * 0.4, pz - fx * off, fx * 4, 2 + Math.random() * 3, fz * 4, Math.random() < 0.5 ? col2(el) : col(el), 0.5, 0.55, 8); }
            void dt;
            for (const e of g.actors) {
              if (!e.alive || done.has(e)) continue;
              const dx = e.pos.x - px, dz = e.pos.z - pz;
              if (Math.abs(dx * fx + dz * fz) < 2.2 && Math.abs(dx * fz - dz * fx) < radius + e.radius) { done.add(e); strike(g, e, { ...base, from: start, source: "player" }); g.abilityHit(def.id, 1); }
            }
            if (s - last > 5) { last = s; const p = new THREE.Vector3(px, py, pz); this.interact(p, radius, el); if (mods.zone || el === "water") zoneAfter(p, radius * 0.55, mods.zone || 3); }
          }, true);
        });
        break;
      case "wall": {
        const ring = (mods.count || 0) >= 3 || range === 0;
        const yaw = pl.yaw;
        const n = ring ? 16 : Math.round(radius / 1.3);
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i < n; i++) {
          if (ring) { const a = (i / n) * Math.PI * 2; pts.push(this.ground(new THREE.Vector3(pl.pos.x + Math.sin(a) * 5, 0, pl.pos.z + Math.cos(a) * 5))); }
          else { const off = (i - (n - 1) / 2) * 1.35, dist = Math.max(3, range * 0.6); pts.push(this.ground(new THREE.Vector3(pl.pos.x + Math.sin(yaw) * dist + Math.cos(yaw) * off, 0, pl.pos.z + Math.cos(yaw) * dist - Math.sin(yaw) * off))); }
        }
        this.wall(el as Element, pts, duration, power, def.id);
        for (const p of pts) this.interact(p, 1.5, el);
        if (mods.explode) pts.forEach((p, i) => i % 2 === 0 && this.area(p, mods.explode!, { ...base, amount: power * 2, knock: mods.knock }));
        else this.area(pts[Math.floor(pts.length / 2)], 2.5, { ...base, amount: power });
        break;
      }
      case "zone": {
        const p = range === 0 || def.range === 0 ? pl.pos.clone() : aim.point;
        this.spawnZone({ kind: ZONE_OF[el], el, pos: this.ground(p), r: radius, t: duration, dmg: power, team: "player", mods: { pull: mods.pull, heal: mods.heal, mark: mods.mark, freeze: undefined, stun: undefined }, ability: def.id });
        g.fx.ring(p, radius, col(el), 0.6);
        if (mods.explode) g.after(duration - 0.1, () => { g.fx.flashSphere(p, radius, col(el), 0.6); g.fx.burst(p, col2(el), 60, radius * 2, 0.8, 0.6); g.fx.shake = 0.9; audio.sfx("boom"); this.area(p, radius, { ...base, amount: power * (mods.explode! > 6 ? 5 : 3.5), stagger: 40 }); });
        break;
      }
      case "vortex": {
        const n = 1 + (mods.count || 0);
        for (let i = 0; i < n; i++) {
          const a = pl.aim(range);
          const p = pl.pos.clone().addScaledVector(a.dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, i ? 0.9 * (i % 2 ? 1 : -1) : 0), range > 15 ? range * 0.6 : 4);
          const rr = radius * (1 + passiveRank(g.char, "spec_Galecaller") * 0.25);
          this.spawnZone({ kind: ZONE_OF[el], el, pos: this.ground(p), r: rr, t: duration, dmg: power, team: "player", mods: { pull: mods.pull || 8, heal: mods.heal, freeze: mods.freeze && mods.freeze * 0.3 }, vel: a.dir.clone().setY(0).multiplyScalar((st.speed ?? def.speed ?? 0) > 20 ? 0 : st.speed || (def.speed ?? 0) * 0.3), vortex: true, ability: def.id });
          if (mods.explode) g.after(duration - 0.1, () => this.area(p, rr, { ...base, amount: power * 4, knock: mods.knock, stagger: 40 }));
        }
        break;
      }
      case "chain": {
        const jumps = Math.max(1, (mods.chain ?? 3) + passiveRank(g.char, "chainUp"));
        const done = new Set<Actor>();
        let from = origin.clone();
        let cur = aim.target || this.nearest(aim.point, range * 0.7, done);
        if (!cur) { g.fx.lightning(origin, aim.point.clone().setY(aim.point.y + 0.5), col(el)); this.interact(aim.point, 3, el); }
        for (let i = 0; i <= jumps && cur; i++) {
          done.add(cur);
          const c = cur.center();
          g.fx.lightning(from, c, col(el), 0.25); g.fx.burst(c, col2(el), 10, 6, 0.3);
          strike(g, cur, { ...base, amount: power * Math.pow(0.88, i), from, source: "player" });
          from = c;
          cur = this.nearest(c, 11, done);
        }
        if (done.size) g.abilityHit(def.id, done.size);
        break;
      }
      case "dash": {
        const a = pl.aim(range);
        const start = pl.pos.clone();
        pl.dash(a.dir, a.target ? Math.min(range, a.target.pos.distanceTo(start) + 2.5) : range);
        const end = pl.pos.clone();
        const len = start.distanceTo(end);
        for (let s = 0; s <= len; s += 1) { const p = start.clone().lerp(end, s / (len || 1)); g.fx.burst(p.setY(p.y + 1), s % 2 ? col2(el) : col(el), 5, 2, 0.45, 0.6, 0); }
        if (el === "lightning") g.fx.lightning(start.clone().setY(start.y + 1), end.clone().setY(end.y + 1), col(el), 0.3);
        let n = 0;
        for (const e of g.actors) {
          if (!e.alive) continue;
          const t = THREE.MathUtils.clamp(((e.pos.x - start.x) * (end.x - start.x) + (e.pos.z - start.z) * (end.z - start.z)) / (len * len || 1), 0, 1);
          if (Math.hypot(e.pos.x - (start.x + (end.x - start.x) * t), e.pos.z - (start.z + (end.z - start.z) * t)) < 2.2 + e.radius) { strike(g, e, { ...base, from: start, source: "player" }); n++; }
        }
        if (n) g.abilityHit(def.id, n);
        if (mods.stealth) pl.stealth = mods.stealth;
        if (mods.zone) for (const k of [0.3, 0.75]) zoneAfter(start.clone().lerp(end, k), 3.5, mods.zone);
        if (!mods.zone) this.interact(end, 3, el);
        break;
      }
      case "clone": {
        const n = 2 + (mods.count || 0);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + pl.yaw;
          const model = humanoid({ cloth: 0x20103a, trim: 0x8040d0, skin: 0x30204a, hair: 0x100820, cape: 0x30104a, glowEyes: 0xd080ff });
          model.skin.opacity(0.65);
          const pos = this.ground(new THREE.Vector3(pl.pos.x + Math.sin(a) * 3, 0, pl.pos.z + Math.cos(a) * 3));
          model.group.position.copy(pos); g.scene.add(model.group);
          this.clones.push({ model, pos, t: duration, atk: Math.random(), dmg: power, explode: mods.explode || 0, yaw: a });
          g.fx.burst(pos.clone().setY(pos.y + 1), 0x9040ff, 20, 4, 0.5);
        }
        pl.stealth = Math.max(pl.stealth, 2);
        g.abilityHit(def.id, 1);
        break;
      }
      case "shield": {
        pl.addShield(d.maxHp * (0.25 + (mods.armor || 0.3)) * (1 + (def.mastery - 1) * 0.06), duration, { reduce: (mods.armor || 0.3) * 0.6, reflect: mods.reflect || 0, color: col(el) });
        if (mods.heal) pl.regen(mods.heal * duration * d.healPower, duration);
        g.fx.ring(pl.pos, 3, col(el), 0.5);
        g.abilityHit(def.id, 1);
        break;
      }
      case "heal": {
        const amount = (st.dmg * d.healPower * (1 + (def.mastery - 1) * 0.04)) + d.maxHp * 0.18;
        pl.regen(amount * (mods.dmgMul || 1), duration);
        if (passiveRank(g.char, "spec_Wellkeeper")) pl.stamina = pl.d.maxStamina;
        if (mods.armor) pl.addShield(d.maxHp * 0.3, 6, { reduce: 0.1, reflect: 0, color: col(el) });
        if (mods.explode) { delete pl.statuses.burn; delete pl.statuses.chill; this.area(pl.pos, mods.explode, { ...base, amount: power }); }
        g.fx.field(pl.pos, 1.5, 0x80ffc0, 40, 3);
        g.abilityHit(def.id, 1);
        break;
      }
      case "prison": {
        const n = 1 + (mods.count || 0);
        const done = new Set<Actor>();
        let cur = aim.target || this.nearest(aim.point, 9, done);
        if (!cur) { g.fx.ring(aim.point, 2.5, col(el)); this.interact(aim.point, 3, el); }
        for (let i = 0; i < n && cur; i++) {
          const target = cur; done.add(target);
          const bubble = shared(Ico(1, 1), mat(col(el), 0.38));
          const s = Math.max(target.radius * 1.7, target.height * 0.65);
          bubble.scale.setScalar(s);
          g.fx.custom(bubble, duration, () => { bubble.position.copy(target.center()); bubble.rotation.y += 0.03; }, true);
          target.stunned = Math.max(target.stunned, duration * (target.boss ? 0.25 : 1));
          strike(g, target, { ...base, from: pl.pos, source: "player" });
          if (el === "water") target.addStatus("wet", duration + 3);
          if (mods.freeze) target.addStatus("frozen", mods.freeze);
          if (mods.explode) g.after(duration, () => { if (target.alive) { g.fx.flashSphere(target.center(), 3, col(el)); this.area(target.pos, mods.explode!, { ...base, amount: power * 3, stagger: 30 }); } });
          cur = this.nearest(target.pos, 12, done);
        }
        if (done.size) g.abilityHit(def.id, done.size);
        break;
      }
      case "spikes": {
        const center = aim.point;
        const count = Math.max(1, mods.count || 1);
        const line = def.id === "mountainbreaker";
        const go = (c: THREE.Vector3) => {
          for (let i = 0; i < count; i++) {
            const p = c.clone();
            if (line) { p.copy(pl.pos).addScaledVector(aim.dir, 4 + i * 2.6); }
            else if (i) { const a = i * 2.4; p.x += Math.cos(a) * radius * 1.1; p.z += Math.sin(a) * radius * 1.1; }
            g.after(line ? i * 0.07 : i * 0.04, () => {
              const q = this.ground(p);
              this.spikes(q, radius * 0.6, 6, el === "ice" ? 0xc8f2ff : 0x9a784c, true);
              g.fx.burst(q, 0xb09060, 12, 7, 0.5, 0.4, 18);
              this.area(q, radius, base);
              if (mods.heal && i === 0) pl.heal(mods.heal * d.healPower);
            });
          }
        };
        g.fx.telegraphCircle(this.ground(center), radius, 0.2, col(el));
        g.after(0.2, () => { go(center); g.fx.shake = 0.4; audio.element("earth"); });
        for (let i = 1; i <= echo; i++) g.after(0.2 + i * 0.6, () => go(pl.aim(range).point));
        break;
      }
      case "slash": {
        const teleport = range > 12;
        repeat(() => {
          const a = pl.aim(range);
          if (teleport && a.target) {
            const t = a.target;
            const behind = t.pos.clone().add(new THREE.Vector3(-Math.sin(t.yaw), 0, -Math.cos(t.yaw)).multiplyScalar(t.radius + 1.3));
            g.fx.burst(pl.pos.clone().setY(pl.pos.y + 1), col(el), 20, 4);
            pl.teleport(behind); pl.face(t.pos.clone().sub(behind));
          }
          const yaw = pl.yaw, reach = teleport ? 3.5 + radius : range;
          const o = pl.pos.clone(); o.y += 1.1;
          g.fx.slash(o, yaw, teleport ? 3 : 2.6, reach, col(el), 0.2, 0.3);
          g.fx.burst(o.clone().add(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(reach * 0.6)), col2(el), 18, 7);
          let n = 0;
          for (const e of g.actors) {
            if (!e.alive) continue;
            const dx = e.pos.x - pl.pos.x, dz = e.pos.z - pl.pos.z, dist = Math.hypot(dx, dz);
            if (dist < reach + e.radius && Math.abs(angleDiff(Math.atan2(dx, dz), yaw)) < 1.4) {
              const h = strike(g, e, { ...base, stagger: 30, from: pl.pos, source: "player" }); n++;
              if (mods.lifesteal) pl.heal(h * mods.lifesteal);
            }
          }
          if (n) { g.abilityHit(def.id, n); g.hitStop(0.07); }
          if (mods.stealth) pl.stealth = mods.stealth;
          this.interact(pl.pos, reach * 0.7, el);
        });
        break;
      }
      case "dragon": {
        const send = () => {
          const a = pl.aim(range);
          const yaw = Math.atan2(a.dir.x, a.dir.z);
          const model = creatureModel({ rig: "wyvern", size: radius * 0.45, color: col(el), accent: col2(el) });
          model.skin.opacity(0.8); model.skin.flash(0.7, col(el));
          const start = pl.pos.clone();
          model.group.rotation.y = yaw;
          const last = new Map<Actor, number>();
          const dur = range / speed + 0.3;
          let t = 0, ground = 0;
          g.fx.custom(model.group, dur, (k, dt) => {
            t += dt;
            const p = start.clone().addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), k * range + 2);
            p.y = Math.max(height(p.x, p.z), 0) + 1 + Math.sin(k * 9) * 0.6;
            model.group.position.copy(p);
            model.animate({ t: t * 2, move: 0, action: "idle", k: 0, pose: "fly" }, dt);
            g.fx.field(p, radius * 0.7, col(el), 8, 1, 0.8, 0.9);
            for (const e of g.actors) if (e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < radius + e.radius && t - (last.get(e) ?? -9) > 0.45) { last.set(e, t); strike(g, e, { ...base, amount: power * 0.55, stagger: 30, from: start, source: "player" }); }
            ground -= dt;
            if (ground <= 0) { ground = 0.3; this.interact(p, radius, el); if (mods.zone) zoneAfter(p, radius * 0.6, mods.zone); }
          }, false);
          g.after(dur + 0.05, () => model.dispose());
          if (mods.heal) pl.heal(mods.heal * d.healPower);
          g.fx.shake = 0.8; audio.sfx("roar");
        };
        send();
        for (let i = 1; i <= echo; i++) g.after(0.7 * i, send);
        break;
      }
    }
  }

  private meteor(def: Effective, el: Element, p: THREE.Vector3, radius: number, power: number, mods: Mods) {
    const g = this.g;
    const delay = el === "lightning" ? 0.35 : 0.9;
    g.fx.telegraphCircle(p, radius, delay, col(el));
    if (el === "fire" || el === "earth" || el === "shadow") {
      const rock = new THREE.Group();
      rock.add(shared(Ico(radius * 0.28, 1), mat(el === "shadow" ? 0x20043a : 0x50200c)), shared(Ico(radius * 0.36, 1), mat(col(el), 0.55)));
      g.fx.custom(rock, delay, (k) => { rock.position.set(p.x - (1 - k) * 10, p.y + (1 - k) * 28 + 0.5, p.z - (1 - k) * 6); rock.rotation.x += 0.2; g.fx.field(rock.position, radius * 0.2, col(el), 3, 0.5, 0.5, 0.9); }, true);
    }
    g.after(delay, () => {
      const top = p.clone().setY(p.y + 30);
      if (el === "lightning") { g.fx.lightning(top, p, col(el), 0.3); audio.sfx("thunder", 0.6); }
      if (el === "light" || el === "wind") { const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: col(el), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })); beam.position.set(p.x, p.y + 15, p.z); g.fx.custom(beam, 0.45, (k) => { beam.scale.set(1 - k, 1, 1 - k); }, true); }
      g.fx.ring(p, radius * 1.15, col(el), 0.55); g.fx.flashSphere(p, radius * 0.8, col2(el));
      g.fx.burst(p, col(el), 36, radius * 2, 0.7, 0.6, 10);
      g.fx.shake = Math.min(1.2, radius / 8);
      audio.sfx("boom", Math.min(1, radius / 7));
      this.area(p, radius, { amount: power, el, ability: def.id, mods, stagger: 25 + def.tier * 8, knock: mods.knock });
      if (mods.heal) g.player.heal(mods.heal * g.player.d.healPower);
      if (mods.zone) this.spawnZone({ kind: ZONE_OF[el], el, pos: p, r: radius * 0.75, t: mods.zone, dmg: power * 0.14, team: "player", mods: {} });
    });
  }

  private spikes(p: THREE.Vector3, r: number, n: number, color: number, cluster = false) {
    const group = new THREE.Group(); group.position.copy(p);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, d = cluster ? (i ? r * 0.55 : 0) : r;
      const s = shared(Cone(0.45, 2.4, 5), solid(color));
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      s.position.set(x, height(p.x + x, p.z + z) - p.y + 0.6, z); s.rotation.set(Math.sin(a) * 0.35, a, -Math.cos(a) * 0.35);
      if (cluster && !i) s.scale.setScalar(1.5);
      group.add(s);
    }
    this.g.fx.custom(group, 0.9, (k) => { group.scale.y = k < 0.12 ? k / 0.12 : k > 0.75 ? 1 - (k - 0.75) * 4 : 1; }, true);
  }

  wall(el: Element, pts: THREE.Vector3[], dur: number, dmg: number, ability?: string) {
    const group = new THREE.Group();
    const geoDur = dur * (el === "earth" ? 1 + passiveRank(this.g.char, "spec_Geomancer") * 0.4 : 1);
    for (const p of pts) {
      let m: THREE.Mesh;
      if (el === "fire") { m = shared(Cone(0.8, 2.6, 6), mat(0xff6a10, 0.7)); m.position.set(p.x, p.y + 1.2, p.z); }
      else if (el === "ice") { m = shared(Cone(0.85, 3.2, 5), mat(0xbfeeff, 0.82)); m.position.set(p.x, p.y + 1.4, p.z); }
      else { m = shared(Box(1.5, 2.8, 1.3), solid(0x8a7254)); m.position.set(p.x, p.y + 1.3, p.z); m.rotation.y = Math.random(); m.rotation.z = (Math.random() - 0.5) * 0.15; }
      group.add(m);
    }
    group.scale.y = 1;
    this.g.scene.add(group);
    this.walls.push({ el, pts, t: geoDur, dmg, mesh: group, tick: 0, ability, rise: 0 });
  }

  blocks(p: THREE.Vector3, r: number) {
    for (const w of this.walls) if (w.el !== "fire") for (const q of w.pts) {
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), m = 0.75 + r;
      if (d < m && p.y < q.y + 2.6) { p.x = q.x + (dx / (d || 1)) * m; p.z = q.z + (dz / (d || 1)) * m; return true; }
    }
    return false;
  }
  nearest(p: THREE.Vector3, r: number, skip: Set<Actor>) {
    let best: Actor | null = null, bd = r;
    for (const a of this.g.actors) { if (!a.alive || a.untargetable || skip.has(a)) continue; const d = a.pos.distanceTo(p); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  ground(p: THREE.Vector3) { const q = p.clone(); q.y = Math.max(height(q.x, q.z), 0); if (q.x < 2000 && q.y < -5) q.y = this.g.player.pos.y; return q; }

  update(dt: number) {
    const g = this.g, pl = g.player;
    // projectiles
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.homing > 0 && s.team === "player") {
        const t = this.nearest(s.pos, 14, s.hit as Set<Actor>);
        if (t) { const want = t.center().sub(s.pos).normalize(); const v = s.vel.length(); s.vel.normalize().lerp(want, Math.min(1, dt * s.homing * 2)).normalize().multiplyScalar(v); s.mesh.lookAt(s.pos.clone().add(s.vel)); }
      }
      s.vel.y -= s.gravity * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      if (s.el !== "physical" && Math.random() < 0.8) g.fx.particle(s.pos.x, s.pos.y, s.pos.z, 0, 0.5, 0, col(s.el), 0.3, 0.4);
      let dead = s.life <= 0;
      const ground = height(s.pos.x, s.pos.z);
      if (ground > s.pos.y || (s.pos.x < 2000 && s.pos.y < 0 && ground < 0 && s.el === "lightning")) dead = true;
      if (!dead && s.team === "player" && s.el !== "physical" && g.content.brazierHit(s.pos, s.el)) dead = true;
      if (!dead && s.team === "player") {
        for (const a of g.actors) {
          if (!a.alive || a.untargetable || s.hit.has(a)) continue;
          const dy = s.pos.y - (a.pos.y + a.height * 0.5);
          if (Math.hypot(a.pos.x - s.pos.x, a.pos.z - s.pos.z) < a.radius + s.radius && Math.abs(dy) < a.height * 0.6 + s.radius) {
            s.hit.add(a);
            strike(g, a, { amount: s.dmg, el: s.el, from: s.pos.clone().sub(s.vel), source: "player", stagger: s.stagger, knock: s.knock, mods: s.mods, ability: s.ability, weapon: s.weapon });
            g.fx.burst(s.pos, col(s.el), 8, 5, 0.3);
            if (s.ability) g.abilityHit(s.ability, 1);
            if (s.weapon) g.weaponHit(s.weapon, a);
            if (s.weapon === "pistols" && g.char.weapons.pistols.level >= 6) { const o = this.nearest(a.pos, 9, s.hit as Set<Actor>); if (o) { s.vel.copy(o.center().sub(s.pos).normalize().multiplyScalar(s.vel.length())); s.dmg *= 0.6; s.hit.add(a); break; } }
            if (s.mods?.chain) { const o = this.nearest(a.pos, 10, s.hit as Set<Actor>); if (o) { g.fx.lightning(a.center(), o.center(), col(s.el)); strike(g, o, { amount: s.dmg * 0.6, el: s.el, from: a.pos, source: "player" }); } }
            if (s.pierce-- <= 0) { dead = true; break; }
          }
        }
        if (!dead) for (const pr of g.world.props) if (pr.alive && (pr.kind === "rock" || pr.kind === "crate" || pr.kind === "bush" || pr.kind === "corrupt") && Math.hypot(pr.x - s.pos.x, pr.z - s.pos.z) < pr.r + 0.3 && Math.abs(s.pos.y - pr.y - 1) < 1.5) { this.interact(s.pos, 1.2, s.el); if (pr.kind === "rock") dead = true; }
      } else if (!dead) {
        // walls, barriers and decoys stop hostile fire
        for (const w of this.walls) if (w.pts.some((q) => Math.hypot(q.x - s.pos.x, q.z - s.pos.z) < 1.1 && s.pos.y < q.y + 3)) { dead = true; break; }
        const d = Math.hypot(pl.pos.x - s.pos.x, pl.pos.z - s.pos.z);
        if (!dead && d < pl.radius + s.radius && s.pos.y > pl.pos.y - 0.4 && s.pos.y < pl.pos.y + 2.4) { pl.damage({ amount: s.dmg, el: s.el, from: s.pos.clone().sub(s.vel), source: "enemy", stagger: s.stagger }); dead = true; }
      }
      if (dead) {
        if (s.mods?.explode && s.team === "player") {
          g.fx.ring(s.pos, s.mods.explode, col(s.el), 0.4); g.fx.flashSphere(s.pos, s.mods.explode * 0.7, col(s.el)); g.fx.burst(s.pos, col2(s.el), 24, 10, 0.5);
          audio.sfx("boom", 0.4);
          this.area(s.pos, s.mods.explode, { amount: s.dmg * 0.55, el: s.el, stagger: s.stagger, mods: { stun: s.mods.stun } });
        } else { g.fx.burst(s.pos, col(s.el), 6, 3, 0.25); if (s.team === "player" && s.el !== "physical") this.interact(s.pos, 1.5, s.el); }
        g.scene.remove(s.mesh); this.shots.splice(i, 1);
      }
    }
    // zones
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt; z.tick -= dt;
      if (z.t <= 0) { this.removeZone(z); this.zones.splice(i, 1); continue; }
      if (z.vel) {
        if (z.mods.pull && z.vortex) { const t = this.nearest(z.pos, 16, new Set()); if (t) z.vel.lerp(t.pos.clone().sub(z.pos).setY(0).normalize().multiplyScalar(Math.max(4, z.vel.length())), dt * 2); }
        z.pos.addScaledVector(z.vel, dt); z.pos.y = this.ground(z.pos).y;
        z.mesh.position.set(z.pos.x, z.pos.y + 0.2, z.pos.z);
      }
      if (z.vortex) { z.vortex.position.copy(z.pos); z.vortex.children.forEach((c, j) => (c.rotation.z += dt * (6 + j))); }
      const c = ZONE_COLOR[z.kind];
      const rise = { fire: 3, molten: 2, steam: 1.4, water: 0.2, ice: 0.3, electric: 1, sand: 2.4, void: 1.6, holy: 2.6, mud: 0.3, blizzard: -2, wind: 4, earth: 1 }[z.kind];
      if (rise < 0) g.fx.field(z.pos.clone().setY(z.pos.y + 5), z.r, c, z.r * 0.3, rise, 1.6, 0.35);
      else g.fx.field(z.pos, z.r, c, z.r * (z.kind === "steam" ? 0.35 : 0.14), rise, 0.8, z.kind === "steam" ? 1.6 : z.kind === "fire" ? 0.55 : 0.3);
      if (z.kind === "electric" && Math.random() < dt * 9) { const a = Math.random() * 6.28, r = Math.random() * z.r; const p = new THREE.Vector3(z.pos.x + Math.cos(a) * r, z.pos.y, z.pos.z + Math.sin(a) * r); g.fx.lightning(p.clone().setY(p.y + 8), p, c, 0.12); }
      if (z.team === "player") {
        const pull = z.mods.pull || 0;
        for (const a of g.actors) {
          if (!a.alive || a.untargetable) continue;
          const dx = z.pos.x - a.pos.x, dz = z.pos.z - a.pos.z, d = Math.hypot(dx, dz);
          if (d < z.r + a.radius) {
            if (pull && d > 0.8 && !a.boss) { a.pos.x += (dx / d) * pull * 0.6 * dt; a.pos.z += (dz / d) * pull * 0.6 * dt; }
            if (z.kind === "mud") a.addStatus("mud", 0.6);
            if (z.kind === "steam" || z.kind === "sand") a.addStatus("blind", 0.5);
            if (z.kind === "ice") a.addStatus("chill", 0.6);
          }
        }
        if (z.tick <= 0) {
          z.tick = z.kind === "electric" ? 0.7 : 0.55;
          if (z.dmg > 0) this.area(z.pos, z.r, { amount: z.dmg, el: z.el, stagger: 4, ability: z.ability, mods: { mark: z.mods.mark, freeze: z.mods.freeze } }, z.pos);
          else this.interact(z.pos, z.r, z.el);
          if (z.mods.heal && pl.pos.distanceTo(z.pos) < z.r) pl.heal(z.mods.heal * 0.6 * pl.d.healPower);
        }
      } else if (z.tick <= 0) {
        z.tick = 0.6;
        if (Math.hypot(pl.pos.x - z.pos.x, pl.pos.z - z.pos.z) < z.r && pl.pos.y < z.pos.y + 1.5) pl.damage({ amount: z.dmg, el: z.el, from: z.pos, source: "env" });
      }
    }
    // walls
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.t -= dt; w.tick -= dt; w.rise = Math.min(1, w.rise + dt * 5);
      w.mesh.position.y = (w.rise - 1) * 3 + (w.t < 0.4 ? (w.t - 0.4) * 6 : 0);
      if (w.t <= 0) { g.scene.remove(w.mesh); this.walls.splice(i, 1); continue; }
      if (w.el === "fire") { w.mesh.children.forEach((c, j) => (c.scale.y = 0.85 + Math.sin(g.time * 14 + j) * 0.25)); if (Math.random() < 0.6) g.fx.field(w.pts[Math.floor(Math.random() * w.pts.length)], 0.8, 0xffa030, 3, 3, 0.6, 0.5); }
      if (w.tick <= 0) {
        w.tick = 0.45;
        for (const a of g.actors) if (a.alive && w.pts.some((q) => Math.hypot(q.x - a.pos.x, q.z - a.pos.z) < 1.3 + a.radius)) {
          if (w.el === "fire") { strike(g, a, { amount: w.dmg, el: "fire", from: a.pos, source: "player", stagger: 3 }); if (w.ability) g.abilityHit(w.ability, 1); }
          else if (w.el === "ice") a.addStatus("chill", 2);
        }
      }
    }
    // decoys
    for (let i = this.clones.length - 1; i >= 0; i--) {
      const c = this.clones[i];
      c.t -= dt; c.atk -= dt;
      const t = this.nearest(c.pos, 14, new Set());
      let action: "idle" | "attack" = "idle", move = 0;
      if (t) {
        const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
        c.yaw = Math.atan2(dx, dz);
        if (d > 2.2 + t.radius) { c.pos.x += (dx / d) * 7 * dt; c.pos.z += (dz / d) * 7 * dt; c.pos.y = this.ground(c.pos).y; move = 1; }
        else if (c.atk <= 0) { c.atk = 0.9; strike(g, t, { amount: c.dmg, el: "shadow", from: c.pos, source: "player", stagger: 6 }); g.fx.slash(c.pos.clone().setY(c.pos.y + 1), c.yaw, 2, 3, 0x9040ff); }
        if (c.atk > 0.65) action = "attack";
      }
      c.model.group.position.copy(c.pos); c.model.group.rotation.y = c.yaw;
      c.model.animate({ t: g.time + i, move, action, k: (0.9 - c.atk) / 0.25, pose: "slashR" }, dt);
      if (c.t <= 0) {
        g.fx.burst(c.pos.clone().setY(c.pos.y + 1), 0x9040ff, 24, 6);
        if (c.explode) this.area(c.pos, c.explode, { amount: c.dmg * 4, el: "shadow", stagger: 30 });
        c.model.dispose(); this.clones.splice(i, 1);
      }
    }
    for (let i = this.plates.length - 1; i >= 0; i--) { const p = this.plates[i]; p.t -= dt; if (p.t <= 0) { g.scene.remove(p.mesh); this.plates.splice(i, 1); } }
    // burning and wind-blown props
    for (const pr of g.world.props as Prop[]) {
      if (!pr.alive) continue;
      if (pr.burning > 0) {
        pr.burning -= dt;
        const p = new THREE.Vector3(pr.x, pr.y, pr.z);
        g.fx.field(p, 0.8, Math.random() < 0.5 ? 0xff6010 : 0xffc030, 1.5, 3.5, 0.6, 0.55);
        for (const a of g.actors) if (a.alive && a.pos.distanceTo(p) < 2.2) { a.addStatus("burn", 3); a.burnDps = Math.max(a.burnDps, 8 * pl.d.magicMult); }
        if (g.world.weather === "rain" || g.world.weather === "storm") pr.burning -= dt * 2;
        else if (pr.burning <= 0) g.breakProp(pr);
      }
      if (Math.abs(pr.vx) + Math.abs(pr.vz) > 0.2) {
        pr.x += pr.vx * dt; pr.z += pr.vz * dt; pr.vx *= 1 - dt * 2.5; pr.vz *= 1 - dt * 2.5; pr.y = Math.max(0, height(pr.x, pr.z));
        pr.mesh.position.set(pr.x, pr.y, pr.z); pr.mesh.rotation.y += dt * 4;
        const p = new THREE.Vector3(pr.x, pr.y, pr.z);
        for (const a of g.actors) if (a.alive && a.pos.distanceTo(p) < a.radius + pr.r) { strike(g, a, { amount: 25, el: "physical", from: p, source: "player", stagger: 25, knock: 6 }); pr.vx *= -0.4; pr.vz *= -0.4; }
      }
    }
  }
}

function stripMul(m: Mods): Mods {
  const out: Mods = {};
  for (const [k, v] of Object.entries(m) as [keyof Mods, number][]) if (!k.endsWith("Mul")) out[k] = v;
  return out;
}
export function angleDiff(a: number, b: number) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
