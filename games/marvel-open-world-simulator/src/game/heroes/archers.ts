// Hawkeye (precision archery) and Black Widow (stealth / infiltration)
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { Hero, type HurtInfo } from './base';
import { setOpacity } from './model';
import type { Enemy } from '../ai/enemies';

const V = THREE.Vector3;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function ballistic(m: THREE.Vector3, t: THREE.Vector3, v: number, g: number): THREE.Vector3 {
  const d = t.clone().sub(m); const dy = d.y; d.y = 0; const h = d.length();
  if (g <= 0 || h < 1) return t.clone().sub(m).normalize();
  const disc = v ** 4 - g * (g * h * h + 2 * dy * v * v);
  if (disc < 0) return t.clone().sub(m).normalize();
  const ang = Math.atan2(v * v - Math.sqrt(disc), g * h);
  d.normalize(); return new V(d.x * Math.cos(ang), Math.sin(ang), d.z * Math.cos(ang)).normalize();
}

// =============================================================== HAWKEYE
const ARROWS = [
  { name: 'Precision', color: 0xfff0a0, cost: 3 },
  { name: 'Explosive', color: 0xff7030, cost: 7 },
  { name: 'Electric', color: 0x6fd8ff, cost: 5 },
];
export class Hawkeye extends Hero {
  arrowType = 0; drawT = 0; sniperT = 0; later: { t: number; fn: () => void }[] = []; rain: { pt: THREE.Vector3; T: number; n: number; r: number } | null = null; fireT = 0; releaseT = 0; marks: Enemy[] = [];
  sniperMode = false; sniperCd = 0;

  constructor(e: Engine) {
    super(e, 'hawkeye');
    this.cfg = { walk: 4.5, run: 9.5, sprint: 14, jump: 11.5, crouch: 3.5, accel: 14, gravity: 28, dodgeSpeed: 16 };
  }
  reset() { super.reset(); this.drawT = 0; this.sniperT = 0; this.sniperMode = false; this.sniperCd = 0; this.rain = null; this.later.length = 0; this.e.slowTarget = 1; this.e.heroExempt = false; this.e.cam.aimZoom = 0; this.draw = 0; }
  protected canSlide() { return false; }
  private defer(t: number, fn: () => void) { this.later.push({ t, fn }); }
  get drawTime() { return this.has('quickdraw') ? 0.28 : 0.55; }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    this.fireT -= dt; this.releaseT -= dt; this.sniperCd -= dt;
    if (e.input.rawHit('KeyL')) {
      this.sniperMode = !this.sniperMode;
      e.ui.toast(this.sniperMode ? 'SNIPER MODE — press L to exit' : 'SNIPER MODE OFF', '#f59e0b');
      e.audio.play('ui', null, 0.7); if (!this.sniperMode) e.cam.aimZoom = 0;
    }
    if (this.sniperMode) {
      e.cam.aimZoom = 1.8; this.slowMove = true; P.aiming = true; this.faceCam = true;
      if (this.act === 'none') { this.act = 'aimGun'; this.actT = 0.08; this.actLock = false; }
    }
    // aim / draw
    const aiming = inp.rmb && !this.rolling;
    if (aiming && !P.aiming) e.audio.play('draw', P.pos, 0.6);
    P.aiming = aiming; this.faceCam = aiming || this.releaseT > 0; this.slowMove = aiming;
    this.drawT = aiming ? Math.min(1, this.drawT + dt / this.drawTime) : Math.max(0, this.drawT - dt * 3);
    this.draw = this.drawT;
    if (aiming && this.releaseT <= 0) { this.act = 'aimBow'; this.actT = 0.08; this.actLock = false; }
    // sniper focus
    if (this.sniperT > 0) {
      this.sniperT -= dt; e.slowTarget = 0.3; e.heroExempt = true; e.cam.aimZoom = 1.7;
      this.marks = e.enemiesInView(80, 0.85).slice(0, 8); e.locks = this.marks;
      if (this.sniperT <= 0) this.endSniper();
    } else e.cam.aimZoom = aiming ? 1 : 0;
    if (this.hit('q') && this.canUse('Q') && this.sniperT <= 0) { this.use('Q'); this.sniperT = 5.5; e.audio.play('scan', P.pos, 0.8); e.ui.toast('SNIPER FOCUS', '#f59e0b'); }
    else if (this.hit('q') && this.sniperT > 0) { this.sniperT = 0; this.endSniper(); }
    if (this.sniperMode) { e.cam.aimZoom = 1.8; this.slowMove = true; P.aiming = true; this.faceCam = true; }
    // fire
    if (inp.lmbPressed && this.fireT <= 0 && !this.rolling) {
      if (this.sniperMode) {
        if (this.sniperCd <= 0 && this.rt.energy >= 12) { this.sniperCd = 0.85; this.fireT = 0.4; this.sniperShot(); }
      } else {
        const a = ARROWS[this.arrowType]; const cost = a.cost;
        if (this.rt.energy >= cost) {
          const power = aiming ? Math.max(0.35, this.drawT) : 0.55;
          this.rt.energy -= cost; this.fireT = aiming && this.drawT > 0.9 ? 0.5 : 0.38; this.releaseT = 0.25;
          if (!aiming) { this.draw = 0.8; this.startAct('aimBow', 0.28, false); P.yaw = e.input.locked ? e.cam.yaw : P.yaw; }
          this.shoot(power, 1, null, aiming ? 0.004 : 0.03); this.drawT = aiming ? 0.15 : 0;
          const rl = this.rig.extras.string; if (rl) rl.visible = true;
        }
      }
    }
    // multishot
    if (this.hit('e') && this.canUse('E')) this.multiShot();
    // arrow select
    if (this.hit('r') && this.canUse('R')) { this.use('R'); this.arrowType = (this.arrowType + 1) % ARROWS.length; e.ui.toast(`${ARROWS[this.arrowType].name} arrow`, '#' + ARROWS[this.arrowType].color.toString(16).padStart(6, '0')); e.audio.play('ui', null, 0.6); }
    // arrow rain
    if (this.hit('ult') && this.ultReady && !this.rain) this.arrowRain();
    if (this.rain) {
      const R = this.rain; R.T -= dt;
      const rate = R.n / 3.2; const spawn = Math.floor((3.2 - R.T) * rate) - (R.n - Math.floor(R.T * rate));
      void spawn;
      R.pt.y = R.pt.y;
      const k = Math.min(4, Math.max(0, Math.floor(dt * rate + Math.random())));
      for (let i = 0; i < k; i++) this.rainArrow(R);
      if (R.T <= 0) this.rain = null;
    }
  }
  private endSniper() { this.e.slowTarget = 1; this.e.heroExempt = false; this.e.locks = []; this.marks = []; }
  sniperShot() {
    const e = this.e, P = this.P;
    this.rt.energy -= 12;
    const m = this.muzzleOf('L', new V());
    const dir = e.aimDir(m);
    const hit = e.hitscan(m, dir, 220);
    const dmg = 220 * (1 + this.mod('arrow')) * (1 + this.mod('precision') * 0.5);
    e.fx.beam(m, hit.point, 0xfff0a0, 0.22, 0.18);
    e.fx.glow(m, 0xffffff, 1.6, 0.14); e.fx.flashLight(hit.point, 0xfff0a0, 3, 0.22, 35);
    e.audio.play('laser', m, 1, 1.35); e.fx.shake(0.28); e.fx.hitStop(0.05);
    e.combat.line(m, hit.point, 0.6, dmg, { type: 'physical', force: 12, stagger: 1.4, crit: true, struct: 340 * (1 + this.mod('arrow')), src: 'hawkeye' });
    if (!hit.enemy && !hit.target && hit.kind !== 'none') e.city.damageArea(hit.point, 2.6, dmg * 0.4, { struct: 280, src: 'hawkeye' });
    this.startAct('aimGun', 0.42, false); this.faceCam = true; e.makeNoise(P.pos, 45);
    e.fx.sparks(hit.point, 0xfff0a0, 10, 10);
  }

  shoot(power: number, dmgMul: number, target: Enemy | null, spread: number, homingTurn = 0, gravOverride?: number) {
    const e = this.e, P = this.P; const a = ARROWS[this.arrowType];
    const m = this.muzzleOf('L', new V()); m.add(new V(0, 0.1, 0));
    const sniper = this.sniperT > 0; const v = 55 + power * 55;
    const g = gravOverride ?? (sniper ? 0 : 8);
    const spr = spread * (1 - Math.min(0.8, this.mod('precision')));
    const tp = target ? target.center().clone() : e.aim.point.clone();
    const dir = ballistic(m, tp, v, g);
    dir.x += rnd(-spr, spr); dir.y += rnd(-spr, spr); dir.z += rnd(-spr, spr); dir.normalize();
    const base = 62 * (1 + this.mod('arrow')) * (0.5 + 0.7 * power) * dmgMul * (sniper ? 1.6 : 1);
    const crit = sniper ? true : Math.random() < this.e.stat('crit') + this.mod('precision');
    const type = this.arrowType; let pierced = 0;
    const rad = 4.6 * (1 + this.mod('radius'));
    e.projectiles.spawn({
      kind: 'arrow', pos: m, vel: dir.clone().multiplyScalar(v), team: 'player', color: a.color, size: 1.2, life: 4, r: 0.25, grav: g, homing: homingTurn > 0 ? target : null, turn: homingTurn, trailSize: 0.3,
      onHit: (p, h) => {
        e.audio.play('arrowhit', h.point, 0.8); e.fx.sparks(h.point, a.color, 8, 8);
        if (type === 1) {
          e.fx.explosion(h.point, rad, 0xff8a30); e.audio.play('explosion', h.point, 0.9); e.makeNoise(h.point, 55);
          e.combat.area(h.point, rad, base * 0.9, { type: 'explosive', force: 14, stagger: 1, struct: 210, src: 'hawkeye', crit });
        } else if (type === 2) {
          e.fx.shockwave(h.point, 6, 0x6fd8ff, 0.35, { sphere: true, alpha: 0.5 }); e.audio.play('electric', h.point, 1);
          if (h.kind === 'enemy') { e.combat.hitEnemy(h.enemy!, base * 0.5, p.vel.clone().normalize(), { type: 'electric', stun: 3.8, stagger: 0.6, force: 3, src: 'hawkeye', crit }); }
          e.combat.area(h.point, 4.5, base * 0.4, { type: 'electric', stun: 2.8, stagger: 0.4, struct: 60, src: 'hawkeye', noCrit: true });
          for (const en of e.enemies.inSphere(h.point, 9)) if (en !== h.enemy) e.fx.lightning(h.point, en.center(), 0x6fd8ff, 0.25, 0.06, 0.6);
        } else {
          if (h.kind === 'enemy') {
            e.combat.hitEnemy(h.enemy!, base, p.vel.clone().normalize(), { type: 'physical', force: 6, stagger: 0.7, src: 'hawkeye', crit }); e.fx.hitStop(crit ? 0.07 : 0.03);
            if (pierced++ < 1) return false;
          } else if (h.kind === 'target') h.target!.hit(base, { src: 'hawkeye', type: 'physical' });
          else e.city.damageArea(h.point, 1.2, 28, { struct: 60 * (1 + this.mod('arrow')), src: 'hawkeye', force: 3 });
        }
        if (h.kind === 'target') h.target!.hit(base, { src: 'hawkeye', type: 'physical' });
        return true;
      },
    });
    e.audio.play('bow', m, 0.9, rnd(0.95, 1.1)); e.makeNoise(P.pos, 20);
  }
  multiShot() {
    const e = this.e;
    this.use('E'); this.startAct('aimBow', 0.5, false); this.draw = 1; const n = 5 + this.mod('multi');
    const ts = e.enemiesInView(75, 0.55);
    this.faceCam = true; this.releaseT = 0.5;
    for (let i = 0; i < n; i++) this.defer(i * 0.06, () => {
      if (e.disposed || e.heroId !== 'hawkeye') return;
      const t = ts.length ? ts[i % ts.length] : null;
      if (t) this.shoot(0.8, 0.6, t, 0.02, 2.2, 4);
      else { const sv = this.e.aim.point.clone().add(new V(rnd(-1, 1), rnd(-0.6, 0.6), rnd(-1, 1)).multiplyScalar(3 + i * 1.2)); const saved = e.aim.point.clone(); e.aim.point.copy(sv); this.shoot(0.8, 0.6, null, 0.01); e.aim.point.copy(saved); }
    });
  }
  arrowRain() {
    const e = this.e, P = this.P; this.spendUlt();
    const pt = e.aim.point.clone(); if (pt.distanceTo(P.pos) > 90) pt.copy(P.pos).addScaledVector(e.aimDir(P.pos), 90);
    const r = 13 * (1 + this.mod('radius') * 0.6); this.rain = { pt, T: 3.2, n: 70, r };
    e.fx.telegraph(pt, r, 3.4, 0xf59e0b); e.cinematic(0.9, 0.35); this.startAct('castUp', 0.8, true); P.invuln = 1;
    e.audio.play('bow', P.pos, 1, 0.7); e.audio.play('scan', pt, 0.8); e.ui.toast('ARROW RAIN', '#f59e0b');
  }
  private rainArrow(R: { pt: THREE.Vector3; r: number }) {
    const e = this.e; const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R.r;
    const x = R.pt.x + Math.cos(a) * d, z = R.pt.z + Math.sin(a) * d; const y = R.pt.y + 55;
    const type = Math.random() < 0.2 ? 1 : 0; const dmg = 38 * (1 + this.mod('arrow'));
    e.projectiles.spawn({
      kind: 'arrow', pos: new V(x, y, z), vel: new V(rnd(-3, 3), -70, rnd(-3, 3)), team: 'player', color: type ? 0xff7030 : 0xf59e0b, size: 1.4, life: 2, r: 0.6, trailSize: 0.4,
      onHit: (_p, h) => {
        e.fx.sparks(h.point, 0xf59e0b, 6, 8); e.audio.play('arrowhit', h.point, 0.4);
        if (type) { e.fx.explosion(h.point, 3, 0xff8a30); e.audio.play('explosion', h.point, 0.5); }
        e.combat.area(h.point, type ? 4.5 : 2.2, dmg * (type ? 1.4 : 1), { type: type ? 'explosive' : 'physical', force: 7, stagger: 0.5, struct: type ? 140 : 40, src: 'hawkeye', noCrit: true });
        return true;
      },
    });
  }
  get arrowName() { return ARROWS[this.arrowType].name; }
}

// =============================================================== BLACK WIDOW
export class Widow extends Hero {
  fireT = 0; altHand = false; stealthT = 0; revealT = 0; scanT = 0; ghost: { list: Enemy[]; i: number; t: number } | null = null; charges: { pos: THREE.Vector3; t: number; light: THREE.Object3D }[] = []; chargeCd = 0; later: { t: number; fn: () => void }[] = []; fade = 1; scanRing = 0;
  detonators: THREE.Vector3[] = []; detLights: THREE.Object3D[] = []; detCd = 0;

  constructor(e: Engine) {
    super(e, 'widow');
    this.cfg = { walk: 4.5, run: 9.5, sprint: 14.5, jump: 12, crouch: 4.6, accel: 15, gravity: 28, dodgeSpeed: 17 };
  }
  reset() {
    super.reset(); this.stealthT = 0; this.scanT = 0; this.ghost = null; this.later.length = 0; this.fade = 1; this.e.scanT = 0; this.e.locks = []; this.e.slowTarget = 1; this.e.heroExempt = false; this.detCd = 0;
    for (const c of this.charges) this.e.scene.remove(c.light); this.charges.length = 0;
    for (const l of this.detLights) this.e.scene.remove(l); this.detLights.length = 0; this.detonators.length = 0;
  }
  private defer(t: number, fn: () => void) { this.later.push({ t, fn }); }
  protected canDodge() { return true; }
  onHurt(a: number, _i: HurtInfo) { return a * (this.P.inCover ? 0.5 : 1); }
  private breakStealth(time = 1.2) { this.revealT = time; }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input, rt = this.rt;
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    this.fireT -= dt; this.revealT -= dt; this.chargeCd -= dt; this.detCd -= dt;
    for (let i = 0; i < this.detLights.length; i++) (this.detLights[i] as THREE.Mesh).visible = Math.sin(this.t * 14) > -0.2;
    if (e.input.rawHit('KeyB')) { if (this.detonators.length || this.charges.length) this.detonate(); else this.plantDetonator(); }
    // charges
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i]; c.t -= dt; const blink = Math.sin(c.t * (10 + (3 - c.t) * 6)) > 0; (c.light as THREE.Mesh).visible = blink;
      if (blink && Math.random() < dt * 8) e.audio.play('alert', c.pos, 0.3);
      if (c.t <= 0) {
        e.scene.remove(c.light); this.charges.splice(i, 1);
        e.fx.explosion(c.pos, 7, 0xffa040); e.audio.play('explosion', c.pos, 1); e.makeNoise(c.pos, 70);
        e.combat.area(c.pos, 8, 120 * (1 + this.mod('gadget')), { type: 'explosive', force: 16, stagger: 1.2, struct: 420 * (1 + this.mod('gadget')), src: 'widow' });
        if (P.pos.distanceTo(c.pos) < 6) e.hurtPlayer(14, c.pos, { type: 'explosive', knock: 10 });
      }
    }
    // stealth
    const wasSt = this.stealthMode;
    if (this.hit('e')) {
      if (this.stealthMode) { this.stealthT = 0; } else if (this.canUse('E')) { this.use('E'); this.stealthMode = true; this.stealthT = 8 + this.mod('stealth'); e.audio.play('scan', P.pos, 0.4); e.fx.burst(P.center(), { n: 16, color: 0x59c8ff, speed: 5, size: 0.5 }); }
    }
    if (this.stealthMode) {
      const free = this.has('ghoststep') && P.crouching;
      this.stealthT -= dt; if (!free) rt.energy -= 2.2 * dt;
      if (this.stealthT <= 0 || rt.energy <= 0) { this.stealthMode = false; }
    }
    if (wasSt && !this.stealthMode) { e.fx.burst(P.center(), { n: 12, color: 0x59c8ff, speed: 4, size: 0.4 }); }
    const hidden = this.stealthMode && this.revealT <= 0;
    P.stealth = this.ghost ? 1 : hidden ? 0.85 : 0;
    const targetA = this.ghost ? 0.12 : hidden ? 0.2 : this.stealthMode ? 0.55 : 1;
    this.fade += (targetA - this.fade) * Math.min(1, dt * 8); setOpacity(this.rig, this.fade);
    // cover
    P.inCover = false;
    if (P.crouching && P.onGround) { const f = this.fwd(); for (const d of [0.9, 1.4]) if (e.city.inBox(P.pos.x + f.x * d, P.pos.y + 0.8, P.pos.z + f.z * d)) { P.inCover = true; break; } }
    // aim
    const aiming = inp.rmb && !this.rolling; P.aiming = aiming; this.faceCam = aiming; this.slowMove = aiming; e.cam.aimZoom = aiming ? 0.7 : 0;
    // pistols
    if (inp.lmb && this.fireT <= 0 && rt.energy >= 0.6 && !this.rolling && !this.ghost) { this.fireT = 0.13; rt.energy -= 0.6; this.firePistol(aiming); }
    if (this.act === 'pistols' && this.actT <= 0) this.act = 'none';
    // scan
    if (this.hit('r') && this.canUse('R')) {
      this.use('R'); this.scanT = 8; e.scanT = 8; this.scanRing = 0; this.startAct('scan', 0.6, false); e.audio.play('scan', P.pos, 1);
      e.fx.shockwave(P.pos.clone().setY(P.pos.y + 0.5), 65, 0x59c8ff, 1.0, { sphere: true, alpha: 0.25 }); e.fx.groundRing(P.pos, 65, 0x59c8ff, 1.2);
    }
    if (this.scanT > 0) { this.scanT -= dt; e.scanT = this.scanT; }
    // electric shock
    if (this.hit('q') && this.canUse('Q')) this.shock();
    // ghost assault
    if (this.hit('ult') && this.ultReady && !this.ghost) this.ghostAssault();
    if (this.ghost) this.updateGhost(dt);
  }

  firePistol(aiming: boolean) {
    const e = this.e, P = this.P;
    this.altHand = !this.altHand; this.actAlt = this.altHand;
    this.startAct('pistols', 0.14, false); this.faceCam = true; if (e.input.locked) P.yaw = lerpYaw(P.yaw, e.cam.yaw);
    const m = this.muzzleOf(this.altHand ? 'R' : 'L', new V()); m.add(this.fwd().multiplyScalar(0.55));
    const spread = (aiming ? 0.003 : 0.016) * (P.crouching ? 0.6 : 1) * (1 + Math.min(1, P.speed / 10)) * (1 - Math.min(0.5, this.mod('precision')));
    const dir = e.aimDir(m); dir.x += rnd(-spread, spread); dir.y += rnd(-spread, spread); dir.z += rnd(-spread, spread); dir.normalize();
    const sneak = this.stealthMode && this.revealT <= 0 ? 2 : 1;
    const hit = e.hitscan(m, dir, 150);
    e.fx.beam(m, hit.point, 0x59ffcc, 0.09, 0.08); e.fx.glow(m, 0x59ffcc, 1.1, 0.07); e.fx.flashLight(hit.point, 0x59ffcc, 1.5, 0.08, 18);
    e.audio.play('laser', m, 0.55, rnd(1.05, 1.25));
    if (hit.enemy) { e.combat.hitEnemy(hit.enemy, 17 * sneak, dir, { type: 'energy', force: 1.5, stagger: 0.1, src: 'widow' }); e.fx.sparks(hit.point, 0x59ffcc, 5, 6); }
    else if (hit.target) hit.target.hit(12 * this.dmgMul(), { src: 'widow', type: 'physical' });
    else if (hit.kind !== 'none') { e.fx.sparks(hit.point, 0xffe08a, 3, 6); e.city.damageArea(hit.point, 0.8, 8, { struct: 3, src: 'widow' }); if (Math.random() < 0.15) e.fx.decal(hit.point, hit.normal, 0.5, 0); }
    if (this.stealthMode) this.breakStealth(1.0);
    e.makeNoise(P.pos, this.stealthMode ? 10 : 28);
  }

  plantDetonator() {
    const e = this.e, P = this.P;
    if (this.detCd > 0) { e.ui.toast('Detonator recharging', '#94a3b8'); return; }
    if (this.rt.energy < 15) { e.ui.toast('Not enough energy', '#ff6b4a'); return; }
    const near = e.enemies.nearest(P.pos, 20, (x) => !x.dead);
    const spot = near ? near.pos.clone().setY(near.pos.y + 0.35) : e.aim.point.clone();
    if (spot.distanceTo(P.pos) > 34) spot.copy(P.pos).addScaledVector(this.fwd(), 3);
    this.rt.energy -= 15; this.detCd = 6;
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
    light.position.copy(spot); e.scene.add(light);
    this.detonators.push(spot.clone()); this.detLights.push(light);
    e.audio.play('alert', spot, 0.8); e.fx.glow(spot, 0xff3030, 1.6, 0.3);
    e.ui.toast(near ? 'DETONATOR STUCK ON TARGET — press B to explode' : 'DETONATOR PLANTED — press B to explode', '#ff6b4a');
  }
  detonate() {
    const e = this.e, P = this.P;
    const spots = this.detonators.slice();
    for (const c of this.charges) spots.push(c.pos.clone());
    for (const l of this.detLights) e.scene.remove(l);
    for (const c of this.charges) e.scene.remove(c.light);
    this.detLights.length = 0; this.detonators.length = 0; this.charges.length = 0;
    const pw = 1 + this.mod('gadget');
    for (const s of spots) {
      e.fx.explosion(s.clone().setY(s.y + 0.6), 11, 0xff5030);
      e.fx.groundRing(s, 22, 0xff8040, 0.7);
      e.fx.shockwave(s.clone().setY(s.y + 1), 14, 0xff6030, 0.5, { sphere: true, alpha: 0.55 });
      e.fx.flashLight(s, 0xff8040, 4, 0.3, 40); e.audio.play('explosion', s, 1);
      const ev = e.city.nextEvent();
      e.combat.area(s.clone().setY(s.y + 1), 12, 180 * pw, { type: 'explosive', force: 24, stagger: 1.7, stun: 1.2, struct: 620 * pw, src: 'widow', event: ev });
      e.city.hurtCivilians(s, 16, 55, 'widow', ev); e.makeNoise(s, 95);
      if (P.pos.distanceTo(s) < 8) e.hurtPlayer(18, s, { type: 'explosive', knock: 12 });
    }
    if (spots.length) { e.fx.shake(0.9); e.fx.hitStop(0.08); e.ui.toast('DETONATED', '#ff6b4a'); this.breakStealth(1.2); }
  }
  shock() {
    const e = this.e, P = this.P;
    let t: Enemy | null = e.lockTarget ?? e.aim.enemy ?? e.enemies.nearest(P.pos, 28, (x) => x.pos.clone().sub(P.pos).setY(0).normalize().dot(this.fwd()) > 0.3);
    if (t && t.pos.distanceTo(P.pos) > 40) t = null;
    this.use('Q'); this.startAct('shootR', 0.4, false); P.yaw = e.input.locked ? e.cam.yaw : P.yaw;
    const h = this.muzzleOf('R', new V()); const pw = 1 + this.mod('gadget');
    const pt = t ? t.center().clone() : e.aim.point.clone();
    e.fx.lightning(h, pt, 0x59c8ff, 0.4, 0.14, 1.0); e.fx.shockwave(pt, 5, 0x59c8ff, 0.3, { sphere: true, alpha: 0.5 }); e.audio.play('electric', pt, 1); e.fx.flashLight(pt, 0x59c8ff, 3, 0.3, 30);
    if (t) {
      e.combat.hitEnemy(t, 26 * pw, new V(0, 0.1, 0), { type: 'electric', stun: 4 * (1 + this.mod('gadget') * 0.3), stagger: 1, force: 2, src: 'widow' });
      let prev = t.center().clone(); const hit = new Set<number>([t.id]);
      for (let i = 0; i < 3; i++) { const n = e.enemies.nearest(prev, 8, (x) => !hit.has(x.id)); if (!n) break; hit.add(n.id); e.fx.lightning(prev, n.center(), 0x59c8ff, 0.3, 0.09, 0.7); e.combat.hitEnemy(n, 14 * pw, new V(0, 0, 0), { type: 'electric', stun: 2.6, stagger: 0.5, src: 'widow' }); prev = n.center().clone(); }
    }
    e.city.damageArea(pt, 3.5, 40 * pw, { struct: 90 * pw, src: 'widow', force: 8 });
    this.breakStealth(1.0); e.makeNoise(P.pos, 25);
  }

  takedownTarget(): Enemy | null {
    const range = 2.6 + this.mod('takedown'); const P = this.P;
    return this.e.enemies.nearest(P.pos, range, (x) => !x.boss && x.state !== 'thrown' && x.state !== 'grabbed');
  }
  interactPrompt(): string | null {
    if (this.rt.dead || this.ghost) return null;
    const t = this.takedownTarget();
    if (t) return (t.awareness < 0.7 || t.stun > 0 ? 'Silent Takedown' : 'Takedown Strike') + ` — ${t.def.name}`;
    if (this.chargeCd <= 0 && this.rt.energy >= 15 && this.chargeSpot()) return 'Plant Explosive Charge';
    return null;
  }
  private chargeSpot(): THREE.Vector3 | null {
    const e = this.e, P = this.P;
    const car = e.city.nearestCar(P.pos, 5.5); if (car) return car.pos.clone().setY(car.pos.y + 1);
    for (const pr of e.city.props) { if (pr.alive && (pr.type === 4 || pr.type === 3 || pr.type === 5) && Math.hypot(pr.x - P.pos.x, pr.z - P.pos.z) < 4) return new V(pr.x, pr.y + 0.8, pr.z); }
    const f = this.fwd(); const b = e.city.inBox(P.pos.x + f.x * 2.2, P.pos.y + 1, P.pos.z + f.z * 2.2); if (b) return new V(P.pos.x + f.x * 2, P.pos.y + 1, P.pos.z + f.z * 2);
    return null;
  }
  interact(): boolean {
    const e = this.e, P = this.P;
    const t = this.takedownTarget();
    if (t) {
      const silent = t.awareness < 0.7 || t.stun > 0 || t.state === 'patrol' || t.state === 'investigate';
      P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z); this.startAct('takedown', 0.5, true);
      if (silent || t.hp < t.maxHp * 0.25) {
        e.combat.hitEnemy(t, t.hp + 50, this.fwd(), { type: 'physical', force: 2, src: 'takedown', noCrit: true }); e.audio.play('takedown', t.pos, 0.8); e.fx.burst(t.center(), { n: 8, color: 0x59c8ff, speed: 4, size: 0.4 }); e.ui.toast('Silent takedown', '#59c8ff');
      } else { e.combat.hitEnemy(t, 70 * (1 + this.mod('takedown') * 0.1), this.fwd(), { type: 'physical', force: 10, stagger: 1.4, stun: 2, src: 'widow' }); e.audio.play('punch', t.pos, 1); e.fx.hitStop(0.06); }
      this.rt.energy = Math.min(this.rt.maxEnergy, this.rt.energy + 3 * this.mod('takedown') / 1.5);
      return true;
    }
    if (this.chargeCd <= 0 && this.rt.energy >= 15) {
      const s = this.chargeSpot(); if (!s) return false;
      this.rt.energy -= 15; this.chargeCd = 6; this.startAct('takedown', 0.4, false);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3030 })); light.position.copy(s); e.scene.add(light);
      this.charges.push({ pos: s, t: 3, light }); e.audio.play('alert', s, 0.8); e.ui.toast('Charge planted — move away!', '#ff8a4a'); return true;
    }
    return false;
  }
  ghostAssault() {
    const e = this.e, P = this.P; this.spendUlt();
    const list = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 50).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 8);
    e.ui.toast('GHOST ASSAULT', '#59c8ff'); P.invuln = 99;
    if (!list.length) { this.stealthMode = true; this.stealthT = 12; P.invuln = 1; e.ui.toast('No targets — stealth enhanced', '#59c8ff'); return; }
    e.locks = list.slice(); this.ghost = { list, i: 0, t: 0.9 }; this.startAct('cast', 0.8, true); e.cinematic(0.9, 0.4);
    this.stealthMode = true; this.stealthT = 14; e.fx.shockwave(P.center(), 8, 0x59c8ff, 0.5, { sphere: true, alpha: 0.4 });
  }
  private updateGhost(dt: number) {
    const e = this.e, P = this.P; const g = this.ghost!; g.t -= dt; P.invuln = 99;
    if (g.t > 0) return;
    while (g.i < g.list.length && g.list[g.i].dead) g.i++;
    if (g.i >= g.list.length) { this.ghost = null; P.invuln = 0.6; e.locks = []; e.fx.burst(P.center(), { n: 20, color: 0x59c8ff, speed: 6, size: 0.6 }); return; }
    const t = g.list[g.i]; g.i++; g.t = 0.26;
    const from = P.center().clone();
    const behind = t.pos.clone().add(new V(Math.sin(t.yaw), 0, Math.cos(t.yaw)).multiplyScalar(-1.6));
    e.fx.burst(from, { n: 14, color: 0x59c8ff, speed: 6, size: 0.6 }); e.fx.lightning(from, t.center(), 0x59c8ff, 0.2, 0.08, 0.8);
    P.pos.set(behind.x, t.pos.y, behind.z); P.vel.set(0, 0, 0); P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
    e.combat.hitEnemy(t, 95, this.fwd(), { type: 'physical', force: 8, stagger: 1.2, stun: 1.5, src: 'widow', noCrit: true }); e.fx.hitStop(0.05);
    e.audio.play('takedown', t.pos, 0.8); e.fx.sparks(t.center(), 0x59c8ff, 10, 9); this.startAct(g.i % 2 ? 'punchR' : 'kick', 0.24, true);
  }
}
const lerpYaw = (a: number, b: number) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * 0.5; };
