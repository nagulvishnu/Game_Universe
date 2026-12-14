// Boss encounters: unique rigs, multi-phase attack patterns, telegraphs, summons
import * as THREE from 'three';
import type { Engine } from '../core/engine';
import type { Enemy } from './enemies';
import { buildHumanoid, type Rig } from '../heroes/model';
import type { DmgType } from './enemies';

interface Atk { n: string; w?: number; tele?: number; rec?: number; r?: number; dmg?: number; cnt?: number; type?: string }
export interface BossDef {
  id: string; name: string; title: string; hp: number; phases: number; scale: number; speed: number; radius: number; height: number; mass: number;
  resist: Partial<Record<DmgType, number>>; xp: number; cash: number; shield?: number; stunnable?: boolean; float?: number; range: [number, number]; cd: number; color: number;
  attacks: Atk[][]; intro: string;
}

export const BOSS_DEFS: Record<string, BossDef> = {
  colossus: {
    id: 'colossus', name: 'COLOSSUS MK-I', title: 'Giant Combat Robot', hp: 3600, phases: 3, scale: 4.4, speed: 4.2, radius: 3.4, height: 8, mass: 20, resist: { energy: 0.7, electric: 1.5, lightning: 1.4, physical: 0.85 }, xp: 600, cash: 700, stunnable: true,
    range: [12, 26], cd: 2.2, color: 0xff3030, intro: 'Autonomous siege unit. Overload its systems with electricity.',
    attacks: [
      [{ n: 'slam', w: 3, tele: 1.1, rec: 1.2, r: 11, dmg: 38 }, { n: 'volley', w: 2, tele: 0.9, rec: 1, cnt: 4, dmg: 14 }, { n: 'burst', w: 2, tele: 0.6, rec: 1, cnt: 12, dmg: 6 }],
      [{ n: 'slam', w: 3, tele: 1.0, rec: 1, r: 13, dmg: 44 }, { n: 'volley', w: 2, tele: 0.8, rec: 1, cnt: 6, dmg: 15 }, { n: 'beam', w: 2, tele: 1.5, rec: 1.2, dmg: 34 }, { n: 'summon', w: 1, tele: 1.2, rec: 1, cnt: 2, type: 'robot' }],
      [{ n: 'slam', w: 3, tele: 0.9, rec: 0.8, r: 14, dmg: 48 }, { n: 'volley', w: 2, tele: 0.7, rec: 0.8, cnt: 8, dmg: 16 }, { n: 'beam', w: 2, tele: 1.2, rec: 1, dmg: 38 }, { n: 'strikes', w: 2, tele: 1.5, rec: 1, cnt: 6, r: 5, dmg: 30 }],
    ],
  },
  kross: {
    id: 'kross', name: 'COMMANDER KROSS', title: 'Armored Military Commander', hp: 2800, phases: 3, scale: 1.7, speed: 6.2, radius: 1.0, height: 3.2, mass: 6, resist: { physical: 0.55, energy: 0.8, explosive: 1.1 }, xp: 700, cash: 750,
    range: [10, 24], cd: 1.5, color: 0xffa030, intro: 'Heavily armored. Strike when his guard is down.',
    attacks: [
      [{ n: 'burst', w: 3, tele: 0.5, rec: 0.8, cnt: 16, dmg: 6 }, { n: 'grenades', w: 2, tele: 0.8, rec: 1, cnt: 2 }, { n: 'dash', w: 2, tele: 0.9, rec: 1.1, dmg: 30 }],
      [{ n: 'burst', w: 2, tele: 0.45, rec: 0.7, cnt: 20, dmg: 6 }, { n: 'grenades', w: 2, tele: 0.7, rec: 0.9, cnt: 3 }, { n: 'dash', w: 2, tele: 0.8, rec: 1, dmg: 34 }, { n: 'strikes', w: 2, tele: 1.8, rec: 1, cnt: 5, r: 6, dmg: 34 }, { n: 'summon', w: 1, tele: 1, rec: 1, cnt: 2, type: 'soldier' }],
      [{ n: 'burst', w: 2, tele: 0.4, rec: 0.6, cnt: 24, dmg: 7 }, { n: 'grenades', w: 2, tele: 0.6, rec: 0.8, cnt: 4 }, { n: 'dash', w: 3, tele: 0.7, rec: 0.8, dmg: 38 }, { n: 'strikes', w: 3, tele: 1.5, rec: 0.9, cnt: 8, r: 6, dmg: 36 }],
    ],
  },
  voss: {
    id: 'voss', name: 'DR. VOSS', title: 'Advanced Technology Specialist', hp: 2400, phases: 3, scale: 1.2, speed: 5.5, radius: 0.9, height: 2.6, mass: 3, resist: { electric: 1.8, lightning: 1.5 }, xp: 750, cash: 800, shield: 700, float: 1.6, stunnable: true,
    range: [14, 30], cd: 1.4, color: 0x40e0ff, intro: 'Shield-bearing genius. Electricity shatters his barrier.',
    attacks: [
      [{ n: 'fan', w: 3, tele: 0.6, rec: 0.9, cnt: 5, dmg: 10 }, { n: 'emp', w: 2, tele: 1.2, rec: 1, r: 12, dmg: 22 }, { n: 'blink', w: 2, tele: 0.5, rec: 0.6 }],
      [{ n: 'fan', w: 2, tele: 0.5, rec: 0.8, cnt: 7, dmg: 11 }, { n: 'emp', w: 2, tele: 1.1, rec: 1, r: 14, dmg: 24 }, { n: 'strikes', w: 2, tele: 1.4, rec: 1, cnt: 6, r: 3.5, dmg: 24 }, { n: 'summon', w: 1, tele: 1, rec: 1, cnt: 2, type: 'robot' }],
      [{ n: 'fan', w: 2, tele: 0.45, rec: 0.7, cnt: 9, dmg: 11 }, { n: 'emp', w: 2, tele: 1, rec: 0.9, r: 16, dmg: 26 }, { n: 'pull', w: 2, tele: 1.2, rec: 1, r: 22 }, { n: 'strikes', w: 2, tele: 1.2, rec: 0.9, cnt: 9, r: 3.5, dmg: 24 }],
    ],
  },
  nova: {
    id: 'nova', name: 'NOVA WRAITH', title: 'Superpowered Enemy', hp: 3200, phases: 3, scale: 1.6, speed: 9, radius: 1.0, height: 3.2, mass: 4, resist: { energy: 0.6, lightning: 0.5, electric: 0.6, explosive: 1.2, physical: 1.1 }, xp: 850, cash: 900, float: 1.3,
    range: [8, 22], cd: 1.2, color: 0xc060ff, intro: 'Raw cosmic energy given form. Never stand still.',
    attacks: [
      [{ n: 'fan', w: 3, tele: 0.5, rec: 0.8, cnt: 7, dmg: 12 }, { n: 'dash', w: 2, tele: 0.7, rec: 0.9, dmg: 32 }, { n: 'strikes', w: 2, tele: 1.2, rec: 1, cnt: 5, r: 4, dmg: 28 }],
      [{ n: 'fan', w: 2, tele: 0.45, rec: 0.7, cnt: 9, dmg: 12 }, { n: 'dash', w: 2, tele: 0.6, rec: 0.8, dmg: 34 }, { n: 'pull', w: 2, tele: 1.1, rec: 1, r: 20 }, { n: 'blink', w: 2, tele: 0.4, rec: 0.5 }, { n: 'strikes', w: 2, tele: 1.1, rec: 0.9, cnt: 7, r: 4, dmg: 28 }],
      [{ n: 'fan', w: 3, tele: 0.4, rec: 0.6, cnt: 11, dmg: 13 }, { n: 'dash', w: 3, tele: 0.5, rec: 0.6, dmg: 36 }, { n: 'pull', w: 2, tele: 1, rec: 0.9, r: 22 }, { n: 'blink', w: 2, tele: 0.3, rec: 0.4 }, { n: 'strikes', w: 3, tele: 1, rec: 0.8, cnt: 10, r: 4, dmg: 30 }],
    ],
  },
  overlord: {
    id: 'overlord', name: 'THE OVERLORD', title: 'Final Boss', hp: 6500, phases: 4, scale: 2.8, speed: 6, radius: 1.8, height: 5.4, mass: 12, resist: { physical: 0.75, energy: 0.75, explosive: 0.8, lightning: 0.8 }, xp: 2000, cash: 2500, shield: 900, stunnable: false,
    range: [10, 26], cd: 1.3, color: 0xff2040, intro: 'The mastermind behind it all. Use everything you have.',
    attacks: [
      [{ n: 'slam', w: 3, tele: 1.0, rec: 1.1, r: 14, dmg: 40 }, { n: 'volley', w: 2, tele: 0.8, rec: 1, cnt: 5, dmg: 14 }, { n: 'dash', w: 2, tele: 0.8, rec: 1, dmg: 34 }, { n: 'fan', w: 2, tele: 0.6, rec: 0.8, cnt: 7, dmg: 11 }],
      [{ n: 'slam', w: 2, tele: 0.9, rec: 1, r: 15, dmg: 44 }, { n: 'beam', w: 2, tele: 1.3, rec: 1, dmg: 38 }, { n: 'strikes', w: 3, tele: 1.4, rec: 1, cnt: 7, r: 5, dmg: 32 }, { n: 'summon', w: 1, tele: 1, rec: 1, cnt: 2, type: 'elite' }],
      [{ n: 'slam', w: 2, tele: 0.85, rec: 0.9, r: 16, dmg: 46 }, { n: 'emp', w: 2, tele: 1, rec: 1, r: 16, dmg: 28 }, { n: 'pull', w: 2, tele: 1.1, rec: 1, r: 24 }, { n: 'blink', w: 2, tele: 0.4, rec: 0.5 }, { n: 'beam', w: 2, tele: 1.1, rec: 0.9, dmg: 40 }],
      [{ n: 'slam', w: 3, tele: 0.7, rec: 0.7, r: 17, dmg: 50 }, { n: 'strikes', w: 3, tele: 1.1, rec: 0.8, cnt: 10, r: 5, dmg: 34 }, { n: 'beam', w: 2, tele: 0.9, rec: 0.8, dmg: 44 }, { n: 'volley', w: 2, tele: 0.6, rec: 0.7, cnt: 8, dmg: 16 }, { n: 'dash', w: 2, tele: 0.55, rec: 0.7, dmg: 40 }, { n: 'summon', w: 1, tele: 0.8, rec: 1, cnt: 2, type: 'elite' }],
    ],
  },
};

const T = (c: number) => ({ c });
void T;
export function buildBossRig(bd: BossDef): Rig {
  let rig: Rig;
  switch (bd.id) {
    case 'colossus': {
      rig = buildHumanoid({ scale: 1, cw: 1.7, cd: 1.5, limb: 1.9, legLimb: 1.7, head: 0.8, shoulder: 1.7, skin: 0x7a8494, top: 0x5a6474, bottom: 0x4a5262, boots: 0x3a4250, gloves: 0x6a7484, helmet: 0x6a7484, visor: 0xff2020, belt: 0xc8a030 });
      const b = rig.b; rig.extras.core = b.mk(new THREE.SphereGeometry(0.16, 12, 10), b.glow(0xff3030), rig.torso, 0, 0.4, 0.2, 1, 1, 1, false);
      for (const s of [-1, 1]) { b.mk(new THREE.BoxGeometry(0.2, 0.3, 0.36), b.toon(0x3a4250), rig.torso, s * 0.5, 0.72, -0.05); for (let i = 0; i < 3; i++) b.mk(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 6), b.glow(0xff6030), rig.torso, s * 0.5 + (i - 1) * 0.06, 0.88, -0.05, 1, 1, 1, false); }
      rig.root.scale.setScalar(bd.scale); return rig;
    }
    case 'kross': {
      rig = buildHumanoid({ scale: 1, cw: 1.25, cd: 1.15, limb: 1.25, shoulder: 1.35, skin: 0xd8b090, top: 0x3a4a30, bottom: 0x2e3a28, boots: 0x16160e, gloves: 0x16160e, helmet: 0x2a3a24, visor: 0xff9a30, belt: 0xc8a030, forearm: 0x4a5a3c });
      const b = rig.b; for (const s of [-1, 1]) b.mk(new THREE.BoxGeometry(0.2, 0.06, 0.24), b.toon(0xc8a030), rig.torso, s * 0.34, 0.62, 0);
      const g = new THREE.Group(); b.mk(new THREE.BoxGeometry(0.1, 0.9, 0.14), b.toon(0x1a1a1e), g, 0, -0.45, 0); rig.handR.add(g);
      const cg = new THREE.PlaneGeometry(0.7, 1.0, 1, 1); cg.translate(0, -0.5, 0); const cape = new THREE.Mesh(cg, new THREE.MeshToonMaterial({ color: 0x6a1a1a, side: THREE.DoubleSide })); cape.position.set(0, 0.6, -0.2); cape.rotation.x = 0.1; rig.torso.add(cape); b.all.push(cape.material as THREE.Material);
      rig.root.scale.setScalar(bd.scale); return rig;
    }
    case 'voss': {
      rig = buildHumanoid({ scale: 1, cw: 0.95, skin: 0xe0c0a0, top: 0xe4eaf4, bottom: 0x4a5a78, boots: 0x2a3248, gloves: 0x40c8e0, helmet: 0xd0d8e8, visor: 0x40e0ff, belt: 0x40c8e0, forearm: 0x40c8e0 });
      const b = rig.b;
      const bub = b.mk(new THREE.SphereGeometry(1.1, 18, 14), b.addGlow(0x40c8ff), rig.body, 0, 0.45, 0, 1, 1.25, 1, false); (bub.material as THREE.MeshBasicMaterial).opacity = 0.22; rig.extras.bubble = bub;
      const orbit = new THREE.Group(); rig.body.add(orbit); rig.extras.orbit = orbit;
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; b.mk(new THREE.OctahedronGeometry(0.1), b.glow(0x40e0ff), orbit, Math.cos(a) * 0.9, 0.7, Math.sin(a) * 0.9, 1, 1, 1, false); }
      const baseTick = rig.tick; rig.tick = (t, s, f) => { baseTick(t, s, f); orbit.rotation.y = t * 2; (rig.extras.bubble as THREE.Mesh).visible = true; };
      rig.root.scale.setScalar(bd.scale); return rig;
    }
    case 'nova': {
      rig = buildHumanoid({ scale: 1, cw: 0.95, skin: 0xd8c8ff, top: 0x4a1a8a, bottom: 0x3a1070, boots: 0xc060ff, gloves: 0xc060ff, hair: { color: 0xe080ff, kind: 'long' }, eye: 0xff60ff, belt: 0xc060ff, forearm: 0xc060ff });
      const b = rig.b; rig.extras.aura = b.mk(new THREE.SphereGeometry(1.1, 14, 10), b.addGlow(0xb050ff), rig.body, 0, 0.4, 0, 1, 1.4, 1, false);
      const rg = b.mk(new THREE.TorusGeometry(0.6, 0.03, 6, 24), b.addGlow(0xff80ff), rig.body, 0, 0.5, 0, 1, 1, 1, false); rg.rotation.x = Math.PI / 2;
      const bt = rig.tick; rig.tick = (t, s, f) => { bt(t, s, f); (rig.extras.aura as THREE.Mesh).scale.setScalar(1 + Math.sin(t * 6) * 0.08); rg.rotation.z = t * 3; };
      rig.root.scale.setScalar(bd.scale); return rig;
    }
    default: {
      rig = buildHumanoid({ scale: 1, cw: 1.45, cd: 1.3, limb: 1.5, legLimb: 1.4, shoulder: 1.6, head: 0.9, skin: 0x2a1a20, top: 0x1c1018, bottom: 0x2a1018, boots: 0x120a0e, gloves: 0xc01830, helmet: 0x2a1820, visor: 0xff2030, belt: 0xc01830, forearm: 0xc01830 });
      const b = rig.b;
      for (const s of [-1, 1]) { const h = b.mk(new THREE.ConeGeometry(0.05, 0.4, 6), b.toon(0x120a0e), rig.head, s * 0.1, 0.34, -0.02); h.rotation.z = -s * 0.5; }
      rig.extras.core = b.mk(new THREE.SphereGeometry(0.1, 10, 8), b.glow(0xff2040), rig.torso, 0, 0.4, 0.2, 1, 1, 1, false);
      const aura = b.mk(new THREE.SphereGeometry(1.2, 14, 10), b.addGlow(0xff2040), rig.body, 0, 0.4, 0, 1, 1.4, 1, false); (aura.material as THREE.MeshBasicMaterial).opacity = 0.2; rig.extras.aura = aura;
      const bt = rig.tick; rig.tick = (t, s, f) => { bt(t, s, f); aura.scale.setScalar(1 + Math.sin(t * 5) * 0.06); };
      const cg = new THREE.PlaneGeometry(0.9, 1.3, 1, 1); cg.translate(0, -0.65, 0); const cape = new THREE.Mesh(cg, new THREE.MeshToonMaterial({ color: 0x1a0a14, side: THREE.DoubleSide })); cape.position.set(0, 0.6, -0.25); cape.rotation.x = 0.15; rig.torso.add(cape); b.all.push(cape.material as THREE.Material);
      rig.root.scale.setScalar(bd.scale); return rig;
    }
  }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Vector3();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerpAng = (a: number, b: number, t: number) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * Math.min(1, t); };
const groundHit = (eng: Engine, pos: THREE.Vector3, r: number) => Math.hypot(eng.player.pos.x - pos.x, eng.player.pos.z - pos.z) < r && eng.player.pos.y - pos.y < 3.2;

export function bossUpdate(en: Enemy, dt: number, eng: Engine, dist: number) {
  const bd = en.boss!, bs = en.bs, P = eng.player;
  if (!bs.init) { bs.init = true; bs.phase = 0; bs.st = 'idle'; bs.t = 0; bs.cd = 2; bs.intro = false; bs.stun = 0; bs.strikes = []; }
  const dx = P.pos.x - en.pos.x, dz = P.pos.z - en.pos.z;
  const face = (k = 8) => { en.yaw = lerpAng(en.yaw, Math.atan2(dx, dz), dt * k); };
  if (!bs.intro) {
    if (dist < 85 && eng.missions.bossReady(en)) { bs.intro = true; eng.startBossIntro(en); } else { en.yaw += dt * 0.2; return; }
  }
  if (eng.cineT > 0) return;
  if (bs.stun > 0) { bs.stun -= dt; if (Math.random() < dt * 16) eng.fx.sparks(en.center(), 0x66ddff, 4, 7); en.stagger = 0.1; return; }
  // phase transitions
  const frac = en.hp / en.maxHp; const ph = Math.min(bd.phases - 1, Math.floor((1 - frac) * bd.phases));
  if (ph > bs.phase) {
    bs.phase = ph; bs.st = 'phase'; bs.t = 0; en.lastHitT = eng.time + 2.2;
    eng.fx.shockwave(en.center(), 18, bd.color, 0.9, { sphere: true, alpha: 0.6 }); eng.fx.groundRing(en.pos, 20, bd.color, 1); eng.fx.shake(1); eng.fx.flashScreen(0.5, '#ffffff');
    eng.audio.play('boss', en.pos, 1); eng.ui.showBanner(`PHASE ${ph + 1}`, bd.name, '#ff4a4a');
    if (bd.shield) en.shield = en.maxShield = bd.shield * 0.6;
    eng.combat.area(en.center(), 12, 0, { force: 22, stagger: 1.2, type: 'physical', src: 'env' });
    const pd = P.pos.distanceTo(en.pos); if (pd < 12) eng.hurtPlayer(10, en.pos, { type: 'energy', knock: 16, src: en, unblockable: true });
  }
  if (bs.st === 'phase') { bs.t += dt; if (bs.t > 1.8) { bs.st = 'idle'; bs.cd = 0.6; } return; }
  const spec = bs.atk as Atk | undefined;
  const speedF = 1 + ph * 0.1;
  switch (bs.st) {
    case 'idle': {
      face(6);
      const l = dist || 1; const [rmin, rmax] = bd.range;
      if (dist > rmax) en.wish.set(dx / l, 0, dz / l).multiplyScalar(bd.speed * speedF);
      else if (dist < rmin) en.wish.set(-dx / l, 0, -dz / l).multiplyScalar(bd.speed * 0.8);
      else { if (!bs.sd) bs.sd = 1; if (Math.random() < dt * 0.4) bs.sd *= -1; en.wish.set(-dz / l * bs.sd, 0, dx / l * bs.sd).multiplyScalar(bd.speed * 0.45); }
      bs.cd -= dt;
      if (bs.cd <= 0) {
        const list = bd.attacks[ph]; let tot = 0; for (const a of list) tot += a.w ?? 1;
        let r = Math.random() * tot, pick = list[0]; for (const a of list) { r -= a.w ?? 1; if (r <= 0) { pick = a; break; } }
        bs.atk = pick; bs.st = 'tele'; bs.t = 0; startAtk(en, pick, eng);
      }
      break;
    }
    case 'tele': {
      bs.t += dt; const tele = spec!.tele ?? 1;
      if (spec!.n !== 'dash' && spec!.n !== 'blink') face(spec!.n === 'beam' && bs.t > tele - 0.35 ? 0.5 : 10);
      if (spec!.n === 'beam') { const m = en.center(); _w.copy(P.center()).sub(m).normalize(); if (bs.t < tele - 0.3) bs.dir = _w.clone(); eng.fx.beam(m, m.clone().addScaledVector(bs.dir ?? _w, 60), 0xff3030, 0.12, 0.05); }
      if (spec!.n === 'dash') { _w.copy(bs.dashDir ?? _w.set(dx, 0, dz).normalize()); eng.fx.beam(en.pos.clone().setY(en.pos.y + 0.2), en.pos.clone().addScaledVector(_w, 26).setY(en.pos.y + 0.2), 0xff3030, 0.5, 0.05); }
      if (bs.t >= tele) { execAtk(en, spec!, eng, dist); bs.st = 'rec'; bs.t = 0; }
      break;
    }
    case 'rec': {
      bs.t += dt; face(4);
      if (bs.dashT > 0) { bs.dashT -= dt; en.wish.copy(bs.dashDir).multiplyScalar(26); if (dist < bd.radius + 1.2 && !bs.dashHit) { bs.dashHit = true; eng.hurtPlayer((spec!.dmg ?? 30), en.pos, { type: 'physical', knock: 18, src: en }); } }
      if (bs.t >= (spec!.rec ?? 1)) { bs.st = 'idle'; bs.cd = bd.cd * (1 - ph * 0.12) * rnd(0.8, 1.2); }
      break;
    }
  }
  // strikes scheduled
  for (let i = bs.strikes.length - 1; i >= 0; i--) {
    const s = bs.strikes[i]; s.t -= dt;
    if (s.t <= 0) {
      bs.strikes.splice(i, 1);
      eng.fx.explosion(s.p, s.r * 0.9, bd.color); eng.audio.play('explosion', s.p, 0.8);
      if (groundHit(eng, s.p, s.r)) eng.hurtPlayer(s.dmg, s.p, { type: 'explosive', knock: 14, src: en });
      eng.combat.area(s.p, s.r, 0, { src: 'env', struct: 100 });
    }
  }
  void _v; void _m;
}

function startAtk(en: Enemy, a: Atk, eng: Engine) {
  const bd = en.boss!, bs = en.bs, P = eng.player;
  const tele = a.tele ?? 1;
  switch (a.n) {
    case 'slam': eng.fx.telegraph(en.pos, a.r!, tele, 0xff3030); en.windup = tele; break;
    case 'emp': eng.fx.telegraph(en.pos, a.r!, tele, 0x40c8ff); break;
    case 'pull': eng.fx.telegraph(en.pos, a.r!, tele, 0xb050ff); break;
    case 'strikes': {
      const n = a.cnt!;
      for (let i = 0; i < n; i++) {
        const p = i === 0 ? P.pos.clone().addScaledVector(P.vel, tele * 0.6) : P.pos.clone().add(new THREE.Vector3(rnd(-1, 1), 0, rnd(-1, 1)).multiplyScalar(rnd(3, 16)));
        p.y = eng.city.groundAt(p.x, p.z, P.pos.y + 1); if (!isFinite(p.y)) p.y = P.pos.y;
        if (eng.city.inBox(p.x, p.y + 1, p.z)) { p.x += 6; }
        eng.fx.telegraph(p, a.r!, tele + i * 0.12, bd.color); bs.strikes.push({ p, r: a.r!, dmg: a.dmg!, t: tele + i * 0.12 });
      }
      break;
    }
    case 'dash': bs.dashDir = new THREE.Vector3(P.pos.x - en.pos.x, 0, P.pos.z - en.pos.z).normalize(); bs.dashHit = false; en.yaw = Math.atan2(bs.dashDir.x, bs.dashDir.z); break;
    case 'blink': eng.fx.burst(en.center(), { n: 20, color: bd.color, speed: 8, size: 0.8 }); break;
    case 'grenades': case 'volley': case 'fan': case 'burst': eng.audio.play('robot', en.pos, 0.7); break;
    case 'summon': eng.fx.shockwave(en.pos.clone().setY(en.pos.y + 0.2), 10, bd.color, 0.8); break;
    case 'beam': bs.dir = new THREE.Vector3(); break;
  }
}

function execAtk(en: Enemy, a: Atk, eng: Engine, dist: number) {
  const bd = en.boss!, bs = en.bs, P = eng.player;
  const m = en.center().clone(); m.y = en.pos.y + bd.height * 0.7;
  const dmgS = eng.enemyDmgScale();
  const shoot = (dir: THREE.Vector3, dmg: number, kind: 'laser' | 'bullet', speed: number, homing = false) => {
    eng.projectiles.spawn({
      kind: kind, pos: m.clone(), vel: dir.clone().normalize().multiplyScalar(speed), team: 'enemy', color: bd.color, size: 1.8, life: 4, r: 0.4, trailSize: 0.7,
      onHit: (p, h) => { if (h.kind === 'player') eng.hurtPlayer(dmg * dmgS, p.pos, { type: 'energy', src: en, bullet: true, dir: p.vel.clone().normalize(), proj: p }); else eng.fx.sparks(h.point, bd.color, 6, 8); return true; },
      onUpdate: homing ? (p, dt) => { const tv = _w.copy(P.center()).sub(p.pos).normalize().multiplyScalar(p.vel.length()); p.vel.lerp(tv, Math.min(1, dt * 1.6)); } : undefined,
    });
  };
  switch (a.n) {
    case 'slam': {
      eng.fx.explosion(en.pos.clone().setY(en.pos.y + 0.3), a.r! * 0.5, bd.color); eng.fx.groundRing(en.pos, a.r! * 1.3, 0xffffff, 0.7); eng.fx.shake(1.1); eng.audio.play('smash', en.pos, 1);
      eng.fx.decal(en.pos.clone().setY(en.pos.y + 0.02), new THREE.Vector3(0, 1, 0), a.r! * 1.8, 1);
      if (groundHit(eng, en.pos, a.r!)) eng.hurtPlayer(a.dmg! * dmgS, en.pos, { type: 'physical', knock: 20, src: en });
      eng.combat.area(en.pos.clone().setY(en.pos.y + 1), a.r!, 0, { src: 'env', struct: 300, force: 0 });
      break;
    }
    case 'fan': { const base = _w.copy(P.center()).sub(m).normalize().clone(); const n = a.cnt!; for (let i = 0; i < n; i++) { const ang = (i - (n - 1) / 2) * 0.12; const d = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang); shoot(d, a.dmg!, 'laser', 34); } eng.audio.play('laser', en.pos, 1); break; }
    case 'burst': { const n = a.cnt!; for (let i = 0; i < n; i++) setTimeout(() => { if (en.dead || eng.disposed) return; const d = _w.copy(P.center()).add(new THREE.Vector3(rnd(-1.2, 1.2), rnd(-1, 1), rnd(-1.2, 1.2))).sub(en.center()); shoot(d, a.dmg!, 'bullet', 62); eng.audio.play('enemyshot', en.pos, 0.6); }, i * 70); break; }
    case 'volley': { const n = a.cnt!; for (let i = 0; i < n; i++) setTimeout(() => { if (en.dead || eng.disposed) return; const d = new THREE.Vector3(rnd(-1, 1), 1.2, rnd(-1, 1)); shoot(d, a.dmg!, 'laser', 20, true); eng.audio.play('missile', en.pos, 0.7); }, i * 110); break; }
    case 'grenades': {
      const n = a.cnt!;
      for (let i = 0; i < n; i++) {
        const tgt = P.pos.clone().add(new THREE.Vector3(rnd(-5, 5), 0, rnd(-5, 5))).addScaledVector(P.vel, 0.5);
        const d = tgt.clone().sub(m); const dh = Math.hypot(d.x, d.z); const Tt = Math.max(0.8, dh / 17) + i * 0.15;
        eng.fx.telegraph(tgt, 5.5, Tt + 0.2, 0xff4020);
        const boom = (pos: THREE.Vector3) => { eng.fx.explosion(pos, 5.5, 0xff8030); eng.audio.play('explosion', pos, 1); if (groundHit(eng, pos, 6.5)) eng.hurtPlayer(26 * dmgS, pos, { type: 'explosive', knock: 14, src: en }); eng.combat.area(pos, 6, 0, { src: 'env', struct: 100 }); };
        eng.projectiles.spawn({ kind: 'orb', pos: m.clone(), vel: new THREE.Vector3(d.x / Tt, d.y / Tt + 12 * Tt, d.z / Tt), team: 'enemy', color: 0x55ff55, size: 0.5, life: Tt + 0.5, r: 0.3, grav: 24, skipPlayer: true, onHit: (p) => { boom(p.pos); return true; }, onExpire: (p) => boom(p.pos) });
      }
      break;
    }
    case 'beam': {
      const dir = bs.dir.clone().normalize(); const end = m.clone().addScaledVector(dir, 70);
      const hitR = eng.city.raycast(m, dir, 70, 1.2); const e2 = hitR ? hitR.point : end;
      eng.fx.beam(m, e2, bd.color, 1.4, 0.45); eng.fx.flashLight(m, bd.color, 6, 0.4, 60); eng.audio.play('beam', en.pos, 1); eng.fx.shake(0.6);
      if (hitR) { eng.fx.explosion(e2, 4, bd.color); eng.city.damageArea(e2, 6, 0, { struct: 260 }); }
      const pc = P.center(); _v.copy(e2).sub(m); const l2 = _v.lengthSq(); const t = Math.max(0, Math.min(1, _w.copy(pc).sub(m).dot(_v) / l2)); const cp = m.clone().addScaledVector(_v, t);
      if (cp.distanceTo(pc) < 2.2) eng.hurtPlayer(a.dmg! * dmgS, m, { type: 'energy', knock: 10, src: en });
      break;
    }
    case 'dash': bs.dashT = 0.5; bs.dashHit = false; en.vy = 0; eng.audio.play('whoosh', en.pos, 1); eng.fx.dust(en.pos, 8, 3); break;
    case 'emp': {
      eng.fx.shockwave(en.pos.clone().setY(en.pos.y + 0.5), a.r!, 0x40c8ff, 0.7, { sphere: true, alpha: 0.5 }); eng.fx.groundRing(en.pos, a.r!, 0x40c8ff, 0.7); eng.audio.play('electric', en.pos, 1); eng.fx.shake(0.5);
      if (dist < a.r!) { eng.hurtPlayer(a.dmg! * dmgS, en.pos, { type: 'energy', knock: 8, src: en, unblockable: true }); eng.drainEnergy(30); }
      break;
    }
    case 'pull': {
      eng.fx.shockwave(en.pos.clone().setY(en.pos.y + 0.5), a.r!, 0xb050ff, 0.8, { sphere: true, alpha: 0.4 }); eng.audio.play('scan', en.pos, 1);
      if (dist < a.r!) { const d = _v.copy(en.pos).sub(P.pos).setY(0.2).normalize(); P.vel.addScaledVector(d, 34); P.onGround = false; eng.hurtPlayer(10 * dmgS, en.pos, { type: 'energy', src: en }); }
      break;
    }
    case 'blink': {
      const ang = Math.atan2(P.pos.x - en.pos.x, P.pos.z - en.pos.z) + Math.PI + rnd(-0.6, 0.6); const d = rnd(8, 12);
      const np = new THREE.Vector3(P.pos.x + Math.sin(ang) * d, en.pos.y, P.pos.z + Math.cos(ang) * d);
      if (!eng.city.inBox(np.x, np.y + 1, np.z)) { eng.fx.burst(en.center(), { n: 20, color: bd.color, speed: 8, size: 0.8 }); en.pos.copy(np); eng.fx.burst(en.center(), { n: 24, color: bd.color, speed: 9, size: 0.8 }); eng.fx.shockwave(en.center(), 6, bd.color, 0.4); eng.audio.play('electric', en.pos, 0.8); }
      break;
    }
    case 'summon': {
      eng.audio.play('boss', en.pos, 0.7);
      let alive = eng.enemies.list.filter((x) => !x.dead && !x.boss && x.mission === en.mission).length;
      for (let i = 0; i < a.cnt! && alive < 6; i++, alive++) {
        const ang = rnd(0, 6.28); const p = new THREE.Vector3(en.pos.x + Math.cos(ang) * 14, en.pos.y, en.pos.z + Math.sin(ang) * 14);
        if (eng.city.inBox(p.x, p.y + 1, p.z)) continue;
        eng.fx.burst(p.clone().setY(p.y + 1), { n: 20, color: bd.color, speed: 7, size: 0.8 });
        eng.enemies.spawn(a.type as any, p, { mission: en.mission ?? 'boss', aggro: true, floorY: p.y });
      }
      break;
    }
    case 'strikes': eng.audio.play('missile', en.pos, 1); break;
  }
}
