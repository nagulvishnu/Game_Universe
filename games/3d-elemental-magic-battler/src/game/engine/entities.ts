import type { SpellSpec, StatusId, Slot, Style } from '../types';
import type { Stats } from '../progression';

export type FighterKind = 'player' | 'enemy' | 'boss' | 'dummy';
export type AIRole = 'brute' | 'caster' | 'guardian' | 'wisp' | 'elite' | 'boss' | 'dummy';
export type AnimState = 'idle' | 'cast' | 'charge' | 'ultimate' | 'fusion' | 'hit' | 'dodge' | 'victory' | 'defeat' | 'slam';

export interface KitSpell { element: string; spec: SpellSpec; cd: number; t: number; range: number }

export interface Status { t: number; dps: number; stacks: number; src: Fighter | null }

export interface Fighter {
  id: number;
  team: number;
  kind: FighterKind;
  name: string;
  x: number; z: number; y: number; vy: number;
  kx: number; kz: number;
  facing: number;
  moveX: number; moveZ: number;
  moving: number;
  radius: number;
  scale: number;
  color: string;
  elements: [string, string];
  stats: Stats;
  hp: number; mana: number;
  ult: number;
  shield: number; shieldT: number; shieldElement: string;
  statuses: Partial<Record<StatusId, Status>>;
  immune: Partial<Record<StatusId, number>>;
  cds: Record<Slot | 'dodge', number>;
  cdMax: Record<Slot | 'dodge', number>;
  anim: AnimState; animT: number; animDur: number;
  castLock: number;
  castSeq: number;
  invuln: number;
  dashT: number; dashX: number; dashZ: number;
  charge: { slot: 'primary' | 'secondary'; t: number } | null;
  dead: boolean; deadT: number;
  dmgMult: number;
  projSpeed: number;
  passives: string[];
  /** mastery/upgrade multipliers keyed by element or element:slot */
  power: Record<string, number>;
  lastCast: { primary: number; secondary: number };
  flashT: number;
  dealt: number;
  /** element style of the current cast, selects the gesture */
  gesture?: Style;
  /** cosmetic character model for mages */
  look?: string;
  /* AI */
  ai?: { role: AIRole; skill: number; think: number; strafe: number; kit: KitSpell[]; phase: number; windup: number; dodgeCd: number };
}

let nextId = 1;
export const newId = () => nextId++;

export function makeFighter(o: Partial<Fighter> & Pick<Fighter, 'team' | 'kind' | 'name' | 'stats' | 'elements' | 'color'>): Fighter {
  const zero = () => ({ primary: 0, secondary: 0, special: 0, ultimate: 0, fusion: 0, dodge: 0 });
  return {
    id: newId(), x: 0, z: 0, y: 0, vy: 0, kx: 0, kz: 0, facing: 0, moveX: 0, moveZ: 0, moving: 0,
    radius: 0.6, scale: 1, hp: o.stats.hp, mana: o.stats.mana, ult: 0, shield: 0, shieldT: 0, shieldElement: 'arcane',
    statuses: {}, immune: {}, cds: zero(), cdMax: zero(), anim: 'idle', animT: 0, animDur: 1, castLock: 0, castSeq: 0,
    invuln: 0, dashT: 0, dashX: 0, dashZ: 0, charge: null, dead: false, deadT: 0, dmgMult: 1, projSpeed: 1,
    passives: [], power: {}, lastCast: { primary: -99, secondary: -99 }, flashT: 0, dealt: 0,
    ...o,
  };
}

export interface Projectile {
  id: number;
  element: string;
  team: number;
  owner: Fighter;
  x: number; y: number; z: number;
  dx: number; dz: number;
  speed: number;
  radius: number;
  size: number;
  life: number;
  dmg: number;
  wave: boolean;
  pierce: boolean;
  heavy: boolean;
  explode: number;
  homing: number;
  chain: number;
  kb: number;
  leave: number;
  pull: number;
  status?: StatusId;
  statusTime?: number;
  hit: Set<number>;
  slot: Slot;
  charge: number;
  dead: boolean;
}

export type ZoneKind = 'field' | 'trap' | 'tornado' | 'singularity' | 'bladestorm';

export interface Zone {
  id: number;
  kind: ZoneKind;
  element: string;
  team: number;
  owner: Fighter;
  x: number; z: number;
  radius: number;
  t: number; dur: number;
  tick: number;
  dmg: number;
  pull: number;
  status?: StatusId;
  statusTime?: number;
  chain: number;
  leave: number;
  slot: Slot;
  dead: boolean;
}
