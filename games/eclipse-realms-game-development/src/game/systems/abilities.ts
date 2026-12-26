import * as THREE from 'three';
import type { Engine } from '../engine';
import { ELEMENTS, ELEMENT_SKILLS, WEAPONS } from '../data/combat';
import { damageActor } from './combat';
import { has, weaponPower } from './progression';
import type { Element } from '../types';
import type { Actor } from '../entities/actor';
import { Boss } from '../entities/boss';

const near = (g: Engine, x: number, z: number, r: number) => g.actors.filter((a) => a.alive && a.targetable && a.distTo(x, z) < r + a.radius);

function blast(g: Engine, c: THREE.Vector3, r: number, dmg: number, element: Element | undefined, stagger = 20, knock = 5) {
  for (const a of near(g, c.x, c.z, r)) damageActor(g, a, { amount: dmg, element, heavy: true, from: c, source: 'skill', stagger, knock });
}

/** Weapon art (Q). */
export function useAbility(g: Engine) {
  const pl = g.player, p = g.profile, w = WEAPONS[p.weapon];
  if (pl.cd.ability > 0) return;
  if (pl.mana < w.ability.mana) { g.message('Not enough mana.'); return; }
  pl.mana -= w.ability.mana;
  pl.cd.ability = w.ability.cd * (has(p, 'w3') ? 0.75 : 1);
  const dmg = (weaponPower(p) + pl.stats.attack * 0.55) * (pl.buffs.atkT > 0 ? 1 + pl.buffs.atk : 1);
  const element = p.weapon === 'staff' ? p.element : p.weapons[p.weapon].enchant;
  const color = pl.weaponColor;
  const aim = pl.aim(30);
  pl.yaw = aim.yaw;
  const dir = { x: Math.sin(aim.yaw), z: Math.cos(aim.yaw) };
  const origin = pl.pos.clone();
  pl.setCast(0.45);
  g.message(w.ability.name);
  switch (p.weapon) {
    case 'sword':
      g.combat.shoot({ x: origin.x + dir.x, y: origin.y + 1, z: origin.z + dir.z, dx: dir.x, dy: Math.sin(aim.pitch), dz: dir.z, speed: 26, damage: dmg * 2.4, friendly: true, element, color, pierce: true, radius: 1.4, kind: 'wave', life: 0.9, heavy: true, stagger: 30 });
      g.audio.play('heavySwing');
      break;
    case 'daggers': {
      const t = aim.target;
      if (t) {
        const bx = t.pos.x - Math.sin(t.yaw) * (t.radius + 1), bz = t.pos.z - Math.cos(t.yaw) * (t.radius + 1);
        g.vfx.burst(pl.pos, 0x8a3ffc, 25, 5, 0.5, 0.5);
        if (g.allowed(bx, bz)) pl.pos.set(bx, g.ground(bx, bz, pl.pos.y + 3), bz);
        pl.yaw = Math.atan2(t.pos.x - pl.pos.x, t.pos.z - pl.pos.z);
      }
      for (let i = 0; i < 6; i++) g.later(i * 0.09, () => {
        const c = new THREE.Vector3(pl.pos.x + Math.sin(pl.yaw) * 1.5, pl.pos.y, pl.pos.z + Math.cos(pl.yaw) * 1.5);
        g.vfx.arc(pl.pos, pl.yaw, color, 2.8, (i % 2 ? 1 : -1) * 0.7, 0.14);
        g.audio.play('swing');
        for (const a of near(g, c.x, c.z, 2.2)) damageActor(g, a, { amount: dmg * 0.9, element, from: pl.pos, source: 'melee', stagger: 8, finisher: i === 5 });
      });
      break;
    }
    case 'greatsword':
      g.later(0.25, () => {
        const c = new THREE.Vector3(pl.pos.x + dir.x * 2, pl.pos.y, pl.pos.z + dir.z * 2);
        for (let i = 0; i < 3; i++) g.vfx.ring(c, i === 1 ? 0xffffff : color, 0.5, 5 + i * 2, 0.4 + i * 0.12);
        g.vfx.burst(c, 0xc8a070, 60, 11, 0.7, 0.8, -16, 3);
        g.shake(0.9); g.hitstop(0.09); g.audio.play('slam');
        blast(g, c, 7.5, dmg * 2.6, element, 70, 10);
      });
      break;
    case 'spear':
      pl.dash = { x: dir.x, z: dir.z, speed: 34, t: 0.32, hit: new Set(), dmg: dmg * 2.4, element };
      g.audio.play('wind');
      break;
    case 'bow': {
      const t = aim.target;
      const c = t ? t.pos.clone() : new THREE.Vector3(origin.x + dir.x * 12, 0, origin.z + dir.z * 12);
      c.y = g.ground(c.x, c.z, pl.pos.y + 4);
      g.combat.zone({ x: c.x, z: c.z, r: 5.5, dur: 2.4, interval: 0.3, damage: dmg * 0.6, friendly: true, element, color });
      for (let i = 0; i < 24; i++) g.later(i * 0.09, () => g.vfx.lightningLine(new THREE.Vector3(c.x + (Math.random() - 0.5) * 9, c.y + 9, c.z + (Math.random() - 0.5) * 9), new THREE.Vector3(c.x + (Math.random() - 0.5) * 9, c.y + 0.3, c.z + (Math.random() - 0.5) * 9), color));
      g.audio.play('bow');
      break;
    }
    case 'pistols':
      for (let i = 0; i < 30; i++) g.later(i * 0.035, () => {
        const a = pl.yaw + i * 0.62;
        g.combat.shoot({ x: pl.pos.x, y: pl.pos.y + 1.3, z: pl.pos.z, dx: Math.sin(a), dy: 0, dz: Math.cos(a), speed: 40, damage: dmg * 0.9, friendly: true, element, color, kind: 'bullet', life: 0.5 });
        if (i % 3 === 0) g.audio.play('gun');
      });
      break;
    case 'staff': {
      const t = aim.target;
      const c = t ? t.pos : new THREE.Vector3(origin.x + dir.x * 8, 0, origin.z + dir.z * 8);
      g.combat.zone({ x: c.x, z: c.z, r: 5, dur: 5, interval: 0.55, damage: dmg * 0.65 * pl.stats.skillPower, friendly: true, element: p.element, color: ELEMENTS[p.element].color, pull: p.element === 'wind' ? 4 : undefined });
      g.audio.play(p.element);
      break;
    }
  }
}

/** Element skills (E, R) and ultimate (F). */
export function useSkill(g: Engine, slot: 0 | 1 | 2) {
  const pl = g.player, p = g.profile, el = p.element;
  const def = ELEMENT_SKILLS[el][slot];
  const key = slot === 0 ? 'skill1' : slot === 1 ? 'skill2' : 'ultimate';
  if (pl.cd[key] > 0) return;
  if (slot === 2 && pl.ult < 100) { g.message('Ultimate not charged yet.'); return; }
  if (pl.mana < def.mana) { g.message('Not enough mana.'); return; }
  pl.mana -= def.mana;
  pl.cd[key] = def.cd;
  const color = ELEMENTS[el].color;
  const staff = p.weapon === 'staff' ? 1.25 : 1;
  const power = (pl.stats.attack + weaponPower(p)) * pl.stats.skillPower * staff;
  const aim = pl.aim(28);
  pl.yaw = aim.yaw;
  const dir = { x: Math.sin(aim.yaw), z: Math.cos(aim.yaw) };
  const origin = pl.pos.clone();
  const t: Actor | null = aim.target;
  const targetPos = t ? t.pos.clone() : new THREE.Vector3(origin.x + dir.x * 8, origin.y, origin.z + dir.z * 8);
  pl.setCast(0.6);
  g.audio.play(el);
  g.noise(origin.x, origin.z);
  g.message(def.name);

  const nova = (r: number, mult: number, stagger = 25) => {
    g.vfx.ring(origin, color, 1, r);
    g.vfx.ring(origin, 0xffffff, 0.5, r * 0.7, 0.3);
    g.vfx.burst(new THREE.Vector3(origin.x, origin.y + 1, origin.z), color, 70, 14, 0.6, 0.6, -3, 1);
    g.shake(0.4);
    blast(g, origin, r, power * mult, el, stagger);
  };
  const projectile = (yawOff: number, mult: number, extra: { speed: number; radius: number; kind: 'wave' | 'bolt' | 'orb'; pierce?: boolean }) => {
    const a = aim.yaw + yawOff;
    g.combat.shoot({ x: origin.x + Math.sin(a), y: origin.y + 1.1, z: origin.z + Math.cos(a), dx: Math.sin(a), dy: Math.sin(aim.pitch), dz: Math.cos(a), damage: power * mult, friendly: true, element: el, color, life: 1.2, heavy: false, stagger: 20, ...extra });
  };
  const bolt = (x: number, z: number, mult: number) => {
    const y = g.ground(x, z, pl.pos.y + 4);
    const c = new THREE.Vector3(x, y, z);
    g.vfx.pillar(c, color, 1.6, 16, 0.45);
    g.vfx.ring(c, color, 0.5, 4);
    g.vfx.burst(c, color, 26, 9, 0.6, 0.5, -8, 1);
    g.audio.play(el, 0.8);
    blast(g, c, 3.6, power * mult, el, 25, 3);
  };

  if (slot === 2) {
    pl.ult = 0;
    pl.iframes = 1.2;
    g.slowmo(0.9, 0.25);
    g.flash(`${ELEMENTS[el].css}55`);
    g.vfx.pillar(origin, color, 3, 20, 1);
    g.shake(0.8);
    const foes = near(g, origin.x, origin.z, 26);
    const spot = (i: number) => (foes.length ? foes[i % foes.length].pos : { x: origin.x + Math.cos(i * 2.4) * (3 + i), z: origin.z + Math.sin(i * 2.4) * (3 + i) });
    switch (el) {
      case 'fire': for (let i = 0; i < 9; i++) g.later(0.2 + i * 0.17, () => { const s = spot(i); bolt(s.x + (Math.random() - 0.5) * 3, s.z + (Math.random() - 0.5) * 3, 1.3); g.shake(0.3); }); break;
      case 'ice': g.later(0.3, () => { nova(20, 4.2, 80); for (const a of near(g, origin.x, origin.z, 20)) a.st.frozen = a instanceof Boss ? 1.2 : 4; }); break;
      case 'lightning': for (let i = 0; i < 14; i++) g.later(0.15 + i * 0.11, () => { const s = spot(i); bolt(s.x, s.z, 0.85); }); break;
      case 'wind': g.combat.zone({ x: targetPos.x, z: targetPos.z, r: 10, dur: 4.5, interval: 0.35, damage: power * 0.55, friendly: true, element: 'wind', color, pull: 9 }); break;
      case 'shadow': g.later(0.4, () => { nova(16, 5, 60); for (const a of near(g, origin.x, origin.z, 16)) if (!(a instanceof Boss)) a.st.confuse = 6; }); break;
      case 'light': g.later(0.35, () => { nova(18, 4.4, 60); pl.hp = pl.stats.maxHp; g.flash('rgba(255,244,200,0.8)'); }); break;
    }
    return;
  }

  switch (`${el}${slot}`) {
    case 'fire0': nova(7, 2.2); break;
    case 'fire1': for (const o of [-0.22, 0, 0.22]) projectile(o, 1.7, { speed: 17, radius: 1.4, kind: 'wave', pierce: true }); break;
    case 'ice0':
      nova(7.5, 1.5);
      for (const a of near(g, origin.x, origin.z, 7.5)) a.st.frozen = a instanceof Boss ? 1 : 3;
      break;
    case 'ice1': {
      const a = t ?? near(g, targetPos.x, targetPos.z, 4)[0];
      const c = a ? a.pos : targetPos;
      g.vfx.pillar(c, 0xbfefff, a ? a.radius + 0.8 : 2, 4.5, 1.4);
      blast(g, c, 2.5, power * 2, 'ice', 20, 0);
      if (a?.alive) a.st.frozen = a instanceof Boss ? 1.2 : 5;
      break;
    }
    case 'lightning0': {
      let from = new THREE.Vector3(origin.x, origin.y + 1.3, origin.z);
      const done = new Set<Actor>();
      let cur: Actor | undefined = t ?? near(g, origin.x, origin.z, 16).sort((a, b) => a.distTo(origin.x, origin.z) - b.distTo(origin.x, origin.z))[0];
      for (let i = 0; i < 5 && cur; i++) {
        done.add(cur);
        const to = cur.center();
        g.vfx.lightningLine(from, to);
        damageActor(g, cur, { amount: power * 2 * Math.pow(0.85, i), element: 'lightning', from, source: 'skill', stagger: 16 });
        from = to;
        cur = near(g, to.x, to.z, 10).find((a) => !done.has(a));
      }
      if (!done.size) g.vfx.lightningLine(from, new THREE.Vector3(targetPos.x, targetPos.y + 1, targetPos.z));
      break;
    }
    case 'lightning1': pl.dash = { x: dir.x, z: dir.z, speed: 38, t: 0.3, hit: new Set(), dmg: power * 2, element: 'lightning' }; break;
    case 'wind0': for (const o of [-0.16, 0, 0.16]) projectile(o, 0.9, { speed: 32, radius: 0.8, kind: 'wave', pierce: true }); break;
    case 'wind1': g.combat.zone({ x: targetPos.x, z: targetPos.z, r: 5, dur: 5, interval: 0.5, damage: power * 0.35, friendly: true, element: 'wind', color, pull: 7 }); break;
    case 'shadow0':
      pl.dash = { x: dir.x, z: dir.z, speed: 28, t: 0.34, hit: new Set(), dmg: power * 1.6, element: 'shadow' };
      pl.iframes = 0.8;
      break;
    case 'shadow1':
      g.vfx.ring(targetPos, color, 6, 0.5, 0.9);
      g.later(0.9, () => { g.vfx.burst(targetPos, color, 90, 14, 0.7, 0.8, -4, 1); g.vfx.ring(targetPos, color, 0.5, 8); g.shake(0.6); g.audio.play('slam'); blast(g, targetPos, 6.5, power * 3, 'shadow', 40, -5); });
      break;
    case 'light0': projectile(0, 2.5, { speed: 42, radius: 0.7, kind: 'bolt', pierce: true }); break;
    case 'light1':
      bolt(targetPos.x, targetPos.z, 2.4);
      pl.hp = Math.min(pl.stats.maxHp, pl.hp + pl.stats.maxHp * 0.25);
      g.vfx.pillar(origin, color, 1.2, 6, 0.7);
      break;
  }
}
