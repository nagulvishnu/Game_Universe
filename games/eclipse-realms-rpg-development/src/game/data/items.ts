import type { ElementId, WeaponId } from "./combat";

export type Rarity = 0 | 1 | 2 | 3 | 4 | 5;
export const RARITY = [
  { name: "Common", css: "#b8c0cc", color: 0xb8c0cc, mult: 1 },
  { name: "Uncommon", css: "#6ee787", color: 0x6ee787, mult: 1.18 },
  { name: "Rare", css: "#58a6ff", color: 0x58a6ff, mult: 1.4 },
  { name: "Epic", css: "#c084fc", color: 0xc084fc, mult: 1.68 },
  { name: "Legendary", css: "#ffb340", color: 0xffb340, mult: 2.05 },
  { name: "Mythic", css: "#ff5d7a", color: 0xff5d7a, mult: 2.55 },
];

export interface ItemDef {
  id: string;
  name: string;
  type: "material" | "consumable" | "quest" | "fish";
  rarity: Rarity;
  value: number;
  desc: string;
}
const it = (id: string, name: string, type: ItemDef["type"], rarity: Rarity, value: number, desc: string): ItemDef => ({ id, name, type, rarity, value, desc });

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(
  [
    it("hp_potion", "Health Potion", "consumable", 0, 30, "Restores 45% health. [H]"),
    it("mp_potion", "Mana Potion", "consumable", 0, 30, "Restores 55% mana. [N]"),
    it("stew", "Hunter's Stew", "consumable", 1, 40, "Full heal and +15% attack for 3 minutes."),
    it("grill", "Seared Catch", "consumable", 1, 35, "+25% stamina recovery and defense for 3 minutes."),
    it("tonic", "Luminous Tonic", "consumable", 2, 90, "Fills the ultimate meter."),
    it("repair_kit", "Repair Kit", "consumable", 0, 40, "Restores durability of equipped gear."),
    it("wood", "Heartwood", "material", 0, 4, "Sturdy timber."),
    it("herb", "Moonherb", "material", 0, 5, "Used in potions and cooking."),
    it("ore", "Iron Ore", "material", 0, 8, "Mined from rocky veins."),
    it("crystal", "Aether Crystal", "material", 2, 30, "Condensed magic."),
    it("hide", "Beast Hide", "material", 0, 7, "Tanned into armor."),
    it("fang", "Sharp Fang", "material", 1, 12, "From predators."),
    it("silk", "Spider Silk", "material", 1, 12, "Strong and light."),
    it("meat", "Game Meat", "material", 0, 6, "Cook it."),
    it("ember", "Living Ember", "material", 1, 18, "Never cools."),
    it("pearl", "Tide Pearl", "material", 2, 35, "Found in coastal waters."),
    it("frost_shard", "Frost Shard", "material", 1, 18, "Cold to the bone."),
    it("void_essence", "Void Essence", "material", 2, 28, "It hums."),
    it("celestite", "Celestite", "material", 2, 34, "Sky metal."),
    it("fish_river", "River Trout", "fish", 0, 10, "A common catch."),
    it("fish_sea", "Silver Snapper", "fish", 1, 18, "A coastal delicacy."),
    it("fish_rare", "Starfin", "fish", 3, 90, "It glows faintly."),
    it("core_elderwood", "Heart of Elderwood", "quest", 4, 0, "Seal of Life. Forge material."),
    it("core_leviathan", "Leviathan Scale", "quest", 4, 0, "Seal of Tides. Forge material."),
    it("core_inferno", "Sovereign Crown-Shard", "quest", 4, 0, "Seal of Flame. Forge material."),
    it("core_void", "Executioner's Sigil", "quest", 4, 0, "Seal of Shadow. Forge material."),
    it("core_seraph", "Arbiter's Halo", "quest", 4, 0, "Seal of Heaven. Forge material."),
    it("core_monarch", "Monarch's Frozen Heart", "quest", 4, 0, "Seal of Winter. Forge material."),
    it("core_devourer", "Eclipse Core", "quest", 5, 0, "The seventh seal."),
    it("core_hunt", "Legend Trophy", "material", 4, 200, "Proof of a legendary hunt."),
  ].map((i) => [i.id, i]),
);

export type Slot = "weapon" | "armor" | "helmet" | "gloves" | "boots" | "accessory" | "relic";
export const ARMOR_SLOTS: Slot[] = ["helmet", "armor", "gloves", "boots", "accessory", "relic"];

export interface GearStats {
  attack?: number;
  defense?: number;
  maxHp?: number;
  maxMana?: number;
  crit?: number;
  luck?: number;
  magic?: number;
  speed?: number;
}

export interface Gear {
  uid: string;
  name: string;
  slot: Slot;
  weapon?: WeaponId;
  rarity: Rarity;
  plus: number;
  enchant?: ElementId;
  durability: number; // 0..100
  stats: GearStats;
}

export interface Recipe {
  id: string;
  name: string;
  station: "forge" | "cook" | "alchemy";
  cost: Record<string, number>;
  gold: number;
  item?: string;
  gear?: { slot: Slot; weapon?: WeaponId; rarity: Rarity };
  requiresBoss?: string;
}
const rc = (id: string, name: string, station: Recipe["station"], cost: Record<string, number>, gold: number, out: Partial<Recipe>): Recipe => ({ id, name, station, cost, gold, ...out });

export const RECIPES: Recipe[] = [
  rc("r_hp", "Health Potion", "alchemy", { herb: 2 }, 5, { item: "hp_potion" }),
  rc("r_mp", "Mana Potion", "alchemy", { herb: 1, crystal: 1 }, 5, { item: "mp_potion" }),
  rc("r_tonic", "Luminous Tonic", "alchemy", { herb: 3, crystal: 2 }, 20, { item: "tonic" }),
  rc("r_repair", "Repair Kit", "forge", { ore: 2, wood: 1 }, 5, { item: "repair_kit" }),
  rc("r_stew", "Hunter's Stew", "cook", { meat: 2, herb: 1 }, 0, { item: "stew" }),
  rc("r_grill", "Seared Catch", "cook", { fish_river: 1, herb: 1 }, 0, { item: "grill" }),
  rc("r_grill2", "Seared Sea Catch", "cook", { fish_sea: 1 }, 0, { item: "grill" }),
  rc("r_daggers", "Twin Fangs", "forge", { fang: 3, ore: 2 }, 60, { gear: { slot: "weapon", weapon: "daggers", rarity: 1 } }),
  rc("r_spear", "Thornpiercer", "forge", { wood: 6, ore: 3 }, 80, { gear: { slot: "weapon", weapon: "spear", rarity: 1 } }),
  rc("r_great", "Stonebreaker", "forge", { ore: 8, hide: 2 }, 120, { gear: { slot: "weapon", weapon: "greatsword", rarity: 1 } }),
  rc("r_pistols", "Aether Pistols", "forge", { ore: 6, crystal: 2 }, 160, { gear: { slot: "weapon", weapon: "pistols", rarity: 2 } }),
  rc("r_helm", "Hunter Hood", "forge", { hide: 3 }, 40, { gear: { slot: "helmet", rarity: 1 } }),
  rc("r_armor", "Warden Cuirass", "forge", { hide: 4, ore: 4 }, 90, { gear: { slot: "armor", rarity: 2 } }),
  rc("r_gloves", "Silkweave Gloves", "forge", { silk: 3 }, 50, { gear: { slot: "gloves", rarity: 2 } }),
  rc("r_boots", "Ashwalker Boots", "forge", { hide: 2, ember: 2 }, 80, { gear: { slot: "boots", rarity: 2 } }),
  rc("r_charm", "Pearl Charm", "forge", { pearl: 3 }, 100, { gear: { slot: "accessory", rarity: 3 } }),
  rc("r_elder", "Elderwood Greatbow (Legendary)", "forge", { core_elderwood: 1, wood: 8, crystal: 3 }, 300, { gear: { slot: "weapon", weapon: "bow", rarity: 4 }, requiresBoss: "elderwood" }),
  rc("r_levi", "Tidecaller Spear (Legendary)", "forge", { core_leviathan: 1, pearl: 4 }, 400, { gear: { slot: "weapon", weapon: "spear", rarity: 4 }, requiresBoss: "leviathan" }),
  rc("r_inf", "Sunforged Greatsword (Legendary)", "forge", { core_inferno: 1, ember: 6 }, 500, { gear: { slot: "weapon", weapon: "greatsword", rarity: 4 }, requiresBoss: "inferno" }),
  rc("r_void", "Nightfall Daggers (Legendary)", "forge", { core_void: 1, void_essence: 5 }, 600, { gear: { slot: "weapon", weapon: "daggers", rarity: 4 }, requiresBoss: "executioner" }),
  rc("r_ser", "Halo Staff (Legendary)", "forge", { core_seraph: 1, celestite: 5 }, 700, { gear: { slot: "weapon", weapon: "staff", rarity: 4 }, requiresBoss: "seraph" }),
  rc("r_mon", "Monarch Plate (Legendary)", "forge", { core_monarch: 1, frost_shard: 6 }, 800, { gear: { slot: "armor", rarity: 4 }, requiresBoss: "monarch" }),
  rc("r_myth", "Eclipsebreaker (Mythic)", "forge", { core_devourer: 1, crystal: 8, core_hunt: 1 }, 1500, { gear: { slot: "weapon", weapon: "sword", rarity: 5 }, requiresBoss: "devourer" }),
];

export const SHOP: { id: string; price: number; gear?: { slot: Slot; weapon?: WeaponId; rarity: Rarity; name: string } }[] = [
  { id: "hp_potion", price: 30 },
  { id: "mp_potion", price: 30 },
  { id: "repair_kit", price: 40 },
  { id: "herb", price: 12 },
  { id: "ore", price: 20 },
  { id: "wood", price: 10 },
  { id: "g_spear", price: 260, gear: { slot: "weapon", weapon: "spear", rarity: 1, name: "Militia Spear" } },
  { id: "g_great", price: 320, gear: { slot: "weapon", weapon: "greatsword", rarity: 1, name: "Iron Greatsword" } },
  { id: "g_pistols", price: 380, gear: { slot: "weapon", weapon: "pistols", rarity: 1, name: "Traveler's Pistols" } },
  { id: "g_daggers", price: 220, gear: { slot: "weapon", weapon: "daggers", rarity: 1, name: "Courier Daggers" } },
  { id: "g_relic", price: 900, gear: { slot: "relic", rarity: 3, name: "Seeker's Relic" } },
];
