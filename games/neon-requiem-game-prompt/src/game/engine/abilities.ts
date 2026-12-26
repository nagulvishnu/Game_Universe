import * as THREE from "three";
import { ABILITY_MAP } from "../data/skills";
import { abilityRank, abilityUnlocked } from "../core/progression";
import { STATIC_POSES, type Pose } from "./models";
import { groundHeight } from "./world";
import type { Game } from "./game";

interface Field {
  pos: THREE.Vector3;
  radius: number;
  time: number;
  dps: number;
  tick: number;
  color: string;
  launchAtEnd?: boolean;
}

/** Requiem Core abilities. */
export class Abilities {
  cooldowns: Record<string, number> = {};
  timeSlow = 0;
  overdrive = 0;
  castPose: Pose = STATIC_POSES.cast;
  private fields: Field[] = [];

  constructor(private g: Game) {}

  private cast(pose: Pose, dur: number) {
    this.castPose = pose;
    this.g.player.setState("cast", dur);
    this.g.player.vel.x *= 0.2;
    this.g.player.vel.z *= 0.2;
  }

  use(id: string) {
    const g = this.g;
    const p = g.player;
    const def = ABILITY_MAP[id];
    if (!def || !abilityUnlocked(g.data, id) || p.state === "dead" || p.state === "finisher" || p.state === "ride") return;
    if ((this.cooldowns[id] ?? 0) > 0 || p.energy < def.cost) {
      g.audio.sfx("ui_error");
      g.fx.text(p.center.add(new THREE.Vector3(0, 1, 0)), p.energy < def.cost ? "NO ENERGY" : "COOLDOWN", "#ff8a8a", 0.7);
      return;
    }
    const rank = abilityRank(g.data, id);
    p.energy -= def.cost;
    this.cooldowns[id] = def.cooldown * (1 - (rank - 1) * 0.15);
    const power = (p.stats.power / 100) * (1 + (rank - 1) * 0.35) * (p.has("rq_amp") ? 1.3 : 1) * (1 + p.stats.attack / 120);
    const grav = p.has("rq_grav") ? 1.35 : 1;
    const target = g.lockTarget ?? g.nearestTarget(30);
    g.noise = 30;
    g.flagTutorial("ability");

    switch (id) {
      case "bolt": {
        if (target) p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
        this.cast(STATIC_POSES.cast, 0.3);
        const n = rank >= 3 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const spread = (i - (n - 1) / 2) * 0.35;
          const from = p.center.addScaledVector(p.forward, 1);
          const dir = new THREE.Vector3(Math.sin(p.yaw + spread), target ? (target.aimPoint().y - from.y) / Math.max(6, target.pos.distanceTo(p.pos)) : 0, Math.cos(p.yaw + spread));
          const pr = g.combat.spawnProjectile(from, dir.normalize().multiplyScalar(42), { dmg: 46 * power, stagger: 30, friendly: true, color: def.color, radius: 0.45 });
          if (pr) pr.homing = target;
        }
        g.audio.sfx("bolt");
        break;
      }
      case "qdash": {
        const dir = p.inputDir().lengthSq() > 0.05 ? p.inputDir().normalize() : p.forward;
        const max = 9 + rank * 2;
        const start = p.pos.clone();
        let dest = start.clone();
        // farthest unobstructed landing spot; thin barriers in between are passed through
        for (let d = max; d > 1; d -= 0.5) {
          const c = start.clone().addScaledVector(dir, d);
          c.y = Math.max(c.y, groundHeight(c.x, c.z));
          const blocked = g.world.colliders.query(c.x, c.z, 0.5).some((b) => c.x + 0.4 > b.x1 && c.x - 0.4 < b.x2 && c.z + 0.4 > b.z1 && c.z - 0.4 < b.z2 && b.y1 < c.y + 1.7 && b.y2 > c.y + 0.3);
          if (!blocked) {
            dest = c;
            break;
          }
        }
        for (let i = 0; i < 4; i++) {
          p.model.root.position.lerpVectors(start, dest, i / 4);
          g.fx.afterimage(p.model.root, def.color);
        }
        g.fx.beam(start.clone().add(new THREE.Vector3(0, 1, 0)), dest.clone().add(new THREE.Vector3(0, 1, 0)), def.color, 0.12, 0.3);
        p.pos.copy(dest);
        p.yaw = Math.atan2(dir.x, dir.z);
        p.iframes = 0.6;
        g.combat.dodgeStarted();
        if (p.has("rq_quantum")) {
          g.combat.counter = 1.5;
          const seg = dest.clone().sub(start);
          for (const a of g.targets()) {
            const t = Math.max(0, Math.min(1, a.pos.clone().sub(start).dot(seg) / Math.max(0.01, seg.lengthSq())));
            if (start.clone().addScaledVector(seg, t).distanceTo(a.pos) < a.radius + 1.8) g.combat.hitActor(a, 40 * power, { stagger: 30 });
          }
        }
        if (target && target.pos.distanceTo(p.pos) < 8) p.yaw = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
        g.audio.sfx("qdash");
        break;
      }
      case "timeslow": {
        this.timeSlow = (4 + rank) * (p.has("rq_time") ? 1.5 : 1);
        this.cast(STATIC_POSES.overdrive, 0.35);
        g.fx.ring(p.center, def.color, 1, 24, 0.8);
        g.fx.dome(p.pos.clone(), def.color, 20, this.timeSlow, undefined, 0.05);
        g.audio.sfx("timeslow");
        break;
      }
      case "shockwave": {
        this.cast({ ...STATIC_POSES.land, armL: [0, 0, 1.5], armR: [0, 0, -1.5] }, 0.35);
        const r = 9 + rank;
        g.fx.ring(p.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), def.color, 0.5, r, 0.45);
        g.fx.ring(p.center, "#ffffff", 0.5, r * 0.7, 0.35);
        g.fx.burst(p.center, def.color, 70, 18, 0.5, 0.18);
        g.combat.areaDamage(p.pos, r, 38 * power, { stagger: 55, knock: 17 });
        for (const c of g.world.crates) if (c.alive && c.mesh.position.distanceTo(p.pos) < r) g.combat.smashCrate(c);
        g.fx.addShake(0.6);
        g.audio.sfx("shockwave");
        break;
      }
      case "pull": {
        const at = target && target.pos.distanceTo(p.pos) < 26 ? target.pos.clone() : p.pos.clone().addScaledVector(p.forward, 8);
        this.cast(STATIC_POSES.cast, 0.45);
        this.fields.push({ pos: at, radius: 12 * grav, time: 1.1, dps: 14 * power, tick: 0, color: def.color, launchAtEnd: true });
        g.fx.dome(at.clone().add(new THREE.Vector3(0, 1.5, 0)), def.color, 2.5, 1.1, undefined, 0.3);
        g.audio.sfx("gravity");
        break;
      }
      case "barrier": {
        g.combat.barrier = (70 + rank * 45) * (p.has("df_barrier") ? 1.6 : 1) * (p.stats.power / 100);
        g.combat.barrierTime = 10;
        this.cast(STATIC_POSES.guard, 0.25);
        g.fx.dome(p.center, def.color, 1.4, 10, () => p.center, 0.1);
        g.audio.sfx("barrier");
        break;
      }
      case "slam": {
        this.cast({ ...STATIC_POSES.land, armL: [-1, 0, 0.6], armR: [-1, 0, -0.6] }, 0.45);
        const r = 11 * grav;
        g.fx.ring(p.pos.clone().add(new THREE.Vector3(0, 5, 0)), def.color, r, 1, 0.3);
        for (const a of g.targets()) {
          if (a.pos.distanceTo(p.pos) > r + a.radius) continue;
          g.fx.beam(a.pos.clone().add(new THREE.Vector3(0, 9, 0)), a.pos.clone(), def.color, 0.7, 0.35);
          a.vel.y = -30;
          g.combat.hitActor(a, 55 * power, { stagger: 90 });
        }
        g.schedule(0.2, () => {
          g.fx.ring(p.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), def.color, 1, r, 0.4);
          g.fx.addShake(0.8);
          g.audio.sfx("explosion");
        });
        g.audio.sfx("gravity");
        break;
      }
      case "stasis": {
        const dur = (3 + rank) * (p.has("rq_time") ? 1.5 : 1);
        this.cast(STATIC_POSES.cast, 0.4);
        g.fx.ring(p.center, def.color, 1, 18, 0.5);
        for (const a of g.targets()) {
          if (a.pos.distanceTo(p.pos) > 18 + a.radius) continue;
          a.freeze(a.isBoss ? dur * 0.3 : dur);
          g.fx.dome(a.aimPoint(), def.color, a.radius * 2, a.isBoss ? dur * 0.3 : dur, undefined, 0.18);
        }
        g.audio.sfx("timeslow");
        break;
      }
      case "singularity": {
        const at = target && target.pos.distanceTo(p.pos) < 30 ? target.pos.clone() : p.pos.clone().addScaledVector(p.forward, 10);
        this.cast(STATIC_POSES.cast, 0.5);
        this.addField(at, 13 * grav, 5 + rank, 24 * power, def.color);
        g.audio.sfx("gravity");
        break;
      }
      case "overdrive": {
        this.overdrive = 9 + rank * 2 + (p.has("rq_nova") ? 4 : 0);
        this.cast(STATIC_POSES.overdrive, 0.5);
        g.fx.ring(p.pos.clone(), def.color, 0.5, 6, 0.5);
        g.fx.burst(p.center, def.color, 80, 12, 0.7, 0.18, -4);
        g.audio.sfx("overdrive");
        break;
      }
      case "nova": {
        this.cast(STATIC_POSES.overdrive, 1.5);
        p.iframes = 2.4;
        g.slowmo(0.2, 1.6);
        g.finisherCam = 1.6;
        g.fx.dome(p.center, def.color, 3, 1.3, () => p.center, 0.35);
        g.audio.sfx("overdrive");
        g.schedule(1.2, () => {
          g.fx.ring(p.center, "#ffffff", 1, 34, 0.9);
          g.fx.ring(p.center, def.color, 1, 30, 0.7, true);
          g.fx.burst(p.center, def.color, 260, 34, 1.1, 0.3, 2);
          g.fx.dome(p.center, def.color, 26, 0.5, undefined, 0.2);
          g.fx.addShake(1.2);
          g.combat.areaDamage(p.pos, 30, 220 * power, { stagger: 200, knock: 14 });
          g.combat.clearProjectiles();
          g.screenFlash = 1;
          g.audio.sfx("nova");
          g.input.vibrate(1, 600);
        });
        break;
      }
    }
  }

  addField(pos: THREE.Vector3, radius: number, time: number, dps: number, color: string) {
    this.fields.push({ pos, radius, time, dps, tick: 0, color });
    this.g.fx.dome(pos.clone().add(new THREE.Vector3(0, 1.5, 0)), color, 3, time, undefined, 0.28);
  }

  update(dt: number) {
    const g = this.g;
    for (const k of Object.keys(this.cooldowns)) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.timeSlow = Math.max(0, this.timeSlow - dt);
    if (this.overdrive > 0) {
      this.overdrive -= dt;
      if (Math.random() < 0.5) g.fx.burst(g.player.center, "#ff4fd8", 2, 2, 0.5, 0.12, -6);
    }
    this.fields = this.fields.filter((f) => {
      f.time -= dt;
      f.tick -= dt;
      const c = f.pos.clone().add(new THREE.Vector3(0, 1.5, 0));
      for (const a of g.targets()) {
        const d = Math.hypot(a.pos.x - f.pos.x, a.pos.z - f.pos.z);
        if (d > f.radius + a.radius) continue;
        if (!a.isBoss) {
          a.pos.x += (f.pos.x - a.pos.x) * Math.min(1, dt * 2.6);
          a.pos.z += (f.pos.z - a.pos.z) * Math.min(1, dt * 2.6);
          a.stun(0.2);
        }
        if (f.tick <= 0) g.combat.hitActor(a, f.dps * 0.4, { stagger: 8, noCrit: true, color: f.color });
      }
      for (const cr of g.world.crates) if (cr.alive && cr.mesh.position.distanceTo(c) < f.radius) cr.mesh.position.lerp(c, Math.min(1, dt * 1.8));
      if (f.tick <= 0) f.tick = 0.4;
      const a = Math.random() * Math.PI * 2;
      g.fx.burst(new THREE.Vector3(c.x + Math.cos(a) * f.radius * 0.6, c.y + (Math.random() - 0.5) * 3, c.z + Math.sin(a) * f.radius * 0.6), f.color, 2, 1, 0.4, 0.16, 0);
      if (f.time <= 0) {
        if (f.launchAtEnd) {
          for (const e of g.targets()) if (e.pos.distanceTo(f.pos) < 5 + e.radius) g.combat.hitActor(e, f.dps * 2, { stagger: 40, launch: true });
          g.fx.ring(c, f.color, 0.5, 6, 0.35);
          g.audio.sfx("shockwave", 0.6);
        }
        for (const cr of g.world.crates) if (cr.alive && cr.mesh.position.distanceTo(c) < 3) g.combat.smashCrate(cr);
        return false;
      }
      return true;
    });
  }

  reset() {
    this.fields = [];
    this.timeSlow = 0;
    this.overdrive = 0;
    this.cooldowns = {};
  }
}
