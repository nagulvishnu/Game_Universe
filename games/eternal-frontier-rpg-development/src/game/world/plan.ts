import { hashString, makeRng } from "../core/random";
import type { WorldLocation } from "./locations";

/**
 * Settlement plans that both the world generator and the renderer rely on, so
 * they always agree (for example on where farm land sits). Pure logic only.
 */

export type Animal = "cow" | "sheep" | "chicken";

export interface FarmPlot {
  /** Position relative to the settlement centre. */
  x: number;
  z: number;
  rot: number;
  /** Field size along local x and z. */
  w: number;
  d: number;
  /** 0 wheat, 1 cabbage, 2 turnip. */
  crop: number;
  animal: Animal;
  barn: boolean;
}

/** Farms belong to developing towns and villages; developed cities are fully built up. */
export function settlementTier(loc: WorldLocation): "developed" | "developing" {
  return loc.tier ?? (loc.kind === "city" ? "developed" : "developing");
}

const farmCache = new Map<string, FarmPlot[]>();

export function farmPlots(loc: WorldLocation): FarmPlot[] {
  if (loc.kind !== "city" && loc.kind !== "village") return [];
  if (settlementTier(loc) === "developed") return [];
  const cached = farmCache.get(loc.id);
  if (cached) return cached;
  const rng = makeRng(hashString(loc.id) + 9);
  const count = loc.kind === "city" ? 4 : 3;
  const animals: Animal[] = ["cow", "sheep", "chicken"];
  const plots: FarmPlot[] = [];
  for (let i = 0; i < count; i++) {
    // diagonals, so the farms never block the main roads
    const a = Math.PI / 4 + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const dist = loc.radius + 16 + rng() * 8;
    plots.push({
      x: Math.cos(a) * dist,
      z: Math.sin(a) * dist,
      rot: -a - Math.PI / 2,
      w: 14 + rng() * 3,
      d: 11 + rng() * 2,
      crop: Math.floor(rng() * 3),
      animal: animals[Math.floor(rng() * animals.length)],
      barn: i % 2 === 0,
    });
  }
  farmCache.set(loc.id, plots);
  return plots;
}

/** Lighthouse entrance, relative to the tower centre (door faces south). */
export const LIGHTHOUSE_DOOR = { x: 0, z: 8.6 };
