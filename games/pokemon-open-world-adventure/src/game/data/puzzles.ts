export interface PuzzleSwitch { x: number; z: number; label: string }
export interface PuzzleDef {
  id: string; name: string; region: string; x: number; z: number; color: string;
  switches: PuzzleSwitch[]; reward: { item: string; n: number; coins: number }; clue: string;
}

export const PUZZLES: PuzzleDef[] = [
  { id: 'p_grove', name: 'Ancient Forest Shrine', region: 'verdant', x: -300, z: -60, color: '#7aff9a', switches: [{ x: -308, z: -60, label: 'Root Seal' }, { x: -300, z: -68, label: 'Leaf Seal' }, { x: -292, z: -60, label: 'Bloom Seal' }], reward: { item: 'starShard', n: 4, coins: 200 }, clue: 'Life rises from Root to Leaf, then Bloom. Awaken the seals in that order.' },
  { id: 'p_furnace', name: 'Ancient Furnace', region: 'flame', x: 380, z: -200, color: '#ff8a3a', switches: [{ x: 372, z: -200, label: 'Ember Valve' }, { x: 380, z: -208, label: 'Ash Valve' }, { x: 388, z: -200, label: 'Flame Valve' }], reward: { item: 'rareCandy', n: 2, coins: 260 }, clue: 'An Ember wakes beneath the Ash; feed it until Flame returns. Ember, Ash, Flame.' },
  { id: 'p_coral', name: 'Coral Tide Shrine', region: 'azure', x: 58, z: 840, color: '#7fe3f0', switches: [{ x: 50, z: 840, label: 'TideStone' }, { x: 58, z: 848, label: 'ReefStone' }, { x: 66, z: 840, label: 'WaveStone' }], reward: { item: 'ultraBall', n: 4, coins: 240 }, clue: 'The tide reads stones from left to right.' },
  { id: 'p_lab', name: 'Research Facility Relays', region: 'metropolis', x: -780, z: 300, color: '#c08aff', switches: [{ x: -788, z: 300, label: 'Power Relay' }, { x: -780, z: 292, label: 'Data Relay' }, { x: -772, z: 300, label: 'Core Relay' }], reward: { item: 'starShard', n: 5, coins: 300 }, clue: 'Restore power, then data, then the core.' },
  { id: 'p_sky', name: 'Sky Temple Array', region: 'skylands', x: -20, z: -560, color: '#ffd84a', switches: [{ x: -28, z: -560, label: 'Wind Prism' }, { x: -20, z: -568, label: 'Light Prism' }, { x: -12, z: -560, label: 'Sky Prism' }], reward: { item: 'rareCandy', n: 3, coins: 350 }, clue: 'Wind carries light into the sky.' },
];

export const PUZZLE_BY_ID = Object.fromEntries(PUZZLES.map((p) => [p.id, p])) as Record<string, PuzzleDef>;
