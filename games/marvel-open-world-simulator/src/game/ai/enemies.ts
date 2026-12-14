// Enemy AI: patrol / detect / chase / ranged & melee / cover / dodge / retreat / reinforcements + streaming manager
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { Animator, buildHumanoid, type Rig, type Loc, disposeRig, Builder } from '../heroes/model';
import { bossUpdate, buildBossRig, BOSS_DEFS, type BossDef } from './bosses';
import { UG, type DistrictId } from '../config';
import type { SpawnPoint } from '../world/city';

export type EnemyType = 'gang' | 'merc' | 'soldier' | 'robot' | 'heavy' | 'elite' | 'boss';
export type DmgType = 'physical' | 'energy' | 'electric' | 'explosive' | 'lightning' | 'blade';
export type EState = 'patrol' | 'investigate' | 'combat' | 'cover' | 'retreat' | 'grabbed' | 'thrown';
export interface DealDmg { dir: THREE.Vector3; force: number; src: string; type: DmgType; stagger: number; crit: boolean; stun?: number; lift?: number }

interface RangedDef { dmg: number; rate: number; burst: number; cd: number; spread: number; speed: number; color: number; kind: 'bullet' | 'laser'; rmin: number; rmax: number; sfx: string }
export interface EnemyDef {
  name: string; hp: number; speed: number; scale: number; detect: number; xp: number; cash: number; radius: number; height: number; mass: number;
  ranged?: RangedDef; melee?: { dmg: number; range: number; windup: number; cd: number; knock: number };
  resist: Partial<Record<DmgType, number>>; stagger: number; cover?: boolean; grenade?: boolean; dodge?: number; deflect?: number; explode?: boolean; dash?: boolean;
}
export const ENEMY_DEFS: Record<Exclude<EnemyType, 'boss'>, EnemyDef> = {
  gang: { name: 'Street Thug', hp: 55, speed: 4.6, scale: 1, detect: 26, xp: 12, cash: 14, radius: 0.55, height: 1.8, mass: 1, melee: { dmg: 9, range: 2.1, windup: 0.5, cd: 1.3, knock: 6 }, ranged: { dmg: 5, rate: 3, burst: 2, cd: 1.6, spread: 0.07, speed: 50, color: 0xffd060, kind: 'bullet', rmin: 8, rmax: 22, sfx: 'enemyshot' }, resist: {}, stagger: 0 },
  merc: { name: 'Mercenary', hp: 90, speed: 5.0, scale: 1.02, detect: 34, xp: 20, cash: 26, radius: 0.55, height: 1.85, mass: 1.1, ranged: { dmg: 6, rate: 7, burst: 4, cd: 1.5, spread: 0.05, speed: 60, color: 0xffd060, kind: 'bullet', rmin: 10, rmax: 28, sfx: 'enemyshot' }, resist: {}, stagger: 0.1, cover: true, dodge: 0.25 },
  soldier: { name: 'Military Soldier', hp: 130, speed: 4.7, scale: 1.04, detect: 40, xp: 28, cash: 36, radius: 0.55, height: 1.85, mass: 1.2, ranged: { dmg: 8, rate: 8, burst: 5, cd: 1.4, spread: 0.04, speed: 65, color: 0xffe080, kind: 'bullet', rmin: 12, rmax: 32, sfx: 'enemyshot' }, resist: { physical: 0.9 }, stagger: 0.2, cover: true, grenade: true, dodge: 0.15 },
  robot: { name: 'Combat Robot', hp: 200, speed: 5.4, scale: 1.12, detect: 44, xp: 42, cash: 52, radius: 0.65, height: 2.0, mass: 1.7, ranged: { dmg: 11, rate: 1.6, burst: 2, cd: 1.1, spread: 0.03, speed: 42, color: 0xff3a2a, kind: 'laser', rmin: 10, rmax: 36, sfx: 'laser' }, resist: { energy: 0.5, electric: 2.2, lightning: 1.8 }, stagger: 0.35, explode: true },
  heavy: { name: 'Heavy Armor', hp: 560, speed: 2.9, scale: 1.3, detect: 36, xp: 85, cash: 95, radius: 0.85, height: 2.4, mass: 3.5, ranged: { dmg: 5, rate: 14, burst: 14, cd: 2.4, spread: 0.1, speed: 60, color: 0xffa030, kind: 'bullet', rmin: 8, rmax: 26, sfx: 'enemyshot' }, resist: { physical: 0.65, energy: 0.8, explosive: 1.3 }, stagger: 0.8, grenade: true },
  elite: { name: 'Elite Enforcer', hp: 400, speed: 7.2, scale: 1.12, detect: 42, xp: 110, cash: 130, radius: 0.6, height: 2.0, mass: 1.3, melee: { dmg: 22, range: 2.6, windup: 0.42, cd: 1.0, knock: 10 }, resist: { energy: 0.85 }, stagger: 0.5, deflect: 0.35, dash: true, dodge: 0.3 },
};

const skins = [0xe8c0a0, 0xc8946c, 0x8a5e3c, 0xf0d0b0];
const hoods = [0xb02a2a, 0x2a4ab0, 0x7a2ab0, 0xd0a020, 0x2a8a50, 0x404048];

function buildEnemyRig(type: Exclude<EnemyType, 'boss'>): Rig {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  let rig: Rig;
  switch (type) {
    case 'gang': rig = buildHumanoid({ scale: 1, skin: pick(skins), top: pick(hoods), bottom: 0x2a3550, boots: 0x222228, gloves: 0x222228, hair: { color: pick([0x222222, 0x6a4a2a, 0xaaaaaa]), kind: 'short' }, eye: 0x222233 }); break;
    case 'merc': rig = buildHumanoid({ scale: 1.02, cw: 1.05, skin: pick(skins), top: 0x4a5040, bottom: 0x3a3a30, boots: 0x1a1a1a, gloves: 0x222222, cowl: 0x20201e, eye: 0x222233, belt: 0x5a4a30 }); break;
    case 'soldier': rig = buildHumanoid({ scale: 1.04, cw: 1.08, skin: pick(skins), top: 0x5a6a48, bottom: 0x4e5c3e, boots: 0x2a2a22, gloves: 0x2a2a22, helmet: 0x4a5a3a, belt: 0x3a3a2a, eye: 0x222233 }); break;
    case 'robot': rig = buildHumanoid({ scale: 1.12, cw: 1.05, skin: 0x8a94a4, top: 0xaab4c4, bottom: 0x6e7888, boots: 0x4a5260, gloves: 0x4a5260, helmet: 0x8a94a4, visor: 0xff3030, belt: 0x4a5260, noFace: false }); break;
    case 'heavy': rig = buildHumanoid({ scale: 1.3, cw: 1.35, cd: 1.25, limb: 1.35, legLimb: 1.3, head: 0.9, shoulder: 1.4, skin: 0x6a6a72, top: 0x4a4e58, bottom: 0x3a3e48, boots: 0x2a2a30, gloves: 0x2a2a30, helmet: 0x3a3e48, visor: 0xffa030, belt: 0x8a6a20 }); break;
    case 'elite': rig = buildHumanoid({ scale: 1.12, cw: 1.02, skin: 0x333338, top: 0x16161c, bottom: 0x16161c, boots: 0x0a0a0e, gloves: 0xb01030, helmet: 0x1c1c24, visor: 0xff2060, belt: 0xb01030 }); break;
  }
  const b = rig.b;
  const gunMat = b.toon(0x2a2a30);
  if (type === 'gang') { // bat or pistol
    const g = new THREE.Group(); b.mk(new THREE.CylinderGeometry(0.035, 0.05, 0.8, 6), b.toon(0x8a5a30), g, 0, -0.4, 0); g.visible = true; rig.handR.add(g); rig.extras.weapon = g;
  } else if (type === 'merc' || type === 'soldier') {
    const g = new THREE.Group(); b.mk(new THREE.BoxGeometry(0.06, 0.7, 0.09), gunMat, g, 0, -0.35, 0); b.mk(new THREE.BoxGeometry(0.05, 0.2, 0.14), gunMat, g, 0, -0.1, 0); rig.handR.add(g); rig.extras.weapon = g;
  } else if (type === 'robot') {
    const g = new THREE.Group(); b.mk(new THREE.CylinderGeometry(0.06, 0.07, 0.5, 8), b.toon(0x4a5260), g, 0, -0.3, 0); b.mk(new THREE.SphereGeometry(0.05, 6, 6), b.glow(0xff3030), g, 0, -0.56, 0, 1, 1, 1, false); rig.handR.add(g); rig.extras.weapon = g;
  } else if (type === 'heavy') {
    const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.mk(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), gunMat, g, Math.cos(a) * 0.05, -0.45, Math.sin(a) * 0.05); } b.mk(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 8), gunMat, g, 0, -0.1, 0); rig.handR.add(g); rig.extras.weapon = g;
  } else if (type === 'elite') {
    const g = new THREE.Group(); b.mk(new THREE.BoxGeometry(0.05, 1.1, 0.03), b.addGlow(0xff2060), g, 0, -0.6, 0, 1, 1, 1, false); b.mk(new THREE.BoxGeometry(0.1, 0.15, 0.05), gunMat, g, 0, -0.05, 0); rig.handR.add(g); rig.extras.weapon = g;
  }
  return rig;
}

let NEXT_ID = 1;
export interface EGroup { id: number; spawnId: string | null; members: Enemy[]; alerted: boolean; reinforce: number; callT: number; }
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Vector3();
const lerpAng = (a: number, b: number, t: number) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Enemy {
  id = NEXT_ID++;
  type: EnemyType; def: EnemyDef; rig: Rig; anim: Animator; root: THREE.Group;
  pos: THREE.Vector3; vel = new THREE.Vector3(); knock = new THREE.Vector3(); wish = new THREE.Vector3();
  yaw = Math.random() * 6.28; vy = 0; onGround = true;
  hp: number; maxHp: number; state: EState = 'patrol'; t = 0; dead = false; deathT = 0;
  awareness = 0; sees = false; losT = 0; lastKnown = new THREE.Vector3(); hasLast = false; investigateT = 0;
  stun = 0; stagger = 0; atkCd = rnd(0.5, 1.5); windup = 0; windupMax = 0; burst = 0; burstT = 0; coverT = 0; coverPos: THREE.Vector3 | null = null; coverCd = 0; retreatT = 0; strafeDir = Math.random() < 0.5 ? 1 : -1; strafeT = 0; dodgeCd = 0; grenCd = rnd(3, 8);
  unstick = 0; stuckT = 0; lastPos = new THREE.Vector3(); dashT = 0; swingT = 0;
  group: EGroup | null = null; patrol: THREE.Vector3[] = []; pi = 0; pauseT = 0;
  melee: boolean; mission: string | null = null; boss: BossDef | null = null; bs: any = {};
  radius: number; height: number; lastHitT = -99; moraleChecked = false; floorY = 0; accum = 0; alt = false; fireAlt = false; shield = 0; maxShield = 0; far = false;
  hurtFlash = 0; marked = false; scanned = 0; tag = '';

  constructor(type: EnemyType, pos: THREE.Vector3, bossId?: string) {
    this.type = type;
    if (type === 'boss') {
      const bd = BOSS_DEFS[bossId!]; this.boss = bd;
      this.def = { name: bd.name, hp: bd.hp, speed: bd.speed, scale: bd.scale, detect: 120, xp: bd.xp, cash: bd.cash, radius: bd.radius, height: bd.height, mass: bd.mass, resist: bd.resist, stagger: 0.9 };
      this.rig = buildBossRig(bd);
      this.shield = this.maxShield = bd.shield ?? 0;
    } else {
      this.def = ENEMY_DEFS[type]; this.rig = buildEnemyRig(type);
    }
    this.root = this.rig.root;
    this.anim = new Animator(this.rig, type === 'boss' ? 'enemy' : type === 'gang' || type === 'merc' || type === 'soldier' ? 'enemy' : type);
    this.hp = this.maxHp = this.def.hp; this.radius = this.def.radius; this.height = this.def.height;
    this.pos = this.root.position; this.pos.copy(pos); this.lastPos.copy(pos);
    this.melee = !this.def.ranged || (type === 'gang' && Math.random() < 0.5);
    if (type === 'gang' && !this.melee) this.rig.extras.weapon.visible = true;
    this.root.traverse((o) => { o.castShadow = o.castShadow; });
  }
  center() { return _m.set(this.pos.x, this.pos.y + this.height * 0.55 + (this.boss?.float ?? 0), this.pos.z); }
  muzzle(out: THREE.Vector3) { this.rig.handR.getWorldPosition(out); out.y -= 0.02; return out; }

  alert(eng: Engine, loud = true) {
    if (this.state === 'combat' || this.dead || this.state === 'grabbed' || this.state === 'thrown') return;
    this.state = 'combat'; this.awareness = 1; this.atkCd = rnd(0.6, 1.4);
    if (loud) eng.audio.play('alert', this.pos, 0.6);
    if (this.group) { this.group.alerted = true; for (const m of this.group.members) if (m !== this && !m.dead && m.pos.distanceTo(this.pos) < 40) m.alert(eng, false); }
    eng.enemies.nearbyAlert(this.pos, 18, eng);
  }

  takeDamage(dmg: number, o: DealDmg, eng: Engine): number {
    if (this.dead) return 0;
    let mult = this.def.resist[o.type] ?? 1;
    if (this.boss && eng.time - this.lastHitT < 0) mult = 0;
    if (this.state === 'patrol' || this.state === 'investigate') { if (this.awareness < 0.6) mult *= o.src === 'widow' ? 2 : 1.4; }
    let amount = dmg * mult;
    if (this.def.deflect && o.type === 'energy' && Math.random() < this.def.deflect && !this.stun) { eng.fx.sparks(this.center(), 0xffffff, 8, 8); eng.audio.play('shield_hit', this.pos, 0.5); eng.fx.text(this.center(), 'DEFLECT', '#9ad', false); return 0; }
    if (this.shield > 0) { // boss shield absorbs
      const sh = Math.min(this.shield, amount * (o.type === 'electric' ? 4 : 1)); this.shield -= sh; amount = Math.max(0, amount - sh * (o.type === 'electric' ? 0.25 : 1));
      eng.fx.sparks(this.center(), 0x66ccff, 6, 7);
      if (this.shield <= 0) { eng.fx.shockwave(this.center(), 6, 0x66ccff, 0.5, { sphere: true }); eng.fx.text(this.center(), 'SHIELD DOWN', '#66ccff', true); eng.audio.play('shield_hit', this.pos, 1); }
    }
    this.hp -= amount; if (mult > 0) this.lastHitT = eng.time; this.hurtFlash = 0.15;
    if (amount > 0.5) eng.fx.text(this.center().clone().setY(this.pos.y + this.height + 0.3), String(Math.round(amount)), o.crit ? '#ffd23a' : amount > 60 ? '#ff8a3a' : '#ffffff', !!o.crit || amount > 80);
    eng.audio.play('hit', this.pos, 0.55);
    if (!this.boss) {
      if (this.state !== 'combat') this.alert(eng, false);
      // knockback by impact strength
      if (o.force > 0) { this.knock.copy(o.dir).setY(0).setLength(o.force / this.def.mass); if (o.lift || o.force > 14) { this.vy = (o.lift ?? o.force * 0.18) / Math.sqrt(this.def.mass); this.onGround = false; } }
      const st = o.stagger * (1 - this.def.stagger);
      if (st > 0.18) { this.stagger = Math.max(this.stagger, Math.min(1.4, st)); this.windup = 0; this.burst = 0; }
      if (o.stun) { this.stun = Math.max(this.stun, o.stun * (this.type === 'robot' ? 1.3 : 1)); this.windup = 0; this.burst = 0; }
      if (o.type === 'electric' && this.type === 'robot') this.stun = Math.max(this.stun, 3.5);
    } else if (o.stun && this.boss.stunnable) this.bs.stun = Math.max(this.bs.stun || 0, o.stun * 0.7);
    if (this.hp <= 0) this.die(o, eng);
    return amount;
  }

  die(o: DealDmg, eng: Engine) {
    this.dead = true; this.deathT = 0; this.hp = 0;
    this.knock.copy(o.dir).setY(0).setLength(Math.max(3, o.force / this.def.mass));
    if (this.type === 'robot' || this.boss) {
      const p = this.center().clone();
      eng.fx.explosion(p, this.boss ? 10 : 3.5, 0xff9040); eng.audio.play('explosion', p, 1);
      if (!this.boss) eng.combat.area(p, 4, 20, { type: 'explosive', force: 8, src: 'env', noCrit: true });
    }
    eng.onEnemyKilled(this, o);
    if (this.group && this.group.members.every((m) => m.dead)) eng.enemies.groupCleared(this.group);
  }

  // ------------------------------------------------------------ sensing
  private sense(dt: number, eng: Engine, dist: number) {
    const P = eng.player;
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.2 + Math.random() * 0.1;
      const R = this.def.detect * eng.detectMod() * (this.state === 'combat' ? 1.5 : 1);
      let vis = dist < R;
      if (vis && this.state !== 'combat') { // vision cone
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); const dx = (P.pos.x - this.pos.x) / (dist || 1), dz = (P.pos.z - this.pos.z) / (dist || 1);
        vis = fx * dx + fz * dz > 0.1 || dist < 6 * eng.detectMod();
      }
      if (vis) { _v.set(this.pos.x, this.pos.y + this.height * 0.9, this.pos.z); _w.copy(P.center()); vis = eng.city.clearFraction(_v, _w) > 0.97; }
      this.sees = vis;
      if (vis) { this.lastKnown.copy(P.pos); this.hasLast = true; }
    }
    if (this.state === 'patrol' || this.state === 'investigate') {
      const R = this.def.detect * eng.detectMod();
      if (this.sees) this.awareness = Math.min(1.2, this.awareness + dt * (0.55 + (1 - dist / Math.max(R, 1)) * 2.2));
      else this.awareness = Math.max(0, this.awareness - dt * 0.18);
      if (this.awareness >= 1) this.alert(eng);
      else if (this.awareness > 0.45 && this.state === 'patrol') { this.state = 'investigate'; this.investigateT = 7; }
    } else if (this.state === 'combat') {
      if (this.sees) this.awareness = 1;
      else {
        this.awareness -= dt * 0.1;
        if (this.awareness < 0.35) { this.state = this.hasLast ? 'investigate' : 'patrol'; this.investigateT = 6; this.awareness = 0.5; }
      }
    }
  }

  // ------------------------------------------------------------ main update
  update(dt: number, eng: Engine) {
    if (this.dead) { this.deathT += dt; this.root.position.y = Math.max(this.floorY - 0.0, this.pos.y); this.integrateDead(dt, eng); this.animate(dt, eng, 0); return; }
    const P = eng.player;
    this.t += dt; this.hurtFlash -= dt; this.atkCd -= dt; this.coverCd -= dt; this.dodgeCd -= dt; this.grenCd -= dt; this.strafeT -= dt;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z; const dist = Math.hypot(dx, dz);
    if (this.state === 'grabbed') { this.animate(dt, eng, 0); return; }
    if (this.state === 'thrown') { this.updateThrown(dt, eng); this.animate(dt, eng, 0); return; }
    this.wish.set(0, 0, 0);
    if (this.stun > 0) { this.stun -= dt; if (Math.random() < dt * 14) eng.fx.sparks(this.center(), 0x66ddff, 3, 5); this.integrate(dt, eng); this.animate(dt, eng, 0); return; }
    if (this.stagger > 0) { this.stagger -= dt; this.integrate(dt, eng); this.animate(dt, eng, 0); return; }
    if (this.boss) { bossUpdate(this, dt, eng, dist); this.integrate(dt, eng); this.animate(dt, eng, 0); return; }
    this.sense(dt, eng, dist);
    const def = this.def;
    const faceP = () => { this.yaw = lerpAng(this.yaw, Math.atan2(dx, dz), dt * 9); };
    switch (this.state) {
      case 'patrol': {
        if (this.patrol.length && this.pauseT <= 0) {
          const tgt = this.patrol[this.pi]; const ax = tgt.x - this.pos.x, az = tgt.z - this.pos.z; const d = Math.hypot(ax, az);
          if (d < 1.5) { this.pi = (this.pi + 1) % this.patrol.length; this.pauseT = rnd(1.5, 4); }
          else { this.wish.set(ax / d, 0, az / d).multiplyScalar(def.speed * 0.42); this.yaw = lerpAng(this.yaw, Math.atan2(ax, az), dt * 4); }
        } else { this.pauseT -= dt; if (Math.random() < dt * 0.3) this.yaw += rnd(-1.5, 1.5); }
        break;
      }
      case 'investigate': {
        this.investigateT -= dt;
        const ax = this.lastKnown.x - this.pos.x, az = this.lastKnown.z - this.pos.z; const d = Math.hypot(ax, az);
        if (d > 2.5 && this.investigateT > 0) { this.wish.set(ax / d, 0, az / d).multiplyScalar(def.speed * 0.75); this.yaw = lerpAng(this.yaw, Math.atan2(ax, az), dt * 6); }
        else { this.yaw += dt * 1.6; if (this.investigateT < -2 || this.investigateT > 0 && d <= 2.5 && this.investigateT < 4) { this.state = 'patrol'; this.awareness = 0; this.hasLast = false; } }
        break;
      }
      case 'combat': this.combat(dt, eng, dist, dx, dz, faceP); break;
      case 'cover': {
        if (this.coverPos) {
          const ax = this.coverPos.x - this.pos.x, az = this.coverPos.z - this.pos.z; const d = Math.hypot(ax, az);
          if (d > 1.2) { this.wish.set(ax / d, 0, az / d).multiplyScalar(def.speed * 1.15); this.yaw = lerpAng(this.yaw, Math.atan2(ax, az), dt * 8); }
          else { this.coverT -= dt; faceP(); if (this.coverT <= 0) { this.state = 'combat'; this.atkCd = 0.2; this.coverCd = 6; } }
        } else this.state = 'combat';
        if (this.coverT < -6) { this.state = 'combat'; }
        break;
      }
      case 'retreat': {
        this.retreatT -= dt;
        const l = dist || 1; this.wish.set(-dx / l, 0, -dz / l).multiplyScalar(def.speed * 1.1); this.yaw = lerpAng(this.yaw, Math.atan2(-dx, -dz), dt * 8);
        if (this.retreatT <= 0) { this.state = 'combat'; }
        break;
      }
    }
    this.integrate(dt, eng);
    this.animate(dt, eng, dist);
  }

  private combat(dt: number, eng: Engine, dist: number, dx: number, dz: number, faceP: () => void) {
    const P = eng.player, def = this.def;
    const nx = dx / (dist || 1), nz = dz / (dist || 1);
    // --- hero-style awareness ---
    const flying = P.flying && P.pos.y - this.pos.y > 3;
    if (!this.moraleChecked && this.hp < this.maxHp * 0.3 && (this.type === 'gang' || this.type === 'merc') && Math.random() < 0.6) {
      this.moraleChecked = true; this.state = 'retreat'; this.retreatT = rnd(3.5, 6); eng.enemies.callReinforcements(this, eng); return;
    }
    if (eng.heroId === 'hulk' && this.type === 'gang' && dist < 9 && !this.moraleChecked && Math.random() < dt * 0.4) { this.moraleChecked = true; this.state = 'retreat'; this.retreatT = 4; return; }
    if (this.group && this.group.reinforce > 0 && this.group.members.filter((m) => !m.dead).length <= Math.ceil(this.group.members.length / 2)) eng.enemies.callReinforcements(this, eng);
    // dodge aimed attacks (Hawkeye aiming, Cap throwing, Widow...)
    if (def.dodge && this.dodgeCd <= 0 && ((P.aiming && dist > 12 && eng.heroId === 'hawkeye') || eng.enemies.incoming(this)) && Math.random() < def.dodge) {
      this.dodgeCd = 3.5; const s = Math.random() < 0.5 ? 1 : -1; this.knock.set(-nz * s * 13, 0, nx * s * 13); eng.fx.dust(this.pos, 3, 1.2);
    }
    faceP();
    const ranged = def.ranged && (!this.melee || flying);
    if (this.melee && !ranged && def.melee) {
      if (flying && !def.ranged) { // cannot reach flyer: take cover and wait
        if (this.coverCd <= 0) this.seekCover(eng); else this.wish.set(-nx * def.speed * 0.4, 0, -nz * def.speed * 0.4);
        return;
      }
      const m = def.melee;
      if (this.windup > 0) {
        this.windup -= dt; this.swingT = 1 - this.windup / this.windupMax;
        if (this.windup <= 0) {
          this.swingT = 0;
          if (dist < m.range * 1.35 && Math.abs(P.pos.y - this.pos.y) < 3) { eng.hurtPlayer(m.dmg, this.pos, { type: 'physical', knock: m.knock, src: this }); eng.audio.play('punch', this.pos, 0.8); }
          this.atkCd = m.cd * rnd(0.9, 1.4);
        }
        return;
      }
      if (this.dashT > 0) { this.dashT -= dt; this.wish.set(nx, 0, nz).multiplyScalar(22); if (dist < 2.4) this.dashT = 0; return; }
      if (def.dash && dist > 7 && dist < 18 && this.atkCd <= 0 && Math.random() < dt * 1.5) { this.dashT = 0.4; eng.fx.dust(this.pos, 4, 1.5); eng.audio.play('whoosh', this.pos, 0.6); this.atkCd = 0.3; return; }
      if (dist > m.range * 0.8) this.wish.set(nx, 0, nz).multiplyScalar(def.speed * (dist > 12 ? 1.1 : 0.95));
      else if (this.atkCd <= 0) { this.windup = this.windupMax = m.windup; }
      else { if (this.strafeT <= 0) { this.strafeT = rnd(0.8, 1.8); this.strafeDir *= -1; } this.wish.set(-nz * this.strafeDir, 0, nx * this.strafeDir).multiplyScalar(def.speed * 0.5); }
      return;
    }
    const r = def.ranged!;
    const rate = r.rate * (flying && this.type === 'robot' ? 1.4 : 1);
    if (this.windup > 0) {
      this.windup -= dt;
      if (Math.random() < dt * 20) { this.muzzle(_v); eng.fx.glow(_v, 0xff4020, 0.5, 0.1); }
      if (this.windup <= 0) { this.burst = r.burst; this.burstT = 0; }
      this.wish.set(0, 0, 0); return;
    }
    if (this.burst > 0) {
      this.burstT -= dt;
      if (this.burstT <= 0) { this.burstT = 1 / rate; this.burst--; this.fire(eng); if (this.burst <= 0) this.atkCd = r.cd * rnd(0.8, 1.5); }
      this.wish.set(-nz * this.strafeDir, 0, nx * this.strafeDir).multiplyScalar(def.speed * 0.3);
      return;
    }
    // movement band
    if (def.grenade && this.grenCd <= 0 && dist > 9 && dist < 36 && this.sees) { this.throwGrenade(eng); this.grenCd = (eng.heroId === 'hulk' ? 4.5 : 8) * rnd(0.8, 1.4); return; }
    if (def.cover && this.coverCd <= 0 && (this.hp < this.maxHp * 0.6 || (P.blocking && Math.random() < dt))) { this.seekCover(eng); if (this.state === 'cover') return; }
    if (dist < r.rmin) this.wish.set(-nx, 0, -nz).multiplyScalar(def.speed * 0.9);
    else if (dist > r.rmax || !this.sees) this.wish.set(nx, 0, nz).multiplyScalar(def.speed);
    else { if (this.strafeT <= 0) { this.strafeT = rnd(1, 2.4); this.strafeDir *= -1; } this.wish.set(-nz * this.strafeDir, 0, nx * this.strafeDir).multiplyScalar(def.speed * 0.55); }
    if (this.atkCd <= 0 && this.sees && dist < r.rmax + 6) { this.windup = this.windupMax = rnd(0.35, 0.55); }
  }

  private seekCover(eng: Engine) {
    const P = eng.player; let best: THREE.Vector3 | null = null, bd = 1e9;
    for (const b of eng.city.boxesNear(this.pos.x, this.pos.z, 28)) {
      if (b.maxY < 2 || b.maxX - b.minX > 80) continue;
      const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2; const hx = (b.maxX - b.minX) / 2, hz = (b.maxZ - b.minZ) / 2;
      let ax = cx - P.pos.x, az = cz - P.pos.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
      const k = Math.min(hx / (Math.abs(ax) || 1e-3), hz / (Math.abs(az) || 1e-3));
      const px = cx + ax * (k + 1.8), pz = cz + az * (k + 1.8);
      const d = Math.hypot(px - this.pos.x, pz - this.pos.z);
      if (d < bd && !eng.city.inBox(px, 1, pz)) { bd = d; best = new THREE.Vector3(px, this.pos.y, pz); }
    }
    if (best) { this.coverPos = best; this.state = 'cover'; this.coverT = rnd(2, 4); this.burst = 0; this.windup = 0; }
    else this.coverCd = 4;
  }

  fire(eng: Engine) {
    const P = eng.player, r = this.def.ranged!;
    const m = this.muzzle(new THREE.Vector3());
    const tgt = P.center().clone().addScaledVector(P.vel, 0.12);
    const sp = r.spread * (1 + Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 12)) * (P.inCover ? 1.8 : 1) * (P.stealth > 0.5 ? 2 : 1) * (this.type === 'heavy' ? 1 : 1);
    const dir = tgt.sub(m).normalize(); dir.x += rnd(-sp, sp); dir.y += rnd(-sp, sp); dir.z += rnd(-sp, sp); dir.normalize();
    const src = this; const dmg = r.dmg * eng.enemyDmgScale();
    eng.projectiles.spawn({
      kind: r.kind, pos: m, vel: dir.multiplyScalar(r.speed), team: 'enemy', color: r.color, size: this.type === 'heavy' ? 1.4 : 1, life: 2.5, r: 0.28, trail: r.kind === 'laser', trailSize: 0.3,
      onHit: (p, h) => {
        if (h.kind === 'player') eng.hurtPlayer(dmg, p.pos, { type: r.kind === 'laser' ? 'energy' : 'physical', src, bullet: true, dir: p.vel.clone().normalize(), proj: p });
        else { eng.fx.sparks(h.point, r.color, 4, 6); if (h.kind === 'building' && h.box?.b) eng.city.damageBuilding(h.box.b, 2, h.point); }
        return true;
      },
    });
    this.fireAlt = !this.fireAlt; this.alt = this.fireAlt;
    eng.audio.play(r.sfx, this.pos, 0.55);
    eng.fx.glow(m, r.color, 0.7, 0.07);
  }

  throwGrenade(eng: Engine) {
    const P = eng.player; const m = this.muzzle(new THREE.Vector3()); const tgt = P.pos.clone().addScaledVector(P.vel, 0.6);
    const d = tgt.clone().sub(m); const dh = Math.hypot(d.x, d.z); const T = Math.max(0.7, dh / 18);
    const vel = new THREE.Vector3(d.x / T, d.y / T + 0.5 * 24 * T, d.z / T);
    eng.fx.telegraph(tgt, 5.5, T + 0.3, 0xff4020);
    eng.audio.play('whoosh', this.pos, 0.6);
    const boom = (pos: THREE.Vector3) => {
      eng.fx.explosion(pos, 5, 0xff8030); eng.audio.play('explosion', pos, 0.9); eng.makeNoise(pos, 30);
      const pd = eng.player.pos.distanceTo(pos); if (pd < 6.5 && !(eng.player.flying && eng.player.pos.y - pos.y > 4)) eng.hurtPlayer(22 * eng.enemyDmgScale(), pos, { type: 'explosive', knock: 14, src: this });
      eng.combat.area(pos, 6, 0, { src: 'env', struct: 80 });
    };
    eng.projectiles.spawn({ kind: 'orb', pos: m, vel, team: 'enemy', color: 0x55ff55, size: 0.45, life: T + 0.6, r: 0.3, grav: 24, trailSize: 0.3, skipPlayer: true,
      onHit: (p) => { boom(p.pos); return true; }, onExpire: (p) => boom(p.pos) });
  }

  private integrate(dt: number, eng: Engine) {
    const sp = this.wish.length();
    this.vel.x += (this.wish.x - this.vel.x) * Math.min(1, dt * 9); this.vel.z += (this.wish.z - this.vel.z) * Math.min(1, dt * 9);
    if (this.unstick > 0) { this.unstick -= dt; const a = 1.2 * (this.id % 2 ? 1 : -1); const c = Math.cos(a), s = Math.sin(a); const vx = this.vel.x, vz = this.vel.z; this.vel.x = vx * c - vz * s; this.vel.z = vx * s + vz * c; }
    this.pos.x += (this.vel.x + this.knock.x) * dt; this.pos.z += (this.vel.z + this.knock.z) * dt;
    this.vy -= 26 * dt; this.pos.y += this.vy * dt;
    const R = eng.city.resolve(this.pos, this.radius, this.height, this.vy);
    this.onGround = R.ground; this.floorY = R.gy; if (R.ground && this.vy < 0) this.vy = 0;
    if (this.pos.y < -400) { this.pos.y = this.floorY; this.vy = 0; }
    this.knock.multiplyScalar(Math.exp(-dt * (this.onGround ? 5 : 0.8)));
    if (this.knock.lengthSq() < 0.01) this.knock.set(0, 0, 0);
    if (sp > 0.5) {
      const moved = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z);
      if (moved < sp * dt * 0.25) { this.stuckT += dt; if (this.stuckT > 0.6) { this.unstick = 0.9; this.stuckT = 0; } } else this.stuckT = 0;
    }
    this.lastPos.copy(this.pos);
    const lim = this.pos.x > 800 ? 1e9 : 735; this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x)); this.pos.z = Math.max(-735, Math.min(this.pos.x > 800 ? 1e9 : 690, this.pos.z));
  }
  private integrateDead(dt: number, eng: Engine) {
    this.pos.x += this.knock.x * dt; this.pos.z += this.knock.z * dt; this.knock.multiplyScalar(Math.exp(-dt * 4));
    this.vy -= 26 * dt; this.pos.y += this.vy * dt; const R = eng.city.resolve(this.pos, 0.3, 0.5, this.vy); if (R.ground) this.vy = 0;
  }
  updateThrown(dt: number, eng: Engine) {
    this.vy -= 24 * dt; this.pos.addScaledVector(this.vel, dt); this.pos.y += this.vy * dt;
    this.yaw += dt * 8;
    for (const o of eng.enemies.list) {
      if (o === this || o.dead || o.state === 'grabbed') continue;
      if (o.pos.distanceTo(this.pos) < o.radius + this.radius + 0.6 && this.vel.length() > 8) {
        eng.combat.hitEnemy(o, 45, this.vel.clone().normalize(), { force: 14, stagger: 1.2, src: 'hulk', type: 'physical' }); this.impact(eng, 0.5);
        return;
      }
    }
    const R = eng.city.resolve(this.pos, this.radius, this.height, this.vy);
    if (R.wall || R.ground) this.impact(eng, 1);
  }
  impact(eng: Engine, f: number) {
    this.state = 'combat'; this.vel.set(0, 0, 0); this.vy = 0;
    eng.fx.dust(this.pos, 8, 3); eng.fx.groundRing(this.pos, 4, 0xddddcc, 0.4); eng.fx.shakeAt(this.pos, 0.35); eng.audio.play('smash', this.pos, 0.8);
    eng.combat.area(this.center(), 4 * f + 2, 30, { force: 10, stagger: 1, src: 'hulk', struct: 120, type: 'physical' });
    this.takeDamage(40 * f, { dir: new THREE.Vector3(0, 1, 0), force: 0, src: 'hulk', type: 'physical', stagger: 1.5, crit: false }, eng);
    this.stagger = 1.6;
  }

  // ------------------------------------------------------------ animation
  private animate(dt: number, eng: Engine, _dist: number) {
    const speed = Math.hypot(this.vel.x, this.vel.z) + Math.hypot(this.knock.x, this.knock.z) * 0.3;
    let loc: Loc = speed > 0.4 ? (speed > this.def.speed * 0.8 ? 'run' : 'walk') : 'idle';
    let act = 'none', p = 0;
    if (this.dead) { loc = 'death'; }
    else if (this.stagger > 0 || this.state === 'grabbed' || this.stun > 0) loc = 'hit';
    else if (!this.onGround && this.state !== 'thrown') loc = 'fall';
    else if (this.state === 'thrown') loc = 'fall';
    else if (this.state === 'cover' && this.coverT > 0 && this.coverPos && this.pos.distanceTo(this.coverPos) < 1.5) loc = 'crouch';
    if (!this.dead && this.stagger <= 0 && this.stun <= 0 && this.state === 'combat') {
      if (this.def.ranged && (!this.melee || this.burst > 0 || this.windup > 0) && (this.windup > 0 || this.burst > 0)) { act = 'aimGun'; }
      else if (this.def.melee && this.melee && (this.windup > 0 || this.dashT > 0)) { act = 'swingR'; p = this.dashT > 0 ? 0.2 : Math.min(1, this.swingT * 0.5 + (this.windup < 0.08 ? 0.5 : 0)); }
    }
    this.anim.update({ loc, speed, act, actP: p, dt, t: this.t, deathP: this.deathT * 1.4, alt: this.alt, lift: (this.boss?.float ?? 0) / this.def.scale });
    this.yaw = this.yaw % (Math.PI * 2);
    if (this.state !== 'thrown') this.root.rotation.y = this.yaw; else this.root.rotation.set(this.t * 6, this.yaw, 0);
    this.rig.tick(this.t, speed, 0);
    if (this.dead && this.type === 'robot') this.root.position.y = this.pos.y;
    // hit flash tint via emissive-less approach: scale pulse
    const s = this.def.scale * (1 + (this.hurtFlash > 0 ? 0.04 : 0));
    this.root.scale.setScalar(s);
    void eng;
  }
}

// ======================================================================= manager
export class EnemyManager {
  list: Enemy[] = [];
  groups: EGroup[] = [];
  group = new THREE.Group();
  spawnState = new Map<string, { group: EGroup | null; killedAt: number }>();
  streamT = 0; nextGroup = 1; randomT = 25;
  constructor(public e: Engine) { e.scene.add(this.group); }

  alive() { return this.list.filter((x) => !x.dead); }
  ambientCount() { return this.list.filter((x) => !x.dead && !x.mission).length; }
  inSphere(c: THREE.Vector3, r: number) { return this.list.filter((x) => !x.dead && x.center().distanceTo(c) - x.radius < r); }
  nearest(p: THREE.Vector3, r: number, pred?: (e: Enemy) => boolean): Enemy | null {
    let best: Enemy | null = null, bd = r;
    for (const x of this.list) { if (x.dead || (pred && !pred(x))) continue; const d = x.pos.distanceTo(p) - x.radius; if (d < bd) { bd = d; best = x; } }
    return best;
  }
  incoming(en: Enemy): boolean {
    for (const p of this.e.projectiles.list) if (p.team === 'player' && p.kind !== 'bullet' && p.pos.distanceTo(en.pos) < 9 && p.vel.clone().normalize().dot(en.pos.clone().sub(p.pos).normalize()) > 0.8) return true;
    return false;
  }
  nearbyAlert(p: THREE.Vector3, r: number, eng: Engine) {
    for (const o of this.list) if (!o.dead && o.state !== 'combat' && o.state !== 'grabbed' && o.state !== 'thrown' && !o.boss && o.pos.distanceTo(p) < r) { o.awareness = Math.max(o.awareness, 0.7); o.lastKnown.copy(eng.player.pos); o.hasLast = true; o.state = 'investigate'; o.investigateT = 8; }
  }
  noise(p: THREE.Vector3, r: number) {
    for (const o of this.list) if (!o.dead && (o.state === 'patrol' || o.state === 'investigate') && !o.boss && o.pos.distanceTo(p) < r) { o.awareness = Math.max(o.awareness, 0.6); o.lastKnown.copy(p); o.hasLast = true; o.state = 'investigate'; o.investigateT = 7; }
  }
  spawn(type: EnemyType, pos: THREE.Vector3, o: { mission?: string; group?: EGroup | null; patrol?: boolean; aggro?: boolean; boss?: string; floorY?: number } = {}): Enemy {
    const en = new Enemy(type, pos, o.boss);
    en.mission = o.mission ?? null; en.group = o.group ?? null; en.floorY = o.floorY ?? pos.y;
    if (o.patrol) for (let i = 0; i < 3; i++) en.patrol.push(new THREE.Vector3(pos.x + rnd(-14, 14), pos.y, pos.z + rnd(-14, 14)));
    this.group.add(en.root); this.list.push(en);
    en.root.scale.setScalar(en.def.scale);
    if (en.group) en.group.members.push(en);
    if (o.aggro) en.alert(this.e, false);
    return en;
  }
  spawnGroup(sp: SpawnPoint): EGroup {
    const g: EGroup = { id: this.nextGroup++, spawnId: sp.id, members: [], alerted: false, reinforce: sp.comp.length >= 3 ? 1 : 0, callT: 0 };
    this.groups.push(g);
    sp.comp.forEach((t, i) => {
      const a = (i / sp.comp.length) * Math.PI * 2; const p = new THREE.Vector3(sp.x + Math.cos(a) * 3.5, sp.y, sp.z + Math.sin(a) * 3.5);
      let tries = 0; while (this.e.city.inBox(p.x, p.y + 1, p.z) && tries++ < 6) { p.x += 3; p.z += 2; }
      this.spawn(t as EnemyType, p, { group: g, patrol: sp.patrol });
    });
    return g;
  }
  groupCleared(g: EGroup) {
    if (g.spawnId) { const st = this.spawnState.get(g.spawnId); if (st) { st.killedAt = this.e.time; } }
  }
  callReinforcements(from: Enemy, eng: Engine) {
    const g = from.group; if (!g || g.reinforce <= 0) return;
    g.reinforce--; eng.ui.toast('Enemy reinforcements incoming!', '#ff6b4a'); eng.audio.play('alert', from.pos, 0.8);
    const type = from.type === 'gang' ? 'gang' : from.type === 'merc' ? 'merc' : 'soldier';
    setTimeout(() => {
      if (this.e.disposed) return;
      for (let i = 0; i < 2; i++) {
        if (this.ambientCount() >= this.e.preset.enemies + 3) break;
        const a = Math.random() * 6.28; const p = new THREE.Vector3(from.pos.x + Math.cos(a) * 45, from.pos.y, from.pos.z + Math.sin(a) * 45);
        if (this.e.city.inBox(p.x, p.y + 1, p.z) || p.x > 800 !== from.pos.x > 800) continue;
        this.spawn(type, p, { group: g, aggro: true, mission: from.mission ?? undefined });
      }
    }, 3500);
  }
  clearAll() { for (const en of this.list) this.removeEnemy(en); this.list.length = 0; this.groups.length = 0; this.spawnState.clear(); }
  removeEnemy(en: Enemy) { this.group.remove(en.root); disposeRig(en.rig); }

  update(dt: number) {
    const e = this.e, P = e.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const en = this.list[i];
      const d = en.pos.distanceTo(P.pos);
      en.far = d > 140; en.root.visible = d < 300;
      if (en.far && !en.boss && en.state !== 'combat' && !en.dead) { en.accum += dt; if (en.accum < 0.15) continue; const a = en.accum; en.accum = 0; en.update(a, e); }
      else en.update(dt, e);
      if (en.dead && en.deathT > (en.type === 'robot' || en.boss ? 1.2 : 4)) { this.removeEnemy(en); this.list.splice(i, 1); const g = en.group; if (g) { const k = g.members.indexOf(en); if (k >= 0) g.members.splice(k, 1); } }
    }
    this.streamT -= dt;
    if (this.streamT <= 0) { this.streamT = 0.6; this.stream(); }
    this.randomT -= dt;
    if (this.randomT <= 0) { this.randomT = 55 + Math.random() * 40; this.randomEncounter(); }
  }
  private stream() {
    const e = this.e, P = e.player.pos; const underground = P.x > 800;
    for (const sp of e.city.spawns) {
      const dx = sp.x - P.x, dz = sp.z - P.z; const d = Math.hypot(dx, dz);
      let st = this.spawnState.get(sp.id); if (!st) { st = { group: null, killedAt: -999 }; this.spawnState.set(sp.id, st); }
      if (!st.group) {
        if (d < 130 && d > 28 && e.time - st.killedAt > 160 && (sp.district === 'underground') === underground && this.ambientCount() + sp.comp.length <= e.preset.enemies && e.missions.allowSpawn(sp)) st.group = this.spawnGroup(sp);
      } else {
        const g = st.group;
        if (g.members.length === 0 || g.members.every((m) => m.dead)) { st.group = null; if (st.killedAt < 0) st.killedAt = e.time; }
        else if (d > 300 && !g.alerted) { for (const m of [...g.members]) { this.removeEnemy(m); this.list.splice(this.list.indexOf(m), 1); } g.members.length = 0; st.group = null; }
        else if (d > 300 && g.alerted && d > 420) { for (const m of [...g.members]) { this.removeEnemy(m); this.list.splice(this.list.indexOf(m), 1); } g.members.length = 0; st.group = null; }
      }
    }
  }
  /** occasional small street encounter near the player (bounded) */
  private randomEncounter() {
    const e = this.e; if (e.player.pos.x > 800 || e.screenBusy()) return;
    if (this.ambientCount() > e.preset.enemies * 0.5 || this.alive().some((x) => x.state === 'combat')) return;
    const p = e.city.randomStreet(Math.random, e.player.pos, 70, 130);
    const dist = ['downtown', 'financial'].includes(e.city.districtAt(p.x, p.z)) ? ['merc', 'merc', 'robot'] : ['gang', 'gang', 'gang'];
    const g: EGroup = { id: this.nextGroup++, spawnId: null, members: [], alerted: false, reinforce: 0, callT: 0 };
    this.groups.push(g);
    dist.forEach((t, i) => this.spawn(t as EnemyType, new THREE.Vector3(p.x + i * 2.5, 0, p.z + (i % 2) * 2), { group: g, patrol: true }));
    e.ui.toast('Criminal activity detected nearby', '#ffb84a');
    e.randomMarkers.push({ pos: p.clone(), t: 60 });
  }
  dispose() { this.clearAll(); this.e.scene.remove(this.group); }
}
void UG; void Builder; void (0 as unknown as DistrictId);
