import type * as THREE from "three";

export type BaseId =
  | "fire" | "water" | "earth" | "wind" | "lightning" | "ice" | "nature" | "metal"
  | "light" | "shadow" | "sound" | "poison" | "crystal" | "gravity" | "time" | "arcane";

export type StatusId = "burn" | "freeze" | "poison" | "paralyze" | "slow" | "soaked" | "root" | "weaken" | "haste";

export type SpellKind =
  | "bolt" | "volley" | "beam" | "wave" | "nova" | "zone" | "strike" | "rain"
  | "shield" | "spikes" | "chain" | "wall" | "melee";

export type SpellSlot = "primary" | "secondary" | "special" | "ultimate" | "fusion";
export type CastAnim = "throw" | "raise" | "slam" | "push" | "channel";
export type SkyKind = "fall" | "bolt" | "pillar" | "erupt" | "crush";

export interface StatusSpec { id: StatusId; dur: number; power?: number; chance?: number }

export interface SpellDef {
  id: string;
  elem: string;
  name: string;
  slot: SpellSlot;
  kind: SpellKind;
  cost: number;
  cd: number;
  dmg: number;
  anim: CastAnim;
  windup: number;
  speed?: number;
  radius?: number;
  aoe?: number;
  life?: number;
  count?: number;
  spread?: number;
  stagger?: number;
  homing?: number;
  pierce?: boolean;
  grav?: number;
  knock?: number;
  dur?: number;
  tick?: number;
  pull?: number;
  slow?: number;
  blocks?: boolean;
  range?: number;
  delay?: number;
  width?: number;
  area?: number;
  jumps?: number;
  status?: StatusSpec;
  sky?: SkyKind;
  follow?: boolean;
  at?: "self" | "target" | "ahead";
  endDmg?: number;
  endRadius?: number;
  reflect?: boolean;
  shield?: number;
  heal?: number;
  clash?: number;
  drift?: number;
  haste?: number;
  residue?: "fire" | "poison" | "steam" | "none";
  stun?: number;
  charge?: boolean;
  shake?: number;
  wallHp?: number;
}

export interface ElementVis {
  a: BaseId; // primary visual style
  b?: BaseId; // secondary visual style (fusions)
  c1: string;
  c2: string;
}

export interface ElementDef {
  id: string;
  name: string;
  gen: number;
  icon: string;
  desc: string;
  dtype: string;
  color: string;
  color2: string;
  vis: ElementVis;
  tags: BaseId[]; // base elements contained
  status?: StatusId;
  spells: Record<"primary" | "secondary" | "special" | "ultimate", string>;
  fusion?: { a: string; b: string; arch: string; secret?: boolean };
}

export interface Stats {
  hp: number; mana: number; attack: number; defense: number; spellPower: number;
  critChance: number; critDmg: number; speed: number; cdr: number; manaRegen: number;
}

export type AnimState = "idle" | "walk" | "run" | "jump" | "land" | "cast" | "attack" | "charge" | "hit" | "dodge" | "victory" | "defeat" | "frozen";

export interface Intent {
  mx: number; mz: number;
  jump: boolean;
  dodge: boolean;
  atk: [{ pressed: boolean; held: boolean; released: boolean }, { pressed: boolean; held: boolean; released: boolean }];
  special: boolean; fusion: boolean; ultimate: boolean;
  cast?: { spell: SpellDef; charge: number };
}

export interface CastAction {
  spell: SpellDef; t: number; windup: number; dur: number; charge: number; fired: boolean;
  fusionPrimed?: boolean; fusionId?: string; unstable?: [string, string];
}

export interface Fighter {
  id: number;
  kind: "player" | "enemy" | "dummy";
  team: number;
  slot: number; // player slot 0/1, -1 for non-players
  name: string;
  role: string;
  color: string; accent: string; hat: string;
  scale: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  kv: THREE.Vector3;
  yaw: number;
  vy: number;
  onGround: boolean;
  hp: number; maxHp: number; mana: number; maxMana: number; shield: number; shieldT: number; reflectT: number;
  stats: Stats;
  elements: [string, string];
  focus: 0 | 1;
  cd: Record<string, number>;
  st: Partial<Record<StatusId, { t: number; p: number; src: number }>>;
  alive: boolean;
  action: CastAction | null;
  charge: { slot: 0 | 1; t: number } | null;
  chargeAmt: number;
  dodgeT: number; dodgeCd: number; dodgeDir: THREE.Vector3; iframes: number;
  fusionPrime: number;
  anim: { state: AnimState; t: number; hitT: number; landT: number; castAnim: CastAnim; wasAir: boolean; gait: number; victory: boolean };
  target: Fighter | null;
  timeScale: number;
  immuneTags: string[]; weakTags: string[];
  freezeImmune: number;
  tickT: number;
  ai?: any;
  isBoss?: boolean;
  statusResist: number;
  hitFlash: number;
  lastHitBy: number;
  dmgMult: number;
  mastery: Record<string, number>;
  chargeVis: any;
  statusFx: number;
  noMana?: boolean;
  spellList: SpellDef[];
  bossPhase?: number;
  xpValue: number;
  stunned: number;
  dead_t: number;
  mb: number;
  flags: string[];
  radius: number;
  hasteT: number;
  lastCastElem: number;
}

export interface HudPlayer {
  slot: number; name: string; hp: number; maxHp: number; mana: number; maxMana: number; shield: number;
  elements: [string, string]; focus: number; cds: Record<string, [number, number]>; // key -> [remaining, total]
  fusionReady: boolean; fusionPrimed: boolean; fusionName: string; status: string[]; charge: number; alive: boolean; color: string;
}
