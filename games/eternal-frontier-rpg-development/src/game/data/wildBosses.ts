import type { SeasonId, WeatherKind } from "../world/seasons";
import type { BiomeId } from "../world/biomes";
import type { Boss, BodyPlan, BossAttack, Feature } from "./species";

/** Conditions that must all hold before a wild boss roams into its sub-region. */
export interface WildCondition {
  hours?: "day" | "night";
  weather?: WeatherKind[];
  season?: SeasonId[];
  minLevel: number;
  /** Shown to the player when they reach the area but the conditions are not met. */
  text: string;
}

export interface WildBoss extends Boss {
  wild: { region: string; when: WildCondition };
}

/** Days before a felled wild boss can roam again. */
export const WILD_RESPAWN_DAYS = 3;

/** How close the player must be to a wild boss's roaming ground before it can appear. */
export const WILD_SIGHT_RANGE = 180;

const wild = (
  id: string, name: string, title: string, plan: BodyPlan, biome: BiomeId, level: number,
  color: number, accent: number, features: Feature[], scale: number, hp: number,
  phases: BossAttack[][], region: string, when: WildCondition, drops: [string, string, string], lore: string,
  extra: Partial<Boss> = {},
): WildBoss => ({
  id, name, title, plan, biomes: [biome], level, temperament: "aggressive", color, accent, features, scale, hp, phases,
  unique: drops[0], drops, lore, active: "any", element: "physical", wild: { region, when }, ...extra,
});

/**
 * Each wild boss is a unique creature that roams one sub-region. It drops a
 * unique weapon, an ornament and a material when felled.
 */
export const WILD_BOSSES: WildBoss[] = [
  wild("wire_warden", "Wire Warden", "The Bramble Engine", "golem", "verdant", 9, 0x3d5a2e, 0xa6e05a, ["horns", "spikes"], 2.4, 2200,
    [["slam", "charge"], ["slam", "charge", "leap"], ["slam", "eruption", "nova"]], "heartwood",
    { hours: "night", minLevel: 6, text: "Something heavy stirs in the dark of the forest. Come back after dusk." },
    ["warden_maul", "wire_pendant", "relay_seed"],
    "An old maintenance engine, overgrown until its wiring became its crown.", { element: "physical" }),
  wild("gale_interceptor", "Gale Interceptor", "The Blizzard Drone", "flyer", "frost", 22, 0xe9f4ff, 0x9fd8ff, ["wings", "horns"], 3, 3800,
    [["breath", "volley"], ["breath", "leap", "eruption"], ["breath", "nova", "leap"]], "glacier",
    { weather: ["snow"], minLevel: 18, text: "The wind goes quiet. Something is circling in the snow." },
    ["gale_lance", "glacier_torc", "cryo_core"],
    "It brings the blizzard with it and leaves only ice behind.", { element: "frost", ranged: true }),
  wild("sandreaver", "Sandreaver", "The Glass Scorpion", "scorpion", "solara", 18, 0xd8a050, 0x6a3a1a, ["spikes"], 3, 3000,
    [["charge", "slam"], ["charge", "eruption"], ["charge", "eruption", "volley"]], "dunesea",
    { hours: "day", weather: ["sunny", "windy"], minLevel: 14, text: "The sand is still under the midday sun. Something waits beneath it." },
    ["sandreaver_kris", "glasstail_brooch", "sunstone"],
    "It hunts caravans through the dunes and buries what it does not eat.", { element: "poison" }),
  wild("storm_engine", "Storm Engine", "The Thunder Tyrant", "crab", "azure", 22, 0x3a6fa0, 0xc8f0ff, ["spikes"], 3, 3400,
    [["volley", "charge"], ["volley", "nova", "charge"], ["nova", "slam", "volley"]], "stormisles",
    { weather: ["storm"], minLevel: 16, text: "The sky over the isles is calm. It waits for the lightning." },
    ["storm_trident", "storm_eye_core", "tidepearl"],
    "It rises out of the strait when the sky breaks and walks the cliffs like a storm.", { element: "arcane" }),
  wild("slagheart", "Slagheart", "The Molten Colossus", "golem", "ember", 26, 0x3a2a2e, 0xff7a2a, ["crystals", "horns"], 3.2, 4200,
    [["slam", "eruption"], ["slam", "eruption", "leap"], ["nova", "slam", "eruption"]], "caldera",
    { hours: "night", minLevel: 22, text: "The caldera glows red, but the rim is still. Come back when the night is deep." },
    ["slagheart_cleaver", "slag_core_pendant", "emberite"],
    "A golem of cooled lava that wakes each night and walks to the caldera rim.", { element: "fire" }),
  wild("prism_stalker", "Prism Stalker", "The Light Stalker", "quad", "crystal", 20, 0x8d79c9, 0x8fe9ff, ["antlers", "crystals"], 2.8, 3000,
    [["charge", "volley"], ["charge", "nova", "volley"], ["nova", "leap", "volley"]], "spirewoods",
    { hours: "night", weather: ["fog", "cloudy"], minLevel: 16, text: "Mist is gathering in the spirewoods. Something bright is walking in it." },
    ["prism_bow", "prism_crest", "mana_crystal"],
    "It splits the light of the spirewoods into colours and fires the brightest of them.", { element: "arcane", ranged: true }),
  wild("sky_interceptor", "Sky Interceptor", "The Cloud Drone", "flyer", "celestial", 30, 0xf6f2ff, 0xffd97a, ["horns", "wings"], 4, 6000,
    [["volley", "leap"], ["volley", "leap", "nova"], ["breath", "nova", "eruption"]], "cloudsteppe",
    { hours: "day", weather: ["windy"], minLevel: 26, text: "The wind is still. Only in a gale does the roc come down." },
    ["interceptor_blade", "cloud_plating", "hunter_hide"],
    "It rides the steppe winds and tears the clouds apart when it lands.", { element: "physical" }),
  wild("overgrowth_giant", "Overgrowth Giant", "The Rootbound Walker", "golem", "ancient", 36, 0x4a4a32, 0x7fd45a, ["horns", "crystals"], 3.6, 5000,
    [["slam", "eruption"], ["slam", "eruption", "leap"], ["nova", "eruption", "slam", "leap"]], "sunkengroves",
    { weather: ["fog"], minLevel: 32, text: "Fog lies over the groves. Something older than the trees is breathing in it." },
    ["overgrowth_staff", "overgrowth_seed", "ancient_bark"],
    "A walker whose roots have grown through the whole grove, waking only when the fog comes in.", { element: "poison" }),
];

export const WILD_BY_ID = new Map(WILD_BOSSES.map((b) => [b.id, b]));
