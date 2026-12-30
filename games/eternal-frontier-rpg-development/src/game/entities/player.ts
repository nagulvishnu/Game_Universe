import * as THREE from "three";
import { clamp } from "../core/random";
import { item, type WeaponType } from "../data/items";
import type { Element } from "../data/species";
import type { Engine } from "../engine";
import { movementInput, type Stick, type TouchAction } from "../input";
import { box, cyl, disposeTree, merge, toon } from "../render/geo";
import { computeDamage, derived, SKILLS, wear } from "../systems/rules";
import type { Monster } from "../systems/monsters";
import { PET_FLIGHT, PET_SPEEDS, type PetFlight } from "./companion";
import { buildCreature, type CreatureModel } from "./creature";
import { attackPose, COMBOS, Humanoid, locomotionPose, type Locomotion, type Look } from "./humanoid";

export type Mount = "none" | "horse" | "griffin" | "boat" | "pet";

/** Ranged weapons fire projectiles instead of striking in melee. */
const isRanged = (w: WeaponType | null | undefined) => w === "bow" || w === "staff" || w === "pistol" || w === "rifle" || w === "sniper";
/** Projectile speed for each ranged weapon. */
const PROJECTILE_SPEED: Partial<Record<WeaponType, number>> = { bow: 42, staff: 26, pistol: 56, rifle: 64, sniper: 96 };

const WEAPONS: Record<WeaponType, { duration: number; mult: number; reach: number; arc: number; stamina: number; poise: number; knock: number; heavy: number }> = {
  sword: { duration: 0.48, mult: 1, reach: 2.4, arc: 0.3, stamina: 9, poise: 14, knock: 4, heavy: 2.4 },
  greatsword: { duration: 0.85, mult: 1.25, reach: 3.1, arc: 0.05, stamina: 18, poise: 34, knock: 8, heavy: 2.6 },
  dagger: { duration: 0.3, mult: 0.75, reach: 1.9, arc: 0.45, stamina: 6, poise: 7, knock: 1.5, heavy: 2.8 },
  spear: { duration: 0.55, mult: 1.05, reach: 3.4, arc: 0.72, stamina: 11, poise: 18, knock: 5, heavy: 2.2 },
  bow: { duration: 0.65, mult: 0.95, reach: 40, arc: 0.9, stamina: 10, poise: 8, knock: 2, heavy: 2.2 },
  staff: { duration: 0.6, mult: 1.1, reach: 34, arc: 0.9, stamina: 5, poise: 12, knock: 3, heavy: 2.5 },
  katana: { duration: 0.4, mult: 1.15, reach: 2.6, arc: 0.4, stamina: 8, poise: 10, knock: 3, heavy: 2.5 },
  hammer: { duration: 1.0, mult: 1.35, reach: 2.6, arc: 0.12, stamina: 20, poise: 40, knock: 10, heavy: 2.7 },
  pistol: { duration: 0.3, mult: 0.9, reach: 45, arc: 0.2, stamina: 4, poise: 4, knock: 1.5, heavy: 1.8 },
  rifle: { duration: 0.45, mult: 1.2, reach: 60, arc: 0.1, stamina: 7, poise: 6, knock: 2, heavy: 2.0 },
  sniper: { duration: 0.8, mult: 2.6, reach: 70, arc: 0.05, stamina: 10, poise: 8, knock: 2.5, heavy: 1.6 },
};

interface Attack { index: number; heavy: boolean; time: number; duration: number; resolved: boolean; queued: boolean }

export class Player {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = Math.PI;
  camYaw = 0;
  camPitch = 0.28;
  camDistance = 7;
  model = new Humanoid({ hair: 0x2e2452, hairStyle: 0, tunic: 0x2f6fd0, cape: 0xc0392b, eyes: "#e8902a" } as Look);
  keys = new Set<string>();
  touchMove: Stick = { x: 0, y: 0 };
  touchHeld = new Set<TouchAction>();
  mouseLeft = false;
  mouseRight = false;
  onGround = true;
  mount: Mount = "none";
  petFlight: PetFlight = "ground";
  petBoosting = false;
  state: Locomotion = "idle";
  crouching = false;
  attack: Attack | null = null;
  dodge = 0;
  dead = 0;
  shake = 0;
  noise = 0;
  cooldowns: Record<string, number> = {};
  buffs: Record<string, number> = {};
  target: Monster | null = null;
  underwater = false;
  private dodgeDir = new THREE.Vector3();
  private phase = 0;
  private land = 0;
  private hurt = 0;
  private busy = 0;
  private busyAnim: Locomotion = "interact";
  private blockStarted = -10;
  private blocking = false;
  scoped = false;
  private combo = 0;
  private comboWindow = 0;
  private dot = { time: 0, damage: 0, tick: 0 };
  private slow = 0;
  private dash = 0;
  private dashHit = new Set<Monster>();
  private weaponKey = "";
  private mountModel: CreatureModel | null = null;
  private boat: THREE.Mesh | null = null;
  private petTakeoff = false;
  private petTrail = 0;
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private clock = 0;

  constructor(private engine: Engine) {}

  get weapon(): WeaponType | null {
    const w = this.engine.data.equipment.weapon;
    return w ? item(w.id).weapon ?? null : null;
  }
  get airborne() {
    return !this.onGround && this.mount === "none" && this.state !== "swim" && this.state !== "climb";
  }
  get stats() {
    const d = derived(this.engine.data);
    if (this.buffs.attack > 0) d.attack = Math.round(d.attack * 1.2);
    if (this.buffs.defense > 0) d.defense = Math.round(d.defense * 1.3 + 5);
    if (this.buffs.speed > 0) d.speed += 18;
    return d;
  }

  toggleScope() {
    if (this.weapon !== "sniper" || this.mount !== "none") return;
    this.scoped = !this.scoped;
    this.engine.audio.play("ui");
  }

  private pressed(action: string) {
    const code = this.engine.settings.keys[action];
    return this.keys.has(code) || (code === "ShiftLeft" && this.keys.has("ShiftRight")) || this.touchHeld.has(action as TouchAction);
  }

  resetTouch() {
    this.touchMove = { x: 0, y: 0 };
    this.touchHeld.clear();
  }

  teleport(x: number, z: number, y?: number) {
    this.pos.set(x, y ?? this.engine.groundAt(x, z, 9999), z);
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.attack = null;
    this.dodge = 0;
  }

  refreshWeapon() {
    const w = this.engine.data.equipment.weapon;
    const def = w ? item(w.id) : null;
    const key = w ? `${w.id}` : "";
    if (key === this.weaponKey) return;
    this.weaponKey = key;
    this.model.setWeapon(def?.weapon ?? null, def?.color, !!def?.energy);
    this.attack = null;
    this.combo = 0;
  }

  private spend(sp: number) {
    const p = this.engine.data.player;
    if (p.sp < Math.min(sp, 4)) return false;
    p.sp = Math.max(0, p.sp - sp);
    return true;
  }

  /* ---------- actions ---------- */

  interactAnimation(anim: Locomotion = "interact", time = 0.5) {
    this.busy = time;
    this.busyAnim = anim;
  }

  jump() {
    if (this.dead) return;
    if (this.mount === "pet") {
      if (this.petFlight !== "flying") this.beginPetFlight();
      return;
    }
    if (this.mount !== "none") return;
    if ((this.onGround || this.state === "climb") && this.state !== "swim" && this.spend(8)) {
      this.vel.y = this.state === "climb" ? 7 : 8.4;
      this.onGround = false;
      this.crouching = false;
      this.state = "jump";
      this.engine.audio.play("jump");
    }
  }

  startDodge() {
    if (this.dead || this.mount !== "none" || this.dodge > 0 || !this.onGround || this.state === "swim") return;
    if (!this.spend(22)) return;
    const move = this.moveInput();
    this.dodgeDir.copy(move.lengthSq() ? move : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))).normalize();
    this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
    this.dodge = 0.55;
    this.attack = null;
    this.engine.audio.play("swing", 0.6, 0.6);
  }

  startAttack(heavy: boolean) {
    const weapon = this.weapon;
    if (this.dead || this.mount === "boat" || this.mount === "griffin" || (this.mount === "pet" && this.petFlight !== "ground") || this.state === "swim" || this.state === "climb" || this.dodge > 0 || this.hurt > 0) return;
    if (!weapon) return;
    if (this.attack) { this.attack.queued = true; return; }
    const spec = WEAPONS[weapon];
    const data = this.engine.data.player;
    const manaCost = weapon === "staff" ? (heavy ? 18 : 6) : 0;
    if (data.mp < manaCost) { this.engine.say("Not enough mana"); return; }
    if (!this.spend(spec.stamina * (heavy ? 2 : 1))) return;
    data.mp -= manaCost;
    const chain = COMBOS[weapon].swings.length;
    const index = heavy ? 0 : this.comboWindow > 0 ? this.combo % chain : 0;
    this.combo = index + 1;
    this.attack = { index, heavy, time: 0, duration: spec.duration * (heavy ? 1.7 : index === chain - 1 && chain > 1 ? 1.3 : 1), resolved: false, queued: false };
    this.crouching = false;
    // turn to the nearest foe in front of the camera, otherwise where the camera looks
    const reach = isRanged(weapon) ? 30 : spec.reach + 2.5;
    const target = this.engine.bestTarget(this.pos, this.camYaw, reach);
    this.target = target;
    this.yaw = target ? Math.atan2(target.pos.x - this.pos.x, target.pos.z - this.pos.z) : this.camYaw + Math.PI;
    this.engine.audio.play(isRanged(weapon) ? "ui" : "swing", weapon === "greatsword" ? 0.6 : weapon === "dagger" ? 1.5 : 1);
    this.noise = 24;
  }

  useSkill(n: number) {
    const skill = SKILLS[n];
    const data = this.engine.data.player;
    if (!skill || this.dead || this.mount !== "none" || this.state === "swim") return;
    if (data.level < skill.level) return this.engine.say(`${skill.name} unlocks at level ${skill.level}`);
    if ((this.cooldowns[skill.id] ?? 0) > 0) return;
    if (data.mp < skill.mana) return this.engine.say("Not enough mana");
    data.mp -= skill.mana;
    this.cooldowns[skill.id] = skill.cooldown;
    const stats = this.stats;
    const power = stats.attack + this.engine.data.player.attributes.spirit * 1.5;
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    this.yaw = Math.atan2(forward.x, forward.z);
    const fx = this.engine.fx;
    if (skill.id === "crescent") {
      this.attack = { index: 1, heavy: false, time: 0.1, duration: 0.5, resolved: true, queued: false };
      this.engine.shoot(this.pos.clone().setY(this.pos.y + 1.1).addScaledVector(forward, 1), forward, 28, power * 2.2, "arcane", true, true);
      this.engine.audio.play("magic", 1.3);
    } else if (skill.id === "mend") {
      data.hp = Math.min(stats.health, data.hp + stats.health * 0.35 + this.engine.data.player.attributes.spirit * 4);
      this.dot.time = 0;
      this.interactAnimation("cast", 0.7);
      fx.burst(this.pos.clone().setY(this.pos.y + 1), 0x9dffb0, 60, 3, -3, 1.2);
      this.engine.audio.play("heal");
    } else if (skill.id === "dash") {
      this.dash = 0.32;
      this.dodgeDir.copy(forward);
      this.dashHit.clear();
      this.engine.audio.play("swing", 0.5);
    } else {
      this.interactAnimation("cast", 0.9);
      this.engine.audio.play("magic", 0.7);
      for (let i = 0; i < 9; i++) {
        const at = this.pos.clone().addScaledVector(forward, 6);
        at.x += (Math.random() - 0.5) * 11;
        at.z += (Math.random() - 0.5) * 11;
        at.y = this.engine.groundAt(at.x, at.z, this.pos.y + 2);
        fx.telegraph(at, 2.8, 0.55 + i * 0.12, 0xffe58a, () => {
          fx.burst(at.clone().setY(at.y + 0.5), 0xfff0a0, 45, 10, 12, 0.8);
          fx.burst(at.clone().setY(at.y + 4), 0x9fd8ff, 12, 2, 25, 0.4);
          this.engine.audio.play("hit", 0.7, 0.6);
          for (const m of this.engine.monsters) if (m.alive && Math.hypot(m.pos.x - at.x, m.pos.z - at.z) < 2.8 + m.radius) this.strike(m, 1.3, 18, 4, false, power);
        });
      }
    }
  }

  /** Deal damage to one monster, with feedback. */
  strike(monster: Monster, mult: number, poise: number, knock: number, finisher: boolean, power?: number) {
    const stats = this.stats;
    const { amount, crit } = computeDamage(power ?? stats.attack, mult * (0.92 + Math.random() * 0.16), monster.defense, stats.crit, stats.critDamage, Math.random());
    const bleed = this.weapon === "dagger" && Math.random() < 0.3 ? Math.ceil(amount * 0.15) : 0;
    const dealt = monster.damage(amount, this.pos, this.engine.context, poise, knock, bleed);
    const at = monster.pos.clone();
    at.y += monster.model.height * 0.65;
    if (!dealt) { this.engine.fx.number(at, "guarded", "#bfc8d8"); return; }
    this.engine.fx.number(at, `${dealt}`, crit ? "#ffd23f" : "#ffffff", crit || finisher);
    this.engine.fx.burst(at.lerp(this.pos.clone().setY(at.y), 0.25), crit ? 0xffd23f : 0xfff2d0, crit ? 26 : 12, crit ? 8 : 5);
    this.engine.audio.play(crit ? "crit" : "hit", 0.9 + Math.random() * 0.2);
    if (crit || finisher) { this.shake = Math.max(this.shake, finisher ? 0.3 : 0.18); this.engine.hitStop = 0.06; }
    wear(this.engine.data.equipment.weapon, 0.12);
    this.target = monster;
    if (!monster.alive) this.engine.onKill(monster);
  }

  private resolveAttack(weapon: WeaponType) {
    const a = this.attack!;
    const spec = WEAPONS[weapon];
    const chain = COMBOS[weapon].swings.length;
    const finisher = a.heavy || (chain > 1 && a.index === chain - 1);
    const mult = spec.mult * (a.heavy ? spec.heavy : finisher ? 1.6 : 1);
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (isRanged(weapon)) {
      const from = this.pos.clone().setY(this.pos.y + 1.35).addScaledVector(forward, 0.7);
      let dir = forward.clone();
      if (this.target?.alive) dir = this.target.pos.clone().setY(this.target.pos.y + this.target.model.height * 0.55).sub(from).normalize();
      else dir.y = clamp(-(this.camPitch - 0.25), -0.5, 0.6);
      const shots = weapon === "sniper" ? 1 : a.heavy ? 3 : 1;
      for (let i = 0; i < shots; i++)
        this.engine.shoot(from, dir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (i - (shots - 1) / 2) * 0.12), PROJECTILE_SPEED[weapon] ?? 26, this.stats.attack * spec.mult * (a.heavy ? 1.2 : 1) * (this.scoped ? 1.5 : 1), weapon === "bow" ? "physical" : "arcane", true);
      this.engine.audio.play(weapon === "bow" ? "arrow" : "magic");
      wear(this.engine.data.equipment.weapon, 0.15);
      return;
    }
    const spinning = a.heavy && (weapon === "sword" || weapon === "greatsword");
    for (const m of this.engine.monsters) {
      if (!m.alive) continue;
      const dx = m.pos.x - this.pos.x, dz = m.pos.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > spec.reach + m.radius || Math.abs(m.pos.y - this.pos.y) > 3 + m.model.height) continue;
      if (!spinning && d > m.radius + 0.6 && (dx * forward.x + dz * forward.z) / d < spec.arc) continue;
      this.strike(m, mult, spec.poise * (finisher ? 2 : 1), spec.knock * (finisher ? 1.8 : 1), finisher);
    }
    this.engine.hitDungeonWalls(this.pos, forward, spec.reach);
  }

  takeHit(damage: number, from: THREE.Vector3, element: Element, knockback: number) {
    if (this.dead || this.dodge > 0.1 && this.dodge < 0.48 || this.dash > 0) return;
    const data = this.engine.data.player;
    const stats = this.stats;
    const toAttacker = this.tmpA.copy(from).sub(this.pos).setY(0).normalize();
    const facing = toAttacker.x * Math.sin(this.yaw) + toAttacker.z * Math.cos(this.yaw);
    let amount = Math.max(1, Math.round(damage * (60 / (60 + stats.defense)) * (0.9 + Math.random() * 0.2)));
    if (this.blocking && facing > 0.2) {
      if (this.clock - this.blockStarted < 0.25) {
        this.engine.audio.play("block", 1.4);
        this.engine.fx.number(this.pos.clone().setY(this.pos.y + 2.2), "PARRY!", "#7fe6ff", true);
        this.engine.fx.burst(this.pos.clone().setY(this.pos.y + 1.2).addScaledVector(toAttacker, 0.8), 0x9fe8ff, 30, 8);
        for (const m of this.engine.monsters) if (m.alive && !m.boss && m.pos.distanceTo(from) < 1) m.damage(1, this.pos, this.engine.context, m.maxHp, 6);
        data.sp = Math.min(stats.stamina, data.sp + 25);
        return;
      }
      if (this.spend(amount * 0.45 + 6)) {
        amount = Math.round(amount * 0.22);
        this.engine.audio.play("block");
      }
    } else {
      this.hurt = 0.28;
      this.attack = null;
      this.engine.audio.play("hurt");
      const push = this.tmpB.copy(this.pos).sub(from).setY(0).normalize().multiplyScalar(knockback);
      this.vel.x += push.x;
      this.vel.z += push.z;
      if (element === "poison") this.dot = { time: 6, damage: Math.max(1, Math.round(damage * 0.08)), tick: 1 };
      if (element === "fire") this.dot = { time: 3, damage: Math.max(1, Math.round(damage * 0.1)), tick: 0.6 };
      if (element === "frost") this.slow = 3;
    }
    const through = this.engine.zephyr.absorb(amount);
    if (through <= 0) {
      this.engine.fx.number(this.pos.clone().setY(this.pos.y + 2), "Veiled", "#7fe6ff");
      return;
    }
    amount = through;
    data.hp -= amount;
    this.shake = Math.max(this.shake, Math.min(0.4, amount / stats.health));
    this.engine.fx.number(this.pos.clone().setY(this.pos.y + 2), `${amount}`, "#ff6b6b");
    for (const slot of ["helmet", "armor", "gloves", "boots"] as const) wear(this.engine.data.equipment[slot], 0.25);
    if (data.hp <= 0) this.die();
  }

  private die() {
    this.engine.data.player.hp = 0;
    this.dead = 4;
    this.attack = null;
    this.setMount("none");
    this.engine.audio.play("die", 0.7);
  }

  /* ---------- transport ---------- */

  toggleMount(kind: Exclude<Mount, "none">) {
    if (kind === "pet") return this.togglePetMount();
    if (this.dead) return;
    const engine = this.engine;
    const ground = engine.groundAt(this.pos.x, this.pos.z, this.pos.y + 1);
    if (this.mount === kind) {
      if (kind === "griffin" && this.pos.y - ground > 2.5) return engine.say("Fly closer to the ground to dismount (hold C)");
      return this.setMount("none");
    }
    if (engine.dungeon) return engine.say("You cannot do that underground");
    if (this.mount === "pet" && this.petFlight !== "ground" && this.pos.y - Math.max(ground, 0) > PET_FLIGHT.dismountClearance) return engine.say("Land Zephyr first (hold C), then dismount with V");
    if (!engine.data.world.unlocks.includes(kind)) {
      return engine.say({ horse: "A horse is earned by completing 'Signal in the Ruins'", boat: "Dockmaster Teague at Halvar Station may lend you a boat", griffin: "The skies open after 'Legends Stir'" }[kind]);
    }
    const depth = -engine.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (kind === "boat" && depth < 0.8) return engine.say("Wade into deeper water to launch the boat");
    if (kind === "horse" && depth > 1) return engine.say("Your horse will not swim that far");
    this.setMount(kind);
  }

  /** P: summon Zephyr to follow you, or send it away. Zephyr must not be ridden while doing so. */
  summonPet() {
    if (this.dead) return;
    if (this.engine.dungeon) return this.engine.say("Zephyr cannot follow you underground");
    if (this.mount === "pet") return this.engine.say("Dismount Zephyr first (V)");
    const zephyr = this.engine.zephyr;
    if (zephyr.present) zephyr.dismiss();
    else zephyr.summon();
  }

  /** V: mount Zephyr, or dismount it once you are back on the ground. */
  togglePetMount() {
    if (this.dead) return;
    const engine = this.engine;
    if (engine.dungeon) return engine.say("You cannot do that underground");
    const ground = engine.groundAt(this.pos.x, this.pos.z, this.pos.y + 1);
    if (this.mount === "pet") {
      if (this.petFlight !== "ground" && this.pos.y - Math.max(ground, 0) > PET_FLIGHT.dismountClearance) return engine.say("Land first (hold C), then dismount with V");
      return this.setMount("none");
    }
    if (this.mount === "griffin" && this.pos.y - ground > 2.5) return engine.say("Fly closer to the ground before switching mounts (hold C)");
    if (this.mount !== "none" && this.pos.y - Math.max(ground, 0) > PET_FLIGHT.dismountClearance) return engine.say("Land before switching mounts (hold C)");
    if (!engine.zephyr.present) engine.zephyr.summon();
    this.setMount("pet");
    if (engine.depthAt(this.pos.x, this.pos.z) > 1.5) this.beginPetFlight();
  }

  /** C while flying: glide down and land safely. Holding C descends faster. */
  landPet() {
    if (this.mount !== "pet" || this.petFlight !== "flying") return;
    this.petFlight = "landing";
    this.petTakeoff = false;
  }

  /** Space takes off and rises, C descends and lands; this starts a flight from the ground. */
  private beginPetFlight() {
    if (this.mount !== "pet" || this.dead || this.engine.dungeon) return;
    this.petFlight = "flying";
    this.petTakeoff = true;
    this.attack = null;
    this.vel.y = Math.max(this.vel.y, 0);
    this.onGround = false;
    this.engine.audio.play("magic", 1.2, 0.35);
  }

  setMount(kind: Mount) {
    if (this.mountModel) { this.mountModel.root.removeFromParent(); disposeTree(this.mountModel.root); this.mountModel = null; }
    if (this.mount === "pet" || kind === "pet") this.engine.zephyr.setMounted(kind === "pet");
    if (this.boat) { this.boat.removeFromParent(); this.boat.geometry.dispose(); this.boat = null; }
    this.mount = kind;
    this.petFlight = "ground";
    this.petTakeoff = false;
    this.petBoosting = false;
    this.petTrail = 0;
    this.attack = null;
    this.crouching = false;
    if (kind === "horse") this.mountModel = buildCreature({ plan: "quad", color: 0xa0673c, accent: 0x3a2418, eye: 0x221408, features: ["mane"], scale: 1.45 });
    if (kind === "griffin") this.mountModel = buildCreature({ plan: "flyer", color: 0xd9a441, accent: 0xfdf3df, eye: 0x2a1a10, features: [], scale: 1.7 });
    if (kind === "boat") {
      this.boat = new THREE.Mesh(merge([
        { geo: box(2, 0.5, 3.6), color: 0x8a5c34, pos: [0, 0, 0] },
        { geo: cyl(0, 1.41, 1.6, 4), color: 0x8a5c34, pos: [0, 0, 2.5], rot: [Math.PI / 2, Math.PI / 4, 0], scale: [1, 1, 0.36] },
        { geo: box(0.2, 0.3, 3.8), color: 0xc9a064, pos: [1, 0.35, 0] },
        { geo: box(0.2, 0.3, 3.8), color: 0xc9a064, pos: [-1, 0.35, 0] },
        { geo: cyl(0.08, 0.1, 3.6), color: 0x6e4c34, pos: [0, 1.9, 0.5] },
        { geo: box(2.2, 1.9, 0.08), color: 0xfbf3df, pos: [0, 2.5, 0.62] },
      ]), toon({ vertexColors: true }));
      this.engine.scene.add(this.boat);
    }
    if (this.mountModel) this.engine.scene.add(this.mountModel.root);
    this.engine.audio.play(kind === "pet" ? "magic" : "jump", kind === "pet" ? 0.8 : 0.7, kind === "pet" ? 0.6 : 1);
  }

  attach(scene: THREE.Scene) {
    scene.add(this.model.root);
    if (this.mountModel) scene.add(this.mountModel.root);
    if (this.boat) scene.add(this.boat);
  }

  private moveInput() {
    const f = (this.pressed("forward") ? 1 : 0) - (this.pressed("back") ? 1 : 0);
    const s = (this.pressed("right") ? 1 : 0) - (this.pressed("left") ? 1 : 0);
    const input = movementInput(s, -f, this.touchMove);
    const forward = -input.y;
    return new THREE.Vector3(-Math.sin(this.camYaw) * forward + Math.cos(this.camYaw) * input.x, 0, -Math.cos(this.camYaw) * forward - Math.sin(this.camYaw) * input.x);
  }

  /* ---------- simulation ---------- */

  update(dt: number) {
    this.clock += dt;
    const engine = this.engine;
    const data = engine.data.player;
    const stats = this.stats;
    this.refreshWeapon();
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k in this.buffs) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    this.busy = Math.max(0, this.busy - dt);
    this.hurt = Math.max(0, this.hurt - dt);
    this.land = Math.max(0, this.land - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.noise = Math.max(0, this.noise - dt * 30);
    this.shake = Math.max(0, this.shake - dt * 1.4);

    if (this.dead) {
      this.dead -= dt;
      this.model.apply(locomotionPose("dead", this.clock, 0, null), dt, 7);
      if (this.dead <= 0) { this.dead = 0; engine.respawn(); }
      this.place(dt);
      return;
    }
    if (this.dot.time > 0) {
      this.dot.time -= dt;
      this.dot.tick -= dt;
      if (this.dot.tick <= 0) {
        this.dot.tick = 1;
        data.hp -= this.dot.damage;
        engine.fx.number(this.pos.clone().setY(this.pos.y + 2), `${this.dot.damage}`, "#b7ff6a");
        if (data.hp <= 0) return this.die();
      }
    }

    const move = this.moveInput();
    const moving = move.lengthSq() > 0;
    const ground = engine.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
    const depth = engine.depthAt(this.pos.x, this.pos.z);
    const swimming = this.mount === "none" && depth > 1.35 && this.pos.y < -0.9 + (this.onGround ? 0.5 : 0);
    if (depth > 1.5 && this.mount === "horse") this.setMount("none");
    if (depth < 0.4 && this.mount === "boat") this.setMount("none");
    if (depth > 1.5 && this.mount === "pet" && this.petFlight === "ground") this.beginPetFlight();
    const block = this.mouseRight || this.touchHeld.has("block");
    this.blocking = block && this.mount === "none" && !swimming && this.onGround && !this.attack && this.dodge <= 0 && data.sp > 1;
    if (!block) this.blockStarted = -10;
    else if (this.blocking && this.blockStarted < 0) this.blockStarted = this.clock;

    if (this.scoped && this.weapon !== "sniper") this.scoped = false;
    let sprint = this.pressed("sprint") && !this.scoped && moving && (this.mount === "pet" || data.sp > 1) && !this.crouching && !this.blocking;
    let speed = (this.crouching ? 2.4 : sprint ? 9.6 : 6) * (stats.speed / 100) * (this.slow > 0 ? 0.6 : 1);
    if (this.mount === "horse") speed = sprint ? 19 : 12.5;
    if (this.mount === "boat") speed = sprint ? 17 : 11;
    if (this.mount === "griffin") speed = sprint ? 46 : 26;
    if (this.mount === "pet") {
      const mode = this.petFlight === "ground" ? PET_SPEEDS.ground : PET_SPEEDS.flight;
      speed = (sprint ? mode.boost : mode.normal) * this.engine.zephyr.stats.speed;
    }
    if (swimming) speed = sprint ? 5.2 : 3.4;
    speed *= Math.min(1, move.length());
    if (this.blocking) speed = 2.2;
    if (this.attack) speed = isRanged(this.weapon) ? 2 : 1;
    if (this.scoped) speed = Math.min(speed, 2.4);
    if (this.busy > 0 || this.hurt > 0) speed = 0;
    this.petBoosting = this.mount === "pet" && sprint && !this.attack && this.busy <= 0 && this.hurt <= 0;

    let climbing = false;
    if (this.mount === "none" && !swimming && moving && !this.attack && this.dodge <= 0) {
      const ahead = engine.groundAt(this.pos.x + move.x * 0.7, this.pos.z + move.z * 0.7, this.pos.y + 0.6);
      const grade = (ahead - this.pos.y) / 0.7;
      if (grade > 1.1 && this.pos.y <= ground + 1.2 && this.vel.y <= 1) {
        if (data.sp > 1) {
          climbing = true;
          speed = Math.min(speed, 3.4 / grade);
          data.sp = Math.max(0, data.sp - 11 * dt);
        } else speed = 0;
      }
    }

    const accel = 1 - Math.exp(-dt * (this.onGround || this.mount !== "none" ? (this.mount === "horse" || this.mount === "boat" ? 3.5 : this.mount === "pet" ? 6 : 12) : 3));
    this.vel.x += (move.x * speed - this.vel.x) * accel;
    this.vel.z += (move.z * speed - this.vel.z) * accel;

    if (this.dodge > 0) {
      this.dodge -= dt;
      const s = 5 + 11 * Math.max(0, this.dodge / 0.55);
      this.vel.x = this.dodgeDir.x * s;
      this.vel.z = this.dodgeDir.z * s;
    }
    if (this.dash > 0) {
      this.dash -= dt;
      this.vel.x = this.dodgeDir.x * 34;
      this.vel.z = this.dodgeDir.z * 34;
      engine.fx.burst(this.pos.clone().setY(this.pos.y + 1), 0x8fe0ff, 6, 2, 0, 0.35);
      for (const m of engine.monsters) if (m.alive && !this.dashHit.has(m) && m.pos.distanceTo(this.pos) < m.radius + 2) { this.dashHit.add(m); this.strike(m, 2.4, 30, 5, true); }
      if (this.dash <= 0) { this.vel.x *= 0.2; this.vel.z *= 0.2; }
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    engine.resolve(this.pos, this.mount === "none" ? 0.4 : 1.1);

    const newGround = engine.groundAt(this.pos.x, this.pos.z, this.pos.y + (climbing ? 2.5 : 0.8));
    const petDepth = this.mount === "pet" ? engine.depthAt(this.pos.x, this.pos.z) : 0;
    if (this.mount === "pet" && this.petFlight === "ground" && petDepth > 1.5) this.beginPetFlight();
    this.underwater = false;
    if (this.mount === "griffin") {
      const up = (this.pressed("jump") ? 1 : 0) - (this.pressed("dive") ? 1 : 0);
      this.vel.y += (up * 16 - this.vel.y) * Math.min(1, dt * 4);
      this.pos.y = clamp(this.pos.y + this.vel.y * dt, Math.max(newGround, 0) + 0.2, 700);
      this.onGround = false;
    } else if (this.mount === "pet" && this.petFlight !== "ground") {
      const floor = Math.max(newGround, 0) + (petDepth > 1.5 ? 0.2 : 0);
      const takeoffTarget = floor + PET_FLIGHT.takeoff;
      const rise = this.pressed("jump"), dive = this.pressed("dive");
      if (rise && this.petFlight === "landing") this.beginPetFlight();
      let vertical = 0;
      if (rise && !dive) {
        vertical = PET_FLIGHT.rise;
        if (this.pos.y >= floor + PET_FLIGHT.takeoff) this.petTakeoff = false;
      } else if (dive && !rise) {
        this.petTakeoff = false;
        vertical = -PET_FLIGHT.descend;
      } else if (this.petFlight === "landing") {
        vertical = Math.max(-PET_FLIGHT.descend, (floor - this.pos.y) * 4);
      } else if (this.petTakeoff) {
        if (this.pos.y >= takeoffTarget - 0.08) {
          if (this.pos.y <= takeoffTarget + 0.08) { this.pos.y = takeoffTarget; this.vel.y = 0; }
          this.petTakeoff = false;
        } else vertical = Math.min(PET_FLIGHT.rise, (takeoffTarget - this.pos.y) * 5);
      }
      this.vel.y += (vertical - this.vel.y) * Math.min(1, dt * 5);
      let next = clamp(this.pos.y + this.vel.y * dt, floor, PET_FLIGHT.maxAltitude);
      if (this.petTakeoff && !rise && !dive && this.pos.y < takeoffTarget && next >= takeoffTarget) {
        next = takeoffTarget; this.vel.y = 0; this.petTakeoff = false;
      }
      if (next === floor || next === PET_FLIGHT.maxAltitude) this.vel.y = 0;
      this.pos.y = next;
      this.onGround = false;
      if (this.pos.y <= floor + 0.08 && (this.petFlight === "landing" || dive && !rise)) {
        this.pos.y = floor;
        this.vel.y = 0;
        if (petDepth <= 1.5) { this.petFlight = "ground"; this.onGround = true; }
        else { this.petFlight = "flying"; this.petTakeoff = false; }
      }
    } else if (this.mount === "boat") {
      this.pos.y = 0.15 + Math.sin(this.clock * 1.8) * 0.08;
      this.vel.y = 0;
      this.onGround = true;
    } else if (swimming) {
      const dive = this.pressed("dive");
      const rise = this.pressed("jump");
      let y = this.pos.y + ((rise ? 3 : 0) - (dive ? 3 : 0)) * dt;
      if (!dive && !rise && y > -2.2) y += (-1.15 - y) * Math.min(1, dt * 4);
      this.pos.y = clamp(y, newGround, -1.05);
      this.vel.y = 0;
      this.onGround = false;
      this.underwater = this.pos.y < -2;
    } else if (climbing) {
      this.pos.y = Math.min(newGround, this.pos.y + 3.6 * dt);
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.vel.y -= 22 * dt;
      let y = this.pos.y + this.vel.y * dt;
      const snap = this.onGround && this.vel.y <= 0 && this.pos.y - newGround < 0.55;
      if (y <= newGround || snap) {
        if (!this.onGround) {
          if (this.vel.y < -9) { this.land = 0.22; engine.audio.play("step", 0.7, 2); }
          if (this.vel.y < -24) {
            data.hp -= Math.round((-this.vel.y - 24) * stats.health * 0.035);
            if (data.hp <= 0) this.die();
          }
          if (depth > 1) engine.audio.play("splash");
        }
        y = newGround;
        this.vel.y = 0;
        this.onGround = true;
      } else this.onGround = false;
      this.pos.y = y;
    }

    // resources
    const exerting = (sprint && this.mount !== "griffin" && this.mount !== "boat" && this.mount !== "pet") || climbing;
    if (sprint && this.mount !== "griffin" && this.mount !== "boat" && this.mount !== "pet") data.sp = Math.max(0, data.sp - (this.mount === "horse" ? 4 : 9) * dt);
    if (swimming && this.underwater) data.sp = Math.max(0, data.sp - 2 * dt);
    if (!exerting && !this.attack && !this.blocking && this.dodge <= 0) data.sp = Math.min(stats.stamina, data.sp + (moving ? 18 : 30) * dt);
    data.mp = Math.min(stats.mana, data.mp + (1.6 + stats.mana * 0.008) * dt);
    const calm = !engine.inCombat;
    data.hp = Math.min(stats.health, data.hp + (calm ? stats.health * 0.012 : 0) * dt);
    if (sprint && moving && this.mount === "none") this.noise = Math.max(this.noise, 19);
    this.petTrail -= dt;
    if (this.petBoosting && this.petTrail <= 0) {
      this.petTrail = 0.13;
      engine.fx.burst(this.pos.clone().setY(this.pos.y + (this.petFlight === "ground" ? 0.18 : 0.65)), this.petFlight === "ground" ? 0xffd77a : 0x78eff3, 2, 1.4, 0, 0.35);
    }

    const planar = Math.hypot(this.vel.x, this.vel.z);
    if (this.attack || this.dash > 0) { /* facing set on attack */ }
    else if (this.blocking) this.yaw = this.camYaw + Math.PI;
    else if (moving && this.hurt <= 0) {
      const want = Math.atan2(move.x, move.z);
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += diff * Math.min(1, dt * (this.mount === "none" ? 14 : 3.5));
    }

    // animation
    let state: Locomotion = "idle";
    if (this.mount === "horse" || this.mount === "griffin" || this.mount === "pet") state = "ride";
    else if (this.mount === "boat") state = "sit";
    else if (this.hurt > 0) state = "hurt";
    else if (this.dodge > 0) state = "dodge";
    else if (swimming) state = "swim";
    else if (climbing) state = "climb";
    else if (!this.onGround) state = this.vel.y > 1 ? "jump" : "fall";
    else if (this.busy > 0) state = this.busyAnim;
    else if (this.blocking) state = "block";
    else if (this.land > 0 && !moving) state = "land";
    else if (this.crouching) state = "crouch";
    else if (planar > 7.6) state = "sprint";
    else if (planar > 3.4) state = "run";
    else if (planar > 0.4) state = "walk";
    this.state = state;

    const previous = this.phase;
    if (state === "walk") this.phase += planar * dt * 2.3;
    else if (state === "run" || state === "sprint") this.phase += planar * dt * 1.35;
    else if (state === "climb" || state === "swim") this.phase += dt * (moving ? 6 : 2);
    else if (state === "crouch") this.phase += planar * dt * 2.8;
    else if (state === "dodge") this.phase = (1 - this.dodge / 0.55) * Math.PI * 2;
    else this.phase += dt * planar;
    if ((state === "walk" || state === "run" || state === "sprint") && Math.floor(previous / Math.PI) !== Math.floor(this.phase / Math.PI)) engine.audio.play(depth > 0.1 ? "splash" : "step", 0.8 + Math.random() * 0.4, depth > 0.1 ? 0.35 : state === "walk" ? 0.6 : 1);

    const weapon = this.weapon;
    if (this.attack && weapon) {
      const a = this.attack;
      a.time += dt;
      const t = a.time / a.duration;
      const combos = COMBOS[weapon];
      const { pose, rate } = attackPose(a.heavy ? combos.heavy : combos.swings[a.index % combos.swings.length], t);
      // legs keep walking underneath ranged attacks
      this.model.apply(pose, dt, rate);
      if (t > 0.38 && t < 0.66 && !isRanged(weapon)) {
        this.model.weaponPoints(this.tmpA, this.tmpB);
        engine.fx.addTrail(this.tmpA, this.tmpB);
      }
      if (!a.resolved && t >= 0.48) {
        a.resolved = true;
        if (!a.heavy && (weapon === "spear" || weapon === "sword" || weapon === "katana" || weapon === "dagger")) { this.vel.x += Math.sin(this.yaw) * 5; this.vel.z += Math.cos(this.yaw) * 5; }
        this.resolveAttack(weapon);
      }
      if (t >= 1 || (a.queued && t > 0.72)) {
        const again = a.queued || this.mouseLeft || this.touchHeld.has("attack");
        this.attack = null;
        this.comboWindow = 0.6;
        if (again) this.startAttack(false);
      }
    } else {
      this.attack = null;
      this.model.apply(locomotionPose(state, this.clock, this.phase, weapon), dt, state === "dodge" ? 30 : 13);
      if (state === "dodge") this.model.joints.hips.rotation.x = this.phase;
    }
    if (state !== "dodge" && Math.abs(this.model.joints.hips.rotation.x) > 4) this.model.joints.hips.rotation.x -= Math.PI * 2;
    this.model.flutter(this.clock, planar);
    this.place(dt);
  }

  private place(dt = 0.016) {
    const t = this.clock;
    const planar = Math.hypot(this.vel.x, this.vel.z);
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    if (this.mount === "pet") {
      // Zephyr is driven from here: it carries the rider and animates with them
      const flying = this.petFlight !== "ground";
      this.engine.zephyr.ride({ pos: this.pos, yaw: this.yaw, flying, boosting: this.petBoosting, speed: planar });
      this.model.root.position.y += this.engine.zephyr.mountHeight(flying, planar);
    } else if (this.mountModel) {
      const flying = this.mount === "griffin";
      this.mountModel.root.position.copy(this.pos);
      this.mountModel.root.rotation.y = this.yaw;
      const airborne = flying && this.pos.y - this.engine.groundAt(this.pos.x, this.pos.z, this.pos.y) > 1;
      this.phase += planar * 0.012;
      const animation = planar > 0.5 || airborne ? "move" : flying ? "sleep" : "idle";
      this.mountModel.animate(animation, t, this.phase * (flying ? 1 : 1.4), 0, dt);
      this.model.root.position.y += flying ? (airborne ? 2.75 + Math.sin(t * 2.2) * 0.3 : 0.65) : 0.95 + Math.abs(Math.sin(this.phase * 1.4)) * 0.1 * Math.min(1, planar / 6);
    }
    if (this.boat) {
      this.boat.position.copy(this.pos);
      this.boat.rotation.set(Math.sin(t * 1.6) * 0.03, this.yaw, Math.sin(t * 1.2) * 0.04);
      this.model.root.position.y += 0.1;
    }
  }

  updateCamera(camera: THREE.PerspectiveCamera, dt: number) {
    const petFlying = this.mount === "pet" && this.petFlight !== "ground";
    const dist = this.camDistance * (this.mount === "griffin" || petFlying ? 2 : this.mount === "none" ? 1 : 1.45);
    const focus = this.tmpA.copy(this.pos);
    focus.y += this.mount === "griffin" ? 3 : this.mount === "horse" || this.mount === "pet" ? 2.4 : this.state === "swim" ? 1.1 : 1.6;
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const dir = this.tmpB.set(Math.sin(this.camYaw) * cp, sp, Math.cos(this.camYaw) * cp);
    // pull the camera in when terrain or dungeon walls get in the way
    let free = dist;
    const probe = new THREE.Vector3();
    for (let d = 1; d <= dist; d += 0.5) {
      probe.copy(focus).addScaledVector(dir, d);
      const blocked = this.engine.dungeon ? this.engine.blockedAt(probe) : probe.y < this.engine.terrainOnly(probe.x, probe.z) + 0.35;
      if (blocked) { free = Math.max(1.4, d - 0.6); break; }
    }
    camera.position.copy(focus).addScaledVector(dir, free);
    if (!this.engine.dungeon) camera.position.y = Math.max(camera.position.y, this.engine.terrainOnly(camera.position.x, camera.position.z) + 0.4);
    if (this.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * this.shake;
      camera.position.y += (Math.random() - 0.5) * this.shake;
    }
    camera.lookAt(focus);
    const fov = this.scoped ? 24 : 60 + (this.state === "sprint" || (this.mount !== "none" && Math.hypot(this.vel.x, this.vel.z) > 14) ? 7 : 0) + (this.petBoosting ? 3 : 0);
    if (Math.abs(camera.fov - fov) > 0.1) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
      camera.updateProjectionMatrix();
    }
  }
}
