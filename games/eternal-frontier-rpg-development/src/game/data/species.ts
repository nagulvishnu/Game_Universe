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

/**
 * The AI-beast roster: seven families (threat 1 to 4), two species each.
 * Family threats: drones and scouts 1, crawlers and swarms 2, walkers and hunters 3, shield bearers 4.
 */
const ROWS: Row[] = [
  ["patrol_drone", "Patrol Drone", "flyer", ["azure", "ember", "celestial"], 2, "neutral", 0x9aa7b8, 0xff4a4a, ["wings"], 0.5, ["scrap_plate", "power_cell"], "Flies in pairs and calls every nearby unit when it sees you.", { element: "arcane", ranged: true }],
  ["recon_scout", "Recon Scout", "quad", ["verdant", "ancient", "frost"], 1, "passive", 0x6b7a5a, 0xffd24a, [], 0.6, ["scrap_plate"], "Runs ahead of the pack and marks targets for the others."],
  ["crawler", "Crawler", "crab", ["ancient", "crystal", "azure"], 5, "aggressive", 0x4a4f57, 0x9fe0ff, ["spikes"], 0.95, ["circuit_board", "scrap_plate"], "Burrows under roads and bursts up beneath the unwary.", { active: "night" }],
  ["nano_swarm", "Nano Swarm", "insect", ["verdant", "solara", "frost"], 6, "aggressive", 0x8fd1ff, 0x4ad6c4, [], 0.6, ["nano_fluid"], "Thousands of units that act as one hungry cloud.", { active: "day" }],
  ["tunnel_stinger", "Tunnel Stinger", "scorpion", ["crystal", "ember"], 6, "aggressive", 0x5b3a2a, 0xff7a2a, ["spikes"], 1.0, ["circuit_board", "nano_fluid"], "Its tail carries a needle that fires on a timer.", { element: "poison", active: "night" }],
  ["siege_crab", "Siege Crab", "crab", ["solara", "azure"], 9, "territorial", 0x6a5a48, 0xffb84d, ["spikes", "horns"], 1.3, ["servo_core", "raw_meat"], "Shelled and slow, it lobs charges from its claws.", { element: "fire" }],
  ["walker", "Walker", "golem", ["ember", "crystal"], 12, "aggressive", 0x6a6f78, 0xffb84d, ["horns"], 1.6, ["servo_core", "scrap_plate"], "Heavy legs and a cannon that never misses twice.", { element: "fire", ranged: true }],
  ["ridge_hunter", "Ridge Hunter", "quad", ["frost", "verdant", "ancient"], 13, "aggressive", 0x3a4a3a, 0xff3a3a, ["fangs", "spikes"], 1.1, ["hunter_hide", "circuit_board"], "Built from wolf frames and wire. It tracks by scent and signal.", { predator: true, active: "night" }],
  ["stalker_serpent", "Stalker Serpent", "serpent", ["celestial", "ember"], 16, "aggressive", 0x2a4a3a, 0x9bff6a, ["fangs"], 1.8, ["hunter_hide", "power_cell"], "Glides through vents and strikes from the dark.", { predator: true, element: "poison" }],
  ["shield_bearer", "Shield Bearer", "golem", ["celestial", "ancient"], 24, "aggressive", 0x9fb8ff, 0x5ae0ff, ["crystals"], 2.0, ["shield_emitter", "ion_core"], "An energy shield floats in front of it until it breaks.", { element: "arcane" }],
  ["bulwark_titan", "Bulwark Titan", "golem", ["crystal", "ember"], 30, "aggressive", 0x5a6a7a, 0x7ad8ff, ["crystals", "horns"], 2.6, ["shield_emitter", "ion_core", "circuit_board"], "Three shields, one after another. It holds the line for its whole squad.", { element: "arcane" }],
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

/** The ten state bosses of Halvar, one per state. Each is unique. */
export const BOSSES: Boss[] = [
  boss("stagbreaker", "Stagbreaker", "The Antlered Engine", "quad", "verdant", 8, 0x4f7a55, 0xb8e06a, ["antlers", "spikes"], 3, 900, [["charge", "slam"], ["charge", "slam", "eruption"]], "engine_crest", "A relay engine built like a stag, still carrying messages through the fields.", { eye: 0xc8ff5a }),
  boss("weavermother", "Weavermother", "The Silk Core", "spider", "verdant", 13, 0x2a1d38, 0xe0487a, ["crystals"], 3.6, 1500, [["leap", "volley"], ["leap", "volley", "summon"]], "weave_core", "Every snare in the eastern wood is wired back to her.", { element: "poison", summons: "tunnel_stinger", eye: 0xff4a8a }),
  boss("dusk_protocol", "Dusk Protocol", "The Night Protocol", "skeleton", "verdant", 18, 0x2b2638, 0x9a6bff, ["horns"], 3, 2400, [["slam", "summon"], ["nova", "summon", "leap"], ["nova", "charge", "volley"]], "protocol_chip", "A guard program that only runs after dark, and never shuts down.", { element: "arcane", condition: "night", conditionText: "Active only between dusk and dawn.", eye: 0x9a6bff }),
  boss("cryo_wyrm", "Cryo Wyrm", "Rimefang Mk II", "flyer", "frost", 24, 0x5b7fb8, 0xe2f2ff, ["horns", "fangs"], 4, 3600, [["breath", "volley"], ["breath", "leap", "eruption"], ["breath", "nova", "leap"]], "cryo_core", "A cold-cycle drone the size of a dragon. Its breath freezes the air.", { element: "frost", eye: 0x6fe0ff }),
  boss("harvester", "Harvester", "The Devouring Harvester", "serpent", "solara", 22, 0xb8864a, 0x5a3420, ["spikes", "horns"], 4.6, 3300, [["charge", "eruption"], ["charge", "eruption", "volley"]], "harvester_blade", "A mining machine that swallowed a road, then the town at the end of it.", { eye: 0xff5a2a }),
  boss("tide_engine", "Tide Engine", "The Tide Leviathan", "serpent", "azure", 20, 0x1d5f7a, 0x7fe0d0, ["horns", "mane"], 5, 3000, [["volley", "charge"], ["volley", "nova", "charge"]], "tide_plate", "A sea-pump titan that wakes when the sky breaks over the western strait.", { element: "frost", condition: "storm", conditionText: "Surfaces only during a storm." }),
  boss("prism_sentinel", "Prism Sentinel", "The Resonant Engine", "golem", "crystal", 28, 0x6f5fb0, 0x8fe9ff, ["crystals", "horns"], 4, 4800, [["slam", "eruption"], ["slam", "volley", "eruption"], ["nova", "slam", "summon"]], "prism_lens", "The hall hums, and the machine inside it wakes.", { element: "arcane", summons: "shield_bearer" }),
  boss("reactor_tyrant", "Reactor Tyrant", "Tyrant of the Furnace", "lizard", "ember", 34, 0x5a1f22, 0xff7a2a, ["wings", "horns", "spikes", "fangs", "flame"], 4.6, 6800, [["breath", "slam"], ["breath", "leap", "eruption"], ["breath", "nova", "volley", "charge"]], "reactor_shard", "A runaway fusion core in a lizard's shell. Its heat warps the air for a mile.", { element: "fire", eye: 0xff7a2a }),
  boss("dawn_interceptor", "Dawn Interceptor", "The Dawn Roc", "flyer", "celestial", 38, 0xf2c45a, 0xffffff, ["horns"], 4.8, 7600, [["volley", "leap"], ["volley", "leap", "nova"], ["breath", "nova", "eruption"]], "dawn_emitter", "A patrol interceptor that greets the first light above the sky-platforms.", { element: "arcane", condition: "dawn", conditionText: "Descends only at dawn (05:00-09:00)." }),
  boss("oru_teth", "Oru-Teth", "Warden of the Gate", "golem", "ancient", 45, 0x3c3128, 0x3f8f52, ["horns", "crystals"], 5.2, 11000, [["slam", "eruption"], ["slam", "eruption", "summon", "volley"], ["nova", "eruption", "slam", "leap"]], "gate_key", "The last gate between Halvar and the Beastking's road. It opens for no one.", { condition: "fourBosses", conditionText: "Awakens only after four other state bosses have fallen." }),
];
export const BOSS_BY_ID = new Map(BOSSES.map((b) => [b.id, b]));
