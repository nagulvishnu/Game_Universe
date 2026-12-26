import * as THREE from "three";
import { addItem, grantXp } from "../core/progression";
import { SPAWN_ZONES, type DistrictId, type SpawnZone } from "../data/world";
import { applyPose, createEnemyModel, STATIC_POSES, type EnemyModel } from "./models";
import { angleDiff, moveBody, turnToward } from "./physics";
import { districtAt, groundHeight } from "./world";
import type { Game } from "./game";
import type { HitOpts } from "./combat";

export class Actor {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  hp = 100;
  maxHp = 100;
  poise = 40;
  maxPoise = 40;
  radius = 0.6;
  height = 1.8;
  alive = true;
  isBoss = false;
  name = "";
  staggerT = 0;
  stunT = 0;
  freezeT = 0;
  flash = 0;
  grounded = true;
  model!: EnemyModel;
  private flashOrig = new Map<THREE.Mesh, THREE.Material>();
  private flashing = false;

  constructor(protected g: Game) {}

  aimPoint() {
    return this.pos.clone().add(new THREE.Vector3(0, Math.min(this.height * 0.65, 6.5), 0));
  }

  damage(amount: number, o: HitOpts & { execute?: boolean }): number {
    if (!this.alive) return -1;
    this.hp -= amount;
    this.flash = 0.09;
    this.poise -= o.stagger;
    if (this.poise <= 0 && this.staggerT <= 0) {
      this.staggerT = this.isBoss ? 4 : 2.2;
      this.poise = this.maxPoise;
      this.onStagger();
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
    return amount;
  }

  protected onStagger() {
    this.g.fx.text(this.aimPoint().add(new THREE.Vector3(0, 1, 0)), "STAGGER", "#ffd166", 1);
    this.g.fx.ring(this.aimPoint(), "#ffd166", 0.4, 2 + this.radius, 0.3, true);
  }
  parried() {
    this.poise = 0;
    this.damage(1, { stagger: 1 });
  }
  stun(t: number) {
    this.stunT = Math.max(this.stunT, t);
  }
  freeze(t: number) {
    this.freezeT = Math.max(this.freezeT, t);
  }
  executable() {
    return this.alive && this.staggerT > 0 && (!this.isBoss || this.hp / this.maxHp < 0.9);
  }
  die() {
    this.alive = false;
  }

  updateFlash(dt: number) {
    this.flash -= dt;
    const want = this.flash > 0;
    if (want === this.flashing) return;
    this.flashing = want;
    for (const m of this.model.flashMeshes) {
      if (want) {
        this.flashOrig.set(m, m.material as THREE.Material);
        m.material = whiteFlash;
      } else m.material = this.flashOrig.get(m) ?? m.material;
    }
  }
}
const whiteFlash = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.4, 2.8), toneMapped: false });

export interface EnemyDef {
  name: string;
  hp: number;
  poise: number;
  speed: number;
  dmg: number;
  xp: number;
  credits: number;
  radius: number;
  height: number;
  drops: [string, number][];
  sight: number;
  desc: string;
}

export const ENEMIES: Record<string, EnemyDef> = {
  drone: { name: "Security Drone", hp: 55, poise: 25, speed: 7, dmg: 11, xp: 22, credits: 18, radius: 0.6, height: 2, sight: 26, drops: [["scrap", 0.7], ["circuit", 0.25]], desc: "Scouts from above and fires ether pellets. Fragile. Gravity skills drag it down." },
  soldier: { name: "Cyber Soldier", hp: 120, poise: 45, speed: 5.4, dmg: 17, xp: 36, credits: 30, radius: 0.55, height: 1.9, sight: 20, drops: [["scrap", 0.8], ["circuit", 0.35], ["medgel", 0.12]], desc: "Blade trooper that guards frontal light attacks. Heavy attacks and flanking break the guard." },
  enforcer: { name: "Heavy Enforcer", hp: 340, poise: 130, speed: 3.4, dmg: 34, xp: 90, credits: 80, radius: 1, height: 2.8, sight: 18, drops: [["servo", 0.7], ["scrap", 1], ["crystal", 0.25]], desc: "Armoured. Takes half damage until its guard is broken. Its slam cannot be parried." },
  assassin: { name: "Assassin Unit", hp: 95, poise: 35, speed: 8.6, dmg: 19, xp: 55, credits: 45, radius: 0.5, height: 1.8, sight: 24, drops: [["circuit", 0.6], ["crystal", 0.2], ["cell", 0.12]], desc: "Teleports behind its prey and sidesteps attacks. Listen for the shimmer." },
  mutant: { name: "Experimental Mutant", hp: 180, poise: 60, speed: 6.2, dmg: 23, xp: 62, credits: 25, radius: 0.75, height: 2, sight: 18, drops: [["crystal", 0.45], ["circuit", 0.3], ["medgel", 0.2]], desc: "Lurches unpredictably, leaps, and leaves toxic bursts." },
  hunter: { name: "Elite Hunter", hp: 300, poise: 80, speed: 7.4, dmg: 24, xp: 140, credits: 140, radius: 0.6, height: 2, sight: 36, drops: [["crystal", 1], ["servo", 0.5], ["stim", 0.25]], desc: "Tracks you across rooftops. Alternates rifle volleys, dashes and blade work." },
};

const DISTRICT_SCALE: Record<DistrictId, number> = { neon: 1, industrial: 1.45, undercity: 1.85, skyline: 2.3, research: 2.9, core: 3.5 };

type AIState = "patrol" | "investigate" | "combat" | "windup" | "strike" | "recover" | "dead";
type AttackKind = "melee" | "shot" | "slam" | "leap" | "blink" | "burst" | "dash";

export class Enemy extends Actor {
  def: EnemyDef;
  state: AIState = "patrol";
  private t = 0;
  private cd = 1 + Math.random();
  private attack: AttackKind = "melee";
  private home = new THREE.Vector3();
  private wander = new THREE.Vector3();
  private lastSeen = new THREE.Vector3();
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private deadT = 0;
  private didHit = false;
  private evadeCd = 0;
  private tele: { t: number; dur: number } | null = null;
  private airVy = 0;
  private scale: number;

  constructor(g: Game, public type: string, pos: THREE.Vector3, public district: DistrictId, public zone: string, arena = false) {
    super(g);
    this.def = ENEMIES[type];
    this.scale = DISTRICT_SCALE[district];
    this.maxHp = this.hp = Math.round(this.def.hp * this.scale);
    this.maxPoise = this.poise = this.def.poise * (0.7 + this.scale * 0.3);
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.name = this.def.name;
    this.pos.copy(pos);
    this.home.copy(pos);
    this.wander.copy(pos);
    this.model = createEnemyModel(type);
    this.model.root.position.copy(pos);
    this.yaw = Math.random() * 6.28;
    g.scene.add(this.model.root);
    if (arena) {
      this.state = "combat";
      g.fx.beam(pos.clone(), pos.clone().add(new THREE.Vector3(0, 14, 0)), "#ff3864", 0.6, 0.5);
    }
  }

  alert() {
    if (this.state === "patrol" || this.state === "investigate") {
      this.state = "combat";
      this.g.audio.sfx("alert", 0.6);
      this.g.fx.text(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.6, 0)), "!", "#ff5470", 1.4);
    }
  }

  override damage(amount: number, o: HitOpts & { execute?: boolean }): number {
    const g = this.g;
    if (!this.alive) return -1;
    const p = g.player;
    if (!o.execute && this.staggerT <= 0 && this.freezeT <= 0) {
      const facing = Math.abs(angleDiff(Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z), this.yaw)) < 1.1;
      // soldiers and hunters guard light frontal blows
      if ((this.type === "soldier" || this.type === "hunter") && o.melee && facing && this.state === "combat" && o.stagger < 25 && g.combat.counter <= 0 && Math.random() < 0.35) {
        this.alert();
        this.cd = Math.min(this.cd, 0.35);
        if (this.model.humanoid) applyPose(this.model.humanoid, STATIC_POSES.guard, 1, 30);
        return 0;
      }
      // assassins sidestep
      if (this.type === "assassin" && this.evadeCd <= 0 && this.state === "combat" && Math.random() < 0.45) {
        this.evadeCd = 2.5;
        const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(this.strafe * 3.5);
        g.fx.afterimage(this.model.root, "#c77dff");
        this.pos.add(side);
        g.fx.text(this.aimPoint(), "EVADE", "#c77dff", 0.8);
        return -1;
      }
      if (this.type === "enforcer") amount *= 0.5;
    }
    this.alert();
    const dealt = super.damage(amount, o);
    if (dealt > 0 && this.alive) {
      if (o.knock && this.type !== "enforcer" && o.from) {
        const d = this.pos.clone().sub(o.from).setY(0).normalize();
        this.vel.x = d.x * o.knock * (o.knock < 0 ? 0.6 : 1);
        this.vel.z = d.z * o.knock * (o.knock < 0 ? 0.6 : 1);
      }
      if (o.launch && this.type !== "enforcer") {
        this.airVy = 11;
        this.grounded = false;
        this.pos.y += 0.1;
        this.stun(1.3);
      } else if (!this.grounded && o.melee) {
        this.airVy = 3;
        this.stun(0.6);
      }
      if (this.type !== "enforcer" && (this.state === "recover" || o.stagger >= 20)) this.stun(0.3);
      if (this.stunT > 0 || this.staggerT > 0) this.interrupt();
    }
    return dealt;
  }

  private interrupt() {
    if (this.state === "windup" || this.state === "strike") {
      this.state = "combat";
      this.cd = 0.8;
      if (this.tele) this.g.fx.remove(this.tele);
    }
  }
  protected override onStagger() {
    super.onStagger();
    this.interrupt();
  }

  override die() {
    if (!this.alive) return;
    this.alive = false;
    this.state = "dead";
    if (this.tele) this.g.fx.remove(this.tele);
    const g = this.g;
    g.audio.sfx("enemydie");
    g.fx.burst(this.aimPoint(), "#ffb347", 36, 9, 0.6, 0.15);
    g.fx.burst(this.aimPoint(), "#4ff2ff", 20, 6, 0.8, 0.1);
    const xp = Math.round(this.def.xp * this.scale);
    const credits = Math.round(this.def.credits * (0.7 + this.scale * 0.3));
    g.data.currency.credits += credits;
    for (const [item, chance] of this.def.drops) if (Math.random() < chance) addItem(g.data, item, 1);
    if (this.type === "hunter") g.data.currency.shards += 2;
    else if (this.scale > 1.5 && Math.random() < 0.18) g.data.currency.shards += 1;
    g.fx.text(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.4, 0)), `+${xp} XP`, "#5cf2a2", 0.75);
    g.onLevels(grantXp(g.data, xp));
    g.signal({ type: "kill", enemy: this.type, district: this.district });
    g.enemies.onKill(this);
  }

  private begin(kind: AttackKind, windup: number) {
    const g = this.g;
    this.attack = kind;
    this.state = "windup";
    this.t = windup;
    this.didHit = false;
    if (kind === "slam") this.tele = g.fx.telegraphCircle(this.pos.x, this.pos.y, this.pos.z, 5, windup);
    else if (kind === "leap") {
      this.lastSeen.copy(g.player.pos);
      this.tele = g.fx.telegraphCircle(this.lastSeen.x, this.lastSeen.y, this.lastSeen.z, 2.8, windup + 0.45);
    } else if (kind === "dash") this.tele = g.fx.telegraphLine(this.pos.x, this.pos.y, this.pos.z, this.yaw, 11, 1.6, windup);
    else if (kind === "shot" || kind === "burst") {
      g.fx.burst(this.aimPoint(), "#ff5470", 10, 2, windup, 0.14, 0);
    } else g.fx.text(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.5, 0)), "⚠", "#ff5470", 0.9);
    g.audio.sfx("telegraph", 0.6);
  }

  private shoot(spread: number) {
    const g = this.g;
    const from = this.aimPoint().add(new THREE.Vector3(Math.sin(this.yaw) * 0.6, 0, Math.cos(this.yaw) * 0.6));
    const to = g.player.center.addScaledVector(g.player.vel, 0.12);
    const dir = to.sub(from).normalize();
    dir.x += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    g.combat.spawnProjectile(from, dir.multiplyScalar(24), { dmg: this.def.dmg * (0.7 + this.scale * 0.3), friendly: false, color: this.type === "hunter" ? "#4ff2c8" : "#ff5a3c", owner: this, radius: 0.22 });
    g.audio.sfx("enemyshot");
  }

  private hitPlayer(range: number, arc: number, mult = 1, unblockable = false, center: THREE.Vector3 = this.pos) {
    const g = this.g;
    const p = g.player;
    const dx = p.pos.x - center.x;
    const dz = p.pos.z - center.z;
    if (Math.hypot(dx, dz) > range || Math.abs(p.pos.y - center.y) > 2.4) return;
    if (arc < 6 && Math.abs(angleDiff(Math.atan2(dx, dz), this.yaw)) > arc / 2) return;
    g.combat.damagePlayer(this.def.dmg * (0.7 + this.scale * 0.3) * mult, this, { unblockable, heavy: mult > 1.2 });
  }

  update(rawDt: number, scale: number) {
    const g = this.g;
    const p = g.player;
    this.updateFlash(rawDt);
    if (!this.alive) {
      this.deadT += rawDt;
      if (this.model.humanoid) applyPose(this.model.humanoid, STATIC_POSES.dead, rawDt, 9);
      else {
        this.model.root.rotation.z += rawDt * 5;
        this.pos.y = Math.max(groundHeight(this.pos.x, this.pos.z) - 1.2, this.pos.y - rawDt * 5);
        this.model.root.position.copy(this.pos);
      }
      if (this.deadT > 1.4) this.model.root.scale.multiplyScalar(1 - rawDt * 4);
      return;
    }
    const frozen = this.freezeT > 0;
    this.freezeT -= rawDt;
    const dt = frozen ? 0 : rawDt * scale;
    this.stunT -= dt;
    this.staggerT -= dt;
    this.cd -= dt;
    this.evadeCd -= dt;
    this.poise = Math.min(this.maxPoise, this.poise + dt * 6);

    const toP = p.pos.clone().sub(this.pos);
    const dist = Math.hypot(toP.x, toP.z);
    const angP = Math.atan2(toP.x, toP.z);
    const flying = this.type === "drone";
    let speed = 0;
    let mvx = 0;
    let mvz = 0;
    const go = (ang: number, s: number) => {
      mvx = Math.sin(ang) * s;
      mvz = Math.cos(ang) * s;
      speed = s;
    };
    const disabled = this.stunT > 0 || this.staggerT > 0;

    if (!disabled && p.state !== "dead") {
      switch (this.state) {
        case "patrol": {
          this.t -= dt;
          if (this.t <= 0) {
            this.t = 3 + Math.random() * 4;
            this.wander.set(this.home.x + (Math.random() - 0.5) * 12, this.home.y, this.home.z + (Math.random() - 0.5) * 12);
          }
          const w = this.wander.clone().sub(this.pos);
          if (Math.hypot(w.x, w.z) > 1) {
            this.yaw = turnToward(this.yaw, Math.atan2(w.x, w.z), 5, dt);
            go(this.yaw, this.def.speed * 0.3);
          }
          const sees = dist < this.def.sight && Math.abs(toP.y) < 8 && (dist < 6 || Math.abs(angleDiff(angP, this.yaw)) < 1.3);
          if (sees) {
            const eye = this.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
            const d = p.center.sub(eye);
            const len = d.length();
            if (g.world.colliders.raycast(eye, d.normalize(), len) >= len - 0.6) this.alert();
          } else if (g.noise > 0 && dist < g.noise) {
            this.state = "investigate";
            this.lastSeen.copy(p.pos);
            this.t = 6;
            g.fx.text(this.pos.clone().add(new THREE.Vector3(0, this.height + 0.6, 0)), "?", "#ffd166", 1.2);
          }
          break;
        }
        case "investigate": {
          this.t -= dt;
          const w = this.lastSeen.clone().sub(this.pos);
          if (Math.hypot(w.x, w.z) > 2) {
            this.yaw = turnToward(this.yaw, Math.atan2(w.x, w.z), 6, dt);
            go(this.yaw, this.def.speed * 0.55);
          } else this.yaw += dt * 2;
          if (dist < this.def.sight * 0.7 && Math.abs(angleDiff(angP, this.yaw)) < 1.3) this.alert();
          if (this.t <= 0) this.state = "patrol";
          break;
        }
        case "combat": {
          this.yaw = turnToward(this.yaw, angP, 8, dt);
          if (dist > this.def.sight * 1.8 && this.type !== "hunter") {
            this.state = "investigate";
            this.lastSeen.copy(p.pos);
            this.t = 4;
            break;
          }
          const token = g.enemies.attackers() < 2;
          switch (this.type) {
            case "drone":
              if (dist > 13) go(angP, this.def.speed);
              else if (dist < 7) go(angP + Math.PI, this.def.speed * 0.8);
              else go(angP + (Math.PI / 2) * this.strafe, this.def.speed * 0.5);
              if (this.cd <= 0 && dist < 22) this.begin("shot", 0.6);
              break;
            case "soldier":
              if (dist > 2.6) go(angP + (dist < 6 && !token ? (Math.PI / 2) * this.strafe : 0), this.def.speed * (dist < 6 ? 0.6 : 1));
              if (this.cd <= 0 && dist < 3.2 && token) this.begin("melee", 0.55);
              break;
            case "enforcer":
              if (dist > 3.6) go(angP, this.def.speed);
              if (this.cd <= 0 && dist < 5) this.begin(Math.random() < 0.55 ? "slam" : "melee", 1);
              else if (this.cd <= 0 && dist < 14 && dist > 8) this.begin("dash", 0.9);
              break;
            case "assassin":
              if (this.cd <= 0 && dist > 4 && dist < 22 && token) this.begin("blink", 0.45);
              else if (this.cd <= 0 && dist <= 3.2 && token) this.begin("melee", 0.34);
              else if (dist < 6) go(angP + (Math.PI * 0.65) * this.strafe, this.def.speed);
              else go(angP + 0.7 * this.strafe, this.def.speed);
              break;
            case "mutant": {
              const jitter = Math.sin(g.time * 5 + this.home.x) * 0.9;
              if (dist > 2.6) go(angP + jitter, this.def.speed * (0.6 + Math.abs(Math.sin(g.time * 3))));
              if (this.cd <= 0 && dist < 3.3) this.begin(Math.random() < 0.3 ? "burst" : "melee", 0.55);
              else if (this.cd <= 0 && dist < 12 && dist > 5) this.begin("leap", 0.55);
              break;
            }
            case "hunter":
              if (dist > 15) go(angP, this.def.speed);
              else if (dist < 4.5) go(angP + Math.PI * 0.8 * this.strafe, this.def.speed * 0.6);
              else go(angP + (Math.PI / 2) * this.strafe, this.def.speed * 0.7);
              if (this.cd <= 0) {
                if (dist < 4) this.begin("melee", 0.45);
                else if (Math.random() < 0.45) this.begin("dash", 0.6);
                else this.begin("burst", 0.7);
              }
              break;
          }
          if (Math.random() < dt * 0.3) this.strafe *= -1;
          break;
        }
        case "windup": {
          this.t -= dt;
          if (this.attack !== "dash" && this.attack !== "slam") this.yaw = turnToward(this.yaw, angP, 6, dt);
          if (this.t <= 0) {
            this.state = "strike";
            this.t = this.attack === "leap" ? 0.45 : this.attack === "dash" ? 0.4 : this.attack === "burst" ? 0.55 : 0.2;
            if (this.attack === "blink") {
              g.fx.afterimage(this.model.root, "#c77dff");
              const back = p.forward.multiplyScalar(-1.9);
              this.pos.set(p.pos.x + back.x, p.pos.y, p.pos.z + back.z);
              this.yaw = p.yaw;
              g.fx.burst(this.aimPoint(), "#c77dff", 20, 5, 0.3);
              g.audio.sfx("qdash", 0.5);
              this.attack = "melee";
              this.state = "windup";
              this.t = 0.34;
            } else if (this.attack === "leap") this.airVy = 9;
          }
          break;
        }
        case "strike": {
          this.t -= dt;
          if (this.attack === "dash") {
            go(this.yaw, 28);
            if (!this.didHit && dist < 2) {
              this.didHit = true;
              this.hitPlayer(2.4, 6.3, 1.2);
            }
          } else if (this.attack === "leap") {
            const w = this.lastSeen.clone().sub(this.pos);
            const d = Math.hypot(w.x, w.z);
            go(Math.atan2(w.x, w.z), Math.min(26, d / Math.max(0.05, this.t)));
          } else if (this.attack === "burst" && this.type === "hunter") {
            if (Math.floor((this.t + dt) / 0.18) !== Math.floor(this.t / 0.18)) this.shoot(0.06);
          } else if (!this.didHit) {
            this.didHit = true;
            if (this.attack === "melee") {
              go(this.yaw, 6);
              this.hitPlayer(this.type === "enforcer" ? 4.2 : 3.1, 2.2);
              g.audio.sfx("swing_katana", 0.5);
            } else if (this.attack === "shot") this.shoot(0.04);
            else if (this.attack === "slam") {
              g.fx.ring(this.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), "#ff7a2a", 0.5, 5, 0.35);
              g.fx.burst(this.pos, "#ffb347", 30, 9, 0.5, 0.18);
              g.fx.addShake(0.3);
              g.audio.sfx("explosion", 0.7);
              this.hitPlayer(5, 6.3, 1.5, true);
            } else if (this.attack === "burst") {
              g.fx.ring(this.aimPoint(), "#8dff6a", 0.5, 4, 0.4);
              g.fx.burst(this.aimPoint(), "#8dff6a", 50, 8, 0.7, 0.2);
              this.hitPlayer(4, 6.3, 1.1);
            }
          }
          if (this.t <= 0) {
            if (this.attack === "leap") {
              g.fx.ring(this.pos.clone(), "#8dff6a", 0.4, 3, 0.3);
              this.hitPlayer(2.8, 6.3, 1.3);
            }
            this.state = "recover";
            this.t = this.type === "enforcer" ? 1.1 : 0.55;
          }
          break;
        }
        case "recover":
          this.t -= dt;
          if (this.t <= 0) {
            this.state = "combat";
            const base = this.type === "assassin" ? 1.4 : this.type === "enforcer" ? 1.6 : this.type === "drone" ? 1.8 : 1.3;
            this.cd = base + Math.random() * 1.2;
            if (this.type === "soldier" && Math.random() < 0.45) this.cd = 0.15;
          }
          break;
      }
    } else if (disabled) {
      mvx = this.vel.x * 0.92;
      mvz = this.vel.z * 0.92;
    }

    // separation
    for (const o of g.enemies.list) {
      if (o === this || !o.alive) continue;
      const dx = this.pos.x - o.pos.x;
      const dz = this.pos.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      const min = this.radius + o.radius;
      if (d < min && d > 0.01) {
        mvx += (dx / d) * 3;
        mvz += (dz / d) * 3;
      }
    }
    this.vel.x = mvx;
    this.vel.z = mvz;

    const ground = groundHeight(this.pos.x, this.pos.z);
    if (flying) {
      const targetY = (this.state === "patrol" ? this.home.y : Math.max(ground, p.pos.y)) + (this.staggerT > 0 ? -1.2 : 0);
      this.pos.y += (targetY - this.pos.y) * Math.min(1, dt * 1.6);
      this.vel.y = 0;
      const y = this.pos.y;
      moveBody(g.world.colliders, this.pos, this.vel, dt, this.radius, 1, false);
      this.pos.y = Math.max(y, groundHeight(this.pos.x, this.pos.z));
    } else {
      this.airVy -= 30 * dt;
      this.vel.y = this.airVy;
      const r = moveBody(g.world.colliders, this.pos, this.vel, dt, Math.min(this.radius, 0.7), this.height, this.grounded && this.airVy <= 0);
      this.grounded = r.grounded;
      if (r.grounded) this.airVy = 0;
      if (r.wall && this.state === "combat") this.strafe *= -1;
    }
    if (dist < this.radius + 0.6 && Math.abs(toP.y) < 1.5 && this.state !== "strike") {
      this.pos.x -= (toP.x / (dist || 1)) * (this.radius + 0.6 - dist);
      this.pos.z -= (toP.z / (dist || 1)) * (this.radius + 0.6 - dist);
    }

    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    this.model.animate(g.time, dt || 0.0001, {
      speed: disabled ? 0 : speed,
      windup: this.state === "windup" ? 1 : 0,
      strike: this.state === "strike" ? 1 : 0,
      hurt: this.staggerT > 0 || this.stunT > 0,
    });
  }

  get removable() {
    return !this.alive && this.deadT > 2;
  }
  dispose() {
    this.g.scene.remove(this.model.root);
  }
}

export class Enemies {
  list: Enemy[] = [];
  private cleared = new Map<string, number>();
  private timer = 0;

  constructor(private g: Game) {}

  attackers() {
    return this.list.reduce((n, e) => n + (e.alive && (e.state === "windup" || e.state === "strike") ? 1 : 0), 0);
  }

  spawn(type: string, pos: THREE.Vector3, zone: string, arena = false, district?: DistrictId) {
    const e = new Enemy(this.g, type, pos, district ?? (pos.y < -4 ? "undercity" : districtAt(pos.x, pos.z).id), zone, arena);
    this.list.push(e);
    return e;
  }

  private spawnZone(z: SpawnZone) {
    z.types.forEach((t, i) => {
      const a = (i / z.types.length) * Math.PI * 2;
      const x = z.pos[0] + Math.cos(a) * z.radius * 0.35;
      const zz = z.pos[2] + Math.sin(a) * z.radius * 0.35;
      this.spawn(t, new THREE.Vector3(x, groundHeight(x, zz), zz), z.id, false, z.district);
    });
  }

  onKill(e: Enemy) {
    if (e.zone && !this.list.some((o) => o.zone === e.zone && o.alive)) this.cleared.set(e.zone, this.g.time);
  }

  count(zone: string) {
    return this.list.filter((e) => e.zone === zone && e.alive).length;
  }

  update(dt: number) {
    const g = this.g;
    const p = g.player.pos;
    this.timer -= dt;
    if (this.timer <= 0 && !g.bosses.active && !g.interactions.arenaActive) {
      this.timer = 0.6;
      for (const z of SPAWN_ZONES) {
        const d = Math.hypot(p.x - z.pos[0], p.z - z.pos[2]);
        const level = Math.abs(p.y - z.pos[1]) < 14 || z.pos[1] === 0;
        const exists = this.list.some((e) => e.zone === z.id);
        // the core guard only returns once the gate is open
        if (z.district === "core" && !g.coreOpen()) continue;
        if (!exists && d < 95 && d > 26 && level) {
          const last = this.cleared.get(z.id);
          if (last === undefined || g.time - last > 100) {
            if (this.list.filter((e) => e.alive).length + z.types.length <= 16) this.spawnZone(z);
          }
        }
        if (z.id === "n0" && !exists && g.data.quests.m1?.stage === 0 && !this.cleared.has("n0") && d < 60) this.spawnZone(z);
      }
    }
    const slow = g.abilities.timeSlow > 0;
    for (const e of this.list) {
      const near = e.pos.distanceToSquared(p) < 24 * 24;
      e.update(dt, slow && near ? 0.2 : 1);
    }
    this.list = this.list.filter((e) => {
      const far = Math.hypot(e.pos.x - p.x, e.pos.z - p.z) > 140 && e.zone !== "arena";
      if (e.removable || far) {
        e.dispose();
        return false;
      }
      return true;
    });
  }

  clear() {
    this.list.forEach((e) => e.dispose());
    this.list = [];
    this.cleared.clear();
  }
}
