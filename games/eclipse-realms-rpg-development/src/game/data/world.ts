export type RegionId = "verdant" | "tidemark" | "ashen" | "shadow" | "celestial" | "frost" | "abyss";

export interface RegionDef {
  id: RegionId;
  name: string;
  x: number;
  z: number;
  level: number;
  base: number; // road elevation at center
  ground: [number, number, number]; // low, high, cliff colors
  sky: number;
  fog: number;
  fogFar: number;
  light: number;
  lightIntensity: number;
  weathers: ("clear" | "rain" | "storm" | "snow" | "fog" | "ash" | "wind")[];
  music: { root: number; scale: number[]; tempo: number };
  props: { kind: string; density: number }[];
  wildlife: string[];
}

export const REGIONS: Record<RegionId, RegionDef> = {
  verdant: {
    id: "verdant", name: "Verdant Reach", x: 0, z: 0, level: 1, base: 7,
    ground: [0x3f7d3a, 0x8dbb4e, 0x6d6553], sky: 0x8fc7ee, fog: 0xa9d4e0, fogFar: 300, light: 0xfff2d6, lightIntensity: 2.2,
    weathers: ["clear", "clear", "rain", "storm", "fog"],
    music: { root: 196, scale: [0, 2, 4, 7, 9], tempo: 72 },
    props: [{ kind: "oak", density: 22 }, { kind: "pine", density: 9 }, { kind: "bush", density: 16 }, { kind: "grass", density: 170 }, { kind: "rock", density: 5 }, { kind: "flower", density: 40 }],
    wildlife: ["deer", "deer", "glimmer", "bird", "wolf", "wolf", "spider", "thornbeast", "goblin", "boar", "guardian"],
  },
  tidemark: {
    id: "tidemark", name: "Tidemark Coast", x: -40, z: 540, level: 5, base: 4,
    ground: [0xe6d29a, 0x86b35c, 0x8d8574], sky: 0x7fd0f5, fog: 0xbfe6f0, fogFar: 340, light: 0xfff6df, lightIntensity: 2.5,
    weathers: ["clear", "clear", "rain", "storm", "wind"],
    music: { root: 220, scale: [0, 2, 4, 6, 7, 11], tempo: 80 },
    props: [{ kind: "palm", density: 8 }, { kind: "coral", density: 14 }, { kind: "rock", density: 8 }, { kind: "grass", density: 50 }, { kind: "bush", density: 5 }],
    wildlife: ["crab", "crab", "fish", "fish", "bird", "raider", "raider", "serpent", "coralbeast"],
  },
  ashen: {
    id: "ashen", name: "Ashen Highlands", x: 560, z: 60, level: 9, base: 18,
    ground: [0x3a2e2c, 0x6a4a3c, 0x241c1c], sky: 0x9a5a45, fog: 0x7a4a40, fogFar: 250, light: 0xffb08a, lightIntensity: 1.9,
    weathers: ["ash", "ash", "clear", "storm"],
    music: { root: 146.8, scale: [0, 1, 4, 5, 7, 8], tempo: 92 },
    props: [{ kind: "spire", density: 9 }, { kind: "rock", density: 16 }, { kind: "deadtree", density: 8 }, { kind: "emberrock", density: 7 }],
    wildlife: ["firewolf", "firewolf", "golem", "wyvern", "giant", "boar"],
  },
  shadow: {
    id: "shadow", name: "Shadowfall", x: -560, z: 60, level: 13, base: 6,
    ground: [0x2b2a3d, 0x3d3550, 0x1c1a26], sky: 0x2a2440, fog: 0x342c4a, fogFar: 170, light: 0x9a8cd8, lightIntensity: 1.3,
    weathers: ["fog", "fog", "rain", "clear"],
    music: { root: 130.8, scale: [0, 2, 3, 7, 8], tempo: 60 },
    props: [{ kind: "deadtree", density: 22 }, { kind: "grave", density: 9 }, { kind: "mushroom", density: 18 }, { kind: "rock", density: 5 }, { kind: "grass", density: 45 }],
    wildlife: ["assassin", "cursed", "cursed", "voidling", "phantom", "spider"],
  },
  celestial: {
    id: "celestial", name: "Celestial Dominion", x: 40, z: -560, level: 17, base: 36,
    ground: [0xc8d9a8, 0xf0ecd2, 0xd8c9a8], sky: 0xa8cfff, fog: 0xdde8ff, fogFar: 320, light: 0xfff4c8, lightIntensity: 2.4,
    weathers: ["clear", "clear", "wind", "fog"],
    music: { root: 261.6, scale: [0, 2, 4, 6, 7, 9], tempo: 68 },
    props: [{ kind: "blossom", density: 12 }, { kind: "pillar", density: 4 }, { kind: "flower", density: 80 }, { kind: "crystal", density: 4 }, { kind: "grass", density: 80 }],
    wildlife: ["glimmer", "bird", "skyguard", "celknight", "windspirit", "sentinel"],
  },
  frost: {
    id: "frost", name: "Frostveil Expanse", x: -470, z: -450, level: 21, base: 24,
    ground: [0xdfeaf5, 0xffffff, 0x70819a], sky: 0xb5c8de, fog: 0xcad9ea, fogFar: 220, light: 0xdcebff, lightIntensity: 2,
    weathers: ["snow", "snow", "clear", "fog", "storm"],
    music: { root: 174.6, scale: [0, 2, 3, 5, 7, 10], tempo: 64 },
    props: [{ kind: "snowpine", density: 16 }, { kind: "icespike", density: 7 }, { kind: "rock", density: 8 }],
    wildlife: ["frostwolf", "frostwolf", "troll", "wraith", "frostdrake", "deer"],
  },
  abyss: {
    id: "abyss", name: "Abyssal Depths", x: 500, z: 500, level: 26, base: 3,
    ground: [0x1a1426, 0x2c2140, 0x120e1a], sky: 0x07040f, fog: 0x140a24, fogFar: 150, light: 0x8a6cff, lightIntensity: 1.1,
    weathers: ["fog", "clear"],
    music: { root: 110, scale: [0, 1, 3, 6, 7, 10], tempo: 56 },
    props: [{ kind: "crystal", density: 10 }, { kind: "stalagmite", density: 16 }, { kind: "pillar", density: 5 }, { kind: "mushroom", density: 14 }],
    wildlife: ["abyssal", "abyssal", "corrupted", "horror", "voidling"],
  },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];

export const ROADS: [RegionId, RegionId][] = [
  ["verdant", "tidemark"], ["verdant", "ashen"], ["verdant", "shadow"], ["verdant", "celestial"],
  ["verdant", "frost"], ["verdant", "abyss"], ["frost", "celestial"], ["shadow", "frost"], ["tidemark", "abyss"], ["ashen", "abyss"],
];

export type PoiKind =
  | "waypoint" | "village" | "inn" | "blacksmith" | "merchant" | "healer" | "board" | "guild" | "npc"
  | "chest" | "node_herb" | "node_ore" | "node_crystal" | "fishing" | "lore" | "ruin" | "temple" | "cave"
  | "dungeon" | "lair" | "puzzle" | "clue" | "shipwreck" | "updraft" | "climb" | "seal" | "portal";

export interface Poi {
  id: string;
  kind: PoiKind;
  region: RegionId;
  x: number;
  z: number;
  name: string;
  npc?: string;
  data?: string;
  dy?: number;
}

const list: Poi[] = [];
const add = (region: RegionId, kind: PoiKind, dx: number, dz: number, name: string, extra: Partial<Poi> = {}) => {
  const r = REGIONS[region];
  list.push({ id: extra.id ?? `${region}_${kind}_${list.length}`, kind, region, x: r.x + dx, z: r.z + dz, name, ...extra });
};

function settlement(region: RegionId, dx: number, dz: number, name: string, inn: string, smith: string, merchant: string, healer: string) {
  add(region, "village", dx, dz, name, { id: `${region}_village` });
  add(region, "waypoint", dx, dz, `${name} Waystone`, { id: `wp_${region}` });
  add(region, "inn", dx - 14, dz - 8, `${inn}`, { npc: inn });
  add(region, "blacksmith", dx + 14, dz - 7, `${smith}`, { npc: smith });
  add(region, "merchant", dx + 13, dz + 10, `${merchant}`, { npc: merchant });
  add(region, "healer", dx - 13, dz + 10, `${healer}`, { npc: healer });
  add(region, "board", dx + 3, dz + 16, "Quest Board");
}

// Verdant Reach
settlement("verdant", 18, 22, "Willowmere", "Innkeeper Tansy", "Smith Orrin", "Merchant Pell", "Healer Ysolde");
add("verdant", "npc", 12, 19, "Elder Maren", { npc: "maren", id: "npc_maren" });
add("verdant", "npc", 25, 27, "Hunter Bram", { npc: "bram", id: "npc_bram" });
add("verdant", "guild", 4, 34, "Hunters' Guild", { npc: "Guildmaster Voss" });
add("verdant", "seal", -28, -16, "First Seal Shrine", { id: "seal_first" });
add("verdant", "ruin", -70, -60, "Mossfall Ruins", { id: "ruin_mossfall" });
add("verdant", "temple", 96, -84, "Abandoned Sun Temple", { id: "temple_sun" });
add("verdant", "lair", -105, -105, "Elderwood Hollow", { id: "lair_elderwood", data: "elderwood" });
add("verdant", "cave", 110, 62, "Whisperroot Cave", { id: "cave_whisper" });
add("verdant", "dungeon", -96, 70, "Rootbound Catacombs", { id: "dg_verdant" });
add("verdant", "puzzle", 84, -36, "Warden's Brazier", { id: "brazier_1", data: "fire" });
add("verdant", "puzzle", 98, -20, "Warden's Brazier", { id: "brazier_2", data: "fire" });
add("verdant", "puzzle", 112, -40, "Warden's Brazier", { id: "brazier_3", data: "fire" });
add("verdant", "lair", 98, -34, "Warden's Circle", { id: "lair_colossus", data: "colossus" });
add("verdant", "lair", -20, 140, "Stormfang Den", { id: "lair_stormfang", data: "stormfang" });
add("verdant", "climb", 52, -58, "Vinewall Lookout", { id: "climb_1" });
add("verdant", "fishing", 60, 4, "Mirror Pool");

// Tidemark Coast
settlement("tidemark", 20, -60, "Saltmarrow", "Innkeeper Doss", "Smith Kelda", "Merchant Rhun", "Healer Ama");
add("tidemark", "npc", 27, -58, "Fisher Isla", { npc: "isla", id: "npc_isla" });
add("tidemark", "ruin", 86, 82, "Drowned Observatory", { id: "ruin_drowned" });
add("tidemark", "shipwreck", -96, 66, "Wreck of the Gannet", { id: "wreck_gannet" });
add("tidemark", "lair", 0, 70, "Leviathan's Shallows", { id: "lair_leviathan", data: "leviathan" });
add("tidemark", "lair", -112, 74, "The Admiral's Deck", { id: "lair_admiral", data: "admiral" });
add("tidemark", "cave", 130, -10, "Tidal Grotto", { id: "cave_tidal" });
add("tidemark", "dungeon", -130, -20, "Sunken Vault", { id: "dg_tidemark" });
add("tidemark", "fishing", 40, 30, "Snapper Shoals");
add("tidemark", "fishing", -50, 40, "Gull Rocks");

// Ashen
settlement("ashen", -70, 10, "Cinderwatch", "Keeper Morro", "Smith Vanna", "Trader Izzik", "Healer Brin");
add("ashen", "npc", -63, 12, "Captain Rook", { npc: "rook", id: "npc_rook" });
add("ashen", "ruin", 30, -80, "Fallen Bastion", { id: "ruin_bastion" });
add("ashen", "lair", 80, 20, "The Burning Crown", { id: "lair_inferno", data: "inferno" });
add("ashen", "cave", 10, 90, "Ember Cavern", { id: "cave_ember" });
add("ashen", "dungeon", 90, -90, "Forge of Ruin", { id: "dg_ashen" });
add("ashen", "climb", -10, -40, "Watchtower Scarp", { id: "climb_2" });

// Shadowfall
settlement("shadow", 80, -16, "Gloamhollow", "Keeper Nyra", "Smith Obed", "Trader Sable", "Sister Wren");
add("shadow", "npc", 87, -14, "Vesper", { npc: "vesper", id: "npc_vesper" });
add("shadow", "ruin", -20, -70, "Bell Graveyard", { id: "ruin_graveyard" });
add("shadow", "lair", -90, 16, "Executioner's Court", { id: "lair_executioner", data: "executioner" });
add("shadow", "portal", 10, 60, "Shadow Rift", { id: "portal_shadow" });
add("shadow", "cave", -30, 100, "Hollow Barrow", { id: "cave_barrow" });
add("shadow", "dungeon", 30, -110, "Sorrow Crypt", { id: "dg_shadow" });

// Celestial
settlement("celestial", -14, 82, "Aurelle", "Host Ilvari", "Smith Cael", "Trader Miren", "Cleric Sefa");
add("celestial", "npc", -7, 84, "Oracle Seren", { npc: "seren", id: "npc_seren" });
add("celestial", "temple", 70, -10, "Temple of Seven Lights", { id: "temple_lights" });
add("celestial", "lair", 0, -60, "Arbiter's Garden", { id: "lair_seraph", data: "seraph" });
add("celestial", "updraft", 62, 38, "Skyward Current", { id: "updraft_1" });
add("celestial", "updraft", -70, -10, "Skyward Current", { id: "updraft_2" });
add("celestial", "dungeon", -100, -60, "Vault of Heavens", { id: "dg_celestial" });
add("celestial", "puzzle", 62, 6, "Light Mirror", { id: "mirror_1", data: "light" });
add("celestial", "puzzle", 78, 6, "Light Mirror", { id: "mirror_2", data: "light" });

// Frostveil
settlement("frost", 60, 50, "Hearthrime", "Keeper Olan", "Smith Hedda", "Trader Juno", "Healer Pim");
add("frost", "npc", 67, 52, "Sage Ivo", { npc: "ivo", id: "npc_ivo" });
add("frost", "ruin", -40, 40, "Frozen Archive", { id: "ruin_archive" });
add("frost", "lair", -40, -60, "Throne of Winter", { id: "lair_monarch", data: "monarch" });
add("frost", "cave", 90, -40, "Glimmer Ice Cave", { id: "cave_ice" });
add("frost", "dungeon", -100, 20, "Glacier Halls", { id: "dg_frost" });
add("frost", "fishing", 10, 0, "Frozen Lake Hole");

// Abyss
settlement("abyss", -75, -75, "Last Lantern", "Keeper Vell", "Smith Dorn", "Trader Moth", "Healer Oona");
add("abyss", "npc", -68, -73, "Echo of the Maker", { npc: "echo", id: "npc_echo" });
add("abyss", "ruin", -10, 60, "City of Makers", { id: "ruin_city" });
add("abyss", "lair", 50, 50, "The Sealed Chamber", { id: "lair_devourer", data: "devourer" });
add("abyss", "dungeon", 60, -60, "Nadir Labyrinth", { id: "dg_abyss" });

// Scattered chests, resources, lore, clues
const golden = 2.399963;
const regionKeys = Object.keys(REGIONS) as RegionId[];
regionKeys.forEach((rid, ri) => {
  const scatter = (kind: PoiKind, n: number, name: string, offset: number, inner: number, outer: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i + offset + ri * 0.7) * golden;
      const rad = inner + ((outer - inner) * ((i * 37 + ri * 11 + offset * 13) % 17)) / 16;
      add(rid, kind, Math.cos(a) * rad, Math.sin(a) * rad, name, { id: `${rid}_${kind}_${i}` });
    }
  };
  scatter("chest", 7, "Treasure Chest", 1, 45, 160);
  scatter("node_herb", 10, "Moonherb", 9, 20, 130);
  scatter("node_ore", 8, "Ore Vein", 21, 30, 140);
  scatter("node_crystal", 4, "Aether Crystal", 33, 60, 150);
  scatter("lore", 2, "Lore Tablet", 45, 35, 110);
});

// Boss clues around lairs
for (const lair of list.filter((p) => p.kind === "lair")) {
  const boss = lair.data!;
  const names = ["Monster Tracks", "Hunter's Record", "Ravaged Camp"];
  names.forEach((n, i) => {
    const a = i * 2.1 + boss.length;
    const d = 26 + i * 12;
    list.push({ id: `clue_${boss}_${i}`, kind: "clue", region: lair.region, x: lair.x + Math.cos(a) * d, z: lair.z + Math.sin(a) * d, name: n, data: boss });
  });
}

export const POIS: Poi[] = list;
export const poiById = (id: string) => POIS.find((p) => p.id === id);
export const WORLD_RADIUS = 850;
