import * as THREE from 'three';
import type { Game } from './engine';
import type { Enemy } from './enemy';
import { Attack, SKILL_ORDER, SkillId, WEAPONS } from './data';
import { applyPose, createRig, createWeapon, locomotion, Pose, Rig, sampleClip, STANCE, WeaponModel } from './rig';
import { Trail } from './fx';
import { audio } from './audio';
import { useApp } from '../store';
import { castSkill, weaponSpecial } from './abilities';

const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export type PState = 'free' | 'attack' | 'dodge' | 'hit' | 'cast' | 'charge' | 'dead' | 'victory';

interface Cast { anim: string; dur: number; at: number; fired: boolean; fn: () => void; move: number }

export class Player {
  rig: Rig;
  weapons: WeaponModel[] = [];
  trail = new Trail();
  trailL = new Trail();
  pos = new THREE.Vector3(0, 0, 8);
  private vel = new THREE.Vector3();
  vy = 0;
  yaw = Math.PI;
  grounded = true;
  ch: ReturnType<Game['world']['makeCharacter']>;

  hp = 130; maxHp = 130; st = 100; maxSt = 100; mp = 100; maxMp = 100; ult = 0;
  weapon = 0;
  state: PState = 'free';
  t = 0;
  iframes = 0;
  attack: Attack | null = null;
  attackId = 0;
  private hitIndex = 0;
  private comboIndex = 0;
  private comboTimer = 0;
  private isHeavy = false;
  private queued: 'light' | 'heavy' | null = null;
  private cast: Cast | null = null;
  private dodgeDir = new THREE.Vector3();
  private dodgeShot = 0;
  private stDelay = 0;
  private walkPhase = 0;
  private moveAmt = 0;
  private runAmt = 0;
  private time = 0;
  charge = 0;
  skillCd: Record<string, number> = {};
  specialCd: number[] = [0, 0, 0, 0, 0, 0];
  private switchT = 0;
  hidden = 0;
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();
  private airTime = 0;
  private knock = new THREE.Vector3();

  constructor(private g: Game) {
    this.rig = createRig('hero');
    this.ch = g.world.makeCharacter(0.45, 1.8);
    g.scene.add(this.rig.root);
    g.scene.add(this.trail.mesh, this.trailL.mesh);
    for (let i = 0; i < WEAPONS.length; i++) {
      const w = createWeapon(i, this.rig.mat);
      this.weapons.push(w);
      this.rig.j.wr.add(w.right);
      w.right.visible = false;
      if (w.left) {
        this.rig.j.wl.add(w.left);
        w.left.visible = false;
      }
    }
    this.equip(0, true);
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  chest(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
  }

  refreshStats(heal = false) {
    const s = useApp.getState().save;
    this.maxHp = 140 + s.hpLv * 30 + (s.level - 1) * 9;
    this.maxSt = 100 + s.stLv * 16;
    this.maxMp = 100 + s.mpLv * 16;
    if (heal) {
      this.hp = this.maxHp;
      this.st = this.maxSt;
      this.mp = this.maxMp;
    }
    this.hp = Math.min(this.hp, this.maxHp);
  }

  reset(x = 0, z = 9) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.knock.set(0, 0, 0);
    this.vy = 0;
    this.yaw = Math.PI;
    this.state = 'free';
    this.attack = null;
    this.cast = null;
    this.charge = 0;
    this.ult = 0;
    this.iframes = 0;
    this.hidden = 0;
    this.comboIndex = 0;
    this.queued = null;
    this.switchT = 0;
    this.skillCd = {};
    this.specialCd.fill(0);
    this.trail.clear();
    this.trailL.clear();
    this.rig.cur = {};
    this.refreshStats(true);
  }

  equip(i: number, silent = false) {
    if (!silent && (i === this.weapon || this.state === 'dead' || this.state === 'cast')) return;
    const old = this.weapons[this.weapon];
    old.right.visible = false;
    if (old.left) old.left.visible = false;
    this.weapon = i;
    const w = this.weapons[i];
    w.right.visible = true;
    if (w.left) w.left.visible = true;
    this.trail.setColor(WEAPONS[i].hex);
    this.trailL.setColor(WEAPONS[i].hex);
    this.trail.clear();
    this.trailL.clear();
    this.comboIndex = 0;
    if (!silent) {
      if (this.state === 'attack' || this.state === 'charge') this.toFree();
      this.switchT = 0.22;
      audio.play('pickup');
      this.g.fx.ring(this.pos, 1.8, WEAPONS[i].hex, 0.3);
      this.g.fx.burst(this.chest(), WEAPONS[i].hex, 16, 5, { size: 0.14, life: 0.3, up: 2 });
    }
  }

  private toFree() {
    this.state = 'free';
    this.attack = null;
    this.cast = null;
    this.charge = 0;
    this.t = 0;
  }

  /** Used by skills to play a casting animation and trigger an effect at `at`. */
  startCast(anim: string, dur: number, at: number, fn: () => void, move = 0) {
    this.state = 'cast';
    this.t = 0;
    this.attack = null;
    this.charge = 0;
    this.cast = { anim, dur, at, fired: false, fn, move };
    this.vel.set(0, 0, 0);
  }

  private inputDir() {
    const i = this.g.input;
    let f = 0, r = 0;
    if (i.down('KeyW')) f += 1;
    if (i.down('KeyS')) f -= 1;
    if (i.down('KeyD')) r += 1;
    if (i.down('KeyA')) r -= 1;
    const cy = this.g.camYaw;
    const v = new THREE.Vector3(Math.sin(cy) * f - Math.cos(cy) * r, 0, Math.cos(cy) * f + Math.sin(cy) * r);
    return v.lengthSq() > 0 ? v.normalize() : v;
  }

  /** Pick the best enemy to attack and turn toward it. */
  aim(range: number, ranged: boolean): Enemy | null {
    const g = this.g;
    const dir = this.inputDir();
    let want = dir.lengthSq() ? Math.atan2(dir.x, dir.z) : g.camYaw;
    if (ranged) want = g.camYaw;
    let best: Enemy | null = null;
    if (g.lockTarget && !g.lockTarget.dead) {
      best = g.lockTarget;
    } else {
      let score = Infinity;
      for (const e of g.enemies) {
        if (e.dead) continue;
        const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz) - e.def.radius;
        if (d > range) continue;
        const ang = Math.abs(angleDiff(Math.atan2(dx, dz), want));
        // close enemies are picked even when slightly behind the camera direction
        const limit = ranged ? 0.55 : d < 3 ? 2.8 : 1.3;
        if (ang > limit) continue;
        const s = ang * (ranged ? 30 : 4) + d;
        if (s < score) {
          score = s;
          best = e;
        }
      }
    }
    if (best) this.yaw = Math.atan2(best.pos.x - this.pos.x, best.pos.z - this.pos.z);
    else this.yaw = want;
    return best;
  }

  private startAttack(heavy: boolean) {
    const w = WEAPONS[this.weapon];
    if (heavy) {
      if (this.st < w.heavyCost * 0.6) {
        audio.play('deny');
        return;
      }
      if (w.heavy.kind === 'charge') {
        this.state = 'charge';
        this.charge = 0;
        this.t = 0;
        this.attack = null;
        audio.play('swing_magic');
        return;
      }
      this.st = Math.max(0, this.st - w.heavyCost);
      this.stDelay = 0.7;
    }
    const def = heavy ? w.heavy : w.combo[this.comboIndex % w.combo.length];
    this.attack = def;
    this.isHeavy = heavy;
    this.state = 'attack';
    this.t = 0;
    this.hitIndex = 0;
    this.attackId++;
    this.queued = null;
    const ranged = def.kind === 'shot' || def.kind === 'orb' || def.kind === 'flip';
    this.aim(ranged ? def.range : def.range + (def.kind === 'dash' ? 7 : 3.5), ranged);
    if (def.kind === 'dash') {
      this.iframes = Math.max(this.iframes, 0.3);
      audio.play('dash');
    } else if (def.kind === 'flip') {
      this.iframes = Math.max(this.iframes, 0.4);
      audio.play('dash');
    } else if (def.kind !== 'shot' && def.kind !== 'orb') audio.play(`swing_${w.sfx}`);
  }

  private startDodge() {
    if (this.st < 18) {
      audio.play('deny');
      return;
    }
    this.st -= 20;
    this.stDelay = 0.6;
    const d = this.inputDir();
    if (!d.lengthSq()) d.copy(this.forward).multiplyScalar(-1);
    this.dodgeDir.copy(d);
    this.yaw = Math.atan2(d.x, d.z);
    this.toFree();
    this.state = 'dodge';
    this.iframes = Math.max(this.iframes, 0.36);
    this.dodgeShot = 0.1;
    this.attackId++;
    audio.play('dash');
    this.g.fx.dust(this.pos, 8, 1.4);
  }

  private handleInput() {
    const i = this.g.input;
    for (let n = 0; n < 6; n++) if (i.hit(`Digit${n + 1}`, `Numpad${n + 1}`)) this.equip(n);
    if (i.wheel) this.equip((this.weapon + i.wheel + 60) % 6);

    const dodge = i.hit('ControlLeft', 'ControlRight', 'KeyC', 'AltLeft');
    const light = i.hit('Mouse0', 'KeyJ');
    const heavy = i.hit('Mouse2', 'KeyK');
    const jump = i.hit('Space');
    const special = i.hit('KeyQ');
    const s1 = i.hit('KeyE'), s2 = i.hit('KeyR'), ult = i.hit('KeyF');
    const c1 = i.hit('KeyZ'), c2 = i.hit('KeyX');
    if (c1) this.cycleSkill(0);
    if (c2) this.cycleSkill(1);

    if (this.state === 'dead' || this.state === 'victory') return;

    const atk = this.attack;
    const progress = atk ? this.t / atk.dur : 1;
    const canCancel = this.state === 'free' || (this.state === 'attack' && progress >= (atk?.cancel ?? 0)) || (this.state === 'dodge' && this.t > 0.34);
    const lastHit = atk ? atk.hits[atk.hits.length - 1] : 0;
    const canSkill = this.state === 'free' || (this.state === 'attack' && progress > lastHit) || (this.state === 'dodge' && this.t > 0.3) || this.state === 'charge';

    if (dodge && this.state !== 'dodge' && this.state !== 'cast' && this.state !== 'hit' && this.grounded) {
      this.startDodge();
      return;
    }
    const slots = useApp.getState().save.slots;
    if (canSkill) {
      if (ult && castSkill(this.g, 'dragon')) return;
      if (s1 && castSkill(this.g, slots[0])) return;
      if (s2 && castSkill(this.g, slots[1])) return;
      if (special && weaponSpecial(this.g)) return;
    }
    if (jump && this.grounded && (canCancel || this.state === 'charge')) {
      this.toFree();
      this.vy = 9.2;
      this.grounded = false;
      audio.play('jump');
      this.g.fx.dust(this.pos, 5, 1);
    }
    if (light) this.queued = 'light';
    if (heavy) this.queued = 'heavy';
    if (canCancel && this.state !== 'charge') {
      const hold = i.down('Mouse0') || i.down('KeyJ');
      if (this.queued === 'heavy') {
        this.queued = null;
        this.startAttack(true);
      } else if (this.queued === 'light' || (hold && (this.state === 'attack' || this.state === 'free'))) {
        this.queued = null;
        this.startAttack(false);
      }
    }
  }

  private cycleSkill(slot: 0 | 1) {
    const app = useApp.getState();
    const unlocked = app.mode === 'training' ? SKILL_ORDER : SKILL_ORDER.filter((s) => app.save.unlocked.includes(s));
    const slots = [...app.save.slots] as [SkillId, SkillId];
    let idx = unlocked.indexOf(slots[slot]);
    for (let n = 0; n < unlocked.length; n++) {
      idx = (idx + 1) % unlocked.length;
      if (unlocked[idx] !== slots[1 - slot]) break;
    }
    if (unlocked[idx] === slots[slot] || unlocked[idx] === slots[1 - slot]) {
      this.g.feed('No other skills unlocked yet', '#aaa');
      return;
    }
    slots[slot] = unlocked[idx];
    app.setSave({ slots });
    audio.play('ui');
  }

  hurt(amount: number, from: THREE.Vector3, heavy = false) {
    if (this.state === 'dead' || this.state === 'victory') return false;
    if (this.iframes > 0) {
      if (this.state === 'dodge' && this.t < 0.3) this.g.perfectDodge();
      return false;
    }
    this.hp -= amount;
    if (useApp.getState().mode === 'training') this.hp = Math.max(1, this.hp);
    this.iframes = heavy ? 0.8 : 0.4;
    const g = this.g;
    g.hurtFlash = Math.min(1, g.hurtFlash + (heavy ? 0.9 : 0.55));
    g.shake(heavy ? 0.55 : 0.3);
    g.hitstop(heavy ? 0.09 : 0.04);
    g.comboBreak();
    audio.play('hurt');
    const c = this.chest();
    g.fx.sparks(c, 0xff3355, 14, 0.8);
    g.overlay.text(c.clone().setY(c.y + 0.7), `-${Math.round(amount)}`, 'hurt');
    const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.knock.set((dx / l) * (heavy ? 13 : 4), 0, (dz / l) * (heavy ? 13 : 4));
    this.ult = Math.min(100, this.ult + amount * 0.25);
    if (this.hp <= 0) {
      this.hp = 0;
      this.toFree();
      this.state = 'dead';
      g.onPlayerDeath();
    } else if (this.state !== 'cast' && (heavy || this.state === 'free')) {
      this.toFree();
      this.state = 'hit';
      this.yaw = Math.atan2(-dx, -dz);
    }
    return true;
  }

  private processAttack(dt: number, move: THREE.Vector3) {
    const def = this.attack!;
    const g = this.g;
    const w = WEAPONS[this.weapon];
    const before = this.t / def.dur;
    this.t += dt;
    const k = this.t / def.dur;
    const firstHit = def.hits[0];
    const f = this.forward;
    // lunge toward the target but never through it
    if (def.lunge > 0) {
      const active = def.kind === 'dash' ? k < 0.45 : k > firstHit - 0.22 && k < firstHit + 0.06;
      if (active) {
        let speed = def.kind === 'dash' ? def.lunge : def.lunge * 1.6;
        if (def.kind !== 'dash') {
          for (const e of g.enemies) {
            if (e.dead) continue;
            const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
            const d = Math.hypot(dx, dz);
            if (d < e.def.radius + 1.3 && dx * f.x + dz * f.z > 0) speed = 0;
          }
        }
        move.addScaledVector(f, speed * dt);
        if (def.kind === 'dash' && dt > 0) {
          g.fx.burst(this.chest(), w.hex, 5, 2, { size: 0.3, life: 0.28 });
          g.meleeHit(this.pos, this.yaw, { ...def, range: 2.4, arc: Math.PI * 2 }, this.isHeavy, this.attackId);
        }
      }
    }
    while (this.hitIndex < def.hits.length && k >= def.hits[this.hitIndex]) {
      this.applyHit(def, this.hitIndex);
      this.hitIndex++;
    }
    if (def.kind === 'spin' && before < 0.55 && k >= 0.55) audio.play(`swing_${w.sfx}`);
    if (k >= 1) {
      if (!this.isHeavy) {
        this.comboIndex = (this.comboIndex + 1) % w.combo.length;
        this.comboTimer = 0.55;
      }
      this.toFree();
    } else if (!this.isHeavy && k >= def.cancel && (this.queued === 'light' || g.input.down('Mouse0') || g.input.down('KeyJ'))) {
      // chain straight into the next combo step
      this.comboIndex = (this.comboIndex + 1) % w.combo.length;
      this.startAttack(false);
    }
  }

  private applyHit(def: Attack, index: number) {
    const g = this.g;
    const w = WEAPONS[this.weapon];
    const f = this.forward;
    const chest = this.chest();
    const center = chest.clone().setY(this.pos.y + 1.15);
    if (def.kind === 'shot' || def.kind === 'flip') {
      const left = def.kind === 'shot' && def.anim === 'shootL';
      const shots = def.kind === 'flip' ? [-0.24, -0.12, 0, 0.12, 0.24] : [0];
      const muzzle = this.pos.clone().addScaledVector(f, 1.1);
      muzzle.y += 1.35;
      muzzle.x += (left ? 1 : -1) * Math.cos(this.yaw) * 0.35;
      muzzle.z -= (left ? 1 : -1) * Math.sin(this.yaw) * 0.35;
      const target = this.aim(def.range, true);
      for (const off of shots) g.fireBullet(muzzle, this.yaw + off, off === 0 || def.kind === 'flip' ? target : null, def, off);
      g.fx.flash(muzzle, 0xffd040, 0.7, 0.07);
      g.fx.burst(muzzle, 0xffe14d, 4, 6, { size: 0.08, life: 0.15, stretch: 0.05 });
      g.fx.light(muzzle, 0xffc030, 1.6, 0.12);
      g.shake(def.shake);
      audio.play('swing_gun');
      return;
    }
    if (def.kind === 'orb') {
      const from = this.pos.clone().addScaledVector(f, 1.3);
      from.y += 1.5;
      const target = this.aim(def.range, true);
      g.fireOrb(from, this.yaw, target, def, def.anim === 'castBig' ? 1.6 : 1);
      audio.play('swing_magic');
      g.shake(def.shake * 0.5);
      return;
    }
    // melee
    const spin = def.kind === 'spin';
    if (def.kind === 'thrust') {
      const tip = center.clone().addScaledVector(f, def.range * 0.6);
      g.fx.arc(center, this.yaw, def.range * 1.05, w.hex, { arc: 0.34, dur: 0.2, inner: 0.3, dir: 1 });
      g.fx.arc(center, this.yaw, def.range * 1.05, w.hex, { arc: 0.34, dur: 0.2, inner: 0.3, dir: -1, tilt: Math.PI / 2 });
      g.fx.burst(tip, w.hex, 10, 3, { size: 0.12, life: 0.25, stretch: 0.06 });
    } else if (def.kind === 'slam') {
      g.fx.arc(center, this.yaw, def.range * 0.85, w.hex, { arc: 3.1, tilt: Math.PI / 2 - 0.06, dir: -1, dur: 0.28 });
    } else if (def.kind === 'spin') {
      g.fx.arc(center, this.yaw + index * 2.6, def.range, w.hex, { arc: Math.PI * 1.96, dur: 0.34, dir: 1, tilt: index % 2 ? 0.1 : -0.1 });
      g.fx.ring(this.pos, def.range, w.hex, 0.35);
    } else if (def.kind !== 'dash') {
      const radius = def.range * (this.weapon === 1 ? 1.05 : 0.95);
      g.fx.arc(center, this.yaw, radius, w.hex, { arc: this.weapon === 2 ? 3.4 : 2.7, tilt: def.tilt, dir: def.dir, dur: this.weapon === 2 ? 0.3 : 0.22 });
      if (def.anim === 'cross') g.fx.arc(center, this.yaw, radius, w.hex, { tilt: -(def.tilt ?? 0.6) - 0.6, dir: -1, dur: 0.22 });
      if (def.anim === 'overhead') g.fx.arc(center, this.yaw, radius, w.hex, { tilt: def.tilt, dir: -1, dur: 0.28 });
    }
    const count = g.meleeHit(this.pos, this.yaw, spin ? { ...def, arc: Math.PI * 2 } : def, this.isHeavy || def.anim === 'overhead', this.attackId * 8 + index);
    if (def.kind === 'slam') {
      const impact = this.pos.clone().addScaledVector(f, 2.2);
      impact.y = 0.2;
      g.fx.crack(impact, 5.5, w.hex);
      g.fx.dust(impact, 30, 3.5);
      g.fx.burst(impact, 0xffa040, 26, 10, { size: 0.16, life: 0.55, gravity: 20, up: 5, stretch: 0.03 });
      g.fx.ring(impact, def.range, w.hex, 0.45);
      g.world.spawnDebris(impact, 6, 0x6a608a, 5, 0.22);
      g.fx.light(impact, w.hex, 3, 0.3);
      g.shake(def.shake);
      audio.play('hit_heavy');
    } else if (count === 0) g.shake(def.shake * 0.12);
  }

  update(dt: number) {
    const g = this.g;
    this.time += dt;
    this.handleInput();
    this.iframes = Math.max(0, this.iframes - dt);
    this.stDelay = Math.max(0, this.stDelay - dt);
    this.switchT = Math.max(0, this.switchT - dt);
    for (const key in this.skillCd) this.skillCd[key] = Math.max(0, this.skillCd[key] - dt);
    for (let i = 0; i < 6; i++) this.specialCd[i] = Math.max(0, this.specialCd[i] - dt);
    if (this.state === 'free') {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboIndex = 0;
    }
    const training = useApp.getState().mode === 'training';
    if (this.state !== 'dead') {
      this.mp = Math.min(this.maxMp, this.mp + dt * (training ? 30 : 4.5));
      if (training) this.ult = Math.min(100, this.ult + dt * 25);
    }

    const i = g.input;
    const move = new THREE.Vector3();
    const dir = this.state === 'dead' || this.state === 'victory' ? new THREE.Vector3() : this.inputDir();
    const sprint = (i.down('ShiftLeft') || i.down('ShiftRight')) && this.st > 1 && dir.lengthSq() > 0;
    let speed = 0;
    if (this.state === 'free' || this.state === 'charge') {
      speed = this.state === 'charge' ? 2.6 : sprint ? 11 : 6.6;
      if (sprint && this.state === 'free') {
        this.st = Math.max(0, this.st - 14 * dt);
        this.stDelay = 0.35;
      }
    }
    if (this.stDelay <= 0) this.st = Math.min(this.maxSt, this.st + 32 * dt);
    const accel = this.grounded ? 14 : 5;
    const blend = 1 - Math.exp(-accel * dt);
    this.vel.x += (dir.x * speed - this.vel.x) * blend;
    this.vel.z += (dir.z * speed - this.vel.z) * blend;
    move.set(this.vel.x * dt, 0, this.vel.z * dt);

    if (this.state === 'free' && dir.lengthSq() > 0 && !g.lockTarget) {
      this.yaw += angleDiff(Math.atan2(dir.x, dir.z), this.yaw) * (1 - Math.exp(-16 * dt));
    } else if (this.state === 'free' && g.lockTarget) {
      const want = sprint ? Math.atan2(dir.x, dir.z) : Math.atan2(g.lockTarget.pos.x - this.pos.x, g.lockTarget.pos.z - this.pos.z);
      this.yaw += angleDiff(want, this.yaw) * (1 - Math.exp(-14 * dt));
    }

    let pose: Pose;
    let rate = 18;
    const stance = STANCE[this.weapon];
    const planar = Math.hypot(this.vel.x, this.vel.z);
    this.moveAmt += (Math.min(1, planar / 5) - this.moveAmt) * (1 - Math.exp(-10 * dt));
    this.runAmt += ((planar > 8 ? 1 : 0) - this.runAmt) * (1 - Math.exp(-8 * dt));
    const prevPhase = this.walkPhase;
    this.walkPhase += dt * (3 + planar * 1.25) * (planar > 0.3 ? 1 : 0);
    if (this.grounded && planar > 2 && Math.floor(prevPhase / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) {
      audio.play('step');
      if (this.runAmt > 0.5) g.fx.dust(this.pos, 2, 0.5);
    }
    pose = locomotion(stance, this.walkPhase, this.moveAmt, this.runAmt, this.time);
    if (!this.grounded) {
      const up = this.vy > 0;
      Object.assign(pose, up
        ? { ll: [-1.1, 0, 0], sl: [1.6, 0, 0], lr: [0.15, 0, 0], sr: [0.7, 0, 0], torso: [0.12, 0, 0], y: 0, cape: [1.0, 0, 0] }
        : { ll: [-0.5, 0, 0.1], sl: [0.6, 0, 0], lr: [0.3, 0, -0.1], sr: [0.9, 0, 0], torso: [-0.05, 0, 0], al: [-0.3, 0, 1.2], y: 0, cape: [1.7, 0, 0] });
      rate = 12;
    }

    if (this.state === 'attack' && this.attack) {
      this.processAttack(dt, move);
      if (this.attack) {
        const def = this.attack;
        const legs = pose;
        pose = sampleClip(def.anim, this.t / def.dur, stance);
        if (def.kind === 'shot' && this.moveAmt > 0.3) Object.assign(pose, { ll: legs.ll, lr: legs.lr, sl: legs.sl, sr: legs.sr });
        pose.cape = [def.kind === 'spin' ? 1.4 : 0.8, 0, 0];
        rate = 30;
        // ranged weapons can keep walking while firing
        if (def.kind === 'shot') move.set(dir.x * 4 * dt, 0, dir.z * 4 * dt);
        else if (def.kind !== 'dash') move.addScaledVector(dir, 1.2 * dt);
      }
    } else if (this.state === 'charge') {
      this.t += dt;
      const w = WEAPONS[this.weapon];
      this.charge = Math.min(1, this.charge + dt / 1.15);
      this.aim(w.heavy.range, true);
      pose = { ...sampleClip('chargeHold', 0, stance), cape: [0.8 + Math.sin(this.time * 30) * 0.2, 0, 0] };
      const tip = new THREE.Vector3();
      this.weapons[this.weapon].tip.getWorldPosition(tip);
      g.fx.emit({ x: tip.x, y: tip.y, z: tip.z, color: new THREE.Color(w.hex), size: 0.4 + this.charge * 1.2, life: 0.06 });
      if (Math.random() < 0.8) {
        const o = new THREE.Vector3().randomDirection().multiplyScalar(1.6);
        g.fx.emit({ x: tip.x + o.x, y: tip.y + o.y, z: tip.z + o.z, vx: -o.x * 4, vy: -o.y * 4, vz: -o.z * 4, color: new THREE.Color(w.hex), size: 0.12, life: 0.25, stretch: 0.06 });
      }
      if (!(i.down('Mouse2') || i.down('KeyK'))) {
        const power = this.charge;
        this.st = Math.max(0, this.st - w.heavyCost);
        this.stDelay = 0.7;
        this.state = 'cast';
        this.t = 0;
        const def = w.heavy;
        this.cast = {
          anim: 'charge', dur: 0.45, at: 0.3, fired: false, move: 0,
          fn: () => {
            const from = this.pos.clone().addScaledVector(this.forward, 1.5);
            from.y += 1.5;
            const target = this.aim(def.range, true);
            g.fireOrb(from, this.yaw, target, { ...def, dmg: def.dmg * (0.5 + power * 1.6) }, 1.5 + power * 2.5, true);
            this.knock.addScaledVector(this.forward, -6 * power);
            g.shake(0.2 + power * 0.3);
            audio.play('swing_magic');
            audio.play('explosion');
          },
        };
        this.charge = 0;
      }
      rate = 16;
    } else if (this.state === 'cast' && this.cast) {
      const c = this.cast;
      this.t += dt;
      const k = this.t / c.dur;
      if (!c.fired && k >= c.at) {
        c.fired = true;
        c.fn();
      }
      pose = sampleClip(c.anim, Math.min(1, k), stance);
      pose.cape = [1.1 + Math.sin(this.time * 25) * 0.25, 0, 0];
      rate = 24;
      if (c.move) move.set(dir.x * c.move * dt, 0, dir.z * c.move * dt);
      if (k >= 1) this.toFree();
    } else if (this.state === 'dodge') {
      this.t += dt;
      const k = this.t / 0.46;
      const s = k < 0.6 ? 17 : 17 * Math.max(0.15, 1 - (k - 0.6) * 2.2);
      move.copy(this.dodgeDir).multiplyScalar(s * dt);
      this.vel.copy(this.dodgeDir).multiplyScalar(5);
      pose = sampleClip('dodge', Math.min(1, k), stance);
      pose.cape = [1.6, 0, 0];
      rate = 28;
      if (dt > 0) g.fx.emit({ x: this.pos.x, y: this.pos.y + 0.8, z: this.pos.z, color: new THREE.Color(WEAPONS[this.weapon].hex), size: 0.8, life: 0.18, alpha: 0.45 });
      // pistols keep shooting while rolling
      if (this.weapon === 4) {
        this.dodgeShot -= dt;
        if (this.dodgeShot <= 0) {
          this.dodgeShot = 0.09;
          let near: Enemy | null = null, nd = 26;
          for (const e of g.enemies) {
            const d = e.pos.distanceTo(this.pos);
            if (!e.dead && d < nd) { nd = d; near = e; }
          }
          if (near) {
            const yaw = Math.atan2(near.pos.x - this.pos.x, near.pos.z - this.pos.z);
            g.fireBullet(this.chest(), yaw, near, WEAPONS[4].combo[0], 0);
            audio.play('swing_gun');
          }
        }
      }
      if (k >= 1) this.toFree();
    } else if (this.state === 'hit') {
      this.t += dt;
      pose = sampleClip('hit', Math.min(1, this.t / 0.34), stance);
      if (this.t > 0.34) this.toFree();
    } else if (this.state === 'dead') {
      this.t += dt;
      pose = sampleClip('death', Math.min(1, this.t / 1.2), stance);
      rate = 20;
    } else if (this.state === 'victory') {
      this.t += dt;
      pose = sampleClip('victory', Math.min(1, this.t / 1.2), stance);
      pose.y = Math.abs(Math.sin(this.time * 2)) * 0.05;
    }
    if (this.switchT > 0 && this.state === 'free') {
      pose = { ...pose, ar: [-2.6, -0.3, 0], wr: [0.4, 0, 0] };
      rate = 26;
    }

    // vertical motion and collision
    move.x += this.knock.x * dt;
    move.z += this.knock.z * dt;
    this.knock.multiplyScalar(Math.exp(-8 * dt));
    if (dt > 0) {
      this.vy -= 25 * dt;
      const floating = this.state === 'cast' && this.cast?.anim === 'storm';
      if (floating) this.vy = 0;
      const wasGrounded = this.grounded;
      const grounded = g.world.moveCharacter(this.ch, this.pos, move.x, this.vy * dt, move.z);
      this.grounded = (grounded && this.vy <= 0) || this.pos.y <= 0.02;
      if (this.pos.y < 0) this.pos.y = 0;
      if (this.grounded) {
        if (!wasGrounded && this.airTime > 0.25) {
          audio.play('land');
          g.fx.dust(this.pos, 12, 1.8);
        }
        this.vy = -1;
        this.airTime = 0;
      } else this.airTime += dt;
    }

    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    applyPose(this.rig, pose, dt, rate);
    this.hidden = Math.max(0, this.hidden - dt);
    this.rig.root.visible = this.hidden <= 0;

    // damage flicker + weapon trails
    this.rig.mat.emissive.setScalar(this.state === 'hit' ? 0.4 : 0);
    const w = this.weapons[this.weapon];
    this.rig.root.updateMatrixWorld(true);
    w.base.getWorldPosition(this.a);
    w.tip.getWorldPosition(this.b);
    const swinging = (this.state === 'attack' && this.attack !== null && this.attack.kind !== 'shot' && this.attack.kind !== 'orb' && this.t / this.attack.dur > this.attack.hits[0] - 0.2 && this.t / this.attack.dur < 0.82) || (this.state === 'cast' && this.cast !== null && this.weapon < 4);
    this.trail.update(dt, swinging && this.weapon !== 4, this.a, this.b);
    if (w.baseL && w.tipL) {
      w.baseL.getWorldPosition(this.a);
      w.tipL.getWorldPosition(this.b);
      this.trailL.update(dt, swinging && this.weapon === 1, this.a, this.b);
    } else this.trailL.update(dt, false, this.a, this.b);
  }

  celebrate() {
    this.toFree();
    this.state = 'victory';
  }

  /** Displace instantly (dash skills), respecting level collision. */
  blink(dx: number, dz: number) {
    const steps = 8;
    for (let n = 0; n < steps; n++) this.g.world.moveCharacter(this.ch, this.pos, dx / steps, 0, dz / steps);
    this.rig.root.position.copy(this.pos);
  }
}
