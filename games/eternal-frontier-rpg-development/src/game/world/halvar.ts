/**
 * Halvar, continent 1: the playable slice of the sci-fi world.
 * The playable map is Halvar's landmass. Its ten states are split by distance to
 * ten seats. State 1 is the capital, placed at the hero's start point.
 * States are numbered only; their names are not written yet.
 */
import { START } from "./locations";

export const HALVAR_NAME = "Halvar";
export const HALVAR_STATES = 10;

/** Seats for the ten states: the capital first, the rest in a golden-angle spiral. */
export const HALVAR_SEATS: readonly { x: number; z: number }[] = (() => {
  const seats = [{ x: START.x, z: START.z }];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 1; i < HALVAR_STATES; i++) {
    const r = 17000 * Math.sqrt(i / (HALVAR_STATES - 1));
    const a = i * golden + 0.6;
    seats.push({ x: 7000 + Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return seats;
})();

/** The Halvar state (1 to 10) for a world position. */
export function halvarStateAt(x: number, z: number): number {
  let best = 0, bestD = Infinity;
  HALVAR_SEATS.forEach((s, i) => {
    const d = (x - s.x) ** 2 + (z - s.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best + 1;
}

/** Label shown in the HUD, for example "Halvar · State 3". */
export function halvarLabel(x: number, z: number): string {
  return `${HALVAR_NAME} · State ${halvarStateAt(x, z)}`;
}
