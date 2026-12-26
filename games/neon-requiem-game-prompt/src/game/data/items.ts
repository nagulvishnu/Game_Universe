import type { CurrencyKey, WeaponId } from "../types";

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export const RARITY_COLOR: Record<Rarity, string> = {
  common: "#b7c0d1",
  uncommon: "#5cf2a2",
  rare: "#4fc3ff",
  epic: "#c77dff",
  legendary: "#ffb347",
};

export type ItemKind = "consumable" | "material" | "component" | "crystal" | "armor" | "implant" | "mod" | "quest" | "cosmetic";

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  desc: string;
  value: number;
  /** armor & implant stat bonuses */
  bonus?: Partial<Record<"health" | "defense" | "attack" | "energy" | "stamina" | "speed" | "power" | "critChance" | "critDamage" | "recovery", number>>;
  cosmetic?: { slot: "hair" | "outfit" | "accessory" | "weaponSkin"; index: number };
}

const list: ItemDef[] = [
  { id: "medgel", name: "Med-Gel", kind: "consumable", rarity: "common", desc: "Nanite paste. Restores 45% of maximum health.", value: 60 },
  { id: "cell", name: "Ether Cell", kind: "consumable", rarity: "common", desc: "Bottled lattice charge. Restores 60% energy and all stamina.", value: 70 },
  { id: "stim", name: "Overclock Stim", kind: "consumable", rarity: "rare", desc: "+30% damage for 20 seconds. Tastes like a battery.", value: 220 },

  { id: "scrap", name: "Alloy Scrap", kind: "material", rarity: "common", desc: "Recovered plating from the machine legions.", value: 8 },
  { id: "circuit", name: "Neural Circuit", kind: "component", rarity: "uncommon", desc: "A fragment of machine thought. Still warm.", value: 24 },
  { id: "servo", name: "Titan Servo", kind: "component", rarity: "rare", desc: "Heavy actuator torn from an enforcer frame.", value: 90 },
  { id: "crystal", name: "Energy Crystal", kind: "crystal", rarity: "uncommon", desc: "Ether condensed by the Silence into solid light.", value: 45 },
  { id: "core", name: "Sovereign Core", kind: "crystal", rarity: "legendary", desc: "Heart of a sovereign machine. Required for final upgrades.", value: 600 },

  { id: "jacket", name: "Drifter Jacket", kind: "armor", rarity: "common", desc: "What you woke up in. It remembers you better than you do.", value: 0, bonus: { defense: 3 } },
  { id: "aegis", name: "Aegis Weave", kind: "armor", rarity: "rare", desc: "Resistance combat weave. Disperses kinetic force.", value: 900, bonus: { defense: 10, health: 60 } },
  { id: "wraith", name: "Wraith Shell", kind: "armor", rarity: "epic", desc: "Syndicate infiltration plating. Light as a rumour.", value: 1800, bonus: { defense: 8, speed: 8, critChance: 8, stamina: 30 } },
  { id: "sovereign", name: "Sovereign Frame", kind: "armor", rarity: "legendary", desc: "Forged around a Sovereign Core. The city's last masterwork.", value: 4000, bonus: { defense: 20, health: 150, power: 12, energy: 40 } },

  { id: "imp_reflex", name: "Reflex Implant", kind: "implant", rarity: "rare", desc: "Faster nerves. +6% movement and +6% critical chance.", value: 700, bonus: { speed: 6, critChance: 6 } },
  { id: "imp_heart", name: "Twin-Heart Pump", kind: "implant", rarity: "rare", desc: "A second heart for the long night. +90 health, +3 recovery.", value: 700, bonus: { health: 90, recovery: 3 } },
  { id: "imp_core", name: "Lattice Antenna", kind: "implant", rarity: "epic", desc: "Tunes the Requiem Core. +50 energy, +15% ability power.", value: 1400, bonus: { energy: 50, power: 15 } },
  { id: "imp_edge", name: "Killframe Uplink", kind: "implant", rarity: "epic", desc: "Predictive targeting. +14 attack, +25% critical damage.", value: 1500, bonus: { attack: 14, critDamage: 25 } },

  { id: "mod_volt", name: "Volt Coil", kind: "mod", rarity: "rare", desc: "Weapon mod: hits arc electricity to a nearby enemy.", value: 600 },
  { id: "mod_leech", name: "Leech Filament", kind: "mod", rarity: "epic", desc: "Weapon mod: recover 3% of damage dealt as health.", value: 1100 },
  { id: "mod_breaker", name: "Breaker Edge", kind: "mod", rarity: "rare", desc: "Weapon mod: +50% stagger damage.", value: 650 },

  { id: "sk_crimson", name: "Crimson Lacquer", kind: "cosmetic", rarity: "rare", desc: "Weapon appearance: blood-red frame.", value: 500, cosmetic: { slot: "weaponSkin", index: 1 } },
  { id: "sk_ivory", name: "Ivory Relic", kind: "cosmetic", rarity: "epic", desc: "Weapon appearance: white and gold.", value: 900, cosmetic: { slot: "weaponSkin", index: 2 } },
  { id: "out_ronin", name: "Ronin Coat", kind: "cosmetic", rarity: "epic", desc: "Outfit: long high-collar coat.", value: 800, cosmetic: { slot: "outfit", index: 2 } },
  { id: "out_void", name: "Voidrunner Suit", kind: "cosmetic", rarity: "legendary", desc: "Outfit: sleek suit veined with light.", value: 1600, cosmetic: { slot: "outfit", index: 3 } },
  { id: "acc_halo", name: "Broken Halo", kind: "cosmetic", rarity: "legendary", desc: "Accessory: a fractured ring of light.", value: 2000, cosmetic: { slot: "accessory", index: 3 } },

  { id: "datacore", name: "Syndicate Data Core", kind: "quest", rarity: "epic", desc: "Records from the night of the Silence. Two factions want it.", value: 0 },
  { id: "juno_crate", name: "Juno's Lost Crate", kind: "quest", rarity: "uncommon", desc: "Smells like real coffee.", value: 0 },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(list.map((i) => [i.id, i]));

export interface WeaponInfo {
  id: WeaponId;
  name: string;
  rarity: Rarity;
  desc: string;
  damage: number;
  speedLabel: string;
  skillName: string;
  skillDesc: string;
  skillCost: number;
  price: number;
}

export const WEAPONS: Record<WeaponId, WeaponInfo> = {
  katana: { id: "katana", name: "Energy Katana", rarity: "rare", desc: "Fast, long chains, great mobility. Your oldest memory.", damage: 16, speedLabel: "Fast", skillName: "Crescent Wave", skillDesc: "Hurl a piercing arc of light.", skillCost: 22, price: 0 },
  dual: { id: "dual", name: "Dual Plasma Blades", rarity: "rare", desc: "Relentless multi-hit flurries and aerial dominance.", damage: 9, speedLabel: "Blinding", skillName: "Cyclone Rush", skillDesc: "Spin forward, shredding everything nearby.", skillCost: 25, price: 750 },
  heavy: { id: "heavy", name: "Heavy Cybernetic Blade", rarity: "epic", desc: "Slow, armor-breaking blows with huge stagger.", damage: 34, speedLabel: "Slow", skillName: "Meteor Break", skillDesc: "Leap and crater the ground.", skillCost: 30, price: 1200 },
  pistols: { id: "pistols", name: "Plasma Pistols", rarity: "uncommon", desc: "Rapid precision fire. Hold right click to aim.", damage: 7, speedLabel: "Rapid", skillName: "Bullet Halo", skillDesc: "Fire at every enemy around you.", skillCost: 25, price: 600 },
  rifle: { id: "rifle", name: "Energy Rifle", rarity: "epic", desc: "Long-range lance. Hold fire to charge a piercing shot.", damage: 28, speedLabel: "Measured", skillName: "Rail Judgement", skillDesc: "A beam that pierces the whole battlefield.", skillCost: 35, price: 1400 },
  scythe: { id: "scythe", name: "Quantum Scythe", rarity: "legendary", desc: "A relic that cuts space itself. Vast sweeping reach.", damage: 27, speedLabel: "Sweeping", skillName: "Event Horizon", skillDesc: "Tear open a vortex that drags and slashes enemies.", skillCost: 40, price: 5200 },
};

export const WEAPON_ORDER: WeaponId[] = ["katana", "dual", "heavy", "pistols", "rifle", "scythe"];

export interface Cost {
  credits?: number;
  shards?: number;
  scrip?: number;
  items?: Record<string, number>;
}

export function weaponUpgradeCost(level: number): Cost {
  const table: Cost[] = [
    { credits: 150, items: { scrap: 6 } },
    { credits: 320, items: { scrap: 10, circuit: 3 } },
    { credits: 600, items: { circuit: 6, crystal: 2 } },
    { credits: 1100, shards: 4, items: { servo: 3, crystal: 4 } },
    { credits: 2200, shards: 10, items: { core: 1, crystal: 6 } },
  ];
  return table[Math.min(level, table.length - 1)];
}
export const MAX_WEAPON_LEVEL = 5;
export const MAX_ARMOR_LEVEL = 3;

export function armorUpgradeCost(level: number): Cost {
  return [
    { credits: 200, items: { scrap: 8 } },
    { credits: 500, items: { circuit: 5, servo: 1 } },
    { credits: 1200, shards: 5, items: { servo: 3, crystal: 4 } },
  ][Math.min(level, 2)];
}

export interface Recipe {
  id: string;
  out: string;
  qty: number;
  cost: Cost;
}

export const RECIPES: Recipe[] = [
  { id: "r_med", out: "medgel", qty: 1, cost: { items: { scrap: 3, crystal: 0 }, credits: 15 } },
  { id: "r_cell", out: "cell", qty: 1, cost: { items: { circuit: 1, scrap: 1 }, credits: 15 } },
  { id: "r_stim", out: "stim", qty: 1, cost: { items: { crystal: 1, circuit: 2 }, credits: 50 } },
  { id: "r_heart", out: "imp_heart", qty: 1, cost: { items: { servo: 2, circuit: 4 }, credits: 200 } },
  { id: "r_reflex", out: "imp_reflex", qty: 1, cost: { items: { circuit: 8, crystal: 2 }, credits: 200 } },
  { id: "r_volt", out: "mod_volt", qty: 1, cost: { items: { circuit: 6, crystal: 3 }, credits: 150 } },
  { id: "r_breaker", out: "mod_breaker", qty: 1, cost: { items: { servo: 2, scrap: 12 }, credits: 150 } },
  { id: "r_sovereign", out: "sovereign", qty: 1, cost: { items: { core: 2, servo: 4, crystal: 8 }, shards: 12 } },
];

export interface ShopEntry {
  item?: string;
  weapon?: WeaponId;
  price: number;
  currency: CurrencyKey;
}

export const SHOPS: Record<string, { name: string; stock: ShopEntry[] }> = {
  juno: {
    name: "Juno's Night Stall",
    stock: [
      { item: "medgel", price: 60, currency: "credits" },
      { item: "cell", price: 70, currency: "credits" },
      { item: "scrap", price: 16, currency: "credits" },
      { item: "circuit", price: 48, currency: "credits" },
      { weapon: "pistols", price: 600, currency: "credits" },
      { weapon: "dual", price: 750, currency: "credits" },
      { item: "aegis", price: 900, currency: "credits" },
      { item: "sk_crimson", price: 500, currency: "credits" },
      { item: "out_ronin", price: 800, currency: "credits" },
    ],
  },
  silas: {
    name: "Silas — Black Market",
    stock: [
      { item: "stim", price: 220, currency: "credits" },
      { item: "crystal", price: 95, currency: "credits" },
      { item: "servo", price: 210, currency: "credits" },
      { weapon: "heavy", price: 1200, currency: "credits" },
      { weapon: "rifle", price: 1400, currency: "credits" },
      { weapon: "scythe", price: 40, currency: "scrip" },
      { item: "wraith", price: 1800, currency: "credits" },
      { item: "imp_core", price: 14, currency: "shards" },
      { item: "imp_edge", price: 16, currency: "shards" },
      { item: "mod_leech", price: 12, currency: "shards" },
      { item: "sk_ivory", price: 10, currency: "scrip" },
      { item: "out_void", price: 18, currency: "scrip" },
      { item: "acc_halo", price: 25, currency: "scrip" },
    ],
  },
};

export const CURRENCY_LABEL: Record<CurrencyKey, string> = {
  credits: "Credits",
  shards: "Ether Shards",
  scrip: "Arena Scrip",
};
