import * as THREE from 'three';
import { Actor, type Host } from './actor';
import { buildCreature } from '../models/creatures';
import type { CreatureDef } from '../data/creatures';
import { liquidAt, ARENA_ORIGIN } from '../world/terrain';

export type AiState = 'sleep' | 'idle' | 'roam' | 'feed' | 'patrol' | 'search' | 'chase' | 'attack' | 'flee' | 'return' | 'hunt' | 'shelter';

export class Enemy extends Actor {
  def: CreatureDef;
  rare: boolean;
  state: AiState = 'idle';
  stateT = 0;
  home = new THREE.Vector3();
  goal = new THREE.Vector3();
  atkCd = 1;
  aggro = false;
  provoked = false;
  prey: Actor | null = null;
  hunger = 10 + Math.random() * 30;
  private didHit = false;
  private lodAcc = 0;
  private warn = 0;
  atkMult = 1;

  constructor(def: CreatureDef, x: number, z: number, level: number, rare = false) {
    super(buildCreature(def, rare));
    this.def = def;
    this.rare = rare;
    this.name = rare ? `Gilded ${def.name}` : def.name;
    this.level = level;
    const scale = (1 + Math.max(0, level - 4) * 0.035) * (rare ? 1.8 : 1);
    this.hp = this.maxHp = Math.round(def.hp * scale);
    this.atkMult = 1 + Math.max(0, level - 4) * 0.018;
    this.radius = (def.body === 'golem' ? 0.75 : def.body === 'quad' ? 0.6 : 0.45) * def.size;
    this.height = (def.body === 'biped' || def.body === 'golem' ? 1.8 : 1.3) * def.size;
    this.poiseMax = 18 + def.size * 22 + (def.temper === 'elite' ? 50 : 0);
    this.weak = def.weak;
    this.resist = def.resist;
    this.corrupted = !!def.corrupted;
    this.pos.set(x, 0, z);
    this.home.copy(this.pos);
    this.goal.copy(this.pos);
    this.yaw = Math.random() * 6.28;
  }

  get hostile() { return this.def.temper === 'hostile' || this.def.temper === 'elite'; }

  alert(g: Host) {
    if (this.def.temper === 'passive') { this.set('flee', 5); return; }
    this.aggro = true;
    if (this.state !== 'attack') this.set('chase', 0);
    for (const a of g.actors) {
      if (a !== this && a instanceof Enemy && a.def.id === this.def.id && !a.aggro && a.alive && a.distTo(this.pos.x, this.pos.z) < 16) {
        a.aggro = true;
        a.set('chase', 0);
      }
    }
  }

  set(s: AiState, t: number) { this.state = s; this.stateT = t; this.didHit = false; }

  onDamaged(g: Host) {
    this.provoked = true;
    if (this.state === 'sleep') this.st.stun = 0;
    this.alert(g);
  }

  private aquatic() { return this.def.body === 'fish'; }

  moveToward(g: Host, tx: number, tz: number, speed: number, dt: number) {
    const dx = tx - this.pos.x, dz = tz - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.25) return true;
    this.face(tx, tz, dt, 8);
    const step = Math.min(d, speed * dt);
    const nx = this.pos.x + (dx / d) * step, nz = this.pos.z + (dz / d) * step;
    const h = g.ground(nx, nz, this.pos.y + 0.8);
    const liq = liquidAt(nx, nz);
    const arena = nx > ARENA_ORIGIN / 2;
    const blocked =
      (!arena && h - this.pos.y > 0.3 + step * 1.6) ||
      (!arena && this.pos.y - h > 4 && this.def.body !== 'bird' && this.def.body !== 'wisp') ||
      (liq?.kind === 'lava' && h < liq.level) ||
      (this.aquatic() ? !liq || h > liq.level - 0.8 : !!liq && h < liq.level - 1.2 && this.def.body !== 'bird' && this.def.body !== 'wisp') ||
      (this.hostile && g.inSanctuary(nx, nz));
    if (blocked) { this.goal.copy(this.home); if (this.state === 'flee') this.yaw += 2; return false; }
    this.pos.x = nx; this.pos.z = nz;
    this.moveSpeed = speed;
    return false;
  }

  private wander(g: Host, dt: number, radius: number) {
    if (this.moveToward(g, this.goal.x, this.goal.z, this.def.speed * 0.28, dt) || this.stateT <= 0) {
      const a = Math.random() * 6.28, r = Math.random() * radius;
      this.goal.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
      this.stateT = 3 + Math.random() * 5;
    }
  }

  private idleChoice(g: Host) {
    const night = g.isNight();
    const sleepy = this.def.nocturnal ? !night : night;
    const r = Math.random();
    const wet = g.weatherNow() === 'storm' || g.weatherNow() === 'rain';
    if (wet && this.def.temper === 'passive') this.set('shelter', 8);
    else if (sleepy && r < 0.4) this.set('sleep', 10 + Math.random() * 15);
    else if (r < 0.55) this.set(this.def.temper === 'elite' || this.def.body === 'biped' ? 'patrol' : 'roam', 6);
    else if (r < 0.78 && (this.def.body === 'quad' || this.def.body === 'bird')) this.set('feed', 3 + Math.random() * 4);
    else this.set('idle', 2 + Math.random() * 3);
  }

  update(g: Host, dt: number) {
    if (!this.alive) {
      this.deadT += dt;
      this.anim = 'dead';
      this.animPhase = Math.min(1, this.deadT * 1.5);
      this.moveSpeed = 0;
      if (this.deadT > 2.5) this.pos.y -= dt * 0.5;
      if (this.deadT > 4) this.remove = true;
      this.sync(g.time, dt);
      return;
    }
    const p = g.player.pos;
    const dist = this.distTo(p.x, p.z);
    // Level of detail: distant creatures tick slowly and are not animated.
    if (dist > 65) {
      this.rig.root.visible = dist < 110;
      this.lodAcc += dt;
      if (this.lodAcc < 0.5) return;
      dt = this.lodAcc;
      this.lodAcc = 0;
    } else this.rig.root.visible = true;

    this.tickStatus(g, dt);
    this.stateT -= dt;
    this.atkCd -= dt;
    this.hunger -= dt;
    this.moveSpeed = 0;

    this.pos.x += this.knock.x * dt; this.pos.z += this.knock.z * dt;
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 7));

    if (this.disabled) {
      this.anim = 'stagger';
      if (this.state === 'attack') this.set('chase', 0);
    } else {
      this.think(g, dt, dist);
    }

    g.phys.resolveCircle(this.pos, this.radius);
    if (this.aquatic()) this.pos.y = -0.55;
    else {
      const h = g.ground(this.pos.x, this.pos.z, this.pos.y + 1.2);
      const liq = liquidAt(this.pos.x, this.pos.z);
      const target = liq && h < liq.level - 0.9 ? liq.level - 0.9 : h;
      this.pos.y = Math.abs(this.pos.y - target) > 3 ? target : this.pos.y + (target - this.pos.y) * Math.min(1, dt * 14);
    }
    if (dist <= 110) this.sync(g.time, Math.min(dt, 0.05));
  }

  private think(g: Host, dt: number, dist: number) {
    const def = this.def, p = g.player.pos;
    const night = g.isNight();
    const weather = g.weatherNow();
    let sight = def.sight * (night ? (def.nocturnal ? 1.45 : 0.75) : 1) * (weather === 'fog' || weather === 'snow' ? 0.7 : weather === 'storm' ? 0.75 : 1);
    if (this.state === 'sleep') sight *= 0.35;
    const speed = def.speed * (def.nocturnal && night ? 1.15 : 1);
    const heard = g.time - g.noiseAt.t < 0.6 && this.distTo(g.noiseAt.x, g.noiseAt.z) < 20;
    const playerValid = g.player.alive && !g.inSanctuary(p.x, p.z) && Math.abs(p.y - this.pos.y) < 9;

    // Shadow confusion: lash out at the nearest other creature.
    if (this.st.confuse > 0) {
      const other = g.actors.find((a) => a !== this && a.alive && a.distTo(this.pos.x, this.pos.z) < 9);
      if (other) this.fight(g, dt, other, speed);
      else this.wander(g, dt, 5);
      this.anim = this.state === 'attack' ? 'attack' : 'idle';
      return;
    }

    if (def.temper === 'passive') {
      if (playerValid && (dist < sight * 0.55 || (heard && dist < sight)) && this.state !== 'flee') this.set('flee', 4);
    } else if (def.temper === 'neutral') {
      if (!this.aggro && playerValid && dist < sight * 0.6) {
        this.warn += dt;
        this.face(p.x, p.z, dt);
        if (this.warn > 0.1 && this.warn - dt <= 0.1) g.audio.play('growl', 1 - dist / 30);
        if (this.warn > 2.5) this.alert(g);
      } else this.warn = 0;
    } else if (!this.aggro && playerValid) {
      if (dist < sight) { this.alert(g); g.audio.play('growl', 0.8); }
      else if (heard && this.state !== 'search') { this.goal.set(g.noiseAt.x, 0, g.noiseAt.z); this.set('search', 6); }
    }

    // Ecosystem: predators hunt wildlife, goblins and beasts clash.
    if (!this.aggro && this.hunger <= 0 && (def.faction === 'beast' || def.faction === 'goblin') && this.state !== 'hunt') {
      this.hunger = 25 + Math.random() * 30;
      this.prey = g.actors.find((a) => a instanceof Enemy && a !== this && a.alive && a.distTo(this.pos.x, this.pos.z) < 22 && (a.def.temper === 'passive' && a.def.body === 'quad' || (def.faction === 'goblin' && a.def.faction === 'beast') || (def.faction === 'beast' && a.def.faction === 'goblin'))) ?? null;
      if (this.prey) this.set('hunt', 14);
    }

    if (this.aggro && this.def.temper !== 'passive') {
      const far = this.distTo(this.home.x, this.home.z) > 48 && this.pos.x < ARENA_ORIGIN / 2;
      if (!playerValid || far || dist > sight * 2.6) { this.aggro = false; this.set('return', 12); }
      else {
        this.fight(g, dt, null, speed);
        return;
      }
    }

    switch (this.state) {
      case 'flee': {
        const away = Math.atan2(this.pos.x - p.x, this.pos.z - p.z);
        this.moveToward(g, this.pos.x + Math.sin(away) * 6, this.pos.z + Math.cos(away) * 6, speed, dt);
        if (this.stateT <= 0 && dist > sight) { this.home.copy(this.pos); this.goal.copy(this.pos); this.set('idle', 2); }
        this.anim = 'idle';
        break;
      }
      case 'search':
        if (this.moveToward(g, this.goal.x, this.goal.z, speed * 0.55, dt)) this.yaw += dt * 2;
        this.anim = 'idle';
        if (this.stateT <= 0) this.set('return', 8);
        break;
      case 'return':
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.12 * dt);
        this.anim = 'idle';
        if (this.moveToward(g, this.home.x, this.home.z, speed * 0.5, dt) || this.stateT <= 0) { this.provoked = false; this.idleChoice(g); }
        break;
      case 'shelter': {
        const tx = this.home.x + 3, tz = this.home.z + 3;
        this.anim = this.moveToward(g, tx, tz, speed * 0.6, dt) ? 'sleep' : 'idle';
        if (this.stateT <= 0) this.idleChoice(g);
        break;
      }
      case 'hunt':
        if (!this.prey?.alive || this.stateT <= 0) { this.prey = null; this.set('feed', 4); break; }
        this.fight(g, dt, this.prey, speed * 0.9);
        break;
      case 'attack':
        // finishing an attack on another creature
        this.fight(g, dt, this.prey, speed);
        break;
      case 'sleep': this.anim = 'sleep'; if (this.stateT <= 0) this.idleChoice(g); break;
      case 'feed': this.anim = 'feed'; if (this.stateT <= 0) this.idleChoice(g); break;
      case 'roam': this.anim = 'idle'; this.wander(g, dt, 14); if (Math.random() < dt * 0.08) this.idleChoice(g); break;
      case 'patrol': {
        this.anim = 'idle';
        const a = Math.atan2(this.pos.x - this.home.x, this.pos.z - this.home.z) + 0.5;
        this.moveToward(g, this.home.x + Math.sin(a) * 9, this.home.z + Math.cos(a) * 9, speed * 0.3, dt);
        if (Math.random() < dt * 0.05) this.idleChoice(g);
        break;
      }
      default:
        this.anim = 'idle';
        if (this.stateT <= 0) this.idleChoice(g);
    }
    if (def.body === 'bird' && Math.random() < dt * 0.06 && dist < 25) g.audio.play('chirp', 0.6);
  }

  private fight(g: Host, dt: number, other: Actor | null, speed: number) {
    const def = this.def;
    const tp = other ? other.pos : g.player.pos;
    const d = this.distTo(tp.x, tp.z);
    const reach = def.range + (other ? other.radius : 0.4) + this.radius * 0.4;
    const ranged = def.attack === 'spit' || def.attack === 'bolt';
    if (this.state === 'attack') {
      const dur = def.attack === 'slam' ? 1.5 : def.temper === 'elite' ? 1.15 : 0.95;
      const t = 1 - this.stateT / dur;
      this.anim = 'attack';
      // the first 45% is a readable wind-up
      this.animPhase = Math.min(1, t);
      if (t < 0.4) this.face(tp.x, tp.z, dt, 9);
      if (!this.didHit && t >= 0.55) {
        this.didHit = true;
        const dmg = def.atk * this.atkMult * (this.rare ? 1.3 : 1) * (def.nocturnal && g.isNight() ? 1.2 : 1);
        if (ranged) {
          const from = this.center();
          const to = other ? other.center() : new THREE.Vector3(tp.x, tp.y + 1, tp.z);
          const dir = to.sub(from).normalize();
          g.shoot({ x: from.x, y: from.y, z: from.z, dx: dir.x, dy: dir.y, dz: dir.z, speed: 15, damage: dmg, friendly: false, color: def.attack === 'spit' ? 0x9cff4a : def.accent === 0x57150b ? 0xff7a2a : def.color, radius: 0.4, element: def.resist, life: 2 });
        } else {
          if (def.attack === 'slam') { g.vfx.ring(this.pos, 0xd8c6a0, 0.5, reach + 1); g.audio.play('slam', 0.7); }
          const near = this.distTo(tp.x, tp.z) < reach + 0.5;
          const facing = Math.cos(Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z) - this.yaw) > 0.2 || def.attack === 'slam';
          if (near && facing) {
            if (other) g.hurtActor(other, dmg * 0.8, this.pos);
            else g.hurtPlayer(dmg, this.pos, { attacker: this, knock: def.attack === 'slam' ? 9 : 3, element: def.resist });
          }
        }
        if (def.attack === 'charge') { this.knock.set(Math.sin(this.yaw) * 12, 0, Math.cos(this.yaw) * 12); }
      }
      if (this.stateT <= 0) { this.set('chase', 0); this.atkCd = (def.temper === 'elite' ? 0.9 : 1.4) + Math.random(); }
      return;
    }
    this.anim = 'idle';
    const want = ranged ? def.range * 0.8 : reach * 0.85;
    if (d > (ranged ? def.range : reach)) this.moveToward(g, tp.x, tp.z, speed, dt);
    else if (ranged && d < want * 0.5) {
      this.moveToward(g, this.pos.x * 2 - tp.x, this.pos.z * 2 - tp.z, speed * 0.7, dt);
      this.face(tp.x, tp.z, dt);
    } else this.face(tp.x, tp.z, dt);
    if (d <= (ranged ? def.range : reach) && this.atkCd <= 0) {
      const dur = def.attack === 'slam' ? 1.5 : def.temper === 'elite' ? 1.15 : 0.95;
      this.state = 'attack'; this.stateT = dur; this.didHit = false;
      if (!other) g.vfx.burst(new THREE.Vector3(this.pos.x, this.pos.y + this.height, this.pos.z), 0xff3344, 6, 1.5, 0.35, 0.35, 0);
    }
    // packs spread out around the target
    if (def.pack) for (const a of g.actors) {
      if (a === this || !(a instanceof Enemy) || !a.alive) continue;
      const sx = this.pos.x - a.pos.x, sz = this.pos.z - a.pos.z, s2 = sx * sx + sz * sz;
      if (s2 < 3 && s2 > 0.001) { this.pos.x += (sx / s2) * dt; this.pos.z += (sz / s2) * dt; }
    }
  }
}
