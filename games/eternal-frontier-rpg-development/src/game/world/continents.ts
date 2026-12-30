/**
 * Continent geography for the sci-fi world: seven sea-separated continents,
 * each split into ten states. Pure logic: coastlines, state borders and sea
 * routes. The names come from `data/aiBeasts.ts`.
 */
import { CONTINENTS } from "../data/aiBeasts";

export interface ContinentGeo {
  number: number;
  /** Centre of the land mass, in world units. */
  x: number;
  z: number;
  /** Average coastline radius. */
  radius: number;
  /** Shape phase, so each coastline looks different. */
  phase: number;
}

/** Seven continents spread over the playable area, Veyra (the Beastking's lab) in the far corner. */
export const CONTINENT_GEO: readonly ContinentGeo[] = [
  { number: 1, x: -18000, z: -16000, radius: 4200, phase: 0.4 },
  { number: 2, x: -6000, z: -16000, radius: 4000, phase: 1.9 },
  { number: 3, x: 6000, z: -16000, radius: 4100, phase: 3.1 },
  { number: 4, x: 18000, z: -12000, radius: 4300, phase: 4.6 },
  { number: 5, x: -12000, z: 0, radius: 4400, phase: 2.2 },
  { number: 6, x: 6000, z: 4000, radius: 4000, phase: 5.3 },
  { number: 7, x: 17000, z: 16000, radius: 4500, phase: 0.9 },
];

export const STATES_PER_CONTINENT = 10;

/** Land edge distance from a continent's centre, for a given angle. */
export function coastRadius(c: ContinentGeo, angle: number): number {
  return c.radius * (1 + 0.16 * Math.sin(3 * angle + c.phase) + 0.08 * Math.sin(5 * angle + c.phase * 1.7) + 0.04 * Math.sin(9 * angle + c.phase * 0.3));
}

/** The continent a point lies on, or null for open sea. */
export function continentAt(x: number, z: number): number | null {
  for (const c of CONTINENT_GEO) {
    const dx = x - c.x, dz = z - c.z;
    if (Math.hypot(dx, dz) <= coastRadius(c, Math.atan2(dz, dx))) return c.number;
  }
  return null;
}

/** State seats for one continent: the capital at the centre, the rest in a golden-angle spiral. */
export function stateSeats(c: ContinentGeo): { x: number; z: number }[] {
  const seats = [{ x: c.x, z: c.z }];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 1; i < STATES_PER_CONTINENT; i++) {
    const r = c.radius * 0.7 * Math.sqrt(i / (STATES_PER_CONTINENT - 1));
    const a = i * golden + c.phase;
    seats.push({ x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r });
  }
  return seats;
}

/** The state a land point belongs to: continent number and state number (1 = capital). Null at sea. */
export function stateAt(x: number, z: number): { continent: number; state: number } | null {
  const number = continentAt(x, z);
  if (number === null) return null;
  const c = CONTINENT_GEO[number - 1];
  let best = 0, bestD = Infinity;
  stateSeats(c).forEach((s, i) => {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < bestD) { bestD = d; best = i; }
  });
  return { continent: number, state: best + 1 };
}

/** Sea routes link the capitals in order, so the hero reaches Veyra last. */
export const SEA_ROUTES: readonly [number, number][] = CONTINENTS.slice(1).map((c, i) => [CONTINENTS[i].number, c.number] as [number, number]);

export function capitalOf(number: number): { x: number; z: number } {
  const c = CONTINENT_GEO[number - 1];
  return { x: c.x, z: c.z };
}

export function seaDistance(a: number, b: number): number {
  const p = capitalOf(a), q = capitalOf(b);
  return Math.hypot(p.x - q.x, p.z - q.z);
}
