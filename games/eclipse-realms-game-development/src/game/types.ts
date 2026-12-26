export type Element = 'fire' | 'ice' | 'lightning' | 'wind' | 'shadow' | 'light';
export type WeaponId = 'sword' | 'daggers' | 'greatsword' | 'spear' | 'bow' | 'pistols' | 'staff';
export type RegionId = 'verdant' | 'tidemark' | 'ashen' | 'shadow' | 'celestial' | 'frost' | 'abyss';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';
export type GearSlot = 'armor' | 'helmet' | 'gloves' | 'boots' | 'accessory' | 'relic';
export type ModeId = 'story' | 'free' | 'bossrush' | 'dungeon' | 'survival' | 'trials' | 'hunts' | 'expedition';
export type Quality = 'performance' | 'low' | 'medium' | 'high';

export interface GearItem {
  uid: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  atk: number;
  def: number;
  hp: number;
  crit: number;
  luck: number;
  speed: number;
  heat: number;
  level: number;
  durability: number;
  element?: Element;
}

export interface WeaponState {
  owned: boolean;
  level: number;
  mastery: number;
  durability: number;
  enchant?: Element;
}

export interface Profile {
  version: number;
  level: number;
  xp: number;
  attrPoints: number;
  skillPoints: number;
  attrs: { vigor: number; might: number; spirit: number; agility: number; fortune: number };
  skills: string[];
  weapons: Record<WeaponId, WeaponState>;
  weapon: WeaponId;
  element: Element;
  elements: Element[];
  gear: GearItem[];
  equipped: Partial<Record<GearSlot, string>>;
  inv: Record<string, number>;
  storage: Record<string, number>;
  gold: number;
  quests: Record<string, { step: number; count: number; done: boolean }>;
  tracked: string;
  flags: Record<string, boolean>;
  bosses: string[];
  discovered: string[];
  waystones: string[];
  opened: string[];
  records: string[];
  bestiary: Record<string, { seen: number; kills: number }>;
  bossLog: Record<string, { kills: number; best: number; deaths: number }>;
  pos: [number, number, number];
  checkpoint: string;
  time: number;
  resolve: number;
  playTime: number;
}

export interface DialogueChoice {
  text: string;
  reply: string;
  resolve?: number;
  flag?: string;
}

export interface DialogueLine {
  who: string;
  text: string;
  choices?: DialogueChoice[];
}
