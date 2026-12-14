// Spider-Man: web shooters, acrobatics, spider-sense and Web Zip
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { Hero, lerpAngle, type HurtInfo } from './base';

const V = THREE.Vector3;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class SpiderMan extends Hero {
  senseT = 0; zipT = 0; frenzyT = 0; combo = 0; comboT = 0; shootAlt = false;
  anchor: THREE.Vector3 | null = null; ropeLen = 0; webHand: 'L' | 'R' = 'L';
  private webLine: THREE.Line;
  private later: { t: number; fn: () => void }[] = [];

  constructor(e: Engine) {
    super(e, 'spiderman');
    this.cfg = { walk: 4.6, run: 10, sprint: 15, jump: 13, crouch: 3, accel: 16, gravity: 28, dodgeSpeed: 18 };
    const geo = new THREE.BufferGeometry().setFromPoints([new V(), new V()]);
    this.webLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf2f4ff, transparent: true, opacity: 0.9, depthWrite: false }));
    this.webLine.frustumCulled = false; this.webLine.visible = false; e.scene.add(this.webLine);
  }
  dispose() { this.e.scene.remove(this.webLine); this.webLine.geometry.dispose(); (this.webLine.material as THREE.Material).dispose(); super.dispose(); }
  reset() { super.reset(); this.senseT = 0; this.zipT = 0; this.frenzyT = 0; this.combo = 0; this.later.length = 0; this.detachWeb(false); }
  protected canSlide() { return true; }
  protected regenMul() { return this.senseT > 0 ? 1.5 : 1; }

  /** While a web is attached, preserve momentum instead of the base air-damping. */
  protected updateMovement(dt: number) {
    if (!this.anchor) { super.updateMovement(dt); return; }
    const e = this.e, P = this.P;
    const f = (this.key('forward') ? 1 : 0) - (this.key('back') ? 1 : 0);
    const s = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
    const cy = e.cam.yaw;
    this.wish.set(0, 0, 0)
      .addScaledVector(new V(Math.sin(cy), 0, Math.cos(cy)), f)
      .addScaledVector(new V(-Math.cos(cy), 0, Math.sin(cy)), s);
    if (this.wish.lengthSq() > 0.01) this.wish.normalize();
    const n = P.center().clone().sub(this.anchor);
    if (n.lengthSq() > 0.01) {
      n.normalize();
      const tang = this.wish.clone().addScaledVector(n, -this.wish.dot(n));
      if (tang.lengthSq() > 0.01) P.vel.addScaledVector(tang.normalize(), (this.key('sprint') ? 30 : 18) * dt);
    }
    P.vel.y -= this.cfg.gravity * dt;
    P.vel.multiplyScalar(1 - 0.1 * dt);
    const hs = Math.hypot(P.vel.x, P.vel.z);
    P.yaw = lerpAngle(P.yaw, hs > 2 ? Math.atan2(P.vel.x, P.vel.z) : cy, dt * 7);
  }
  onHurt(amount: number, info: HurtInfo) {
    if (this.senseT > 0 && !info.unblockable) {
      this.e.fx.text(this.P.center(), 'DODGED', '#facc15', true);
      return amount * 0.35;
    }
    return amount;
  }
  protected post(dt: number) {
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; l.t -= dt; if (l.t <= 0) { this.later.splice(i, 1); l.fn(); } }
    if (this.anchor) this.ropeConstraint(dt);
  }
  private defer(t: number, fn: () => void) { this.later.push({ t, fn }); }

  // ---------- anchored web swinging ----------
  private webTarget(): THREE.Vector3 | null {
    const e = this.e, P = this.P;
    if (e.aim.enemy || e.aim.dist > 100) return null;
    const pt = e.aim.point;
    const dist = P.center().distanceTo(pt);
    return dist > 5 && dist < 70 && pt.y > P.pos.y + 2.5 ? pt.clone() : null;
  }
  private updateWeb(dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    const fresh = this.hit('jump');
    if (this.anchor) {
      this.rt.energy -= 1.5 * dt;
      if (fresh || inp.rmbPressed) {
        const next = this.webTarget();
        if (next && this.rt.energy > 12) { this.attach(next); return; }
      }
      if (!this.key('jump') || !inp.rmb || this.rt.energy <= 0 || P.pos.distanceTo(this.anchor) > 130) this.detachWeb(true);
      return;
    }
    if (inp.rmb && fresh && this.rt.energy > 12 && !this.rolling && !this.sliding) {
      const pt = this.webTarget();
      if (pt) this.attach(pt);
    }
  }
  private attach(pt: THREE.Vector3) {
    const P = this.P, e = this.e;
    this.webHand = this.webHand === 'R' ? 'L' : 'R';
    const from = P.center();
    const dir = pt.clone().sub(from).normalize();
    const sp = Math.max(16, P.vel.length());
    P.vel.multiplyScalar(0.32).addScaledVector(dir, sp * 0.78);
    P.vel.addScaledVector(dir, 14);
    P.vel.y = Math.max(P.vel.y, 5);
    P.onGround = false;
    this.anchor = pt.clone();
    this.ropeLen = Math.max(10, from.distanceTo(pt) * 0.98);
    this.rt.energy -= 10;
    this.webLine.visible = true;
    e.audio.play('thwip', from, 0.9);
    e.fx.glow(pt, 0xffffff, 1.6, 0.2);
    e.fx.sparks(pt, 0xffffff, 5, 5);
    e.ui.toast(this.webHand === 'R' ? 'WEB SWING' : 'WEB SWING · LEFT', '#f2f4ff');
  }
  private ropeConstraint(_dt: number) {
    const P = this.P, a = this.anchor!;
    const hand = this.muzzleOf(this.webHand, new V());
    const d = hand.clone().sub(a);
    const dist = d.length();
    if (dist > this.ropeLen) {
      const n = d.multiplyScalar(1 / dist);
      P.pos.addScaledVector(n, this.ropeLen - dist);
      const radial = P.vel.dot(n);
      if (radial > 0) P.vel.addScaledVector(n, -radial);
    }
    const pts = this.webLine.geometry.attributes.position as THREE.BufferAttribute;
    pts.setXYZ(0, hand.x, hand.y, hand.z); pts.setXYZ(1, a.x, a.y, a.z); pts.needsUpdate = true;
    this.webLine.geometry.computeBoundingSphere();
  }
  detachWeb(boost: boolean) {
    if (!this.anchor) return;
    this.anchor = null; this.webLine.visible = false;
    if (boost) { this.P.vel.y += 2.5; this.P.vel.addScaledVector(this.fwd(), 2); }
  }

  protected abilities(_dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    this.comboT -= _dt;
    if (this.comboT <= 0 && this.actT <= 0) this.combo = 0;
    this.senseT = Math.max(0, this.senseT - _dt);
    this.zipT = Math.max(0, this.zipT - _dt);
    this.frenzyT = Math.max(0, this.frenzyT - _dt);
    P.aiming = inp.rmb && this.act === 'none' && !this.rolling && !this.sliding;
    this.updateWeb(_dt);
    if ((inp.lmbPressed || (inp.lmb && this.comboT > 0)) && !this.busy && this.actT <= 0.05) {
      const near = e.enemies.nearest(P.pos, 3.4, (x) => x.pos.distanceTo(P.pos) < 3.4);
      if (near && !P.aiming) this.comboStrike();
      else if (this.canUse('LMB')) this.webShot();
    }
    if (this.hit('e') && this.canUse('E')) this.webTrap();
    if (this.hit('q') && this.canUse('Q')) this.spiderSense();
    if (this.hit('r') && this.canUse('R')) this.webZip();
    if (this.hit('ult') && this.ultReady) this.ultimate();
    if (this.rolling && this.has('backflip') && this.dodgeT > 0.38) { this.rt.energy = Math.min(this.rt.maxEnergy, this.rt.energy + 8); this.rt.cd.LMB = 0; }
  }

  comboStrike() {
    const e = this.e, P = this.P;
    const idx = this.combo % 4; this.combo++; this.comboT = 0.72;
    const tgt = e.enemies.nearest(P.pos, 6, (x) => x.pos.clone().sub(P.pos).setY(0).normalize().dot(this.fwd()) > 0.2);
    if (tgt) P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z);
    const acts = ['punchR', 'punchL', 'kick', 'swingR'];
    this.startAct(acts[idx], 0.31, true);
    P.vel.addScaledVector(this.fwd(), idx === 3 ? 8 : 4);
    e.audio.play('whoosh', P.pos, 0.45);
    const dmg = 17 * (1 + this.mod('webDmg')) * (this.frenzyT > 0 ? 1.6 : 1);
    this.defer(0.12, () => this.meleeHit(3, 0.15, dmg * (idx === 3 ? 1.8 : 1), { force: idx === 3 ? 14 : 6, stagger: idx === 3 ? 1 : 0.35, lift: idx === 3 ? 5 : 0, struct: dmg * 1.5, sfx: 'punch', hitStop: 0.03 }));
  }

  webShot() {
    const e = this.e, P = this.P;
    this.use('LMB'); this.shootAlt = !this.shootAlt; this.actAlt = this.shootAlt;
    if (this.act === 'none' || this.act.startsWith('shoot')) this.startAct(this.shootAlt ? 'shootR' : 'shootL', 0.14, false);
    const m = this.muzzleOf(this.shootAlt ? 'R' : 'L', new V());
    const lock = e.lockTarget ?? e.aim.enemy;
    const dir = (lock ? lock.center().clone().sub(m).normalize() : e.aimDir(m)).add(new V(rnd(-0.006, 0.006), rnd(-0.006, 0.006), 0));
    const dmg = 12 * (1 + this.mod('webDmg')) * (this.frenzyT > 0 ? 1.5 : 1);
    e.projectiles.spawn({
      kind: 'bolt', pos: m, vel: dir.normalize().multiplyScalar(95), team: 'player', color: this.frenzyT > 0 ? 0xffc040 : 0xf2f4ff, size: 1, life: 1.6, r: 0.32, homing: lock, turn: 6, trailSize: 0.28,
      onHit: (p, h) => {
        e.fx.sparks(h.point, 0xf2f4ff, 5, 7); e.fx.glow(h.point, 0xffffff, 1.1, 0.1);
        if (h.kind === 'enemy') e.combat.hitEnemy(h.enemy!, dmg, p.vel.clone().normalize(), { type: 'physical', force: 1.8, stagger: 0.25, src: 'spiderman' });
        else if (h.kind === 'target') h.target!.hit(dmg, { src: 'spiderman', type: 'physical' });
        else if (h.kind !== 'player') { e.city.damageArea(h.point, 1.1, 7, { struct: 7, src: 'spiderman' }); }
        return true;
      },
    });
    e.audio.play('thwip', m, 0.6, rnd(0.95, 1.15)); e.fx.glow(m, 0xf2f4ff, 0.8, 0.08); e.makeNoise(P.pos, 18);
  }

  webTrap() {
    const e = this.e, P = this.P;
    this.use('E'); this.startAct('throwR', 0.4, false);
    const m = this.muzzleOf('R', new V());
    const dir = e.aimDir(m);
    const dist = Math.min(26, Math.max(3, m.distanceTo(e.aim.point)));
    const c = m.clone().addScaledVector(dir, dist); c.y = Math.max(P.pos.y - 1, c.y);
    this.defer(0.18, () => {
      e.fx.shockwave(c, 5, 0xf2f4ff, 0.4, { sphere: true, alpha: 0.6 }); e.fx.glow(c, 0xffffff, 3, 0.4);
      e.combat.area(c, 4.5, 28 * (1 + this.mod('webDmg')), { type: 'physical', force: 2, stun: 2.2 + this.mod('trap'), stagger: 1, src: 'spiderman', struct: 60 });
      e.audio.play('explosion', c, 0.5);
    });
  }

  spiderSense() {
    const e = this.e, P = this.P;
    this.use('Q'); this.senseT = 3.2 * (1 + this.mod('sense'));
    P.invuln = Math.max(P.invuln, 0.6);
    if (!P.onGround && !this.flying) P.vel.y = Math.max(P.vel.y, 4);
    e.fx.shockwave(P.center(), 12, 0xfacc15, 0.45, { sphere: true, alpha: 0.35 });
    e.audio.play('whoosh', P.pos, 0.7); e.ui.toast('SPIDER-SENSE', '#facc15');
  }

  webZip() {
    const e = this.e, P = this.P;
    this.use('R');
    const d = e.aim.point.clone().sub(P.center());
    const maxD = 30 * (1 + this.mod('zip'));
    if (d.length() > maxD) d.setLength(maxD);
    P.vel.addScaledVector(d, 1.7); P.vel.y = Math.max(P.vel.y, 5);
    P.onGround = false; this.zipT = 0.6;
    e.fx.trail(P.center(), 0xf2f4ff, 0.5, 0.3, 0.12);
    e.audio.play('whoosh', P.pos, 0.7);
  }

  ultimate() {
    const e = this.e, P = this.P;
    this.spendUlt();
    this.frenzyT = 8 * (1 + this.mod('sense') * 0.15);
    this.startAct('ult', 1, true); P.invuln = 1.2;
    e.fx.shockwave(P.center(), 16, 0xe11d2e, 0.7, { sphere: true, alpha: 0.6 });
    e.combat.area(P.center(), 13, 100 * (1 + this.mod('webDmg')), { type: 'physical', force: 18, stagger: 1.4, stun: 1.2, src: 'spiderman', struct: 300 });
    e.ui.toast('AMAZING SPIDER-MAN', '#e11d2e');
  }
}
