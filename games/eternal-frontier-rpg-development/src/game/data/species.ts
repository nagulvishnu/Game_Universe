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
  /** Sub-region id; when set, the species only roams that sub-region. */
  zone?: string;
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
  ["bramble_wolf", "Bramble Wolf", "quad", ["verdant"], 4, "aggressive", 0x5a6b4a, 0xb8d46a, ["fangs", "spikes"], 0.9, ["wolf_fang", "hardwood"], "Its coat is full of thorns that never fall out.", { zone: "heartwood", predator: true }],
  ["hollow_owl", "Hollow Owl", "flyer", ["verdant"], 6, "neutral", 0x8a7558, 0xffe9a8, ["fangs"], 0.7, ["great_feather", "soft_pelt"], "Hunts from inside old tree hollows.", { zone: "heartwood", active: "night" }],
  ["heartoak_sprout", "Heartoak Sprout", "treant", ["verdant"], 7, "territorial", 0x5b4a30, 0x7fd45a, [], 0.95, ["hardwood", "living_seed"], "A sapling that has decided to guard its grove.", { zone: "heartwood" }],
  ["marsh_croaker", "Marsh Croaker", "lizard", ["verdant"], 3, "neutral", 0x4f7a4a, 0xd6e86a, [], 0.7, ["raw_meat", "glowcap"], "Sings loudest when it rains.", { zone: "mistmere" }],
  ["reed_serpent", "Reed Serpent", "serpent", ["verdant"], 7, "aggressive", 0x3e6a5a, 0xa8e0c0, ["mane"], 1.2, ["chitin", "raw_meat"], "Lies still in the reeds until the boat passes.", { zone: "mistmere", predator: true }],
  ["bog_wisp", "Bog Wisp", "elemental", ["verdant"], 8, "neutral", 0x7fd0b0, 0xe0fff0, [], 0.75, ["mana_crystal", "glowcap"], "A lantern that leads travellers astray.", { zone: "mistmere", element: "arcane", ranged: true, active: "night" }],
  ["goldtail_hare", "Goldtail Hare", "quad", ["verdant"], 2, "passive", 0xe8c46a, 0xfff4c8, [], 0.4, ["soft_pelt", "sunleaf"], "Its tail flashes like a coin in the sun.", { zone: "sunmeadow" }],
  ["sun_kite", "Sun Kite", "flyer", ["verdant"], 5, "neutral", 0xf0d27a, 0xffffff, [], 0.8, ["great_feather"], "Rides the warm updrafts above the meadows.", { zone: "sunmeadow", active: "day" }],
  ["meadow_ram", "Meadow Ram", "quad", ["verdant"], 5, "territorial", 0xb8956a, 0xf5e6c0, ["horns"], 1.0, ["horn", "thick_hide"], "Butts first, asks questions never.", { zone: "sunmeadow" }],
  ["glacier_lynx", "Glacier Lynx", "quad", ["frost"], 14, "aggressive", 0xcfe6f5, 0x7fb8e0, ["fangs"], 0.9, ["frost_fang", "thick_hide"], "Silent on snow, loud only when it hunts.", { zone: "glacier", element: "frost", predator: true }],
  ["crevasse_spider", "Crevasse Spider", "spider", ["frost"], 15, "aggressive", 0x5a7aa0, 0xbfeaff, [], 1.0, ["spider_silk", "frost_core"], "Lives in the blue cracks of the ice.", { zone: "glacier", element: "frost" }],
  ["glacier_bear", "Glacier Bear", "quad", ["frost"], 16, "territorial", 0xf2f6fa, 0x9fb8d0, ["tusks", "mane"], 1.5, ["thick_hide", "frostbloom"], "Sleeps through winter and eats everything in spring.", { zone: "glacier" }],
  ["icefin_pike", "Icefin Pike", "serpent", ["frost"], 12, "aggressive", 0x6aa8c8, 0xdff6ff, ["fangs"], 1.0, ["frost_fang", "frostbloom"], "Breaks through the ice to snap at ankles.", { zone: "frozenlakes", aquatic: true, element: "frost" }],
  ["frozen_heron", "Frozen Heron", "flyer", ["frost"], 13, "neutral", 0xdfeaf5, 0x6a8fb8, [], 0.9, ["great_feather", "frostbloom"], "Stands on one leg in the lake for hours.", { zone: "frozenlakes", active: "day" }],
  ["rime_toad", "Rime Toad", "lizard", ["frost"], 11, "neutral", 0x8fb8c8, 0xe0f4ff, [], 0.7, ["raw_meat", "frostbloom"], "Its skin hardens into frost when it is angry.", { zone: "frozenlakes", element: "frost" }],
  ["cloud_yak", "Cloud Yak", "quad", ["frost"], 17, "territorial", 0xc8ccd8, 0xf0f4ff, ["mane", "horns"], 1.4, ["thick_hide", "sky_fleece"], "Its wool is worth its weight in gold to the city tailors.", { zone: "windspire" }],
  ["spire_harpy", "Spire Harpy", "flyer", ["frost"], 18, "aggressive", 0x7f8aa8, 0xd8e4ff, ["wings", "fangs"], 1.0, ["great_feather", "frost_fang"], "Screams from the peaks before it dives.", { zone: "windspire", predator: true, active: "day" }],
  ["gale_golem", "Gale Golem", "golem", ["frost"], 19, "territorial", 0xb0c4d8, 0xffffff, ["crystals"], 1.35, ["iron_ore", "sky_fleece"], "Shaped by the wind that never stops.", { zone: "windspire" }],
  ["dune_beetle", "Sandrunner Beetle", "insect", ["solara"], 9, "aggressive", 0xb8884a, 0x6a4020, [], 0.8, ["chitin", "sandroot"], "Rolls dung and travellers alike.", { zone: "dunesea" }],
  ["dune_ghoul", "Dune Ghoul", "skeleton", ["solara"], 13, "aggressive", 0xc8b890, 0xa08a3a, [], 1.0, ["ancient_coin", "sandroot"], "Walks the sand after the sun goes down.", { zone: "dunesea", active: "night" }],
  ["sand_crawler", "Sand Crawler", "scorpion", ["solara"], 12, "aggressive", 0xc8a060, 0x6a4a2a, [], 1.0, ["chitin", "venom_sac"], "Waits buried until something steps on it.", { zone: "dunesea", element: "poison" }],
  ["temple_hawk", "Temple Hawk", "flyer", ["solara"], 12, "neutral", 0xd8a04a, 0xfff0c8, [], 0.9, ["great_feather", "sunstone"], "Sits on the broken columns and watches the road.", { zone: "templeroad", active: "day" }],
  ["idol_guardian", "Idol Guardian", "golem", ["solara"], 16, "territorial", 0xc0a070, 0xffd060, ["crystals"], 1.4, ["iron_ore", "sunstone"], "A statue that remembers an order to stand watch.", { zone: "templeroad" }],
  ["ruin_lizard", "Ruin Lizard", "lizard", ["solara"], 11, "aggressive", 0x9a7040, 0xd8b070, ["spikes"], 0.9, ["raw_meat", "wyrm_scale"], "Sleeps in the shade of carved stone.", { zone: "templeroad" }],
  ["oasis_hippo", "Oasis Hippo", "quad", ["solara"], 10, "passive", 0x7a8a8a, 0xc8d8d8, ["tusks"], 1.4, ["thick_hide", "sandroot"], "Lazes in the water all day and bites when disturbed.", { zone: "oasis" }],
  ["palm_viper", "Palm Viper", "serpent", ["solara"], 11, "aggressive", 0x6a9a3a, 0xe8e060, [], 1.0, ["venom_sac"], "Hangs from palms and waits for a shadow.", { zone: "oasis", element: "poison", predator: true }],
  ["mirage_djinn", "Mirage Djinn", "elemental", ["solara"], 15, "territorial", 0xf0c880, 0xffffff, [], 1.0, ["mana_crystal", "sunstone"], "Appears in the heat shimmer and vanishes when struck.", { zone: "oasis", element: "arcane", ranged: true, rare: true }],
  ["sand_hermit", "Sand Hermit", "crab", ["azure"], 5, "territorial", 0xe0b07a, 0xfff0d0, [], 0.8, ["chitin", "tidepearl"], "Carries a borrowed shell.", { zone: "whitesands" }],
  ["sand_tern", "Sand Tern", "flyer", ["azure"], 6, "neutral", 0xf8f8f8, 0xf0a050, [], 0.6, ["great_feather", "raw_meat"], "Dives for anything that shines.", { zone: "whitesands", active: "day" }],
  ["sun_snail", "Sun Snail", "insect", ["azure"], 4, "passive", 0xf2c48a, 0xfff4e0, [], 0.5, ["sunleaf"], "Moves slowly toward the warmest rock.", { zone: "whitesands" }],
  ["coral_eel", "Coral Eel", "serpent", ["azure"], 9, "aggressive", 0x2f9a9a, 0xf5a0a0, ["fangs"], 1.0, ["chitin", "raw_meat"], "Hides in the coral and strikes from below.", { zone: "reefs", aquatic: true, predator: true }],
  ["reef_wardcrab", "Reef Wardcrab", "crab", ["azure"], 11, "territorial", 0x4aa0b8, 0xe8f8ff, ["spikes"], 1.2, ["chitin", "tidepearl"], "Guards the reef like a sentry.", { zone: "reefs", aquatic: true }],
  ["pearl_mantis", "Pearl Mantis", "insect", ["azure"], 10, "aggressive", 0xd8e8f0, 0xc8b0f0, ["spikes"], 0.9, ["tidepearl"], "Holds a pearl in its raised claws.", { zone: "reefs" }],
  ["storm_gull", "Storm Gull", "flyer", ["azure"], 15, "aggressive", 0x4a5a6a, 0xd0e0ff, ["wings"], 0.9, ["great_feather", "raw_meat"], "Circles before the lightning.", { zone: "stormisles", predator: true, active: "day" }],
  ["isle_stalker", "Isle Stalker", "lizard", ["azure"], 14, "aggressive", 0x3a6a5a, 0xa0e0c0, ["spikes", "fangs"], 1.1, ["wyrm_scale", "raw_meat"], "Hunts along the cliffs of the stormy isles.", { zone: "stormisles", predator: true }],
  ["tempest_drake", "Tempest Drake", "flyer", ["azure"], 18, "aggressive", 0x5a7aa8, 0xc8e8ff, ["horns", "wings"], 1.5, ["wyvern_scale", "great_feather"], "Rides the storm like a wave.", { zone: "stormisles", element: "arcane", rare: true }],
  ["ash_stalker", "Ash Stalker", "quad", ["ember"], 21, "aggressive", 0x4a3a3a, 0xff8a4a, ["spikes", "fangs"], 1.1, ["thick_hide", "emberbloom"], "Leaves footprints of ash that smoke.", { zone: "ashplains", element: "fire", predator: true }],
  ["soot_crawler", "Soot Crawler", "spider", ["ember"], 22, "aggressive", 0x2a2226, 0xff6a2a, [], 1.0, ["chitin", "emberbloom"], "Its web catches sparks.", { zone: "ashplains", element: "fire" }],
  ["cinder_ox", "Cinder Ox", "quad", ["ember"], 23, "territorial", 0x5a4a4a, 0xff9a3a, ["horns"], 1.5, ["horn", "emberite"], "Plows through ash fields in search of fire roots.", { zone: "ashplains", element: "fire" }],
  ["tube_serpent", "Tube Serpent", "serpent", ["ember"], 25, "aggressive", 0x6a3a2a, 0xffb060, ["spikes"], 1.6, ["ember_core"], "Lives in the lava tubes and crawls out when they crack.", { zone: "lavatubes", element: "fire", predator: true }],
  ["magma_crab", "Magma Crab", "crab", ["ember"], 24, "territorial", 0x6a2a22, 0xff7a2a, ["spikes"], 1.2, ["chitin", "emberite"], "Its shell glows through the dark.", { zone: "lavatubes", element: "fire" }],
  ["glow_bat", "Glow Bat", "flyer", ["ember"], 22, "neutral", 0x4a2a30, 0xffb060, [], 0.6, ["ember_core"], "Roosts where the lava is cooling.", { zone: "lavatubes", element: "fire", active: "night" }],
  ["vent_salamander", "Vent Salamander", "lizard", ["ember"], 26, "aggressive", 0x8a3a2a, 0xffc060, ["flame"], 1.1, ["emberite", "raw_meat"], "Breathes out a warm, lazy flame.", { zone: "caldera", element: "fire" }],
  ["caldera_golem", "Caldera Golem", "golem", ["ember"], 28, "territorial", 0x3a2a2e, 0xff7a2a, ["crystals"], 1.5, ["ember_core", "emberite"], "Built from cooled lava and very angry about it.", { zone: "caldera", element: "fire" }],
  ["smoke_wraith", "Smoke Wraith", "elemental", ["ember"], 27, "aggressive", 0x4a4048, 0xff8a4a, [], 1.0, ["mana_crystal", "emberbloom"], "A shape made of smoke with two burning eyes.", { zone: "caldera", element: "fire", ranged: true, active: "night" }],
  ["glimmer_bat", "Glimmer Bat", "flyer", ["crystal"], 15, "neutral", 0x6a5a9a, 0xbff4ff, [], 0.6, ["mana_crystal"], "Its wings reflect every light in the cave.", { zone: "shimmercaves", element: "arcane", active: "night" }],
  ["gem_beetle", "Gem Beetle", "insect", ["crystal"], 16, "aggressive", 0x4a4a8a, 0x8fe9ff, ["crystals"], 0.9, ["mana_crystal", "chitin"], "Grows a new gem every season.", { zone: "shimmercaves" }],
  ["crystal_mole", "Crystal Mole", "lizard", ["crystal"], 17, "territorial", 0x5a5a7a, 0xc59bff, ["spikes"], 1.0, ["silver_ore", "iron_ore"], "Tunnels straight through the gem seams.", { zone: "shimmercaves" }],
  ["spire_stag", "Spire Stag", "quad", ["crystal"], 18, "passive", 0x8a7aa8, 0xbff4ff, ["antlers", "crystals"], 1.3, ["horn", "mana_crystal"], "Its antlers hum softly in the wind.", { zone: "spirewoods", active: "night" }],
  ["wisp_hound", "Wisp Hound", "quad", ["crystal"], 19, "aggressive", 0x3a3a6a, 0x8fe9ff, ["fangs", "mane"], 1.05, ["wolf_fang", "mana_crystal"], "Runs in lights and bites in the dark.", { zone: "spirewoods", element: "arcane", predator: true }],
  ["ether_treant", "Ether Treant", "treant", ["crystal"], 20, "territorial", 0x5a4a7a, 0xc59bff, [], 1.2, ["hardwood", "mana_crystal"], "Its branches carry starlight.", { zone: "spirewoods", element: "arcane" }],
  ["lumen_doe", "Lumen Doe", "quad", ["crystal"], 14, "passive", 0xb8e8ff, 0xfff4c8, [], 0.8, ["glowcap"], "Glows softly among the mushrooms.", { zone: "lumenvale", active: "night" }],
  ["prism_sprite", "Prism Sprite", "elemental", ["crystal"], 16, "neutral", 0xc59bff, 0xffffff, [], 0.7, ["mana_crystal", "glowcap"], "Splits the moonlight into colours.", { zone: "lumenvale", element: "arcane", ranged: true }],
  ["vale_crawler", "Vale Crawler", "spider", ["crystal"], 15, "aggressive", 0x5a4a7a, 0x8fe9ff, [], 0.9, ["spider_silk", "glowcap"], "Spins silk that glows in the dark.", { zone: "lumenvale", element: "poison" }],
  ["radiant_lynx", "Radiant Lynx", "quad", ["celestial"], 27, "aggressive", 0xf6e8c0, 0xffd97a, ["mane"], 1.1, ["thick_hide", "sunstone"], "Its fur is warm enough to light a fire.", { zone: "sunlitplateau", predator: true }],
  ["plateau_ibex", "Plateau Ibex", "quad", ["celestial"], 26, "passive", 0xe8e0d0, 0xfff6e0, ["horns"], 1.0, ["horn", "skypetal"], "Climbs where no footing should be.", { zone: "sunlitplateau" }],
  ["gilded_hawk", "Gilded Hawk", "flyer", ["celestial"], 29, "neutral", 0xf0c060, 0xffffff, [], 0.9, ["great_feather", "sunstone"], "Its feathers catch the sun like gold leaf.", { zone: "sunlitplateau", active: "day" }],
  ["cloud_grazer", "Cloud Grazer", "quad", ["celestial"], 28, "passive", 0xf8f8ff, 0xd8e0ff, ["mane"], 1.2, ["sky_fleece"], "Grazes on clouds that drift too low.", { zone: "cloudsteppe" }],
  ["nimbus_hound", "Nimbus Hound", "quad", ["celestial"], 30, "aggressive", 0xd0d8f0, 0x9ab0ff, ["mane", "fangs"], 1.1, ["sky_fleece", "wolf_fang"], "Runs along the wind.", { zone: "cloudsteppe", predator: true }],
  ["gust_harrier", "Gust Harrier", "flyer", ["celestial"], 30, "neutral", 0xc8d8f0, 0xffffff, [], 0.9, ["great_feather", "skypetal"], "Hangs in the wind waiting for a gust to lift it.", { zone: "cloudsteppe" }],
  ["skyfall_mantis", "Skyfall Mantis", "insect", ["celestial"], 31, "aggressive", 0x8a9ad8, 0xc8b0ff, ["spikes"], 1.1, ["starsilver", "skypetal"], "Drops from the cliffs like a falling star.", { zone: "skyfall", element: "arcane" }],
  ["cliff_roc", "Cliff Roc", "flyer", ["celestial"], 32, "aggressive", 0xe8dcc8, 0xffd97a, ["horns"], 1.8, ["great_feather", "starsilver"], "Nests on the cliffs where the sky breaks.", { zone: "skyfall", predator: true, rare: true }],
  ["falling_golem", "Starfall Golem", "golem", ["celestial"], 33, "territorial", 0x8a8ab0, 0xc8b0ff, ["crystals"], 1.4, ["starsilver", "mana_crystal"], "Built from a fallen star and very unhappy about it.", { zone: "skyfall", element: "arcane" }],
  ["elder_boar", "Elder Boar", "quad", ["ancient"], 33, "aggressive", 0x5a4a3a, 0xd8c08a, ["tusks", "spikes"], 1.8, ["thick_hide", "horn"], "Older than the trails through the wild.", { zone: "elderwilds" }],
  ["bark_stalker", "Bark Stalker", "lizard", ["ancient"], 34, "aggressive", 0x4a5a3a, 0xb8c060, ["spikes", "fangs"], 1.3, ["ancient_bark", "raw_meat"], "Wears bark like armour.", { zone: "elderwilds", predator: true }],
  ["wild_mossman", "Wild Mossman", "treant", ["ancient"], 33, "neutral", 0x5a6a4a, 0x9bbf5a, [], 1.2, ["ancient_bark", "living_seed"], "Lets moss grow over him and calls it a hobby.", { zone: "elderwilds" }],
  ["sunken_toad", "Sunken Toad", "lizard", ["ancient"], 32, "aggressive", 0x3a5a3a, 0x9bff7a, [], 1.0, ["venom_sac", "glowcap"], "Lurks under the green water of the groves.", { zone: "sunkengroves", element: "poison" }],
  ["grove_shade", "Grove Shade", "elemental", ["ancient"], 35, "neutral", 0x2a3a3a, 0x9fff9a, [], 1.0, ["mana_crystal", "ancient_bark"], "An old grove spirit that does not like company.", { zone: "sunkengroves", element: "arcane", ranged: true, active: "night" }],
  ["hollow_stag", "Hollow Stag", "quad", ["ancient"], 35, "passive", 0x6a6a5a, 0xd8f0c0, ["antlers"], 1.5, ["horn", "ancient_bark"], "Its antlers are hollow and whistle in the wind.", { zone: "sunkengroves" }],
  ["stone_giantling", "Stone Giantling", "golem", ["ancient"], 37, "territorial", 0x6a6a62, 0xb8b0a0, ["horns"], 1.8, ["iron_ore", "ancient_bark"], "A giant's child, still very large.", { zone: "giantsrest" }],
  ["rest_giant_kin", "Rest Giant Kin", "skeleton", ["ancient"], 38, "territorial", 0xc8c0a8, 0xb8a060, ["horns"], 1.8, ["ancient_coin", "iron_ore"], "Sleeps standing up with a club in hand.", { zone: "giantsrest" }],
  ["titan_crow", "Titan Crow", "flyer", ["ancient"], 36, "aggressive", 0x2a2a30, 0xa0a0c0, ["wings"], 1.5, ["great_feather", "ancient_coin"], "Carries shiny things back to the giants.", { zone: "giantsrest", predator: true }],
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
