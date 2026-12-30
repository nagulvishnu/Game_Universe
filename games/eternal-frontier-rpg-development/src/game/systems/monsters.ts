import * as THREE from "three";
import { BOSS_BY_ID, SPECIES_BY_ID, type Boss, type BossAttack, type Element, type Species } from "../data/species";
import { buildCreature, type CreatureModel, type CreatureState } from "../entities/creature";
import type { Effects } from "../render/fx";
import { disposeTree } from "../render/geo";
import { WILD_BY_ID } from "../data/wildBosses";

export type AiState = "idle" | "roam" | "patrol" | "feed" | "sleep" | "investigate" | "hunt" | "chase" | "attack" | "flee" | "return" | "stagger" | "dead";

export interface Projectile { pos: THREE.Vector3; vel: THREE.Vector3; damage: number; element: Element; friendly: boolean; life: number; mesh: THREE.Mesh; pierce?: boolean; hit?: Set<object> }

export interface MonsterContext {
  player: THREE.Vector3;
  playerAlive: boolean;
  playerCrouching: boolean;
  playerAirborne: boolean;
  /** radius in which the player can currently be heard */
  noise: number;
  night: boolean;
  weather: string;
  fx: Effects;
  monsters: Monster[];
  groundAt(x: number, z: number, y: number): number;
  depthAt(x: number, z: number): number;
  /** push out of obstacles; returns true if something was hit */
  resolve(pos: THREE.Vector3, radius: number): boolean;
  hitPlayer(damage: number, from: THREE.Vector3, element: Element, knockback: number): void;
  shoot(from: THREE.Vector3, dir: THREE.Vector3, speed: number, damage: number, element: Element, friendly: boolean): void;
  summon(speciesId: string, x: number, z: number): void;
  sound(sfx: "growl" | "roar" | "die" | "magic" | "hit", pitch: number, at: THREE.Vector3): void;
}

export const ELEMENT_COLOR: Record<Element, number> = { physical: 0xffe6b0, poison: 0x8dff5a, frost: 0x8fe4ff, fire: 0xff7a2a, arcane: 0xc48bff };

export interface SpawnOptions { level?: number; elite?: number; home?: THREE.Vector3; spawnKey?: string; leash?: number }

export class Monster {
  species: Species;
  boss: Boss | null;
  model: CreatureModel;
  pos: THREE.Vector3;
  home: THREE.Vector3;
  yaw = Math.random() * Math.PI * 2;
  level: number;
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  state: AiState = "idle";
  stateTime = 0;
  spawnKey?: string;
  leash: number;
  elite: number;
  phase = 0;
  phases: BossAttack[][] | null;
  engaged = false;
  deadFor = 0;
  private stateLength = 2;
  private target = new THREE.Vector3();
  private knock = new THREE.Vector3();
  private cooldown = 1;
  private poise = 0;
  private walk = 0;
  private struck = false;
  private attackLength = 1;
  private current: BossAttack | "basic" = "basic";
  private chargeDir = new THREE.Vector3();
  private bleed = 0;
  private bleedDamage = 0;
  private bleedTick = 0;
  private flash = 0;
  private invulnerable = 0;
  private prey: Monster | null = null;
  private nova = -1;
  private novaHit = false;

  constructor(speciesId: string, x: number, z: number, y: number, options: SpawnOptions = {}) {
    this.boss = BOSS_BY_ID.get(speciesId) ?? WILD_BY_ID.get(speciesId) ?? null;
    this.species = this.boss ?? SPECIES_BY_ID.get(speciesId)!;
    const s = this.species;
    this.elite = options.elite ?? 0;
    this.level = options.level ?? s.level;
    const L = this.level;
    const bulk = Math.pow(s.scale, 0.7) * (s.temperament === "passive" ? 0.7 : 1);
    this.maxHp = this.boss ? this.boss.hp : Math.round((38 + L * 17) * bulk * (this.elite === 2 ? 9 : this.elite === 1 ? 3.5 : 1));
    this.hp = this.maxHp;
    this.attack = Math.round((6 + L * 2.1) * (this.boss ? 1.45 : this.elite ? 1.2 + this.elite * 0.1 : 1));
    this.defense = Math.round(L * 1.1 + (s.plan === "golem" || s.plan === "crab" ? 14 + L * 0.5 : 0));
    this.speed = s.plan === "golem" || s.plan === "treant" ? 3.4 : s.plan === "flyer" || s.plan === "insect" ? 6.2 : s.plan === "quad" || s.plan === "lizard" ? 6 : 4.6;
    this.phases = this.boss ? this.boss.phases : this.elite === 2 ? [["slam"], ["slam", "charge", "volley"]] : null;
    this.model = buildCreature({ ...s, scale: s.scale * (this.elite === 2 ? 1.7 : this.elite === 1 ? 1.3 : 1) });
    this.pos = new THREE.Vector3(x, y, z);
    this.home = options.home?.clone() ?? this.pos.clone();
    this.spawnKey = options.spawnKey;
    this.leash = options.leash ?? (this.boss ? 55 : 45);
    this.model.root.position.copy(this.pos);
  }

  get name() {
    return this.boss ? this.boss.name : `${this.elite === 2 ? "Great " : this.elite === 1 ? "Elder " : ""}${this.species.name}`;
  }
  get radius() {
    return this.model.radius;
  }
  get alive() {
    return this.state !== "dead";
  }
  get hostile() {
    return this.state === "chase" || this.state === "attack" || (this.engaged && this.alive);
  }

  private set(state: AiState, length = 2 + Math.random() * 4) {
    this.state = state;
    this.stateTime = 0;
    this.stateLength = length;
  }

  private aggro(ctx: MonsterContext) {
    if (this.state === "chase" || this.state === "attack" || !this.alive) return;
    this.engaged = true;
    this.set("chase");
    this.cooldown = 0.6;
    ctx.sound(this.boss ? "roar" : "growl", 1.4 / Math.sqrt(this.species.scale), this.pos);
    // packs respond together
    if (!this.boss) for (const m of ctx.monsters) if (m !== this && m.species.id === this.species.id && m.species.temperament !== "passive" && m.pos.distanceTo(this.pos) < 14) m.aggro(ctx);
  }

  damage(amount: number, from: THREE.Vector3, ctx: MonsterContext, poise: number, knock: number, bleed = 0): number {
    if (!this.alive || this.invulnerable > 0) return 0;
    if (this.state === "stagger" && this.boss) amount = Math.round(amount * 1.4);
    this.hp -= amount;
    this.flash = 0.12;
    this.poise += poise;
    const push = this.boss || this.elite ? 0 : knock / Math.max(0.6, this.species.scale);
    this.knock.copy(this.pos).sub(from).setY(0).normalize().multiplyScalar(push);
    if (bleed) { this.bleed = 4; this.bleedDamage = bleed; }
    if (this.hp <= 0) { this.die(ctx); return amount; }
    if (this.species.temperament === "passive") { this.set("flee", 6); this.engaged = false; }
    else this.aggro(ctx);
    const threshold = (this.boss ? this.maxHp * 0.14 : this.maxHp * 0.3);
    if (this.poise >= threshold) {
      this.poise = 0;
      this.set("stagger", this.boss ? 1.6 : 0.7);
    }
    if (this.phases) {
      const next = Math.min(this.phases.length - 1, Math.floor((1 - this.hp / this.maxHp) * this.phases.length));
      if (next > this.phase) {
        this.phase = next;
        this.invulnerable = 1.4;
        this.set("attack", 1.4);
        this.attackLength = 1.4;
        this.current = "basic";
        this.struck = true;
        ctx.sound("roar", 0.8, this.pos);
        ctx.fx.shockwave(this.pos, this.radius * 4, 0.8, ELEMENT_COLOR[this.species.element]);
      }
    }
    return amount;
  }

  private die(ctx: MonsterContext) {
    this.hp = 0;
    this.set("dead", 3);
    this.engaged = false;
    ctx.sound("die", 1.3 / Math.sqrt(this.species.scale), this.pos);
    ctx.fx.burst(this.pos.clone().setY(this.pos.y + this.model.height * 0.5), ELEMENT_COLOR[this.species.element], 40, 6, 3, 1);
  }

  private moveToward(x: number, z: number, speed: number, dt: number, ctx: MonsterContext) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) return true;
    this.face(dx, dz, dt, 7);
    const step = Math.min(d, speed * dt);
    const nx = this.pos.x + (dx / d) * step, nz = this.pos.z + (dz / d) * step;
    const depth = ctx.depthAt(nx, nz);
    const flies = this.species.plan === "flyer" || this.species.plan === "insect" || this.species.plan === "elemental";
    if (this.species.aquatic ? depth < 0.6 && !this.engaged : depth > 1.4 && !flies) return true;
    this.pos.x = nx;
    this.pos.z = nz;
    this.walk += step * (3.2 / Math.max(0.6, this.species.scale));
    return false;
  }

  private face(dx: number, dz: number, dt: number, rate: number) {
    let diff = Math.atan2(dx, dz) - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * Math.min(1, dt * rate);
  }

  private wander(radius: number) {
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * radius;
    this.target.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
  }

  private chooseCalmState(ctx: MonsterContext) {
    const nocturnal = this.species.active === "night";
    const resting = this.species.active !== "any" && nocturnal !== ctx.night;
    const roll = Math.random();
    if (this.boss) return this.set(roll < 0.5 ? "idle" : "patrol", 4);
    if (resting && roll < 0.7) return this.set("sleep", 8 + Math.random() * 10);
    if (this.species.predator && roll < 0.25) {
      this.prey = ctx.monsters.find((m) => m.alive && m.species.temperament === "passive" && m.pos.distanceTo(this.pos) < 30) ?? null;
      if (this.prey) return this.set("hunt", 8);
    }
    if (roll < 0.3) return this.set("idle");
    if (this.species.temperament === "territorial" && roll < 0.65) {
      this.wander(7);
      return this.set("patrol", 7);
    }
    if (roll < 0.55) return this.set("feed", 3 + Math.random() * 4);
    this.wander(14);
    this.set("roam", 7);
  }

  private startAttack(ctx: MonsterContext, distance: number) {
    this.struck = false;
    if (this.phases && Math.random() < 0.72) {
      const list = this.phases[this.phase];
      let pick = list[Math.floor(Math.random() * list.length)];
      if (pick === "summon" && ctx.monsters.filter((m) => m.alive && !m.boss && m.pos.distanceTo(this.pos) < 30).length >= 4) pick = list[0];
      this.current = pick;
    } else this.current = "basic";
    if (this.current === "basic" && distance > this.radius + 2.2 && !this.species.ranged) return false;
    const lengths: Record<BossAttack | "basic", number> = { basic: this.species.scale > 1.3 ? 1.25 : 0.95, slam: 2, charge: 1.9, volley: 1.6, breath: 2.4, summon: 1.6, eruption: 1.8, leap: 1.7, nova: 2.2 };
    this.attackLength = lengths[this.current];
    this.set("attack", this.attackLength);
    const c = ELEMENT_COLOR[this.species.element];
    if (this.current === "slam") ctx.fx.telegraph(this.pos, this.radius + 4.5, this.attackLength * 0.5);
    if (this.current === "eruption") {
      for (let i = 0; i < 7 + this.phase * 2; i++) {
        const at = ctx.player.clone();
        if (i) { at.x += (Math.random() - 0.5) * 18; at.z += (Math.random() - 0.5) * 18; }
        at.y = ctx.groundAt(at.x, at.z, at.y);
        ctx.fx.telegraph(at, 2.6, 1.1 + i * 0.09, c, () => {
          if (!this.alive) return;
          ctx.fx.burst(at, c, 30, 9, 12, 0.7);
          if (Math.hypot(ctx.player.x - at.x, ctx.player.z - at.z) < 2.6 && !ctx.playerAirborne) ctx.hitPlayer(this.attack * 1.1, at, this.species.element, 6);
        });
      }
    }
    if (this.current === "leap") {
      this.target.copy(ctx.player);
      this.chargeDir.copy(this.pos);
      ctx.fx.telegraph(ctx.player, this.radius + 2.5, this.attackLength * 0.72);
    }
    if (this.current === "charge") {
      this.chargeDir.copy(ctx.player).sub(this.pos).setY(0).normalize();
      for (let i = 1; i <= 5; i++) {
        const at = this.pos.clone().addScaledVector(this.chargeDir, i * 4);
        at.y = ctx.groundAt(at.x, at.z, at.y);
        ctx.fx.telegraph(at, this.radius, this.attackLength * 0.4);
      }
    }
    if (this.current !== "basic") ctx.sound("growl", 0.7, this.pos);
    return true;
  }

  private runAttack(dt: number, ctx: MonsterContext) {
    const t = this.stateTime / this.attackLength;
    const dx = ctx.player.x - this.pos.x, dz = ctx.player.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const element = this.species.element;
    const mouth = this.pos.clone().setY(this.pos.y + this.model.height * 0.7);
    const aim = () => ctx.player.clone().setY(ctx.player.y + 1).sub(mouth).normalize();
    const dampened = element === "fire" && (ctx.weather === "rain" || ctx.weather === "storm") ? 0.7 : 1;
    const power = this.attack * dampened;
    if (t < 0.4 && this.current !== "charge" && this.current !== "leap") this.face(dx, dz, dt, 8);
    switch (this.current) {
      case "basic":
        if (!this.struck && t >= 0.6) {
          this.struck = true;
          if (this.species.ranged && d > this.radius + 3) {
            ctx.shoot(mouth, aim(), 20, power * 0.85, element, false);
            ctx.sound("magic", 0.8, this.pos);
          } else {
            const facing = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / (d || 1);
            if (d < this.radius + 2.4 && facing > 0.35 && Math.abs(ctx.player.y - this.pos.y) < 3) ctx.hitPlayer(power, this.pos, element, 3 + this.species.scale);
          }
        }
        break;
      case "slam":
        if (!this.struck && t >= 0.55) {
          this.struck = true;
          ctx.fx.shockwave(this.pos, this.radius + 4.5, 0.45, ELEMENT_COLOR[element]);
          ctx.fx.burst(this.pos, 0xcbb894, 40, 10, 14, 0.7);
          ctx.sound("hit", 0.5, this.pos);
          if (d < this.radius + 4.5 && !ctx.playerAirborne) ctx.hitPlayer(power * 1.35, this.pos, element, 9);
        }
        break;
      case "charge":
        if (t > 0.42 && t < 0.92) {
          this.yaw = Math.atan2(this.chargeDir.x, this.chargeDir.z);
          this.pos.addScaledVector(this.chargeDir, 21 * dt);
          this.walk += dt * 14;
          // luring a charge into stone stuns the beast
          if (ctx.resolve(this.pos, this.radius * 0.7)) {
            this.set("stagger", 3);
            ctx.fx.burst(mouth, 0xffffff, 40, 9, 9, 0.8);
            ctx.sound("hit", 0.4, this.pos);
          } else if (!this.struck && d < this.radius + 1.3) {
            this.struck = true;
            ctx.hitPlayer(power * 1.4, this.pos, element, 12);
          }
        }
        break;
      case "volley":
        if (!this.struck && t >= 0.55) {
          this.struck = true;
          const base = aim();
          const n = 5 + this.phase * 2;
          for (let i = 0; i < n; i++) ctx.shoot(mouth, base.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (i - (n - 1) / 2) * 0.17), 17, power * 0.7, element, false);
          ctx.sound("magic", 0.6, this.pos);
        }
        break;
      case "breath":
        if (t > 0.35 && t < 0.85 && Math.random() < dt * 26) {
          const sweep = Math.sin((t - 0.35) * 8) * 0.45;
          ctx.shoot(mouth, aim().applyAxisAngle(THREE.Object3D.DEFAULT_UP, sweep), 19, power * 0.35, element, false);
        }
        break;
      case "summon":
        if (!this.struck && t >= 0.5) {
          this.struck = true;
          const id = this.boss?.summons ?? "grave_bones";
          for (let i = 0; i < 2 + this.phase; i++) ctx.summon(id, this.pos.x + Math.cos(i * 2.4) * 8, this.pos.z + Math.sin(i * 2.4) * 8);
          ctx.fx.shockwave(this.pos, 10, 0.7, 0xc48bff);
        }
        break;
      case "leap": {
        if (t > 0.25 && t < 0.72) {
          const k = (t - 0.25) / 0.47;
          this.pos.x = this.chargeDir.x + (this.target.x - this.chargeDir.x) * k;
          this.pos.z = this.chargeDir.z + (this.target.z - this.chargeDir.z) * k;
          this.model.root.userData.lift = Math.sin(k * Math.PI) * 9;
        } else this.model.root.userData.lift = 0;
        if (!this.struck && t >= 0.72) {
          this.struck = true;
          ctx.fx.shockwave(this.pos, this.radius + 2.5, 0.4, ELEMENT_COLOR[element]);
          ctx.fx.burst(this.pos, 0xcbb894, 40, 10, 14, 0.7);
          if (Math.hypot(ctx.player.x - this.pos.x, ctx.player.z - this.pos.z) < this.radius + 2.5) ctx.hitPlayer(power * 1.5, this.pos, element, 10);
        }
        break;
      }
      case "nova":
        if (!this.struck && t >= 0.45) {
          this.struck = true;
          this.nova = 0;
          this.novaHit = false;
          ctx.fx.shockwave(this.pos, 26, 1.4, ELEMENT_COLOR[element]);
          ctx.sound("magic", 0.4, this.pos);
        }
        break;
    }
    if (t >= 1) {
      this.cooldown = this.boss ? Math.max(0.5, 1.4 - this.phase * 0.35) : 0.7 + Math.random() * 0.9;
      this.set("chase");
    }
  }

  update(dt: number, ctx: MonsterContext) {
    this.stateTime += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    const root = this.model.root;
    if (this.flash > 0) {
      this.flash -= dt;
      for (const m of this.model.materials) {
        m.userData.base ??= { e: m.emissive.clone(), i: m.emissiveIntensity };
        if (this.flash > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.55; }
        else { m.emissive.copy(m.userData.base.e); m.emissiveIntensity = m.userData.base.i; }
      }
    }
    if (this.state === "dead") {
      this.deadFor += dt;
      root.rotation.z = Math.min(1.5, this.deadFor * 3.2);
      if (this.deadFor > 2) root.position.y -= dt * 0.6;
      this.model.animate("dead", this.stateTime, this.walk, 0, dt);
      return;
    }
    if (this.bleed > 0) {
      this.bleed -= dt;
      this.bleedTick -= dt;
      if (this.bleedTick <= 0) {
        this.bleedTick = 1;
        this.hp -= this.bleedDamage;
        ctx.fx.number(this.pos.clone().setY(this.pos.y + this.model.height), `${this.bleedDamage}`, "#ff9a7a");
        if (this.hp <= 0) return this.die(ctx);
      }
    }
    this.poise = Math.max(0, this.poise - this.maxHp * 0.02 * dt);
    this.cooldown -= dt;
    if (this.nova >= 0) {
      this.nova += (26 / 1.4) * dt;
      const d = Math.hypot(ctx.player.x - this.pos.x, ctx.player.z - this.pos.z);
      // jump over the ring, or be caught by it
      if (!this.novaHit && Math.abs(d - this.nova * 0.93) < 1.3 && !ctx.playerAirborne) {
        this.novaHit = true;
        ctx.hitPlayer(this.attack * 1.2, this.pos, this.species.element, 8);
      }
      if (this.nova > 26) this.nova = -1;
    }

    const dx = ctx.player.x - this.pos.x, dz = ctx.player.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const s = this.species;
    const calm = this.state === "idle" || this.state === "roam" || this.state === "patrol" || this.state === "feed" || this.state === "sleep" || this.state === "hunt" || this.state === "investigate";

    if (calm && ctx.playerAlive) {
      let sight = this.boss ? 24 : s.temperament === "aggressive" ? 17 : s.temperament === "territorial" ? 9 : 0;
      if (ctx.playerCrouching) sight *= 0.45;
      if (ctx.night && s.active !== "night") sight *= 0.75;
      if (this.state === "sleep") sight *= 0.35;
      if (d < sight && Math.abs(ctx.player.y - this.pos.y) < 9) this.aggro(ctx);
      else if (s.temperament === "passive" && d < (ctx.playerCrouching ? 4 : 10)) this.set("flee", 4);
      else if (s.temperament === "aggressive" && d < ctx.noise && this.state !== "investigate") {
        this.target.copy(ctx.player);
        this.set("investigate", 6);
      }
    }

    let anim: CreatureState = "idle";
    let attackT = 0;
    switch (this.state) {
      case "idle":
      case "feed":
      case "sleep":
        anim = this.state;
        if (this.stateTime > this.stateLength) this.chooseCalmState(ctx);
        break;
      case "roam":
      case "patrol":
      case "investigate": {
        anim = "move";
        const arrived = this.moveToward(this.target.x, this.target.z, this.speed * (this.state === "investigate" ? 0.5 : 0.3), dt, ctx);
        if (arrived || this.stateTime > this.stateLength) this.chooseCalmState(ctx);
        break;
      }
      case "hunt": {
        anim = "move";
        const prey = this.prey;
        if (!prey?.alive || this.stateTime > this.stateLength) { this.chooseCalmState(ctx); break; }
        prey.startle(this.pos);
        if (this.pos.distanceTo(prey.pos) < this.radius + prey.radius + 0.6) {
          prey.hp = 0;
          prey.die(ctx);
          this.set("feed", 7);
        } else this.moveToward(prey.pos.x, prey.pos.z, this.speed * 0.95, dt, ctx);
        break;
      }
      case "flee": {
        anim = "move";
        const from = this.prey ? this.prey.pos : ctx.player;
        this.moveToward(this.pos.x * 2 - from.x, this.pos.z * 2 - from.z, this.speed * 1.15, dt, ctx);
        if (this.stateTime > this.stateLength) { this.prey = null; this.home.copy(this.pos); this.chooseCalmState(ctx); }
        break;
      }
      case "return":
        anim = "move";
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.12 * dt);
        if (this.moveToward(this.home.x, this.home.z, this.speed, dt, ctx) || this.stateTime > 12) {
          if (this.boss) { this.phase = 0; this.hp = this.maxHp; }
          this.chooseCalmState(ctx);
        }
        break;
      case "chase": {
        const fromHome = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
        if (!ctx.playerAlive || fromHome > this.leash || d > (this.boss ? 60 : 42)) {
          this.engaged = false;
          this.set("return", 12);
          break;
        }
        if (!this.boss && !this.elite && this.hp < this.maxHp * 0.18 && s.temperament !== "aggressive") {
          this.engaged = false;
          this.set("flee", 6);
          break;
        }
        const reach = s.ranged ? 11 : this.radius + 1.6;
        if (d > reach) {
          anim = "move";
          this.moveToward(ctx.player.x, ctx.player.z, this.speed * (this.boss ? 1.05 : 0.9), dt, ctx);
        } else this.face(dx, dz, dt, 6);
        const specialReady = this.phases && d < 26;
        if (this.cooldown <= 0 && (d <= reach + 0.8 || specialReady)) {
          if (!this.startAttack(ctx, d)) this.cooldown = 0.3;
        }
        break;
      }
      case "attack":
        anim = "attack";
        attackT = Math.min(1, this.stateTime / this.attackLength);
        this.runAttack(dt, ctx);
        break;
      case "stagger":
        anim = "hurt";
        this.model.root.userData.lift = 0;
        if (this.stateTime > this.stateLength) this.set(s.temperament === "passive" ? "flee" : "chase", 4);
        break;
    }

    if (this.knock.lengthSq() > 0.01) {
      this.pos.addScaledVector(this.knock, dt);
      this.knock.multiplyScalar(Math.pow(0.02, dt));
    }
    if (!(this.state === "attack" && this.current === "charge")) ctx.resolve(this.pos, this.radius * 0.6);
    const ground = ctx.groundAt(this.pos.x, this.pos.z, this.pos.y + 1);
    this.pos.y = this.species.aquatic && ctx.depthAt(this.pos.x, this.pos.z) > 1 ? -0.7 : ground;
    root.position.copy(this.pos);
    root.position.y += root.userData.lift ?? 0;
    root.rotation.y = this.yaw;
    this.model.animate(anim, performance.now() / 1000 + this.home.x, this.walk, attackT, dt);
  }

  startle(from: THREE.Vector3) {
    if (this.alive && this.state !== "flee" && this.pos.distanceTo(from) < 9) {
      this.prey = null;
      this.prey = { pos: from } as Monster;
      this.set("flee", 4);
    }
  }

  dispose() {
    this.model.root.removeFromParent();
    disposeTree(this.model.root);
    for (const m of this.model.materials) m.dispose();
  }
}
