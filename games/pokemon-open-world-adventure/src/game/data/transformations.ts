import { MOVES, type Move } from './moves.ts';
import type { PType } from './types';

export interface ZCrystalDef { id: string; item: string; name: string; type: PType; move: string; species?: string; desc: string }
export interface GMaxDef { species: string; form: string; move: string; desc: string }

const zMove = (id: string, name: string, type: PType, kind: Move['kind'], power: number, extra: Partial<Move> = {}): Move => ({
  id, name: 'Z-' + name, type, kind, power, cd: 12, range: kind === 'melee' ? 7 : 40, cost: 0,
  desc: 'Z-Move. ' + name + ' unleashed at full power.', ...extra,
});
const maxMove = (type: PType, name: string, kind: Move['kind'], extra: Partial<Move> = {}): Move => ({
  id: 'max-' + type, name: 'Max ' + name, type, kind, power: 150, cd: 0.8, range: kind === 'melee' ? 6 : 26,
  cost: 4, size: 1.2, desc: 'Dynamax-enhanced ' + name + '.', ...extra,
});

export const Z_MOVES: Record<string, Move> = Object.fromEntries([
  zMove('z-inferno', 'Inferno Overdrive', 'fire', 'stream', 340, { status: { s: 'burn', p: 0.8 }, count: 24, desc: 'Z-Move. A sun-sized flame column burns everything in a line.' }),
  zMove('z-hydro', 'Hydro Vortex', 'water', 'aoe', 320, { heal: 0.25, desc: 'Z-Move. A crushing vortex of water erupts around the user.' }),
  zMove('z-bloom', 'Bloom Doom', 'grass', 'multi', 300, { count: 18, heal: 0.35, desc: 'Z-Move. An endless storm of razor petals and vines.' }),
  zMove('z-thunder', 'Gigavolt Havoc', 'electric', 'line', 330, { status: { s: 'paralyze', p: 0.9 }, desc: 'Z-Move. A planet-sized bolt tears across the field.' }),
  zMove('z-blizzard', 'Subzero Slammer', 'ice', 'aoe', 310, { status: { s: 'freeze', p: 0.7 }, desc: 'Z-Move. A glacial detonation freezes the battlefield.' }),
  zMove('z-focus', 'Focused Fury', 'fighting', 'dash', 350, { contact: true, crit: 0.5, desc: 'Z-Move. A single, overwhelming martial strike.' }),
  zMove('z-acid', 'Acid Downpour', 'poison', 'stream', 300, { status: { s: 'poison', p: 0.9 }, desc: 'Z-Move. A torrent of corrosive sludge.' }),
  zMove('z-quake', 'Continental Crush', 'ground', 'aoe', 340, { size: 1.8, desc: 'Z-Move. The earth itself rises in a seismic shockwave.' }),
  zMove('z-sky', 'Stoked Sparksurfer', 'flying', 'dash', 320, { homing: true, desc: 'Z-Move. A soaring aerial dive that tracks its target.' }),
  zMove('z-psy', 'Shattering Psyche', 'psychic', 'line', 310, { homing: true, desc: 'Z-Move. A beam of pure psychic force.' }),
  zMove('z-swarm', 'Swarm Rampage', 'bug', 'multi', 290, { count: 20, desc: 'Z-Move. A million wings descend at once.' }),
  zMove('z-boulder', 'Gigant Rockfall', 'rock', 'aoe', 330, { desc: 'Z-Move. A mountain of stone crashes down.' }),
  zMove('z-shadow', 'Menacing Moonraze', 'ghost', 'projectile', 320, { homing: true, size: 1.8, heal: 0.3, desc: 'Z-Move. A spectral moon consumes the target.' }),
  zMove('z-dragon', 'Dragon Ascent', 'dragon', 'stream', 360, { desc: 'Z-Move. The user takes flight as a draconic beam tears forward.' }),
  zMove('z-night', 'Black Hole Eclipse', 'dark', 'aoe', 330, { crit: 0.5, desc: 'Z-Move. A sphere of pure darkness collapses inward.' }),
  zMove('z-steel', 'Steel Roller', 'steel', 'dash', 320, { contact: true, desc: 'Z-Move. A spinning mass of iron and light.' }),
  zMove('z-fairy', 'Twinkle Tackle', 'fairy', 'aoe', 310, { heal: 0.4, desc: 'Z-Move. A glittering burst of pure affection.' }),
  zMove('z-normal', 'Breakneck Blitz', 'normal', 'multi', 300, { count: 12, desc: 'Z-Move. An all-out flurry of overwhelming force.' }),
].map((m) => [m.id, m]));

export const MAX_MOVES: Record<PType, Move> = Object.fromEntries([
  ['normal', maxMove('normal', 'Strike', 'multi', { count: 10 })],
  ['fire', maxMove('fire', 'Flare', 'stream', { status: { s: 'burn', p: 0.6 } })],
  ['water', maxMove('water', 'Wave', 'stream', { heal: 0.15 })],
  ['grass', maxMove('grass', 'Vine', 'multi', { count: 12, heal: 0.2 })],
  ['electric', maxMove('electric', 'Lightning', 'line', { status: { s: 'paralyze', p: 0.6 } })],
  ['ice', maxMove('ice', 'Hail', 'aoe', { status: { s: 'freeze', p: 0.5 } })],
  ['fighting', maxMove('fighting', 'Combat', 'dash', { contact: true })],
  ['poison', maxMove('poison', 'Sludge', 'stream', { status: { s: 'poison', p: 0.7 } })],
  ['ground', maxMove('ground', 'Quake', 'aoe', { size: 1.4 })],
  ['flying', maxMove('flying', 'Gust', 'dash', { homing: true })],
  ['psychic', maxMove('psychic', 'Mind', 'line', { homing: true })],
  ['bug', maxMove('bug', 'Swarm', 'multi', { count: 14 })],
  ['rock', maxMove('rock', 'Rockfall', 'aoe', { size: 1.4 })],
  ['ghost', maxMove('ghost', 'Phantasm', 'projectile', { homing: true })],
  ['dragon', maxMove('dragon', 'Dragon', 'stream', {})],
  ['dark', maxMove('dark', 'Darkness', 'aoe', { crit: 0.3 })],
  ['steel', maxMove('steel', 'Steel', 'dash', { contact: true })],
  ['fairy', maxMove('fairy', 'Sparkle', 'aoe', { heal: 0.2 })],
]) as Record<PType, Move>;

export const GIGANTAMAX: Record<string, GMaxDef> = {
  charizard: { species: 'charizard', form: 'gmax-charizard', move: 'gmax-wildfire', desc: 'Gigantamax Charizard: scorching wings create a permanent fiery storm.' },
  blaziken: { species: 'blaziken', form: 'gmax-blaziken', move: 'gmax-inferno', desc: 'Gigantamax Blaziken: legs blaze with concentrated fire.' },
  sceptile: { species: 'sceptile', form: 'gmax-sceptile', move: 'gmax-verdant', desc: 'Gigantamax Sceptile: a living forest canopy.' },
  greninja: { species: 'greninja', form: 'gmax-greninja', move: 'gmax-torrent', desc: 'Gigantamax Greninja: a towering ninja of water.' },
  snorlax: { species: 'snorlax', form: 'gmax-snorlax', move: 'gmax-rest', desc: 'Gigantamax Snorlax: a mountain of slumber and bulk.' },
  lapras: { species: 'lapras', form: 'gmax-lapras', move: 'gmax-resonance', desc: 'Gigantamax Lapras: a singing island of ice and song.' },
};

export const GMAX_MOVES: Record<string, Move> = Object.fromEntries(Object.entries(GIGANTAMAX).map(([_sp, def]) => {
  const base = MAX_MOVES.fire;
  return [def.move, { ...base, id: def.move, name: 'G-Max ' + def.desc.split(':')[0].replace('Gigantamax ', ''), power: 250, desc: def.desc }];
}));

export const TRANSFORM_MOVES: Record<string, Move> = { ...Z_MOVES, ...Object.fromEntries(Object.values(MAX_MOVES).map((m) => [m.id, m])), ...GMAX_MOVES };

export const Z_CRYSTALS: ZCrystalDef[] = [
  { id: 'fire', item: 'zCrystalFire', name: 'Fireium Z', type: 'fire', move: 'z-inferno', desc: 'Unlocks the Fire-type Z-Move.' },
  { id: 'water', item: 'zCrystalWater', name: 'Hydro Z', type: 'water', move: 'z-hydro', desc: 'Unlocks the Water-type Z-Move.' },
  { id: 'grass', item: 'zCrystalGrass', name: 'Verdantium Z', type: 'grass', move: 'z-bloom', desc: 'Unlocks the Grass-type Z-Move.' },
  { id: 'electric', item: 'zCrystalElectric', name: 'Electrium Z', type: 'electric', move: 'z-thunder', desc: 'Unlocks the Electric-type Z-Move.' },
  { id: 'ice', item: 'zCrystalIce', name: 'Icium Z', type: 'ice', move: 'z-blizzard', desc: 'Unlocks the Ice-type Z-Move.' },
  { id: 'fighting', item: 'zCrystalFighting', name: 'Fightinium Z', type: 'fighting', move: 'z-focus', desc: 'Unlocks the Fighting-type Z-Move.' },
  { id: 'ground', item: 'zCrystalGround', name: 'Groundium Z', type: 'ground', move: 'z-quake', desc: 'Unlocks the Ground-type Z-Move.' },
  { id: 'flying', item: 'zCrystalFlying', name: 'Flyinium Z', type: 'flying', move: 'z-sky', desc: 'Unlocks the Flying-type Z-Move.' },
  { id: 'dragon', item: 'zCrystalDragon', name: 'Draconium Z', type: 'dragon', move: 'z-dragon', desc: 'Unlocks the Dragon-type Z-Move.' },
  { id: 'dark', item: 'zCrystalDark', name: 'Darkinium Z', type: 'dark', move: 'z-night', desc: 'Unlocks the Dark-type Z-Move.' },
];

const crystalByType = Object.fromEntries(Z_CRYSTALS.map((c) => [c.type, c])) as Partial<Record<PType, ZCrystalDef>>;

export interface MovelikeMon { sp: string; moves: string[] }

export function zMoveFor(mon: MovelikeMon, owned: Record<string, number>, unlocked: string[]): Move | null {
  for (const crystal of Z_CRYSTALS) {
    if (!unlocked.includes(crystal.id) || (owned[crystal.item] ?? 0) <= 0) continue;
    if (!mon.moves.some((id) => id && MOVES[id]?.type === crystal.type)) continue;
    return Z_MOVES[crystal.move];
  }
  return null;
}

export function maxMoveFor(baseId: string, types: PType[]): Move | null {
  const t = MOVES[baseId]?.type;
  if (t) return MAX_MOVES[t];
  return types.length ? MAX_MOVES[types[0]] : null;
}

export function crystalForType(t: PType): ZCrystalDef | undefined { return crystalByType[t]; }
export function gmaxFor(sp: string): GMaxDef | null { return GIGANTAMAX[sp] ?? null; }
export function isGmaxMove(id: string): boolean { return !!GMAX_MOVES[id]; }

Object.assign(MOVES, TRANSFORM_MOVES);
