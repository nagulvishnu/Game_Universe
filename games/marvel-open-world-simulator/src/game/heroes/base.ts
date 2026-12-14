// Base hero controller: shared movement/physics/animation plumbing. Hero mechanics live in subclasses.
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { HEROES, SLOTS, modOf, type HeroDef, type HeroId, type Slot } from '../heroData';
import { Animator, buildHero, disposeRig, setOpacity, type Loc, type Rig } from './model';
import { useGame } from '../store';
import type { DmgType } from '../ai/enemies';

export interface MoveCfg { walk: number; run: number; sprint: number; jump: number; crouch: number; accel: number; gravity: number; dodgeSpeed: number; flySpeed?: number; flyBoost?: number }
export interface HurtInfo { type?: DmgType; knock?: number; src?: any; bullet?: boolean; dir?: THREE.Vector3; proj?: any; unblockable?: boolean }

export const lerpAngle = (a: number, b: number, t: number) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); };
const V = THREE.Vector3;

export abstract class Hero {
  def: HeroDef; rig: Rig; anim: Animator; root: THREE.Group;
  cfg: MoveCfg;
  act = 'none'; actT = 0; actDur = 0.001; actLock = false; actAlt = false;
  landT = 0; dodgeT = 0; slideT = 0; coyote = 0; wallHit = false; wallN = new V();
  rolling = false; sliding = false; flying = false; faceCam = false; slowMove = false; speedMul = 1;
  rollDir = new V(); wish = new V(); t = 0; footT = 0; hurtT = 0; deadP = 0;
  flyTilt = 0; flyBank = 0; stealthAlpha = 1; draw = 0; wasDown = false; jumpHeld = false;
  protected tmp = new V(); protected tmp2 = new V();
  stealthMode = false; extraMode = '';

  constructor(public e: Engine, public id: HeroId) {
    this.def = HEROES[id]; this.rig = buildHero(id); this.root = this.rig.root;
    this.anim = new Animator(this.rig, id);
    this.cfg = { walk: 4, run: 8, sprint: 12, jump: 11, crouch: 3, accel: 12, gravity: 28, dodgeSpeed: 16 };
    this.root.visible = false; e.scene.add(this.root);
  }
  get P() { return this.e.player; }
  get rt() { return this.e.rt[this.id]; }
  mod(k: string) { return modOf(this.id, useGame.getState().heroes[this.id], k); }
  has(perk: string) { return useGame.getState().heroes[this.id].perks.includes(perk); }
  get prog() { return useGame.getState().heroes[this.id]; }
  get busy() { return this.actT > 0 && this.actLock; }
  get actP() { return this.actT > 0 ? 1 - this.actT / this.actDur : 1; }
  fwd(out = new V()) { return out.set(Math.sin(this.P.yaw), 0, Math.cos(this.P.yaw)); }

  // ---------- lifecycle ----------
  activate() { this.root.visible = true; this.e.player.bodyScale = this.def.scale; this.reset(); this.syncModel(); }
  deactivate() { this.reset(); this.root.visible = false; }
  /** return thrown objects, cancel modes — keeps nothing stuck when switching */
  reset() { this.act = 'none'; this.actT = 0; this.rolling = false; this.sliding = false; this.stealthMode = false; setOpacity(this.rig, 1); this.P.aiming = false; this.P.blocking = false; this.P.stealth = 0; this.flying = false; this.P.flying = false; }
  dispose() { this.e.scene.remove(this.root); disposeRig(this.rig); }

  // ---------- helpers ----------
  canUse(slot: Slot, cost?: number) {
    const a = this.def.abilities.find((x) => x.slot === slot)!;
    return this.rt.cd[slot] <= 0 && this.rt.energy >= (cost ?? a.cost) && !this.rt.dead;
  }
  use(slot: Slot, cdMul = 1) {
    const a = this.def.abilities.find((x) => x.slot === slot)!;
    const cd = a.cd * (1 - Math.min(0.6, this.mod('cd'))) * cdMul;
    this.rt.cd[slot] = cd; this.rt.cdMax[slot] = cd; this.rt.energy = Math.max(0, this.rt.energy - a.cost);
  }
  startAct(name: string, dur: number, lock = true) { this.act = name; this.actDur = Math.max(0.05, dur); this.actT = dur; this.actLock = lock; }
  get ultReady() { return this.rt.ult >= 100; }
  spendUlt() { this.rt.ult = 0; this.e.fx.flashScreen(0.35, '#ffffff'); this.e.audio.play('ult', null, 1); }
  muzzleOf(hand: 'L' | 'R', out = new V()) { (hand === 'L' ? this.rig.handL : this.rig.handR).getWorldPosition(out); return out; }
  center(out = new V()) { return out.copy(this.P.center()); }
  scaleH() { return this.def.scale; }
  dmgMul() { return this.e.stat('dmg'); }

  /** melee cone hit */
  meleeHit(range: number, cosArc: number, dmg: number, o: { force?: number; stagger?: number; struct?: number; type?: DmgType; stun?: number; lift?: number; sfx?: string; hitStop?: number; shake?: number; dir?: THREE.Vector3 } = {}): number {
    const e = this.e, f = o.dir ?? this.fwd(), c = this.P.pos; let n = 0;
    const org = this.tmp.set(c.x, c.y + this.def.scale * 1.0, c.z);
    for (const en of e.enemies.list) {
      if (en.dead || en.state === 'grabbed') continue;
      const to = this.tmp2.copy(en.center()).sub(org); const d = to.length() - en.radius; if (d > range) continue;
      to.y = 0; to.normalize(); if (to.dot(f) < cosArc && d > 1.2) continue;
      e.combat.hitEnemy(en, dmg, to.clone().setY(0.15), { force: o.force ?? 6, stagger: o.stagger ?? 0.4, type: o.type ?? 'physical', stun: o.stun, lift: o.lift, src: this.id });
      e.fx.sparks(en.center(), 0xffffff, 6, 7); n++;
    }
    for (const t of e.combat.targets) if (t.alive && t.pos.distanceTo(org) - t.radius < range) { t.hit(dmg * this.dmgMul(), { src: this.id, type: o.type }); n++; }
    const pt = org.clone().addScaledVector(f, Math.min(range, 2.5)); pt.y = c.y + this.def.scale * 0.8;
    const ev = e.city.nextEvent();
    e.city.hurtCivilians(org, range + 0.5, dmg * 0.45, this.id, ev);
    e.city.damageArea(pt, Math.max(1.8, range * 0.5), dmg * 0.3, { force: (o.force ?? 6) * 1.2, struct: (o.struct ?? dmg * 0.4), src: this.id, event: ev });
    if (n > 0) { e.audio.play(o.sfx ?? 'punch', pt, 1); if (o.hitStop) e.fx.hitStop(o.hitStop); }
    if (o.shake) e.fx.shake(o.shake);
    e.makeNoise(c, 24);
    return n;
  }

  // ---------- per frame ----------
  update(dt: number) {
    this.t += dt;
    const e = this.e, P = this.P, rt = this.rt;
    if (this.actT > 0) { this.actT -= dt; if (this.actT <= 0) { this.act = 'none'; this.onActEnd(); } }
    for (const s of SLOTS) if (rt.cd[s] > 0) rt.cd[s] = Math.max(0, rt.cd[s] - dt);
    this.landT = Math.max(0, this.landT - dt); this.coyote = Math.max(0, this.coyote - dt); this.hurtT = Math.max(0, this.hurtT - dt); P.invuln = Math.max(0, P.invuln - dt);
    if (rt.dead) { this.deadP += dt; P.vel.x *= 0.9; P.vel.z *= 0.9; this.applyPhysics(dt); this.updateAnim(dt); return; }
    this.deadP = 0;
    const locked = e.cineT > 0 || e.inputLocked;
    this.locked = locked;
    this.pre(dt);
    this.updateMovement(dt);
    if (!locked) this.abilities(dt);
    this.applyPhysics(dt);
    this.post(dt);
    // energy regen
    const regen = this.def.regen * (1 + this.mod('regen')) * (this.regenMul());
    if (!this.flying && this.act === 'none') rt.energy = Math.min(rt.maxEnergy, rt.energy + regen * dt);
    this.updateAnim(dt);
    this.syncModel();
    P.speed = Math.hypot(P.vel.x, P.vel.z);
  }
  locked = false;
  protected regenMul() { return 1; }
  protected pre(_dt: number) { /* hook */ }
  protected post(_dt: number) { /* hook */ }
  protected onActEnd() { /* hook */ }
  protected abstract abilities(dt: number): void;
  interactPrompt(): string | null { return null; }
  interact(): boolean { return false; }
  onJumpPress() {
    const P = this.P;
    if (P.onGround || this.coyote > 0) { P.vel.y = this.cfg.jump * (1 + this.mod('jump')); P.onGround = false; this.coyote = 0; this.e.audio.play('whoosh', P.pos, 0.3); }
  }
  /** damage intake: return amount after hero-specific mitigation */
  onHurt(amount: number, _info: HurtInfo): number { return amount; }
  onLand(speed: number) {
    const P = this.P;
    if (speed > 5) { this.landT = Math.min(0.4, speed * 0.025); this.e.fx.dust(P.pos, Math.min(10, speed * 0.4), 1.5); }
  }
  key(a: any) { return this.locked ? false : this.e.input.down(a); }
  hit(a: any) { return this.locked ? false : this.e.input.hit(a); }

  protected updateMovement(dt: number) {
    const e = this.e, P = this.P, inp = e.input, cfg = this.cfg;
    const f = (this.key('forward') ? 1 : 0) - (this.key('back') ? 1 : 0), s = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
    const cy = e.cam.yaw;
    const fwd = this.tmp.set(Math.sin(cy), 0, Math.cos(cy)), right = this.tmp2.set(-Math.cos(cy), 0, Math.sin(cy));
    this.wish.set(0, 0, 0).addScaledVector(fwd, f).addScaledVector(right, s);
    const has = this.wish.lengthSq() > 0.01; if (has) this.wish.normalize();
    if (this.flying) { this.flyMove(dt, f, s, has); return; }
    const sprint = this.key('sprint') && has && !P.aiming && !P.blocking && !this.slowMove;
    const crouch = this.key('crouch') && P.onGround && !this.sliding && !this.rolling;
    P.crouching = crouch; P.sprinting = sprint;
    let speed = crouch ? cfg.crouch : sprint ? cfg.sprint : has ? cfg.run : 0;
    if (P.aiming || this.slowMove || P.blocking) speed = Math.min(speed, cfg.walk);
    speed *= (1 + this.mod('move')) * this.speedMul * (this.busy ? 0.3 : 1);
    if (this.rolling) {
      this.dodgeT -= dt; P.vel.x = this.rollDir.x * cfg.dodgeSpeed; P.vel.z = this.rollDir.z * cfg.dodgeSpeed;
      if (this.dodgeT <= 0) { this.rolling = false; }
    } else if (this.sliding) {
      this.slideT -= dt; const k = Math.max(0, this.slideT / 0.75); P.vel.x = this.rollDir.x * (6 + 9 * k); P.vel.z = this.rollDir.z * (6 + 9 * k);
      if (this.slideT <= 0 || !P.onGround) this.sliding = false;
    } else {
      const k = Math.min(1, dt * (P.onGround ? cfg.accel : cfg.accel * 0.3));
      P.vel.x += (this.wish.x * speed - P.vel.x) * k; P.vel.z += (this.wish.z * speed - P.vel.z) * k;
    }
    // facing
    if ((P.aiming || this.faceCam) && !this.rolling) P.yaw = lerpAngle(P.yaw, cy, dt * 14);
    else if (has && !this.rolling && !this.sliding) P.yaw = lerpAngle(P.yaw, Math.atan2(this.wish.x, this.wish.z), dt * 12);
    if (!P.onGround) P.vel.y -= cfg.gravity * dt;
    if (this.hit('jump')) this.onJumpPress();
    if (this.hit('dodge') && !this.rolling && !this.busy && this.canDodge()) this.startDodge(has);
    if (this.hit('crouch') && sprint && P.onGround && !this.sliding && this.canSlide()) { this.sliding = true; this.slideT = 0.75; this.rollDir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); e.fx.dust(P.pos, 4, 1.2); }
    // footsteps
    if (P.onGround && speed > 1 && !this.sliding) { this.footT -= dt * (speed / 4); if (this.footT <= 0) { this.footT = 1; e.audio.play(this.id === 'hulk' ? 'hulkstep' : 'step', P.pos, this.id === 'hulk' ? 0.8 : 0.4); if (this.id === 'hulk') { e.fx.shakeAt(P.pos, 0.07); e.fx.dust(P.pos, 2, 1.5); } } }
    void inp;
  }
  protected canDodge() { return this.rt.energy >= 4; }
  protected canSlide() { return false; }
  protected startDodge(has: boolean) {
    const P = this.P;
    if (has) this.rollDir.copy(this.wish); else this.rollDir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    this.rolling = true; this.dodgeT = 0.42; P.invuln = Math.max(P.invuln, 0.5); this.rt.energy -= 3;
    P.yaw = Math.atan2(this.rollDir.x, this.rollDir.z); this.e.audio.play('whoosh', P.pos, 0.5); this.e.fx.dust(P.pos, 4, 1.2); this.actT = 0; this.act = 'none';
  }

  /** Flight (Iron Man / Thor) */
  protected flyMove(dt: number, f: number, s: number, has: boolean) {
    const e = this.e, P = this.P, cfg = this.cfg;
    const look = e.cam.lookDir(); const cy = e.cam.yaw; const right = this.tmp2.set(-Math.cos(cy), 0, Math.sin(cy));
    const up = (this.key('jump') ? 1 : 0) - (this.key('crouch') ? 1 : 0);
    const dir = this.wish.set(0, 0, 0).addScaledVector(look, f).addScaledVector(right, s); dir.y += up * 0.95;
    const has3 = dir.lengthSq() > 0.01; if (has3) dir.normalize();
    const boost = this.key('sprint') && this.rt.energy > 4 && has3;
    const maxS = (cfg.flySpeed ?? 20) * (1 + 0.06 * this.mod('flight')) * (boost ? (cfg.flyBoost ?? 2) : 1) * (1 + this.mod('move')) * this.speedMul * (this.busy ? 0.55 : 1);
    const k = Math.min(1, dt * (has3 ? 2.4 : 3));
    P.vel.x += (dir.x * maxS - P.vel.x) * k; P.vel.y += (dir.y * maxS - P.vel.y) * k; P.vel.z += (dir.z * maxS - P.vel.z) * k;
    P.yaw = lerpAngle(P.yaw, cy, dt * 8);
    const drain = ((has3 ? 2.6 : 1.0) + (boost ? 7 : 0)) * (1 - Math.min(0.7, this.mod('flight'))) * (this.id === 'thor' ? 0.7 : 1);
    this.rt.energy -= drain * dt;
    const sp = Math.hypot(P.vel.x, P.vel.y, P.vel.z);
    // local velocity for directional animation
    const lf = P.vel.x * Math.sin(P.yaw) + P.vel.z * Math.cos(P.yaw), lr = -(P.vel.x * -Math.cos(P.yaw) + P.vel.z * Math.sin(P.yaw));
    this.flyTilt += ((lf / ((cfg.flySpeed ?? 20) * 1.3) * 1.35 + (P.vel.y > 2 ? -0.1 : 0)) - this.flyTilt) * Math.min(1, dt * 6);
    this.flyBank += ((-lr / ((cfg.flySpeed ?? 20) * 1.3) * 0.6) - this.flyBank) * Math.min(1, dt * 6);
    this.flyFx(dt, sp, boost);
    if (this.rt.energy <= 0) { this.rt.energy = 0; this.stopFlying(); e.ui.toast('Out of energy — flight lost', '#ff6b4a'); }
    if (this.hit('dodge') && !this.rolling && this.rt.energy > 6) { this.rollDir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); if (has) this.rollDir.copy(dir).setY(0).normalize(); P.vel.addScaledVector(dir.lengthSq() > 0 ? dir : this.rollDir, 28); P.invuln = 0.4; this.rt.energy -= 5; e.fx.dust(P.pos, 3, 1); e.audio.play('whoosh', P.pos, 0.6); }
  }
  protected flyFx(_dt: number, _sp: number, _boost: boolean) { /* hero-specific */ }
  startFlying(boost = 12) {
    const P = this.P; this.flying = true; P.flying = true; P.onGround = false; P.vel.y = Math.max(P.vel.y, boost);
    this.e.fx.dust(P.pos, 8, 2.4); this.e.fx.groundRing(P.pos, 4, 0xffffff, 0.5); this.e.audio.play('whoosh', P.pos, 0.8);
  }
  stopFlying() { this.flying = false; this.P.flying = false; this.flyTilt = 0; this.flyBank = 0; }

  protected applyPhysics(dt: number) {
    const e = this.e, P = this.P; const bs = P.bodyScale;
    const sp = Math.hypot(P.vel.x, P.vel.y, P.vel.z); const n = Math.max(1, Math.ceil((sp * dt) / 0.9)); const h = dt / n;
    this.wallHit = false;
    for (let i = 0; i < n; i++) {
      P.pos.addScaledVector(P.vel, h);
      const R = e.city.resolve(P.pos, P.radius * bs, P.height * bs * (P.crouching ? 0.75 : 1), P.vel.y);
      if (R.wall) { const into = P.vel.x * R.nx + P.vel.z * R.nz; if (into < 0) { P.vel.x -= into * R.nx; P.vel.z -= into * R.nz; } this.wallHit = true; this.wallN.set(R.nx, 0, R.nz); }
      if (R.ceil) P.vel.y = Math.min(0, P.vel.y);
      if (R.ground) {
        if (!P.onGround && P.vel.y < -6) { this.onLand(-P.vel.y); }
        if (!P.onGround && this.flying && P.vel.y <= 0.5 && (this.key('crouch') || Math.hypot(P.vel.x, P.vel.z) < 5)) { this.stopFlying(); this.landT = 0.25; e.fx.dust(P.pos, 5, 1.6); }
        P.vel.y = Math.max(P.vel.y, 0); P.onGround = true; this.coyote = 0.12;
      } else { P.onGround = false; }
    }
    const lim = P.pos.x > 800 ? 1e9 : 735;
    P.pos.x = Math.max(-lim, Math.min(lim, P.pos.x)); P.pos.z = Math.max(-735, Math.min(P.pos.x > 800 ? 1e9 : 690, P.pos.z));
    if (P.pos.y < -140 && P.pos.x < 800) { P.pos.set(9, 2, 9); P.vel.set(0, 0, 0); }
    if (P.pos.y < UGFLOOR - 60) { P.pos.y = UGFLOOR + 2; }
  }

  protected locOf(): Loc {
    const P = this.P;
    if (this.rt.dead) return 'death';
    if (this.hurtT > 0.05 && this.act === 'none') return 'hit';
    if (this.rolling) return 'roll';
    if (this.sliding) return 'slide';
    if (this.flying) return Math.hypot(P.vel.x, P.vel.y, P.vel.z) > 3.5 ? 'fly' : 'hover';
    if (!P.onGround) return P.vel.y > 0.5 ? 'air' : 'fall';
    if (this.landT > 0.05) return 'land';
    if (P.crouching) return this.stealthMode ? 'stealth' : 'crouch';
    const s = P.speed;
    return s < 0.5 ? 'idle' : s < this.cfg.run * 0.55 ? 'walk' : s > this.cfg.run * 1.2 ? 'sprint' : 'run';
  }
  protected updateAnim(dt: number) {
    const P = this.P;
    const loc = this.locOf();
    const rollP = this.rolling ? 1 - Math.max(0, this.dodgeT) / 0.42 : 0;
    this.anim.update({ loc, speed: Math.hypot(P.vel.x, P.vel.z), act: this.act, actP: this.actP, dt, t: this.t, tilt: this.flying ? this.flyTilt : 0.15, bank: this.flyBank, draw: this.draw, alt: this.actAlt, rollP, deathP: this.deadP * 1.5 });
    this.rig.tick(this.t, P.speed, this.flying ? 1 : 0);
  }
  syncModel() {
    const P = this.P; this.root.position.copy(P.pos); this.root.rotation.y = P.yaw;
  }
}
const UGFLOOR = -60;
void HEROES;
