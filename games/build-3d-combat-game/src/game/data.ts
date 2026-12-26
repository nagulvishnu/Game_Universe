/* Static balance data: weapons, skills, enemies, waves, zones. */

export type SkillId = 'flame' | 'thunder' | 'shadow' | 'ice' | 'wind' | 'meteor' | 'void' | 'dragon';

export interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  color: string;
  cd: number;
  cost: number;
  unlockLevel: number;
  price: number;
  desc: string;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  flame: { id: 'flame', name: 'Flame Burst', icon: '🔥', color: '#ff7a2a', cd: 7, cost: 22, unlockLevel: 1, price: 0, desc: 'Explosive fire ring around you. Burns enemies.' },
  thunder: { id: 'thunder', name: 'Thunder Strike', icon: '⚡', color: '#ffe866', cd: 8, cost: 26, unlockLevel: 1, price: 0, desc: 'Lightning hits up to 5 enemies, starting with your target.' },
  shadow: { id: 'shadow', name: 'Shadow Dash', icon: '💨', color: '#b06bff', cd: 6, cost: 18, unlockLevel: 2, price: 150, desc: 'Blink through enemies, cutting everything on the path.' },
  ice: { id: 'ice', name: 'Ice Nova', icon: '❄️', color: '#7fdcff', cd: 12, cost: 30, unlockLevel: 3, price: 250, desc: 'Freeze all nearby enemies solid.' },
  wind: { id: 'wind', name: 'Wind Cutter', icon: '🌪️', color: '#8dffc4', cd: 6, cost: 22, unlockLevel: 4, price: 300, desc: 'A fan of piercing wind blades.' },
  meteor: { id: 'meteor', name: 'Meteor Crash', icon: '☄️', color: '#ff5533', cd: 18, cost: 42, unlockLevel: 5, price: 450, desc: 'Call a meteor onto your target for a massive blast.' },
  void: { id: 'void', name: 'Void Explosion', icon: '🔮', color: '#c44bff', cd: 16, cost: 38, unlockLevel: 6, price: 500, desc: 'A singularity drags enemies in, then detonates.' },
  dragon: { id: 'dragon', name: 'Dragon Fury', icon: '🐉', color: '#ffb13d', cd: 4, cost: 0, unlockLevel: 1, price: 0, desc: 'ULTIMATE: an energy dragon tears through the arena.' },
};
export const SKILL_ORDER: SkillId[] = ['flame', 'thunder', 'shadow', 'ice', 'wind', 'meteor', 'void'];

export type AttackKind = 'slash' | 'thrust' | 'slam' | 'spin' | 'dash' | 'shot' | 'orb' | 'charge' | 'flip';
export type Sfx = 'blade' | 'dagger' | 'heavy' | 'spear' | 'gun' | 'magic';

export interface Attack {
  anim: string;
  kind: AttackKind;
  dur: number;
  /** fractions of dur at which damage is applied */
  hits: number[];
  /** fraction after which the next attack / dodge may cancel */
  cancel: number;
  dmg: number;
  range: number;
  arc: number;
  knock: number;
  poise: number;
  lunge: number;
  stop: number;
  shake: number;
  /** slash arc visual: roll tilt and sweep direction */
  tilt?: number;
  dir?: 1 | -1;
}

export interface WeaponDef {
  name: string;
  short: string;
  icon: string;
  color: string;
  hex: number;
  sfx: Sfx;
  crit: number;
  style: string;
  combo: Attack[];
  heavy: Attack;
  heavyCost: number;
  special: { name: string; cd: number; cost: number; anim: string; dur: number; at: number; desc: string };
}

const a = (p: Partial<Attack> & { anim: string }): Attack => ({
  kind: 'slash', dur: 0.4, hits: [0.4], cancel: 0.62, dmg: 20, range: 3, arc: 2.6, knock: 3, poise: 14, lunge: 3, stop: 0.04, shake: 0.14, tilt: 0, dir: 1, ...p,
});

export const WEAPONS: WeaponDef[] = [
  {
    name: 'Azure Edge', short: 'Sword', icon: '🗡️', color: '#48b8ff', hex: 0x48b8ff, sfx: 'blade', crit: 0.12, style: 'Balanced 3-hit combo',
    combo: [
      a({ anim: 'slashR', dur: 0.36, dmg: 22, tilt: -0.25, dir: 1 }),
      a({ anim: 'slashL', dur: 0.36, dmg: 24, tilt: 0.3, dir: -1 }),
      a({ anim: 'overhead', dur: 0.55, hits: [0.46], cancel: 0.7, dmg: 40, range: 3.5, knock: 9, poise: 40, stop: 0.09, shake: 0.32, tilt: 1.45, lunge: 5 }),
    ],
    heavy: a({ anim: 'spin', kind: 'spin', dur: 0.75, hits: [0.3, 0.55], cancel: 0.82, dmg: 34, range: 3.9, arc: Math.PI * 2, knock: 8, poise: 32, stop: 0.07, shake: 0.28 }),
    heavyCost: 18,
    special: { name: 'Azure Crescent', cd: 6, cost: 20, anim: 'overhead', dur: 0.55, at: 0.45, desc: 'Launch a giant blade wave.' },
  },
  {
    name: 'Twin Fangs', short: 'Daggers', icon: '🔪', color: '#ff4f9a', hex: 0xff4f9a, sfx: 'dagger', crit: 0.22, style: 'Rapid hits, backstab bonus',
    combo: [
      a({ anim: 'stabR', dur: 0.2, dmg: 11, range: 2.4, arc: 2.0, knock: 1, poise: 6, stop: 0.02, shake: 0.07, tilt: -0.4, dir: 1 }),
      a({ anim: 'stabL', dur: 0.2, dmg: 11, range: 2.4, arc: 2.0, knock: 1, poise: 6, stop: 0.02, shake: 0.07, tilt: 0.4, dir: -1 }),
      a({ anim: 'slashR', dur: 0.22, dmg: 13, range: 2.5, knock: 1, poise: 7, stop: 0.02, shake: 0.08, tilt: -0.7, dir: 1 }),
      a({ anim: 'slashL', dur: 0.22, dmg: 13, range: 2.5, knock: 1, poise: 7, stop: 0.02, shake: 0.08, tilt: 0.7, dir: -1 }),
      a({ anim: 'cross', dur: 0.42, hits: [0.38, 0.55], dmg: 18, range: 2.8, knock: 6, poise: 18, stop: 0.06, shake: 0.2, lunge: 6 }),
    ],
    heavy: a({ anim: 'dashStab', kind: 'dash', dur: 0.42, hits: [0.1], cancel: 0.75, dmg: 36, range: 2.2, knock: 3, poise: 22, lunge: 30, stop: 0.07, shake: 0.22 }),
    heavyCost: 18,
    special: { name: 'Phantom Flurry', cd: 8, cost: 28, anim: 'flurry', dur: 0.9, at: 0.12, desc: 'Vanish and carve all nearby foes repeatedly.' },
  },
  {
    name: 'Titanbreaker', short: 'Greatsword', icon: '⚔️', color: '#ff9b3d', hex: 0xff9b3d, sfx: 'heavy', crit: 0.1, style: 'Slow, crushing blows',
    combo: [
      a({ anim: 'gsR', dur: 0.72, hits: [0.48], cancel: 0.74, dmg: 55, range: 4.1, arc: 3.0, knock: 10, poise: 45, stop: 0.1, shake: 0.32, dir: 1, tilt: -0.15 }),
      a({ anim: 'gsL', dur: 0.72, hits: [0.48], cancel: 0.74, dmg: 60, range: 4.1, arc: 3.0, knock: 10, poise: 45, stop: 0.1, shake: 0.32, dir: -1, tilt: 0.15 }),
      a({ anim: 'gsSlam', kind: 'slam', dur: 0.95, hits: [0.52], cancel: 0.8, dmg: 85, range: 4.6, arc: 2.2, knock: 14, poise: 80, stop: 0.14, shake: 0.55, lunge: 4 }),
    ],
    heavy: a({ anim: 'gsLeap', kind: 'slam', dur: 1.05, hits: [0.6], cancel: 0.82, dmg: 105, range: 5.2, arc: Math.PI * 2, knock: 16, poise: 120, stop: 0.16, shake: 0.7, lunge: 9 }),
    heavyCost: 30,
    special: { name: 'Earthbreaker', cd: 10, cost: 30, anim: 'gsLeap', dur: 1.05, at: 0.6, desc: 'Three expanding quake waves and a fissure.' },
  },
  {
    name: 'Skypiercer', short: 'Spear', icon: '🔱', color: '#4dffd0', hex: 0x4dffd0, sfx: 'spear', crit: 0.15, style: 'Long reach thrusts',
    combo: [
      a({ anim: 'thrust', kind: 'thrust', dur: 0.34, dmg: 24, range: 4.9, arc: 0.85, knock: 4, poise: 14 }),
      a({ anim: 'thrustHigh', kind: 'thrust', dur: 0.34, dmg: 26, range: 4.9, arc: 0.85, knock: 4, poise: 14 }),
      a({ anim: 'thrustBig', kind: 'thrust', dur: 0.55, hits: [0.48], dmg: 45, range: 5.6, arc: 0.9, knock: 12, poise: 40, stop: 0.09, shake: 0.28, lunge: 9 }),
    ],
    heavy: a({ anim: 'sweep', kind: 'spin', dur: 0.72, hits: [0.45], cancel: 0.8, dmg: 48, range: 5, arc: Math.PI * 2, knock: 13, poise: 45, stop: 0.09, shake: 0.32 }),
    heavyCost: 20,
    special: { name: 'Heaven Lance', cd: 6, cost: 22, anim: 'thrustBig', dur: 0.55, at: 0.45, desc: 'Hurl a lance that pierces every enemy.' },
  },
  {
    name: 'Starfall Pistols', short: 'Pistols', icon: '🔫', color: '#ffe14d', hex: 0xffe14d, sfx: 'gun', crit: 0.28, style: 'Fast ranged, high crit',
    combo: [
      a({ anim: 'shootR', kind: 'shot', dur: 0.17, hits: [0.2], cancel: 0.75, dmg: 12, range: 40, knock: 1.5, poise: 4, lunge: 0, stop: 0, shake: 0.05 }),
      a({ anim: 'shootL', kind: 'shot', dur: 0.17, hits: [0.2], cancel: 0.75, dmg: 12, range: 40, knock: 1.5, poise: 4, lunge: 0, stop: 0, shake: 0.05 }),
    ],
    heavy: a({ anim: 'flip', kind: 'flip', dur: 0.65, hits: [0.3, 0.45, 0.6], cancel: 0.82, dmg: 15, range: 40, knock: 4, poise: 10, lunge: 0, stop: 0.02, shake: 0.14 }),
    heavyCost: 18,
    special: { name: 'Bullet Storm', cd: 9, cost: 30, anim: 'storm', dur: 1.1, at: 0.08, desc: 'Spin and fire in every direction.' },
  },
  {
    name: 'Arcanum Staff', short: 'Staff', icon: '🪄', color: '#a98bff', hex: 0xa98bff, sfx: 'magic', crit: 0.12, style: 'Orbs, charged blasts, AoE',
    combo: [
      a({ anim: 'cast', kind: 'orb', dur: 0.36, hits: [0.4], dmg: 24, range: 36, knock: 4, poise: 14, lunge: 0, shake: 0.08 }),
      a({ anim: 'castB', kind: 'orb', dur: 0.36, hits: [0.4], dmg: 24, range: 36, knock: 4, poise: 14, lunge: 0, shake: 0.08 }),
      a({ anim: 'castBig', kind: 'orb', dur: 0.55, hits: [0.48], dmg: 40, range: 36, knock: 9, poise: 30, lunge: 0, stop: 0.05, shake: 0.2 }),
    ],
    heavy: a({ anim: 'charge', kind: 'charge', dur: 0.6, hits: [0.35], cancel: 0.8, dmg: 60, range: 36, knock: 14, poise: 60, lunge: 0, stop: 0.1, shake: 0.4 }),
    heavyCost: 14,
    special: { name: 'Arcane Sanctum', cd: 11, cost: 34, anim: 'skyCast', dur: 0.7, at: 0.45, desc: 'Create a pulsing damage field at your target.' },
  },
];

export type EnemyType = 'goblin' | 'knight' | 'assassin' | 'mage' | 'golem' | 'boss';

export interface EnemyDef {
  name: string;
  hp: number;
  speed: number;
  dmg: number;
  radius: number;
  height: number;
  poise: number;
  weight: number;
  xp: number;
  gold: number;
  score: number;
  color: number;
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  goblin: { name: 'Goblin Warrior', hp: 80, speed: 6.2, dmg: 8, radius: 0.55, height: 1.5, poise: 18, weight: 0.8, xp: 14, gold: 7, score: 100, color: 0x8ee04a },
  knight: { name: 'Armored Knight', hp: 240, speed: 3.0, dmg: 18, radius: 0.75, height: 2.4, poise: 70, weight: 2, xp: 36, gold: 18, score: 280, color: 0x9ab4ff },
  assassin: { name: 'Shadow Assassin', hp: 120, speed: 7.2, dmg: 12, radius: 0.55, height: 2.0, poise: 30, weight: 0.9, xp: 30, gold: 16, score: 240, color: 0xb05cff },
  mage: { name: 'Fire Mage', hp: 110, speed: 3.6, dmg: 13, radius: 0.6, height: 2.1, poise: 26, weight: 1, xp: 30, gold: 16, score: 220, color: 0xff6a2a },
  golem: { name: 'Giant Golem', hp: 650, speed: 2.5, dmg: 26, radius: 1.5, height: 4.2, poise: 220, weight: 5, xp: 110, gold: 65, score: 900, color: 0x5effc8 },
  boss: { name: 'THE ABYSSAL OVERLORD', hp: 4200, speed: 3.6, dmg: 24, radius: 2.0, height: 6, poise: 420, weight: 12, xp: 600, gold: 400, score: 6000, color: 0xff2a6d },
};

export interface Zone {
  id: EnemyType;
  name: string;
  x: number;
  z: number;
  color: number;
}

export const ZONES: Zone[] = [
  { id: 'goblin', name: 'Goblin Warcamp', x: 30, z: 6, color: 0x8ee04a },
  { id: 'knight', name: 'Fallen Bastion', x: 4, z: -31, color: 0x7fa0ff },
  { id: 'assassin', name: 'Shadow Grove', x: -30, z: -6, color: 0xb05cff },
  { id: 'mage', name: 'Ember Shrine', x: -12, z: 29, color: 0xff6a2a },
  { id: 'golem', name: 'Titan Quarry', x: 23, z: -22, color: 0x5effc8 },
  { id: 'boss', name: 'Abyssal Altar', x: 0, z: 0, color: 0xff2a6d },
];

export const ARENA_RADIUS = 46;

export interface Wave {
  title: string;
  sub: string;
  spawns: [EnemyType, number][];
}

export const WAVES: Wave[] = [
  { title: 'WAVE 1', sub: 'Goblin raiders pour from the warcamp', spawns: [['goblin', 5]] },
  { title: 'WAVE 2', sub: 'The fallen knights awaken — heavy attacks break guards', spawns: [['goblin', 4], ['knight', 2]] },
  { title: 'WAVE 3', sub: 'Shadows stir in the grove', spawns: [['assassin', 3], ['goblin', 4]] },
  { title: 'WAVE 4', sub: 'The Ember Shrine burns — watch the red circles', spawns: [['mage', 3], ['knight', 2], ['goblin', 3]] },
  { title: 'WAVE 5', sub: 'A titan rises from the quarry', spawns: [['golem', 1], ['goblin', 4], ['mage', 2]] },
  { title: 'WAVE 6', sub: 'The abyss sends its vanguard', spawns: [['golem', 1], ['knight', 2], ['assassin', 3], ['mage', 2]] },
  { title: 'THE ABYSSAL OVERLORD', sub: 'Jump the shockwaves. Dodge through the darkness.', spawns: [['boss', 1]] },
];

export const xpForLevel = (lv: number) => Math.round(70 * Math.pow(lv, 1.35));
export const upgradeCost = (lv: number) => 80 + lv * 110;
export const MAX_UPGRADE = 5;
