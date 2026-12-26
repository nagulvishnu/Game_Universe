import type { Stats } from "./types";

export type StatKey = "health" | "mana" | "attack" | "defense" | "spellPower" | "critChance" | "critDmg" | "speed" | "cdr" | "mastery";

export const STAT_UPGRADES: { key: StatKey; name: string; icon: string; per: string; max: number }[] = [
  { key: "health", name: "Health", icon: "❤️", per: "+14 HP", max: 30 },
  { key: "mana", name: "Mana", icon: "💧", per: "+6 Mana", max: 30 },
  { key: "attack", name: "Attack", icon: "⚔️", per: "+3% damage", max: 30 },
  { key: "defense", name: "Defense", icon: "🛡️", per: "+1.5 defense", max: 30 },
  { key: "spellPower", name: "Spell Power", icon: "🔮", per: "+3% spell power", max: 30 },
  { key: "critChance", name: "Critical Chance", icon: "🎯", per: "+1% crit", max: 25 },
  { key: "critDmg", name: "Critical Damage", icon: "💥", per: "+5% crit dmg", max: 30 },
  { key: "speed", name: "Speed", icon: "👟", per: "+0.12 speed", max: 20 },
  { key: "cdr", name: "Cooldown Reduction", icon: "⏱️", per: "+1% CDR", max: 25 },
  { key: "mastery", name: "Elemental Mastery", icon: "📜", per: "+6% mastery gain & bonus", max: 20 },
];

export const BASE_STATS: Stats = {
  hp: 240, mana: 100, attack: 100, defense: 10, spellPower: 0, critChance: 0.08, critDmg: 1.6, speed: 7.2, cdr: 0, manaRegen: 9,
};

export function xpForLevel(l: number) { return Math.round(90 + 55 * Math.pow(l - 1, 1.25)); }

export interface Item { id: string; name: string; slot: "weapon" | "robe" | "relic"; cost: number; level: number; bonus: Partial<Stats>; desc: string }
export const ITEMS: Item[] = [
  { id: "w_oak", name: "Oak Staff", slot: "weapon", cost: 0, level: 1, bonus: {}, desc: "A trusty starter staff." },
  { id: "w_ember", name: "Emberwood Staff", slot: "weapon", cost: 120, level: 3, bonus: { spellPower: 8 }, desc: "+8% spell power" },
  { id: "w_prism", name: "Prism Scepter", slot: "weapon", cost: 320, level: 7, bonus: { spellPower: 16, critChance: 0.03 }, desc: "+16% SP, +3% crit" },
  { id: "w_star", name: "Starforged Rod", slot: "weapon", cost: 800, level: 14, bonus: { spellPower: 28, critDmg: 0.2 }, desc: "+28% SP, +20% crit dmg" },
  { id: "r_cloth", name: "Apprentice Robe", slot: "robe", cost: 0, level: 1, bonus: {}, desc: "Plain, comfortable." },
  { id: "r_ward", name: "Warded Robe", slot: "robe", cost: 140, level: 3, bonus: { defense: 6, hp: 20 }, desc: "+6 DEF, +20 HP" },
  { id: "r_wind", name: "Windrunner Cloak", slot: "robe", cost: 300, level: 8, bonus: { speed: 0.6, cdr: 0.04 }, desc: "+0.6 speed, +4% CDR" },
  { id: "r_arch", name: "Archmage Vestments", slot: "robe", cost: 760, level: 15, bonus: { defense: 12, hp: 60, mana: 20 }, desc: "+12 DEF, +60 HP, +20 mana" },
  { id: "x_none", name: "No Relic", slot: "relic", cost: 0, level: 1, bonus: {}, desc: "" },
  { id: "x_focus", name: "Focus Gem", slot: "relic", cost: 110, level: 2, bonus: { manaRegen: 2.5 }, desc: "+2.5 mana regen" },
  { id: "x_fang", name: "Predator's Fang", slot: "relic", cost: 280, level: 6, bonus: { attack: 12, critChance: 0.04 }, desc: "+12% attack, +4% crit" },
  { id: "x_heart", name: "Heart of the Arena", slot: "relic", cost: 700, level: 12, bonus: { hp: 50, manaRegen: 3, cdr: 0.05 }, desc: "+50 HP, +3 regen, +5% CDR" },
];

export interface Passive { id: string; name: string; icon: string; cost: number; level: number; desc: string; bonus?: Partial<Stats> }
export const PASSIVES: Passive[] = [
  { id: "lifesteal", name: "Siphon Soul", icon: "🩸", cost: 150, level: 2, desc: "Heal for 4% of damage dealt." },
  { id: "fusion_adept", name: "Fusion Adept", icon: "⚗️", cost: 200, level: 3, desc: "Fusion spells cost 25% less mana." },
  { id: "agile", name: "Featherstep", icon: "🪶", cost: 120, level: 2, desc: "Dodge cooldown reduced by 35%." },
  { id: "overcharge", name: "Overcharge", icon: "🔋", cost: 180, level: 4, desc: "Charge up 45% faster." },
  { id: "iron_will", name: "Iron Will", icon: "🏰", cost: 140, level: 2, desc: "+30 HP and +4 defense.", bonus: { hp: 30, defense: 4 } },
  { id: "mind", name: "Critical Mind", icon: "🧠", cost: 220, level: 5, desc: "+8% critical chance.", bonus: { critChance: 0.08 } },
  { id: "flow", name: "Arcane Flow", icon: "🌊", cost: 160, level: 3, desc: "+3 mana regeneration.", bonus: { manaRegen: 3 } },
  { id: "dodge_mana", name: "Perfect Rhythm", icon: "🎵", cost: 240, level: 6, desc: "Perfect dodges refund 18 mana." },
];
export const MAX_PASSIVES = 3;

export interface Character { id: string; name: string; robe: string; accent: string; hat: string; level: number }
export const CHARACTERS: Character[] = [
  { id: "azure", name: "Azure Magus", robe: "#2e6bff", accent: "#7ae0ff", hat: "#1a2f80", level: 1 },
  { id: "crimson", name: "Crimson Witch", robe: "#d6283b", accent: "#ffb04a", hat: "#6a0f1c", level: 1 },
  { id: "verdant", name: "Verdant Druid", robe: "#2e9e4e", accent: "#c8ff7a", hat: "#17502a", level: 3 },
  { id: "shade", name: "Shade Walker", robe: "#4a2a7a", accent: "#d08cff", hat: "#1a0f2e", level: 5 },
  { id: "solar", name: "Sun Priest", robe: "#e8b020", accent: "#fff6c0", hat: "#8a5a00", level: 8 },
  { id: "frost", name: "Frost Sage", robe: "#9fd8ff", accent: "#ffffff", hat: "#3a78b0", level: 12 },
  { id: "storm", name: "Storm Dancer", robe: "#3a3f55", accent: "#fff27a", hat: "#14172a", level: 16 },
  { id: "void", name: "Void Seer", robe: "#10101c", accent: "#ff4ad0", hat: "#000000", level: 20 },
];

export interface Counters {
  kills: number; damage: number; casts: number; fusions: number; ults: number; crits: number; pvpWins: number; pvpMatches: number;
  bosses: number; survivalBest: number; dungeons: number; challengeBest: number; trials: number; perfectDodges: number; playtime: number; deaths: number;
}
export const DEFAULT_COUNTERS: Counters = {
  kills: 0, damage: 0, casts: 0, fusions: 0, ults: 0, crits: 0, pvpWins: 0, pvpMatches: 0, bosses: 0, survivalBest: 0, dungeons: 0,
  challengeBest: 0, trials: 0, perfectDodges: 0, playtime: 0, deaths: 0,
};

export interface Achievement { id: string; name: string; desc: string; icon: string; title?: string; check: (c: Counters, discovered: number, level: number) => boolean }
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_blood", name: "First Blood", desc: "Defeat your first enemy.", icon: "🗡️", title: "Initiate", check: (c) => c.kills >= 1 },
  { id: "slayer", name: "Arena Slayer", desc: "Defeat 100 enemies.", icon: "💀", title: "Slayer", check: (c) => c.kills >= 100 },
  { id: "caster", name: "Spellslinger", desc: "Cast 300 spells.", icon: "🪄", title: "Spellslinger", check: (c) => c.casts >= 300 },
  { id: "alchemist", name: "Alchemist", desc: "Discover 3 fusion elements.", icon: "⚗️", title: "Alchemist", check: (_c, d) => d >= 3 },
  { id: "archmage", name: "Fusion Archmage", desc: "Discover 15 fusion elements.", icon: "🔮", title: "Archmage", check: (_c, d) => d >= 15 },
  { id: "grand", name: "Grand Codex", desc: "Discover 40 fusion elements.", icon: "📖", title: "Codex Keeper", check: (_c, d) => d >= 40 },
  { id: "fuser", name: "Chaos Theory", desc: "Cast 25 fusion spells.", icon: "🌀", check: (c) => c.fusions >= 25 },
  { id: "ultimate", name: "Unleashed", desc: "Cast 10 ultimate abilities.", icon: "☄️", title: "Cataclysm", check: (c) => c.ults >= 10 },
  { id: "duelist", name: "Duelist", desc: "Win a local PvP match.", icon: "🤺", title: "Duelist", check: (c) => c.pvpWins >= 1 },
  { id: "champion", name: "Champion", desc: "Win 10 PvP matches.", icon: "🏆", title: "Champion", check: (c) => c.pvpWins >= 10 },
  { id: "bossbane", name: "Bossbane", desc: "Defeat an elemental boss.", icon: "👑", title: "Bossbane", check: (c) => c.bosses >= 1 },
  { id: "survivor", name: "Survivor", desc: "Reach wave 8 in Survival.", icon: "🛡️", title: "Survivor", check: (c) => c.survivalBest >= 8 },
  { id: "delver", name: "Delver", desc: "Clear a Dungeon run.", icon: "🗝️", title: "Delver", check: (c) => c.dungeons >= 1 },
  { id: "dodger", name: "Untouchable", desc: "Perform 20 perfect dodges.", icon: "💨", check: (c) => c.perfectDodges >= 20 },
  { id: "trialist", name: "Trialist", desc: "Complete 3 Elemental Trials.", icon: "🎖️", title: "Trialist", check: (c) => c.trials >= 3 },
  { id: "levelten", name: "Adept", desc: "Reach level 10.", icon: "⭐", title: "Adept", check: (_c, _d, l) => l >= 10 },
];

export function masteryLevel(xp: number) { return Math.min(10, Math.floor(Math.sqrt(xp / 40)) + 1); }
export function masteryProgress(xp: number) {
  const l = masteryLevel(xp);
  if (l >= 10) return 1;
  const lo = 40 * (l - 1) ** 2, hi = 40 * l ** 2;
  return (xp - lo) / (hi - lo);
}
export const MASTERY_PERKS = [
  { level: 3, text: "Primary spell costs 15% less mana", slot: "primary" },
  { level: 5, text: "Secondary spell deals +20% damage", slot: "secondary" },
  { level: 7, text: "Special ability cooldown -20%", slot: "special" },
  { level: 10, text: "Ultimate deals +25% damage", slot: "ultimate" },
] as const;
