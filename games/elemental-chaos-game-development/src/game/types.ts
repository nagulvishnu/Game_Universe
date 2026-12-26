// Core shared types for ELEMENTAL CHAOS. No React / rendering imports allowed here.

export type StatusId =
  | "burn" | "wet" | "freeze" | "slow" | "shock" | "root" | "poison" | "curse" | "stun"
  | "armorBreak" | "blind" | "marked" | "timeSlow" | "haste" | "regen" | "empowered" | "stealth";

export const STATUS_INFO: Record<StatusId, { name: string; color: string; icon: string; debuff: boolean }> = {
  burn: { name: "Burning", color: "#ff6a2b", icon: "🔥", debuff: true },
  wet: { name: "Soaked", color: "#3aa0ff", icon: "💧", debuff: true },
  freeze: { name: "Frozen", color: "#9fe8ff", icon: "❄", debuff: true },
  slow: { name: "Slowed", color: "#7fb3d5", icon: "🐌", debuff: true },
  shock: { name: "Paralyzed", color: "#ffe94a", icon: "⚡", debuff: true },
  root: { name: "Rooted", color: "#4bbf5a", icon: "🌿", debuff: true },
  poison: { name: "Poisoned", color: "#9be22b", icon: "☠", debuff: true },
  curse: { name: "Cursed", color: "#8a3dd6", icon: "☾", debuff: true },
  stun: { name: "Stunned", color: "#e6e6e6", icon: "✸", debuff: true },
  armorBreak: { name: "Armor Broken", color: "#b08968", icon: "🛡", debuff: true },
  blind: { name: "Blinded", color: "#d8d8c0", icon: "◌", debuff: true },
  marked: { name: "Marked", color: "#ff7bf0", icon: "◎", debuff: true },
  timeSlow: { name: "Time Slowed", color: "#79ffd8", icon: "⌛", debuff: true },
  haste: { name: "Hasted", color: "#b6ff5e", icon: "»", debuff: false },
  regen: { name: "Regenerating", color: "#63e08a", icon: "✚", debuff: false },
  empowered: { name: "Empowered", color: "#ff9dfc", icon: "✦", debuff: false },
  stealth: { name: "Veiled", color: "#6b5b95", icon: "◐", debuff: false },
};

export type SpellKind =
  | "bolt" | "lob" | "beam" | "nova" | "cone" | "shield" | "trap" | "zone" | "dash" | "summon" | "wall";
export type SpellSlot = "primary" | "alt" | "aoe" | "utility" | "ultimate";
export const SLOTS: SpellSlot[] = ["primary", "alt", "aoe", "utility", "ultimate"];

export interface StatusApp {
  id: StatusId;
  dur: number;
  power?: number;
  chance?: number;
}

export interface Spell {
  id: string;
  name: string;
  kind: SpellKind;
  category: string;
  color: string;
  color2: string;
  tags: string[]; // base element tags used for elemental interactions
  cost: number;
  cd: number;
  damage: number; // multiplier
  speed: number;
  range: number;
  radius: number; // explosion / area radius
  size: number; // projectile hit radius + visual scale
  count: number;
  spread: number; // degrees
  charge: number; // seconds of charge time (hold) – 0 = instant
  pierce: number;
  bounce: number;
  homing: number;
  chain: number;
  arc: number; // gravity on projectile
  knockback: number;
  pull: number;
  duration: number;
  tick: number;
  status: StatusApp[];
  heal: number;
  shield: number;
  leech: number;
  dashDist: number;
  blink: boolean;
  summon: string;
  reflect: boolean;
  deflect: boolean;
  cleanse: boolean;
  rain: boolean;
  slowField: number; // time scale applied to everything inside zone (not owner)
  rewind: boolean;
  selfStatus: StatusApp[];
  ultimate: boolean;
  desc: string;
}

export type SpellInit = Partial<Spell> & Pick<Spell, "id" | "name" | "kind" | "color" | "tags">;

export function mkSpell(s: SpellInit): Spell {
  return {
    category: s.kind,
    color2: s.color,
    cost: 10,
    cd: 3,
    damage: 1,
    speed: 40,
    range: 40,
    radius: 0,
    size: 0.35,
    count: 1,
    spread: 0,
    charge: 0,
    pierce: 0,
    bounce: 0,
    homing: 0,
    chain: 0,
    arc: 0,
    knockback: 0,
    pull: 0,
    duration: 0,
    tick: 0.5,
    status: [],
    heal: 0,
    shield: 0,
    leech: 0,
    dashDist: 0,
    blink: false,
    summon: "",
    reflect: false,
    deflect: false,
    cleanse: false,
    rain: false,
    slowField: 0,
    rewind: false,
    selfStatus: [],
    ultimate: false,
    desc: "",
    ...s,
  };
}

export type AttrId =
  | "health" | "mana" | "attack" | "defense" | "spellPower" | "critChance" | "critDamage"
  | "moveSpeed" | "cdr" | "mastery";

export const ATTR_INFO: Record<AttrId, { name: string; per: number; unit: string; cap: number; desc: string }> = {
  health: { name: "Health", per: 14, unit: "HP", cap: 30, desc: "Maximum hit points." },
  mana: { name: "Mana", per: 9, unit: "MP", cap: 30, desc: "Maximum mana pool." },
  attack: { name: "Attack", per: 1.5, unit: "", cap: 30, desc: "Raw damage of all spells." },
  defense: { name: "Defense", per: 1.5, unit: "", cap: 30, desc: "Reduces incoming damage." },
  spellPower: { name: "Spell Power", per: 2.5, unit: "%", cap: 30, desc: "Amplifies spell damage & effects." },
  critChance: { name: "Critical Chance", per: 0.8, unit: "%", cap: 25, desc: "Chance for critical hits." },
  critDamage: { name: "Critical Damage", per: 4, unit: "%", cap: 25, desc: "Bonus damage on crits." },
  moveSpeed: { name: "Movement Speed", per: 0.12, unit: "", cap: 20, desc: "Run speed." },
  cdr: { name: "Cooldown Reduction", per: 0.6, unit: "%", cap: 25, desc: "Spells recharge faster (max 40%)." },
  mastery: { name: "Elemental Mastery", per: 1, unit: "", cap: 30, desc: "More mastery XP and mastery damage." },
};
export const ATTR_IDS = Object.keys(ATTR_INFO) as AttrId[];

export interface ElementDef {
  id: string;
  name: string;
  generation: number;
  color: string;
  color2: string;
  icon: string;
  theme: string;
  role: string;
  desc: string;
  statuses: StatusId[];
  tags: string[];
  kit: Record<SpellSlot, Spell>;
  upgrades: string[]; // names of mastery milestone upgrades
}

export interface CombatStats {
  maxHp: number;
  maxMana: number;
  attack: number;
  defense: number;
  spellPower: number;
  critChance: number;
  critDamage: number;
  moveSpeed: number;
  cdr: number;
  mastery: number;
}

export type Quality = "low" | "medium" | "high";
