import { create } from "zustand";
import { ABILITIES, SKILLS, WEAPONS, type AbilityKind, type ElementId, type SkillMod, type WeaponId } from "./data/combat";
import { ITEMS, RARITY, RECIPES, SHOP, type Gear, type GearStats, type Rarity, type Slot } from "./data/items";
import { QUESTS, questById, type EndingId, type Line, type StepType } from "./data/story";

export interface BestiaryEntry {
  seen: number;
  kills: number;
  deaths: number;
  clues: number;
}

export interface Profile {
  version: 1;
  hair: string;
  outfit: string;
  level: number;
  xp: number;
  skillPoints: number;
  gold: number;
  skills: string[];
  abilitySlots: (AbilityKind | null)[];
  abilityLv: Partial<Record<AbilityKind, number>>;
  inventory: Record<string, number>;
  storage: Record<string, number>;
  gear: Gear[];
  equipped: Partial<Record<string, string>>; // slot or weapon:<id> -> uid
  weapon: WeaponId;
  element: ElementId;
  imbue: boolean;
  quests: Record<string, { step: number; count: number; done: boolean }>;
  tracked: string;
  discovered: string[];
  opened: string[];
  bossesDefeated: string[];
  bestiary: Record<string, BestiaryEntry>;
  lore: number[];
  checkpoint: { x: number; z: number; name: string };
  pos: { x: number; z: number };
  time: number; // 0..24
  ending?: EndingId;
  playtime: number;
  buff?: { kind: "stew" | "grill"; until: number };
  bounty?: { target: string; name: string; need: number; count: number; gold: number; xp: number };
}

export interface Settings {
  quality: "low" | "medium" | "high";
  performance: boolean;
  master: number;
  music: number;
  sfx: number;
  ambience: number;
  sensitivity: number;
  shake: boolean;
  penalty: 0 | 10 | 25;
  difficulty: "story" | "normal" | "hard";
  damageNumbers: boolean;
}

export const DEFAULT_SETTINGS: Settings = { quality: "medium", performance: false, master: 0.8, music: 0.5, sfx: 0.8, ambience: 0.6, sensitivity: 1, shake: true, penalty: 10, difficulty: "normal", damageNumbers: true };

export type ModeId = "story" | "explore" | "bossrush" | "dungeon" | "survival" | "trials" | "hunts" | "expedition";
export type PanelId = null | "pause" | "inventory" | "skills" | "map" | "journal" | "bestiary" | "crafting" | "shop" | "settings" | "bosses" | "storage" | "inn" | "board" | "upgrade" | "fasttravel" | "choice";

export interface Hud {
  hp: number; maxHp: number; mp: number; maxMp: number; sta: number; maxSta: number; ult: number; breath: number;
  level: number; xp: number; xpNext: number; gold: number;
  weapon: WeaponId; element: ElementId; imbue: boolean;
  slots: { id: AbilityKind | null; cd: number; max: number }[];
  specialCd: number; combo: number; heading: number; region: string; clock: string; weather: string;
  potions: number; mpotions: number; locked: boolean; mounted: boolean; swimming: boolean;
  quest: { name: string; text: string; dist: number; angle: number | null } | null;
  objective: string | null;
  charge: number;
}

export interface BossBar {
  name: string; title: string; tier: string; hp: number; max: number; stagger: number; phase: string; enraged: boolean; weak: string; known: boolean;
}

export interface Result {
  kind: "victory" | "defeat";
  title: string;
  lines: string[];
  mode: ModeId;
}

export interface Dialogue {
  lines: Line[];
  i: number;
  done?: () => void;
}

interface UIState {
  screen: "menu" | "loading" | "playing";
  panel: PanelId;
  hud: Hud | null;
  boss: BossBar | null;
  prompt: string | null;
  toasts: { id: number; text: string; tone: string }[];
  dialogue: Dialogue | null;
  cinematic: { text: string; title?: string } | null;
  result: Result | null;
  banner: { title: string; sub: string; id: number } | null;
  settings: Settings;
  rev: number;
  mode: ModeId;
  fishing: null | "waiting" | "bite";
  upgradeChoices: { id: string; name: string; desc: string }[] | null;
  set: (s: Partial<UIState>) => void;
}

export const useUI = create<UIState>((set) => ({
  screen: "menu", panel: null, hud: null, boss: null, prompt: null, toasts: [], dialogue: null, cinematic: null, result: null, banner: null,
  settings: DEFAULT_SETTINGS, rev: 0, mode: "story", fishing: null, upgradeChoices: null,
  set: (s) => set(s),
}));

export const bump = () => useUI.setState((s) => ({ rev: s.rev + 1 }));

let toastId = 0;
export function toast(text: string, tone = "info") {
  const id = ++toastId;
  useUI.setState((s) => ({ toasts: [...s.toasts.slice(-4), { id, text, tone }] }));
  setTimeout(() => useUI.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3800);
}
export function banner(title: string, sub = "") {
  const id = ++toastId;
  useUI.setState({ banner: { title, sub, id } });
  setTimeout(() => useUI.setState((s) => (s.banner?.id === id ? { banner: null } : {})), 3200);
}

// ---------------- Profile ----------------
/** persist=false for stand-alone challenge runs so they never touch the story save. */
export const game: { profile: Profile; persist: boolean } = { profile: null as unknown as Profile, persist: true };

let uidCounter = 0;
export const newUid = () => `g${Date.now().toString(36)}${(uidCounter++).toString(36)}${Math.floor(Math.random() * 1e4)}`;

const BASE_STATS: Record<Slot, GearStats> = {
  weapon: { attack: 10 },
  helmet: { defense: 3, maxHp: 15 },
  armor: { defense: 7, maxHp: 30 },
  gloves: { defense: 2, crit: 0.03 },
  boots: { defense: 2, speed: 0.04 },
  accessory: { luck: 8, maxMana: 25 },
  relic: { magic: 0.1, attack: 3 },
};

export function makeGear(slot: Slot, rarity: Rarity, name?: string, weapon?: WeaponId): Gear {
  const mult = RARITY[rarity].mult;
  const stats: GearStats = {};
  for (const [k, v] of Object.entries(BASE_STATS[slot]) as [keyof GearStats, number][]) {
    stats[k] = v < 1 ? +(v * mult).toFixed(3) : Math.round(v * mult * (0.95 + Math.random() * 0.1));
  }
  if (rarity >= 3) stats.crit = +((stats.crit ?? 0) + 0.02 * (rarity - 2)).toFixed(3);
  if (rarity >= 4) stats.magic = +((stats.magic ?? 0) + 0.05 * (rarity - 3)).toFixed(3);
  const label = name ?? `${RARITY[rarity].name} ${weapon ? WEAPONS[weapon].name : slot[0].toUpperCase() + slot.slice(1)}`;
  return { uid: newUid(), name: label, slot, weapon, rarity, plus: 0, durability: 100, stats };
}

export const gearKey = (g: Gear) => (g.slot === "weapon" ? `weapon:${g.weapon}` : g.slot);

export function giveGear(p: Profile, g: Gear) {
  p.gear.push(g);
  const key = gearKey(g);
  const cur = p.gear.find((x) => x.uid === p.equipped[key]);
  if (!cur || gearScore(g) > gearScore(cur)) p.equipped[key] = g.uid;
}
export function gearScore(g: Gear) {
  const s = g.stats;
  return (s.attack ?? 0) * 3 + (s.defense ?? 0) * 3 + (s.maxHp ?? 0) * 0.3 + (s.crit ?? 0) * 100 + (s.magic ?? 0) * 80 + (s.luck ?? 0) + (s.maxMana ?? 0) * 0.2 + (s.speed ?? 0) * 80 + g.plus * 6 + g.rarity * 2;
}

export function ownedWeapons(p: Profile): WeaponId[] {
  return (Object.keys(WEAPONS) as WeaponId[]).filter((w) => p.equipped[`weapon:${w}`]);
}

export function newProfile(): Profile {
  const p: Profile = {
    version: 1, hair: "#e8e4ff", outfit: "#2d4a8a", level: 1, xp: 0, skillPoints: 2, gold: 80,
    skills: [], abilitySlots: ["burst", null, null, null], abilityLv: {},
    inventory: { hp_potion: 4, mp_potion: 2, repair_kit: 1 }, storage: {}, gear: [], equipped: {},
    weapon: "sword", element: "fire", imbue: false, quests: { m0: { step: 0, count: 0, done: false } }, tracked: "m0",
    discovered: ["wp_verdant", "verdant_village"], opened: [], bossesDefeated: [], bestiary: {}, lore: [],
    checkpoint: { x: -22, z: -6, name: "First Seal Shrine" }, pos: { x: -22, z: -6 }, time: 9, playtime: 0,
  };
  for (const w of ["sword", "bow", "staff"] as WeaponId[]) giveGear(p, makeGear("weapon", 0, `Wanderer's ${WEAPONS[w].name}`, w));
  p.skills.push("e_burst");
  return p;
}

/** A fully-kitted hero used for stand-alone game modes when no story save exists. */
export function presetProfile(): Profile {
  const p = newProfile();
  p.level = 14;
  p.skillPoints = 8;
  p.gold = 800;
  p.inventory = { hp_potion: 8, mp_potion: 6, repair_kit: 2, tonic: 1 };
  for (const w of Object.keys(WEAPONS) as WeaponId[]) giveGear(p, makeGear("weapon", 2, undefined, w));
  for (const s of ["helmet", "armor", "gloves", "boots"] as Slot[]) giveGear(p, makeGear(s, 2));
  p.skills = ["e_burst", "e_nova", "e_strike", "e_cutter", "e_sdash", "e_radiant", "e_shield", "a1", "a2", "a3", "e_wave", "e_u1", "e_u3"];
  p.abilitySlots = ["burst", "nova", "strike", "shield"];
  return p;
}

export function computeStats(p: Profile) {
  const mods: Partial<Record<SkillMod, number>> = {};
  for (const id of p.skills) {
    const node = SKILLS.find((s) => s.id === id);
    if (node?.mod) for (const [k, v] of Object.entries(node.mod) as [SkillMod, number][]) mods[k] = (mods[k] ?? 0) + v;
  }
  const gear: GearStats = {};
  const add = (g: Gear) => {
    const factor = (1 + g.plus * 0.12) * (g.durability <= 0 ? 0.4 : 1);
    for (const [k, v] of Object.entries(g.stats) as [keyof GearStats, number][]) gear[k] = (gear[k] ?? 0) + v * factor;
  };
  for (const slot of ["helmet", "armor", "gloves", "boots", "accessory", "relic", `weapon:${p.weapon}`]) {
    const g = p.gear.find((x) => x.uid === p.equipped[slot]);
    if (g) add(g);
  }
  const buffed = p.buff && p.buff.until > p.playtime ? p.buff.kind : null;
  const lv = p.level - 1;
  return {
    maxHp: Math.round(160 + lv * 18 + (gear.maxHp ?? 0) + (mods.maxHp ?? 0)),
    maxMana: Math.round(100 + lv * 5 + (gear.maxMana ?? 0) + (mods.maxMana ?? 0)),
    maxStamina: 100 + (mods.maxStamina ?? 0),
    attack: (14 + lv * 2.6 + (gear.attack ?? 0)) * (1 + (mods.attack ?? 0)) * (buffed === "stew" ? 1.15 : 1),
    magic: 1 + (mods.magic ?? 0) + (gear.magic ?? 0),
    defense: 4 + lv * 1.6 + (gear.defense ?? 0) + (mods.defense ?? 0) + (buffed === "grill" ? 10 : 0),
    crit: 0.06 + (gear.crit ?? 0) + (mods.crit ?? 0),
    critDmg: 1.6 + (mods.critDmg ?? 0),
    luck: (gear.luck ?? 0) + (mods.luck ?? 0),
    speed: 1 + (mods.speed ?? 0) + (gear.speed ?? 0),
    doubleJump: !!mods.doubleJump,
    dodgeCost: 22 * (1 - (mods.dodge ?? 0)),
    hpRegen: 1 + (mods.regen ?? 0),
    staRegen: 26 * (1 + (mods.staminaRegen ?? 0) + (buffed === "grill" ? 0.25 : 0)),
    cdr: mods.cdr ?? 0,
    stagger: 1 + (mods.stagger ?? 0),
    ultGain: 1 + (mods.ult ?? 0),
    comboElement: 1 + (mods.comboElement ?? 0),
    lifesteal: mods.lifesteal ?? 0,
  };
}
export type Stats = ReturnType<typeof computeStats>;

export const xpForLevel = (level: number) => Math.round(80 * Math.pow(level, 1.5));
export const MAX_LEVEL = 40;

export function addXp(amount: number) {
  const p = game.profile;
  p.xp += Math.round(amount);
  let leveled = false;
  while (p.level < MAX_LEVEL && p.xp >= xpForLevel(p.level)) {
    p.xp -= xpForLevel(p.level);
    p.level++;
    p.skillPoints++;
    leveled = true;
  }
  if (leveled) {
    banner(`Level ${p.level}`, "+1 Skill Point — open the Skill Garden [K]");
    onLevelUp.fn?.();
  }
  bump();
}
export const onLevelUp: { fn: null | (() => void) } = { fn: null };

export function addItem(id: string, qty = 1, silent = false) {
  const p = game.profile;
  p.inventory[id] = Math.min(999, (p.inventory[id] ?? 0) + qty);
  if (!silent && ITEMS[id]) toast(`+${qty} ${ITEMS[id].name}`, "loot");
  if (qty > 0) questEvent("collect", id, 0);
  bump();
}
export function removeItem(id: string, qty = 1) {
  const p = game.profile;
  if ((p.inventory[id] ?? 0) < qty) return false;
  p.inventory[id] -= qty;
  if (p.inventory[id] <= 0) delete p.inventory[id];
  bump();
  return true;
}

export function unlockSkill(id: string) {
  const p = game.profile;
  const n = SKILLS.find((s) => s.id === id);
  if (!n || p.skills.includes(id) || p.skillPoints < n.cost || (n.req && !p.skills.includes(n.req))) return false;
  p.skillPoints -= n.cost;
  p.skills.push(id);
  if (n.ability && !ABILITIES[n.ability].ultimate) {
    const free = p.abilitySlots.indexOf(null);
    if (free >= 0) p.abilitySlots[free] = n.ability;
  }
  bump();
  return true;
}
export const hasAbility = (p: Profile, a: AbilityKind) => p.skills.some((s) => SKILLS.find((n) => n.id === s)?.ability === a);

export function upgradeAbility(a: AbilityKind) {
  const p = game.profile;
  const lv = p.abilityLv[a] ?? 1;
  if (lv >= 5 || p.skillPoints < 1 || !hasAbility(p, a)) return;
  p.skillPoints--;
  p.abilityLv[a] = lv + 1;
  bump();
}

export function canAfford(cost: Record<string, number>, gold: number) {
  const p = game.profile;
  return p.gold >= gold && Object.entries(cost).every(([k, v]) => (p.inventory[k] ?? 0) >= v);
}
function pay(cost: Record<string, number>, gold: number) {
  for (const [k, v] of Object.entries(cost)) removeItem(k, v);
  game.profile.gold -= gold;
}

export function craft(recipeId: string) {
  const r = RECIPES.find((x) => x.id === recipeId);
  const p = game.profile;
  if (!r || (r.requiresBoss && !p.bossesDefeated.includes(r.requiresBoss)) || !canAfford(r.cost, r.gold)) return false;
  pay(r.cost, r.gold);
  if (r.item) addItem(r.item, 1);
  if (r.gear) {
    const g = makeGear(r.gear.slot, r.gear.rarity, r.gear.rarity >= 4 ? r.name.replace(/ \(.*\)/, "") : r.name, r.gear.weapon);
    giveGear(p, g);
    toast(`Forged ${g.name}`, "loot");
  }
  bump();
  return true;
}

export const enhanceCost = (g: Gear) => ({ cost: { ore: 2 + g.plus * 2, ...(g.plus >= 3 ? { crystal: g.plus - 2 } : {}) } as Record<string, number>, gold: 40 * (g.plus + 1) * (g.rarity + 1) });
export function enhance(uid: string) {
  const g = game.profile.gear.find((x) => x.uid === uid);
  if (!g || g.plus >= 6) return false;
  const c = enhanceCost(g);
  if (!canAfford(c.cost, c.gold)) return false;
  pay(c.cost, c.gold);
  g.plus++;
  toast(`${g.name} enhanced to +${g.plus}`, "loot");
  bump();
  return true;
}
export const ENCHANT_COST: Record<ElementId, Record<string, number>> = {
  fire: { ember: 2 }, ice: { frost_shard: 2 }, lightning: { crystal: 2 }, wind: { celestite: 1, herb: 2 }, shadow: { void_essence: 2 }, light: { crystal: 1, pearl: 1 },
};
export function enchant(uid: string, element: ElementId) {
  const g = game.profile.gear.find((x) => x.uid === uid);
  if (!g || !canAfford(ENCHANT_COST[element], 100)) return false;
  pay(ENCHANT_COST[element], 100);
  g.enchant = element;
  toast(`${g.name} enchanted with ${element}`, "loot");
  bump();
  return true;
}
export function repairAll(free = false) {
  const p = game.profile;
  const cost = p.gear.reduce((s, g) => s + Math.ceil((100 - g.durability) * 0.3), 0);
  if (!free) {
    if (p.gold < cost) return false;
    p.gold -= cost;
  }
  p.gear.forEach((g) => (g.durability = 100));
  bump();
  return true;
}

export function buy(id: string) {
  const s = SHOP.find((x) => x.id === id);
  const p = game.profile;
  if (!s || p.gold < s.price) return false;
  if (s.gear && p.gear.some((g) => g.name === s.gear!.name)) return false;
  p.gold -= s.price;
  if (s.gear) {
    giveGear(p, makeGear(s.gear.slot, s.gear.rarity, s.gear.name, s.gear.weapon));
    toast(`Bought ${s.gear.name}`, "loot");
  } else addItem(s.id, 1);
  bump();
  return true;
}
// Sell price is always well below purchase price, so there is no buy/sell loop.
export const sellValue = (id: string) => Math.floor((ITEMS[id]?.value ?? 0) * 0.35);
export function sell(id: string) {
  const v = sellValue(id);
  if (v > 0 && removeItem(id, 1)) game.profile.gold += v;
  bump();
}
export function sellGear(uid: string) {
  const p = game.profile;
  const i = p.gear.findIndex((g) => g.uid === uid);
  if (i < 0 || Object.values(p.equipped).includes(uid)) return;
  p.gold += 10 + p.gear[i].rarity * 20;
  p.gear.splice(i, 1);
  bump();
}
export function moveStorage(id: string, toStorage: boolean) {
  const p = game.profile;
  const from = toStorage ? p.inventory : p.storage;
  const to = toStorage ? p.storage : p.inventory;
  if (!from[id]) return;
  from[id]--;
  if (!from[id]) delete from[id];
  to[id] = (to[id] ?? 0) + 1;
  bump();
}

export function bestiary(id: string) {
  const b = game.profile.bestiary;
  return (b[id] ??= { seen: 0, kills: 0, deaths: 0, clues: 0 });
}

// ---------------- Quests ----------------
export const questHooks: { complete: null | ((id: string) => void); step: null | (() => void) } = { complete: null, step: null };

export function activeStep(id: string) {
  const s = game.profile.quests[id];
  if (!s || s.done) return null;
  return questById(id).steps[s.step] ?? null;
}

export function startQuest(id: string) {
  const p = game.profile;
  if (p.quests[id]) return;
  p.quests[id] = { step: 0, count: 0, done: false };
  if (questById(id).kind === "main") p.tracked = id;
  banner(questById(id).name, "New quest — journal [J]");
  settleQuest(id);
  bump();
}

function alreadySatisfied(type: StepType, target: string, count: number) {
  const p = game.profile;
  if (type === "boss") return p.bossesDefeated.includes(target);
  if (type === "interact") return target.startsWith("mirror") && p.opened.includes(target);
  if (type === "collect") return target === "lore_any" ? p.lore.length >= count : (p.inventory[target] ?? 0) >= count;
  return false;
}

/** Skip over steps the player has already satisfied (e.g. a boss defeated while exploring). */
function settleQuest(id: string) {
  for (;;) {
    const st = activeStep(id);
    if (!st || !alreadySatisfied(st.type, st.target, st.count ?? 1)) return;
    advance(id);
  }
}

function advance(id: string) {
  const p = game.profile;
  const s = p.quests[id];
  const q = questById(id);
  s.step++;
  s.count = 0;
  if (s.step >= q.steps.length) {
    s.done = true;
    const r = q.reward;
    p.gold += r.gold;
    p.skillPoints += r.skillPoints ?? 0;
    for (const [item, n] of r.items ?? []) addItem(item, n, true);
    if (r.gear) giveGear(p, makeGear(r.gear.slot as Slot, r.gear.rarity as Rarity, r.gear.name, r.gear.weapon as WeaponId | undefined));
    addXp(r.xp);
    toast(`Quest complete: ${q.name} (+${r.xp} XP, +${r.gold}g)`, "quest");
    questHooks.complete?.(id);
    const next = QUESTS.find((n) => n.kind === "main" && n.requires === id);
    if (next) startQuest(next.id);
  } else {
    questHooks.step?.();
  }
}

export function questEvent(type: StepType, target: string, amount = 1) {
  const p = game.profile;
  if (!p) return;
  const b = p.bounty;
  if (b && type === "kill" && b.target === target) {
    b.count++;
    if (b.count >= b.need) {
      p.bounty = undefined;
      p.gold += b.gold;
      toast(`Bounty paid: ${b.name} (+${b.gold}g)`, "quest");
      addXp(b.xp);
    }
  }
  for (const id of Object.keys(p.quests)) {
    const st = activeStep(id);
    if (!st || st.type !== type) continue;
    const need = st.count ?? 1;
    if (type === "collect") {
      if (st.target === "lore_any" ? p.lore.length >= need : (p.inventory[st.target] ?? 0) >= need) {
        advance(id);
        settleQuest(id);
      }
      continue;
    }
    if (st.target !== target) continue;
    p.quests[id].count += amount;
    if (p.quests[id].count >= need) {
      advance(id);
      settleQuest(id);
    } else toast(`${st.text} (${p.quests[id].count}/${need})`, "quest");
  }
  bump();
}
