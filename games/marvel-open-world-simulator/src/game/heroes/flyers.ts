// Iron Man (tech / flight / ranged) and Thor (lightning / dual hammers / flight)
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import { Hero, type HurtInfo } from './base';
import { buildHammer } from './model';
import type { Enemy } from '../ai/enemies';

const V = THREE.Vector3;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

// =============================================================== IRON MAN
export class IronMan extends Hero {
  shieldHp = 0; shieldT = 0; shieldMesh: THREE.Mesh; shieldMax = 1;
  lockAcq = 0; fireAlt = false; fireT = 0; odT = 0; odAuto = 0; odAura: THREE.Mesh; lockIdx = 0;
  beamT = -1; beamTick = 0; beamEnd = new V(); beamDir = new V(); chargeFx = 0;
  private lastJumpTap = -999;

  constructor(e: Engine) {
    super(e, 'ironman');
    this.cfg = { walk: 4.5, run: 9, sprint: 14, jump: 11, crouch: 3, accel: 12, gravity: 28, dodgeSpeed: 17, flySpeed: 24, flyBoost: 2.3 };
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0x66ddff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.shieldMesh.visible = false; this.shieldMesh.position.y = 1; this.root.add(this.shieldMesh);
    this.odAura = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false })); this.odAura.visible = false; this.odAura.position.y = 1; this.root.add(this.odAura);
  }
  reset() { super.reset(); this.shieldHp = 0; this.shieldT = 0; this.shieldMesh.visible = false; this.e.locks.length = 0; this.beamT = -1; this.odT = 0; this.odAura.visible = false; }
  onJumpPress() { if (!this.flying) super.onJumpPress(); }
  private toggleFlight() {
    const e = this.e, P = this.P;
    if (this.flying) {
      this.stopFlying(); this.rt.energy = Math.min(this.rt.maxEnergy, this.rt.energy + 6);
      e.ui.toast('FLIGHT OFF', '#94a3b8'); e.audio.play('switch', P.pos, 0.5);
    } else if (this.rt.energy > 10) {
      this.startFlying(P.onGround || this.coyote > 0 ? 12 : 5);
      e.ui.toast('FLIGHT ON', '#8fe8ff'); e.audio.play('whoosh', P.pos, 0.8); e.fx.groundRing(P.pos, 5, 0x9fe8ff, 0.4);
    } else e.ui.toast('Not enough energy to fly', '#ff6b4a');
  }
  protected regenMul() { return this.odT > 0 ? 3 : 1; }
  protected canDodge() { return this.rt.energy >= 4; }

  protected flyFx(dt: number, sp: number, boost: boolean) {
    const e = this.e;
    const n = boost ? 3 : 1;
    for (const s of [this.rig.shinL, this.rig.shinR]) {
      s.getWorldPosition(this.tmp);
      for (let i = 0; i < n; i++) { e.fx.trail(this.tmp, 0x9fe8ff, 0.55 + sp * 0.01, 0.3, 0.05); }
      if (Math.random() < dt * (boost ? 24 : 8)) e.fx.smokePuff(this.tmp, 1, 1.1, false);
    }
    if (boost && Math.random() < dt * 30) e.fx.sparks(this.P.pos, 0xbfefff, 2, 6);
  }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input, rt = this.rt;
    if (this.hit('jump')) {
      const now = performance.now() / 1000;
      if (now - this.lastJumpTap < 0.34) { this.toggleFlight(); this.lastJumpTap = -999; }
      else this.lastJumpTap = now;
    }
    if (this.lastJumpTap > 0 && performance.now() / 1000 - this.lastJumpTap > 0.4) this.lastJumpTap = -999;
    // shield
    if (this.shieldT > 0) {
      this.shieldT -= dt; this.shieldMesh.visible = true; this.shieldMesh.scale.setScalar(1 + Math.sin(this.t * 8) * 0.03); (this.shieldMesh.material as THREE.MeshBasicMaterial).opacity = 0.14 + 0.1 * Math.min(1, this.shieldHp / this.shieldMax);
      if (this.shieldT <= 0 || this.shieldHp <= 0) this.endShield();
    }
    // overdrive
    if (this.odT > 0) {
      this.odT -= dt; this.odAura.visible = true; this.odAura.scale.setScalar(1 + Math.sin(this.t * 12) * 0.06);
      rt.energy = Math.min(rt.maxEnergy, rt.energy + 20 * dt);
      this.odAuto -= dt;
      if (this.odAuto <= 0) {
        this.odAuto = 0.55; const ts = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 45).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)).slice(0, 3);
        for (const t of ts) this.fireMissile(P.center().clone().add(new V(rnd(-1, 1), 1.5, rnd(-1, 1))), t, 45, 0xffc040);
        if (ts.length) e.audio.play('missile', P.pos, 0.6);
      }
      if (this.odT <= 0) { this.odAura.visible = false; e.ui.toast('Overdrive systems cooling down', '#ffc040'); }
    }
    // lock-on (RMB)
    P.aiming = inp.rmb && this.beamT < 0;
    e.cam.aimZoom = P.aiming ? 0.8 : 0;
    if (inp.rmbPressed) { e.locks.length = 0; this.lockAcq = 0; }
    if (inp.rmb) {
      this.lockAcq -= dt;
      const cap = 3 + this.mod('lockcap');
      if (this.lockAcq <= 0 && e.locks.length < cap) {
        this.lockAcq = 0.28;
        const c = e.enemiesInView(70, 0.9).filter((x) => !e.locks.includes(x))[0];
        if (c) { e.locks.push(c); e.audio.play('alert', c.pos, 0.5); }
      }
    }
    e.locks = e.locks.filter((l) => !l.dead && l.pos.distanceTo(P.pos) < 110);
    // repulsors (LMB)
    this.fireT -= dt;
    if (inp.lmb && this.fireT <= 0 && this.beamT < 0 && rt.energy >= 1.5) {
      this.fireT = this.odT > 0 ? 0.085 : 0.16; rt.energy -= 1.5; this.fireRepulsor();
    }
    // unibeam (E)
    if (this.hit('e') && this.canUse('E') && this.beamT < 0) {
      this.use('E'); this.beamT = 0; this.beamTick = 0; this.startAct('beam', 1.9, true); e.audio.play('scan', P.pos, 1); e.fx.shake(0.2);
    }
    if (this.beamT >= 0) this.updateBeam(dt);
    // shield (Q)
    if (this.hit('q') && this.canUse('Q') && this.shieldT <= 0) {
      this.use('Q'); this.shieldMax = 160 * (1 + this.mod('nano')); this.shieldHp = this.shieldMax; this.shieldT = 7; e.audio.play('shield', P.pos, 1);
      e.fx.shockwave(P.center(), 3.2, 0x66ddff, 0.5, { sphere: true });
    }
    // missiles (R)
    if (this.hit('r') && this.canUse('R')) {
      this.use('R'); this.startAct('cast', 0.5, false); const n = 6 + this.mod('missiles');
      const targets = e.locks.length ? e.locks.slice() : (e.aim.enemy ? [e.aim.enemy] : []);
      for (let i = 0; i < n; i++) {
        setTimeout(() => {
          if (e.disposed || e.heroId !== 'ironman') return;
          const from = P.center().clone().add(new V((i % 2 ? 0.6 : -0.6) * Math.cos(P.yaw), 0.6, -(i % 2 ? 0.6 : -0.6) * Math.sin(P.yaw)));
          this.fireMissile(from, targets.length ? targets[i % targets.length] : null, 60 * (1 + this.mod('repulsor') * 0.6), 0xff8040);
        }, i * 85);
      }
      e.audio.play('missile', P.pos, 1); e.locks.length = 0;
    }
    // ultimate (G)
    if (this.hit('ult') && this.ultReady && this.odT <= 0) this.overdrive();
  }

  fireRepulsor() {
    const e = this.e, P = this.P;
    this.fireAlt = !this.fireAlt; this.actAlt = this.fireAlt;
    if (this.act === 'none' || this.act.startsWith('shoot')) this.startAct(this.fireAlt ? 'shootR' : 'shootL', 0.16, false);
    const m = this.muzzleOf(this.fireAlt ? 'R' : 'L', new V());
    const lock = e.lockTarget ?? (e.locks.length ? e.locks[this.lockIdx++ % e.locks.length] : null);
    const dir = lock ? lock.center().clone().sub(m).normalize() : e.aimDir(m);
    dir.x += rnd(-0.008, 0.008); dir.y += rnd(-0.008, 0.008);
    const dmg = 14 * (1 + this.mod('repulsor')) * (this.odT > 0 ? 1.6 : 1);
    const st = 7 * (1 + this.mod('repulsor'));
    e.projectiles.spawn({
      kind: 'bolt', pos: m, vel: dir.normalize().multiplyScalar(90), team: 'player', color: this.odT > 0 ? 0xffc040 : 0x8fe8ff, size: 1, life: 2, r: 0.35, homing: lock, turn: 7, trailSize: 0.35,
      onHit: (p, h) => {
        e.fx.sparks(h.point, 0x9fe8ff, 5, 7); e.fx.glow(h.point, 0xffffff, 1.4, 0.12);
        if (h.kind === 'enemy') e.combat.hitEnemy(h.enemy!, dmg, p.vel.clone().normalize(), { type: 'energy', force: 2.5, stagger: 0.2, src: 'ironman', struct: 0 });
        else if (h.kind === 'target') h.target!.hit(dmg, { src: 'ironman', type: 'energy' });
        else if (h.kind !== 'player') { e.city.damageArea(h.point, 1.4, 10, { struct: st, src: 'ironman' }); if (Math.random() < 0.3) e.fx.decal(h.point, h.normal, 1.2, 0); }
        return true;
      },
    });
    e.audio.play('repulsor', m, 0.6, rnd(0.9, 1.15)); e.makeNoise(P.pos, 30);
    e.fx.glow(m, 0xbff4ff, 0.9, 0.08);
  }

  fireMissile(from: THREE.Vector3, target: Enemy | null, dmg: number, color: number) {
    const e = this.e; const aim = e.aim.point.clone();
    const up = new V(rnd(-0.4, 0.4), 1, rnd(-0.4, 0.4)).normalize();
    const dir = target ? target.center().clone().sub(from).normalize().multiplyScalar(0.5).add(up.multiplyScalar(0.7)).normalize() : aim.sub(from).normalize().add(new V(rnd(-0.08, 0.08), rnd(0.02, 0.1), rnd(-0.08, 0.08))).normalize();
    e.projectiles.spawn({
      kind: 'missile', pos: from.clone(), vel: dir.multiplyScalar(36), team: 'player', color, size: 1, life: 5, r: 0.5, homing: target, turn: 3.4, trailSize: 0.8,
      onHit: (p, h) => {
        e.fx.explosion(h.point, 4.8, 0xff9a3a); e.audio.play('explosion', h.point, 0.9); e.makeNoise(h.point, 60);
        e.combat.area(h.point, 5.5, dmg, { type: 'explosive', force: 14, stagger: 0.9, struct: 150 * (1 + this.mod('repulsor') * 0.5), src: 'ironman' });
        e.fx.hitStop(0.04); void p; return true;
      },
    });
  }

  private updateBeam(dt: number) {
    const e = this.e, P = this.P;
    this.beamT += dt;
    const origin = this.rig.torso.localToWorld(new V(0, 0.42, 0.25)); P.yaw += 0;
    P.aiming = true; this.faceCam = true;
    if (this.beamT < 0.65) { // charge
      const k = this.beamT / 0.65; e.fx.glow(origin, 0xbff4ff, 0.6 + k * 2.4, 0.06);
      for (let i = 0; i < 2; i++) e.fx.trail(origin.clone().add(new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(1.4 * (1 - k))), 0x9fe8ff, 0.3, 0.15, 0);
      this.P.vel.multiplyScalar(0.92); return;
    }
    if (this.beamT >= 1.85) { this.beamT = -1; this.faceCam = false; return; }
    const dir = e.aimDir(origin); this.beamDir.copy(dir);
    const hit = e.city.raycast(origin, dir, 95, 1);
    const end = hit ? hit.point : origin.clone().addScaledVector(dir, 95); this.beamEnd.copy(end);
    e.fx.beam(origin, end, 0x6fd8ff, 1.3 + Math.sin(this.t * 40) * 0.12, 0.07);
    e.fx.glow(end, 0xffffff, 3, 0.08); e.fx.sparks(end, 0xbff4ff, 3, 10);
    e.fx.shake(0.18); e.fx.flashLight(end, 0x7fe0ff, 2, 0.15, 40);
    if (Math.random() < dt * 8) e.audio.play('beam', origin, 0.5);
    this.beamTick -= dt;
    if (this.beamTick <= 0) {
      this.beamTick = 0.1;
      const dmg = 34 * (1 + this.mod('repulsor')) * (this.odT > 0 ? 1.5 : 1);
      e.combat.line(origin, end, 1.0, dmg, { type: 'energy', force: 4, stagger: 0.25, src: 'ironman', noCrit: true });
      e.city.damageArea(end, 3.2, 24, { struct: 70 * (1 + this.mod('repulsor')), src: 'ironman', force: 6 });
      if (Math.random() < 0.3) { e.fx.explosion(end, 2.5, 0x6fd8ff); e.fx.decal(end, hit?.normal ?? new V(0, 1, 0), 3, 0); }
    }
    P.vel.multiplyScalar(0.96);
  }

  private endShield() {
    this.shieldMesh.visible = false; this.shieldT = 0;
    if (this.shieldHp <= 0) { this.e.fx.shockwave(this.P.center(), 4, 0x66ddff, 0.5, { sphere: true }); this.e.audio.play('shield_hit', this.P.pos, 1); }
    if (this.has('overload')) {
      const c = this.P.center(); this.e.fx.shockwave(c, 10, 0x66ddff, 0.6, { sphere: true }); this.e.fx.groundRing(this.P.pos, 12, 0x66ddff, 0.6);
      this.e.combat.area(c, 9, 60, { type: 'energy', force: 16, stagger: 1, src: 'ironman', struct: 80 }); this.e.audio.play('explosion', c, 0.7);
    }
    this.shieldHp = 0;
  }
  onHurt(amount: number, _info: HurtInfo) {
    if (this.shieldHp > 0) {
      const a = Math.min(this.shieldHp, amount); this.shieldHp -= a; amount -= a;
      this.e.fx.sparks(this.P.center(), 0x66ddff, 6, 8); this.e.audio.play('shield_hit', this.P.pos, 0.5);
      if (this.shieldHp <= 0) this.endShield();
    }
    return amount * (this.odT > 0 ? 0.6 : 1);
  }
  private overdrive() {
    const e = this.e, P = this.P;
    this.spendUlt(); this.odT = 12 + 3 * this.mod('ult') / 0.12 * 0.12 * 8 / 8 + this.mod('ult') * 20; this.odAuto = 0.2;
    e.cinematic(1.1, 0.25); this.startAct('ult', 1.0, true);
    const c = P.center();
    setTimeout(() => {
      if (e.disposed) return;
      e.fx.shockwave(c, 30, 0xffc040, 0.9, { sphere: true, alpha: 0.7 }); e.fx.groundRing(P.pos, 32, 0xffe080, 1); e.fx.flashLight(c, 0xffc040, 8, 0.8, 90); e.fx.shake(1.2); e.audio.play('explosion', c, 1);
      e.combat.area(c, 24, 110, { type: 'energy', force: 22, stagger: 1.4, src: 'ironman', struct: 300 });
      const ts = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 50).slice(0, 7);
      ts.forEach((t, i) => setTimeout(() => { if (e.disposed) return; const p = t.pos.clone(); e.fx.explosion(p, 6, 0xffc040); e.audio.play('explosion', p, 0.8); e.combat.area(p.clone().setY(p.y + 1), 7, 90, { type: 'explosive', force: 16, stagger: 1, struct: 200, src: 'ironman' }); }, 200 + i * 160));
    }, 700);
    e.ui.toast('MAXIMUM OVERDRIVE', '#ffc040');
  }
}

// =============================================================== THOR
export class Thor extends Hero {
  combo = 0; comboT = 0; hammerState: 'hand' | 'out' | 'hover' | 'return' = 'hand'; hammer: THREE.Group; hPos = new V(); hVel = new V(); hT = 0; hHit = new Set<number>(); hTick = 0; hSpin = 0;
  stormT = 0; stormTick = 0; godT = 0; godTick = 0; aura: THREE.Object3D; swingHit = false; swingAt = 0; pendingAct: { t: number; fn: () => void }[] = [];

  constructor(e: Engine) {
    super(e, 'thor');
    this.cfg = { walk: 4.5, run: 9, sprint: 13.5, jump: 12, crouch: 3, accel: 11, gravity: 28, dodgeSpeed: 15, flySpeed: 20, flyBoost: 1.9 };
    this.hammer = buildHammer(this.rig.b, 1.3); this.hammer.visible = false; e.scene.add(this.hammer);
    this.aura = this.rig.extras.aura;
  }
  dispose() { this.e.scene.remove(this.hammer); super.dispose(); }
  reset() { super.reset(); this.catchHammer(true); this.stormT = 0; this.godT = 0; this.aura.visible = false; this.pendingAct.length = 0; this.rig.extras.hammerL.visible = true; }
  protected regenMul() { return this.e.env.weather === 'storm' ? 2 : 1; }
  onJumpPress() { if (this.P.onGround || this.coyote > 0) super.onJumpPress(); else if (!this.flying && this.rt.energy > 10) this.startFlying(5); }
  onHurt(a: number) { return a * (this.godT > 0 ? 0.45 : 1); }

  protected flyFx(dt: number, sp: number, boost: boolean) {
    const e = this.e;
    this.P.pos.clone(); const c = this.P.center();
    e.fx.trail(this.tmp.copy(c).addScaledVector(this.fwd(), -0.6), 0x9fd8ff, 0.5 + sp * 0.01, 0.35, 0.2);
    if (Math.random() < dt * (boost ? 20 : 6)) { const a = c.clone(); const b = c.clone().add(new V(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3))); e.fx.lightning(a, b, 0x9fd8ff, 0.12, 0.05, 0.4); }
  }
  private later(t: number, fn: () => void) { this.pendingAct.push({ t, fn }); }

  protected abilities(dt: number) {
    const e = this.e, P = this.P, inp = e.input;
    for (let i = this.pendingAct.length - 1; i >= 0; i--) { const p = this.pendingAct[i]; p.t -= dt; if (p.t <= 0) { this.pendingAct.splice(i, 1); p.fn(); } }
    this.comboT -= dt; if (this.comboT <= 0 && this.actT <= 0) this.combo = 0;
    this.updateHammer(dt);
    this.faceCam = this.actT > 0 && this.act !== 'none' && this.act !== 'cast';
    // combo
    if ((inp.lmbPressed || inp.lmb) && (this.actT <= 0.06 || !this.actLock) && this.rt.energy >= 0 && this.act !== 'castUp' && this.act !== 'clap') {
      if (this.actT <= 0.06) this.comboStrike();
    }
    // hammer throw (RMB)
    if (inp.rmbPressed) {
      if (this.hammerState === 'hand' && this.canUse('RMB')) this.throwHammer();
      else if (this.hammerState === 'out' || this.hammerState === 'hover') { this.hammerState = 'return'; this.hHit.clear(); e.audio.play('whoosh', this.hPos, 0.6); }
    }
    P.aiming = inp.rmb && this.hammerState === 'hand'; e.cam.aimZoom = P.aiming ? 0.6 : 0;
    // lightning bolt (E)
    if (this.hit('e') && this.canUse('E')) this.lightningBolt();
    // thunder wave (Q)
    if (this.hit('q') && this.canUse('Q')) this.thunderWave();
    // storm call (R)
    if (this.hit('r') && this.canUse('R') && this.stormT <= 0) {
      this.use('R'); this.stormT = 3.5 + this.mod('storm') * 0.7; this.stormTick = 0; this.startAct('castUp', 0.7, false); e.env.forceStorm(this.stormT + 3); e.audio.play('thunder', null, 0.5);
      e.fx.shockwave(P.center(), 14, 0x9fd8ff, 0.8, { sphere: true, alpha: 0.4 });
    }
    if (this.stormT > 0) {
      this.stormT -= dt; this.stormTick -= dt;
      if (this.stormTick <= 0) {
        this.stormTick = 0.22; const ts = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 28);
        const p = ts.length && Math.random() < 0.7 ? ts[Math.floor(Math.random() * ts.length)].pos.clone() : P.pos.clone().add(new V(rnd(-12, 12), 0, rnd(-12, 12)));
        if (p.distanceTo(P.pos) < 3) p.add(new V(5, 0, 5)); this.strikeAt(p, 45, 4.5);
      }
    }
    // ultimate
    if (this.hit('ult') && this.ultReady && this.godT <= 0) this.godOfThunder();
    if (this.godT > 0) {
      this.godT -= dt; this.godTick -= dt; this.aura.visible = true; this.rt.energy = this.rt.maxEnergy;
      if (this.godTick <= 0) {
        this.godTick = 0.17; const ts = e.enemies.alive().filter((x) => x.pos.distanceTo(P.pos) < 50);
        const p = ts.length && Math.random() < 0.8 ? ts[Math.floor(Math.random() * ts.length)].pos.clone() : P.pos.clone().add(new V(rnd(-30, 30), 0, rnd(-30, 30)));
        this.strikeAt(p, 58, 5.5);
      }
      if (this.godT <= 0) this.finalImpact();
    } else if (this.aura.visible) this.aura.visible = false;
  }

  strikeAt(p: THREE.Vector3, dmg: number, r: number) {
    const e = this.e; const y = e.city.groundAt(p.x, p.z, p.y + 2); p.y = isFinite(y) ? y : p.y;
    e.fx.strike(p, 0xbfe4ff, 90); e.audio.play('lightning', p, 0.8); setTimeout(() => e.audio.play('thunder', p, 0.5), 150);
    e.combat.area(p.clone().setY(p.y + 1), r, dmg * (1 + this.mod('lightning')), { type: 'lightning', force: 9, stagger: 0.8, stun: 1.2, struct: 160, src: 'thor' });
    e.fx.shakeAt(p, 0.3); e.fx.flashScreen(0.08, '#bfe4ff');
  }

  /** chain lightning between enemies */
  chain(from: THREE.Vector3, first: Enemy | null, dmg: number, hops: number) {
    const e = this.e; const hit = new Set<number>(); let cur = from.clone(); let target: Enemy | null = first;
    for (let i = 0; i < hops && target; i++) {
      hit.add(target.id);
      const c = target.center().clone(); e.fx.lightning(cur, c, 0x9fd8ff, 0.3, 0.12, 0.9); e.fx.sparks(c, 0xbfe4ff, 6, 8);
      e.combat.hitEnemy(target, dmg * Math.pow(0.8, i), c.clone().sub(cur).normalize(), { type: 'lightning', stun: 1.0, stagger: 0.5, force: 4, src: 'thor' });
      e.city.damageArea(c, 2, 10, { struct: 40, src: 'thor' });
      cur = c; target = e.enemies.nearest(cur, 15, (x) => !hit.has(x.id) && !x.dead);
    }
  }

  comboStrike() {
    const e = this.e, P = this.P;
    const idx = this.combo % 4; this.combo++; this.comboT = 0.9;
    const dmgB = 30 * (1 + this.mod('hammer'));
    const durs = [0.34, 0.34, 0.38, 0.75];
    // auto-aim assist toward nearest enemy
    const tgt = e.enemies.nearest(P.pos, 8, (x) => { const to = x.pos.clone().sub(P.pos).setY(0).normalize(); return to.dot(this.fwd()) > 0.2; });
    if (tgt && !this.flying) { P.yaw = Math.atan2(tgt.pos.x - P.pos.x, tgt.pos.z - P.pos.z); }
    else if (e.input.locked) P.yaw = e.cam.yaw;
    if (idx < 3) {
      this.startAct(idx === 1 ? 'swingL' : 'swingR', durs[idx], true); this.actAlt = idx === 1;
      if (!this.flying) P.vel.addScaledVector(this.fwd(), 6);
      e.audio.play('whoosh', P.pos, 0.6);
      this.later(durs[idx] * 0.42, () => {
        const n = this.meleeHit(4.2, 0.1, dmgB * (idx === 2 ? 1.3 : 1), { force: idx === 2 ? 14 : 7, stagger: idx === 2 ? 0.9 : 0.35, struct: dmgB * 3, sfx: 'hammer', hitStop: 0.05, shake: 0.2 });
        const hand = this.muzzleOf(idx === 1 ? 'L' : 'R'); e.fx.sparks(hand, 0xbfe4ff, 6, 8); e.fx.shockwave(hand.clone().addScaledVector(this.fwd(), 1.5), 2.5, 0x9fd8ff, 0.25, { sphere: true, alpha: 0.4 });
        if (n && this.has('overcharge')) { e.fx.groundRing(P.pos, 5, 0x9fd8ff, 0.4); e.combat.area(P.pos.clone().setY(P.pos.y + 1), 5, 15, { type: 'lightning', force: 6, src: 'thor' }); }
        if (n) { const t = e.enemies.nearest(hand, 10, (x) => !x.dead); if (t) this.chain(hand, t, dmgB * 0.4, 1 + this.mod('chain') * 0.5); }
      });
    } else {
      this.startAct('slam', durs[3], true); e.audio.play('whoosh', P.pos, 0.8);
      this.later(0.42, () => {
        const c = P.pos.clone().addScaledVector(this.fwd(), 3);
        e.fx.groundRing(c, 8, 0x9fd8ff, 0.6); e.fx.shockwave(c.clone().setY(c.y + 0.6), 6, 0xffffff, 0.35, { sphere: true, alpha: 0.5 }); e.fx.strike(c, 0xbfe4ff, 80); e.fx.shake(0.7); e.audio.play('hammer', c, 1); e.audio.play('lightning', c, 0.8);
        e.combat.area(c.clone().setY(c.y + 1), 7.5, dmgB * 2, { type: 'lightning', force: 18, stagger: 1.3, struct: 280, src: 'thor' });
        e.fx.decal(c, new V(0, 1, 0), 6, 1); e.fx.hitStop(0.08); e.fx.debrisBurst(c, 8, 0x666666, 8, 0.5, 5);
      });
    }
  }

  throwHammer() {
    const e = this.e, P = this.P;
    this.use('RMB'); this.hammerState = 'out'; this.hHit.clear(); this.hT = 0; this.hTick = 0;
    this.startAct('throwR', 0.35, false);
    this.rig.extras.hammerR.visible = false; this.hammer.visible = true;
    this.muzzleOf('R', this.hPos); const dir = e.aimDir(this.hPos); this.hVel.copy(dir).multiplyScalar(62);
    e.audio.play('whoosh', this.hPos, 0.9);
    void P;
  }
  catchHammer(silent = false) {
    if (this.hammerState === 'hand') return;
    this.hammerState = 'hand'; this.hammer.visible = false; this.rig.extras.hammerR.visible = true;
    if (!silent) { this.e.audio.play('hammer', this.P.pos, 0.6); this.e.fx.sparks(this.muzzleOf('R'), 0xbfe4ff, 10, 9); this.e.fx.shockwave(this.muzzleOf('R'), 2.5, 0x9fd8ff, 0.3, { sphere: true, alpha: 0.5 }); }
  }
  private updateHammer(dt: number) {
    if (this.hammerState === 'hand') return;
    const e = this.e, P = this.P; this.hT += dt; this.hSpin += dt * 22;
    const hand = this.muzzleOf('R', new V());
    if (this.hammerState === 'out') {
      this.hPos.addScaledVector(this.hVel, dt);
      if (this.hPos.distanceTo(hand) > 45 || this.hT > 1.2) { this.hammerState = 'hover'; this.hT = 0; }
      const hit = e.city.raycast(this.hPos.clone().addScaledVector(this.hVel, -dt), this.hVel.clone().normalize(), this.hVel.length() * dt + 0.5, 0.8);
      if (hit && (hit.kind === 'building' || hit.kind === 'ground')) { this.hammerImpact(hit.point, hit.normal); this.hammerState = 'hover'; this.hT = 0; }
    } else if (this.hammerState === 'hover') {
      this.hVel.multiplyScalar(0.9); if (this.hT > 0.22) { this.hammerState = 'return'; this.hHit.clear(); e.audio.play('whoosh', this.hPos, 0.6); }
    } else {
      const d = hand.clone().sub(this.hPos); const dist = d.length();
      const sp = Math.min(95, 28 + this.hT * 140) * (1 + 0.1 * this.mod('hammer')); this.hVel.copy(d.normalize().multiplyScalar(sp)); this.hPos.addScaledVector(this.hVel, dt);
      if (dist < 1.6 || this.hT > 5) { this.catchHammer(); return; }
    }
    this.hammer.position.copy(this.hPos); this.hammer.rotation.set(this.hSpin, this.hVel.lengthSq() > 1 ? Math.atan2(this.hVel.x, this.hVel.z) : 0, 0.3);
    e.fx.trail(this.hPos, 0x9fd8ff, 0.8, 0.35, 0.1);
    this.hTick -= dt;
    if (this.hammerState !== 'hover') for (const en of e.enemies.list) {
      if (en.dead || this.hHit.has(en.id)) continue;
      if (en.center().distanceTo(this.hPos) < en.radius + 1.6) {
        this.hHit.add(en.id); const dmg = (this.hammerState === 'out' ? 62 : 38) * (1 + this.mod('hammer'));
        e.combat.hitEnemy(en, dmg, this.hVel.clone().normalize(), { type: 'physical', force: 10, stagger: 0.8, src: 'thor' }); e.fx.sparks(en.center(), 0xbfe4ff, 10, 9); e.audio.play('hammer', en.pos, 0.8); e.fx.hitStop(0.04);
        this.chain(this.hPos, en, 25, 2); if (this.hammerState === 'out') { this.hammerState = 'hover'; this.hT = 0; }
        break;
      }
    }
    for (const t of e.combat.targets) if (t.alive && t.pos.distanceTo(this.hPos) < t.radius + 1.5 && !this.hHit.has(t.id.length * 7919)) { this.hHit.add(t.id.length * 7919); t.hit(60 * this.dmgMul(), { src: 'thor', type: 'physical' }); }
    if (this.hTick <= 0) { this.hTick = 0.1; e.city.damageArea(this.hPos, 2.4, 14, { struct: 70, src: 'thor', force: 6 }); }
    void P;
  }
  private hammerImpact(p: THREE.Vector3, n: THREE.Vector3) {
    const e = this.e; e.fx.explosion(p, 3, 0x9fd8ff); e.fx.strike(p, 0xbfe4ff, 60); e.audio.play('hammer', p, 1);
    e.combat.area(p, 5, 60 * (1 + this.mod('hammer')), { type: 'lightning', force: 12, stagger: 1, struct: 240, src: 'thor' }); e.fx.decal(p, n, 3, 1); e.fx.hitStop(0.05);
  }

  lightningBolt() {
    const e = this.e, P = this.P;
    let target: Enemy | null = e.lockTarget ?? e.aim.enemy ?? e.enemies.nearest(P.pos, 45, (x) => e.camera.position.distanceTo(x.pos) < 60) ?? null;
    if (target && target.pos.distanceTo(P.pos) > 70) target = null;
    this.use('E'); this.startAct('castUp', 0.5, false);
    const dmg = 80 * (1 + this.mod('lightning'));
    const pt = target ? target.pos.clone() : e.aim.point.clone();
    e.fx.strike(pt, 0xbfe4ff, 100); e.audio.play('lightning', pt, 1); setTimeout(() => e.audio.play('thunder', pt, 0.6), 220);
    e.fx.shake(0.4); e.fx.flashScreen(0.18, '#bfe4ff'); e.makeNoise(pt, 60);
    if (target) { e.combat.hitEnemy(target, dmg, new V(0, 0.2, 0), { type: 'lightning', stun: 1.6, stagger: 1, force: 5, src: 'thor' }); e.combat.area(target.center(), 4, 30, { type: 'lightning', stun: 1, src: 'thor', struct: 220 }); this.chain(target.center(), e.enemies.nearest(target.pos, 15, (x) => x !== target && !x.dead), dmg * 0.7, 2 + this.mod('chain')); }
    else e.combat.area(pt.clone().setY(pt.y + 1), 5, dmg, { type: 'lightning', stun: 1, force: 8, stagger: 1, struct: 260, src: 'thor' });
    e.fx.hitStop(0.05);
  }
  thunderWave() {
    const e = this.e, P = this.P;
    this.use('Q'); this.startAct('clap', 0.55, true); e.audio.play('whoosh', P.pos, 0.7);
    this.later(0.28, () => {
      const c = P.pos.clone(); const cc = P.center();
      e.fx.groundRing(c, 18, 0x9fd8ff, 0.7); e.fx.shockwave(c.clone().setY(c.y + 0.8), 18, 0xffffff, 0.5, { sphere: true, alpha: 0.4 }); e.fx.flashLight(cc, 0x9fd8ff, 6, 0.5, 70);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; e.fx.lightning(cc, cc.clone().add(new V(Math.cos(a) * 13, rnd(-1, 1), Math.sin(a) * 13)), 0x9fd8ff, 0.3, 0.1, 1.2); }
      e.fx.shake(0.8); e.audio.play('thunder', c, 1); e.audio.play('lightning', c, 0.8);
      e.combat.area(cc, 16, 50 * (1 + this.mod('lightning')), { type: 'lightning', force: 22, stagger: 1.4, stun: 0.8, struct: 160, src: 'thor' });
      e.fx.hitStop(0.06);
    });
  }
  godOfThunder() {
    const e = this.e, P = this.P; this.spendUlt();
    this.godT = 8 + this.mod('storm'); this.godTick = 0.6; e.env.forceStorm(this.godT + 4);
    e.cinematic(1.3, 0.2); this.startAct('ult', 1.2, true); P.invuln = 1.4;
    e.fx.shockwave(P.center(), 25, 0x9fd8ff, 1, { sphere: true, alpha: 0.5 }); e.fx.flashScreen(0.5, '#bfe4ff');
    e.ui.toast('GOD OF THUNDER', '#9fd8ff');
  }
  private finalImpact() {
    const e = this.e, P = this.P; const c = P.pos.clone();
    e.fx.strike(c, 0xffffff, 140); e.fx.groundRing(c, 30, 0xbfe4ff, 1.0); e.fx.shockwave(c.clone().setY(c.y + 1), 30, 0xffffff, 0.9, { sphere: true, alpha: 0.8 }); e.fx.flashScreen(0.8, '#ffffff'); e.fx.shake(1.5); e.fx.hitStop(0.15);
    e.audio.play('explosion', c, 1); e.audio.play('thunder', c, 1);
    e.combat.area(c.clone().setY(c.y + 1), 26, 240 * (1 + this.mod('lightning')), { type: 'lightning', force: 30, stagger: 2, stun: 2, struct: 600, src: 'thor' });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; const p = c.clone().add(new V(Math.cos(a) * 14, 0, Math.sin(a) * 14)); e.fx.strike(p, 0xbfe4ff, 100); }
  }
}
