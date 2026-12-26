import * as THREE from 'three';
import { buildHumanoid } from '../models/humanoid';
import { buildMount } from '../models/creatures';
import { WEAPONS, WEAPON_IDS, ELEMENTS, ELEMENT_SKILLS, type Swing } from '../data/combat';
import type { Engine } from '../engine';
import type { Actor } from './actor';
import { Boss } from './boss';
import { computeStats, has, weaponPower, type Stats } from '../systems/progression';
import { damageActor } from '../systems/combat';
import { useAbility, useSkill } from '../systems/abilities';
import { liquidAt, onIce, ARENA_ORIGIN, cellRegion } from '../world/terrain';
import { CLIMBS } from '../data/climbs';
import type { WeaponId } from '../types';

interface Attack { swing: Swing; t: number; hit: boolean; heavy: boolean; mult: number; last: boolean }

export class Player {
  pos = new THREE.Vector3();
  velocity = new THREE.Vector3();
  vy = 0;
  yaw = Math.PI;
  airborne = false;
  alive = true;
  hp = 100;
  mana = 80;
  stamina = 100;
  ult = 0;
  stats!: Stats;
  combo = 0;
  comboT = 0;
  comboBest = 0;
  empower = 0;
  cd = { ability: 0, skill1: 0, skill2: 0, ultimate: 0 };
  buffs = { atk: 0, atkT: 0, def: 0, defT: 0, heatT: 0 };
  swimming = false;
  riding = false;
  climbing = false;
  charging = 0;
  dodgeT = 0;
  iframes = 0;
  guarding = false;
  guardAge = 9;
  hurtT = 0;
  deadT = 0;
  dash: { x: number; z: number; speed: number; t: number; hit: Set<Actor>; dmg: number; element?: import('../types').Element } | null = null;
  private attack: Attack | null = null;
  private comboIdx = 0;
  private comboWindow = 0;
  private queued: 'light' | null = null;
  private dodgeDir = new THREE.Vector2();
  private dodgeFrom = new THREE.Vector3();
  private jumps = 0;
  private cast = 0;
  private stepAcc = 0;
  private lavaT = 0;
  private floatT = 0;
  chillT = 0;
  private unbroken = 0;
  private lastSafe = new THREE.Vector3();
  private combatT = 0;
  private slide = new THREE.Vector2();
  private push = new THREE.Vector2();
  rig = buildHumanoid({ skin: 0xf7d3b5, hair: 0xe9e4ff, tunic: 0x2f4d8f, pants: 0x2b2a40, accent: 0xd9a93f, eyes: 0x1fb7c9, style: 'hero', outline: true });
  mount = buildMount();
  private anim = 0;
  private g: Engine;

  constructor(g: Engine) {
    this.g = g;
    this.mount.root.visible = false;
  }

  refresh(full = false) {
    this.stats = computeStats(this.g.profile);
    if (full) { this.hp = this.stats.maxHp; this.mana = this.stats.maxMana; this.stamina = this.stats.maxStamina; }
    this.hp = Math.min(this.hp, this.stats.maxHp);
    this.mana = Math.min(this.mana, this.stats.maxMana);
    const p = this.g.profile;
    this.rig.setWeapon!(p.weapon);
    this.setTint();
  }

  private setTint() {
    const p = this.g.profile;
    this.weaponColor = p.weapons[p.weapon].enchant ? ELEMENTS[p.weapons[p.weapon].enchant!].color : p.weapon === 'staff' ? ELEMENTS[p.element].color : WEAPONS[p.weapon].color;
  }
  weaponColor = 0xffffff;

  place(x: number, z: number, y?: number) {
    this.pos.set(x, y ?? this.g.ground(x, z, 60), z);
    this.lastSafe.copy(this.pos);
    this.vy = 0;
    this.velocity.set(0, 0, 0);
    this.dash = null;
    this.attack = null;
    this.dodgeT = 0;
    this.riding = false;
    this.mount.root.visible = false;
  }

  revive() {
    this.alive = true;
    this.deadT = 0;
    this.ult = 0;
    this.combo = 0;
    this.iframes = 2;
    this.refresh(true);
  }

  enterCombat() { this.combatT = 5; }
  get inCombat() { return this.combatT > 0; }
  launch() {
    this.vy = 13;
    this.airborne = true;
    this.floatT = 1.6;
  }
  addPush(x: number, z: number) { this.push.x += x; this.push.y += z; }

  registerHit(dmg: number) {
    this.combo++;
    this.comboT = 3;
    this.comboBest = Math.max(this.comboBest, this.combo);
    const gain = (this.g.profile.weapon === 'pistols' ? 1.3 : 2.2) + Math.min(3, dmg * 0.012);
    this.ult = Math.min(100, this.ult + gain * (has(this.g.profile, 'm4') ? 1.3 : 1));
    const w = this.g.profile.weapon;
    this.g.profile.weapons[w].mastery += 1;
    if (w === 'staff') this.mana = Math.min(this.stats.maxMana, this.mana + 3);
    this.enterCombat();
  }

  takeDamage(amount: number, from: THREE.Vector3, opts: import('./actor').HurtOpts): boolean {
    const g = this.g;
    if (!this.alive) return false;
    const p = g.profile;
    if (!opts.dot) {
      if (this.iframes > 0) {
        if (this.dodgeT > 0 && 0.45 - this.dodgeT < 0.22) this.perfectDodge();
        return false;
      }
      if (this.guarding && !opts.unblockable) {
        const window = has(p, 'd2') ? 0.33 : 0.22;
        const facing = Math.cos(Math.atan2(from.x - this.pos.x, from.z - this.pos.z) - this.yaw) > -0.2;
        if (facing && this.guardAge < window) {
          g.audio.play('parry');
          g.vfx.burst(new THREE.Vector3(this.pos.x + Math.sin(this.yaw), this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw)), 0xfff1a0, 30, 9, 0.35, 0.4);
          g.vfx.number(new THREE.Vector3(this.pos.x, this.pos.y + 2.2, this.pos.z), 'PARRY!', '#ffe98a', 1.5);
          g.hitstop(0.12);
          g.slowmo(0.35, 0.45);
          this.iframes = 0.35;
          this.ult = Math.min(100, this.ult + 10);
          this.empower = 3;
          if (has(p, 'd2')) this.stamina = this.stats.maxStamina;
          const a = opts.attacker;
          if (a) { a.staggerT = Math.max(a.staggerT, a instanceof Boss ? 0 : 2); a.poise += a.poiseMax * 0.35; if (a instanceof Boss && a.poise >= a.poiseMax) { a.poise = 0; a.staggerT = 4; a.onStagger(g); } }
          g.onParry();
          return false;
        }
        if (facing && this.stamina > 10) {
          this.stamina -= 18 + amount * 0.25;
          amount *= 0.3;
          g.audio.play('parry', 0.4);
        }
      }
    }
    const def = this.stats.defense * (1 + (this.buffs.defT > 0 ? this.buffs.def : 0));
    const dmg = Math.max(1, Math.round(amount * (100 / (100 + def * 1.4))));
    this.hp -= dmg;
    this.enterCombat();
    this.ult = Math.min(100, this.ult + dmg * 0.06);
    g.vfx.number(new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z), `-${dmg}`, '#ff6b6b', opts.dot ? 0.8 : 1.15);
    for (const gear of p.gear) if (gear.uid === p.equipped.armor || gear.uid === p.equipped.helmet) gear.durability = Math.max(0, gear.durability - (opts.dot ? 0.02 : 0.35));
    if (!opts.dot) {
      g.audio.play('hurt');
      g.shake(0.4);
      g.flash('rgba(255,40,60,0.28)');
      this.hurtT = 0.22;
      this.iframes = 0.45;
      this.combo = 0;
      if (this.charging) this.charging = 0;
      if (opts.knock) {
        const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1;
        this.push.set((dx / l) * opts.knock, (dz / l) * opts.knock);
      }
    }
    if (this.hp <= 0) {
      if (has(p, 'd3') && this.unbroken <= 0) {
        this.hp = 1; this.unbroken = 60; this.iframes = 1.5;
        g.message('Unbroken! You refuse to fall.');
      } else {
        this.hp = 0;
        this.alive = false;
        this.riding = false;
        this.mount.root.visible = false;
        g.audio.play('death');
        g.onPlayerDeath();
      }
    }
    return true;
  }

  /** Position the hero dodged from, while the dodge is still fresh enough to count as perfect. */
  get freshDodgeOrigin() { return this.dodgeT > 0 && 0.45 - this.dodgeT < 0.24 ? this.dodgeFrom : null; }

  perfectDodge() {
    const g = this.g;
    if (this.empower > 2.8) return;
    this.empower = 3;
    this.ult = Math.min(100, this.ult + 12);
    this.stamina = Math.min(this.stats.maxStamina, this.stamina + 25);
    g.slowmo(0.6, 0.35);
    g.vfx.number(new THREE.Vector3(this.pos.x, this.pos.y + 2.2, this.pos.z), 'PERFECT DODGE', '#8ff6ff', 1.3);
    g.vfx.ring(this.pos, 0x8ff6ff, 0.5, 3.5);
    g.audio.play('parry', 0.5);
    g.onPerfectDodge();
  }

  switchWeapon(w: WeaponId) {
    const p = this.g.profile;
    if (p.weapon === w || !p.weapons[w].owned || this.dodgeT > 0) return;
    p.weapon = w;
    this.attack = null;
    this.comboIdx = 0;
    this.charging = 0;
    this.refresh();
    this.g.audio.play('ui');
    this.g.vfx.ring(new THREE.Vector3(this.pos.x, this.pos.y + 0.8, this.pos.z), this.weaponColor, 0.3, 1.4, 0.3);
  }

  cycleElement(d: number) {
    const p = this.g.profile;
    const i = p.elements.indexOf(p.element);
    p.element = p.elements[(i + d + p.elements.length) % p.elements.length];
    this.setTint();
    this.g.audio.play(p.element, 0.4);
    this.g.vfx.burst(new THREE.Vector3(this.pos.x, this.pos.y + 1.1, this.pos.z), ELEMENTS[p.element].color, 20, 4, 0.35, 0.5, 2);
  }

  /** Direction the next attack should go: lock target, soft aim, or camera. */
  aim(range: number): { yaw: number; pitch: number; target: Actor | null } {
    const g = this.g;
    const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.3, this.pos.z);
    let target = g.lockTarget;
    const ranged = WEAPONS[g.profile.weapon].ranged;
    const move = g.moveInput();
    const facing = ranged ? g.cameraYaw : move ? Math.atan2(move.x, move.y) : this.yaw;
    if (!target) {
      let best = 1e9;
      for (const a of g.actors) {
        if (!a.alive || !a.targetable) continue;
        const d = a.distTo(this.pos.x, this.pos.z);
        if (d > range + a.radius) continue;
        const ang = Math.atan2(a.pos.x - this.pos.x, a.pos.z - this.pos.z);
        const off = Math.abs(Math.atan2(Math.sin(ang - facing), Math.cos(ang - facing)));
        if (off > (ranged ? 0.3 : 1.5)) continue;
        const score = d + off * 6;
        if (score < best) { best = score; target = a; }
      }
    }
    if (target) {
      const c = target.center();
      if (target instanceof Boss) c.y += target.elevation;
      const dx = c.x - eye.x, dz = c.z - eye.z;
      return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(c.y - eye.y, Math.hypot(dx, dz)), target };
    }
    return { yaw: facing, pitch: ranged ? -(g.cameraPitch - 0.28) * 0.8 : 0, target: null };
  }

  private startAttack(swing: Swing, heavy: boolean, mult: number, last: boolean) {
    const g = this.g;
    const a = this.aim(swing.projectile ? 40 : swing.range * 1.8);
    this.yaw = a.yaw;
    const speed = 1 - Math.min(0.12, this.g.profile.attrs.agility * 0.004);
    this.attack = { swing: { ...swing, dur: swing.dur * speed }, t: 0, hit: false, heavy, mult, last };
    if (this.riding) this.dismount();
    if (!swing.projectile) g.audio.play(heavy || g.profile.weapon === 'greatsword' ? 'heavySwing' : 'swing');
  }

  private resolveHit(at: Attack) {
    const g = this.g, p = g.profile, sw = at.swing;
    const atkBuff = 1 + (this.buffs.atkT > 0 ? this.buffs.atk : 0);
    const heavyBonus = at.heavy && has(p, 'w2') ? 1.25 : 1;
    const base = (weaponPower(p) + this.stats.attack * 0.55) * sw.mult * at.mult * atkBuff * heavyBonus;
    const element = p.weapon === 'staff' ? p.element : p.weapons[p.weapon].enchant;
    const color = this.weaponColor;
    const st = p.weapons[p.weapon];
    st.durability = Math.max(0, st.durability - 0.06);
    if (sw.projectile) {
      const a = this.aim(sw.range);
      this.yaw = a.yaw;
      const n = sw.shots ?? 1;
      for (let i = 0; i < n; i++) {
        const yaw = a.yaw + (n > 1 ? (i / (n - 1) - 0.5) * (sw.spread ?? 0.3) : p.weapon === 'pistols' ? (Math.random() - 0.5) * 0.04 : 0);
        const side = p.weapon === 'pistols' ? (this.comboIdx++ % 2 ? 0.3 : -0.3) : 0;
        const cp = Math.cos(a.pitch);
        g.combat.shoot({
          x: this.pos.x + Math.sin(yaw) * 0.6 + Math.cos(yaw) * side, y: this.pos.y + 1.35, z: this.pos.z + Math.cos(yaw) * 0.6 - Math.sin(yaw) * side,
          dx: Math.sin(yaw) * cp, dy: Math.sin(a.pitch), dz: Math.cos(yaw) * cp,
          speed: sw.projectile === 'bullet' ? 52 : sw.projectile === 'arrow' ? 46 : sw.projectile === 'orb' ? 22 : 32,
          damage: base * (p.weapon === 'staff' ? 1 + (this.stats.skillPower - 1) * 0.6 : 1), friendly: true, element, color, heavy: at.heavy, pierce: sw.pierce || (sw.projectile === 'arrow' && at.mult > 1.4),
          aoe: sw.aoe, kind: sw.projectile, stagger: sw.stagger * at.mult, life: sw.range / 30,
        });
      }
      g.audio.play(sw.projectile === 'arrow' ? 'bow' : sw.projectile === 'bullet' ? 'gun' : 'cast');
      if (sw.projectile === 'bullet') g.vfx.burst(new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 0.9, this.pos.y + 1.35, this.pos.z + Math.cos(this.yaw) * 0.9), 0xffd070, 5, 3, 0.35, 0.15);
      g.noise(this.pos.x, this.pos.z);
      return;
    }
    const full = sw.arc >= 6;
    g.vfx.arc(this.pos, this.yaw, color, sw.range, sw.anim === 'slashL' ? 0.25 : sw.anim === 'slashR' ? -0.25 : sw.anim === 'overhead' ? 1.45 : 0, 0.2);
    if (full) g.vfx.arc(this.pos, this.yaw + Math.PI, color, sw.range, 0, 0.25);
    if (at.heavy && (sw.anim === 'overhead' || sw.anim === 'spin')) {
      const c = new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 2, this.pos.y, this.pos.z + Math.cos(this.yaw) * 2);
      g.vfx.ring(c, color, 0.5, sw.range * (0.8 + at.mult * 0.3));
      g.vfx.burst(c, 0xc8b48a, 24, 6, 0.5, 0.5, -12, 1.5);
      g.shake(0.3);
    }
    for (const a of [...g.actors]) {
      if (!a.alive || !a.targetable) continue;
      if (a instanceof Boss && a.elevation > 3) continue;
      const dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > sw.range + a.radius || Math.abs(a.pos.y - this.pos.y) > 3.5) continue;
      const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - this.yaw), Math.cos(Math.atan2(dx, dz) - this.yaw));
      if (!full && d > a.radius + 0.8 && Math.abs(off) > sw.arc / 2 + Math.atan(a.radius / d)) continue;
      damageActor(g, a, { amount: base, element, heavy: at.heavy, stagger: sw.stagger * at.mult, knock: sw.knock, from: this.pos, source: 'melee', finisher: at.last });
    }
    g.checkThorns(this.pos.x + Math.sin(this.yaw) * 2, this.pos.z + Math.cos(this.yaw) * 2, element);
  }

  setCast(t: number) { this.cast = t; }

  private dismount() {
    this.riding = false;
    this.mount.root.visible = false;
    this.g.vfx.burst(this.pos, 0xbfe9ff, 20, 4, 0.4, 0.5);
  }

  update(dt: number) {
    const g = this.g, input = g.input, p = g.profile;
    const s = this.stats;
    this.iframes -= dt;
    this.floatT -= dt;
    this.chillT -= dt;
    this.hurtT -= dt;
    this.empower -= dt;
    this.combatT -= dt;
    this.unbroken -= dt;
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    for (const k of Object.keys(this.cd) as (keyof typeof this.cd)[]) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.buffs.atkT -= dt; this.buffs.defT -= dt; this.buffs.heatT -= dt;

    if (!this.alive) {
      this.deadT += dt;
      this.rig.animate({ t: g.time, dt, speed: 0, action: 'dead', phase: Math.min(1, this.deadT / 1.2) });
      this.sync();
      return;
    }

    const here = this.pos.x < ARENA_ORIGIN / 2 ? cellRegion(this.pos.x, this.pos.z) : null;
    const cold = here === 'frost' && (g.isNight() || g.weatherNow() === 'storm') && !g.nearFire();
    this.mana = Math.min(s.maxMana, this.mana + dt * (has(p, 'm2') ? 6 : 4));
    const sprinting = input.down('sprint') && this.stamina > 1;
    if (!sprinting && !this.guarding && this.dodgeT <= 0) this.stamina = Math.min(s.maxStamina, this.stamina + dt * (cold ? 12 : 26));
    if (has(p, 's3') && !this.inCombat) this.hp = Math.min(s.maxHp, this.hp + s.maxHp * 0.015 * dt);

    // Volcanic heat: needs protective gear or tonics.
    if (here === 'ashen' && !s.heatProof && this.buffs.heatT <= 0 && !g.inSanctuary(this.pos.x, this.pos.z) && this.hp > s.maxHp * 0.3) {
      this.hp -= dt * 2.2;
      g.hint('Volcanic heat is draining you — wear heat-warded gear, drink a Frostmint Tonic, or rest in Cinderhold.');
    }

    // ---- actions ----
    const busy = this.hurtT > 0 || this.dash !== null;
    if (input.pressed('potion')) g.quickPotion();
    for (let i = 0; i < 7; i++) if (input.pressed(`weapon${i + 1}` as 'weapon1')) this.switchWeapon(WEAPON_IDS[i]);
    if (input.pressed('elementNext')) this.cycleElement(1);
    if (input.pressed('elementPrev')) this.cycleElement(-1);
    if (input.wheel) this.cycleElement(input.wheel > 0 ? 1 : -1);
    if (input.pressed('mount')) {
      if (this.riding) this.dismount();
      else if (this.inCombat || this.swimming || g.lockTarget instanceof Boss) g.message('You cannot summon your mount during combat or in water.');
      else if (this.pos.x > ARENA_ORIGIN / 2) g.message('Mounts cannot enter arenas.');
      else { this.riding = true; this.mount.root.visible = true; g.audio.play('chirp'); g.vfx.burst(this.pos, 0xbfe9ff, 30, 5, 0.4, 0.6); }
    }

    this.guarding = input.down('guard') && !busy && this.dodgeT <= 0 && !this.swimming && !this.riding;
    this.guardAge = this.guarding ? (this.guardAge > 8 ? 0 : this.guardAge + dt) : 9;

    const move = g.moveInput();
    const w = WEAPONS[p.weapon];

    if (input.pressed('dodge') || input.pressed('dive') && !this.swimming) {
      const cost = has(p, 'a3') ? 14 : 22;
      if (this.dodgeT <= 0 && this.stamina >= cost && !this.swimming && !this.climbing) {
        this.stamina -= cost;
        this.dodgeT = 0.45;
        this.dodgeFrom.copy(this.pos);
        this.iframes = has(p, 'a3') ? 0.42 : 0.32;
        const yaw = move ? Math.atan2(move.x, move.y) : this.yaw + Math.PI;
        this.dodgeDir.set(Math.sin(yaw), Math.cos(yaw));
        if (move) this.yaw = yaw;
        this.attack = null;
        this.charging = 0;
        if (this.riding) this.dismount();
        g.audio.play('dodge');
        g.vfx.burst(this.pos, 0xd8e6ff, 10, 3, 0.4, 0.35);
        // dodging just before a hit is detected inside takeDamage
      }
    }

    const canAct = !busy && this.dodgeT <= 0 && !this.swimming && !this.climbing && !this.guarding;
    if (canAct) {
      if (input.pressed('light')) this.queued = 'light';
      const atk = this.attack;
      const free = !atk || atk.t > atk.swing.dur * 0.7;
      if (input.pressed('heavy') && free) {
        if (w.chargeMax > 0) this.charging = 0.001;
        else if (this.stamina >= 15) { this.stamina -= 15; this.startAttack(w.heavy, true, 1, true); }
      }
      if (this.charging > 0) {
        this.charging = Math.min(w.chargeMax, this.charging + dt);
        const q = this.charging / w.chargeMax;
        if (q >= 1 && Math.random() < dt * 30) g.vfx.burst(new THREE.Vector3(this.pos.x, this.pos.y + 1.2, this.pos.z), this.weaponColor, 2, 2, 0.4, 0.4, 3, 0.8);
        if (!input.down('heavy')) {
          this.charging = 0;
          this.stamina = Math.max(0, this.stamina - 18);
          this.startAttack(w.heavy, true, 0.75 + q * 0.75, true);
        }
      }
      // pistols and bows keep firing while the button is held
      if (free && !this.charging && (this.queued || (w.ranged && input.down('light')))) {
        const idx = this.comboWindow > 0 ? this.comboIdx % w.light.length : 0;
        this.startAttack(w.light[idx], false, 1, idx === w.light.length - 1 && w.light.length > 1);
        if (w.light.length > 1) this.comboIdx = idx + 1;
        this.queued = null;
      }
      if (input.pressed('ability')) useAbility(g);
      if (input.pressed('skill1')) useSkill(g, 0);
      if (input.pressed('skill2')) useSkill(g, 1);
      if (input.pressed('ultimate')) useSkill(g, 2);
    } else { this.queued = null; if (!canAct) this.charging = 0; }

    this.comboWindow -= dt;
    if (this.attack) {
      const a = this.attack;
      a.t += dt;
      if (a.t < a.swing.dur * a.swing.hit) {
        const l = a.swing.lunge * dt / (a.swing.dur * a.swing.hit);
        const near = g.actors.some((e) => e.alive && e.distTo(this.pos.x, this.pos.z) < e.radius + 1.3);
        if (!near || l < 0) this.moveBy(Math.sin(this.yaw) * l, Math.cos(this.yaw) * l);
      }
      if (!a.hit && a.t >= a.swing.dur * a.swing.hit) { a.hit = true; this.resolveHit(a); this.comboWindow = 0.75; }
      if (a.t >= a.swing.dur) this.attack = null;
    }

    // ---- movement ----
    let speed = 0;
    const attacking = !!this.attack;
    const mobile = p.weapon === 'pistols';
    let mx = 0, mz = 0;
    if (move && !busy && this.dodgeT <= 0 && !this.climbing && (!attacking || mobile || this.attack!.t > this.attack!.swing.dur * 0.75)) {
      speed = this.swimming ? (sprinting ? 6.5 : 4) : this.riding ? (sprinting ? 17 : 11) : sprinting ? 9.5 : input.down('walk') ? 2.6 : 6.2;
      speed *= s.speed;
      if (this.chillT > 0) speed *= 0.55;
      if (this.charging || this.guarding) speed *= 0.4;
      if (attacking) speed *= 0.65;
      mx = move.x * speed; mz = move.y * speed;
      if (sprinting && !this.riding && this.inCombat) this.stamina -= dt * 12;
      else if (sprinting && !this.riding) this.stamina -= dt * 5;
      if (!attacking && !g.lockTarget) {
        const want = Math.atan2(move.x, move.y);
        const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
        this.yaw += d * Math.min(1, dt * 14);
      }
    }
    if (g.lockTarget && !this.dodgeT && !this.swimming && !(sprinting && move)) this.yaw = Math.atan2(g.lockTarget.pos.x - this.pos.x, g.lockTarget.pos.z - this.pos.z);
    // slippery ice keeps momentum
    if (here === 'frost' && onIce(this.pos.x, this.pos.z) && !this.airborne) {
      this.slide.x += (mx - this.slide.x) * Math.min(1, dt * 1.4);
      this.slide.y += (mz - this.slide.y) * Math.min(1, dt * 1.4);
      mx = this.slide.x; mz = this.slide.y;
    } else this.slide.set(mx, mz);

    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      const v = 14 * (0.35 + Math.max(0, this.dodgeT) / 0.45);
      mx = this.dodgeDir.x * v; mz = this.dodgeDir.y * v;
    }
    if (this.dash) {
      const d = this.dash;
      d.t -= dt;
      mx = d.x * d.speed; mz = d.z * d.speed;
      this.iframes = Math.max(this.iframes, 0.1);
      g.vfx.burst(new THREE.Vector3(this.pos.x, this.pos.y + 1, this.pos.z), d.element ? ELEMENTS[d.element].color : this.weaponColor, 6, 2, 0.6, 0.4, 0, 0.8);
      for (const a of [...g.actors]) {
        if (a.alive && !d.hit.has(a) && a.distTo(this.pos.x, this.pos.z) < a.radius + 2) {
          d.hit.add(a);
          damageActor(g, a, { amount: d.dmg, element: d.element, heavy: true, from: this.pos, source: 'skill', stagger: 22, knock: 4 });
        }
      }
      if (d.t <= 0) this.dash = null;
    }
    mx += this.push.x; mz += this.push.y;
    this.push.multiplyScalar(Math.max(0, 1 - dt * 6));

    const moved = this.moveBy(mx * dt, mz * dt);
    this.velocity.set(mx, this.vy, mz);

    // ---- vertical ----
    const liq = liquidAt(this.pos.x, this.pos.z);
    let ground = g.ground(this.pos.x, this.pos.z, this.pos.y);
    this.swimming = !!liq && liq.kind === 'water' && ground < liq.level - 1.3 && this.pos.y < liq.level - 0.6;
    const climb = CLIMBS.find((c) => Math.hypot(this.pos.x - c.x, this.pos.z - c.z) < c.r + 0.9);
    this.climbing = false;
    if (climb && this.pos.y < climb.top - 0.05 && move && input.down('forward')) {
      const toward = Math.atan2(climb.x - this.pos.x, climb.z - this.pos.z);
      if (Math.cos(Math.atan2(move.x, move.y) - toward) > 0.5 && this.stamina > 0) {
        this.climbing = true;
        this.yaw = toward;
        this.stamina -= dt * 8;
        this.pos.y += dt * 3.2;
        this.vy = 0;
        if (this.pos.y >= climb.top - 0.1) {
          this.pos.set(climb.x + (this.pos.x - climb.x) * 0.5, climb.top + 0.05, climb.z + (this.pos.z - climb.z) * 0.5);
          this.climbing = false;
        }
        ground = this.pos.y;
      }
    }

    if (this.climbing) {
      this.airborne = false;
    } else if (this.swimming) {
      if (this.riding) this.dismount();
      const surface = liq!.level - 1.15;
      let target = this.pos.y;
      if (input.down('dive')) target -= 4 * dt;
      else if (input.down('jump')) target += 4 * dt;
      else if (this.pos.y <= surface - 0.6) target += 0.8 * dt; // natural buoyancy
      else target += (surface - this.pos.y) * Math.min(1, dt * 5);
      this.pos.y = Math.max(ground + 0.1, Math.min(surface, target));
      this.vy = 0;
      this.airborne = false;
      this.jumps = 0;
      if (input.pressed('jump') && this.pos.y > surface - 0.2) { this.vy = 8; this.pos.y += 0.6; this.swimming = false; g.audio.play('splash', 0.5); }
    } else {
      if (input.pressed('jump') && !busy) {
        const max = has(p, 'a2') ? 2 : 1;
        if (!this.airborne || (this.jumps < max && this.jumps > 0) || (this.jumps === 0 && max > 1)) {
          this.vy = this.riding ? 11 : 9.5;
          this.jumps = this.airborne && this.jumps === 0 ? 2 : this.jumps + 1;
          this.airborne = true;
          g.audio.play('jump');
          if (this.jumps > 1) g.vfx.ring(this.pos, 0xbfe9ff, 0.3, 1.8, 0.35);
          this.attack = null;
        }
      }
      if (this.airborne) {
        this.vy -= (this.floatT > 0 ? 11 : 24) * dt;
        this.pos.y += this.vy * dt;
        ground = g.ground(this.pos.x, this.pos.z, this.pos.y - this.vy * dt);
        if (this.pos.y <= ground && this.vy <= 0) {
          if (this.vy < -14) g.vfx.ring(this.pos, 0xd8c6a0, 0.3, 2);
          this.pos.y = ground;
          this.vy = 0;
          this.airborne = false;
          this.jumps = 0;
        }
      } else if (ground < this.pos.y - 0.7) {
        this.airborne = true;
        this.vy = 0;
      } else this.pos.y += (ground - this.pos.y) * Math.min(1, dt * 18);
    }

    if (liq?.kind === 'lava' && this.pos.y < liq.level - 0.1) {
      this.lavaT -= dt;
      if (this.lavaT <= 0) { this.lavaT = 0.5; this.takeDamage(s.maxHp * (s.heatProof || this.buffs.heatT > 0 ? 0.04 : 0.14), this.pos, { dot: true }); }
      this.pos.y = Math.max(this.pos.y, liq.level - 0.8);
      g.hint('Lava! Get out!');
      if (Math.random() < dt * 20) g.vfx.burst(this.pos, 0xff7a22, 5, 4, 0.4, 0.5, 2);
    }
    if (!this.airborne && !this.swimming && (!liq || this.pos.y > liq.level)) this.lastSafe.copy(this.pos);
    if (this.pos.y < -14 && here === 'celestial') {
      this.pos.copy(this.lastSafe);
      this.vy = 0; this.airborne = false;
      this.iframes = 0;
      this.takeDamage(s.maxHp * 0.15, this.pos, { unblockable: true });
      g.message('The sky winds carry you back.');
    }

    // ---- presentation ----
    const planar = dt > 0 ? moved / dt : 0;
    this.stepAcc += planar * dt;
    if (this.stepAcc > 2.2 && !this.airborne) {
      this.stepAcc = 0;
      g.audio.play(this.swimming ? 'splash' : 'step', this.swimming ? 0.25 : 1);
      if (liq && !this.swimming && this.pos.y < liq.level) g.vfx.burst(this.pos, 0xbfe9ff, 6, 3, 0.25, 0.35);
    }
    this.cast -= dt;
    this.anim += dt;
    const atk = this.attack;
    const action = this.dodgeT > 0 ? 'dodge' : this.climbing ? 'climb' : this.swimming ? 'swim' : this.riding ? 'ride' : this.hurtT > 0 ? 'hit'
      : atk || this.charging || this.cast > 0 || this.dash ? 'attack' : this.guarding ? 'guard' : this.airborne ? 'jump' : 'idle';
    this.rig.animate({
      t: g.time, dt, speed: planar, action,
      anim: this.charging ? w.heavy.anim : this.dash ? 'thrust' : this.cast > 0 ? 'rise' : atk?.swing.anim,
      phase: action === 'dodge' ? 1 - this.dodgeT / 0.45 : this.charging ? 0.28 : this.dash ? 0.8 : this.cast > 0 ? 1 - this.cast / 0.6 : atk ? atk.t / atk.swing.dur : 0,
    });
    this.sync();
    if (this.riding) this.mount.animate({ t: g.time, dt, speed: planar, action: this.airborne ? 'jump' : 'idle', phase: 0 });

    if (atk && !atk.swing.projectile && atk.t > atk.swing.dur * 0.25 && atk.t < atk.swing.dur * 0.75) {
      this.rig.root.updateMatrixWorld(true);
      const base = this.rig.handR.localToWorld(new THREE.Vector3(0, 0, 0.3));
      const tip = this.rig.handR.localToWorld(new THREE.Vector3(0, 0, p.weapon === 'daggers' ? 0.7 : p.weapon === 'greatsword' ? 1.9 : p.weapon === 'spear' ? 2 : 1.25));
      g.vfx.trailPoint(base, tip, this.weaponColor);
    } else g.vfx.trailPoint(null);
  }

  private moveBy(dx: number, dz: number): number {
    if (!dx && !dz) return 0;
    const g = this.g;
    const tryMove = (mx: number, mz: number): boolean => {
      const [nx, nz] = g.phys.movePlayer(this.pos.x, this.pos.y, this.pos.z, mx, mz);
      if (!g.allowed(nx, nz)) return false;
      const h = g.ground(nx, nz, this.pos.y);
      const step = Math.hypot(nx - this.pos.x, nz - this.pos.z);
      const liq = liquidAt(nx, nz);
      const floor = liq && liq.kind === 'water' ? Math.max(h, liq.level - 1.3) : h;
      // steep terrain blocks movement, which is what makes mountain ridges real walls
      if (floor - this.pos.y > 0.25 + step * 1.5 && this.pos.x < ARENA_ORIGIN / 2) return false;
      this.pos.x = nx; this.pos.z = nz;
      return true;
    };
    const ox = this.pos.x, oz = this.pos.z;
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.35));
    for (let i = 0; i < n; i++) if (!tryMove(dx / n, dz / n) && !tryMove(dx / n, 0)) tryMove(0, dz / n);
    return Math.hypot(this.pos.x - ox, this.pos.z - oz);
  }

  private sync() {
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    if (this.riding) {
      this.rig.root.position.y += 0.62;
      this.mount.root.position.copy(this.pos);
      this.mount.root.rotation.y = this.yaw;
    }
    const e = this.rig.mat.emissive;
    if (this.hurtT > 0) e.setRGB(0.6, 0.05, 0.05);
    else if (this.empower > 0) e.setRGB(0, 0.18, 0.22);
    else e.setRGB(0, 0, 0);
  }

  get skillNames() {
    const el = this.g.profile.element;
    return [WEAPONS[this.g.profile.weapon].ability, ...ELEMENT_SKILLS[el]];
  }
}
