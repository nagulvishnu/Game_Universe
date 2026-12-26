import type { GearItem, GearSlot, Rarity } from '../types';

export interface ItemDef {
  id: string;
  name: string;
  type: 'consumable' | 'material' | 'quest' | 'food';
  rarity: Rarity;
  value: number;
  icon: string;
  desc: string;
  use?: { heal?: number; mana?: number; stamina?: number; heat?: number; atk?: number; def?: number; dur?: number; ult?: number };
}

const it = (id: string, name: string, type: ItemDef['type'], rarity: Rarity, value: number, icon: string, desc: string, use?: ItemDef['use']): ItemDef => ({ id, name, type, rarity, value, icon, desc, use });

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    it('potion', 'Healing Draught', 'consumable', 'common', 30, '🧪', 'Restores 40% health. Quick-use with H.', { heal: 0.4 }),
    it('elixir', 'Azure Elixir', 'consumable', 'uncommon', 55, '💧', 'Restores 60% mana and stamina.', { mana: 0.6, stamina: 0.6 }),
    it('tonic_heat', 'Frostmint Tonic', 'consumable', 'uncommon', 60, '🌿', 'Heat immunity for 3 minutes.', { heat: 1, dur: 180 }),
    it('heat_charm', 'Salamander Charm', 'quest', 'epic', 0, '🦎', 'Permanent protection from volcanic heat.'),
    it('stew', 'Hunter\'s Stew', 'food', 'common', 40, '🍲', 'Heals 50% and +15% attack for 4 minutes.', { heal: 0.5, atk: 0.15, dur: 240 }),
    it('grill', 'Salt-grilled Fish', 'food', 'common', 35, '🍢', 'Heals 30% and +20% defense for 4 minutes.', { heal: 0.3, def: 0.2, dur: 240 }),
    it('feast', 'Starlight Feast', 'food', 'epic', 200, '🍱', 'Full heal, +25% attack and fills ultimate.', { heal: 1, atk: 0.25, ult: 100, dur: 300 }),
    it('herb', 'Wild Herb', 'material', 'common', 6, '🌱', 'Used in brewing and cooking.'),
    it('ore', 'Iron Ore', 'material', 'common', 8, '🪨', 'Basic forging material.'),
    it('hide', 'Beast Hide', 'material', 'common', 9, '🟫', 'Tough leather.'),
    it('fang', 'Sharp Fang', 'material', 'common', 10, '🦷', 'Keen as a dagger.'),
    it('meat', 'Raw Meat', 'material', 'common', 7, '🍖', 'Cook it.'),
    it('fish', 'Coastal Fish', 'material', 'common', 12, '🐟', 'Fresh catch.'),
    it('feather', 'Bright Feather', 'material', 'common', 6, '🪶', 'Fletching and charms.'),
    it('silk', 'Stalker Silk', 'material', 'uncommon', 16, '🕸️', 'Strong thread.'),
    it('shell', 'Reef Shell', 'material', 'uncommon', 15, '🐚', 'Armour plating.'),
    it('pearl', 'Tide Pearl', 'material', 'rare', 70, '🦪', 'Luminous.'),
    it('ember', 'Living Ember', 'material', 'rare', 35, '🔶', 'Never cools.'),
    it('essence', 'Shade Essence', 'material', 'rare', 40, '👻', 'A cold whisper.'),
    it('frostshard', 'Frost Shard', 'material', 'rare', 45, '🔷', 'Numbing to hold.'),
    it('stardust', 'Stardust', 'material', 'rare', 55, '💫', 'Fallen from the Dominion.'),
    it('starmetal', 'Starmetal', 'material', 'epic', 110, '🌠', 'Required for high upgrades.'),
    it('corestone', 'Corrupted Corestone', 'material', 'epic', 120, '💠', 'Heart of an elite.'),
    it('heartwood', 'Titan Heartwood', 'material', 'legendary', 200, '🪵', 'Still growing.'),
    it('voidglass', 'Voidglass', 'material', 'legendary', 220, '🔮', 'Reflects nothing.'),
  ].map((d) => [d.id, d]),
);

export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#cbd5e1', uncommon: '#6ee7a0', rare: '#60a5fa', epic: '#c084fc', legendary: '#fbbf24', mythic: '#fb7185',
};
export const RARITY_MULT: Record<Rarity, number> = { common: 1, uncommon: 1.35, rare: 1.8, epic: 2.5, legendary: 3.4, mythic: 5 };

export interface Recipe { id: string; station: 'forge' | 'alchemy' | 'cook'; out: string; qty: number; cost: [string, number][]; gold: number }
export const RECIPES: Recipe[] = [
  { id: 'r_potion', station: 'alchemy', out: 'potion', qty: 1, cost: [['herb', 2]], gold: 5 },
  { id: 'r_elixir', station: 'alchemy', out: 'elixir', qty: 1, cost: [['herb', 2], ['feather', 1]], gold: 10 },
  { id: 'r_tonic', station: 'alchemy', out: 'tonic_heat', qty: 1, cost: [['herb', 3], ['shell', 1]], gold: 15 },
  { id: 'r_stew', station: 'cook', out: 'stew', qty: 1, cost: [['meat', 2], ['herb', 1]], gold: 0 },
  { id: 'r_grill', station: 'cook', out: 'grill', qty: 1, cost: [['fish', 1], ['herb', 1]], gold: 0 },
  { id: 'r_feast', station: 'cook', out: 'feast', qty: 1, cost: [['meat', 3], ['fish', 2], ['stardust', 1]], gold: 0 },
  { id: 'r_armor1', station: 'forge', out: 'gear:armor:uncommon', qty: 1, cost: [['hide', 4], ['ore', 3]], gold: 60 },
  { id: 'r_helm1', station: 'forge', out: 'gear:helmet:uncommon', qty: 1, cost: [['hide', 2], ['ore', 2]], gold: 40 },
  { id: 'r_boots1', station: 'forge', out: 'gear:boots:rare', qty: 1, cost: [['hide', 4], ['silk', 3], ['feather', 2]], gold: 120 },
  { id: 'r_gloves1', station: 'forge', out: 'gear:gloves:rare', qty: 1, cost: [['silk', 2], ['fang', 3], ['ore', 4]], gold: 120 },
  { id: 'r_acc', station: 'forge', out: 'gear:accessory:epic', qty: 1, cost: [['pearl', 2], ['corestone', 2], ['starmetal', 1]], gold: 400 },
  { id: 'r_armor2', station: 'forge', out: 'gear:armor:epic', qty: 1, cost: [['starmetal', 4], ['ember', 4], ['shell', 3]], gold: 700 },
  { id: 'r_relic', station: 'forge', out: 'gear:relic:legendary', qty: 1, cost: [['voidglass', 3], ['starmetal', 5], ['corestone', 3]], gold: 2000 },
];

const SLOT_NAMES: Record<GearSlot, string[]> = {
  armor: ['Jerkin', 'Cuirass', 'Vestment'], helmet: ['Hood', 'Helm', 'Circlet'], gloves: ['Wraps', 'Gauntlets'],
  boots: ['Treads', 'Greaves'], accessory: ['Ring', 'Pendant'], relic: ['Idol', 'Sigil', 'Lantern'],
};
const PREFIX: Record<Rarity, string> = { common: 'Worn', uncommon: 'Hunter\'s', rare: 'Warden\'s', epic: 'Starforged', legendary: 'Sealbound', mythic: 'Eclipse' };

let uidCounter = 0;
export const newUid = () => `g${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

export function makeGear(slot: GearSlot, rarity: Rarity, level = 1): GearItem {
  const m = RARITY_MULT[rarity] * (1 + level * 0.04);
  const names = SLOT_NAMES[slot];
  const r = (v: number) => Math.round(v * m * (0.85 + Math.random() * 0.3));
  const base: Record<GearSlot, [number, number, number, number, number, number]> = {
    // atk, def, hp, crit, luck, speed
    armor: [0, 6, 22, 0, 0, 0], helmet: [0, 3.5, 14, 0.5, 0, 0], gloves: [2.5, 2, 4, 1.2, 0, 0],
    boots: [0, 2.5, 8, 0, 0.5, 0.02], accessory: [1.5, 1, 6, 1.5, 2, 0], relic: [4, 1.5, 10, 1, 1, 0],
  };
  const [a, d, h, c, l, sp] = base[slot];
  const heat = slot === 'armor' && (rarity === 'epic' || rarity === 'legendary') && Math.random() < 0.5 ? 1 : 0;
  return {
    uid: newUid(), name: `${PREFIX[rarity]} ${names[Math.floor(Math.random() * names.length)]}`, slot, rarity,
    atk: r(a), def: r(d), hp: r(h), crit: r(c), luck: r(l), speed: Math.round(sp * m * 100) / 100, heat, level: 0, durability: 100,
  };
}

export const SHOP_STOCK: [string, number][] = [['potion', 45], ['elixir', 80], ['tonic_heat', 90], ['herb', 14], ['ore', 18], ['meat', 14]];

export const SKILL_GARDEN: { branch: string; icon: string; color: string; nodes: { id: string; name: string; desc: string }[] }[] = [
  { branch: 'Weapon Mastery', icon: '⚔️', color: '#f87171', nodes: [
    { id: 'w1', name: 'Keen Edge', desc: '+10% weapon damage' },
    { id: 'w2', name: 'Heavy Hand', desc: '+25% charged and heavy damage' },
    { id: 'w3', name: 'Flow State', desc: 'Weapon arts cool down 25% faster' },
    { id: 'w4', name: 'Executioner', desc: 'Finishers deal +40% to foes below 25% HP' },
  ] },
  { branch: 'Elemental Magic', icon: '🔮', color: '#a78bfa', nodes: [
    { id: 'm1', name: 'Attunement', desc: '+15% skill damage' },
    { id: 'm2', name: 'Deep Well', desc: '+30 max mana, +50% regen' },
    { id: 'm3', name: 'Reaction', desc: 'Elemental reactions deal +30%' },
    { id: 'm4', name: 'Overflow', desc: 'Ultimate charges 30% faster' },
  ] },
  { branch: 'Defense', icon: '🛡️', color: '#60a5fa', nodes: [
    { id: 'd1', name: 'Thick Skin', desc: '+12 defense' },
    { id: 'd2', name: 'Riposte', desc: 'Parry window +50%, parries restore stamina' },
    { id: 'd3', name: 'Unbroken', desc: 'Survive a lethal hit once per minute' },
  ] },
  { branch: 'Mobility', icon: '🌬️', color: '#34d399', nodes: [
    { id: 'a1', name: 'Fleet', desc: '+10% movement speed' },
    { id: 'a2', name: 'Double Jump', desc: 'Jump again in mid-air' },
    { id: 'a3', name: 'Ghost Step', desc: 'Dodges cost 35% less; longer i-frames' },
  ] },
  { branch: 'Critical Combat', icon: '🎯', color: '#fbbf24', nodes: [
    { id: 'c1', name: 'Sharp Eye', desc: '+8% critical chance' },
    { id: 'c2', name: 'Cruelty', desc: '+40% critical damage' },
    { id: 'c3', name: 'Weak Point', desc: '+30% weak point damage' },
  ] },
  { branch: 'Survival', icon: '❤️', color: '#fb923c', nodes: [
    { id: 's1', name: 'Vitality', desc: '+60 max health' },
    { id: 's2', name: 'Forager', desc: 'Gathering and drops +1' },
    { id: 's3', name: 'Second Wind', desc: 'Regenerate health out of combat' },
    { id: 's4', name: 'Hardy', desc: 'Keep materials on death' },
  ] },
];
