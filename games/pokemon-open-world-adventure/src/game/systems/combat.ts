import { attackCue, impactCue } from './battlePresentation';
import * as THREE from 'three';
import { rt, Ent, removeEnt, addEnt, type Proj } from '../rt';
import { MOVES, type Move } from '../data/moves';
import { typeMult, TYPE_COLORS, STATUS_COLORS, effLabel, FACTION_DAMAGE_SCALE, type PType, type Status } from '../data/types';
import { ALL_SPECIES, bst, MEGA_FORMS } from '../data/species';
import { ITEMS } from '../data/items';
import { fx } from './fx';
import { useGame, makeWildMon } from '../store';
import { pl, hooks, pop } from './state';
import { heightAt, WATER_Y } from '../world/terrain';
import { sfx, type Sfx } from './audio';
import { instantiate } from '../models';
import { starGeo } from '../models/builder';
import { addZCharge, transformMoveFor } from './transform';

// ------------------------------------------------------------------ timers
export const clock = { t: 0 };
const timers: { t: number; fn: () => void }[] = [];
export const later = (d: number, fn: () => void) => { timers.push({ t: clock.t + d, fn }); };
export function clearTimers() { timers.length = 0; }
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V();

export const side = (e: Ent) => (e.team === 'player' || e.team === 'sanct' ? 0 : e.team === 'order' || e.team === 'wild' ? 1 : 2);
export const hostile = (a: Ent, b: Ent) => side(a) !== 2 && side(b) !== 2 && side(a) !== side(b);
export const typeCol = (t: PType) => TYPE_COLORS[t];
const SFX_FOR: Partial<Record<PType, Sfx>> = { fire: 'fire', water: 'water', grass: 'leaf', electric: 'zap', ice: 'ice', flying: 'wing' };

export function modOf(a: Ent) {
  const r = { power: 1, cd: 1, count: 1, lunge: 1, area: 1 };
  if (a === rt.player && rt.mega.active) {
    switch (a.sp) {
      case 'charizard-mega-x': r.power = 1.1; break;
      case 'charizard-mega-y': r.count = 1.5; r.area = 1.3; break;
      case 'blaziken-mega': r.cd = 0.7; r.lunge = 1.4; break;
      case 'sceptile-mega': r.count = 1.5; r.cd = 0.85; break;
      case 'greninja-bond': r.cd = 0.7; r.power = 1.1; break;
    }
  }
  if (a === rt.player && rt.max.active) { r.power *= 1.35; r.area *= 1.5; r.count *= 1.35; }
  return r;
}
export function colorOf(a: Ent, mv: Move): string {
  if (a === rt.player && rt.mega.active) {
    if (a.sp === 'charizard-mega-x' && mv.type === 'fire') return '#4aa8ff';
    if (a.sp === 'charizard-mega-y' && mv.type === 'fire') return '#ffd030';
    if (a.sp === 'blaziken-mega' && mv.type === 'fire') return '#ff3a10';
    if (a.sp === 'greninja-bond') return mv.type === 'water' ? '#bfe8ff' : '#6a8aff';
    if (a.sp === 'sceptile-mega' && mv.type === 'grass') return '#d8f050';
  }
  return TYPE_COLORS[mv.type];
}

// ------------------------------------------------------------------ damage
export function damageOf(att: Ent, def: Ent, mv: Move, mult = 1) {
  const L = att.level, A = att.atk * att.atkMul, D = Math.max(1, def.def);
  let eff = typeMult(mv.type, def.types);
  const dab = ALL_SPECIES[def.sp]?.ability;
  if (dab === 'lightningrod' && mv.type === 'electric') eff = 0;
  if (dab === 'levitate' && mv.type === 'ground') eff = 0;
  let base = mv.fixed ? 40 + L : (((2 * L) / 5 + 2) * mv.power * A / D) / 50 + 2;
  if (mv.id === 'leafblade' || mv.id === 'dragonclaw' || mv.id === 'nightslash' || mv.id === 'wclaw') base *= 1.08;
  if (mv.kind === 'dash' && mv.ult) base *= 1.05;
  if (mv.kind === 'aoe' && !mv.ult) base *= 1.04;
  let m = eff;
  if (dab === 'pressure') m *= 0.8;
  if (att.types.includes(mv.type)) m *= 1.3;
  else if (att.sp === 'sceptile-mega' && mv.type === 'grass') m *= 1.3;
  const ab = ALL_SPECIES[att.sp]?.ability;
  const low = att.hp < att.maxHp / 3;
  if (ab === 'blaze' && low && mv.type === 'fire') m *= 1.4;
  if (ab === 'overgrow' && low && mv.type === 'grass') m *= 1.4;
  if (ab === 'torrent' && low && mv.type === 'water') m *= 1.4;
  if (ab === 'toughclaws' && mv.contact) m *= 1.3;
  if (ab === 'drought' && mv.type === 'fire') m *= 1.3;
  if (ab === 'battlebond') m *= 1.25;
  if (ab === 'guts' && att.status) m *= 1.5;
  const W = rt.weather.kind, sun = rt.mega.active && rt.mega.form === 'charizard-mega-y';
  if ((W === 'rain' || W === 'storm') && !sun) { if (mv.type === 'fire') m *= 0.7; if (mv.type === 'water') m *= 1.3; }
  if (sun) { if (mv.type === 'fire') m *= 1.3; if (mv.type === 'water') m *= 0.7; }
  if (W === 'storm' && mv.type === 'electric') m *= 1.3;
  const crit = Math.random() < (mv.crit ?? 0.06);
  const scale = att.team === 'player' || att.team === 'sanct' ? FACTION_DAMAGE_SCALE.ally : FACTION_DAMAGE_SCALE.enemy;
  const dmg = eff === 0 ? 0 : Math.max(1, Math.floor(base * m * (crit ? 1.6 : 1) * (0.9 + Math.random() * 0.2) * scale * mult));
  if (att === rt.player && dmg > 0) addZCharge(dmg * 0.09);
  return { dmg, eff, crit };
}

const IMMUNE: Record<Status, PType[]> = { burn: ['fire'], poison: ['poison', 'steel'], paralyze: ['electric'], freeze: ['ice'] };
export function applyStatus(e: Ent, s: Status) {
  if (e.status || !e.alive || e.kind === 'boss') return;
  if (e.types.some((t) => IMMUNE[s].includes(t))) return;
  if (ALL_SPECIES[e.sp]?.ability === 'pressure') return;
  e.status = s; e.statusT = s === 'freeze' ? 1.6 : 5;
  if (s === 'freeze') e.stun = Math.max(e.stun, 1.6);
  pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, s.toUpperCase(), STATUS_COLORS[s]);
}

export function hurt(t: Ent, dmg: number, att: Ent | null, mv: Move | null, dir?: THREE.Vector3, opts: { quiet?: boolean; eff?: number; crit?: boolean } = {}): boolean {
  if (!t.alive || t.inv > 0 || t.ball) return false;
  if (t.kind === 'player' && (pl.dodgeT > 0 || pl.iframes > 0)) return false;
  if (t.evade > 0 && Math.random() < 0.55) { pop(t.pos.x, t.pos.y + t.height + 0.4, t.pos.z, 'MISS', '#bfe8ff'); return false; }
  if (t.boss && (t.boss.shield || t.boss.charged) && !t.boss.mech.startsWith('armor')) { pop(t.pos.x, t.pos.y + t.height + 0.5, t.pos.z, t.boss.charged ? 'CHARGED!' : 'SHIELDED!', '#9fd0ff'); fx.burst(_a.set(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z), '#9fd0ff', 5, 4, 0.2, 0.3); return false; }
  if (t.sp === 'hunter' && att && dir) {
    const fwd = _b.set(Math.sin(t.yaw), 0, Math.cos(t.yaw));
    if (fwd.dot(_c.copy(dir).setY(0).normalize().negate()) > 0.35) { dmg = Math.ceil(dmg * 0.3); pop(t.pos.x, t.pos.y + t.height, t.pos.z, 'BLOCK', '#cfcfdf'); sfx('hit', 1.6); }
  }
  if (t.boss && t.boss.mech === 'armor' && t.boss.shieldHp > 0) {
    const mult = mv && mv.type === 'fire' ? 3 : 1;
    t.boss.shieldHp -= dmg * mult; fx.burst(_a.set(t.pos.x, t.pos.y + t.height * 0.5, t.pos.z), '#aef0ff', 8, 5, 0.25, 0.4);
    pop(t.pos.x, t.pos.y + t.height + 0.5, t.pos.z, mult > 1 ? `MELT ${Math.round(dmg * mult)}` : `ICE ${dmg}`, '#aef0ff');
    if (t.boss.shieldHp <= 0) { pop(t.pos.x, t.pos.y + t.height + 1, t.pos.z, 'ARMOR BROKEN!', '#ffffff', true); fx.ring(t.pos.x, t.pos.y + 1, t.pos.z, '#aef0ff', 9, 0.8); sfx('ice'); }
    return true;
  }
  t.hp -= dmg; t.flash = 0.14; t.lastHit = clock.t; t.dmgTaken += dmg;
  const col = opts.eff === 0 ? '#aaaaaa' : opts.eff && opts.eff >= 2 ? '#ffe04a' : opts.eff && opts.eff < 1 ? '#8ab0c8' : '#ffffff';
  if (opts.quiet) { t.dmgAcc += dmg; t.dmgAccCol = col; if (t.dmgAccT <= 0) t.dmgAccT = 0.3; }
  else pop(t.pos.x + (Math.random() - 0.5) * 0.6, t.pos.y + t.height + 0.3, t.pos.z, opts.crit ? `${dmg}!` : `${dmg}`, col, !!opts.crit || (opts.eff ?? 1) >= 2);
  if (!opts.quiet && opts.eff && opts.eff !== 1 && att === rt.player) { const l = effLabel(opts.eff); if (l) pop(t.pos.x, t.pos.y + t.height + 0.9, t.pos.z, l, col); }
  fx.burst(_a.set(t.pos.x, t.pos.y + t.height * 0.55, t.pos.z), mv ? colorOf(att ?? t, mv) : '#ffffff', opts.quiet ? 3 : 8, 4.5, 0.22, 0.35);
  if (mv && !opts.quiet) impactCue(t, mv, colorOf(att ?? t, mv));
  if (!opts.quiet) sfx(opts.crit ? 'crit' : 'hit', 1, t.pos);
  // knockback & reaction
  if (dir && !t.boss) {
    const kb = Math.min(14, 4 + (dmg / t.maxHp) * 22) * (opts.quiet ? 0.25 : 1) / Math.max(0.7, t.scale * 0.8);
    t.knock.x += dir.x * kb; t.knock.z += dir.z * kb; if (!t.flying && !opts.quiet) t.vel.y = Math.max(t.vel.y, 3);
    if (!opts.quiet && t.kind !== 'player') { t.animName = 'hurt'; t.animT = 0.35; t.stun = Math.max(t.stun, 0.25); }
  }
  if (mv?.status && att && Math.random() < mv.status.p) applyStatus(t, mv.status.s);
  if (mv?.contact && att && ALL_SPECIES[t.sp]?.ability === 'static' && Math.random() < 0.3) applyStatus(att, 'paralyze');
  if (mv?.heal && att && att.alive) { att.hp = Math.min(att.maxHp, att.hp + dmg * mv.heal); }
  if (att === rt.player || (att && att.team === 'player')) {
    if (att === rt.player) { pl.lastCombat = clock.t; addMega(2 + dmg * 0.06); rt.hitStop = Math.max(rt.hitStop, opts.crit ? 0.07 : 0.03); if (opts.crit) rt.cam.shake = Math.max(rt.cam.shake, 0.25); }
    if (t.team === 'wild' || t.team === 'order') { t.ai.aggro = t.ai.temper !== 'timid' || t.ai.aggro; t.ai.target = att; t.ai.panic = t.ai.temper === 'timid' ? 5 : 0; t.trust = Math.max(0, t.trust - 30); }
  }
  if (t.kind === 'player') {
    pl.hurtT = 0.3; pl.lastCombat = clock.t; t.inv = 0.4; rt.cam.shake = Math.max(rt.cam.shake, 0.3); sfx('hurt'); addMega(1 + dmg * 0.1);
    if (rt.mega.active) { /* keep */ }
    useGame.getState().bump();
  }
  if (t.hp <= 0) kill(t, att);
  return true;
}

export function addMega(n: number) {
  if (rt.mega.active) return;
  const s = useGame.getState();
  const prev = s.megaEnergy;
  const nv = Math.min(100, prev + n);
  if (nv !== prev) { useGame.setState({ megaEnergy: nv }); if (prev < 100 && nv >= 100) { const p = rt.player; const f = p ? MEGA_FORMS[ALL_SPECIES[p.sp].baseOf ?? p.sp] : null; if (f && (s.inv[f.stone] || (f.yStone && s.inv[f.yStone]))) s.notify('Mega Energy full! Press G to transform!', 'evo'); else s.notify('Mega Energy full (need a Mega Stone — seek the guardians)', 'info'); } }
}

function xpFor(e: Ent) {
  const base = e.xpValue || bst(e.sp) / 6;
  return Math.floor(base * e.level / 5 * 2.4 * (e.boss ? 5 : 1));
}
export function kill(e: Ent, by: Ent | null) {
  if (!e.alive) return;
  e.alive = false; e.deadT = 0; e.hp = 0;
  const gs = useGame.getState();
  if (e.kind === 'player') { hooks.onPlayerDown(); return; }
  const c = e.pos.clone().setY(e.pos.y + e.height * 0.5);
  fx.burst(c, '#ffffff', 22, 7, 0.3, 0.7); fx.ring(e.pos.x, e.pos.y + 0.2, e.pos.z, '#ffffff', 3 + e.scale, 0.5);
  sfx(e.isHuman ? 'hit' : 'cry', e.isHuman ? 0.7 : 1.2 / Math.max(0.6, e.scale), e.pos);
  if (e.team === 'wild' || e.team === 'order') {
    if (by === rt.player || by?.team === 'player' || by?.team === 'sanct') {
      const xp = xpFor(e);
      if (xp > 0 && e.kind !== 'root' && e.kind !== 'decoy') {
        gs.giveXp(gs.activeUid, xp);
        for (const u of useGame.getState().teamSlots.filter(Boolean) as string[]) if (u !== gs.activeUid) gs.giveXp(u, Math.floor(xp * 0.45));
        pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, `+${xp} XP`, '#7aff9a');
      }
      useGame.setState({ stats: { ...gs.stats, kills: gs.stats.kills + 1 } });
      addMega(6);
      if (e.team === 'order') { const c2 = 10 + e.level * 2 + (e.boss ? 150 : 0); useGame.setState({ coins: useGame.getState().coins + c2 }); pop(e.pos.x, e.pos.y + e.height + 1.6, e.pos.z, `+${c2} coins`, '#ffd84a'); }
      else if (!e.boss && Math.random() < 0.25) { gs.addItem('berry', 1); }
    }
  }
  hooks.onKill(e, by);
}

// ------------------------------------------------------------------ targeting
export function foes(att: Ent, range: number, out: Ent[] = []): Ent[] {
  out.length = 0;
  const rr = range;
  for (const e of rt.ents) {
    if (!e.alive || e === att || !hostile(att, e) || e.inCage || (e.kind === 'decoy' && att.team === 'player') || e.ball) continue;
    if (e.kind === 'hurt') continue;
    const dx = e.pos.x - att.pos.x, dz = e.pos.z - att.pos.z;
    const lim = rr + e.radius;
    if (dx * dx + dz * dz > lim * lim) continue;
    if (Math.abs(e.pos.y - att.pos.y) < rr + e.height) out.push(e);
  }
  return out;
}
export function validTarget(t: Ent | null, p: Ent, range = 55) {
  return !!t && t.alive && !t.inCage && !t.ball && hostile(p, t) && Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z) < range && t.kind !== 'hurt';
}
export function autoTarget(p: Ent, range: number, prefer?: THREE.Vector3): Ent | null {
  let best: Ent | null = null, bs = 1e9;
  const fwd = prefer ?? _a.set(-Math.sin(rt.cam.yaw), 0, -Math.cos(rt.cam.yaw));
  for (const e of foes(p, range)) {
    _b.set(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z); const d = _b.length(); _b.normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, fwd.x * _b.x + fwd.z * _b.z)));
    const hostileBias = e.team === 'order' || e.ai.aggro || e.kind === 'boss' ? -5 : 0;
    const sc = d + ang * 9 + hostileBias + (e.kind === 'root' ? 4 : 0);
    if (ang < 1.25 || d < 7) { if (sc < bs) { bs = sc; best = e; } }
  }
  return best;
}
export function cycleTarget() {
  const p = rt.player; if (!p) return;
  const list = foes(p, 50).filter((e) => e.kind !== 'decoy').sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
  if (!list.length) { rt.target = null; return; }
  const i = list.indexOf(rt.target as Ent);
  rt.target = list[(i + 1) % list.length]; sfx('ui');
}
export function aimFor(att: Ent, target: Ent | null, out: THREE.Vector3): THREE.Vector3 {
  if (target) { out.set(target.pos.x - att.pos.x, target.pos.y + target.height * 0.5 - (att.pos.y + att.height * 0.6), target.pos.z - att.pos.z); return out.normalize(); }
  if (att === rt.player) {
    const flat = !(pl.mode === 'fly' || pl.mode === 'swim');
    const cp = Math.cos(rt.cam.pitch);
    out.set(-Math.sin(rt.cam.yaw) * cp, flat ? 0 : -Math.sin(rt.cam.pitch) * 0.7, -Math.cos(rt.cam.yaw) * cp);
    if (flat) out.set(-Math.sin(rt.cam.yaw), 0, -Math.cos(rt.cam.yaw));
    return out.normalize();
  }
  return out.set(Math.sin(att.yaw), 0, Math.cos(att.yaw));
}

// ------------------------------------------------------------------ projectiles
const projMats = new Map<string, THREE.MeshBasicMaterial>();
const pmat = (c: string) => { let m = projMats.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); projMats.set(c, m); } return m; };
const sphG = new THREE.SphereGeometry(1, 10, 8), shurG = starGeo(1, 0.15, 4);

export function spawnProj(att: Ent, mv: Move, pos: THREE.Vector3, dir: THREE.Vector3, mult = 1, homing: Ent | null = null, o: Partial<Proj> = {}): Proj {
  const color = colorOf(att, mv);
  const size = mv.size ?? 0.4;
  const g = new THREE.Group();
  if (mv.id === 'watershuriken') { const m = new THREE.Mesh(shurG, pmat(color)); m.scale.setScalar(size * 1.2); g.add(m); const m2 = new THREE.Mesh(shurG, pmat('#ffffff')); m2.scale.setScalar(size * 0.7); g.add(m2); g.name = 'spin'; }
  else { const m = new THREE.Mesh(sphG, pmat(color)); m.scale.setScalar(size); g.add(m); const m2 = new THREE.Mesh(sphG, pmat('#ffffff')); m2.scale.setScalar(size * 0.5); g.add(m2); }
  g.position.copy(pos); rt.group.add(g);
  const sp = o.ball ? 26 : o.berry ? 20 : (mv.speed ?? 24);
  const p: Proj = {
    pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(sp), owner: att, team: att.team, move: mv, mult, life: (mv.range ?? 30) / sp + 0.2, mesh: g, color, homing,
    radius: Math.max(0.5, size * 0.8), aoe: 0, type: mv.type, pierce: false, hit: new Set(), age: 0, ...o,
  };
  rt.projs.push(p);
  return p;
}
function endProj(p: Proj) { if (p.mesh) rt.group.remove(p.mesh); p.mesh = null; p.life = -1; }

function explode(p: Proj, at: THREE.Vector3) {
  const mv = p.move, r = p.aoe;
  fx.burst(at, p.color, 30, 9, 0.4, 0.8); fx.flash(at.x, at.y, at.z, p.color, r * 0.9, 0.5); fx.ring(at.x, at.y - 0.3, at.z, p.color, r * 1.2, 0.6); sfx('boom');
  rt.cam.shake = Math.max(rt.cam.shake, 0.5);
  for (const e of foes(p.owner, r + 2)) {
    if (p.hit.has(e.id)) continue;
    const d = _a.set(e.pos.x - at.x, 0, e.pos.z - at.z); const len = d.length() || 1; d.divideScalar(len);
    const { dmg, eff, crit } = damageOf(p.owner, e, mv, p.mult * (1 - Math.min(0.5, len / (r + 2) * 0.5)));
    hurt(e, dmg, p.owner, mv, d, { eff, crit });
  }
  if (mv.ult && p.owner === rt.player) { rt.slowT = 0.9; rt.cam.shake = 1; useGame.setState({ flashWhite: 0.6 }); }
}

export function updateProjectiles(dt: number) {
  const player = rt.player;
  for (let i = rt.projs.length - 1; i >= 0; i--) {
    const p = rt.projs[i];
    if (p.life <= 0 || !p.mesh) { rt.projs.splice(i, 1); continue; }
    p.age += dt; p.life -= dt;
    if (p.homing && p.homing.alive) {
      const tg = _a.set(p.homing.pos.x, p.homing.pos.y + p.homing.height * 0.5, p.homing.pos.z).sub(p.pos).normalize();
      const sp = p.vel.length();
      p.vel.normalize().lerp(tg, Math.min(1, dt * (p.ball ? 8 : 4))).normalize().multiplyScalar(sp);
    }
    const steps = Math.max(1, Math.ceil(p.vel.length() * dt / 0.9));
    let dead = false;
    for (let s = 0; s < steps && !dead; s++) {
      p.pos.addScaledVector(p.vel, dt / steps);
      const th = heightAt(p.pos.x, p.pos.z);
      if (p.pos.y < Math.max(th, WATER_Y) - 0.05) {
        if (p.pos.y < WATER_Y && th < WATER_Y - 0.1 && !p.ball && p.type === 'fire') { fx.burst(p.pos, '#ffffff', 6, 3, 0.3, 0.5, -1, 2); }
        if (p.aoe > 0) explode(p, p.pos.clone());
        else fx.burst(p.pos, p.color, 5, 3, 0.2, 0.3);
        if (!p.pierce) { endProj(p); dead = true; }
        break;
      }
      // hits
      for (const e of rt.ents) {
        if (!e.alive || e === p.owner || p.hit.has(e.id) || e.ball) continue;
        if (p.berry || p.ball) { if (e.team !== 'wild' && e.kind !== 'hurt' || e.kind === 'boss') continue; }
        else if (!hostile(p.owner, e) || (e.kind === 'hurt')) continue;
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        if (dx * dx + dz * dz > (e.radius + p.radius) ** 2) continue;
        if (p.pos.y < e.pos.y - 0.5 || p.pos.y > e.pos.y + e.height + 0.8) continue;
        if (p.ball) { beginCapture(e, p.ball); endProj(p); dead = true; break; }
        if (p.berry) { onBerry(e); endProj(p); dead = true; break; }
        p.hit.add(e.id);
        const dir = _b.copy(p.vel).setY(0).normalize();
        if (p.aoe > 0) { explode(p, p.pos.clone()); endProj(p); dead = true; break; }
        const quiet = p.move.kind === 'stream';
        const { dmg, eff, crit } = p.dmgOverride !== undefined ? { dmg: p.dmgOverride, eff: 1, crit: false } : damageOf(p.owner, e, p.move, p.mult);
        hurt(e, dmg, p.owner, p.move, dir, { quiet, eff, crit });
        fx.burst(p.pos, p.color, quiet ? 2 : 8, 4, 0.25, 0.3);
        if (!p.pierce) { endProj(p); dead = true; }
        break;
      }
    }
    if (dead) continue;
    if (p.life <= 0) { if (p.aoe > 0) explode(p, p.pos.clone()); else if (p.ball) { dropBall(p); } endProj(p); continue; }
    p.mesh.position.copy(p.pos);
    if (p.mesh.name === 'spin') p.mesh.rotation.z += dt * 18;
    if (p.move.kind !== 'stream' || Math.random() < 0.5) fx.emit(p.pos.x, p.pos.y, p.pos.z, (Math.random() - 0.5), (Math.random() - 0.5) + 0.5, (Math.random() - 0.5), p.color, 0.3 + p.radius * 0.5, 0.35, 0, 0.9);
  }
  void player;
}
function dropBall(p: Proj) { useGame.getState().notify('The ball missed.', 'info'); fx.burst(p.pos, '#ffffff', 5, 2, 0.2, 0.3); }

// ------------------------------------------------------------------ move execution
export function foesInCone(att: Ent, dir: THREE.Vector3, range: number, cos = 0.35) {
  const out: Ent[] = [];
  for (const e of foes(att, range + 2)) {
    const dx = e.pos.x - att.pos.x, dz = e.pos.z - att.pos.z, d = Math.hypot(dx, dz);
    if (d - e.radius > range) continue;
    if (d < 1.2 || (dx * dir.x + dz * dir.z) / (d * Math.hypot(dir.x, dir.z) || 1) > cos) out.push(e);
  }
  return out;
}
export function strike(att: Ent, e: Ent, mv: Move, mult: number, quiet = false) {
  const d = _c.set(e.pos.x - att.pos.x, 0, e.pos.z - att.pos.z).normalize().clone();
  const { dmg, eff, crit } = damageOf(att, e, mv, mult);
  return hurt(e, dmg, att, mv, d, { eff, crit, quiet });
}
const handPos = (att: Ent, dir: THREE.Vector3, out = new THREE.Vector3()) => out.set(att.pos.x + dir.x * (att.radius + 0.6), att.pos.y + att.height * 0.62 + dir.y * 0.6, att.pos.z + dir.z * (att.radius + 0.6));

export function execMove(att: Ent, mv: Move, target: Ent | null, o: { mult?: number; dirOverride?: THREE.Vector3 } = {}) {
  const mod = modOf(att);
  const mult = (o.mult ?? 1) * mod.power;
  const dir = o.dirOverride ?? aimFor(att, target, V());
  const flat = V().set(dir.x, 0, dir.z).normalize();
  if (flat.lengthSq() > 0) att.yaw = Math.atan2(flat.x, flat.z);
  const col = colorOf(att, mv);
  const sf = SFX_FOR[mv.type];
  attackCue(att, mv, col);
  const cast = mv.kind !== 'melee' && mv.kind !== 'dash';
  att.animName = cast ? 'cast' : 'attack'; att.animT = cast ? 0.5 : 0.4;
  switch (mv.kind) {
    case 'melee': {
      const lunge = (att.kind === 'player' ? 9 : 5) * mod.lunge;
      if (!att.flying) { att.knock.x += flat.x * lunge; att.knock.z += flat.z * lunge; }
      sfx('swing', 1, att.pos); fx.arc(att.pos.x + flat.x * 1.2, att.pos.y + att.height * 0.55, att.pos.z + flat.z * 1.2, att.yaw, col, 2.4 * Math.max(1, att.scale * 0.6), 0.28, (Math.random() - 0.5) * 0.8);
      later(0.1, () => {
        if (!att.alive) return;
        let any = false;
        for (const e of foesInCone(att, flat, mv.range * Math.max(1, att.scale * 0.5) + att.radius, 0.2)) { strike(att, e, mv, mult); any = true; }
        if (any && sf) sfx(sf, 1, att.pos);
        if (any) { fx.burst(_a.set(att.pos.x + flat.x * 2, att.pos.y + att.height * 0.5, att.pos.z + flat.z * 2), col, 10, 5, 0.3, 0.4); }
        if (rt.mega.active && att === rt.player && att.sp === 'blaziken-mega') { fx.arc(att.pos.x + flat.x, att.pos.y + 1.2, att.pos.z + flat.z, att.yaw + 0.4, '#ff8a3a', 3, 0.3); }
      });
      break;
    }
    case 'projectile': {
      if (sf) sfx(sf, 1, att.pos);
      const pos = handPos(att, dir);
      let lead = dir;
      if (target && att.team !== 'player') {
        const speed = mv.speed ?? 24;
        const flight = Math.min(0.6, Math.hypot(target.pos.x - pos.x, target.pos.z - pos.z) / speed);
        lead = V().set(
          target.pos.x + target.vel.x * flight - pos.x,
          target.pos.y + target.height * 0.5 + target.vel.y * flight - pos.y,
          target.pos.z + target.vel.z * flight - pos.z,
        ).normalize();
      }
      const projMult = mult * (mv.fixed ? 1.15 : 1);
      if (att.sp === 'greninja-bond' && att === rt.player && rt.mega.active && !mv.ult) {
        for (const a of [-0.22, 0, 0.22]) spawnProj(att, mv, pos, V().copy(lead).applyAxisAngle(V().set(0, 1, 0), a), projMult * 0.75, mv.homing ? target : null);
      } else if (!mv.ult && !mv.fixed && (mv.id === 'shadowball' || mv.id === 'thunderbolt')) {
        for (const a of [-0.08, 0.08]) spawnProj(att, mv, pos, V().copy(lead).applyAxisAngle(V().set(0, 1, 0), a), projMult * 0.62, mv.homing ? target : null);
      } else {
        const p = spawnProj(att, mv, pos, lead, projMult, mv.homing || mv.ult ? target : null);
        if (mv.ult) { p.aoe = 8.5; p.life = 4.2; rt.cam.shake = Math.max(rt.cam.shake, 0.35); }
        if (mv.fixed) p.radius = Math.max(p.radius, 0.9);
      }
      fx.burst(pos, col, mv.ult ? 14 : 7, mv.ult ? 6 : 3.5, 0.28, 0.35);
      fx.ring(pos.x, pos.y, pos.z, col, mv.ult ? 2.8 : 1.4, 0.25);
      break;
    }
    case 'stream': {
      const n = Math.round((mv.count ?? 12) * mod.count);
      if (sf) sfx(sf, 1, att.pos);
      for (let i = 0; i < n; i++) later(i * 0.045, () => {
        if (!att.alive || att.stun > 0) return;
        const d2 = att === rt.player ? aimFor(att, rt.target && rt.target.alive ? rt.target : null, V()) : aimFor(att, target, V());
        const sp = handPos(att, d2);
        const spread = 0.12 * mod.area;
        const v = V().copy(d2).add(V().set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
        const p = spawnProj(att, mv, sp, v, mult * 1.4 / n * (n > 0 ? 1 : 1), null, { pierce: true });
        p.vel.setLength(22 + Math.random() * 6); p.life = mv.range / 24; p.radius = 0.9 * mod.area;
        (p.mesh as THREE.Object3D).scale.setScalar(1.6 + Math.random());
        fx.cone(sp, d2, col, 2, 9, 0.4, 0.5, 0.5);
        if (i % 4 === 0) att.vel.addScaledVector(d2, -0.2);
        if (i === 0) att.yaw = Math.atan2(d2.x, d2.z);
      });
      att.animT = n * 0.045 + 0.3; att.animName = 'cast';
      break;
    }
    case 'multi': {
      const n = Math.round((mv.count ?? 8) * mod.count);
      if (sf) sfx(sf, 1, att.pos);
      const list = foes(att, mv.range);
      for (let i = 0; i < n; i++) later(i * 0.06, () => {
        if (!att.alive) return;
        const tg = list.length ? list[i % list.length] : target;
        const a = (i / n) * Math.PI * 2;
        const pos = V().set(att.pos.x + Math.cos(a) * 1.2, att.pos.y + att.height * 0.9 + (i % 3) * 0.3, att.pos.z + Math.sin(a) * 1.2);
        const d2 = tg ? V().set(tg.pos.x - pos.x, tg.pos.y + tg.height * 0.5 - pos.y, tg.pos.z - pos.z).normalize() : V().copy(dir).add(V().set((Math.random() - 0.5) * 0.6, 0.1, (Math.random() - 0.5) * 0.6)).normalize();
        spawnProj(att, mv, pos, d2, mult / n * 2.2, tg && tg.alive ? tg : null);
        fx.burst(pos, col, 3, 3, 0.2, 0.3);
      });
      att.animT = 0.8; att.animName = 'cast';
      break;
    }
    case 'dash': {
      const spd = mv.ult ? 26 : mv.homing ? 30 : att.kind === 'player' ? 22 : 16;
      const dur = Math.min(mv.ult ? 1.1 : 0.55, Math.max(0.3, (mv.range / spd)));
      let d = flat.clone();
      if (target && mv.homing) d = V().set(target.pos.x - att.pos.x, 0, target.pos.z - att.pos.z).normalize();
      att.dash = { t: 0, dur, dir: d, speed: spd, hit: new Set(), mv, mult, next: 0, ult: !!mv.ult, r: mv.ult ? 3 : 1.6 };
      att.animName = 'attack'; att.animT = dur; sfx(mv.ult ? 'roar' : 'swing', 1, att.pos); fx.ring(att.pos.x, att.pos.y + 0.2, att.pos.z, col, 3, 0.4);
      if (mv.ult) pl.iframes = Math.max(pl.iframes, dur + 0.2);
      break;
    }
    case 'aoe': {
      const r = mv.range * mod.area;
      if (sf) sfx(sf, 1, att.pos);
      const at = att.pos.clone();
      if (mv.id === 'blastburn') {
        sfx('boom', 1, at);
        for (let k = 0; k < 4; k++) later(k * 0.12, () => fx.ring(at.x, at.y + 0.3 + k * 0.4, at.z, k % 2 ? '#ffd84a' : col, r * (0.6 + k * 0.25), 0.9));
        fx.pillar(at.x, at.y, at.z, col, r * 0.45, 26, 0.9); fx.flash(at.x, at.y + 3, at.z, '#ffffff', r * 0.7, 0.6);
        for (let k = 0; k < 90; k++) { const a = Math.random() * 6.28, sp = Math.random() * 18; fx.emit(at.x, at.y + 1, at.z, Math.cos(a) * sp, 4 + Math.random() * 12, Math.sin(a) * sp, k % 3 ? col : '#ffe45a', 0.6, 1.2, 8, 0.95); }
      } else { fx.ring(at.x, at.y + 0.2, at.z, col, r, 0.6); fx.ring(at.x, at.y + 0.3, at.z, '#ffffff', r * 0.6, 0.5); fx.burst(at, col, 30, 10, 0.4, 0.6); rt.cam.shake = Math.max(rt.cam.shake, 0.4); }
      for (const e of foes(att, r)) {
        const d = _a.set(e.pos.x - at.x, 0, e.pos.z - at.z); const len = d.length() || 1; d.divideScalar(len);
        const { dmg, eff, crit } = damageOf(att, e, mv, mult * (1 - Math.min(0.4, len / r * 0.4)));
        hurt(e, dmg, att, mv, d, { eff, crit });
        if (mv.id === 'hurricane') e.vel.y = 9;
        if (mv.status && Math.random() < mv.status.p) applyStatus(e, mv.status.s);
      }
      break;
    }
    case 'line': {
      const start = att.pos.clone();
      if (mv.id === 'frenzyplant') {
        sfx('leaf', 1, start);
        const n = Math.floor(mv.range / 3);
        for (let i = 1; i <= n; i++) later(i * 0.06, () => {
          const x = start.x + flat.x * i * 3.2, z = start.z + flat.z * i * 3.2, y = Math.max(heightAt(x, z), WATER_Y);
          fx.pillar(x, y, z, i % 2 ? '#3aa83a' : '#7a5a2a', 1.6, 7 + (i % 3) * 2, 0.8); fx.burst(_a.set(x, y + 1, z), '#7aff6a', 8, 6, 0.4, 0.7, 4, 3); sfx('boom', 1, _a.set(x, y, z));
          for (const e of foes(att, mv.range + 4)) { if (Math.hypot(e.pos.x - x, e.pos.z - z) < 3.6 + e.radius && !(e as unknown as { _fp?: number })._fp) { strike(att, e, mv, mult * 1.0); } }
          rt.cam.shake = Math.max(rt.cam.shake, 0.3);
        });
      } else {
        for (let i = 0; i < 20; i++) later(0.35 + i * 0.01, () => { const d = i * 1.5; fx.cone(_a.set(start.x + flat.x * d, start.y + att.height * 0.7, start.z + flat.z * d), flat, col, 3, 3, 0.1, 1.2, 0); });
        fx.pillar(start.x + flat.x * 1, start.y + 0.5, start.z + flat.z * 1, '#fff8c0', 0.4, 2, 0.8);
        later(0.4, () => {
          sfx('zap', 1, start);
          for (const e of foes(att, mv.range + 3)) {
            const rx = e.pos.x - start.x, rz = e.pos.z - start.z, t = rx * flat.x + rz * flat.z;
            if (t < 0 || t > mv.range) continue;
            if (Math.hypot(rx - flat.x * t, rz - flat.z * t) < 2.3 + e.radius) strike(att, e, mv, mult);
          }
        });
      }
      break;
    }
    case 'self': {
      att.evade = Math.max(att.evade, 6.5); sfx('dodge', 1, att.pos);
      fx.ring(att.pos.x, att.pos.y + 0.4, att.pos.z, col || '#bfe8ff', 4.5, 0.5);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + att.yaw;
        const d = new Ent('decoy', att.team, att.sp);
        d.m = instantiate(att.sp); d.m.group.scale.setScalar(att.scale); d.pos.set(att.pos.x + Math.cos(a) * 3.4, att.pos.y, att.pos.z + Math.sin(a) * 3.4);
        d.yaw = att.yaw; d.radius = 0.5; d.height = att.height; d.hp = 1; d.maxHp = 1; d.decoyT = 6.5; d.atk = att.atk * 0.5; d.def = 99; d.level = att.level; d.types = att.types; d.name = 'Decoy'; d.inv = 99;
        d.m.setOpacity(0.5); d.m.play('run', 0, 1); d.ai.home.copy(d.pos); d.ai.state = 'decoy';
        d.mon = undefined; addEnt(d); fx.burst(d.pos.clone().setY(d.pos.y + 1), '#bfe8ff', 16, 4.5, 0.35, 0.55);
      }
      break;
    }
  }
}

// ------------------------------------------------------------------ player move use (with ult cinematics)
export function useMove(slot: number) {
  const p = rt.player; if (!p || !p.alive || p.stun > 0 || pl.ultBusy > 0 || rt.lockInput) return;
  const mon = p.mon; if (!mon) return;
  const id = mon.moves[slot]; if (!id) return;
  const mv = transformMoveFor(p, id); const mod = modOf(p);
  if (!mv) return;
  if ((p.cd[id] ?? 0) > 0) return;
  if (pl.energy < (mv.cost ?? 0)) { pl.noEnergyT = 0.6; return; }
  pl.energy -= mv.cost ?? 0;
  p.cd[id] = mv.cd * mod.cd; pl.atkLock = mv.kind === 'stream' ? 0.9 : 0.35; pl.lastCombat = clock.t; pl.lastSlot = slot;
  let target = rt.target && validTarget(rt.target, p, mv.range * 1.6 + 6) ? rt.target : null;
  if (!target) { target = autoTarget(p, Math.max(mv.range * 1.3, 10)); if (target) rt.target = target; }
  if (!mv.ult) { execMove(p, mv, target); return; }
  // ----- ultimates
  const tpos = () => (target && target.alive ? target.pos : null);
  pl.ultBusy = 2; sfx('roar', 1, p.pos);
  const col = colorOf(p, mv);
  const orbit = (cam: THREE.PerspectiveCamera, c: THREE.Vector3, r: number, h: number, a: number) => { cam.position.set(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); cam.lookAt(c.x, c.y + p.height * 0.7, c.z); };
  const yaw0 = rt.cam.yaw;
  rt.slowT = 0;
  if (mv.id === 'blastburn') {
    pl.ultBusy = 1.9; p.vel.multiplyScalar(0); p.animName = 'cast'; p.animT = 1.6;
    for (let i = 0; i < 24; i++) later(i * 0.035, () => { const a = i * 0.9; for (let k = 0; k < 4; k++) { const r = 8 - i * 0.28; fx.emit(p.pos.x + Math.cos(a + k * 1.57) * r, p.pos.y + 0.5 + i * 0.1, p.pos.z + Math.sin(a + k * 1.57) * r, -Math.cos(a + k * 1.57) * 9, 2, -Math.sin(a + k * 1.57) * 9, k % 2 ? '#ffd84a' : col, 0.5, 0.6); } });
    rt.cam.cine = { t: 0, dur: 2.0, fn: (k, cam) => orbit(cam, p.pos, 7 + k * 6, 2 + k * 5, yaw0 + 0.5 + k * 2.2), done: () => { /* back to play */ } };
    later(0.85, () => { if (!p.alive) return; execMove(p, mv, target); rt.slowT = 0.9; rt.cam.shake = 1; useGame.setState({ flashWhite: 0.7 }); });
  } else if (mv.id === 'bravebird') {
    pl.ultBusy = 1.4; p.animName = 'attack'; p.animT = 1.2;
    execMove(p, mv, target);
    rt.cam.cine = { t: 0, dur: 1.4, fn: (k, cam) => { const dd = p.dash ? p.dash.dir : _a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); cam.position.set(p.pos.x - dd.z * 9 - dd.x * (6 - k * 4), p.pos.y + 3 + k * 2, p.pos.z + dd.x * 9 - dd.z * (6 - k * 4)); cam.lookAt(p.pos.x + dd.x * 3, p.pos.y + 1.2, p.pos.z + dd.z * 3); } };
  } else if (mv.id === 'frenzyplant') {
    pl.ultBusy = 1.8; p.animName = 'cast'; p.animT = 1.2; p.vel.multiplyScalar(0);
    const dd = aimFor(p, target, V()); dd.y = 0; dd.normalize();
    rt.cam.cine = { t: 0, dur: 1.8, fn: (k, cam) => { cam.position.set(p.pos.x - dd.x * (8 - k * 3) + dd.z * 4, p.pos.y + 1.6 + k * 3, p.pos.z - dd.z * (8 - k * 3) - dd.x * 4); cam.lookAt(p.pos.x + dd.x * (6 + k * 16), p.pos.y + 2, p.pos.z + dd.z * (6 + k * 16)); } };
    for (let i = 0; i < 16; i++) later(i * 0.03, () => fx.burst(_a.set(p.pos.x, p.pos.y + 0.3, p.pos.z), '#5aff5a', 3, 6, 0.4, 0.6, -2));
    later(0.45, () => { if (p.alive) execMove(p, mv, target, { dirOverride: dd }); });
  } else if (mv.id === 'watershuriken') {
    pl.ultBusy = 1.6; p.animName = 'cast'; p.animT = 1.0; p.vel.multiplyScalar(0);
    later(0.35, () => { if (p.alive) { execMove(p, mv, target); sfx('water', 1, p.pos); fx.ring(p.pos.x, p.pos.y + 1.2, p.pos.z, col, 5, 0.7, Math.PI / 2); } });
    rt.cam.cine = { t: 0, dur: 1.7, fn: (k, cam) => {
      const pr = rt.projs.find((q) => q.owner === p && q.move.id === mv.id);
      if (pr && k > 0.2) { cam.position.set(pr.pos.x - pr.vel.x * 0.25 + 2, pr.pos.y + 2.5, pr.pos.z - pr.vel.z * 0.25); cam.lookAt(pr.pos); }
      else orbit(cam, p.pos, 6, 2.4, yaw0 + 0.4 + k * 1.2);
    } };
  }
  void tpos;
  rt.cam.shake = Math.max(rt.cam.shake, 0.3);
}

// ------------------------------------------------------------------ per-frame combat update
export function updateCombat(dt: number) {
  clock.t += dt;
  for (let i = timers.length - 1; i >= 0; i--) if (timers[i].t <= clock.t) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (err) { console.warn('timer error', err); } }
  for (const e of rt.ents) {
    if (e.dmgAccT > 0) { e.dmgAccT -= dt; if (e.dmgAccT <= 0 && e.dmgAcc > 0) { pop(e.pos.x, e.pos.y + e.height + 0.3, e.pos.z, `${Math.round(e.dmgAcc)}`, e.dmgAccCol); e.dmgAcc = 0; } }
    if (e.inv > 0) e.inv -= dt;
    if (e.evade > 0) e.evade -= dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.decoyT > 0) { e.decoyT -= dt; if (e.decoyT <= 0) { e.alive = false; e.deadT = 0.6; fx.burst(e.pos.clone().setY(e.pos.y + 1), '#bfe8ff', 10, 3, 0.25, 0.4); } }
    if (!e.alive) continue;
    // status
    if (e.status) {
      e.statusT -= dt * (ALL_SPECIES[e.sp]?.ability === 'naturalcure' ? 2 : 1);
      if (e.status === 'burn' || e.status === 'poison') {
        if (Math.floor(e.statusT * 2) !== Math.floor((e.statusT + dt) * 2)) {
          const d = Math.max(1, Math.round(e.maxHp * (e.status === 'burn' ? 0.03 : 0.025)));
          e.hp -= d;
          pop(e.pos.x, e.pos.y + e.height, e.pos.z, `${d}`, STATUS_COLORS[e.status]);
          if (e.hp <= 0) kill(e, null);
        }
      }
      if (Math.random() < dt * 10) fx.emit(e.pos.x + (Math.random() - 0.5), e.pos.y + Math.random() * e.height, e.pos.z + (Math.random() - 0.5), 0, 1.5, 0, STATUS_COLORS[e.status], 0.2, 0.5);
      if (e.statusT <= 0) e.status = null;
    }
    // dash movement & hits
    const d = e.dash;
    if (d) {
      d.t += dt;
      const sp = d.speed * (d.ult ? 1 : 1) * (1 - d.t / d.dur * 0.3);
      e.knock.x = d.dir.x * sp; e.knock.z = d.dir.z * sp;
      if (e.flying && e === rt.player) e.vel.y = d.dir.y * sp;
      const col = colorOf(e, d.mv);
      fx.emit(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, 0, 0.5, 0, col, d.ult ? 1.4 : 0.6, 0.4, 0, 0.9);
      if (d.ult) for (let k = 0; k < 3; k++) fx.emit(e.pos.x + (Math.random() - 0.5) * 2, e.pos.y + Math.random() * 2.5, e.pos.z + (Math.random() - 0.5) * 2, -d.dir.x * 4, 1, -d.dir.z * 4, k ? '#ffd84a' : col, 0.8, 0.6);
      {
        if (d.mv.id === 'closecombat' && d.t >= d.next) { d.hit.clear(); d.next = d.t + 0.11; }
        for (const f of foes(e, d.r + 1.4)) {
          if (d.hit.has(f.id)) continue;
          d.hit.add(f.id);
          strike(e, f, d.mv, d.mv.id === 'closecombat' ? d.mult * 0.5 : d.mult);
          if (d.mv.id === 'closecombat') { fx.arc(f.pos.x, f.pos.y + 1, f.pos.z, Math.random() * 6, '#ffffff', 2.2, 0.2); }
        }
      }
      if (d.t >= d.dur) {
        e.dash = null; e.knock.multiplyScalar(0.2);
        if (d.ult) { const at = e.pos.clone(); fx.flash(at.x, at.y + 1, at.z, '#ffd84a', 9, 0.7); fx.ring(at.x, at.y + 0.3, at.z, '#ff7a2a', 11, 0.8); fx.burst(at, '#ff7a2a', 50, 14, 0.5, 0.9, 6, 3); sfx('boom', 1, at); for (const f of foes(e, 8)) strike(e, f, d.mv, d.mult * 0.5); rt.slowT = 0.7; rt.cam.shake = 1; }
      }
    }
  }
  updateProjectiles(dt);
  updateCaptures(dt);
  if (!rt.zBusy && !rt.target && clock.t - pl.lastCombat > 5 && (rt.zCharge > 0 || rt.zUsed)) {
    rt.zCharge = 0; rt.zUsed = false;
  }
}

// ------------------------------------------------------------------ capture
interface Cap { e: Ent; t: number; ball: THREE.Group; mult: number; shakes: number; fail: number; lastShake: number; ballId: string; p: number }
const caps: Cap[] = [];
export function throwBall() {
  const p = rt.player; if (!p || !p.alive || pl.atkLock > 0.2) return;
  const s = useGame.getState(); const id = s.ballSel;
  if ((s.inv[id] ?? 0) <= 0) { s.notify(`No ${ITEMS[id].name}s left!`, 'warn'); return; }
  let t = rt.target && rt.target.kind === 'wild' && validTarget(rt.target, p, 40) ? rt.target : null;
  if (!t) { let bd = 30; for (const e of rt.ents) if (e.kind === 'wild' && e.alive && !e.boss && !e.ball) { const dd = e.pos.distanceTo(p.pos); if (dd < bd) { const dir = aimFor(p, null, V()); const to = V().subVectors(e.pos, p.pos).setY(0).normalize(); if (dir.dot(to) > 0.5 || dd < 6) { bd = dd; t = e; } } } }
  if (!t) { s.notify('No wild Pokémon to target.', 'info'); return; }
  useGame.setState({ inv: { ...s.inv, [id]: s.inv[id] - 1 } });
  const dir = aimFor(p, t, V());
  const pos = handPos(p, dir);
  p.yaw = Math.atan2(dir.x, dir.z); p.animName = 'cast'; p.animT = 0.4; pl.atkLock = 0.4;
  spawnProj(p, MOVES.tackle, pos, dir, 0, t, { ball: id, radius: 0.6 });
  const pr = rt.projs[rt.projs.length - 1];
  (pr.mesh as THREE.Group).clear();
  const b = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: ITEMS[id].color })); b.scale.setScalar(0.28); (pr.mesh as THREE.Group).add(b);
  const b2 = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: '#ffffff' })); b2.scale.set(0.3, 0.05, 0.3); (pr.mesh as THREE.Group).add(b2);
  sfx('capture', 1, p.pos);
}
function beginCapture(e: Ent, ballId: string) {
  const it = ITEMS[ballId];
  const a = ((3 * e.maxHp - 2 * e.hp) * e.catchRate * (it.mult ?? 1)) / (3 * e.maxHp);
  let bonus = e.status === 'freeze' ? 1.8 : e.status === 'paralyze' ? 1.6 : e.status ? 1.35 : 1;
  if (e.sleeping) bonus *= 1.5;
  const p = Math.min(0.98, Math.pow(Math.min(1, (a * bonus) / 255), 0.7));
  const per = Math.pow(p, 1 / 3);
  let fail = 3; for (let i = 0; i < 3; i++) if (Math.random() > per) { fail = i; break; }
  e.ball = true; e.vel.set(0, 0, 0); e.knock.set(0, 0, 0);
  const g = new THREE.Group();
  const top = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: it.color })); top.scale.set(0.34, 0.34, 0.34); g.add(top);
  const mid = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: '#ffffff' })); mid.scale.set(0.355, 0.05, 0.355); g.add(mid);
  const btn = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: '#ffffff' })); btn.scale.setScalar(0.08); btn.position.z = 0.34; g.add(btn);
  g.position.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z); rt.group.add(g);
  caps.push({ e, t: 0, ball: g, mult: 1, shakes: 0, fail, lastShake: -1, ballId, p });
  fx.burst(g.position, '#ffffff', 16, 5, 0.3, 0.5); sfx('capture', 1, e.pos);
  useGame.setState({ capture: { text: 'Capturing...', t: Date.now() } });
}
function updateCaptures(dt: number) {
  for (let i = caps.length - 1; i >= 0; i--) {
    const c = caps[i]; c.t += dt;
    const e = c.e;
    if (!e.alive) { rt.group.remove(c.ball); caps.splice(i, 1); continue; }
    const gy = Math.max(heightAt(e.pos.x, e.pos.z), WATER_Y) + 0.3;
    if (c.t < 0.45) { const k = 1 - c.t / 0.45; e.m.group.scale.setScalar(Math.max(0.01, e.scale * k)); c.ball.position.y = e.pos.y + e.height * 0.5 * k + 0.2; }
    else {
      e.m.group.visible = false;
      c.ball.position.y += (gy - c.ball.position.y) * Math.min(1, dt * 8);
      const k = Math.floor((c.t - 0.9) / 0.9);
      if (c.t > 0.9 && k >= 0 && k < 3) {
        const ph = (c.t - 0.9) % 0.9;
        c.ball.rotation.z = Math.sin(ph * 14) * 0.5 * Math.max(0, 1 - ph / 0.5);
        if (k !== c.lastShake) { c.lastShake = k; sfx('shake', 1, c.ball.position); useGame.setState({ capture: { text: '.'.repeat(k + 1), t: Date.now() } }); if (k === c.fail) { /* fails after this shake */ } }
      }
      const endT = 0.9 + (Math.min(c.fail, 3) === 3 ? 3 : c.fail + 1) * 0.9 + 0.2;
      if (c.t > endT) {
        rt.group.remove(c.ball); caps.splice(i, 1);
        if (c.fail === 3) {
          const s = useGame.getState();
          s.addMon(makeWildMon(e.sp, e.level, 'capture', 35));
          useGame.setState({ stats: { ...s.stats, captures: s.stats.captures + 1 }, capture: { text: `Gotcha! ${ALL_SPECIES[e.sp].name} was caught and sent to the Sanctuary!`, t: Date.now() } });
          s.emit('capture'); s.notify(`${ALL_SPECIES[e.sp].name} joined the Sanctuary!`, 'capture');
          fx.burst(c.ball.position, '#ffe04a', 40, 8, 0.4, 1, 2, 3); fx.ring(c.ball.position.x, c.ball.position.y, c.ball.position.z, '#ffe04a', 5, 0.8); sfx('caught', 1, c.ball.position);
          e.caught = true; hooks.onCapture(e); removeEnt(e);
        } else {
          e.ball = false; e.m.group.visible = true; e.m.group.scale.setScalar(e.scale);
          e.ai.aggro = true; e.ai.target = rt.player; e.inv = 0.6; e.trust = 0; e.sleeping = false; e.ai.state = e.ai.temper === 'timid' ? 'flee' : 'aggro'; e.ai.t = 0;
          useGame.setState({ capture: { text: 'Oh no! It broke free!', t: Date.now() } });
          fx.burst(c.ball.position, '#ffffff', 20, 6, 0.3, 0.6); sfx('hit', 1.5, c.ball.position);
        }
      }
    }
  }
}

// ------------------------------------------------------------------ feeding & friendship
export function feedBerry() {
  const p = rt.player; if (!p || !p.alive || pl.atkLock > 0.2) return;
  const s = useGame.getState();
  if ((s.inv.berry ?? 0) <= 0) { s.notify('No berries! Search the meadows.', 'warn'); return; }
  let t: Ent | null = null, bd = 14;
  for (const e of rt.ents) if ((e.kind === 'wild' || e.kind === 'hurt') && e.alive && !e.boss && !e.ball) { const dd = e.pos.distanceTo(p.pos); if (dd < bd) { const to = V().subVectors(e.pos, p.pos).setY(0).normalize(); const dir = aimFor(p, null, V()); if (dir.dot(to) > 0.3 || dd < 5) { bd = dd; t = e; } } }
  if (!t) { s.notify('No Pokémon nearby to feed.', 'info'); return; }
  useGame.setState({ inv: { ...s.inv, berry: s.inv.berry - 1 } });
  const dir = aimFor(p, t, V()); const pos = handPos(p, dir);
  p.yaw = Math.atan2(dir.x, dir.z); p.animName = 'cast'; p.animT = 0.3;
  spawnProj(p, MOVES.tackle, pos, dir, 0, t, { berry: true, radius: 0.7 });
  const pr = rt.projs[rt.projs.length - 1]; (pr.mesh as THREE.Group).clear();
  const b = new THREE.Mesh(sphG, new THREE.MeshBasicMaterial({ color: '#6a8aff' })); b.scale.setScalar(0.22); (pr.mesh as THREE.Group).add(b);
}
const TRUST: Record<string, number> = { friendly: 40, timid: 28, neutral: 24, territorial: 14, aggressive: 9, predator: 9 };
export function onBerry(e: Ent) {
  const s = useGame.getState();
  fx.burst(_a.set(e.pos.x, e.pos.y + e.height + 0.5, e.pos.z), '#ff7aa8', 10, 3, 0.35, 0.9, -1, 2.5); sfx('pick', 1, e.pos);
  e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3);
  if (e.kind === 'hurt') { e.trust = 100; recruit(e, 'rescue'); return; }
  e.trust = Math.min(100, e.trust + (TRUST[e.ai.temper] ?? 20));
  e.ai.aggro = false; e.ai.target = null; if (e.ai.state === 'aggro' || e.ai.state === 'flee') e.ai.state = 'curious'; e.ai.panic = 0; e.ai.t = 0;
  pop(e.pos.x, e.pos.y + e.height + 0.5, e.pos.z, `♥ ${Math.round(e.trust)}%`, '#ff7aa8');
  if (e.trust >= 100) recruit(e, 'friend');
  else if (e.trust >= 60) s.notify(`${ALL_SPECIES[e.sp].name} seems to like you... one more berry!`, 'info');
}
export function recruit(e: Ent, how: string) {
  const s = useGame.getState();
  const sp = ALL_SPECIES[e.sp];
  if (e.sp === 'mewtwo') return;
  s.addMon(makeWildMon(e.sp, e.level, how, 85));
  if (how === 'friend') { s.emit('recruit'); useGame.setState({ stats: { ...s.stats, recruits: s.stats.recruits + 1 } }); }
  s.notify(`${sp.name} ${how === 'rescue' ? 'was rescued and' : 'trusts you and'} joined the Sanctuary!`, 'capture');
  fx.burst(_a.set(e.pos.x, e.pos.y + 1, e.pos.z), '#ff9ac8', 30, 7, 0.4, 1.2, -1, 4); fx.ring(e.pos.x, e.pos.y + 0.2, e.pos.z, '#ff9ac8', 4, 0.8); sfx('caught', 1, e.pos);
  e.caught = true; hooks.onRecruit(e); removeEnt(e);
}

export function playerHealItem(id: string) {
  const s = useGame.getState();
  const p = rt.player;
  if (s.useItem(id)) { sfx('heal', 1, p?.pos); if (p) { fx.burst(_a.set(p.pos.x, p.pos.y + 1, p.pos.z), '#7aff9a', 14, 3, 0.3, 0.8, -1, 2); p.hp = s.mons[s.activeUid].hp; } s.bump(); return true; }
  return false;
}
