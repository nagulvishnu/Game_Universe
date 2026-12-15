export type CaveTheme = 'water' | 'crystal' | 'volcanic' | 'ruins' | 'forest' | 'ice';

export interface CaveDef {
  id: string; name: string; region: string; theme: CaveTheme;
  entrance: [number, number]; interior: [number, number, number]; floorY: number; radius: number;
  exit: [number, number]; treasure: [number, number];
  species: string[]; boss?: string; crystal: string; quest: string; text: string;
}

export const CAVES: CaveDef[] = [
  { id: 'waterfall', name: 'Waterfall Cavern', region: 'verdant', theme: 'water', entrance: [122, -128], interior: [860, 860, -46], floorY: -46, radius: 54, exit: [806, 860], treasure: [912, 902], species: ['poliwag', 'lotad', 'magikarp', 'horsea', 'tentacool'], boss: 'suicune', crystal: 'zCrystalWater', quest: 'qz_waterfall', text: 'A roaring curtain of water hides a flooded world.' },
  { id: 'crystal', name: 'Crystal Caverns', region: 'skylands', theme: 'crystal', entrance: [-34, -492], interior: [-860, 860, -52], floorY: -52, radius: 58, exit: [-804, 860], treasure: [-912, 906], species: ['shinx', 'pikachu', 'mareep', 'corsola'], boss: 'raikou', crystal: 'zCrystalElectric', quest: 'qz_crystal', text: 'Ancient Z-Crystal light pulses beneath the mountain.' },
  { id: 'volcanic', name: 'Volcanic Depths', region: 'flame', theme: 'volcanic', entrance: [512, -118], interior: [860, -860, -66], floorY: -66, radius: 56, exit: [804, -860], treasure: [914, -904], species: ['slugma', 'numel', 'growlithe', 'vulpix', 'ponyta'], boss: 'entei', crystal: 'zCrystalFire', quest: 'qz_volcanic', text: 'Molten rivers thread a chamber of living fire.' },
  { id: 'ruins', name: 'Ancient Ruins Underground', region: 'metropolis', theme: 'ruins', entrance: [-596, 464], interior: [-980, 0, -50], floorY: -50, radius: 52, exit: [-924, 0], treasure: [-1032, 44], species: ['rattata', 'sentret', 'oddish', 'shinx'], boss: 'kade', crystal: 'zCrystalDark', quest: 'qz_ruins', text: 'Forgotten mechanisms guard a secret beneath the city.' },
  { id: 'forest', name: 'Forgotten Underground Forest', region: 'verdant', theme: 'forest', entrance: [-186, 168], interior: [-860, -860, -58], floorY: -58, radius: 60, exit: [-804, -860], treasure: [-914, -906], species: ['caterpie', 'oddish', 'bellsprout', 'bulbasaur', 'shinx'], boss: 'virizion', crystal: 'zCrystalGrass', quest: 'qz_forest', text: 'Bioluminescent trees grow where no sun has ever reached.' },
  { id: 'frozen', name: 'Frozen Abyss', region: 'azure', theme: 'ice', entrance: [-96, -524], interior: [980, 0, -62], floorY: -62, radius: 54, exit: [924, 0], treasure: [1032, 44], species: ['lapras', 'horsea', 'finneon', 'staryu'], boss: 'suicune', crystal: 'zCrystalIce', quest: 'qz_frozen', text: 'A frozen lake hangs beneath an endless ceiling of ice.' },
];

export const CAVE_BY_ID = Object.fromEntries(CAVES.map((c) => [c.id, c])) as Record<string, CaveDef>;

export const CAVE_COLORS: Record<CaveTheme, { floor: number; wall: number; glow: number; fog: number }> = {
  water: { floor: 0x123a4a, wall: 0x0d2836, glow: 0x4ad8ff, fog: 0x03141e },
  crystal: { floor: 0x2a2040, wall: 0x1a1430, glow: 0xc08aff, fog: 0x0a0618 },
  volcanic: { floor: 0x3a1a12, wall: 0x240d08, glow: 0xff6a2a, fog: 0x1a0603 },
  ruins: { floor: 0x2b2b32, wall: 0x1a1a20, glow: 0xffd070, fog: 0x08080c },
  forest: { floor: 0x18301e, wall: 0x0e1e14, glow: 0x7aff9a, fog: 0x030d08 },
  ice: { floor: 0x2a4a62, wall: 0x183248, glow: 0x9fe8ff, fog: 0x061420 },
};

export function caveAt(x: number, z: number, radius = 8): CaveDef | null {
  for (const c of CAVES) if (Math.hypot(x - c.entrance[0], z - c.entrance[1]) < radius) return c;
  return null;
}

export function caveInteriorAt(x: number, z: number): CaveDef | null {
  for (const c of CAVES) if (Math.hypot(x - c.interior[0], z - c.interior[1]) < c.radius + 12) return c;
  return null;
}
