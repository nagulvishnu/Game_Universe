export interface LegendaryEncounter {
  id: string; name: string; species: string; boss: string; x: number; z: number; y?: number;
  region: string; condition: string; conditionText: string; reward: { item: string; n: number };
}

export const LEGENDARIES: LegendaryEncounter[] = [
  { id: 'l_verdantor', name: 'Verdantor', species: 'verdantor', boss: 'verdantor', x: -300, z: -60, region: 'verdant', condition: 'puzzle_p_grove', conditionText: 'Solve the Ancient Forest Shrine', reward: { item: 'starShard', n: 6 } },
  { id: 'l_abyssor', name: 'Abyssor', species: 'abyssor', boss: 'abyssor', x: -180, z: 820, y: -8, region: 'azure', condition: 'ur_temple', conditionText: 'Recover the Sunken Temple artifact', reward: { item: 'zCrystalWater', n: 1 } },
  { id: 'l_skywarde', name: 'Skywarde', species: 'skywarde', boss: 'skywarde', x: -20, z: -560, y: 235, region: 'skylands', condition: 'puzzle_p_sky', conditionText: 'Solve the Sky Temple Array', reward: { item: 'rareCandy', n: 5 } },
];

export const LEGENDARY_BY_ID = Object.fromEntries(LEGENDARIES.map((l) => [l.id, l])) as Record<string, LegendaryEncounter>;
