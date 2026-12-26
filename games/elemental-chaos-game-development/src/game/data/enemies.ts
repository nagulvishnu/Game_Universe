export type Archetype = "melee" | "ranged" | "brute" | "flyer" | "summoner" | "knight" | "assassin" | "mage";

export interface EnemyDef {
  id: string; name: string; archetype: Archetype; hp: number; speed: number; damage: number; radius: number; height: number;
  xp: number; gold: number; range: number; attackCd: number; flying?: boolean; scale: number; desc: string; minWave: number;
  weakness?: string[]; // spell tags which do +35%
  resist?: string[]; // tags that do -40%
}

export const ENEMIES: EnemyDef[] = [
  { id: "imp", name: "Imp", archetype: "melee", hp: 34, speed: 8.8, damage: 7, radius: 0.55, height: 1.3, xp: 8, gold: 3, range: 1.9, attackCd: 0.9, scale: 0.8, desc: "Fast swarming melee fiend.", minWave: 1, weakness: ["water", "ice"] },
  { id: "archer", name: "Spirit Archer", archetype: "ranged", hp: 40, speed: 6.5, damage: 7, radius: 0.6, height: 1.8, xp: 12, gold: 4, range: 20, attackCd: 1.5, scale: 1, desc: "Keeps distance and strafes, firing elemental arrows.", minWave: 1 },
  { id: "wisp", name: "Fury Wisp", archetype: "flyer", hp: 22, speed: 10.5, damage: 16, radius: 0.5, height: 1, xp: 10, gold: 3, range: 2.4, attackCd: 99, flying: true, scale: 0.7, desc: "Flying kamikaze that explodes on contact.", minWave: 2, weakness: ["wind", "sound"] },
  { id: "knight", name: "Hollow Knight", archetype: "knight", hp: 120, speed: 6, damage: 13, radius: 0.8, height: 2.2, xp: 24, gold: 8, range: 2.4, attackCd: 1.4, scale: 1.2, desc: "Raises a shield: frontal attacks are blocked. Break armor or flank.", minWave: 3, resist: ["metal"], weakness: ["earth", "sound"] },
  { id: "mage", name: "Rune Mage", archetype: "mage", hp: 55, speed: 5.5, damage: 9, radius: 0.6, height: 1.9, xp: 22, gold: 7, range: 22, attackCd: 2.1, scale: 1, desc: "Casts elemental spells including lobbed AoE.", minWave: 4 },
  { id: "assassin", name: "Night Stalker", archetype: "assassin", hp: 60, speed: 11, damage: 11, radius: 0.55, height: 1.7, xp: 26, gold: 9, range: 2, attackCd: 0.7, scale: 0.95, desc: "Blinks behind targets and dodges incoming spells.", minWave: 5, weakness: ["light"] },
  { id: "brute", name: "Stone Brute", archetype: "brute", hp: 260, speed: 4.2, damage: 24, radius: 1.5, height: 3.4, xp: 45, gold: 16, range: 4, attackCd: 3, scale: 1.6, desc: "Slow giant with telegraphed ground slams.", minWave: 6, resist: ["earth", "fire"], weakness: ["water", "wind", "sound"] },
  { id: "shaman", name: "Bone Shaman", archetype: "summoner", hp: 70, speed: 5.2, damage: 8, radius: 0.7, height: 2, xp: 34, gold: 12, range: 20, attackCd: 2.4, scale: 1.1, desc: "Heals allies, curses you and summons imps.", minWave: 8, weakness: ["light"] },
];
export const ENEMY_BY_ID = new Map(ENEMIES.map((e) => [e.id, e]));

export type PatternKind = "volley" | "eruption" | "ring" | "summon" | "teleport" | "rain" | "charge" | "sweep" | "nova" | "wells";
export interface BossPattern { kind: PatternKind; n?: number; radius?: number; delay?: number; rest: number; damage: number; spell?: string }
export interface BossDef {
  id: string; name: string; title: string; element: string; hp: number; color: string; color2: string; scale: number; arena: string;
  desc: string; xp: number; gold: number; speed: number;
  phases: { at: number; label: string; patterns: BossPattern[] }[];
}
export const BOSSES: BossDef[] = [
  {
    id: "ignis", name: "Ignis", title: "Ember Warden", element: "fire", hp: 1500, color: "#ff5a1f", color2: "#ffd24a", scale: 3, arena: "ember", speed: 4.5, xp: 220, gold: 120,
    desc: "A molten colossus. Phase 2 summons imps and erupts flame rings.",
    phases: [
      { at: 1, label: "Smoldering", patterns: [{ kind: "volley", n: 5, rest: 2.2, damage: 1 }, { kind: "eruption", n: 4, radius: 4, delay: 1.2, rest: 2.5, damage: 2 }, { kind: "charge", delay: 0.9, rest: 2.5, damage: 2 }] },
      { at: 0.6, label: "Blazing", patterns: [{ kind: "ring", radius: 11, delay: 1.1, rest: 2, damage: 2.4 }, { kind: "summon", n: 3, rest: 2.5, damage: 1 }, { kind: "rain", n: 8, radius: 3.5, delay: 1, rest: 2.5, damage: 2 }] },
      { at: 0.3, label: "Inferno", patterns: [{ kind: "volley", n: 9, rest: 1.6, damage: 1 }, { kind: "ring", radius: 14, delay: 0.9, rest: 1.4, damage: 3 }, { kind: "rain", n: 12, radius: 3.5, delay: 0.9, rest: 1.8, damage: 2.4 }] },
    ],
  },
  {
    id: "glacia", name: "Glacia", title: "Frost Queen", element: "ice", hp: 1700, color: "#8fe3ff", color2: "#ffffff", scale: 2.6, arena: "frozen", speed: 5, xp: 240, gold: 130,
    desc: "Calls ice spikes in lines and flash-freezes the arena.",
    phases: [
      { at: 1, label: "Chill", patterns: [{ kind: "volley", n: 7, rest: 2, damage: 1 }, { kind: "sweep", n: 7, radius: 3, delay: 1, rest: 2.5, damage: 2 }] },
      { at: 0.55, label: "Deep Freeze", patterns: [{ kind: "nova", radius: 10, delay: 1.2, rest: 2.4, damage: 2.4 }, { kind: "teleport", rest: 1, damage: 0 }, { kind: "eruption", n: 5, radius: 3.5, delay: 1, rest: 2, damage: 2 }] },
      { at: 0.25, label: "Absolute Zero", patterns: [{ kind: "rain", n: 12, radius: 3, delay: 0.9, rest: 1.6, damage: 2.2 }, { kind: "ring", radius: 15, delay: 1, rest: 1.6, damage: 3 }] },
    ],
  },
  {
    id: "voltrex", name: "Voltrex", title: "Storm Colossus", element: "lightning", hp: 1800, color: "#ffe94a", color2: "#6b8cff", scale: 3, arena: "storm", speed: 5.5, xp: 260, gold: 140,
    desc: "Teleports between strikes; calls lightning on your position.",
    phases: [
      { at: 1, label: "Static", patterns: [{ kind: "volley", n: 4, rest: 1.6, damage: 1.1 }, { kind: "eruption", n: 3, radius: 3, delay: 0.9, rest: 2, damage: 2.2 }] },
      { at: 0.6, label: "Thunder", patterns: [{ kind: "teleport", rest: 0.8, damage: 0 }, { kind: "sweep", n: 9, radius: 2.6, delay: 0.9, rest: 2, damage: 2.2 }, { kind: "rain", n: 10, radius: 3, delay: 0.8, rest: 2, damage: 2 }] },
      { at: 0.3, label: "Tempest", patterns: [{ kind: "teleport", rest: 0.5, damage: 0 }, { kind: "ring", radius: 13, delay: 0.8, rest: 1.2, damage: 3 }, { kind: "rain", n: 14, radius: 3, delay: 0.7, rest: 1.4, damage: 2.4 }] },
    ],
  },
  {
    id: "sylva", name: "Sylva", title: "Thorn Mother", element: "nature", hp: 2000, color: "#52c25a", color2: "#e04aa8", scale: 3.2, arena: "verdant", speed: 3.6, xp: 280, gold: 150,
    desc: "Roots the arena with vines and poisonous blooms; summons thorn imps.",
    phases: [
      { at: 1, label: "Overgrowth", patterns: [{ kind: "volley", n: 6, rest: 2, damage: 1 }, { kind: "eruption", n: 5, radius: 3.6, delay: 1.1, rest: 2.4, damage: 2 }] },
      { at: 0.6, label: "Blight", patterns: [{ kind: "summon", n: 4, rest: 2.5, damage: 1 }, { kind: "wells", n: 3, radius: 5, delay: 1, rest: 2.5, damage: 1.5 }] },
      { at: 0.3, label: "World Tree", patterns: [{ kind: "nova", radius: 12, delay: 1, rest: 1.6, damage: 3 }, { kind: "rain", n: 12, radius: 3.4, delay: 0.9, rest: 1.8, damage: 2.2 }, { kind: "summon", n: 3, rest: 1.5, damage: 1 }] },
    ],
  },
  {
    id: "umbra", name: "Umbra", title: "Rift Stalker", element: "shadow", hp: 2200, color: "#7a3fc4", color2: "#ff6bff", scale: 2.8, arena: "rift", speed: 6, xp: 300, gold: 160,
    desc: "Teleports behind you, drains life with dark orbs.",
    phases: [
      { at: 1, label: "Veil", patterns: [{ kind: "teleport", rest: 0.8, damage: 0 }, { kind: "volley", n: 5, rest: 1.6, damage: 1.2 }, { kind: "charge", delay: 0.8, rest: 2, damage: 2.4 }] },
      { at: 0.6, label: "Eclipse", patterns: [{ kind: "wells", n: 4, radius: 4.5, delay: 1, rest: 2.2, damage: 1.8 }, { kind: "nova", radius: 11, delay: 1, rest: 2, damage: 2.6 }, { kind: "teleport", rest: 0.7, damage: 0 }] },
      { at: 0.3, label: "Void Hunger", patterns: [{ kind: "teleport", rest: 0.5, damage: 0 }, { kind: "volley", n: 11, rest: 1.3, damage: 1.2 }, { kind: "ring", radius: 14, delay: 0.8, rest: 1.3, damage: 3.2 }] },
    ],
  },
  {
    id: "astra", name: "Astra", title: "Astral Sovereign", element: "arcane", hp: 2800, color: "#d36bff", color2: "#79ffd8", scale: 3, arena: "nexus", speed: 5, xp: 380, gold: 220,
    desc: "Bends gravity and time. Three punishing phases.",
    phases: [
      { at: 1, label: "Astral", patterns: [{ kind: "volley", n: 7, rest: 1.8, damage: 1.1 }, { kind: "wells", n: 3, radius: 5, delay: 1.1, rest: 2.4, damage: 1.5 }, { kind: "eruption", n: 5, radius: 3.4, delay: 1, rest: 2.2, damage: 2.2 }] },
      { at: 0.65, label: "Dilated", patterns: [{ kind: "teleport", rest: 0.6, damage: 0 }, { kind: "ring", radius: 12, delay: 1, rest: 1.8, damage: 2.8 }, { kind: "summon", n: 3, rest: 2, damage: 1 }, { kind: "rain", n: 10, radius: 3.4, delay: 0.9, rest: 2, damage: 2.4 }] },
      { at: 0.35, label: "Singularity", patterns: [{ kind: "wells", n: 4, radius: 5.5, delay: 0.9, rest: 1.6, damage: 2 }, { kind: "nova", radius: 13, delay: 0.9, rest: 1.5, damage: 3.4 }, { kind: "volley", n: 13, rest: 1.3, damage: 1.2 }, { kind: "rain", n: 16, radius: 3.2, delay: 0.7, rest: 1.5, damage: 2.6 }] },
    ],
  },
];
export const BOSS_BY_ID = new Map(BOSSES.map((b) => [b.id, b]));

export interface TrialDef {
  id: string; name: string; desc: string; arena: string;
  allowedTags?: string[]; fusionOnly?: boolean; manaCap?: number;
  goal: { kills?: number; fusions?: number; reactions?: number }; timeLimit?: number; enemies: string[];
  reward: { xp: number; gold: number }; needsFusion?: boolean;
}
export const TRIALS: TrialDef[] = [
  { id: "flame", name: "Trial of Flame", desc: "Only Fire spells are allowed. Defeat 15 enemies.", arena: "ember", allowedTags: ["fire"], goal: { kills: 15 }, enemies: ["imp", "archer", "wisp"], reward: { xp: 150, gold: 80 } },
  { id: "tempest", name: "Trial of Tempests", desc: "Cast 5 fusion spells and defeat 12 enemies.", arena: "storm", goal: { kills: 12, fusions: 5 }, enemies: ["imp", "archer", "knight"], reward: { xp: 220, gold: 120 } },
  { id: "reactions", name: "Trial of Reactions", desc: "Trigger 8 elemental reactions (Melt, Shatter, Electrocute...).", arena: "frozen", goal: { reactions: 8 }, enemies: ["imp", "knight", "archer"], reward: { xp: 220, gold: 120 } },
  { id: "frostfire", name: "Frost & Flame", desc: "Only Ice and Fire spells. Defeat 20 enemies in 150 seconds.", arena: "cavern", allowedTags: ["ice", "fire"], goal: { kills: 20 }, timeLimit: 150, enemies: ["imp", "wisp", "knight", "mage"], reward: { xp: 300, gold: 160 } },
  { id: "thrift", name: "Trial of Thrift", desc: "Mana capped at 40. Defeat 18 enemies.", arena: "verdant", manaCap: 40, goal: { kills: 18 }, enemies: ["imp", "archer", "assassin"], reward: { xp: 260, gold: 130 } },
  { id: "fusionmaster", name: "Fusion Master", desc: "Only fusion spells allowed. Needs a discovered fusion. Defeat 12 enemies.", arena: "nexus", fusionOnly: true, needsFusion: true, goal: { kills: 12 }, enemies: ["imp", "mage", "knight", "wisp"], reward: { xp: 400, gold: 220 } },
];
export const TRIAL_BY_ID = new Map(TRIALS.map((t) => [t.id, t]));

export interface ChallengeDef {
  id: string; name: string; desc: string; arena: string; timeLimit: number; goal: { kills?: number; elites?: number; survive?: boolean };
  enemies: string[]; modifiers: { playerDmg?: number; dmgTaken?: number; manaRegen?: number; enemySpeed?: number; enemyHp?: number };
  reward: { xp: number; gold: number };
}
export const CHALLENGES: ChallengeDef[] = [
  { id: "speed", name: "Speed Run", desc: "Defeat 25 enemies in 100 seconds.", arena: "celestial", timeLimit: 100, goal: { kills: 25 }, enemies: ["imp", "wisp", "archer"], modifiers: {}, reward: { xp: 200, gold: 100 } },
  { id: "elite", name: "Elite Hunt", desc: "Defeat 4 elites in 120 seconds.", arena: "cavern", timeLimit: 120, goal: { elites: 4 }, enemies: ["knight", "assassin", "mage", "brute"], modifiers: { enemyHp: 1 }, reward: { xp: 320, gold: 160 } },
  { id: "glass", name: "Glass Cannon", desc: "You deal 2x damage, but take 3x. Defeat 18 enemies.", arena: "rift", timeLimit: 150, goal: { kills: 18 }, enemies: ["imp", "archer", "assassin", "mage"], modifiers: { playerDmg: 2, dmgTaken: 3 }, reward: { xp: 300, gold: 150 } },
  { id: "drought", name: "Mana Drought", desc: "Mana regenerates 70% slower. Survive 90 seconds.", arena: "verdant", timeLimit: 90, goal: { survive: true }, enemies: ["imp", "archer", "knight", "wisp"], modifiers: { manaRegen: 0.3 }, reward: { xp: 250, gold: 120 } },
  { id: "frenzy", name: "Frenzy", desc: "Enemies move 40% faster. Defeat 20 enemies.", arena: "storm", timeLimit: 140, goal: { kills: 20 }, enemies: ["imp", "assassin", "wisp", "archer"], modifiers: { enemySpeed: 1.4 }, reward: { xp: 330, gold: 170 } },
];
export const CHALLENGE_BY_ID = new Map(CHALLENGES.map((c) => [c.id, c]));

export const DUNGEON_ROOMS: { name: string; arena: string; enemies: string[]; count: number; boss?: string }[] = [
  { name: "Entry Hall", arena: "verdant", enemies: ["imp", "archer"], count: 6 },
  { name: "Frozen Vault", arena: "frozen", enemies: ["imp", "knight", "archer"], count: 8 },
  { name: "Ember Forge", arena: "ember", enemies: ["wisp", "mage", "brute"], count: 8 },
  { name: "Crystal Gallery", arena: "cavern", enemies: ["assassin", "mage", "shaman", "knight"], count: 9 },
  { name: "Throne of the Rift", arena: "rift", enemies: ["assassin"], count: 3, boss: "umbra" },
];
