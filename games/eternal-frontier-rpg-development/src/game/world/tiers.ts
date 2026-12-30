import { subRegionAt } from "./regions";
import { LOCATIONS, type WorldLocation } from "./locations";

/** A village this far from any city is a frontier settlement. */
const FRONTIER_DISTANCE = 1500;

/** The five settlement tiers, from the largest to the smallest. */
export type TierName = "Metropolis" | "Town" | "Frontier settlement" | "Farming village" | "Forest hamlet";

/** The tier a city or village belongs to, or null for other places. */
export function tierName(loc: WorldLocation): TierName | null {
  if (loc.kind === "city") return loc.tier === "developed" ? "Metropolis" : "Town";
  if (loc.kind !== "village") return null;
  if (subRegionAt(loc.x, loc.z, loc.biome).trees >= 1.5) return "Forest hamlet";
  let nearest = Infinity;
  for (const c of LOCATIONS) {
    if (c.kind !== "city") continue;
    nearest = Math.min(nearest, Math.hypot(c.x - loc.x, c.z - loc.z));
  }
  return nearest > FRONTIER_DISTANCE ? "Frontier settlement" : "Farming village";
}
