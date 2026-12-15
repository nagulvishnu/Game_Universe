import { EncounterEpochs } from '../data/tactics';
import * as THREE from 'three';
import { rt, Ent, removeEnt } from '../rt';
import { ALL_SPECIES } from '../data/species';
import { MOVES, type Move } from '../data/moves';
import { ARENAS, CAMPS, REGION_BY_ID } from '../data/world';
import { heightAt, groundAt, WATER_Y, waveAt } from '../world/terrain';
import { caveFloorY } from '../world/terrain';
import { CITY_C } from '../world/layout';
import { makeHuman, makeCreature, calcStats } from './ents';
import { hurt, damageOf, execMove, spawnProj, later as schedule, clock, hostile } from './combat';
import { pop } from './state';
import { fx } from './fx';
import { sfx } from './audio';
import { useGame } from '../store';
import type { PType } from '../data/types';

const V = () => new THREE.Vector3();
const encounterEpochs = new EncounterEpochs<Ent>();
function bossLater(e: Ent, delay: number, fn: () => void) {
  const token = encounterEpochs.token(e), player = rt.player;
  schedule(delay, () => { if (e.alive && e.ai.aggro && rt.ents.includes(e) && rt.player === player && player?.alive && encounterEpochs.valid(e, token)) fn(); });
}
function cancelEncounter(e: Ent) {
  encounterEpochs.cancel(e);
  const owners = new Set([e, ...(e.boss?.adds ?? [])]);
  for (let i = rt.projs.length - 1; i >= 0; i--) if (owners.has(rt.projs[i].owner)) {
    const projectile = rt.projs[i]; if (projectile.mesh) rt.group.remove(projectile.mesh); rt.projs.splice(i, 1);
  }
}
export function resetBossEncounter(e: Ent) {
  cancelEncounter(e);
  const b = e.boss; if (!b) return;
  e.ai.aggro = false; e.ai.tele = null; e.dash = null; e.stun = 0; e.animT = 0; e.hp = e.maxHp; e.knock.set(0, 0, 0); e.vel.set(0, 0, 0);
  for (const a of b.adds) if (rt.ents.includes(a)) removeEnt(a);
  b.adds = []; b.hazards = []; b.phase = 1; b.enrage = false; b.t = 3; b.atkIdx = 0; b.exhausted = 0; b.flag = 0;
  b.shield = b.mech === 'roots' || b.mech === 'wind'; b.charged = b.mech === 'storm'; b.shieldHp = b.mech === 'armor' ? e.maxHp * 0.5 : 0;
  if (ALL_SPECIES[e.sp]) e.def = calcStats(ALL_SPECIES[e.sp].base, e.level).def;
  e.pos.set(b.arena.x, b.mech === 'wind' ? (b.arena.y ?? 235) + 28 : groundY(b.arena.x, b.arena.z), b.arena.z);
  if (b.mech === 'roots') makeRoots(e, 3);
}

export interface BossDef { id: string; name: string; key: string; human: boolean; level: number; hpMul: number; pats: string[]; mech: string; color: string; arena?: string; camp?: string; title: string; quote: string; defeat: string[] }
export const BOSSES: Record<string, BossDef> = {
  vex: { id: 'vex', name: 'Commander Vex', key: 'vex', human: true, level: 8, hpMul: 3.5, pats: ['netfan', 'dash', 'slam', 'summon'], mech: '', color: '#6aff6a', camp: 'c_vex', title: 'Thornwatch Outpost', quote: 'A Pokémon that fights like a trainer? The Order will pay handsomely for you!', defeat: ['Vex: Impossible... a lone Pokémon?!', 'Vex: The Obsidian Order is not some poachers\' club. Overseer Kade has outposts in every region...', 'Vex: ...and now he will know your name.'] },
  ignis: { id: 'ignis', name: 'Commander Ignis', key: 'ignis', human: true, level: 16, hpMul: 4, pats: ['netfan', 'slam', 'dash', 'summon', 'slam'], mech: '', color: '#ff7a3a', camp: 'c_ignis', title: 'Ashfall Fortress', quote: 'Vex failed. I do not! Burn, little flame!', defeat: ['Ignis: Hot-headed... that was my line.', 'Ignis: The Order is building something in Metropolis. A project beyond all of us.'] },
  marlin: { id: 'marlin', name: 'Commander Marlin', key: 'marlin', human: true, level: 16, hpMul: 4, pats: ['netfan', 'dash', 'slam', 'summon'], mech: '', color: '#4ac8ff', camp: 'c_marlin', title: 'Harbor Blockade', quote: 'No Pokémon leaves this harbor free!', defeat: ['Marlin: The tide turns...', 'Marlin: Silva runs the facility in Metropolis. She is the cruelest of us.'] },
  silva: { id: 'silva', name: 'Commander Silva', key: 'silva', human: true, level: 20, hpMul: 4.5, pats: ['netfan', 'dash', 'slam', 'summon', 'netfan'], mech: '', color: '#c86aff', camp: 'c_silva', title: 'Order Research Facility', quote: 'You are the reason my numbers are off. Let me recalibrate you.', defeat: ['Silva: No... the data was right. You ARE the anomaly.', 'Silva: Kade is waiting in the Citadel. Everything you love... he will take it.'] },
  voss: { id: 'voss', name: 'Admiral Voss', key: 'voss', human: true, level: 30, hpMul: 5, pats: ['netfan', 'slam', 'dash', 'summon', 'beam'], mech: '', color: '#ff4a4a', title: 'Sanctuary Assault', quote: 'This paradise will make a magnificent collection!', defeat: ['Voss: The domes... they held?!', 'Voss: Retreat! Retreat to the Citadel!'] },
  kade: { id: 'kade', name: 'Overseer Kade', key: 'kade', human: true, level: 34, hpMul: 6.5, pats: ['netfan', 'dash', 'beam', 'slam', 'summon', 'dash'], mech: '', color: '#ff3a5a', title: 'Obsidian Citadel', quote: 'Every Pokémon is a resource. You are merely... the most valuable.', defeat: ['Kade: ...Power such as yours should belong to everyone.', 'Kade: You win. But the Order was never my only project. There is... Project X.'] },
  virizion: { id: 'virizion', name: 'Virizion', key: 'virizion', human: false, level: 10, hpMul: 5, pats: ['dash', 'volley', 'slash', 'circles'], mech: 'roots', color: '#6aff6a', arena: 'a_virizion', title: 'Guardian of the Heartwood', quote: '', defeat: [] },
  entei: { id: 'entei', name: 'Entei', key: 'entei', human: false, level: 16, hpMul: 5.5, pats: ['charge', 'breath', 'roar', 'circles'], mech: 'lava', color: '#ff6a2a', arena: 'a_entei', title: 'Guardian of the Caldera', quote: '', defeat: [] },
  suicune: { id: 'suicune', name: 'Suicune', key: 'suicune', human: false, level: 16, hpMul: 5, pats: ['shards', 'pulse', 'charge', 'shards'], mech: 'armor', color: '#7ae0ff', arena: 'a_suicune', title: 'Guardian of the Lagoon', quote: '', defeat: [] },
  raikou: { id: 'raikou', name: 'Raikou', key: 'raikou', human: false, level: 21, hpMul: 5, pats: ['barrage', 'chain', 'barrage', 'chain'], mech: 'storm', color: '#ffe84a', arena: 'a_raikou', title: 'Guardian of the Storm', quote: '', defeat: [] },
  rayquaza: { id: 'rayquaza', name: 'Rayquaza', key: 'rayquaza', human: false, level: 25, hpMul: 6, pats: ['breath', 'windring', 'dive', 'breath'], mech: 'wind', color: '#6affb0', arena: 'a_rayquaza', title: 'Guardian of the Sky', quote: '', defeat: [] },
  verdantor: { id: 'verdantor', name: 'Verdantor', key: 'verdantor', human: false, level: 28, hpMul: 7, pats: ['dash', 'roots', 'volley', 'circles'], mech: 'roots', color: '#7aff9a', arena: 'a_verdantor', title: 'Heart of the Grove', quote: '', defeat: [] },
  abyssor: { id: 'abyssor', name: 'Abyssor', key: 'abyssor', human: false, level: 30, hpMul: 7.5, pats: ['shards', 'pulse', 'charge', 'shards'], mech: 'armor', color: '#7fe3f0', arena: 'a_abyssor', title: 'Abyssal Throne', quote: '', defeat: [] },
  skywarde: { id: 'skywarde', name: 'Skywarde', key: 'skywarde', human: false, level: 32, hpMul: 8, pats: ['windring', 'dive', 'breath', 'windring'], mech: 'wind', color: '#d8b0ff', arena: 'a_skywarde', title: 'Skyward Temple', quote: '', defeat: [] },
};

// ------------------------------------------------------------------ telegraph visuals
const circleG = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const boxG = new THREE.BoxGeometry(1, 0.1, 1);
interface Tele { m: THREE.Mesh; t: number; dur: number; line: boolean; busy: boolean }
const teles: Tele[] = Array.from({ length: 24 }, () => {
  const m = new THREE.Mesh(circleG, new THREE.MeshBasicMaterial({ color: '#ff3a3a', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.visible = false; m.renderOrder = 5; return { m, t: 0, dur: 1, line: false, busy: false };
});
const groundY = (x: number, z: number) => rt.cave ? (caveFloorY() ?? Math.max(heightAt(x, z), WATER_Y)) : Math.max(heightAt(x, z), WATER_Y);
export const teleGroup = new THREE.Group(); teles.forEach((t) => teleGroup.add(t.m));
function tele(x: number, z: number, r: number, dur: number, color: string, y?: number) {
  const t = teles.find((q) => !q.busy);
  if (!t) return;
  t.busy = true; t.t = 0; t.dur = dur; t.line = false; t.m.geometry = circleG; (t.m.material as THREE.MeshBasicMaterial).color.set(color);
  t.m.position.set(x, (y ?? groundY(x, z)) + 0.25, z); t.m.scale.set(r, 1, r); t.m.rotation.set(0, 0, 0); t.m.visible = true;
}
function teleLine(x: number, z: number, dx: number, dz: number, len: number, w: number, dur: number, color: string, y?: number) {
  const t = teles.find((q) => !q.busy);
  if (!t) return;
  t.busy = true; t.t = 0; t.dur = dur; t.line = true; t.m.geometry = boxG; (t.m.material as THREE.MeshBasicMaterial).color.set(color);
  t.m.position.set(x + dx * len / 2, (y ?? groundY(x + dx * len / 2, z + dz * len / 2)) + 0.5, z + dz * len / 2); t.m.scale.set(w, 1, len); t.m.rotation.set(0, Math.atan2(dx, dz), 0); t.m.visible = true;
}
export function updateTeles(dt: number) {
  for (const t of teles) {
    if (!t.busy) continue; t.t += dt; const k = t.t / t.dur;
    if (k >= 1) { t.busy = false; t.m.visible = false; continue; }
    (t.m.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.35 * k + Math.sin(t.t * 22) * 0.07;
  }
}
export function clearTeles() { for (const t of teles) { t.busy = false; t.m.visible = false; } }

// ------------------------------------------------------------------ helpers
const bm = (type: PType, power: number, kind: Move['kind'] = 'aoe'): Move => ({ id: 'bossatk', name: 'Boss Attack', type, kind, power, cd: 1, range: 10, desc: '' });
function hitPlayer(e: Ent, P: Ent, power: number, type: PType, mult = 1, from?: { x: number; z: number }) {
  const mv = bm(type, power);
  const { dmg, eff, crit } = damageOf(e, P, mv, mult);
  const d = V().set(P.pos.x - (from?.x ?? e.pos.x), 0, P.pos.z - (from?.z ?? e.pos.z)).normalize();
  P.knock.x += d.x * 8; P.knock.z += d.z * 8;
  return hurt(P, dmg, e, mv, d, { eff, crit });
}
const airborne = (P: Ent) => P.pos.y - groundAt(P.pos.x, P.pos.z, P.pos.y, 0.5) > 2.6 && !P.swimming;
function groundCircle(e: Ent, P: Ent, x: number, z: number, r: number, dur: number, power: number, type: PType, color: string, mult = 1) {
  tele(x, z, r, dur, color);
  bossLater(e, dur, () => {
    if (!e.alive) return;
    const y = groundY(x, z);
    fx.burst(V().set(x, y + 0.5, z), color, 26, 9, 0.5, 0.7, 4, 3); fx.ring(x, y + 0.3, z, color, r * 1.1, 0.5); fx.pillar(x, y, z, color, r * 0.5, 14, 0.5); sfx('boom', 1);
    rt.cam.shake = Math.max(rt.cam.shake, 0.25);
    if (P.alive && Math.hypot(P.pos.x - x, P.pos.z - z) < r + P.radius * 0.5 && !airborne(P)) hitPlayer(e, P, power, type, mult, { x, z });
    for (const a of rt.ents) if (a !== P && a.alive && (a.team === 'player' || a.team === 'sanct') && Math.hypot(a.pos.x - x, a.pos.z - z) < r) hitPlayer(e, a, power, type, mult * 0.6, { x, z });
  });
}
function lineStrike(e: Ent, P: Ent, ox: number, oz: number, dx: number, dz: number, len: number, w: number, dur: number, power: number, type: PType, color: string, y?: number, vertical = false) {
  teleLine(ox, oz, dx, dz, len, w, dur, color, y);
  bossLater(e, dur, () => {
    if (!e.alive) return;
    for (let i = 0; i < len; i += 3) fx.burst(V().set(ox + dx * i, (y ?? groundY(ox + dx * i, oz + dz * i)) + 1, oz + dz * i), color, 8, 6, 0.6, 0.6);
    fx.pillar(ox + dx * len * 0.5, (y ?? groundY(ox + dx * len * 0.5, oz + dz * len * 0.5)) + 1, oz + dz * len * 0.5, color, w * 0.4, 3, 0.4); sfx('zap');
    const rx = P.pos.x - ox, rz = P.pos.z - oz, t = rx * dx + rz * dz;
    if (t > 0 && t < len && Math.hypot(rx - dx * t, rz - dz * t) < w * 0.5 + P.radius && (!vertical || Math.abs(P.pos.y - (y ?? groundY(P.pos.x, P.pos.z))) < 5)) hitPlayer(e, P, power, type, 1);
  });
}

// ------------------------------------------------------------------ spawn
export const bossEnts = new Map<string, Ent>();
export function spawnBoss(id: string): Ent | null {
  const def = BOSSES[id]; const gs = useGame.getState();
  if (!def || (id === 'kade' && !gs.flags.siegeWon) || gs.bossesDone.includes(id) || bossEnts.has(id)) return null;
  let ax = 0, az = 0, ar = 30, ay: number | undefined;
  if (def.arena) { const a = ARENAS.find((q) => q.id === def.arena)!; ax = a.x; az = a.z; ar = a.r; ay = a.y; }
  else if (def.camp) { const c = CAMPS.find((q) => q.id === def.camp)!; ax = c.x; az = c.z; }
  else if (id === 'kade') { ax = CITY_C[0]; az = CITY_C[1]; ar = 24; }
  else { ax = -660; az = -300; ar = 40; }
  const pos = V().set(ax, 0, az + (def.camp ? -3 : 0));
  let e: Ent;
  if (def.human) e = makeHuman(def.key, def.level, pos, { boss: true, hpMul: def.hpMul });
  else {
    e = makeCreature(def.key, def.level, { pos, kind: 'boss', team: 'wild', boss: true, hpMul: def.hpMul, scaleMul: 1 });
    e.m.group.scale.setScalar(e.scale);
  }
  e.kind = 'boss'; e.bossId = id; e.name = def.name; e.xpValue = 80;
  e.boss = { id, phase: 1, t: 3, shield: false, shieldHp: 0, atkIdx: 0, enrage: false, arena: { x: ax, z: az, r: ar, y: ay }, mech: def.mech, adds: [], charged: false, exhausted: 0, hazards: [], flag: 0 };
  e.ai.state = 'idle'; e.ai.aggro = false;
  if (def.mech === 'roots') { e.boss.shield = true; makeRoots(e, 3); }
  if (def.mech === 'armor') e.boss.shieldHp = e.maxHp * 0.5;
  if (def.mech === 'storm') e.boss.charged = true;
  if (def.mech === 'wind') { e.boss.shield = true; e.pos.y = (ay ?? 235) + 28; e.flying = true; e.hoverY = 28; }
  e.pos.y = def.mech === 'wind' ? (ay ?? 235) + 28 : groundY(pos.x, pos.z);
  bossEnts.set(id, e);
  return e;
}
function makeRoots(e: Ent, n: number) {
  const b = e.boss!;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.5, r = b.arena.r * 0.62;
    const root = makeCreature('bellsprout', 12, { pos: V().set(b.arena.x + Math.cos(a) * r, 0, b.arena.z + Math.sin(a) * r), kind: 'root', team: 'wild', scaleMul: 2.6, hpMul: 3 });
    root.name = 'Heart Root'; root.inCage = false; root.m.setOpacity(0.95); root.ai.state = 'idle';
    for (const m of root.m.mats) { m.emissive.set('#33ff66'); m.userData.e0 = m.emissive.clone(); }
    b.adds.push(root);
  }
}
export function despawnBoss(id: string) {
  const e = bossEnts.get(id); if (!e) return;
  cancelEncounter(e);
  if (e.boss?.mech === 'storm' && rt.weather.kind === 'storm') rt.weather.kind = 'clear';
  for (const a of e.boss?.adds ?? []) if (rt.ents.includes(a)) removeEnt(a);
  if (rt.ents.includes(e)) removeEnt(e);
  bossEnts.delete(id);
  if (useGame.getState().bossBar) useGame.setState({ bossBar: null });
}
let siteT = 0;
export function updateBossSites(dt: number) {
  siteT -= dt; if (siteT > 0) return; siteT = 0.7;
  const P = rt.player; if (!P || rt.siege || rt.cave || rt.interior) return;
  const gs = useGame.getState();
  for (const id in BOSSES) {
    const d = BOSSES[id];
    if (id === 'voss') continue;
    if (gs.bossesDone.includes(id)) continue;
    let ax: number, az: number, trig = 140;
    if (d.arena) { const a = ARENAS.find((q) => q.id === d.arena)!; ax = a.x; az = a.z; trig = a.r + 90; }
    else if (d.camp) { const c = CAMPS.find((q) => q.id === d.camp)!; ax = c.x; az = c.z; }
    else if (id === 'kade') { if (!gs.flags.siegeWon) continue; ax = CITY_C[0]; az = CITY_C[1]; trig = 110; }
    else continue;
    const dist = Math.hypot(P.pos.x - ax, P.pos.z - az);
    const have = bossEnts.get(id);
    if (!have && dist < trig) spawnBoss(id);
    else if (have && dist > trig + 160 && !have.ai.aggro) despawnBoss(id);
  }
}

// ------------------------------------------------------------------ boss brain
const moveBoss = (e: Ent, dt: number) => {
  const b = e.boss!;
  e.knock.multiplyScalar(Math.exp(-dt * 5));
  e.pos.x += (e.vel.x + e.knock.x) * dt; e.pos.z += (e.vel.z + e.knock.z) * dt;
  const dx = e.pos.x - b.arena.x, dz = e.pos.z - b.arena.z, dl = Math.hypot(dx, dz), lim = b.arena.r * 1.5 + 6;
  if (dl > lim && b.mech !== 'wind') { e.pos.x = b.arena.x + dx / dl * lim; e.pos.z = b.arena.z + dz / dl * lim; }
  if (b.mech === 'wind') return;
  const g = groundAt(e.pos.x, e.pos.z, e.pos.y, 1);
  const wy = WATER_Y + waveAt(e.pos.x, e.pos.z, rt.time2);
  const target = b.mech === 'armor' ? Math.max(g, wy) : g;
  e.vel.y -= 28 * dt; e.pos.y += e.vel.y * dt; if (e.pos.y <= target) { e.pos.y = target; e.vel.y = 0; }
};
const goTo = (e: Ent, x: number, z: number, sp: number, dt: number, arrive = 1) => {
  const dx = x - e.pos.x, dz = z - e.pos.z, d = Math.hypot(dx, dz) || 1;
  const s = d < arrive ? 0 : sp; const k = Math.min(1, dt * 6);
  e.vel.x += (dx / d * s - e.vel.x) * k; e.vel.z += (dz / d * s - e.vel.z) * k;
  if (s > 0.2) { let df = Math.atan2(dx, dz) - e.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); e.yaw += df * Math.min(1, dt * 8); }
};
const faceP = (e: Ent, P: Ent, dt: number, rate = 9) => { let df = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z) - e.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); e.yaw += df * Math.min(1, dt * rate); };

function summonAdds(e: Ent, key: string, n: number, level: number) {
  const b = e.boss!;
  b.adds = b.adds.filter((a) => a.alive);
  if (b.adds.length >= 5) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, r = 7 + Math.random() * 6;
    const m = makeHuman(key, level, V().set(e.pos.x + Math.cos(a) * r, 0, e.pos.z + Math.sin(a) * r), { campId: '', rid: '' });
    m.ai.aggro = true; b.adds.push(m); fx.burst(V().set(m.pos.x, m.pos.y + 1, m.pos.z), '#ffffff', 14, 4, 0.3, 0.5); fx.pillar(m.pos.x, m.pos.y, m.pos.z, '#c8a8ff', 0.8, 5, 0.5);
  }
  pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'REINFORCEMENTS!', '#ff9a5a', true); sfx('roar');
}

function doPattern(e: Ent, P: Ent, name: string, def: BossDef): number {
  const b = e.boss!;
  const ph = b.phase, spd = b.enrage ? 0.7 : 1;
  const col = def.color;
  const aim = V().set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z).normalize();
  const type: PType = ALL_SPECIES[e.sp]?.types[0] ?? 'dark';
  switch (name) {
    case 'netfan': {
      pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true);
      const mv: Move = { ...MOVES.net, type: ph > 1 ? 'electric' : 'normal', power: 60, status: { s: 'paralyze', p: 0.4 }, speed: 17 };
      bossLater(e, 0.7 * spd, () => { if (!e.alive) return; const n = 3 + ph * 2; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.22; const d = V().copy(aim).applyAxisAngle(V().set(0, 1, 0), a); spawnProj(e, mv, V().set(e.pos.x + d.x, e.pos.y + e.height * 0.6, e.pos.z + d.z), d, 1); } sfx('swing'); e.animName = 'cast'; e.animT = 0.4; });
      return 2.2;
    }
    case 'dash': case 'charge': {
      const ox = e.pos.x, oz = e.pos.z, d = aim.clone();
      teleLine(ox, oz, d.x, d.z, 24, 3.2, 1.0 * spd, '#ff5a3a');
      pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true);
      e.vel.set(0, 0, 0);
      bossLater(e, 1.0 * spd, () => { if (!e.alive) return; const mv = bm(type, 80, 'dash'); e.dash = { t: 0, dur: 0.6, dir: d, speed: 34, hit: new Set(), mv, mult: 1.1, next: 0, ult: false, r: 2.2 }; e.animName = 'attack'; e.animT = 0.6; sfx('roar'); });
      return 2.6;
    }
    case 'slam': {
      pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, '!', '#ff5a5a', true);
      const r = 7 + ph;
      groundCircle(e, P, e.pos.x, e.pos.z, r, 1.0 * spd, 85, type, col);
      e.animName = 'cast'; e.animT = 1;
      if (ph > 1) bossLater(e, 0.4, () => { if (e.alive) groundCircle(e, P, P.pos.x, P.pos.z, 4.5, 1.0 * spd, 70, type, col); });
      return 2.4;
    }
    case 'summon': { summonAdds(e, ph > 2 ? 'hunter' : 'grunt', ph > 1 ? 3 : 2, e.level - 2); if (ph >= 2 && (def.id === 'kade' || def.id === 'voss')) summonAdds(e, 'mech', 1, e.level - 3); return 3.5; }
    case 'beam': {
      const ox = e.pos.x, oz = e.pos.z;
      lineStrike(e, P, ox, oz, aim.x, aim.z, 30, 3.4, 1.3 * spd, 100, 'electric', '#ff4a8a');
      bossLater(e, 0.3, () => { if (e.alive) lineStrike(e, P, ox, oz, V().copy(aim).applyAxisAngle(V().set(0, 1, 0), 0.5).x, V().copy(aim).applyAxisAngle(V().set(0, 1, 0), 0.5).z, 30, 3.4, 1.3 * spd, 100, 'electric', '#ff4a8a'); });
      return 3;
    }
    case 'volley': {
      const mv: Move = { ...MOVES.wleaf, power: 70, size: 0.5, speed: 20 };
      bossLater(e, 0.6, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const d = V().set(Math.cos(a), 0, Math.sin(a)); spawnProj(e, mv, V().set(e.pos.x + d.x * 2, e.pos.y + 1.2, e.pos.z + d.z * 2), d, 1); } fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, col, 7, 0.5); sfx('leaf'); });
      e.animName = 'cast'; e.animT = 0.8; return 2.6;
    }
    case 'slash': { groundCircle(e, P, e.pos.x, e.pos.z, 9, 0.9, 95, 'fighting', col); e.animName = 'attack'; e.animT = 1; return 2.4; }
    case 'circles': { const n = 4 + ph; for (let i = 0; i < n; i++) bossLater(e, i * 0.25, () => { if (!e.alive) return; const a = Math.random() * 6.28, r = i === 0 ? 0 : 4 + Math.random() * 9; groundCircle(e, P, P.pos.x + Math.cos(a) * r, P.pos.z + Math.sin(a) * r, 4, 1.1, 70, type, col); }); return 3.2; }
    case 'breath': {
      if (b.mech === 'wind') {
        const ox = e.pos.x, oy = e.pos.y, oz = e.pos.z; const d = V().set(P.pos.x - ox, P.pos.y + 1 - oy, P.pos.z - oz); const len = Math.min(70, d.length()); d.normalize();
        pop(ox, oy + 6, oz, 'DRAGON BREATH!', '#6affb0', true); sfx('roar');
        for (let i = 0; i < 24; i++) bossLater(e, i * 0.05, () => { fx.burst(V().set(ox + d.x * i * 2.5, oy + d.y * i * 2.5, oz + d.z * i * 2.5), '#6affb0', 3, 2, 0.8, 0.5); });
        bossLater(e, 1.5 * spd, () => { if (!e.alive) return; for (let i = 0; i < len; i += 3) fx.burst(V().set(ox + d.x * i, oy + d.y * i, oz + d.z * i), '#9affd0', 10, 7, 1.2, 0.7); fx.pillar(ox + d.x * len / 2, oy + d.y * len / 2, oz + d.z * len / 2, '#9affd0', 2, 3, 0.5); sfx('boom');
          const rx = P.pos.x - ox, ry = P.pos.y - oy, rz = P.pos.z - oz, t = rx * d.x + ry * d.y + rz * d.z;
          if (t > 0 && t < len + 8 && Math.hypot(rx - d.x * t, ry - d.y * t, rz - d.z * t) < 6) hitPlayer(e, P, 105, 'dragon', 1); });
        // aim line telegraph in air: ring marker around target
        fx.ring(P.pos.x, P.pos.y, P.pos.z, '#ff5a5a', 5, 1.4);
        return 4;
      }
      const mv = { ...MOVES.flamethrower, power: 90, count: 14, range: 20 };
      execMove(e, mv, P); pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, 'FLAME BREATH', col); return 3.5;
    }
    case 'roar': { pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'ROAR!', '#ffb04a', true); sfx('roar'); groundCircle(e, P, e.pos.x, e.pos.z, 15, 1.2, 95, 'fire', '#ff8a3a'); return 3.6; }
    case 'shards': { const mv: Move = { ...MOVES.wice, power: 80, size: 0.6, speed: 20 }; bossLater(e, 0.6, () => { for (let i = -3; i <= 3; i++) { const d = V().copy(aim).applyAxisAngle(V().set(0, 1, 0), i * 0.17); spawnProj(e, mv, V().set(e.pos.x + d.x * 2, e.pos.y + 1.5, e.pos.z + d.z * 2), d, 1); } sfx('ice'); }); e.animName = 'cast'; e.animT = 0.8; return 2.4; }
    case 'pulse': { groundCircle(e, P, e.pos.x, e.pos.z, 11, 1.1, 90, 'water', '#7ae0ff'); return 3; }
    case 'barrage': {
      b.charged = true; pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'THUNDER BARRAGE!', '#ffe84a', true); sfx('roar');
      const n = 9 + ph * 2;
      for (let i = 0; i < n; i++) bossLater(e, i * 0.28, () => { if (!e.alive) return; const a = Math.random() * 6.28, r = i % 3 === 0 ? 0 : 3 + Math.random() * 11; const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r; groundCircle(e, P, x, z, 3.3, 1.0, 85, 'electric', '#ffe84a'); bossLater(e, 1.0, () => fx.pillar(x, 0, z, '#fffbd0', 0.9, 60, 0.35)); });
      b.flag++;
      bossLater(e, n * 0.28 + 1.4, () => { if (e.alive && b.flag >= 2) { b.flag = 0; b.charged = false; b.exhausted = 7; e.def = Math.floor(e.def * 0.55); pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'EXHAUSTED! STRIKE NOW!', '#ffffff', true); fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, '#ffffff', 6, 1); } });
      return n * 0.28 + 2.4;
    }
    case 'chain': {
      b.charged = b.charged || b.exhausted <= 0;
      let ox = e.pos.x, oz = e.pos.z;
      for (let i = 0; i < 3; i++) {
        const tx = P.pos.x + (Math.random() - 0.5) * 6, tz = P.pos.z + (Math.random() - 0.5) * 6, d = V().set(tx - ox, 0, tz - oz); const len = d.length() + 6; d.normalize();
        const sx = ox, sz = oz;
        bossLater(e, i * 1.0, () => { if (!e.alive) return; teleLine(sx, sz, d.x, d.z, len, 3, 0.7, '#ffe84a'); });
        bossLater(e, i * 1.0 + 0.7, () => { if (!e.alive) return; e.dash = { t: 0, dur: 0.3, dir: d, speed: len / 0.3, hit: new Set(), mv: bm('electric', 75, 'dash'), mult: 1, next: 0, ult: false, r: 2.2 }; sfx('zap'); fx.burst(V().set(e.pos.x, e.pos.y + 1, e.pos.z), '#ffe84a', 20, 7, 0.5, 0.5); });
        ox += d.x * len; oz += d.z * len;
      }
      return 4.2;
    }
    case 'windring': {
      pop(e.pos.x, e.pos.y + 8, e.pos.z, 'CYCLONE!', '#9affd0', true); sfx('roar');
      const cx = e.pos.x, cy = e.pos.y, cz = e.pos.z;
      for (let i = 0; i < 12; i++) bossLater(e, i * 0.25, () => { const r = 6 + i * 6; fx.ring(cx, cy, cz, '#c8fff0', r, 0.5); if (Math.abs(P.pos.y - cy) < 14 && Math.abs(Math.hypot(P.pos.x - cx, P.pos.z - cz) - r) < 4) hitPlayer(e, P, 70, 'flying', 1); });
      return 4;
    }
    case 'dive': {
      const tx = P.pos.x, ty = P.pos.y, tz = P.pos.z;
      pop(e.pos.x, e.pos.y + 8, e.pos.z, 'DRAGON ASCENT!', '#ff8a5a', true); sfx('roar');
      fx.ring(tx, ty, tz, '#ff5a5a', 7, 1.4);
      b.flag = 1.6;
      bossLater(e, 1.4, () => { if (!e.alive) return; b.flag = 2; fx.burst(V().set(e.pos.x, e.pos.y, e.pos.z), '#6affb0', 30, 12, 0.8, 0.6); b.flag = 3; });
      b.t = 99;
      (b as unknown as { dive: { x: number; y: number; z: number; t: number } }).dive = { x: tx, y: ty, z: tz, t: 0 };
      return 4.5;
    }
  }
  return 2;
}

const _p = V();
export function updateBosses(dt: number) {
  const P = rt.player; const gs = useGame.getState();
  let active: Ent | null = null;
  for (const [id, e] of bossEnts) {
    if (!rt.ents.includes(e)) { bossEnts.delete(id); continue; }
    const b = e.boss!, def = BOSSES[id];
    if (!e.alive) { e.m.mixer.update(dt); continue; }
    // adds cleanup (dead roots are removed from the scene by the normal entity lifecycle)
    b.adds = b.adds.filter((a) => rt.ents.includes(a));
    const dist = P ? Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) : 999;
    const dArena = P ? Math.hypot(P.pos.x - b.arena.x, P.pos.z - b.arena.z) : 999;
    if (!e.ai.aggro && P && P.alive && (dArena < b.arena.r + 30 || e.hp < e.maxHp)) {
      e.ai.aggro = true; gs.showBanner(def.name, def.title); sfx('roar'); if (def.quote) gs.notify(`${def.name}: “${def.quote}”`, 'quest');
      if (b.mech === 'storm') rt.weather.kind = 'storm';
      if (def.id === 'entei') { gs.notify('The ground trembles... watch for the glowing safe stones!', 'info'); b.hazards = []; b.flag = 6; }
      if (b.mech === 'armor') gs.notify('Suicune is armored in ice. Fire melts it quickly!', 'info');
      if (b.mech === 'roots') gs.notify('Destroy the glowing Heart Roots to break its shield!', 'info');
      if (b.mech === 'wind') gs.notify('Rayquaza is shielded by cyclonic wind — strike when it dives!', 'info');
      if (b.mech === 'storm') gs.notify('Dodge the lightning! Strike when Raikou is exhausted.', 'info');
    }
    if (!e.ai.aggro || !P || !P.alive) { if (b.mech !== 'wind') { e.vel.multiplyScalar(0.9); moveBoss(e, dt); } syncBossVisual(e, dt); if (!P?.alive && e.ai.aggro) resetBossEncounter(e); continue; }
    if (dArena > b.arena.r * 2.4 + 60) { resetBossEncounter(e); continue; }
    active = e;
    // phase
    const hpK = e.hp / e.maxHp;
    const ph = Math.max(b.phase, hpK < 0.33 ? 3 : hpK < 0.66 ? 2 : 1);
    if (ph !== b.phase) {
      encounterEpochs.cancel(e); b.t = Math.max(b.t, 1.2); // A readable phase break; old attacks cannot cross it.
      b.phase = ph; pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, ph === 3 ? 'ENRAGED!' : 'PHASE 2', '#ff5a5a', true); sfx('roar'); fx.ring(e.pos.x, e.pos.y + 0.5, e.pos.z, def.color, 12, 0.9); rt.cam.shake = 0.8;
      if (ph === 3) b.enrage = true;
      if (b.mech === 'roots' && ph === 2 && !b.adds.some((a) => a.kind === 'root' && a.alive)) { makeRoots(e, 2); b.shield = true; gs.notify('The roots regrow!', 'warn'); }
      if (b.mech === 'armor' && ph === 2) { b.shieldHp = e.maxHp * 0.25; gs.notify('Suicune reforms its ice armor!', 'warn'); }
      if (def.human && ph >= 2) summonAdds(e, 'grunt', 2, e.level - 2);
    }
    b.t -= dt; e.ai.t -= dt; if (e.stun > 0) e.stun -= dt;
    // mechanics
    if (b.mech === 'roots') {
      const alive = b.adds.filter((a) => a.kind === 'root' && a.alive).length;
      if (alive === 0 && b.shield) { b.shield = false; pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'SHIELD BROKEN!', '#ffffff', true); fx.ring(e.pos.x, e.pos.y + 0.5, e.pos.z, '#6aff6a', 10, 0.8); sfx('boom'); }
      if (alive > 0) { b.shield = true; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.01 * dt); if (Math.random() < dt * 3) { const r = b.adds.find((a) => a.kind === 'root' && a.alive); if (r) fx.emit(r.pos.x, r.pos.y + 3, r.pos.z, (e.pos.x - r.pos.x) * 1.2, 1, (e.pos.z - r.pos.z) * 1.2, '#6aff6a', 0.4, 1.2); } }
    }
    if (b.mech === 'lava') {
      b.flag -= dt;
      if (b.flag <= 0) {
        b.flag = 11;
        const safe: [number, number][] = []; for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 6 + Math.random() * (b.arena.r - 12); safe.push([b.arena.x + Math.cos(a) * r, b.arena.z + Math.sin(a) * r]); }
        pop(b.arena.x, 12, b.arena.z, 'ERUPTION! Reach a safe stone — or hover!', '#ff8a3a', true); sfx('roar');
        tele(b.arena.x, b.arena.z, b.arena.r, 2.8, '#ff3a1a');
        for (const [sx, sz] of safe) { tele(sx, sz, 5, 2.8, '#6aff8a'); fx.pillar(sx, groundY(sx, sz), sz, '#6aff8a', 0.5, 6, 2.8); }
        bossLater(e, 2.8, () => {
          if (!e.alive) return; sfx('boom'); rt.cam.shake = 1;
          for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = Math.random() * b.arena.r; const x = b.arena.x + Math.cos(a) * r, z = b.arena.z + Math.sin(a) * r; fx.pillar(x, heightAt(x, z), z, '#ff6a1a', 1.2, 10 + Math.random() * 8, 0.8); fx.burst(V().set(x, heightAt(x, z) + 1, z), '#ffb04a', 6, 8, 0.5, 0.8, 4, 4); }
          fx.ring(b.arena.x, groundY(b.arena.x, b.arena.z) + 0.5, b.arena.z, '#ff6a1a', b.arena.r, 1);
          if (P.alive && Math.hypot(P.pos.x - b.arena.x, P.pos.z - b.arena.z) < b.arena.r + 4 && !airborne(P) && !safe.some(([sx, sz]) => Math.hypot(P.pos.x - sx, P.pos.z - sz) < 5.5)) { hurt(P, Math.floor(P.maxHp * 0.38), e, bm('fire', 100), V().set(0, 0, 0), {}); pop(P.pos.x, P.pos.y + 2, P.pos.z, 'SCORCHED!', '#ff7a2a', true); }
        });
      }
    }
    if (b.mech === 'armor') {
      b.flag -= dt;
      if (b.flag <= 0) { b.flag = 14; const cx = b.arena.x, cz = b.arena.z; pop(cx, 8, cz, 'WHIRLPOOL!', '#7ae0ff', true); b.hazards = [{ x: cx, z: cz, r: b.arena.r * 0.7, t: 7, kind: 'whirl', dmg: 0 }]; sfx('water'); }
      for (const h of b.hazards) {
        h.t -= dt;
        if (Math.random() < dt * 40) { const a = Math.random() * 6.28, r = Math.random() * h.r; fx.emit(h.x + Math.cos(a) * r, WATER_Y + 0.3, h.z + Math.sin(a) * r, -Math.sin(a) * 8, 1, Math.cos(a) * 8, '#bfefff', 0.5, 0.8); }
        const dx = h.x - P.pos.x, dz = h.z - P.pos.z, dd = Math.hypot(dx, dz);
        if (dd < h.r && !airborne(P) && P.pos.y < 3) { P.knock.x += dx / Math.max(dd, 0.01) * 11 * dt; P.knock.z += dz / Math.max(dd, 0.01) * 11 * dt; if (dd < 4 && Math.random() < dt * 3) hitPlayer(e, P, 30, 'water', 0.6); }
      }
      b.hazards = b.hazards.filter((h) => h.t > 0);
    }
    if (b.exhausted > 0) { b.exhausted -= dt; if (b.exhausted <= 0) { e.def = calcStats(ALL_SPECIES[e.sp].base, e.level).def; b.charged = true; pop(e.pos.x, e.pos.y + e.height + 1, e.pos.z, 'RECHARGED!', '#ffe84a', true); sfx('zap'); } }
    // exhausted/idle behaviours
    const busy = e.dash || b.exhausted > 0;
    if (b.mech === 'wind') updateRay(e, P, dt, def);
    else {
      if (!busy && b.t > 0.2) { const pref = def.human ? 11 : b.mech === 'storm' ? 8 : 6; if (dist > pref + 3) goTo(e, P.pos.x, P.pos.z, def.human ? 6 : 8, dt, pref); else if (dist < pref - 3 && def.human) goTo(e, e.pos.x * 2 - P.pos.x, e.pos.z * 2 - P.pos.z, 5, dt, 0); else { e.vel.multiplyScalar(0.85); faceP(e, P, dt); } }
      else if (e.dash) { /* dash handled in combat update */ }
      else e.vel.multiplyScalar(0.8);
      if (b.t <= 0 && !busy && e.stun <= 0) { const name = def.pats[b.atkIdx++ % def.pats.length]; const dur = doPattern(e, P, name, def); b.t = dur * (b.enrage ? 0.75 : 1) + 0.3; }
      moveBoss(e, dt);
    }
    syncBossVisual(e, dt);
  }
  if (active) {
    const b = active.boss!;
    const mechanic = b.shield ? (b.mech === 'roots' ? 'Shielded — destroy the Heart Roots' : b.mech === 'wind' ? 'Wind barrier — wait for the dive' : 'Shielded') : b.charged ? 'Charged — dodge!' : b.exhausted > 0 ? 'EXHAUSTED — attack!' : b.shieldHp > 0 ? 'Ice armor (Fire melts 3x)' : '';
    const note = `Phase ${b.phase}/3${b.enrage ? ' · Enraged' : ''}${mechanic ? ' · ' + mechanic : ''}`;
    const bar = { name: active.name, hp: Math.max(0, active.hp), max: active.maxHp, shield: b.shield || b.charged || b.shieldHp > 0, note };
    const old = useGame.getState().bossBar;
    if (!old || old.hp !== bar.hp || old.name !== bar.name || old.note !== note || old.shield !== bar.shield) useGame.setState({ bossBar: bar });
  } else if (gs.bossBar) useGame.setState({ bossBar: null });
  void _p; void hostile;
}
function updateRay(e: Ent, P: Ent, dt: number, def: BossDef) {
  const b = e.boss! as typeof e.boss & { dive?: { x: number; y: number; z: number; t: number }; ang?: number; exposed?: number };
  const bb = b as unknown as { ang: number; exposed: number; dive?: { x: number; y: number; z: number; t: number } };
  bb.ang = (bb.ang ?? 0) + dt * (b.enrage ? 0.55 : 0.38);
  bb.exposed = bb.exposed ?? 0;
  const ay = b.arena.y ?? 235;
  const dv = bb.dive;
  if (dv) {
    dv.t += dt;
    if (dv.t < 1.5) { e.pos.y += (ay + 38 - e.pos.y) * dt * 2; faceP(e, P, dt, 6); }
    else if (dv.t < 2.2) { const k = Math.min(1, (dv.t - 1.5) / 0.7); e.pos.x += (dv.x - e.pos.x) * dt * 6; e.pos.z += (dv.z - e.pos.z) * dt * 6; e.pos.y += (dv.y + 2 - e.pos.y) * dt * 6; fx.burst(V().set(e.pos.x, e.pos.y, e.pos.z), '#6affb0', 4, 3, 1, 0.5); if (k > 0.5 && Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z) < 7 && Math.abs(P.pos.y - e.pos.y) < 8 && !(dv as unknown as { hit?: boolean }).hit) { (dv as unknown as { hit?: boolean }).hit = true; hitPlayer(e, P, 120, 'dragon', 1); } }
    else { bb.dive = undefined; bb.exposed = 4.5; b.shield = false; e.pos.y = Math.max(e.pos.y, ay + 6); pop(e.pos.x, e.pos.y + 6, e.pos.z, 'EXPOSED! ATTACK!', '#ffffff', true); fx.ring(e.pos.x, e.pos.y, e.pos.z, '#ffffff', 12, 1); rt.cam.shake = 0.8; b.t = 1.2; }
  } else if (bb.exposed > 0) {
    bb.exposed -= dt; e.pos.y += (ay + 7 - e.pos.y) * dt * 3; faceP(e, P, dt, 3);
    if (bb.exposed <= 0) { b.shield = true; pop(e.pos.x, e.pos.y + 6, e.pos.z, 'Barrier restored', '#9affd0'); b.t = 1.5; }
  } else {
    const r = 52; const tx = b.arena.x + Math.cos(bb.ang) * r, tz = b.arena.z + Math.sin(bb.ang) * r;
    e.pos.x += (tx - e.pos.x) * dt * 1.2; e.pos.z += (tz - e.pos.z) * dt * 1.2;
    e.pos.y += (ay + 26 + Math.sin(rt.time2) * 4 - e.pos.y) * dt * 1.5; faceP(e, P, dt, 2.5);
    if (b.t <= 0 && e.stun <= 0) { const name = def.pats[b.atkIdx++ % def.pats.length]; const dur = doPattern(e, P, name, def); if (name !== 'dive') b.t = dur * (b.enrage ? 0.75 : 1) + 0.3; }
  }
  // segment-follow visual: bend along its path
  e.knock.set(0, 0, 0);
}
function syncBossVisual(e: Ent, dt: number) {
  const m = e.m; m.group.position.set(e.pos.x, e.pos.y, e.pos.z); m.group.rotation.y = e.yaw;
  const sp = Math.hypot(e.vel.x + e.knock.x, e.vel.z + e.knock.z);
  if (e.animT > 0) e.animT -= dt;
  const b = e.boss!;
  let a = e.animT > 0 && e.animName ? e.animName : sp > 5 ? 'run' : sp > 0.6 ? 'walk' : 'idle';
  if (b.mech === 'wind') a = 'fly'; else if (b.exhausted > 0) a = 'hurt';
  m.play(a, 0.15, 1);
  m.mixer.update(dt);
  for (const f of m.flames) { const k = 1 + Math.sin(clock.t * 18 + f.id) * 0.18; f.scale.set(k, 1 + Math.sin(clock.t * 23 + f.id) * 0.25, k); }
  if (b.shield || b.charged) m.flash(0.25 + Math.sin(clock.t * 10) * 0.15); else if (e.flash > 0) m.flash(0.6); else m.flash(0);
  if (b.charged && Math.random() < dt * 20) fx.emit(e.pos.x + (Math.random() - 0.5) * 3, e.pos.y + Math.random() * e.height, e.pos.z + (Math.random() - 0.5) * 3, 0, 2, 0, '#ffe84a', 0.3, 0.4);
  void REGION_BY_ID;
}
export function clearBosses() { for (const id of [...bossEnts.keys()]) despawnBoss(id); clearTeles(); }
