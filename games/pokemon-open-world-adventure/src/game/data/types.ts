export type PType =
  | 'normal' | 'fire' | 'water' | 'grass' | 'electric' | 'ice' | 'fighting' | 'poison' | 'ground'
  | 'flying' | 'psychic' | 'bug' | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

/** Global damage tuning, kept in data so it can be balanced without touching combat code. */
export const FACTION_DAMAGE_SCALE = { ally: 1.5, enemy: 0.62 } as const;

export const TYPE_COLORS: Record<PType, string> = {
  normal: '#a8a77a', fire: '#ff7a2f', water: '#3f9cff', grass: '#5fcf4a', electric: '#ffd92f', ice: '#7fe3f0',
  fighting: '#d0402f', poison: '#b24fc0', ground: '#d8b45a', flying: '#9db6ff', psychic: '#ff5fa0', bug: '#a8c424',
  rock: '#b8a050', ghost: '#7a5fa8', dragon: '#6f4cff', dark: '#6b5648', steel: '#b8b8d0', fairy: '#ffa0d8',
};

// attacker -> [super effective, not very effective, immune]
const CHART: Record<PType, [PType[], PType[], PType[]]> = {
  normal: [[], ['rock', 'steel'], ['ghost']],
  fire: [['grass', 'ice', 'bug', 'steel'], ['fire', 'water', 'rock', 'dragon'], []],
  water: [['fire', 'ground', 'rock'], ['water', 'grass', 'dragon'], []],
  grass: [['water', 'ground', 'rock'], ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'], []],
  electric: [['water', 'flying'], ['electric', 'grass', 'dragon'], ['ground']],
  ice: [['grass', 'ground', 'flying', 'dragon'], ['fire', 'water', 'ice', 'steel'], []],
  fighting: [['normal', 'ice', 'rock', 'dark', 'steel'], ['poison', 'flying', 'psychic', 'bug', 'fairy'], ['ghost']],
  poison: [['grass', 'fairy'], ['poison', 'ground', 'rock', 'ghost'], ['steel']],
  ground: [['fire', 'electric', 'poison', 'rock', 'steel'], ['grass', 'bug'], ['flying']],
  flying: [['grass', 'fighting', 'bug'], ['electric', 'rock', 'steel'], []],
  psychic: [['fighting', 'poison'], ['psychic', 'steel'], ['dark']],
  bug: [['grass', 'psychic', 'dark'], ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'], []],
  rock: [['fire', 'ice', 'flying', 'bug'], ['fighting', 'ground', 'steel'], []],
  ghost: [['psychic', 'ghost'], ['dark'], ['normal']],
  dragon: [['dragon'], ['steel'], ['fairy']],
  dark: [['psychic', 'ghost'], ['fighting', 'dark', 'fairy'], []],
  steel: [['ice', 'rock', 'fairy'], ['fire', 'water', 'electric', 'steel'], []],
  fairy: [['fighting', 'dragon', 'dark'], ['fire', 'poison', 'steel'], []],
};

export function typeMult(atk: PType, def: PType[]): number {
  const [s, n, i] = CHART[atk];
  let m = 1;
  for (const d of def) {
    if (i.includes(d)) return 0;
    if (s.includes(d)) m *= 2;
    else if (n.includes(d)) m *= 0.5;
  }
  return m;
}

export function effLabel(m: number): string {
  if (m === 0) return 'No effect...';
  if (m >= 2) return 'Super effective!';
  if (m < 1) return 'Not very effective';
  return '';
}

/** Pick an attack type that is strong against the given defender types (used by adaptive enemies). */
export function counterType(def: PType[]): PType {
  const cands = Object.keys(TYPE_COLORS) as PType[];
  let best: PType = 'normal', bm = -1;
  for (const c of cands) {
    const m = typeMult(c, def);
    if (m > bm) { bm = m; best = c; }
  }
  return best;
}

export type Status = 'burn' | 'poison' | 'paralyze' | 'freeze';
export const STATUS_COLORS: Record<Status, string> = { burn: '#ff6a2a', poison: '#b24fc0', paralyze: '#ffe33a', freeze: '#8fe9ff' };
