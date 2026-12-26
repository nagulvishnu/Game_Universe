import { BASE_ELEMENTS } from "./elements";
import { BALANCE, masteryXpForLevel } from "./balance";
import { ATTR_IDS, ATTR_INFO, AttrId, CombatStats } from "../types";

export interface Mods {
  dmg: number; dmgTaken: number; fusionCost: number; fusionCd: number; manaRegen: number; leech: number;
  reaction: number; ultGain: number; killMana: number; lowHp: number; moveMult: number; hpMult: number; cdMult: number;
}
export const defaultMods = (): Mods => ({
  dmg: 1, dmgTaken: 1, fusionCost: 1, fusionCd: 1, manaRegen: 1, leech: 0, reaction: 1, ultGain: 1, killMana: 0, lowHp: 0, moveMult: 1, hpMult: 1, cdMult: 1,
});

export interface Passive { id: string; name: string; desc: string; cost: number; level: number; apply: (m: Mods) => void }
export const PASSIVES: Passive[] = [
  { id: "glass_cannon", name: "Glass Cannon", desc: "+25% damage, -20% max HP.", cost: 2, level: 3, apply: (m) => { m.dmg *= 1.25; m.hpMult *= 0.8; } },
  { id: "arcane_surge", name: "Arcane Surge", desc: "Fusion spells cost 20% less mana.", cost: 2, level: 4, apply: (m) => { m.fusionCost *= 0.8; } },
  { id: "battle_flow", name: "Battle Flow", desc: "Kills restore 12 mana.", cost: 2, level: 5, apply: (m) => { m.killMana += 12; } },
  { id: "swift_caster", name: "Swift Caster", desc: "+10% movement speed, 10% faster cooldowns.", cost: 3, level: 6, apply: (m) => { m.moveMult *= 1.1; m.cdMult *= 0.9; } },
  { id: "resilient", name: "Resilient", desc: "-15% damage taken, -8% damage dealt.", cost: 2, level: 7, apply: (m) => { m.dmgTaken *= 0.85; m.dmg *= 0.92; } },
  { id: "vampiric", name: "Vampiric Flow", desc: "Heal for 4% of damage dealt.", cost: 3, level: 8, apply: (m) => { m.leech += 0.04; } },
  { id: "catalyst", name: "Catalyst", desc: "Elemental reactions deal +45% damage.", cost: 3, level: 10, apply: (m) => { m.reaction *= 1.45; } },
  { id: "fusionist", name: "Fusionist", desc: "Fusion cooldowns -25%.", cost: 3, level: 12, apply: (m) => { m.fusionCd *= 0.75; } },
  { id: "last_stand", name: "Last Stand", desc: "Below 30% HP: +30% damage.", cost: 3, level: 14, apply: (m) => { m.lowHp += 0.3; } },
  { id: "conduit", name: "Ultimate Conduit", desc: "+50% ultimate charge, -10% max HP.", cost: 3, level: 16, apply: (m) => { m.ultGain *= 1.5; m.hpMult *= 0.9; } },
  { id: "flowing_mana", name: "Flowing Mana", desc: "+40% mana regeneration.", cost: 2, level: 2, apply: (m) => { m.manaRegen *= 1.4; } },
];
export const MAX_PASSIVES = 3;

export interface SkillNode { id: string; element: string; kind: "power" | "efficiency" | "potency"; name: string; desc: string; max: number; req?: string }
export const SKILL_NODES: SkillNode[] = BASE_ELEMENTS.flatMap((e) => [
  { id: `${e.id}.power`, element: e.id, kind: "power" as const, name: `${e.name} Intensity`, desc: "+12% damage with spells containing this element per rank.", max: 5 },
  { id: `${e.id}.efficiency`, element: e.id, kind: "efficiency" as const, name: `${e.name} Efficiency`, desc: "-6% mana cost per rank.", max: 3, req: `${e.id}.power` },
  { id: `${e.id}.potency`, element: e.id, kind: "potency" as const, name: `${e.name} Potency`, desc: "+15% status duration per rank.", max: 3, req: `${e.id}.power` },
]);
export const SKILL_BY_ID = new Map(SKILL_NODES.map((n) => [n.id, n]));

export type Slot = "staff" | "robe" | "charm";
export interface Item {
  id: string; name: string; slot: Slot; rarity: "common" | "uncommon" | "rare" | "epic" | "legendary"; cost: number; desc: string;
  stats?: Partial<Record<AttrId, number>>; // flat attribute-equivalent points
  mods?: (m: Mods) => void;
}
export const ITEMS: Item[] = [
  { id: "apprentice_staff", name: "Apprentice Staff", slot: "staff", rarity: "common", cost: 0, desc: "A simple focus. No tradeoffs.", stats: { spellPower: 1 } },
  { id: "glass_staff", name: "Glass Staff", slot: "staff", rarity: "rare", cost: 400, desc: "+6 Spell Power, but -4 Health.", stats: { spellPower: 6, health: -4 } },
  { id: "oak_wand", name: "Oak Wand", slot: "staff", rarity: "uncommon", cost: 220, desc: "+25% mana regen, -5% damage.", mods: (m) => { m.manaRegen *= 1.25; m.dmg *= 0.95; } },
  { id: "conduit_rod", name: "Conduit Rod", slot: "staff", rarity: "epic", cost: 900, desc: "+5 Crit Chance, +30% ultimate charge.", stats: { critChance: 5 }, mods: (m) => { m.ultGain *= 1.3; } },
  { id: "archmage_scepter", name: "Archmage Scepter", slot: "staff", rarity: "legendary", cost: 2400, desc: "+8 Spell Power, +4 Mastery, -10% max HP.", stats: { spellPower: 8, mastery: 4 }, mods: (m) => { m.hpMult *= 0.9; } },
  { id: "traveler_robe", name: "Traveler's Robe", slot: "robe", rarity: "common", cost: 0, desc: "Light cloth.", stats: { health: 1 } },
  { id: "bulwark_robe", name: "Bulwark Robe", slot: "robe", rarity: "uncommon", cost: 260, desc: "+5 Defense, -10% movement speed.", stats: { defense: 5 }, mods: (m) => { m.moveMult *= 0.9; } },
  { id: "wind_cloak", name: "Windrunner Cloak", slot: "robe", rarity: "rare", cost: 500, desc: "+10% movement speed, -4 Defense.", stats: { defense: -4 }, mods: (m) => { m.moveMult *= 1.1; } },
  { id: "phoenix_robe", name: "Phoenix Vestments", slot: "robe", rarity: "epic", cost: 1000, desc: "+6 Health, +3 Defense, -5% damage.", stats: { health: 6, defense: 3 }, mods: (m) => { m.dmg *= 0.95; } },
  { id: "plain_charm", name: "Plain Charm", slot: "charm", rarity: "common", cost: 0, desc: "A small token.", stats: { mana: 1 } },
  { id: "focus_charm", name: "Focus Charm", slot: "charm", rarity: "uncommon", cost: 240, desc: "+8% cooldown speed, -4 Health.", stats: { health: -4 }, mods: (m) => { m.cdMult *= 0.92; } },
  { id: "fusion_charm", name: "Alchemist's Sigil", slot: "charm", rarity: "rare", cost: 600, desc: "Fusion spells cost 15% less, -3 Attack.", stats: { attack: -3 }, mods: (m) => { m.fusionCost *= 0.85; } },
  { id: "serpent_charm", name: "Serpent Fang", slot: "charm", rarity: "epic", cost: 1100, desc: "+3% life steal, +10% damage taken.", mods: (m) => { m.leech += 0.03; m.dmgTaken *= 1.1; } },
];
export const ITEM_BY_ID = new Map(ITEMS.map((i) => [i.id, i]));

export interface Cosmetic { id: string; kind: "hair" | "robe" | "aura"; name: string; value: string; cost: number }
export const COSMETICS: Cosmetic[] = [
  { id: "hair_azure", kind: "hair", name: "Azure", value: "#4aa8ff", cost: 0 },
  { id: "hair_crimson", kind: "hair", name: "Crimson", value: "#e23b4a", cost: 0 },
  { id: "hair_silver", kind: "hair", name: "Silver", value: "#dfe6f2", cost: 60 },
  { id: "hair_violet", kind: "hair", name: "Violet", value: "#a65bff", cost: 60 },
  { id: "hair_gold", kind: "hair", name: "Sunlit Gold", value: "#ffcf4a", cost: 120 },
  { id: "hair_mint", kind: "hair", name: "Mint", value: "#6bf0b8", cost: 120 },
  { id: "robe_indigo", kind: "robe", name: "Indigo", value: "#3a3f9a", cost: 0 },
  { id: "robe_ember", kind: "robe", name: "Ember", value: "#b8341f", cost: 0 },
  { id: "robe_forest", kind: "robe", name: "Forest", value: "#2f7a4a", cost: 80 },
  { id: "robe_snow", kind: "robe", name: "Snow", value: "#e8f0ff", cost: 100 },
  { id: "robe_void", kind: "robe", name: "Void", value: "#22123a", cost: 160 },
  { id: "aura_none", kind: "aura", name: "None", value: "", cost: 0 },
  { id: "aura_element", kind: "aura", name: "Elemental", value: "element", cost: 0 },
  { id: "aura_gold", kind: "aura", name: "Golden", value: "#ffd24a", cost: 200 },
  { id: "aura_rose", kind: "aura", name: "Rose", value: "#ff7ac8", cost: 200 },
  { id: "aura_cyan", kind: "aura", name: "Spectral", value: "#6bf0ff", cost: 200 },
];
export const COSMETIC_BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));

export interface Achievement { id: string; name: string; desc: string; stat: string; goal: number; gold: number; title?: string }
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_blood", name: "First Blood", desc: "Defeat 1 enemy.", stat: "kills", goal: 1, gold: 20 },
  { id: "slayer", name: "Slayer", desc: "Defeat 100 enemies.", stat: "kills", goal: 100, gold: 150, title: "Slayer" },
  { id: "legion", name: "Legion Breaker", desc: "Defeat 500 enemies.", stat: "kills", goal: 500, gold: 500, title: "Legionbreaker" },
  { id: "alchemist", name: "Apprentice Alchemist", desc: "Discover 1 fusion.", stat: "discoveries", goal: 1, gold: 40, title: "Alchemist" },
  { id: "fusionist", name: "Fusion Adept", desc: "Discover 10 fusions.", stat: "discoveries", goal: 10, gold: 200, title: "Fusion Adept" },
  { id: "master_alchemist", name: "Master of Fusion", desc: "Discover 30 fusions.", stat: "discoveries", goal: 30, gold: 800, title: "Grand Alchemist" },
  { id: "gen3", name: "Rare Find", desc: "Discover a generation 3 fusion.", stat: "maxGen", goal: 3, gold: 300, title: "Rift Walker" },
  { id: "gen4", name: "Legendary Discovery", desc: "Discover a generation 4 fusion.", stat: "maxGen", goal: 4, gold: 700, title: "Legend" },
  { id: "caster", name: "Spell Slinger", desc: "Cast 300 spells.", stat: "casts", goal: 300, gold: 100 },
  { id: "reactor", name: "Reaction Chain", desc: "Trigger 25 elemental reactions.", stat: "reactions", goal: 25, gold: 200, title: "Catalyst" },
  { id: "ultimate", name: "Ultimate Power", desc: "Cast 10 ultimates.", stat: "ultimates", goal: 10, gold: 150 },
  { id: "boss1", name: "Giant Slayer", desc: "Defeat a boss.", stat: "bosses", goal: 1, gold: 150, title: "Giant Slayer" },
  { id: "boss6", name: "Boss Rush Champion", desc: "Defeat 12 bosses.", stat: "bosses", goal: 12, gold: 600, title: "Champion" },
  { id: "wave10", name: "Survivor", desc: "Reach wave 10 in Survival.", stat: "maxWave", goal: 10, gold: 300, title: "Survivor" },
  { id: "dodger", name: "Untouchable", desc: "Dodge 50 times.", stat: "dodges", goal: 50, gold: 100 },
  { id: "duelist", name: "Duelist", desc: "Win 3 PvP matches.", stat: "pvpWins", goal: 3, gold: 250, title: "Duelist" },
  { id: "veteran", name: "Veteran", desc: "Play 20 matches.", stat: "matches", goal: 20, gold: 300 },
  { id: "level10", name: "Rising Mage", desc: "Reach level 10.", stat: "level", goal: 10, gold: 250, title: "Rising Mage" },
  { id: "level25", name: "Archmage", desc: "Reach level 25.", stat: "level", goal: 25, gold: 1000, title: "Archmage" },
];

export interface SaveLike {
  level: number; attrs: Record<string, number>; skills: Record<string, number>; passives: string[];
  equipment: { staff: string; robe: string; charm: string }; mastery: Record<string, number>;
}

export function masteryLevel(xp: number): number {
  let lvl = 0;
  let rem = xp;
  while (lvl < BALANCE.masteryMaxLevel && rem >= masteryXpForLevel(lvl)) { rem -= masteryXpForLevel(lvl); lvl++; }
  return lvl;
}
export function masteryProgress(xp: number): { level: number; cur: number; need: number } {
  let lvl = 0; let rem = xp;
  while (lvl < BALANCE.masteryMaxLevel && rem >= masteryXpForLevel(lvl)) { rem -= masteryXpForLevel(lvl); lvl++; }
  return { level: lvl, cur: rem, need: lvl >= BALANCE.masteryMaxLevel ? 0 : masteryXpForLevel(lvl) };
}

export interface ElemBonus { dmg: number; cost: number; status: number }
export interface Loadout {
  stats: CombatStats;
  mods: Mods;
  elem: Record<string, ElemBonus>;
  normalized: boolean;
}

/** Compute the final combat stats. When `pvp` is set, stats are normalised to the competitive baseline. */
export function computeLoadout(s: SaveLike, pvp: boolean): Loadout {
  const mods = defaultMods();
  const elem: Record<string, ElemBonus> = {};
  if (pvp) {
    const p = BALANCE.pvp;
    return {
      stats: { maxHp: p.hp, maxMana: p.mana, attack: p.attack, defense: p.defense, spellPower: p.spellPower, critChance: p.critChance, critDamage: p.critDamage, moveSpeed: p.moveSpeed, cdr: p.cdr, mastery: p.mastery },
      mods, elem, normalized: true,
    };
  }
  const pts: Record<AttrId, number> = {} as Record<AttrId, number>;
  for (const a of ATTR_IDS) pts[a] = Math.max(0, s.attrs[a] ?? 0);
  for (const slot of ["staff", "robe", "charm"] as const) {
    const it = ITEM_BY_ID.get(s.equipment[slot]);
    if (!it) continue;
    for (const [k, v] of Object.entries(it.stats ?? {})) pts[k as AttrId] += v as number;
    it.mods?.(mods);
  }
  for (const id of s.passives) PASSIVES.find((p) => p.id === id)?.apply(mods);
  const per = (a: AttrId) => ATTR_INFO[a].per;
  const lvl = Math.max(1, s.level);
  const stats: CombatStats = {
    maxHp: Math.round((BALANCE.baseHp + BALANCE.hpPerLevel * (lvl - 1) + pts.health * per("health")) * mods.hpMult),
    maxMana: Math.round(BALANCE.baseMana + BALANCE.manaPerLevel * (lvl - 1) + pts.mana * per("mana")),
    attack: BALANCE.baseAttack + pts.attack * per("attack") + lvl * 0.5,
    defense: BALANCE.baseDefense + pts.defense * per("defense"),
    spellPower: pts.spellPower * per("spellPower"),
    critChance: BALANCE.baseCrit + pts.critChance * per("critChance"),
    critDamage: BALANCE.baseCritDamage + pts.critDamage * per("critDamage"),
    moveSpeed: (BALANCE.baseMove + pts.moveSpeed * per("moveSpeed")) * mods.moveMult,
    cdr: Math.min(BALANCE.cdrCap, pts.cdr * per("cdr")),
    mastery: pts.mastery * per("mastery"),
  };
  for (const e of BASE_ELEMENTS) {
    const g = (k: string) => s.skills[`${e.id}.${k}`] ?? 0;
    const ml = masteryLevel(s.mastery[e.id] ?? 0);
    elem[e.id] = {
      dmg: 1 + g("power") * 0.12 + ml * BALANCE.masteryDamagePerLevel + stats.mastery * 0.004 + (ml >= 9 ? 0.1 : 0),
      cost: (1 - g("efficiency") * 0.06) * (ml >= 6 ? 0.9 : 1),
      status: 1 + g("potency") * 0.15 + (ml >= 3 ? 0.1 : 0),
    };
  }
  return { stats, mods, elem, normalized: false };
}
