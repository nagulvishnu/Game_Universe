import * as THREE from "three";
import type { Engine } from "../engine";
import { computeDamage } from "../systems/rules";
import type { Monster } from "../systems/monsters";
import { grantZephyrXp, veilShield, ZEPHYR_SPECIALS, ZEPHYR_XP_SHARE, zephyrStats, zephyrXpToNext, type ZephyrSpecialId } from "../systems/zephyr";
import { buildCompanion, type ZephyrModel } from "./companion";

const FOLLOW_BACK = 2.6, FOLLOW_SIDE = 1.9, TELEPORT_DISTANCE = 45, HOVER = 0.72, SHIELD_TIME = 8, IMPACT = 0.32, SPECIAL_TIME = 0.9;
/** Zephyr fights on its own: a strike every few seconds at a foe within reach. */
const STRIKE_INTERVAL = 2.4, STRIKE_REACH = 9, STRIKE_MULT = 0.7;

interface Active { id: ZephyrSpecialId; t: number; fired: boolean }

/**
 * Zephyr, the companion. It joins you when the opening story ends and stays with you:
 * it follows on foot, through dungeons and over water, and it strikes the nearest hostile
 * foe on its own. It also owns its energy, shield, cooldowns and specials.
 */
export class Zephyr {
  readonly model: ZephyrModel;
  readonly pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  yaw = 0;
  private visibility = 0;
  private baseScale: number;
  energy = 0;
  shield = 0;
  private shieldT = 0;
  private cooldowns: Record<string, number> = {};
  private active: Active | null = null;
  private strikeT = 0;
  private clock = 0;
  private phase = 0;

  constructor(private engine: Engine) {
    this.model = buildCompanion();
    this.model.root.visible = false;
    this.baseScale = this.model.root.scale.x;
    this.energy = this.maxEnergy;
  }

  attach(scene: THREE.Scene) { scene.add(this.model.root); }

  /* ---------- state ---------- */

  get data() { return this.engine.data.companion; }
  get level() { return this.data.level; }
  /** True once Zephyr has joined the rider. It never leaves after that. */
  get present() { return this.data.present; }
  get stats() { return zephyrStats(this.level); }
  get maxEnergy() { return this.stats.energy; }
  get maxHealth() { return this.stats.health; }
  get xpNext() { return zephyrXpToNext(this.level); }
  get specialActive() { return this.active?.id ?? null; }
  get specialProgress() { return this.active ? Math.min(1, this.active.t / SPECIAL_TIME) : 0; }
  cooldown(id: ZephyrSpecialId) { return this.cooldowns[id] ?? 0; }

  /** Restores Zephyr at the start of play or after the menu, without a fade-in pop. */
  reset() {
    this.active = null;
    this.shield = 0;
    this.strikeT = 0;
    // a game whose opening story is done always has Zephyr with the rider (older saves too)
    if (this.engine.data.world.introSeen) this.data.present = true;
    this.visibility = this.present ? 1 : 0;
    this.energy = this.maxEnergy;
    this.model.root.visible = false;
  }

  /** Called when the opening story ends: Zephyr joins the rider and stays from then on. */
  join() {
    if (this.present) return;
    this.data.present = true;
    this.pos.copy(this.engine.player.pos);
    this.placeBehind();
    this.engine.fx.burst(this.pos.clone().setY(this.pos.y + 1), 0x8ff3ff, 40, 5, 0, 0.6);
    this.engine.audio.play("magic", 0.9, 0.5);
  }

  /** Absorbs damage with the Prism Veil. Returns what gets through. */
  absorb(amount: number) {
    if (this.shield <= 0) return amount;
    const used = Math.min(this.shield, amount);
    this.shield -= used;
    if (this.shield <= 0) this.engine.fx.number(this.pos.clone().setY(this.pos.y + 2.4), "Veil broken", "#7fe6ff", true);
    return amount - used;
  }

  /** Zephyr earns a share of every XP award. */
  gainXp(xp: number) {
    const levels = grantZephyrXp(this.data, Math.max(1, Math.round(xp * ZEPHYR_XP_SHARE)));
    if (!levels) return;
    this.energy = this.maxEnergy;
    this.engine.fx.burst(this.pos.clone().setY(this.pos.y + 1.5), 0x8ff3ff, 60, 5, -1, 1.1);
    this.engine.fx.shockwave(this.pos.clone(), 4, 0.7, 0x8ff3ff);
    this.engine.audio.play("level", 0.8);
    this.engine.toast(`Zephyr level ${this.level}!`, `Health ${this.maxHealth}, attack ${this.stats.attack}, energy ${this.maxEnergy}`, "level");
  }

  /* ---------- specials ---------- */

  /** Starts a special. Returns a reason when it cannot, or null when it began. */
  useSpecial(id: ZephyrSpecialId): string | null {
    const spec = ZEPHYR_SPECIALS.find((s) => s.id === id);
    if (!spec) return "Unknown special";
    if (!this.present) return "Zephyr has not joined you yet";
    if (this.level < spec.level) return `${spec.name} unlocks at Zephyr level ${spec.level}`;
    if (spec.requires === "flight" && !this.engine.player.hovering) return `${spec.name} needs flight: ride the hoverboard (V) and lift off (Space)`;
    if (this.cooldown(id) > 0 || this.active) return null;
    if (this.energy < spec.energy) return "Zephyr needs more breeze energy";
    this.energy -= spec.energy;
    this.cooldowns[id] = spec.cooldown;
    this.active = { id, t: 0, fired: false };
    this.engine.audio.play(id === "veil" ? "magic" : "swing", id === "gust" ? 0.7 : 1.2, 0.8);
    if (id === "veil") this.engine.fx.shockwave(this.pos.clone(), 3, 0.6, 0x9fefff);
    return null;
  }

  /** Specials aim where the rider is looking. */
  private specialFacing() {
    const player = this.engine.player;
    return { x: Math.sin(player.yaw), z: Math.cos(player.yaw), at: this.pos };
  }

  /** Damage from one of Zephyr's own hits. */
  private strike(m: Monster, mult: number, knock: number) {
    const engine = this.engine;
    const { amount, crit } = computeDamage(this.stats.attack, mult * (0.92 + Math.random() * 0.16), m.defense, 12, 150, Math.random());
    const dealt = m.damage(amount, this.pos, engine.context, mult * 10, knock);
    const label = dealt ? `${dealt}` : "guarded";
    engine.fx.number(m.pos.clone().setY(m.pos.y + m.model.height * 0.6), label, crit ? "#ffd23f" : "#dff9ff", crit);
    if (!m.alive) engine.onKill(m);
  }

  private resolveSpecial(id: ZephyrSpecialId) {
    const engine = this.engine;
    const { x: fx, z: fz, at } = this.specialFacing();
    const spec = ZEPHYR_SPECIALS.find((s) => s.id === id)!;
    const hit = (m: Monster, mult: number, knock: number) => this.strike(m, mult, knock);
    const live = () => engine.monsters.filter((m) => m.alive);
    if (id === "gale") {
      // a lunge: strike everything in a narrow lane ahead
      for (const m of live()) {
        const dx = m.pos.x - at.x, dz = m.pos.z - at.z;
        const forward = dx * fx + dz * fz;
        const side = Math.abs(-dx * fz + dz * fx);
        if (forward > -1 && forward < 9 && side < 2.2 + m.radius) hit(m, spec.mult, 5);
      }
      engine.fx.burst(at.clone().setY(at.y + 1), 0x9fefff, 26, 6, 0, 0.4);
    } else if (id === "talon") {
      // a dive onto the ground ahead of Zephyr
      const target = at.clone().addScaledVector(new THREE.Vector3(fx, 0, fz), 7);
      target.y = engine.groundAt(target.x, target.z, at.y + 2);
      engine.fx.telegraph(target, 4, 0.35, 0x8ff3ff, () => {
        engine.fx.shockwave(target.clone(), 4.5, 0.5, 0x8ff3ff);
        engine.fx.burst(target.clone().setY(target.y + 0.5), 0xe4fbff, 40, 9, 8, 0.6);
        engine.audio.play("hit", 0.8, 0.6);
        for (const m of live()) if (Math.hypot(m.pos.x - target.x, m.pos.z - target.z) < 4 + m.radius) hit(m, spec.mult, 9);
      });
    } else if (id === "gust") {
      engine.fx.shockwave(this.pos.clone(), 7, 0.6, 0x8ff3ff);
      engine.audio.play("swing", 0.6, 1);
      for (const m of live()) if (Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) < 7 + m.radius) hit(m, spec.mult, 10);
    }
  }

  /** The foe Zephyr strikes: the rider's current target first, then the nearest hostile in reach. */
  private pickTarget(): Monster | null {
    const near = (m: Monster) => m.alive && m.species.temperament !== "passive" && Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z) <= STRIKE_REACH + m.radius;
    const chosen = this.engine.player.target;
    if (chosen && near(chosen)) return chosen;
    let best: Monster | null = null;
    let bestDistance = Infinity;
    for (const m of this.engine.monsters) {
      if (!near(m)) continue;
      const d = Math.hypot(m.pos.x - this.pos.x, m.pos.z - this.pos.z);
      if (d < bestDistance) { best = m; bestDistance = d; }
    }
    return best;
  }

  private autoStrike(dt: number) {
    this.strikeT -= dt;
    if (this.strikeT > 0) return;
    const target = this.pickTarget();
    if (!target) return;
    this.strikeT = STRIKE_INTERVAL;
    this.engine.fx.burst(target.pos.clone().setY(target.pos.y + 1), 0x8ff3ff, 8, 2.5, 0, 0.3);
    this.engine.audio.play("swing", 0.45, 1.3);
    this.strike(target, STRIKE_MULT, 3);
  }

  /* ---------- simulation ---------- */

  update(dt: number) {
    this.clock += dt;
    const engine = this.engine;
    const level = this.level;
    const hidden = engine.isMenu;
    this.energy = Math.min(this.maxEnergy, this.energy + 8 * dt);
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shield = 0; }

    // fade in when Zephyr joins, and hide only on the menu
    const target = this.present && !hidden ? 1 : 0;
    this.visibility += (target - this.visibility) * Math.min(1, dt * 6);
    this.model.root.visible = this.visibility > 0.02;
    this.model.root.scale.setScalar(this.baseScale * Math.max(0.001, this.visibility));
    if (!this.model.root.visible) return;

    this.updateFollower(dt);
    this.autoStrike(dt);

    // special timing: effects land on impact, the pose plays out over SPECIAL_TIME
    if (this.active) {
      this.active.t += dt;
      if (!this.active.fired && this.active.t >= IMPACT) {
        this.active.fired = true;
        if (this.active.id !== "veil") this.resolveSpecial(this.active.id);
      }
      if (this.active.t >= SPECIAL_TIME) {
        if (this.active.id === "veil") this.engine.fx.burst(this.pos.clone().setY(this.pos.y + 1.6), 0x9fefff, 26, 3, 0, 0.5);
        this.active = null;
      }
    }
    if (this.active?.id === "veil" && this.active.t >= 0.01 && !this.active.fired) {
      this.active.fired = true;
      this.shield = veilShield(level);
      this.shieldT = SHIELD_TIME;
    }
    const special = this.active?.id ?? null;
    const specialT = this.specialProgress;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.phase += speed * dt * 1.1;
    this.model.pose({
      flying: this.engine.player.hovering, moving: speed > 0.5, boost: speed > 13, special, specialT, speed,
    }, this.clock, this.phase, dt);
  }

  private updateFollower(dt: number) {
    const engine = this.engine;
    const player = engine.player;
    const py = player.yaw;
    // the spot behind and to the right of the rider, with a gentle sway while idle
    const fwdX = Math.sin(py), fwdZ = Math.cos(py);
    const rightX = Math.cos(py), rightZ = -Math.sin(py);
    const side = FOLLOW_SIDE + Math.sin(this.clock * 0.5) * 0.45;
    const tx = player.pos.x - fwdX * FOLLOW_BACK + rightX * side;
    const tz = player.pos.z - fwdZ * FOLLOW_BACK + rightZ * side;

    if (Math.hypot(this.pos.x - tx, this.pos.z - tz) > TELEPORT_DISTANCE) {
      this.pos.set(tx, player.pos.y, tz);
      this.vel.set(0, 0, 0);
      engine.fx.burst(this.pos.clone().setY(this.pos.y + 1), 0x8ff3ff, 20, 3, 0, 0.5);
    }

    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const maxSpeed = Math.max(9.5, Math.hypot(player.vel.x, player.vel.z) * 1.1 + 2.5);
    const want = Math.min(maxSpeed, dist * 2.8);
    const wantX = dist > 0.05 ? (dx / dist) * want : 0, wantZ = dist > 0.05 ? (dz / dist) * want : 0;
    const accel = 1 - Math.exp(-dt * 5);
    this.vel.x += (wantX - this.vel.x) * accel;
    this.vel.z += (wantZ - this.vel.z) * accel;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // hover over the ground and over water, never sink; keep up when the rider lifts off
    const ground = engine.groundAt(this.pos.x, this.pos.z, this.pos.y + 2);
    let floor = Math.max(ground, engine.depthAt(this.pos.x, this.pos.z) > 0.5 ? 0 : ground);
    if (player.hovering) floor = Math.max(floor, player.pos.y - 1.2);
    this.pos.y += (floor - this.pos.y) * Math.min(1, dt * 8);

    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed > 0.6) {
      const want = Math.atan2(this.vel.x, this.vel.z);
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 7);
    } else {
      this.yaw += Math.atan2(Math.sin(py - this.yaw), Math.cos(py - this.yaw)) * Math.min(1, dt * 3);
    }
    const root = this.model.root;
    root.position.copy(this.pos);
    root.position.y += HOVER;
    root.rotation.y = this.yaw;
  }

  private placeBehind() {
    const player = this.engine.player;
    this.pos.x = player.pos.x - Math.sin(player.yaw) * FOLLOW_BACK;
    this.pos.z = player.pos.z - Math.cos(player.yaw) * FOLLOW_BACK;
    this.pos.y = this.engine.groundAt(this.pos.x, this.pos.z, player.pos.y + 2);
    this.yaw = player.yaw;
  }
}
