export type WeaponId = "sword" | "hammer" | "daggers" | "bow" | "staff";
export type SkillId = "whirl" | "frost" | "meteor" | "ult";
export type EnemyKind = "grunt" | "runner" | "brute" | "mage" | "boss";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  icon: string;
  color: number;
  css: string;
  primary: string;
  secondary: string;
  secondaryCd: number;
}

export const WEAPONS: WeaponDef[] = [
  { id: "sword", name: "Dawnblade", icon: "⚔️", color: 0x55ccff, css: "#55ccff", primary: "3-hit combo, spin finisher", secondary: "Crescent Wave", secondaryCd: 3 },
  { id: "hammer", name: "Earthbreaker", icon: "🔨", color: 0xffaa33, css: "#ffaa33", primary: "Crushing swing & slam", secondary: "Leap Slam", secondaryCd: 5 },
  { id: "daggers", name: "Twin Fangs", icon: "🗡️", color: 0xff44aa, css: "#ff44aa", primary: "Rapid 4-hit, high crit", secondary: "Shadow Step", secondaryCd: 2.5 },
  { id: "bow", name: "Stormstring", icon: "🏹", color: 0x77ff77, css: "#77ff77", primary: "Piercing arrows", secondary: "Arrow Volley", secondaryCd: 4 },
  { id: "staff", name: "Embercall", icon: "🔮", color: 0xff6622, css: "#ff6622", primary: "Exploding fireballs", secondary: "Chain Lightning", secondaryCd: 4 },
];

export interface SkillDef {
  id: SkillId;
  key: string;
  name: string;
  icon: string;
  cd: number;
  desc: string;
}

export const SKILLS: SkillDef[] = [
  { id: "whirl", key: "Q", name: "Whirlwind", icon: "🌪️", cd: 8, desc: "Spin and drag foes in" },
  { id: "frost", key: "E", name: "Frost Nova", icon: "❄️", cd: 10, desc: "Freeze nearby enemies" },
  { id: "meteor", key: "R", name: "Meteor", icon: "☄️", cd: 11, desc: "Call fire at your cursor" },
  { id: "ult", key: "F", name: "Blade Storm", icon: "🌟", cd: 0, desc: "Ultimate: needs full rage" },
];

export interface Upgrade {
  id: string;
  name: string;
  icon: string;
  desc: string;
}

export const UPGRADES: Upgrade[] = [
  { id: "power", name: "Titan's Might", icon: "💪", desc: "+20% all damage" },
  { id: "vigor", name: "Vigor", icon: "❤️", desc: "+30 max HP and heal to full" },
  { id: "swift", name: "Swiftness", icon: "👟", desc: "+12% move speed" },
  { id: "haste", name: "Frenzy", icon: "⚡", desc: "+15% attack speed" },
  { id: "focus", name: "Arcane Focus", icon: "⏳", desc: "-15% cooldowns" },
  { id: "leech", name: "Vampirism", icon: "🩸", desc: "Heal 3% of damage dealt" },
  { id: "crit", name: "Deadeye", icon: "🎯", desc: "+12% critical chance" },
  { id: "rage", name: "Bloodlust", icon: "🔥", desc: "+35% ultimate charge rate" },
  { id: "dash", name: "Phantom Step", icon: "💨", desc: "+1 dodge charge" },
  { id: "boom", name: "Volatile Souls", icon: "💥", desc: "Slain enemies explode" },
];

export interface HudState {
  phase: "menu" | "playing" | "paused" | "upgrade" | "dead";
  hp: number;
  maxHp: number;
  rage: number;
  weapon: number;
  skillCd: number[];
  skillMax: number[];
  secondaryCd: number;
  secondaryMax: number;
  dashes: number;
  maxDashes: number;
  wave: number;
  enemies: number;
  score: number;
  combo: number;
  comboTimer: number;
  kills: number;
  bestCombo: number;
  boss: { hp: number; max: number } | null;
  choices: Upgrade[];
  banner: { text: string; sub: string; id: number } | null;
}
