export interface InteriorDef {
  id: string; name: string; region: string; kind: 'center' | 'shop' | 'lab';
  entrance: [number, number]; floor: [number, number, number]; floorY: number;
  radius: number; exit: [number, number];
}

export const INTERIORS: InteriorDef[] = [
  { id: 'i_brookside_center', name: 'Brookside Pokémon Center', region: 'verdant', kind: 'center', entrance: [-60, 235], floor: [400, 900, -40], floorY: -40, radius: 24, exit: [384, 900] },
  { id: 'i_brookside_shop', name: 'Brookside Market', region: 'verdant', kind: 'shop', entrance: [-48, 226], floor: [500, 900, -40], floorY: -40, radius: 22, exit: [484, 900] },
  { id: 'i_metro_lab', name: 'Metropolis Research Lab', region: 'metropolis', kind: 'lab', entrance: [-600, 470], floor: [-400, 900, -40], floorY: -40, radius: 24, exit: [-384, 900] },
  { id: 'i_tide_center', name: 'Tidehaven Pokémon Center', region: 'azure', kind: 'center', entrance: [420, 820], floor: [600, 900, -40], floorY: -40, radius: 24, exit: [584, 900] },
  { id: 'i_ember_shop', name: 'Emberfall Supply', region: 'flame', kind: 'shop', entrance: [620, 180], floor: [-600, 900, -40], floorY: -40, radius: 22, exit: [-584, 900] },
];

export const INTERIOR_BY_ID = Object.fromEntries(INTERIORS.map((i) => [i.id, i])) as Record<string, InteriorDef>;
export const interiorAt = (x: number, z: number, radius = 8) => INTERIORS.find((i) => Math.hypot(x - i.entrance[0], z - i.entrance[1]) < radius) ?? null;
