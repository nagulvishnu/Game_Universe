import type { Element, Rarity, GearSlot, RegionId } from '../types';

export type AttackKind =
  | 'slam' | 'targets' | 'cone' | 'charge' | 'ring' | 'volley' | 'teleport'
  | 'clones' | 'summon' | 'pull' | 'hazard' | 'beam' | 'air' | 'submerge' | 'eclipse' | 'blizzard';

export type BossModel = 'titan' | 'serpent' | 'dragon' | 'reaper' | 'seraph' | 'giant' | 'devourer' | 'behemoth' | 'roc' | 'stag' | 'wyrm' | 'colossus';

export interface BossDef {
  id: string;
  name: string;
  title: string;
  region: RegionId;
  tier: 'normal' | 'elite' | 'legendary' | 'world';
  model: BossModel;
  hp: number;
  atk: number;
  speed: number;
  size: number;
  radius: number;
  color: number;
  accent: number;
  element: Element;
  weak: Element;
  resist: Element;
  arena: [number, number];
  level: number;
  enrage: number; // seconds
  personality: string;
  intro: string;
  defeat: string;
  weakpoint: string;
  phases: { at: number; title: string; attacks: AttackKind[]; tempo: number }[];
  reward: { name: string; slot: GearSlot; rarity: Rarity; atk: number; def: number; hp: number; crit: number; luck: number; heat?: number };
  materials: [string, number][];
  summon?: string;
  hidden?: boolean;
  nightOnly?: boolean;
  xp: number;
}

export const BOSSES: Record<string, BossDef> = {
  titan: {
    id: 'titan', name: 'Elderwood Titan', title: 'Warden of the First Seal', region: 'verdant', tier: 'normal', model: 'titan',
    hp: 2200, atk: 18, speed: 3.2, size: 3.2, radius: 2.6, color: 0x6b4a2f, accent: 0x7cff8a, element: 'wind', weak: 'fire', resist: 'wind',
    arena: [95, -95], level: 5, enrage: 260, personality: 'Patient, sorrowful and immense.',
    intro: '"Small thing of the old blood... the rot is in my roots. Do not let me walk."', defeat: '"Quiet... at last. Take the breath of the forest."',
    weakpoint: 'Heart-core in its chest. Destroy the four root pillars or wait for the core to open after slams.',
    phases: [
      { at: 1, title: 'Rooted Guardian', attacks: ['slam', 'targets', 'cone'], tempo: 1 },
      { at: 0.55, title: 'Blighted Bloom', attacks: ['slam', 'ring', 'targets', 'summon'], tempo: 1.2 },
      { at: 0.25, title: 'Death Throes', attacks: ['ring', 'charge', 'hazard', 'targets'], tempo: 1.4 },
    ],
    reward: { name: 'Heartwood Carapace', slot: 'armor', rarity: 'legendary', atk: 4, def: 16, hp: 90, crit: 0, luck: 3 },
    materials: [['heartwood', 3], ['corestone', 2]], summon: 'wolf', xp: 600,
  },
  leviathan: {
    id: 'leviathan', name: 'Abyssal Leviathan', title: 'Terror of the Tides', region: 'tidemark', tier: 'elite', model: 'serpent',
    hp: 3200, atk: 23, speed: 5, size: 3, radius: 2.8, color: 0x1f5b7a, accent: 0x66f6ff, element: 'ice', weak: 'lightning', resist: 'ice',
    arena: [-362, 95], level: 9, enrage: 280, personality: 'Hungry, cunning, delights in the chase.',
    intro: 'The sea draws back. Something vast remembers your name.', defeat: 'The tide carries its last cry out to sea.',
    weakpoint: 'The frill at its throat glows when it surfaces.',
    phases: [
      { at: 1, title: 'Surface Predator', attacks: ['cone', 'volley', 'slam'], tempo: 1 },
      { at: 0.6, title: 'Deep Hunter', attacks: ['submerge', 'targets', 'volley', 'ring'], tempo: 1.15 },
      { at: 0.3, title: 'Maelstrom', attacks: ['submerge', 'pull', 'beam', 'cone', 'hazard'], tempo: 1.35 },
    ],
    reward: { name: 'Tidecaller Pearl', slot: 'relic', rarity: 'legendary', atk: 9, def: 5, hp: 60, crit: 4, luck: 6 },
    materials: [['pearl', 3], ['corestone', 2]], xp: 900,
  },
  sovereign: {
    id: 'sovereign', name: 'Inferno Sovereign', title: 'The Burning Crown', region: 'ashen', tier: 'legendary', model: 'dragon',
    hp: 4600, atk: 30, speed: 5.5, size: 3, radius: 2.8, color: 0x7a1f14, accent: 0xffa53a, element: 'fire', weak: 'ice', resist: 'fire',
    arena: [378, -92], level: 14, enrage: 300, personality: 'Proud tyrant of a dead dragon court.',
    intro: '"You bring a sword to a coronation? Kneel, or burn."', defeat: '"The crown... was never mine..."',
    weakpoint: 'Molten throat. Land enough stagger while airborne to ground it.',
    phases: [
      { at: 1, title: 'Grounded Tyrant', attacks: ['cone', 'slam', 'charge'], tempo: 1 },
      { at: 0.65, title: 'Skyfire', attacks: ['air', 'volley', 'targets', 'cone'], tempo: 1.2 },
      { at: 0.3, title: 'Crown Ablaze', attacks: ['air', 'hazard', 'ring', 'charge', 'cone'], tempo: 1.4 },
    ],
    reward: { name: 'Sovereign Crown', slot: 'helmet', rarity: 'legendary', atk: 12, def: 12, hp: 70, crit: 6, luck: 0, heat: 1 },
    materials: [['ember', 6], ['starmetal', 3]], xp: 1400,
  },
  executioner: {
    id: 'executioner', name: 'Void Executioner', title: 'The Shadow Within', region: 'shadow', tier: 'legendary', model: 'reaper',
    hp: 5600, atk: 36, speed: 6, size: 2.2, radius: 1.6, color: 0x1b1330, accent: 0xb04bff, element: 'shadow', weak: 'light', resist: 'shadow',
    arena: [-90, 388], level: 18, enrage: 300, personality: 'Cold, precise, speaks with your own voice.',
    intro: '"I know what you are. I was the last one who tried to be a hero."', defeat: '"Then... carry it better than I did."',
    weakpoint: 'Only the true body casts light. Striking a clone detonates it.',
    phases: [
      { at: 1, title: 'The Headsman', attacks: ['charge', 'slam', 'teleport'], tempo: 1.1 },
      { at: 0.65, title: 'Many Faces', attacks: ['clones', 'teleport', 'volley', 'charge'], tempo: 1.3 },
      { at: 0.3, title: 'Final Sentence', attacks: ['clones', 'ring', 'teleport', 'beam', 'targets'], tempo: 1.55 },
    ],
    reward: { name: 'Executioner\'s Grasp', slot: 'gloves', rarity: 'legendary', atk: 18, def: 8, hp: 40, crit: 10, luck: 0 },
    materials: [['essence', 6], ['voidglass', 2]], xp: 2000,
  },
  arbiter: {
    id: 'arbiter', name: 'Seraphic Arbiter', title: 'Judge of the Fallen Heavens', region: 'celestial', tier: 'legendary', model: 'seraph',
    hp: 6800, atk: 40, speed: 4.5, size: 2.4, radius: 1.8, color: 0xf6efd9, accent: 0xffd35a, element: 'light', weak: 'shadow', resist: 'light',
    arena: [382, -382], level: 22, enrage: 320, personality: 'Serene, absolute, incapable of doubt.',
    intro: '"The seals were never a prison for it alone. Submit your evidence."', defeat: '"Verdict... overturned."',
    weakpoint: 'Halo-core flares after gravity wells collapse.',
    phases: [
      { at: 1, title: 'Deliberation', attacks: ['volley', 'targets', 'beam'], tempo: 1 },
      { at: 0.65, title: 'Weight of Judgment', attacks: ['pull', 'ring', 'volley', 'teleport'], tempo: 1.2 },
      { at: 0.3, title: 'Sentence of Stars', attacks: ['pull', 'beam', 'hazard', 'air', 'targets'], tempo: 1.4 },
    ],
    reward: { name: 'Seraph Stride', slot: 'boots', rarity: 'legendary', atk: 8, def: 14, hp: 80, crit: 5, luck: 8 },
    materials: [['stardust', 6], ['starmetal', 4]], xp: 2600,
  },
  monarch: {
    id: 'monarch', name: 'Glacial Monarch', title: 'King Beneath the Ice', region: 'frost', tier: 'legendary', model: 'giant',
    hp: 8200, atk: 46, speed: 3.8, size: 3, radius: 2.3, color: 0x8fc4ea, accent: 0x2d6cff, element: 'ice', weak: 'fire', resist: 'ice',
    arena: [-86, -388], level: 26, enrage: 340, personality: 'A grieving king who froze his memories so he could not lose them.',
    intro: '"If I thaw, I forget them. So nothing will ever thaw."', defeat: '"Her name... I remember her name."',
    weakpoint: 'Crown crystal. Stand at a brazier to survive the blizzard.',
    phases: [
      { at: 1, title: 'Frozen Throne', attacks: ['slam', 'cone', 'charge'], tempo: 1 },
      { at: 0.65, title: 'Whiteout', attacks: ['blizzard', 'targets', 'ring', 'summon'], tempo: 1.15 },
      { at: 0.3, title: 'Winter Unending', attacks: ['blizzard', 'hazard', 'volley', 'charge', 'slam'], tempo: 1.35 },
    ],
    reward: { name: 'Monarch\'s Memory', slot: 'accessory', rarity: 'legendary', atk: 16, def: 16, hp: 120, crit: 6, luck: 6 },
    materials: [['frostshard', 8], ['starmetal', 4]], summon: 'frostwolf', xp: 3200,
  },
  devourer: {
    id: 'devourer', name: 'Eclipse Devourer', title: 'The End of Light', region: 'abyss', tier: 'world', model: 'devourer',
    hp: 13000, atk: 52, speed: 3.6, size: 3.6, radius: 3, color: 0x120a20, accent: 0xff3d81, element: 'shadow', weak: 'light', resist: 'shadow',
    arena: [386, 386], level: 30, enrage: 480, personality: 'Ancient, lonely, endlessly hungry. It does not hate you.',
    intro: '"SEVEN LOCKS. SEVEN LIARS. COME, LAST KEEPER."', defeat: 'The eclipse cracks, and for the first time in an age, there is dawn below the earth.',
    weakpoint: 'The eye opens after each ultimate. Reach a light pillar to survive Total Eclipse.',
    phases: [
      { at: 1, title: 'The Sleeper Wakes', attacks: ['slam', 'volley', 'targets', 'cone'], tempo: 1 },
      { at: 0.75, title: 'Seven Hungers', attacks: ['ring', 'beam', 'summon', 'hazard', 'eclipse'], tempo: 1.15 },
      { at: 0.5, title: 'Devouring Sky', attacks: ['pull', 'clones', 'charge', 'eclipse', 'beam'], tempo: 1.3 },
      { at: 0.22, title: 'Last Eclipse', attacks: ['eclipse', 'ring', 'blizzard', 'targets', 'volley', 'beam'], tempo: 1.5 },
    ],
    reward: { name: 'Eclipse Heart', slot: 'relic', rarity: 'mythic', atk: 40, def: 30, hp: 250, crit: 15, luck: 15 },
    materials: [['voidglass', 8], ['corestone', 8]], summon: 'crawler', xp: 8000,
  },
  // Optional legendary hunts (hidden)
  moonhorn: {
    id: 'moonhorn', name: 'Moonhorn Ancient', title: 'Legendary Hunt · Night', region: 'verdant', tier: 'legendary', model: 'stag',
    hp: 2400, atk: 22, speed: 8, size: 2.2, radius: 1.8, color: 0xdfe8ff, accent: 0x9ab6ff, element: 'light', weak: 'shadow', resist: 'light',
    arena: [-100, 92], level: 10, enrage: 240, personality: 'A silver stag older than the village.', intro: 'Moonlight gathers into antlers.', defeat: 'It bows, and leaves its crown behind.',
    weakpoint: 'Flank after a charge.', hidden: true, nightOnly: true,
    phases: [{ at: 1, title: 'Moonlit', attacks: ['charge', 'volley', 'ring'], tempo: 1.2 }, { at: 0.4, title: 'Eclipsed Moon', attacks: ['charge', 'teleport', 'targets', 'ring'], tempo: 1.5 }],
    reward: { name: 'Moonhorn Circlet', slot: 'accessory', rarity: 'epic', atk: 8, def: 6, hp: 50, crit: 8, luck: 14 },
    materials: [['stardust', 4], ['hide', 4]], xp: 800,
  },
  colossus: {
    id: 'colossus', name: 'Drowned Colossus', title: 'Legendary Hunt', region: 'tidemark', tier: 'elite', model: 'colossus',
    hp: 3000, atk: 26, speed: 3, size: 2.8, radius: 2.2, color: 0x3f6b63, accent: 0x9dffd8, element: 'ice', weak: 'lightning', resist: 'ice',
    arena: [-262, -100], level: 12, enrage: 240, personality: 'A lighthouse guardian that never stopped walking.', intro: 'Barnacled stone rises from the surf.', defeat: 'The old lamp in its chest goes dark.',
    weakpoint: 'Lamp core opens after slams.', hidden: true,
    phases: [{ at: 1, title: 'Stone Tide', attacks: ['slam', 'targets', 'ring'], tempo: 1 }, { at: 0.45, title: 'Undertow', attacks: ['pull', 'slam', 'beam'], tempo: 1.3 }],
    reward: { name: 'Lampkeeper Gauntlets', slot: 'gloves', rarity: 'epic', atk: 10, def: 12, hp: 60, crit: 3, luck: 4 },
    materials: [['pearl', 3], ['starmetal', 1]], xp: 900,
  },
  behemoth: {
    id: 'behemoth', name: 'Magma Behemoth', title: 'Legendary Hunt', region: 'ashen', tier: 'legendary', model: 'behemoth',
    hp: 4200, atk: 34, speed: 6, size: 2.8, radius: 2.4, color: 0x2f2222, accent: 0xff7a1a, element: 'fire', weak: 'ice', resist: 'fire',
    arena: [382, 94], level: 17, enrage: 260, personality: 'Pure, stubborn fury.', intro: 'The mountain stands up.', defeat: 'Its furnace heart cools.',
    weakpoint: 'Exhausted after charging.', hidden: true,
    phases: [{ at: 1, title: 'Rampage', attacks: ['charge', 'slam', 'targets'], tempo: 1.2 }, { at: 0.4, title: 'Meltdown', attacks: ['charge', 'hazard', 'ring', 'cone'], tempo: 1.45 }],
    reward: { name: 'Behemoth Greaves', slot: 'boots', rarity: 'epic', atk: 8, def: 18, hp: 90, crit: 0, luck: 0, heat: 1 },
    materials: [['ember', 6], ['starmetal', 3]], xp: 1400,
  },
  roc: {
    id: 'roc', name: 'Tempest Roc', title: 'Legendary Hunt', region: 'celestial', tier: 'legendary', model: 'roc',
    hp: 5000, atk: 38, speed: 7, size: 2.8, radius: 2, color: 0x35628f, accent: 0xbff4ff, element: 'lightning', weak: 'ice', resist: 'wind',
    arena: [390, -225], level: 24, enrage: 260, personality: 'Territorial sky monarch.', intro: 'Thunder has wings.', defeat: 'The storm breaks apart.',
    weakpoint: 'Ground it with stagger.', hidden: true,
    phases: [{ at: 1, title: 'Updraft', attacks: ['air', 'volley', 'charge'], tempo: 1.2 }, { at: 0.45, title: 'Stormheart', attacks: ['air', 'targets', 'ring', 'volley'], tempo: 1.45 }],
    reward: { name: 'Roc Plume Mantle', slot: 'armor', rarity: 'epic', atk: 14, def: 22, hp: 140, crit: 8, luck: 6 },
    materials: [['feather', 8], ['stardust', 4]], xp: 2000,
  },
  wyrm: {
    id: 'wyrm', name: 'Rimefang Wyrm', title: 'Legendary Hunt', region: 'frost', tier: 'legendary', model: 'wyrm',
    hp: 6200, atk: 44, speed: 5, size: 2.8, radius: 2.4, color: 0xd5ecff, accent: 0x49a6ff, element: 'ice', weak: 'fire', resist: 'ice',
    arena: [92, -392], level: 28, enrage: 280, personality: 'Sleeps a century, wakes starving.', intro: 'The snowfield opens one eye.', defeat: 'The blizzard stops mid-howl.',
    weakpoint: 'Surfacing head.', hidden: true,
    phases: [{ at: 1, title: 'Burrow', attacks: ['submerge', 'cone', 'targets'], tempo: 1.2 }, { at: 0.45, title: 'Starving', attacks: ['submerge', 'blizzard', 'beam', 'volley'], tempo: 1.4 }],
    reward: { name: 'Rimefang Talisman', slot: 'relic', rarity: 'epic', atk: 24, def: 18, hp: 110, crit: 10, luck: 5 },
    materials: [['frostshard', 8], ['voidglass', 2]], xp: 2600,
  },
};

export const STORY_BOSSES = ['titan', 'leviathan', 'sovereign', 'executioner', 'arbiter', 'monarch', 'devourer'];
export const HUNT_BOSSES = ['moonhorn', 'colossus', 'behemoth', 'roc', 'wyrm'];
