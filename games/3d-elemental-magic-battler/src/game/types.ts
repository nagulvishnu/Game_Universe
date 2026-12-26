export type Style =
  | 'fire' | 'water' | 'earth' | 'wind' | 'lightning' | 'ice' | 'nature' | 'metal'
  | 'light' | 'shadow' | 'sound' | 'poison' | 'crystal' | 'gravity' | 'time' | 'arcane';

export type StatusId =
  | 'burn' | 'wet' | 'slow' | 'freeze' | 'poison' | 'paralyze' | 'root' | 'weaken' | 'timeslow';

export type Pattern =
  | 'bolt' | 'spread' | 'volley' | 'wave' | 'beam' | 'nova' | 'zone' | 'trap' | 'spikes'
  | 'strike' | 'shield' | 'slash' | 'slam' | 'tornado' | 'singularity' | 'timestop'
  | 'bladestorm' | 'eruption';

export interface SpellParams {
  count?: number;
  speed?: number;
  radius?: number;
  duration?: number;
  angle?: number;
  explode?: number;
  pierce?: boolean;
  homing?: number;
  chain?: number;
  kb?: number;
  heavy?: boolean;
  /** damage-over-time field left behind on impact */
  leave?: number;
  pull?: number;
  status?: StatusId;
  statusTime?: number;
  size?: number;
}

export interface SpellSpec {
  name: string;
  pattern: Pattern;
  dmg: number;
  mana: number;
  cd: number;
  p?: SpellParams;
}

export type Slot = 'primary' | 'secondary' | 'special' | 'ultimate' | 'fusion';

export interface ElementDef {
  id: string;
  name: string;
  gen: number;
  parents?: [string, string];
  color: string;
  color2: string;
  /** visual languages; fusions carry both of their parents' */
  styles: Style[];
  status?: StatusId;
  desc: string;
  icon: string;
  primary: SpellSpec;
  secondary: SpellSpec;
  special: SpellSpec;
  ultimate: SpellSpec;
  fusion?: SpellSpec;
  secret?: boolean;
}

export interface Vec2 { x: number; z: number }
export interface Vec3 { x: number; y: number; z: number }
