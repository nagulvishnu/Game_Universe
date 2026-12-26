import type { Element, GearItem, GearSlot, Profile, Rarity, WeaponId } from '../types';
import { WEAPONS, WEAPON_IDS, ELEMENT_IDS } from '../data/combat';
import { ITEMS, makeGear, newUid, RECIPES, SKILL_GARDEN, RARITY_MULT } from '../data/items';
import { SAVE_VERSION } from '../core/save';

export function newProfile(): Profile {
  const weapons = Object.fromEntries(WEAPON_IDS.map((w) => [w, { owned: w === 'sword' || w === 'bow' || w === 'staff', level: 0, mastery: 0, durability: 100 }])) as Profile['weapons'];
  const armor = makeGear('armor', 'common');
  armor.name = 'Surveyor\'s Coat';
  return {
    version: SAVE_VERSION, level: 1, xp: 0, attrPoints: 0, skillPoints: 0,
    attrs: { vigor: 0, might: 0, spirit: 0, agility: 0, fortune: 0 }, skills: [],
    weapons, weapon: 'sword', element: 'fire', elements: ['fire', 'wind'],
    gear: [armor], equipped: { armor: armor.uid },
    inv: { potion: 4, elixir: 1, herb: 2 }, storage: {}, gold: 60,
    quests: { prologue: { step: 0, count: 0, done: false } }, tracked: 'prologue',
    flags: {}, bosses: [], discovered: ['Hearthglen'], waystones: ['ws_verdant'], opened: [], records: [],
    bestiary: {}, bossLog: {}, pos: [0, 2, 12], checkpoint: 'ws_verdant', time: 9, resolve: 0, playTime: 0,
  };
}

/** A strong sandbox loadout for the non-story modes. */
export function modeProfile(base?: Profile | null, level = 14): Profile {
  const p: Profile = base ? JSON.parse(JSON.stringify(base)) : newProfile();
  if (p.level < level) {
    p.level = level;
    p.xp = 0;
    p.attrs = { vigor: 6, might: 7, spirit: 4, agility: 3, fortune: 2 };
    p.skills = ['w1', 'm1', 'd1', 'a1', 'a2', 'c1', 's1'];
    const set: [GearSlot, Rarity][] = [['armor', 'rare'], ['helmet', 'rare'], ['gloves', 'rare'], ['boots', 'rare']];
    for (const [s, r] of set) { const g = makeGear(s, r, level); p.gear.push(g); p.equipped[s] = g.uid; }
  }
  WEAPON_IDS.forEach((w) => { p.weapons[w].owned = true; p.weapons[w].level = Math.max(p.weapons[w].level, Math.floor(level / 5)); p.weapons[w].durability = 100; });
  p.elements = [...ELEMENT_IDS];
  p.inv = { ...p.inv, potion: Math.max(5, p.inv.potion ?? 0), elixir: Math.max(3, p.inv.elixir ?? 0), heat_charm: 1 };
  return p;
}

export const has = (p: Profile, node: string) => p.skills.includes(node);
export const equippedGear = (p: Profile) => Object.values(p.equipped).map((id) => p.gear.find((g) => g.uid === id)).filter(Boolean) as GearItem[];

export interface Stats {
  maxHp: number; maxMana: number; maxStamina: number; attack: number; defense: number; luck: number;
  crit: number; critDmg: number; speed: number; skillPower: number; heatProof: boolean;
}

export function computeStats(p: Profile): Stats {
  let atk = 0, def = 0, hp = 0, crit = 0, luck = 0, speed = 0, heat = 0;
  for (const g of equippedGear(p)) {
    const f = g.durability <= 0 ? 0.3 : 1;
    const up = 1 + g.level * 0.15;
    atk += g.atk * up * f; def += g.def * up * f; hp += g.hp * up * f; crit += g.crit * f; luck += g.luck * f; speed += g.speed; heat += g.heat;
  }
  const a = p.attrs;
  return {
    maxHp: Math.round(150 + p.level * 14 + a.vigor * 18 + hp + (has(p, 's1') ? 60 : 0)),
    maxMana: Math.round(80 + p.level * 3 + a.spirit * 8 + (has(p, 'm2') ? 30 : 0)),
    maxStamina: Math.round(100 + a.agility * 4 + a.vigor * 2),
    attack: Math.round(10 + p.level * 2 + a.might * 3 + atk),
    defense: Math.round(4 + p.level * 1.2 + a.vigor + def + (has(p, 'd1') ? 12 : 0)),
    luck: Math.round(a.fortune * 3 + luck),
    crit: Math.min(75, 5 + a.fortune * 1.2 + a.agility * 0.5 + crit + (has(p, 'c1') ? 8 : 0)),
    critDmg: 1.6 + a.fortune * 0.02 + (has(p, 'c2') ? 0.4 : 0),
    speed: (1 + speed + a.agility * 0.006) * (has(p, 'a1') ? 1.1 : 1),
    skillPower: 1 + a.spirit * 0.035 + (has(p, 'm1') ? 0.15 : 0),
    heatProof: heat > 0 || (p.inv.heat_charm ?? 0) > 0,
  };
}

export function weaponPower(p: Profile, w: WeaponId = p.weapon) {
  const st = p.weapons[w];
  const broken = st.durability <= 0 ? 0.4 : 1;
  return WEAPONS[w].atk * (1 + st.level * 0.16) * (1 + Math.min(10, Math.floor(st.mastery / 60)) * 0.025) * broken * (has(p, 'w1') ? 1.1 : 1);
}

export const xpToNext = (level: number) => Math.round(90 + Math.pow(level, 1.65) * 45);
export const MAX_LEVEL = 40;

/** Returns how many levels were gained. */
export function addXp(p: Profile, amount: number) {
  p.xp += Math.round(amount);
  let gained = 0;
  while (p.level < MAX_LEVEL && p.xp >= xpToNext(p.level)) {
    p.xp -= xpToNext(p.level);
    p.level++;
    p.attrPoints += 3;
    p.skillPoints += 1;
    gained++;
  }
  return gained;
}

export function addItem(p: Profile, id: string, n = 1) {
  p.inv[id] = (p.inv[id] ?? 0) + n;
  if (p.inv[id] <= 0) delete p.inv[id];
}

/** Grants a reward entry; returns a human readable line. */
export function grant(p: Profile, id: string, n: number): string {
  if (id === 'gold') { p.gold += n; return `${n} gold`; }
  if (id.startsWith('gear_')) {
    const rarity = id.slice(5) as Rarity;
    const slots: GearSlot[] = ['armor', 'helmet', 'gloves', 'boots', 'accessory', 'relic'];
    const g = makeGear(slots[Math.floor(Math.random() * slots.length)], rarity, p.level);
    p.gear.push(g);
    return g.name;
  }
  addItem(p, id, n);
  return `${ITEMS[id]?.name ?? id}${n > 1 ? ' ×' + n : ''}`;
}

export function canLearn(p: Profile, node: string) {
  if (p.skillPoints < 1 || has(p, node)) return false;
  for (const b of SKILL_GARDEN) {
    const i = b.nodes.findIndex((n) => n.id === node);
    if (i >= 0) return i === 0 || has(p, b.nodes[i - 1].id);
  }
  return false;
}
export function learn(p: Profile, node: string) {
  if (!canLearn(p, node)) return false;
  p.skills.push(node);
  p.skillPoints--;
  return true;
}

export function spendAttr(p: Profile, key: keyof Profile['attrs']) {
  if (p.attrPoints < 1) return false;
  p.attrs[key]++;
  p.attrPoints--;
  return true;
}

export const canAfford = (p: Profile, cost: [string, number][], gold: number) => p.gold >= gold && cost.every(([i, n]) => (p.inv[i] ?? 0) >= n);
function pay(p: Profile, cost: [string, number][], gold: number) {
  p.gold -= gold;
  cost.forEach(([i, n]) => addItem(p, i, -n));
}

export function craft(p: Profile, recipeId: string): string | null {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r || !canAfford(p, r.cost, r.gold)) return null;
  pay(p, r.cost, r.gold);
  if (r.out.startsWith('gear:')) {
    const [, slot, rarity] = r.out.split(':') as [string, GearSlot, Rarity];
    const g = makeGear(slot, rarity, p.level);
    p.gear.push(g);
    return g.name;
  }
  addItem(p, r.out, r.qty);
  return ITEMS[r.out].name;
}

export function weaponUpgradeCost(level: number): { cost: [string, number][]; gold: number } {
  const cost: [string, number][] = [['ore', 3 + level * 2]];
  if (level >= 3) cost.push(['starmetal', level - 2]);
  if (level >= 7) cost.push(['corestone', level - 6]);
  return { cost, gold: 40 + level * level * 35 };
}
export function upgradeWeapon(p: Profile, w: WeaponId) {
  const st = p.weapons[w];
  const c = weaponUpgradeCost(st.level);
  if (!st.owned || st.level >= 10 || !canAfford(p, c.cost, c.gold)) return false;
  pay(p, c.cost, c.gold);
  st.level++;
  return true;
}

export const ENCHANT_MATERIAL: Record<Element, string> = { fire: 'ember', ice: 'frostshard', lightning: 'pearl', wind: 'feather', shadow: 'essence', light: 'stardust' };
export function enchantWeapon(p: Profile, w: WeaponId, e: Element) {
  const cost: [string, number][] = [[ENCHANT_MATERIAL[e], 2]];
  if (!p.weapons[w].owned || !p.elements.includes(e) || !canAfford(p, cost, 100)) return false;
  pay(p, cost, 100);
  p.weapons[w].enchant = e;
  return true;
}

export const gearUpgradeCost = (g: GearItem) => ({ cost: [['ore', 2 + g.level * 2], ...(g.level >= 2 ? [['starmetal', g.level - 1]] : [])] as [string, number][], gold: Math.round((30 + g.level * 60) * RARITY_MULT[g.rarity]) });
export function upgradeGear(p: Profile, uid: string) {
  const g = p.gear.find((x) => x.uid === uid);
  if (!g || g.level >= 5) return false;
  const c = gearUpgradeCost(g);
  if (!canAfford(p, c.cost, c.gold)) return false;
  pay(p, c.cost, c.gold);
  g.level++;
  return true;
}

export function repairCost(p: Profile) {
  let missing = 0;
  WEAPON_IDS.forEach((w) => { if (p.weapons[w].owned) missing += 100 - p.weapons[w].durability; });
  p.gear.forEach((g) => (missing += 100 - g.durability));
  return Math.ceil(missing * 0.6);
}
export function repairAll(p: Profile) {
  const c = repairCost(p);
  if (p.gold < c) return false;
  p.gold -= c;
  WEAPON_IDS.forEach((w) => (p.weapons[w].durability = 100));
  p.gear.forEach((g) => (g.durability = 100));
  return true;
}

export const gearSellValue = (g: GearItem) => Math.round(20 * RARITY_MULT[g.rarity] * (1 + g.level));

export function cloneGear(g: Omit<GearItem, 'uid' | 'level' | 'durability' | 'speed' | 'heat'> & { heat?: number }): GearItem {
  return { ...g, uid: newUid(), level: 0, durability: 100, speed: g.slot === 'boots' ? 0.08 : 0, heat: g.heat ?? 0 };
}

/** Death penalty: lose a fifth of crafting materials and a tenth of gold. */
export function deathPenalty(p: Profile) {
  const lost: string[] = [];
  if (!has(p, 's4')) {
    for (const [id, n] of Object.entries(p.inv)) {
      if (ITEMS[id]?.type !== 'material') continue;
      const l = Math.floor(n * 0.2);
      if (l > 0) { addItem(p, id, -l); lost.push(`${ITEMS[id].name} ×${l}`); }
    }
  }
  const g = Math.floor(p.gold * 0.1);
  p.gold -= g;
  if (g) lost.push(`${g} gold`);
  return lost;
}
