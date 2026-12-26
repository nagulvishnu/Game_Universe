/* Progression data: stats, passives, equipment, cosmetics, achievements, titles. */
export interface Stats {
  hp: number; mana: number; attack: number; defense: number; spellPower: number;
  crit: number; critDmg: number; speed: number; cdr: number;
}

/** Competitive stats used by both PvP fighters — progression never affects duels. */
export const PVP_STATS: Stats = { hp: 320, mana: 100, attack: 1, defense: 0, spellPower: 1, crit: 0.08, critDmg: 1.5, speed: 6.6, cdr: 0 };

export type AttrId = keyof Stats;
export const ATTRIBUTES: { id: AttrId; label: string; per: number; max: number; fmt: (v: number) => string }[] = [
  { id: 'hp', label: 'Health', per: 12, max: 20, fmt: (v) => `${Math.round(v)}` },
  { id: 'mana', label: 'Mana', per: 6, max: 20, fmt: (v) => `${Math.round(v)}` },
  { id: 'attack', label: 'Attack', per: 0.03, max: 15, fmt: (v) => `${Math.round(v * 100)}%` },
  { id: 'defense', label: 'Defense', per: 5, max: 15, fmt: (v) => `${Math.round(v)}` },
  { id: 'spellPower', label: 'Spell Power', per: 0.03, max: 15, fmt: (v) => `${Math.round(v * 100)}%` },
  { id: 'crit', label: 'Critical Chance', per: 0.02, max: 15, fmt: (v) => `${Math.round(v * 100)}%` },
  { id: 'critDmg', label: 'Critical Damage', per: 0.08, max: 10, fmt: (v) => `${Math.round(v * 100)}%` },
  { id: 'speed', label: 'Speed', per: 0.15, max: 10, fmt: (v) => v.toFixed(2) },
  { id: 'cdr', label: 'Cooldown Reduction', per: 0.025, max: 10, fmt: (v) => `${Math.round(v * 100)}%` },
];

export const PASSIVES = [
  { id: 'siphon', name: 'Mana Siphon', level: 2, desc: 'Regain 12% of damage dealt as mana.' },
  { id: 'vampire', name: 'Lifeweave', level: 4, desc: 'Heal 4% of damage dealt.' },
  { id: 'fleet', name: 'Fleet Step', level: 6, desc: 'Dodge recharges 40% faster.' },
  { id: 'overload', name: 'Overload', level: 8, desc: 'Fusion attacks deal 20% more damage.' },
  { id: 'aegis', name: 'Aegis', level: 10, desc: 'Start every battle with a 60-point shield.' },
  { id: 'fervor', name: 'Fervor', level: 12, desc: 'Ultimate charges 35% faster.' },
];

export interface Gear { id: string; slot: 'staff' | 'robe' | 'charm'; name: string; desc: string; stats: Partial<Stats> }
export const GEAR: Gear[] = [
  { id: 'oak', slot: 'staff', name: 'Oak Focus', desc: '+5% Spell Power', stats: { spellPower: 0.05 } },
  { id: 'ember', slot: 'staff', name: 'Ember Rod', desc: '+10% Attack', stats: { attack: 0.1 } },
  { id: 'starstaff', slot: 'staff', name: 'Starcaller', desc: '+12% Spell Power, +5% Crit', stats: { spellPower: 0.12, crit: 0.05 } },
  { id: 'linen', slot: 'robe', name: 'Apprentice Robe', desc: '+25 Health', stats: { hp: 25 } },
  { id: 'warden', slot: 'robe', name: 'Warden Mantle', desc: '+25 Defense, +40 Health', stats: { defense: 25, hp: 40 } },
  { id: 'tempest', slot: 'robe', name: 'Tempest Silks', desc: '+0.8 Speed, +8% Cooldown Red.', stats: { speed: 0.8, cdr: 0.08 } },
  { id: 'bead', slot: 'charm', name: 'Mana Bead', desc: '+20 Mana', stats: { mana: 20 } },
  { id: 'fang', slot: 'charm', name: 'Drake Fang', desc: '+25% Crit Damage', stats: { critDmg: 0.25 } },
  { id: 'hourglass', slot: 'charm', name: 'Tiny Hourglass', desc: '+12% Cooldown Reduction', stats: { cdr: 0.12 } },
];

export const COSMETICS = [
  { id: 'default', name: 'Azure', color: '#2f7bff', need: '' },
  { id: 'jade', name: 'Jade', color: '#1fbf7a', need: 'firstblood' },
  { id: 'violet', name: 'Violet', color: '#8e4dff', need: 'discover10' },
  { id: 'gold', name: 'Sunforged', color: '#e0a520', need: 'boss1' },
  { id: 'obsidian', name: 'Obsidian', color: '#3a3552', need: 'wave10' },
  { id: 'rose', name: 'Rosewing', color: '#e0508a', need: 'pvp' },
];

export interface ProfileStats {
  kills: number; wins: number; losses: number; bosses: number; fusions: number; damage: number;
  bestWave: number; bestChallenge: number; matches: number; pvpMatches: number; dungeons: number;
}

export interface Achievement { id: string; name: string; desc: string; title?: string; gear?: string; test: (s: ProfileStats, found: number, level: number, trials: number) => boolean }
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'firstblood', name: 'First Spark', desc: 'Defeat your first enemy.', gear: 'oak', test: (s) => s.kills >= 1 },
  { id: 'fuse1', name: 'Alchemist', desc: 'Discover your first fusion.', title: 'Alchemist', gear: 'bead', test: (_s, f) => f >= 1 },
  { id: 'discover10', name: 'Scholar of Chaos', desc: 'Discover 10 fusions.', title: 'Loremaster', gear: 'hourglass', test: (_s, f) => f >= 10 },
  { id: 'discover30', name: 'Grand Archivist', desc: 'Discover 30 fusions.', title: 'Grand Archivist', gear: 'starstaff', test: (_s, f) => f >= 30 },
  { id: 'boss1', name: 'Giant Slayer', desc: 'Defeat a boss.', title: 'Bossbreaker', gear: 'warden', test: (s) => s.bosses >= 1 },
  { id: 'wave5', name: 'Holding On', desc: 'Reach survival wave 5.', gear: 'linen', test: (s) => s.bestWave >= 5 },
  { id: 'wave10', name: 'Unbroken', desc: 'Reach survival wave 10.', title: 'The Unbroken', gear: 'tempest', test: (s) => s.bestWave >= 10 },
  { id: 'kills50', name: 'Battle Mage', desc: 'Defeat 50 enemies.', title: 'Battle Mage', gear: 'ember', test: (s) => s.kills >= 50 },
  { id: 'pvp', name: 'Duelist', desc: 'Finish a local duel.', title: 'Duelist', test: (s) => s.pvpMatches >= 1 },
  { id: 'trials3', name: 'Disciple', desc: 'Complete 3 elemental trials.', title: 'Disciple', gear: 'fang', test: (_s, _f, _l, t) => t >= 3 },
  { id: 'dungeon', name: 'Delver', desc: 'Clear the dungeon.', title: 'Delver', test: (s) => s.dungeons >= 1 },
  { id: 'level10', name: 'Archmage', desc: 'Reach level 10.', title: 'Archmage', test: (_s, _f, l) => l >= 10 },
];

export const xpForLevel = (lvl: number) => 80 + (lvl - 1) * 55;
export const masteryLevel = (xp: number) => Math.min(10, Math.floor(Math.sqrt(xp / 120)));
export const masteryProgress = (xp: number) => {
  const l = masteryLevel(xp);
  if (l >= 10) return 1;
  const a = l * l * 120, b = (l + 1) * (l + 1) * 120;
  return (xp - a) / (b - a);
};
export const upgradeCost = (cur: number) => 40 + cur * 50;

export const CHARACTERS = [
  { id: 'hood', name: 'Arcanist', icon: '🧙' },
  { id: 'hat', name: 'Hexblade', icon: '🎩' },
  { id: 'helm', name: 'Warden', icon: '🛡️' },
  { id: 'crown', name: 'Sovereign', icon: '👑' },
];
