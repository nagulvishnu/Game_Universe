/** Zephyr, the travel companion: pure rules for level, stats and special attacks. No rendering here. */

export const ZEPHYR_MAX_LEVEL = 20;
/** Share of the player's XP that Zephyr earns. */
export const ZEPHYR_XP_SHARE = 0.6;

export interface ZephyrState { level: number; xp: number; present: boolean }

export const zephyrXpToNext = (level: number) => Math.round(40 * Math.pow(level, 1.45) + 25 * level);

export interface ZephyrStats {
  health: number;
  attack: number;
  /** Kept for the HUD. Zephyr keeps pace with the rider, so this only tracks its level. Exactly 1 at level 1. */
  speed: number;
  energy: number;
}

export function zephyrStats(level: number): ZephyrStats {
  const l = Math.max(1, Math.min(ZEPHYR_MAX_LEVEL, Math.floor(level)));
  return {
    health: 80 + (l - 1) * 14,
    attack: Math.round((6 + (l - 1) * 2.2) * 10) / 10,
    speed: Math.round((1 + (l - 1) * 0.01) * 1000) / 1000,
    energy: 60 + (l - 1) * 4,
  };
}

export type ZephyrSpecialId = "gale" | "talon" | "gust" | "veil";

export interface ZephyrSpecial {
  id: ZephyrSpecialId;
  name: string;
  icon: string;
  level: number;
  energy: number;
  cooldown: number;
  /** "flight" specials only work while Zephyr is flying with you. */
  requires: "any" | "flight";
  /** Damage multiplier on Zephyr's attack (0 for utility). */
  mult: number;
  description: string;
}

export const ZEPHYR_SPECIALS: readonly ZephyrSpecial[] = [
  { id: "gale", name: "Thruster Dash", icon: "💨", level: 1, energy: 22, cooldown: 6, requires: "any", mult: 1.4, description: "Fire its thrusters and ram everything in its path." },
  { id: "talon", name: "Orbital Strike", icon: "🎯", level: 4, energy: 30, cooldown: 9, requires: "flight", mult: 2.4, description: "Dive from the sky and hit the ground ahead with a plasma drop. Needs flight." },
  { id: "gust", name: "Pulse Shockwave", icon: "🌀", level: 7, energy: 38, cooldown: 11, requires: "any", mult: 1, description: "A ring of sonic force that batters and flings nearby foes." },
  { id: "veil", name: "Shield Matrix", icon: "🔷", level: 10, energy: 50, cooldown: 24, requires: "any", mult: 0, description: "An energy shield matrix that absorbs damage aimed at you." },
];

/** Shield strength granted by Shield Matrix, scaled from Zephyr's health. */
export const veilShield = (level: number) => Math.round(zephyrStats(level).health * 0.6);

/** Adds XP to Zephyr and returns how many levels were gained. */
export function grantZephyrXp(zephyr: ZephyrState, amount: number): number {
  let gained = 0;
  zephyr.xp += Math.max(0, Math.round(amount));
  while (zephyr.level < ZEPHYR_MAX_LEVEL && zephyr.xp >= zephyrXpToNext(zephyr.level)) {
    zephyr.xp -= zephyrXpToNext(zephyr.level);
    zephyr.level++;
    gained++;
  }
  if (zephyr.level >= ZEPHYR_MAX_LEVEL) zephyr.xp = 0;
  return gained;
}

export const specialsUnlocked = (level: number) => ZEPHYR_SPECIALS.filter((s) => level >= s.level);
