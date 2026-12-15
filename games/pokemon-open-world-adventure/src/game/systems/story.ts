import { EXPLORATION_REWARDS, explorationCount } from '../data/campaign';
import * as THREE from 'three';
import { rt, Ent, removeEnt } from '../rt';
import { ALL_SPECIES, FINAL_FORMS, bst } from '../data/species';
import { CAMPS, HIDDEN, ARENAS, VILLAGES, GATE_POS, SANCT_POS, RINGS, RING_START, REGIONS, DOME_R } from '../data/world';
import { CAVE_BY_ID, caveAt, type CaveDef } from '../data/caves';
import { UNDER_ZONES } from '../data/underwater';
import { INTERIOR_BY_ID, interiorAt, type InteriorDef } from '../data/interiors';
import { QUEST_BY_ID } from '../data/quests';
import { ITEMS } from '../data/items';
import { useGame, ORIGINALS, maxHpOf, canEvolve } from '../store';
import { heightAt, regionAt, setCaveFloor } from '../world/terrain';
import { pickups, chunkManager } from '../scene/chunks';
import { pl, hooks, useUI, pop } from './state';
import { fx } from './fx';
import { sfx } from './audio';
import { makeHuman, spawnResident, clearWorldEnts, resetSites, clearResidents, goneRid, campLevel } from './ents';
import { spawnPlayer, teleportPlayer, resetCamera } from './player';
import { BOSSES, spawnBoss, bossEnts, clearBosses, despawnBoss } from './boss';
import { recruit, clock, later, clearTimers } from './combat';
import { startFishing, reelFishing } from './fishing';
import { fishingSpotAt } from '../data/fishing';
import { underwaterInteract } from './underwater';
import { nearbyPuzzleSwitch, activateSwitch } from './puzzles';
import { nearbyLegendary, tryLegendary } from './legendaries';
import { nearbyChallenge, startChallenge, completeChallenge } from './challenges';
import { legendaryDefeated } from './legendaries';

const V = () => new THREE.Vector3();
const say = (lines: [string, string][], done?: () => void) => useGame.getState().say(lines.map(([who, text]) => ({ who, text })), done);

let sessionGen = 0;
const cinematicMeshes: THREE.Object3D[] = [];
/** Game-clock timer that is cancelled on session reset and frozen while paused. */
const sessionLater = (d: number, fn: () => void) => { const g = sessionGen; later(d, () => { if (g === sessionGen && rt.playing) fn(); }); };

// ------------------------------------------------------------------ session
export function startSession(isNew: boolean) {
  const gs = useGame.getState();
  rt.playing = false; sessionGen++; clearTimers();
  setCaveFloor(null); rt.cave = null; rt.interior = null; rt.underwaterZone = null; useGame.setState({ cave: null, interior: null, underwater: false, oxygen: 1 });
  for (const m of cinematicMeshes) { rt.group.remove(m); m.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.geometry) mesh.geometry.dispose(); const mat = mesh.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose(); }); }
  cinematicMeshes.length = 0;
  clearBosses(); clearWorldEnts(); clearResidents(); resetSites(); fx.clear(); chunkManager.clear();
  for (const p of rt.projs) if (p.mesh) rt.group.remove(p.mesh);
  rt.projs.length = 0; rt.siege = null; rt.rings.active = false; rt.target = null; rt.cam.cine = null; rt.hitStop = 0; rt.slowT = 0;
  rt.quality = gs.settings.quality; rt.weather.kind = 'clear'; rt.weather.k = 0;
  const start = gs.pos ?? { x: 0, y: 0, z: 36 };
  const mon = gs.mons[gs.activeUid];
  if (mon.hp <= 0) mon.hp = Math.ceil(maxHpOf(mon) * 0.5);
  spawnPlayer(V().set(start.x, Math.max(heightAt(start.x, start.z), start.y), start.z), 0);
  chunkManager.warm(start.x, start.z, gs.settings.quality);
  resetCamera();
  rt.playing = true;
  useGame.setState({ fade: 0, letterbox: false, flashWhite: 0, dialogue: null, bossBar: null, siegeBar: null, panel: null });
  if (isNew) {
    sessionLater(0.6, () => say([
      ['Narrator', 'Deep in the Verdant Region, a small Charmander wakes beneath the ancient stones of Hollow Glade.'],
      ['Narrator', 'No trainer. No Poké Ball. Just a flame on its tail and a world full of friends — and enemies — waiting to be found.'],
      ['Narrator', 'Strange nets have been appearing across the forest. Something is hunting Pokémon. Explore, grow strong, and protect them.'],
      ['Controls', 'WASD move • Mouse look • Space jump • Shift sprint (tap Shift in combat to dodge) • E/R/F/V use moves • TAB switch • Q interact • B throw Ball • Z feed Berry'],
    ]));
  }
  stNextSave = 45; lastRegion = ''; siegeCheck = 3;
}

// ------------------------------------------------------------------ interaction
interface Inter { text: string; act: () => void; d: number }
let hint = '';
function findInteract(): Inter | null {
  const P = rt.player; if (!P || !P.alive) return null;
  const gs = useGame.getState();
  let best: Inter | null = null;
  const consider = (d: number, text: string, act: () => void) => { if (!best || d < best.d) best = { d, text, act }; };
  for (const e of rt.ents) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z);
    if (e.kind === 'npc' && d < 4.5) consider(d, `Talk to ${e.name}`, () => talkTo(e));
    else if (e.kind === 'captive' && e.inCage && d < 5.5) {
      const guards = rt.ents.some((g) => g.kind === 'enemy' && g.alive && Math.hypot(g.pos.x - e.pos.x, g.pos.z - e.pos.z) < 24);
      consider(d, guards ? 'Defeat the guards first!' : `Free the captive ${e.name}`, () => { if (!guards) freeCaptive(e); else gs.notify('The guards are still watching!', 'warn'); });
    } else if (e.kind === 'hurt' && d < 4.5) consider(d, `Help the ${e.name} (uses a Berry or Potion)`, () => helpHurt(e));
    else if (e.kind === 'sanct' && d < 4.5) consider(d, `Pet ${e.name}`, () => petSanct(e));
    else if (e.kind === 'wild' && d < 4 && !e.ai.aggro && (e.ai.temper === 'friendly' || e.trust > 30) && !e.boss) consider(d, `Pet ${e.name}`, () => { e.trust = Math.min(100, e.trust + 6); fx.burst(V().set(e.pos.x, e.pos.y + e.height + 0.4, e.pos.z), '#ff7aa8', 8, 3, 0.3, 0.8, -1, 2); pop(e.pos.x, e.pos.y + e.height + 0.6, e.pos.z, `♥ ${Math.round(e.trust)}%`, '#ff7aa8'); sfx('pick'); if (e.trust >= 100) recruit(e, 'friend'); });
  }
  const dg = Math.hypot(P.pos.x - GATE_POS[0], P.pos.z - GATE_POS[1]);
  if (dg < 7) consider(dg, 'Enter the Sanctuary Gate', () => travel('sanctuary'));
  const ds = Math.hypot(P.pos.x - SANCT_POS[0], P.pos.z - SANCT_POS[1]);
  if (ds < 9 && !rt.siege) consider(ds, 'Return through the Gate Crystal', () => travel('verdant'));
  if (ds < 40 && !rt.siege) consider(ds + 20, 'Manage the Sanctuary (C)', () => useGame.getState().setPanel('team'));
  if (rt.underwaterZone) {
    const pz = UNDER_ZONES.find((z) => z.id === rt.underwaterZone);
    if (pz) {
      const dt = Math.hypot(P.pos.x - pz.treasure.x, P.pos.z - pz.treasure.z);
      if (!gs.flags['ut_' + pz.id] && dt < 6) consider(dt - 5, 'Open sunken treasure', () => underwaterInteract());
      const dr = Math.hypot(P.pos.x - pz.relic.x, P.pos.z - pz.relic.z);
      if (!gs.flags['ur_' + pz.id] && dr < 6) consider(dr - 5, 'Investigate ancient artifact', () => underwaterInteract());
    }
  }
  const nearSwitch = nearbyPuzzleSwitch();
  if (nearSwitch) consider(nearSwitch.distance - 3, 'Activate ' + nearSwitch.puzzle.switches[nearSwitch.index].label, () => activateSwitch(nearSwitch.puzzle, nearSwitch.index));
  const nearLegend = nearbyLegendary();
  if (nearLegend) consider(nearLegend.distance - 4, 'Approach ' + nearLegend.def.name, () => tryLegendary(nearLegend.def));
  const nearChallenge = nearbyChallenge();
  if (nearChallenge && !gs.flags['challenge_' + nearChallenge.def.id]) consider(nearChallenge.distance - 3, nearChallenge.def.name, () => startChallenge(nearChallenge.def));
  const activeInterior = gs.interior ? INTERIOR_BY_ID[gs.interior] : null;
  const nearInterior = !gs.interior && !gs.cave ? interiorAt(P.pos.x, P.pos.z, 9) : null;
  if (activeInterior) {
    const de = Math.hypot(P.pos.x - activeInterior.exit[0], P.pos.z - activeInterior.exit[1]);
    if (de < 8) consider(de - 4, 'Leave ' + activeInterior.name, () => exitInterior(activeInterior));
    const service = activeInterior.kind === 'center' ? 'Heal your team' : activeInterior.kind === 'shop' ? 'Browse the market' : 'Study the research notes';
    consider(6, service, () => {
      if (activeInterior.kind === 'center') { healActiveTeam(); useGame.getState().notify('Your whole team is fully healed!', 'quest'); useGame.getState().saveGame(); }
      else if (activeInterior.kind === 'shop') useGame.getState().setPanel('shop');
      else { useGame.getState().setFlag('lab_studied'); useGame.getState().addItem('starShard', 2); useGame.getState().notify('Research notes decoded: +2 Star Shards', 'quest'); }
    });
  } else if (nearInterior) {
    const de = Math.hypot(P.pos.x - nearInterior.entrance[0], P.pos.z - nearInterior.entrance[1]);
    consider(de, 'Enter ' + nearInterior.name, () => enterInterior(nearInterior));
  }
  const fishSpot = fishingSpotAt(P.pos.x, P.pos.z);
  if (fishSpot) consider(fishSpot.r * 0.4, 'Fish at ' + fishSpot.name, () => startFishing(fishSpot));
  const activeCave = gs.cave ? CAVE_BY_ID[gs.cave] : null;
  const nearEntrance = !gs.cave ? caveAt(P.pos.x, P.pos.z, 9) : null;
  if (activeCave) {
    const de = Math.hypot(P.pos.x - activeCave.exit[0], P.pos.z - activeCave.exit[1]);
    if (de < 9) consider(de - 4, 'Exit ' + activeCave.name, () => exitCave(activeCave));
    const dt = Math.hypot(P.pos.x - activeCave.treasure[0], P.pos.z - activeCave.treasure[1]);
    if (dt < 8) consider(dt - 3, 'Investigate the hidden chamber', () => claimCaveTreasure(activeCave));
  } else if (nearEntrance) {
    const de = Math.hypot(P.pos.x - nearEntrance.entrance[0], P.pos.z - nearEntrance.entrance[1]);
    consider(de, 'Enter ' + nearEntrance.name, () => enterCave(nearEntrance));
  }
  return best;
}
export function interact() { if (reelFishing()) return; if (underwaterInteract()) return; const i = findInteract(); if (i) { sfx('ui'); i.act(); } }

function travel(to: 'sanctuary' | 'verdant') {
  const gs = useGame.getState();
  if (to === 'sanctuary' && !Object.keys(gs.unlocked).length) return;
  rt.lockInput = true; useGame.setState({ fade: 1, flashWhite: 0.5 }); sfx('evolve');
  const P = rt.player!; fx.burst(V().set(P.pos.x, P.pos.y + 1, P.pos.z), '#7affd8', 40, 8, 0.4, 1, 0, 3);
  sessionLater(0.9, () => {
    if (to === 'sanctuary') teleportPlayer(SANCT_POS[0], SANCT_POS[1] + 24); else teleportPlayer(GATE_POS[0], GATE_POS[1] + 12);
    resetCamera(); rt.lockInput = false; useGame.setState({ fade: 0 });
    if (to === 'sanctuary') { if (gs.discover('region', 'sanctuary')) { say([['Narrator', 'Beyond the glowing ring lies a hidden island paradise: shimmering glass domes, each a habitat, wrapped in untouched nature.'], ['Narrator', 'This is a place where Pokémon can live in peace. Your friends will wait here, and every Pokémon you save can call it home.']]); } }
  });
}

function enterCave(cave: CaveDef) {
  const gs = useGame.getState();
  rt.lockInput = true; useGame.setState({ fade: 1, flashWhite: 0.45 });
  sfx('evolve');
  sessionLater(0.7, () => {
    clearBosses();
    const [ix, iz] = cave.interior;
    setCaveFloor({ x: ix, z: iz, r: cave.radius + 16, y: cave.floorY, surfaceY: heightAt(ix, iz) });
    useGame.setState({ cave: cave.id }); rt.cave = cave.id;
    teleportPlayer(ix, iz, cave.floorY + 1.2);
    resetCamera(); rt.lockInput = false; useGame.setState({ fade: 0 });
    gs.discover('loc', cave.id); gs.emit('discover', cave.id);
    gs.showBanner(cave.name, cave.text);
    fx.ring(ix, cave.floorY + 0.4, iz, '#9fe8ff', cave.radius * 0.5, 1.2);
    if (cave.boss && (cave.boss !== 'kade' || gs.flags.siegeWon) && !gs.bossesDone.includes(cave.boss)) {
      const b = spawnBoss(cave.boss);
      if (b) {
        b.pos.set(ix + 18, cave.floorY + 0.5, iz + 12); b.ai.home.copy(b.pos); b.ai.aggro = false;
        b.boss!.arena = { x: ix, z: iz, r: cave.radius };
      }
    }
  });
}

function exitCave(cave: CaveDef) {
  if (cave.boss) despawnBoss(cave.boss);
  setCaveFloor(null);
  useGame.setState({ cave: null }); rt.cave = null;
  rt.lockInput = true; useGame.setState({ fade: 1 });
  sessionLater(0.6, () => {
    teleportPlayer(cave.entrance[0], cave.entrance[1]);
    resetCamera(); rt.lockInput = false; useGame.setState({ fade: 0 });
  });
}

function claimCaveTreasure(cave: CaveDef) {
  const gs = useGame.getState();
  const key = 'treasure_' + cave.id;
  if (gs.flags[key]) { gs.notify('This chamber has already been claimed.', 'info'); return; }
  gs.setFlag(key);
  gs.addItem(cave.crystal, 1);
  gs.addItem('starShard', 4);
  gs.emit('flag', cave.id);
  sfx('caught', 1, rt.player?.pos);
  const [x, z] = cave.treasure;
  fx.burst(V().set(x, cave.floorY + 1, z), '#ffe04a', 36, 8, 0.5, 1.2, 0, 3);
  gs.notify('Ancient Z-Crystal discovered inside ' + cave.name + '!', 'evo');
}

export function healActiveTeam() {
  const gs = useGame.getState();
  for (const uid of gs.teamSlots) { if (!uid) continue; const m = gs.mons[uid]; if (m) m.hp = maxHpOf(m); }
  if (rt.player) { rt.player.hp = rt.player.maxHp; if (rt.player.mon) rt.player.mon.hp = rt.player.maxHp; rt.player.status = null; }
  gs.bump();
  sfx('heal');
  if (rt.player) { fx.burst(V().set(rt.player.pos.x, rt.player.pos.y + 1, rt.player.pos.z), '#7aff9a', 24, 4, 0.3, 1, -1, 2); fx.ring(rt.player.pos.x, rt.player.pos.y + 0.2, rt.player.pos.z, '#7aff9a', 4, 0.7); }
  useGame.setState({ mons: { ...gs.mons } });
}

function enterInterior(def: InteriorDef) {
  const gs = useGame.getState();
  rt.lockInput = true; useGame.setState({ fade: 1 });
  sessionLater(0.55, () => {
    const [ix, iz] = def.floor;
    setCaveFloor({ x: ix, z: iz, r: def.radius + 10, y: def.floorY, surfaceY: heightAt(ix, iz) });
    rt.interior = def.id; useGame.setState({ interior: def.id });
    teleportPlayer(ix, iz, def.floorY + 1.2);
    resetCamera(); rt.lockInput = false; useGame.setState({ fade: 0 });
    gs.discover('loc', def.id); gs.emit('discover', def.id);
    gs.showBanner(def.name, def.kind === 'center' ? 'Pokémon Care Center' : def.kind === 'shop' ? 'Town Market' : 'Research Facility');
  });
}

function exitInterior(def: InteriorDef) {
  setCaveFloor(null); rt.interior = null; useGame.setState({ interior: null });
  rt.lockInput = true; useGame.setState({ fade: 1 });
  sessionLater(0.5, () => {
    teleportPlayer(def.entrance[0], def.entrance[1]);
    resetCamera(); rt.lockInput = false; useGame.setState({ fade: 0 });
  });
}

function freeCaptive(e: Ent) {
  const gs = useGame.getState();
  const c = CAMPS.find((q) => q.id === e.captiveOf); if (!c) return;
  const cage = rt.scene?.getObjectByName('cage:' + c.id); if (cage) cage.visible = false;
  useGame.setState({ freed: [...gs.freed, c.id] });
  sfx('caught'); fx.burst(V().set(e.pos.x, e.pos.y + 1, e.pos.z), '#ffe04a', 40, 8, 0.4, 1, 2, 3); fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, '#ffe04a', 6, 0.8);
  if (c.story) {
    const uid = 'o_' + c.story; const sp = ALL_SPECIES[gs.mons[uid].sp];
    gs.syncLevels(uid); useGame.setState({ unlocked: { ...gs.unlocked, [uid]: true } }); gs.seeDex(sp.id, 2);
    const lines: Record<string, [string, string][]> = {
      torchic: [['Torchic', 'Peep peep! You... saved me?! Those humans with the nets—they took so many of us!'], ['Torchic', 'I\'ll follow you! The old Sanctuary Gate in Hollow Glade glows when friends stand together. I\'ll wait for you there!']],
      treecko: [['Treecko', '...Finally. I could hear you fighting from inside the cage. You\'re loud — and brave.'], ['Treecko', 'The forest is my home. I\'ll show you how to climb it. Press TAB to switch to me anytime.']],
      froakie: [['Froakie', 'Ribbit! Did you see how I almost escaped? Almost!'], ['Froakie', 'Thank you! Let\'s stick together. A Pokémon that walks on water has to have good friends!']],
    };
    say(lines[c.story] ?? [], () => gs.notify(`${sp.name} joined your team! Press TAB to switch (hold TAB for the wheel).`, 'quest'));
  } else recruit(e, 'rescue');
  gs.emit('free', c.id);
  if (rt.ents.includes(e)) removeEnt(e);
  void gs;
  hooks.onFreed(c.id);
}
function helpHurt(e: Ent) {
  const gs = useGame.getState();
  const item = (gs.inv.superPotion ?? 0) > 0 ? 'superPotion' : (gs.inv.potion ?? 0) > 0 ? 'potion' : (gs.inv.berry ?? 0) > 0 ? 'berry' : '';
  if (!item) { gs.notify('You need a Berry or Potion to help it.', 'warn'); return; }
  useGame.setState({ inv: { ...gs.inv, [item]: gs.inv[item] - 1 } });
  gs.setFlag('rescued_' + e.npcId); gs.emit('rescue', e.npcId); sfx('heal');
  say([['Narrator', `You tend to the injured ${ALL_SPECIES[e.sp].name}. Its eyes brighten, and it nuzzles your flame in gratitude.`]], () => recruit(e, 'rescue'));
}
function petSanct(e: Ent) {
  const m = e.mon; if (!m) return;
  m.fr = Math.min(100, m.fr + 3); fx.burst(V().set(e.pos.x, e.pos.y + e.height + 0.4, e.pos.z), '#ff7aa8', 10, 3, 0.3, 0.9, -1, 2); sfx('pick');
  e.vel.y = 5; pop(e.pos.x, e.pos.y + e.height + 0.8, e.pos.z, `♥ ${m.fr}`, '#ff7aa8');
  useGame.getState().notify(`${e.name} Lv.${m.level} — friendship ${m.fr}%`, 'info');
  useUI.setState({ inspect: m.uid });
}

// ------------------------------------------------------------------ NPC dialogue
function talkTo(n: Ent) {
  const gs = useGame.getState(); const id = n.npcId; const q = gs.quests; const act = (k: string) => q[k]?.state === 'active';
  const name = n.name;
  const finalCount = ORIGINALS.filter((u) => gs.unlocked[u] && FINAL_FORMS.includes(gs.mons[u].sp)).length;
  if (id === 'elder') {
    if (!gs.flags.metElder) { gs.setFlag('metElder'); say([[name, 'Ah, a little flame wandering alone. I am Mossa. This ring of stones is the Sanctuary Gate — it only opens for those who gather friends.'], [name, 'The Obsidian Order has been netting Pokémon across the Verdant. A cry came from Meadow Snare, east of here. Follow the glow of the nets.'], [name, 'Tip: berries (Z) befriend wild Pokémon, and Poké Balls (B) can catch weakened ones. Both send them to the Sanctuary.']]); return; }
    const hints = [!gs.flags.vexDone ? 'Free your friends, then break the Order\'s outpost at Thornwatch, southwest of Brookside.' : '', finalCount < 4 && gs.flags.vexDone ? `Evolve all four friends (${finalCount}/4)... I fear the Order will come for the Sanctuary.` : '', gs.flags.siegeWon ? 'You saved our home. Now end it — the Citadel in Metropolis.' : ''].filter(Boolean);
    say([[name, hints[0] ?? 'Look after each other. A family is stronger than any trainer.']]); return;
  }
  if (id === 'farmer') {
    if (!q.s_berries) { say([[name, 'Hale\'s the name. The hamlet is hosting a berry feast, but the Order\'s hunters have scared off our pickers. Could you gather 5 Oran Berries from the meadows?']], () => gs.startQuest('s_berries')); return; }
    if (act('s_berries')) { if ((gs.inv.berry ?? 0) >= 5) { useGame.setState({ inv: { ...gs.inv, berry: gs.inv.berry - 5 } }); say([[name, 'Wonderful! These are perfect. Take this for your trouble!']], () => gs.emit('talk', 'farmer2')); } else say([[name, `Still ${Math.max(0, 5 - (gs.inv.berry ?? 0))} berries to go. Look in grassy meadows!`]]); return; }
    say([[name, 'The feast was a success! The kids even fed berries to the wild Pokémon by the river.']]); return;
  }
  if (id === 'child') {
    if (!q.s_skitty) { say([[name, 'My Skitty ran off near the river south of here... she was limping. Please find her!']], () => gs.startQuest('s_skitty')); return; }
    if (act('s_skitty') && gs.flags.rescued_skitty) { say([[name, 'Skitty came back with a little glow in her eyes... thank you!']], () => gs.emit('talk', 'child2')); return; }
    say([[name, act('s_skitty') ? 'Please find Skitty near the river!' : 'Skitty and I are playing in the garden now!']]); return;
  }
  if (id === 'ranger') {
    if (!q.s_injured) { say([[name, 'Ranger Cole. A Numel got caught in an ash slide south of here. I have nothing to heal it with. Could you bring a berry or potion?']], () => gs.startQuest('s_injured')); return; }
    say([[name, 'Be careful of the lava rivers — only Fire types can walk them safely. Charizard can fly over them.']]); return;
  }
  if (id === 'fisher') {
    if (!q.s_ocean) { say([[name, 'Old Brine has fished these waters for sixty years. There are glowing glyphs under the sea, I tell you! A Sunken Temple, a bottomless trench, a lonely isle far west...'], [name, 'Greninja swims like a dream. Charizard can fly over open water. Find them for me?']], () => gs.startQuest('s_ocean')); return; }
    say([[name, 'The sea keeps its secrets for those who dive deep. Beware the currents!']]); return;
  }
  if (id === 'sage') {
    if (!q.s_rings) { say([[name, 'The winds of the Skylands are alive. Fly through my eight sky rings in order, before they fade — it will test your wings!']], () => { gs.startQuest('s_rings'); startRings(); }); return; }
    if (act('s_rings') && !rt.rings.active) { say([[name, 'Try again! The first ring awaits.']], () => startRings()); return; }
    say([[name, 'Updrafts rise from the glowing pillars. Ride them to the floating isles. Rayquaza guards the Sky Temple above.']]); return;
  }
  if (id === 'mayor') {
    if (!q.s_help) { say([[name, 'Mayor Elara. Metropolis is frightened — the Order\'s facility hums day and night. Could you check on Pip, Dara and Old Moss? They need a friend.']], () => gs.startQuest('s_help')); return; }
    say([[name, 'Thank you for helping my people. Pokémon and humans can live together — if the Order is stopped.']]); return;
  }
  if (id === 'pip' || id === 'dara' || id === 'moss') {
    const lines: Record<string, string> = { pip: 'My Pidgey nest got knocked down by the wind! ...Oh, you steadied it? You\'re kind!', dara: 'The shop shelves collapsed in the tremor. Thanks for helping hold the door!', moss: 'I\'ve fed the plaza Pokémon for 40 years. Seems the storm clouds around here are not natural...' };
    say([[name, lines[id]]], () => { if (act('s_help') && !gs.helped.includes(id)) { useGame.setState({ helped: [...gs.helped, id] }); gs.emit('talk', id); } }); return;
  }
  if (id === 'prof') {
    say([[name, gs.flags.silvaDone ? 'Dr. Aria here. Silva\'s data mentions "Project X" — a creature engineered from the DNA of the most powerful Pokémon ever found. I never meant my research to reach them...' : 'I\'m Dr. Aria. I study how Pokémon live in the city. The Order\'s facility next door is... disturbing. Their power plant never sleeps.']]); return;
  }
  if (id.startsWith('tutor')) { gs.setPanel('tutor'); return; }
  if (id.startsWith('nurse:')) {
    healActiveTeam();
    say([[name, 'Welcome to the Pokémon Care Center! Your team has been fully healed. Take care out there!']], () => { gs.bump(); gs.saveGame(); }); return;
  }
  if (id.startsWith('clerk')) { gs.setPanel('shop'); return; }
  // villagers
  const lines = [
    'The Order\'s hunters passed through last week. They took a whole herd of Mareep...',
    rt.weather.kind === 'rain' ? 'Rain again! Good for the berries, at least.' : 'Lovely weather for a walk with the Pokémon.',
    gs.flags.siegeWon ? 'We heard you defended the Sanctuary! Everyone is talking about it.' : gs.flags.vexDone ? 'They say a Pokémon defeated Commander Vex! Was that you?' : 'Be careful out there. Nets in the forest!',
    'Pokémon and people have lived side by side here for generations.',
  ];
  say([[name, lines[Math.floor(Math.random() * lines.length)]]]);
}

// ------------------------------------------------------------------ rings challenge
function startRings() {
  clearRings();
  rt.rings.active = true; rt.rings.idx = 0; rt.rings.t = 110;
  RINGS.forEach((r, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(7, 0.5, 8, 28), new THREE.MeshBasicMaterial({ color: i === 0 ? '#ffe84a' : '#6ad8ff', transparent: true, opacity: 0.8, fog: false }));
    m.position.set(r[0], r[2], r[1]); const nx = RINGS[Math.min(i + 1, RINGS.length - 1)], d = V().set(nx[0] - r[0], nx[2] - r[2], nx[1] - r[1]); if (i === RINGS.length - 1) d.set(0, 0, -1); m.lookAt(m.position.clone().add(d));
    rt.group.add(m); rt.rings.meshes.push(m);
  });
  useGame.getState().notify('Sky rings are lit! Fly through them in order — 110 seconds.', 'quest');
}
function clearRings() { for (const m of rt.rings.meshes) rt.group.remove(m); rt.rings.meshes = []; rt.rings.active = false; useGame.setState({ ringHud: '' }); }
function updateRings(dt: number) {
  const P = rt.player!; const R = rt.rings; if (!R.active) return;
  R.t -= dt;
  R.meshes.forEach((m, i) => { m.visible = i >= R.idx; (m.material as THREE.MeshBasicMaterial).color.set(i === R.idx ? '#ffe84a' : '#6ad8ff'); m.rotation.z += dt * (i === R.idx ? 2 : 0.5); m.scale.setScalar(i === R.idx ? 1 + Math.sin(clock.t * 6) * 0.06 : 0.9); });
  const r = RINGS[R.idx];
  if (P.pos.distanceTo(V().set(r[0], r[2], r[1])) < 8) {
    R.idx++; sfx('pick'); fx.burst(V().set(r[0], r[2], r[1]), '#ffe84a', 30, 8, 0.5, 0.8); useGame.getState().emit('rings');
    if (R.idx >= RINGS.length) { clearRings(); useGame.getState().notify('All sky rings completed!', 'quest'); return; }
  }
  useGame.setState({ ringHud: `Ring ${R.idx + 1}/${RINGS.length} — ${Math.ceil(R.t)}s` });
  if (R.t <= 0) { clearRings(); useGame.getState().notify('Time is up! Talk to the Sky Sage to try again.', 'warn'); }
  void RING_START;
}

// ------------------------------------------------------------------ boss defeat & kills
let squadCd = 0;
const prevKill = hooks.onKill;
hooks.onKill = (e, by) => {
  prevKill(e, by);
  const gs = useGame.getState();
  if (e.kind === 'enemy' && e.campId) {
    const cs = rt.campState[e.campId]; const idx = Number(e.rid.split(':')[1]);
    if (cs) { cs.alive[idx] = false; if (cs.alive.every((a) => !a) && !gs.cleared.includes(e.campId)) campCleared(e.campId); }
  }
  if (e.rid && e.team === 'wild') goneRid.set(e.rid, rt.time2 + 420);
  if (e.team === 'order' && !e.boss) for (const o of rt.ents) if (o.kind === 'wild' && o.alive && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 30 && by === rt.player) o.trust = Math.min(99, o.trust + 8);
  if (e.boss) { onBossDefeated(e); if (['verdantor','abyssor','skywarde'].includes(e.bossId)) legendaryDefeated(e.bossId); }
  if (rt.challenge && e.rid === 'challenge:' + rt.challenge.id && by === rt.player) completeChallenge(rt.challenge.id);
  if (rt.siege) { rt.siege.foes = rt.siege.foes.filter((f) => f !== e); }
};
function campCleared(id: string) {
  const gs = useGame.getState(); const c = CAMPS.find((q) => q.id === id)!;
  useGame.setState({ cleared: [...gs.cleared, id] });
  if (rt.siege) return;
  gs.notify(`${c.name} cleared!`, 'quest'); gs.saveGame();
  const n = gs.cleared.length + 1;
  if (!c.boss && n <= 6) sessionLater(0.7, () => say([[['Grunt', 'Hunter', 'Grunt', 'Hunter', 'Grunt', 'Hunter'][n - 1], ['...We\'re done for. But HQ already knows about you. The Commander will hear about your strength!', 'That Pokémon... it\'s no ordinary one. I\'m sending the report to Commander Vex right now!', 'The Order has more camps than you realize. Bigger teams are already being equipped...', 'Report: Subject is dangerous. Requesting mechs and heavy hunters.', 'You can\'t stop them all. The Overseer is preparing something much bigger.', 'The Citadel hears everything. Your name is on the Overseer\'s desk now.'][n - 1]]]));
  if (n >= 2 && n % 2 === 0 && squadCd <= 0) { squadCd = 60; sessionLater(6, () => dispatchSquad(n)); }
}
function dispatchSquad(n: number) {
  const P = rt.player; if (!P || !P.alive || rt.siege || useGame.getState().panel) { squadCd = 5; return; }
  const reg = regionAt(P.pos.x, P.pos.z);
  const units = n >= 6 ? ['hunter', 'hunter', 'mech', 'hunter'] : n >= 4 ? ['hunter', 'hunter', 'mech'] : ['hunter', 'grunt', 'grunt'];
  const a0 = Math.random() * 6.28;
  units.forEach((u, i) => {
    const a = a0 + i * 0.5, x = P.pos.x + Math.cos(a) * 55, z = P.pos.z + Math.sin(a) * 55;
    if (heightAt(x, z) < 0.5) return;
    const e = makeHuman(u, reg.lv[0] + 3 + Math.floor(n / 2), V().set(x, 0, z), { campId: 'squad' }); e.ai.aggro = true;
  });
  useGame.getState().showBanner('ORDER RESPONSE SQUAD', 'Stronger capture teams have been dispatched!'); sfx('roar');
}
function onBossDefeated(e: Ent) {
  const gs = useGame.getState(); const id = e.bossId; const def = BOSSES[id];
  if (!def) return;
  if (!gs.bossesDone.includes(id)) useGame.setState({ bossesDone: [...gs.bossesDone, id] });
  for (const a of e.boss?.adds ?? []) if (rt.ents.includes(a) && a.alive) { a.alive = false; a.hp = 0; }
  rt.slowT = 1.2; rt.cam.shake = 1; fx.flash(e.pos.x, e.pos.y + 1, e.pos.z, '#ffffff', 14, 1); fx.pillar(e.pos.x, e.pos.y, e.pos.z, def.color, 3, 40, 1.4); sfx('boom');
  if (gs.quests['g_' + id] === undefined && def.arena) gs.startQuest('g_' + id);
  const stoneQuest = QUEST_BY_ID['g_' + id];
  const finish = () => { gs.emit('boss', id); gs.saveGame(); };
  if (def.human) {
    sessionLater(1.2, () => say(def.defeat.map((t) => [def.name.split(' ')[1] ?? def.name, t.replace(/^[^:]+: /, '')] as [string, string]), () => { finish(); if (id === 'voss') return; if (id === 'kade') startEnding(); }));
  } else {
    const stone = stoneQuest ? Object.keys(stoneQuest.reward.items ?? {})[0] : '';
    const pos = e.pos.clone(); const ey = pos.y;
    const yaw0 = rt.cam.yaw;
    rt.cam.cine = { t: 0, dur: 4.5, fn: (k, cam) => { const a = yaw0 + k * 3; cam.position.set(pos.x + Math.sin(a) * 9, ey + 4 + k * 3, pos.z + Math.cos(a) * 9); cam.lookAt(pos.x, ey + 3 + k * 4, pos.z); } };
    useGame.setState({ letterbox: true });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: ITEMS[stone]?.color ?? '#ffffff', fog: false }));
    orb.position.set(pos.x, ey + 1, pos.z); rt.group.add(orb); cinematicMeshes.push(orb);
    const disposeOrb = () => { rt.group.remove(orb); orb.geometry.dispose(); (orb.material as THREE.Material).dispose(); const i = cinematicMeshes.indexOf(orb); if (i >= 0) cinematicMeshes.splice(i, 1); };
    let t = 0;
    const animateOrb = () => {
      if (sessionGen !== g || !rt.playing) { disposeOrb(); return; }
      t += 0.03; orb.position.y = ey + 1 + Math.min(5, t * 4); orb.rotation.y += 0.15;
      fx.emit(orb.position.x, orb.position.y, orb.position.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, ITEMS[stone]?.color ?? '#fff', 0.35, 0.8);
      if (t > 3.5) disposeOrb(); else sessionLater(0.03, animateOrb);
    };
    const g = sessionGen;
    sessionLater(0.03, animateOrb);
    sessionLater(3.4, () => { sfx('quest'); useGame.setState({ letterbox: false }); say([[def.name, `...You have proven your heart and your strength. I yield to you.`], ['Narrator', `${def.name} entrusts you with ${ITEMS[stone]?.name ?? 'a treasure'}. ${ITEMS[stone]?.desc ?? ''}`]], finish); });
  }
}

// ------------------------------------------------------------------ siege (sanctuary defense)
const hub = V().set(SANCT_POS[0], 0, SANCT_POS[1]);
function allFinal() { const gs = useGame.getState(); return ORIGINALS.every((u) => gs.unlocked[u] && FINAL_FORMS.includes(gs.mons[u].sp)); }
let siegeCheck = 5;
function maybeStartSiege(dt: number) {
  siegeCheck -= dt; if (siegeCheck > 0) return; siegeCheck = 3;
  const gs = useGame.getState();
  if (rt.siege || gs.flags.siegeWon || !gs.flags.vexDone || !allFinal() || !['ignis', 'marlin', 'silva'].every((id) => gs.bossesDone.includes(id)) || !gs.freed.includes('c_sky') || rt.lockInput || rt.cam.cine || gs.dialogue || gs.panel || [...bossEnts.values()].some((b) => b.alive && b.ai.aggro)) return;
  if (rt.ents.some((e) => e.kind === 'enemy' && e.ai.aggro && e.alive)) return;
  beginSiege();
}
function beginSiege() {
  const gs = useGame.getState();
  rt.lockInput = true; useGame.setState({ fade: 1 }); sfx('roar');
  gs.notify('ALERT: The Obsidian Order is attacking the Sanctuary!', 'warn');
  sessionLater(1, () => {
    rt.cave = null; rt.interior = null; setCaveFloor(null); useGame.setState({ cave: null, interior: null });
    clearWorldEnts(); clearBosses(); resetSites(); clearResidents(); clearRings();
    teleportPlayer(SANCT_POS[0] + 6, SANCT_POS[1] + 6, heightAt(SANCT_POS[0], SANCT_POS[1]));
    rt.time = 19.4; rt.weather.kind = 'storm'; rt.weather.t = 0; rt.weather.next = 9999;
    rt.siege = { wave: 0, t: 4, integrity: 100, state: 'intro', foes: [], allies: [], done: false, commander: null, banner: '' };
    resetCamera(); useGame.setState({ fade: 0 }); rt.lockInput = false;
    const P = rt.player!; if (P.hp < P.maxHp * 0.6) { P.hp = P.maxHp * 0.6; if (P.mon) P.mon.hp = P.hp; }
    // allies: the other originals + strong residents
    const mons = gs.mons;
    for (const uid of gs.teamSlots) { if (!uid || uid === gs.activeUid) continue; const m = mons[uid]; if (!m) continue; m.hp = maxHpOf(m); const a = Math.random() * 6.28; const e = spawnResident(m, V().set(hub.x + Math.cos(a) * 8, 0, hub.z + Math.sin(a) * 8), 'ally'); rt.siege.allies.push(e); e.name = ALL_SPECIES[m.sp].name; }
    let count = 0;
    for (const uid of gs.residents) {
      const m = mons[uid]; if (!m || count > 13) continue; count++;
      const strong = !!gs.flags['guard_' + uid] || bst(m.sp) >= 380 || m.level >= 14;
      const a = Math.random() * 6.28, r = 6 + Math.random() * 14;
      const e = spawnResident(m, V().set(hub.x + Math.cos(a) * r, 0, hub.z + Math.sin(a) * r), strong ? 'ally' : 'sanct');
      if (strong) rt.siege.allies.push(e); else { e.shelter = true; }
    }
    say([['Elder Mossa', 'The Order has found us! They\'ve come by sea, with mechs and hunters!'], ['Elder Mossa', 'Your friends will fight beside you. The strong will shield the weak — protect the domes! Do not let them fall!'], ['Narrator', 'DEFEND THE SANCTUARY — three waves approach from the west.']]);
  });
}
function spawnWave(n: number) {
  const S = rt.siege!; const lv = 22 + n * 3;
  const comp: string[][] = [['grunt', 'grunt', 'grunt', 'grunt', 'hunter', 'hunter'], ['hunter', 'hunter', 'hunter', 'mech', 'grunt', 'grunt', 'grunt'], ['hunter', 'hunter', 'mech', 'mech', 'grunt', 'grunt']];
  comp[n - 1].forEach((u) => {
    const a = Math.PI + (Math.random() - 0.5) * 1.2, r = 82 + Math.random() * 14;
    const e = makeHuman(u, lv, V().set(hub.x + Math.cos(a) * r, 0, hub.z + Math.sin(a) * r), { campId: 'siege' }); e.ai.aggro = true; e.pos.y = Math.max(0.5, e.pos.y);
    S.foes.push(e); fx.pillar(e.pos.x, e.pos.y, e.pos.z, '#c8a8ff', 1, 8, 0.8);
  });
  if (n === 3) { const v = spawnBoss('voss'); if (v) { v.pos.set(hub.x - 74, heightAt(hub.x - 74, hub.z), hub.z - 6); v.ai.aggro = true; v.boss!.arena = { x: hub.x - 20, z: hub.z, r: 70 }; S.foes.push(v); S.commander = v; } }
  useGame.getState().showBanner(`WAVE ${n}`, n === 3 ? 'Admiral Voss leads the final assault!' : 'Hold the line!'); sfx('roar');
}
let domeFx = 0;
function updateSiege(dt: number) {
  const S = rt.siege!; const gs = useGame.getState(); const P = rt.player!;
  S.foes = S.foes.filter((f) => rt.ents.includes(f) && f.alive);
  // sync ally hp & revive logic
  for (const a of S.allies) if (a.mon) { a.mon.hp = Math.max(0, a.hp); }
  for (const e of [...rt.ents]) if (e.kind === 'ally' && !e.alive) { /* removed by update loop */ }
  if (S.state === 'intro') { S.t -= dt; if (S.t <= 0) { S.wave = 1; S.state = 'wave'; spawnWave(1); } }
  else if (S.state === 'wave') {
    // marching & dome damage
    let attackers = 0;
    for (const f of S.foes) { if (f.kind === 'enemy' && Math.hypot(f.pos.x - hub.x, f.pos.z - hub.z) < 30 && !rt.ents.some((o) => o.alive && (o.team === 'player' || o.team === 'sanct') && Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) < 9)) attackers++; }
    if (attackers) { S.integrity = Math.max(0, S.integrity - attackers * 0.9 * dt); domeFx -= dt; if (domeFx <= 0) { domeFx = 0.7; const a = Math.random() * 6.28, r = 20 + Math.random() * 25; fx.burst(V().set(hub.x + Math.cos(a) * r, 8, hub.z + Math.sin(a) * r), '#ff7a4a', 12, 8, 0.6, 0.7); fx.ring(hub.x + Math.cos(a) * r, 3, hub.z + Math.sin(a) * r, '#ff7a4a', 6, 0.5); rt.cam.shake = Math.max(rt.cam.shake, 0.15); sfx('boom'); } }
    else S.integrity = Math.min(100, S.integrity + dt * 0.8);
    // protect effect: shielded weaklings glow
    for (const e of rt.ents) if (e.kind === 'sanct' && e.shelter && Math.random() < dt * 1.5) fx.ring(e.pos.x, e.pos.y + 0.3, e.pos.z, '#9affd8', 1.6, 0.8);
    if (S.integrity <= 0) { S.state = 'fail'; S.t = 4; gs.showBanner('THE DOMES ARE FALLING!', 'Regroup! The team heals and the assault restarts.'); for (const f of S.foes) removeEnt(f); S.foes = []; if (S.commander) { S.commander = null; clearBosses(); } sfx('boom'); }
    else if (S.state === 'wave' && S.foes.length === 0) { S.state = S.wave >= 3 ? 'win' : 'between'; S.t = 4; if (S.wave < 3) gs.notify(`Wave ${S.wave} defeated! Next wave incoming...`, 'quest'); }
  } else if (S.state === 'between') { S.t -= dt; if (S.t <= 0) { S.wave++; S.state = 'wave'; spawnWave(S.wave); for (const m of Object.values(gs.mons)) if (m.orig) m.hp = Math.min(maxHpOf(m), m.hp + maxHpOf(m) * 0.25); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.25); if (P.mon) P.mon.hp = P.hp; for (const a of S.allies) if (a.alive) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.25); if (a.mon) a.mon.hp = a.hp; } } }
  else if (S.state === 'fail' || S.state === 'retry') {
    S.t -= dt; if (S.t <= 0) {
      for (const u of ORIGINALS) if (gs.unlocked[u]) gs.mons[u].hp = maxHpOf(gs.mons[u]);
      P.alive = true; P.hp = P.maxHp; if (P.mon) P.mon.hp = P.hp;
      for (const a of S.allies) if (a.alive && a.mon?.orig) { a.hp = a.maxHp; a.mon.hp = a.hp; }
      for (const foe of [...S.foes]) if (rt.ents.includes(foe)) removeEnt(foe);
      if (S.commander) { clearBosses(); S.commander = null; }
      S.foes = [];
      for (const a of [...rt.ents]) if (a.kind === 'ally' && !a.alive) removeEnt(a);
      S.allies = S.allies.filter((a) => a.alive && rt.ents.includes(a));
      S.integrity = 100; S.wave = 1; S.state = 'wave'; spawnWave(1);
      // re-spawn dead allies
      for (const u of ORIGINALS) if (u !== gs.activeUid && gs.unlocked[u] && !rt.ents.some((e) => e.kind === 'ally' && e.mon === gs.mons[u])) { const e = spawnResident(gs.mons[u], V().set(hub.x + 6, 0, hub.z + 6), 'ally'); S.allies.push(e); }
    }
  } else if (S.state === 'win') {
    S.t -= dt;
    if (S.t <= 0 && !S.done) {
      S.done = true; endSiege();
    }
  }
  useGame.setState({ siegeBar: { wave: S.wave, integrity: S.integrity, text: S.state === 'intro' ? 'Brace yourself...' : S.state === 'between' ? 'Wave cleared' : S.state === 'fail' ? 'Regrouping' : `Wave ${S.wave}/3 — ${S.foes.length} enemies` } });
}
function endSiege() {
  const gs = useGame.getState();
  rt.siege = null; useGame.setState({ siegeBar: null });
  rt.weather.kind = 'clear'; rt.weather.next = 30; rt.time = 6.4;
  for (const m of Object.values(gs.mons)) m.hp = maxHpOf(m);
  if (rt.player) { rt.player.hp = rt.player.maxHp; if (rt.player.mon) rt.player.mon.hp = rt.player.hp; }
  for (const e of [...rt.ents]) if (e.kind === 'ally' || e.kind === 'sanct') removeEnt(e);
  for (const e of [...rt.ents]) if (e.kind === 'enemy') removeEnt(e);
  clearResidents();
  gs.setFlag('siegeWon'); gs.emit('flag', 'siegeWon'); gs.showBanner('THE SANCTUARY STANDS', 'Dawn breaks over your home.');
  const r = rt.player!; fx.burst(V().set(r.pos.x, r.pos.y + 2, r.pos.z), '#9affd8', 60, 10, 0.5, 1.5, 0, 3);
  say([['Torchic', 'We did it! The domes held... everyone is safe!'], ['Treecko', '...The forest feels calmer. They won\'t forget this.'], ['Froakie', 'Group hug! Even you, Charmander— I mean, whoever is in front!'], ['Elder Mossa', 'You have built more than a refuge. You have built a family. But Voss spoke of a Citadel... the Overseer will not stop.'], ['Narrator', 'New objective: end the Obsidian Order at the Citadel in Metropolis.']], () => { gs.saveGame(true); });
}

// ------------------------------------------------------------------ ending
export function startEnding() {
  const gs = useGame.getState();
  gs.setFlag('gameWon'); gs.saveGame();
  useGame.setState({ fade: 1 });
  sessionLater(1.5, () => { useGame.setState({ screen: 'ending', fade: 0 }); rt.playing = false; if (document.pointerLockElement) document.exitPointerLock(); });
}

// ------------------------------------------------------------------ main story update
let stNextSave = 45, lastRegion = '', discT = 0, uiT = 0, pickT = 0;
export function updateStory(dt: number) {
  const P = rt.player; if (!P) return;
  const gs = useGame.getState();
  squadCd -= dt;
  const reg = regionAt(P.pos.x, P.pos.z);
  const dReg = Math.hypot(P.pos.x - reg.c[0], P.pos.z - reg.c[1]);
  const inRegion = dReg < reg.r * 0.9 && (P.pos.y > -2 || Math.abs(P.pos.y) < 40);
  rt.region = inRegion ? reg.id : rt.region;
  rt.playTimeAcc += dt;
  if (rt.playTimeAcc > 1) { useGame.setState({ playTime: gs.playTime + rt.playTimeAcc }); rt.playTimeAcc = 0; }
  // pickups (animate + collect)
  pickT += dt;
  for (const k of pickups) {
    const dx = k.mesh.position.x - P.pos.x, dz = k.mesh.position.z - P.pos.z;
    if (dx * dx + dz * dz < 3600) { k.mesh.rotation.y += dt * 2; k.mesh.position.y = k.baseY + Math.sin(rt.time2 * 2 + k.mesh.position.x) * 0.2; }
    if (dx * dx + dz * dz < 5.5 && Math.abs(k.mesh.position.y - P.pos.y - 1) < 3.5) {
      useGame.setState({ picked: [...gs.picked, k.id] }); gs.addItem(k.item, k.n); sfx('pick'); fx.burst(k.mesh.position, '#ffffff', 10, 3, 0.25, 0.5, -1, 2); chunkManager.removePickup(k.id); break;
    }
  }
  discT -= dt;
  if (discT <= 0) {
    discT = 0.6;
    // regions
    if (inRegion && !gs.discRegions.includes(reg.id)) gs.discover('region', reg.id);
    if (reg.id !== lastRegion && inRegion) { lastRegion = reg.id; if (gs.discRegions.includes(reg.id) && rt.playing && !gs.banner) gs.showBanner(reg.name, reg.desc.split('.')[0]); }
    if (gs.quests.m4?.state === 'active' && gs.discRegions.includes('sanctuary')) gs.emit('reach', 'sanctuary');
    for (const v of VILLAGES) if (!gs.discLocs.includes('v:' + v.id) && Math.hypot(P.pos.x - v.x, P.pos.z - v.z) < v.r + 20) { gs.discover('loc', 'v:' + v.id); gs.showBanner(v.name, 'Settlement discovered'); sfx('quest'); }
    for (const c of CAMPS) if (!gs.discLocs.includes('c:' + c.id) && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 55) gs.discover('loc', 'c:' + c.id);
    for (const a of ARENAS) if (!gs.discLocs.includes(a.id) && Math.hypot(P.pos.x - a.x, P.pos.z - a.z) < a.r + 40 && (!a.y || P.pos.y > a.y - 40)) { gs.discover('loc', a.id); gs.showBanner(a.name, 'A guardian\'s domain'); sfx('quest'); gs.startQuest('g_' + a.boss); }
    for (const h of HIDDEN) {
      if (gs.discLocs.includes(h.id)) continue;
      const d = Math.hypot(P.pos.x - h.x, P.pos.z - h.z);
      const hy = h.kind === 'ruin' && h.y ? h.y : (h.y && h.y > 100 ? h.y : heightAt(h.x, h.z));
      if (d < h.r && Math.abs(P.pos.y - hy) < (h.y && h.y > 100 ? 25 : 30) && (h.kind !== 'reef' && h.kind !== 'sunken' && h.kind !== 'trench' && h.kind !== 'ucave' || P.pos.y < 1)) {
        gs.discover('loc', h.id); gs.showBanner(h.name, h.text); sfx('quest'); gs.emit('discover', h.id);
        const r = h.reward; if (r.item) gs.addItem(r.item, r.n ?? 1); if (r.coins) useGame.setState({ coins: useGame.getState().coins + r.coins });
        fx.ring(P.pos.x, P.pos.y + 0.5, P.pos.z, '#ffe04a', 6, 1); for (const u of ORIGINALS) if (gs.unlocked[u]) gs.giveXp(u, 40);
        gs.saveGame();
      }
    }
  }
  // One-time exploration milestones, including discoveries from older saves.
  const found = explorationCount(useGame.getState().discLocs);
  for (const reward of EXPLORATION_REWARDS) if (found >= reward.n && !useGame.getState().flags['explorer_' + reward.n]) {
    gs.setFlag('explorer_' + reward.n);
    gs.addItem(reward.item, reward.amount);
    useGame.setState({ coins: useGame.getState().coins + reward.coins });
    gs.showBanner(reward.name, `${reward.n} landmarks explored · +${reward.coins} coins`);
  }
  // prompts
  uiT -= dt;
  if (uiT <= 0) {
    uiT = 0.12;
    const it = findInteract();
    const evo = !rt.cam.cine && clock.t - pl.lastCombat > 3 && P.mon && canEvolve(P.mon) ? 'Ready to evolve — press Y' : '';
    const nt = it ? `[Q] ${it.text}` : evo;
    if (nt !== hint) { hint = nt; gs.setPrompt(nt); }
    if (gs.megaEnergy !== undefined) gs.bump();
  }
  updateRings(dt);
  maybeStartSiege(dt);
  if (rt.siege) updateSiege(dt);
  // autosave
  stNextSave -= dt;
  if (stNextSave <= 0) { stNextSave = 45; if (!rt.siege && !rt.cam.cine && !rt.evolving) gs.saveGame(); }
  void REGIONS; void DOME_R; void campLevel;
}
rt.hooks.questDone = (id: string) => {
  const gs = useGame.getState();
  sfx('quest'); gs.saveGame();
  if (id === 'm1') sessionLater(0.6, () => say([['Narrator', 'Torchic is safe! New friends can be switched in with TAB — everyone you rescue shares a part of your experience.']]));
};
