import { flankingPoint, mayCommitAttack } from '../data/tactics';
import * as THREE from 'three';
import { rt, Ent, addEnt, removeEnt, disposeModel, type EntKind, type Team } from '../rt';
import { ALL_SPECIES, WILD, ENEMY_KINDS, statsFor, bst, type Species } from '../data/species';
import { CAVE_BY_ID } from '../data/caves';
import { MOVES, type Move } from '../data/moves';
import { counterType } from '../data/types';
import { CAMPS, VILLAGES, REGION_BY_ID, SANCT_POS, SANCT_DOMES, DOME_R, domePos, WORLD_LIMIT, type Camp } from '../data/world';
import { heightAt, groundAt, regionAt, biomeAt, collide, nearestTree, CH, WATER_Y, waveAt } from '../world/terrain';
import { mulberry32, BUILDINGS } from '../world/layout';
import { instantiate } from '../models';
import { chunkManager, QUAL } from '../scene/chunks';
import { useGame, maxHpOf, ORIGINALS, type Mon } from '../store';
import { pl, hooks, pop } from './state';
import { execMove, hurt, foes, hostile, clock, aimFor } from './combat';
import { fx } from './fx';

const V = () => new THREE.Vector3();
export const calcStats = (b: [number, number, number, number], L: number) => ({
  hp: Math.floor(((b[0] * 2 + 40) * L) / 50 + L + 22), atk: Math.floor(((b[1] * 2 + 20) * L) / 50 + 6),
  def: Math.floor(((b[2] * 2 + 20) * L) / 50 + 6), spd: Math.floor(((b[3] * 2 + 20) * L) / 50 + 6),
});
const RARITY_W: Record<string, number> = { common: 10, uncommon: 4, rare: 1.1, special: 0.35, legend: 0.08 };
const NOTICE: Record<string, number> = { timid: 15, friendly: 22, neutral: 7, territorial: 13, aggressive: 26, predator: 20 };

const ENEMY_MOVES: Record<string, Move> = {
  stomp: { id: 'stomp', name: 'Stomp', type: 'steel', kind: 'aoe', power: 75, cd: 4, range: 6, wild: true, desc: '' },
  missile: { id: 'missile', name: 'Missile', type: 'fire', kind: 'projectile', power: 55, cd: 3, range: 40, speed: 16, size: 0.5, homing: true, wild: true, desc: '' },
  shock: { id: 'shock', name: 'Shock Rod', type: 'electric', kind: 'dash', power: 60, cd: 4, range: 8, wild: true, contact: true, desc: '' },
};

// --------------------------------------------------------------------------- creation
export const PLAYER_SCALE = 1.12;

function finish(e: Ent, pos: THREE.Vector3) {
  e.pos.copy(pos); e.ai.home.copy(pos);
  e.m.group.position.copy(pos);
  e.m.group.visible = true;
  addEnt(e);
  return e;
}
export function makeCreature(spId: string, level: number, o: { pos: THREE.Vector3; kind?: EntKind; team?: Team; juvenile?: boolean; rid?: string; boss?: boolean; scaleMul?: number; hpMul?: number }): Ent {
  const sp = ALL_SPECIES[spId];
  const e = new Ent(o.kind ?? 'wild', o.team ?? 'wild', spId);
  e.name = sp.name; e.level = level; e.juvenile = !!o.juvenile; e.rid = o.rid ?? '';
  const st = statsFor(spId, level), hm = (o.hpMul ?? 1) * (sp.rar === 'rare' ? 1.25 : sp.rar === 'special' ? 1.8 : 1);
  e.maxHp = Math.floor(st.hp * hm); e.hp = e.maxHp; e.atk = st.atk; e.def = st.def; e.spd = st.spd; e.types = [...sp.types];
  const baseSize = sp.model.t === 'play' ? 1 : sp.size;
  const sizeBoost = baseSize <= 0.6 ? 1.38 : baseSize <= 0.8 ? 1.24 : baseSize <= 1.0 ? 1.15 : 1.1;
  const scale = baseSize * sizeBoost * (e.juvenile ? 0.62 : 1) * (o.scaleMul ?? 1) * (0.94 + Math.random() * 0.12);
  e.m = instantiate(spId, { scale, shadow: !!o.boss });
  e.scale = scale; e.height = Math.max(0.5, e.m.h); e.radius = Math.min(5, Math.max(0.35, 0.22 * scale + 0.25));
  e.catchRate = sp.cr ?? 100; e.xpValue = bst(spId) / 6;
  e.ai.temper = sp.tmp ?? 'neutral'; e.ai.state = 'idle'; e.ai.t = Math.random() * 3; e.ai.group = 0;
  e.ai.sleepy = Math.random() < 0.2; e.isRare = sp.rar === 'rare' || sp.rar === 'special';
  const p = o.pos.clone();
  if (sp.hab === 'water') p.y = Math.min(-1, heightAt(p.x, p.z) + 1 + Math.random() * 3);
  else if (sp.hab === 'air') p.y = Math.max(heightAt(p.x, p.z), 0) + 0.2;
  else p.y = heightAt(p.x, p.z);
  e.speedMul = 1;
  e.yaw = Math.random() * 6.28;
  e.m.play('idle', 0, 1);
  return finish(e, p);
}
export function makeHuman(key: string, level: number, pos: THREE.Vector3, o: { campId?: string; rid?: string; hpMul?: number; boss?: boolean } = {}): Ent {
  const k = ENEMY_KINDS[key] ?? ENEMY_KINDS.commander;
  const e = new Ent(o.boss ? 'boss' : 'enemy', 'order', key === 'mech' ? 'mech' : ['grunt', 'hunter'].includes(key) ? key : key);
  e.isHuman = true; e.humanoid = true; e.name = ENEMY_KINDS[key]?.name ?? key.toUpperCase(); e.level = level; e.campId = o.campId ?? ''; e.rid = o.rid ?? '';
  const st = calcStats([k.hp, k.atk, k.def, k.spd], level);
  e.maxHp = Math.floor(st.hp * (o.hpMul ?? 1)); e.hp = e.maxHp; e.atk = st.atk; e.def = st.def; e.spd = st.spd; e.types = [...k.types];
  e.m = instantiate(key, { shadow: !!o.boss });
  e.scale = 1; e.height = Math.max(1.5, e.m.h); e.radius = key === 'mech' ? 1.5 : 0.5; e.xpValue = 18 + k.tier * 12;
  e.ai.temper = 'aggressive'; e.ai.home.copy(pos);
  const p = pos.clone(); p.y = heightAt(p.x, p.z);
  e.ai.strafe = Math.random() < 0.5 ? 1 : -1;
  return finish(e, p);
}
export function makeNpc(id: string, name: string, model: string, pos: THREE.Vector3, wander = 6): Ent {
  const e = new Ent('npc', 'neutral', model);
  e.npcId = id; e.name = name; e.isHuman = true; e.humanoid = true; e.level = 1; e.maxHp = 99; e.hp = 99; e.m = instantiate(model);
  e.height = Math.max(1.0, e.m.h); e.radius = 0.5; e.scale = 1; e.ai.temper = 'friendly'; e.ai.group = wander;
  const p = pos.clone(); p.y = heightAt(p.x, p.z);
  return finish(e, p);
}
export function refreshPlayerStats(p: Ent) {
  const mon = p.mon!;
  const st = statsFor(p.sp, mon.level);
  p.level = mon.level; p.maxHp = st.hp; p.atk = st.atk; p.def = st.def; p.spd = st.spd; p.types = [...ALL_SPECIES[p.sp].types];
  p.hp = Math.max(0, Math.min(p.maxHp, p.hp));
}
export function makePlayerEnt(mon: Mon, pos: THREE.Vector3, yaw = 0): Ent {
  const e = new Ent('player', 'player', mon.sp);
  e.mon = mon; e.name = ALL_SPECIES[mon.sp].name; e.m = instantiate(mon.sp, { shadow: true, scale: PLAYER_SCALE });
  e.scale = PLAYER_SCALE; e.height = e.m.h * 0.92; e.radius = 0.5 + e.m.h * 0.08;
  const st = statsFor(mon.sp, mon.level);
  e.level = mon.level; e.maxHp = st.hp; e.atk = st.atk; e.def = st.def; e.spd = st.spd; e.types = [...ALL_SPECIES[mon.sp].types]; e.hp = Math.min(e.maxHp, mon.hp);
  e.pos.copy(pos); e.yaw = yaw; e.m.group.position.copy(pos); e.m.group.visible = true;
  e.ai.temper = 'friendly';
  return e;
}
export function setPlayerModel(p: Ent, spId: string) {
  rt.group.remove(p.m.group); disposeModel(p.m);
  p.sp = spId; p.m = instantiate(spId, { shadow: true, scale: PLAYER_SCALE }); p.scale = PLAYER_SCALE; p.height = p.m.h * 0.92; p.radius = 0.5 + p.m.h * 0.08;
  p.m.group.position.copy(p.pos); rt.group.add(p.m.group); p.name = ALL_SPECIES[spId].name;
  refreshPlayerStats(p);
}

// --------------------------------------------------------------------------- movement helpers
const walkSp = (e: Ent) => (1.5 + e.spd * 0.045) * (e.juvenile ? 0.9 : 1) * (ALL_SPECIES[e.sp]?.ability === 'swiftswim' ? ((rt.weather.kind === 'rain' || rt.weather.kind === 'storm') ? 1.6 : e.swimming ? 1.5 : 1) : 1);
const status = (e: Ent) => (e.status === 'paralyze' ? 0.5 : 1);
export function steer(e: Ent, tx: number, tz: number, speed: number, dt: number, arrive = 0.6): number {
  const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz);
  const sp = d < arrive ? 0 : speed * e.speedMul * status(e);
  const nx = d > 0.001 ? dx / d : 0, nz = d > 0.001 ? dz / d : 0;
  const k = Math.min(1, dt * 7);
  e.vel.x += (nx * sp - e.vel.x) * k; e.vel.z += (nz * sp - e.vel.z) * k;
  if (sp > 0.3) { const ty = Math.atan2(nx, nz); let df = ty - e.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); e.yaw += df * Math.min(1, dt * 9); }
  return d;
}
export function face(e: Ent, x: number, z: number, dt: number, rate = 9) {
  const ty = Math.atan2(x - e.pos.x, z - e.pos.z); let df = ty - e.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); e.yaw += df * Math.min(1, dt * rate);
}
const stop = (e: Ent, dt: number) => { const k = Math.min(1, dt * 8); e.vel.x -= e.vel.x * k; e.vel.z -= e.vel.z * k; };
function integrate(e: Ent, dt: number, mode: 'land' | 'air' | 'water', collideObs: boolean) {
  const kd = Math.exp(-dt * 6);
  e.knock.multiplyScalar(kd);
  const vx = (e.vel.x + e.knock.x) * (e.stun > 0 ? 0 : 1), vz = (e.vel.z + e.knock.z) * (e.stun > 0 ? 0 : 1);
  const nx = e.pos.x + vx * dt, nz = e.pos.z + vz * dt;
  const gh = groundAt(nx, nz, e.pos.y, 1.2);
  if (mode === 'land' && gh < -0.7 && e.kind !== 'ally' && e.kind !== 'player' && !useGame.getState().cave) { e.vel.x = 0; e.vel.z = 0; e.knock.multiplyScalar(0.3); e.ai.t = 0; if (e.ai.state === 'wander' || e.ai.state === 'shelter') e.ai.state = 'idle'; }
  else if (mode === 'water' && gh > -1.2) { e.vel.x *= -0.5; e.vel.z *= -0.5; e.ai.t = 0; }
  else if (Math.abs(nx) < WORLD_LIMIT && Math.abs(nz) < WORLD_LIMIT) { e.pos.x = nx; e.pos.z = nz; }
  if (collideObs) collide(e.pos, e.radius * 0.7, e.height);
  const g = Math.max(gh, mode === 'water' ? -999 : (mode === 'land' && e.kind === 'ally' ? gh : -999));
  if (mode === 'land') {
    const gg = groundAt(e.pos.x, e.pos.z, e.pos.y, 1.2);
    e.vel.y -= 28 * dt; e.pos.y += e.vel.y * dt;
    if (e.pos.y <= gg) { e.pos.y = gg; e.vel.y = 0; e.grounded = true; } else e.grounded = false;
    void g;
  } else if (mode === 'air') {
    const target = Math.max(heightAt(e.pos.x, e.pos.z), 0) + (e.hoverY || 6);
    e.pos.y += (target - e.pos.y) * Math.min(1, dt * 2.2) + e.vel.y * dt; e.vel.y *= 0.9;
  } else {
    const gg = groundAt(e.pos.x, e.pos.z, e.pos.y, 1.2);
    const ty = useGame.getState().cave ? gg + 0.8 : Math.min(-0.6, Math.max(gg + 0.8, (e.hoverY || -3)));
    e.pos.y += (ty - e.pos.y) * Math.min(1, dt * 1.5);
  }
}

// --------------------------------------------------------------------------- AI
const near = (a: Ent, b: Ent) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
function pickPoint(e: Ent, r: number, water = false): [number, number] {
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * 6.28, d = 3 + Math.random() * r;
    const x = e.ai.home.x + Math.cos(a) * d, z = e.ai.home.z + Math.sin(a) * d, h = heightAt(x, z);
    if (water ? h < -2 : h > 0.5) return [x, z];
  }
  return [e.ai.home.x, e.ai.home.z];
}
function startTele(e: Ent, mv: Move, tg: Ent, dur: number) {
  e.ai.tele = { t: 0, dur, move: mv.id, x: tg.pos.x, z: tg.pos.z, r: 0, kind: 'circle' };
  pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true);
  face(e, tg.pos.x, tg.pos.z, 1, 99);
}
function endAggro(e: Ent) { e.ai.aggro = false; e.ai.target = null; e.ai.state = 'wander'; e.ai.tele = null; e.ai.t = 1; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.3); }

function aggroLogic(e: Ent, dt: number, tg: Ent, hab: string) {
  const ai = e.ai, sp = ALL_SPECIES[e.sp];
  const dT = near(e, tg);
  const away = Math.hypot(e.pos.x - ai.home.x, e.pos.z - ai.home.z);
  if (away > 60 || dT > 55 || !tg.alive) { endAggro(e); return; }
  const mvId = (ai.special ? sp.mv![ai.special % sp.mv!.length] : sp.mv![0]) ?? 'tackle';
  const mv = MOVES[mvId] ?? MOVES.tackle;
  const melee = mv.kind === 'melee' || mv.kind === 'dash';
  const reach = mv.kind === 'dash' ? Math.min(mv.range, 7) : melee ? mv.range * Math.max(1, e.scale * 0.5) + tg.radius + e.radius : Math.min(mv.range * 0.6, 13);
  const run = walkSp(e) * 2.4;
  if (ai.tele) {
    ai.tele.t += dt; stop(e, dt); face(e, tg.pos.x, tg.pos.z, dt, 14);
    if (ai.tele.t >= ai.tele.dur) { execMove(e, mv, tg); ai.tele = null; ai.atk = mv.cd * (1.1 + Math.random() * 0.7) + 0.4; ai.special = (ai.special + 1) % Math.max(1, sp.mv!.length); }
  } else if (dT > reach) {
    steer(e, tg.pos.x, tg.pos.z, run, dt, reach * 0.8);
    if (hab === 'air') e.hoverY = Math.max(2, tg.pos.y - Math.max(heightAt(tg.pos.x, tg.pos.z), 0) + 2);
  } else if (!melee && dT < reach * 0.45) {
    steer(e, e.pos.x * 2 - tg.pos.x, e.pos.z * 2 - tg.pos.z, run * 0.8, dt, 0);
  } else if (ai.atk <= 0) startTele(e, mv, tg, 0.55);
  else {
    const px = -(tg.pos.z - e.pos.z), pz = tg.pos.x - e.pos.x, l = Math.hypot(px, pz) || 1;
    steer(e, e.pos.x + (px / l) * ai.strafe * 4, e.pos.z + (pz / l) * ai.strafe * 4, walkSp(e) * 1.2, dt, 0);
    face(e, tg.pos.x, tg.pos.z, dt);
    if (Math.random() < dt * 0.4) ai.strafe *= -1;
  }
  if (ai.atk > 0) ai.atk -= dt;
}

function aiWild(e: Ent, dt: number, P: Ent | null, d: number) {
  const ai = e.ai, sp = ALL_SPECIES[e.sp], hab = sp.hab ?? 'land';
  ai.t -= dt; if (ai.panic > 0) ai.panic -= dt;
  if (e.ball) return;
  if (e.stun > 0) { e.stun -= dt; stop(e, dt); return; }
  const night = rt.time > 19.5 || rt.time < 5.2;
  const rain = (rt.weather.kind === 'rain' || rt.weather.kind === 'storm') && rt.weather.k > 0.4;
  const walk = walkSp(e), run = walk * 2.3;
  e.flying = hab === 'air' && ai.state !== 'perch' && ai.state !== 'sleep' && ai.state !== 'eat';
  const noticeR = (NOTICE[ai.temper] ?? 10) * (pl.sneak ? (P?.sp.startsWith('greninja') ? 0.2 : 0.4) : 1) * (night ? 0.85 : 1) * (sp.ability === 'keeneye' ? 1.3 : 1);
  const tg = ai.target && ai.target.alive ? ai.target : null;
  e.sleeping = ai.state === 'sleep';
  // state switches driven by player
  if (P && ai.state !== 'aggro' && ai.state !== 'warn') {
    if (ai.aggro && tg) { if (ai.temper === 'timid' || e.hp < e.maxHp * 0.25) { ai.state = 'flee'; ai.t = 4; } else { ai.state = 'aggro'; for (const o of rt.ents) if (o !== e && o.ai.group && o.ai.group === ai.group && o.team === 'wild' && o.alive && !o.ai.aggro && near(o, e) < 25 && o.ai.temper !== 'timid') { o.ai.aggro = true; o.ai.target = tg; } } }
    else if (d < noticeR) {
      if (ai.state === 'sleep' && d > noticeR * 0.45) { /* stay asleep */ }
      else if (ai.temper === 'timid' && ai.state !== 'flee') { ai.state = 'flee'; ai.t = 3 + Math.random() * 2; }
      else if (ai.temper === 'aggressive' && e.trust < 30) { ai.aggro = true; ai.target = P; ai.state = 'aggro'; pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true); fx.ring(e.pos.x, e.pos.y + 0.2, e.pos.z, '#ff5a5a', 3, 0.5); }
      else if (ai.temper === 'territorial' && d < 12 && ai.state !== 'warn' && e.trust < 30) { ai.state = 'warn'; ai.t = 1.3; }
      else if (ai.temper === 'predator' && e.trust < 30 && d < 20 && ai.state !== 'aggro') { ai.aggro = true; ai.target = P; ai.state = 'aggro'; }
      else if ((ai.temper === 'friendly' || e.trust >= 40) && ai.state !== 'curious' && ai.state !== 'follow' && ai.curious <= 0) { ai.state = e.trust >= 50 ? 'follow' : 'curious'; ai.t = 8 + Math.random() * 6; }
      else if (ai.state === 'sleep') { ai.state = 'idle'; ai.t = 1; }
    }
    if (ai.curious > 0) ai.curious -= dt;
  }
  // family protection
  if (e.juvenile && ai.parent && !ai.parent.alive) ai.parent = null;
  if (d < 30 && !e.juvenile && P && ai.state !== 'aggro') for (const o of rt.ents) if (o.juvenile && o.ai.parent === e && clock.t - o.lastHit < 6 && d < 30) { ai.aggro = true; ai.target = P; ai.state = 'aggro'; pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, 'PROTECT!', '#ff9a5a'); break; }
  // predator hunting & prey fleeing
  if ((ai.state === 'idle' || ai.state === 'wander') && d < 80) {
    if (sp.prey && ai.panic <= 0 && Math.random() < dt * 0.25) { for (const o of rt.ents) if (o.kind === 'wild' && o.alive && sp.prey.includes(o.sp) && near(o, e) < 28 && !o.ball) { ai.state = 'hunt'; ai.target = o; ai.t = 12; ai.panic = 50; break; } }
    if (hab === 'land' && e.maxHp > 0 && Math.random() < dt * 2.5) for (const o of rt.ents) { if (o.kind === 'wild' && o !== e && ALL_SPECIES[o.sp].prey?.includes(e.sp) && o.ai.state === 'hunt' && near(o, e) < 16) { ai.state = 'flee'; ai.t = 3; break; } }
  }
  switch (ai.state) {
    case 'idle': {
      stop(e, dt);
      if (hab === 'air') { ai.state = 'perch'; ai.t = 4 + Math.random() * 6; break; }
      if (ai.t <= 0) {
        const r = Math.random();
        const sleepTime = (night !== !!sp.noct) && (ai.sleepy || Math.random() < 0.6);
        if (rain && !(e.types.includes('water') || e.types.includes('grass')) && !e.shelter && nearestTree(e.pos.x, e.pos.z, 40)) { ai.state = 'shelter'; ai.t = 20; e.shelter = true; }
        else if (sleepTime && hab === 'land') { ai.state = 'sleep'; ai.t = 20 + Math.random() * 20; }
        else if (r < 0.15 && sp.diet !== 'carn') { ai.state = 'eat'; ai.t = 4 + Math.random() * 4; }
        else if (r < 0.28 && (e.juvenile || ai.temper === 'friendly')) { ai.state = 'play'; ai.t = 5; }
        else { ai.state = 'wander'; const [x, z] = pickPoint(e, 14); ai.tx = x; ai.tz = z; ai.t = 8; }
      }
      break;
    }
    case 'wander': { const dd = steer(e, ai.tx, ai.tz, walk, dt); if (dd < 1 || ai.t <= 0) { ai.state = 'idle'; ai.t = 1 + Math.random() * 4; } if (e.juvenile && ai.parent) { if (near(e, ai.parent) > 7) { ai.tx = ai.parent.pos.x; ai.tz = ai.parent.pos.z; } } break; }
    case 'eat': stop(e, dt); if (Math.random() < dt * 3) fx.emit(e.pos.x + Math.sin(e.yaw) * e.radius * 1.5, e.pos.y + 0.2 * e.scale, e.pos.z + Math.cos(e.yaw) * e.radius * 1.5, 0, 1.5, 0, '#8ae860', 0.12, 0.5, 4); if (ai.t <= 0) { ai.state = 'idle'; ai.t = 1; } break;
    case 'play': { const o = rt.ents.find((q) => q !== e && q.kind === 'wild' && q.ai.group === ai.group && ai.group && q.alive); if (o) { const a = clock.t * 1.6 + e.id; steer(e, o.pos.x + Math.cos(a) * 3, o.pos.z + Math.sin(a) * 3, run * 0.7, dt, 0.3); if (Math.random() < dt * 0.8 && e.grounded) e.vel.y = 6; } else stop(e, dt); if (ai.t <= 0) { ai.state = 'idle'; ai.t = 1; } break; }
    case 'sleep': {
      stop(e, dt);
      if (Math.random() < dt * 0.7) fx.emit(e.pos.x, e.pos.y + e.height + 0.3, e.pos.z, 0.3, 0.8, 0, '#cfe0ff', 0.28, 1.4, 0);
      if (ai.t <= 0 || (night === !!sp.noct && Math.random() < dt * 0.05) || e.hp < e.maxHp) { ai.state = 'idle'; ai.t = 1; }
      break;
    }
    case 'flee': {
      let fx0 = e.pos.x * 2 - (P?.pos.x ?? e.pos.x), fz0 = e.pos.z * 2 - (P?.pos.z ?? e.pos.z);
      const buddy = rt.ents.find((o) => o.kind === 'wild' && o !== e && o.alive && o.maxHp > e.maxHp * 1.8 && (o.ai.temper === 'friendly' || o.ai.temper === 'neutral') && near(o, e) < 40);
      if (buddy && e.juvenile === false) { fx0 = buddy.pos.x; fz0 = buddy.pos.z; }
      steer(e, fx0, fz0, run, dt, 0.2);
      if (ai.t <= 0 && (d > noticeR * 1.4 || !P)) { ai.state = 'idle'; ai.t = 2; }
      if (ai.t <= 0 && ai.temper !== 'timid') { ai.state = 'idle'; ai.t = 2; }
      break;
    }
    case 'curious': {
      if (!P) { ai.state = 'idle'; break; }
      const dd = steer(e, P.pos.x, P.pos.z, walk * 1.4, dt, 4.5); if (dd < 5) face(e, P.pos.x, P.pos.z, dt);
      if (ai.t <= 0 || d > 40) { ai.state = 'idle'; ai.t = 2; ai.curious = 25; }
      if (dd < 6 && Math.random() < dt * 0.4 && e.grounded) e.vel.y = 4;
      break;
    }
    case 'follow': { if (!P) { ai.state = 'idle'; break; } steer(e, P.pos.x, P.pos.z, walk * 1.6, dt, 3.5); if (ai.t <= 0 || d > 45) { ai.state = 'idle'; ai.curious = 20; } break; }
    case 'warn': {
      stop(e, dt); if (P) face(e, P.pos.x, P.pos.z, dt, 14);
      if (Math.random() < dt * 6) fx.emit(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z, (Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 3, '#ff7a5a', 0.3, 0.5);
      if (ai.t <= 0) { if (P && d < 16) { ai.aggro = true; ai.target = P; ai.state = 'aggro'; sfxRoar(e); } else { ai.state = 'idle'; ai.t = 2; } }
      break;
    }
    case 'hunt': {
      const prey = ai.target;
      if (!prey || !prey.alive || ai.t <= 0) { ai.state = 'idle'; ai.target = null; break; }
      const dd = steer(e, prey.pos.x, prey.pos.z, run, dt, 1.4);
      if (dd < 1.8 + prey.radius && ai.atk <= 0) {
        ai.atk = 2; const dmg = Math.max(2, Math.round(e.atk * 0.8)); prey.hp -= dmg; prey.flash = 0.15; prey.ai.state = 'flee'; prey.ai.t = 4; prey.animName = 'hurt'; prey.animT = 0.3; e.animName = 'attack'; e.animT = 0.4;
        fx.burst(_v.set(prey.pos.x, prey.pos.y + prey.height * 0.5, prey.pos.z), '#ff6a5a', 8, 4, 0.2, 0.4);
        if (prey.hp <= 0) { prey.alive = false; prey.deadT = 0; ai.state = 'eat'; ai.t = 8; ai.target = null; if (prey.rid) goneMap.set(prey.rid, rt.time2 + 400); }
      }
      if (ai.atk > 0) ai.atk -= dt;
      break;
    }
    case 'shelter': { const t = nearestTree(e.pos.x, e.pos.z, 45); if (t) steer(e, t.x + 1.4, t.z, walk * 1.4, dt, 1.5); if (!rain || ai.t <= 0) { ai.state = 'idle'; e.shelter = false; ai.t = 2; } break; }
    case 'aggro': { if (!tg) { endAggro(e); break; } aggroLogic(e, dt, tg, hab); break; }
    case 'perch': { stop(e, dt); e.hoverY = 0.1; if (ai.t <= 0) { ai.state = 'fly'; const a = Math.random() * 6.28; ai.tx = ai.home.x + Math.cos(a) * 50; ai.tz = ai.home.z + Math.sin(a) * 50; ai.t = 14; e.hoverY = 7 + Math.random() * 8; } break; }
    case 'fly': {
      const dd = steer(e, ai.tx, ai.tz, walk * 2.6, dt, 3);
      if (dd < 4 || ai.t <= 0) { if (Math.random() < 0.2 && !e.juvenile) { ai.state = 'migrate'; const a = Math.random() * 6.28; ai.tx = e.pos.x + Math.cos(a) * 260; ai.tz = e.pos.z + Math.sin(a) * 260; ai.t = 60; } else { ai.state = 'perch'; ai.t = 5 + Math.random() * 8; e.hoverY = 0.1; } }
      break;
    }
    case 'migrate': { const dd = steer(e, ai.tx, ai.tz, walk * 3, dt, 6); if (dd < 8 || ai.t <= 0) { ai.home.set(e.pos.x, 0, e.pos.z); ai.state = 'perch'; ai.t = 4; } break; }
    case 'school': {
      const lead = ai.parent;
      if (lead && lead.alive && near(lead, e) > 3) steer(e, lead.pos.x + Math.sin(e.id) * 2, lead.pos.z + Math.cos(e.id) * 2, walk * 1.8, dt, 1);
      else if (ai.t <= 0) { const [x, z] = pickPoint(e, 30, true); ai.tx = x; ai.tz = z; ai.t = 8; e.hoverY = -1 - Math.random() * 6; }
      if (!lead) { steer(e, ai.tx, ai.tz, walk, dt, 2); }
      if (ai.t <= 0) ai.t = 4;
      break;
    }
  }
  if (hab === 'water' && ai.state !== 'aggro' && ai.state !== 'flee' && ai.state !== 'curious' && ai.state !== 'warn' && ai.state !== 'follow') { if (ai.state !== 'school') { ai.state = 'school'; ai.t = 0; } }
  if (hab === 'water' && ai.state === 'idle') ai.state = 'school';
}
const _v = V();
function sfxRoar(e: Ent) { fx.ring(e.pos.x, e.pos.y + 0.2, e.pos.z, '#ff5a3a', 4, 0.5); pop(e.pos.x, e.pos.y + e.height + 0.8, e.pos.z, '!!', '#ff5a5a', true); }

// ------------- enemies (Obsidian Order)
function aiEnemy(e: Ent, dt: number, P: Ent | null, d: number) {
  const ai = e.ai;
  if (e.stun > 0) { e.stun -= dt; stop(e, dt); return; }
  if (ai.atk > 0) ai.atk -= dt;
  if (ai.dodge > 0) ai.dodge -= dt;
  const sneakMul = pl.sneak ? 0.35 : 1;
  let tg: Ent | null = null;
  let best = 40;
  const intimidated = !!P && P.alive && ALL_SPECIES[P.sp]?.ability === 'intimidate' && near(P, e) < 14;
  if (ai.aggro || (P && d < 30 * sneakMul * (intimidated ? 0.5 : 1))) {
    if (P && P.alive && hostile(e, P) && d < best) { best = d; tg = P; }
    if (!tg || e.sp === 'hunter' || e.sp === 'commander' || ai.aggro) for (const o of rt.ents) { if (!o.alive || !hostile(e, o) || o.kind === 'hurt' || o.ball) continue; const dd = near(e, o); if (dd < best) { best = dd; tg = o; } }
  }
  if (!tg && rt.siege) { steer(e, SANCT_POS[0], SANCT_POS[1], 5.5, dt, 8); ai.aggro = true; return; }
  if (!tg) {
    // patrol
    if (ai.state !== 'patrol') { ai.state = 'patrol'; ai.t = 2; }
    ai.t -= dt;
    if (ai.t <= 0) { const a = Math.random() * 6.28, r = Math.random() * 8; ai.tx = ai.home.x + Math.cos(a) * r; ai.tz = ai.home.z + Math.sin(a) * r; ai.t = 3 + Math.random() * 4; }
    steer(e, ai.tx, ai.tz, 1.6, dt, 1); if (ai.aggro && !tg) ai.aggro = false;
    return;
  }
  if (!ai.aggro) { ai.aggro = true; pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true); for (const o of rt.ents) if (o.campId === e.campId && o !== e && o.kind === 'enemy' && near(o, e) < 45) { o.ai.aggro = true; } }
  ai.state = 'engage';
  const role = e.sp, dT = near(e, tg);
  // Nearby squad members share an attack budget rather than stacking every windup.
  let windups = 0;
  for (const other of rt.ents) {
    if (other === e || !other.alive || other.team !== e.team || other.kind !== 'enemy') continue;
    const dx = e.pos.x - other.pos.x, dz = e.pos.z - other.pos.z, dd = Math.hypot(dx, dz);
    if (dd < 18 && other.ai.tele) windups++;
    if (dd < 1.8) { const k = (1.8 - dd) * dt * 4; e.knock.x += (dd > 0.01 ? dx / dd : Math.cos(e.id)) * k; e.knock.z += (dd > 0.01 ? dz / dd : Math.sin(e.id)) * k; }
  }
  if (!ai.tele && ai.atk <= 0 && !mayCommitAttack(windups)) ai.atk = 0.25;

  const pt = P ?? tg;
  // adapt to the player's type
  if (clock.t > ai.adaptT) { ai.adaptT = clock.t + 4; ai.adaptType = counterType(pt.types); }
  // dodge incoming
  if (ai.dodge <= 0 && role !== 'mech') {
    for (const p of rt.projs) {
      if (p.team !== 'player' || p.life <= 0) continue;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, dd = Math.hypot(dx, dz);
      if (dd < 9 && (p.vel.x * dx + p.vel.z * dz) / (dd * p.vel.length() + 0.01) > 0.8 && Math.random() < 0.55) {
        ai.dodge = 2.8; const s = Math.random() < 0.5 ? 1 : -1; e.knock.x += -p.vel.z / p.vel.length() * 15 * s; e.knock.z += p.vel.x / p.vel.length() * 15 * s; fx.burst(_v.set(e.pos.x, e.pos.y + 1, e.pos.z), '#ffffff', 6, 3, 0.2, 0.3); e.animName = 'roll'; e.animT = 0.3; break;
      }
    }
  }
  const run = role === 'hunter' ? 6.5 : role === 'mech' ? 3.6 : 5.5;
  if (ai.tele) {
    ai.tele.t += dt; stop(e, dt); face(e, tg.pos.x, tg.pos.z, dt, 12);
    e.m.flash(Math.sin(clock.t * 30) * 0.25 + 0.3);
    if (ai.tele.move === 'stomp' && Math.random() < dt * 30) fx.ring(e.pos.x, e.pos.y + 0.2, e.pos.z, '#ff4a4a', 6 * (ai.tele.t / ai.tele.dur), 0.2);
    if (ai.tele.t >= ai.tele.dur) {
      e.m.flash(0);
      const id = ai.tele.move;
      let mv: Move;
      if (id === 'net') mv = { ...MOVES.net, type: ai.adaptType, power: MOVES.net.power + e.level * 0.6 };
      else if (id === 'baton') mv = MOVES.baton;
      else mv = ENEMY_MOVES[id] ?? MOVES.baton;
      execMove(e, mv, tg); ai.tele = null; ai.atk = (mv.cd + 0.6) * (0.9 + Math.random() * 0.5);
      if (id === 'stomp') ai.atk += 1.2;
    }
    return;
  }
  const side = (px: number, pz: number, k: number) => steer(e, e.pos.x + px * k, e.pos.z + pz * k, run * 0.6, dt, 0);
  const px = -(tg.pos.z - e.pos.z) / (dT || 1), pz = (tg.pos.x - e.pos.x) / (dT || 1);
  if (role === 'grunt') {
    if (dT > 16) steer(e, tg.pos.x, tg.pos.z, run, dt, 12);
    else if (dT < 7) steer(e, e.pos.x * 2 - tg.pos.x, e.pos.z * 2 - tg.pos.z, run * 0.8, dt, 0);
    else { side(px, pz, ai.strafe * 3); face(e, tg.pos.x, tg.pos.z, dt); if (Math.random() < dt * 0.35) ai.strafe *= -1; }
    if (ai.atk <= 0) { if (dT < 3.2) startTele(e, MOVES.baton, tg, 0.45), ai.tele!.move = 'baton'; else if (dT < 26) { startTele(e, MOVES.net, tg, 0.7); ai.tele!.move = 'net'; } }
  } else if (role === 'hunter') {
    if (dT > 2.6) { const flank = flankingPoint(e.id, e.pos.x, e.pos.z, tg.pos.x, tg.pos.z); steer(e, flank.x, flank.z, run, dt, 0.4); } else { stop(e, dt); face(e, tg.pos.x, tg.pos.z, dt); }
    if (ai.atk <= 0 && dT < 3.6) { startTele(e, MOVES.baton, tg, 0.45); ai.tele!.move = 'baton'; }
    else if (ai.atk <= 0 && dT > 6 && dT < 16 && Math.random() < dt * 2) { startTele(e, ENEMY_MOVES.shock, tg, 0.6); ai.tele!.move = 'shock'; }
  } else if (role === 'mech') {
    if (dT > 5) steer(e, tg.pos.x, tg.pos.z, run, dt, 4); else { stop(e, dt); face(e, tg.pos.x, tg.pos.z, dt, 3); }
    if (ai.atk <= 0) { if (dT < 6.5) { startTele(e, ENEMY_MOVES.stomp, tg, 0.95); ai.tele!.move = 'stomp'; } else if (dT < 34) { startTele(e, ENEMY_MOVES.missile, tg, 0.8); ai.tele!.move = 'missile'; } }
  } else {
    if (dT > 6) steer(e, tg.pos.x, tg.pos.z, run, dt, 5); else stop(e, dt);
    if (ai.atk <= 0 && dT < 30) { startTele(e, MOVES.net, tg, 0.6); ai.tele!.move = 'net'; }
  }
}

// ------------- allies (sanctuary defenders / siege)
export function aiAlly(e: Ent, dt: number, P: Ent | null, d: number) {
  const ai = e.ai, mon = e.mon;
  if (e.stun > 0) { e.stun -= dt; stop(e, dt); return; }
  if (ai.atk > 0) ai.atk -= dt;
  let tg: Ent | null = null, best = 42;
  for (const o of rt.ents) { if (!o.alive || !hostile(e, o) || o.ball || o.kind === 'hurt') continue; const dd = near(e, o); if (dd < best) { best = dd; tg = o; } }
  const run = 6 + e.spd * 0.06;
  if (e.shelter) { steer(e, SANCT_POS[0] + Math.cos(e.id) * 6, SANCT_POS[1] + Math.sin(e.id) * 6, run, dt, 1.5); return; }
  if (!tg) { if (P && d > 9) steer(e, P.pos.x + Math.cos(e.id) * 4, P.pos.z + Math.sin(e.id) * 4, run, dt, 5); else stop(e, dt); return; }
  const moves = (mon?.moves ?? []).filter((m) => m && MOVES[m] && !MOVES[m].ult && MOVES[m].kind !== 'self');
  const ids = moves.length ? moves : (ALL_SPECIES[e.sp].mv ?? ['tackle']);
  const mv = MOVES[ids[(ai.special) % ids.length]] ?? MOVES.tackle;
  const melee = mv.kind === 'melee' || mv.kind === 'dash';
  const reach = melee ? mv.range + tg.radius : Math.min(mv.range * 0.6, 14);
  const dT = near(e, tg);
  if (dT > reach) steer(e, tg.pos.x, tg.pos.z, run, dt, reach * 0.8);
  else { stop(e, dt); face(e, tg.pos.x, tg.pos.z, dt, 12); }
  if (dT < reach + 1 && ai.atk <= 0) {
    execMove(e, mv, tg, { mult: 0.9 }); ai.atk = mv.cd * 1.1 + 0.4; ai.special++;
    if (e.mon && e.mon.moves[3] && Math.random() < 0.12 && foes(e, 14).length >= 3) { /* ultimates are player-only */ }
  }
}

// ------------- sanctuary residents
function habitatDome(sp: Species): number {
  if (sp.hab === 'water' || sp.types.includes('water')) return 2;
  if (sp.types.includes('rock') || sp.types.includes('fire') || sp.types.includes('steel') || sp.types.includes('ground')) return 3;
  if (sp.hab === 'air' || sp.types.includes('flying')) return 4;
  if (sp.types.includes('grass') || sp.types.includes('bug')) return 0;
  return 1;
}
function aiSanct(e: Ent, dt: number, P: Ent | null, d: number) {
  const ai = e.ai, sp = ALL_SPECIES[e.sp], mon = e.mon;
  ai.t -= dt;
  const dm = e.sanctDome >= 0 ? e.sanctDome : 1; const [cx, cz] = domePos(dm);
  const night = rt.time > 19.5 || rt.time < 5.2;
  const water = dm === 2 && (sp.hab === 'water' || sp.types.includes('water')) && sp.hab !== 'air';
  const air = sp.hab === 'air' || (sp.types.includes('flying') && dm === 4);
  e.flying = air && ai.state !== 'sleep'; e.swimming = water;
  e.sleeping = ai.state === 'sleep';
  const walk = walkSp(e) * 0.9;
  if (e.shelter) { steer(e, SANCT_POS[0] + Math.cos(e.id * 2) * 7, SANCT_POS[1] + Math.sin(e.id * 2) * 7, walk * 3, dt, 1); return; }
  if (P && d < 14 && ai.state !== 'sleep' && (mon?.fr ?? 50) > 30) { ai.state = 'greet'; ai.t = 3; }
  switch (ai.state) {
    case 'greet': { const dd = steer(e, P!.pos.x, P!.pos.z, walk * 1.6, dt, 3.5); if (dd < 4.5) { face(e, P!.pos.x, P!.pos.z, dt); if (Math.random() < dt * 0.5 && e.grounded) e.vel.y = 5; } if (ai.t <= 0 || d > 20) { ai.state = 'idle'; ai.t = 2; } break; }
    case 'wander': { const dd = steer(e, ai.tx, ai.tz, walk, dt, 1); if (dd < 1.2 || ai.t <= 0) { ai.state = 'idle'; ai.t = 1 + Math.random() * 4; } break; }
    case 'play': { const o = rt.ents.find((q) => q !== e && q.kind === 'sanct' && q.alive && q.sanctDome === e.sanctDome); if (o) { const a = clock.t * 1.5 + e.id; steer(e, o.pos.x + Math.cos(a) * 3, o.pos.z + Math.sin(a) * 3, walk * 1.8, dt, 0.5); if (Math.random() < dt && e.grounded && !air && !water) e.vel.y = 6; } if (ai.t <= 0) { ai.state = 'idle'; ai.t = 1; } break; }
    case 'eat': stop(e, dt); if (Math.random() < dt * 2) fx.emit(e.pos.x, e.pos.y + 0.4, e.pos.z, 0, 1.5, 0, '#ff9ac8', 0.15, 0.7, 3); if (ai.t <= 0) { ai.state = 'idle'; ai.t = 1; } break;
    case 'sleep': stop(e, dt); if (Math.random() < dt * 0.6) fx.emit(e.pos.x, e.pos.y + e.height + 0.3, e.pos.z, 0.3, 0.8, 0, '#cfe0ff', 0.3, 1.4, 0); if (ai.t <= 0 || night === !!sp.noct) { ai.state = 'idle'; ai.t = 1; } break;
    default: {
      stop(e, dt);
      if (ai.t <= 0) {
        const r = Math.random();
        if ((night !== !!sp.noct) && !water && r < 0.55) { ai.state = 'sleep'; ai.t = 30; }
        else if (r < 0.2) { ai.state = 'eat'; ai.t = 4; } else if (r < 0.4) { ai.state = 'play'; ai.t = 6; }
        else { ai.state = 'wander'; const a = Math.random() * 6.28, rr = Math.random() * (DOME_R - 4); ai.tx = cx + Math.cos(a) * rr; ai.tz = cz + Math.sin(a) * rr; ai.t = 8; if (water) { ai.tx = cx + Math.cos(a) * Math.random() * 7; ai.tz = cz + Math.sin(a) * Math.random() * 7; } }
      }
    }
  }
  // keep inside dome
  const dx = e.pos.x - cx, dz = e.pos.z - cz, dl = Math.hypot(dx, dz);
  if (dl > DOME_R - 2 && ai.state !== 'greet') { e.vel.x -= (dx / dl) * 6 * dt * 10; e.vel.z -= (dz / dl) * 6 * dt * 10; if (dl > DOME_R + 1) { e.pos.x = cx + (dx / dl) * (DOME_R - 1); e.pos.z = cz + (dz / dl) * (DOME_R - 1); } }
  e.hoverY = air ? 3 + Math.sin(clock.t + e.id) * 1.5 : 0;
}

function aiNpc(e: Ent, dt: number, P: Ent | null, d: number) {
  const ai = e.ai; ai.t -= dt;
  if (P && d < 6) { stop(e, dt); face(e, P.pos.x, P.pos.z, dt, 5); return; }
  const w = ai.group;
  if (w <= 0) { stop(e, dt); return; }
  if (ai.state === 'idle' && ai.t <= 0) { ai.state = 'wander'; const a = Math.random() * 6.28; ai.tx = ai.home.x + Math.cos(a) * w * Math.random(); ai.tz = ai.home.z + Math.sin(a) * w * Math.random(); ai.t = 6; }
  else if (ai.state === 'wander') { if (steer(e, ai.tx, ai.tz, 1.5, dt, 0.8) < 1 || ai.t <= 0) { ai.state = 'idle'; ai.t = 2 + Math.random() * 6; } }
  else stop(e, dt);
}

// --------------------------------------------------------------------------- update loop
const goneMap = new Map<string, number>();
export function updateEnts(dt: number) {
  const P = rt.player;
  const vis = QUAL[rt.quality].fog + 40;
  for (let i = rt.ents.length - 1; i >= 0; i--) {
    const e = rt.ents[i];
    if (e.kind === 'player') continue;
    const d = P ? near(e, P) : 0;
    e.lod = d < 70 ? 0 : d < 180 ? 1 : 2;
    if (!e.alive) {
      e.deadT += dt;
      const k = Math.min(1, e.deadT / 0.9);
      if (e.isHuman) e.m.group.rotation.x = -k * 1.4; else { e.m.group.scale.setScalar(Math.max(0.01, e.scale * (1 - Math.max(0, e.deadT - 0.5) * 2))); }
      e.m.group.position.set(e.pos.x, e.pos.y - (e.isHuman ? 0 : k * 0.3), e.pos.z); e.m.mixer.update(dt * 0.3);
      if (e.deadT > 1.6 || (e.kind === 'decoy' && e.deadT > 0.5)) removeEnt(e);
      continue;
    }
    e.vy0 += dt;
    const step = e.lod === 0 ? 0 : e.lod === 1 ? 0.12 : 0.6;
    const visible = d < vis;
    e.m.group.visible = visible && !e.ball;
    if (e.vy0 < step) { if (visible && e.lod < 2) syncVisual(e, dt); continue; }
    const dtE = Math.min(e.vy0, 0.7); e.vy0 = 0;
    if (e.animT > 0) e.animT -= dtE;
    if (e.inCage || e.kind === 'captive' || e.kind === 'root') { stop(e, dtE); syncVisual(e, dt); continue; }
    switch (e.kind) {
      case 'wild': aiWild(e, dtE, P && P.alive ? P : null, d); break;
      case 'enemy': aiEnemy(e, dtE, P && P.alive ? P : null, d); break;
      case 'sanct': aiSanct(e, dtE, P && P.alive ? P : null, d); break;
      case 'ally': aiAlly(e, dtE, P && P.alive ? P : null, d); break;
      case 'npc': aiNpc(e, dtE, P, d); break;
      case 'hurt': break;
      case 'decoy': break;
      default: break;
    }
    if (e.kind === 'boss') continue; // boss.ts drives its own movement
    const hab = ALL_SPECIES[e.sp]?.hab;
    const mode = e.kind === 'wild' && hab === 'air' && e.flying ? 'air' : e.kind === 'wild' && hab === 'water' ? 'water' : e.kind === 'sanct' && e.flying ? 'air' : e.kind === 'sanct' && e.swimming ? 'land' : e.kind === 'wild' && hab === 'air' ? 'land' : 'land';
    integrate(e, dtE, mode, e.lod === 0 && e.kind !== 'decoy');
    if (e.kind === 'sanct' && e.swimming) e.pos.y = Math.max(heightAt(e.pos.x, e.pos.z) + 0.35, WATER_Y + waveAt(e.pos.x, e.pos.z, rt.time2) - 0.25);
    if (e.kind === 'wild' && hab === 'air' && !e.flying) e.pos.y = Math.max(e.pos.y, heightAt(e.pos.x, e.pos.z));
    if (visible && e.lod < 2) syncVisual(e, dtE);
  }
}

const SPIN = /^spin/;
export function syncVisual(e: Ent, dt: number) {
  const m = e.m;
  m.group.position.set(e.pos.x, e.pos.y + (e.kind === 'wild' && ALL_SPECIES[e.sp]?.hab === 'water' ? 0 : 0), e.pos.z);
  m.group.rotation.y = e.yaw;
  // animation selection
  const sp = Math.hypot(e.vel.x + e.knock.x, e.vel.z + e.knock.z);
  let a = 'idle', speed = 1;
  if (e.animT > 0 && e.animName) a = e.animName;
  else if (e.sleeping) a = 'sleep';
  else if (e.kind === 'hurt') a = 'sleep';
  else if (e.flying) a = 'fly';
  else if (e.swimming || (e.kind === 'wild' && ALL_SPECIES[e.sp]?.hab === 'water')) a = sp > 0.3 || ALL_SPECIES[e.sp]?.hab === 'water' ? 'swim' : 'idle';
  else if (e.inCage) a = 'idle';
  else if (sp > walkSp(e) * 1.5) { a = 'run'; speed = Math.min(1.6, sp / (walkSp(e) * 2.2)); }
  else if (sp > 0.4) { a = 'walk'; speed = Math.min(1.5, sp / walkSp(e) + 0.2); }
  if (e.kind === 'enemy' && sp > 0.4) { a = sp > 4 ? 'run' : 'walk'; speed = Math.max(0.6, sp / 5); }
  if (e.kind === 'npc' && sp > 0.3) { a = 'walk'; speed = 0.8; }
  if (e.kind === 'npc' && sp <= 0.3) a = 'idle';
  m.play(a, 0.15, speed);
  m.mixer.update(dt);
  for (const f of m.flames) { if (SPIN.test(f.name)) f.rotation.z += dt * 8; else { const k = 1 + Math.sin(clock.t * 18 + f.id) * 0.18; f.scale.set(k, 1 + Math.sin(clock.t * 23 + f.id) * 0.25, k); } }
  if (e.flash > 0) m.flash(0.6); else if (e.kind !== 'enemy' || !e.ai.tele) m.flash(0);
  if (e.ai.tele && e.kind !== 'enemy') m.flash(Math.sin(clock.t * 30) * 0.2 + 0.35);
  if (e.status) m.flash(0.15);
}

// --------------------------------------------------------------------------- spawning
export const goneRid = goneMap;
const spawnedChunks = new Map<string, Ent[]>();
const spawnSeed = (cx: number, cz: number) => ((cx * 73856093) ^ (cz * 19349663)) >>> 0;

function pickSpecies(rng: () => number, regionId: string, water: boolean, biome: string): Species | null {
  const c = WILD.filter((s) => s.reg?.includes(regionId) && (water ? s.hab === 'water' : s.hab !== 'water') && (!s.bio || s.bio.includes(biome)) && RARITY_W[s.rar ?? 'common'] > 0);
  if (!c.length) return null;
  const tot = c.reduce((a, s) => a + RARITY_W[s.rar ?? 'common'], 0);
  let r = rng() * tot;
  for (const s of c) { r -= RARITY_W[s.rar ?? 'common']; if (r <= 0) return s; }
  return c[0];
}
function spawnChunk(cx: number, cz: number, key: string) {
  const rng = mulberry32(spawnSeed(cx, cz));
  const list: Ent[] = [];
  const ng = 1 + Math.floor(rng() * 3);
  for (let g = 0; g < ng; g++) {
    const x = cx * CH + rng() * CH, z = cz * CH + rng() * CH, h = heightAt(x, z);
    const reg = regionAt(x, z);
    if (reg.id === 'sanctuary') continue;
    const water = h < -2.5;
    if (!water && h < 1.0) continue;
    const biome = biomeAt(x, z, h);
    const sp = pickSpecies(rng, reg.id, water, biome);
    if (!sp) continue;
    if (Math.hypot(x - REGION_BY_ID.verdant.c[0], z - 20) < 28) continue;
    const gs = sp.grp ? sp.grp[0] + Math.floor(rng() * (sp.grp[1] - sp.grp[0] + 1)) : 1;
    const lv0 = reg.lv[0] + Math.floor(rng() * (reg.lv[1] - reg.lv[0] + 1)) + (sp.rar === 'rare' ? 2 : sp.rar === 'special' ? 4 : 0);
    const family = gs >= 2 && sp.hab !== 'water' && rng() < 0.35;
    const gid = Math.floor(rng() * 1e6) + 1;
    let first: Ent | null = null;
    for (let i = 0; i < gs; i++) {
      const rid = `${key}:${g}:${i}`;
      if ((goneMap.get(rid) ?? 0) > rt.time2) continue;
      const ox = (rng() - 0.5) * 8, oz = (rng() - 0.5) * 8;
      const px = x + ox, pz = z + oz;
      const hh = heightAt(px, pz);
      if (water ? hh > -2 : hh < 0.6) continue;
      const juv = family && i > 0;
      const e = makeCreature(sp.id, Math.max(1, lv0 + (juv ? -2 : i === 0 && family ? 1 : 0)), { pos: new THREE.Vector3(px, 0, pz), juvenile: juv, rid });
      e.ai.group = gid; e.chunkKey = key;
      if (juv && first) e.ai.parent = first;
      if (water && first) { e.ai.parent = first; e.ai.state = 'school'; }
      if (!first) first = e;
      if (sp.hab === 'air') { e.hoverY = 6 + rng() * 8; e.ai.state = rng() < 0.5 ? 'fly' : 'perch'; e.ai.tx = x + (rng() - 0.5) * 60; e.ai.tz = z + (rng() - 0.5) * 60; e.ai.t = 10; }
      if (sp.id === 'snorlax' || (rng() < 0.12 && sp.hab === 'land')) { e.ai.state = 'sleep'; e.ai.t = 30; }
      list.push(e);
    }
  }
  spawnedChunks.set(key, list);
}
let spawnTimer = 0;
export function updateSpawns(dt: number) {
  spawnTimer -= dt;
  if (spawnTimer > 0) return;
  spawnTimer = 0.35;
  const cap = QUAL[rt.quality].pop * 4;
  for (const [key, list] of [...spawnedChunks]) {
    const ch = chunkManager.chunks.get(key);
    if (!ch || ch.lod > 0) {
      for (const e of list) if (rt.ents.includes(e) && !e.ball && !(e.ai.state === 'aggro')) removeEnt(e);
      spawnedChunks.delete(key);
    } else {
      for (let i = list.length - 1; i >= 0; i--) if (!rt.ents.includes(list[i])) list.splice(i, 1);
    }
  }
  const wildCount = rt.ents.filter((e) => e.kind === 'wild').length;
  if (wildCount > cap) return;
  for (const [key, ch] of chunkManager.chunks) {
    if (ch.lod !== 0 || spawnedChunks.has(key)) continue;
    spawnChunk(ch.cx, ch.cz, key);
    break;
  }
}
export function clearWorldEnts() {
  for (const e of [...rt.ents]) if (e.kind !== 'player') removeEnt(e);
  spawnedChunks.clear();
  clearCaveEnts();
}

// ------------- camps, NPCs, rescues
interface NpcDef { id: string; name: string; model: string; x: number; z: number; wander: number }
const bPos = (id: string, dz = 6): [number, number] => { const b = BUILDINGS.find((q) => q.id === id); return b ? [b.x, b.z + b.hd + dz] : [0, 0]; };
export const NPC_DEFS: NpcDef[] = (() => {
  const L: NpcDef[] = [
    { id: 'elder', name: 'Elder Mossa', model: 'npc_sage', x: -9, z: 30, wander: 0 },
    { id: 'farmer', name: 'Farmer Hale', model: 'npc_farmer', x: -48, z: 226, wander: 4 },
    { id: 'child', name: 'Tomo', model: 'npc_child', x: -70, z: 244, wander: 6 },
    { id: 'tutor1', name: 'Tutor Maple', model: 'npc_tutor', x: -52, z: 248, wander: 0 },
    { id: 'ranger', name: 'Ranger Cole', model: 'npc_ranger', x: 438, z: 44, wander: 3 },
    { id: 'fisher', name: 'Old Brine', model: 'npc_fisher', x: -22, z: 650, wander: 3 },
    { id: 'sage', name: 'Sky Sage Orin', model: 'npc_sage', x: 56, z: -470, wander: 0 },
    { id: 'mayor', name: 'Mayor Elara', model: 'npc_mayor', x: -581, z: 451, wander: 0 },
    { id: 'pip', name: 'Pip', model: 'npc_pip', x: -619, z: 451, wander: 3 },
    { id: 'dara', name: 'Dara', model: 'npc_dara', x: -543, z: 451, wander: 2 },
    { id: 'moss', name: 'Old Moss', model: 'npc_moss', x: -581, z: 489, wander: 2 },
    { id: 'prof', name: 'Dr. Aria', model: 'npc_scientist', x: -581, z: 413, wander: 0 },
    { id: 'tutor2', name: 'Tutor Volt', model: 'npc_tutor', x: -619, z: 413, wander: 0 },
    { id: 'v1', name: 'Villager', model: 'npc_v1', x: -50, z: 215, wander: 12 }, { id: 'v2', name: 'Villager', model: 'npc_v2', x: -72, z: 222, wander: 12 },
    { id: 'v3', name: 'Villager', model: 'npc_v3', x: 452, z: 22, wander: 10 }, { id: 'v4', name: 'Villager', model: 'npc_v1', x: -38, z: 632, wander: 10 },
    { id: 'v5', name: 'Citizen', model: 'npc_v2', x: -543, z: 413, wander: 6 }, { id: 'v6', name: 'Citizen', model: 'npc_v3', x: -619, z: 489, wander: 6 },
  ];
  for (const [id, name, model] of [['brookside_0', 'Nurse Joy', 'npc_nurse'], ['cinder_0', 'Nurse Joy', 'npc_nurse'], ['coralia_0', 'Nurse Joy', 'npc_nurse'], ['b_-1_0', 'Nurse Joy', 'npc_nurse']] as const) {
    const [x, z] = id.startsWith('b_') ? [-619, 470 + 19] : bPos(id);
    L.push({ id: 'nurse:' + id, name, model, x, z, wander: 0 });
  }
  // Phase 2 settlements: care, trade and local residents
  for (const v of VILLAGES) {
    const nid = 'nurse:' + v.id + '_0';
    if (!L.some((q) => q.id === nid)) {
      const [x, z] = bPos(v.id + '_0');
      L.push({ id: nid, name: 'Nurse Joy', model: 'npc_nurse', x, z, wander: 0 });
    }
    const cid = 'clerk:' + v.id;
    if (!L.some((q) => q.id === cid)) {
      const [x, z] = bPos(v.id + '_1');
      L.push({ id: cid, name: 'Shopkeeper', model: 'npc_clerk', x, z, wander: 0 });
    }
    for (let k = 0; k < 2; k++) {
      const wid = v.id + '_v' + k;
      if (!L.some((q) => q.id === wid)) L.push({ id: wid, name: 'Villager', model: k ? 'npc_v2' : 'npc_v1', x: v.x + (k ? 8 : -8), z: v.z + (k ? 6 : -6), wander: 10 });
    }
  }
  const [sx, sz] = bPos('coralia_1'); L.push({ id: 'clerk:port', name: 'Shopkeeper', model: 'npc_clerk', x: sx, z: sz, wander: 0 });
  L.push({ id: 'clerk:metro', name: 'Shopkeeper', model: 'npc_clerk', x: -543, z: 489, wander: 0 });
  return L;
})();
export const HURT_DEFS = [
  { id: 'skitty', sp: 'skitty', x: -108, z: 302, level: 4, quest: 's_skitty' },
  { id: 'numel', sp: 'numel', x: 468, z: 118, level: 9, quest: 's_injured' },
];
const npcEnts = new Map<string, Ent>();
const campEnts = new Map<string, Ent[]>();
const hurtEnts = new Map<string, Ent>();

export function campLevel(c: Camp) { const r = REGION_BY_ID[c.region]; return r.lv[0] + Math.round(c.tier * 1.5) + (c.boss ? 1 : 0); }
export function spawnCamp(c: Camp) {
  const gs = useGame.getState();
  const cs = (rt.campState[c.id] ??= { alive: c.units.map(() => true), spawned: false });
  const list: Ent[] = [];
  const cleared = gs.cleared.includes(c.id);
  if (!cleared) {
    c.units.forEach((u, i) => {
      if (!cs.alive[i]) return;
      const a = (i / c.units.length) * Math.PI * 2 + 0.4, r = 6 + (i % 2) * 3;
      const e = makeHuman(u, campLevel(c) + (u === 'mech' ? 1 : 0), new THREE.Vector3(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r), { campId: c.id, rid: `${c.id}:${i}` });
      list.push(e);
    });
  }
  if (c.captive && !gs.freed.includes(c.id)) {
    const e = makeCreature(c.captive, c.story ? 5 : Math.max(3, campLevel(c) - 2), { pos: new THREE.Vector3(c.x, 0, c.z), kind: 'captive', team: 'neutral' });
    e.inCage = true; e.captiveOf = c.id; e.m.group.scale.setScalar(ALL_SPECIES[c.captive].model.t === 'play' ? 0.9 : e.scale * 0.8); e.ai.state = 'idle'; e.name = ALL_SPECIES[c.captive].name; e.sp = c.captive;
    list.push(e);
  }
  campEnts.set(c.id, list); cs.spawned = true;
}
export function despawnCamp(c: Camp) {
  for (const e of campEnts.get(c.id) ?? []) if (rt.ents.includes(e)) removeEnt(e);
  campEnts.delete(c.id);
  const cs = rt.campState[c.id]; if (cs) cs.spawned = false;
}
let siteTimer = 0;
export function updateSites(dt: number) {
  siteTimer -= dt; if (siteTimer > 0) return; siteTimer = 0.8;
  const P = rt.player; if (!P) return;
  const gs = useGame.getState();
  if (rt.siege) return;
  for (const c of CAMPS) {
    const d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z);
    const spawned = campEnts.has(c.id);
    if (!spawned && d < 150 && (!gs.cleared.includes(c.id) || (c.captive && !gs.freed.includes(c.id)))) spawnCamp(c);
    else if (spawned && d > 240) { const live = campEnts.get(c.id)!.some((e) => e.kind === 'enemy' && e.ai.aggro && e.alive); if (!live) despawnCamp(c); }
  }
  for (const n of NPC_DEFS) {
    const d = Math.hypot(P.pos.x - n.x, P.pos.z - n.z), have = npcEnts.get(n.id);
    if (!have && d < 130) npcEnts.set(n.id, makeNpc(n.id, n.name, n.model, new THREE.Vector3(n.x, 0, n.z), n.wander));
    else if (have && (d > 200 || !rt.ents.includes(have))) { if (rt.ents.includes(have)) removeEnt(have); npcEnts.delete(n.id); }
  }
  for (const h of HURT_DEFS) {
    const d = Math.hypot(P.pos.x - h.x, P.pos.z - h.z), have = hurtEnts.get(h.id);
    const done = gs.flags['rescued_' + h.id];
    if (!have && d < 120 && !done) {
      const e = makeCreature(h.sp, h.level, { pos: new THREE.Vector3(h.x, 0, h.z), kind: 'hurt', team: 'neutral' });
      e.npcId = h.id; e.hp = Math.floor(e.maxHp * 0.2); e.name = 'Injured ' + ALL_SPECIES[h.sp].name; e.ai.state = 'sleep'; e.sleeping = true; hurtEnts.set(h.id, e);
    } else if (have && (d > 200 || done || !rt.ents.includes(have))) { if (rt.ents.includes(have)) removeEnt(have); hurtEnts.delete(h.id); }
  }
}
export function resetSites() { npcEnts.clear(); campEnts.clear(); hurtEnts.clear(); rt.campState = {}; goneMap.clear(); }

// --------------------------------------------------------------------------- sanctuary residents
const residentEnts = new Map<string, Ent>();
let sanctTimer = 0;
export function updateSanctuary(dt: number) {
  sanctTimer -= dt; if (sanctTimer > 0) return; sanctTimer = 1;
  const P = rt.player; if (!P) return;
  const d = Math.hypot(P.pos.x - SANCT_POS[0], P.pos.z - SANCT_POS[1]);
  const gs = useGame.getState();
  if (d > 190 || rt.siege) { if (!rt.siege) { for (const [, e] of residentEnts) if (rt.ents.includes(e)) removeEnt(e); residentEnts.clear(); } return; }
  const want = new Set<string>();
  for (const uid of gs.residents) want.add(uid);
  for (const u of gs.teamSlots) { if (!u || u === gs.activeUid) continue; const m = gs.mons[u]; if (m?.orig) want.add(u); }
  for (const [uid, e] of residentEnts) if (!want.has(uid) || !rt.ents.includes(e)) { if (rt.ents.includes(e)) removeEnt(e); residentEnts.delete(uid); }
  for (const uid of want) {
    if (residentEnts.has(uid)) continue;
    const mon = gs.mons[uid]; if (!mon) continue;
    spawnResident(mon);
  }
}
export function spawnResident(mon: Mon, pos?: THREE.Vector3, kind: 'sanct' | 'ally' = 'sanct') {
  const sp = ALL_SPECIES[mon.sp];
  const dm = habitatDome(sp);
  const [cx, cz] = domePos(dm);
  const a = Math.random() * 6.28, r = Math.random() * (DOME_R - 6);
  const p = pos ?? new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
  const e = makeCreature(mon.sp, mon.level, { pos: p, kind, team: kind === 'ally' ? 'player' : 'sanct' });
  e.mon = mon; e.sanctDome = dm; e.name = mon.nick ?? sp.name; e.hp = mon.hp; e.maxHp = maxHpOf(mon); e.ai.temper = 'friendly'; e.ai.home.set(cx, 0, cz);
  if (mon.orig) { const st = statsFor(mon.sp, mon.level); e.atk = st.atk; e.def = st.def; e.spd = st.spd; e.maxHp = st.hp; }
  if (sp.hab === 'water' && dm === 2) e.swimming = true;
  residentEnts.set(mon.uid, e);
  return e;
}
export function getResident(uid: string) { return residentEnts.get(uid); }
export function allResidentEnts() { return residentEnts; }
export function clearResidents() { for (const [, e] of residentEnts) if (rt.ents.includes(e)) removeEnt(e); residentEnts.clear(); }
const caveEnts = new Set<Ent>();
let caveSpawnTimer = 0;
let caveSpawnedFor = '';
export function updateCaveSpawns(dt: number) {
  const gs = useGame.getState();
  const cave = gs.cave ? CAVE_BY_ID[gs.cave] : null;
  if (caveSpawnedFor && caveSpawnedFor !== (cave?.id ?? '')) {
    for (const e of caveEnts) if (rt.ents.includes(e)) removeEnt(e);
    caveEnts.clear(); caveSpawnedFor = '';
  }
  if (!cave) return;
  caveSpawnedFor = cave.id;
  caveSpawnTimer -= dt; if (caveSpawnTimer > 0) return; caveSpawnTimer = 2;
  for (const e of [...caveEnts]) if (!rt.ents.includes(e)) caveEnts.delete(e);
  if (caveEnts.size >= 4) return;
  const sp = cave.species[Math.floor(Math.random() * cave.species.length)];
  if (!ALL_SPECIES[sp]) return;
  const a = Math.random() * 6.28, r = 16 + Math.random() * (cave.radius - 24);
  const e = makeCreature(sp, 12 + Math.floor(Math.random() * 6), { pos: new THREE.Vector3(cave.interior[0] + Math.cos(a) * r, cave.floorY, cave.interior[1] + Math.sin(a) * r) });
  e.pos.y = cave.floorY + 1; e.ai.home.y = cave.floorY + 1; e.ai.t = 1;
  caveEnts.add(e);
}
export function clearCaveEnts() { for (const e of caveEnts) if (rt.ents.includes(e)) removeEnt(e); caveEnts.clear(); caveSpawnedFor = ''; }

void aimFor; void hurt; void SANCT_DOMES; void hooks; void ORIGINALS;
