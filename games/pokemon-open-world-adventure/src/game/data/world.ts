export type RegionId = 'verdant' | 'flame' | 'azure' | 'metropolis' | 'skylands' | 'sanctuary';
export interface Region { id: RegionId; name: string; c: [number, number]; r: number; lv: [number, number]; color: string; desc: string }

export const REGIONS: Region[] = [
  { id: 'verdant', name: 'Verdant Region', c: [0, 0], r: 340, lv: [2, 9], color: '#5fcf4a', desc: 'Forests, grasslands, rivers and ancient ruins. Home of the awakening.' },
  { id: 'flame', name: 'Flame Region', c: [500, -80], r: 300, lv: [8, 17], color: '#ff6a2a', desc: 'Volcanic peaks, lava rivers and smoldering caves.' },
  { id: 'azure', name: 'Azure Region', c: [0, 520], r: 310, lv: [8, 17], color: '#3fa8ff', desc: 'Beaches, islands, reefs and the endless sea.' },
  { id: 'metropolis', name: 'Metropolis Island', c: [-600, 470], r: 215, lv: [12, 22], color: '#c8c8e8', desc: 'A bustling human island city on the edge of the sea.' },
  { id: 'skylands', name: 'Ancient Skylands', c: [-20, -560], r: 290, lv: [14, 26], color: '#c8a8ff', desc: 'High peaks and floating islands crowned by sky temples.' },
  { id: 'sanctuary', name: 'Hidden Sanctuary', c: [-660, -300], r: 130, lv: [1, 99], color: '#7fffd8', desc: 'A secret island paradise: your home.' },
];
export const REGION_BY_ID = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, Region>;

/** land bridges and small islands: [x, z, r] */
export const CONNECTORS: [number, number, number][] = [
  [260, -40, 140], [0, 290, 120], [-10, -290, 130], [-420, 300, 70], [-300, 380, 60],
  // islets in the ocean
  [260, 740, 50], [-260, 780, 46], [470, 580, 60], [-110, 900, 40], [-880, 120, 42], [700, 560, 55], [800, -420, 50],
  [-420, -420, 55], [-540, 130, 45],
  // Phase 2 landmasses & islands
  [280, 180, 66], [-300, 120, 58], [180, -260, 58],
  [760, -220, 62], [620, 180, 56], [380, -300, 48],
  [420, 820, 62], [-480, 760, 58], [300, 980, 46], [-620, 860, 52],
  [-820, 560, 62], [-780, 300, 50],
];
/** hills / mountains: [x, z, r, h] */
export const BUMPS: [number, number, number, number][] = [
  [-240, -210, 110, 62], [210, -170, 65, 26], [-190, 170, 55, 14], [120, 140, 50, 10], [-80, -60, 40, 9],
  [440, -190, 60, 30], [660, 20, 70, 38], [130, 700, 45, 8], [-520, 500, 30, 10],
  // Phase 2 mountain & ridge systems
  [280, 180, 58, 18], [-300, 120, 50, 12], [180, -260, 54, 24],
  [760, -220, 68, 46], [620, 180, 48, 20], [380, -300, 56, 28],
  [-240, -620, 82, 62], [180, -660, 70, 52],
];
/** lakes: [x, z, r, depth] */
export const LAKES: [number, number, number, number][] = [
  [170, 70, 42, 6], [-165, -150, 30, 6], [60, -120, 22, 3.5], [240, 470, 58, 11], [-60, 30, 0.1, 0],
  // Phase 2 lakes & ponds
  [280, 180, 30, 5], [-300, 120, 24, 4], [180, -250, 22, 4],
  [620, 180, 24, 5], [760, -220, 18, 3],
  [420, 820, 28, 6], [-480, 760, 26, 5], [300, 980, 20, 4],
];
export const RIVERS: [number, number][][] = [
  [[-190, -170], [-165, -100], [-120, -20], [-60, 70], [-70, 160], [-90, 250], [-95, 330], [-110, 420]],
  [[170, 70], [120, 140], [80, 210], [90, 300], [150, 360]],
  // Phase 2 rivers & streams
  [[180, -250], [150, -180], [90, -120], [170, 70]],
  [[280, 180], [230, 140], [170, 70]],
  [[-300, 120], [-240, 60], [-165, -150]],
  [[620, 180], [580, 130], [520, 70]],
  [[420, 820], [360, 760], [300, 700], [240, 640]],
  [[-480, 760], [-420, 700], [-300, 640]],
];
/** flat zones: [x, z, r, h?] */
export const FLAT: [number, number, number, number?][] = [
  [0, 20, 30], [-60, 235, 48], [70, 110, 20], [-130, -100, 30], [150, 130, 20], [-200, 200, 28], [200, -150, 18],
  [440, 30, 42], [400, 60, 18], [560, 60, 24], [630, -30, 55], [-30, 640, 52], [-40, 600, 20], [200, 540, 20], [60, 470, 20],
  [-600, 470, 120, 7], [-660, -300, 88, 7], [-210, 60, 48], [60, -480, 20],
  // Phase 2 settlements & highland plateaus
  [280, 180, 34], [-300, 120, 30], [180, -240, 26],
  [620, 180, 34], [760, -220, 26], [380, -290, 30],
  [420, 820, 36], [-480, 760, 32], [300, 980, 24],
  [-820, 560, 58, 7], [-780, 300, 46, 7],
  [-240, -620, 52, 120], [180, -660, 44, 110],
];
/** floating islands (Ancient Skylands) */
export const FLOATING = [
  { x: -20, z: -560, y: 235, r: 46 }, { x: 60, z: -610, y: 190, r: 24 }, { x: -110, z: -520, y: 172, r: 28 },
  { x: -60, z: -660, y: 212, r: 20 }, { x: 40, z: -490, y: 150, r: 22 }, { x: -160, z: -610, y: 255, r: 18 }, { x: 100, z: -540, y: 232, r: 17 },
  // Phase 2 sky islands
  { x: -220, z: -700, y: 205, r: 26 }, { x: 160, z: -700, y: 225, r: 22 },
  { x: -300, z: -480, y: 180, r: 20 }, { x: 200, z: -420, y: 168, r: 18 },
];

export interface Village { id: string; name: string; x: number; z: number; r: number; region: RegionId; houses: number; kind: 'village' | 'port' | 'city' | 'hold' | 'nest' }
export const VILLAGES: Village[] = [
  { id: 'brookside', name: 'Brookside Hamlet', x: -60, z: 235, r: 44, region: 'verdant', houses: 5, kind: 'village' },
  { id: 'cinder', name: 'Cinder Hold', x: 440, z: 30, r: 38, region: 'flame', houses: 4, kind: 'hold' },
  { id: 'coralia', name: 'Port Coralia', x: -30, z: 640, r: 48, region: 'azure', houses: 6, kind: 'port' },
  { id: 'metro', name: 'Metropolis', x: -600, z: 470, r: 115, region: 'metropolis', houses: 26, kind: 'city' },
  { id: 'nest', name: "Hermit's Nest", x: 60, z: -480, r: 20, region: 'skylands', houses: 2, kind: 'nest' },
  // Phase 2 settlements
  { id: 'willow', name: 'Willowdeep Village', x: 280, z: 180, r: 34, region: 'verdant', houses: 6, kind: 'village' },
  { id: 'mossford', name: 'Mossford', x: -300, z: 120, r: 30, region: 'verdant', houses: 4, kind: 'village' },
  { id: 'emberfall', name: 'Emberfall Hold', x: 620, z: 180, r: 34, region: 'flame', houses: 5, kind: 'hold' },
  { id: 'cinderpeak', name: 'Cinderpeak Camp', x: 760, z: -220, r: 26, region: 'flame', houses: 3, kind: 'hold' },
  { id: 'tidehaven', name: 'Tidehaven', x: 420, z: 820, r: 36, region: 'azure', houses: 6, kind: 'port' },
  { id: 'coralbay', name: 'Coral Bay', x: -480, z: 760, r: 32, region: 'azure', houses: 5, kind: 'port' },
  { id: 'riverside', name: 'Riverside District', x: -820, z: 560, r: 56, region: 'metropolis', houses: 9, kind: 'village' },
  { id: 'foundry', name: 'Foundry Row', x: -780, z: 300, r: 46, region: 'metropolis', houses: 7, kind: 'village' },
  { id: 'cloudrest', name: 'Cloudrest Village', x: -240, z: -620, r: 40, region: 'skylands', houses: 5, kind: 'nest' },
];

export interface Camp { id: string; name: string; x: number; z: number; region: RegionId; units: string[]; captive?: string; boss?: string; story?: string; tier: number }
export const CAMPS: Camp[] = [
  { id: 'c_torchic', name: 'Meadow Snare', x: 70, z: 110, region: 'verdant', units: ['grunt', 'grunt'], captive: 'torchic', story: 'torchic', tier: 1 },
  { id: 'c_treecko', name: 'Ruin Cage', x: -130, z: -100, region: 'verdant', units: ['grunt', 'grunt', 'grunt'], captive: 'treecko', story: 'treecko', tier: 1 },
  { id: 'c_froakie', name: 'Lakeside Trap', x: 150, z: 130, region: 'verdant', units: ['grunt', 'grunt', 'hunter'], captive: 'froakie', story: 'froakie', tier: 1 },
  { id: 'c_mareep', name: 'Eastern Net Camp', x: 200, z: -150, region: 'verdant', units: ['grunt', 'grunt'], captive: 'mareep', tier: 1 },
  { id: 'c_vex', name: 'Thornwatch Outpost', x: -200, z: 200, region: 'verdant', units: ['grunt', 'grunt', 'hunter'], boss: 'vex', tier: 2 },
  { id: 'c_growlithe', name: 'Ashroad Camp', x: 400, z: 60, region: 'flame', units: ['hunter', 'hunter', 'grunt'], captive: 'growlithe', tier: 2 },
  { id: 'c_ignis', name: 'Ashfall Fortress', x: 560, z: 60, region: 'flame', units: ['hunter', 'hunter', 'mech'], boss: 'ignis', tier: 3 },
  { id: 'c_wailmer', name: 'Shoreline Trawl', x: -40, z: 600, region: 'azure', units: ['hunter', 'grunt', 'grunt'], captive: 'wailmer', tier: 2 },
  { id: 'c_marlin', name: 'Harbor Blockade', x: 60, z: 470, region: 'azure', units: ['hunter', 'hunter', 'mech'], boss: 'marlin', tier: 3 },
  { id: 'c_silva', name: 'Order Research Facility', x: -524, z: 569, region: 'metropolis', units: ['hunter', 'hunter', 'mech', 'grunt'], boss: 'silva', tier: 4 },
  { id: 'c_sky', name: 'Sky Poachers', x: 60, z: -480, region: 'skylands', units: ['hunter', 'hunter', 'hunter'], captive: 'altaria', tier: 3 },
];

export interface Hidden { id: string; name: string; region: RegionId; x: number; z: number; y?: number; r: number; kind: string; reward: { item?: string; n?: number; coins?: number; xp?: number; move?: string }; text: string }
export const HIDDEN: Hidden[] = [
  { id: 'h_hollow', name: 'Hushed Hollow', region: 'verdant', x: -300, z: -60, r: 16, kind: 'cave', reward: { item: 'rareCandy', n: 1 }, text: 'A cave humming with soft moss-light.' },
  { id: 'h_fireflies', name: 'Firefly Clearing', region: 'verdant', x: 100, z: -230, r: 18, kind: 'clearing', reward: { item: 'starShard', n: 2 }, text: 'Hundreds of glowing bugs dance in a hidden glade.' },
  { id: 'h_ruins', name: 'Mossveil Ruins', region: 'verdant', x: -150, z: -80, r: 22, kind: 'ruin', reward: { item: 'starShard', n: 1 }, text: 'Ancient pillars wrapped in roots. Something carved here speaks of guardians.' },
  { id: 'h_cinder', name: 'Cinder Cavern', region: 'flame', x: 380, z: -200, r: 16, kind: 'cave', reward: { item: 'starShard', n: 2 }, text: 'A fire cave glowing with embers.' },
  { id: 'h_undercroft', name: 'Magma Undercroft', region: 'flame', x: 610, z: -190, r: 18, kind: 'cave', reward: { item: 'rareCandy', n: 2 }, text: 'Hidden chambers beneath the volcano.' },
  { id: 'h_obsidian', name: 'Obsidian Glade', region: 'flame', x: 450, z: 150, r: 20, kind: 'clearing', reward: { item: 'superPotion', n: 3 }, text: 'A volcanic forest of blackened trees.' },
  { id: 'h_coral', name: 'Coral Gardens', region: 'azure', x: 58, z: 840, y: -6, r: 26, kind: 'reef', reward: { item: 'starShard', n: 2 }, text: 'A rainbow reef alive with fish.' },
  { id: 'h_sunken', name: 'Sunken Temple', region: 'azure', x: -180, z: 820, y: -30, r: 24, kind: 'sunken', reward: { item: 'starShard', n: 3 }, text: 'An ancient temple resting on the seabed. Glyphs tell of a Pokémon sanctuary.' },
  { id: 'h_trench', name: 'Abyssal Trench', region: 'azure', x: -330, z: 900, y: -45, r: 30, kind: 'trench', reward: { item: 'rareCandy', n: 2 }, text: 'The sea floor drops into darkness.' },
  { id: 'h_pearl', name: 'Pearl Cave', region: 'azure', x: 330, z: 740, y: -9, r: 18, kind: 'ucave', reward: { item: 'ultraBall', n: 3 }, text: 'An underwater cave lined with luminous pearls.' },
  { id: 'h_grotto', name: 'Tide Grotto', region: 'azure', x: 200, z: 600, r: 16, kind: 'cave', reward: { item: 'starShard', n: 1 }, text: 'A sea cave echoing with waves.' },
  { id: 'h_garden', name: 'Rooftop Garden', region: 'metropolis', x: -640, z: 420, r: 16, kind: 'clearing', reward: { item: 'starShard', n: 2 }, text: 'A secret garden tended by the city children.' },
  { id: 'h_shrine', name: 'Skyreach Shrine', region: 'skylands', x: 60, z: -610, y: 190, r: 22, kind: 'ruin', reward: { item: 'rareCandy', n: 2 }, text: 'A shrine floating among the clouds.' },
  { id: 'h_wind', name: 'Wind Garden', region: 'skylands', x: -110, z: -520, y: 172, r: 24, kind: 'clearing', reward: { item: 'starShard', n: 2 }, text: 'Flowers dance in the endless wind.' },
  { id: 'h_lost', name: 'Lost Shore', region: 'azure', x: -880, z: 120, r: 36, kind: 'ruin', reward: { item: 'starShard', n: 3 }, text: 'A distant isle with a lone standing stone. The tide seems to whisper your name.' },
  { id: 'h_whale', name: 'Singing Isle', region: 'azure', x: 700, z: 560, r: 36, kind: 'clearing', reward: { item: 'greatBall', n: 4 }, text: 'Whale song echoes across this lonely isle.' },
  { id: 'waterfall', name: 'Waterfall Cavern Entrance', region: 'verdant', x: 122, z: -128, r: 14, kind: 'cave', reward: {}, text: 'A roaring falls hides a flooded tunnel system.' },
  { id: 'crystal', name: 'Crystal Cavern Entrance', region: 'skylands', x: -34, z: -492, r: 14, kind: 'cave', reward: {}, text: 'Violet light pulses from a crack in the mountain.' },
  { id: 'volcanic', name: 'Volcanic Depths Entrance', region: 'flame', x: 512, z: -118, r: 14, kind: 'cave', reward: {}, text: 'Heat shimmers from a fissure in the basalt.' },
  { id: 'ruins', name: 'Buried Ruins Entrance', region: 'metropolis', x: -596, z: 464, r: 14, kind: 'cave', reward: {}, text: 'An ancient stairwell descends below the city.' },
  { id: 'forest', name: 'Underground Forest Entrance', region: 'verdant', x: -186, z: 168, r: 14, kind: 'cave', reward: {}, text: 'Glowing spores drift from a hollow tree.' },
  { id: 'frozen', name: 'Frozen Abyss Entrance', region: 'azure', x: -96, z: -524, r: 14, kind: 'cave', reward: {}, text: 'An ice bridge leads to a frozen tunnel.' },
  // Phase 2 discoveries
  { id: 'h_willow', name: 'Willowdeep Canopy', region: 'verdant', x: 300, z: 205, r: 22, kind: 'clearing', reward: { item: 'berry', n: 5 }, text: 'A village built among branches older than the Order.' },
  { id: 'h_mosslake', name: 'Mossford Lake', region: 'verdant', x: 280, z: 180, r: 30, kind: 'lake', reward: { item: 'ultraBall', n: 2 }, text: 'A quiet lake circled by giant roots.' },
  { id: 'h_highfalls', name: 'Highfalls Cascade', region: 'verdant', x: 180, z: -250, r: 24, kind: 'waterfall', reward: { item: 'starShard', n: 3 }, text: 'A waterfall splitting into a hundred silver threads.' },
  { id: 'h_emberhot', name: 'Emberfall Hot Springs', region: 'flame', x: 620, z: 180, r: 24, kind: 'spring', reward: { item: 'superPotion', n: 2 }, text: 'Steam rises from mineral pools beneath black cliffs.' },
  { id: 'h_ashwood', name: 'Ashwood', region: 'flame', x: 380, z: -300, r: 26, kind: 'clearing', reward: { item: 'starShard', n: 2 }, text: 'Grey trees grow from a landscape of old fire.' },
  { id: 'h_lavaview', name: 'Cinderpeak Overlook', region: 'flame', x: 760, z: -220, r: 22, kind: 'ruin', reward: { item: 'rareCandy', n: 2 }, text: 'A balcony of stone above a glowing lava valley.' },
  { id: 'h_tidefalls', name: 'Tidehaven Waterfalls', region: 'azure', x: 420, z: 820, r: 26, kind: 'waterfall', reward: { item: 'starShard', n: 3 }, text: 'Fresh waterfalls spill from cliffs into the sea.' },
  { id: 'h_coralisles', name: 'Coral Archipelago', region: 'azure', x: 300, z: 980, r: 34, kind: 'island', reward: { item: 'greatBall', n: 5 }, text: 'A chain of tiny islands alive with reef Pokémon.' },
  { id: 'h_deepblue', name: 'Deep Blue Basin', region: 'azure', x: -480, z: 760, r: 30, kind: 'reef', reward: { item: 'ultraBall', n: 3 }, text: 'A sheltered bay where the sea glows at night.' },
  { id: 'h_riverside', name: 'Riverside Market', region: 'metropolis', x: -820, z: 560, r: 26, kind: 'city', reward: { item: 'potion', n: 3 }, text: 'A quieter district of canals and balloon-lit stalls.' },
  { id: 'h_foundry', name: 'Foundry Row', region: 'metropolis', x: -780, z: 300, r: 26, kind: 'city', reward: { item: 'starShard', n: 2 }, text: 'Old factories, new secrets, and humming machinery.' },
  { id: 'h_cloudrest', name: 'Cloudrest Village', region: 'skylands', x: -240, z: -620, r: 28, y: 120, kind: 'clearing', reward: { item: 'rareCandy', n: 2 }, text: 'A mountaintop hamlet above the sea of clouds.' },
  { id: 'h_skyisle', name: 'Floating Isle of Winds', region: 'skylands', x: -220, z: -700, y: 205, r: 24, kind: 'ruin', reward: { item: 'starShard', n: 3 }, text: 'An island that hums with ancient sky energy.' },
  { id: 'h_eastisle', name: 'Eastwind Isle', region: 'skylands', x: 160, z: -700, y: 225, r: 22, kind: 'ruin', reward: { item: 'rareCandy', n: 2 }, text: 'A floating garden reached only by riding the updrafts.' },
  { id: 'h_hiddenpath', name: 'Hidden Woodland Path', region: 'verdant', x: -300, z: 180, r: 20, kind: 'clearing', reward: { item: 'berry', n: 8 }, text: 'A narrow trail that only reveals itself to wanderers.' },
  { id: 'h_skybridge', name: 'Broken Sky Bridge', region: 'skylands', x: 200, z: -420, y: 168, r: 20, kind: 'ruin', reward: { item: 'starShard', n: 2 }, text: 'A fractured bridge between floating islands.' },
];

export interface Arena { id: string; name: string; x: number; z: number; y?: number; r: number; region: RegionId; boss: string; stone: string; mech: string }
export const ARENAS: Arena[] = [
  { id: 'a_virizion', name: 'Heartwood Grove', x: -210, z: 60, r: 36, region: 'verdant', boss: 'virizion', stone: 'sceptilite', mech: 'roots' },
  { id: 'a_entei', name: 'Ember Basin', x: 630, z: -30, r: 44, region: 'flame', boss: 'entei', stone: 'charizarditeX', mech: 'lava' },
  { id: 'a_suicune', name: 'Aurora Lagoon', x: 240, z: 470, r: 50, region: 'azure', boss: 'suicune', stone: 'bondPendant', mech: 'armor' },
  { id: 'a_raikou', name: 'Voltage Plaza', x: -600, z: 508, r: 30, region: 'metropolis', boss: 'raikou', stone: 'blazikenite', mech: 'storm' },
  { id: 'a_rayquaza', name: 'Sky Temple', x: -20, z: -560, y: 235, r: 80, region: 'skylands', boss: 'rayquaza', stone: 'charizarditeY', mech: 'wind' },
  { id: 'a_virizion_2', name: 'Willowdeep Grove', x: 300, z: 205, r: 32, region: 'verdant', boss: 'virizion', stone: 'sceptilite', mech: 'roots' },
  { id: 'a_suicune_2', name: 'Tide Lagoon', x: 420, z: 820, r: 38, region: 'azure', boss: 'suicune', stone: 'bondPendant', mech: 'armor' },
  { id: 'a_verdantor', name: 'Heart of the Grove', x: -300, z: -60, r: 40, region: 'verdant', boss: 'verdantor', stone: 'sceptilite', mech: 'roots' },
  { id: 'a_abyssor', name: 'Abyssal Throne', x: -180, z: 820, y: -8, r: 38, region: 'azure', boss: 'abyssor', stone: 'bondPendant', mech: 'armor' },
  { id: 'a_skywarde', name: 'Skyward Temple', x: -20, z: -560, y: 235, r: 60, region: 'skylands', boss: 'skywarde', stone: 'charizarditeY', mech: 'wind' },
];

export const GATE_POS: [number, number] = [0, 20];
export const SANCT_POS: [number, number] = [-660, -300];
export const SANCT_DOMES = [
  { id: 'forest', name: 'Forest Dome', ang: 0, color: '#3f9a4a' }, { id: 'grass', name: 'Grassland Dome', ang: 72, color: '#9ad050' },
  { id: 'water', name: 'Lagoon Dome', ang: 144, color: '#3fa8d8' }, { id: 'mountain', name: 'Mountain Dome', ang: 216, color: '#8a8a98' },
  { id: 'tropical', name: 'Tropical Dome', ang: 288, color: '#e8c050' },
];
export const DOME_DIST = 50;
export const DOME_R = 19;
export function domePos(i: number): [number, number] {
  const a = (SANCT_DOMES[i].ang * Math.PI) / 180;
  return [SANCT_POS[0] + Math.cos(a) * DOME_DIST, SANCT_POS[1] + Math.sin(a) * DOME_DIST];
}

/** Sky rings (friendly challenge): sequentially fly through them. */
export const RINGS: [number, number, number][] = [
  [-20, -420, 120], [30, -450, 150], [70, -500, 175], [20, -540, 200], [-40, -580, 215], [-90, -610, 230], [-60, -650, 240], [-20, -600, 262],
];
export const RING_START = { x: -20, z: -400 };

export const WORLD_LIMIT = 1050;
