import type { Element, WeaponId } from '../types';

export const ELEMENTS: Record<Element, { name: string; color: number; css: string; icon: string }> = {
  fire: { name: 'Fire', color: 0xff6a22, css: '#ff7a33', icon: '🔥' },
  ice: { name: 'Ice', color: 0x7fdcff, css: '#8fe3ff', icon: '❄️' },
  lightning: { name: 'Lightning', color: 0xc9a2ff, css: '#caa6ff', icon: '⚡' },
  wind: { name: 'Wind', color: 0x7dffb0, css: '#8dffbb', icon: '🌪️' },
  shadow: { name: 'Shadow', color: 0x8a3ffc, css: '#a56bff', icon: '🌑' },
  light: { name: 'Light', color: 0xffe58a, css: '#ffe79a', icon: '✨' },
};
export const ELEMENT_IDS = Object.keys(ELEMENTS) as Element[];

export type Anim = 'slashR' | 'slashL' | 'overhead' | 'thrust' | 'spin' | 'shoot' | 'dual' | 'cast' | 'rise' | 'sweep';

export interface Swing {
  anim: Anim;
  dur: number; // seconds
  hit: number; // fraction of dur at which damage lands
  mult: number;
  range: number;
  arc: number; // radians, full width
  lunge: number;
  stagger: number;
  knock: number;
  projectile?: 'arrow' | 'bullet' | 'bolt' | 'orb';
  shots?: number;
  spread?: number;
  pierce?: boolean;
  aoe?: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  icon: string;
  atk: number;
  ranged: boolean;
  advantage: string;
  light: Swing[];
  heavy: Swing;
  chargeMax: number; // seconds of hold for full charge (0 = no charge)
  ability: { name: string; cd: number; mana: number; desc: string };
  color: number;
}

const s = (anim: Anim, dur: number, mult: number, range: number, arc: number, extra: Partial<Swing> = {}): Swing => ({
  anim, dur, hit: 0.45, mult, range, arc, lunge: 1.5, stagger: 8, knock: 2, ...extra,
});

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: 'sword', name: 'Oathblade Sword', icon: '🗡️', atk: 14, ranged: false, color: 0x9fd8ff,
    advantage: 'Balanced. Third combo hit breaks guard (+50% stagger).',
    light: [s('slashR', 0.42, 1, 3.1, 2.4), s('slashL', 0.4, 1.1, 3.1, 2.4), s('overhead', 0.55, 1.6, 3.4, 1.8, { stagger: 20, knock: 5 })],
    heavy: s('spin', 0.7, 2.1, 3.6, 6.3, { stagger: 24, knock: 6 }), chargeMax: 1.0,
    ability: { name: 'Crescent Surge', cd: 6, mana: 15, desc: 'Fire a piercing crescent wave.' },
  },
  daggers: {
    id: 'daggers', name: 'Twin Fang Daggers', icon: '🔪', atk: 9, ranged: false, color: 0xff8fd0,
    advantage: 'Fastest. +60% damage when striking from behind.',
    light: [s('slashR', 0.24, 0.8, 2.4, 2, { stagger: 4 }), s('slashL', 0.22, 0.8, 2.4, 2, { stagger: 4 }), s('thrust', 0.24, 0.9, 2.6, 1.2, { stagger: 4 }), s('dual', 0.3, 1.1, 2.6, 2.4, { stagger: 6 }), s('spin', 0.4, 1.5, 2.9, 6.3, { stagger: 12 })],
    heavy: s('dual', 0.48, 1.9, 2.8, 2.2, { lunge: 4, stagger: 14 }), chargeMax: 0,
    ability: { name: 'Umbral Flurry', cd: 7, mana: 20, desc: 'Blink behind your target and strike six times.' },
  },
  greatsword: {
    id: 'greatsword', name: 'Titanfall Greatsword', icon: '⚔️', atk: 24, ranged: false, color: 0xffb35c,
    advantage: 'Huge stagger and arc. Charged blows shatter armour.',
    light: [s('sweep', 0.72, 1.1, 4, 3, { stagger: 22, knock: 6 }), s('slashL', 0.7, 1.2, 4, 3, { stagger: 22, knock: 6 }), s('overhead', 0.95, 1.9, 4.2, 1.6, { stagger: 40, knock: 9 })],
    heavy: s('overhead', 1.0, 2.6, 4.6, 2, { stagger: 55, knock: 11 }), chargeMax: 1.6,
    ability: { name: 'Earthsplitter', cd: 9, mana: 25, desc: 'Slam the ground, launching everything nearby.' },
  },
  spear: {
    id: 'spear', name: 'Skypiercer Spear', icon: '🔱', atk: 15, ranged: false, color: 0x8affc8,
    advantage: 'Longest melee reach. Keeps beasts at bay.',
    light: [s('thrust', 0.38, 1, 4.6, 0.8), s('thrust', 0.36, 1.05, 4.6, 0.8), s('sweep', 0.55, 1.4, 4.2, 3.6, { knock: 6 }), s('thrust', 0.5, 1.7, 5, 0.8, { lunge: 4, stagger: 20 })],
    heavy: s('sweep', 0.72, 1.9, 4.6, 6.3, { stagger: 26, knock: 8 }), chargeMax: 1.0,
    ability: { name: 'Dragon Lunge', cd: 6, mana: 18, desc: 'Charge through enemies in a straight line.' },
  },
  bow: {
    id: 'bow', name: 'Windsong Bow', icon: '🏹', atk: 13, ranged: true, color: 0xc8ff7a,
    advantage: 'Long range. Charged shots pierce; hits weak points from afar.',
    light: [s('shoot', 0.46, 1, 45, 0.5, { projectile: 'arrow', lunge: 0 })],
    heavy: s('shoot', 0.6, 2.2, 60, 0.5, { projectile: 'arrow', pierce: true, lunge: 0, stagger: 25 }), chargeMax: 1.2,
    ability: { name: 'Falling Star Rain', cd: 10, mana: 25, desc: 'Rain arrows on the target area.' },
  },
  pistols: {
    id: 'pistols', name: 'Starlock Pistols', icon: '🔫', atk: 7, ranged: true, color: 0xffd76a,
    advantage: 'Fire while moving. Great at building combo and ultimate.',
    light: [s('shoot', 0.17, 0.8, 30, 0.5, { projectile: 'bullet', lunge: 0, stagger: 3 })],
    heavy: s('dual', 0.55, 0.7, 24, 1, { projectile: 'bullet', shots: 7, spread: 0.6, lunge: -3, stagger: 8 }), chargeMax: 0,
    ability: { name: 'Bullet Waltz', cd: 8, mana: 20, desc: 'Spin and shoot in every direction.' },
  },
  staff: {
    id: 'staff', name: 'Sealweaver Staff', icon: '🪄', atk: 12, ranged: true, color: 0xb48cff,
    advantage: 'Attacks carry your element. Hits restore mana; +25% skill power.',
    light: [s('cast', 0.45, 1, 35, 0.5, { projectile: 'bolt', lunge: 0 })],
    heavy: s('rise', 0.8, 2.3, 35, 0.5, { projectile: 'orb', aoe: 4.5, lunge: 0, stagger: 30 }), chargeMax: 1.2,
    ability: { name: 'Arcane Nexus', cd: 12, mana: 30, desc: 'Create an elemental zone that pulses damage.' },
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export interface SkillDef { name: string; cd: number; mana: number; desc: string }
export const ELEMENT_SKILLS: Record<Element, [SkillDef, SkillDef, SkillDef]> = {
  fire: [
    { name: 'Fire Burst', cd: 5, mana: 20, desc: 'Explosion around you. Burns.' },
    { name: 'Inferno Wave', cd: 9, mana: 30, desc: 'A rolling wall of flame.' },
    { name: 'Phoenix Cataclysm', cd: 1, mana: 0, desc: 'ULTIMATE: meteors devastate the area.' },
  ],
  ice: [
    { name: 'Frost Nova', cd: 7, mana: 22, desc: 'Freezes nearby enemies.' },
    { name: 'Ice Prison', cd: 11, mana: 30, desc: 'Encase your target in ice. Heavy hits shatter.' },
    { name: 'Absolute Zero', cd: 1, mana: 0, desc: 'ULTIMATE: freeze the battlefield.' },
  ],
  lightning: [
    { name: 'Chain Lightning', cd: 6, mana: 22, desc: 'Arcs between up to 5 foes.' },
    { name: 'Thunder Dash', cd: 7, mana: 20, desc: 'Become lightning and tear through.' },
    { name: 'Tempest Judgment', cd: 1, mana: 0, desc: 'ULTIMATE: a storm of bolts.' },
  ],
  wind: [
    { name: 'Wind Cutter', cd: 4, mana: 15, desc: 'Three slicing gusts. Spreads burns.' },
    { name: 'Cyclone', cd: 12, mana: 30, desc: 'Pulls enemies in. Arrows through it grow stronger.' },
    { name: "Heaven's Gale", cd: 1, mana: 0, desc: 'ULTIMATE: a colossal tornado.' },
  ],
  shadow: [
    { name: 'Shadow Dash', cd: 5, mana: 18, desc: 'Invulnerable dash that confuses.' },
    { name: 'Void Explosion', cd: 10, mana: 32, desc: 'A delayed implosion at your target.' },
    { name: 'Eclipse Requiem', cd: 1, mana: 0, desc: 'ULTIMATE: darkness consumes all.' },
  ],
  light: [
    { name: 'Radiant Spear', cd: 5, mana: 20, desc: 'Piercing lance that weakens corruption.' },
    { name: 'Divine Judgment', cd: 13, mana: 35, desc: 'Pillar of light: damages foes, heals you.' },
    { name: 'Dawnbreaker', cd: 1, mana: 0, desc: 'ULTIMATE: blinding sunrise, full heal.' },
  ],
};
