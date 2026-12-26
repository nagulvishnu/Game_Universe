import * as THREE from "three";
import { WEAPONS } from "../data/items";
import { weaponDamage, count, addItem } from "../core/progression";
import { LYRA_BARKS } from "../data/story";
import type { WeaponId } from "../types";
import type { Actor } from "./actors";
import { angleDiff } from "./physics";
import { sphere, glow } from "./models";
import type { Game } from "./game";

export interface MoveDef {
  anim: string;
  dur: number;
  /** normalized time of impact */
  hit: number;
  range: number;
  arc: number;
  mult: number;
  stagger: number;
  knock: number;
  lunge: number;
  hits?: number;
  launch?: boolean;
  air?: boolean;
  plunge?: boolean;
  shot?: "pistol" | "rifle" | "charged";
  shock?: number;
}

const m = (anim: string, dur: number, mult: number, extra: Partial<MoveDef> = {}): MoveDef => ({ anim, dur, hit: 0.42, range: 3, arc: 2.2, mult, stagger: mult * 14, knock: 3, lunge: 5, ...extra });

interface MoveSet {
  light: MoveDef[];
  heavy: MoveDef;
  charged: MoveDef;
  launcher: MoveDef;
  air: MoveDef[];
  dash: MoveDef;
}

const MOVES: Record<WeaponId, MoveSet> = {
  katana: {
    light: [m("slashR", 0.34, 1), m("slashL", 0.32, 1), m("slashDown", 0.38, 1.2), m("spin", 0.44, 1.3, { arc: 6.3 }), m("thrust", 0.5, 1.9, { range: 4.2, knock: 9, lunge: 12 })],
    heavy: m("slashDown", 0.62, 2.3, { hit: 0.5, range: 3.4, knock: 7 }),
    charged: m("spin", 0.75, 3.8, { hit: 0.5, range: 4.6, arc: 6.3, knock: 10, hits: 2 }),
    launcher: m("slashUp", 0.5, 1.4, { launch: true }),
    air: [m("slashR", 0.3, 1, { air: true }), m("slashL", 0.3, 1.1, { air: true }), m("slashDown", 0.45, 2, { air: true, knock: 8 })],
    dash: m("thrust", 0.45, 1.8, { lunge: 20, range: 4.2 }),
  },
  dual: {
    light: [m("cross", 0.26, 0.8, { hits: 2 }), m("slashR", 0.22, 1), m("jabL", 0.22, 1), m("spin", 0.4, 0.7, { arc: 6.3, hits: 3 }), m("cross", 0.34, 1.2, { hits: 2, knock: 7 })],
    heavy: m("spin", 0.6, 0.8, { arc: 6.3, hits: 4, range: 3.2 }),
    charged: m("spin", 0.95, 0.9, { arc: 6.3, hits: 7, range: 3.8, lunge: 8 }),
    launcher: m("slashUp", 0.42, 1.3, { launch: true }),
    air: [m("spin", 0.3, 0.7, { air: true, arc: 6.3, hits: 2 }), m("cross", 0.26, 0.9, { air: true, hits: 2 }), m("spin", 0.45, 0.7, { air: true, arc: 6.3, hits: 4 })],
    dash: m("cross", 0.4, 0.9, { lunge: 24, hits: 3 }),
  },
  heavy: {
    light: [m("slashR", 0.66, 1.1, { hit: 0.52, range: 3.8, arc: 2.8, stagger: 34, knock: 6 }), m("slashL", 0.66, 1.2, { hit: 0.52, range: 3.8, arc: 2.8, stagger: 36, knock: 6 }), m("smash", 0.85, 1.9, { hit: 0.55, range: 4.2, stagger: 60, knock: 10, shock: 4 })],
    heavy: m("smash", 0.95, 2.4, { hit: 0.58, range: 4.4, stagger: 80, knock: 11, shock: 5 }),
    charged: m("smash", 1.1, 3.8, { hit: 0.6, range: 5, arc: 6.3, stagger: 140, knock: 14, shock: 8 }),
    launcher: m("slashUp", 0.7, 1.4, { launch: true, range: 3.8, stagger: 40 }),
    air: [m("smash", 0.6, 2.2, { air: true, plunge: true, arc: 6.3, stagger: 70, shock: 5 })],
    dash: m("thrust", 0.7, 1.7, { lunge: 16, range: 4.6, stagger: 50, knock: 10 }),
  },
  scythe: {
    light: [m("slashL", 0.44, 1, { range: 4.8, arc: 3.4 }), m("slashR", 0.44, 1.1, { range: 4.8, arc: 3.4 }), m("spin", 0.56, 1.2, { range: 5.2, arc: 6.3, hits: 2 }), m("slashDown", 0.64, 2, { range: 5, knock: 9 })],
    heavy: m("spin", 0.78, 1.5, { range: 5.6, arc: 6.3, hits: 2, knock: 8 }),
    charged: m("spin", 1, 1.6, { range: 7, arc: 6.3, hits: 4, knock: -6, shock: 6 }),
    launcher: m("slashUp", 0.56, 1.4, { launch: true, range: 4.8 }),
    air: [m("spin", 0.4, 1, { air: true, range: 4.6, arc: 6.3 }), m("slashR", 0.36, 1.1, { air: true, range: 4.6 }), m("spin", 0.55, 1.3, { air: true, range: 4.8, arc: 6.3, hits: 2 })],
    dash: m("slashL", 0.5, 1.6, { lunge: 22, range: 5, arc: 3.4 }),
  },
  pistols: {
    light: [m("shoot", 0.17, 1, { shot: "pistol", hit: 0.25 }), m("shootL", 0.17, 1, { shot: "pistol", hit: 0.25 })],
    heavy: m("shoot", 0.4, 0.9, { shot: "pistol", hits: 3, hit: 0.2 }),
    charged: m("shoot", 0.6, 0.9, { shot: "pistol", hits: 8, hit: 0.15 }),
    launcher: m("shoot", 0.4, 1.4, { shot: "pistol", hits: 3, launch: true }),
    air: [m("shoot", 0.16, 1, { shot: "pistol", air: true, hit: 0.25 }), m("shootL", 0.16, 1, { shot: "pistol", air: true, hit: 0.25 })],
    dash: m("spin", 0.45, 0.8, { shot: "pistol", hits: 6, hit: 0.2, lunge: 14 }),
  },
  rifle: {
    light: [m("rifle", 0.46, 1, { shot: "rifle", hit: 0.2 })],
    heavy: m("rifle", 0.6, 1.6, { shot: "rifle", hit: 0.3 }),
    charged: m("rifle", 0.7, 3.8, { shot: "charged", hit: 0.15, stagger: 90 }),
    launcher: m("rifle", 0.6, 1.4, { shot: "rifle", launch: true }),
    air: [m("rifle", 0.4, 1, { shot: "rifle", air: true, hit: 0.2 })],
    dash: m("rifle", 0.5, 1.4, { shot: "rifle", lunge: 10, hit: 0.3 }),
  },
};

export interface Projectile {
  mesh: THREE.Mesh;
  alive: boolean;
  vel: THREE.Vector3;
  dmg: number;
  stagger: number;
  friendly: boolean;
  life: number;
  pierce: number;
  hit: Set<object>;
  homing: Actor | null;
  color: string;
  owner: Actor | null;
  radius: number;
  launch?: boolean;
  chain?: boolean;
}

export interface HitOpts {
  stagger: number;
  knock?: number;
  launch?: boolean;
  from?: THREE.Vector3;
  melee?: boolean;
  noCrit?: boolean;
  color?: string;
}

export class Combat {
  private combo = 0;
  private comboTimer = 0;
  private queued: "light" | "heavy" | null = null;
  private lightHold = 0;
  private heavyHold = 0;
  private holding: "light" | "heavy" | null = null;
  counter = 0;
  private dodgeAt = -9;
  private parryAt = -9;
  private perfectCd = 0;
  barrier = 0;
  barrierTime = 0;
  hitCount = 0;
  private hitTimer = 0;
  projectiles: Projectile[] = [];
  private skillCd = 0;
  private lowHpWarned = 0;
  buff = 0;

  constructor(private g: Game) {}

  isRanged() {
    const w = this.g.data.equippedWeapon;
    return w === "pistols" || w === "rifle";
  }
  get skillCooldown() {
    return this.skillCd;
  }

  switchWeapon(id: WeaponId) {
    const g = this.g;
    if (!g.data.weapons.includes(id) || g.data.equippedWeapon === id) return;
    g.data.equippedWeapon = id;
    this.combo = 0;
    this.holding = null;
    if (g.player.state === "attack" || g.player.state === "charge") g.player.setState("move");
    g.player.refreshWeapon();
    g.audio.sfx("ui");
    g.fx.burst(g.player.center, g.data.appearance.energyColor, 16, 4, 0.35, 0.1, 0);
  }

  // ---------- player actions ----------
  playerTick(dt: number) {
    const g = this.g;
    const p = g.player;
    const input = g.input;
    this.comboTimer -= dt;
    if (this.comboTimer <= 0 && p.state !== "attack") this.combo = 0;
    this.counter = Math.max(0, this.counter - dt);
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.perfectCd -= dt;
    this.hitTimer -= dt;
    if (this.hitTimer <= 0) this.hitCount = 0;
    if (this.barrierTime > 0) {
      this.barrierTime -= dt;
      if (this.barrierTime <= 0) this.barrier = 0;
    }
    this.buff = Math.max(0, this.buff - dt);

    const busy = p.state === "hurt" || p.state === "finisher" || p.state === "climb" || p.state === "dead" || p.state === "cast" || p.state === "victory";
    g.aiming = this.isRanged() && input.held("heavy") && !busy && p.state !== "dodge";

    if (!busy) {
      if (input.pressed("finisher")) {
        const target = this.finisherTarget();
        if (target) this.execute(target);
        else if (p.grounded && p.state !== "attack") {
          p.setState("parry", 0.45);
          this.parryAt = g.time;
          g.audio.sfx("block", 0.6);
        } else if (p.state === "attack") {
          p.setState("parry", 0.4);
          this.parryAt = g.time;
        }
      }
      if (input.pressed("skill")) this.weaponSkill();
    }

    if (input.pressed("light") && !busy) {
      this.holding = "light";
      this.lightHold = 0;
      this.request("light");
    }
    if (input.pressed("heavy") && !busy && !this.isRanged()) {
      this.holding = "heavy";
      this.heavyHold = 0;
    }
    if (this.holding === "light") {
      this.lightHold += dt;
      // rifle charges while the trigger is held
      if (g.data.equippedWeapon === "rifle") {
        const need = p.has("fi_charge") ? 0.45 : 0.9;
        if (this.lightHold > 0.3 && this.lightHold - dt <= 0.3) g.audio.sfx("charge");
        if (this.lightHold > 0.3) g.fx.burst(p.center.addScaledVector(p.forward, 1), g.data.appearance.energyColor, 2, 2, 0.2, 0.12, 0);
        if (input.released("light") || !input.held("light")) {
          if (this.lightHold >= need) this.start(MOVES.rifle.charged);
          this.holding = null;
        }
      } else if (!input.held("light")) this.holding = null;
      else if (this.isRanged() && p.state !== "attack") this.request("light");
    }
    if (this.holding === "heavy") {
      this.heavyHold += dt;
      if (this.heavyHold > 0.22 && p.state === "move" && p.grounded) p.setState("charge");
      if (p.state === "charge") {
        if (Math.random() < this.heavyHold) g.fx.burst(p.center, this.heavyHold > 0.85 ? "#ffffff" : g.data.appearance.energyColor, 2, 3, 0.3, 0.1, -4);
        if (this.heavyHold > 0.85 && this.heavyHold - dt <= 0.85) {
          g.audio.sfx("charge");
          g.fx.ring(p.pos.clone(), g.data.appearance.energyColor, 2.5, 0.4, 0.3);
        }
      }
      if (!input.held("heavy")) {
        this.holding = null;
        const set = MOVES[g.data.equippedWeapon];
        if (p.state === "charge" && this.heavyHold >= 0.85) {
          const mv = { ...set.charged };
          if (p.has("sw_charge")) mv.shock = (mv.shock ?? 0) + 6;
          this.start(mv);
        } else if (p.state === "charge" && p.has("sw_launch")) this.start(set.launcher);
        else {
          if (p.state === "charge") p.setState("move");
          this.request("heavy");
        }
      }
    } else if (p.state === "charge") p.setState("move");

    if (p.state === "attack" && p.move) this.tickAttack();
    if (p.state === "move" && this.queued) {
      const q = this.queued;
      this.queued = null;
      this.request(q);
    }
  }

  private request(kind: "light" | "heavy") {
    const g = this.g;
    const p = g.player;
    if (p.state === "attack") {
      if (p.stateTime > p.stateDur * 0.25) this.queued = kind;
      if (p.stateTime < p.stateDur * (p.move!.hit + 0.18)) return;
      this.queued = null;
    }
    const set = MOVES[g.data.equippedWeapon];
    const sprinting = Math.hypot(p.vel.x, p.vel.z) > 10.5;
    let mv: MoveDef;
    if (p.state === "slide" || p.state === "dodge" || (sprinting && p.grounded)) mv = set.dash;
    else if (!p.grounded && !p.swimming) {
      const chain = p.has("sw_air") && !this.isRanged() ? [...set.air, set.air[set.air.length - 1]] : set.air;
      if (this.combo >= chain.length) this.combo = 0;
      mv = chain[this.combo];
      if (kind === "heavy") mv = { ...set.air[set.air.length - 1], plunge: true, shock: 4 };
      this.combo++;
      p.vel.y = Math.max(p.vel.y, mv.plunge ? -20 : 2);
      if (mv.plunge) p.vel.y = -24;
    } else if (kind === "heavy") {
      mv = set.heavy;
      this.combo = 0;
    } else {
      if (this.combo >= set.light.length) this.combo = 0;
      mv = set.light[this.combo];
      this.combo++;
    }
    this.start(mv);
  }

  private start(mv: MoveDef) {
    const g = this.g;
    const p = g.player;
    let speed = g.abilities.overdrive > 0 ? 1.4 : 1;
    if (g.abilities.timeSlow > 0) speed *= 1.2;
    if (mv.shot && p.has("fi_rate")) speed *= 1.25;
    p.setState("attack", mv.dur / speed);
    p.move = mv;
    p.hitsDone = 0;
    this.comboTimer = mv.dur + 0.55;
    // face target: lock, else nearest in front, else input / camera
    let target = g.lockTarget;
    if (!target) {
      const range = mv.shot ? 40 : 9;
      const aim = p.inputDir().lengthSq() > 0.1 ? Math.atan2(p.inputDir().x, p.inputDir().z) : mv.shot ? g.camYaw : p.yaw;
      let best = Infinity;
      for (const a of g.targets()) {
        const d = a.pos.distanceTo(p.pos);
        if (d > range + a.radius) continue;
        const ang = Math.abs(angleDiff(Math.atan2(a.pos.x - p.pos.x, a.pos.z - p.pos.z), aim));
        if (ang > (mv.shot ? 0.6 : 1.6)) continue;
        const s = d + ang * 4;
        if (s < best) {
          best = s;
          target = a;
        }
      }
      p.yaw = target ? Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z) : aim;
    } else p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
    if (g.aiming) p.yaw = g.camYaw;

    if (!mv.shot) {
      let lunge = mv.lunge;
      if (target) {
        const d = target.pos.distanceTo(p.pos) - target.radius - 1.3;
        lunge = d > 0.2 ? Math.min(26, Math.max(mv.lunge, d * 7)) : 0;
        if (this.counter > 0 && d < 10) lunge = Math.max(0, d * 10);
        if (!p.grounded) p.vel.y = Math.max(p.vel.y, (target.pos.y + 0.5 - p.pos.y) * 3);
      }
      p.vel.x = p.forward.x * lunge;
      p.vel.z = p.forward.z * lunge;
      g.audio.sfx(`swing_${g.data.equippedWeapon === "pistols" || g.data.equippedWeapon === "rifle" ? "dual" : g.data.equippedWeapon}`);
    } else if (mv.lunge > 5) {
      p.vel.x = p.forward.x * mv.lunge;
      p.vel.z = p.forward.z * mv.lunge;
    }
    g.noise = 24;
  }

  private tickAttack() {
    const g = this.g;
    const p = g.player;
    const mv = p.move!;
    const t = p.stateTime / p.stateDur;
    // ground friction for lunge
    if (p.grounded) {
      p.vel.x *= 0.9;
      p.vel.z *= 0.9;
    }
    if (!mv.shot && t > mv.hit * 0.6 && t < mv.hit + 0.28) {
      p.model.root.updateMatrixWorld(true);
      const a = p.model.bladeBase.getWorldPosition(new THREE.Vector3());
      const b = p.model.bladeTip.getWorldPosition(new THREE.Vector3());
      g.fx.trail(a, b, g.abilities.overdrive > 0 ? "#ff4fd8" : g.data.appearance.weaponSkin === 1 ? "#ff3355" : g.data.appearance.energyColor);
    }
    const hits = mv.hits ?? 1;
    const window = 0.45;
    const nextAt = mv.hit + (hits > 1 ? (p.hitsDone / hits) * window : 0);
    if (p.hitsDone < hits && t >= nextAt) {
      p.hitsDone++;
      if (mv.shot) this.fire(mv, p.hitsDone);
      else this.meleeHit(mv, p.hitsDone === hits);
    }
    if (t >= 1) p.setState("move");
  }

  private meleeHit(mv: MoveDef, last: boolean) {
    const g = this.g;
    const p = g.player;
    let mult = mv.mult;
    if (mv.air && p.has("sw_air")) mult *= 1.2;
    if (p.has("sw_edge")) mult *= 1.12;
    const dmg = weaponDamage(g.data, g.data.equippedWeapon) * mult;
    let landed = false;
    for (const a of g.targets()) {
      const dx = a.pos.x - p.pos.x;
      const dz = a.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz) - a.radius;
      if (d > mv.range || Math.abs(a.pos.y + a.height / 2 - (p.pos.y + 1)) > a.height / 2 + 2.2) continue;
      if (mv.arc < 6 && d > 0.6 && Math.abs(angleDiff(Math.atan2(dx, dz), p.yaw)) > mv.arc / 2) continue;
      this.hitActor(a, dmg, { stagger: mv.stagger, knock: last ? mv.knock : 1, launch: mv.launch, from: p.pos, melee: true });
      landed = true;
    }
    // crates & boss pylons
    for (const c of g.world.crates) {
      if (c.alive && c.mesh.position.distanceTo(p.center) < mv.range + 0.6) this.smashCrate(c);
    }
    g.bosses.strikePylons(p.pos, mv.range, dmg);
    if (mv.launch && landed && p.grounded) {
      p.vel.y = 11;
      p.grounded = false;
    }
    if (mv.shock && last) {
      const at = p.pos.clone().addScaledVector(p.forward, mv.arc > 6 ? 0 : 2);
      g.fx.ring(at.clone().add(new THREE.Vector3(0, 0.15, 0)), g.data.appearance.energyColor, 0.5, mv.shock, 0.4);
      g.fx.burst(at, "#ffd9a0", 30, 9, 0.5, 0.14);
      this.areaDamage(at, mv.shock, dmg * 0.4, { stagger: 20, knock: 6 });
      g.fx.addShake(0.45);
      g.audio.sfx("explosion", 0.6);
    }
    if (landed) {
      g.hitstop = Math.max(g.hitstop, mv.mult > 1.8 ? 0.09 : 0.045);
      g.fx.addShake(mv.mult > 1.8 ? 0.35 : 0.12);
      g.input.vibrate(0.5, 90);
    }
  }

  smashCrate(c: (typeof this.g.world.crates)[number]) {
    const g = this.g;
    g.world.breakCrate(c);
    g.fx.burst(c.mesh.position, "#9d7bff", 30, 8, 0.7, 0.16, 14);
    g.audio.sfx("explosion", 0.4);
    if (Math.random() < 0.7) {
      addItem(g.data, "scrap", 1);
      g.fx.text(c.mesh.position, "+1 Scrap", "#b7c0d1", 0.7);
    } else {
      g.data.currency.credits += 15;
      g.fx.text(c.mesh.position, "+15 CR", "#ffd166", 0.7);
    }
  }

  private aimDirection(from: THREE.Vector3): { dir: THREE.Vector3; target: Actor | null } {
    const g = this.g;
    const p = g.player;
    if (g.lockTarget) return { dir: g.lockTarget.aimPoint().sub(from).normalize(), target: g.lockTarget };
    const fwd = new THREE.Vector3();
    g.camera.getWorldDirection(fwd);
    let best: Actor | null = null;
    let bestAng = g.aiming ? 0.09 : 0.45;
    for (const a of g.targets()) {
      const to = a.aimPoint().sub(g.camera.position).normalize();
      const flat = Math.abs(angleDiff(Math.atan2(to.x, to.z), g.aiming ? g.camYaw : p.yaw));
      const ang = g.aiming ? fwd.angleTo(to) : flat;
      if (ang < bestAng && a.pos.distanceTo(p.pos) < 70) {
        bestAng = ang;
        best = a;
      }
    }
    if (best) return { dir: best.aimPoint().sub(from).normalize(), target: best };
    if (g.aiming) {
      const d = g.world.colliders.raycast(g.camera.position, fwd, 80);
      return { dir: g.camera.position.clone().addScaledVector(fwd, d).sub(from).normalize(), target: null };
    }
    return { dir: p.forward, target: null };
  }

  private fire(mv: MoveDef, n: number) {
    const g = this.g;
    const p = g.player;
    const w = g.data.equippedWeapon;
    const side = n % 2 ? 0.28 : -0.28;
    const from = p.center.addScaledVector(p.forward, 0.8).add(new THREE.Vector3(Math.cos(p.yaw) * side, 0.25, -Math.sin(p.yaw) * side));
    const { dir } = this.aimDirection(from);
    if (mv.hits && mv.hits > 1) dir.x += (Math.random() - 0.5) * 0.12;
    const charged = mv.shot === "charged";
    let dmg = weaponDamage(g.data, w) * mv.mult * (p.has("fi_grip") ? 1.15 : 1);
    if (g.aiming) dmg *= 1.3;
    this.spawnProjectile(from, dir.normalize().multiplyScalar(charged ? 110 : mv.shot === "rifle" ? 90 : 65), {
      dmg,
      stagger: mv.stagger,
      friendly: true,
      pierce: (charged ? 8 : mv.shot === "rifle" ? 1 : 0) + (p.has("fi_pierce") ? 1 : 0),
      color: g.data.appearance.energyColor,
      radius: charged ? 0.9 : 0.25,
      launch: mv.launch,
      chain: p.has("fi_final"),
    });
    if (charged) {
      g.fx.addShake(0.5);
      g.fx.beam(from, from.clone().addScaledVector(dir.normalize(), 40), g.data.appearance.energyColor, 0.25, 0.25);
    }
    g.fx.burst(from, g.data.appearance.energyColor, 6, 5, 0.15, 0.14, 0);
    g.audio.sfx(mv.shot === "pistol" ? "pistols" : "rifle");
    g.input.vibrate(charged ? 0.8 : 0.25, 70);
    p.vel.y = !p.grounded ? Math.max(p.vel.y, 0.5) : p.vel.y;
  }

  spawnProjectile(from: THREE.Vector3, vel: THREE.Vector3, o: Partial<Projectile> & { dmg: number; friendly: boolean; color: string }) {
    let pr = this.projectiles.find((x) => !x.alive);
    if (!pr) {
      if (this.projectiles.length > 140) return null;
      const mesh = new THREE.Mesh(sphere(0.2), glow(o.color, 3));
      this.g.scene.add(mesh);
      pr = { mesh, alive: false, vel: new THREE.Vector3(), dmg: 0, stagger: 0, friendly: true, life: 0, pierce: 0, hit: new Set(), homing: null, color: o.color, owner: null, radius: 0.25 };
      this.projectiles.push(pr);
    }
    Object.assign(pr, { stagger: 8, life: 2.2, pierce: 0, homing: null, owner: null, radius: 0.25, launch: false, chain: false }, o);
    pr.alive = true;
    pr.hit.clear();
    pr.vel.copy(vel);
    pr.mesh.visible = true;
    pr.mesh.material = glow(o.color, 3);
    pr.mesh.position.copy(from);
    pr.mesh.scale.set(pr.radius * 3, pr.radius * 3, pr.radius * 9);
    pr.mesh.lookAt(from.clone().add(vel));
    return pr;
  }

  updateProjectiles(dt: number, enemyScale: number) {
    const g = this.g;
    const p = g.player;
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      const sdt = pr.friendly ? dt : dt * enemyScale;
      pr.life -= sdt;
      if (pr.homing?.alive) {
        const want = pr.homing.aimPoint().sub(pr.mesh.position).normalize().multiplyScalar(pr.vel.length());
        pr.vel.lerp(want, 1 - Math.exp(-6 * sdt));
        pr.mesh.lookAt(pr.mesh.position.clone().add(pr.vel));
      }
      const steps = Math.max(1, Math.ceil((pr.vel.length() * sdt) / 0.8));
      for (let s = 0; s < steps && pr.alive; s++) {
        const prev = pr.mesh.position.clone();
        pr.mesh.position.addScaledVector(pr.vel, sdt / steps);
        const q = pr.mesh.position;
        if (pr.friendly) {
          for (const a of g.targets()) {
            if (pr.hit.has(a)) continue;
            const dy = q.y - a.pos.y;
            if (Math.hypot(q.x - a.pos.x, q.z - a.pos.z) < a.radius + pr.radius && dy > -0.5 && dy < a.height + 0.5) {
              pr.hit.add(a);
              this.hitActor(a, pr.dmg, { stagger: pr.stagger, knock: 1.5, launch: pr.launch, from: prev });
              if (pr.chain) {
                const other = g.targets().find((o) => o !== a && o.pos.distanceTo(a.pos) < 9);
                if (other) {
                  g.fx.lightning(a.aimPoint(), other.aimPoint());
                  this.hitActor(other, pr.dmg * 0.5, { stagger: 4 });
                }
              }
              if (pr.pierce-- <= 0) this.kill(pr);
              break;
            }
          }
          if (pr.alive) {
            for (const c of g.world.crates) if (c.alive && c.mesh.position.distanceTo(q) < 0.9) this.smashCrate(c);
            if (g.bosses.strikePylons(q, 1, pr.dmg)) this.kill(pr);
          }
        } else if (p.state !== "dead") {
          const c = p.center;
          if (q.distanceTo(c) < 0.75 + pr.radius) {
            const result = this.damagePlayer(pr.dmg, pr.owner, { projectile: true, from: prev });
            if (result === "parry" || result === "reflect") {
              pr.friendly = true;
              pr.dmg *= 3;
              pr.stagger = 70;
              pr.color = "#ffffff";
              pr.mesh.material = glow("#aaffff", 3);
              pr.homing = pr.owner;
              pr.vel.multiplyScalar(-1.6);
              pr.life = 2.5;
              pr.hit.clear();
            } else if (result !== "dodge") this.kill(pr);
          }
        }
        if (pr.alive && g.world.colliders.raycast(prev, pr.vel.clone().normalize(), prev.distanceTo(q)) < prev.distanceTo(q) - 0.01) {
          g.fx.burst(prev, pr.color, 8, 4, 0.25, 0.1);
          this.kill(pr);
        }
      }
      if (pr.alive) g.fx.burst(pr.mesh.position, pr.color, 1, 0.5, 0.18, pr.radius * 0.6, 0);
      if (pr.life <= 0) this.kill(pr);
    }
  }
  private kill(pr: Projectile) {
    pr.alive = false;
    pr.mesh.visible = false;
  }
  clearProjectiles() {
    this.projectiles.forEach((p) => this.kill(p));
  }

  // ---------- damage ----------
  hitActor(a: Actor, base: number, o: HitOpts) {
    const g = this.g;
    const p = g.player;
    if (!a.alive) return;
    let dmg = base;
    let chance = p.stats.critChance;
    if (!o.melee && p.has("fi_crit")) chance += 20;
    const crit = !o.noCrit && Math.random() * 100 < chance;
    if (crit) dmg *= p.stats.critDamage / 100;
    if (g.abilities.overdrive > 0) dmg *= 1.35;
    if (this.buff > 0) dmg *= 1.3;
    let stagger = o.stagger;
    const mod = g.data.weaponMods[g.data.equippedWeapon];
    if (mod === "mod_breaker") stagger *= 1.5;
    if (this.counter > 0 && o.melee) {
      dmg *= p.has("sw_counter") ? 2 : 1.4;
      stagger *= 2;
    }
    const dealt = a.damage(dmg, { ...o, stagger });
    const at = a.aimPoint();
    if (dealt === 0) {
      g.fx.text(at, "GUARD", "#9fd8ff", 0.8);
      g.fx.burst(at, "#bfe8ff", 10, 6, 0.25, 0.1);
      g.audio.sfx("block");
      return;
    }
    if (dealt < 0) return;
    this.hitCount++;
    this.hitTimer = 2.5;
    g.fx.text(at, `${Math.round(dealt)}`, crit ? "#ffd166" : "#ffffff", crit ? 1.3 : 0.85);
    g.fx.burst(at, o.color ?? (crit ? "#ffd166" : g.data.appearance.energyColor), crit ? 22 : 10, crit ? 11 : 7, 0.3, 0.13);
    g.audio.sfx(crit ? "crit" : "hit");
    if (o.melee) p.energy = Math.min(p.stats.maxEnergy, p.energy + 2.5);
    if (mod === "mod_leech") p.hp = Math.min(p.stats.maxHealth, p.hp + dealt * 0.03);
    if (mod === "mod_volt" && o.melee && Math.random() < 0.3) {
      const other = g.targets().find((x) => x !== a && x.pos.distanceTo(a.pos) < 8);
      if (other) {
        g.fx.lightning(at, other.aimPoint());
        other.damage(dmg * 0.4, { stagger: 6 });
      }
    }
  }

  areaDamage(at: THREE.Vector3, radius: number, dmg: number, o: HitOpts) {
    for (const a of this.g.targets()) {
      if (Math.hypot(a.pos.x - at.x, a.pos.z - at.z) - a.radius < radius && Math.abs(a.pos.y - at.y) < 8) this.hitActor(a, dmg, { ...o, from: at });
    }
  }

  dodgeStarted() {
    this.dodgeAt = this.g.time;
  }

  /** Returns how the attack resolved. */
  damagePlayer(amount: number, source: Actor | null, o: { projectile?: boolean; unblockable?: boolean; from?: THREE.Vector3; env?: boolean; heavy?: boolean } = {}): "hit" | "dodge" | "parry" | "reflect" | "block" | "none" {
    const g = this.g;
    const p = g.player;
    if (p.state === "dead" || g.cinematic || p.state === "finisher" || p.state === "victory") return "none";
    const wide = p.has("df_parry") ? 1.4 : 1;
    if (!o.env) {
      if (g.time - this.dodgeAt < 0.24 * wide && this.perfectCd <= 0) {
        this.perfectDodge();
        return "dodge";
      }
      if (p.iframes > 0) return "dodge";
      if (!o.unblockable && g.time - this.parryAt < 0.27 * wide) {
        this.counter = 1.6;
        g.slowmo(0.35, 0.3);
        g.audio.sfx("parry");
        g.fx.ring(p.center, "#ffffff", 0.3, 3, 0.3, true);
        g.fx.burst(p.center.addScaledVector(p.forward, 0.8), "#ffe9a0", 30, 10, 0.4);
        g.fx.text(p.center.add(new THREE.Vector3(0, 1, 0)), "PARRY", "#ffe9a0", 1.2);
        g.input.vibrate(1, 140);
        p.iframes = 0.35;
        p.energy = Math.min(p.stats.maxEnergy, p.energy + 14);
        if (!o.projectile && source) source.parried();
        g.flagTutorial("parry");
        return "parry";
      }
      if (o.projectile && this.barrier > 0 && p.has("df_barrier")) return "reflect";
    }
    const diff = g.settings.difficulty === "story" ? 0.45 : g.settings.difficulty === "hard" ? 1.5 : 1;
    let dmg = amount * diff * (100 / (100 + p.stats.defense * 2.5));
    if (this.barrier > 0 && !o.env) {
      const soak = Math.min(this.barrier, dmg);
      this.barrier -= soak;
      dmg -= soak;
      g.audio.sfx("block", 0.7);
      if (dmg <= 0) return "block";
    }
    p.hp -= dmg;
    if (!o.env) {
      g.fx.text(p.center.add(new THREE.Vector3(0, 0.6, 0)), `-${Math.round(dmg)}`, "#ff5470", 0.9);
      g.fx.burst(p.center, "#ff3355", 12, 6, 0.3);
      g.audio.sfx("hurt");
      g.fx.addShake(o.heavy ? 0.7 : 0.3);
      g.input.vibrate(0.9, 160);
      g.damageFlash = 1;
      this.hitCount = 0;
      p.iframes = 0.45;
      const poise = p.has("df_poise") && !o.heavy;
      if (!poise && p.state !== "ride") {
        const from = o.from ?? source?.pos;
        if (from) {
          const k = o.heavy ? 14 : 5;
          const d = p.pos.clone().sub(from).setY(0).normalize();
          p.vel.x = d.x * k;
          p.vel.z = d.z * k;
          if (o.heavy) p.vel.y = 7;
        }
        p.setState("hurt", o.heavy ? 0.55 : 0.24);
        this.holding = null;
      }
    }
    if (p.hp < p.stats.maxHealth * 0.3 && g.time - this.lowHpWarned > 25 && p.hp > 0) {
      this.lowHpWarned = g.time;
      g.bark(LYRA_BARKS.lowhp);
    }
    if (p.hp <= 0) {
      if (p.has("df_final") && p.deathless <= 0) {
        p.hp = p.stats.maxHealth * 0.35;
        p.deathless = 90;
        p.iframes = 2;
        g.toast("DEATHLESS");
      } else {
        p.hp = 0;
        g.playerDied();
      }
    }
    return "hit";
  }

  private perfectDodge() {
    const g = this.g;
    const p = g.player;
    this.perfectCd = 1.6;
    this.counter = 1.8;
    p.iframes = 0.7;
    p.stamina = Math.min(p.stats.maxStamina, p.stamina + 30);
    p.energy = Math.min(p.stats.maxEnergy, p.energy + 12);
    g.slowmo(0.3, 0.9);
    g.audio.sfx("perfect");
    g.fx.text(p.center.add(new THREE.Vector3(0, 1.2, 0)), "PERFECT", "#8ff6ff", 1.3);
    g.fx.afterimage(p.model.root, "#ffffff");
    if (Math.random() < 0.3) g.bark(LYRA_BARKS.perfect);
  }

  // ---------- finishers & weapon skills ----------
  finisherTarget(): Actor | null {
    const p = this.g.player;
    let best: Actor | null = null;
    let bd = 5.5;
    for (const a of this.g.targets()) {
      const d = a.pos.distanceTo(p.pos) - a.radius;
      if (a.executable() && d < bd) {
        bd = d;
        best = a;
      }
    }
    return best;
  }

  private execute(a: Actor) {
    const g = this.g;
    const p = g.player;
    const dir = a.pos.clone().sub(p.pos).setY(0).normalize();
    p.pos.copy(a.pos).addScaledVector(dir, -(a.radius + 1.2));
    p.yaw = Math.atan2(dir.x, dir.z);
    p.setState("finisher", 1.0);
    p.iframes = 1.4;
    a.stun(2);
    g.finisherCam = 1.0;
    g.slowmo(0.45, 1.0);
    g.audio.sfx("finisher");
    g.flagTutorial("finisher");
    g.schedule(0.55, () => {
      if (!a.alive) return;
      const at = a.aimPoint();
      g.fx.burst(at, g.data.appearance.energyColor, 90, 18, 0.7, 0.2);
      g.fx.ring(at, "#ffffff", 0.5, 7, 0.45, true);
      g.fx.beam(at.clone().add(new THREE.Vector3(-4, -2, 0)), at.clone().add(new THREE.Vector3(4, 2, 0)), "#ffffff", 0.18, 0.3);
      g.fx.addShake(0.9);
      g.input.vibrate(1, 300);
      const dmg = a.isBoss ? a.maxHp * 0.12 : a.hp + 1;
      a.damage(dmg, { stagger: 0, execute: true });
      g.fx.text(at, a.isBoss ? `${Math.round(dmg)}` : "EXECUTE", "#ffd166", 1.6);
      p.energy = Math.min(p.stats.maxEnergy, p.energy + 25);
      if (p.has("sw_final")) this.areaDamage(p.pos, 9, weaponDamage(g.data, g.data.equippedWeapon) * 3, { stagger: 40, knock: 8 });
    });
  }

  private weaponSkill() {
    const g = this.g;
    const p = g.player;
    const w = g.data.equippedWeapon;
    const info = WEAPONS[w];
    if (this.skillCd > 0 || p.energy < info.skillCost) {
      g.audio.sfx("ui_error");
      return;
    }
    p.energy -= info.skillCost;
    this.skillCd = 7;
    const dmg = weaponDamage(g.data, w);
    const color = g.data.appearance.energyColor;
    if (p.has("sw_final") && (w === "katana" || w === "dual" || w === "heavy" || w === "scythe")) {
      g.schedule(0.5, () => this.areaDamage(p.pos, 14, dmg * 2, { stagger: 30 }));
    }
    const target = g.lockTarget ?? g.nearestTarget(30);
    if (target) p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
    g.noise = 30;
    if (w === "katana") {
      this.start(MOVES.katana.heavy);
      g.schedule(0.25, () => {
        const from = p.center.addScaledVector(p.forward, 1.2);
        const pr = this.spawnProjectile(from, this.aimDirection(from).dir.multiplyScalar(45), { dmg: dmg * 3.2, stagger: 40, friendly: true, pierce: 9, color, radius: 0.8 });
        pr?.mesh.scale.set(9, 0.6, 1.4);
        g.audio.sfx("bolt");
      });
    } else if (w === "dual") {
      this.start({ ...MOVES.dual.charged, lunge: 18, hits: 9, mult: 0.8, range: 4.2 });
      p.iframes = 0.9;
    } else if (w === "heavy") {
      p.vel.y = 13;
      p.grounded = false;
      this.start({ ...MOVES.heavy.charged, plunge: true, mult: 4.6, shock: 11, dur: 1 });
    } else if (w === "pistols") {
      this.start({ ...MOVES.pistols.dash, lunge: 0, dur: 0.6, hits: 1 });
      g.targets().filter((a) => a.pos.distanceTo(p.pos) < 24).slice(0, 8).forEach((a, i) => {
        for (let k = 0; k < 3; k++)
          g.schedule(0.05 * (i + k * 4), () => {
            const from = p.center;
            const pr = this.spawnProjectile(from, a.aimPoint().sub(from).normalize().multiplyScalar(60), { dmg: dmg * 1.3, friendly: true, color });
            if (pr) pr.homing = a;
            g.audio.sfx("pistols");
          });
      });
    } else if (w === "rifle") {
      this.start({ ...MOVES.rifle.charged, dur: 0.9, hit: 0.5, mult: 0.1 });
      g.schedule(0.45, () => {
        const from = p.center.addScaledVector(p.forward, 1);
        const dir = this.aimDirection(from).dir;
        g.fx.beam(from, from.clone().addScaledVector(dir, 80), color, 1.2, 0.5);
        for (const a of g.targets()) {
          const to = a.aimPoint().sub(from);
          const along = to.dot(dir);
          if (along > 0 && along < 80 && to.addScaledVector(dir, -along).length() < a.radius + 1.6) this.hitActor(a, dmg * 4.5, { stagger: 90, knock: 8 });
        }
        g.fx.addShake(0.8);
        g.audio.sfx("nova", 0.5);
      });
    } else {
      this.start(MOVES.scythe.heavy);
      const at = p.pos.clone().addScaledVector(p.forward, 6);
      g.abilities.addField(at, 9, 2.4, dmg * 0.8, color);
    }
  }

  useConsumable(id: string) {
    const g = this.g;
    const p = g.player;
    if (p.state === "dead" || count(g.data, id) <= 0) {
      g.audio.sfx("ui_error");
      return false;
    }
    if (id === "medgel") {
      if (p.hp >= p.stats.maxHealth) return false;
      p.hp = Math.min(p.stats.maxHealth, p.hp + p.stats.maxHealth * 0.45);
    } else if (id === "cell") {
      p.energy = Math.min(p.stats.maxEnergy, p.energy + p.stats.maxEnergy * 0.6);
      p.stamina = p.stats.maxStamina;
    } else if (id === "stim") this.buff = 20;
    else return false;
    addItem(g.data, id, -1);
    g.audio.sfx("heal");
    g.fx.burst(p.center, id === "medgel" ? "#5cf2a2" : "#4ff2ff", 30, 3, 0.8, 0.14, -3);
    return true;
  }
}
