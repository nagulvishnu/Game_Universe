export interface UnderwaterZone { id: string; name: string; region: string; x: number; z: number; r: number; surfaceY: number; floorY: number; species: string[]; treasure: { x: number; z: number; item: string; n: number; coins: number }; relic: { x: number; z: number; id: string; item: string; n: number } }

export const UNDER_ZONES: UnderwaterZone[] = [
  { id: 'u_deepblue', name: 'Deep Blue Basin', region: 'azure', x: -330, z: 900, r: 30, surfaceY: 0, floorY: -12, species: ['horsea', 'finneon', 'tentacool', 'depthfin'], treasure: { x: -315, z: 895, item: 'ultraBall', n: 3, coins: 150 }, relic: { x: -345, z: 910, id: 'relic_deepblue', item: 'starShard', n: 4 } },
  { id: 'u_coral', name: 'Coral Archipelago Reef', region: 'azure', x: 58, z: 840, r: 26, surfaceY: 0, floorY: -7, species: ['staryu', 'horsea', 'finneon', 'abyssfins'], treasure: { x: 72, z: 834, item: 'greatBall', n: 5, coins: 120 }, relic: { x: 42, z: 850, id: 'relic_coral', item: 'rareCandy', n: 2 } },
  { id: 'u_temple', name: 'Sunken Temple', region: 'azure', x: -180, z: 820, r: 28, surfaceY: 0, floorY: -9, species: ['tentacool', 'horsea', 'depthfin', 'glacia'], treasure: { x: -166, z: 812, item: 'starShard', n: 5, coins: 200 }, relic: { x: -196, z: 830, id: 'relic_temple', item: 'zCrystalWater', n: 1 } },
  { id: 'u_mirror', name: 'Mirror Lake Depths', region: 'verdant', x: 170, z: 70, r: 18, surfaceY: 0, floorY: -8, species: ['poliwag', 'lotad', 'depthfin'], treasure: { x: 180, z: 66, item: 'berry', n: 8, coins: 80 }, relic: { x: 160, z: 78, id: 'relic_mirror', item: 'starShard', n: 2 } },
  { id: 'u_ember', name: 'Emberfall Geothermal Pools', region: 'flame', x: 620, z: 180, r: 18, surfaceY: 0, floorY: -6, species: ['poliwag', 'tentacool', 'magikarp'], treasure: { x: 630, z: 176, item: 'superPotion', n: 2, coins: 110 }, relic: { x: 610, z: 188, id: 'relic_ember', item: 'starShard', n: 3 } },
  { id: 'u_cloud', name: 'Cloudrest Tarn Depths', region: 'skylands', x: -240, z: -620, r: 16, surfaceY: 0, floorY: -7, species: ['horsea', 'frostrill', 'finneon'], treasure: { x: -232, z: -616, item: 'rareCandy', n: 1, coins: 140 }, relic: { x: -250, z: -626, id: 'relic_cloud', item: 'starShard', n: 3 } },
];

export const zoneAt = (x: number, z: number, y: number): UnderwaterZone | null =>
  UNDER_ZONES.find((u) => y < -2.2 && Math.hypot(x - u.x, z - u.z) < u.r) ?? null;
