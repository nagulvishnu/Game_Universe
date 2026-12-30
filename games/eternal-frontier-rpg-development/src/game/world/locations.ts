import { makeRng, WORLD_SEED, type Rng } from "../core/random";
import { BIOMES, type BiomeId } from "./biomes";
import { biomeIndexAt, rawHeight, registerBasins, registerFlatZones, WORLD_HALF, type Basin } from "./terrain";
import { SUB_REGIONS } from "./regions";
import { farmPlots } from "./plan";

export type LocationKind = "city" | "village" | "dungeon" | "landmark" | "boss";
export type DungeonType = "ruins" | "labyrinth" | "castle" | "nest" | "cave" | "temple" | "arcane" | "sunken";
export type LandmarkType = "elderwood" | "waterfall" | "obelisk" | "shrine" | "arch" | "tower" | "statue" | "crystalspire" | "ribcage" | "stones" | "lighthouse";
/** Developed cities are large and walled; developing towns are smaller, with farms and livestock. */
export type SettlementTier = "developed" | "developing";

export interface WorldLocation {
  id: string;
  kind: LocationKind;
  name: string;
  x: number;
  z: number;
  y: number;
  biome: BiomeId;
  radius: number;
  description: string;
  dungeonType?: DungeonType;
  landmark?: LandmarkType;
  bossId?: string;
  port?: boolean;
  tier?: SettlementTier;
}

const DEVELOPED = new Set(["Relay Haven", "Solene Dome", "Port Helix", "Cinder Foundry", "Prism Works", "Skyrest Platform"]);

const CITY_NAMES: [BiomeId, string][] = [
  ["verdant", "Relay Haven"], ["verdant", "Greenmoor Depot"], ["frost", "Icerail Station"], ["frost", "Northwatch Array"], ["solara", "Solene Dome"], ["solara", "Mirage Checkpoint"],
  ["azure", "Port Helix"], ["azure", "Tidewatch"], ["ember", "Cinder Foundry"], ["crystal", "Prism Works"], ["celestial", "Skyrest Platform"], ["ancient", "Last Beacon"],
];

const PRE = ["Ash", "Bolt", "Cinder", "Dune", "Echo", "Flint", "Grid", "Hex", "Iron", "Jet", "Kilo", "Lattice", "Mesa", "Node", "Orbit", "Pylon", "Quartz", "Rail", "Steel", "Tower", "Umber", "Vector", "Wire", "Zenith"];
const SUF = ["sector", "station", "depot", "outpost", "yard", "bay", "ridge", "works", "ward", "relay"];
const DUNGEON_WORD: Record<DungeonType, string> = {
  ruins: "Ruins", labyrinth: "Maze Tunnels", castle: "Bunker", nest: "Hive", cave: "Shafts", temple: "Core Lab", arcane: "Signal Vault", sunken: "Flooded Vault",
};
const DUNGEON_ADJ = ["Forgotten", "Weeping", "Silent", "Shattered", "Moonlit", "Buried", "Howling", "Verdant", "Ashen", "Starless", "Gilded", "Sleeping", "Thorned", "Hollow"];
const BIOME_DUNGEONS: Record<BiomeId, DungeonType[]> = {
  verdant: ["ruins", "nest", "cave", "castle"], frost: ["cave", "castle", "ruins"], solara: ["temple", "labyrinth", "ruins"], azure: ["sunken", "ruins", "cave"],
  ember: ["nest", "labyrinth", "castle"], crystal: ["cave", "arcane", "labyrinth"], celestial: ["arcane", "temple"], ancient: ["ruins", "temple", "nest", "labyrinth"],
};
const BIOME_LANDMARKS: Record<BiomeId, LandmarkType[]> = {
  verdant: ["elderwood", "waterfall", "stones", "shrine", "tower"], frost: ["obelisk", "statue", "ribcage", "tower"], solara: ["obelisk", "arch", "statue", "ribcage"],
  azure: ["tower", "arch", "shrine", "waterfall"], ember: ["ribcage", "obelisk", "statue"], crystal: ["crystalspire", "stones", "arch"], celestial: ["arch", "shrine", "crystalspire", "waterfall"],
  ancient: ["elderwood", "ribcage", "stones", "statue"],
};
const LANDMARK_WORD: Record<LandmarkType, string> = {
  elderwood: "Elderwood", waterfall: "Falls", obelisk: "Obelisk", shrine: "Shrine", arch: "Arch", tower: "Watchtower", statue: "Colossus", crystalspire: "Spire", ribcage: "Titan Bones", stones: "Standing Stones", lighthouse: "Lighthouse",
};
const DESCRIPTIONS: Record<LandmarkType, string> = {
  elderwood: "A tree older than any kingdom, visible for leagues.", waterfall: "Mist and thunder pour from a lonely cliff.", obelisk: "Runes spiral up its weathered faces.",
  lighthouse: "A white tower that guides ships home. Its keeper lets climbers up to the lamp.", shrine: "A quiet shrine. Travellers leave offerings here.", arch: "The remains of a gate that once led somewhere grand.", tower: "An old lookout commanding the horizon.",
  statue: "A stone guardian whose name has been lost.", crystalspire: "It hums softly when the wind passes.", ribcage: "The bones of something impossibly large.", stones: "A ring of stones aligned to forgotten stars.",
};

export const BOSS_SITES: { bossId: string; biome: BiomeId; x: number; z: number; name: string }[] = [
  { bossId: "stagbreaker", biome: "verdant", x: -900, z: 720, name: "Relay Glade" },
  { bossId: "weavermother", biome: "verdant", x: 2900, z: -1900, name: "Weaver's Hollow" },
  { bossId: "cryo_wyrm", biome: "frost", x: 2200, z: -10400, name: "Cryo Summit" },
  { bossId: "harvester", biome: "solara", x: 10600, z: 7900, name: "The Harvest Flats" },
  { bossId: "tide_engine", biome: "azure", x: -11300, z: 3900, name: "Tidal Works" },
  { bossId: "reactor_tyrant", biome: "ember", x: 17200, z: -2600, name: "Reactor Caldera" },
  { bossId: "prism_sentinel", biome: "crystal", x: -3600, z: 12100, name: "The Prism Hall" },
  { bossId: "dawn_interceptor", biome: "celestial", x: 12900, z: -13500, name: "Dawn Relay" },
  { bossId: "dusk_protocol", biome: "verdant", x: -2600, z: -2300, name: "Protocol Vault" },
  { bossId: "oru_teth", biome: "ancient", x: -15600, z: -14800, name: "Gate of Halvar" },
];

export const START = { x: 3.4, z: 16 };

function slopeRaw(x: number, z: number) {
  return Math.hypot(rawHeight(x + 8, z) - rawHeight(x - 8, z), rawHeight(x, z + 8) - rawHeight(x, z - 8)) / 16;
}

/** The nearest dry spot a short walk from the sea, searched outward from (x, z); null if none. */
function coastalSpot(x: number, z: number, taken: WorldLocation[]): { x: number; z: number } | null {
  const sea = (px: number, pz: number) => rawHeight(px, pz) < -1;
  for (let r = 40; r <= 1400; r += 10) {
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const px = Math.round(x + Math.cos(a) * r), pz = Math.round(z + Math.sin(a) * r);
      const h = rawHeight(px, pz);
      if (h < 1.5 || h > 8 || slopeRaw(px, pz) > 0.3) continue;
      const near = [0, 1, 2, 3, 4, 5, 6, 7].some((j) => sea(px + Math.cos((j / 8) * Math.PI * 2) * 30, pz + Math.sin((j / 8) * Math.PI * 2) * 30));
      if (near && taken.every((l) => Math.hypot(l.x - px, l.z - pz) > l.radius + 40)) return { x: px, z: pz };
    }
  }
  return null;
}

/** Ponds and lakes for sub-regions that have water, kept clear of every settlement and dungeon. */
function generateWater(list: WorldLocation[]): { basins: Basin[]; falls: { x: number; z: number; r: number }[] } {
  const rng = makeRng(WORLD_SEED * 11 + 5);
  const basins: Basin[] = [];
  const falls: { x: number; z: number; r: number }[] = [];
  for (const region of SUB_REGIONS) {
    if (!region.water) continue;
    const r = region.water === "lake" ? 30 + rng() * 8 : 16 + rng() * 6;
    for (let attempt = 0; attempt < 2000; attempt++) {
      const x = Math.round(region.x + (rng() - 0.5) * 2400), z = Math.round(region.z + (rng() - 0.5) * 2400);
      if (BIOMES[biomeIndexAt(x, z)].id !== region.biome) continue;
      const h = rawHeight(x, z);
      if (h < 2 || h > 18 || slopeRaw(x, z) > 0.25) continue;
      if (list.some((l) => Math.hypot(l.x - x, l.z - z) < l.radius + r + 90)) continue;
      if (basins.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + r + 120)) continue;
      basins.push({ x, z, r });
      if (region.falls) falls.push({ x, z, r });
      break;
    }
  }
  return { basins, falls };
}

function generate(): WorldLocation[] {
  const rng = makeRng(WORLD_SEED * 7 + 3);
  const list: WorldLocation[] = [];
  const free = (x: number, z: number, gap: number) => list.every((l) => Math.hypot(l.x - x, l.z - z) > gap);
  const add = (l: Omit<WorldLocation, "y" | "biome"> & { biome?: BiomeId }) => {
    const y = Math.max(2.6, rawHeight(l.x, l.z));
    list.push({ ...l, y, biome: l.biome ?? BIOMES[biomeIndexAt(l.x, l.z)].id });
  };
  const find = (biome: BiomeId, r: Rng, spread: number, gap: number, maxSlope: number) => {
    const b = BIOMES.find((q) => q.id === biome)!;
    for (let attempt = 0; attempt < 500; attempt++) {
      const reach = spread * (0.15 + attempt / 500);
      const x = Math.round(b.anchor[0] + (r() - 0.5) * 2 * reach);
      const z = Math.round(b.anchor[1] + (r() - 0.5) * 2 * reach);
      if (Math.abs(x) > WORLD_HALF - 3000 || Math.abs(z) > WORLD_HALF - 3000) continue;
      if (BIOMES[biomeIndexAt(x, z)].id !== biome) continue;
      const h = rawHeight(x, z);
      if (h < 3 || slopeRaw(x, z) > maxSlope) continue;
      if (!free(x, z, gap)) continue;
      return { x, z };
    }
    return null;
  };

  // Hand-authored heartland around the starting village.
  add({ id: "hearthvale", kind: "village", name: "Halvar Station", x: 0, z: 0, radius: 62, tier: "developing", description: "A peaceful village where every adventure begins." });
  add({ id: "mossroot", kind: "dungeon", name: "Mossroot Bunker", x: 360, z: -300, radius: 16, dungeonType: "ruins", description: "Roots have split the old stonework open." });
  add({ id: "old-elder", kind: "landmark", name: "The Old Relay Mast", x: 240, z: 520, radius: 20, landmark: "elderwood", description: DESCRIPTIONS.elderwood });
  add({ id: "silverveil", kind: "landmark", name: "Silverveil Dam", x: -470, z: -420, radius: 30, landmark: "waterfall", description: DESCRIPTIONS.waterfall });
  add({ id: "dawnstones", kind: "landmark", name: "Dawn Monoliths", x: -210, z: 250, radius: 16, landmark: "stones", description: DESCRIPTIONS.stones });
  add({ id: "kingswatch", kind: "landmark", name: "King's Watchtower", x: 760, z: 180, radius: 14, landmark: "tower", description: DESCRIPTIONS.tower });
  for (const site of BOSS_SITES) {
    add({ id: `lair-${site.bossId}`, kind: "boss", name: site.name, x: site.x, z: site.z, radius: 40, bossId: site.bossId, biome: site.biome, description: "Something powerful dwells here." });
  }
  // the Leviathan's arena is wading-depth water rather than dry ground
  list.find((l) => l.bossId === "tide_engine")!.y = -1.2;
  for (const [biome, name] of CITY_NAMES) {
    const spot = name === "Relay Haven" ? { x: 1850, z: 650 } : find(biome, rng, 4200, 1500, 0.25);
    if (!spot) continue;
    const tier: SettlementTier = DEVELOPED.has(name) ? "developed" : "developing";
    add({ id: `city-${name.toLowerCase().replace(/\W+/g, "-")}`, kind: "city", name, ...spot, radius: tier === "developed" ? 130 : 95, biome, port: biome === "azure", tier, description: tier === "developed" ? `A great city of the ${BIOMES.find((b) => b.id === biome)!.name}.` : `A growing market town in the ${BIOMES.find((b) => b.id === biome)!.name}.` });
  }
  const used = new Set<string>(["Halvar Station"]);
  const uniqueName = (make: () => string) => {
    for (let i = 0; i < 40; i++) {
      const n = make();
      if (!used.has(n)) { used.add(n); return n; }
    }
    const n = `${make()} ${used.size}`;
    used.add(n);
    return n;
  };
  const pick = <T,>(arr: T[]) => arr[Math.floor(rng() * arr.length)];
  // a lighthouse on the shore of every port city
  for (const port of list.filter((l) => l.port)) {
    const spot = coastalSpot(port.x, port.z, list);
    if (spot) add({ id: `lighthouse-${port.id}`, kind: "landmark", name: `${port.name} Light`, ...spot, radius: 14, biome: "azure", landmark: "lighthouse", description: DESCRIPTIONS.lighthouse });
  }
  for (let i = 0; i < 40; i++) {
    const biome = BIOMES[i % BIOMES.length].id;
    const spot = find(biome, rng, 4800, 750, 0.22);
    if (!spot) continue;
    add({ id: `village-${i}`, kind: "village", name: uniqueName(() => pick(PRE) + pick(SUF)), ...spot, radius: 60, biome, tier: "developing", description: "A small settlement of hardy folk, with fields and animals." });
  }
  for (let i = 0; i < 55; i++) {
    const biome = BIOMES[i % BIOMES.length].id;
    const spot = find(biome, rng, 5200, 420, 0.45);
    if (!spot) continue;
    const type = pick(BIOME_DUNGEONS[biome]);
    add({ id: `dungeon-${i}`, kind: "dungeon", name: uniqueName(() => `${pick(DUNGEON_ADJ)} ${DUNGEON_WORD[type]} of ${pick(PRE)}${pick(SUF)}`), ...spot, radius: 16, biome, dungeonType: type, description: "An entrance leads down into darkness." });
  }
  for (let i = 0; i < 96; i++) {
    const biome = BIOMES[i % BIOMES.length].id;
    const spot = find(biome, rng, 5500, 360, 0.5);
    if (!spot) continue;
    const type = pick(BIOME_LANDMARKS[biome]);
    add({ id: `landmark-${i}`, kind: "landmark", name: uniqueName(() => `${pick(PRE)}${pick(SUF)} ${LANDMARK_WORD[type]}`), ...spot, radius: 16, biome, landmark: type, description: DESCRIPTIONS[type] });
  }
  // ponds and lakes, with a waterfall standing on the northern shore of some of them
  const water = generateWater(list);
  registerBasins(water.basins);
  BASINS.push(...water.basins);
  water.falls.forEach((f, i) => {
    const spot = { x: Math.round(f.x), z: Math.round(f.z - f.r * 0.8 - 4) };
    add({ id: `falls-${i}`, kind: "landmark", name: uniqueName(() => `${pick(PRE)}${pick(SUF)} Falls`), ...spot, radius: 24, landmark: "waterfall", description: DESCRIPTIONS.waterfall });
  });
  return list;
}

/** Ponds and lakes, filled in while the world is generated. */
export const BASINS: Basin[] = [];

export const LOCATIONS: WorldLocation[] = generate();
export const LOCATION_BY_ID = new Map(LOCATIONS.map((l) => [l.id, l]));

registerFlatZones([
  ...LOCATIONS.map((l) => ({ x: l.x, z: l.z, y: l.y, r: l.kind === "city" ? l.radius + 15 : l.radius + 6 })),
  // farm fields sit level so the crops and fences do not float or sink
  ...LOCATIONS.flatMap((l) => farmPlots(l).map((f) => ({ x: l.x + f.x, z: l.z + f.z, y: l.y, r: Math.max(f.w, f.d) / 2 + 4 }))),
]);

export function locationsNear(x: number, z: number, radius: number): WorldLocation[] {
  return LOCATIONS.filter((l) => Math.abs(l.x - x) < radius && Math.abs(l.z - z) < radius && Math.hypot(l.x - x, l.z - z) < radius);
}
