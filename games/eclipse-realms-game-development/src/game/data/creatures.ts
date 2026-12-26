import type { Element, RegionId } from '../types';

export type Body = 'quad' | 'biped' | 'spider' | 'bird' | 'fish' | 'wisp' | 'golem';
export type Temper = 'passive' | 'neutral' | 'hostile' | 'elite';

export interface CreatureDef {
  id: string;
  name: string;
  body: Body;
  temper: Temper;
  region: RegionId;
  hp: number;
  atk: number;
  speed: number;
  size: number;
  color: number;
  accent: number;
  sight: number;
  range: number; // attack reach
  attack: 'bite' | 'slash' | 'slam' | 'spit' | 'bolt' | 'charge';
  weak?: Element;
  resist?: Element;
  corrupted?: boolean;
  nocturnal?: boolean;
  pack?: number;
  faction: 'wild' | 'beast' | 'goblin' | 'undead' | 'guardian' | 'void';
  drops: [string, number][]; // item, chance
  xp: number;
  info: string;
  feature?: 'antlers' | 'horns' | 'tusks' | 'wings' | 'crystals' | 'shell' | 'sword' | 'tail';
}

const c = (d: CreatureDef) => d;

export const CREATURES: Record<string, CreatureDef> = Object.fromEntries(
  [
    // Verdant Reach
    c({ id: 'deer', name: 'Glade Deer', body: 'quad', temper: 'passive', region: 'verdant', hp: 30, atk: 0, speed: 7, size: 1, color: 0xb98557, accent: 0xf3e1c0, sight: 14, range: 1.5, attack: 'charge', faction: 'wild', drops: [['meat', 0.9], ['hide', 0.6]], xp: 8, feature: 'antlers', pack: 3, info: 'Shy grazer. Flees from noise and predators.' }),
    c({ id: 'bird', name: 'Sunfinch', body: 'bird', temper: 'passive', region: 'verdant', hp: 8, atk: 0, speed: 6, size: 0.5, color: 0xffc94d, accent: 0xff7b54, sight: 9, range: 1, attack: 'bite', faction: 'wild', drops: [['feather', 0.8]], xp: 3, pack: 3, info: 'Takes wing when disturbed.' }),
    c({ id: 'wolf', name: 'Thornwolf', body: 'quad', temper: 'hostile', region: 'verdant', hp: 60, atk: 9, speed: 7.5, size: 0.95, color: 0x6f7480, accent: 0xd5d8de, sight: 18, range: 2, attack: 'bite', weak: 'fire', faction: 'beast', drops: [['hide', 0.6], ['fang', 0.5], ['meat', 0.4]], xp: 22, pack: 3, feature: 'tail', info: 'Hunts in packs; alerts others when it finds you.' }),
    c({ id: 'spider', name: 'Silkstalker', body: 'spider', temper: 'hostile', region: 'verdant', hp: 45, atk: 7, speed: 5, size: 0.9, color: 0x4a3a55, accent: 0xd94f6b, sight: 13, range: 9, attack: 'spit', weak: 'fire', faction: 'beast', drops: [['silk', 0.8]], xp: 20, nocturnal: true, pack: 2, info: 'Spits venom from range. Far bolder at night.' }),
    c({ id: 'goblin', name: 'Moss Goblin', body: 'biped', temper: 'hostile', region: 'verdant', hp: 55, atk: 8, speed: 4.6, size: 0.75, color: 0x7ea84e, accent: 0x8a5a33, sight: 16, range: 2, attack: 'slash', weak: 'light', faction: 'goblin', drops: [['ore', 0.4], ['herb', 0.4]], xp: 24, pack: 3, feature: 'sword', info: 'Raiders that skirmish with wolves over territory.' }),
    c({ id: 'thornbear', name: 'Thornback Bear', body: 'quad', temper: 'neutral', region: 'verdant', hp: 190, atk: 17, speed: 5.5, size: 1.7, color: 0x5d4a35, accent: 0x6da34d, sight: 9, range: 3, attack: 'slam', weak: 'fire', resist: 'wind', faction: 'wild', drops: [['hide', 1], ['meat', 1], ['heartwood', 0.3]], xp: 70, feature: 'crystals', info: 'Peaceful until you enter its territory or strike it.' }),
    c({ id: 'blightwolf', name: 'Blighted Alpha', body: 'quad', temper: 'elite', region: 'verdant', hp: 260, atk: 15, speed: 8, size: 1.45, color: 0x3a2b45, accent: 0xb14cff, sight: 22, range: 2.6, attack: 'bite', weak: 'light', resist: 'shadow', corrupted: true, faction: 'void', drops: [['corestone', 0.8], ['fang', 1]], xp: 110, feature: 'crystals', info: 'A corrupted pack leader. Light weakens it.' }),
    // Tidemark
    c({ id: 'crab', name: 'Reefshell Crab', body: 'spider', temper: 'neutral', region: 'tidemark', hp: 110, atk: 11, speed: 3.5, size: 1.1, color: 0xd9603b, accent: 0xffd2a1, sight: 8, range: 2.2, attack: 'slash', weak: 'lightning', resist: 'fire', faction: 'wild', drops: [['shell', 0.8], ['meat', 0.4]], xp: 30, feature: 'shell', info: 'Defends its patch of beach.' }),
    c({ id: 'gull', name: 'Brine Gull', body: 'bird', temper: 'passive', region: 'tidemark', hp: 10, atk: 0, speed: 6, size: 0.6, color: 0xf2f4f8, accent: 0xffb347, sight: 8, range: 1, attack: 'bite', faction: 'wild', drops: [['feather', 0.8]], xp: 3, pack: 3, info: 'Circles over wrecks.' }),
    c({ id: 'glimmerfish', name: 'Glimmerfish', body: 'fish', temper: 'passive', region: 'tidemark', hp: 12, atk: 0, speed: 3, size: 0.6, color: 0x49c6e5, accent: 0xfff19a, sight: 6, range: 1, attack: 'bite', faction: 'wild', drops: [['fish', 0.9]], xp: 4, pack: 4, info: 'Aquatic wildlife of the shallows.' }),
    c({ id: 'drowned', name: 'Drowned Raider', body: 'biped', temper: 'hostile', region: 'tidemark', hp: 90, atk: 12, speed: 4, size: 1, color: 0x4f8f86, accent: 0x2d4a52, sight: 15, range: 2.3, attack: 'slash', weak: 'lightning', resist: 'ice', corrupted: true, faction: 'undead', drops: [['pearl', 0.25], ['ore', 0.4]], xp: 38, pack: 2, feature: 'sword', info: 'Sailors claimed by the deep. Always wet: lightning arcs between them.' }),
    c({ id: 'seafang', name: 'Seafang Serpent', body: 'fish', temper: 'hostile', region: 'tidemark', hp: 120, atk: 14, speed: 5, size: 1.8, color: 0x2a5d8f, accent: 0xa1f0ff, sight: 16, range: 2.4, attack: 'bite', weak: 'lightning', resist: 'ice', faction: 'beast', drops: [['pearl', 0.4], ['fang', 0.6]], xp: 55, info: 'Hunts swimmers.' }),
    // Ashen
    c({ id: 'emberhound', name: 'Ember Hound', body: 'quad', temper: 'hostile', region: 'ashen', hp: 120, atk: 16, speed: 8, size: 1.05, color: 0x4b2a22, accent: 0xff6a1f, sight: 18, range: 2.2, attack: 'bite', weak: 'ice', resist: 'fire', faction: 'beast', drops: [['ember', 0.6], ['hide', 0.4]], xp: 52, pack: 3, feature: 'crystals', info: 'Born of the lava vents.' }),
    c({ id: 'imp', name: 'Cinder Imp', body: 'wisp', temper: 'hostile', region: 'ashen', hp: 80, atk: 14, speed: 4.5, size: 0.8, color: 0xff7a2f, accent: 0x57150b, sight: 18, range: 13, attack: 'bolt', weak: 'ice', resist: 'fire', faction: 'goblin', drops: [['ember', 0.8]], xp: 48, pack: 2, info: 'Elemental that keeps its distance.' }),
    c({ id: 'magmagolem', name: 'Basalt Golem', body: 'golem', temper: 'neutral', region: 'ashen', hp: 340, atk: 24, speed: 3, size: 1.7, color: 0x3b3134, accent: 0xff5a1f, sight: 9, range: 3.4, attack: 'slam', weak: 'ice', resist: 'fire', faction: 'guardian', drops: [['ore', 1], ['corestone', 0.5], ['starmetal', 0.25]], xp: 120, info: 'Slumbers among ore veins.' }),
    // Shadowfall
    c({ id: 'wraith', name: 'Grave Wraith', body: 'wisp', temper: 'hostile', region: 'shadow', hp: 120, atk: 18, speed: 4.8, size: 1.2, color: 0x7a6aa8, accent: 0x1a0f2e, sight: 18, range: 11, attack: 'bolt', weak: 'light', resist: 'shadow', corrupted: true, nocturnal: true, faction: 'undead', drops: [['essence', 0.7]], xp: 68, info: 'Gains speed and damage after dark.' }),
    c({ id: 'darkknight', name: 'Hollow Knight', body: 'biped', temper: 'elite', region: 'shadow', hp: 420, atk: 28, speed: 4.4, size: 1.35, color: 0x2a2836, accent: 0x9d4bff, sight: 16, range: 3, attack: 'slash', weak: 'light', resist: 'shadow', corrupted: true, faction: 'undead', drops: [['essence', 1], ['corestone', 0.7], ['starmetal', 0.4]], xp: 190, feature: 'sword', info: 'Oath-broken guardian of the cursed keep.' }),
    c({ id: 'ghoul', name: 'Mire Ghoul', body: 'biped', temper: 'hostile', region: 'shadow', hp: 130, atk: 17, speed: 5.2, size: 0.95, color: 0x8e9b86, accent: 0x49334f, sight: 14, range: 2.2, attack: 'slash', weak: 'fire', resist: 'shadow', corrupted: true, nocturnal: true, faction: 'undead', drops: [['essence', 0.4], ['herb', 0.4]], xp: 55, pack: 3, info: 'Shambles in groups through graveyards.' }),
    // Celestial
    c({ id: 'sprite', name: 'Lumen Sprite', body: 'wisp', temper: 'passive', region: 'celestial', hp: 25, atk: 0, speed: 4, size: 0.5, color: 0xfff2a8, accent: 0x8fe8ff, sight: 7, range: 1, attack: 'bolt', faction: 'wild', drops: [['stardust', 0.8]], xp: 12, pack: 3, info: 'Harmless mote of magic.' }),
    c({ id: 'sentinel', name: 'Aurelian Sentinel', body: 'golem', temper: 'elite', region: 'celestial', hp: 460, atk: 30, speed: 3.6, size: 1.5, color: 0xe9e1c9, accent: 0x54c9ff, sight: 15, range: 3.4, attack: 'slam', weak: 'shadow', resist: 'light', faction: 'guardian', drops: [['stardust', 1], ['starmetal', 0.6], ['corestone', 0.5]], xp: 220, info: 'Ancient guardian that still follows its last order.' }),
    c({ id: 'skyhawk', name: 'Gale Raptor', body: 'bird', temper: 'hostile', region: 'celestial', hp: 140, atk: 22, speed: 8, size: 1.5, color: 0x6fb8d9, accent: 0xfdf6d8, sight: 20, range: 2.4, attack: 'charge', weak: 'lightning', resist: 'wind', faction: 'beast', drops: [['feather', 1], ['stardust', 0.4]], xp: 80, info: 'Dives from above.' }),
    // Frost
    c({ id: 'frostwolf', name: 'Rime Wolf', body: 'quad', temper: 'hostile', region: 'frost', hp: 170, atk: 22, speed: 8, size: 1.1, color: 0xdbe9f4, accent: 0x6ec6ff, sight: 18, range: 2.2, attack: 'bite', weak: 'fire', resist: 'ice', faction: 'beast', drops: [['frostshard', 0.6], ['hide', 0.5]], xp: 85, pack: 3, feature: 'tail', info: 'Its bite chills.' }),
    c({ id: 'iceele', name: 'Shard Elemental', body: 'wisp', temper: 'hostile', region: 'frost', hp: 190, atk: 22, speed: 3.8, size: 1.3, color: 0xa8e6ff, accent: 0x2f6fd0, sight: 16, range: 12, attack: 'bolt', weak: 'fire', resist: 'ice', faction: 'guardian', drops: [['frostshard', 1], ['corestone', 0.3]], xp: 95, info: 'Living ice.' }),
    c({ id: 'mammoth', name: 'Snow Mammoth', body: 'quad', temper: 'neutral', region: 'frost', hp: 650, atk: 36, speed: 4.5, size: 2.6, color: 0x8b6b55, accent: 0xf4f0e6, sight: 8, range: 4, attack: 'charge', weak: 'fire', resist: 'ice', faction: 'wild', drops: [['meat', 1], ['hide', 1], ['starmetal', 0.3]], xp: 240, feature: 'tusks', pack: 2, info: 'Giant herbivore. Do not provoke.' }),
    c({ id: 'snowhare', name: 'Glimmer Hare', body: 'quad', temper: 'passive', region: 'frost', hp: 14, atk: 0, speed: 8, size: 0.45, color: 0xffffff, accent: 0xbfe8ff, sight: 11, range: 1, attack: 'bite', faction: 'wild', drops: [['meat', 0.8]], xp: 6, pack: 3, info: 'Small magical wildlife.' }),
    // Abyss
    c({ id: 'crawler', name: 'Abyss Crawler', body: 'spider', temper: 'hostile', region: 'abyss', hp: 240, atk: 27, speed: 6, size: 1.3, color: 0x1f2a44, accent: 0x2ff3d0, sight: 15, range: 9, attack: 'spit', weak: 'light', resist: 'shadow', faction: 'beast', drops: [['silk', 0.8], ['voidglass', 0.3]], xp: 115, pack: 2, info: 'Cave hunter.' }),
    c({ id: 'voidknight', name: 'Sunken Warden', body: 'biped', temper: 'elite', region: 'abyss', hp: 640, atk: 38, speed: 4.6, size: 1.5, color: 0x243043, accent: 0xff3d81, sight: 16, range: 3.2, attack: 'slash', weak: 'light', resist: 'shadow', corrupted: true, faction: 'void', drops: [['voidglass', 1], ['starmetal', 0.7]], xp: 320, feature: 'sword', info: 'Last soldier of the lost kingdom.' }),
    c({ id: 'glowmoth', name: 'Glow Moth', body: 'bird', temper: 'passive', region: 'abyss', hp: 15, atk: 0, speed: 3, size: 0.6, color: 0x55ffe1, accent: 0xb981ff, sight: 7, range: 1, attack: 'bite', faction: 'wild', drops: [['stardust', 0.5]], xp: 8, pack: 3, info: 'Lights the dark caverns.' }),
  ].map((d) => [d.id, d]),
);

export const REGION_SPAWNS: Record<RegionId, string[]> = {
  verdant: ['deer', 'bird', 'wolf', 'wolf', 'spider', 'goblin', 'thornbear', 'blightwolf'],
  tidemark: ['crab', 'gull', 'glimmerfish', 'drowned', 'drowned', 'seafang'],
  ashen: ['emberhound', 'emberhound', 'imp', 'magmagolem'],
  shadow: ['wraith', 'ghoul', 'ghoul', 'darkknight'],
  celestial: ['sprite', 'sentinel', 'skyhawk'],
  frost: ['frostwolf', 'iceele', 'mammoth', 'snowhare'],
  abyss: ['crawler', 'voidknight', 'glowmoth', 'crawler'],
};
