import { ABILITIES, FUSIONS, PASSIVES, SKILL_COST, TIER_REQ, ELEMENTS, abilitiesOf, type AbilityDef, type Branch, type Element, type Mods } from "../data/elements";
import { ITEMS, RECIPES, ENCHANT_COST, WEAPON_TYPES, type WeaponType, type Slot, type StatBonus } from "../data/items";

export const ATTRS = ["vitality", "strength", "defense", "intelligence", "wisdom", "agility", "endurance", "luck", "precision"] as const;
export type Attr = (typeof ATTRS)[number];
export const ATTR_INFO: Record<Attr, string> = {
  vitality: "Maximum HP and HP regeneration", strength: "Physical and heavy weapon damage", defense: "Physical damage reduction and guarding",
  intelligence: "Magic damage, spell effectiveness, cooldowns", wisdom: "Maximum mana and mana regeneration", agility: "Attack speed and movement",
  endurance: "Maximum stamina, regeneration, status resistance", luck: "Critical chance and rare drops", precision: "Ranged accuracy and critical damage",
};

export interface ItemInst { uid: string; id: string; qty: number; up: number; ench?: Element; dur: number }
export interface Loadout { actives: (string | null)[]; ultimate: string | null; technique: string; passives: (string | null)[]; weapon: WeaponType }
export interface Build extends Loadout { name: string }

export interface Character {
  name: string; level: number; xp: number; attrPts: number; skillPts: number; gold: number;
  attrs: Record<Attr, number>;
  skills: Record<string, { xp: number; mastery: number; rank: number; branch?: number }>;
  passives: Record<string, number>;
  techniques: string[];
  elements: Record<Element, { xp: number; level: number; uses: number }>;
  weapons: Record<WeaponType, { xp: number; level: number }>;
  inventory: ItemInst[]; storage: ItemInst[];
  equip: Partial<Record<Slot | "accessory2", string>>;
  weaponEquip: Partial<Record<WeaponType, string>>;
  loadout: Loadout; builds: Build[];
  quests: { active: Record<string, { step: number; count: number }>; done: string[]; tracked: string };
  flags: string[]; discovered: string[]; chests: string[]; temples: string[]; lore: string[]; recipes: string[];
  bosses: Record<string, { kills: number; best: number; first: string }>;
  bestiary: Record<string, { kills: number; first: string }>;
  records: { survival: number; bossRush: number; trials: Record<string, number>; expeditions: number; dungeons: number; hunts: string[] };
  stats: { kills: number; deaths: number; playtime: number; damage: number };
  pos: { x: number; z: number }; checkpoint: { x: number; z: number; name: string }; time: number;
  ending?: string; freeRoam?: boolean;
}

export interface Technique { id: string; name: string; desc: string; sp: number; level: number; cd: number; slot: boolean; icon: string }
export const TECHNIQUES: Technique[] = [
  { id: "weaponskill", name: "Weapon Skill", desc: "Your current weapon's signature skill.", sp: 0, level: 1, cd: 0, slot: true, icon: "⚔️" },
  { id: "infusion", name: "Elemental Infusion", desc: "Weapon attacks carry your first ability's element for 20s.", sp: 2, level: 4, cd: 30, slot: true, icon: "🔆" },
  { id: "leap", name: "Meteor Leap", desc: "Leap forward and crash down.", sp: 2, level: 8, cd: 9, slot: true, icon: "⤵️" },
  { id: "warcry", name: "Sealbearer's Roar", desc: "+30% damage for 10s and stagger nearby foes.", sp: 3, level: 14, cd: 28, slot: true, icon: "📣" },
  { id: "doublejump", name: "Double Jump", desc: "Mobility: jump again in midair.", sp: 1, level: 3, cd: 0, slot: false, icon: "⏫" },
  { id: "swiftclimb", name: "Sure Grip", desc: "Mobility: climbing costs 50% less stamina and is faster.", sp: 1, level: 5, cd: 0, slot: false, icon: "🧗" },
  { id: "mount", name: "Spirit Stag Mount", desc: "Mobility: call a mount with H outside combat.", sp: 1, level: 6, cd: 0, slot: false, icon: "🦌" },
  { id: "parrymaster", name: "Perfect Guard", desc: "Defence: longer parry window; parries restore mana.", sp: 2, level: 7, cd: 0, slot: false, icon: "🛡️" },
  { id: "phantomstep", name: "Phantom Step", desc: "Defence: dodges last longer and leave you invulnerable.", sp: 2, level: 10, cd: 0, slot: false, icon: "👣" },
  { id: "gills", name: "Deep Breath", desc: "Mobility: triple underwater breath and swim faster.", sp: 1, level: 4, cd: 0, slot: false, icon: "🫧" },
];

let uidN = 0;
export const newUid = () => `${Date.now().toString(36)}-${(uidN++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function newCharacter(): Character {
  const attrs = Object.fromEntries(ATTRS.map((a) => [a, 5])) as Record<Attr, number>;
  const c: Character = {
    name: "Sealbearer", level: 1, xp: 0, attrPts: 0, skillPts: 1, gold: 120, attrs, skills: {}, passives: {}, techniques: ["weaponskill"],
    elements: Object.fromEntries(ELEMENTS.map((e) => [e, { xp: 0, level: 1, uses: 0 }])) as Character["elements"],
    weapons: Object.fromEntries(WEAPON_TYPES.map((w) => [w, { xp: 0, level: 1 }])) as Character["weapons"],
    inventory: [], storage: [], equip: {}, weaponEquip: {},
    loadout: { actives: [null, null, null, null], ultimate: null, technique: "weaponskill", passives: [null, null, null, null, null, null], weapon: "sword" },
    builds: [], quests: { active: { m0: { step: 0, count: 0 } }, done: [], tracked: "m0" },
    flags: [], discovered: ["v_verdant"], chests: [], temples: [], lore: [], recipes: [], bosses: {}, bestiary: {},
    records: { survival: 0, bossRush: 0, trials: {}, expeditions: 0, dungeons: 0, hunts: [] },
    stats: { kills: 0, deaths: 0, playtime: 0, damage: 0 }, pos: { x: 4, z: 10 }, checkpoint: { x: 4, z: 10, name: "Willowmere" }, time: 0.32,
  };
  for (const w of WEAPON_TYPES) { const it = addItem(c, `${w}_1`, 1)!; c.weaponEquip[w] = it.uid; }
  c.equip.armor = addItem(c, "leather_armor", 1)!.uid;
  c.equip.boots = addItem(c, "leather_boots", 1)!.uid;
  c.equip.relic = addItem(c, "relic_eight", 1)!.uid;
  addItem(c, "potion", 4); addItem(c, "ether", 2);
  return c;
}

/** Optional fast-start for players who want the end-game toolkit immediately. */
export function ascend(c: Character) {
  c.level = 35; c.attrPts = 40; c.skillPts = 30; c.gold = 20000;
  for (const a of ATTRS) c.attrs[a] = 12;
  for (const e of ELEMENTS) {
    c.elements[e].level = 12;
    for (const a of abilitiesOf(e)) c.skills[a.id] = { xp: 0, mastery: 5, rank: 1 };
  }
  for (const w of WEAPON_TYPES) c.weapons[w].level = 6;
  c.techniques = TECHNIQUES.map((t) => t.id);
  c.loadout.actives = ["fireball", "frostnova", "chainlightning", "shadowdash"];
  c.loadout.ultimate = "cataclysm";
  addItem(c, "grandpotion", 8); addItem(c, "ether", 10); addItem(c, "mythril", 10); addItem(c, "dragoncore", 1);
  for (const id of ["ancient_armor", "ancient_helmet", "ancient_gloves", "ancient_boots"]) { const it = addItem(c, id, 1)!; c.equip[ITEMS[id].slot!] = it.uid; }
  for (const w of WEAPON_TYPES) { const it = addItem(c, `${w}_2`, 1)!; c.weaponEquip[w] = it.uid; }
}

/* ───── Inventory ───── */
export const stackable = (id: string) => ["material", "consumable", "treasure", "quest"].includes(ITEMS[id].cat);
export function addItem(c: Character, id: string, qty = 1): ItemInst | null {
  if (!ITEMS[id]) return null;
  if (stackable(id)) {
    const ex = c.inventory.find((i) => i.id === id);
    if (ex) { ex.qty += qty; return ex; }
  }
  const it: ItemInst = { uid: newUid(), id, qty: stackable(id) ? qty : 1, up: 0, dur: 100 };
  c.inventory.push(it);
  return it;
}
export const countItem = (c: Character, id: string) => c.inventory.filter((i) => i.id === id).reduce((n, i) => n + i.qty, 0);
export function removeItem(c: Character, id: string, qty: number): boolean {
  if (countItem(c, id) < qty) return false;
  let left = qty;
  for (const it of [...c.inventory].filter((i) => i.id === id && !isEquipped(c, i.uid))) {
    const n = Math.min(left, it.qty); it.qty -= n; left -= n;
    if (it.qty <= 0) c.inventory.splice(c.inventory.indexOf(it), 1);
    if (!left) break;
  }
  return left === 0;
}
export const getItem = (c: Character, uid?: string) => (uid ? c.inventory.find((i) => i.uid === uid) : undefined);
export const isEquipped = (c: Character, uid: string) => Object.values(c.equip).includes(uid) || Object.values(c.weaponEquip).includes(uid);

export function equipItem(c: Character, uid: string) {
  const it = getItem(c, uid); if (!it) return;
  const d = ITEMS[it.id];
  if (d.weapon) { c.weaponEquip[d.weapon] = uid; c.loadout.weapon = d.weapon; return; }
  if (!d.slot) return;
  if (d.slot === "accessory") {
    if (c.equip.accessory === uid || c.equip.accessory2 === uid) return;
    if (!c.equip.accessory) c.equip.accessory = uid; else if (!c.equip.accessory2) c.equip.accessory2 = uid; else c.equip.accessory = uid;
  } else c.equip[d.slot] = uid;
}

/* ───── Derived stats ───── */
export function passiveRank(c: Character, id: string) {
  return c.loadout.passives.includes(id) ? c.passives[id] || 0 : 0;
}

export function derived(c: Character) {
  const bonus: Required<Omit<StatBonus, "elementDmg">> & { elementDmg: Partial<Record<Element, number>> } = { hp: 0, mp: 0, stamina: 0, strength: 0, defense: 0, intelligence: 0, agility: 0, luck: 0, precision: 0, crit: 0, critDmg: 0, speed: 0, cdr: 0, res: 0, lifesteal: 0, elementDmg: {} };
  for (const uid of Object.values(c.equip)) {
    const it = getItem(c, uid); if (!it) continue;
    const s = ITEMS[it.id].stats; if (!s) continue;
    const m = 1 + it.up * 0.1;
    for (const [k, v] of Object.entries(s)) {
      if (k === "elementDmg") for (const [e, x] of Object.entries(v as object)) bonus.elementDmg[e as Element] = (bonus.elementDmg[e as Element] || 0) + (x as number) * m;
      else (bonus as unknown as Record<string, number>)[k] += (v as number) * (k === "crit" || k === "cdr" ? 1 : m);
    }
    if (it.ench) bonus.elementDmg[it.ench] = (bonus.elementDmg[it.ench] || 0) + 0.08;
  }
  const w = getItem(c, c.weaponEquip[c.loadout.weapon]);
  const ws = w && ITEMS[w.id].stats;
  if (ws) { bonus.crit += ws.crit || 0; bonus.critDmg += ws.critDmg || 0; bonus.cdr += ws.cdr || 0; bonus.lifesteal += ws.lifesteal || 0; for (const [e, x] of Object.entries(ws.elementDmg || {})) bonus.elementDmg[e as Element] = (bonus.elementDmg[e as Element] || 0) + x; }
  const P = (id: string) => passiveRank(c, id);
  const a = (k: Attr) => c.attrs[k];
  const str = a("strength") + bonus.strength, def = a("defense") + bonus.defense * 0, int = a("intelligence") + bonus.intelligence, agi = a("agility") + bonus.agility, luck = a("luck") + bonus.luck, prec = a("precision") + bonus.precision;
  const defense = def * 3 + bonus.defense + P("earthDef") * 10 + P("spec_Paladin") * 15;
  const res = (e: Element) => {
    const map: Partial<Record<Element, string>> = { fire: "fireRes", water: "waterRes", ice: "iceRes", lightning: "boltRes", shadow: "shadowRes", light: "lightRes" };
    return Math.min(0.7, a("wisdom") * 0.003 + bonus.res + (map[e] ? P(map[e]!) * 0.15 : 0));
  };
  const elemMult = (e: Element) => {
    let m = 1 + (bonus.elementDmg[e] || 0) + (c.elements[e].level - 1) * 0.015;
    if (e === "fire") m += P("spec_Pyromancer") * 0.2;
    if (e === "water") m += P("spec_Tidecaller") * 0.2;
    if (e === "ice") m += P("iceDmg") * 0.1;
    if (e === "earth") m += P("spec_Geomancer") * 0.15;
    if (e === "lightning") m += P("spec_Thunderlord") * 0.2;
    if (e === "shadow") m += P("spec_Voidweaver") * 0.2;
    if (e === "light") m += P("spec_Seraph") * 0.2;
    return m;
  };
  let maxHp = 180 + a("vitality") * 14 + c.level * 8 + bonus.hp;
  maxHp *= 1 + P("spec_Juggernaut") * 0.2;
  return {
    maxHp: Math.round(maxHp),
    maxMp: Math.round(100 + a("wisdom") * 7 + c.level * 2 + bonus.mp),
    maxStamina: Math.round(100 + a("endurance") * 5 + bonus.stamina),
    hpRegen: 0.4 + a("vitality") * 0.1,
    mpRegen: 3.5 + a("wisdom") * 0.35,
    staminaRegen: 22 + a("endurance") * 0.7,
    physMult: (1 + str * 0.025) * (1 + P("spec_Paladin") * 0.1),
    magicMult: 1 + int * 0.025,
    precMult: 1 + prec * 0.022,
    agiMult: 1 + agi * 0.018 + str * 0.008,
    defense,
    physRes: Math.min(0.75, defense / (defense + 140) + P("physRes") * 0.06),
    crit: Math.min(0.65, 0.05 + luck * 0.004 + prec * 0.001 + bonus.crit + P("critUp") * 0.04),
    critDmg: 1.5 + prec * 0.012 + bonus.critDmg + P("critDmg") * 0.2,
    cdr: Math.min(0.45, int * 0.002 + a("wisdom") * 0.002 + bonus.cdr),
    statusRes: Math.min(0.75, a("endurance") * 0.008 + a("wisdom") * 0.004),
    attackSpeed: 1 + agi * 0.008 + P("haste") * 0.07,
    moveSpeed: 1 + agi * 0.004 + bonus.speed + P("moveUp") * 0.06,
    lifesteal: bonus.lifesteal,
    luck,
    manaEff: 1 - P("waterEff") * 0.07,
    healPower: 1 + P("healPower") * 0.15 + P("lightHeal") * 0.12 + P("spec_Wellkeeper") * 0.25 + int * 0.008,
    protect: P("protect") * 0.05 - P("spec_Pyromancer") * 0.05,
    res, elemMult,
  };
}
export type Derived = ReturnType<typeof derived>;

/* ───── Progression ───── */
export const xpNext = (level: number) => Math.round(40 * Math.pow(level, 1.42) + 60);
export const MAX_LEVEL = 50;
export function gainXp(c: Character, amount: number): number {
  let ups = 0;
  c.xp += Math.round(amount);
  while (c.level < MAX_LEVEL && c.xp >= xpNext(c.level)) {
    c.xp -= xpNext(c.level); c.level++; ups++;
    c.attrPts += 3; c.skillPts += c.level % 5 === 0 ? 2 : 1;
  }
  return ups;
}
export function spendAttr(c: Character, a: Attr, n = 1) { n = Math.min(n, c.attrPts); c.attrs[a] += n; c.attrPts -= n; }
export const respecCost = (c: Character) => 50 + c.level * 15;
export function respecAttrs(c: Character) {
  for (const a of ATTRS) { c.attrPts += c.attrs[a] - 5; c.attrs[a] = 5; }
}
export function respecSkills(c: Character) {
  for (const [id, s] of Object.entries(c.skills)) {
    const d = ABILITIES[id];
    if (s.rank > 1) { c.skillPts += (s.rank - 1) * SKILL_COST[d.tier]; s.rank = 1; }
    s.branch = undefined;
  }
  for (const [id, r] of Object.entries(c.passives)) { const p = PASSIVES.find((x) => x.id === id); if (p) c.skillPts += p.cost * r; }
  c.passives = {}; c.loadout.passives = [null, null, null, null, null, null];
}

export const abilityXpNext = (m: number) => Math.round(24 * Math.pow(m, 1.45));
export const elementXpNext = (l: number) => Math.round(36 * Math.pow(l, 1.35));
export const weaponXpNext = (l: number) => Math.round(50 * Math.pow(l, 1.4));
export const MASTERY_MAX = 10;

export function unlockCheck(c: Character, id: string): string | null {
  const d = ABILITIES[id];
  if (c.skills[id]) return "Already unlocked";
  if (c.elements[d.el].level < TIER_REQ[d.tier]) return `Requires ${d.el} mastery ${TIER_REQ[d.tier]}`;
  if (d.tier > 1 && !abilitiesOf(d.el).some((x) => x.tier === d.tier - 1 && c.skills[x.id])) return `Requires a tier ${d.tier - 1} ${d.el} skill`;
  if (c.skillPts < SKILL_COST[d.tier]) return `Needs ${SKILL_COST[d.tier]} skill points`;
  return null;
}
export function unlockAbility(c: Character, id: string) {
  if (unlockCheck(c, id)) return false;
  c.skillPts -= SKILL_COST[ABILITIES[id].tier];
  c.skills[id] = { xp: 0, mastery: 1, rank: 1 };
  autoSlot(c, id);
  return true;
}
export function autoSlot(c: Character, id: string) {
  const d = ABILITIES[id];
  if (d.tier === 4) { if (!c.loadout.ultimate) c.loadout.ultimate = id; return; }
  const i = c.loadout.actives.indexOf(null);
  if (i >= 0 && !c.loadout.actives.includes(id)) c.loadout.actives[i] = id;
}
export function upgradeRank(c: Character, id: string) {
  const s = c.skills[id], d = ABILITIES[id];
  const cost = SKILL_COST[Math.min(d.tier, 3)];
  if (!s || s.rank >= 3 || c.skillPts < cost) return false;
  c.skillPts -= cost; s.rank++; return true;
}
export function learnPassive(c: Character, id: string): string | null {
  const p = PASSIVES.find((x) => x.id === id)!;
  const r = c.passives[id] || 0;
  if (r >= p.max) return "Max rank";
  if (c.elements[p.el].level < p.reqMastery) return `Requires ${p.el} mastery ${p.reqMastery}`;
  if (p.exclusive && PASSIVES.some((x) => x.exclusive === p.exclusive && x.id !== id && c.passives[x.id])) return "Other specialisation chosen";
  if (c.skillPts < p.cost) return "Not enough skill points";
  c.skillPts -= p.cost; c.passives[id] = r + 1;
  if (!c.loadout.passives.includes(id)) { const i = c.loadout.passives.indexOf(null); if (i >= 0) c.loadout.passives[i] = id; }
  return null;
}

export function fusionStatus(c: Character, id: string) {
  const r = FUSIONS.find((f) => f.id === id)!;
  const reqs: { text: string; ok: boolean }[] = [];
  const discovered = !r.source || c.recipes.includes(id) || c.temples.includes(r.source) || c.lore.includes(r.source);
  for (const p of r.parents) {
    if (p.startsWith("weapon:")) { const w = p.slice(7) as WeaponType; reqs.push({ text: `${w} mastery ${r.mastery}`, ok: c.weapons[w].level >= r.mastery }); }
    else reqs.push({ text: `${ABILITIES[p].name} mastery ${r.mastery}`, ok: (c.skills[p]?.mastery || 0) >= r.mastery });
  }
  reqs.push({ text: `Level ${r.level}`, ok: c.level >= r.level });
  reqs.push({ text: `${r.sp} skill points`, ok: c.skillPts >= r.sp });
  for (const [m, n] of Object.entries(r.mats || {})) reqs.push({ text: `${n}× ${ITEMS[m].name}`, ok: countItem(c, m) >= n });
  for (const b of r.bosses || []) reqs.push({ text: `Defeat ${b}`, ok: !!c.bosses[b] });
  return { recipe: r, reqs, discovered, unlocked: !!c.skills[id], can: discovered && !c.skills[id] && reqs.every((x) => x.ok) };
}
export function doFusion(c: Character, id: string) {
  const s = fusionStatus(c, id);
  if (!s.can) return false;
  c.skillPts -= s.recipe.sp;
  for (const [m, n] of Object.entries(s.recipe.mats || {})) removeItem(c, m, n);
  c.skills[id] = { xp: 0, mastery: 1, rank: 1 };
  autoSlot(c, id);
  return true;
}

const BOSS_BRANCH: Partial<Record<Element, { boss: string; name: string; desc: string; mods: Mods }>> = {
  fire: { boss: "inferno", name: "Draconic", desc: "Dragon Core: +25% damage, wider, leaves dragonfire.", mods: { dmgMul: 1.25, radMul: 1.3, zone: 4 } },
  water: { boss: "leviathan", name: "Leviathan", desc: "Leviathan Scale: drags foes and mends you.", mods: { pull: 6, heal: 10, dmgMul: 1.2 } },
  earth: { boss: "elderwood", name: "Titanic", desc: "Titan Heartwood: huge, stunning, armoured.", mods: { radMul: 1.4, stun: 1, dmgMul: 1.15 } },
  ice: { boss: "glacial", name: "Monarch's", desc: "Glacial Heart: freezes and shatters.", mods: { freeze: 2, execute: 0.5, dmgMul: 1.2 } },
  shadow: { boss: "executioner", name: "Executioner's", desc: "Void Heart: executes and grants stealth.", mods: { execute: 1, stealth: 3, dmgMul: 1.15 } },
  light: { boss: "seraph", name: "Seraphic", desc: "Seraph Feather: heals and pierces.", mods: { heal: 15, pierce: 4, dmgMul: 1.2 } },
  wind: { boss: "eclipse", name: "Eclipsed", desc: "Eclipse Shard: doubled and seeking.", mods: { count: 1, homing: 4, echo: 1 } },
  lightning: { boss: "eclipse", name: "Eclipsed", desc: "Eclipse Shard: chains endlessly.", mods: { chain: 4, echo: 1, dmgMul: 1.15 } },
};
/** Evolution branches available to this character, including boss-unlocked ones. */
export function branchesFor(c: Character, id: string): Branch[] {
  const d = ABILITIES[id], extra = BOSS_BRANCH[d.el];
  return extra && c.bosses[extra.boss] && !d.fusion ? [...d.branches, { name: `${extra.name} ${d.name}`, desc: extra.desc, mods: extra.mods }] : d.branches;
}
export interface Effective extends AbilityDef { mastery: number; title: string; m: Mods }
export function effective(c: Character, id: string): Effective {
  const d = ABILITIES[id];
  const s = c.skills[id] || { mastery: 1, rank: 1, xp: 0, branch: undefined };
  const m = s.mastery;
  const mods: Mods = { ...(d.mods || {}) };
  let title = d.name;
  if (m >= 3) title = "Improved " + d.name;
  const br = s.branch !== undefined ? branchesFor(c, id)[s.branch] : undefined;
  if (m >= 5 && br) {
    title = br.name;
    const boost = m >= 8 ? 1.35 : 1;
    for (const [k, v] of Object.entries(br.mods) as [keyof Mods, number][]) {
      const isMul = k.endsWith("Mul");
      if (isMul) mods[k] = (mods[k] || 1) * (v > 1 ? 1 + (v - 1) * boost : v);
      else mods[k] = (mods[k] || 0) + (v > 0 ? v * boost : v);
    }
    if (m >= 8) title = "Ascendant " + br.name;
  }
  const scale = (1 + 0.06 * (m - 1) + (m >= 3 ? 0.1 : 0) + (m >= 10 ? 0.15 : 0)) * (1 + 0.14 * (s.rank - 1)) * (mods.dmgMul || 1);
  const area = (1 + 0.025 * (m - 1)) * (mods.radMul || 1);
  const reach = (1 + 0.02 * (m - 1)) * (mods.rangeMul || 1);
  const dur = (1 + 0.03 * (m - 1)) * (mods.durMul || 1);
  const dv = derived(c);
  const staffCd = c.loadout.weapon === "staff" && c.weapons.staff.level >= 3 ? 0.9 : 1;
  return {
    ...d, mastery: m, title, m: mods,
    dmg: d.dmg * scale,
    radius: (d.radius || 1) * area, range: (d.range ?? 20) * reach, duration: (d.duration || 4) * dur, speed: (d.speed || 30) * (1 + 0.015 * (m - 1)),
    cd: d.cd * (1 - 0.02 * (m - 1)) * (mods.cdMul || 1) * (1 - dv.cdr) * staffCd,
    cost: Math.round(d.cost * (1 - 0.02 * (m - 1)) * (mods.costMul || 1) * dv.manaEff),
    stages: d.stages?.map((st) => ({ ...st, dmg: st.dmg * scale, radius: st.radius !== undefined ? st.radius * area : undefined, range: st.range !== undefined ? st.range * reach : undefined, duration: st.duration !== undefined ? st.duration * dur : undefined })),
  };
}

/* ───── Crafting / forging ───── */
export function canCraft(c: Character, rid: string) {
  const r = RECIPES.find((x) => x.id === rid)!;
  return c.gold >= r.gold && Object.entries(r.needs).every(([m, n]) => countItem(c, m) >= n);
}
export function craft(c: Character, rid: string) {
  if (!canCraft(c, rid)) return false;
  const r = RECIPES.find((x) => x.id === rid)!;
  c.gold -= r.gold;
  for (const [m, n] of Object.entries(r.needs)) removeItem(c, m, n);
  addItem(c, r.out, r.qty);
  return true;
}
export const upgradeCost = (it: ItemInst) => {
  const lvl = it.up + 1;
  const needs: Record<string, number> = { iron: 1 + lvl };
  if (lvl > 4) needs.mythril = Math.ceil((lvl - 4) / 2);
  return { gold: 40 * lvl * lvl, needs };
};
export function upgradeItem(c: Character, uid: string) {
  const it = getItem(c, uid); if (!it || it.up >= 10) return false;
  const cost = upgradeCost(it);
  if (c.gold < cost.gold || !Object.entries(cost.needs).every(([m, n]) => countItem(c, m) >= n)) return false;
  c.gold -= cost.gold; for (const [m, n] of Object.entries(cost.needs)) removeItem(c, m, n);
  it.up++; return true;
}
export function enchantItem(c: Character, uid: string, el: Element) {
  const it = getItem(c, uid); const needs = ENCHANT_COST[el];
  if (!it || c.gold < 100 || !Object.entries(needs).every(([m, n]) => countItem(c, m) >= n)) return false;
  c.gold -= 100; for (const [m, n] of Object.entries(needs)) removeItem(c, m, n);
  it.ench = el; return true;
}
export const repairCost = (c: Character) => c.inventory.reduce((s, i) => s + (ITEMS[i.id].weapon ? Math.ceil((100 - i.dur) * 0.6) : 0), 0);
export function repairAll(c: Character) {
  const cost = repairCost(c);
  if (c.gold < cost) return false;
  c.gold -= cost; c.inventory.forEach((i) => (i.dur = 100)); return true;
}
export const sellPrice = (id: string) => Math.floor(ITEMS[id].price * (ITEMS[id].cat === "treasure" ? 1 : 0.35));
