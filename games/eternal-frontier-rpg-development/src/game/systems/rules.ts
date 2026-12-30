/** Pure RPG rules: no rendering, no browser APIs. */
import { item, ITEMS, RECIPES, type ItemDef, type Slot, type Stats } from "../data/items";
import { QUEST_BY_ID, QUESTS, type ObjectiveType, type Quest } from "../data/quests";
import { LOCATIONS, START } from "../world/locations";
import type { TouchPreference } from "../input";
import { ZEPHYR_MAX_LEVEL, type ZephyrState } from "./zephyr";
import { ENHANCE_POINTS_PER_LEVEL, emptyEnhancements, enhancementBonus, installTier, unlockTree, type EnhancementState } from "./enhance";
import type { EnhancementStat } from "../data/enhancements";

export const SAVE_VERSION = 4;

export interface ItemStack { uid: string; id: string; qty: number; durability?: number; upgrade?: number }
export type Attribute = "strength" | "vitality" | "spirit" | "agility" | "fortune";
export const ATTRIBUTES: { id: Attribute; name: string; effect: string }[] = [
  { id: "strength", name: "Strength", effect: "+2 attack" },
  { id: "vitality", name: "Vitality", effect: "+14 health, +1 defense" },
  { id: "spirit", name: "Spirit", effect: "+10 mana, stronger skills" },
  { id: "agility", name: "Agility", effect: "+6 stamina, +1% speed, +0.3% crit" },
  { id: "fortune", name: "Fortune", effect: "+1 luck, +2% critical damage" },
];

export interface Marker { x: number; z: number; label: string }
export interface QuestState { id: string; progress: number[] }
export interface Settings { quality: "low" | "medium" | "high" | "ultra"; volume: number; music: number; sensitivity: number; keys: Record<string, string>; touchControls: TouchPreference; touchSensitivity: number }

export interface GameData {
  version: number;
  name: string;
  createdAt: number;
  savedAt: number;
  playTime: number;
  player: {
    x: number; y: number; z: number; yaw: number;
    level: number; xp: number; points: number; gold: number;
    attributes: Record<Attribute, number>;
    hp: number; mp: number; sp: number;
    weaponHistory?: never;
  };
  /** Bio-enhancements: points, unlocked trees and installed tiers. Optional for older saves. */
  enhancements?: EnhancementState;
  /** Zephyr, the travel companion: level, XP and whether it is summoned. */
  companion: ZephyrState;
  inventory: ItemStack[];
  equipment: Partial<Record<Slot, ItemStack>>;
  quests: { active: QuestState[]; done: string[]; tracked: string | null };
  world: {
    hour: number; day: number;
    discovered: string[];
    explored: string[];
    bosses: string[];
    dungeons: string[];
    opened: string[];
    harvested: Record<string, number>;
    unlocks: string[];
    waystones: string[];
    markers: Marker[];
    bestiary: Record<string, { seen: boolean; kills: number }>;
    /** Day each wild boss was last felled; it returns after WILD_RESPAWN_DAYS. */
    wildFelled?: Record<string, number>;
    /** Set once the opening story has been shown. */
    introSeen?: boolean;
  };
}

export const DEFAULT_KEYS: Record<string, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", sprint: "ShiftLeft", interact: "KeyE", dodge: "KeyQ",
  crouch: "KeyX", dive: "KeyC", heavy: "KeyF", mount: "KeyR", fly: "KeyG", boat: "KeyB", zephyrSummon: "KeyP", zephyrMount: "KeyV",
  inventory: "KeyI", character: "KeyC", map: "KeyM", journal: "KeyJ", status: "Tab", craft: "KeyK", bestiary: "KeyL",
  skill1: "Digit1", skill2: "Digit2", skill3: "Digit3", skill4: "Digit4", potion: "KeyH",
  scope: "KeyZ", zephyr: "KeyN", zephyr1: "Digit5", zephyr2: "Digit6", zephyr3: "Digit7",
};
export const DEFAULT_SETTINGS: Settings = { quality: "high", volume: 0.7, music: 0.5, sensitivity: 1, keys: DEFAULT_KEYS, touchControls: "auto", touchSensitivity: 1 };

export function mergeSettings(raw?: Partial<Settings>): Settings {
  const keys = { ...DEFAULT_KEYS, ...raw?.keys };
  const fallback: Record<string, string[]> = { zephyrSummon: ["KeyP", "KeyO", "KeyT"], zephyrMount: ["KeyV", "KeyY", "KeyU", "KeyZ"] };
  for (const [action, candidates] of Object.entries(fallback)) {
    if (raw?.keys && typeof raw.keys[action] === "string") continue;
    keys[action] = DEFAULT_KEYS[action];
    const occupied = (code: string) => Object.entries(keys).some(([other, value]) => other !== action && value === code);
    if (occupied(keys[action])) keys[action] = candidates.find((code) => !occupied(code)) ?? "";
  }
  return {
    ...DEFAULT_SETTINGS, ...raw, keys,
    touchControls: raw?.touchControls === "on" || raw?.touchControls === "off" ? raw.touchControls : DEFAULT_SETTINGS.touchControls,
    touchSensitivity: typeof raw?.touchSensitivity === "number" && Number.isFinite(raw.touchSensitivity) ? Math.max(0.3, Math.min(2.5, raw.touchSensitivity)) : DEFAULT_SETTINGS.touchSensitivity,
  };
}

let uidCounter = 0;
export const newUid = () => `${Date.now().toString(36)}-${(uidCounter++).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export function newGame(name = "Adventurer"): GameData {
  const data: GameData = {
    version: SAVE_VERSION, name, createdAt: Date.now(), savedAt: Date.now(), playTime: 0,
    player: { x: START.x, y: 0, z: START.z, yaw: Math.PI, level: 1, xp: 0, points: 0, gold: 120, attributes: { strength: 0, vitality: 0, spirit: 0, agility: 0, fortune: 0 }, hp: 1, mp: 1, sp: 1 },
    companion: { level: 1, xp: 0, present: true },
    inventory: [],
    equipment: { weapon: { uid: "start-pulse-pistol", id: "pulse_pistol", qty: 1, durability: 100 } },
    quests: { active: [], done: [], tracked: null },
    world: { hour: 8, day: 0, discovered: ["hearthvale"], explored: [], bosses: [], dungeons: [], opened: [], harvested: {}, unlocks: [], waystones: ["hearthvale"], markers: [], bestiary: {} },
  };
  for (const [slot, id] of [["armor", "leather_vest"], ["boots", "leather_boots"]] as const) {
    data.equipment[slot] = { uid: newUid(), id, qty: 1, durability: 100, upgrade: 0 };
  }
  for (const [id, qty] of [["katana_steel", 1], ["combat_spear", 1], ["forge_hammer", 1], ["minor_potion", 4], ["ether", 2], ["stamina_tonic", 1]] as const) {
    addItem(data, id, qty);
  }
  const d = derived(data);
  data.player.hp = d.health;
  data.player.mp = d.mana;
  data.player.sp = d.stamina;
  return data;
}

export interface Derived { health: number; mana: number; stamina: number; attack: number; defense: number; luck: number; crit: number; critDamage: number; speed: number }

export function itemStats(stack: ItemStack): Stats {
  const def = item(stack.id);
  const boost = 1 + (stack.upgrade ?? 0) * 0.14;
  const broken = def.durability !== undefined && (stack.durability ?? 100) <= 0 ? 0.3 : 1;
  const out: Stats = {};
  for (const [k, v] of Object.entries(def.stats ?? {})) out[k as keyof Stats] = Math.round(v * boost * broken);
  return out;
}

export function derived(data: Pick<GameData, "player" | "equipment"> & { enhancements?: EnhancementState }): Derived {
  const { level, attributes: a } = data.player;
  const d: Derived = {
    health: 100 + (level - 1) * 16 + a.vitality * 14,
    mana: 60 + (level - 1) * 6 + a.spirit * 10,
    stamina: 100 + (level - 1) * 3 + a.agility * 6,
    attack: 5 + (level - 1) * 2 + a.strength * 2,
    defense: 1 + (level - 1) + a.vitality,
    luck: 5 + a.fortune,
    crit: 5 + a.agility * 0.3 + a.fortune * 0.2,
    critDamage: 150 + a.fortune * 2,
    speed: 100 + a.agility,
  };
  for (const stack of Object.values(data.equipment)) {
    if (!stack) continue;
    for (const [k, v] of Object.entries(itemStats(stack))) d[k as keyof Derived] += v;
  }
  for (const [k, v] of Object.entries(enhancementBonus(data.enhancements))) d[k as keyof Derived] += v;
  return d;
}

export const xpToNext = (level: number) => Math.round(80 * Math.pow(level, 1.55) + 20 * level);
export const MAX_LEVEL = 60;
export const POINTS_PER_LEVEL = 3;

export function grantXp(data: GameData, amount: number): number {
  let gained = 0;
  data.player.xp += Math.max(0, Math.round(amount));
  while (data.player.level < MAX_LEVEL && data.player.xp >= xpToNext(data.player.level)) {
    data.player.xp -= xpToNext(data.player.level);
    data.player.level++;
    data.player.points += POINTS_PER_LEVEL;
    data.enhancements = data.enhancements ?? emptyEnhancements();
    data.enhancements.points += ENHANCE_POINTS_PER_LEVEL;
    gained++;
  }
  if (gained) {
    const d = derived(data);
    data.player.hp = d.health;
    data.player.mp = d.mana;
    data.player.sp = d.stamina;
  }
  return gained;
}

/** Fighting far-weaker foes is worth much less. */
export function killXp(monsterLevel: number, playerLevel: number, bonus = 1) {
  const gap = playerLevel - monsterLevel;
  const falloff = gap <= 2 ? 1 : Math.max(0.1, 1 - (gap - 2) * 0.12);
  return Math.round((14 + monsterLevel * 9) * falloff * bonus);
}

/** Installs the next tier of a bio-enhancement. Returns an error message or null. */
export function installEnhancement(data: GameData, id: EnhancementStat): string | null {
  data.enhancements = data.enhancements ?? emptyEnhancements();
  return installTier(data.enhancements, id);
}

/** Unlocks a bio-enhancement tree once its scientist is rescued. */
export function unlockEnhancement(data: GameData, id: EnhancementStat): boolean {
  data.enhancements = data.enhancements ?? emptyEnhancements();
  return unlockTree(data.enhancements, id);
}

export function spendPoint(data: GameData, attr: Attribute): boolean {
  if (data.player.points <= 0) return false;
  data.player.points--;
  data.player.attributes[attr]++;
  return true;
}

export function computeDamage(attack: number, multiplier: number, defense: number, crit: number, critDamage: number, roll: number) {
  const isCrit = roll * 100 < crit;
  const raw = attack * multiplier * (isCrit ? critDamage / 100 : 1);
  return { amount: Math.max(1, Math.round(raw * (60 / (60 + defense)))), crit: isCrit };
}

/* ---------- inventory ---------- */

const stackable = (def: ItemDef) => def.kind !== "weapon" && def.kind !== "armor";

export function addItem(data: GameData, id: string, qty = 1) {
  const def = item(id);
  if (stackable(def)) {
    const existing = data.inventory.find((s) => s.id === id);
    if (existing) existing.qty += qty;
    else data.inventory.push({ uid: newUid(), id, qty });
  } else {
    for (let i = 0; i < qty; i++) data.inventory.push({ uid: newUid(), id, qty: 1, durability: def.durability, upgrade: 0 });
  }
}

export const countItem = (data: GameData, id: string) => data.inventory.reduce((n, s) => n + (s.id === id ? s.qty : 0), 0);

export function removeItem(data: GameData, id: string, qty = 1): boolean {
  if (countItem(data, id) < qty) return false;
  for (let i = data.inventory.length - 1; i >= 0 && qty > 0; i--) {
    const s = data.inventory[i];
    if (s.id !== id) continue;
    const take = Math.min(qty, s.qty);
    s.qty -= take;
    qty -= take;
    if (!s.qty) data.inventory.splice(i, 1);
  }
  return true;
}

export function equip(data: GameData, uid: string): string | null {
  const i = data.inventory.findIndex((s) => s.uid === uid);
  if (i < 0) return "Item not found";
  const def = item(data.inventory[i].id);
  if (!def.slot) return "That cannot be equipped";
  if ((def.level ?? 1) > data.player.level) return `Requires level ${def.level}`;
  const [stack] = data.inventory.splice(i, 1);
  const previous = data.equipment[def.slot];
  if (previous) data.inventory.push(previous);
  data.equipment[def.slot] = stack;
  clampVitals(data);
  return null;
}

export function unequip(data: GameData, slot: Slot) {
  const s = data.equipment[slot];
  if (!s) return;
  delete data.equipment[slot];
  data.inventory.push(s);
  clampVitals(data);
}

export function clampVitals(data: GameData) {
  const d = derived(data);
  data.player.hp = Math.min(data.player.hp, d.health);
  data.player.mp = Math.min(data.player.mp, d.mana);
  data.player.sp = Math.min(data.player.sp, d.stamina);
}

export const sellPrice = (stack: ItemStack) => Math.max(1, Math.floor(item(stack.id).value * 0.4 * (1 + (stack.upgrade ?? 0) * 0.3)));

export function sell(data: GameData, uid: string): boolean {
  const i = data.inventory.findIndex((s) => s.uid === uid);
  if (i < 0 || item(data.inventory[i].id).kind === "quest") return false;
  const s = data.inventory[i];
  data.player.gold += sellPrice(s);
  if (--s.qty <= 0) data.inventory.splice(i, 1);
  return true;
}

export function buy(data: GameData, id: string): boolean {
  const price = item(id).value;
  if (data.player.gold < price) return false;
  data.player.gold -= price;
  addItem(data, id, 1);
  return true;
}

export type SortKey = "type" | "rarity" | "name" | "value";
const RARITY_ORDER = ["legendary", "epic", "rare", "uncommon", "common"];
export function sortInventory(list: ItemStack[], key: SortKey) {
  return [...list].sort((a, b) => {
    const x = item(a.id), y = item(b.id);
    const byName = x.name.localeCompare(y.name);
    if (key === "name") return byName;
    if (key === "value") return y.value - x.value || byName;
    if (key === "rarity") return RARITY_ORDER.indexOf(x.rarity) - RARITY_ORDER.indexOf(y.rarity) || byName;
    return x.kind.localeCompare(y.kind) || byName;
  });
}

/* ---------- crafting, upgrades, repair ---------- */

export function canCraft(data: GameData, recipeId: string, atForge: boolean): string | null {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return "Unknown recipe";
  if (recipe.station === "forge" && !atForge) return "Needs a blacksmith's forge";
  if (data.player.gold < (recipe.gold ?? 0)) return "Not enough gold";
  if (recipe.needs.some(([id, n]) => countItem(data, id) < n)) return "Missing materials";
  return null;
}

export function craft(data: GameData, recipeId: string, atForge: boolean): string | null {
  const error = canCraft(data, recipeId, atForge);
  if (error) return error;
  const recipe = RECIPES.find((r) => r.id === recipeId)!;
  for (const [id, n] of recipe.needs) removeItem(data, id, n);
  data.player.gold -= recipe.gold ?? 0;
  addItem(data, recipe.out, recipe.qty);
  progressQuests(data, "craft", recipe.out, 1);
  return null;
}

export const upgradeCost = (stack: ItemStack) => {
  const level = stack.upgrade ?? 0;
  return { gold: Math.round((item(stack.id).value * 0.35 + 40) * (level + 1)), ore: 2 + level * 2, oreId: level < 3 ? "iron_ore" : "silver_ore" };
};

export function upgrade(data: GameData, stack: ItemStack): string | null {
  if ((stack.upgrade ?? 0) >= 5) return "Already at +5";
  const cost = upgradeCost(stack);
  if (data.player.gold < cost.gold) return "Not enough gold";
  if (countItem(data, cost.oreId) < cost.ore) return `Needs ${cost.ore} ${ITEMS.get(cost.oreId)!.name}`;
  removeItem(data, cost.oreId, cost.ore);
  data.player.gold -= cost.gold;
  stack.upgrade = (stack.upgrade ?? 0) + 1;
  return null;
}

export function repairCost(data: GameData) {
  let cost = 0;
  for (const s of [...Object.values(data.equipment), ...data.inventory]) {
    if (s && s.durability !== undefined) cost += Math.ceil((100 - s.durability) * (0.1 + item(s.id).value * 0.001));
  }
  return cost;
}

export function repairAll(data: GameData): boolean {
  const cost = repairCost(data);
  if (data.player.gold < cost) return false;
  data.player.gold -= cost;
  for (const s of [...Object.values(data.equipment), ...data.inventory]) if (s && s.durability !== undefined) s.durability = 100;
  return true;
}

export function wear(stack: ItemStack | undefined, amount: number) {
  if (stack && stack.durability !== undefined) stack.durability = Math.max(0, stack.durability - amount);
}

/* ---------- quests ---------- */

export function availableQuests(data: GameData, giver: string): Quest[] {
  return QUESTS.filter((q) => q.giver === giver && !data.quests.done.includes(q.id) && !data.quests.active.some((a) => a.id === q.id) && (!q.requires || data.quests.done.includes(q.requires)));
}

/** Guild bounties are generated per settlement and can be repeated each day. */
export function bountyQuest(id: string): Quest | undefined {
  const [kind, target, count, level] = id.split("|");
  if (kind !== "hunt" && kind !== "gather") return undefined;
  const n = Number(count), lv = Number(level);
  const label = target.replace(/_/g, " ");
  return {
    id, name: kind === "hunt" ? `Bounty: ${label}` : `Supply run: ${label}`, category: kind === "hunt" ? "Monster Hunt" : "Gathering", giver: "guild",
    summary: "A contract from the guild board.",
    objectives: [{ type: kind === "hunt" ? "kill" : "collect", target, count: n, text: kind === "hunt" ? `Hunt ${label}` : `Gather ${label}` }],
    rewards: { xp: 60 + lv * 45, gold: 40 + lv * 22 },
  };
}

export const questDef = (id: string) => QUEST_BY_ID.get(id) ?? bountyQuest(id);

export function acceptQuest(data: GameData, id: string): boolean {
  const q = questDef(id);
  if (!q || data.quests.active.some((a) => a.id === id)) return false;
  data.quests.active.push({ id, progress: q.objectives.map(() => 0) });
  data.quests.tracked = id;
  if (id === "m3" && !countItem(data, "parcel")) addItem(data, "parcel");
  syncQuestProgress(data);
  return true;
}

/** Credit things the player already did (discoveries, bosses, carried materials). */
export function syncQuestProgress(data: GameData) {
  for (const state of data.quests.active) {
    const q = questDef(state.id);
    if (!q) continue;
    q.objectives.forEach((o, i) => {
      const list = o.type === "discover" ? data.world.discovered : o.type === "boss" ? data.world.bosses : o.type === "dungeon" ? data.world.dungeons : null;
      if (list) state.progress[i] = Math.min(o.count, o.target === "any" ? list.length : list.includes(o.target) ? 1 : 0);
      if (o.type === "collect") state.progress[i] = Math.min(o.count, countItem(data, o.target));
    });
  }
}

export function progressQuests(data: GameData, type: ObjectiveType, target: string, amount = 1) {
  for (const state of data.quests.active) {
    const q = questDef(state.id);
    if (!q) continue;
    for (let i = 0; i < q.objectives.length; i++) {
      const o = q.objectives[i];
      // objectives are sequential for conversations: hand-ins only count once the work is done
      if (o.type === "talk" && q.objectives.slice(0, i).some((p, j) => state.progress[j] < p.count)) continue;
      if (o.type === type && (o.target === target || o.target === "any")) state.progress[i] = Math.min(o.count, state.progress[i] + amount);
    }
  }
  syncQuestProgress(data);
}

/** Completes every finished quest, applies rewards, and returns them. */
export function collectCompleted(data: GameData): { quest: Quest; levels: number }[] {
  const done: { quest: Quest; levels: number }[] = [];
  for (const state of [...data.quests.active]) {
    const q = questDef(state.id);
    if (!q || q.objectives.some((o, i) => state.progress[i] < o.count)) continue;
    data.quests.active.splice(data.quests.active.indexOf(state), 1);
    if (QUEST_BY_ID.has(q.id)) data.quests.done.push(q.id);
    for (const o of q.objectives) if (o.type === "collect") removeItem(data, o.target, o.count);
    if (q.id === "m3") removeItem(data, "parcel");
    data.player.gold += q.rewards.gold;
    for (const [id, n] of q.rewards.items ?? []) addItem(data, id, n);
    if (q.rewards.unlock && !data.world.unlocks.includes(q.rewards.unlock)) data.world.unlocks.push(q.rewards.unlock);
    if (q.rewards.enhancement) unlockEnhancement(data, q.rewards.enhancement);
    if (data.quests.tracked === q.id) data.quests.tracked = data.quests.active[0]?.id ?? null;
    done.push({ quest: q, levels: grantXp(data, q.rewards.xp) });
  }
  return done;
}

/* ---------- skills ---------- */

export const SKILLS = [
  { id: "crescent", name: "Crescent Wave", level: 2, mana: 18, cooldown: 4, icon: "🌙", description: "Launch a blade of light." },
  { id: "mend", name: "Mending Light", level: 4, mana: 28, cooldown: 12, icon: "✨", description: "Restore a third of your health." },
  { id: "dash", name: "Comet Dash", level: 7, mana: 22, cooldown: 7, icon: "☄️", description: "Surge forward, striking all in your path." },
  { id: "starfall", name: "Starfall", level: 11, mana: 55, cooldown: 20, icon: "🌟", description: "Call down stars around you." },
] as const;

/* ---------- migration ---------- */

/** Old saves have no companion record: Zephyr starts summoned at level 1. */
function sanitizeCompanion(raw: unknown): ZephyrState {
  const c = (raw && typeof raw === "object" ? raw : {}) as Partial<ZephyrState>;
  const level = Number.isFinite(c.level) ? Math.max(1, Math.min(ZEPHYR_MAX_LEVEL, Math.floor(c.level!))) : 1;
  const xp = Number.isFinite(c.xp) ? Math.max(0, Math.floor(c.xp!)) : 0;
  return { level, xp, present: typeof c.present === "boolean" ? c.present : true };
}

/** Upgrades older or damaged records to the current shape; returns null when unrecoverable. */
export function migrate(raw: unknown): GameData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<GameData> & { version?: number };
  if (!r.player || typeof r.player.level !== "number" || !Array.isArray(r.inventory)) return null;
  if ((r.version ?? 1) > SAVE_VERSION) return null;
  const base = newGame(r.name ?? "Adventurer");
  const data: GameData = {
    ...base, ...r, version: SAVE_VERSION,
    player: { ...base.player, ...r.player, attributes: { ...base.player.attributes, ...r.player.attributes } },
    world: { ...base.world, ...r.world },
    companion: sanitizeCompanion(r.companion),
    quests: { ...base.quests, ...r.quests },
    inventory: r.inventory.filter((s) => ITEMS.has(s.id)),
    equipment: r.equipment ?? {},
  };
  for (const key of Object.keys(data.equipment) as Slot[]) if (!ITEMS.has(data.equipment[key]!.id)) delete data.equipment[key];
  if (![data.player.x, data.player.z].every(Number.isFinite)) { data.player.x = START.x; data.player.z = START.z; }
  // version 3 moved the buildings: a save standing inside a town's footprint is set down on its plaza
  // version 4 added the opening story: saves that already have progress skip it
  if ((r.version ?? 1) < 4 && (r.playTime ?? 0) > 0) data.world.introSeen = true;
  if ((r.version ?? 1) < 3) {
    const town = LOCATIONS.find((l) => (l.kind === "city" || l.kind === "village") && Math.hypot(l.x - data.player.x, l.z - data.player.z) < l.radius);
    if (town) { data.player.x = town.x; data.player.z = town.z; }
  }
  return data;
}
