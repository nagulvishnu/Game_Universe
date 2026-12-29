export type WeaponId = "sword" | "hammer" | "daggers" | "bow" | "staff";
export type SkillId = "whirl" | "frost" | "meteor" | "ult" | "pulse" | "siphon" | "signature";
export type CharacterId = "kael" | "nyx" | "solara";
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
  { id: "sword", name: "Dawnblade", icon: "⚔", color: 0x55ccff, css: "#55ccff", primary: "3-hit combo, spin finisher", secondary: "Crescent Wave", secondaryCd: 3 },
  { id: "hammer", name: "Earthbreaker", icon: "⚒", color: 0xffaa33, css: "#ffaa33", primary: "Crushing swing & slam", secondary: "Leap Slam", secondaryCd: 5 },
  { id: "daggers", name: "Twin Fangs", icon: "✦", color: 0xff44aa, css: "#ff44aa", primary: "Rapid 4-hit, high crit", secondary: "Shadow Step", secondaryCd: 2.5 },
  { id: "bow", name: "Stormstring", icon: "↗", color: 0x77ff77, css: "#77ff77", primary: "Piercing arrows", secondary: "Arrow Volley", secondaryCd: 4 },
  { id: "staff", name: "Embercall", icon: "✧", color: 0xff6622, css: "#ff6622", primary: "Exploding fireballs", secondary: "Chain Lightning", secondaryCd: 4 },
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
  { id: "whirl", key: "Q", name: "Whirlwind", icon: "◎", cd: 8, desc: "Spin and drag foes in" },
  { id: "frost", key: "E", name: "Frost Nova", icon: "❄", cd: 10, desc: "Freeze nearby enemies" },
  { id: "meteor", key: "R", name: "Meteor", icon: "☄", cd: 11, desc: "Call fire at your cursor" },
  { id: "ult", key: "F", name: "Blade Storm", icon: "★", cd: 0, desc: "Ultimate: needs full rage" },
  { id: "pulse", key: "Z", name: "Rift Pulse", icon: "✹", cd: 12, desc: "Blast foes away; brief invulnerability" },
  { id: "siphon", key: "X", name: "Soul Siphon", icon: "♜", cd: 14, desc: "Drain nearby foes for up to 24 HP" },
];

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  role: string;
  description: string;
  css: string;
  armor: number;
  trim: number;
  cape: number;
  visor: number;
  hp: number;
  speed: number;
  damage: number;
  crit: number;
  dashes: number;
  cooldown: number;
  reduction: number;
  passive: string;
  passiveDesc: string;
  starter: WeaponId;
  signature: SkillDef;
  ultimate: SkillDef;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: "kael", name: "Kael Voss", title: "The Warden", role: "Vanguard", description: "Hold the line. A resilient frontline fighter who turns pressure into protection.",
    css: "#68d9ff", armor: 0x2f4f9e, trim: 0xf5c451, cape: 0xd92b3a, visor: 0x66eeff,
    hp: 100, speed: 1, damage: 1, crit: 0.1, dashes: 2, cooldown: 1, reduction: 0.85,
    passive: "Iron Resolve", passiveDesc: "Take 15% less damage from all enemy attacks.", starter: "sword",
    signature: { id: "signature", key: "C", name: "Aegis Field", icon: "⬡", cd: 16, desc: "A 6s shield that absorbs 35 damage" },
    ultimate: { id: "ult", key: "F", name: "Blade Storm", icon: "★", cd: 0, desc: "Rain down phantom blades and devastate the arena" },
  },
  {
    id: "nyx", name: "Nyx", title: "The Nightblade", role: "Assassin", description: "Strike from the shadows. A fast, fragile duelist built around critical hits and extra dodges.",
    css: "#d58bff", armor: 0x432567, trim: 0xc477ff, cape: 0x33164f, visor: 0xf28cff,
    hp: 80, speed: 1.18, damage: 0.9, crit: 0.25, dashes: 3, cooldown: 1, reduction: 1,
    passive: "Nightstalker", passiveDesc: "+18% speed, +15% base crit and one extra dodge; 10% less damage.", starter: "daggers",
    signature: { id: "signature", key: "C", name: "Shadow Clone", icon: "◈", cd: 15, desc: "Two shadow echoes strike on either side of you" },
    ultimate: { id: "ult", key: "F", name: "Eclipse", icon: "☾", cd: 0, desc: "Shadow echoes strike foes before a dark shockwave" },
  },
  {
    id: "solara", name: "Solara", title: "The Ember Oracle", role: "Spellcaster", description: "Burn brighter. An aggressive spellcaster who hits harder and recharges abilities faster.",
    css: "#ffae65", armor: 0x863b44, trim: 0xffb54f, cape: 0x8e2c36, visor: 0xffe27a,
    hp: 90, speed: 0.95, damage: 1.1, crit: 0.1, dashes: 2, cooldown: 0.85, reduction: 1,
    passive: "Cinderheart", passiveDesc: "+10% damage and 15% faster ability and weapon-special recharge.", starter: "staff",
    signature: { id: "signature", key: "C", name: "Solar Flare", icon: "☀", cd: 16, desc: "Three chained fire blasts along your aim" },
    ultimate: { id: "ult", key: "F", name: "Supernova", icon: "✺", cd: 0, desc: "Three expanding waves of fire engulf the arena" },
  },
];

export const characterFor = (id: CharacterId): CharacterDef => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
export const getSkills = (id: CharacterId): SkillDef[] => {
  const character = characterFor(id);
  return [...SKILLS.slice(0, 3), character.ultimate, ...SKILLS.slice(4), character.signature];
};

export interface Loadout { character: CharacterId; weapon: WeaponId }

export interface Upgrade {
  id: string;
  name: string;
  icon: string;
  desc: string;
  maxStacks: number;
}

export const UPGRADES: Upgrade[] = [
  { id: "power", name: "Titan's Might", icon: "✊", desc: "+20% all damage", maxStacks: 8 },
  { id: "vigor", name: "Vigor", icon: "✚", desc: "+30 max HP and heal to full", maxStacks: 5 },
  { id: "swift", name: "Swiftness", icon: "➶", desc: "+12% move speed", maxStacks: 4 },
  { id: "haste", name: "Frenzy", icon: "⚡", desc: "+15% attack speed", maxStacks: 5 },
  { id: "focus", name: "Arcane Focus", icon: "◷", desc: "-15% cooldowns", maxStacks: 4 },
  { id: "leech", name: "Vampirism", icon: "♥", desc: "Heal 3% of damage dealt", maxStacks: 4 },
  { id: "crit", name: "Deadeye", icon: "◎", desc: "+12% critical chance", maxStacks: 4 },
  { id: "rage", name: "Bloodlust", icon: "♨", desc: "+35% ultimate charge rate", maxStacks: 4 },
  { id: "dash", name: "Phantom Step", icon: "»", desc: "+1 dodge charge", maxStacks: 3 },
  { id: "boom", name: "Volatile Souls", icon: "✹", desc: "Slain enemies explode", maxStacks: 1 },
];

export type ContractId = "combo" | "flawless" | "freeze" | "perfect" | "boss" | "brute" | "kills";
export type ContractEvent = "hit" | "hurt" | "freeze" | "perfect" | "boss" | "brute" | "kill" | "clear";

export interface Contract {
  id: ContractId;
  name: string;
  icon: string;
  description: string;
  goal: number;
  progress: number;
  status: "active" | "complete" | "failed";
  reward: number;
  rage: number;
}

export interface Blessing {
  id: string;
  name: string;
  icon: string;
  count: number;
}

export interface RunRecord {
  score: number;
  wave: number;
  combo: number;
}

export interface EnemyIndicator {
  x: number;
  y: number;
  angle: number;
  kind: EnemyKind;
}

export type SurgePhase = "waiting" | "active" | "sealed" | "erupted" | "done";

export interface SurgeState {
  phase: SurgePhase;
  x: number;
  z: number;
  opensIn: number;
  remaining: number;
  charge: number;
  notice: number;
}

export interface SurgeMarker {
  x: number;
  y: number;
  angle: number;
}

export interface HudState {
  phase: "menu" | "playing" | "paused" | "upgrade" | "dead";
  hp: number;
  maxHp: number;
  rage: number;
  weapon: number;
  character: CharacterId;
  starterWeapon: WeaponId;
  shield: number;
  shieldMax: number;
  shieldTime: number;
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
  blessings: Blessing[];
  rerolls: number;
  contract: Contract | null;
  indicators: EnemyIndicator[];
  surge: SurgeState | null;
  surgeMarker: SurgeMarker | null;
  surgeBuff: number;
  record: RunRecord;
  newBest: boolean;
  banner: { text: string; sub: string; id: number } | null;
}
