import type { BiomeId } from "../world/biomes";

export type BodyPlan = "quad" | "lizard" | "spider" | "scorpion" | "crab" | "golem" | "treant" | "skeleton" | "flyer" | "insect" | "serpent" | "elemental";
export type Feature = "horns" | "antlers" | "tusks" | "fangs" | "mane" | "spikes" | "crystals" | "wings" | "flame";
export type Temperament = "passive" | "neutral" | "territorial" | "aggressive";
export type Element = "physical" | "poison" | "frost" | "fire" | "arcane";

export interface Species {
  id: string;
  name: string;
  plan: BodyPlan;
  biomes: BiomeId[];
  level: number;
  temperament: Temperament;
  color: number;
  accent: number;
  eye?: number;
  features: Feature[];
  scale: number;
  drops: string[];
  active: "day" | "night" | "any";
  aquatic?: boolean;
  predator?: boolean;
  ranged?: boolean;
  element: Element;
  rare?: boolean;
  lore: string;
}

type Row = [string, string, BodyPlan, BiomeId[], number, Temperament, number, number, Feature[], number, string[], string, Partial<Species>?];

const ROWS: Row[] = [
  ["meadow_hare", "Meadow Hopper", "quad", ["verdant"], 1, "passive", 0xd9c2a0, 0xfff1dd, [], 0.42, ["soft_pelt"], "Shy grazers that bolt at the first footstep."],
  ["glade_stag", "Glade Stag", "quad", ["verdant", "celestial"], 4, "passive", 0xb0794a, 0xf1dfc0, ["antlers"], 1.05, ["soft_pelt", "horn"], "Its antlers are said to point toward fresh water.", { active: "day" }],
  ["forest_wolf", "Forest Wolf", "quad", ["verdant"], 3, "aggressive", 0x6d7482, 0xd8dde6, ["fangs", "mane"], 0.85, ["wolf_fang", "soft_pelt"], "Hunts in packs and howls at dusk.", { predator: true }],
  ["briar_boar", "Briar Boar", "quad", ["verdant", "ancient"], 4, "territorial", 0x7a5440, 0x4f3529, ["tusks", "spikes"], 0.95, ["thick_hide", "raw_meat"], "Charges anything that wanders too close to its wallow."],
  ["widow_weaver", "Widow Weaver", "spider", ["verdant", "ancient"], 5, "aggressive", 0x3c2f48, 0xc0486a, [], 0.9, ["spider_silk", "venom_sac"], "Spins snares between the oldest trunks.", { element: "poison", active: "night" }],
  ["sapling_treant", "Thornling Treant", "treant", ["verdant"], 7, "territorial", 0x6d4c33, 0x5aa648, [], 1.0, ["hardwood", "living_seed"], "A young guardian of the groves."],
  ["sting_wasp", "Amber Stinger", "insect", ["verdant", "solara"], 3, "neutral", 0xf2b632, 0x3a2a22, [], 0.55, ["venom_sac"], "Harmless until you disturb the nest.", { element: "poison", active: "day" }],
  ["frost_wolf", "Frost Wolf", "quad", ["frost"], 13, "aggressive", 0xdfe9f7, 0x8fb3df, ["fangs", "mane"], 1.0, ["frost_fang", "thick_hide"], "Its breath crystallises in the air.", { element: "frost", predator: true, eye: 0x6fd8ff }],
  ["snow_elk", "Snowhorn Elk", "quad", ["frost"], 11, "passive", 0xbfc7d6, 0xffffff, ["antlers", "mane"], 1.3, ["thick_hide", "horn"], "Great herds once crossed the frozen lakes."],
  ["ice_golem", "Rime Golem", "golem", ["frost"], 17, "territorial", 0xa9d4f0, 0xe8f6ff, ["crystals"], 1.35, ["frost_core", "iron_ore"], "Old ice that remembers how to walk.", { element: "frost", eye: 0x3fc8ff }],
  ["peak_eagle", "Gale Eagle", "flyer", ["frost", "celestial"], 15, "neutral", 0x8a6a4c, 0xf4efe4, [], 1.1, ["great_feather"], "Nests where no climber can follow.", { predator: true, active: "day" }],
  ["frost_wyvern", "Mountain Wyvern", "flyer", ["frost"], 21, "aggressive", 0x6c86ac, 0xc9ddf5, ["horns"], 1.8, ["wyvern_scale", "great_feather"], "Master of the high winds.", { element: "frost", ranged: true, rare: true }],
  ["snow_wisp", "Rime Wisp", "elemental", ["frost"], 16, "neutral", 0x9fdcff, 0xffffff, [], 0.8, ["frost_core", "mana_crystal"], "A lantern of cold light.", { element: "frost", ranged: true, active: "night" }],
  ["sand_skitter", "Dune Scorpion", "scorpion", ["solara"], 11, "aggressive", 0xc88a48, 0x7a4a2a, [], 0.9, ["chitin", "venom_sac"], "Buries itself and waits.", { element: "poison" }],
  ["sand_wyrm", "Sand Wyrm", "serpent", ["solara"], 17, "aggressive", 0xd6a866, 0x8a5a35, ["spikes", "horns"], 1.6, ["wyrm_scale", "sunstone"], "Feels footsteps through the sand.", { predator: true }],
  ["dune_fox", "Mirage Fox", "quad", ["solara"], 9, "passive", 0xf0b36a, 0xfff2d8, [], 0.55, ["soft_pelt"], "You are never sure you saw it."],
  ["sun_djinn", "Sun Spirit", "elemental", ["solara"], 15, "territorial", 0xffc14a, 0xfff0a0, ["horns"], 1.0, ["sunstone", "mana_crystal"], "Guards ruins older than the dunes.", { element: "fire", ranged: true }],
  ["tomb_guard", "Tomb Sentinel", "skeleton", ["solara", "ancient"], 14, "aggressive", 0xe3d3ae, 0xd2a13c, [], 1.1, ["ancient_coin", "iron_ore"], "Still keeping an oath nobody remembers.", { active: "night" }],
  ["shell_crab", "Tidewall Crab", "crab", ["azure"], 8, "territorial", 0xd9624a, 0xf5b58a, [], 1.0, ["chitin", "tidepearl"], "Its claw can crack a hull."],
  ["reef_serpent", "Sea Serpent", "serpent", ["azure"], 19, "aggressive", 0x2c8c9c, 0xbdeee0, ["mane", "horns"], 1.8, ["wyrm_scale", "tidepearl"], "Sailors paint eyes on their boats to ward it off.", { aquatic: true, predator: true, rare: true }],
  ["gull_drake", "Gullwing Drake", "flyer", ["azure"], 7, "neutral", 0xf4f6f8, 0x74a9d8, [], 0.7, ["great_feather", "raw_meat"], "Thieves of sandwiches and shiny things.", { active: "day" }],
  ["reef_stalker", "Razorfin", "serpent", ["azure"], 10, "aggressive", 0x55708a, 0xd9e6ee, ["spikes"], 0.8, ["raw_meat", "wyrm_scale"], "A quick shadow under the waves.", { aquatic: true }],
  ["beach_lizard", "Sunback Lizard", "lizard", ["azure", "solara"], 6, "neutral", 0x76b86a, 0xf0d27a, [], 0.75, ["chitin", "raw_meat"], "Basks all day on warm stones."],
  ["drowned_sailor", "Drowned Corsair", "skeleton", ["azure"], 12, "aggressive", 0xa9c9bd, 0x3f6f77, [], 1.0, ["ancient_coin", "tidepearl"], "Walks the shore when the moon is up.", { active: "night" }],
  ["magma_hound", "Magma Hound", "quad", ["ember"], 23, "aggressive", 0x3a2528, 0xff6a2a, ["spikes", "fangs", "flame"], 1.15, ["ember_core", "thick_hide"], "Its paws leave glowing prints.", { element: "fire", predator: true, eye: 0xff8a2a }],
  ["fire_elemental", "Cinder Elemental", "elemental", ["ember"], 25, "aggressive", 0xff5a22, 0xffb13d, ["horns"], 1.2, ["ember_core", "emberite"], "A flame that hates the rain.", { element: "fire", ranged: true }],
  ["basalt_golem", "Basalt Golem", "golem", ["ember"], 27, "territorial", 0x352d33, 0xff7a2f, ["crystals", "horns"], 1.55, ["ember_core", "emberite"], "Sleeps as a boulder. Wakes as a problem.", { eye: 0xff7a2f }],
  ["ash_drake", "Ash Drake", "lizard", ["ember"], 29, "aggressive", 0x7a3430, 0x2b2024, ["wings", "horns", "spikes"], 1.6, ["wyvern_scale", "ember_core"], "Young kin of the volcano's tyrant.", { element: "fire", ranged: true, rare: true }],
  ["cinder_bat", "Cinder Bat", "flyer", ["ember"], 22, "neutral", 0x4a2a30, 0xff8c42, ["fangs"], 0.55, ["ember_core"], "Roosts in cooling lava tubes.", { element: "fire", active: "night" }],
  ["shard_crawler", "Shard Crawler", "spider", ["crystal"], 17, "aggressive", 0x574b8c, 0x8fe9ff, ["crystals"], 1.05, ["mana_crystal", "chitin"], "Grows gems on its back.", { eye: 0x8fe9ff }],
  ["prism_golem", "Prism Guardian", "golem", ["crystal"], 22, "territorial", 0x8d79c9, 0xc59bff, ["crystals"], 1.3, ["mana_crystal", "silver_ore"], "Built by hands long gone.", { element: "arcane", eye: 0x8fe9ff }],
  ["glow_moth", "Lumen Moth", "insect", ["crystal"], 14, "passive", 0xb9f4ff, 0xc59bff, [], 0.7, ["glowcap"], "Drifts between glowing mushrooms.", { active: "night" }],
  ["cave_lurker", "Cave Lurker", "lizard", ["crystal"], 19, "aggressive", 0x3f3a5c, 0x9d8fe0, ["spikes", "fangs"], 1.1, ["thick_hide", "venom_sac"], "Eyeless, but never lost.", { element: "poison", predator: true }],
  ["arcane_wisp", "Arcane Wisp", "elemental", ["crystal", "celestial"], 20, "neutral", 0x9a7bff, 0x8fe9ff, [], 0.85, ["mana_crystal", "starsilver"], "A spell that forgot to end.", { element: "arcane", ranged: true }],
  ["cloud_ram", "Nimbus Ram", "quad", ["celestial"], 28, "territorial", 0xffffff, 0xc9b6ff, ["horns", "mane"], 1.1, ["sky_fleece", "horn"], "Its wool smells of rain."],
  ["sky_serpent", "Aether Serpent", "serpent", ["celestial"], 33, "neutral", 0xbfe8ff, 0xffd97a, ["mane", "horns"], 1.5, ["starsilver", "wyrm_scale"], "Seen only by the patient.", { element: "arcane", rare: true, ranged: true }],
  ["dawn_griffon", "Dawn Harrier", "flyer", ["celestial"], 31, "aggressive", 0xe9b84a, 0xfff6e0, ["horns"], 1.5, ["great_feather", "starsilver"], "Strikes out of the rising sun.", { predator: true, active: "day" }],
  ["halo_sentinel", "Halo Sentinel", "skeleton", ["celestial"], 30, "territorial", 0xf6efdd, 0xe9b84a, ["horns"], 1.25, ["starsilver", "ancient_coin"], "Watches the islands for intruders.", { element: "arcane" }],
  ["moss_behemoth", "Moss Behemoth", "quad", ["ancient"], 38, "neutral", 0x55754a, 0x9bbf5a, ["horns", "spikes", "tusks"], 2.4, ["thick_hide", "ancient_bark"], "A walking hill. Best left alone.", { rare: true }],
  ["elder_treant", "Elder Treant", "treant", ["ancient"], 36, "territorial", 0x4d3a2a, 0x2f7a46, ["horns"], 2.0, ["ancient_bark", "living_seed"], "Older than the kingdoms.", { eye: 0x9dff6a }],
  ["razor_raptor", "Razor Stalker", "lizard", ["ancient"], 35, "aggressive", 0x6a7a2f, 0xd9623a, ["spikes", "fangs", "mane"], 1.25, ["wyvern_scale", "raw_meat"], "Hunts in silent pairs.", { predator: true }],
  ["gloom_stag", "Gloom Stag", "quad", ["ancient", "crystal"], 32, "passive", 0x2f3350, 0x8fe9ff, ["antlers", "crystals"], 1.3, ["horn", "mana_crystal"], "A rare omen of good fortune.", { active: "night", rare: true, eye: 0x8fe9ff }],
  ["dread_knight", "Hollow Knight-Errant", "skeleton", ["ancient", "frost"], 30, "aggressive", 0x6b6f7d, 0x8a2f3a, ["horns"], 1.4, ["ancient_coin", "starsilver"], "Armour with nobody inside.", { active: "night", eye: 0xff4a5a }],
  ["grave_bones", "Restless Bones", "skeleton", ["verdant"], 5, "aggressive", 0xd8d2bc, 0x6a7a5a, [], 0.95, ["ancient_coin", "iron_ore"], "Stirs after dark near old ruins.", { active: "night" }],
  ["moss_golem", "Mossback Golem", "golem", ["verdant"], 9, "neutral", 0x7f8a72, 0x5aa648, [], 1.2, ["iron_ore", "living_seed"], "Birds nest on its shoulders.", { rare: true }],
];

export const SPECIES: Species[] = ROWS.map(([id, name, plan, biomes, level, temperament, color, accent, features, scale, drops, lore, extra]) => ({
  id, name, plan, biomes, level, temperament, color, accent, features, scale, drops, lore, active: "any", element: "physical", ...extra,
}));
export const SPECIES_BY_ID = new Map(SPECIES.map((s) => [s.id, s]));

export type BossAttack = "slam" | "charge" | "volley" | "breath" | "summon" | "eruption" | "leap" | "nova";

export interface Boss extends Species {
  title: string;
  hp: number;
  /** attacks unlocked per phase */
  phases: BossAttack[][];
  summons?: string;
  condition?: "night" | "storm" | "dawn" | "fourBosses";
  conditionText?: string;
  unique: string;
}

const boss = (id: string, name: string, title: string, plan: BodyPlan, biome: BiomeId, level: number, color: number, accent: number, features: Feature[], scale: number, hp: number, phases: BossAttack[][], unique: string, lore: string, extra: Partial<Boss> = {}): Boss => ({
  id, name, title, plan, biomes: [biome], level, temperament: "aggressive", color, accent, features, scale, hp, phases, unique, lore,
  drops: [unique], active: "any", element: "physical", ...extra,
});

export const BOSSES: Boss[] = [
  boss("elderhorn", "Verdigris", "The Elderhorn", "quad", "verdant", 8, 0x4f7a55, 0xb8e06a, ["antlers", "mane", "spikes"], 3, 900, [["charge", "slam"], ["charge", "slam", "eruption"]], "elderhorn_crest", "The forest's oldest stag, crowned in living wood.", { eye: 0xc8ff5a }),
  boss("silkqueen", "Ysolde", "The Silkmother", "spider", "verdant", 13, 0x2a1d38, 0xe0487a, ["crystals"], 3.6, 1500, [["leap", "volley"], ["leap", "volley", "summon"]], "queen_silk", "Every thread in the eastern wood leads back to her.", { element: "poison", summons: "widow_weaver", eye: 0xff4a8a }),
  boss("nightsovereign", "Morvane", "The Night Sovereign", "skeleton", "verdant", 18, 0x2b2638, 0x9a6bff, ["horns"], 3, 2400, [["slam", "summon"], ["nova", "summon", "leap"], ["nova", "charge", "volley"]], "sovereign_blade", "A king who refuses the dawn. He rises only after dark.", { element: "arcane", summons: "grave_bones", condition: "night", conditionText: "Only rises between dusk and dawn.", eye: 0xc08aff }),
  boss("rimefang", "Skaldrith", "Rimefang", "flyer", "frost", 24, 0x5b7fb8, 0xe2f2ff, ["horns", "fangs"], 4, 3600, [["breath", "volley"], ["breath", "leap", "eruption"], ["breath", "nova", "leap"]], "rimefang_heart", "The summit's wyvern. Its shadow brings winter.", { element: "frost", eye: 0x6fe0ff }),
  boss("dunemaw", "Khar-Uzun", "The Dunemaw", "serpent", "solara", 22, 0xb8864a, 0x5a3420, ["spikes", "horns", "mane"], 4.6, 3300, [["charge", "eruption"], ["charge", "eruption", "volley"]], "dunemaw_tooth", "It swallowed a caravan road, then the city at the end of it.", { eye: 0xff5a2a }),
  boss("leviathan", "Thalassor", "The Tide Leviathan", "serpent", "azure", 20, 0x1d5f7a, 0x7fe0d0, ["horns", "mane"], 5, 3000, [["volley", "charge"], ["volley", "nova", "charge"]], "leviathan_scale", "Stirs only when the sky breaks over the western sea.", { element: "frost", condition: "storm", conditionText: "Surfaces only during a storm.", aquatic: true }),
  boss("prismcolossus", "Aurelith", "The Prism Colossus", "golem", "crystal", 28, 0x6f5fb0, 0x8fe9ff, ["crystals", "horns"], 4, 4800, [["slam", "eruption"], ["slam", "volley", "eruption"], ["nova", "slam", "summon"]], "prism_core", "The hall sings, and the singer wakes.", { element: "arcane", summons: "shard_crawler", eye: 0x8fffff }),
  boss("pyraxis", "Pyraxis", "Tyrant of Embers", "lizard", "ember", 34, 0x5a1f22, 0xff7a2a, ["wings", "horns", "spikes", "fangs", "flame"], 4.6, 6800, [["breath", "slam"], ["breath", "leap", "eruption"], ["breath", "nova", "volley", "charge"]], "pyraxis_fang", "The caldera is its cradle and its throne.", { element: "fire", eye: 0xffd23a }),
  boss("seraphroc", "Ilyra", "The Dawn Roc", "flyer", "celestial", 38, 0xf2c45a, 0xffffff, ["horns"], 4.8, 7600, [["volley", "leap"], ["volley", "leap", "nova"], ["breath", "nova", "eruption"]], "dawn_plume", "Greets the first light above the floating isles.", { element: "arcane", condition: "dawn", conditionText: "Descends only at dawn (05:00-09:00).", eye: 0x6fd8ff }),
  boss("worldwarden", "Oru-Teth", "Warden of the Frontier", "treant", "ancient", 45, 0x3c3128, 0x3f8f52, ["horns", "crystals"], 5.2, 11000, [["slam", "eruption"], ["slam", "eruption", "summon", "volley"], ["nova", "eruption", "slam", "leap"]], "warden_heart", "The last gate between the known world and what was before.", { summons: "elder_treant", condition: "fourBosses", conditionText: "Awakens only after four other legends have fallen.", eye: 0x9dff6a }),
];
export const BOSS_BY_ID = new Map(BOSSES.map((b) => [b.id, b]));
