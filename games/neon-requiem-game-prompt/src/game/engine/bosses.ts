import * as THREE from "three";
import { addItem, grantXp } from "../core/progression";
import { Actor } from "./actors";
import { box, createBossModel, glow, mesh, torus, toon } from "./models";
import { angleDiff, turnToward } from "./physics";
import { ARENAS } from "./world";
import type { MusicMood } from "./audio";
import type { Game } from "./game";
import type { HitOpts } from "./combat";

type Pattern = "slam" | "meteors" | "charge" | "volley" | "ring" | "sweep" | "blink" | "flurry" | "summon" | "beam" | "dive" | "barrage";

interface BossDef {
  name: string;
  title: string;
  hp: number;
  poise: number;
  dmg: number;
  speed: number;
  radius: number;
  height: number;
  range: number;
  phases: Pattern[][];
  intro: [string, string][];
  weakness: string;
  xp: number;
  reward: () => { credits: number; shards: number; items: Record<string, number> };
  adds?: string;
  color: string;
}

export const BOSSES: Record<string, BossDef> = {
  titan: {
    name: "GOLIATH", title: "The Foundry Titan", hp: 3200, poise: 420, dmg: 34, speed: 3, radius: 3.4, height: 9.5, range: 8, color: "#ff7a2a",
    phases: [["slam", "sweep", "volley"], ["slam", "charge", "meteors", "ring"], ["ring", "meteors", "charge", "slam", "summon"]],
    intro: [["lyra", "Heavy frame! Its knee regulators are exposed — keep hitting until it buckles."], ["axiom", "Do you see what I build for you?"]],
    weakness: "Armoured: takes reduced damage until you break its regulators (stagger bar). Overload coolant valves with E.",
    xp: 700, adds: "drone", reward: () => ({ credits: 600, shards: 6, items: { servo: 4, core: 1 } }),
  },
  mother: {
    name: "CRIMSON MOTHER", title: "Specimen 31", hp: 4200, poise: 380, dmg: 36, speed: 4.6, radius: 2.4, height: 6, range: 7, color: "#ff3864",
    phases: [["sweep", "meteors", "volley"], ["sweep", "charge", "summon", "meteors"], ["ring", "barrage", "charge", "meteors", "summon"]],
    intro: [["lyra", "Those pylons are feeding her. Stand next to one and press E to overload it."], ["orchid", "Do bring back anything valuable, darling."]],
    weakness: "Overload arena pylons (E) to stun her.",
    xp: 900, adds: "mutant", reward: () => ({ credits: 800, shards: 8, items: { crystal: 6, core: 1 } }),
  },
  seraph: {
    name: "SERAPH-9", title: "Warden of the First Key", hp: 5200, poise: 340, dmg: 38, speed: 8, radius: 1.6, height: 4.6, range: 9, color: "#4fc3ff",
    phases: [["volley", "dive", "beam"], ["barrage", "dive", "meteors", "beam"], ["dive", "ring", "barrage", "beam", "dive"]],
    intro: [["lyra", "Parry its feathers back at it, and punish it after it dives."], ["axiom", "Guard the key. Do not let the Wardens fall."]],
    weakness: "Parry (F) its projectiles to reflect them. It is vulnerable after diving.",
    xp: 1200, reward: () => ({ credits: 1100, shards: 12, items: { core: 2, crystal: 4 } }),
  },
  ren: {
    name: "REN KUROGANE", title: "The Last Warden", hp: 5600, poise: 260, dmg: 36, speed: 10, radius: 0.7, height: 2.2, range: 3.6, color: "#ff2a3c",
    phases: [["flurry", "blink", "charge"], ["flurry", "blink", "volley", "charge"], ["blink", "flurry", "ring", "blink", "barrage"]],
    intro: [["ren", "You taught me this footwork. Let's see if you remember it."], ["lyra", "He's fast. Don't trade blows — dodge late, or parry, then punish."]],
    weakness: "Blocks light attacks. Parry or perfect-dodge to open him up.",
    xp: 1700, reward: () => ({ credits: 1500, shards: 14, items: { core: 2, sk_crimson: 1 } }),
  },
  axiom: {
    name: "AXIOM", title: "Intelligence of the Ether Core", hp: 9500, poise: 600, dmg: 42, speed: 3.4, radius: 3, height: 8, range: 10, color: "#d6b3ff",
    phases: [["slam", "volley", "beam", "meteors"], ["sweep", "barrage", "blink", "ring", "summon"], ["meteors", "ring", "beam", "slam", "barrage", "charge"]],
    intro: [["axiom", "I was you, before you learned to be afraid."], ["lyra", "Its shield draws on those pylons. Break them or overload them!"]],
    weakness: "Shielded while its pylons live. Destroy or overload all three.",
    xp: 3000, adds: "assassin", reward: () => ({ credits: 3000, shards: 30, items: { core: 3 } }),
  },
};

interface Pylon {
  group: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  active: boolean;
  recharge: number;
}

export class Boss extends Actor {
  def: BossDef;
  phase = 0;
  private t = 1.5;
  private current: Pattern | null = null;
  private step = 0;
  private queue: { at: number; fn: () => void }[] = [];
  private clock = 0;
  private lock = 0;
  private patternIndex = 0;
  private pose = { windup: 0, strike: 0, speed: 0 };
  private dashVel = new THREE.Vector3();
  private dashT = 0;
  private dashHit = false;
  vulnerable = 0;
  shielded = false;
  private invuln = 0;
  private hover = 0;
  private allyT = 6;
  private shield: THREE.Mesh | null = null;
  pylons: Pylon[] = [];
  private teles: { t: number; dur: number }[] = [];
  arena: (typeof ARENAS)[string];

  constructor(g: Game, public id: string) {
    super(g);
    this.def = BOSSES[id];
    this.arena = ARENAS[id];
    this.isBoss = true;
    this.name = this.def.name;
    this.maxHp = this.hp = this.def.hp * (g.settings.difficulty === "story" ? 0.7 : g.settings.difficulty === "hard" ? 1.3 : 1);
    this.maxPoise = this.poise = this.def.poise;
    this.radius = this.def.radius;
    this.height = this.def.height;
    this.pos.set(this.arena.x, this.arena.y, this.arena.z - this.arena.r * 0.35);
    this.model = createBossModel(id);
    this.model.root.position.copy(this.pos);
    g.scene.add(this.model.root);
    if (id === "titan" || id === "mother" || id === "axiom") {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.6;
        this.addPylon(new THREE.Vector3(this.arena.x + Math.cos(a) * this.arena.r * 0.72, this.arena.y, this.arena.z + Math.sin(a) * this.arena.r * 0.72));
      }
    }
    if (id === "axiom") {
      this.shielded = true;
      this.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(6.2, 2), new THREE.MeshBasicMaterial({ color: "#8ff6ff", wireframe: true, transparent: true, opacity: 0.45 }));
      g.scene.add(this.shield);
    }
  }

  private addPylon(pos: THREE.Vector3) {
    const group = new THREE.Group();
    group.position.copy(pos);
    mesh(group, box(1, 3.4, 1), toon("#2c2448"), 0, 1.7, 0, 0.06);
    const orb = mesh(group, torus(0.8, 0.14), glow(this.id === "titan" ? "#4ff2ff" : this.def.color, 2.4), 0, 3.9, 0);
    orb.userData.orb = true;
    this.g.scene.add(group);
    this.pylons.push({ group, pos, hp: 220, active: true, recharge: 0 });
  }

  get title() {
    return this.def.title;
  }

  private disablePylon(p: Pylon) {
    const g = this.g;
    p.active = false;
    p.recharge = this.id === "axiom" ? (this.phase >= 2 ? 999 : 34) : 26;
    g.fx.burst(p.pos.clone().add(new THREE.Vector3(0, 3, 0)), "#8ff6ff", 60, 14, 0.8, 0.2);
    g.fx.lightning(p.pos.clone().add(new THREE.Vector3(0, 3.8, 0)), this.aimPoint());
    g.audio.sfx("explosion", 0.7);
  }

  /** E next to a pylon */
  overload(p: Pylon) {
    if (!p.active) return;
    this.disablePylon(p);
    if (this.id !== "axiom") {
      this.poise = 0;
      this.damage(this.maxHp * 0.05, { stagger: 1, noCrit: true });
      this.g.toast(this.id === "titan" ? "Coolant vented — the Titan seizes!" : "Pylon overloaded — the Mother reels!");
    } else this.checkShield();
  }

  strikePylons(at: THREE.Vector3, range: number, dmg: number): boolean {
    for (const p of this.pylons) {
      if (!p.active || this.id !== "axiom") continue;
      if (Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < range + 0.6 && at.y > p.pos.y - 2 && at.y < p.pos.y + 6) {
        p.hp -= dmg;
        this.g.fx.burst(p.pos.clone().add(new THREE.Vector3(0, 2, 0)), "#ffffff", 8, 5, 0.3);
        this.g.audio.sfx("hit");
        if (p.hp <= 0) {
          this.disablePylon(p);
          this.checkShield();
        }
        return true;
      }
    }
    return false;
  }

  private checkShield() {
    if (this.pylons.every((p) => !p.active)) {
      this.shielded = false;
      this.poise = 0;
      this.damage(1, { stagger: 1 });
      this.g.toast("AXIOM's shield is down!");
    }
  }

  override executable() {
    return super.executable() && !this.shielded && this.invuln <= 0;
  }

  override parried() {
    this.poise -= this.id === "ren" ? 130 : 90;
    this.lock = Math.max(this.lock, 0.7);
    this.vulnerable = 1.4;
    if (this.poise <= 0) this.damage(1, { stagger: 1 });
  }

  override stun() {
    /* bosses cannot be stun-locked */
  }

  override damage(amount: number, o: HitOpts & { execute?: boolean }): number {
    if (!this.alive) return -1;
    if (this.invuln > 0) return 0;
    if (this.shielded) return 0;
    const g = this.g;
    if (!o.execute) {
      if (this.id === "titan" && this.staggerT <= 0) amount *= 0.55;
      if (this.id === "ren" && this.staggerT <= 0 && this.vulnerable <= 0 && o.melee && o.stagger < 25 && g.combat.counter <= 0 && Math.random() < 0.6) {
        this.poise -= o.stagger * 0.5;
        return 0;
      }
      if (this.staggerT > 0) amount *= 1.6;
      else if (this.vulnerable > 0) amount *= 1.35;
    }
    const before = this.hp;
    super.damage(amount, o);
    const frac = this.hp / this.maxHp;
    if (this.alive && ((this.phase === 0 && frac < 0.66) || (this.phase === 1 && frac < 0.33))) this.nextPhase();
    return before - this.hp;
  }

  protected override onStagger() {
    super.onStagger();
    this.cancel();
    this.g.slowmo(0.4, 0.4);
    this.g.fx.addShake(0.6);
  }

  private cancel() {
    this.queue = [];
    this.teles.forEach((t) => this.g.fx.remove(t));
    this.teles = [];
    this.current = null;
    this.dashT = 0;
    this.pose.windup = this.pose.strike = 0;
    this.t = 1.2;
  }

  private nextPhase() {
    const g = this.g;
    this.phase++;
    this.cancel();
    this.staggerT = 0;
    this.invuln = 2.2;
    this.patternIndex = 0;
    g.fx.ring(this.aimPoint(), this.def.color, 1, 30, 0.9);
    g.fx.burst(this.aimPoint(), this.def.color, 160, 26, 1, 0.3);
    g.fx.addShake(1);
    g.audio.sfx("shockwave");
    g.banner(`PHASE ${this.phase + 1}`, this.def.name);
    if (this.id === "axiom") {
      this.shielded = true;
      for (const p of this.pylons) {
        p.active = true;
        p.hp = 220;
        p.recharge = 0;
      }
      if (this.phase === 2) g.toast("LYRA: Last phase. Break them once and they stay broken!");
    }
  }

  // ---------- attack patterns ----------
  private after(s: number, fn: () => void) {
    this.queue.push({ at: this.clock + s, fn });
  }
  private dmg(mult = 1) {
    return this.def.dmg * mult * (1 + this.phase * 0.12);
  }
  private hitCircle(c: THREE.Vector3, r: number, mult = 1, unblockable = false) {
    const p = this.g.player;
    if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < r && p.pos.y - c.y < 2.5 && p.pos.y - c.y > -3)
      this.g.combat.damagePlayer(this.dmg(mult), this, { unblockable, heavy: mult >= 1.2, from: c });
  }
  private boom(at: THREE.Vector3, r: number) {
    const g = this.g;
    g.fx.ring(at.clone().add(new THREE.Vector3(0, 0.2, 0)), this.def.color, 0.5, r, 0.35);
    g.fx.burst(at, this.def.color, 36, 11, 0.6, 0.2);
    g.fx.addShake(0.3);
    g.audio.sfx("explosion", 0.7);
  }
  private circle(at: THREE.Vector3, r: number, dur: number, mult: number, unblockable = true, then?: () => void) {
    const c = at.clone();
    this.teles.push(this.g.fx.telegraphCircle(c.x, c.y, c.z, r, dur));
    this.after(dur, () => {
      this.boom(c, r);
      this.hitCircle(c, r, mult, unblockable);
      then?.();
    });
  }
  private shoot(spreadAngle: number, speed = 22, homing = false) {
    const g = this.g;
    const from = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * this.radius, Math.min(4, this.height * 0.6), Math.cos(this.yaw) * this.radius));
    const d = g.player.center.sub(from).normalize();
    d.applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAngle);
    const pr = g.combat.spawnProjectile(from, d.multiplyScalar(speed), { dmg: this.dmg(0.55), friendly: false, color: this.def.color, owner: this, radius: 0.35 });
    if (pr && homing) pr.life = 3;
  }

  private run(pat: Pattern) {
    const g = this.g;
    const p = g.player;
    this.current = pat;
    this.pose.windup = 1;
    this.pose.strike = 0;
    const speed = 1 - this.phase * 0.13;
    const wind = (this.id === "ren" ? 0.55 : 1) * speed;
    const strikeAt = (s: number) => this.after(s, () => {
      this.pose.windup = 0;
      this.pose.strike = 1;
    });
    const end = (s: number) => this.after(s, () => {
      this.current = null;
      this.pose.windup = this.pose.strike = 0;
      this.teles = [];
      this.t = (this.id === "ren" ? 0.55 : 1.15) * speed;
    });
    g.audio.sfx("telegraph");
    switch (pat) {
      case "slam": {
        const front = this.pos.clone().add(new THREE.Vector3(Math.sin(this.yaw) * (this.radius + 2), 0, Math.cos(this.yaw) * (this.radius + 2)));
        strikeAt(1.1 * wind);
        this.circle(front, this.radius + 3.6, 1.15 * wind, 1.3);
        if (this.phase > 0) this.after(1.5 * wind, () => this.circle(p.pos, 4, 0.8, 1));
        end(1.6 * wind + 0.7);
        break;
      }
      case "sweep": {
        strikeAt(1.0 * wind);
        this.circle(this.pos, this.def.range + 1.5, 1.05 * wind, 1.1, false);
        end(1.05 * wind + 0.8);
        break;
      }
      case "meteors": {
        const n = 5 + this.phase * 3;
        for (let i = 0; i < n; i++)
          this.after(i * 0.22, () => {
            const at = p.pos.clone();
            if (i % 2) at.add(new THREE.Vector3((Math.random() - 0.5) * 12, 0, (Math.random() - 0.5) * 12));
            at.y = this.arena.y;
            this.circle(at, 2.8, 0.95, 0.8, true, () => g.fx.beam(at.clone().add(new THREE.Vector3(0, 24, 0)), at, this.def.color, 0.9, 0.3));
          });
        strikeAt(0.9);
        end(n * 0.22 + 1.2);
        break;
      }
      case "charge":
      case "flurry": {
        const reps = pat === "flurry" ? 3 : 1;
        for (let i = 0; i < reps; i++) {
          const start = i * (pat === "flurry" ? 0.75 : 0);
          this.after(start, () => {
            this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
            this.pose.windup = 1;
            this.pose.strike = 0;
            const dur = (pat === "flurry" ? 0.45 : 1) * speed;
            const len = Math.min(this.arena.r * 1.3, Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) + 6);
            this.teles.push(g.fx.telegraphLine(this.pos.x, this.pos.y, this.pos.z, this.yaw, len, this.radius * 2 + 0.8, dur));
            this.after(dur, () => {
              this.pose.windup = 0;
              this.pose.strike = 1;
              this.dashT = 0.25;
              this.dashHit = false;
              this.dashVel.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(len / 0.25);
              g.fx.afterimage(this.model.root, this.def.color);
              g.audio.sfx(pat === "flurry" ? "swing_katana" : "shockwave");
            });
          });
        }
        end(reps * 0.75 + 0.8);
        break;
      }
      case "volley": {
        const n = 3 + this.phase * 2;
        this.after(0.7 * wind, () => {
          this.pose.strike = 1;
          this.pose.windup = 0;
          for (let i = 0; i < n; i++) this.shoot((i - (n - 1) / 2) * 0.16);
          g.audio.sfx("enemyshot");
        });
        if (this.phase > 0) this.after(1.2 * wind, () => {
          for (let i = 0; i < n + 1; i++) this.shoot((i - n / 2) * 0.16);
          g.audio.sfx("enemyshot");
        });
        end(1.8);
        break;
      }
      case "barrage": {
        const n = 14 + this.phase * 6;
        for (let i = 0; i < n; i++)
          this.after(0.6 + i * 0.09, () => {
            this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
            this.shoot(Math.sin(i * 0.9) * 0.4, 20);
            g.audio.sfx("enemyshot", 0.5);
          });
        strikeAt(0.6);
        end(1 + n * 0.09);
        break;
      }
      case "ring": {
        // expanding shockwave: jump over it
        const rings = 1 + Math.min(2, this.phase);
        g.fx.text(this.aimPoint().add(new THREE.Vector3(0, 2, 0)), "JUMP!", "#ffd166", 2);
        for (let i = 0; i < rings; i++)
          this.after(0.8 * wind + i * 0.9, () => {
            this.pose.strike = 1;
            const c = this.pos.clone();
            const max = this.arena.r;
            const dur = max / 17;
            g.fx.ring(c.clone().add(new THREE.Vector3(0, 0.35, 0)), this.def.color, 1, max, dur * 1.25);
            g.audio.sfx("shockwave", 0.8);
            let hit = false;
            const born = this.clock;
            for (let k = 1; k <= 40; k++)
              this.after((k / 40) * dur, () => {
                if (hit) return;
                const e = (this.clock - born) / (dur * 1.25);
                const radius = 1 + (max - 1) * (1 - Math.pow(1 - e, 3));
                const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
                if (Math.abs(d - radius) < 1.2 && p.pos.y - c.y < 0.8) {
                  hit = true;
                  g.combat.damagePlayer(this.dmg(0.9), this, { unblockable: true, from: c });
                }
              });
          });
        end(0.8 + rings * 0.9 + 1);
        break;
      }
      case "blink": {
        this.after(0.35, () => {
          g.fx.afterimage(this.model.root, this.def.color);
          const back = p.forward.multiplyScalar(-(this.radius + 2));
          this.pos.set(p.pos.x + back.x, this.arena.y, p.pos.z + back.z);
          this.yaw = p.yaw;
          g.audio.sfx("qdash");
          this.circle(this.pos, this.def.range + 0.6, 0.55 * speed, 1, false);
          this.after(0.5 * speed, () => (this.pose.strike = 1));
        });
        end(1.6);
        break;
      }
      case "summon": {
        const alive = g.enemies.list.filter((e) => e.zone === "boss" && e.alive).length;
        if (alive < 2) {
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * 6.28;
            const at = new THREE.Vector3(this.arena.x + Math.cos(a) * 12, this.arena.y, this.arena.z + Math.sin(a) * 12);
            const e = g.enemies.spawn(this.def.adds ?? "drone", at, "boss", true, this.id === "titan" ? "neon" : "industrial");
            e.alert();
          }
        }
        end(1);
        break;
      }
      case "beam": {
        this.yaw = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
        const angles = this.phase > 0 ? [-0.45, 0, 0.45] : [0];
        for (const off of angles) this.teles.push(g.fx.telegraphLine(this.pos.x, this.arena.y, this.pos.z, this.yaw + off, this.arena.r * 1.6, 3, 1.2 * speed));
        const yaw = this.yaw;
        this.lock = 1.6 * speed;
        this.after(1.2 * speed, () => {
          this.pose.strike = 1;
          this.pose.windup = 0;
          const from = this.aimPoint();
          for (const off of angles) {
            const dir = new THREE.Vector3(Math.sin(yaw + off), 0, Math.cos(yaw + off));
            g.fx.beam(from, this.pos.clone().addScaledVector(dir, this.arena.r * 1.6).setY(this.arena.y + 0.5), this.def.color, 1.4, 0.45);
            const rel = p.pos.clone().sub(this.pos).setY(0);
            const along = rel.dot(dir);
            if (along > 0 && rel.addScaledVector(dir, -along).length() < 1.8 && p.pos.y - this.arena.y < 2.2) g.combat.damagePlayer(this.dmg(1.3), this, { unblockable: true, heavy: true });
          }
          g.audio.sfx("nova", 0.6);
          g.fx.addShake(0.6);
        });
        end(2.2);
        break;
      }
      case "dive": {
        this.after(0.2, () => {
          const at = p.pos.clone();
          at.y = this.arena.y;
          this.circle(at, 5.5, 1.15 * speed, 1.4, true, () => {
            this.pos.set(at.x, this.arena.y, at.z);
            this.vulnerable = 2.6;
            this.lock = 2.4;
            this.pose.strike = 1;
          });
          for (let k = 0; k < 12; k++) this.after((k / 12) * 1.15 * speed, () => (this.hover = Math.sin((k / 12) * Math.PI) * 9));
          this.after(1.15 * speed, () => (this.hover = -0.8));
        });
        this.after(3.4, () => (this.hover = 0));
        end(3.6);
        break;
      }
    }
    this.step++;
  }

  update(rawDt: number) {
    const g = this.g;
    const p = g.player;
    this.updateFlash(rawDt);
    const frozen = this.freezeT > 0;
    this.freezeT -= rawDt;
    const slow = g.abilities.timeSlow > 0 ? 0.45 : 1;
    const dt = frozen ? 0 : rawDt * slow;
    this.clock += dt;
    this.invuln -= rawDt;
    this.vulnerable -= dt;
    this.lock -= dt;
    this.staggerT -= dt;
    this.poise = Math.min(this.maxPoise, this.poise + dt * (this.id === "titan" ? 3 : 7));
    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    this.pose.speed = 0;

    if (this.staggerT <= 0 && p.state !== "dead") {
      const due = this.queue.filter((q) => q.at <= this.clock);
      this.queue = this.queue.filter((q) => q.at > this.clock);
      due.forEach((q) => q.fn());
      if (this.dashT > 0) {
        this.dashT -= dt;
        this.pos.addScaledVector(this.dashVel, dt);
        if (!this.dashHit && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.radius + 1.4 && p.pos.y - this.pos.y < 2.5) {
          this.dashHit = true;
          g.combat.damagePlayer(this.dmg(this.id === "ren" ? 0.85 : 1.25), this, { heavy: this.id !== "ren", from: this.pos });
        }
      } else if (!this.current && this.lock <= 0) {
        this.yaw = turnToward(this.yaw, Math.atan2(dx, dz), 6, dt);
        const want = this.radius + (this.id === "seraph" ? 8 : 2.2);
        if (dist > want) {
          this.pos.x += (dx / dist) * this.def.speed * dt;
          this.pos.z += (dz / dist) * this.def.speed * dt;
          this.pose.speed = this.def.speed;
        }
        this.t -= dt;
        if (this.t <= 0 && this.invuln <= 0) {
          const list = this.def.phases[this.phase];
          let pat = list[this.patternIndex++ % list.length];
          if (Math.random() < 0.2) pat = list[Math.floor(Math.random() * list.length)];
          this.run(pat);
        }
      } else if (this.current !== "beam" && this.lock <= 0 && this.pose.windup) this.yaw = turnToward(this.yaw, Math.atan2(dx, dz), 3, dt);
    }

    // keep inside the arena
    const ax = this.pos.x - this.arena.x;
    const az = this.pos.z - this.arena.z;
    const ad = Math.hypot(ax, az);
    const max = this.arena.r - this.radius;
    if (ad > max) {
      this.pos.x = this.arena.x + (ax / ad) * max;
      this.pos.z = this.arena.z + (az / ad) * max;
    }
    this.pos.y = this.arena.y;
    // body blocking
    const d2 = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (d2 < this.radius + 0.4 && d2 > 0.01 && this.dashT <= 0 && p.pos.y - this.pos.y < this.height && p.state !== "finisher") {
      p.pos.x = this.pos.x + ((p.pos.x - this.pos.x) / d2) * (this.radius + 0.4);
      p.pos.z = this.pos.z + ((p.pos.z - this.pos.z) / d2) * (this.radius + 0.4);
    }

    for (const py of this.pylons) {
      const orb = py.group.children.find((c) => c.userData.orb)!;
      orb.rotation.y += rawDt * (py.active ? 3 : 0.3);
      orb.visible = py.active;
      if (!py.active) {
        py.recharge -= dt;
        if (py.recharge <= 0) {
          py.active = true;
          py.hp = 220;
          if (this.id === "axiom") this.shielded = true;
        }
      }
    }
    if (this.shield) {
      this.shield.visible = this.shielded;
      this.shield.position.copy(this.pos).add(new THREE.Vector3(0, 5, 0));
      this.shield.rotation.y += rawDt * 0.6;
    }
    if (this.id === "axiom") this.allies(rawDt);

    this.model.root.position.copy(this.pos);
    const prevY = this.model.root.userData.hover ?? 0;
    const hv = prevY + (this.hover - prevY) * Math.min(1, rawDt * 9);
    this.model.root.userData.hover = hv;
    this.model.root.position.y += hv;
    this.model.root.rotation.y = this.yaw;
    this.model.root.rotation.x = this.staggerT > 0 && this.id !== "axiom" && this.id !== "ren" ? 0.18 : 0;
    this.model.animate(g.time, dt || 0.0001, { speed: this.pose.speed, windup: this.pose.windup, strike: this.pose.strike, hurt: this.staggerT > 0 });
  }

  /** Story choices decide who stands with you at the end. */
  private allies(dt: number) {
    const g = this.g;
    this.allyT -= dt;
    if (this.allyT > 0) return;
    this.allyT = 9;
    const p = g.player;
    if (g.data.flags.core_choice === 1) {
      p.hp = Math.min(p.stats.maxHealth, p.hp + p.stats.maxHealth * 0.12);
      g.fx.burst(p.center, "#5cf2a2", 40, 3, 0.8, 0.15, -3);
      g.toast("Mara: Medics on station — keep fighting!");
    } else if (g.data.flags.core_choice === 2 && !this.shielded) {
      for (let i = 0; i < 4; i++) g.schedule(i * 0.2, () => {
        if (!this.alive) return;
        g.fx.beam(this.aimPoint().add(new THREE.Vector3((Math.random() - 0.5) * 20, 16, 10)), this.aimPoint(), "#ff3864", 0.3, 0.25);
        this.damage(70, { stagger: 6, noCrit: true });
        g.audio.sfx("rifle");
      });
      g.toast("Orchid: My drones send their regards.");
    }
    if (g.data.flags.ren_choice === 1 && !this.shielded) g.schedule(2, () => {
      if (!this.alive) return;
      const at = this.aimPoint();
      g.fx.beam(at.clone().add(new THREE.Vector3(-8, -3, 0)), at.clone().add(new THREE.Vector3(8, 3, 0)), "#ff2a3c", 0.45, 0.3);
      g.audio.sfx("finisher", 0.6);
      this.damage(280, { stagger: 80, noCrit: true });
      g.toast("Ren: Don't die now, partner!");
    });
  }

  override die() {
    if (!this.alive) return;
    this.alive = false;
    this.cancel();
    this.g.bosses.defeated(this);
  }

  dispose() {
    this.g.scene.remove(this.model.root);
    this.pylons.forEach((p) => this.g.scene.remove(p.group));
    if (this.shield) {
      this.g.scene.remove(this.shield);
      this.shield.geometry.dispose();
    }
    this.queue = [];
    this.teles.forEach((t) => this.g.fx.remove(t));
  }
}

export class Bosses {
  active: Boss | null = null;
  private dying: { boss: Boss; t: number; next: number } | null = null;

  constructor(private g: Game) {}

  /** Which boss the story currently expects. */
  pending(): string | null {
    for (const [id, p] of Object.entries(this.g.data.quests)) {
      if (p.done) continue;
      const stage = this.g.questStage(id);
      if (stage?.obj.type === "boss" && !this.g.data.bosses.includes(stage.obj.boss)) return stage.obj.boss;
    }
    return null;
  }

  strikePylons(at: THREE.Vector3, range: number, dmg: number) {
    return this.active?.strikePylons(at, range, dmg) ?? false;
  }

  private start(id: string) {
    const g = this.g;
    g.enemies.clear();
    g.combat.clearProjectiles();
    const b = new Boss(g, id);
    this.active = b;
    g.player.vel.set(0, 0, 0);
    g.player.setState("move");
    g.audio.setMood(id as MusicMood);
    g.playCinematic({
      title: b.def.name,
      subtitle: b.def.title,
      lines: b.def.intro.map(([who, text]) => ({ who, text })),
      focus: () => b.aimPoint(),
      radius: Math.max(7, b.radius * 4.5),
      duration: 6,
    });
  }

  defeated(boss: Boss) {
    const g = this.g;
    this.dying = { boss, t: 2.8, next: 0 };
    g.slowmo(0.3, 1.6);
    g.player.iframes = 6;
    g.combat.clearProjectiles();
    g.enemies.list.filter((e) => e.zone === "boss").forEach((e) => e.die());
    g.audio.sfx("nova");
    g.playCinematic({ title: "DEFEATED", subtitle: boss.def.name, lines: [], focus: () => boss.aimPoint(), radius: Math.max(7, boss.radius * 4), duration: 3.2 });
  }

  private finish(boss: Boss) {
    const g = this.g;
    const id = boss.id;
    boss.dispose();
    this.active = null;
    g.data.bosses.push(id);
    g.data.flags[`boss_${id}`] = 1;
    const r = boss.def.reward();
    g.data.currency.credits += r.credits;
    g.data.currency.shards += r.shards;
    for (const [item, n] of Object.entries(r.items)) addItem(g.data, item, n);
    g.toast(`Rewards: ${r.credits} credits, ${r.shards} shards, rare materials`);
    if (id === "titan") g.toast("New ability: Hardlight Barrier");
    g.player.setState("victory", 2.2);
    g.onLevels(grantXp(g.data, boss.def.xp));
    g.signal({ type: "boss", boss: id });
    g.autosave();
  }

  update(dt: number, rawDt: number) {
    const g = this.g;
    if (this.dying) {
      const d = this.dying;
      d.t -= rawDt;
      d.next -= rawDt;
      if (d.next <= 0) {
        d.next = 0.18;
        const at = d.boss.aimPoint().add(new THREE.Vector3((Math.random() - 0.5) * d.boss.radius * 2, (Math.random() - 0.5) * d.boss.height * 0.7, (Math.random() - 0.5) * d.boss.radius * 2));
        g.fx.burst(at, Math.random() < 0.5 ? "#ffffff" : d.boss.def.color, 40, 13, 0.7, 0.24);
        g.fx.ring(at, d.boss.def.color, 0.3, 3, 0.3, true);
        g.fx.addShake(0.2);
        g.audio.sfx("explosion", 0.6);
      }
      d.boss.updateFlash(rawDt);
      d.boss.model.root.rotation.z += rawDt * 0.06;
      d.boss.model.root.position.y -= rawDt * 0.5;
      if (d.t <= 0) {
        this.dying = null;
        this.finish(d.boss);
      }
      return;
    }
    const b = this.active;
    if (b) {
      b.update(dt);
      // arena barrier
      const p = g.player.pos;
      const a = b.arena;
      const dx = p.x - a.x;
      const dz = p.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d > a.r) {
        p.x = a.x + (dx / d) * a.r;
        p.z = a.z + (dz / d) * a.r;
      }
      if (b.id === "seraph" && p.y < a.y - 3) g.player.teleport([a.x, a.y + 0.2, a.z + 12]);
      if (Math.random() < 0.6) {
        const ang = Math.random() * 6.28;
        g.fx.burst(new THREE.Vector3(a.x + Math.cos(ang) * a.r, a.y + 0.2, a.z + Math.sin(ang) * a.r), b.def.color, 2, 1, 0.8, 0.16, -5);
      }
      return;
    }
    const id = this.pending();
    if (!id || g.cinematic || g.player.state === "dead") return;
    const a = ARENAS[id];
    const p = g.player.pos;
    if (Math.hypot(p.x - a.x, p.z - a.z) < a.r - 4 && Math.abs(p.y - a.y) < 3) this.start(id);
  }

  reset() {
    this.active?.dispose();
    this.active = null;
    this.dying = null;
  }
}
