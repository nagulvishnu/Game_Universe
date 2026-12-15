import * as THREE from 'three';
import { rt, addEnt, removeEnt, type Ent } from '../rt';
import { ALL_SPECIES, MEGA_FORMS, FINAL_FORMS } from '../data/species';
import { switchBlockReason } from '../data/moveLogic';
import { useGame, activeTeamUids, canEvolve, maxHpOf, type Mon } from '../store';
import { cameraBlocked, heightAt, groundAt, collide, nearestTree, waveAt, WATER_Y, lavaFactor, regionAt, setCaveFloor } from '../world/terrain';
import { UPDRAFTS } from '../world/layout';
import { WORLD_LIMIT } from '../data/world';
import { pl, hooks, useUI, pop } from './state';
import { useMove, throwBall, feedBerry, cycleTarget, clock, later, foes, validTarget, execMove } from './combat';
import { endMax, startMax, updateMax, transformBlock, consumeZCharge } from './transform';
import { Z_CRYSTALS, Z_MOVES } from '../data/transformations';
import { MOVES } from '../data/moves';
import { makePlayerEnt, setPlayerModel, refreshPlayerStats, PLAYER_SCALE } from './ents';
import { fx } from './fx';
import { sfx } from './audio';
import { TYPE_COLORS } from '../data/types';
import { interact } from './story';

import { safeCameraDistance } from '../world/cameraSafety';

const V = () => new THREE.Vector3();
const MOVE: Record<string, { walk: number; sprint: number; jump: number; fly?: boolean; dbl?: boolean }> = {
  charmander: { walk: 6, sprint: 10.5, jump: 10.5 }, charmeleon: { walk: 7, sprint: 11.5, jump: 11 }, charizard: { walk: 7.2, sprint: 11.5, jump: 11.5, fly: true },
  torchic: { walk: 6.5, sprint: 11, jump: 12 }, combusken: { walk: 8, sprint: 13.5, jump: 14 }, blaziken: { walk: 9.2, sprint: 15, jump: 16, dbl: true },
  treecko: { walk: 7, sprint: 12, jump: 12 }, grovyle: { walk: 8.5, sprint: 14, jump: 13 }, sceptile: { walk: 9.5, sprint: 15.5, jump: 14 },
  froakie: { walk: 7, sprint: 12, jump: 12 }, frogadier: { walk: 8.5, sprint: 14, jump: 12.5 }, greninja: { walk: 9, sprint: 15, jump: 13 },
};
const baseSp = (sp: string) => ALL_SPECIES[sp].baseOf ?? sp;
const lineOfSp = (sp: string) => ALL_SPECIES[baseSp(sp)].line ?? '';

// ------------------------------------------------------------------ input
const norm = (c: string) => (c === 'ShiftRight' ? 'ShiftLeft' : c === 'ControlRight' ? 'ControlLeft' : c);
const bind = (a: string) => useGame.getState().settings.keys[a];
export const held = (a: string) => rt.input.keys.has(norm(bind(a)));
export const pressed = (a: string) => rt.input.pressed.has(norm(bind(a)));
let wheelX = 0, wheelY = 0;

export function bindInput(el: HTMLElement) {
  const kd = (e: KeyboardEvent) => {
    const gs = useGame.getState();
    if (gs.screen !== 'play') return;
    const code = norm(e.code);
    if (['Tab', 'Space', 'ControlLeft', 'ArrowUp', 'ArrowDown'].includes(code)) e.preventDefault();
    if (gs.dialogue) { if (!e.repeat && ['Space', 'Enter', 'KeyQ', 'KeyE'].includes(code)) gs.advance(); return; }
    if (code === 'Escape') { if (gs.panel) gs.setPanel(null); else gs.setPanel('pause'); return; }
    if (gs.panel) { const toggles: Record<string, string> = { map: 'map', journal: 'journal', inventory: 'inv', dex: 'dex', team: 'team', powers: 'powers' }; for (const a in toggles) if (code === norm(bind(a)) && gs.panel === toggles[a] && !e.repeat) gs.setPanel(null); return; }
    if (e.repeat) return;
    const panelFor: Record<string, Parameters<typeof gs.setPanel>[0]> = { map: 'map', journal: 'journal', inventory: 'inv', dex: 'dex', team: 'team', powers: 'powers' };
    for (const a in panelFor) if (code === norm(bind(a))) { gs.setPanel(panelFor[a]); return; }
    if (code === norm(bind('switch'))) { rt.input.tab = performance.now(); rt.input.tabHeld = true; wheelX = wheelY = 0; return; }
    if (!rt.input.keys.has(code)) rt.input.pressed.add(code);
    rt.input.keys.add(code);
  };
  const ku = (e: KeyboardEvent) => {
    const code = norm(e.code);
    rt.input.keys.delete(code);
    if (code === norm(bind('switch')) && rt.input.tabHeld) {
      rt.input.tabHeld = false;
      const ui = useUI.getState();
      if (ui.wheel) { const uid = useGame.getState().teamSlots[ui.sel]; useUI.setState({ wheel: false, sel: -1 }); if (ui.sel >= 0 && uid) switchTo(uid); }
      else if (performance.now() - rt.input.tab < 300) cycleNext();
    }
  };
  const mm = (e: MouseEvent) => {
    if (!document.pointerLockElement) return;
    if (useUI.getState().wheel) {
      wheelX = Math.max(-120, Math.min(120, wheelX + e.movementX)); wheelY = Math.max(-120, Math.min(120, wheelY + e.movementY));
      if (Math.hypot(wheelX, wheelY) > 35) {
        const ang = Math.atan2(wheelY, wheelX);
        const angles = [-Math.PI / 2, -Math.PI / 6, Math.PI / 6, Math.PI / 2, 5 * Math.PI / 6, -5 * Math.PI / 6];
        let sel = 0, best = Infinity;
        for (let i = 0; i < angles.length; i++) { let d = Math.abs(ang - angles[i]); if (d > Math.PI) d = Math.PI * 2 - d; if (d < best) { best = d; sel = i; } }
        useUI.setState({ sel });
      }
      return;
    }
    rt.input.dx += e.movementX; rt.input.dy += e.movementY;
  };
  const click = () => { if (!matchMedia('(pointer: coarse)').matches && useGame.getState().screen === 'play' && !useGame.getState().panel && !useGame.getState().dialogue && !document.pointerLockElement) el.requestPointerLock?.(); };
  const blur = () => {
    rt.input.keys.clear(); rt.input.pressed.clear(); rt.input.released.clear();
    rt.input.tabHeld = false; rt.input.dx = rt.input.dy = 0; wheelX = wheelY = 0;
    useUI.setState({ wheel: false, sel: -1 });
  };
  const visibility = () => { if (document.hidden) blur(); };
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('mousemove', mm); el.addEventListener('click', click); window.addEventListener('blur', blur);
  const lockChange = () => { const gs = useGame.getState(); if (!document.pointerLockElement && gs.screen === 'play' && !gs.panel && !gs.dialogue && rt.playing) gs.setPanel('pause'); };
  document.addEventListener('pointerlockchange', lockChange);
  return () => { blur(); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('mousemove', mm); el.removeEventListener('click', click); window.removeEventListener('blur', blur); document.removeEventListener('pointerlockchange', lockChange); };
}

// ------------------------------------------------------------------ spawn / switching
export function spawnPlayer(pos: THREE.Vector3, yaw = 0) {
  const gs = useGame.getState();
  const mon = gs.mons[gs.activeUid];
  if (rt.player) removeEnt(rt.player);
  const p = makePlayerEnt(mon, pos, yaw);
  p.pos.y = Math.max(pos.y, heightAt(pos.x, pos.z));
  rt.player = p; addEnt(p);
  pl.mode = 'ground'; pl.energy = pl.maxEnergy; pl.breath = 1; pl.dodgeT = 0; pl.atkLock = 0; pl.ultBusy = 0; pl.faint = 0; pl.tree = null; rt.mega = { active: false, t: 0, form: '' };
  rt.max = { active: false, t: 0, kind: '', form: '', uid: '', scale: 1, height: 1, radius: 1, maxHp: 0, hp: 0 };
  rt.zCharge = 0; rt.zBusy = false; rt.zUsed = false;
  rt.cam.yaw = yaw + Math.PI; rt.lockInput = false; rt.evolving = null; rt.target = null;
}
export const teleportPlayer = (x: number, z: number, y?: number) => { const p = rt.player; if (!p) return; p.pos.set(x, y ?? Math.max(heightAt(x, z), 0) + 0.2, z); p.vel.set(0, 0, 0); p.knock.set(0, 0, 0); pl.mode = 'ground'; };

function cycleNext() {
  const gs = useGame.getState(); const team = activeTeamUids(gs.teamSlots);
  const cur = team.indexOf(gs.activeUid);
  const view = { slots: gs.teamSlots, mons: gs.mons, unlocked: gs.unlocked };
  for (let i = 1; i <= team.length; i++) {
    const u = team[(cur + i + team.length) % team.length];
    if (u && switchBlockReason(view, u, gs.activeUid) === null) { switchTo(u); return; }
  }
  const others = team.filter((u) => u !== gs.activeUid && switchBlockReason(view, u, gs.activeUid) === null);
  gs.notify(others.length ? 'No other team members are available yet.' : 'Only one partner is available. Free the locked friends or assign a caught Pokémon to slot 5/6.', 'info');
}
export function endMega(silent = false) {
  const p = rt.player; if (!p || !rt.mega.active) return;
  rt.mega.active = false; const mon = p.mon!;
  setPlayerModel(p, mon.sp);
  if (!silent) { fx.burst(V().set(p.pos.x, p.pos.y + 1, p.pos.z), '#ffffff', 30, 8, 0.4, 0.8); fx.ring(p.pos.x, p.pos.y + 0.3, p.pos.z, '#ffffff', 6, 0.6); useGame.getState().notify('The transformation fades.', 'info'); }
}
function entrance(p: Ent) {
  const line = lineOfSp(p.sp), c = V().set(p.pos.x, p.pos.y + 0.5, p.pos.z);
  sfx('switch', 1, p.pos);
  fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, TYPE_COLORS[p.types[0]], 5, 0.7);
  if (line === 'charmander') { for (let i = 0; i < 40; i++) { const a = i * 0.5; fx.emit(c.x + Math.cos(a) * (i * 0.04), c.y + i * 0.05, c.z + Math.sin(a) * (i * 0.04), Math.cos(a) * 3, 4, Math.sin(a) * 3, i % 2 ? '#ff7a1a' : '#ffe45a', 0.4, 0.7); } p.vel.y = 6; }
  else if (line === 'torchic') { fx.burst(c, '#ffb03a', 24, 6, 0.3, 0.7, 4, 3); fx.burst(c, '#fff2c0', 14, 4, 0.2, 0.8, 8, 2); p.vel.y = 12; }
  else if (line === 'treecko') { for (let i = 0; i < 30; i++) fx.emit(c.x + (Math.random() - 0.5) * 3, c.y + 3 + Math.random() * 3, c.z + (Math.random() - 0.5) * 3, 0, -3, 0, i % 2 ? '#5fe84a' : '#b8ff6a', 0.35, 0.9); p.pos.y += 2.5; }
  else { fx.burst(c, '#6ac8ff', 26, 7, 0.3, 0.8, 6, 4); fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ffffff', 3, 0.5); for (let i = 0; i < 10; i++) fx.emit(c.x, c.y, c.z, (Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4, '#ffffff', 0.25, 1, 2); }
  p.m.group.scale.setScalar(PLAYER_SCALE * 0.3); pl.spawnProtect = 0.35;
}
export function switchTo(uid: string) {
  const gs = useGame.getState(); const p = rt.player;
  if (!p || uid === gs.activeUid || pl.switchCd > 0 || pl.ultBusy > 0 || rt.evolving || rt.lockInput) return;
  const reason = switchBlockReason({ slots: gs.teamSlots, mons: gs.mons, unlocked: gs.unlocked }, uid, gs.activeUid);
  if (reason) { gs.notify(reason, 'warn'); return; }
  const mon = gs.mons[uid];
  gs.repairMoves(uid);
  if (mon.hp <= 0) { gs.notify(`${ALL_SPECIES[mon.sp].name} has fainted.`, 'warn'); return; }
  if (rt.mega.active) endMega(true);
  if (rt.max.active) endMax(true);
  mon.hp = Math.max(1, mon.hp);
  const old = gs.mons[gs.activeUid]; if (p.mon) old.hp = Math.max(1, p.hp);
  useGame.setState({ activeUid: uid });
  p.mon = mon; p.hp = mon.hp; setPlayerModel(p, mon.sp);
  p.cd = {}; pl.switchCd = 0.45; pl.mode = 'ground'; pl.jumps = 0; pl.tree = null; p.dash = null;
  if (p.pos.y > heightAt(p.pos.x, p.pos.z) + 2 && !MOVE[baseSp(p.sp)]?.fly) { pl.mode = 'ground'; }
  entrance(p); gs.bump(); gs.notify(`${p.name}, go!`, 'info');
  if (canEvolve(mon)) gs.notify(`${p.name} is ready to evolve! Press Y`, 'evo');
}

function tryMax() {
  const gs = useGame.getState(), p = rt.player;
  if (!p?.mon) return;
  const eligible = gs.powers.gmax.includes(p.mon.sp);
  const kind = eligible ? 'gigantamax' : 'dynamax';
  startMax(kind);
}

function tryZMove() {
  const gs = useGame.getState(), p = rt.player;
  if (!p?.mon) return;
  const blocked = transformBlock();
  if (blocked) { gs.notify(blocked, 'warn'); return; }
  if (rt.zUsed) { gs.notify('Z-Move already used in this battle. Z-Energy resets when the fight ends.', 'warn'); return; }
  if (rt.zCharge < 100) { gs.notify('Z-Energy is not charged yet. Land hits to fill it!', 'info'); return; }
  const crystal = Z_CRYSTALS.find((c) => gs.zCrystals.includes(c.id) && (gs.inv[c.item] ?? 0) > 0 && p.mon!.moves.some((id) => id && MOVES[id]?.type === c.type));
  if (!crystal) { gs.notify('No compatible Z-Crystal and move equipped.', 'warn'); return; }
  const mv = Z_MOVES[crystal.move]; if (!mv) return;
  const uid = p.mon.uid;
  rt.zBusy = true; pl.ultBusy = 2.2; p.inv = 999; p.vel.set(0, 0, 0); p.knock.set(0, 0, 0);
  rt.lockInput = true; rt.slowT = 0.6;
  useGame.setState({ flashWhite: 0.8, letterbox: true });
  sfx('roar', 1, p.pos);
  const col = TYPE_COLORS[mv.type], yaw0 = rt.cam.yaw;
  for (let i = 0; i < 36; i++) later(i * 0.03, () => { if (!p.alive || p.mon?.uid !== uid) return; const a = i * 0.65; fx.emit(p.pos.x + Math.cos(a) * 6, p.pos.y + 0.4, p.pos.z + Math.sin(a) * 6, -Math.cos(a) * 6, 5, -Math.sin(a) * 6, i % 2 ? col : '#ffffff', 0.5, 1); });
  rt.cam.cine = { t: 0, dur: 2.2, fn: (k, cam) => { const a = yaw0 + k * 4.5, r = 9 - k * 4; cam.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.5 + k * 3, p.pos.z + Math.cos(a) * r); cam.lookAt(p.pos.x, p.pos.y + p.m.h * 0.7, p.pos.z); }, done: () => { rt.lockInput = false; p.inv = 0.6; useGame.setState({ letterbox: false }); } };
  later(0.9, () => {
    if (!p.alive || p.mon?.uid !== uid) return;
    const target = rt.target && rt.target.alive ? rt.target : null;
    execMove(p, mv, target);
    useGame.setState({ flashWhite: 0.7 }); rt.cam.shake = 1.2; rt.slowT = 0.9;
    fx.burst(p.pos.clone().setY(p.pos.y + 1), col, 60, 12, 0.6, 1.6, 0, 4);
    fx.ring(p.pos.x, p.pos.y + 0.3, p.pos.z, col, 12, 1.2);
    consumeZCharge(); rt.zBusy = false; rt.zUsed = true;
    gs.notify(crystal.name + ' remains in your collection. One Z-Move per battle.', 'info');
    gs.showBanner(mv.name, 'Z-Move unleashed');
  });
}

// ------------------------------------------------------------------ evolution & mega
export function startEvolution() {
  const gs = useGame.getState(); const p = rt.player; if (!p || rt.evolving || rt.lockInput || pl.ultBusy > 0) return;
  const mon = gs.mons[gs.activeUid];
  if (!canEvolve(mon)) { gs.notify(ALL_SPECIES[mon.sp].next ? `${p.name} needs level ${ALL_SPECIES[mon.sp].next!.level} to evolve.` : `${p.name} is fully evolved.`, 'info'); return; }
  if (rt.mega.active) endMega(true);
  if (rt.max.active) endMax(true);
  rt.evolving = { t: 0, from: mon.sp, to: ALL_SPECIES[mon.sp].next!.to, uid: mon.uid, swapped: false };
  rt.lockInput = true; p.inv = 999; p.vel.set(0, 0, 0); p.knock.set(0, 0, 0); useGame.setState({ letterbox: true }); sfx('evolve', 1, p.pos);
  const yaw0 = rt.cam.yaw;
  rt.cam.cine = { t: 0, dur: 5.2, fn: (k, cam) => { const a = yaw0 + k * 5; const r = 5 + p.m.h * 1.2 - k * 1; cam.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.4 + p.m.h * 0.4 + Math.sin(k * 3) * 0.5, p.pos.z + Math.cos(a) * r); cam.lookAt(p.pos.x, p.pos.y + p.m.h * 0.55, p.pos.z); } };
}
function updateEvolution(dt: number) {
  const ev = rt.evolving; const p = rt.player; if (!ev || !p) return;
  ev.t += dt;
  const gs = useGame.getState();
  const col = TYPE_COLORS[ALL_SPECIES[ev.from].types[0]];
  p.m.group.rotation.y += dt * (1 + ev.t * 3);
  const pulse = PLAYER_SCALE * (1 + Math.sin(ev.t * (4 + ev.t * 4)) * 0.08);
  if (ev.t < 2.6) {
    p.m.flash(Math.min(1, ev.t / 1.5) * 1.2);
    p.m.group.scale.setScalar(pulse);
    if (Math.random() < 0.5) fx.ring(p.pos.x, p.pos.y + 0.3 + Math.random() * p.m.h, p.pos.z, ev.t % 0.4 < 0.2 ? '#ffffff' : col, 2 + ev.t, 0.7);
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 4; fx.emit(p.pos.x + Math.cos(a) * r, p.pos.y + Math.random() * 3, p.pos.z + Math.sin(a) * r, -Math.cos(a) * 6, 1.5, -Math.sin(a) * 6, i % 2 ? '#ffffff' : col, 0.3, 0.7); }
  } else if (!ev.swapped) {
    ev.swapped = true; gs.evolve(ev.uid);
    p.sp = gs.mons[ev.uid].sp; setPlayerModel(p, p.sp); p.hp = p.maxHp; gs.mons[ev.uid].hp = p.maxHp;
    p.m.flash(1.5); useGame.setState({ flashWhite: 1 }); sfx('boom', 1, p.pos); rt.cam.shake = 1;
    fx.flash(p.pos.x, p.pos.y + 1, p.pos.z, '#ffffff', 10, 1); for (let k = 0; k < 4; k++) fx.ring(p.pos.x, p.pos.y + 0.3 + k * 0.5, p.pos.z, k % 2 ? '#ffffff' : col, 8 + k * 3, 1 + k * 0.2);
    fx.burst(V().set(p.pos.x, p.pos.y + 1, p.pos.z), '#ffffff', 80, 14, 0.5, 1.2, 0, 3);
  } else {
    const k = Math.max(0, 1 - (ev.t - 2.6) / 1.6);
    p.m.flash(k * 1.5); p.m.group.scale.setScalar(PLAYER_SCALE * (1 + k * 0.15));
  }
  if (ev.t > 5.2) {
    rt.evolving = null; rt.lockInput = false; p.inv = 0.5; p.m.flash(0); p.m.group.scale.setScalar(PLAYER_SCALE);
    useGame.setState({ letterbox: false }); gs.showBanner(`${ALL_SPECIES[ev.from].name} evolved into ${ALL_SPECIES[ev.to].name}!`, `${ALL_SPECIES[ev.to].ability && 'Ability: ' + ALL_SPECIES[ev.to].ability.toUpperCase()}`);
    if (canEvolve(gs.mons[ev.uid])) gs.notify(`${p.name} can evolve again! Press Y`, 'evo');
    gs.bump();
  }
}
export function megaEvolve(y = false) {
  const gs = useGame.getState(); const p = rt.player; if (!p || rt.mega.active || rt.lockInput || pl.ultBusy > 0) return;
  if (rt.max.active) { gs.notify('Dynamax is active. It must end before Mega Evolution.', 'warn'); return; }
  const mon = gs.mons[gs.activeUid]; const f = MEGA_FORMS[mon.sp];
  if (!f) { gs.notify(`${p.name} cannot Mega Evolve in this form.`, 'info'); return; }
  const wantY = y && f.y;
  const form = wantY ? f.y! : f.x, stone = wantY ? f.yStone! : f.stone;
  if (!(gs.inv[stone] > 0)) { gs.notify(`You don't have the ${stone === 'bondPendant' ? 'Bond Pendant' : 'Mega Stone'} for that form.`, 'warn'); return; }
  if (gs.megaEnergy < 100) { gs.notify('Mega Energy is not full yet. Fight to build it!', 'info'); return; }
  useGame.setState({ megaEnergy: 0, letterbox: true }); rt.lockInput = true; p.inv = 999; p.vel.set(0, 0, 0); sfx('mega', 1, p.pos); rt.slowT = 0;
  const col = ALL_SPECIES[form].types.includes('dragon') ? '#8a6aff' : form === 'greninja-bond' ? '#8ad8ff' : TYPE_COLORS[ALL_SPECIES[form].types[0]];
  const yaw0 = rt.cam.yaw;
  const uid = mon.uid;
  const valid = () => rt.playing && rt.player === p && p.alive && p.mon?.uid === uid;
  rt.cam.cine = { t: 0, dur: 2.6, fn: (k, cam) => { const a = yaw0 + k * 4; const r = 8 - k * 3; cam.position.set(p.pos.x + Math.sin(a) * r, p.pos.y + 1.5 + k * 1.2, p.pos.z + Math.cos(a) * r); cam.lookAt(p.pos.x, p.pos.y + p.m.h * 0.6, p.pos.z); }, done: () => { rt.lockInput = false; p.inv = 0.6; useGame.setState({ letterbox: false }); } };
  for (let i = 0; i < 40; i++) later(i * 0.04, () => { if (!valid()) return; const a = i * 0.7; for (let j = 0; j < 3; j++) fx.emit(p.pos.x + Math.cos(a + j * 2) * 5, p.pos.y + 0.2, p.pos.z + Math.sin(a + j * 2) * 5, -Math.cos(a + j * 2) * 5, 4 + i * 0.1, -Math.sin(a + j * 2) * 5, j ? '#ffffff' : col, 0.5, 0.9); });
  later(1.1, () => {
    if (!valid()) return;
    setPlayerModel(p, form); p.m.flash(1.5); useGame.setState({ flashWhite: 1 }); rt.cam.shake = 1; sfx('boom', 1, p.pos);
    fx.flash(p.pos.x, p.pos.y + 1, p.pos.z, '#ffffff', 12, 0.9); for (let k = 0; k < 4; k++) fx.ring(p.pos.x, p.pos.y + 0.3 + k * 0.6, p.pos.z, k % 2 ? '#ffffff' : col, 9 + k * 4, 1 + k * 0.15);
    fx.pillar(p.pos.x, p.pos.y, p.pos.z, col, 2.2, 40, 1.1); fx.burst(V().set(p.pos.x, p.pos.y + 1, p.pos.z), col, 90, 16, 0.6, 1.4, 0, 3);
    rt.mega = { active: true, t: 60, form }; p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.25); gs.showBanner(ALL_SPECIES[form].name.toUpperCase(), form === 'greninja-bond' ? 'Battle Bond' : 'Mega Evolution — 60 seconds'); gs.bump();
  });
}

// ------------------------------------------------------------------ fainting
hooks.onPlayerDown = () => {
  const p = rt.player; if (!p) return;
  const gs = useGame.getState();
  if (pl.faint > 0) return;
  pl.faint = 2.4; p.alive = false; if (rt.mega.active) rt.mega.active = false; endMax(true);
  gs.mons[gs.activeUid].hp = 0;
  gs.notify(`${p.name} fainted!`, 'warn');
  useGame.setState({ stats: { ...gs.stats, deaths: gs.stats.deaths + 1 } });
  fx.burst(V().set(p.pos.x, p.pos.y + 1, p.pos.z), '#ffffff', 24, 6, 0.4, 0.9);
};
function updateFaint(dt: number) {
  const p = rt.player!; pl.faint -= dt;
  p.m.group.rotation.z = Math.min(1.5, (2.4 - pl.faint) * 1.2); p.m.play('hurt', 0.1);
  useGame.setState({ fade: Math.min(1, (2.4 - pl.faint) / 2) });
  if (pl.faint <= 0) {
    const gs = useGame.getState();
    const team = activeTeamUids(gs.teamSlots);
    const alt = team.find((u) => u !== gs.activeUid && gs.mons[u] && gs.mons[u].hp > 0);
    p.m.group.rotation.z = 0;
    if (alt) {
      gs.repairMoves(alt);
      p.alive = true; useGame.setState({ activeUid: alt }); p.mon = gs.mons[alt]; setPlayerModel(p, p.mon.sp); p.hp = p.mon.hp; refreshPlayerStats(p); p.inv = 2; entrance(p); gs.notify(p.name + ' takes over!', 'info');
    } else {
      for (const u of team) { const m = gs.mons[u]; if (m) m.hp = Math.ceil(maxHpOf(m) * 0.6); }
      p.alive = true; p.status = null; p.statusT = 0; p.stun = 0; p.hp = gs.mons[gs.activeUid].hp; refreshPlayerStats(p);
      const lost = Math.floor(gs.coins * 0.1); useGame.setState({ coins: gs.coins - lost, mons: { ...gs.mons } });
      gs.notify('All team members were exhausted... you wake at a safe place.', 'warn');
      if (rt.siege) { teleportPlayer(-660, -300); rt.siege.state = 'retry'; } else teleportPlayer(0, 34);
      rt.cave = null; rt.interior = null; setCaveFloor(null); useGame.setState({ cave: null, interior: null });
    }
    useGame.setState({ fade: 0 }); gs.bump();
  }
}

// ------------------------------------------------------------------ main update
const camFwd = V(), camRight = V(), wish = V();
export function updatePlayer(dt: number, realDt: number) {
  const p = rt.player; if (!p) return;
  const gs = useGame.getState();
  pl.switchCd = Math.max(0, pl.switchCd - dt); pl.dodgeCd = Math.max(0, pl.dodgeCd - dt); pl.atkLock = Math.max(0, pl.atkLock - dt); pl.hurtT = Math.max(0, pl.hurtT - dt);
  pl.wallCd = Math.max(0, pl.wallCd - dt); pl.ultBusy = Math.max(0, pl.ultBusy - dt); pl.iframes = Math.max(0, pl.iframes - dt); pl.noEnergyT = Math.max(0, pl.noEnergyT - dt); pl.spawnProtect = Math.max(0, pl.spawnProtect - dt);
  if (p.animT > 0) p.animT -= dt;
  for (const k in p.cd) if (p.cd[k] > 0) p.cd[k] -= dt;
  p.inv = Math.max(0, p.inv - dt);
  if (!p.alive) { updateFaint(dt); return; }
  if (rt.evolving) { updateEvolution(realDt); p.m.mixer.update(dt); p.m.group.position.copy(p.pos); return; }
  if (p.m.group.scale.x < PLAYER_SCALE && !rt.evolving) { const s = Math.min(PLAYER_SCALE, p.m.group.scale.x + dt * 3 * PLAYER_SCALE); p.m.group.scale.setScalar(s); }
  // wheel
  const ui = useUI.getState();
  if (rt.input.tabHeld && !ui.wheel && performance.now() - rt.input.tab > 260) { useUI.setState({ wheel: true, sel: -1 }); rt.slowT = Math.max(rt.slowT, 0.01); }
  if (rt.mega.active) { rt.mega.t -= dt; if (rt.mega.t <= 0) endMega(); }
  updateMax(dt);
  const mi = MOVE[baseSp(p.sp)] ?? MOVE.charmander;
  const form = pl.mode === 'fly' ? 1 : 1;
  const base = baseSp(p.sp);
  const line = lineOfSp(p.sp);
  const isGren = base === 'greninja';
  const isTreeckoLine = line === 'treecko';
  const canFly = !!mi.fly;
  const now = rt.time2;
  // ---- input vectors
  const yaw = rt.cam.yaw;
  camFwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)); camRight.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const f = (held('forward') ? 1 : 0) - (held('back') ? 1 : 0), r = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
  const locked = rt.lockInput || pl.ultBusy > 0 || !!rt.cam.cine && pl.ultBusy > 0;
  wish.set(0, 0, 0);
  if (!locked && !gs.panel) { wish.addScaledVector(camFwd, f).addScaledVector(camRight, r); }
  const moving = wish.lengthSq() > 0.01; if (moving) wish.normalize();
  const jumpHeld = !locked && held('jump'), downHeld = !locked && held('descend');
  const jumpPress = !locked && pressed('jump');
  pl.spaceHeld = jumpHeld;
  const inCombat = clock.t - pl.lastCombat < 4 || !!(rt.target && rt.target.alive);
  // ---- energy
  const sprintKey = !locked && held('sprint');
  // ---- targeting upkeep
  if (rt.target && !validTarget(rt.target, p, 60)) rt.target = null;
  // ---- actions
  if (!locked) {
    if (pressed('move1')) useMove(0); if (pressed('move2')) useMove(1); if (pressed('move3')) useMove(2); if (pressed('move4')) useMove(3);
    if (pressed('ball')) throwBall(); if (pressed('feed')) feedBerry(); if (pressed('target')) cycleTarget();
    if (pressed('cycleBall')) { const ids = ['pokeBall', 'greatBall', 'ultraBall']; const i = ids.indexOf(gs.ballSel); const nx = ids.find((_, k) => k > i && (gs.inv[ids[k]] ?? 0) > 0) ?? ids.find((id) => (gs.inv[id] ?? 0) > 0) ?? 'pokeBall'; useGame.setState({ ballSel: nx }); sfx('ui'); }
    if (pressed('evolve')) startEvolution(); if (pressed('mega')) megaEvolve(false); if (pressed('megaY')) megaEvolve(true);
    if (pressed('max')) tryMax(); if (pressed('zmove')) tryZMove();
    if (pressed('interact')) interact();
  }
  // ---- sneak
  pl.sneak = !locked && downHeld && pl.mode === 'ground' && p.grounded && !rt.cam.under;
  p.m.setOpacity(pl.sneak && isGren ? 0.35 : 1);
  // ---- dodge
  const wantsDodge = !locked && pressed('sprint') && pl.dodgeCd <= 0 && pl.dodgeT <= 0 && (inCombat || (moving && foes(p, 22).length > 0)) && pl.energy >= 8 && pl.mode !== 'climb';
  if (wantsDodge) {
    const dd = moving ? wish.clone() : V().copy(camFwd).negate();
    pl.dodgeT = isGren ? 0.38 : 0.3; pl.iframes = pl.dodgeT + 0.05; pl.dodgeCd = isGren ? 0.45 : 0.7; pl.energy -= 8;
    p.knock.set(dd.x * (isGren ? 24 : 18), 0, dd.z * (isGren ? 24 : 18)); p.animName = 'roll'; p.animT = 0.4; sfx('dodge', 1, p.pos);
    if (p.grounded) p.vel.y = 3;
    fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ffffff', 2.6, 0.35); fx.burst(V().set(p.pos.x, p.pos.y + 0.6, p.pos.z), isGren ? '#6a8aff' : '#e8e0c8', 12, 4, 0.3, 0.4);
    p.yaw = Math.atan2(dd.x, dd.z);
  }
  pl.dodgeT = Math.max(0, pl.dodgeT - dt);
  // ---- terrain/water info
  const th = heightAt(p.pos.x, p.pos.z);
  const wy = WATER_Y + waveAt(p.pos.x, p.pos.z, now);
  let g = groundAt(p.pos.x, p.pos.z, p.pos.y, 0.85);
  const deep = th < WATER_Y - 1.0 && g <= th + 0.02;
  const speedBoostK = (base === 'blaziken' || base === 'combusken') ? (inCombat ? Math.min(0.35, pl.speedBoost + dt * 0.12) : Math.max(0, pl.speedBoost - dt * 0.2)) : 0;
  pl.speedBoost = speedBoostK;
  const fireT = p.types.includes('fire') && !p.types.includes('water');
  const levitating = ALL_SPECIES[p.sp]?.ability === 'levitate';
  const lavaHere = regionAt(p.pos.x, p.pos.z).id === 'flame' ? lavaFactor(p.pos.x, p.pos.z) : 0;
  let spdMul = (p.status === 'paralyze' ? 0.55 : 1) * (1 + speedBoostK) * form * (pl.atkLock > 0 ? 0.7 : 1) * (lavaHere > 0.5 && !fireT && !levitating ? 0.75 : 1);

  // =============================================================== CLIMB
  if (pl.mode === 'climb' && pl.tree) {
    const t = pl.tree; const vy = (f * 8);
    pl.climbAng += r * -2.6 * dt;
    p.pos.y += vy * dt; p.vel.set(0, 0, 0); p.knock.set(0, 0, 0);
    const rr = t.r + p.radius * 0.8;
    p.pos.x = t.x + Math.cos(pl.climbAng) * rr; p.pos.z = t.z + Math.sin(pl.climbAng) * rr;
    p.yaw = Math.atan2(t.x - p.pos.x, t.z - p.pos.z);
    p.m.play(Math.abs(f) > 0 ? 'walk' : 'idle', 0.1, 1.6);
    const gy = Math.max(heightAt(p.pos.x, p.pos.z), 0);
    if (p.pos.y < gy) { pl.mode = 'ground'; p.pos.y = gy; pl.tree = null; }
    else if (p.pos.y >= t.top - 0.1) { p.pos.y = t.top + 0.5; p.pos.x = t.x + Math.cos(pl.climbAng) * 1.4; p.pos.z = t.z + Math.sin(pl.climbAng) * 1.4; pl.mode = 'ground'; pl.tree = null; p.vel.y = 0; pop(p.pos.x, p.pos.y + 2, p.pos.z, 'Canopy!', '#7aff9a'); sfx('pick', 1, p.pos); }
    else if (jumpPress) { const away = V().set(Math.cos(pl.climbAng), 0, Math.sin(pl.climbAng)); const dir = moving && f > 0 ? camFwd.clone() : away; p.vel.set(dir.x * 9, 12, dir.z * 9); p.knock.set(0, 0, 0); pl.mode = 'ground'; pl.tree = null; pl.jumps = 1; pl.wallCd = 0.3; sfx('jump', 1, p.pos); fx.burst(V().set(p.pos.x, p.pos.y, p.pos.z), '#7aff9a', 8, 3, 0.25, 0.4); }
    syncPlayerVisual(p, dt); return;
  }

  // =============================================================== FLY
  if (pl.mode === 'fly') {
    const boost = sprintKey && pl.energy > 4 && (moving || jumpHeld);
    const spd = (boost ? 34 : 16) * form * (p.status === 'paralyze' ? 0.6 : 1);
    const diving = downHeld && moving;
    const vyIn = (jumpHeld ? 8 : 0) - (downHeld ? (diving ? 15 : 10) : 0);
    const k = Math.min(1, dt * (moving || vyIn ? 4 : 2.2));
    p.vel.x += (wish.x * spd * (diving ? 1.25 : 1) - p.vel.x) * k; p.vel.z += (wish.z * spd * (diving ? 1.25 : 1) - p.vel.z) * k; p.vel.y += (vyIn * (boost ? 1.4 : 1) - p.vel.y) * k;
    if (boost) pl.energy -= 16 * dt; else if (pl.energy < pl.maxEnergy) pl.energy += 8 * dt;
    pl.boost = boost; pl.diving = diving;
    const prevY = p.pos.y;
    p.pos.x += (p.vel.x + p.knock.x) * dt; p.pos.z += (p.vel.z + p.knock.z) * dt; p.pos.y += p.vel.y * dt;
    p.knock.multiplyScalar(Math.exp(-dt * 6));
    p.pos.y = Math.min(p.pos.y, 520);
    collide(p.pos, p.radius, p.height);
    const ng = groundAt(p.pos.x, p.pos.z, Math.max(prevY, p.pos.y), 0.4);
    if (p.pos.y <= ng + 0.05 && p.vel.y <= 0.5) { pl.mode = 'ground'; p.pos.y = ng; p.vel.y = 0; pl.jumps = 0; p.grounded = true; sfx('land', 1, p.pos); fx.burst(V().set(p.pos.x, ng + 0.2, p.pos.z), '#d8c8a0', 10, 3, 0.3, 0.5); fx.ring(p.pos.x, ng + 0.1, p.pos.z, '#ffffff', 3, 0.4); }
    else if (p.pos.y < wy - 0.8 && th < WATER_Y - 1) { pl.mode = 'swim'; }
    if (moving) { const ty = Math.atan2(wish.x, wish.z); let df = ty - p.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); p.yaw += df * Math.min(1, dt * 8); }
    if (Math.random() < dt * 14) fx.emit(p.pos.x, p.pos.y + 0.8, p.pos.z, 0, -1, 0, boost ? '#ffd84a' : '#ffffff', boost ? 0.6 : 0.25, 0.5, 0);
    if (Math.random() < dt * 2) sfx('wing', 1, p.pos);
    p.flying = true; p.swimming = false; p.grounded = false;
    clampWorld(p); updateUpdrafts(p, dt, true);
    postUpdate(p, dt, moving, spd, boost);
    return;
  }
  p.flying = false;

  // =============================================================== GROUND & SWIM
  const walkWater = deep && isGren && !downHeld;
  const swimming = deep && !walkWater;
  if (walkWater) g = Math.max(g, wy - 0.05);
  p.swimming = swimming; pl.onWater = walkWater;
  pl.mode = swimming ? 'swim' : 'ground';
  const shallow = !deep && th < WATER_Y - 0.15;
  if (shallow) spdMul *= 0.85;
  const sprinting = sprintKey && pl.energy > 1 && moving && !pl.sneak && pl.noEnergyT <= 0 && !swimming;
  pl.sprint = sprinting;
  if (swimming) {
    const headUnder = p.pos.y + p.height * 0.8 < wy;
    let sw = mi.walk * 0.85 * spdMul * (isGren ? 2 : isTreeckoLine ? 1.08 : fireT ? 0.5 : 0.85) * (ALL_SPECIES[p.sp]?.ability === 'swiftswim' ? (rt.weather.kind === 'rain' || rt.weather.kind === 'storm' ? 1.6 : 1.4) : 1);
    if (sprintKey && pl.energy > 1 && moving) { sw *= 1.35; pl.energy -= (isGren ? 4 : 9) * dt; }
    const camDy = -Math.sin(rt.cam.pitch);
    const dive = headUnder || downHeld;
    const vyIn = (jumpHeld ? 4.5 : 0) - (downHeld ? 4.5 : 0) + (dive && f !== 0 ? camDy * sw * f * 0.9 : 0);
    const k = Math.min(1, dt * 5);
    p.vel.x += (wish.x * sw - p.vel.x) * k; p.vel.z += (wish.z * sw - p.vel.z) * k;
    const buoy = headUnder && !vyIn ? 0.8 : 0;
    const surfaceY = wy - p.height * 0.55;
    const target = !headUnder && !downHeld && !jumpHeld ? (surfaceY - p.pos.y) * 3 : vyIn + buoy;
    p.vel.y += (target - p.vel.y) * k;
    p.pos.x += (p.vel.x + p.knock.x) * dt; p.pos.z += (p.vel.z + p.knock.z) * dt; p.pos.y += p.vel.y * dt; p.knock.multiplyScalar(Math.exp(-dt * 6));
    p.pos.y = Math.max(p.pos.y, th + 0.3);
    if (p.pos.y > surfaceY + 0.3 && !jumpHeld) p.pos.y = Math.max(surfaceY, p.pos.y - 8 * dt);
    if (jumpPress && !headUnder) { pl.mode = 'ground'; p.vel.y = mi.jump * 0.9; p.pos.y += 0.3; sfx('jump', 1, p.pos); }
    // current
    if (regionAt(p.pos.x, p.pos.z).id === 'azure' && !isGren) { p.pos.x += Math.sin(p.pos.z * 0.01 + now * 0.1) * 0.9 * dt; p.pos.z += Math.cos(p.pos.x * 0.01) * 0.9 * dt; }
    // breath
    const rate = p.types.includes('water') ? 0 : fireT ? 0.11 : p.types.includes('grass') ? 0.05 : 0.07;
    if (headUnder) pl.breath = Math.max(0, pl.breath - rate * dt); else pl.breath = Math.min(1, pl.breath + dt * 0.8);
    if (pl.breath <= 0 && headUnder) {
      p.hp -= p.maxHp * 0.04 * dt;
      if (p.hp <= 0) { hooks.onPlayerDown(); return; }
      if (p.hp <= 1.01) p.vel.y = 5;
      if (Math.random() < dt * 3) pop(p.pos.x, p.pos.y + p.height, p.pos.z, 'Out of air!', '#9fd8ff');
    }
    if (fireT && headUnder && Math.random() < dt * 0.8) { p.hp -= p.maxHp * 0.01; if (p.hp <= 0) { hooks.onPlayerDown(); return; } }
    if (headUnder && Math.random() < dt * 5) fx.emit(p.pos.x + (Math.random() - 0.5), p.pos.y + p.height, p.pos.z + (Math.random() - 0.5), 0, 2, 0, '#bfefff', 0.12, 1.5, -1);
    if (Math.random() < dt * 4 && !headUnder) fx.emit(p.pos.x, wy, p.pos.z, (Math.random() - 0.5), 1.5, (Math.random() - 0.5), '#ffffff', 0.18, 0.5, 5);
    pl.energy = Math.min(pl.maxEnergy, pl.energy + 6 * dt);
    p.grounded = false;
  } else {
    pl.breath = Math.min(1, pl.breath + dt * 1.2);
    let target = (sprinting ? mi.sprint : mi.walk) * spdMul * (pl.sneak ? 0.5 : 1) * (walkWater ? 1.1 : 1);
    if (isGren && pl.sneak) target *= 1.2;
    if (sprinting) pl.energy -= 8 * dt;
    else if (pl.energy < pl.maxEnergy) pl.energy = Math.min(pl.maxEnergy, pl.energy + (inCombat ? 10 : 15) * dt);
    if (pl.energy <= 0.5 && sprintKey) pl.noEnergyT = 0.8;
    const grounded = p.grounded || pl.coyote > 0;
    const acc = (p.grounded ? 14 : 5) * dt;
    const dx = wish.x * target - p.vel.x, dz = wish.z * target - p.vel.z;
    p.vel.x += dx * Math.min(1, acc);
    p.vel.z += dz * Math.min(1, acc);
    p.vel.y -= 30 * dt;
    // jumping
    if (jumpPress) {
      const dbl = now - pl.lastSpace < 0.3;
      if (canFly && dbl && !swimming) { pl.mode = 'fly'; p.vel.y = 9; pl.lastSpace = -9; sfx('wing', 1, p.pos); fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ffffff', 4, 0.5); fx.burst(V().set(p.pos.x, p.pos.y + 0.3, p.pos.z), '#d8c8a0', 16, 5, 0.3, 0.6); p.grounded = false; pl.coyote = 0; }
      else if (grounded) { p.vel.y = mi.jump; pl.jumps = 1; p.grounded = false; pl.coyote = 0; sfx('jump', 1, p.pos); fx.burst(V().set(p.pos.x, p.pos.y + 0.1, p.pos.z), '#d8c8a0', 6, 2.5, 0.25, 0.4); pl.lastSpace = now; }
      else if (isTreeckoLine && pl.wallCd <= 0 && (pl.blocked || pl.wallTouchT > 0)) { const n = lastHit.lengthSq() > 0.01 ? lastHit : V().set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(-1); p.vel.set(n.x * 9.5, 13, n.z * 9.5); p.knock.set(0, 0, 0); pl.wallCd = 0.28; pl.wallTouchT = 0; pl.jumps = 1; p.yaw = Math.atan2(n.x, n.z); sfx('jump', 1, p.pos); fx.burst(V().set(p.pos.x, p.pos.y + 1, p.pos.z), '#7aff9a', 10, 4, 0.3, 0.5); pop(p.pos.x, p.pos.y + p.height + 0.5, p.pos.z, 'Wall Jump!', '#7aff9a'); pl.lastSpace = now; }
      else if (mi.dbl && pl.jumps < 2) { p.vel.y = mi.jump * 0.92; pl.jumps = 2; sfx('jump', 1, p.pos); fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ff8a3a', 3, 0.4); fx.burst(V().set(p.pos.x, p.pos.y + 0.1, p.pos.z), '#ff8a3a', 10, 3, 0.3, 0.4); pl.lastSpace = now; }
      else pl.lastSpace = now;
    }
    if (!jumpHeld && p.vel.y > 4) p.vel.y *= 0.9;
    pl.coyote = p.grounded ? 0.12 : Math.max(0, pl.coyote - dt);
    // move with collision
    const ox = p.pos.x, oz = p.pos.z;
    let nx = ox + (p.vel.x + p.knock.x) * dt, nz = oz + (p.vel.z + p.knock.z) * dt;
    p.knock.multiplyScalar(Math.exp(-dt * 7));
    pl.blocked = false;
    pl.wallTouchT = Math.max(0, pl.wallTouchT - dt);
    const feet = p.pos.y;
    const gN = groundAt(nx, nz, feet, 0.95);
    if (p.grounded && gN - feet > 0.95 && !(pl.onWater)) {
      // blocked by steep terrain: try sliding
      const gx = groundAt(nx, oz, feet, 0.95), gz = groundAt(ox, nz, feet, 0.95);
      if (gx - feet <= 0.95) nz = oz; else if (gz - feet <= 0.95) nx = ox; else { nx = ox; nz = oz; }
      pl.blocked = true; lastHit.set(ox - (nx + p.vel.x * dt), 0, oz - (nz + p.vel.z * dt)).normalize(); pl.wallTouchT = 0.18;
      if (isTreeckoLine && jumpHeld && f > 0) { p.vel.y = 7.2; p.grounded = false; if (Math.random() < dt * 10) fx.emit(p.pos.x, p.pos.y + 0.5, p.pos.z, 0, 1, 0, '#7aff9a', 0.22, 0.45); }
    }
    p.pos.x = nx; p.pos.z = nz;
    p.pos.y += p.vel.y * dt;
    const hit = collide(p.pos, p.radius, p.height);
    if (hit.hit) { pl.blocked = true; pl.wallTouchT = 0.22; lastHit.set(hit.nx, 0, hit.nz); const dot = p.vel.x * hit.nx + p.vel.z * hit.nz; if (dot < 0) { p.vel.x -= hit.nx * dot; p.vel.z -= hit.nz * dot; }
      if (hit.tree && isTreeckoLine && f > 0 && pl.wallCd <= 0) { pl.mode = 'climb'; pl.tree = hit.tree; pl.climbAng = Math.atan2(p.pos.z - hit.tree.z, p.pos.x - hit.tree.x); pop(p.pos.x, p.pos.y + p.height + 0.5, p.pos.z, 'Climb!', '#7aff9a'); sfx('jump', 1, p.pos); syncPlayerVisual(p, dt); return; }
    }
    // vertical resolve
    const g2 = walkWater ? Math.max(groundAt(p.pos.x, p.pos.z, p.pos.y, 0.85), wy - 0.05) : groundAt(p.pos.x, p.pos.z, Math.max(p.pos.y, feet), 0.85);
    if (p.pos.y <= g2 + (p.vel.y <= 0 ? 0.05 : -0.2)) {
      if (!p.grounded && p.vel.y < -9) { sfx('land', 1, p.pos); fx.burst(V().set(p.pos.x, g2 + 0.1, p.pos.z), walkWater ? '#ffffff' : '#d8c8a0', 8, 3, 0.3, 0.4); if (p.vel.y < -16) rt.cam.shake = Math.max(rt.cam.shake, 0.2); }
      if (p.vel.y <= 0) { p.pos.y = g2; p.vel.y = 0; if (!p.grounded) { pl.jumps = 0; } p.grounded = true; }
    } else p.grounded = false;
    if (walkWater && p.grounded && Math.random() < dt * 12 && moving) { fx.emit(p.pos.x, wy, p.pos.z, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, '#ffffff', 0.2, 0.5, 6); if (Math.random() < 0.2) fx.ring(p.pos.x, wy + 0.05, p.pos.z, '#ffffff', 1.6, 0.5); }
    if (lavaHere > 0.5 && p.grounded && !fireT && !levitating) { p.hp -= p.maxHp * 0.06 * dt; if (p.hp <= 0) { hooks.onPlayerDown(); return; } if (Math.random() < dt * 4) pop(p.pos.x, p.pos.y + p.height, p.pos.z, 'Scorched!', '#ff7a2a'); if (Math.random() < dt * 6) fx.emit(p.pos.x, p.pos.y, p.pos.z, 0, 3, 0, '#ff7a1a', 0.3, 0.5); }
    if (lavaHere > 0.5 && p.grounded && fireT && Math.random() < dt * 3) fx.emit(p.pos.x, p.pos.y, p.pos.z, 0, 2, 0, '#ffb04a', 0.2, 0.5);
    // facing
    if (moving && pl.dodgeT <= 0) { const ty = Math.atan2(wish.x, wish.z); let df = ty - p.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); p.yaw += df * Math.min(1, dt * 12); }
    else if (rt.target && pl.atkLock > 0) { const ty = Math.atan2(rt.target.pos.x - p.pos.x, rt.target.pos.z - p.pos.z); let df = ty - p.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); p.yaw += df * Math.min(1, dt * 14); }
    if (sprinting && Math.random() < dt * 10) fx.emit(p.pos.x, p.pos.y + 0.1, p.pos.z, (Math.random() - 0.5), 0.6, (Math.random() - 0.5), '#d8c8a0', 0.18, 0.4, 0);
    updateUpdrafts(p, dt, false);
  }
  p.swimming = swimming;
  if (swimming) { pl.mode = 'swim'; collide(p.pos, p.radius, p.height); }
  clampWorld(p);
  postUpdate(p, dt, moving, sprinting ? mi.sprint : mi.walk, false);
}
const lastHit = V();
function clampWorld(p: Ent) { const L = WORLD_LIMIT; if (Math.abs(p.pos.x) > L) { p.pos.x = Math.sign(p.pos.x) * L; p.vel.x = 0; } if (Math.abs(p.pos.z) > L) { p.pos.z = Math.sign(p.pos.z) * L; p.vel.z = 0; } }
function updateUpdrafts(p: Ent, dt: number, flying: boolean) {
  for (const u of UPDRAFTS) {
    const dx = p.pos.x - u[0], dz = p.pos.z - u[1];
    if (dx * dx + dz * dz < u[2] * u[2] && p.pos.y < u[3] && p.pos.y > heightAt(u[0], u[1]) - 1) {
      p.vel.y = Math.min(14, p.vel.y + (flying ? 20 : 52) * dt); p.grounded = false;
      if (Math.random() < dt * 20) fx.emit(p.pos.x + (Math.random() - 0.5) * 2, p.pos.y - 0.5, p.pos.z + (Math.random() - 0.5) * 2, 0, 6, 0, '#e8fbff', 0.3, 0.6);
      break;
    }
  }
}
function postUpdate(p: Ent, dt: number, moving: boolean, spd: number, boost: boolean) {
  const gs = useGame.getState();
  // mega aura
  if (rt.mega.active && Math.random() < dt * 25) { const c = p.sp.includes('mega-x') ? '#4aa8ff' : p.sp.includes('mega-y') ? '#ffcc30' : p.sp === 'greninja-bond' ? '#8ad8ff' : p.sp === 'sceptile-mega' ? '#c8ff50' : '#ff5a2a'; fx.emit(p.pos.x + (Math.random() - 0.5) * 1.2, p.pos.y + Math.random() * p.height, p.pos.z + (Math.random() - 0.5) * 1.2, 0, 2.5, 0, c, 0.35, 0.7); }
  if (pl.dodgeT > 0 && ALL_SPECIES[baseSp(p.sp)].types.includes('dark')) fx.emit(p.pos.x, p.pos.y + 1, p.pos.z, 0, 0.3, 0, '#4a3a8a', 0.7, 0.4);
  // anim
  let a = 'idle', sp = 1;
  const hs = Math.hypot(p.vel.x + p.knock.x, p.vel.z + p.knock.z);
  if (pl.hurtT > 0.15) a = 'hurt';
  else if (p.animT > 0 && p.animName) a = p.animName;
  else if (pl.mode === 'fly') { a = 'fly'; sp = boost ? 1.8 : hs > 4 ? 1.2 : 0.8; }
  else if (pl.mode === 'swim') { a = 'swim'; sp = hs > 1 ? 1 : 0.5; }
  else if (!p.grounded && p.vel.y > 1) a = 'run';
  else if (hs > 0.5 && moving) { a = pl.sprint ? 'run' : hs > 5 ? 'run' : 'walk'; sp = Math.max(0.7, Math.min(1.7, hs / spd * 1.2)); if (pl.sneak) { a = 'walk'; sp = 0.6; } }
  p.m.play(a, 0.12, sp);
  syncPlayerVisual(p, dt);
  // sync hp & mon — temporary Dynamax HP must never overwrite permanent HP
  p.hp = Math.min(p.hp, p.maxHp);
  if (p.mon) p.mon.hp = rt.max.active ? Math.min(p.mon.hp, maxHpOf(p.mon)) : p.hp;
  // regen out of combat
  if (clock.t - pl.lastCombat > 8 && p.hp < p.maxHp && p.hp > 0) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.006 * dt); }
  void gs;
}
function syncPlayerVisual(p: Ent, dt: number) {
  p.m.group.position.copy(p.pos); p.m.group.rotation.y = p.yaw;
  if (pl.mode === 'fly') { const pitch = Math.max(-0.5, Math.min(0.6, -p.vel.y * 0.04 + (pl.boost ? 0.3 : 0))); p.m.group.rotation.x += (pitch - p.m.group.rotation.x) * Math.min(1, dt * 6); }
  else p.m.group.rotation.x += (0 - p.m.group.rotation.x) * Math.min(1, dt * 8);
  if (pl.mode === 'swim') p.m.group.rotation.x = 0;
  p.m.mixer.update(dt);
  for (const fl of p.m.flames) { if (fl.name.startsWith('spin')) fl.rotation.z += dt * (pl.dodgeT > 0 ? 25 : 6); else { const k = 1 + Math.sin(clock.t * 18 + fl.id) * 0.18; fl.scale.set(k, 1 + Math.sin(clock.t * 23 + fl.id) * 0.25, k); } }
  if (p.flash > 0) p.m.flash(0.5); else if (!rt.evolving) p.m.flash(0);
  if (pl.spawnProtect > 0) p.m.flash(pl.spawnProtect);
}

// ------------------------------------------------------------------ camera
const focus = V(), camTmp = V();
let camDist = 7, camFov = 65;
export function updateCamera(realDt: number) {
  const cam = rt.camera, p = rt.player; if (!cam || !p) return;
  const gs = useGame.getState();
  if (rt.cam.cine) {
    const c = rt.cam.cine; c.t += realDt; const k = Math.min(1, c.t / c.dur);
    c.fn(k, cam);
    cam.fov += (65 - cam.fov) * 0.1; cam.updateProjectionMatrix();
    if (c.t >= c.dur) { rt.cam.cine = null; c.done?.(); }
    rt.input.dx = rt.input.dy = 0; focus.copy(p.pos); return;
  }
  const s = gs.settings;
  if (!gs.panel && !gs.dialogue && !useUI.getState().wheel) {
    rt.cam.yaw -= rt.input.dx * 0.0024 * s.sens; rt.cam.pitch += rt.input.dy * 0.0024 * s.sens * (s.invertY ? -1 : 1);
  }
  rt.input.dx = rt.input.dy = 0;
  rt.cam.pitch = Math.max(-0.55, Math.min(1.3, rt.cam.pitch));
  // soft lock-on bias
  if (rt.target && clock.t - pl.lastCombat < 1.4 && !gs.panel) { const ty = Math.atan2(p.pos.x - rt.target.pos.x, p.pos.z - rt.target.pos.z); let df = ty - rt.cam.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); rt.cam.yaw += df * Math.min(1, realDt * 1.3); }
  const wantDist = (pl.mode === 'fly' ? 10 + p.height * 0.85 : pl.mode === 'swim' ? 7 + p.height * 0.85 : 5.4 + p.height * 1.45) * (clock.t - pl.lastCombat < 2 ? 1.08 : 1);
  camDist += (wantDist - camDist) * Math.min(1, realDt * 3);
  const hy = p.height * (pl.mode === 'fly' ? 0.52 : 0.84);
  tmpFocus.set(p.pos.x, p.pos.y + hy, p.pos.z);
  focus.lerp(tmpFocus, Math.min(1, realDt * (pl.mode === 'fly' ? 9 : 14)));
  if (focus.distanceToSquared(tmpFocus) > 100) focus.copy(tmpFocus);
  const cp = Math.cos(rt.cam.pitch), sp2 = Math.sin(rt.cam.pitch);
  const dir = camTmp.set(Math.sin(rt.cam.yaw) * cp, sp2, Math.cos(rt.cam.yaw) * cp);
  const safe = safeCameraDistance(focus, dir, camDist, cameraBlocked);
  // Snap in to avoid clipping; ease back out when the obstruction clears.
  obstructedDist = safe < obstructedDist ? safe : obstructedDist + (safe - obstructedDist) * Math.min(1, realDt * 6);
  const dist = obstructedDist;
  const sh = s.shake ? rt.cam.shake : 0;
  cam.position.set(focus.x + dir.x * dist + (Math.random() - 0.5) * sh * 0.5, focus.y + dir.y * dist + (Math.random() - 0.5) * sh * 0.5, focus.z + dir.z * dist + (Math.random() - 0.5) * sh * 0.5);
  rt.cam.shake = Math.max(0, rt.cam.shake - realDt * 2.2);
  // over-the-shoulder offset
  const rx = Math.cos(rt.cam.yaw), rz = -Math.sin(rt.cam.yaw);
  cam.lookAt(focus.x + rx * 0.5, focus.y + 0.2, focus.z + rz * 0.5);
  const wantFov = s.fov + (pl.sprint ? 5 : 0) + (pl.boost ? 16 : pl.mode === 'fly' ? 6 : 0) + (pl.dodgeT > 0 ? 6 : 0) + (p.dash ? 10 : 0);
  camFov += (wantFov - camFov) * Math.min(1, realDt * 5);
  if (Math.abs(cam.fov - camFov) > 0.05) { cam.fov = camFov; cam.updateProjectionMatrix(); }
}
let obstructedDist = 7;
const tmpFocus = V();
export function resetCamera() { focus.set(rt.player?.pos.x ?? 0, (rt.player?.pos.y ?? 0) + 1, rt.player?.pos.z ?? 0); camDist = 7; obstructedDist = 7; }
export type { Mon };
void nearestTree; void FINAL_FORMS;
