/* Creature ecosystem AI and multi-phase boss behaviour. */
import * as THREE from "three";
import { CREATURES, BOSSES, type CreatureDef, type BossDef, type Attack } from "../data/creatures";
import { ELEMENT_INFO, ELEMENTS, type Element, type DamageType } from "../data/elements";
import { passiveRank } from "../state/character";
import { banner } from "../state/store";
import { audio } from "./audio";
import { Actor, type Hit } from "./combat";
import { creatureModel, type Model, type Action } from "./models";
import { angleDiff } from "./magic";
import { height } from "./worldgen";
import type { Game } from "./game";

export type AiState = "roam" | "sleep" | "feed" | "patrol" | "chase" | "attack" | "flee" | "search" | "return" | "hunt" | "alert";
const elColor = (el?: DamageType) => (!el || el === "physical" ? 0xff3030 : ELEMENT_INFO[el].color);

export class Creature extends Actor {
  def: CreatureDef;
  model: Model;
  home = new THREE.Vector3();
  state: AiState = "roam";
  stateT = 0;
  private dest = new THREE.Vector3();
  private lastSeen = new THREE.Vector3();
  private prey: Creature | null = null;
  private cds = new Map<Attack, number>();
  protected atk: { a: Attack; t: number; done: boolean; dir: THREE.Vector3; at: THREE.Vector3; hit: boolean } | null = null;
  protected recover = 0;
  private slot = Math.random() * 6.28;
  private lod = 0;
  dmgScale = 1;
  speedScale = 1;
  aggro = false;
  summoned = false;
  illusion = false;
  deadT = 0;
  hover = 0;
  rageOn = false;

  constructor(g: Game, id: string, pos: THREE.Vector3, scale = 1, def?: CreatureDef) {
    super();
    this.def = def || CREATURES[id];
    const d = this.def;
    this.name = d.name;
    this.maxHp = this.hp = Math.round(d.hp * scale * (g.difficulty === "hard" ? 1.3 : g.difficulty === "story" ? 0.7 : 1));
    this.dmgScale = (0.75 + scale * 0.25) * (g.difficulty === "hard" ? 1.35 : g.difficulty === "story" ? 0.55 : 1);
    this.weak = d.weak; this.resist = d.resist; this.corrupted = !!d.corrupted; this.elite = !!d.elite || !!d.legendary;
    const big = d.rig === "brute" || d.rig === "treant" || d.rig === "horror" || d.rig === "crab";
    this.radius = (big ? 0.75 : d.rig === "wisp" ? 0.45 : 0.7) * d.size;
    this.poise = d.legendary ? 220 : d.elite ? 140 : d.size > 1.3 ? 80 : 45;
    this.model = creatureModel({ rig: d.rig, size: d.size, color: d.color, accent: d.accent, bossId: BOSSES[d.id] ? d.id : undefined, corrupted: d.corrupted });
    this.height = this.model.height;
    this.pos.copy(pos); this.home.copy(pos); this.dest.copy(pos);
    this.yaw = Math.random() * 6.28;
    this.model.group.position.copy(pos);
    g.scene.add(this.model.group);
  }

  protected face(x: number, z: number, dt: number, rate = 8) {
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.yaw += angleDiff(want, this.yaw) * Math.min(1, dt * rate);
  }
  protected moveToward(g: Game, x: number, z: number, speed: number, dt: number) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.4) return 0;
    const weather = g.world.weather;
    const wm = (this.def.element === "fire" && (weather === "rain" || weather === "storm")) ? 0.75 : (this.def.element === "ice" && (weather === "snow" || weather === "blizzard")) ? 1.25 : (this.def.element === "lightning" && weather === "storm") ? 1.2 : 1;
    const step = Math.min(d, speed * this.speedScale * this.speedMult * wm * dt);
    const nx = this.pos.x + (dx / d) * step, nz = this.pos.z + (dz / d) * step;
    if (this.canStand(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
    else { // slide around obstacles
      const a = Math.atan2(dx, dz) + 1.3; const sx = this.pos.x + Math.sin(a) * step, sz = this.pos.z + Math.cos(a) * step;
      if (this.canStand(sx, sz)) { this.pos.x = sx; this.pos.z = sz; } else this.dest.copy(this.home);
    }
    g.magic.blocks(this.pos, this.radius);
    this.face(x, z, dt);
    return step / dt / Math.max(1, this.def.speed);
  }
  private canStand(x: number, z: number) {
    const h = height(x, z);
    if (x > 2000) return h > 0;
    if (this.def.flying) return h > -20;
    if (this.def.aquatic) return h < 3;
    return h > -0.9 && Math.abs(h - Math.max(this.pos.y, -0.9)) < 3;
  }

  alert(pos: THREE.Vector3) {
    if (!this.alive || this.aggro || this.def.temper === "passive") return;
    if (this.state === "sleep" || this.def.temper === "hostile" || this.def.temper === "pack") { this.state = "search"; this.stateT = 6; this.lastSeen.copy(pos); }
  }

  protected onDamaged(g: Game, hit: Hit) {
    if (hit.source !== "player") return;
    if (this.def.temper === "passive") { this.state = "flee"; this.stateT = 6; return; }
    if (!this.aggro) {
      this.aggro = true; this.state = "chase";
      if (this.def.temper === "pack") for (const a of g.actors) if (a instanceof Creature && a.def.id === this.def.id && a.pos.distanceTo(this.pos) < 25) { a.aggro = true; a.state = "chase"; }
    }
    if (!hit.dot && !this.elite && !this.boss && this.atk && !this.atk.done && (hit.stagger || 0) >= 25) { this.atk = null; this.recover = 0.4; }
  }

  update(g: Game, dt: number) {
    if (!this.alive) {
      this.deadT += dt;
      this.pos.y += (Math.max(height(this.pos.x, this.pos.z), -0.5) - this.pos.y) * Math.min(1, dt * 4);
      this.model.group.position.copy(this.pos);
      this.model.animate({ t: g.time, move: 0, action: "dead", k: this.deadT }, dt);
      if (this.deadT > 2.2) this.model.group.position.y -= (this.deadT - 2.2) * 0.8;
      return;
    }
    const pl = g.player;
    const pdist = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    // lightweight simulation for distant creatures
    if (pdist > 90 && !this.boss) {
      this.model.group.visible = false;
      this.lod += dt;
      if (this.lod > 1) {
        this.lod = 0; this.aggro = false; this.state = "roam"; this.atk = null;
        const nx = this.pos.x + (Math.random() - 0.5) * 6, nz = this.pos.z + (Math.random() - 0.5) * 6;
        if (this.canStand(nx, nz) && Math.hypot(nx - this.home.x, nz - this.home.z) < 20) { this.pos.x = nx; this.pos.z = nz; this.pos.y = Math.max(height(nx, nz), -0.5); this.model.group.position.copy(this.pos); }
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.05);
      }
      return;
    }
    this.model.group.visible = true;
    this.tickStatuses(g, dt);
    this.stateT -= dt;
    let move = 0, action: Action = "idle", k = 0, pose = "";
    // knockback
    if (this.push.lengthSq() > 0.05) {
      const nx = this.pos.x + this.push.x * dt, nz = this.pos.z + this.push.z * dt;
      if (this.canStand(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
      this.push.multiplyScalar(Math.max(0, 1 - dt * 6));
    }

    if (this.disabled) {
      action = "stunned"; this.atk = null;
    } else if (this.atk) {
      const at = this.atk; at.t += dt;
      const speed = this.rageOn ? 0.72 : 1;
      const wind = at.a.windup * speed;
      if (at.t < wind) { action = "windup"; k = at.t / wind; if (at.a.kind !== "charge" && at.a.kind !== "lunge") this.face(pl.pos.x, pl.pos.z, dt, 3); }
      else {
        if (!at.done) { at.done = true; this.execute(g, at.a); }
        const active = at.a.kind === "charge" ? 0.8 : at.a.kind === "lunge" ? 0.4 : at.a.kind === "breath" ? 1.1 : 0.3;
        const t = at.t - wind;
        action = "attack"; k = Math.min(1, t / 0.3);
        if (at.a.kind === "charge" || at.a.kind === "lunge") {
          const sp = at.a.kind === "charge" ? at.a.range / 0.8 : Math.min(at.a.range, at.at.distanceTo(this.pos) * 3 + 4) / 0.4;
          const nx = this.pos.x + at.dir.x * sp * dt, nz = this.pos.z + at.dir.z * sp * dt;
          if (this.canStand(nx, nz) && !g.magic.blocks(this.pos, this.radius)) { this.pos.x = nx; this.pos.z = nz; }
          move = 1.5;
          if (!at.hit && pdist < this.radius + 1.2 && Math.abs(pl.pos.y - this.pos.y) < 3) { at.hit = true; this.hurtPlayer(g, at.a, at.a.dmg); }
          if (this.boss || this.elite) g.fx.field(this.pos, this.radius, elColor(at.a.el), 3, 1, 0.5, 0.5);
        }
        if (t > active) { this.atk = null; this.recover = this.boss ? (this.rageOn ? 0.35 : 0.8) : 0.55; }
      }
      pose = at.a.kind === "slam" ? "over" : "";
    } else {
      this.recover -= dt;
      [move, action, pose] = this.think(g, dt, pdist);
    }
    // vertical position
    const h = height(this.pos.x, this.pos.z);
    let y = this.pos.x > 2000 ? Math.max(1, h) : Math.max(h, this.def.aquatic ? -0.6 : -0.9);
    if (y < -5) y = this.home.y;
    y += this.def.flying && !this.boss ? (this.def.rig === "wyvern" ? (this.aggro ? 1.2 : this.state === "sleep" ? 0 : 3.5) : 0.4) : 0;
    y += this.hover;
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * 6);
    g.magic.blocks(this.pos, this.radius * 0.6);
    const flying = this.hover > 1 || (this.def.flying && this.def.rig === "wyvern" && this.pos.y - h > 1);
    this.model.group.position.copy(this.pos);
    this.model.group.rotation.y = this.yaw;
    this.model.animate({ t: g.time + this.slot, move: this.frozen ? 0 : move, action: this.frozen ? "idle" : action, k, pose: flying ? "fly" : pose }, this.frozen ? 0 : dt);
    this.model.skin.flash(this.flashT > 0 ? 0.9 : this.frozen ? 0.55 : this.rageOn ? 0.2 + Math.sin(g.time * 8) * 0.1 : 0, this.flashT > 0 ? 0xffffff : this.frozen ? 0x80d0ff : 0xff2000);
  }

  private think(g: Game, dt: number, pdist: number): [number, Action, string] {
    const d = this.def, pl = g.player;
    const night = g.char.time < 0.22 || g.char.time > 0.8;
    const P = passiveRank(g.char, "stealthUp");
    let sight = d.temper === "hostile" ? 17 : d.temper === "pack" ? 19 : d.temper === "territorial" ? 9 : 7;
    sight *= (1 - P * 0.15) * (this.has("blind") ? 0.2 : 1) * (g.world.weather === "fog" || g.world.weather === "blizzard" ? 0.65 : g.world.weather === "rain" ? 0.85 : 1) * (night && d.night ? 1.4 : 1);
    if (this.state === "sleep") sight *= 0.35;
    if (this.boss || this.summoned) sight = 90;
    const visible = !pl.dead && pl.stealth <= 0 && pdist < sight && Math.abs(pl.pos.y - this.pos.y) < 10;

    if (d.temper === "passive") {
      if (pdist < (pl.sprinting ? 12 : 6) && this.state !== "flee") { this.state = "flee"; this.stateT = 3; }
      const predator = g.actors.find((a) => a instanceof Creature && a.alive && a.prey === this && a.pos.distanceTo(this.pos) < 10) as Creature | undefined;
      if (this.state === "flee" || predator) {
        const from = predator ? predator.pos : pl.pos;
        if (this.stateT <= 0 && !predator) this.state = "roam";
        const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
        return [this.moveToward(g, this.pos.x + (dx / l) * 6, this.pos.z + (dz / l) * 6, d.speed, dt), "idle", ""];
      }
    } else if (visible) {
      if (!this.aggro) {
        this.aggro = true;
        g.char.bestiary[d.id] ||= { kills: 0, first: new Date().toLocaleDateString() };
        if (!this.boss && Math.random() < 0.8) audio.sfx(d.rig === "wisp" ? "chirp" : "growl", 0.8);
        if (d.temper === "pack") for (const a of g.actors) if (a instanceof Creature && a.def.id === d.id && a.pos.distanceTo(this.pos) < 22) a.aggro = true;
      }
      this.lastSeen.copy(pl.pos); this.state = "chase"; this.stateT = 5;
    }

    if (this.aggro && d.temper !== "passive") {
      const leash = this.boss || this.summoned || this.pos.x > 2000 ? 500 : d.temper === "territorial" ? 32 : 55;
      if (pl.dead || Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > leash) { this.aggro = false; this.state = "return"; return [0, "idle", ""]; }
      const lost = pl.stealth > 0 || pdist > Math.max(34, sight * 2) || (this.has("blind") && pdist > 5);
      if (lost && !this.boss && !this.summoned) { this.aggro = false; this.state = "search"; this.stateT = 6; return [0, "idle", ""]; }
      if (!this.elite && !this.boss && d.rig === "quad" && this.hp < this.maxHp * 0.18 && !this.summoned) {
        const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, l = Math.hypot(dx, dz) || 1;
        return [this.moveToward(g, this.pos.x + (dx / l) * 6, this.pos.z + (dz / l) * 6, d.speed * 0.8, dt), "idle", ""];
      }
      const clone = g.magic.clones.find((c) => c.pos.distanceTo(this.pos) < 16 && c.pos.distanceTo(this.pos) < pdist + 3);
      const tx = clone && !this.boss ? clone.pos.x : pl.pos.x, tz = clone && !this.boss ? clone.pos.z : pl.pos.z;
      const dist = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      for (const [a, t] of this.cds) if (t > 0) this.cds.set(a, t - dt);
      if (this.recover <= 0 && this.stateT > -99) {
        const usable = d.attacks.concat(this.extraAttacks()).filter((a) => (this.cds.get(a) || 0) <= 0 && this.canUse(a, dist));
        const list = this.filterAttacks(usable);
        if (list.length) {
          const a = list[Math.floor(Math.random() * list.length)];
          this.begin(g, a, new THREE.Vector3(tx, pl.pos.y, tz));
          return [0, "windup", ""];
        }
      }
      const ranged = d.rig === "wisp";
      const keep = ranged ? 11 : this.radius + 1.3;
      // packs surround their target instead of stacking
      const ring = d.temper === "pack" && dist < 9 ? 2.6 + this.radius : 0;
      const gx = tx + Math.sin(this.slot + g.time * 0.3) * ring, gz = tz + Math.cos(this.slot + g.time * 0.3) * ring;
      let move = 0;
      if (dist > keep) move = this.moveToward(g, gx, gz, d.speed, dt);
      else if (ranged && dist < 7) move = this.moveToward(g, this.pos.x * 2 - tx, this.pos.z * 2 - tz, d.speed * 0.7, dt);
      this.face(tx, tz, dt, 4);
      return [move, "idle", ""];
    }

    switch (this.state) {
      case "search": {
        const move = this.moveToward(g, this.lastSeen.x, this.lastSeen.z, d.speed * 0.6, dt);
        if (!move) this.yaw += dt * 1.6;
        if (this.stateT <= 0) this.state = "return";
        return [move, "idle", ""];
      }
      case "return": {
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt);
        const move = this.moveToward(g, this.home.x, this.home.z, d.speed * 0.8, dt);
        if (!move) this.state = "roam";
        return [move, "idle", ""];
      }
      case "hunt": {
        const p = this.prey;
        if (!p || !p.alive || this.stateT <= 0 || p.pos.distanceTo(this.pos) > 30) { this.state = "roam"; this.prey = null; return [0, "idle", ""]; }
        if (p.pos.distanceTo(this.pos) > this.radius + p.radius + 0.6) return [this.moveToward(g, p.pos.x, p.pos.z, d.speed * 0.85, dt), "idle", ""];
        this.face(p.pos.x, p.pos.z, dt);
        if (this.recover <= 0) {
          this.recover = 1.4;
          p.receive(g, { amount: d.attacks[0]?.dmg * 1.2 || 10, el: "physical", from: this.pos, source: "enemy", noReact: true });
          if (!p.alive) { this.state = "feed"; this.stateT = 7; this.prey = null; }
          else if (p.def.temper !== "passive") { p.state = "hunt"; p.prey = this; p.stateT = 10; }
        }
        return [0, this.recover > 1 ? "attack" : "idle", ""];
      }
      case "feed": if (this.stateT <= 0) this.state = "roam"; return [0, "idle", "feed"];
      case "sleep": if (this.stateT <= 0 && !(d.diurnal && night)) this.state = "roam"; return [0, "sit", ""];
      default: {
        if (this.stateT <= 0) {
          this.stateT = 3 + Math.random() * 5;
          const r = Math.random();
          if ((d.diurnal && night) || r < 0.08) { this.state = "sleep"; this.stateT = 12; }
          else if (r < 0.2) { this.state = "feed"; this.stateT = 4; }
          else if (r < 0.4 && d.temper !== "passive" && !this.boss) {
            this.prey = (g.actors.find((a) => a !== this && a instanceof Creature && a.alive && a.pos.distanceTo(this.pos) < 20 && !a.elite &&
              (a.def.temper === "passive" || (a.corrupted !== this.corrupted && this.pos.x < 2000))) as Creature) || null;
            if (this.prey) { this.state = "hunt"; this.stateT = 14; }
          } else {
            // patrol around home territory
            this.state = r < 0.6 ? "patrol" : "roam";
            const a = this.state === "patrol" ? this.slot + Math.floor(g.time / 9) * 2.1 : Math.random() * 6.28;
            const rr = this.state === "patrol" ? 12 : 4 + Math.random() * 6;
            this.dest.set(this.home.x + Math.sin(a) * rr, 0, this.home.z + Math.cos(a) * rr);
          }
        }
        return [this.moveToward(g, this.dest.x, this.dest.z, d.speed * 0.35, dt) * 0.8, "idle", ""];
      }
    }
  }

  protected extraAttacks(): Attack[] { return []; }
  protected filterAttacks(a: Attack[]) { return a; }
  private canUse(a: Attack, dist: number) {
    switch (a.kind) {
      case "melee": return dist < a.range + this.radius * 0.6;
      case "slam": case "nova": return dist < (a.radius || a.range);
      case "lunge": case "charge": return dist > this.radius + 3 && dist < a.range + 2;
      case "breath": return dist < a.range;
      case "summon": case "illusion": return true;
      default: return dist < a.range + 6;
    }
  }
  private begin(g: Game, a: Attack, target: THREE.Vector3) {
    const dir = target.clone().sub(this.pos).setY(0).normalize();
    this.atk = { a, t: 0, done: false, dir, at: target.clone(), hit: false };
    this.cds.set(a, a.cd * (this.rageOn ? 0.65 : 1) * (0.9 + Math.random() * 0.3));
    this.yaw = Math.atan2(dir.x, dir.z);
    const wind = a.windup * (this.rageOn ? 0.72 : 1);
    const color = elColor(a.el);
    const ground = this.pos.clone(); ground.y = Math.max(height(ground.x, ground.z), 0);
    if (a.kind === "slam" || a.kind === "nova") g.fx.telegraphCircle(ground, a.radius || 6, wind, color);
    if (a.kind === "charge") g.fx.telegraphLine(ground, this.yaw, a.range, this.radius * 2, wind, color);
    if (a.kind === "lunge") g.fx.telegraphLine(ground, this.yaw, Math.min(a.range, this.pos.distanceTo(target) + 2), this.radius * 1.4, wind, color);
    if (a.kind === "melee" && (this.boss || this.elite)) g.fx.telegraphCircle(ground.clone().addScaledVector(dir, a.range * 0.55), a.range * 0.65, wind, color);
    if (a.kind === "breath") for (const off of [-0.45, 0, 0.45]) g.fx.telegraphLine(ground, this.yaw + off, a.range, 2.5, wind, color);
    if (this.boss) g.fx.burst(this.center(), color, 14, 6, 0.5, 0.5, 0);
    this.onBegin(a);
  }
  protected onBegin(_a: Attack) {}

  protected hurtPlayer(g: Game, a: Attack, dmg: number) {
    g.player.damage({ amount: dmg * this.dmgScale * (this.rageOn ? 1.2 : 1), el: a.el || "physical", from: this.pos, source: "enemy", attacker: this, stagger: a.kind === "melee" ? 10 : 25 });
  }

  protected execute(g: Game, a: Attack) {
    const pl = g.player;
    const origin = this.pos.clone(); origin.y += this.height * 0.6 - this.hover * 0.1;
    const el = a.el || "physical";
    const color = elColor(a.el);
    const circleHit = (p: THREE.Vector3, r: number, dmg = a.dmg) => {
      if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < r + pl.radius && pl.pos.y < p.y + 2.2) this.hurtPlayer(g, a, dmg);
    };
    const groundAt = (x: number, z: number) => new THREE.Vector3(x, Math.max(height(x, z), x > 2000 ? 1 : 0), z);
    const boom = (p: THREE.Vector3, r: number) => { g.fx.ring(p, r, color, 0.45); g.fx.burst(p, color, 18, r * 1.5, 0.6, 0.55, 9); g.fx.flashSphere(p, r * 0.6, color); audio.sfx("boom", Math.min(1, r / 10)); };
    switch (a.kind) {
      case "melee": {
        const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
        g.fx.slash(origin.clone().setY(this.pos.y + Math.min(2, this.height * 0.45)), this.yaw, 2.4, a.range + this.radius * 0.5, color, 0.15);
        if (dist < a.range + this.radius * 0.6 + pl.radius && Math.abs(angleDiff(Math.atan2(dx, dz), this.yaw)) < 1.25 && Math.abs(pl.pos.y - this.pos.y) < 4) this.hurtPlayer(g, a, a.dmg);
        if (this.boss) { g.fx.shake = 0.3; audio.sfx("greatsword"); }
        break;
      }
      case "slam": case "nova": {
        const p = groundAt(this.pos.x, this.pos.z);
        boom(p, a.radius || 6); circleHit(p, a.radius || 6);
        g.magic.interact(p, (a.radius || 6) * 0.6, "physical");
        if (this.boss) g.fx.shake = 0.9;
        break;
      }
      case "shot": {
        const n = a.count || 1;
        const to = pl.pos.clone(); to.y += 1;
        const dir = to.sub(origin).normalize();
        for (let i = 0; i < n; i++) {
          const d = dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (i - (n - 1) / 2) * 0.17);
          g.magic.shoot({ pos: origin.clone().addScaledVector(d, this.radius), dir: d, speed: this.boss ? 24 : 18, el, team: "enemy", dmg: a.dmg * this.dmgScale, range: a.range + 14, size: this.boss ? 1.8 : 1, radius: this.boss ? 0.8 : 0.45 });
        }
        audio.element(el, 0.6);
        break;
      }
      case "breath": {
        for (let i = 0; i < 6; i++) g.after(i * 0.17, () => {
          if (!this.alive || this.disabled) return;
          const o = this.pos.clone(); o.y += this.height * 0.65;
          const to = o.clone().add(new THREE.Vector3(Math.sin(this.yaw) * a.range, pl.pos.y + 1 - o.y, Math.cos(this.yaw) * a.range)).sub(o).normalize();
          for (let k = 0; k < 24; k++) {
            const d = to.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (Math.random() - 0.5) * 0.9);
            const v = a.range * 1.8 * (0.6 + Math.random() * 0.5);
            g.fx.particle(o.x, o.y, o.z, d.x * v, d.y * v, d.z * v, color, 0.55, this.boss ? 1.4 : 0.8);
          }
          const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z;
          if (Math.hypot(dx, dz) < a.range && Math.abs(angleDiff(Math.atan2(dx, dz), this.yaw)) < 0.6) this.hurtPlayer(g, a, a.dmg * 0.3);
        });
        audio.element(el);
        break;
      }
      case "rain": {
        const n = a.count || 5, r = a.radius || 3;
        for (let i = 0; i < n; i++) g.after(i * 0.16, () => {
          if (!this.alive) return;
          const ang = Math.random() * 6.28, d = i % 3 === 0 ? 0 : 2 + Math.random() * 11;
          const p = groundAt(pl.pos.x + Math.cos(ang) * d, pl.pos.z + Math.sin(ang) * d);
          g.fx.telegraphCircle(p, r, 1, color);
          g.after(1, () => { if (el === "lightning") g.fx.lightning(p.clone().setY(p.y + 30), p, color, 0.3); boom(p, r); circleHit(p, r); });
        });
        break;
      }
      case "lines": {
        const n = a.count || 3;
        const base = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
        const spread = n > 5 ? (Math.PI * 2) / n : 0.42;
        for (let i = 0; i < n; i++) {
          const yaw = base + (i - (n > 5 ? 0 : (n - 1) / 2)) * spread;
          const start = groundAt(this.pos.x, this.pos.z);
          g.fx.telegraphLine(start, yaw, a.range, 2.4, 0.8, color);
          g.after(0.8, () => {
            let struck = false;
            for (let s = 3; s < a.range; s += 3) g.after(s * 0.012, () => {
              const p = groundAt(start.x + Math.sin(yaw) * s, start.z + Math.cos(yaw) * s);
              g.fx.burst(p, color, 9, 8, 0.55, 0.7, 20);
              if (!struck && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 2 && pl.pos.y < p.y + 1.8) { struck = true; this.hurtPlayer(g, a, a.dmg); }
            });
          });
        }
        audio.element(el);
        break;
      }
      case "summon": {
        if (g.actors.filter((x) => x.alive && (x as Creature).summoned).length >= 4) break;
        const minion: Record<string, string> = { verdant: "wolf", tidemark: "crab", ashen: "firewolf", shadowfall: "phantom", celestial: "windspirit", frostveil: "frostwolf", abyss: "crawler" };
        const id = this.def.id === "nightmother" ? "spider" : minion[this.def.habitat] || "wolf";
        for (let i = 0; i < (a.count || 2); i++) {
          const ang = (i / (a.count || 2)) * 6.28 + this.yaw;
          const c = g.spawn(id, groundAt(this.pos.x + Math.sin(ang) * 7, this.pos.z + Math.cos(ang) * 7), 0.7);
          c.summoned = true; c.aggro = true;
          g.fx.flashSphere(c.pos, 2.5, 0x9040ff);
        }
        audio.sfx("roar");
        break;
      }
      case "blink": {
        g.fx.burst(this.center(), color, 30, 8, 0.6);
        const behind = new THREE.Vector3(-Math.sin(pl.yaw), 0, -Math.cos(pl.yaw)).multiplyScalar(this.radius + 2);
        const r = a.radius;
        const dest = r ? pl.pos.clone() : pl.pos.clone().add(behind);
        const p = groundAt(dest.x, dest.z);
        g.fx.telegraphCircle(p, r || this.radius + 2.2, 0.55, color);
        this.untargetable = true; this.model.skin.opacity(0.15);
        g.after(0.55, () => {
          this.untargetable = false; this.model.skin.opacity(1);
          if (!this.alive) return;
          this.pos.copy(p); this.yaw = Math.atan2(pl.pos.x - p.x, pl.pos.z - p.z);
          boom(p, r || this.radius + 2.2); circleHit(p, r || this.radius + 2.2);
          this.onBlink();
        });
        break;
      }
      case "pull": {
        const p = groundAt(this.pos.x, this.pos.z);
        g.fx.telegraphCircle(p, a.radius || 6, 1.4, color);
        for (let i = 0; i < 14; i++) g.after(i * 0.1, () => {
          if (!this.alive) return;
          const dx = this.pos.x - pl.pos.x, dz = this.pos.z - pl.pos.z, d = Math.hypot(dx, dz) || 1;
          if (d < a.range && d > this.radius + 1) { pl.drag((dx / d) * 1.1, (dz / d) * 1.1); }
          g.fx.field(p, a.radius || 6, color, 10, 1.5);
        });
        g.after(1.4, () => { if (this.alive) { boom(p, a.radius || 6); circleHit(p, a.radius || 6); } });
        break;
      }
      case "lift": {
        const p = groundAt(pl.pos.x, pl.pos.z);
        const r = a.radius || 10;
        g.fx.telegraphCircle(p, r, 1, color);
        g.after(1, () => {
          if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < r) { this.hurtPlayer(g, a, a.dmg); pl.launch(17); }
          for (let i = 0; i < 8; i++) g.after(i * 0.1, () => g.fx.field(p, r, color, 25, 12, 0.9, 0.4));
        });
        break;
      }
      case "illusion": g.spawnIllusions(this, a.count || 3); break;
      default: break;
    }
  }
  protected onBlink() {}
  dispose() { this.model.dispose(); }
}

export class Boss extends Creature {
  bd: BossDef;
  phase = 0;
  time2 = 0;
  exposed = 0;
  private grounded = 0;
  private adaptT = 0;
  private adapted: Element | null = null;
  private lastBlink = 0;
  private windows = 0;
  constructor(g: Game, id: string, pos: THREE.Vector3, scale = 1) {
    super(g, id, pos, scale, BOSSES[id]);
    this.bd = BOSSES[id];
    this.boss = true; this.elite = true; this.poise = this.bd.poise;
    this.radius = Math.min(3.2, this.radius * 0.75);
    this.def = { ...this.bd, attacks: this.bd.phases[0].attacks };
    this.aggro = true;
  }
  get phaseName() { return this.bd.phases[this.phase].name; }
  get mode() { return this.bd.phases[this.phase].mode; }

  update(g: Game, dt: number) {
    if (this.alive) {
      this.time2 += dt; this.exposed -= dt; this.grounded -= dt; this.lastBlink -= dt; this.windows -= dt;
      const next = this.bd.phases[this.phase + 1];
      if (next && this.hp / this.maxHp <= next.at) this.enterPhase(g);
      if (!this.rageOn && (this.time2 > 240 || this.hp < this.maxHp * 0.15)) { this.rageOn = true; banner(this.name, "is ENRAGED"); audio.sfx("roar"); g.fx.shake = 1; }
      this.speedScale = (this.bd.phases[this.phase].speed || 1) * (this.rageOn ? 1.25 : 1);
      const fly = this.mode === "fly" && this.grounded <= 0;
      this.hover += ((fly ? 6 : 0) - this.hover) * Math.min(1, dt * 2);
      this.aggro = true;
      if (this.mode === "adapt") {
        this.adaptT -= dt;
        if (this.adaptT <= 0) {
          this.adaptT = 14;
          const most = [...ELEMENTS].sort((a, b) => (g.fightUse[b] || 0) - (g.fightUse[a] || 0))[0];
          if (g.fightUse[most]) {
            this.adapted = most; this.resist = ["shadow", most]; this.weak = (["light", "fire", "ice"] as Element[]).filter((e) => e !== most).slice(0, 2);
            g.fightUse = {};
            banner("The Devourer adapts", `${ELEMENT_INFO[most].name} resisted — weak to ${this.weak.map((e) => ELEMENT_INFO[e].name).join(" & ")}`);
            g.fx.flashSphere(this.center(), 9, ELEMENT_INFO[most].color, 0.8);
          }
        }
        if (this.adapted) g.fx.field(this.pos, this.radius, ELEMENT_INFO[this.adapted].color, 0.6, 4);
      }
      if (this.mode === "blizzard") g.blizzard(dt);
      if (this.mode === "gravity" && Math.random() < dt * 8) { const p = this.pos.clone(); p.x += (Math.random() - 0.5) * 40; p.z += (Math.random() - 0.5) * 40; g.fx.particle(p.x, p.y, p.z, 0, 6, 0, 0xffe880, 1.5, 0.4); }
    }
    super.update(g, dt);
  }
  private enterPhase(g: Game) {
    this.phase++;
    const p = this.bd.phases[this.phase];
    this.def = { ...this.bd, attacks: p.attacks };
    this.atk = null; this.recover = 2; this.stagger = 0; this.stunned = 0;
    this.untargetable = true;
    g.after(1.6, () => (this.untargetable = false));
    banner(p.name, `${this.name} — phase ${this.phase + 1}`);
    audio.sfx("roar"); g.fx.shake = 1.2; g.slowMo(0.9, 0.35);
    g.fx.ring(this.pos, 16, elColor(this.bd.element), 1);
    g.fx.flashSphere(this.center(), 10, elColor(this.bd.element), 0.8);
    if (Math.hypot(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z) < 14) { const d = g.player.pos.clone().sub(this.pos).setY(0).normalize(); g.player.drag(d.x * 6, d.z * 6); }
    g.onBossPhase(this);
  }
  protected filterAttacks(list: Attack[]) {
    if (this.hover > 3) return list.filter((a) => a.kind !== "melee" && a.kind !== "slam" && a.kind !== "nova");
    return list;
  }
  protected onBegin(a: Attack) {
    if (this.bd.id === "seraph" && (a.kind === "lift" || a.kind === "pull")) this.windows = a.windup + 1.4;
    if (this.bd.id === "eclipse") this.windows = a.windup;
    if (this.mode === "submerge" && a.kind === "blink") this.windows = 0;
  }
  protected onBlink() { this.lastBlink = 2.2; }
  protected damageTakenMult(g: Game, hit: Hit) {
    let m = 1;
    const behind = () => { const dx = hit.from.x - this.pos.x, dz = hit.from.z - this.pos.z; return Math.abs(angleDiff(Math.atan2(dx, dz), this.yaw)) > 2.1; };
    const weakspot = (x: number) => { m *= x; if (!hit.dot && Math.random() < 0.3) g.fx.number(this.center().setY(this.pos.y + this.height), "WEAK POINT", "#ffcf40"); };
    switch (this.bd.id) {
      case "elderwood": if (this.stunned > 0 || behind()) weakspot(1.8); break;
      case "leviathan": if (hit.el === "lightning" && !hit.dot) { this.stagger += 22; weakspot(1.25); } break;
      case "inferno": if (this.grounded > 0) weakspot(1.6); break;
      case "executioner": if (this.lastBlink > 0 && behind()) weakspot(2); break;
      case "seraph": if (this.windows > 0) weakspot(2); break;
      case "glacial":
        if (hit.el === "fire" && this.exposed <= 0) { this.exposed = 9; g.fx.burst(this.center(), 0xbfeaff, 50, 12, 0.9, 0.6); banner("Armour melted!", "The Monarch's heart is exposed"); }
        if (this.exposed > 0) weakspot(2.2); else if (this.mode === "armor" || this.mode === "blizzard") m *= 0.45;
        break;
      case "eclipse": if (this.windows > 0 || this.stunned > 0) weakspot(1.6); break;
    }
    return m;
  }
  protected onStagger(g: Game) {
    this.atk = null;
    if (this.bd.id === "inferno" && this.hover > 2) { this.grounded = 9; this.stunned = 5; banner("The Sovereign falls!", "Strike while it is grounded"); g.after(0.5, () => { g.fx.ring(this.pos, 10, 0xff8030, 0.8); g.fx.shake = 1.2; audio.sfx("boom"); }); }
  }
}
