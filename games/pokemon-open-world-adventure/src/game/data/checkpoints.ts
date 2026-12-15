import { CAVES, CAVE_BY_ID } from './caves.ts';
import { INTERIORS, INTERIOR_BY_ID } from './interiors.ts';
import { WORLD_LIMIT } from './world.ts';
export interface Position { x: number; y: number; z: number }
export const START_POINT: Position = { x: 0, y: 0, z: 36 };
export function validPosition(p: unknown): p is Position {
  if (!p || typeof p !== 'object') return false;
  const v = p as Position;
  return [v.x, v.y, v.z].every(Number.isFinite) && Math.abs(v.x) <= WORLD_LIMIT && Math.abs(v.z) <= WORLD_LIMIT && v.y >= -150 && v.y <= 550;
}
/** Legacy saves omitted the active interior ID. Recognize its isolated floor space. */
export function restorePosition(p: unknown): Position | null {
  if (!validPosition(p)) return null;
  const cave = CAVES.find((c) => Math.abs(p.y - c.floorY) < 18 && Math.hypot(p.x - c.interior[0], p.z - c.interior[1]) < c.radius + 16);
  const interior = INTERIORS.find((i) => Math.abs(p.y - i.floorY) < 12 && Math.hypot(p.x - i.floor[0], p.z - i.floor[1]) < i.radius + 12);
  const entrance = cave?.entrance ?? interior?.entrance;
  return entrance ? { x: entrance[0], y: 0, z: entrance[1] } : { x: p.x, y: p.y, z: p.z };
}
/** Interior/cave coordinate spaces must never be reloaded as overworld positions. */
export function savePosition(position: Position | null, cave: string | null, interior: string | null, siege: boolean, fallback: Position | null): Position {
  const entrance = (cave && CAVE_BY_ID[cave]?.entrance) || (interior && INTERIOR_BY_ID[interior]?.entrance);
  if (entrance) return { x: entrance[0], y: 0, z: entrance[1] };
  return restorePosition(siege ? fallback : position) ?? { ...START_POINT };
}
