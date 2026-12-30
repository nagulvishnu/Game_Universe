import { BIOMES, type BiomeId } from "./biomes";

/**
 * Each biome is split into three named sub-regions. A point belongs to the
 * sub-region whose seed is nearest (within its biome), so the split is fully
 * deterministic and needs no save data.
 */
export interface SubRegion {
  id: string;
  name: string;
  biome: BiomeId;
  blurb: string;
  x: number;
  z: number;
  /** Tree density multiplier: above 1 is dense forest, below 1 is open ground. */
  trees: number;
  /** Whether a pond or lake is carved into this sub-region. */
  water?: "pond" | "lake";
  /** Whether a waterfall stands beside that water. */
  falls?: boolean;
}

/** Per-sub-region character: dense forest, open grassland, and where the water is. */
const TRAITS: Record<string, { trees: number; water?: "pond" | "lake"; falls?: boolean }> = {
  heartwood: { trees: 2.4, water: "pond" },
  mistmere: { trees: 1.6, water: "lake" },
  sunmeadow: { trees: 0.35, water: "pond" },
  glacier: { trees: 0.7 },
  frozenlakes: { trees: 0.6, water: "lake", falls: true },
  windspire: { trees: 0.5 },
  dunesea: { trees: 0.5 },
  templeroad: { trees: 0.7 },
  oasis: { trees: 1.1, water: "pond" },
  whitesands: { trees: 0.6 },
  reefs: { trees: 0.9 },
  stormisles: { trees: 1.0 },
  ashplains: { trees: 0.6 },
  lavatubes: { trees: 0.8 },
  caldera: { trees: 0.5 },
  shimmercaves: { trees: 1.0 },
  spirewoods: { trees: 1.9 },
  lumenvale: { trees: 1.2, water: "pond", falls: true },
  sunlitplateau: { trees: 0.7 },
  cloudsteppe: { trees: 0.4, water: "pond" },
  skyfall: { trees: 0.9 },
  elderwilds: { trees: 2.2 },
  sunkengroves: { trees: 1.9, water: "lake", falls: true },
  giantsrest: { trees: 1.5 },
};

const SPREAD = 2600;

const LAYOUT: Record<BiomeId, [id: string, name: string, blurb: string][]> = {
  verdant: [
    ["heartwood", "Heartwood Forest", "Oaks older than the roads, thick with bramble."],
    ["mistmere", "Mistmere Marsh", "Reeds, mist and things that croak after dark."],
    ["sunmeadow", "Sunmeadow", "Open grass where the herds graze in gold light."],
  ],
  frost: [
    ["glacier", "Glacier Reach", "Blue ice fields and crevasses that swallow sound."],
    ["frozenlakes", "Frozen Lakes", "Wide white lakes with fish waiting under the ice."],
    ["windspire", "Windspire Peaks", "Thin air, gale winds and harpies on the cliffs."],
  ],
  solara: [
    ["dunesea", "Dune Sea", "Endless sand that hides whatever walks beneath it."],
    ["templeroad", "Temple Road", "A buried road of broken idols and watching hawks."],
    ["oasis", "Palm Oasis", "Green water in the heat, guarded by vipers."],
  ],
  azure: [
    ["whitesands", "White Sands", "Bright beaches where hermits shelter in borrowed shells."],
    ["reefs", "Coral Reefs", "Shallows of colour and the wardens who guard them."],
    ["stormisles", "Stormstrait Isles", "Cliffs that draw lightning and the things that feed on it."],
  ],
  ember: [
    ["ashplains", "Ash Plains", "Grey fields that smoke underfoot."],
    ["lavatubes", "Lava Tubes", "Hollow rivers of cooling stone."],
    ["caldera", "Caldera Rim", "The lip of the great volcano, hot and loud."],
  ],
  crystal: [
    ["shimmercaves", "Shimmer Caverns", "Crystal walls that throw your light back at you."],
    ["spirewoods", "Spirewoods", "Trees of crystal humming in the dark."],
    ["lumenvale", "Lumen Vale", "A valley of glowing mushrooms and soft lights."],
  ],
  celestial: [
    ["sunlitplateau", "Sunlit Plateau", "High grass and gold light, close to the sky."],
    ["cloudsteppe", "Cloud Steppe", "Wide plains where the clouds come down to graze."],
    ["skyfall", "Skyfall Cliffs", "Where the fallen stars came to ground."],
  ],
  ancient: [
    ["elderwilds", "Elder Wilds", "Old forest where the paths were lost long ago."],
    ["sunkengroves", "Sunken Groves", "Groves half under green water, older than memory."],
    ["giantsrest", "Giant's Rest", "Hills shaped like sleeping giants."],
  ],
};

export const SUB_REGIONS: SubRegion[] = BIOMES.flatMap((biome, i) => {
  const [ax, az] = biome.anchor;
  return LAYOUT[biome.id].map(([id, name, blurb], k) => {
    const angle = [0, 1.2, 4.2][k] + i * 0.6;
    const r = k === 0 ? 0 : SPREAD;
    const traits = TRAITS[id] ?? { trees: 1 };
    return { id, name, biome: biome.id, blurb, x: ax + Math.cos(angle) * r, z: az + Math.sin(angle) * r, ...traits };
  });
});

export const SUB_REGION_BY_ID = new Map(SUB_REGIONS.map((r) => [r.id, r]));

/** The sub-region a point falls in, given its biome (nearest seed within that biome). */
export function subRegionAt(x: number, z: number, biome: BiomeId): SubRegion {
  let best = SUB_REGIONS.find((r) => r.biome === biome)!;
  let bestD = Infinity;
  for (const r of SUB_REGIONS) {
    if (r.biome !== biome) continue;
    const d = (r.x - x) ** 2 + (r.z - z) ** 2;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}
