export type BiomeId = "verdant" | "frost" | "solara" | "azure" | "ember" | "crystal" | "celestial" | "ancient";

export type FloraKind =
  | "oak" | "pine" | "birch" | "snowpine" | "palm" | "cactus" | "deadtree" | "emberTree"
  | "crystal" | "blossom" | "giant" | "rock" | "bush" | "flower" | "mushroom" | "fern";

export interface Biome {
  id: BiomeId;
  name: string;
  description: string;
  anchor: [number, number];
  base: number;
  hill: number;
  mountain: number;
  ground: number;
  ground2: number;
  rock: number;
  snowLine: number;
  treeDensity: number;
  trees: FloraKind[];
  undergrowth: FloraKind[];
  grass: number; // grass tint, 0 = none
  level: number; // baseline monster level
}

export const BIOMES: Biome[] = [
  { id: "verdant", name: "Verdant Kingdom", description: "Ancient forests, bright rivers and gentle valleys.", anchor: [0, 0], base: 12, hill: 22, mountain: 90,
    ground: 0x6dbb4e, ground2: 0x4f9e48, rock: 0x8a8678, snowLine: 150, treeDensity: 0.55, trees: ["oak", "oak", "pine", "birch", "blossom"], undergrowth: ["bush", "flower", "flower", "fern", "rock"], grass: 0x7fce54, level: 1 },
  { id: "frost", name: "Frostfall Highlands", description: "Snowbound peaks and frozen waters.", anchor: [1000, -9500], base: 45, hill: 40, mountain: 420,
    ground: 0xc9dcef, ground2: 0xa6bfde, rock: 0x6e7890, snowLine: 40, treeDensity: 0.3, trees: ["snowpine", "snowpine", "deadtree"], undergrowth: ["rock", "rock", "bush"], grass: 0, level: 12 },
  { id: "solara", name: "Solara Desert", description: "A sea of sand hiding forgotten temples.", anchor: [9500, 7000], base: 10, hill: 14, mountain: 70,
    ground: 0xf0cf85, ground2: 0xe3b569, rock: 0xb97c4f, snowLine: 999, treeDensity: 0.05, trees: ["cactus", "cactus", "deadtree", "palm"], undergrowth: ["rock", "cactus"], grass: 0, level: 10 },
  { id: "azure", name: "Azure Coast", description: "White beaches, harbours and scattered isles.", anchor: [-10000, 2500], base: 5, hill: 14, mountain: 60,
    ground: 0x86cf6a, ground2: 0xf3dfa6, rock: 0x9b9180, snowLine: 999, treeDensity: 0.22, trees: ["palm", "palm", "blossom", "oak"], undergrowth: ["bush", "flower", "rock"], grass: 0x9ada62, level: 7 },
  { id: "ember", name: "Emberfall Expanse", description: "Basalt fields under a smoking sky.", anchor: [16000, -2000], base: 24, hill: 30, mountain: 300,
    ground: 0x4a3b3d, ground2: 0x6b3a2e, rock: 0x2c2429, snowLine: 999, treeDensity: 0.1, trees: ["emberTree", "deadtree"], undergrowth: ["rock", "rock", "crystal"], grass: 0, level: 22 },
  { id: "crystal", name: "Crystal Depths", description: "Glimmering spires above endless caverns.", anchor: [-3000, 11000], base: 18, hill: 28, mountain: 160,
    ground: 0x6f7fb5, ground2: 0x8a6fb8, rock: 0x4d4a73, snowLine: 999, treeDensity: 0.2, trees: ["crystal", "crystal", "pine"], undergrowth: ["mushroom", "mushroom", "crystal", "rock"], grass: 0x8fa3e6, level: 16 },
  { id: "celestial", name: "Celestial Highlands", description: "Sky-islands drift above emerald plateaus.", anchor: [12000, -13000], base: 90, hill: 45, mountain: 260,
    ground: 0x8ee0b0, ground2: 0xb6e7d5, rock: 0xb9b4cf, snowLine: 340, treeDensity: 0.25, trees: ["blossom", "blossom", "birch"], undergrowth: ["flower", "flower", "crystal"], grass: 0xa6f0bd, level: 28 },
  { id: "ancient", name: "Ancient Frontier", description: "Untamed wilds where old giants still walk.", anchor: [-15000, -14000], base: 30, hill: 55, mountain: 240,
    ground: 0x3f7a4a, ground2: 0x6a6b3a, rock: 0x57574f, snowLine: 260, treeDensity: 0.65, trees: ["giant", "oak", "pine", "deadtree"], undergrowth: ["fern", "fern", "mushroom", "rock"], grass: 0x5c9b4a, level: 34 },
];

export const BIOME_INDEX: Record<BiomeId, number> = Object.fromEntries(BIOMES.map((b, i) => [b.id, i])) as Record<BiomeId, number>;
