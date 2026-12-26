import * as THREE from 'three';
import { Actor, type Host } from './actor';
import { buildBoss } from '../models/creatures';
import { Geo, toonMat, sharedGlow } from '../models/toon';
import type { BossDef, AttackKind } from '../data/bosses';
import type { Rig } from '../models/humanoid';

/** Destructible battlefield element that armours the Elderwood Titan. */
export class Pillar extends Actor {
  constructor(x: number, y: number, z: number, hp: number) {
    const mat = toonMat();
    const root = new THREE.Group();
    root.add(new Geo().cyl(0x5a3d2a, 0.45, 0.8, 3, { p: [0, 1.5, 0] }, 7).cone(0x6d2f4a, 0.55, 1.2, { p: [0, 3.5, 0] }, 6).mesh(mat));
    root.add(new Geo().gem(0x7cff8a, 0.3, { p: [0, 2.6, 0.55] }).mesh(sharedGlow, false));
    super({ root, mat, animate() {} });
    this.pos.set(x, y, z);
    this.hp = this.maxHp = hp;
    this.radius = 0.8;
    this.height = 3.5;
    this.poiseMax = 1e9;
    this.name = 'Root Pillar';
  }
  update(g: Host, dt: number) {
    if (!this.alive) { this.remove = true; g.vfx.burst(this.center(), 0x8a6a40, 40, 7, 0.5, 0.9, -12, 1.4); g.shake(0.3); return; }
    this.tickStatus(g, dt);
    this.sync(g.time, dt);
  }
}

/** Illusion of the current boss. Striking it detonates it. */
export class Clone extends Actor {
  private t = 0;
  private boss: Boss;
  constructor(boss: Boss, x: number, z: number) {
    const rig: Rig = buildBoss(boss.def);
    super(rig);
    this.boss = boss;
    rig.mat.transparent = true;
    rig.mat.opacity = 0.75;
    if (rig.core) rig.core.visible = false;
    this.pos.set(x, boss.pos.y, z);
    this.hp = this.maxHp = 1;
    this.radius = boss.radius;
    this.height = boss.height;
    this.name = boss.name;
    this.poiseMax = 1e9;
  }
  protected baseEmissive(e: THREE.Color) { e.setRGB(0.08, 0, 0.15); }
  private burst(g: Host) {
    g.vfx.burst(this.center(), this.boss.def.accent, 40, 8, 0.5, 0.6, 0, 1);
    this.alive = false;
    this.remove = true;
  }
  onDeath(g: Host) {
    g.telegraph({ kind: 'circle', x: this.pos.x, z: this.pos.z, y: this.pos.y, r: 5, dur: 0.7, color: 0xb04bff, onFire: (inside) => { g.vfx.ring(this.pos, 0xb04bff, 1, 5); if (inside) g.hurtPlayer(this.boss.atk * 0.8, this.pos, { unblockable: true }); } });
    this.burst(g);
  }
  update(g: Host, dt: number) {
    if (!this.alive) return;
    this.tickStatus(g, dt);
    this.t += dt;
    const p = g.player.pos;
    this.face(p.x, p.z, dt);
    this.anim = this.t % 2.6 > 1.6 ? 'attack' : 'idle';
    this.rig.root.children.length && (this.animPhase = ((this.t % 2.6) - 1.6) / 1);
    if (Math.floor(this.t / 2.6) !== Math.floor((this.t - dt) / 2.6)) {
      const dir = new THREE.Vector3(p.x - this.pos.x, p.y + 1 - (this.pos.y + 2), p.z - this.pos.z).normalize();
      g.shoot({ x: this.pos.x, y: this.pos.y + 2, z: this.pos.z, dx: dir.x, dy: dir.y, dz: dir.z, speed: 14, damage: this.boss.atk * 0.35, friendly: false, color: this.boss.def.accent, radius: 0.5 });
    }
    if (this.t > 9 || !this.boss.alive) this.burst(g);
    this.sync(g.time, dt);
  }
}

type State = 'dormant' | 'intro' | 'idle' | 'attack' | 'recover' | 'phase' | 'dead';

export class Boss extends Actor {
  def: BossDef;
  state: State = 'dormant';
  t = 0;
  phase = 0;
  atk: number;
  home: THREE.Vector3;
  enraged = false;
  fightTime = 0;
  weakOpen = 0;
  airborne = 0;
  submerged = 0;
  pillars: Pillar[] = [];
  private kind: AttackKind = 'slam';
  private last: AttackKind | '' = '';
  private dur = 1;
  private recover = 1;
  private events: { at: number; fn: () => void }[] = [];
  private tick: ((dt: number, t: number) => void) | null = null;
  private lift = 0;

  constructor(def: BossDef, x: number, y: number, z: number, scale = 1) {
    super(buildBoss(def));
    this.def = def;
    this.name = def.name;
    this.level = def.level;
    this.hp = this.maxHp = Math.round(def.hp * scale);
    this.atk = def.atk * (1 + (scale - 1) * 0.5);
    this.radius = def.radius;
    this.height = def.size * (def.model === 'reaper' || def.model === 'seraph' || def.model === 'giant' ? 2 : def.model === 'devourer' ? 1 : 1.5);
    if (def.model === 'devourer') this.height = 10;
    this.poiseMax = 130 + def.hp * 0.035;
    this.weak = def.weak;
    this.resist = def.resist;
    this.corrupted = true;
    this.pos.set(x, y, z);
    this.home = this.pos.clone();
  }

  get armored() { return this.pillars.some((p) => p.alive); }
  get exposed() { return this.weakOpen > 0 || this.staggerT > 0; }
  get engaged() { return this.state !== 'dormant' && this.state !== 'dead'; }
  get phaseTitle() { return this.def.phases[this.phase].title; }
  get invulnerable() { return this.state === 'intro' || this.state === 'phase' || this.submerged > 0 || this.state === 'dormant'; }

  begin(g: Host) {
    if (this.state !== 'dormant') return;
    this.state = 'intro';
    this.t = 0;
    g.audio.play('roar');
    if (this.def.id === 'titan') {
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const x = this.home.x + Math.cos(a) * 14, z = this.home.z + Math.sin(a) * 14;
        const p = new Pillar(x, g.ground(x, z, this.home.y + 3), z, this.maxHp * 0.035);
        this.pillars.push(p);
        g.addActor(p);
      }
    }
  }

  reset(g: Host) {
    g.cancelTelegraphs(this);
    g.arenaMood(null);
    this.pillars.forEach((p) => (p.remove = true));
    this.pillars = [];
    this.pos.copy(this.home);
    this.hp = this.maxHp;
    this.state = 'dormant';
    this.phase = 0;
    this.fightTime = 0;
    this.enraged = false;
    this.poise = this.staggerT = this.airborne = this.submerged = this.weakOpen = this.lift = 0;
    this.events = [];
    this.tick = null;
    this.targetable = true;
    Object.assign(this.st, { burn: 0, frozen: 0, stun: 0, wet: 0, confuse: 0, weaken: 0 });
  }

  protected baseEmissive(e: THREE.Color) {
    if (this.enraged) e.setRGB(0.28, 0.02, 0.02);
    else e.setRGB(0, 0, 0);
  }

  onStagger(g: Host) {
    this.events = [];
    this.tick = null;
    g.cancelTelegraphs(this);
    this.airborne = 0;
    this.state = 'recover';
    this.t = 0;
    this.recover = 0.5;
    g.message(`${this.name} is staggered! Weak point exposed.`);
  }

  onDeath(g: Host) {
    this.state = 'dead';
    this.deadT = 0;
    this.events = [];
    this.tick = null;
    g.cancelTelegraphs(this);
    g.arenaMood(null);
    this.pillars.forEach((p) => (p.remove = true));
  }

  update(g: Host, dt: number) {
    if (this.state === 'dead') {
      this.deadT += dt;
      this.anim = 'dead';
      this.animPhase = Math.min(1, this.deadT / 2);
      this.lift *= 1 - dt * 3;
      if (Math.random() < dt * 30) g.vfx.burst(this.center(), this.def.accent, 6, 5, 0.6, 1, 2, this.radius * 2);
      this.sync(g.time, dt);
      this.rig.root.position.y += this.lift - Math.max(0, this.deadT - 2) * 1.2;
      if (this.deadT > 5) this.remove = true;
      return;
    }
    this.tickStatus(g, dt);
    // Bosses shrug off hard crowd control quickly.
    this.st.frozen = Math.min(this.st.frozen, 1.2);
    this.st.stun = Math.min(this.st.stun, 0.5);
    this.st.confuse = 0;
    this.moveSpeed = 0;
    this.weakOpen -= dt;
    const p = g.player.pos;
    const d = this.distTo(p.x, p.z);

    if (this.state === 'dormant') {
      this.anim = 'sleep';
      if (this.def.model === 'reaper' || this.def.model === 'seraph' || this.def.model === 'giant') this.anim = 'idle';
      if (g.player.alive && d < 22 && Math.abs(p.y - this.home.y) < 8) this.begin(g);
    } else {
      this.fightTime += dt;
      if (Math.hypot(p.x - this.home.x, p.z - this.home.z) > 48 || !g.player.alive) { this.reset(g); g.message(`${this.name} returns to its lair.`); return; }
      if (!this.enraged && (this.fightTime > this.def.enrage || this.hp < this.maxHp * 0.12)) {
        this.enraged = true;
        g.audio.play('roar');
        g.message(`${this.name} is ENRAGED!`);
      }
    }

    const tempo = this.def.phases[this.phase].tempo * (this.enraged ? 1.3 : 1);
    if (this.staggerT > 0) {
      this.anim = 'stagger';
    } else if (this.st.frozen > 0) {
      // briefly frozen
    } else if (this.state === 'intro') {
      this.t += dt;
      this.anim = this.t > 1.2 ? 'telegraph' : 'idle';
      this.face(p.x, p.z, dt, 3);
      if (this.t > 3.2) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'phase') {
      this.t += dt;
      this.anim = 'telegraph';
      if (Math.random() < dt * 40) g.vfx.burst(this.center(), this.def.accent, 4, 6, 0.6, 0.6, 0, this.radius * 2);
      if (this.t > 2) { this.state = 'idle'; this.t = 0; }
    } else if (this.state === 'idle') {
      this.t += dt;
      const next = this.def.phases[this.phase + 1];
      if (next && this.hp < this.maxHp * next.at) {
        this.phase++;
        this.state = 'phase';
        this.t = 0;
        this.events = [];
        g.message(`Phase ${this.phase + 1}: ${next.title}`);
        g.audio.play('roar');
        g.shake(0.8);
        g.vfx.ring(this.pos, this.def.accent, 2, 26, 0.8);
        if (d < 10) g.playerPush(((p.x - this.pos.x) / (d || 1)) * 16, ((p.z - this.pos.z) / (d || 1)) * 16);
        if (this.def.tier === 'world') g.arenaMood([0x2a0a40, 0x40081c, 0x120028, 0x500010][this.phase % 4]);
      } else {
        this.anim = 'idle';
        this.face(p.x, p.z, dt, 5);
        const reach = this.radius + 3;
        if (d > reach) {
          const sp = this.def.speed * tempo;
          this.pos.x += ((p.x - this.pos.x) / d) * sp * dt;
          this.pos.z += ((p.z - this.pos.z) / d) * sp * dt;
          this.moveSpeed = sp;
        }
        if (this.t > 1.1 / tempo) this.startAttack(g, tempo);
      }
    } else if (this.state === 'attack') {
      this.t += dt;
      while (this.events.length && this.events[0].at <= this.t) this.events.shift()!.fn();
      this.tick?.(dt, this.t);
      if (this.t >= this.dur) { this.state = 'recover'; this.t = 0; this.tick = null; this.airborne = 0; this.submerged = 0; this.targetable = true; }
    } else if (this.state === 'recover') {
      this.t += dt;
      this.anim = 'idle';
      if (this.t >= this.recover / tempo) { this.state = 'idle'; this.t = 0; }
    }

    // keep inside the arena
    const hx = this.pos.x - this.home.x, hz = this.pos.z - this.home.z, hd = Math.hypot(hx, hz);
    if (hd > 24) { this.pos.x = this.home.x + (hx / hd) * 24; this.pos.z = this.home.z + (hz / hd) * 24; }
    this.pos.y = Math.max(g.ground(this.pos.x, this.pos.z, this.home.y + 3), this.def.id === 'leviathan' || this.def.id === 'colossus' ? -0.9 : -99);
    const wantLift = this.airborne > 0 ? 8 : this.submerged > 0 ? -7 : 0;
    this.lift += (wantLift - this.lift) * Math.min(1, dt * 4);
    if (this.airborne > 0) { this.anim = 'jump'; }
    this.sync(g.time, dt);
    this.rig.root.position.y += this.lift;
    this.rig.root.visible = this.lift > -5.5;
    if (this.rig.core) {
      const s = (this.def.model === 'titan' ? 1.3 : 1) * (this.exposed ? 1.6 + Math.sin(g.time * 12) * 0.3 : this.armored ? 0.6 : 1);
      this.rig.core.scale.setScalar(s);
    }
    if (this.armored && Math.random() < dt * 8) g.vfx.burst(this.center(), 0x7cff8a, 1, 2, 0.3, 0.7, 1, this.radius * 2);
  }

  /** Melee reach check in 3D: airborne bosses cannot be hit by ground swings. */
  get elevation() { return this.lift; }

  private startAttack(g: Host, tempo: number) {
    const pool = this.def.phases[this.phase].attacks.filter((a) => a !== this.last);
    let kind = pool[Math.floor(Math.random() * pool.length)];
    const p = g.player.pos;
    const d = this.distTo(p.x, p.z);
    if ((kind === 'slam' || kind === 'cone') && d > 14) kind = 'charge';
    this.kind = this.last = kind;
    this.state = 'attack';
    this.t = 0;
    this.events = [];
    this.tick = null;
    this.recover = 1.1;
    this.anim = 'telegraph';
    g.audio.play('warn');
    const w = 1.15 / tempo;
    const dmg = this.atk * (this.enraged ? 1.25 : 1);
    const col = this.def.accent;
    const self = this;
    const y = () => g.ground(this.pos.x, this.pos.z, this.home.y + 3);
    const at = (time: number, fn: () => void) => { this.events.push({ at: time, fn }); this.events.sort((a, b) => a.at - b.at); };
    const strike = (dur = 0.5) => {
      let k = 0;
      self.anim = 'attack';
      self.tick = (dt) => { k += dt; self.anim = 'attack'; self.animPhase = Math.min(1, 0.45 + k / dur); };
    };
    const circle = (x: number, z: number, r: number, dur: number, mult: number, onFire?: () => void) =>
      g.telegraph({ kind: 'circle', x, z, y: g.ground(x, z, this.home.y + 3), r, dur, owner: this, onFire: (inside) => {
        const c = new THREE.Vector3(x, g.ground(x, z, this.home.y + 3), z);
        g.vfx.ring(c, col, r * 0.3, r * 1.1);
        g.vfx.burst(c, col, 18, 8, 0.5, 0.6, -10, r);
        g.vfx.pillar(c, col, r * 0.5, 5, 0.4);
        if (inside) g.hurtPlayer(dmg * mult, c, { knock: 8, attacker: self, element: self.def.element });
        onFire?.();
      } });
    const aim = () => Math.atan2(g.player.pos.x - this.pos.x, g.player.pos.z - this.pos.z);
    const volley = (n: number, spread: number, speed: number, mult: number, offset = 0) => {
      const base = aim() + offset;
      const ty = (g.player.pos.y + 1 - (y() + 2.2)) / Math.max(6, this.distTo(g.player.pos.x, g.player.pos.z));
      for (let i = 0; i < n; i++) {
        const a = base + (n === 1 ? 0 : (i / (n - 1) - 0.5) * spread);
        g.shoot({ x: this.pos.x + Math.sin(a) * this.radius, y: y() + 2.2 + Math.max(0, this.lift), z: this.pos.z + Math.cos(a) * this.radius, dx: Math.sin(a), dy: ty - Math.max(0, this.lift) / 18, dz: Math.cos(a), speed, damage: dmg * mult, friendly: false, color: col, radius: 0.55, life: 3, element: this.def.element });
      }
      g.audio.play('cast');
    };

    switch (kind) {
      case 'slam': {
        this.dur = w + 0.6;
        const wings = this.def.model === 'dragon' || this.def.model === 'roc';
        const r = 5 + this.radius * (wings ? 2.2 : 1.3);
        if (wings) g.message('Wing Buffet!');
        circle(this.pos.x, this.pos.z, r, w, 1.3, () => {
          g.shake(0.7);
          g.audio.play(wings ? 'wind' : 'slam');
          const dx = g.player.pos.x - this.pos.x, dz = g.player.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1;
          if (wings && l < r) g.playerPush((dx / l) * 24, (dz / l) * 24);
        });
        at(w - 0.15, () => strike(0.4));
        at(w + 0.1, () => { this.weakOpen = 2.6; });
        this.recover = 1.8;
        break;
      }
      case 'targets': {
        const n = 3 + this.phase + (this.def.tier === 'world' ? 2 : 0);
        this.dur = w + n * 0.34 + 0.2;
        for (let i = 0; i < n; i++) at(i * 0.34, () => { g.audio.play('warn', 0.6); circle(g.player.pos.x + (Math.random() - 0.5) * 2, g.player.pos.z + (Math.random() - 0.5) * 2, 3, w * 0.85, 0.85, () => g.audio.play('slam', 0.4)); });
        break;
      }
      case 'cone': {
        this.dur = w + 0.9;
        this.face(p.x, p.z, 1, 10);
        const yaw = this.yaw;
        const len = 13 + this.radius;
        g.telegraph({ kind: 'cone', x: this.pos.x, z: this.pos.z, y: y(), r: len, yaw, width: 1.25, dur: w, owner: this, onFire: (inside) => {
          g.audio.play(this.def.element === 'ice' ? 'ice' : this.def.element === 'shadow' ? 'shadow' : 'fire');
          for (let i = 3; i < len; i += 1.3) for (const s of [-0.4, 0, 0.4]) g.vfx.burst(new THREE.Vector3(this.pos.x + Math.sin(yaw + s) * i, y() + 1, this.pos.z + Math.cos(yaw + s) * i), col, 3, 3, 0.8, 0.6, 2, 1.2);
          if (inside) g.hurtPlayer(dmg * 1.15, this.pos, { knock: 7, attacker: self, element: self.def.element });
        } });
        at(w - 0.1, () => strike(0.8));
        break;
      }
      case 'charge': {
        this.dur = w + 0.75;
        this.face(p.x, p.z, 1, 10);
        const yaw = this.yaw, len = Math.min(34, d + 8);
        const sx = this.pos.x, sz = this.pos.z;
        g.telegraph({ kind: 'line', x: sx, z: sz, y: y(), r: len, yaw, width: this.radius * 2.4, dur: w, owner: this, onFire: (inside) => {
          g.shake(0.4);
          g.audio.play('heavySwing');
          if (inside) g.hurtPlayer(dmg * 1.2, this.pos, { knock: 12, attacker: self });
        } });
        at(w, () => {
          let k = 0;
          this.tick = (dt) => {
            k = Math.min(1, k + dt / 0.35);
            this.anim = 'attack'; this.animPhase = 0.45 + k * 0.55;
            this.pos.x = sx + Math.sin(yaw) * len * k; this.pos.z = sz + Math.cos(yaw) * len * k;
            g.vfx.burst(this.pos, col, 3, 4, 0.6, 0.5, 0, this.radius);
          };
        });
        this.recover = 1.6;
        if (this.def.id === 'behemoth') at(w + 0.5, () => { this.weakOpen = 2.2; });
        break;
      }
      case 'ring': {
        const waves = 1 + Math.min(2, this.phase);
        this.dur = w + waves * 0.8 + 0.4;
        for (let i = 0; i < waves; i++) at(w * 0.8 + i * 0.8, () => {
          strike(0.4);
          g.audio.play('slam');
          g.shake(0.3);
          g.zone({ x: this.pos.x, z: this.pos.z, r: this.radius, dur: 26 / 12, interval: 0, damage: dmg * 0.9, friendly: false, color: col, grow: 12, owner: this });
        });
        if (this.phase === 0) g.message('Jump over the shockwave!');
        break;
      }
      case 'volley': {
        this.dur = w + 1.6;
        const spiral = this.def.model === 'seraph' || this.def.tier === 'world';
        const waves = 3 + this.phase;
        for (let i = 0; i < waves; i++) at(w * 0.6 + i * 0.35, () => volley(spiral ? 12 : 5 + this.phase, spiral ? Math.PI * 1.85 : 1.2, 13, 0.55, spiral ? i * 0.23 : (i % 2) * 0.14));
        break;
      }
      case 'teleport': {
        this.dur = w + 0.9;
        g.vfx.burst(this.center(), col, 30, 6, 0.6, 0.5, 0, 2);
        this.submerged = 1;
        this.targetable = false;
        const tx = p.x, tz = p.z;
        circle(tx, tz, 4.5, w, 1.25, () => g.audio.play('shadow'));
        at(w, () => { this.submerged = 0; this.targetable = true; this.lift = 0; this.pos.x = tx + 1.5; this.pos.z = tz + 1.5; this.face(tx, tz, 1, 10); strike(0.4); g.vfx.burst(this.center(), col, 30, 7, 0.6, 0.5, 0, 2); });
        break;
      }
      case 'clones': {
        this.dur = 1.4;
        g.message('Find the true one — its core still glows.');
        g.vfx.burst(this.center(), col, 40, 8, 0.6, 0.7, 0, 2);
        const slot = Math.floor(Math.random() * 3);
        const base = Math.random() * 6.28;
        for (let i = 0; i < 3; i++) {
          const a = base + (i * Math.PI * 2) / 3;
          const x = this.home.x + Math.cos(a) * 11, z = this.home.z + Math.sin(a) * 11;
          if (i === slot) { this.pos.x = x; this.pos.z = z; }
          else g.addActor(new Clone(this, x, z));
        }
        at(0.9, () => volley(3, 0.6, 14, 0.5));
        break;
      }
      case 'summon': {
        this.dur = 1.6;
        at(0.9, () => {
          const alive = g.actors.filter((a) => a.alive && a !== this).length;
          for (let i = 0; i < Math.min(3, 5 - alive); i++) {
            const a = Math.random() * 6.28;
            g.spawnCreature(this.def.summon ?? 'wolf', this.pos.x + Math.cos(a) * 7, this.pos.z + Math.sin(a) * 7, { aggro: true });
            g.vfx.pillar(new THREE.Vector3(this.pos.x + Math.cos(a) * 7, y(), this.pos.z + Math.sin(a) * 7), col, 1, 6);
          }
          g.audio.play('roar', 0.6);
        });
        break;
      }
      case 'pull': {
        this.dur = 3.6;
        g.message('Gravity surges — sprint away, then dodge!');
        this.tick = (dt, t) => {
          this.anim = t < 2.8 ? 'telegraph' : 'attack';
          this.animPhase = Math.min(1, (t - 2.4));
          if (t < 2.8) {
            const dx = this.pos.x - g.player.pos.x, dz = this.pos.z - g.player.pos.z, l = Math.hypot(dx, dz) || 1;
            g.playerPush((dx / l) * 16 * dt, (dz / l) * 16 * dt);
            const a = Math.random() * 6.28, r = 6 + Math.random() * 10;
            g.vfx.burst(new THREE.Vector3(this.pos.x + Math.cos(a) * r, y() + 1, this.pos.z + Math.sin(a) * r), col, 2, 0.5, 0.5, 0.5, 0);
          }
        };
        // the Arbiter inverts gravity: hero floats helplessly high, then the well collapses
        if (this.def.model === 'seraph') at(0.4, () => { g.message('Gravity inverts!'); g.playerLaunch(); });
        at(1.6, () => circle(this.pos.x, this.pos.z, 7 + this.radius, 1.2, 1.4, () => { g.shake(0.8); g.audio.play('slam'); this.weakOpen = 3; }));
        this.recover = 1.8;
        break;
      }
      case 'hazard': {
        this.dur = 2;
        at(0.6, () => {
          strike(0.6);
          for (let i = 0; i < 5 + this.phase; i++) {
            const a = Math.random() * 6.28, r = Math.random() * 20;
            const x = i === 0 ? g.player.pos.x : this.home.x + Math.cos(a) * r, z = i === 0 ? g.player.pos.z : this.home.z + Math.sin(a) * r;
            g.zone({ x, z, r: 3, dur: 8, interval: 0.6, damage: dmg * 0.25, friendly: false, color: col, delay: 1.1, owner: this, element: this.def.element });
          }
        });
        break;
      }
      case 'beam': {
        this.dur = w + 3;
        const dir = Math.random() < 0.5 ? 1 : -1;
        let a = aim() - dir * 1.4, hitCd = 0;
        g.message('A sweeping beam — jump it or stay behind it!');
        this.tick = (dt, t) => {
          this.anim = t < w ? 'telegraph' : 'attack';
          this.animPhase = 0.7;
          const live = t >= w;
          if (live) a += dir * dt * 1.5 * tempo;
          this.yaw = a;
          hitCd -= dt;
          for (let i = this.radius; i < 24; i += live ? 0.9 : 2.5) g.vfx.burst(new THREE.Vector3(this.pos.x + Math.sin(a) * i, y() + 0.7, this.pos.z + Math.cos(a) * i), live ? col : 0xff3030, 1, 0.3, live ? 0.7 : 0.25, live ? 0.14 : 0.05, 0, 0.1);
          if (!live || hitCd > 0) return;
          const q = g.player.pos;
          const da = Math.atan2(Math.sin(aim() - a), Math.cos(aim() - a));
          const pd = this.distTo(q.x, q.z);
          if (pd < 24 && Math.abs(da) * pd < 1.1 && q.y - g.ground(q.x, q.z, q.y) < 0.8) { hitCd = 1; g.hurtPlayer(dmg, this.pos, { knock: 8, attacker: self, element: self.def.element }); }
        };
        break;
      }
      case 'air': {
        this.dur = 7.5;
        this.airborne = 1;
        g.message(`${this.name} takes to the air — use ranged attacks or wait for the dive.`);
        at(1, () => volley(5, 1, 16, 0.6));
        at(2, () => circle(g.player.pos.x, g.player.pos.z, 3.5, 1, 0.9));
        at(2.8, () => volley(7, 1.5, 16, 0.6));
        at(3.6, () => circle(g.player.pos.x, g.player.pos.z, 3.5, 1, 0.9));
        at(4.4, () => circle(g.player.pos.x, g.player.pos.z, 3.5, 1, 0.9));
        this.tick = (dt, t) => { if (t < 5) { const a = t * 0.8; this.pos.x += (this.home.x + Math.cos(a) * 12 - this.pos.x) * dt * 2; this.pos.z += (this.home.z + Math.sin(a) * 12 - this.pos.z) * dt * 2; this.face(g.player.pos.x, g.player.pos.z, dt); } };
        at(5.2, () => {
          const tx = g.player.pos.x, tz = g.player.pos.z;
          const sx = this.pos.x, sz = this.pos.z;
          circle(tx, tz, 7, 1.3, 1.5, () => { g.shake(1); g.audio.play('slam'); });
          let k = 0;
          this.tick = (dt) => {
            k += dt;
            if (k > 1) { this.airborne = 0; const q = Math.min(1, (k - 1) / 0.3); this.pos.x = sx + (tx - sx) * q; this.pos.z = sz + (tz - sz) * q; }
          };
        });
        this.recover = 2;
        break;
      }
      case 'submerge': {
        this.dur = 5.5;
        this.submerged = 1;
        this.targetable = false;
        g.vfx.burst(this.center(), 0xbff4ff, 50, 8, 0.6, 0.8, -12, 3);
        g.audio.play('splash');
        g.message(`${this.name} dives beneath the surface!`);
        for (let i = 0; i < 3 + this.phase; i++) at(0.6 + i * 0.55, () => circle(g.player.pos.x, g.player.pos.z, 3.2, 0.9, 0.8, () => g.audio.play('splash')));
        at(3.4, () => {
          const tx = g.player.pos.x, tz = g.player.pos.z;
          this.pos.x = tx; this.pos.z = tz;
          circle(tx, tz, 6.5, 1.3, 1.4, () => { this.submerged = 0; this.targetable = true; this.lift = -2; g.shake(0.8); this.weakOpen = 3.5; strike(0.5); });
        });
        this.recover = 2;
        break;
      }
      case 'eclipse':
      case 'blizzard': {
        const ecl = kind === 'eclipse';
        const spots = g.safeSpots(this);
        this.dur = ecl ? 5.2 : 7;
        g.message(ecl ? 'TOTAL ECLIPSE — reach a pillar of light!' : 'BLIZZARD — huddle by the warm light!');
        g.audio.play(ecl ? 'shadow' : 'wind');
        let acc = 0;
        this.tick = (dt, t) => {
          this.anim = 'telegraph';
          for (const s of spots) if (Math.random() < dt * 14) g.vfx.burst(new THREE.Vector3(s.x, g.ground(s.x, s.z, this.home.y + 3) + 0.5, s.z), ecl ? 0xfff2b0 : 0xffb04a, 2, 1, 0.55, 1, 5, 4);
          if (Math.floor(t) !== Math.floor(t - dt)) for (const s of spots) { const c = new THREE.Vector3(s.x, g.ground(s.x, s.z, this.home.y + 3), s.z); g.vfx.ring(c, ecl ? 0xfff2b0 : 0xffb04a, 3.4, 3.6, 0.95); g.vfx.pillar(c, ecl ? 0xfff2b0 : 0xffb04a, 1.2, 8, 0.95); }
          if (Math.random() < dt * 60) g.vfx.burst(new THREE.Vector3(g.player.pos.x + (Math.random() - 0.5) * 20, g.player.pos.y + Math.random() * 5, g.player.pos.z + (Math.random() - 0.5) * 20), ecl ? 0x8a3ffc : 0xdff4ff, 2, 9, 0.4, 0.6, -2);
          const safe = spots.some((s) => Math.hypot(g.player.pos.x - s.x, g.player.pos.z - s.z) < 3.6);
          if (!ecl) {
            acc += dt;
            if (acc > 0.8 && t > 1.5) { acc = 0; if (!safe) g.hurtPlayer(dmg * 0.28, this.pos, { unblockable: true, dot: true, element: 'ice' }); }
          }
        };
        if (ecl) at(4.4, () => {
          strike(0.6);
          g.shake(1.2);
          g.audio.play('slam');
          g.vfx.ring(this.pos, col, 2, 34, 0.9);
          const safe = spots.some((s) => Math.hypot(g.player.pos.x - s.x, g.player.pos.z - s.z) < 3.8);
          if (!safe) g.hurtPlayer(dmg * 2.2, this.pos, { unblockable: true, knock: 10 });
          this.weakOpen = 5;
        });
        this.recover = 2;
        break;
      }
    }
  }

  get currentAttack() { return this.state === 'attack' ? this.kind : null; }
}
