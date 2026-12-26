import type { RegionId } from '../types';

export const RS = 300; // region size in metres

export interface RegionDef {
  id: RegionId;
  name: string;
  cx: number;
  cz: number;
  base: number;
  rough: number;
  ground: number;
  ground2: number;
  rock: number;
  fog: number;
  sky: number;
  level: string;
  weather: ('clear' | 'rain' | 'fog' | 'storm' | 'snow' | 'ash')[];
  tree: string;
  treeDensity: number;
  music: { root: number; scale: number[]; bpm: number };
  desc: string;
}

export const REGIONS: Record<RegionId, RegionDef> = {
  verdant: { id: 'verdant', name: 'Verdant Reach', cx: 0, cz: 0, base: 2, rough: 5, ground: 0x5f9a46, ground2: 0x3f7a39, rock: 0x7b7466, fog: 0xbfdcc8, sky: 0x87c8f0, level: '1-8', weather: ['clear', 'clear', 'rain', 'fog'], tree: 'oak', treeDensity: 1, music: { root: 220, scale: [0, 2, 4, 7, 9], bpm: 76 }, desc: 'Ancient forest, rivers and forgotten temples.' },
  tidemark: { id: 'tidemark', name: 'Tidemark Coast', cx: -RS, cz: 0, base: 1.6, rough: 1.6, ground: 0xe0cc93, ground2: 0x8fae62, rock: 0x8c8172, fog: 0xc6e6f2, sky: 0x74c3f4, level: '7-12', weather: ['clear', 'clear', 'rain', 'storm'], tree: 'palm', treeDensity: 0.35, music: { root: 246.9, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 70 }, desc: 'Fishing villages, wrecks and drowned ruins.' },
  ashen: { id: 'ashen', name: 'Ashen Highlands', cx: RS, cz: 0, base: 5, rough: 8, ground: 0x4d4244, ground2: 0x6b4034, rock: 0x2e2729, fog: 0x8a5648, sky: 0xc06a45, level: '11-17', weather: ['clear', 'ash', 'ash'], tree: 'charred', treeDensity: 0.3, music: { root: 164.8, scale: [0, 1, 4, 5, 7, 8], bpm: 92 }, desc: 'Lava rivers, broken fortresses and rare ores. Heat bites without protection.' },
  shadow: { id: 'shadow', name: 'Shadowfall', cx: 0, cz: RS, base: 1, rough: 4, ground: 0x3f3a4e, ground2: 0x2f2b3b, rock: 0x46424f, fog: 0x3b3150, sky: 0x4a3d68, level: '15-21', weather: ['fog', 'fog', 'rain', 'storm'], tree: 'dead', treeDensity: 0.7, music: { root: 146.8, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 60 }, desc: 'Cursed villages, graveyards and a silent castle.' },
  celestial: { id: 'celestial', name: 'Celestial Dominion', cx: RS, cz: -RS, base: -26, rough: 2, ground: 0x9fd58a, ground2: 0xd9e8b5, rock: 0xcfc7b2, fog: 0xe6e3ff, sky: 0x9fb8ff, level: '20-26', weather: ['clear', 'clear', 'fog'], tree: 'sakura', treeDensity: 0.5, music: { root: 293.7, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 66 }, desc: 'Floating islands joined by ancient bridges.' },
  frost: { id: 'frost', name: 'Frostveil Expanse', cx: 0, cz: -RS, base: 4, rough: 6, ground: 0xeaf4fb, ground2: 0xc4d9ec, rock: 0x7f8ea3, fog: 0xd5e6f5, sky: 0xaac9e8, level: '24-30', weather: ['snow', 'snow', 'clear', 'storm'], tree: 'pine', treeDensity: 0.55, music: { root: 196, scale: [0, 2, 3, 7, 8], bpm: 56 }, desc: 'Frozen lakes, ice caves and a forgotten kingdom.' },
  abyss: { id: 'abyss', name: 'Abyssal Depths', cx: RS, cz: RS, base: -28, rough: 4, ground: 0x2a3146, ground2: 0x1d2133, rock: 0x343a55, fog: 0x10132a, sky: 0x07081a, level: '28+', weather: ['clear'], tree: 'glowshroom', treeDensity: 0.5, music: { root: 110, scale: [0, 1, 3, 6, 7, 10], bpm: 64 }, desc: 'An underground kingdom beneath everything.' },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

/** Geographic connections; each is a real walkable pass through the border ridge. */
export const CONNECTIONS: { a: RegionId; b: RegionId; kind: 'road' | 'pass' | 'bridge' | 'tunnel' | 'skybridge'; name: string }[] = [
  { a: 'verdant', b: 'tidemark', kind: 'road', name: 'Saltwind Road' },
  { a: 'verdant', b: 'ashen', kind: 'pass', name: 'Cinder Pass' },
  { a: 'verdant', b: 'shadow', kind: 'bridge', name: 'Mourner\'s Bridge' },
  { a: 'verdant', b: 'frost', kind: 'pass', name: 'Whitegate Pass' },
  { a: 'frost', b: 'celestial', kind: 'skybridge', name: 'Aurora Span' },
  { a: 'ashen', b: 'celestial', kind: 'skybridge', name: 'Ladder of Embers' },
  { a: 'ashen', b: 'abyss', kind: 'tunnel', name: 'Magma Stair' },
  { a: 'shadow', b: 'abyss', kind: 'tunnel', name: 'Gravewater Tunnel' },
];

export const passPoint = (a: RegionId, b: RegionId): [number, number] => [
  (REGIONS[a].cx + REGIONS[b].cx) / 2,
  (REGIONS[a].cz + REGIONS[b].cz) / 2,
];

export const TOWNS: Record<RegionId, { name: string; x: number; z: number }> = {
  verdant: { name: 'Hearthglen', x: 0, z: 0 },
  tidemark: { name: 'Saltmere', x: -268, z: 4 },
  ashen: { name: 'Cinderhold', x: 300, z: 0 },
  shadow: { name: 'Duskmoor', x: 0, z: 300 },
  celestial: { name: 'Halcyon', x: 300, z: -300 },
  frost: { name: 'Snowrest', x: 0, z: -300 },
  abyss: { name: 'Undergate Camp', x: 300, z: 300 },
};

/** Floating platforms and bridges of the Celestial Dominion. */
export const ISLANDS: { x: number; z: number; r: number; y: number }[] = [
  { x: 300, z: -300, r: 34, y: 9 },
  { x: 382, z: -382, r: 34, y: 14 },
  { x: 390, z: -225, r: 28, y: 13 },
  { x: 220, z: -380, r: 20, y: 12 },
  { x: 222, z: -225, r: 16, y: 8 },
  { x: 345, z: -262, r: 9, y: 17 }, // secret islet: double jump
  { x: 338, z: -274, r: 5, y: 13.5 },
];
export const BRIDGES: { a: [number, number, number]; b: [number, number, number]; w: number }[] = [
  { a: [140, -300, 4], b: [268, -300, 9], w: 4.5 }, // from Frostveil
  { a: [300, -138, 5], b: [300, -268, 9], w: 4.5 }, // from Ashen
  { a: [322, -322, 9], b: [360, -360, 14], w: 4 },
  { a: [318, -274, 9], b: [372, -240, 13], w: 4 },
  { a: [278, -322, 9], b: [232, -370, 12], w: 3.5 },
  { a: [278, -278, 9], b: [230, -234, 8], w: 3.5 },
];

export interface NpcDef {
  id: string;
  name: string;
  role: 'elder' | 'merchant' | 'smith' | 'inn' | 'healer' | 'guild' | 'folk' | 'companion' | 'rival';
  x: number;
  z: number;
  color: number;
  hair: number;
  lines: string[];
}

const npc = (id: string, name: string, role: NpcDef['role'], x: number, z: number, color: number, hair: number, ...lines: string[]): NpcDef => ({ id, name, role, x, z, color, hair, lines });

export const NPCS: NpcDef[] = [
  npc('maren', 'Elder Maren', 'elder', 3, -9, 0x7b5ea7, 0xe8e4da, 'The forest was never this quiet.', 'Our grandmothers called the old stones "locks". We laughed.'),
  npc('lyra', 'Lyra', 'companion', -5, -5, 0x3f8fd1, 0xf2c14e, 'I have read about that relic. None of it was comforting.', 'If you find old records, bring them to mind. I want to understand, not just win.'),
  npc('bram', 'Bram', 'companion', 7, -3, 0x8a5a3b, 0x3b2a20, 'Check the ground before the sky. Tracks tell you what eyes miss.', 'Dodge late, not early. Early is how you get eaten.'),
  npc('tessa', 'Tessa the Trader', 'merchant', -11, 4, 0x3fae8a, 0x6b3e2e, 'Fair prices, mostly.'),
  npc('orin', 'Orin the Smith', 'smith', 11, 6, 0x9a4b3a, 0x222222, 'Steel remembers how you treat it. Repair it.'),
  npc('pell', 'Innkeeper Pell', 'inn', -8, 12, 0xc98a3b, 0x8b4a2b, 'A bed, a hot pot, and somewhere safe to leave your things.'),
  npc('sister', 'Sister Aine', 'healer', 10, -11, 0xf0eadc, 0xc86b4a, 'Hold still.'),
  npc('rook', 'Guildmaster Rook', 'guild', 14, -4, 0x4a4f63, 0xb0b7c3, 'Legends walk out there. Track them: the board has leads.'),
  npc('nami', 'Harbormaster Nami', 'elder', -265, -6, 0x2f6f8f, 0x1d1d2b, 'Nine boats out. Two back.'),
  npc('dorro', 'Old Dorro', 'folk', -283, 12, 0x6f7f5f, 0xdddddd, 'Cast near the pier when the sky greys. Fish get brave in rain.'),
  npc('saltmerch', 'Fishwife Ona', 'merchant', -258, 12, 0xd2694c, 0x2b1b12, 'Salt, bait and potions.'),
  npc('kael', 'Forgemaster Hask', 'elder', 303, -8, 0x8f3d2b, 0xb8b8b8, 'The fire under us is not natural fire anymore.'),
  npc('cindersmith', 'Ember Vell', 'smith', 312, 6, 0x5a3a32, 0xff7a3a, 'Starmetal and a steady hand. Bring me the first.'),
  npc('vesna', 'Warden Vesna', 'elder', 3, 292, 0x4b3f63, 0xd9d2ee, 'We keep the lamps lit. It is all we know how to do now.'),
  npc('kaelen', 'Kaelen', 'rival', -12, 308, 0x262338, 0xe9e9f5, 'So the seals chose you too. Lucky us.', 'Every keeper before us died defending a door. Ask yourself who locked it.'),
  npc('orsa', 'Peddler Orsa', 'merchant', 12, 306, 0x55664a, 0x999999, 'Coin spends the same, cursed or not.'),
  npc('aurel', 'Archivist Aurel', 'elder', 302, -309, 0xd8c690, 0xfff6da, 'These records have waited a long time for a reader.'),
  npc('halmerch', 'Skytrader Iva', 'merchant', 290, -292, 0x77aadd, 0xffffff, 'Everything up here costs more. Gravity tax.'),
  npc('yrsa', 'Chieftain Yrsa', 'elder', 3, -308, 0x9ab5cf, 0xf5f5f5, 'Keep your fire high and your memories close.'),
  npc('frostinn', 'Hearthkeeper Jon', 'inn', -10, -294, 0x7a4f3a, 0xaa6633, 'Warm yourself.'),
  npc('frostmerch', 'Trapper Sefa', 'merchant', 12, -296, 0x6c5a4a, 0x222233, 'Furs and flasks.'),
  npc('saltinn', 'Innkeeper Corl', 'inn', -276, -12, 0x3f7fa8, 0x553322, 'Rooms smell of fish. Beds do not.'),
  npc('cinderinn', 'Landlady Bry', 'inn', 290, -10, 0xa8603f, 0x331a10, 'Stone walls, cool cellar. Rest.'),
  npc('duskinn', 'Old Mother Ysolde', 'inn', -10, 290, 0x5a4a70, 0xbbbbbb, 'Bolt the door and sleep.'),
  npc('halinn', 'Host Celandine', 'inn', 290, -310, 0xd8a8c0, 0xffe9b0, 'Sleep above the weather.'),
  npc('underinn', 'Lampwright Moss', 'inn', 290, 294, 0x3f7a6a, 0x99ffdd, 'My lamp never goes out. Rest by it.'),
  npc('delver', 'Delver Quill', 'elder', 303, 292, 0x46707a, 0x66ddcc, 'This city had a name. I have spent nine years not finding it.'),
  npc('deepsmith', 'Ghost-smith Ulm', 'smith', 312, 308, 0x3a4464, 0x88ffee, 'I still remember how to mend.'),
];

export interface ObjDef {
  id: string;
  kind: 'waystone' | 'chest' | 'ore' | 'herb' | 'fishing' | 'record' | 'rune' | 'campfire' | 'board' | 'dungeon' | 'brazier' | 'thorns' | 'relic' | 'storage';
  x: number;
  z: number;
  name: string;
  region: RegionId;
  data?: number;
  secret?: boolean;
  loot?: [string, number][];
}

const o = (id: string, kind: ObjDef['kind'], region: RegionId, x: number, z: number, name: string, extra: Partial<ObjDef> = {}): ObjDef => ({ id, kind, region, x, z, name, ...extra });

export const OBJECTS: ObjDef[] = [
  // Waystones (fast travel + checkpoints)
  o('ws_verdant', 'waystone', 'verdant', 0, 16, 'Hearthglen Waystone'),
  o('ws_tidemark', 'waystone', 'tidemark', -256, -4, 'Saltmere Waystone'),
  o('ws_ashen', 'waystone', 'ashen', 292, 14, 'Cinderhold Waystone'),
  o('ws_shadow', 'waystone', 'shadow', 8, 284, 'Duskmoor Waystone'),
  o('ws_celestial', 'waystone', 'celestial', 312, -290, 'Halcyon Waystone'),
  o('ws_frost', 'waystone', 'frost', 6, -284, 'Snowrest Waystone'),
  o('ws_abyss', 'waystone', 'abyss', 292, 310, 'Undergate Waystone'),
  o('board', 'board', 'verdant', 6, 9, 'Quest Board'),
  o('cook', 'campfire', 'verdant', -3, 8, 'Cooking Fire'),
  o('cook_tide', 'campfire', 'tidemark', -270, 16, 'Driftwood Fire'),
  o('cook_frost', 'campfire', 'frost', -3, -292, 'Great Hearth'),
  o('cook_abyss', 'campfire', 'abyss', 296, 296, 'Delver Fire'),
  o('store', 'storage', 'verdant', -12, 10, 'Storage Chest'),
  // Dungeons
  o('dg_verdant', 'dungeon', 'verdant', -90, -90, 'Temple of Roots'),
  o('dg_tidemark', 'dungeon', 'tidemark', -350, -85, 'Sunken Grotto'),
  o('dg_ashen', 'dungeon', 'ashen', 385, 30, 'Forge of Kings'),
  o('dg_shadow', 'dungeon', 'shadow', 92, 390, 'Keep of Silence'),
  o('dg_celestial', 'dungeon', 'celestial', 220, -382, 'Archive Spire'),
  o('dg_frost', 'dungeon', 'frost', 95, -255, 'Glass Caverns'),
  o('dg_abyss', 'dungeon', 'abyss', 225, 385, 'The Sealed Chambers'),
  // Ancient records (lore)
  o('rec1', 'record', 'verdant', -72, -66, 'Record I: The Seven Forces'),
  o('rec2', 'record', 'tidemark', -395, -40, 'Record II: The Sea People'),
  o('rec3', 'record', 'ashen', 355, 62, 'Record III: The Dragon Court'),
  o('rec4', 'record', 'shadow', -55, 345, 'Record IV: The Keepers'),
  o('rec5', 'record', 'celestial', 345, -262, 'Record V: The Truth of the Seals'),
  o('rec6', 'record', 'frost', -62, -345, 'Record VI: The Frozen Memory'),
  o('rec7', 'record', 'abyss', 355, 250, 'Record VII: The First Name'),
  // Quest relics
  o('relic', 'relic', 'verdant', 42, 44, 'Strange Relic'),
  o('seal1', 'relic', 'verdant', -84, -78, 'First Seal'),
  o('nets', 'relic', 'tidemark', -340, 45, 'Torn Fishing Nets'),
  o('ruin', 'relic', 'tidemark', -408, 20, 'Drowned Altar'),
  o('forge', 'relic', 'ashen', 345, 40, 'Cold Dragon Forge'),
  o('shrine', 'relic', 'shadow', -40, 360, 'Desecrated Shrine'),
  o('mirror', 'relic', 'celestial', 222, -227, 'Guardian Mirror'),
  o('memory', 'relic', 'frost', -48, -360, 'Frozen Memory'),
  o('gate', 'relic', 'abyss', 340, 340, 'The Seventh Lock'),
  // Puzzles: activate runes in order (data = order)
  o('rune_v1', 'rune', 'verdant', -62, 58, 'Leaf Rune', { data: 1 }),
  o('rune_v2', 'rune', 'verdant', -54, 70, 'Root Rune', { data: 2 }),
  o('rune_v3', 'rune', 'verdant', -70, 72, 'Sky Rune', { data: 0 }),
  o('rune_f1', 'rune', 'frost', 56, -300, 'Ice Rune', { data: 2 }),
  o('rune_f2', 'rune', 'frost', 68, -292, 'Wind Rune', { data: 0 }),
  o('rune_f3', 'rune', 'frost', 70, -308, 'Star Rune', { data: 1 }),
  o('chest_puzzle_v', 'chest', 'verdant', -62, 68, 'Puzzle Vault', { secret: true, loot: [['starmetal', 2], ['gear_rare', 1], ['gold', 180]] }),
  o('chest_puzzle_f', 'chest', 'frost', 64, -300, 'Ice Vault', { secret: true, loot: [['starmetal', 3], ['gear_epic', 1], ['gold', 500]] }),
  // Thorn barriers (burn with fire) hiding treasure
  o('thorn1', 'thorns', 'verdant', 66, 72, 'Bramble Wall'),
  o('chest_thorn', 'chest', 'verdant', 66, 72, 'Hidden Cache', { secret: true, loot: [['gear_uncommon', 1], ['gold', 90], ['heartwood', 1]] }),
  o('chest_v1', 'chest', 'verdant', -118, 30, 'Riverside Chest', { loot: [['potion', 2], ['gold', 40]] }),
  o('chest_v2', 'chest', 'verdant', 30, -120, 'Temple Chest', { loot: [['gear_uncommon', 1], ['ore', 3]] }),
  o('chest_t1', 'chest', 'tidemark', -420, -60, 'Wreck Chest', { secret: true, loot: [['pearl', 2], ['gear_rare', 1], ['gold', 150]] }),
  o('chest_a1', 'chest', 'ashen', 395, -20, 'Fortress Chest', { loot: [['gear_rare', 1], ['ember', 3]] }),
  o('chest_s1', 'chest', 'shadow', 70, 260, 'Crypt Chest', { secret: true, loot: [['gear_epic', 1], ['essence', 3]] }),
  o('chest_c1', 'chest', 'celestial', 345, -258, 'Skyvault', { secret: true, loot: [['gear_epic', 1], ['stardust', 5], ['gold', 600]] }),
  o('chest_fr', 'chest', 'frost', -110, -270, 'Buried Chest', { secret: true, loot: [['gear_epic', 1], ['frostshard', 4]] }),
  o('chest_ab', 'chest', 'abyss', 230, 260, 'Royal Reliquary', { secret: true, loot: [['gear_legendary', 1], ['voidglass', 3], ['gold', 900]] }),
  // Fishing
  o('fish_t', 'fishing', 'tidemark', -368, 4, 'Saltmere Pier'),
  o('fish_v', 'fishing', 'verdant', -38, -32, 'River Pool'),
  o('fish_f', 'fishing', 'frost', 34, -345, 'Ice Hole'),
  // Braziers in the Monarch arena
  o('brz1', 'brazier', 'frost', -100, -388, 'Brazier'),
  o('brz2', 'brazier', 'frost', -72, -376, 'Brazier'),
  o('brz3', 'brazier', 'frost', -76, -402, 'Brazier'),
];

// Gathering nodes are scattered deterministically around each region.
const NODE_SPOTS: [number, number][] = [[-105, -40], [60, -55], [105, 45], [-45, 105], [45, 115], [-110, 70], [115, -40], [-30, -105]];
const NODE_ORE: Record<RegionId, string> = { verdant: 'ore', tidemark: 'ore', ashen: 'starmetal', shadow: 'ore', celestial: 'starmetal', frost: 'starmetal', abyss: 'voidglass' };
(Object.keys(REGIONS) as RegionId[]).forEach((r) => {
  if (r === 'celestial') {
    OBJECTS.push(o('ore_c1', 'ore', r, 232, -228, 'Star Vein', { loot: [['starmetal', 1]] }), o('herb_c1', 'herb', r, 318, -318, 'Sky Lotus', { loot: [['herb', 2]] }), o('herb_c2', 'herb', r, 374, -228, 'Sky Lotus', { loot: [['herb', 2]] }), o('ore_c2', 'ore', r, 214, -372, 'Ore Vein', { loot: [['ore', 3]] }));
    return;
  }
  NODE_SPOTS.forEach(([dx, dz], i) => {
    const kind = i % 2 ? 'ore' : 'herb';
    OBJECTS.push(o(`${kind}_${r}_${i}`, kind, r, REGIONS[r].cx + dx, REGIONS[r].cz + dz, kind === 'ore' ? (i > 4 ? 'Rich Vein' : 'Ore Vein') : 'Wild Herbs', { loot: kind === 'ore' ? [[i > 4 ? NODE_ORE[r] : 'ore', 2]] : [['herb', 2]] }));
  });
});

/** Footprint trails that lead to optional legendary hunts. */
export const HUNT_TRAILS: Record<string, { clue: string; pos: [number, number] }[]> = {
  moonhorn: [
    { clue: 'Silver hoofprints, still cold. It passed after dusk.', pos: [-30, 40] },
    { clue: 'Bark scraped high on the trunk. Antlers wider than a cart.', pos: [-55, 66] },
    { clue: 'A shed tine that hums in shadow. Shadow is its bane.', pos: [-80, 80] },
  ],
  colossus: [
    { clue: 'Deep square prints filled with seawater.', pos: [-285, -40] },
    { clue: 'A crushed rowboat. Scorch marks: it hates lightning.', pos: [-295, -75] },
    { clue: 'Barnacle flakes and lamp oil.', pos: [-278, -98] },
  ],
  behemoth: [
    { clue: 'Glassed footprints in the ash.', pos: [325, 40] },
    { clue: 'A boulder split by a horn. Frost would crack its hide.', pos: [350, 76] },
    { clue: 'Claw furrows still glowing.', pos: [368, 88] },
  ],
  roc: [
    { clue: 'A feather longer than your arm, crackling.', pos: [330, -258] },
    { clue: 'Scorched perch stones. Ice stiffens its wings.', pos: [362, -246] },
    { clue: 'The bones of something large, picked clean.', pos: [382, -232] },
  ],
  wyrm: [
    { clue: 'A furrow in the snow, as wide as a road.', pos: [40, -320] },
    { clue: 'Shed scales that steam near flame. Fire is the answer.', pos: [66, -350] },
    { clue: 'The ground is breathing.', pos: [80, -376] },
  ],
};
