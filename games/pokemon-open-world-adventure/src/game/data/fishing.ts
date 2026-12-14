export interface FishingSpot { id: string; name: string; region: string; x: number; z: number; r: number; pool: string[]; rare: string; coins: number }

export const FISHING_SPOTS: FishingSpot[] = [
  { id: 'f_mirror', name: 'Mirror Lake', region: 'verdant', x: 170, z: 70, r: 16, pool: ['poliwag', 'lotad', 'magikarp'], rare: 'lapras', coins: 80 },
  { id: 'f_moss', name: 'Mossford Pond', region: 'verdant', x: 280, z: 180, r: 14, pool: ['lotad', 'poliwag', 'horsea'], rare: 'abyssfins', coins: 90 },
  { id: 'f_ember', name: 'Emberfall Springs', region: 'flame', x: 620, z: 180, r: 14, pool: ['poliwag', 'magikarp', 'tentacool'], rare: 'glacia', coins: 110 },
  { id: 'f_tide', name: 'Tidehaven Pier', region: 'azure', x: 420, z: 820, r: 18, pool: ['magikarp', 'staryu', 'finneon'], rare: 'lapras', coins: 140 },
  { id: 'f_coral', name: 'Coral Bay', region: 'azure', x: -480, z: 760, r: 18, pool: ['horsea', 'tentacool', 'finneon'], rare: 'abyssfins', coins: 160 },
  { id: 'f_riverside', name: 'Riverside Canal', region: 'metropolis', x: -820, z: 560, r: 16, pool: ['magikarp', 'poliwag', 'staryu'], rare: 'prismara', coins: 150 },
  { id: 'f_cloud', name: 'Cloudrest Tarn', region: 'skylands', x: -240, z: -620, r: 16, pool: ['horsea', 'finneon', 'frostrill'], rare: 'glacia', coins: 180 },
];

export const fishingSpotAt = (x: number, z: number): FishingSpot | null => FISHING_SPOTS.find((s) => Math.hypot(x - s.x, z - s.z) < s.r) ?? null;
