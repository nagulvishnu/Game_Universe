import { ELEMENTS, SPELLS, getElement, mkSpell } from "./elements";
import type { BaseId, ElementDef, SpellDef, SpellKind, StatusId } from "./types";

type Opt = Partial<SpellDef>;
interface Arch { kind: SpellKind; cost: number; cd: number; dmg: number; o: Opt; desc: string }

const ARCH: Record<string, Arch> = {
  orb: { kind: "bolt", cost: 36, cd: 9, dmg: 52, o: { speed: 18, radius: 0.75, aoe: 4.2, life: 2.2, shake: 0.7 }, desc: "A massive converging orb that detonates on impact." },
  lob: { kind: "bolt", cost: 38, cd: 10, dmg: 58, o: { speed: 15, radius: 0.75, aoe: 4.6, grav: 12, life: 2.6, shake: 0.7 }, desc: "A lobbed projectile that crashes down in a huge explosion." },
  homing: { kind: "volley", cost: 34, cd: 9, dmg: 20, o: { count: 5, spread: 60, speed: 14, homing: 3.2, aoe: 2.2, radius: 0.5, stagger: 0.07, life: 2.6 }, desc: "A swarm of seeking projectiles." },
  beam: { kind: "beam", cost: 38, cd: 10, dmg: 62, o: { range: 24, width: 1.7, dur: 0.95, tick: 0.1 }, desc: "A sustained, devastating beam." },
  cloud: { kind: "zone", cost: 34, cd: 11, dmg: 8, o: { at: "target", dur: 6.5, radius: 4.8, tick: 0.45 }, desc: "A lingering field that punishes anyone inside." },
  storm: { kind: "rain", cost: 52, cd: 13, dmg: 32, o: { count: 9, radius: 2.4, area: 7.5, delay: 0.8, stagger: 0.15, shake: 0.4 }, desc: "A rain of elemental strikes across the arena." },
  vortex: { kind: "zone", cost: 48, cd: 14, dmg: 6, o: { at: "target", dur: 2.6, radius: 7.2, pull: 20, tick: 0.3, endDmg: 84, endRadius: 6.2, shake: 0.8 }, desc: "A pulling vortex that ends in a violent implosion." },
  chain: { kind: "chain", cost: 36, cd: 8, dmg: 36, o: { jumps: 6, range: 12, shake: 0.3 }, desc: "Energy arcs from foe to foe." },
  nova: { kind: "nova", cost: 36, cd: 10, dmg: 58, o: { radius: 6.6, knock: 14, shake: 0.6 }, desc: "An explosive nova of combined power." },
  volley: { kind: "volley", cost: 34, cd: 9, dmg: 20, o: { count: 7, spread: 44, speed: 30, pierce: true, radius: 0.45, life: 1.3 }, desc: "A fan of piercing fused shards." },
  wave: { kind: "wave", cost: 34, cd: 9, dmg: 46, o: { speed: 15, width: 8.5, life: 1.15, knock: 13, shake: 0.5 }, desc: "A sweeping wave of fused energy." },
  pillar: { kind: "strike", cost: 40, cd: 11, dmg: 88, o: { radius: 3.3, delay: 0.85, shake: 0.9 }, desc: "A devastating strike from above." },
  aegis: { kind: "shield", cost: 30, cd: 12, dmg: 0, o: { shield: 95, dur: 6, reflect: true }, desc: "A reflective ward of fused power." },
  heal: { kind: "nova", cost: 36, cd: 12, dmg: 32, o: { radius: 6.2, heal: 38, knock: 6, shake: 0.4 }, desc: "A restorative blast that heals you and harms foes." },
};

// id, name, a, b, c1, c2, arch, status, icon, gen override
type Row = [string, string, string, string, string, string, string, StatusId | "", string, number?];
const ROWS: Row[] = [
  // Generation 1 (specified recipes)
  ["steam", "Steam", "fire", "water", "#e6eef5", "#ff9d5c", "orb", "burn", "♨️"],
  ["magma", "Magma", "fire", "earth", "#ff4a12", "#ffb347", "lob", "burn", "🌋"],
  ["inferno", "Inferno", "fire", "wind", "#ff3b00", "#ffe36b", "wave", "burn", "🔥"],
  ["mud", "Mud", "water", "earth", "#6b4a2b", "#a98055", "cloud", "root", "🟤"],
  ["mist", "Mist", "water", "wind", "#bfe9ff", "#e8fff6", "cloud", "slow", "🌫️"],
  ["glacier", "Glacier", "water", "ice", "#9fe8ff", "#3b8bd6", "wave", "freeze", "🧊"],
  ["plasma", "Plasma", "lightning", "water", "#7af0ff", "#ff5cf0", "orb", "paralyze", "🔆"],
  ["sand", "Sand", "earth", "wind", "#e8c98a", "#fff0c4", "volley", "slow", "⏳"],
  ["life", "Life", "nature", "water", "#6bff9e", "#aef4ff", "heal", "", "🌱"],
  ["twilight", "Twilight", "light", "shadow", "#ff9bd0", "#5b3cff", "beam", "weaken", "🌗"],
  ["magnetism", "Magnetism", "metal", "lightning", "#c9d4ff", "#ffe94d", "vortex", "slow", "🧲"],
  ["toxic_bloom", "Toxic Bloom", "poison", "nature", "#b6ff3c", "#ff5cc8", "cloud", "poison", "🌺"],
  ["prism", "Prism", "crystal", "light", "#ffffff", "#ff7bff", "beam", "weaken", "🌈"],
  ["astral_force", "Astral Force", "gravity", "arcane", "#8f6bff", "#ffd1ff", "homing", "slow", "🌠"],
  ["chrono_spark", "Chrono Spark", "time", "lightning", "#ffe27a", "#7affff", "chain", "paralyze", "⏱️"],
  ["sonic_cyclone", "Sonic Cyclone", "sound", "wind", "#ffb3f0", "#b9fff0", "wave", "paralyze", "🎶"],
  // Generation 2 (specified)
  ["volcanic_plasma", "Volcanic Plasma", "magma", "lightning", "#ff5a2a", "#68f0ff", "storm", "burn", "☄️"],
  ["storm_cloud", "Storm Cloud", "steam", "lightning", "#6a7a99", "#fff27a", "cloud", "paralyze", "⛈️"],
  ["blizzard", "Blizzard", "ice", "wind", "#e8fbff", "#7fd0ff", "cloud", "freeze", "🌨️", 2],
  ["glass", "Glass", "sand", "fire", "#d8f4ff", "#ffb066", "volley", "burn", "🔷"],
  ["sacred_life", "Sacred Life", "life", "light", "#fff6a8", "#6bffb0", "heal", "", "🕊️"],
  ["corruption", "Corruption", "shadow", "poison", "#6b1fa8", "#9cff2e", "cloud", "poison", "🦠", 2],
  ["magnetic_storm", "Magnetic Storm", "magnetism", "metal", "#b8c4ff", "#6bd2ff", "storm", "paralyze", "🌐"],
  ["solar_cyclone", "Solar Cyclone", "inferno", "wind", "#ffd23f", "#ff5a1f", "vortex", "burn", "☀️"],
  ["spectrum", "Spectrum", "prism", "arcane", "#ff6bd6", "#6bffd6", "homing", "weaken", "🎆"],
  ["singularity", "Singularity", "gravity", "time", "#4a2cff", "#ffd36b", "vortex", "slow", "🕳️", 2],
  ["frozen_prism", "Frozen Prism", "glacier", "crystal", "#bff3ff", "#ff9bf5", "nova", "freeze", "💠"],
  ["tempest_core", "Tempest Core", "plasma", "storm_cloud", "#7ad6ff", "#fff27a", "storm", "paralyze", "🌀"],
  // Additional discoverable recipes
  ["forge", "Forge", "fire", "metal", "#ff8a2a", "#d8d8e0", "volley", "burn", "⚒️"],
  ["wildfire", "Wildfire", "fire", "nature", "#ff6a1a", "#7aff4a", "cloud", "burn", "🌲"],
  ["hellfire", "Hellfire", "fire", "shadow", "#ff1a3a", "#4a0a6a", "pillar", "burn", "😈"],
  ["solar_flare", "Solar Flare", "fire", "light", "#fff0a0", "#ff7a1a", "beam", "burn", "🌞"],
  ["acid", "Acid", "water", "poison", "#b8ff5c", "#2fd6a0", "lob", "poison", "🧪"],
  ["grove", "Grove", "earth", "nature", "#5aa84a", "#a98055", "cloud", "root", "🌳"],
  ["ironclad", "Ironclad", "earth", "metal", "#8a8f99", "#a87a45", "aegis", "", "🛡️"],
  ["geode", "Geode", "earth", "crystal", "#c06bff", "#a87a45", "volley", "slow", "🪩"],
  ["meteorite", "Meteorite", "earth", "gravity", "#ff8a4a", "#4a3a8a", "pillar", "slow", "🌑"],
  ["cryo_static", "Cryo Static", "ice", "lightning", "#aeeaff", "#fff27a", "chain", "freeze", "🥶"],
  ["void_frost", "Void Frost", "ice", "shadow", "#8fd0ff", "#3a1a6a", "vortex", "freeze", "🌌"],
  ["aether", "Aether", "light", "arcane", "#ffe8ff", "#b86bff", "orb", "weaken", "🪄"],
  ["smite", "Smite", "light", "lightning", "#fffbd0", "#8fd4ff", "pillar", "paralyze", "⚔️"],
  ["void", "Void", "shadow", "gravity", "#1a0a3a", "#7a3cff", "vortex", "weaken", "⚫"],
  ["eclipse", "Eclipse", "shadow", "time", "#ffd36b", "#2a0a4a", "nova", "slow", "🌘"],
  ["banshee", "Banshee", "shadow", "sound", "#b080ff", "#ff8fe0", "wave", "weaken", "👻"],
  ["harmonic_crystal", "Harmonic Crystal", "sound", "crystal", "#ff9bf0", "#9bf0ff", "homing", "paralyze", "🎐"],
  ["thunderclap", "Thunderclap", "sound", "lightning", "#fff27a", "#ff9bf0", "nova", "paralyze", "💥"],
  ["paradox", "Paradox", "time", "arcane", "#ffcf6b", "#d06bff", "orb", "slow", "♾️"],
  ["evergreen", "Evergreen", "time", "nature", "#7aff9e", "#ffd36b", "heal", "", "🌴"],
  ["mithril", "Mithril", "metal", "crystal", "#bfe8ff", "#ffffff", "aegis", "", "🔰"],
  ["squall", "Squall", "wind", "lightning", "#c9fff0", "#fff27a", "storm", "paralyze", "🌩️"],
  ["neutronium", "Neutronium", "gravity", "metal", "#6a5cff", "#c9d4e0", "lob", "slow", "⚛️"],
  ["hex", "Hex", "arcane", "shadow", "#a02cff", "#ff4ad0", "homing", "weaken", "🪬"],
  // Generation 2+ extras
  ["obsidian", "Obsidian", "magma", "earth", "#2a1a3a", "#ff5a1a", "volley", "burn", "🖤"],
  ["corrosion", "Corrosion", "acid", "metal", "#9aff5c", "#8a6a4a", "cloud", "poison", "🧫"],
  ["entropy", "Entropy", "void", "time", "#5a2a9a", "#ffd36b", "vortex", "weaken", "🌀"],
  ["halo", "Halo", "aether", "light", "#fffbe0", "#ffd36b", "pillar", "weaken", "😇"],
  ["hailstorm", "Hailstorm", "squall", "ice", "#d8f4ff", "#fff27a", "storm", "freeze", "🌨️"],
  ["phoenix", "Phoenix", "wildfire", "life", "#ff7a1a", "#6bff9e", "heal", "burn", "🐦‍🔥"],
  ["star_core", "Star Core", "geode", "gravity", "#d06bff", "#4a2cff", "vortex", "slow", "⭐"],
  ["thunderhead", "Thunderhead", "thunderclap", "storm_cloud", "#5a6a8a", "#fff27a", "storm", "paralyze", "🌪️"],
  // Generation 3
  ["sun_phoenix", "Sun Phoenix", "phoenix", "solar_cyclone", "#ffd23f", "#ff4a1a", "beam", "burn", "🌅"],
  ["event_horizon", "Event Horizon", "singularity", "entropy", "#2a0a5a", "#ffb04a", "vortex", "weaken", "🔭"],
  ["aurora", "Aurora", "spectrum", "halo", "#6bffd6", "#ff6bf0", "beam", "weaken", "🎇"],
  // Generation 4 (legendary)
  ["cosmic_storm", "Cosmic Storm", "tempest_core", "event_horizon", "#7a6bff", "#ffe27a", "storm", "paralyze", "🌌"],
  ["celestial_rebirth", "Celestial Rebirth", "aurora", "sun_phoenix", "#fff0a0", "#ff9bd0", "heal", "burn", "👼"],
  // Generation 5 (secret)
  ["elemental_chaos", "Elemental Chaos", "cosmic_storm", "celestial_rebirth", "#ffffff", "#ff3bd0", "storm", "paralyze", "♾️"],
];

export interface Recipe { result: string; a: string; b: string; gen: number; secret: boolean }
export const RECIPES: Recipe[] = [];
const pairKey = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`);
const RECIPE_MAP = new Map<string, Recipe>();
const RESULT_MAP = new Map<string, Recipe>();

function skyFor(tags: BaseId[]): SpellDef["sky"] {
  if (tags.includes("lightning")) return "bolt";
  if (tags.includes("light")) return "pillar";
  if (tags.includes("gravity")) return "crush";
  if (tags.some((t) => ["nature", "poison", "arcane", "crystal"].includes(t))) return "erupt";
  return "fall";
}

function buildFusionSpells(el: ElementDef, arch: Arch, status: StatusId | "", gen: number) {
  const scale = 1 + gen * 0.1;
  const stat = status ? { id: status, dur: status === "freeze" ? 1.4 : status === "paralyze" ? 0.9 : 4, chance: 1, power: 1 } : undefined;
  const sky = skyFor(el.tags);
  const secret = el.fusion?.secret;
  const o: Opt = { ...arch.o, status: stat, sky: arch.kind === "strike" || arch.kind === "rain" ? sky : undefined };
  // deterministic per-fusion variation so every recipe feels distinct
  let h = 0; for (const ch of el.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const v1 = 0.86 + (h % 29) / 100, v2 = 0.9 + ((h >> 3) % 21) / 100;
  if (o.speed) o.speed *= v1;
  if (o.aoe) o.aoe *= v2;
  if (o.radius && arch.kind !== "bolt" && arch.kind !== "volley") o.radius *= v2;
  if (o.dur) o.dur *= 0.9 + ((h >> 5) % 25) / 100;
  if (o.count) o.count = Math.max(3, o.count + ((h >> 4) % 3) - 1);
  if ((arch.kind === "bolt") && (h >> 6) % 3 === 0) o.homing = 0.9;
  if (arch.kind === "zone" && !o.pull && (h >> 7) % 3 === 0) o.pull = 5;
  if (arch.kind === "wave" && (h >> 8) % 2 === 0) o.pierce = true;
  if (["steam", "magma", "acid", "wildfire", "hellfire"].includes(el.id) && (arch.kind === "bolt")) o.residue = ["magma", "wildfire", "hellfire"].includes(el.id) ? "fire" : el.id === "acid" ? "poison" : "steam";
  if (secret && arch.kind === "rain") { o.count = 16; o.area = 9; }
  const f = mkSpell(el.id, "fusion", `${el.name}`, arch.kind, arch.cost, arch.cd, arch.dmg * scale, { ...o, charge: false });
  // Equippable spell set derived from the fusion archetype
  const prim = mkSpell(el.id, "primary", `${el.name} Bolt`, "bolt", 9, 0.55, 15 * scale, { speed: 21, radius: 0.55, aoe: 2, life: 2, status: stat ? { ...stat, chance: 0.4, dur: stat.dur * 0.7 } : undefined, shake: 0.15 });
  const sec = mkSpell(el.id, "secondary", `${el.name} ${arch.kind === "bolt" ? "Orb" : "Surge"}`, arch.kind, Math.round(arch.cost * 0.6), arch.cd * 0.5, arch.dmg * 0.6 * scale, { ...o, charge: true, count: arch.o.count ? Math.max(3, Math.round(arch.o.count * 0.6)) : undefined, endDmg: arch.o.endDmg ? arch.o.endDmg * 0.6 : undefined });
  const spc = mkSpell(el.id, "special", `${el.name} Burst`, "nova", 28, 9, 38 * scale, { radius: 5.4, knock: 9, status: stat, shake: 0.5, heal: arch.o.heal ? 15 : undefined });
  const ult = mkSpell(el.id, "ultimate", `${el.name} Cataclysm`, arch.kind === "rain" ? "rain" : "rain", 72, 32, 40 * scale, { count: 9, radius: 2.6, area: 7, delay: 0.8, stagger: 0.17, sky, status: stat, shake: 0.6 });
  el.spells = { primary: prim.id, secondary: sec.id, special: spc.id, ultimate: ult.id };
  void f;
}

function genOf(id: string): number { return ELEMENTS[id]?.gen ?? 0; }

for (const [id, name, a, b, c1, c2, archId, status, icon, genOverride] of ROWS) {
  const A = ELEMENTS[a], B = ELEMENTS[b];
  if (!A || !B) throw new Error(`Bad recipe ${id}: ${a} + ${b}`);
  const gen = Math.max(1 + Math.max(A.gen, B.gen), genOverride ?? 0);
  const tags = Array.from(new Set([...A.tags, ...B.tags])) as BaseId[];
  const secret = gen >= 5;
  const arch = ARCH[archId];
  const el: ElementDef = {
    id, name, gen, icon, desc: `${arch.desc} Forged from ${A.name} and ${B.name}.`, dtype: "Fusion", color: c1, color2: c2,
    vis: { a: A.vis.a, b: B.vis.a === A.vis.a && B.vis.b ? B.vis.b : B.vis.a, c1, c2 },
    tags, status: (status || undefined) as StatusId | undefined,
    spells: { primary: "", secondary: "", special: "", ultimate: "" },
    fusion: { a, b, arch: archId, secret },
  };
  ELEMENTS[id] = el;
  buildFusionSpells(el, arch, status, gen);
  const r: Recipe = { result: id, a, b, gen, secret };
  RECIPES.push(r);
  RECIPE_MAP.set(pairKey(a, b), r);
  RESULT_MAP.set(id, r);
}

export const FUSION_IDS = RECIPES.map((r) => r.result);
export const MAX_GEN = Math.max(...RECIPES.map((r) => r.gen));

export function findRecipe(a: string, b: string): Recipe | undefined {
  return RECIPE_MAP.get(pairKey(a, b));
}
export function recipeOf(result: string): Recipe | undefined { return RESULT_MAP.get(result); }
export function genOfElement(id: string) { return genOf(id); }

export function fusionSpell(resultId: string): SpellDef { return SPELLS[`${resultId}_fusion`]; }

const unstableCache = new Map<string, SpellDef>();
/** A valid-but-unrecipe'd pairing yields an unstable hybrid blast mixing both elements. */
export function unstableSpell(a: string, b: string): SpellDef {
  const key = pairKey(a, b);
  let s = unstableCache.get(key);
  if (s) return s;
  const A = getElement(a), B = getElement(b);
  const id = `mix_${key.replace("+", "_")}`;
  const tags = Array.from(new Set([...A.tags, ...B.tags])) as BaseId[];
  ELEMENTS[id] = {
    id, name: `${A.name}-${B.name} Blend`, gen: 0, icon: "🌀", desc: "Unstable hybrid.", dtype: "Chaos", color: A.color, color2: B.color,
    vis: { a: A.vis.a, b: B.vis.a, c1: A.color, c2: B.color }, tags, spells: { primary: "", secondary: "", special: "", ultimate: "" },
  };
  s = {
    id: `${id}_fusion`, elem: id, name: `Unstable ${A.name}-${B.name}`, slot: "fusion", kind: "bolt", cost: 30, cd: 8, dmg: 34,
    anim: "throw", windup: 0.55, speed: 17, radius: 0.7, aoe: 3.4, life: 2.2, shake: 0.5,
  };
  SPELLS[s.id] = s;
  unstableCache.set(key, s);
  return s;
}

export function resolveFusion(a: string, b: string): { spell: SpellDef; recipe?: Recipe } {
  const r = findRecipe(a, b);
  if (r) return { spell: fusionSpell(r.result), recipe: r };
  return { spell: unstableSpell(a, b) };
}
