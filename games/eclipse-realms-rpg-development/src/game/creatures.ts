import * as THREE from "three";
import { CREATURES, type CreatureDef } from "./data/creatures";
import { POIS, REGIONS } from "./data/world";
import { makeCreature, type AnimState, type Rig } from "./models/creature";
import { newStatus, tickStatus, type Hit, type Target } from "./entity";
import { height, regionAt, waterLevel, lavaLevel, isInstance } from "./world/terrain";
import { audio } from "./audio";
import { game } from "./state";
import type { Engine } from "./engine";

type State = "idle" | "roam" | "sleep" | "feed" | "hunt" | "chase" | "windup" | "strike" | "recover" | "flee" | "return" | "search" | "stagger" | "dead";

const AQUATIC = new Set(["fish", "serpent", "crab"]);

export class Creature implements Target {
  pos = new THREE.Vector3();
  home = new THREE.Vector3();
  goal = new THREE.Vector3();
  rig: Rig;
  group = new THREE.Group();
  hp: number;
  maxHp: number;
  atk: number;
  radius: number;
  height: number;
  alive = true;
  targetable = true;
  status = newStatus();
  state: State = "idle";
  private timer = Math.random() * 2;
  private cooldown = 0;
  private yaw = Math.random() * 6.28;
  private speed = 0;
  private poise = 0;
  private acc = 0;
  private clock = Math.random() * 10;
  private prey: Creature | null = null;
  private knock = new THREE.Vector3();
  aggroed = false;
  dead = 0;
  temporary = false; // summoned or mode spawn: never despawns by distance, leashes nothing
  private hpBar: THREE.Sprite | null = null;
  private barBg: THREE.Sprite | null = null;

  constructor(public def: CreatureDef, x: number, z: number, levelScale = 1) {
    this.rig = makeCreature(def);
    this.group.add(this.rig.group);
    this.maxHp = this.hp = def.hp * levelScale;
    this.atk = def.atk * levelScale;
    this.radius = this.rig.radius;
    this.height = this.rig.height;
    this.pos.set(x, height(x, z), z);
    this.home.copy(this.pos);
    this.goal.copy(this.pos);
    this.group.position.copy(this.pos);
    if (def.temper === "elite" || def.temper === "legendary" || def.hp > 150) {
      this.barBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x14101c, depthTest: false, transparent: true, opacity: 0.8 }));
      this.hpBar = new THREE.Sprite(new THREE.SpriteMaterial({ color: def.temper === "legendary" ? 0xffaa22 : 0xff4458, depthTest: false, transparent: true }));
      this.barBg.position.y = this.hpBar.position.y = this.height + 0.45;
      this.barBg.scale.set(1.5, 0.14, 1);
      this.hpBar.center.set(0, 0.5);
      this.barBg.renderOrder = 8;
      this.hpBar.renderOrder = 9;
      this.group.add(this.barBg, this.hpBar);
      this.barBg.visible = this.hpBar.visible = false;
    }
  }

  get weak() {
    return this.def.weak;
  }
  get resist() {
    return this.def.resist;
  }

  takeHit(hit: Hit): number {
    if (!this.alive) return 0;
    const dmg = hit.amount * (this.state === "sleep" ? 1.5 : 1);
    this.hp -= dmg;
    if (!hit.dot) {
      this.aggroed = true;
      this.prey = null;
      const weight = this.def.temper === "elite" || this.def.temper === "legendary" ? 3 : this.def.size > 1.3 ? 2 : 1;
      const d = this.pos.clone().sub(hit.from).setY(0).normalize();
      this.knock.addScaledVector(d, (hit.knock * 1.8) / weight);
      this.poise += hit.stagger;
      if (this.poise >= 18 * weight * weight) {
        this.poise = 0;
        this.state = "stagger";
        this.timer = 0.55 + (hit.heavy ? 0.5 : 0);
      } else if (this.state === "sleep" || this.state === "idle" || this.state === "roam" || this.state === "feed" || this.state === "return") {
        this.state = this.def.temper === "passive" ? "flee" : "chase";
        this.timer = 5;
      }
    }
    if (this.hp <= 0) {
      this.alive = false;
      this.targetable = false;
      this.state = "dead";
      this.timer = 0;
    }
    return dmg;
  }

  hearNoise(at: THREE.Vector3, radius: number) {
    if (!this.alive || this.pos.distanceTo(at) > radius) return;
    if (this.def.temper === "passive") {
      this.state = "flee";
      this.timer = 4;
    } else if ((this.def.temper === "hostile" || this.def.temper === "elite") && (this.state === "idle" || this.state === "roam" || this.state === "sleep")) {
      this.state = "search";
      this.goal.copy(at);
      this.timer = 6;
    }
  }

  private perceives(g: Engine, dist: number) {
    if (g.player.hp <= 0 || g.invisible) return false;
    let range = this.def.temper === "elite" ? 18 : 15;
    if (g.world.night > 0.5) range *= this.def.nocturnal ? 1.6 : 1.1;
    if (g.world.weather === "fog" || g.world.weather === "storm") range *= 0.7;
    if (this.state === "sleep") range = 4;
    if (dist > range) return false;
    if (dist < 7) return true;
    const to = Math.atan2(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z);
    return Math.cos(to - this.yaw) > 0.1;
  }

  private canEnter(x: number, z: number) {
    if (this.def.body === "drake" || this.def.body === "bird" || this.def.body === "spirit") return true;
    const h = height(x, z);
    if (h < lavaLevel(x, z) && !this.def.id.startsWith("fire") && this.def.id !== "golem" && this.def.id !== "giant") return false;
    const wl = waterLevel(x, z);
    if (this.def.body === "fish") return h < wl - 0.6;
    if (AQUATIC.has(this.def.body)) return h > wl - 2.5;
    return h > wl - 0.9;
  }

  private moveToward(x: number, z: number, speed: number, dt: number) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) return true;
    const want = Math.atan2(dx, dz);
    this.turn(want, dt * 7);
    const step = Math.min(d, speed * dt * (this.status.chill > 0 ? 0.55 : 1));
    const nx = this.pos.x + Math.sin(this.yaw) * step, nz = this.pos.z + Math.cos(this.yaw) * step;
    if (this.canEnter(nx, nz) && (isInstance(nx) ? Math.abs(height(nx, nz) - this.pos.y) < 2 : true)) {
      this.pos.x = nx;
      this.pos.z = nz;
      this.speed = speed;
    } else {
      this.yaw += 1.6 * dt * 5;
      if (this.state === "roam" || this.state === "flee") this.goal.set(this.pos.x - dx, 0, this.pos.z - dz);
    }
    return d < 1;
  }
  private turn(want: number, amt: number) {
    let a = want - this.yaw;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    this.yaw += a * Math.min(1, amt);
  }

  update(realDt: number, g: Engine) {
    const player = g.player.pos;
    const dist = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    // level of detail for simulation: distant creatures think at 6 Hz
    this.acc += realDt;
    if (dist > 55 && this.acc < 0.16) return;
    const dt = Math.min(this.acc, 0.2);
    this.acc = 0;
    this.clock += dt;
    this.timer -= dt;
    this.cooldown -= dt;
    this.poise = Math.max(0, this.poise - dt * 6);
    this.speed = 0;
    const d = this.def;

    if (this.alive) {
      const burn = tickStatus(this.status, dt);
      if (burn > 0) g.combat.damage(this, { amount: burn, element: "fire", stagger: 0, knock: 0, from: this.pos, crit: false, dot: true });
    }

    if (!this.alive) {
      this.dead += dt;
    } else if (this.status.frozen > 0) {
      this.sync(g, dt, dist, true);
      return;
    } else {
      const sees = this.perceives(g, dist);
      const decoy = g.decoyFor(this.pos);
      const tx = decoy ? decoy.x : player.x, tz = decoy ? decoy.z : player.z;
      const tdist = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      const reach = this.radius + (d.ranged ? 14 : 1.4);
      const calm = this.state === "idle" || this.state === "roam" || this.state === "sleep" || this.state === "feed" || this.state === "search" || this.state === "hunt";

      if (calm) {
        const provoke = d.temper === "hostile" || d.temper === "elite" || (d.temper === "legendary" && d.atk > 30) ? sees : d.temper === "neutral" ? this.aggroed || dist < this.radius + 2.2 : false;
        if (provoke && !g.safeZone(player.x, player.z)) {
          this.state = "chase";
          this.aggroed = true;
          if (d.pack) g.creatures.alert(this, 22);
          if (dist < 25) audio.sfx("warn");
        } else if (d.temper === "passive" && dist < (d.id === "moonstag" ? 14 : 9) && !g.invisible) {
          this.state = "flee";
          this.timer = 4;
        }
      }

      switch (this.state) {
        case "idle":
          if (this.timer <= 0) {
            const night = g.world.night > 0.6;
            const r = Math.random();
            if ((night && !d.nocturnal && r < 0.45) || (!night && d.nocturnal && r < 0.3)) {
              this.state = "sleep";
              this.timer = 14 + Math.random() * 20;
            } else if (g.world.weather === "rain" && d.temper === "passive" && r < 0.5) {
              this.state = "sleep";
              this.timer = 8;
            } else if (d.predator && r < 0.3 && (this.prey = g.creatures.findPrey(this))) {
              this.state = "hunt";
              this.timer = 12;
            } else if (r < 0.55 && (d.temper === "passive" || d.temper === "neutral")) {
              this.state = "feed";
              this.timer = 4 + Math.random() * 5;
            } else {
              this.state = "roam";
              this.timer = 9;
              const a = Math.random() * 6.28, rr = 4 + Math.random() * 12;
              this.goal.set(this.home.x + Math.cos(a) * rr, 0, this.home.z + Math.sin(a) * rr);
            }
          }
          break;
        case "roam":
          if (this.moveToward(this.goal.x, this.goal.z, d.speed * 0.3, dt) || this.timer <= 0) {
            this.state = "idle";
            this.timer = 1 + Math.random() * 3;
          }
          break;
        case "sleep":
        case "feed":
          if (this.timer <= 0) {
            this.state = "idle";
            this.timer = 1;
          }
          break;
        case "search":
          if (this.moveToward(this.goal.x, this.goal.z, d.speed * 0.5, dt) || this.timer <= 0) {
            this.state = "idle";
            this.timer = 2;
          }
          break;
        case "hunt": {
          const p = this.prey;
          if (!p || !p.alive || this.timer <= 0) {
            this.state = "idle";
            this.timer = 2;
            this.prey = null;
            break;
          }
          p.hearNoise(this.pos, 9);
          this.moveToward(p.pos.x, p.pos.z, d.speed * 0.95, dt);
          if (this.pos.distanceTo(p.pos) < this.radius + p.radius + 0.5 && this.cooldown <= 0) {
            this.cooldown = 1.3;
            p.takeHit({ amount: this.atk * 2.5, stagger: 5, knock: 3, from: this.pos, crit: false, dot: false });
            p.aggroed = false;
            if (!p.alive) {
              this.state = "feed";
              this.timer = 7;
              this.prey = null;
            }
          }
          break;
        }
        case "chase": {
          const leash = !this.temporary && this.pos.distanceTo(this.home) > 48;
          if (leash || dist > 40 || g.player.hp <= 0 || g.safeZone(tx, tz)) {
            if (this.temporary) {
              this.moveToward(tx, tz, d.speed, dt);
              break;
            }
            this.state = "return";
            break;
          }
          if (d.temper === "hostile" && !d.pack && this.hp < this.maxHp * 0.18 && !this.temporary) {
            this.state = "flee";
            this.timer = 3.5;
            break;
          }
          if (tdist > reach * 0.85) {
            // pack members fan out to flank
            const flank = d.pack && tdist > 5 ? Math.sin(this.home.x * 7 + this.home.z) * 3.5 : 0;
            const a = Math.atan2(tx - this.pos.x, tz - this.pos.z);
            this.moveToward(tx + Math.cos(a) * flank, tz - Math.sin(a) * flank, d.speed * (g.invisible ? 0.3 : 1), dt);
          } else {
            this.turn(Math.atan2(tx - this.pos.x, tz - this.pos.z), dt * 8);
            if (this.cooldown <= 0) {
              this.state = "windup";
              this.timer = d.temper === "elite" || d.size > 1.3 ? 0.9 : 0.55;
              if (d.temper === "elite" || d.temper === "legendary") {
                const r = this.radius + 2.4;
                g.combat.hazard({ shape: { kind: "circle", x: this.pos.x + Math.sin(this.yaw) * r * 0.6, z: this.pos.z + Math.cos(this.yaw) * r * 0.6, r }, delay: this.timer, damage: this.atk, element: d.resist, owner: this, ground: true });
              }
            } else if (tdist < reach * 0.5 && !d.ranged) this.turn(this.yaw + 1, dt);
          }
          break;
        }
        case "windup":
          if (this.timer > 0.2) this.turn(Math.atan2(tx - this.pos.x, tz - this.pos.z), dt * 4);
          if (this.timer <= 0) {
            this.state = "strike";
            this.timer = 0.3;
            if (d.ranged) {
              const from = this.pos.clone().setY(this.pos.y + this.height * 0.7);
              const dir = new THREE.Vector3(tx, player.y + 1, tz).sub(from).normalize();
              g.combat.enemyShot(from, dir, 18, this.atk, d.resist, d.colors[2] || 0xff8844);
            } else if (d.temper !== "elite" && d.temper !== "legendary") {
              const facing = Math.cos(Math.atan2(player.x - this.pos.x, player.z - this.pos.z) - this.yaw);
              if (dist < reach + 0.7 && facing > 0.3 && Math.abs(player.y - this.pos.y) < 2.5) g.hurtPlayer(this.atk, d.resist, this.pos, { attacker: this });
              this.knock.set(Math.sin(this.yaw) * 4, 0, Math.cos(this.yaw) * 4);
            }
          }
          break;
        case "strike":
          if (this.timer <= 0) {
            this.state = "recover";
            this.timer = 0.6;
            this.cooldown = 1 + Math.random() * 1.2;
          }
          break;
        case "recover":
        case "stagger":
          if (this.timer <= 0) this.state = "chase";
          break;
        case "flee": {
          const a = Math.atan2(this.pos.x - player.x, this.pos.z - player.z);
          this.moveToward(this.pos.x + Math.sin(a) * 8, this.pos.z + Math.cos(a) * 8, d.speed, dt);
          if (this.timer <= 0 && dist > 16) {
            this.state = "idle";
            this.timer = 2;
            this.aggroed = false;
          } else if (this.timer <= 0) {
            this.timer = 2;
            if (d.temper !== "passive") this.state = "chase";
          }
          break;
        }
        case "return":
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.12 * dt);
          this.aggroed = false;
          if (this.moveToward(this.home.x, this.home.z, d.speed * 0.6, dt)) this.state = "idle";
          break;
      }
    }
    this.sync(g, dt, dist, false);
  }

  private sync(g: Engine, dt: number, dist: number, frozen: boolean) {
    this.pos.x += this.knock.x * dt;
    this.pos.z += this.knock.z * dt;
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 9));
    const ground = height(this.pos.x, this.pos.z);
    const d = this.def;
    let y = ground;
    const wl = waterLevel(this.pos.x, this.pos.z);
    if (d.body === "fish") y = Math.min(wl - 0.45, Math.max(ground + 0.3, wl - 0.7 + Math.sin(this.clock * 1.7) * 0.2));
    else if (AQUATIC.has(d.body) && ground < wl - 0.8) y = wl - 0.8;
    else if (d.body === "bird" && (this.state === "flee" || this.state === "roam")) y = ground + Math.min(9, this.state === "flee" ? 7 : 3);
    else if (d.body === "drake" && this.state !== "idle" && this.state !== "sleep" && this.state !== "feed" && this.alive) y = ground + (this.state === "strike" || this.state === "recover" || this.state === "stagger" ? 0.1 : 1.8);
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * 8);
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.group.visible = dist < 110;
    if (dist < 80 && !frozen) {
      const map: Record<State, AnimState> = { idle: "idle", roam: "move", sleep: "sleep", feed: "feed", hunt: "move", chase: this.speed > 0 ? "move" : "idle", windup: "windup", strike: "strike", recover: "idle", flee: "move", return: "move", search: "move", stagger: "stagger", dead: "death" };
      let state = map[this.state];
      if (d.body === "drake" && this.pos.y - ground > 1) state = state === "windup" || state === "strike" ? state : "fly";
      const p = this.state === "windup" ? 1 - Math.max(0, this.timer) / 0.9 : this.state === "strike" ? 1 - this.timer / 0.3 : this.state === "dead" ? this.dead : 0.5;
      this.rig.animate({ state, t: this.clock, p: Math.min(1, Math.max(0, p)), speed: this.speed }, dt);
    }
    if (this.hpBar && this.barBg) {
      const show = this.alive && this.hp < this.maxHp;
      this.hpBar.visible = this.barBg.visible = show;
      this.hpBar.scale.set(1.45 * Math.max(0.001, this.hp / this.maxHp), 0.09, 1);
      this.hpBar.position.x = 0;
      this.hpBar.center.set(0.5 / Math.max(0.001, this.hp / this.maxHp), 0.5);
    }
    if (frozen && Math.random() < dt * 8) g.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.5), 0xaee8ff, 2, 1, 0.25, 0.7, 1);
    else if (this.alive && this.status.burn > 0 && Math.random() < dt * 14) g.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.5), 0xff7a2a, 2, 1.2, 0.3, 0.5, -3);
    else if (this.alive && d.colors[2] && dist < 40 && Math.random() < dt * 2) g.vfx.burst(this.pos.clone().setY(this.pos.y + this.height * 0.6), d.colors[2], 1, 0.6, 0.16, 1, -1);
    if (this.state === "sleep" && dist < 25 && Math.random() < dt * 1.2) g.vfx.emit(this.pos.x, this.pos.y + this.height, this.pos.z, 0.2, 0.7, 0, 0xcfe0ff, 1.4, 0.2);
  }

  dispose() {
    this.group.removeFromParent();
    if (this.hpBar) (this.hpBar.material as THREE.Material).dispose();
    if (this.barBg) (this.barBg.material as THREE.Material).dispose();
  }
}

export class CreatureSystem {
  list: Creature[] = [];
  private timer = 0;
  cap = 18;
  ambient = true;

  constructor(private g: Engine) {}

  spawn(id: string, x: number, z: number, opts: { scale?: number; temporary?: boolean; aggro?: boolean } = {}) {
    const def = CREATURES[id];
    const c = new Creature(def, x, z, opts.scale ?? 1);
    c.temporary = !!opts.temporary;
    if (opts.aggro) {
      c.state = "chase";
      c.aggroed = true;
    }
    this.g.scene.add(c.group);
    this.list.push(c);
    return c;
  }

  alert(src: Creature, radius: number) {
    for (const c of this.list) {
      if (c !== src && c.alive && c.def.id === src.def.id && c.pos.distanceTo(src.pos) < radius && c.state !== "windup" && c.state !== "strike") {
        c.state = "chase";
        c.aggroed = true;
      }
    }
  }

  findPrey(hunter: Creature) {
    let best: Creature | null = null, bd = 30;
    for (const c of this.list) {
      if (c === hunter || !c.alive || c.def.id === hunter.def.id) continue;
      // predators take wildlife and sometimes fight rival monsters
      if (c.def.temper !== "passive" && !(c.def.temper === "neutral" && Math.random() < 0.3)) continue;
      if (c.def.body === "bird" || c.def.body === "fish") continue;
      const d = c.pos.distanceTo(hunter.pos);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  noise(at: THREE.Vector3, radius: number) {
    for (const c of this.list) c.hearNoise(at, radius);
  }

  private populate() {
    const g = this.g;
    const p = g.player.pos;
    if (isInstance(p.x)) return;
    const living = this.list.filter((c) => c.alive && !c.temporary);
    if (living.length >= this.cap) return;
    const a = Math.random() * 6.28, r = living.length < this.cap * 0.6 ? 25 + Math.random() * 55 : 55 + Math.random() * 35;
    const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    const region = regionAt(x, z);
    if (POIS.some((q) => (q.kind === "village" && Math.hypot(q.x - x, q.z - z) < 48) || (q.kind === "lair" && Math.hypot(q.x - x, q.z - z) < 34))) return;
    const table = REGIONS[region].wildlife;
    let id = table[Math.floor(Math.random() * table.length)];
    // conditional rarities
    if (region === "verdant" && g.world.night > 0.7 && g.world.weather === "clear" && Math.random() < 0.05 && !this.list.some((c) => c.def.id === "moonstag")) id = "moonstag";
    const hour = game.profile.time;
    if (region === "verdant" && hour > 17 && hour < 20 && Math.random() < 0.02 && !this.list.some((c) => c.def.id === "dreadmaw")) id = "dreadmaw";
    const def = CREATURES[id];
    if (def.temper === "elite" && living.filter((c) => c.def.temper === "elite").length >= 2) return;
    const n = def.pack ? 2 + (Math.random() < 0.4 ? 1 : 0) : id === "fish" || id === "bird" ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const sx = x + (i ? (Math.random() - 0.5) * 6 : 0), sz = z + (i ? (Math.random() - 0.5) * 6 : 0);
      const h = height(sx, sz), wl = waterLevel(sx, sz);
      if (def.body === "fish" ? h > wl - 1 : !AQUATIC.has(def.body) && h < wl + 0.2) continue;
      if (h < lavaLevel(sx, sz)) continue;
      const rare = def.temper !== "passive" && Math.random() < 0.05;
      const c = this.spawn(id, sx, sz, { scale: rare ? 1.7 : 1 });
      if (rare) c.group.scale.setScalar(1.25);
    }
  }

  update(dt: number) {
    this.timer -= dt;
    if (this.timer <= 0 && this.ambient) {
      this.timer = 0.35;
      this.populate();
    }
    const p = this.g.player.pos;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      c.update(dt, this.g);
      if (c.dead > 2.4 || (!c.temporary && c.pos.distanceTo(p) > 135)) {
        c.dispose();
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    for (const c of this.list) c.dispose();
    this.list = [];
  }
}
