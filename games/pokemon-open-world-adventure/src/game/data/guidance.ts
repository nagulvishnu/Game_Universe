import type { Objective } from './quests.ts';
import { CAMPS, ARENAS, HIDDEN, REGIONS, GATE_POS } from './world.ts';
import { CAVES } from './caves.ts';
import { PUZZLES } from './puzzles.ts';
import { CHALLENGES } from './challenges.ts';
export function objectiveDestination(ob: Objective): { x: number; z: number; name: string } | null {
  const key = ob.key;
  if (!key) return null;
  if (ob.type === 'reach') {
    if (key === 'sanctuary') return { x: GATE_POS[0], z: GATE_POS[1], name: 'Sanctuary Gate · interact to travel' };
    const region = REGIONS.find((r) => r.id === key);
    return region ? { x: region.c[0], z: region.c[1], name: region.name } : null;
  }
  if (ob.type === 'boss') return CAMPS.find((c) => c.boss === key) ?? ARENAS.find((a) => a.boss === key) ?? (key === 'kade' ? { x: -600, z: 470, name: 'Obsidian Citadel · after Sanctuary defense' } : null);
  if (ob.type === 'free') return CAMPS.find((c) => c.id === key) ?? null;
  if (ob.type === 'puzzle') return PUZZLES.find((p) => p.id === key) ?? null;
  if (ob.type === 'challenge') return CHALLENGES.find((c) => c.id === key) ?? null;
  const cave = CAVES.find((c) => c.id === key);
  if (cave) return { x: cave.entrance[0], z: cave.entrance[1], name: cave.name + ' entrance' };
  return HIDDEN.find((h) => h.id === key) ?? null;
}
export function travelHint(from: { x: number; z: number }, to: { x: number; z: number }): string {
  const dx = to.x - from.x, dz = to.z - from.z, distance = Math.round(Math.hypot(dx, dz));
  if (distance < 10) return 'Nearby · look for the interaction prompt';
  const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
  const direction = directions[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8];
  return `${distance} m ${direction}`;
}
