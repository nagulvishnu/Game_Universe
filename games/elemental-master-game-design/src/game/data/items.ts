import type { Element } from "./elements";

export type WeaponType = "sword" | "daggers" | "greatsword" | "spear" | "bow" | "pistols" | "staff";
export const WEAPON_TYPES: WeaponType[] = ["sword", "daggers", "greatsword", "spear", "bow", "pistols", "staff"];

export interface Hit { mult: number; time: number; arc: number; range: number; step?: number; stagger: number; pose: "slashR" | "slashL" | "over" | "thrust" | "spin" | "shoot" | "cast"; shots?: number }
export interface WeaponDef {
  name: string; icon: string; dmg: number; attr: "strength" | "intelligence" | "precision" | "agility"; ranged?: boolean;
  light: Hit[]; heavy: Hit; charged: Hit; skillName: string; skillDesc: string; skillCd: number; style: string;
  upgrades: { level: number; text: string }[];
}
const h = (mult: number, time: number, arc: number, range: number, pose: Hit["pose"], stagger = 10, extra: Partial<Hit> = {}): Hit => ({ mult, time, arc, range, pose, stagger, ...extra });
const up = (a: string, c: string, d: string) => [{ level: 3, text: a }, { level: 6, text: c }, { level: 10, text: d }];

export const WEAPONS: Record<WeaponType, WeaponDef> = {
  sword: { name: "Sword", icon: "⚔️", dmg: 22, attr: "strength", style: "Balanced combat.", light: [h(1, 0.36, 1.9, 3.4, "slashR"), h(1.05, 0.34, 1.9, 3.4, "slashL"), h(1.2, 0.4, 1.4, 3.8, "thrust", 16), h(1.6, 0.52, 3.2, 3.8, "spin", 30)], heavy: h(2.1, 0.7, 2.2, 3.8, "over", 45, { step: 2 }), charged: h(3.6, 0.8, 6.3, 5, "spin", 80), skillName: "Crescent Arc", skillDesc: "Launch a cutting wave.", skillCd: 6, upgrades: up("+10% attack speed", "Third hit sends a blade wave", "Charged attack strikes twice") },
  daggers: { name: "Dual Daggers", icon: "🗡️", dmg: 13, attr: "agility", style: "Fast combos and critical hits.", light: [h(0.9, 0.2, 1.7, 2.7, "slashR", 5), h(0.9, 0.18, 1.7, 2.7, "slashL", 5), h(1, 0.2, 1.7, 2.7, "slashR", 6), h(1, 0.2, 1.7, 2.7, "slashL", 6), h(1.8, 0.36, 3.4, 3, "spin", 20)], heavy: h(2, 0.45, 1.2, 3.2, "thrust", 22, { step: 4 }), charged: h(4, 0.55, 2.2, 3.6, "spin", 35, { step: 6 }), skillName: "Shadow Flurry", skillDesc: "Blink to a foe and strike five times.", skillCd: 8, upgrades: up("+10% critical chance", "Combo finisher bleeds", "Skill strikes eight times") },
  greatsword: { name: "Greatsword", icon: "🔪", dmg: 40, attr: "strength", style: "Slow, powerful blows and stagger.", light: [h(1, 0.66, 2.6, 4.4, "slashR", 35), h(1.15, 0.62, 2.6, 4.4, "slashL", 40), h(1.8, 0.9, 1.6, 4.8, "over", 70)], heavy: h(2.4, 1.05, 3, 4.8, "over", 100, { step: 1.5 }), charged: h(4.4, 1.1, 6.3, 6.5, "over", 160), skillName: "Titan Cleave", skillDesc: "Leap and crush the ground.", skillCd: 10, upgrades: up("+25% stagger", "Cannot be interrupted while swinging", "Skill creates a second shockwave") },
  spear: { name: "Spear", icon: "🔱", dmg: 25, attr: "precision", style: "Range, precision and thrusts.", light: [h(1, 0.38, 0.7, 5.2, "thrust"), h(1, 0.34, 0.7, 5.2, "thrust"), h(1.3, 0.48, 2.4, 4.8, "slashR", 22), h(1.7, 0.55, 0.8, 6, "thrust", 30, { step: 3 })], heavy: h(2.2, 0.72, 0.6, 6.4, "thrust", 50, { step: 4 }), charged: h(3.8, 0.8, 0.8, 8, "thrust", 80, { step: 9 }), skillName: "Skewer Rush", skillDesc: "Charge forward, impaling everything.", skillCd: 7, upgrades: up("+0.6 reach", "Thrusts pierce armour", "Skill can be used twice") },
  bow: { name: "Bow", icon: "🏹", dmg: 24, attr: "precision", ranged: true, style: "Ranged precision.", light: [h(1, 0.48, 0, 55, "shoot", 8, { shots: 1 })], heavy: h(0.8, 0.7, 0.4, 45, "shoot", 14, { shots: 3 }), charged: h(4, 0.5, 0, 75, "shoot", 60, { shots: 1 }), skillName: "Arrow Rain", skillDesc: "Rain arrows on an area.", skillCd: 9, upgrades: up("+15% draw speed", "Charged shots pierce", "Skill fires twice as many") },
  pistols: { name: "Dual Pistols", icon: "🔫", dmg: 10, attr: "agility", ranged: true, style: "Fast ranged pressure.", light: [h(1, 0.16, 0, 32, "shoot", 3, { shots: 1 }), h(1, 0.16, 0, 32, "shoot", 3, { shots: 1 }), h(1, 0.16, 0, 32, "shoot", 3, { shots: 1 }), h(1.2, 0.3, 0.25, 32, "shoot", 8, { shots: 2 })], heavy: h(0.8, 0.5, 0.9, 20, "shoot", 10, { shots: 6 }), charged: h(1.2, 0.6, 6.28, 24, "spin", 20, { shots: 18 }), skillName: "Bullet Dance", skillDesc: "Evade while firing in all directions.", skillCd: 9, upgrades: up("+10% fire rate", "Shots ricochet to a second foe", "Skill leaves elemental rounds") },
  staff: { name: "Magic Staff", icon: "🪄", dmg: 18, attr: "intelligence", ranged: true, style: "Spell amplification (+25% spell power).", light: [h(1, 0.4, 0, 40, "cast", 8, { shots: 1 }), h(1, 0.4, 0, 40, "cast", 8, { shots: 1 }), h(1.4, 0.55, 0.3, 40, "cast", 18, { shots: 3 })], heavy: h(2.2, 0.75, 6.3, 6, "spin", 40), charged: h(3.5, 0.8, 0, 45, "cast", 70, { shots: 1 }), skillName: "Arcane Conduit", skillDesc: "Restore mana and empower your next spells.", skillCd: 16, upgrades: up("-10% spell cooldowns", "Bolts apply your spell element", "Conduit lasts twice as long") },
};

export type Rarity = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary" | "Mythic";
export const RARITY_COLOR: Record<Rarity, string> = { Common: "#c8c8c8", Uncommon: "#6fe06f", Rare: "#59a8ff", Epic: "#c77dff", Legendary: "#ffb43a", Mythic: "#ff4f7b" };
export type Slot = "weapon" | "armor" | "helmet" | "gloves" | "boots" | "accessory" | "relic";
export type Category = "weapon" | "armor" | "consumable" | "material" | "quest" | "accessory" | "relic" | "treasure";

export interface StatBonus {
  hp?: number; mp?: number; stamina?: number; strength?: number; defense?: number; intelligence?: number; agility?: number; luck?: number; precision?: number;
  crit?: number; critDmg?: number; speed?: number; cdr?: number; res?: number; elementDmg?: Partial<Record<Element, number>>; lifesteal?: number;
}
export interface ItemDef {
  id: string; name: string; cat: Category; rarity: Rarity; price: number; desc: string; icon: string;
  slot?: Slot; weapon?: WeaponType; dmg?: number; stats?: StatBonus;
  use?: { hp?: number; mp?: number; stamina?: number; buff?: "power" | "guard" | "swift" | "warm"; duration?: number };
}

export const ITEMS: Record<string, ItemDef> = {};
function I(id: string, name: string, cat: Category, rarity: Rarity, price: number, icon: string, desc: string, extra: Partial<ItemDef> = {}) {
  ITEMS[id] = { id, name, cat, rarity, price, icon, desc, ...extra };
}
// Materials
const MATS: [string, string, Rarity, number, string][] = [
  ["wood", "Heartwood", "Common", 4, "🪵"], ["herb", "Sunleaf Herb", "Common", 5, "🌿"], ["moonbloom", "Moonbloom", "Uncommon", 18, "🌸"], ["iron", "Iron Ore", "Common", 8, "⛏️"],
  ["emberstone", "Emberstone", "Uncommon", 24, "🔶"], ["frostcrystal", "Frost Crystal", "Uncommon", 24, "🔷"], ["voidessence", "Void Essence", "Rare", 45, "🟣"], ["skyshard", "Sky Shard", "Rare", 45, "💠"],
  ["fang", "Beast Fang", "Common", 7, "🦷"], ["hide", "Tough Hide", "Common", 8, "🟫"], ["silk", "Spider Silk", "Uncommon", 14, "🕸️"], ["scale", "Drake Scale", "Rare", 40, "🐉"],
  ["meat", "Raw Meat", "Common", 4, "🥩"], ["fish", "Silverfin", "Common", 9, "🐟"], ["rarefish", "Abyss Koi", "Rare", 60, "🐠"], ["pearl", "Deep Pearl", "Rare", 80, "⚪"],
  ["mythril", "Mythril", "Epic", 140, "🔩"],
];
for (const [id, n, r, p, ic] of MATS) I(id, n, "material", r, p, ic, `${r} crafting material.`);
const BOSSMATS: [string, string, string][] = [["titanheart", "Titan Heartwood", "🌳"], ["leviathanscale", "Leviathan Scale", "🐍"], ["dragoncore", "Dragon Core", "🔴"], ["voidheart", "Void Heart", "🖤"], ["seraphfeather", "Seraph Feather", "🪶"], ["glacialheart", "Glacial Heart", "💙"], ["eclipseshard", "Eclipse Shard", "🌘"], ["ancientsigil", "Ancient Sigil", "🔯"]];
for (const [id, n, ic] of BOSSMATS) I(id, n, "material", "Mythic", 500, ic, "A trophy from a legendary foe. Used in evolutions, fusions and forging.");
// Consumables
I("potion", "Healing Draught", "consumable", "Common", 30, "🧪", "Restores 35% HP.", { use: { hp: 0.35 } });
I("grandpotion", "Grand Draught", "consumable", "Rare", 110, "⚗️", "Restores 75% HP.", { use: { hp: 0.75 } });
I("ether", "Ether Vial", "consumable", "Common", 36, "🔵", "Restores 50% mana.", { use: { mp: 0.5 } });
I("tonic", "Stamina Tonic", "consumable", "Common", 20, "🟢", "Restores all stamina.", { use: { stamina: 1 } });
I("stew", "Hunter's Stew", "consumable", "Uncommon", 45, "🍲", "Cooked meal: +20% damage for 3 minutes.", { use: { hp: 0.25, buff: "power", duration: 180 } });
I("grilledfish", "Grilled Silverfin", "consumable", "Uncommon", 35, "🍢", "+25% damage reduction for 3 minutes.", { use: { hp: 0.2, buff: "guard", duration: 180 } });
I("swiftbread", "Zephyr Bread", "consumable", "Uncommon", 35, "🥖", "+20% movement speed for 3 minutes.", { use: { stamina: 1, buff: "swift", duration: 180 } });
I("spicedsoup", "Ember Soup", "consumable", "Uncommon", 40, "🥣", "Warmth: immune to blizzard chill for 5 minutes.", { use: { hp: 0.2, buff: "warm", duration: 300 } });
// Weapons: three tiers per type
const WNAMES: Record<WeaponType, [string, string, string]> = {
  sword: ["Traveller's Blade", "Verdant Edge", "Sealbearer"], daggers: ["Hunter's Knives", "Moonfang Pair", "Whisper & Ruin"],
  greatsword: ["Iron Cleaver", "Magma Breaker", "Mountain's Oath"], spear: ["Ash Spear", "Tideglass Pike", "Stormpiercer"],
  bow: ["Short Bow", "Galewood Bow", "Dawnstring"], pistols: ["Flintlock Pair", "Coralfire Pistols", "Twin Comets"], staff: ["Oak Staff", "Frostwood Staff", "Staff of Eight"],
};
for (const t of WEAPON_TYPES) {
  const tiers: [Rarity, number, number][] = [["Common", 1, 90], ["Rare", 1.4, 650], ["Legendary", 1.95, 3200]];
  tiers.forEach(([r, m, price], i) => I(`${t}_${i + 1}`, WNAMES[t][i], "weapon", r, price, "⚔️", `${r} ${t}.`, { slot: "weapon", weapon: t, dmg: m }));
}
I("elderbow", "Titanroot Greatbow", "weapon", "Mythic", 5000, "🏹", "Boss forged from Elderwood.", { slot: "weapon", weapon: "bow", dmg: 2.3, stats: { elementDmg: { earth: 0.2 } } });
I("leviathanspear", "Leviathan Fang", "weapon", "Mythic", 5000, "🔱", "The tide answers this spear.", { slot: "weapon", weapon: "spear", dmg: 2.35, stats: { elementDmg: { water: 0.2 } } });
I("sovereignblade", "Sovereign's Ruin", "weapon", "Mythic", 6000, "🔥", "A greatsword with a molten core.", { slot: "weapon", weapon: "greatsword", dmg: 2.45, stats: { elementDmg: { fire: 0.25 } } });
I("executioner", "Executioner's Twins", "weapon", "Mythic", 6000, "🌑", "Daggers that drink light.", { slot: "weapon", weapon: "daggers", dmg: 2.45, stats: { critDmg: 0.35, elementDmg: { shadow: 0.2 } } });
I("seraphsword", "Arbiter's Verdict", "weapon", "Mythic", 7000, "⚜️", "Judgment made steel.", { slot: "weapon", weapon: "sword", dmg: 2.5, stats: { elementDmg: { light: 0.25 } } });
I("monarchstaff", "Monarch's Winter", "weapon", "Mythic", 7000, "❄️", "The crown-staff of frost.", { slot: "weapon", weapon: "staff", dmg: 2.55, stats: { elementDmg: { ice: 0.25 }, cdr: 0.1 } });
I("eclipsepistols", "Eclipse Heralds", "weapon", "Mythic", 9000, "🌘", "They fire fragments of night.", { slot: "weapon", weapon: "pistols", dmg: 2.8, stats: { crit: 0.1, lifesteal: 0.05 } });
// Armour
const SETS: [string, Rarity, number, number, string][] = [["leather", "Common", 1, 80, "Leather"], ["warden", "Rare", 2.4, 480, "Warden"], ["ancient", "Epic", 4, 1700, "Ancient"], ["sovereign", "Legendary", 6, 4200, "Sealwright"]];
for (const [k, r, m, p, n] of SETS) {
  I(`${k}_armor`, `${n} Cuirass`, "armor", r, p, "🥋", "Body armour.", { slot: "armor", stats: { defense: Math.round(8 * m), hp: Math.round(25 * m) } });
  I(`${k}_helmet`, `${n} Helm`, "armor", r, Math.round(p * 0.6), "⛑️", "Head protection.", { slot: "helmet", stats: { defense: Math.round(4 * m), mp: Math.round(10 * m) } });
  I(`${k}_gloves`, `${n} Gauntlets`, "armor", r, Math.round(p * 0.5), "🧤", "Improves grip.", { slot: "gloves", stats: { defense: Math.round(3 * m), strength: Math.round(2 * m), precision: Math.round(m) } });
  I(`${k}_boots`, `${n} Greaves`, "armor", r, Math.round(p * 0.5), "🥾", "Surefooted.", { slot: "boots", stats: { defense: Math.round(3 * m), agility: Math.round(2 * m), stamina: Math.round(6 * m) } });
}
I("ringember", "Ring of Cinders", "accessory", "Rare", 600, "💍", "+15% fire damage.", { slot: "accessory", stats: { elementDmg: { fire: 0.15 } } });
I("ringtide", "Tide Loop", "accessory", "Rare", 600, "💍", "+15% water damage, +30 MP.", { slot: "accessory", stats: { mp: 30, elementDmg: { water: 0.15 } } });
I("ringfrost", "Frostband", "accessory", "Rare", 600, "💍", "+15% ice damage.", { slot: "accessory", stats: { elementDmg: { ice: 0.15 } } });
I("ringstorm", "Storm Coil", "accessory", "Rare", 600, "💍", "+15% lightning damage.", { slot: "accessory", stats: { elementDmg: { lightning: 0.15 } } });
I("charmluck", "Hunter's Charm", "accessory", "Uncommon", 300, "🧿", "+6 luck.", { slot: "accessory", stats: { luck: 6 } });
I("charmvital", "Lifeseed Pendant", "accessory", "Epic", 1400, "📿", "+90 HP.", { slot: "accessory", stats: { hp: 90 } });
I("bandblade", "Duelist's Band", "accessory", "Epic", 1400, "🎗️", "+8% crit, +25% crit damage.", { slot: "accessory", stats: { crit: 0.08, critDmg: 0.25 } });
I("relic_eight", "Relic of Eight", "relic", "Epic", 0, "🔮", "Your inheritance. +25 MP, -5% cooldowns.", { slot: "relic", stats: { mp: 25, cdr: 0.05 } });
I("relic_titan", "Rootheart Idol", "relic", "Legendary", 2000, "🗿", "+12 defence, +60 HP.", { slot: "relic", stats: { defense: 12, hp: 60 } });
I("relic_void", "Umbral Mask", "relic", "Legendary", 2000, "🎭", "+25% shadow damage, +5% crit.", { slot: "relic", stats: { crit: 0.05, elementDmg: { shadow: 0.25 } } });
I("relic_dawn", "Dawn Lantern", "relic", "Legendary", 2000, "🏮", "+25% light damage, +8% resistance.", { slot: "relic", stats: { res: 0.08, elementDmg: { light: 0.25 } } });
I("relic_gale", "Gale Compass", "relic", "Legendary", 2000, "🧭", "+10% speed, +20% wind damage.", { slot: "relic", stats: { speed: 0.1, elementDmg: { wind: 0.2 } } });
// Treasures & quest
I("oldcoin", "Seal-era Coin", "treasure", "Uncommon", 120, "🪙", "Collectors pay well.");
I("goldidol", "Golden Idol", "treasure", "Epic", 700, "🏆", "An ancient civilisation's idol.");
I("logbook", "Drowned Logbook", "quest", "Rare", 0, "📕", "The fishermen's last entries.");

export interface Recipe { id: string; out: string; qty: number; needs: Record<string, number>; gold: number; station: "craft" | "cook" | "forge"; req?: string }
const R = (out: string, station: Recipe["station"], needs: Record<string, number>, gold = 0, qty = 1, req?: string) => ({ id: out, out, qty, needs, gold, station, req });
export const RECIPES: Recipe[] = [
  R("potion", "craft", { herb: 2 }, 0), R("grandpotion", "craft", { moonbloom: 2, herb: 3 }, 20), R("ether", "craft", { moonbloom: 1, herb: 1 }), R("tonic", "craft", { herb: 1, fang: 1 }),
  R("stew", "cook", { meat: 2, herb: 1 }), R("grilledfish", "cook", { fish: 2 }), R("swiftbread", "cook", { herb: 3 }, 5), R("spicedsoup", "cook", { meat: 1, emberstone: 1 }),
  R("sword_2", "forge", { iron: 8, wood: 4, fang: 6 }, 150), R("daggers_2", "forge", { iron: 6, silk: 4, moonbloom: 3 }, 150), R("greatsword_2", "forge", { iron: 14, emberstone: 4 }, 200), R("spear_2", "forge", { wood: 8, iron: 5, pearl: 1 }, 150), R("bow_2", "forge", { wood: 12, silk: 4 }, 150), R("pistols_2", "forge", { iron: 10, emberstone: 3 }, 180), R("staff_2", "forge", { wood: 8, frostcrystal: 4 }, 150),
  R("warden_armor", "forge", { hide: 10, iron: 8 }, 120), R("warden_helmet", "forge", { hide: 5, iron: 4 }, 60), R("warden_gloves", "forge", { hide: 4, silk: 3 }, 60), R("warden_boots", "forge", { hide: 4, iron: 3 }, 60),
  R("ancient_armor", "forge", { mythril: 4, scale: 6 }, 600), R("charmvital", "forge", { moonbloom: 6, pearl: 2 }, 300),
  R("elderbow", "forge", { titanheart: 1, mythril: 3, wood: 20 }, 800, 1, "titanheart"), R("leviathanspear", "forge", { leviathanscale: 1, mythril: 3, pearl: 3 }, 800, 1, "leviathanscale"),
  R("sovereignblade", "forge", { dragoncore: 1, mythril: 5, emberstone: 10 }, 1000, 1, "dragoncore"), R("executioner", "forge", { voidheart: 1, mythril: 4, voidessence: 8 }, 1000, 1, "voidheart"),
  R("seraphsword", "forge", { seraphfeather: 1, mythril: 5, skyshard: 8 }, 1200, 1, "seraphfeather"), R("monarchstaff", "forge", { glacialheart: 1, mythril: 5, frostcrystal: 12 }, 1200, 1, "glacialheart"), R("eclipsepistols", "forge", { eclipseshard: 1, mythril: 8 }, 2000, 1, "eclipseshard"),
];

export const ENCHANT_COST: Record<Element, Record<string, number>> = {
  fire: { emberstone: 3 }, water: { pearl: 1 }, earth: { iron: 8 }, ice: { frostcrystal: 3 },
  lightning: { skyshard: 2 }, wind: { silk: 4 }, shadow: { voidessence: 2 }, light: { moonbloom: 4 },
};

export const SHOP_STOCK: Record<string, string[]> = {
  general: ["potion", "ether", "tonic", "stew", "grandpotion", "herb", "wood", "iron"],
  smith: ["sword_1", "daggers_1", "greatsword_1", "spear_1", "bow_1", "pistols_1", "staff_1", "leather_armor", "leather_helmet", "leather_gloves", "leather_boots", "warden_armor", "iron", "mythril"],
  exotic: ["ringember", "ringtide", "ringfrost", "ringstorm", "charmluck", "bandblade", "ancient_armor", "ancient_helmet", "ancient_gloves", "ancient_boots", "grandpotion"],
};
