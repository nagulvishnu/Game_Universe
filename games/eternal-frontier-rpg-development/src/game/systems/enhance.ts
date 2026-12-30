/**
 * Bio-enhancement state: points earned per level, trees unlocked by rescuing
 * their scientist, and tiers installed in the hero's body.
 */
import { ENHANCEMENT_BY_ID, ENHANCEMENT_TREES, type EnhancementStat, type EnhancementTree } from "../data/enhancements";

export interface EnhancementState {
  points: number;
  tiers: Partial<Record<EnhancementStat, number>>;
  unlocked: EnhancementStat[];
}

export const ENHANCE_POINTS_PER_LEVEL = 1;
export const MAX_TIER = 4;

export function emptyEnhancements(): EnhancementState {
  return { points: 0, tiers: {}, unlocked: [] };
}

export function tierOf(state: EnhancementState | undefined, id: EnhancementStat): number {
  return state?.tiers[id] ?? 0;
}

/** Cost to install the next tier: tier 1 costs 1 point, tier 4 costs 4. */
export function tierCost(currentTier: number): number {
  return currentTier + 1;
}

/** Unlocks a tree (done when its scientist is rescued). Returns false if already unlocked. */
export function unlockTree(state: EnhancementState, id: EnhancementStat): boolean {
  if (!ENHANCEMENT_BY_ID.has(id) || state.unlocked.includes(id)) return false;
  state.unlocked.push(id);
  return true;
}

/** Installs the next tier of a tree. Returns an error message, or null on success. */
export function installTier(state: EnhancementState, id: EnhancementStat): string | null {
  const tree = ENHANCEMENT_BY_ID.get(id);
  if (!tree) return "Unknown enhancement.";
  if (!state.unlocked.includes(id)) return "This enhancement is still locked.";
  const current = tierOf(state, id);
  if (current >= MAX_TIER) return "Fully installed.";
  const cost = tierCost(current);
  if (state.points < cost) return `Needs ${cost} enhancement points.`;
  state.points -= cost;
  state.tiers[id] = current + 1;
  return null;
}

/** Sum of installed tier amounts for one tree. */
export function treeTotal(tree: EnhancementTree, tier: number): number {
  let total = 0;
  for (let i = 0; i < Math.min(tier, tree.tiers.length); i++) total += tree.tiers[i].amount;
  return total;
}

/**
 * Stat bonuses from installed enhancements. Each tree feeds one combat stat:
 * strength adds attack, reflexes add movement speed, senses add crit chance,
 * shields add defense, and hacking adds luck.
 */
export function enhancementBonus(state?: EnhancementState): { attack: number; speed: number; crit: number; defense: number; luck: number } {
  const out = { attack: 0, speed: 0, crit: 0, defense: 0, luck: 0 };
  if (!state) return out;
  for (const tree of ENHANCEMENT_TREES) {
    const total = treeTotal(tree, tierOf(state, tree.id));
    if (!total) continue;
    switch (tree.id) {
      case "strength": out.attack += total * 0.5; break;
      case "reflexes": out.speed += total * 0.25; break;
      case "senses": out.crit += total * 0.25; break;
      case "shields": out.defense += total * 0.5; break;
      case "hacking": out.luck += total * 0.25; break;
    }
  }
  return out;
}
