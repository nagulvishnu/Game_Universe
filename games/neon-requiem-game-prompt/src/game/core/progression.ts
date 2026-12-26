import { ITEMS, MAX_ARMOR_LEVEL, MAX_WEAPON_LEVEL, RECIPES, SHOPS, WEAPONS, armorUpgradeCost, weaponUpgradeCost, type Cost } from "../data/items";
import { ABILITY_MAP, SKILL_MAP } from "../data/skills";
import { QUESTS, QUEST_MAP, type QuestDef, type Reward } from "../data/story";
import { SPAWN } from "../data/world";
import type { AttrKey, SaveData, WeaponId } from "../types";

export const SAVE_VERSION = 1;
export const MAX_LEVEL = 40;

export function newSave(name = "Vale", appearance?: SaveData["appearance"]): SaveData {
  return {
    version: SAVE_VERSION,
    name,
    appearance: appearance ?? { hair: 0, hairColor: "#e8ecff", eyeColor: "#4ff2ff", outfit: 0, armorStyle: 1, accessory: 1, weaponSkin: 0, energyColor: "#4ff2ff" },
    level: 1,
    xp: 0,
    attrPoints: 0,
    skillPoints: 1,
    attributes: { health: 0, energy: 0, stamina: 0, attack: 0, defense: 0, critChance: 0, critDamage: 0, speed: 0, power: 0, recovery: 0 },
    skills: [],
    inventory: { medgel: 3, cell: 2, jacket: 1, scrap: 4 },
    weapons: ["katana"],
    equippedWeapon: "katana",
    weaponLevels: {},
    weaponMods: {},
    armor: ["jacket"],
    armorLevels: {},
    equippedArmor: "jacket",
    implants: [],
    equippedAbility: "bolt",
    wheel: ["bolt", "qdash"],
    currency: { credits: 200, shards: 0, scrip: 0 },
    quests: { m1: { stage: 0, count: 0, done: false, seen: [] } },
    trackedQuest: "m1",
    flags: {},
    relations: { mara: 0, orchid: 0, lyra: 0, ren: 0 },
    discovered: ["neon"],
    opened: [],
    logs: [],
    bosses: [],
    terminals: ["t_neon"],
    trials: {},
    playtime: 0,
    position: [...SPAWN],
    timeOfDay: 0.8,
    ending: "",
  };
}

export interface Stats {
  maxHealth: number;
  maxEnergy: number;
  maxStamina: number;
  attack: number;
  defense: number;
  critChance: number;
  critDamage: number;
  speed: number;
  power: number;
  recovery: number;
}

export const ATTR_INFO: { key: AttrKey; label: string; per: string }[] = [
  { key: "health", label: "Health", per: "+20 HP" },
  { key: "energy", label: "Energy", per: "+10 energy" },
  { key: "stamina", label: "Stamina", per: "+10 stamina" },
  { key: "attack", label: "Attack", per: "+3 attack" },
  { key: "defense", label: "Defense", per: "+2 defense" },
  { key: "critChance", label: "Critical Chance", per: "+1.5%" },
  { key: "critDamage", label: "Critical Damage", per: "+6%" },
  { key: "speed", label: "Movement Speed", per: "+1.5%" },
  { key: "power", label: "Ability Power", per: "+4%" },
  { key: "recovery", label: "Recovery Rate", per: "+1 /s" },
];

export function computeStats(s: SaveData): Stats {
  const a = s.attributes;
  const stats: Stats = {
    maxHealth: 200 + (s.level - 1) * 14 + a.health * 20,
    maxEnergy: 100 + (s.level - 1) * 3 + a.energy * 10,
    maxStamina: 100 + a.stamina * 10,
    attack: 10 + (s.level - 1) * 2 + a.attack * 3,
    defense: 2 + (s.level - 1) + a.defense * 2,
    critChance: 5 + a.critChance * 1.5,
    critDamage: 150 + a.critDamage * 6,
    speed: 100 + a.speed * 1.5,
    power: 100 + a.power * 4 + (s.level - 1) * 2,
    recovery: 8 + a.recovery,
  };
  const gear = [s.equippedArmor, ...s.implants];
  for (const id of gear) {
    const b = ITEMS[id]?.bonus;
    if (!b) continue;
    const mult = 1 + 0.25 * (s.armorLevels[id] ?? 0);
    stats.maxHealth += (b.health ?? 0) * mult;
    stats.maxEnergy += (b.energy ?? 0) * mult;
    stats.maxStamina += (b.stamina ?? 0) * mult;
    stats.attack += (b.attack ?? 0) * mult;
    stats.defense += (b.defense ?? 0) * mult;
    stats.speed += (b.speed ?? 0) * mult;
    stats.power += (b.power ?? 0) * mult;
    stats.critChance += (b.critChance ?? 0) * mult;
    stats.critDamage += (b.critDamage ?? 0) * mult;
    stats.recovery += (b.recovery ?? 0) * mult;
  }
  if (s.skills.includes("df_plate")) stats.defense += 8;
  if (s.skills.includes("mo_final")) stats.speed += 15;
  if (s.flags.ren_choice === 2) stats.attack += 12;
  return stats;
}

export function xpForLevel(level: number): number {
  return Math.round(90 + 55 * (level - 1) + 7 * (level - 1) ** 2);
}

/** Returns number of levels gained. */
export function grantXp(s: SaveData, amount: number): number {
  if (s.level >= MAX_LEVEL) return 0;
  s.xp += Math.max(0, Math.round(amount));
  let gained = 0;
  while (s.level < MAX_LEVEL && s.xp >= xpForLevel(s.level)) {
    s.xp -= xpForLevel(s.level);
    s.level++;
    s.attrPoints += 3;
    s.skillPoints += 1;
    gained++;
  }
  return gained;
}

export function spendAttribute(s: SaveData, key: AttrKey): boolean {
  if (s.attrPoints <= 0) return false;
  s.attrPoints--;
  s.attributes[key]++;
  return true;
}

export function skillState(s: SaveData, id: string): "owned" | "available" | "locked" {
  if (s.skills.includes(id)) return "owned";
  const node = SKILL_MAP[id];
  if (!node) return "locked";
  if (node.requires && !s.skills.includes(node.requires)) return "locked";
  if (node.minLevel && s.level < node.minLevel) return "locked";
  return s.skillPoints >= node.cost ? "available" : "locked";
}

export function learnSkill(s: SaveData, id: string): boolean {
  if (skillState(s, id) !== "available") return false;
  s.skillPoints -= SKILL_MAP[id].cost;
  s.skills.push(id);
  return true;
}

export function abilityUnlocked(s: SaveData, id: string): boolean {
  const a = ABILITY_MAP[id];
  if (!a) return false;
  const u = a.unlock;
  if (u.level && s.level < u.level) return false;
  if (u.skill && !s.skills.includes(u.skill)) return false;
  if (u.flag && !s.flags[u.flag]) return false;
  return true;
}

/** Ability ranks 1..3, bought with skill points. */
export function abilityRank(s: SaveData, id: string): number {
  return 1 + (s.flags[`rank_${id}`] ?? 0);
}
export function upgradeAbility(s: SaveData, id: string): boolean {
  if (!abilityUnlocked(s, id) || abilityRank(s, id) >= 3 || s.skillPoints < 1) return false;
  s.skillPoints--;
  s.flags[`rank_${id}`] = (s.flags[`rank_${id}`] ?? 0) + 1;
  return true;
}

export function toggleWheel(s: SaveData, id: string): boolean {
  if (!abilityUnlocked(s, id)) return false;
  if (s.wheel.includes(id)) {
    if (s.wheel.length <= 1) return false;
    s.wheel = s.wheel.filter((w) => w !== id);
    if (s.equippedAbility === id) s.equippedAbility = s.wheel[0];
    return true;
  }
  if (s.wheel.length >= 8) return false;
  s.wheel.push(id);
  return true;
}

export const count = (s: SaveData, item: string) => s.inventory[item] ?? 0;

export function addItem(s: SaveData, id: string, qty = 1) {
  const def = ITEMS[id];
  if (!def) return;
  s.inventory[id] = Math.max(0, count(s, id) + qty);
  if (s.inventory[id] === 0) delete s.inventory[id];
  if (def.kind === "armor" && qty > 0 && !s.armor.includes(id)) s.armor.push(id);
}

export function canAfford(s: SaveData, cost: Cost): boolean {
  if ((cost.credits ?? 0) > s.currency.credits) return false;
  if ((cost.shards ?? 0) > s.currency.shards) return false;
  if ((cost.scrip ?? 0) > s.currency.scrip) return false;
  return Object.entries(cost.items ?? {}).every(([id, q]) => count(s, id) >= q);
}

export function pay(s: SaveData, cost: Cost): boolean {
  if (!canAfford(s, cost)) return false;
  s.currency.credits -= cost.credits ?? 0;
  s.currency.shards -= cost.shards ?? 0;
  s.currency.scrip -= cost.scrip ?? 0;
  for (const [id, q] of Object.entries(cost.items ?? {})) if (q > 0) addItem(s, id, -q);
  return true;
}

export function upgradeWeapon(s: SaveData, id: WeaponId): boolean {
  const lvl = s.weaponLevels[id] ?? 0;
  if (!s.weapons.includes(id) || lvl >= MAX_WEAPON_LEVEL) return false;
  if (!pay(s, weaponUpgradeCost(lvl))) return false;
  s.weaponLevels[id] = lvl + 1;
  return true;
}

export function upgradeArmor(s: SaveData, id: string): boolean {
  const lvl = s.armorLevels[id] ?? 0;
  const owned = s.armor.includes(id) || s.implants.includes(id);
  if (!owned || lvl >= MAX_ARMOR_LEVEL) return false;
  if (!pay(s, armorUpgradeCost(lvl))) return false;
  s.armorLevels[id] = lvl + 1;
  return true;
}

export function craft(s: SaveData, recipeId: string): boolean {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r || !pay(s, r.cost)) return false;
  addItem(s, r.out, r.qty);
  return true;
}

export function ownsShopEntry(s: SaveData, shop: string, index: number): boolean {
  const e = SHOPS[shop]?.stock[index];
  if (!e) return false;
  if (e.weapon) return s.weapons.includes(e.weapon);
  const kind = ITEMS[e.item!].kind;
  if (kind === "armor" || kind === "cosmetic" || kind === "implant" || kind === "mod") return count(s, e.item!) > 0 || s.implants.includes(e.item!);
  return false;
}

export function buy(s: SaveData, shop: string, index: number): boolean {
  const e = SHOPS[shop]?.stock[index];
  if (!e || ownsShopEntry(s, shop, index)) return false;
  if (!pay(s, { [e.currency]: e.price })) return false;
  if (e.weapon) s.weapons.push(e.weapon);
  else addItem(s, e.item!, 1);
  return true;
}

export function sellPrice(id: string): number {
  return Math.floor((ITEMS[id]?.value ?? 0) * 0.4);
}

export function sell(s: SaveData, id: string): boolean {
  const def = ITEMS[id];
  if (!def || count(s, id) <= 0 || def.kind === "quest" || def.kind === "cosmetic") return false;
  if (s.equippedArmor === id) return false;
  const price = sellPrice(id);
  if (price <= 0) return false;
  addItem(s, id, -1);
  if (def.kind === "armor" && count(s, id) === 0) s.armor = s.armor.filter((a) => a !== id);
  s.currency.credits += price;
  return true;
}

export function installImplant(s: SaveData, id: string): boolean {
  if (s.implants.includes(id)) {
    s.implants = s.implants.filter((x) => x !== id);
    addItem(s, id, 1);
    return true;
  }
  if (s.implants.length >= 3 || count(s, id) <= 0) return false;
  addItem(s, id, -1);
  s.implants.push(id);
  return true;
}

// ---------------- quests ----------------

export interface QuestEvent {
  type: "started" | "advanced" | "completed" | "talk";
  quest: QuestDef;
  talk?: string;
  levels?: number;
}

export function startQuest(s: SaveData, id: string): QuestEvent[] {
  const q = QUEST_MAP[id];
  if (!q || s.quests[id]) return [];
  s.quests[id] = { stage: 0, count: 0, done: false, seen: [] };
  if (q.kind === "Main" || !s.trackedQuest || s.quests[s.trackedQuest]?.done) s.trackedQuest = id;
  // items collected before accepting still count
  return [{ type: "started", quest: q }, ...settle(s, q)];
}

export function questAvailable(s: SaveData, q: QuestDef): boolean {
  if (s.quests[q.id]) return false;
  if (q.requires && !s.quests[q.requires]?.done) return false;
  return true;
}

export function grantReward(s: SaveData, r: Reward): number {
  s.currency.credits += r.credits ?? 0;
  s.currency.shards += r.shards ?? 0;
  s.currency.scrip += r.scrip ?? 0;
  for (const [id, q] of Object.entries(r.items ?? {})) addItem(s, id, q);
  if (r.weapon && !s.weapons.includes(r.weapon)) s.weapons.push(r.weapon);
  return grantXp(s, r.xp);
}

function advance(s: SaveData, q: QuestDef): QuestEvent[] {
  const p = s.quests[q.id];
  const stage = q.stages[p.stage];
  const events: QuestEvent[] = [];
  if (stage.talk) events.push({ type: "talk", quest: q, talk: stage.talk });
  p.stage++;
  p.count = 0;
  p.seen = [];
  if (p.stage >= q.stages.length) {
    p.done = true;
    const levels = grantReward(s, q.reward);
    events.push({ type: "completed", quest: q, levels });
    if (q.next) events.push(...startQuest(s, q.next));
    if (s.trackedQuest === q.id) {
      s.trackedQuest = QUESTS.find((x) => s.quests[x.id] && !s.quests[x.id].done)?.id ?? "";
    }
  } else {
    events.push({ type: "advanced", quest: q });
  }
  events.push(...settle(s, q));
  return events;
}

/** Skip through stages already satisfied by earlier world actions. */
function settle(s: SaveData, q: QuestDef): QuestEvent[] {
  const p = s.quests[q.id];
  if (!p || p.done) return [];
  const obj = q.stages[p.stage].obj;
  if (obj.type === "boss" && s.bosses.includes(obj.boss)) return advance(s, q);
  if (obj.type === "interact") {
    p.seen = obj.ids.filter((id) => s.opened.includes(id));
    p.count = p.seen.length;
    if (p.count >= obj.ids.length) return advance(s, q);
  }
  if (obj.type === "trial" && s.trials[obj.id]) return advance(s, q);
  return [];
}

export type GameSignal =
  | { type: "kill"; enemy: string; district: string }
  | { type: "talk"; npc: string }
  | { type: "interact"; id: string }
  | { type: "boss"; boss: string }
  | { type: "trial"; id: string }
  | { type: "arena"; id: string }
  | { type: "position"; pos: { x: number; y: number; z: number } };

export function signalQuests(s: SaveData, sig: GameSignal): QuestEvent[] {
  const events: QuestEvent[] = [];
  for (const q of QUESTS) {
    const p = s.quests[q.id];
    if (!p || p.done) continue;
    const obj = q.stages[p.stage].obj;
    let complete = false;
    if (sig.type === "kill" && obj.type === "kill") {
      if (obj.enemy === "any" || obj.enemy === sig.enemy || obj.enemy === sig.district) {
        p.count++;
        complete = p.count >= obj.count;
      }
    } else if (sig.type === "talk" && obj.type === "talk") {
      complete = obj.npc === sig.npc;
    } else if (sig.type === "talk" && obj.type === "collect" && obj.npc === sig.npc) {
      const cost = { items: obj.items };
      complete = pay(s, cost);
    } else if (sig.type === "interact" && obj.type === "interact") {
      if (obj.ids.includes(sig.id) && !p.seen.includes(sig.id)) {
        p.seen.push(sig.id);
        p.count = p.seen.length;
        complete = p.count >= obj.ids.length;
      }
    } else if (sig.type === "boss" && obj.type === "boss") {
      complete = obj.boss === sig.boss;
    } else if (sig.type === "trial" && obj.type === "trial") {
      complete = obj.id === sig.id;
    } else if (sig.type === "arena" && obj.type === "arena") {
      complete = obj.id === sig.id;
    } else if (sig.type === "position" && obj.type === "reach") {
      const [x, y, z] = obj.pos;
      complete = Math.hypot(sig.pos.x - x, sig.pos.y - y, sig.pos.z - z) < obj.radius;
    }
    if (complete) events.push(...advance(s, q));
  }
  return events;
}

export function weaponDamage(s: SaveData, id: WeaponId): number {
  const base = WEAPONS[id].damage;
  return base * (1 + 0.22 * (s.weaponLevels[id] ?? 0)) * (1 + computeStats(s).attack / 45);
}
