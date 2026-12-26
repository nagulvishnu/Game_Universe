import * as THREE from "three";
import { BOSSES, type BossDef, type Move } from "./data/bosses";
import { ELEMENTS, type ElementId } from "./data/combat";
import { makeBoss, type BossRig } from "./models/boss";
import type { AnimState } from "./models/creature";
import { newStatus, tickStatus, type Hit, type Target } from "./entity";
import { height, waterLevel } from "./world/terrain";
import { audio } from "./audio";
import { banner, bestiary, toast } from "./state";
import type { Engine } from "./engine";

type State = "dormant" | "intro" | "approach" | "windup" | "recover" | "transition" | "stagger" | "submerged" | "air" | "dying" | "dead";

const SUMMONS: Record<string, string> = { elderwood: "spider", inferno: "firewolf", monarch: "wraith", devourer: "voidling", stormfang: "wolf", admiral: "raider", executioner: "voidling" };

export class Boss implements Target {
  def: BossDef;
  rig: BossRig;
  group = new THREE.Group();
  pos = new THREE.Vector3();
  home = new THREE.Vector3();
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  height: number;
  alive = true;
  targetable = false;
  isBoss = true;
  status = newStatus();
  state: State = "dormant";
  phase = 0;
  private timer = 0;
  private windupDur = 1;
  private clock = 0;
  private yaw = 0;
  private lastMove: Move | null = null;
  private moveQueue: Move[] = [];
  staggerMeter = 0;
  staggerMax: number;
  private fought = 0;
  enraged = false;
  private flying = 0;
  private sink = 0;
  private dmgByElement: Partial<Record<ElementId, number>> = {};
  private adapted: ElementId | null = null;
  private dash: { dir: number; t: number } | null = null;
  private walls: { mesh: THREE.Mesh; col: ReturnType<Engine["physics"]["box"]>; t: number }[] = [];
  private decoys: { rig: BossRig; group: THREE.Group; t: number; alive: boolean }[] = [];
  onDeath: (() => void) | null = null;

  constructor(private g: Engine, id: string, x: number, z: number, scale = 1) {
    this.def = BOSSES[id];
    this.rig = makeBoss(this.def);
    this.group.add(this.rig.group);
    this.maxHp = this.hp = this.def.hp * scale;
    this.atk = this.def.atk * scale;
    this.staggerMax = this.def.stagger;
    this.radius = this.rig.radius;
    this.height = this.rig.height;
    this.pos.set(x, height(x, z), z);
    this.home.copy(this.pos);
    this.group.position.copy(this.pos);
    g.scene.add(this.group);
  }

  get weak() {
    return this.def.weak;
  }
  get resist() {
    return this.adapted ?? this.def.resist;
  }
  get fighting() {
    return this.alive && this.state !== "dormant" && this.state !== "dead" && this.state !== "dying";
  }
  get staggerFraction() {
    return this.state === "stagger" ? 1 : this.staggerMeter / this.staggerMax;
  }

  awaken(skipCinematic = false) {
    if (this.state !== "dormant") return;
    this.state = "intro";
    this.timer = skipCinematic ? 1.2 : 5;
    this.yaw = Math.atan2(this.g.player.pos.x - this.pos.x, this.g.player.pos.z - this.pos.z);
    bestiary(this.def.id).seen++;
    audio.sfx("roar");
    if (!skipCinematic) this.g.bossCinematic(this);
    else banner(this.def.name, this.def.title);
  }

  takeHit(hit: Hit): number {
    if (!this.alive || !this.targetable || this.state === "transition" || this.state === "intro") return 0;
    let dmg = hit.amount;
    if (hit.point) {
      const w = new THREE.Vector3();
      this.rig.weak.getWorldPosition(w);
      if (w.distanceTo(hit.point) < 1.5 * this.def.size) {
        dmg *= 1.5;
        this.g.floater(w, 0.8, "WEAK POINT", "weak");
      }
    }
    if (this.state === "stagger") dmg *= 1.5;
    this.hp -= dmg;
    if (hit.element) this.dmgByElement[hit.element] = (this.dmgByElement[hit.element] ?? 0) + dmg;
    if (this.state !== "stagger" && !hit.dot) {
      this.staggerMeter += hit.stagger;
      if (this.staggerMeter >= this.staggerMax && this.state !== "submerged" && this.state !== "air") {
        this.state = "stagger";
        this.timer = 4.5;
        this.staggerMeter = 0;
        this.staggerMax *= 1.2;
        this.moveQueue = [];
        this.dash = null;
        audio.sfx("parry");
        banner("STAGGERED", "Strike the exposed core!");
        this.g.slowmo(0.5, 0.35);
        this.g.vfx.shockwave(this.pos.clone().setY(this.pos.y + 1), 0xffffff, 9, 0.6);
      }
    }
    if (this.hp <= 0) this.die();
    return dmg;
  }

  private die() {
    this.hp = 0;
    this.alive = false;
    this.targetable = false;
    this.state = "dying";
    this.timer = 0;
    audio.sfx("roar");
    this.g.slowmo(2.2, 0.25);
    this.g.hitstop(0.25);
    this.g.vfx.shake = 1;
    this.clearSummons();
    this.g.gravityScale = 1;
    this.g.combat.hazards.forEach((h) => (h.linger = h.landed ? 0 : h.linger));
  }

  private clearSummons() {
    for (const w of this.walls) this.removeWall(w);
    this.walls = [];
    for (const d of this.decoys) d.group.removeFromParent();
    this.decoys = [];
    for (const c of this.g.creatures.list) if (c.temporary && c.alive) c.takeHit({ amount: 1e9, stagger: 0, knock: 0, from: this.pos, crit: false, dot: true });
  }
  private removeWall(w: { mesh: THREE.Mesh; col: ReturnType<Engine["physics"]["box"]> }) {
    w.mesh.removeFromParent();
    w.mesh.geometry.dispose();
    this.g.physics.remove(w.col);
  }

  private hazard(shape: Parameters<Engine["combat"]["hazard"]>[0]["shape"], delay: number, mult: number, extra: Partial<Parameters<Engine["combat"]["hazard"]>[0]> = {}) {
    this.g.combat.hazard({ shape, delay, damage: this.atk * mult * (this.enraged ? 1.35 : 1), element: this.def.element, owner: this, ...extra });
  }

  private spot(dist: number, angle: number) {
    return { x: this.pos.x + Math.sin(angle) * dist, z: this.pos.z + Math.cos(angle) * dist };
  }

  /** Begin a move: lay down warnings and return the wind-up duration. */
  private perform(move: Move): number {
    const g = this.g;
    const p = g.player.pos;
    const sp = (this.enraged ? 1.25 : 1) * this.def.phases[this.phase].speed;
    const T = (v: number) => v / Math.sqrt(sp);
    const aim = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    this.yaw = aim;
    const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    audio.sfx("warn");
    switch (move) {
      case "slam": {
        const c = this.spot(Math.min(dist, this.radius + 2), aim);
        this.hazard({ kind: "circle", ...c, r: 4 + this.def.size * 1.4 }, T(1.15), 1.2, { ground: true });
        return T(1.15);
      }
      case "targeted":
        for (let i = 0; i < 3; i++) g.combat.after(i * T(0.55), () => this.alive && this.hazard({ kind: "circle", x: g.player.pos.x, z: g.player.pos.z, r: 3.4 }, T(0.95), 0.85));
        return T(2);
      case "cone":
        this.hazard({ kind: "cone", x: this.pos.x, z: this.pos.z, r: 12 + this.def.size * 3, dir: aim, half: 0.55 }, T(1.2), 1.15);
        return T(1.2);
      case "line": {
        const len = Math.min(34, dist + 12);
        this.hazard({ kind: "line", x: this.pos.x, z: this.pos.z, dir: aim, len, w: 3.2 + this.def.size }, T(1.05), 1.1);
        if (this.def.model === "wolf" || this.def.model === "dragon" || this.def.model === "admiral") g.combat.after(T(1.05), () => this.alive && (this.dash = { dir: aim, t: (len - 4) / 40 }));
        else if (this.phase > 0) for (const off of [-0.5, 0.5]) this.hazard({ kind: "line", x: this.pos.x, z: this.pos.z, dir: aim + off, len, w: 3 }, T(1.35), 1);
        return T(1.1);
      }
      case "ring":
        // expanding shockwaves: jump them, dodge through them, or stand in the gaps
        for (let i = 0; i < 3; i++) this.hazard({ kind: "ring", x: this.pos.x, z: this.pos.z, r0: 2 + i * 6, r1: 6 + i * 6 }, T(1.1 + i * 0.5), 0.9, { ground: true });
        return T(2.1);
      case "rain":
        for (let i = 0; i < 14 + this.phase * 3; i++) {
          const a = Math.random() * 6.28, r = i < 3 ? Math.random() * 2 : Math.random() * 15;
          this.hazard({ kind: "circle", x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, r: 2.4 }, T(1.1) + i * 0.12, 0.75, { silent: i % 4 !== 0 });
        }
        return T(1.8);
      case "beam": {
        const dirSign = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < 9; i++) {
          const dir = aim + dirSign * (i * 0.34 - 1.1);
          this.hazard({ kind: "line", x: this.pos.x, z: this.pos.z, dir, len: 28, w: 2.4 }, T(0.9) + i * T(0.19), 0.9, {
            onLand: () => {
              const a = this.pos.clone().setY(this.pos.y + this.height * 0.6);
              const b = new THREE.Vector3(this.pos.x + Math.sin(dir) * 28, this.pos.y + 1, this.pos.z + Math.cos(dir) * 28);
              g.vfx.bolt(a, b, ELEMENTS[this.def.element].color, 0.35, 0.3, 0.2);
            },
          });
        }
        return T(2.6);
      }
      case "summon": {
        const id = SUMMONS[this.def.id] ?? "voidling";
        const have = g.creatures.list.filter((c) => c.temporary && c.alive).length;
        for (let i = 0; i < 3 - Math.min(3, have); i++) {
          const s = this.spot(7, aim + (i - 1) * 1.3);
          const c = g.creatures.spawn(id, s.x, s.z, { temporary: true, aggro: true, scale: Math.max(0.5, this.def.level / 14) });
          g.vfx.burst(c.pos.clone().setY(c.pos.y + 1), ELEMENTS[this.def.element].color, 25, 5, 0.4, 0.8);
        }
        return T(1.3);
      }
      case "clones": {
        for (let i = 0; i < 2; i++) {
          const a = aim + Math.PI + (i ? 1.6 : -1.6);
          const x = p.x + Math.sin(a) * 9, z = p.z + Math.cos(a) * 9;
          const rig = makeBoss(this.def);
          const group = new THREE.Group();
          group.add(rig.group);
          group.position.set(x, height(x, z), z);
          group.rotation.y = a + Math.PI;
          g.scene.add(group);
          this.decoys.push({ rig, group, t: 2.6, alive: true });
          g.vfx.burst(group.position.clone().setY(group.position.y + 2), 0xc070ff, 30, 6, 0.4, 0.7);
          this.hazard({ kind: "line", x, z, dir: a + Math.PI, len: 16, w: 2.6 }, T(1.5) + i * 0.35, 0.8);
        }
        this.hazard({ kind: "cone", x: this.pos.x, z: this.pos.z, r: 12, dir: aim, half: 0.45 }, T(2.2), 1.1);
        return T(2.2);
      }
      case "blink": {
        g.vfx.burst(this.pos.clone().setY(this.pos.y + 2), ELEMENTS[this.def.element].color, 35, 7, 0.45, 0.6);
        const back = g.player.yaw + Math.PI;
        this.pos.x = p.x + Math.sin(back) * 4;
        this.pos.z = p.z + Math.cos(back) * 4;
        this.pos.y = height(this.pos.x, this.pos.z);
        this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        g.vfx.burst(this.pos.clone().setY(this.pos.y + 2), ELEMENTS[this.def.element].color, 35, 7, 0.45, 0.6);
        this.hazard({ kind: "cone", x: this.pos.x, z: this.pos.z, r: 8, dir: this.yaw, half: 1 }, T(0.8), 1);
        return T(0.8);
      }
      case "dive": {
        this.state = "air";
        this.timer = 5.2;
        this.windupDur = 5.2;
        banner(this.def.name, "takes to the air — ranged attacks and dodging!");
        for (let i = 0; i < 3; i++) g.combat.after(0.9 + i * 0.75, () => {
          if (!this.alive) return;
          const from = this.pos.clone().setY(this.pos.y + this.height * 0.7);
          for (let j = -1; j <= 1; j++) {
            const dir = g.player.pos.clone().setY(g.player.pos.y + 1).sub(from).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), j * 0.18);
            g.combat.enemyShot(from, dir, 20, this.atk * 0.55, this.def.element, ELEMENTS[this.def.element].color);
          }
        });
        g.combat.after(3.6, () => this.alive && this.hazard({ kind: "circle", x: g.player.pos.x, z: g.player.pos.z, r: 7.5 }, 1.5, 1.4, {
          ground: true,
          onLand: () => {
            g.vfx.shake = 1;
          },
        }));
        g.combat.after(4.9, () => {
          if (!this.alive) return;
          const last = [...g.combat.hazards].reverse().find((h) => h.owner === this && h.shape.kind === "circle");
          if (last) {
            this.pos.x = last.shape.x;
            this.pos.z = last.shape.z;
          }
        });
        return 5.2;
      }
      case "freeze":
      case "lavapools": {
        const el: ElementId = move === "freeze" ? "ice" : "fire";
        for (let i = 0; i < 5; i++) {
          const a = i * 1.26 + this.clock, r = i === 0 ? 0 : 5 + Math.random() * 7;
          this.hazard({ kind: "circle", x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, r: 3.6 }, T(1.4), 0.5, { element: el, linger: 9, lingerDamage: this.atk * 0.14, chill: el === "ice", owner: undefined });
        }
        return T(1.5);
      }
      case "gravity":
        banner(this.def.name, this.def.id === "leviathan" ? "drags the tide inward!" : "bends gravity!");
        g.gravityScale = 0.32;
        g.pull = { x: this.pos.x, z: this.pos.z, strength: this.def.id === "leviathan" ? 5.5 : 3.5, t: 5 };
        g.combat.after(8, () => (g.gravityScale = 1));
        this.hazard({ kind: "circle", x: this.pos.x, z: this.pos.z, r: 8 }, T(3), 1.3, { ground: true });
        return T(1.6);
      case "submerge":
        this.state = "submerged";
        this.timer = 3.4;
        this.windupDur = 3.4;
        this.targetable = false;
        g.vfx.burst(this.pos.clone().setY(this.pos.y + 2), 0x9ae8ff, 60, 10, 0.5, 1);
        audio.sfx("splash");
        g.combat.after(1.6, () => {
          if (!this.alive) return;
          const x = g.player.pos.x, z = g.player.pos.z;
          this.hazard({ kind: "circle", x, z, r: 6.5 }, 1.7, 1.35, {
            onLand: () => {
              this.pos.set(x, height(x, z), z);
              g.vfx.burst(new THREE.Vector3(x, this.pos.y + 1, z), 0xbff4ff, 90, 14, 0.6, 1.2);
              audio.sfx("splash");
            },
          });
        });
        return 3.4;
      case "volley": {
        for (let w = 0; w < 2 + this.phase; w++) g.combat.after(0.7 + w * 0.45, () => {
          if (!this.alive) return;
          const from = this.pos.clone().setY(this.pos.y + Math.min(3, this.height * 0.6));
          const base = g.player.pos.clone().setY(g.player.pos.y + 1).sub(from).normalize();
          for (let i = -2; i <= 2; i++) g.combat.enemyShot(from, base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.2 + (w % 2) * 0.1), 17, this.atk * 0.45, this.def.element, ELEMENTS[this.def.element].color);
        });
        return T(1.2 + this.phase * 0.4);
      }
      case "roots": {
        const n = Math.ceil(dist / 3.4) + 2;
        for (let i = 1; i <= n; i++) {
          const s = this.spot(i * 3.4, aim);
          this.hazard({ kind: "circle", ...s, r: 1.9 }, T(0.8) + i * 0.13, 0.85, {
            silent: i % 3 !== 0,
            onLand: () => {
              for (let k = 0; k < 14; k++) g.vfx.emit(s.x, height(s.x, s.z) + k * 0.25, s.z, (Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2, this.def.colors[2], 0.6, 0.6, 3);
            },
          });
        }
        return T(1.5);
      }
      case "walls": {
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * 6.28, r = 7 + Math.random() * 6;
          const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          const rot = -a + Math.PI / 2;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.9), new THREE.MeshLambertMaterial({ color: this.def.colors[0], emissive: this.def.colors[2], emissiveIntensity: 0.18 }));
          mesh.position.set(x, height(x, z) + 1.2, z);
          mesh.rotation.y = rot;
          mesh.castShadow = true;
          g.scene.add(mesh);
          this.walls.push({ mesh, col: g.physics.box(x, height(x, z) + 1.2, z, 2.5, 1.5, 0.45, rot), t: 10 });
          g.vfx.ground(x, z, 2.5, this.def.colors[2], 20, 7);
        }
        audio.sfx("boom");
        return T(1);
      }
    }
  }

  private chooseMove() {
    const phase = this.def.phases[this.phase];
    if (!this.moveQueue.length) this.moveQueue = [...phase.moves].sort(() => Math.random() - 0.5);
    let m = this.moveQueue.shift()!;
    if (m === this.lastMove && this.moveQueue.length) {
      this.moveQueue.push(m);
      m = this.moveQueue.shift()!;
    }
    this.lastMove = m;
    return m;
  }

  private nextPhase() {
    this.phase++;
    const ph = this.def.phases[this.phase];
    this.state = "transition";
    this.timer = 2.4;
    this.moveQueue = [...ph.moves].reverse();
    this.dash = null;
    audio.sfx("roar");
    banner(ph.title, `${this.def.name} — phase ${this.phase + 1}`);
    this.g.vfx.shake = 0.8;
    this.g.vfx.shockwave(this.pos.clone().setY(this.pos.y + 1), ELEMENTS[this.def.element].color, 16, 1.2);
    this.g.slowmo(0.8, 0.4);
    const p = this.g.player;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (d < 8) this.g.knockPlayer((p.pos.x - this.pos.x) / (d || 1), (p.pos.z - this.pos.z) / (d || 1), 16);
    if (this.def.id === "devourer") {
      const top = (Object.entries(this.dmgByElement) as [ElementId, number][]).sort((a, b) => b[1] - a[1])[0];
      if (top && top[0] !== this.def.weak) {
        this.adapted = top[0];
        toast(`The Devourer adapts: it now resists ${ELEMENTS[top[0]].name}!`, "warn");
      }
    }
  }

  reset() {
    this.clearSummons();
    this.hp = this.maxHp;
    this.phase = 0;
    this.state = "dormant";
    this.targetable = false;
    this.staggerMeter = 0;
    this.enraged = false;
    this.adapted = null;
    this.fought = 0;
    this.pos.copy(this.home);
    this.g.gravityScale = 1;
  }

  update(dt: number) {
    const g = this.g;
    const p = g.player.pos;
    this.clock += dt;
    this.timer -= dt;
    const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    let anim: AnimState = "idle";
    let speed = 0;
    let prog = 0;

    for (let i = this.walls.length - 1; i >= 0; i--) {
      this.walls[i].t -= dt;
      if (this.walls[i].t <= 0) {
        this.removeWall(this.walls[i]);
        this.walls.splice(i, 1);
      }
    }
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.t -= dt;
      d.rig.animate({ state: d.t > 0.8 ? "windup" : "strike", t: this.clock, p: d.t > 0.8 ? 1 - (d.t - 0.8) / 1.8 : 1 - d.t / 0.8, speed: 0 }, dt);
      if (d.t <= 0) {
        g.vfx.burst(d.group.position.clone().setY(d.group.position.y + 2), 0xc070ff, 25, 5, 0.4, 0.6);
        d.group.removeFromParent();
        this.decoys.splice(i, 1);
      }
    }

    if (this.fighting) {
      this.fought += dt;
      if (!this.enraged && this.fought > this.def.enrage) {
        this.enraged = true;
        audio.sfx("roar");
        banner("ENRAGED", `${this.def.name} grows furious`);
      }
      const burn = tickStatus(this.status, dt);
      if (burn > 0 && this.targetable) g.combat.damage(this, { amount: burn, element: "fire", stagger: 0, knock: 0, from: this.pos, crit: false, dot: true });
      if (this.enraged && Math.random() < dt * 12) g.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.5), 0xff2020, 2, 2.5, 0.4, 0.8, -3);
    }

    const next = this.def.phases[this.phase + 1];
    if (next && this.alive && this.hp / this.maxHp <= next.at && (this.state === "approach" || this.state === "recover" || this.state === "windup")) this.nextPhase();

    switch (this.state) {
      case "dormant":
        anim = this.def.model === "titan" || this.def.model === "colossus" ? "sleep" : "idle";
        break;
      case "intro":
        anim = this.timer < 2 ? "windup" : "idle";
        prog = 1 - Math.max(0, this.timer) / 2;
        if (this.timer <= 0) {
          this.state = "approach";
          this.timer = 1;
          this.targetable = true;
        }
        break;
      case "approach": {
        this.targetable = true;
        const aim = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        const delta = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
        this.yaw += delta * Math.min(1, dt * 5);
        const want = this.radius + 3;
        if (dist > want && this.status.frozen <= 0) {
          speed = this.def.speed * this.def.phases[this.phase].speed * (this.enraged ? 1.25 : 1) * (this.status.chill > 0 ? 0.7 : 1) * (dist > 16 ? 1.8 : 1);
          this.pos.x += Math.sin(this.yaw) * speed * dt;
          this.pos.z += Math.cos(this.yaw) * speed * dt;
          anim = "move";
        }
        if (this.timer <= 0 && this.status.frozen <= 0) {
          const move = this.chooseMove();
          this.state = "windup";
          const d = this.perform(move);
          if ((this.state as State) === "windup") {
            this.timer = d;
            this.windupDur = d;
          }
        }
        break;
      }
      case "windup":
        anim = this.status.frozen > 0 ? "idle" : "windup";
        prog = 1 - Math.max(0, this.timer) / this.windupDur;
        if (this.timer <= 0) {
          this.state = "recover";
          this.timer = (this.enraged ? 0.9 : 1.6) / this.def.phases[this.phase].speed;
          audio.sfx("bite");
        }
        break;
      case "recover":
        anim = this.timer > 0.8 ? "strike" : "idle";
        prog = Math.min(1, (1.6 - this.timer) / 0.5);
        if (this.timer <= 0) {
          this.state = "approach";
          this.timer = 0.5 + Math.random() * 0.8;
        }
        break;
      case "transition":
        anim = "windup";
        prog = 1 - this.timer / 2.4;
        if (this.timer <= 0) {
          this.state = "approach";
          this.timer = 0.4;
        }
        break;
      case "stagger":
        anim = "stagger";
        if (Math.random() < dt * 10) g.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.8), 0xffffaa, 1, 2, 0.3, 0.8, 0);
        if (this.timer <= 0) {
          this.state = "approach";
          this.timer = 0.6;
        }
        break;
      case "air":
        anim = "fly";
        this.flying = Math.min(1, this.flying + dt * 1.4) * (this.timer < 0.5 ? this.timer * 2 : 1);
        this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
        if (this.timer <= 0) {
          this.flying = 0;
          this.state = "recover";
          this.timer = 2;
        }
        break;
      case "submerged":
        this.sink = Math.min(1, this.sink + dt * 1.8);
        if (this.timer <= 0) {
          this.state = "recover";
          this.timer = 2;
          this.targetable = true;
          this.sink = 0.6;
        }
        break;
      case "dying":
        anim = "death";
        prog = Math.min(1, -this.timer / 3);
        if (Math.random() < dt * 30) g.vfx.burst(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * this.height, (Math.random() - 0.5) * 4)), this.def.colors[2], 6, 4, 0.5, 1.2, -2);
        if (-this.timer > 3.4) {
          this.state = "dead";
          this.onDeath?.();
        }
        break;
      case "dead":
        anim = "death";
        prog = 1;
        break;
    }

    if (this.dash) {
      this.dash.t -= dt;
      this.pos.x += Math.sin(this.dash.dir) * 40 * dt;
      this.pos.z += Math.cos(this.dash.dir) * 40 * dt;
      g.vfx.ground(this.pos.x, this.pos.z, 1.5, ELEMENTS[this.def.element].color, 4, 4);
      if (this.dash.t <= 0) this.dash = null;
    }
    // stay inside the lair
    const dx = this.pos.x - this.home.x, dz = this.pos.z - this.home.z, hd = Math.hypot(dx, dz);
    if (hd > 30) {
      this.pos.x = this.home.x + (dx / hd) * 30;
      this.pos.z = this.home.z + (dz / hd) * 30;
    }
    if (this.state !== "submerged") this.sink = Math.max(0, this.sink - dt * 2);
    const ground = height(this.pos.x, this.pos.z);
    const wl = waterLevel(this.pos.x, this.pos.z);
    this.pos.y = ground + this.flying * 9;
    this.group.position.set(this.pos.x, (this.def.model === "leviathan" ? Math.max(ground, wl - 0.8) : this.pos.y) - this.sink * this.height * 1.2, this.pos.z);
    this.group.rotation.y = this.yaw;
    this.group.visible = !(this.state === "submerged" && this.sink >= 1) && Math.hypot(dx, dz) < 200;
    this.rig.animate({ state: anim, t: this.clock, p: prog, speed }, dt);
    if (this.alive && dist < 60 && Math.random() < dt * 4) g.vfx.burst(this.pos.clone().setY(this.pos.y + Math.random() * this.height), this.def.colors[2], 1, 0.8, 0.22, 1.4, -1);
  }

  dispose() {
    for (const w of this.walls) this.removeWall(w);
    this.walls = [];
    for (const d of this.decoys) d.group.removeFromParent();
    this.group.removeFromParent();
    this.g.gravityScale = 1;
  }
}
