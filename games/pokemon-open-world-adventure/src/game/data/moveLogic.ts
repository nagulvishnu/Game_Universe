import { MOVES } from './moves.ts';
import { ALL_SPECIES, LINES } from './species.ts';
import type { PType } from './types.ts';

export interface MoveMonLike {
  sp: string; level: number; learned: string[]; moves: string[];
}

export interface SwitchView {
  slots: readonly (string | null)[];
  mons: Record<string, { hp: number; orig?: boolean }>;
  unlocked?: Record<string, boolean>;
}

const BASIC: string[] = ['tackle', 'scratch', 'pound', 'peck'];

export const TYPE_FALLBACK: Record<PType, string[]> = {
  normal: ['tackle', 'scratch', 'pound'],
  fire: ['wember', 'ember', 'firepunch', 'flamethrower'],
  water: ['wwater', 'watergun', 'hydropump'],
  grass: ['wleaf', 'absorb', 'leafblade', 'solarbeam'],
  electric: ['wspark', 'thunderbolt'],
  ice: ['wice', 'icepunch', 'icebeam'],
  fighting: ['closecombat', 'pound'],
  poison: ['wpoison', 'tackle'],
  ground: ['earthquake', 'wrock'],
  flying: ['gust', 'peck', 'aerialace', 'hurricane'],
  psychic: ['wpsy', 'tackle'],
  bug: ['wleaf', 'tackle'],
  rock: ['wrock', 'pound'],
  ghost: ['shadowball', 'bite'],
  dragon: ['wdragon', 'dragonclaw', 'dragonrage'],
  dark: ['bite', 'nightslash'],
  steel: ['pound', 'wslam'],
  fairy: ['absorb', 'pound'],
};

export function validMoveIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const id of ids) if (typeof id === 'string' && MOVES[id] && !out.includes(id)) out.push(id);
  return out;
}

function lineBase(spId: string): string | undefined {
  const sp = ALL_SPECIES[spId];
  const line = sp?.line ?? (sp?.baseOf ? ALL_SPECIES[sp.baseOf]?.line : undefined);
  return line ? LINES[line]?.[0] : undefined;
}

export function speciesMovePool(spId: string, level = 99): string[] {
  const sp = ALL_SPECIES[spId];
  if (!sp) return [...BASIC];
  const out: string[] = [];
  const add = (ids: unknown) => { for (const id of validMoveIds(ids)) if (!out.includes(id)) out.push(id); };
  add(sp.mv);
  add(sp.learn?.filter(([lv]) => lv <= level).map(([, mv]) => mv));
  const base = lineBase(spId);
  if (base && base !== spId) add(ALL_SPECIES[base]?.learn?.filter(([lv]) => lv <= level).map(([, mv]) => mv));
  for (const t of sp.types) add(TYPE_FALLBACK[t] ?? []);
  add(BASIC);
  return out;
}

export function learnAt(spId: string, level: number): string[] {
  const sp = ALL_SPECIES[spId];
  const own = sp?.learn ? sp.learn.filter(([lv]) => lv <= level).map(([, mv]) => mv) : [];
  const base = lineBase(spId);
  const fromBase = base && base !== spId ? ALL_SPECIES[base]?.learn?.filter(([lv]) => lv <= level).map(([, mv]) => mv) ?? [] : [];
  return validMoveIds([...own, ...fromBase]);
}

export function initialMovesFor(spId: string, level: number): string[] {
  const normal = speciesMovePool(spId, level).filter((id) => !MOVES[id].ult).slice(0, 3);
  const ults = learnAt(spId, level).filter((id) => MOVES[id].ult);
  return [...normal, ...ults].slice(0, 4);
}

export function repairMonMoves(mon: MoveMonLike): boolean {
  const before = JSON.stringify([mon.learned, mon.moves]);
  let learned = validMoveIds(mon.learned);
  const pool = speciesMovePool(mon.sp, mon.level).filter((id) => !MOVES[id].ult);
  for (const id of pool) {
    if (learned.filter((x) => !MOVES[x].ult).length >= 3) break;
    if (!learned.includes(id)) learned.push(id);
  }
  if (!learned.some((id) => !MOVES[id].ult)) for (const id of BASIC) if (!learned.includes(id)) learned.push(id);
  mon.learned = learned;

  const slots: string[] = ['', '', '', ''];
  const taken = new Set<string>();
  const raw = Array.isArray(mon.moves) ? mon.moves : [];
  for (let i = 0; i < 4; i++) {
    const id = raw[i];
    if (typeof id !== 'string' || !MOVES[id] || !learned.includes(id) || taken.has(id)) continue;
    if (!!MOVES[id].ult !== (i === 3)) continue;
    slots[i] = id; taken.add(id);
  }
  const rest = learned.filter((id) => !MOVES[id].ult && !taken.has(id));
  for (let i = 0; i < 3; i++) {
    if (slots[i] || !rest.length) continue;
    const id = rest.shift()!; slots[i] = id; taken.add(id);
  }
  const ult = learned.find((id) => MOVES[id].ult && !taken.has(id));
  if (!slots[3] && ult) slots[3] = ult;
  mon.moves = slots;
  return JSON.stringify([mon.learned, mon.moves]) !== before;
}

export function switchBlockReason(view: SwitchView, uid: string, activeUid: string): string | null {
  if (!uid) return 'Empty team slot.';
  if (uid === activeUid) return null;
  if (!view.slots.includes(uid)) return 'That Pokémon is not in your active team.';
  const mon = view.mons[uid];
  if (!mon) return 'That Pokémon is not available.';
  if (mon.orig && !view.unlocked?.[uid]) return 'That original partner has not joined you yet \u2014 rescue them from an Order cage first.';
  if (mon.hp <= 0) return 'That Pokémon has fainted.';
  return null;
}
