// Captain America (shield / tactics) and Hulk (strength / destruction)
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { Hero, type HurtInfo } from './base';
import { buildShield } from './model';
import type { Enemy } from '../ai/enemies';
import type { Car } from '../world/city';

const V = THREE.Vector3;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// =============================================================== CAPTAIN AMERICA
type ShieldState = 'hand' | 'out' | 'return' | 'storm';
export class Cap extends Hero {
  shield: THREE.Group; thrown: THREE.Group; sState: ShieldState = 'hand'; sPos = new V(); sVel = new V(); sT = 0; sHit = new Set<number>(); bounces = 0; sTick = 0; sSpin = 0;
  stormList: Enemy[] = []; stormI = 0; blockT = 0; combo = 0; comboT = 0; later: { t: number; fn: () => void }[] = []; mount = 'arm'; stormBurst = 0;

  constructor(e: Engine) {
    super(e, 'cap');
    this.cfg = { walk: 4.5, run: 9.5, sprint: 14, jump: 11.5, crouch: 3.2, accel: 14, gravity: 28, dodgeSpeed: 16 };
    this.shield = this.rig.extras.shield as THREE.Group; this.mountShield('arm');
    this.thrown = buildShield(this.rig.b, 0.42); this.thrown.visible = false; e.scene.add(this.thrown);
  }
  dispose() { this.e.scene.remove(this.thrown); super.dispose(); }
  reset() { super.reset(); this.catchShield(true); this.later.length = 0; this.mountShield('arm'); }
  protected canSlide() { return true; }
  mountShield(m: 'arm' | 'front' | 'none') {
    this.mount = m; this.shield.visible = m !== 'none';
    if (m === 'arm') { this.rig.foreL.add(this.shield); this.shield.position.set(0.13, -0.17, 0); this.shield.rotation.set(0, Math.PI / 2, 0); }
    else if (m === 'front') { this.rig.torso.add(this.shield); this.shield.position.set(0.04, 0.32, 0.38); this.shield.rotation.set(0, 0, 0); }
  }
  private defer(t: number, fn: () => void) { this.later.push({ t, fn }); }

  onHurt(amount: number, info: HurtInfo) {
    const e = this.e, P = this.P;
    amount *= 1 - this.mod('def');
    if (P.blocking && this.sState !== 'out' && !info.unblockable) {
      const from = info.src?.pos ?? info.dir ? (info.src?.pos ? info.src.pos.clone().sub(P.pos) : info.dir!.clone().negate()) : null;
      const f = this.fwd(); const ok = !from || (from.setY(0).normalize().dot(f) > -0.2);
      if (ok) {
        const parry = this.blockT < 0.28;
        const red = parry ? 1 : 0.88 + Math.min(0.1, this.mod('def') * 0.3);
        this.rt.energy = Math.max(0, this.rt.energy - amount * (parry ? 0 : 0.35));
        const pt = P.center().clone().addScaledVector(f, 0.8); e.fx.sparks(pt, 0xffffff, 10, 9); e.fx.shockwave(pt, parry ? 4 : 2, 0xbfd8ff, 0.3, { sphere: true, alpha: 0.5 }); e.audio.play('shield_hit', pt, 1);
        if (parry) { e.fx.hitStop(0.06); e.fx.text(pt, 'PARRY', '#7ac8ff', true); if (info.src && info.src.takeDamage) { info.src.stagger = Math.max(info.src.stagger, 1.2); } }
        if (info.bullet && this.has('reflect') && info.proj) {
          const p = info.proj; e.projectiles.spawn({ kind: 'bolt', pos: P.center().clone().addScaledVector(f, 1), vel: p.vel.clone().negate().setLength(70), team: 'player', color: 0xbfd8ff, life: 2, r: 0.4, onHit: (_p: any, h: any) => { if (h.kind === 'enemy') e.combat.hitEnemy(h.enemy, 25, new V(0, 0, 0), { type: 'energy', force: 4, stagger: 0.4, src: 'cap' }); return true; } });
        }
        if (this.rt.energy <= 0 && !parry) { this.hurtT = 0.4; P.blocking = false; e.ui.toast('Guard broken!', '#ff6b4a'); this.rt.energy = 0; this.blockT = -1; }
        return amount * (1 - red);
      }
    }
    return amount;
  }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    this.comboT -= dt; if (this.comboT <= 0 && this.actT <= 0) this.combo = 0;
    this.updateShield(dt);
    // block
    const wantBlock = inp.rmb && this.act === 'none' && !this.rolling && !this.sliding && this.rt.energy > 0.5 && this.sState !== 'storm';
    if (wantBlock) { if (!P.blocking) { P.blocking = true; this.blockT = 0; this.mountShield('front'); } this.blockT += dt; this.act = 'block'; this.actT = 0.05; this.actLock = false; this.faceCam = true; }
    else if (P.blocking) { P.blocking = false; this.act = 'none'; this.actT = 0; this.faceCam = false; if (this.sState === 'hand') this.mountShield('arm'); }
    // combo
    if ((inp.lmbPressed || (inp.lmb && this.comboT > 0)) && !P.blocking && this.actT <= 0.05) this.comboStrike();
    // shield throw
    if (this.hit('e') && this.canUse('E') && this.sState === 'hand' && !P.blocking) this.throwShield();
    // recall
    if (this.hit('r') && this.canUse('R')) { if (this.sState === 'out') { this.use('R'); this.sState = 'return'; this.sT = 0; this.sHit.clear(); this.sVel.multiplyScalar(0.2); e.audio.play('whoosh', this.sPos, 0.8); e.fx.shockwave(this.sPos, 3, 0x9fd8ff, 0.3, { sphere: true, alpha: 0.5 }); } }
    // bash
    if (this.hit('q') && this.canUse('Q') && this.actT <= 0.05) this.bash();
    // vibranium storm
    if (this.hit('ult') && this.ultReady && this.sState === 'hand') this.vibraniumStorm();
  }

  comboStrike() {
    const e = this.e, P = this.P;
    const idx = this.combo % 4; this.combo++; this.comboT = 0.8;
    const tgt = e.enemies.nearest(P.pos, 7, (x) => x.pos.clone().sub(P.pos).setY(0).normalize().dot(this.fwd()) > 0.2);
    if (tgt) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z); else if (e.input.locked) P.yaw = e.cam.yaw;
    const dmg = 18 * (1 + this.mod('shieldDmg') * 0.3);
    const acts = ['punchR', 'punchL', 'kick', 'bash'], durs = [0.32, 0.32, 0.38, 0.5];
    this.startAct(acts[idx], durs[idx], true); this.actAlt = idx === 1;
    if (idx === 3) this.mountShield('front'); else if (this.mount === 'front' && !P.blocking) this.mountShield('arm');
    P.vel.addScaledVector(this.fwd(), idx === 3 ? 9 : 5); e.audio.play('whoosh', P.pos, 0.5);
    this.defer(durs[idx] * 0.45, () => {
      this.meleeHit(3.0, 0.15, dmg * (idx === 3 ? 2.2 : idx === 2 ? 1.3 : 1), { force: idx === 3 ? 16 : 6, stagger: idx === 3 ? 1.1 : 0.35, lift: idx === 3 ? 6 : 0, struct: dmg * 2, sfx: idx === 3 ? 'shield_hit' : 'punch', hitStop: idx === 3 ? 0.06 : 0.025, shake: idx === 3 ? 0.3 : 0.05 });
      if (idx === 3) { const c = P.pos.clone().addScaledVector(this.fwd(), 2); c.y += 1; e.fx.shockwave(c, 3.5, 0x9fd8ff, 0.3, { sphere: true, alpha: 0.4 }); }
    });
    this.defer(durs[idx] + 0.05, () => { if (this.act === 'none' && !P.blocking && this.mount === 'front') this.mountShield('arm'); });
  }

  bash() {
    const e = this.e, P = this.P;
    this.use('Q'); this.startAct('bash', 0.55, true); this.mountShield('front'); P.invuln = Math.max(P.invuln, 0.3);
    P.yaw = e.input.locked ? e.cam.yaw : P.yaw; P.vel.addScaledVector(this.fwd(), 15); e.audio.play('whoosh', P.pos, 0.8);
    this.defer(0.22, () => {
      const c = P.pos.clone().addScaledVector(this.fwd(), 2.4); c.y += 1;
      this.meleeHit(4.4, 0.25, 55 * (1 + this.mod('shieldDmg') * 0.5), { force: 22, stagger: 1.6, lift: 5, stun: 0.6, struct: 220, sfx: 'shield_hit', hitStop: 0.08, shake: 0.5 });
      e.fx.shockwave(c, 5, 0x9fd8ff, 0.35, { sphere: true, alpha: 0.5 }); e.fx.sparks(c, 0xffffff, 14, 11); e.fx.decal(P.pos.clone().addScaledVector(this.fwd(), 2.5), new V(0, 1, 0), 2.5, 1);
    });
    this.defer(0.65, () => { if (!P.blocking) this.mountShield('arm'); });
  }

  throwShield() {
    const e = this.e, P = this.P;
    this.use('E'); this.sState = 'out'; this.sT = 0; this.sHit.clear(); this.bounces = 2 + this.mod('ricochet'); this.sTick = 0;
    this.startAct('throwL', 0.4, false); this.actAlt = true; this.mountShield('none');
    this.muzzleOf('L', this.sPos); const dir = e.aimDir(this.sPos);
    // auto-aim assist to enemy near crosshair
    const t = e.lockTarget ?? e.aim.enemy; if (t) dir.copy(t.center().clone().sub(this.sPos).normalize());
    this.sVel.copy(dir).multiplyScalar(58 * (1 + this.mod('return')));
    this.thrown.visible = true; this.thrown.position.copy(this.sPos);
    e.audio.play('shield_throw', this.sPos, 1); e.makeNoise(P.pos, 25);
    if (e.input.locked) P.yaw = e.cam.yaw;
  }
  catchShield(silent = false) {
    if (this.sState === 'hand') return;
    this.sState = 'hand'; this.thrown.visible = false; if (!this.P.blocking) this.mountShield('arm'); else this.mountShield('front');
    if (!silent) { const h = this.muzzleOf('L'); this.e.audio.play('shield_catch', h, 1); this.e.fx.sparks(h, 0xffffff, 10, 9); this.e.fx.shockwave(h, 2.5, 0x9fd8ff, 0.3, { sphere: true, alpha: 0.5 }); this.startAct('punchL', 0.2, false); }
  }
  private ricochet(from: THREE.Vector3, exclude: number): Enemy | null {
    return this.e.enemies.nearest(from, 22, (x) => !x.dead && !this.sHit.has(x.id) && x.id !== exclude && this.e.city.clearFraction(from, x.center()) > 0.9);
  }
  private hitEnemyWithShield(en: Enemy, dmg: number) {
    const e = this.e; const dir = this.sVel.clone().normalize();
    e.combat.hitEnemy(en, dmg * (1 + this.mod('shieldDmg')), dir, { type: 'physical', force: 9, stagger: 0.7, src: 'cap', struct: 0 });
    this.sHit.add(en.id); const c = en.center();
    e.fx.sparks(c, 0xffffff, 12, 10); e.fx.shockwave(c, 3, 0x9fd8ff, 0.3, { sphere: true, alpha: 0.5 }); e.audio.play('shield_hit', c, 1, rnd(0.9, 1.2)); e.fx.hitStop(0.045); e.fx.shake(0.12);
  }
  private updateShield(dt: number) {
    if (this.sState === 'hand') return;
    const e = this.e, P = this.P; this.sT += dt; this.sSpin += dt * 30; this.sTick -= dt;
    const hand = this.muzzleOf('L', new V());
    if (this.sState === 'out') {
      const step = this.sVel.clone().multiplyScalar(dt); const prev = this.sPos.clone();
      this.sPos.add(step);
      // enemy collisions
      for (const en of e.enemies.list) {
        if (en.dead || this.sHit.has(en.id)) continue;
        if (en.center().distanceTo(this.sPos) < en.radius + 1.0) {
          this.hitEnemyWithShield(en, 38);
          const nxt = this.bounces > 0 ? this.ricochet(this.sPos, en.id) : null;
          if (nxt) { this.bounces--; this.sVel.copy(nxt.center().clone().sub(this.sPos).normalize().multiplyScalar(this.sVel.length())); }
          else { this.sState = 'return'; this.sT = 0; this.sHit.clear(); }
          break;
        }
      }
      for (const t of e.combat.targets) if (t.alive && t.pos.distanceTo(this.sPos) < t.radius + 1.0 && !this.sHit.has(1e6 + t.id.length)) { this.sHit.add(1e6 + t.id.length); t.hit(40 * (1 + this.mod('shieldDmg')) * this.dmgMul(), { src: 'cap', type: 'physical' }); e.fx.sparks(t.pos, 0xffffff, 12, 10); e.audio.play('shield_hit', t.pos, 1); if (this.bounces > 0) { this.bounces--; const nxt = this.ricochet(this.sPos, -1); if (nxt) this.sVel.copy(nxt.center().clone().sub(this.sPos).normalize().multiplyScalar(this.sVel.length())); } }
      // world hit
      const dir = step.clone().normalize(); const w = e.city.raycast(prev, dir, step.length() + 0.4, 0.5);
      if (w && (w.kind === 'building' || w.kind === 'ground')) {
        e.fx.sparks(w.point, 0xffeeaa, 12, 11); e.fx.shockwave(w.point, 2.5, 0xffffff, 0.25, { sphere: true, alpha: 0.5 }); e.audio.play('shield_hit', w.point, 1);
        if (w.box?.b) e.city.damageBuilding(w.box.b, 90 * (1 + this.mod('shieldDmg')), w.point);
        const nxt = this.bounces > 0 ? this.ricochet(this.sPos, -1) : null;
        if (nxt) { this.bounces--; this.sVel.copy(nxt.center().clone().sub(this.sPos).normalize().multiplyScalar(this.sVel.length())); this.sPos.addScaledVector(w.normal, 0.6); }
        else { this.sState = 'return'; this.sT = 0; this.sHit.clear(); }
      }
      if (this.sT > 0.9 || this.sPos.distanceTo(hand) > 48) { this.sState = 'return'; this.sT = 0; this.sHit.clear(); }
    } else if (this.sState === 'return') {
      const d = hand.clone().sub(this.sPos); const dist = d.length();
      const sp = Math.min(115, 38 + this.sT * 170) * (1 + this.mod('return') * 0.8);
      this.sVel.copy(d.normalize().multiplyScalar(sp)); this.sPos.addScaledVector(this.sVel, dt);
      for (const en of e.enemies.list) {
        if (en.dead || this.sHit.has(en.id)) continue;
        if (en.center().distanceTo(this.sPos) < en.radius + 1.0) this.hitEnemyWithShield(en, 22);
      }
      if (dist < 1.7 || this.sT > 5 || dist > 220) { this.catchShield(); return; }
    } else if (this.sState === 'storm') {
      const t = this.stormList[this.stormI];
      if (!t || this.sT > 6 || this.stormI >= this.stormList.length) { this.sState = 'return'; this.sT = 0; this.sHit.clear(); e.fx.flashScreen(0.2, '#9fd8ff'); }
      else if (t.dead) { this.stormI++; }
      else {
        const c = t.center(); const d = c.clone().sub(this.sPos); const dist = d.length(); const sp = 110;
        this.sVel.copy(d.normalize().multiplyScalar(sp)); this.sPos.addScaledVector(this.sVel, dt);
        if (dist < t.radius + 1.3) {
          this.sHit.clear(); this.hitEnemyWithShield(t, 85); this.stormI++; e.fx.lightning(P.center(), c, 0x9fd8ff, 0.2, 0.06, 0.6);
          e.combat.area(c, 3.5, 25, { force: 6, stagger: 0.8, struct: 120, src: 'cap' });
        }
      }
    }
    this.thrown.position.copy(this.sPos);
    // orient: face perpendicular to travel, spin around own axis
    const side = new V(-this.sVel.z, 0, this.sVel.x).normalize(); if (side.lengthSq() < 0.01) side.set(1, 0, 0);
    this.thrown.lookAt(this.sPos.clone().add(side)); this.thrown.rotateZ(this.sSpin);
    e.fx.trail(this.sPos, this.sState === 'storm' ? 0xbfe4ff : 0x9fd8ff, 0.6, 0.3, 0.1);
    if (Math.random() < dt * 10) e.fx.sparks(this.sPos, 0xffffff, 1, 3);
    if (this.sTick <= 0) { this.sTick = 0.08; e.city.damageArea(this.sPos, 1.5, 10, { struct: 45 * (1 + this.mod('shieldDmg')), force: 4, src: 'cap' }); }
  }

  vibraniumStorm() {
    const e = this.e, P = this.P; this.spendUlt();
    this.stormList = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 38).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 10 + this.mod('ricochet'));
    // repeat targets so each is struck multiple times when few enemies
    if (this.stormList.length && this.stormList.length < 5) this.stormList = [...this.stormList, ...this.stormList, ...this.stormList];
    this.startAct('ult', 1.2, true); P.invuln = 1.6; e.cinematic(1.4, 0.3);
    this.muzzleOf('L', this.sPos); this.sState = 'storm'; this.sT = 0; this.stormI = 0; this.sHit.clear(); this.mountShield('none'); this.thrown.visible = true;
    if (!this.stormList.length) { // no targets: blast ring then return
      e.fx.groundRing(P.pos, 14, 0x9fd8ff, 0.7); e.combat.area(P.center(), 12, 80, { force: 14, src: 'cap', struct: 200 }); this.sState = 'return';
    }
    e.fx.shockwave(P.center(), 10, 0x9fd8ff, 0.6, { sphere: true, alpha: 0.5 }); e.ui.toast('VIBRANIUM STORM', '#9fd8ff');
  }
}

// =============================================================== HULK
export class Hulk extends Hero {
  rageT = 0; grabbed: Enemy | null = null; held: Car | null = null; thrownCar: Car | null = null; climbing = false; pounding = false; later: { t: number; fn: () => void }[] = []; combo = 0; comboT = 0; runSmashT = 0; grabT = 0; heldT = 0; rageMesh: THREE.Object3D; airJumps = 1;
  jumpBoosting = false; jumpBoostT = 0; peakY = 0; airStartY = 0; wasAir = false;

  constructor(e: Engine) {
    super(e, 'hulk');
    this.cfg = { walk: 5, run: 10, sprint: 16, jump: 19, crouch: 4, accel: 8, gravity: 30, dodgeSpeed: 18 };
    this.rageMesh = this.rig.extras.rage;
  }
  reset() { super.reset(); this.dropAll(); this.rageT = 0; this.rageMesh.visible = false; this.later.length = 0; this.climbing = false; this.pounding = false; this.speedMul = 1; this.airJumps = 1; this.jumpBoosting = false; this.jumpBoostT = 0; this.wasAir = false; }
  private dropAll() {
    if (this.grabbed) { this.grabbed.state = 'combat'; this.grabbed.vy = 0; this.grabbed = null; }
    if (this.held) { this.held.mode = 'tumble'; this.held.timer = 2; this.held = null; }
  }
  private defer(t: number, fn: () => void) { this.later.push({ t, fn }); }
  get rage() { return this.rageT > 0; }
  get dm() { return (1 + this.mod('str')) * (this.rage ? 1.8 : 1); }
  get rr() { return this.rage ? 1.5 : 1; }
  get atkSpeed() { return this.rage ? 1.4 : 1; }
  get destroy() { return (1 + this.mod('destroy')) * (this.rage ? 1.6 : 1); }
  onHurt(a: number) { return a * (this.rage ? 0.5 : 0.8); }

  onJumpPress() {
    const P = this.P, e = this.e;
    if (P.onGround || this.coyote > 0) {
      const leap = this.key('sprint') && (this.key('forward') || this.key('left') || this.key('right') || this.key('back'));
      const jm = 1 + this.mod('jump');
      if (leap) { const f = this.wish.lengthSq() > 0.1 ? this.wish : this.fwd(); P.vel.set(f.x * 34 * jm, 25 * Math.sqrt(jm), f.z * 34 * jm); e.audio.play('whoosh', P.pos, 0.8); }
      else P.vel.y = this.cfg.jump * jm;
      P.onGround = false; this.coyote = 0; this.airJumps = 1;
      this.jumpBoosting = true; this.jumpBoostT = 0.5; this.airStartY = P.pos.y; this.peakY = P.pos.y; this.wasAir = true;
      e.fx.dust(P.pos, 8, 3); e.fx.groundRing(P.pos, 5, 0xbbaa88, 0.4); e.audio.play('hulkstep', P.pos, 1); e.fx.shakeAt(P.pos, 0.15);
    } else if (this.airJumps > 0 && !this.climbing) {
      const jm = 1 + this.mod('jump');
      P.vel.y = this.cfg.jump * 1.15 * jm;
      this.airJumps--; P.onGround = false; this.coyote = 0;
      this.jumpBoosting = true; this.jumpBoostT = 0.38;
      const f = this.fwd(); P.vel.x += f.x * 7 * jm; P.vel.z += f.z * 7 * jm;
      e.fx.groundRing(P.pos.clone().setY(P.pos.y + 0.4), 7, 0x9cff7a, 0.35);
      e.fx.burst(P.center(), { n: 14, color: 0x9cff7a, speed: 9, size: 0.8, life: 0.5 });
      e.fx.shakeAt(P.pos, 0.25); e.audio.play('smash', P.pos, 0.6);
    }
  }
  onLand(speed: number) {
    super.onLand(speed);
    this.airJumps = 1; this.jumpBoosting = false; this.wasAir = false;
    if (speed > 9 || this.pounding) {
      const e = this.e, P = this.P;
      const fall = Math.max(0, this.peakY - P.pos.y);
      const hm = 1 + Math.min(2.2, fall / 42);
      const big = (this.pounding ? 1.5 : Math.min(1.4, Math.max(0.6, speed / 18))) * hm;
      const r = Math.min(72, (11 + speed * 0.4) * this.rr * big * (1 + this.mod('destroy') * 0.5));
      const c = P.pos.clone();
      this.shock(c, r, 95 * big * this.dm, 32 * big, Math.min(2.6, 1.1 + hm * 0.45), 1.6 * big);
      if (fall > 45) { e.ui.showBanner('MEGA SLAM', `${Math.round(fall)}m DROP`, '#7ee06a'); e.fx.flashScreen(0.35, '#9cff7a'); }
      this.pounding = false;
    }
    this.peakY = this.P.pos.y;
  }
  shock(c: THREE.Vector3, r: number, dmg: number, force: number, shake: number, struct = 1) {
    const e = this.e;
    e.fx.groundRing(c, r * 1.8, 0xddccaa, 0.8); e.fx.groundRing(c, r * 1.25, 0xffffff, 0.55); e.fx.groundRing(c, r, 0x9cff7a, 0.4);
    e.fx.dust(c, 22, 5); e.fx.shockwave(c.clone().setY(c.y + 0.5), r, 0xffeecc, 0.5, { sphere: true, alpha: 0.55 });
    e.fx.decal(c, new V(0, 1, 0), r * 1.6, 1); e.fx.debrisBurst(c, 22, 0x777777, r, 0.9, 8); e.fx.shake(shake); e.fx.hitStop(0.09); e.audio.play('smash', c, 1);
    e.combat.area(c.clone().setY(c.y + 1), r, dmg * 1.35, { force: force * 1.2, stagger: 2, lift: force * 0.22, struct: 700 * struct * this.destroy, src: 'hulk', type: 'physical', stun: this.has('thunderclap') ? 2.6 : undefined });
    this.defer(0.16, () => {
      e.fx.groundRing(c, r * 2.1, 0xffffff, 0.5); e.fx.shockwave(c.clone().setY(c.y + 1), r * 1.4, 0xffffff, 0.4, { sphere: true, alpha: 0.3 });
      e.combat.area(c.clone().setY(c.y + 1.2), r * 0.85, dmg * 0.65, { force: force * 0.7, stagger: 0.9, lift: force * 0.1, struct: 260 * struct * this.destroy, src: 'hulk', type: 'physical' });
    });
    e.makeNoise(c, 110);
  }

  protected pre(dt: number) {
    const e = this.e, P = this.P;
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    this.comboT -= dt; if (this.comboT <= 0 && this.actT <= 0) this.combo = 0;
    if (!P.onGround) this.peakY = Math.max(this.peakY, P.pos.y);
    if (this.jumpBoosting) {
      if (this.key('jump') && !P.onGround && !this.climbing && this.jumpBoostT > 0) {
        const cap = this.airJumps > 0 ? 34 : 43;
        P.vel.y = Math.min(cap * (1 + this.mod('jump')), P.vel.y + 62 * dt);
        this.jumpBoostT -= dt;
        if (Math.random() < dt * 18) e.fx.burst(P.center(), { n: 1, color: 0x9cff7a, speed: 3, size: 0.7, life: 0.35 });
      } else this.jumpBoosting = false;
    }
    if (this.rageT > 0) { this.rageT -= dt; this.rageMesh.visible = true; this.speedMul = 1.25; this.rt.hp = Math.min(this.rt.maxHp, this.rt.hp + 6 * dt); if (Math.random() < dt * 15) e.fx.burst(P.center(), { n: 1, color: 0x6dff6d, speed: 4, size: 0.9, life: 0.5 }); if (this.rageT <= 0) { this.rageMesh.visible = false; this.speedMul = 1; e.ui.toast('Rage subsiding', '#7ee06a'); } }
    // climbing
    if (this.key('forward') && this.key('jump') && this.wallHit && !P.onGround && this.wallN.lengthSq() > 0.1) { this.climbing = true; }
    if (this.climbing) {
      if (!this.key('jump') || !this.key('forward')) this.climbing = false;
      else if (!this.wallHit) { P.vel.x += -this.wallN.x * 10; P.vel.z += -this.wallN.z * 10; P.vel.y = 9; this.climbing = false; }
      else { P.vel.y = 10; P.vel.x -= this.wallN.x * 2; P.vel.z -= this.wallN.z * 2; if (Math.random() < dt * 8) e.fx.dust(P.pos.clone().setY(P.pos.y + 2), 2, 1.5); this.e.fx.shakeAt(P.pos, 0.03); }
    }
    // ground pound
    if (!P.onGround && this.hit('crouch') && !this.pounding) { this.pounding = true; P.vel.y = -48; P.vel.x *= 0.3; P.vel.z *= 0.3; e.audio.play('whoosh', P.pos, 0.8); }
    // sprint smashing through props
    this.runSmashT -= dt;
    if (P.sprinting && P.speed > 9 && this.runSmashT <= 0) { this.runSmashT = 0.15; const c = P.pos.clone().addScaledVector(this.fwd(), 2.5); c.y += 1.2; e.city.damageArea(c, 2.6, 20, { force: 14, struct: this.wallHit ? 90 * this.destroy : 0, src: 'hulk' }); if (this.wallHit) e.fx.dust(c, 3, 3); }
  }
  protected applyPhysics(dt: number) {
    if (this.climbing) this.P.vel.y = Math.max(this.P.vel.y, 8);
    super.applyPhysics(dt);
  }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    // held objects follow the hands
    if (this.grabbed) {
      this.grabT += dt; const g = this.grabbed;
      if (g.dead) { this.grabbed = null; } else {
        const h = this.muzzleOf('R', new V()); g.pos.set(h.x, h.y - 0.3, h.z); g.yaw += dt * 3; g.state = 'grabbed'; g.vel.set(0, 0, 0); g.vy = 0;
        if (this.act === 'none') { this.act = 'grab'; this.actT = 0.1; this.actLock = false; }
        if (this.grabT > 7) this.throwGrabbed();
      }
    }
    if (this.held) {
      this.heldT += dt; const c = this.held; c.pos.copy(P.pos); c.pos.y += 3.7 * 1.0 + 0.3; c.yaw += dt * 0.5; c.vel.set(0, 0, 0);
      if (this.act === 'none') { this.act = 'lift'; this.actT = 0.1; this.actLock = false; }
      if (this.heldT > 10) this.throwCar();
    }
    if (this.thrownCar) {
      const c = this.thrownCar;
      if (c.mode !== 'tumble' || !c.thrown) this.thrownCar = null;
      else for (const en of e.enemies.list) { if (en.dead) continue; if (en.center().distanceTo(c.pos) < en.radius + 2.6 && c.vel.length() > 8) { e.combat.hitEnemy(en, 90 * this.dm, c.vel.clone().normalize(), { force: 22, stagger: 2, src: 'hulk', type: 'physical' }); e.fx.hitStop(0.06); if (!c.exploded) e.city.hurtCar(c, 999, new V(0, 1, 0), 0, 'hulk'); this.thrownCar = null; break; } }
    }
    // punch combo
    const free = this.actT <= 0.05;
    if ((inp.lmbPressed || (inp.lmb && this.comboT > 0)) && free && !this.grabbed && !this.held) this.punch();
    else if (inp.lmbPressed && this.grabbed) this.throwGrabbed();
    // smash (RMB)
    if (inp.rmbPressed && free && this.canUse('RMB') && !this.grabbed && !this.held) this.smash();
    // grab/throw (E)
    if (this.hit('e')) { if (this.grabbed) this.throwGrabbed(); else if (!this.held && this.canUse('E') && free) this.tryGrab(); }
    // shockwave (Q)
    if (this.hit('q') && this.canUse('Q') && free && !this.grabbed && !this.held) this.clap();
    // vehicle (R)
    if (this.hit('r')) { if (this.held) this.throwCar(); else if (!this.grabbed && this.canUse('R') && free) this.liftCar(); }
    // rage (G)
    if (this.hit('ult') && this.ultReady && !this.rage) this.enrage();
  }

  punch() {
    const e = this.e, P = this.P;
    const idx = this.combo % 3; this.combo++; this.comboT = 0.9;
    const tgt = e.enemies.nearest(P.pos, 9, (x) => x.pos.clone().sub(P.pos).setY(0).normalize().dot(this.fwd()) > 0.2);
    if (tgt) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z); else if (e.input.locked) P.yaw = e.cam.yaw;
    const dur = [0.5, 0.5, 0.65][idx] / this.atkSpeed;
    this.startAct(idx === 1 ? 'punchL' : idx === 2 ? 'slam' : 'punchR', dur, true); this.actAlt = idx === 1;
    P.vel.addScaledVector(this.fwd(), 5); e.audio.play('whoosh', P.pos, 0.7);
    this.defer(dur * (idx === 2 ? 0.55 : 0.45), () => {
      const d = 52 * this.dm * (idx === 2 ? 1.5 : 1);
      this.meleeHit(5.2 * this.rr * 1.0, 0.1, d, { force: idx === 2 ? 26 : 15, stagger: idx === 2 ? 1.5 : 0.7, lift: idx === 2 ? 6 : 0, struct: 240 * this.destroy * (idx === 2 ? 1.6 : 1), sfx: 'punch', hitStop: idx === 2 ? 0.09 : 0.05, shake: idx === 2 ? 0.7 : 0.35 });
      const c = P.pos.clone().addScaledVector(this.fwd(), 3.6); c.y += 2; e.fx.shockwave(c, 4, 0xffeecc, 0.25, { sphere: true, alpha: 0.35 }); e.fx.dust(c.clone().setY(P.pos.y + 0.3), 4, 2);
      if (idx === 2) { e.fx.groundRing(P.pos.clone().addScaledVector(this.fwd(), 3), 6, 0xddccaa, 0.4); e.fx.decal(P.pos.clone().addScaledVector(this.fwd(), 3.6), new V(0, 1, 0), 3, 1); }
    });
  }
  smash() {
    const e = this.e, P = this.P;
    this.use('RMB', this.rage ? 0.6 : 1); const dur = 0.85 / this.atkSpeed; this.startAct('slam', dur, true); e.audio.play('whoosh', P.pos, 0.9);
    if (e.input.locked) P.yaw = e.cam.yaw;
    this.defer(dur * 0.55, () => {
      const c = P.pos.clone().addScaledVector(this.fwd(), 4.2);
      this.shock(c, 14 * this.rr * (1 + this.mod('destroy') * 0.4), 175 * this.dm, 36, 1.5, 2.2);
      // ground cracks line forward
      for (let i = 1; i <= 3; i++) e.fx.decal(P.pos.clone().addScaledVector(this.fwd(), 4 + i * 4), new V(0, 1, 0), 5, 1);
    });
  }
  clap() {
    const e = this.e, P = this.P;
    this.use('Q'); const dur = 0.75 / this.atkSpeed; this.startAct('clap', dur, true);
    this.defer(dur * 0.45, () => {
      const c = P.pos.clone();
      for (let i = 0; i < 4; i++) setTimeout(() => { if (!e.disposed) e.fx.groundRing(c, 10 + i * 12 * this.rr, 0xffffff, 0.55); }, i * 110);
      this.shock(c, 30 * this.rr, 135 * this.dm, 38, 1.9, 2.3);
    });
  }
  tryGrab() {
    const e = this.e, P = this.P;
    const t = e.enemies.nearest(P.pos, 7.5, (x) => !x.boss && x.state !== 'thrown');
    if (!t) { e.ui.toast('No enemy in reach', '#aaa'); return; }
    this.use('E'); this.grabbed = t; this.grabT = 0; t.state = 'grabbed'; t.windup = 0; t.burst = 0; P.yaw = Math.atan2(t.pos.x - P.pos.x, t.pos.z - P.pos.z);
    this.startAct('grab', 0.35, false); e.audio.play('punch', t.pos, 0.8); e.fx.dust(t.pos, 3, 1.2);
  }
  throwGrabbed() {
    const e = this.e, P = this.P; const g = this.grabbed; if (!g) return;
    this.grabbed = null; const h = this.muzzleOf('R', new V()); g.pos.set(h.x, h.y, h.z);
    const dir = e.aimDir(h); g.state = 'thrown'; g.vel.copy(dir).multiplyScalar(36); g.vy = dir.y * 36 * 0 + 4; g.vel.y = 0; g.vy = dir.y * 36 + 3;
    this.startAct('heave', 0.5, false); e.audio.play('whoosh', P.pos, 1); e.fx.shake(0.3);
    if (e.input.locked) P.yaw = e.cam.yaw;
  }
  liftCar() {
    const e = this.e, P = this.P; const c = e.city.nearestCar(P.pos, 14);
    if (!c) { e.ui.toast('No vehicle nearby', '#aaa'); return; }
    this.use('R'); this.held = c; this.heldT = 0; c.mode = 'held'; c.thrown = false; c.exploded = c.exploded; this.startAct('lift', 0.5, false);
    e.audio.play('smash', c.pos, 0.7); e.fx.dust(c.pos, 8, 3); e.fx.shake(0.3);
  }
  throwCar() {
    const e = this.e, P = this.P; const c = this.held; if (!c) return; this.held = null;
    const dir = e.aimDir(c.pos); c.mode = 'tumble'; c.thrown = true; c.vel.copy(dir).multiplyScalar(46); c.vel.y += 4; c.spin = 6; c.timer = 4; c.hitCool = 0; this.thrownCar = c;
    this.startAct('heave', 0.55, false); e.audio.play('whoosh', P.pos, 1); e.fx.shake(0.5); if (e.input.locked) P.yaw = e.cam.yaw;
  }
  enrage() {
    const e = this.e, P = this.P; this.spendUlt();
    this.rageT = 14 + this.mod('rage') * (1 + this.mod('ult')); this.startAct('ult', 1.1, true); P.invuln = 1.2; e.cinematic(1.2, 0.3);
    this.defer(0.5, () => { this.shock(P.pos.clone(), 26, 120 * this.dm, 40, 2, 2.4); e.fx.flashScreen(0.5, '#9cff7a'); });
    e.ui.toast('RAGE MODE!', '#7ee06a');
  }
}
void buildShield;
