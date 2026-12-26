import { Spell, SpellKind } from "../types";

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";

export interface Requirements {
  level?: number;
  mastery?: { element: string; level: number }[];
  recipes?: string[];
}

export type RecipeSpell = Partial<Omit<Spell, "id" | "tags" | "kind">> & { kind: SpellKind };

export interface FusionRecipeDef {
  id: string;
  name: string;
  inputs: [string, string];
  ordered?: boolean;
  generation: number;
  rarity: Rarity;
  secret?: boolean; // hidden in the codex until discovered
  requires?: Requirements;
  color: string;
  color2: string;
  icon: string;
  theme: string;
  role: string;
  desc: string;
  hint?: string;
  spell: RecipeSpell;
}

type Extra = { secret?: boolean; ordered?: boolean; requires?: Requirements; hint?: string; rarity?: Rarity };
const RAR: Rarity[] = ["common", "common", "uncommon", "rare", "epic", "legendary", "mythic"];

function r(
  id: string, name: string, inputs: [string, string], generation: number,
  color: string, color2: string, icon: string, role: string, desc: string, spell: RecipeSpell, x: Extra = {},
): FusionRecipeDef {
  return {
    id, name, inputs, generation, color, color2, icon, theme: role, role, desc, spell,
    rarity: x.rarity ?? RAR[generation], secret: x.secret, ordered: x.ordered, requires: x.requires, hint: x.hint,
  };
}

const m = (element: string, level: number) => ({ element, level });

export const RECIPES: FusionRecipeDef[] = [
  // ───────── Generation 1 ─────────
  r("steam", "Steam", ["fire", "water"], 1, "#dfe7f2", "#ff9d6b", "♨", "Blinding control",
    "A scalding cone of vapour. Blinds enemies (they lose aim), scalds them and removes Soaked.",
    { kind: "cone", range: 12, spread: 42, damage: 1.9, knockback: 7, status: [{ id: "blind", dur: 3.5 }, { id: "burn", dur: 2 }], desc: "Scalding cone that blinds." }),
  r("magma", "Magma", ["fire", "earth"], 1, "#ff4a12", "#4a1408", "🌋", "Area denial",
    "Lobs molten rock that leaves a lava pool, damaging and burning anything that stands in it.",
    { kind: "lob", arc: 7, speed: 28, radius: 4.5, size: 0.7, damage: 2.4, duration: 6, tick: 0.5, range: 32, status: [{ id: "burn", dur: 4, power: 1.3 }], desc: "Leaves a burning lava pool." }),
  r("inferno", "Inferno", ["fire", "wind"], 1, "#ff7a1a", "#ffe08a", "🔥", "Piercing flame wave",
    "A roaring wall of wind-fed flame that pierces everything and shoves enemies back.",
    { kind: "bolt", speed: 40, size: 1.4, pierce: 8, range: 34, damage: 2.3, knockback: 6, status: [{ id: "burn", dur: 4 }], desc: "Huge piercing fire wave." }),
  r("mud", "Mud", ["water", "earth"], 1, "#6b4a2b", "#a07a4a", "🟤", "Slowing swamp",
    "Drops a sucking mire that heavily slows and soaks anyone inside.",
    { kind: "lob", arc: 6, speed: 26, radius: 6, size: 0.6, damage: 0.6, duration: 7, tick: 0.5, range: 30, status: [{ id: "slow", dur: 2.5, power: 2 }, { id: "wet", dur: 4 }], desc: "Slowing mud pit." }),
  r("mist", "Mist", ["water", "wind"], 1, "#d5f1ff", "#9fd8f0", "🌫", "Stealth / evasion",
    "A veil of mist that conceals you, hastens you and blinds enemies caught in it.",
    { kind: "shield", radius: 6, duration: 6, tick: 0.4, damage: 0.1, shield: 40, selfStatus: [{ id: "stealth", dur: 5 }, { id: "haste", dur: 5 }], status: [{ id: "blind", dur: 1.5 }], desc: "Conceal yourself and blind foes." }),
  r("glacier", "Glacier", ["water", "ice"], 1, "#6fd3ff", "#d6f6ff", "🧊", "Fortification",
    "Raises a row of glacial ice walls that block projectiles and chill anything touching them.",
    { kind: "wall", count: 7, duration: 12, shield: 170, radius: 1.7, range: 20, status: [{ id: "slow", dur: 2 }], desc: "Durable ice barricade." }),
  r("plasma", "Plasma", ["lightning", "water"], 1, "#ff6bff", "#7aeaff", "☄", "Sustained beam",
    "A superheated beam of charged water. Chains shocks and burns through soaked targets.",
    { kind: "beam", range: 30, duration: 2, tick: 0.1, damage: 0.85, status: [{ id: "shock", dur: 0.4 }, { id: "burn", dur: 2 }], desc: "Channeled plasma beam." }),
  r("sand", "Sand", ["earth", "wind"], 1, "#e5c98a", "#b89a55", "⏳", "Blinding gust",
    "A hot gust of sand that blinds and slows enemies and scours armor.",
    { kind: "cone", range: 15, spread: 50, damage: 1.5, knockback: 4, status: [{ id: "blind", dur: 4 }, { id: "slow", dur: 2.5 }, { id: "armorBreak", dur: 4 }], desc: "Sandblast." }),
  r("life", "Life", ["nature", "water"], 1, "#63e8a0", "#d6ffc0", "🌱", "Healing aura",
    "Releases a wave of vitality that heals allies, cleanses debuffs and grants regeneration.",
    { kind: "nova", radius: 10, heal: 55, damage: 0.4, cleanse: true, selfStatus: [{ id: "regen", dur: 8, power: 1.5 }], desc: "Heal and regenerate." }),
  r("twilight", "Twilight", ["light", "shadow"], 1, "#c98bff", "#ffd7a0", "🌗", "Seeking orbs",
    "Six twilight orbs seek out enemies, siphon life and curse their targets.",
    { kind: "bolt", count: 6, spread: 45, speed: 30, homing: 1.1, size: 0.4, damage: 0.8, leech: 0.3, status: [{ id: "curse", dur: 4 }], desc: "Swarm of homing orbs." }),
  r("magnetism", "Magnetism", ["metal", "lightning"], 1, "#69d4ff", "#c0c8d8", "🧲", "Pull & shred",
    "A magnetic pulse that rips enemies inward, shocks them, cracks armor and tears enemy projectiles out of the air.",
    { kind: "nova", radius: 11, pull: 18, damage: 2, deflect: true, status: [{ id: "shock", dur: 0.7 }, { id: "armorBreak", dur: 5 }], desc: "Pulls enemies, destroys projectiles." }),
  r("toxic_bloom", "Toxic Bloom", ["poison", "nature"], 1, "#b0ff4a", "#e04aa8", "🌺", "Poison garden",
    "Lobs a seed that blooms into a garden of toxic flowers that poison and root.",
    { kind: "lob", arc: 7, speed: 26, radius: 5, size: 0.5, duration: 8, tick: 0.5, damage: 0.9, range: 30, status: [{ id: "poison", dur: 5, power: 1.4 }, { id: "root", dur: 1.4 }], desc: "Blooming poison garden." }),
  r("prism", "Prism", ["crystal", "light"], 1, "#fff0ff", "#7affff", "💠", "Ricochet burst",
    "Splits light into three bouncing rays that ricochet off walls and pillars.",
    { kind: "bolt", count: 3, spread: 22, speed: 85, bounce: 4, pierce: 1, size: 0.3, damage: 1.2, range: 80, desc: "Triple ricochet rays." }),
  r("astral_force", "Astral Force", ["gravity", "arcane"], 1, "#7d6bff", "#ff9bff", "🌌", "Gravity bomb",
    "An arcane star that detonates, drags enemies in and marks them.",
    { kind: "bolt", speed: 32, size: 0.8, radius: 5.5, damage: 2.6, pull: 15, status: [{ id: "marked", dur: 6 }], desc: "Implosive star." }),
  r("chrono_spark", "Chrono Spark", ["time", "lightning"], 1, "#9fffe8", "#fff36a", "✺", "Tempo chain",
    "A fast arc that chains through enemies, slowing their time, while you briefly accelerate.",
    { kind: "bolt", speed: 90, chain: 3, damage: 1.5, status: [{ id: "timeSlow", dur: 3 }, { id: "shock", dur: 0.4 }], selfStatus: [{ id: "haste", dur: 2.5 }], desc: "Chaining time-slow arc." }),
  r("sonic_cyclone", "Sonic Cyclone", ["sound", "wind"], 1, "#b5f0ff", "#ff9be8", "🌪", "Defensive aura",
    "A spinning cyclone of sound surrounds you, buffeting and stunning whatever comes close.",
    { kind: "shield", radius: 6.5, duration: 5, tick: 0.3, damage: 0.55, knockback: 7, shield: 50, status: [{ id: "stun", dur: 0.25 }], desc: "Damaging buffeting aura." }),
  // extras (generation 1)
  r("wildfire", "Wildfire", ["fire", "nature"], 1, "#ff8a2a", "#6bd04a", "🌾", "Ignition trap",
    "A hidden bed of dry brush: when an enemy steps on it, it erupts and roots them in flame.",
    { kind: "trap", radius: 5, duration: 20, damage: 2.6, range: 30, status: [{ id: "burn", dur: 6, power: 1.5 }, { id: "root", dur: 1.5 }], desc: "Fiery trap." }),
  r("thunderclap", "Thunderclap", ["sound", "lightning"], 1, "#fff58a", "#ff8ae6", "💥", "Stun burst",
    "A booming discharge that deals heavy damage in a ring and stuns everything near you.",
    { kind: "nova", radius: 9.5, damage: 3, knockback: 10, status: [{ id: "stun", dur: 1.1 }, { id: "shock", dur: 0.8 }], desc: "Stun nova." }, { hint: "Two loud things..." }),
  r("forge", "Forge", ["metal", "fire"], 1, "#ff8c3a", "#d0d6e0", "🔨", "Molten volley",
    "Three molten slugs that explode on impact and shatter armor.",
    { kind: "bolt", count: 3, spread: 10, speed: 50, radius: 3, size: 0.45, damage: 1.5, status: [{ id: "burn", dur: 3 }, { id: "armorBreak", dur: 5 }], desc: "Exploding slugs." }, { secret: true, hint: "Smiths know." }),
  r("void", "Void", ["gravity", "shadow"], 1, "#2a1250", "#9d5bff", "🕳", "Soul well",
    "A tiny rift that drags enemies in, curses and devours their life force.",
    { kind: "zone", radius: 7, duration: 4, pull: 13, tick: 0.35, damage: 1, range: 30, leech: 0.4, status: [{ id: "curse", dur: 4 }, { id: "blind", dur: 1.5 }], desc: "Life-draining well." }, { secret: true }),
  r("nether", "Nether", ["arcane", "shadow"], 1, "#5a2d9a", "#ff6bff", "👁", "Summoner",
    "Tears open a rift and summons two shades that fight for you.",
    { kind: "summon", summon: "shade", count: 2, duration: 16, damage: 1.2, status: [{ id: "curse", dur: 3 }], desc: "Summons shades." }, { secret: true }),
  r("cryo_arc", "Cryo Arc", ["ice", "lightning"], 1, "#aef0ff", "#fff58a", "❅", "Chain freeze",
    "An arc of frozen lightning that chains between enemies and flash-freezes the shocked.",
    { kind: "bolt", speed: 85, chain: 3, damage: 1.7, status: [{ id: "freeze", dur: 1.2, chance: 0.6 }, { id: "shock", dur: 0.5 }], desc: "Chains and freezes." }),
  r("geode", "Geode", ["earth", "crystal"], 1, "#b07aff", "#ffd1ff", "🔮", "Reflective wall",
    "Raises crystal-cored pillars that reflect enemy projectiles.",
    { kind: "wall", count: 4, duration: 10, shield: 100, radius: 1.8, range: 18, reflect: true, desc: "Mirror wall." }),
  r("solar_flare", "Solar Flare", ["light", "fire"], 1, "#ffd24a", "#fff8d0", "🌞", "Blinding burst",
    "A blinding burst of solar fire that burns and blinds every enemy around you.",
    { kind: "nova", radius: 10.5, damage: 3.1, status: [{ id: "burn", dur: 4 }, { id: "blind", dur: 3 }], desc: "Burn + blind nova." }),
  r("ebb", "Ebb", ["time", "water"], 1, "#6fe3ff", "#b8ffe8", "🌊", "Slow-time healing pool",
    "A pool where time ebbs away: enemies are slowed to a crawl while allies are healed.",
    { kind: "zone", radius: 7.5, duration: 6, tick: 0.5, heal: 7, damage: 0.4, slowField: 0.35, range: 26, status: [{ id: "wet", dur: 2 }], desc: "Slow-time healing pool." }),
  r("adamant", "Adamant", ["earth", "metal"], 1, "#8892a6", "#d9b77a", "🛡", "Spiked bulwark",
    "A massive absorb shield studded with spikes that punish anyone who gets close.",
    { kind: "shield", shield: 190, duration: 8, radius: 3, tick: 0.5, damage: 0.6, status: [{ id: "armorBreak", dur: 3 }], desc: "Spiked heavy shield." }),
  r("frostfire", "Frostfire", ["ice", "fire"], 1, "#8fe9ff", "#ff7a2a", "☯", "Dual-status burst",
    "Opposing forces collide: a bolt that explodes, burning AND freezing — both statuses interact violently.",
    { kind: "bolt", speed: 40, size: 0.6, radius: 3.4, damage: 2.4, status: [{ id: "burn", dur: 4 }, { id: "freeze", dur: 1.5, chance: 0.5 }], desc: "Burn + freeze explosion." }, { secret: true, hint: "Opposites attract." }),

  // ───────── Generation 2 ─────────
  r("volcanic_plasma", "Volcanic Plasma", ["magma", "lightning"], 2, "#ff3a2a", "#ff9bff", "🌋", "Eruption rain",
    "Superheated plasma erupts from the sky onto the target area.",
    { kind: "zone", rain: true, radius: 10, size: 2.6, duration: 4.5, tick: 0.3, damage: 2.5, range: 38, status: [{ id: "burn", dur: 4 }, { id: "shock", dur: 0.5 }], desc: "Rain of molten plasma." }),
  r("storm_cloud", "Storm Cloud", ["steam", "lightning"], 2, "#8a9bb8", "#fff58a", "⛈", "Roaming storm",
    "Summons a storm cloud that soaks enemies and hurls lightning at those beneath.",
    { kind: "zone", rain: true, radius: 9, size: 1.7, duration: 9, tick: 0.55, damage: 1.5, range: 34, status: [{ id: "wet", dur: 4 }, { id: "shock", dur: 0.6 }], desc: "Soaking, shocking storm." }),
  r("blizzard", "Blizzard", ["ice", "wind"], 2, "#d6f7ff", "#7acbff", "🌨", "Freezing field",
    "A howling blizzard that shoves, slows and eventually freezes enemies within.",
    { kind: "zone", radius: 11, duration: 7, tick: 0.4, damage: 0.7, knockback: 3, pull: -4, range: 32, status: [{ id: "slow", dur: 1.5 }, { id: "freeze", dur: 1.2, chance: 0.25 }], desc: "Freezing storm zone." }),
  r("glass", "Glass", ["sand", "fire"], 2, "#bfeaff", "#fffbe0", "🔍", "Shard shotgun",
    "Fuses sand into razor glass: a fan of nine piercing shards that tear armor.",
    { kind: "bolt", count: 9, spread: 40, speed: 62, pierce: 2, size: 0.28, damage: 0.95, status: [{ id: "armorBreak", dur: 4 }], desc: "Armor-shredding shard fan." }),
  r("sacred_life", "Sacred Life", ["life", "light"], 2, "#e8ffb0", "#ffffff", "✚", "Revival aura",
    "Holy vitality: mass heal, strong regeneration, a ward and bonus damage to the cursed.",
    { kind: "nova", radius: 12, heal: 95, damage: 1.8, cleanse: true, shield: 50, selfStatus: [{ id: "regen", dur: 10, power: 2 }], desc: "Mass heal + ward." }),
  r("corruption", "Corruption", ["shadow", "poison"], 2, "#6a1b9a", "#b3e000", "🦠", "Life-sapping blight",
    "A creeping blight that curses, poisons and drains life from everyone inside.",
    { kind: "zone", radius: 8.5, duration: 7, tick: 0.5, damage: 0.9, leech: 0.35, range: 28, status: [{ id: "curse", dur: 4 }, { id: "poison", dur: 5, power: 1.6 }], desc: "Drain zone." }),
  r("magnetic_storm", "Magnetic Storm", ["magnetism", "metal"], 2, "#6fd2ff", "#b0b8c8", "🌀", "Metal storm",
    "A magnetic vortex that pulls enemies in and rains blades on them.",
    { kind: "zone", rain: true, radius: 9, size: 1.5, duration: 5, tick: 0.25, damage: 1.8, pull: 9, deflect: true, range: 34, status: [{ id: "armorBreak", dur: 5 }], desc: "Pulling blade storm." }),
  r("solar_cyclone", "Solar Cyclone", ["inferno", "wind"], 2, "#ffb52a", "#fff0a0", "🌞", "Burning vortex",
    "A cyclone of solar fire that drags enemies into its blazing core.",
    { kind: "zone", radius: 8, duration: 5.5, pull: 12, tick: 0.3, damage: 1.5, range: 32, status: [{ id: "burn", dur: 4, power: 1.5 }], desc: "Burning cyclone." }),
  r("spectrum", "Spectrum", ["prism", "arcane"], 2, "#ff7ac8", "#7affc0", "🌈", "Seeking rainbow",
    "Seven spectral missiles seek out and mark targets with every colour of magic.",
    { kind: "bolt", count: 7, spread: 70, speed: 38, homing: 1.4, size: 0.35, damage: 1, status: [{ id: "marked", dur: 5 }], desc: "Seven homing missiles." }),
  r("singularity", "Singularity", ["gravity", "time"], 2, "#3a2a9a", "#79ffd8", "⚫", "Time-dilated black hole",
    "A time-dilated gravity well: enemies are dragged in while time crawls near the core.",
    { kind: "zone", radius: 10, duration: 4.5, pull: 20, tick: 0.3, damage: 1.3, slowField: 0.3, range: 34, desc: "Slow-time black hole." }),
  r("frozen_prism", "Frozen Prism", ["glacier", "crystal"], 2, "#bff6ff", "#ffb0ff", "🪞", "Reflective fortress",
    "An ice-crystal dome that reflects projectiles and chills anyone nearby.",
    { kind: "shield", shield: 180, duration: 9, radius: 4, reflect: true, tick: 0.5, damage: 0.4, status: [{ id: "slow", dur: 1.5 }], desc: "Reflective ice dome." }),
  r("tempest_core", "Tempest Core", ["plasma", "storm_cloud"], 2, "#c06bff", "#ffe84a", "🔱", "Storm turret",
    "Summons a hovering Tempest Core that fires chain lightning at enemies.",
    { kind: "summon", summon: "stormcore", count: 1, duration: 20, damage: 1.4, chain: 2, status: [{ id: "shock", dur: 0.6 }, { id: "wet", dur: 3 }], desc: "Summons a lightning turret." }),
  r("obsidian", "Obsidian", ["magma", "ice"], 2, "#2a1a3a", "#ff6a3a", "▲", "Reflective bulwark",
    "Thermal shock forges volcanic glass: a hard reflective dome with burning spikes.",
    { kind: "shield", shield: 220, duration: 9, radius: 3.4, reflect: true, tick: 0.5, damage: 0.8, status: [{ id: "burn", dur: 3 }], desc: "Hard reflective shield." }, { secret: true }),

  // ───────── Generation 3 ─────────
  r("cosmic_collapse", "Cosmic Collapse", ["singularity", "plasma"], 3, "#4b2bff", "#ff6bff", "🌠", "Stellar implosion",
    "A collapsing star: a massive well that crushes and burns everything it swallows.",
    { kind: "zone", radius: 15, duration: 5, pull: 28, tick: 0.25, damage: 3, range: 40, slowField: 0.4, status: [{ id: "burn", dur: 4 }, { id: "shock", dur: 0.5 }], desc: "Devastating gravity-plasma well." },
    { requires: { level: 8, mastery: [m("gravity", 2), m("time", 2)] } }),
  r("celestial_equilibrium", "Celestial Equilibrium", ["sacred_life", "twilight"], 3, "#fff2c0", "#9a6bff", "☯", "Balance of light and dark",
    "Heals allies enormously and punishes enemies equally — a perfect balance of radiance and shadow.",
    { kind: "nova", radius: 15, heal: 150, damage: 6, cleanse: true, leech: 0.4, status: [{ id: "curse", dur: 6 }, { id: "blind", dur: 3 }], selfStatus: [{ id: "empowered", dur: 10 }], desc: "Massive heal + damage nova." },
    { requires: { level: 8, mastery: [m("light", 2), m("shadow", 2)] } }),
  r("cataclysm", "Cataclysm", ["volcanic_plasma", "blizzard"], 3, "#ff5a2a", "#8fe3ff", "☄", "Fire & ice apocalypse",
    "Fire and ice crash down together in a vast storm of meteors and hail.",
    { kind: "zone", rain: true, radius: 14, size: 3.2, duration: 6, tick: 0.25, damage: 3.4, range: 40, status: [{ id: "burn", dur: 4 }, { id: "freeze", dur: 1.4, chance: 0.3 }], desc: "Meteor + hail storm." },
    { requires: { level: 10, mastery: [m("fire", 3), m("ice", 3)] } }),
  r("chrono_prism", "Chrono Prism", ["spectrum", "chrono_spark"], 3, "#8affd8", "#ff9be8", "🔷", "Time seekers",
    "Nine homing chrono-shards that slow time on hit while you accelerate.",
    { kind: "bolt", count: 9, spread: 80, speed: 45, homing: 1.6, chain: 1, size: 0.35, damage: 1.2, status: [{ id: "timeSlow", dur: 3.5 }, { id: "marked", dur: 4 }], selfStatus: [{ id: "haste", dur: 6 }], desc: "Homing temporal swarm." },
    { requires: { level: 10, mastery: [m("time", 3), m("arcane", 2)] } }),
  r("plague_tempest", "Plague Tempest", ["corruption", "tempest_core"], 3, "#9a3bd6", "#c0ff2a", "🌩", "Toxic storm",
    "A storm of poison lightning that spreads curses between victims.",
    { kind: "zone", rain: true, radius: 12, size: 2, duration: 7, tick: 0.35, damage: 2, leech: 0.25, range: 36, status: [{ id: "poison", dur: 6, power: 2 }, { id: "shock", dur: 0.5 }, { id: "curse", dur: 4 }], desc: "Poison lightning storm." },
    { requires: { level: 10, mastery: [m("poison", 2), m("lightning", 2)] } }),
  r("aurora", "Aurora", ["frozen_prism", "sacred_life"], 3, "#9affd8", "#c58aff", "🌌", "Radiant sanctuary",
    "A shimmering reflective sanctuary that heals those inside and reflects incoming fire.",
    { kind: "shield", shield: 260, duration: 10, radius: 5, reflect: true, heal: 70, cleanse: true, tick: 0.5, damage: 0.6, selfStatus: [{ id: "regen", dur: 10, power: 2 }], status: [{ id: "slow", dur: 1.5 }], desc: "Reflective healing dome." },
    { requires: { level: 10, mastery: [m("ice", 2), m("light", 2)] } }),
  r("stormforge", "Stormforge", ["magnetic_storm", "solar_cyclone"], 3, "#ffb04a", "#6fd2ff", "⚒", "Molten blade tornado",
    "A burning magnetic whirlwind of molten blades that devours everything.",
    { kind: "zone", rain: true, radius: 12, size: 2, duration: 6, pull: 14, tick: 0.25, damage: 2.4, deflect: true, range: 36, status: [{ id: "burn", dur: 4 }, { id: "armorBreak", dur: 6 }], desc: "Pulling molten blade storm." },
    { requires: { level: 12, mastery: [m("metal", 2), m("fire", 2)] } }),
  r("acid_rain", "Acid Rain", ["storm_cloud", "poison"], 3, "#9be22b", "#7a8aa8", "☔", "Corrosive storm",
    "A toxic downpour that corrodes armor and poisons soaked enemies.",
    { kind: "zone", rain: true, radius: 12, size: 1.6, duration: 8, tick: 0.4, damage: 1.5, range: 34, status: [{ id: "poison", dur: 6, power: 1.8 }, { id: "armorBreak", dur: 5 }, { id: "wet", dur: 4 }], desc: "Corrosive storm." },
    { requires: { level: 10, mastery: [m("poison", 2), m("water", 2)] } }),

  // ───────── Generation 4 ─────────
  r("genesis", "Genesis", ["cosmic_collapse", "celestial_equilibrium"], 4, "#fff6c0", "#6b4bff", "✺", "Creation beam",
    "The birth of a universe: an enormous beam that devastates enemies and empowers you.",
    { kind: "beam", range: 55, duration: 4.5, tick: 0.1, damage: 1.7, leech: 0.2, heal: 0, selfStatus: [{ id: "empowered", dur: 12 }, { id: "regen", dur: 8, power: 2 }], status: [{ id: "marked", dur: 5 }, { id: "burn", dur: 4 }], desc: "World-ending creation beam." },
    { requires: { level: 18, mastery: [m("arcane", 4), m("light", 3)] } }),
  r("ragnarok", "Ragnarok", ["cataclysm", "plague_tempest"], 4, "#ff3a2a", "#7a2bd0", "🐉", "Apocalyptic storm",
    "The end of days: an enormous storm of fire, ice, poison and lightning.",
    { kind: "zone", rain: true, radius: 19, size: 3.6, duration: 9, tick: 0.2, damage: 4.2, range: 42, status: [{ id: "burn", dur: 5 }, { id: "poison", dur: 6, power: 2 }, { id: "shock", dur: 0.6 }, { id: "freeze", dur: 1.2, chance: 0.2 }], desc: "Apocalyptic storm." },
    { requires: { level: 20, mastery: [m("fire", 4), m("poison", 3)] } }),
  r("eternity", "Eternity", ["chrono_prism", "aurora"], 4, "#c8fff0", "#ffd6ff", "∞", "Frozen moment",
    "Time almost stops across the arena while you and your allies heal and regenerate.",
    { kind: "zone", radius: 35, duration: 6, tick: 0.5, damage: 0.7, heal: 14, cleanse: true, slowField: 0.12, range: 1, selfStatus: [{ id: "haste", dur: 8 }, { id: "regen", dur: 8, power: 2 }], status: [{ id: "timeSlow", dur: 2 }], desc: "Near-stopped time + healing." },
    { requires: { level: 20, mastery: [m("time", 5), m("light", 3)] } }),

  // ───────── Generation 5+ ─────────
  r("primordial_chaos", "Primordial Chaos", ["genesis", "ragnarok"], 5, "#ff6bff", "#ffe84a", "☸", "Reality-breaking cataclysm",
    "Creation and destruction collide: every status in the world is unleashed in a catastrophic explosion.",
    { kind: "nova", radius: 24, damage: 14, knockback: 22, status: [{ id: "burn", dur: 6 }, { id: "freeze", dur: 2, chance: 0.5 }, { id: "shock", dur: 1.2 }, { id: "curse", dur: 6 }, { id: "armorBreak", dur: 8 }], selfStatus: [{ id: "empowered", dur: 12 }], desc: "Everything, all at once." },
    { secret: true, requires: { level: 28, mastery: [m("arcane", 6), m("gravity", 5)] } }),
  r("omega", "Omega", ["eternity", "primordial_chaos"], 6, "#ffffff", "#000000", "Ω", "The final element",
    "The last word in elemental magic: a black star that pulls the entire arena into oblivion.",
    { kind: "zone", radius: 28, duration: 8, pull: 30, tick: 0.2, damage: 6, range: 45, slowField: 0.2, leech: 0.3, status: [{ id: "marked", dur: 8 }, { id: "curse", dur: 8 }, { id: "burn", dur: 6 }], desc: "Black star of oblivion." },
    { secret: true, requires: { level: 35, mastery: [m("time", 7), m("shadow", 6)] } }),
];
