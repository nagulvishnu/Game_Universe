export type Element = "fire" | "water" | "earth" | "ice" | "lightning" | "wind" | "shadow" | "light";
export type DamageType = Element | "physical";
export const ELEMENTS: Element[] = ["fire", "water", "earth", "ice", "lightning", "wind", "shadow", "light"];

export const ELEMENT_INFO: Record<Element, { name: string; color: number; color2: number; css: string; icon: string; identity: string }> = {
  fire: { name: "Fire", color: 0xff6a1a, color2: 0xffd23a, css: "#ff7a2a", icon: "🔥", identity: "Aggressive damage, explosions, burning and area control." },
  water: { name: "Water", color: 0x2a8cff, color2: 0x9fe4ff, css: "#3b9cff", icon: "💧", identity: "Control, defence, healing and displacement." },
  earth: { name: "Earth", color: 0xa07a48, color2: 0xd9b77a, css: "#c59a5c", icon: "⛰️", identity: "Defence, stagger, barriers and crushing impact." },
  ice: { name: "Ice", color: 0x8fe8ff, color2: 0xe8fbff, css: "#9eeaff", icon: "❄️", identity: "Freezing, slowing and precision." },
  lightning: { name: "Lightning", color: 0xc9a2ff, color2: 0xfff6a0, css: "#d6b0ff", icon: "⚡", identity: "Speed, chaining, mobility and burst." },
  wind: { name: "Wind", color: 0x7dffc4, color2: 0xe6fff4, css: "#86f7c3", icon: "🌪️", identity: "Mobility, displacement and aerial combat." },
  shadow: { name: "Shadow", color: 0x6b2fb8, color2: 0xd070ff, css: "#a66bff", icon: "🌑", identity: "Stealth, deception, teleports and criticals." },
  light: { name: "Light", color: 0xfff0a8, color2: 0xffffff, css: "#ffe98a", icon: "✨", identity: "Protection, purification and anti-corruption power." },
};

export type Kind =
  | "bolt" | "nova" | "wall" | "wave" | "zone" | "meteor" | "beam" | "cone" | "chain"
  | "dash" | "clone" | "shield" | "heal" | "prison" | "spikes" | "vortex" | "dragon" | "slash" | "cutter";

export interface Mods {
  count?: number; pierce?: number; explode?: number; homing?: number; zone?: number; chain?: number;
  freeze?: number; pull?: number; knock?: number; heal?: number; lifesteal?: number; echo?: number;
  stun?: number; mark?: number; execute?: number; stealth?: number; armor?: number; reflect?: number;
  dmgMul?: number; radMul?: number; rangeMul?: number; durMul?: number; cdMul?: number; costMul?: number; speedMul?: number;
}

export interface Stage {
  kind: Kind; el: Element; dmg: number; range?: number; radius?: number; duration?: number; speed?: number; delay?: number; mods?: Mods;
}

export interface Branch { name: string; desc: string; mods: Mods }

export interface AbilityDef extends Stage {
  id: string; name: string; icon: string; cost: number; cd: number; tier: 1 | 2 | 3 | 4; desc: string;
  elements: Element[]; branches: Branch[]; stages?: Stage[]; fusion?: boolean; legendary?: boolean;
}

const b = (name: string, desc: string, mods: Mods): Branch => ({ name, desc, mods });

const DEF_BRANCHES: Record<Kind, (n: string) => Branch[]> = {
  bolt: (n) => [b("Explosive " + n, "Detonates on impact.", { explode: 3.5 }), b("Piercing " + n, "Passes through foes.", { pierce: 4, dmgMul: 1.1 }), b("Multi-" + n, "Fires three seeking shots.", { count: 2, homing: 3, dmgMul: 0.65 })],
  nova: (n) => [b("Vast " + n, "Much wider radius.", { radMul: 1.5 }), b("Shattering " + n, "Heavy stagger and execute.", { execute: 0.5, stun: 0.8 }), b("Eternal " + n, "Leaves a lingering field.", { zone: 5 })],
  wall: (n) => [b("Long " + n, "Longer and lasts longer.", { radMul: 1.5, durMul: 1.6 }), b("Spiked " + n, "Erupts with force on creation.", { explode: 4, knock: 9 }), b("Encircling " + n, "Surrounds you in a ring.", { count: 3 })],
  wave: (n) => [b("Towering " + n, "Wider and stronger.", { radMul: 1.5, dmgMul: 1.15 }), b("Twin " + n, "A second wave follows.", { echo: 1 }), b("Residual " + n, "Leaves terrain effects behind.", { zone: 5 })],
  zone: (n) => [b("Expanding " + n, "Larger area.", { radMul: 1.45 }), b("Devouring " + n, "Drags enemies inward.", { pull: 6 }), b("Enduring " + n, "Lasts far longer.", { durMul: 1.8 })],
  meteor: (n) => [b("Meteor Shower " + n, "Calls several impacts.", { count: 3, dmgMul: 0.6 }), b("Cratering " + n, "Huge single impact.", { radMul: 1.45, dmgMul: 1.3 }), b("Scorched " + n, "Leaves a burning field.", { zone: 6 })],
  beam: (n) => [b("Wide " + n, "Broader beam.", { radMul: 2 }), b("Judging " + n, "Executes wounded foes.", { execute: 0.6 }), b("Echoing " + n, "Fires twice.", { echo: 1 })],
  cone: (n) => [b("Grand " + n, "Longer and wider.", { rangeMul: 1.4, radMul: 1.3 }), b("Lingering " + n, "Leaves effects where it sweeps.", { zone: 4 }), b("Concussive " + n, "Staggers and launches.", { knock: 8, stun: 0.6 })],
  chain: (n) => [b("Forked " + n, "Jumps to many more foes.", { chain: 5 }), b("Paralysing " + n, "Stuns every target.", { stun: 1.2 }), b("Overcharged " + n, "Huge damage, fewer jumps.", { dmgMul: 1.5, chain: -1 })],
  dash: (n) => [b("Phantom " + n, "Grants stealth after dashing.", { stealth: 4 }), b("Execution " + n, "Massive damage to wounded foes.", { execute: 1 }), b("Rift " + n, "Tears a damaging rift behind you.", { zone: 4, pull: 3 })],
  clone: (n) => [b("Legion " + n, "Creates more decoys.", { count: 2 }), b("Volatile " + n, "Decoys explode on expiry.", { explode: 5 }), b("Lasting " + n, "Decoys endure and hit harder.", { durMul: 1.8, dmgMul: 1.4 })],
  shield: (n) => [b("Reflecting " + n, "Returns damage to attackers.", { reflect: 0.6 }), b("Mending " + n, "Restores health while active.", { heal: 4 }), b("Bulwark " + n, "Far stronger and longer.", { armor: 0.25, durMul: 1.5 })],
  heal: (n) => [b("Surging " + n, "Heals much more.", { dmgMul: 1.5 }), b("Warding " + n, "Also grants a barrier.", { armor: 0.3 }), b("Purging " + n, "Cleanses and damages nearby foes.", { explode: 6 })],
  prison: (n) => [b("Mass " + n, "Traps several foes.", { count: 3 }), b("Crushing " + n, "Deals heavy damage on release.", { explode: 3, dmgMul: 1.6 }), b("Eternal " + n, "Holds much longer.", { durMul: 1.7 })],
  spikes: (n) => [b("Field of " + n, "A wider cluster.", { count: 6, radMul: 1.3 }), b("Impaling " + n, "Stuns and executes.", { stun: 1.5, execute: 0.4 }), b("Marching " + n, "Spikes chase the target.", { echo: 2 })],
  vortex: (n) => [b("Colossal " + n, "Huge vortex.", { radMul: 1.6 }), b("Hunting " + n, "Seeks enemies.", { homing: 5 }), b("Violent " + n, "Launches foes on expiry.", { explode: 5, knock: 14 })],
  dragon: (n) => [b("Twin " + n, "A second dragon follows.", { echo: 1 }), b("Ancient " + n, "Larger and deadlier.", { radMul: 1.4, dmgMul: 1.3 }), b("Wake of " + n, "Leaves devastation behind.", { zone: 6 })],
  slash: (n) => [b("Wide " + n, "Larger arc.", { radMul: 1.4 }), b("Twin " + n, "Strikes twice.", { echo: 1 }), b("Reaving " + n, "Steals life.", { lifesteal: 0.15 })],
  cutter: (n) => [b("Triple " + n, "Three blades.", { count: 2, dmgMul: 0.7 }), b("Severing " + n, "Executes wounded foes.", { execute: 0.6, pierce: 6 }), b("Returning " + n, "Fires a second pass.", { echo: 1 })],
};

type Raw = [string, string, Element, Kind, 1 | 2 | 3 | 4, number, number, number, Partial<Stage>, string, string];
// id, name, element, kind, tier, dmg, manaCost, cooldown, stage extras, icon, description
const RAW: Raw[] = [
  ["fireball", "Fireball", "fire", "bolt", 1, 34, 14, 2, { speed: 34, range: 45, mods: { explode: 2 } }, "☄️", "A hurled sphere of flame that burns."],
  ["flameburst", "Flame Burst", "fire", "nova", 1, 40, 20, 6, { radius: 6 }, "💥", "Erupt in a ring of fire around you."],
  ["firewall", "Fire Wall", "fire", "wall", 2, 14, 28, 11, { radius: 9, duration: 7, range: 8 }, "🧱", "A wall of flame that scorches all who cross."],
  ["infernowave", "Inferno Wave", "fire", "wave", 2, 56, 34, 10, { speed: 22, range: 28, radius: 6 }, "🌊", "A rolling tide of fire."],
  ["meteor", "Meteor Strike", "fire", "meteor", 3, 120, 48, 16, { radius: 7, range: 35 }, "🌠", "Call a meteor onto your target."],
  ["dragonflame", "Dragon Flame", "fire", "cone", 3, 26, 40, 12, { range: 16, radius: 0.55, duration: 1.6 }, "🐲", "Breathe a torrent of dragon fire."],
  ["cataclysm", "Infernal Cataclysm", "fire", "meteor", 4, 150, 100, 60, { radius: 11, range: 35, mods: { count: 5, zone: 6 } }, "🌋", "ULTIMATE — a storm of meteors."],

  ["waterbolt", "Water Projectile", "water", "bolt", 1, 26, 9, 1.4, { speed: 40, range: 45, mods: { knock: 5 } }, "💧", "A swift jet that pushes foes."],
  ["waterwhip", "Water Whip", "water", "slash", 1, 34, 15, 4, { range: 9, radius: 1.6, mods: { pull: 6 } }, "🪢", "Lash a wide arc and drag enemies close."],
  ["aquashield", "Aqua Shield", "water", "shield", 2, 0, 26, 18, { duration: 8, mods: { armor: 0.45 } }, "🫧", "A bubble that absorbs attacks."],
  ["tidalwave", "Tidal Wave", "water", "wave", 2, 42, 32, 10, { speed: 20, range: 26, radius: 7, mods: { knock: 14 } }, "🌊", "Sweep enemies away and leave water behind."],
  ["waterprison", "Water Prison", "water", "prison", 3, 20, 30, 14, { duration: 4, range: 24 }, "🔮", "Trap a foe inside a sphere of water."],
  ["healingcurrent", "Healing Current", "water", "heal", 2, 70, 34, 16, { duration: 4 }, "💚", "Restore health over time."],
  ["tsunami", "Tsunami", "water", "wave", 3, 95, 55, 22, { speed: 18, range: 34, radius: 13, mods: { knock: 18 } }, "🌀", "A wall of ocean crashes forward."],
  ["oceanwrath", "Ocean's Wrath", "water", "vortex", 4, 38, 100, 60, { radius: 13, duration: 7, range: 25, mods: { pull: 9, heal: 6, echo: 0 } }, "🔱", "ULTIMATE — a maelstrom that drowns foes and mends you."],

  ["stoneshot", "Stone Projectile", "earth", "bolt", 1, 36, 12, 2.2, { speed: 28, range: 40, mods: { stun: 0.3 } }, "🪨", "A heavy stone that staggers."],
  ["earthspike", "Earth Spike", "earth", "spikes", 1, 44, 17, 5, { range: 22, radius: 2.5 }, "🔺", "Spikes erupt beneath your target."],
  ["stonewall", "Stone Wall", "earth", "wall", 2, 20, 24, 12, { radius: 9, duration: 9, range: 5 }, "🗿", "Raise a solid barrier that blocks movement and projectiles."],
  ["earthquake", "Earthquake", "earth", "nova", 2, 62, 36, 13, { radius: 10, mods: { stun: 1 } }, "〰️", "Shake the ground and stagger all nearby."],
  ["boulder", "Boulder Throw", "earth", "bolt", 3, 100, 34, 9, { speed: 22, range: 36, radius: 1.6, mods: { explode: 4, stun: 1, pierce: 2 } }, "⚫", "Hurl an enormous boulder."],
  ["stonearmor", "Stone Armor", "earth", "shield", 2, 0, 30, 22, { duration: 12, mods: { armor: 0.5 } }, "🛡️", "Encase yourself in stone."],
  ["mountainbreaker", "Mountain Breaker", "earth", "spikes", 3, 85, 48, 16, { range: 20, radius: 5, mods: { count: 8, stun: 1.2, knock: 6 } }, "🏔️", "A ridge of stone tears through the field."],
  ["worldbreaker", "Worldbreaker", "earth", "nova", 4, 260, 100, 60, { radius: 18, mods: { stun: 2.5, knock: 12, echo: 2 } }, "🌍", "ULTIMATE — the world splits around you."],

  ["iceshard", "Ice Shard", "ice", "bolt", 1, 26, 11, 1.6, { speed: 44, range: 48, mods: { pierce: 1 } }, "🔷", "A precise, chilling shard."],
  ["frostnova", "Frost Nova", "ice", "nova", 1, 30, 24, 9, { radius: 7, mods: { freeze: 1.6 } }, "❄️", "Freeze everything around you."],
  ["icewall", "Ice Wall", "ice", "wall", 2, 16, 24, 12, { radius: 9, duration: 8, range: 6 }, "🧊", "A frozen barrier."],
  ["iceprison", "Ice Prison", "ice", "prison", 2, 36, 30, 13, { duration: 3.5, range: 26, mods: { freeze: 3.5 } }, "⛓️", "Entomb a foe in ice."],
  ["frozenspear", "Frozen Spear", "ice", "beam", 3, 85, 34, 8, { range: 30, radius: 1.3 }, "🔱", "A lance of absolute cold."],
  ["glacialstorm", "Glacial Storm", "ice", "zone", 3, 18, 48, 18, { radius: 9, duration: 7, range: 24 }, "🌨️", "A blizzard that freezes slowly."],
  ["absolutezero", "Absolute Zero", "ice", "nova", 4, 220, 100, 60, { radius: 20, mods: { freeze: 5, execute: 0.5, zone: 6 } }, "💠", "ULTIMATE — all motion stops."],

  ["thunderstrike", "Thunder Strike", "lightning", "meteor", 1, 46, 18, 4, { radius: 3.5, range: 32 }, "🌩️", "Call a bolt down on your foe."],
  ["chainlightning", "Chain Lightning", "lightning", "chain", 1, 34, 22, 5, { range: 24, mods: { chain: 3 } }, "⛓️", "Lightning that leaps between enemies."],
  ["lightningdash", "Lightning Dash", "lightning", "dash", 2, 40, 18, 5, { range: 14 }, "💨", "Become a bolt and blink forward."],
  ["thundercage", "Thunder Cage", "lightning", "prison", 2, 30, 30, 14, { duration: 3, range: 24, mods: { stun: 3, count: 1 } }, "🔒", "Cage foes in crackling energy."],
  ["stormspear", "Storm Spear", "lightning", "bolt", 3, 80, 32, 7, { speed: 55, range: 55, mods: { pierce: 5, chain: 2 } }, "🗡️", "A piercing javelin of storm."],
  ["tempest", "Tempest", "lightning", "zone", 3, 24, 46, 18, { radius: 10, duration: 7, range: 24 }, "⛈️", "A storm that strikes repeatedly."],
  ["divinethunder", "Divine Thunder", "lightning", "meteor", 4, 130, 100, 60, { radius: 6, range: 40, mods: { count: 9, stun: 1.5 } }, "🌟", "ULTIMATE — heaven's wrath."],

  ["windcutter", "Wind Cutter", "wind", "cutter", 1, 28, 10, 1.6, { speed: 46, range: 36, radius: 1.8, mods: { pierce: 3 } }, "🌙", "A wide blade of air that cleaves through."],
  ["airdash", "Air Dash", "wind", "dash", 1, 22, 12, 3, { range: 13 }, "🕊️", "Dash on the wind, even midair."],
  ["cyclone", "Cyclone", "wind", "nova", 2, 40, 24, 9, { radius: 8, mods: { knock: 14 } }, "🌀", "Blast enemies and projectiles away."],
  ["tornado", "Tornado", "wind", "vortex", 3, 16, 38, 15, { radius: 5, duration: 6, speed: 7, range: 8, mods: { pull: 10 } }, "🌪️", "A roaming funnel that lifts foes."],
  ["vacuum", "Vacuum Burst", "wind", "zone", 2, 14, 28, 12, { radius: 7, duration: 2, range: 20, mods: { pull: 16, explode: 7 } }, "🕳️", "Implode the air, then burst."],
  ["skybreaker", "Sky Breaker", "wind", "meteor", 3, 95, 40, 13, { radius: 8, range: 26, mods: { knock: 16, pull: 5 } }, "⤵️", "A hammer of compressed sky."],
  ["skydominion", "Sky Dominion", "wind", "vortex", 4, 34, 100, 60, { radius: 10, duration: 9, speed: 9, range: 10, mods: { pull: 12, count: 2, homing: 6 } }, "👑", "ULTIMATE — command the sky."],

  ["shadowdash", "Shadow Dash", "shadow", "dash", 1, 30, 14, 3.5, { range: 13, mods: { mark: 6 } }, "👤", "Slip through shadow, marking those you cross."],
  ["shadowclone", "Shadow Clone", "shadow", "clone", 2, 14, 28, 18, { duration: 8 }, "👥", "Decoys draw aggression and strike."],
  ["voidexplosion", "Void Explosion", "shadow", "meteor", 2, 70, 30, 9, { radius: 5.5, range: 28, mods: { pull: 6 } }, "🟣", "A collapsing sphere of void."],
  ["darkprison", "Dark Prison", "shadow", "prison", 2, 30, 28, 14, { duration: 4, range: 24, mods: { mark: 8 } }, "🕸️", "Bind and mark your prey."],
  ["phantomstrike", "Phantom Strike", "shadow", "slash", 3, 78, 30, 7, { range: 18, radius: 1.2, mods: { execute: 0.6, stealth: 1.5 } }, "🗡️", "Teleport behind a foe and strike."],
  ["abysscollapse", "Abyssal Collapse", "shadow", "zone", 4, 55, 100, 60, { radius: 13, duration: 5, range: 24, mods: { pull: 14, explode: 14, mark: 8 } }, "⚫", "ULTIMATE — a black star devours the field."],

  ["radiantspear", "Radiant Spear", "light", "bolt", 1, 36, 13, 2.2, { speed: 52, range: 50, mods: { pierce: 2 } }, "🔆", "A spear of pure light."],
  ["holyshield", "Holy Shield", "light", "shield", 1, 0, 24, 16, { duration: 7, mods: { armor: 0.4, heal: 2 } }, "🛡️", "A protective ward that mends."],
  ["divinejudgment", "Divine Judgment", "light", "beam", 3, 100, 40, 11, { range: 32, radius: 2 }, "⚖️", "A searing beam of judgment."],
  ["lightburst", "Light Burst", "light", "nova", 2, 46, 24, 8, { radius: 8, mods: { heal: 10 } }, "☀️", "Flash of light that heals you."],
  ["sacreddomain", "Sacred Domain", "light", "zone", 3, 16, 44, 20, { radius: 8, duration: 9, range: 0, mods: { heal: 7 } }, "⭕", "Hallowed ground: heals you, burns corruption."],
  ["celestialjudgment", "Celestial Judgment", "light", "meteor", 4, 190, 100, 60, { radius: 9, range: 36, mods: { count: 4, heal: 40 } }, "🌞", "ULTIMATE — pillars of dawn."],
];

export const ABILITIES: Record<string, AbilityDef> = {};
for (const [id, name, el, kind, tier, dmg, cost, cd, extra, icon, desc] of RAW) {
  ABILITIES[id] = { id, name, el, elements: [el], kind, tier, dmg, cost, cd, icon, desc, ...extra, branches: DEF_BRANCHES[kind](name) };
}
// Signature branches for showcase abilities
ABILITIES.frostnova.branches = [b("Frozen Nova", "Much longer freeze.", { freeze: 3, durMul: 1.4 }), b("Shattering Nova", "Executes frozen and wounded foes.", { execute: 1, dmgMul: 1.2 }), b("Eternal Frost Nova", "Leaves a freezing field.", { zone: 6, radMul: 1.2 })];
ABILITIES.shadowdash.branches = [b("Phantom Dash", "Grants stealth.", { stealth: 4 }), b("Execution Dash", "Executes wounded foes.", { execute: 1.2 }), b("Void Rift", "Leaves a pulling rift.", { zone: 4, pull: 8 })];

/* ───────────── Fusion ───────────── */
export interface FusionRecipe {
  id: string;
  parents: string[]; // ability ids, or "weapon:<type>"
  mastery: number; // required parent mastery
  sp: number;
  level: number;
  mats?: Record<string, number>;
  bosses?: string[];
  source?: string; // if set, recipe must be discovered
  hint: string;
  rarity: "Rare" | "Hidden" | "Legendary";
}

function fuse(id: string, name: string, icon: string, elements: Element[], cost: number, cd: number, desc: string, stages: Stage[], legendary = false): AbilityDef {
  const main = stages[0];
  return { ...main, id, name, icon, elements, el: elements[0], cost, cd, desc, tier: legendary ? 4 : 3, stages, fusion: true, legendary,
    branches: [b("Amplified " + name, "+30% damage.", { dmgMul: 1.3 }), b("Expansive " + name, "+40% area.", { radMul: 1.4, rangeMul: 1.2 }), b("Efficient " + name, "-25% cooldown and cost.", { cdMul: 0.75, costMul: 0.75 })] };
}

export const FUSIONS: FusionRecipe[] = [];
function add(def: AbilityDef, r: Omit<FusionRecipe, "id">) { ABILITIES[def.id] = def; FUSIONS.push({ id: def.id, ...r }); }

add(fuse("plasmameteor", "Plasma Meteor", "🌠", ["fire", "lightning"], 55, 16, "A charged meteor that arcs lightning on impact.", [
  { kind: "meteor", el: "fire", dmg: 130, radius: 8, range: 36 }, { kind: "chain", el: "lightning", dmg: 45, range: 40, delay: 1.1, mods: { chain: 6 } }]),
  { parents: ["fireball", "thunderstrike"], mastery: 3, sp: 2, level: 6, hint: "Fire that falls like thunder.", rarity: "Rare" });
add(fuse("frozencyclone", "Frozen Cyclone", "🌬️", ["ice", "wind"], 46, 16, "A roaming cyclone that freezes what it lifts.", [
  { kind: "vortex", el: "ice", dmg: 20, radius: 6, duration: 6, speed: 8, range: 8, mods: { pull: 10, freeze: 1 } }]),
  { parents: ["frostnova", "windcutter"], mastery: 3, sp: 2, level: 6, hint: "Cold given motion.", rarity: "Rare" });
add(fuse("shadowinferno", "Shadow Inferno", "🖤", ["shadow", "fire"], 40, 11, "Dash through foes, igniting a black flame behind you.", [
  { kind: "dash", el: "shadow", dmg: 55, range: 15, mods: { mark: 6 } }, { kind: "nova", el: "fire", dmg: 80, radius: 7, delay: 0.35, mods: { zone: 5 } }]),
  { parents: ["shadowdash", "flameburst"], mastery: 3, sp: 2, level: 8, hint: "A step that leaves fire in the dark.", rarity: "Rare" });
add(fuse("electricstorm", "Electric Storm", "⛈️", ["water", "lightning"], 50, 17, "Drench the field, then electrify it.", [
  { kind: "zone", el: "water", dmg: 8, radius: 9, duration: 6, range: 22 }, { kind: "zone", el: "lightning", dmg: 26, radius: 9, duration: 5, range: 22, delay: 0.5 }]),
  { parents: ["waterbolt", "chainlightning"], mastery: 3, sp: 2, level: 6, hint: "Wet things fear the spark.", rarity: "Rare" });
add(fuse("solarlance", "Solar Lance", "🌅", ["light", "fire"], 45, 10, "A blazing lance of sunlight.", [
  { kind: "beam", el: "light", dmg: 110, range: 34, radius: 1.8 }, { kind: "beam", el: "fire", dmg: 60, range: 34, radius: 2.4, delay: 0.25, mods: { zone: 4 } }]),
  { parents: ["radiantspear", "fireball"], mastery: 3, sp: 2, level: 8, hint: "Two suns, one spear.", rarity: "Rare" });
add(fuse("glacialshatter", "Glacial Shatter", "🔨", ["ice", "earth"], 34, 12, "Imprison in ice, then cleave it apart.", [
  { kind: "prison", el: "ice", dmg: 20, duration: 1.2, range: 14, mods: { freeze: 1.4, count: 2 } }, { kind: "slash", el: "ice", dmg: 150, range: 14, radius: 3, delay: 0.6, mods: { execute: 0.8, knock: 8 } }]),
  { parents: ["iceprison", "weapon:greatsword"], mastery: 3, sp: 2, level: 8, hint: "Ice yields to the heaviest blade.", rarity: "Rare" });
add(fuse("magmaeruption", "Magma Eruption", "🌋", ["earth", "fire"], 44, 14, "Spikes burst and spill molten rock.", [
  { kind: "spikes", el: "earth", dmg: 60, range: 22, radius: 4, mods: { count: 6 } }, { kind: "zone", el: "fire", dmg: 28, radius: 6, duration: 6, range: 22, delay: 0.3 }]),
  { parents: ["earthspike", "flameburst"], mastery: 3, sp: 2, level: 6, hint: "Stone that remembers it was fire.", rarity: "Rare" });
add(fuse("tidalblade", "Tidal Blade", "🗡️", ["water", "wind"], 30, 7, "Huge crescent blades of water.", [
  { kind: "cutter", el: "water", dmg: 70, speed: 40, range: 40, radius: 3.2, mods: { pierce: 8, count: 2, knock: 8 } }]),
  { parents: ["waterwhip", "windcutter"], mastery: 3, sp: 2, level: 7, hint: "The whip sharpened by wind.", rarity: "Rare" });
add(fuse("thunderfortress", "Thunder Fortress", "🏰", ["earth", "lightning"], 48, 22, "A ring of stone charged with storm.", [
  { kind: "wall", el: "earth", dmg: 20, radius: 10, duration: 8, range: 0, mods: { count: 3 } }, { kind: "zone", el: "lightning", dmg: 30, radius: 9, duration: 8, range: 0, delay: 0.3 }, { kind: "shield", el: "earth", dmg: 0, duration: 8, mods: { armor: 0.35 } }]),
  { parents: ["stonewall", "thunderstrike"], mastery: 3, sp: 3, level: 10, hint: "A wall that bites back.", rarity: "Rare", source: "temple_tidemark" });
add(fuse("phantomtide", "Phantom Tide", "👻", ["shadow", "water"], 44, 20, "Clones rise as prisons seize your foes.", [
  { kind: "clone", el: "shadow", dmg: 20, duration: 8, mods: { count: 1 } }, { kind: "prison", el: "water", dmg: 40, duration: 4, range: 26, mods: { count: 3 } }]),
  { parents: ["shadowclone", "waterprison"], mastery: 3, sp: 3, level: 12, hint: "Drowning in reflections.", rarity: "Hidden", source: "temple_shadowfall" });
add(fuse("sacredearthlance", "Sacred Earth Lance", "⚜️", ["light", "earth"], 46, 13, "Holy stone spires follow a lance of light.", [
  { kind: "beam", el: "light", dmg: 80, range: 28, radius: 1.5 }, { kind: "spikes", el: "earth", dmg: 70, range: 24, radius: 4, delay: 0.3, mods: { count: 7, heal: 8 } }]),
  { parents: ["radiantspear", "earthspike"], mastery: 3, sp: 2, level: 10, hint: "Heaven and ground agree.", rarity: "Rare" });
add(fuse("frozentsunami", "Frozen Tsunami", "🏔️", ["ice", "water"], 58, 20, "A tsunami that freezes as it crashes.", [
  { kind: "wave", el: "water", dmg: 60, speed: 20, range: 32, radius: 11, mods: { knock: 6 } }, { kind: "wave", el: "ice", dmg: 80, speed: 20, range: 32, radius: 11, delay: 0.35, mods: { freeze: 3, zone: 5 } }]),
  { parents: ["iceshard", "tidalwave"], mastery: 3, sp: 3, level: 12, hint: "A wave stopped mid-roar.", rarity: "Rare" });
add(fuse("sandstorm", "Sandstorm", "🏜️", ["earth", "wind"], 40, 18, "A blinding storm that shreds and confuses.", [
  { kind: "zone", el: "earth", dmg: 14, radius: 10, duration: 7, range: 20, mods: { pull: 3 } }, { kind: "vortex", el: "wind", dmg: 10, radius: 5, duration: 6, speed: 5, range: 14 }]),
  { parents: ["stoneshot", "cyclone"], mastery: 4, sp: 3, level: 14, hint: "Dust has a temper.", rarity: "Hidden", source: "lore_sand" });
add(fuse("twilight", "Twilight Verdict", "☯️", ["shadow", "light"], 55, 18, "Opposing forces annihilate at one point.", [
  { kind: "meteor", el: "shadow", dmg: 90, radius: 7, range: 30, mods: { pull: 8, mark: 6 } }, { kind: "meteor", el: "light", dmg: 130, radius: 7, range: 30, delay: 0.5 }]),
  { parents: ["voidexplosion", "lightburst"], mastery: 4, sp: 3, level: 18, hint: "Opposites, held together.", rarity: "Hidden", source: "lore_twilight" });

add(fuse("solarcataclysm", "Solar Cataclysm", "☀️", ["fire", "light"], 100, 75, "LEGENDARY — a second sun falls.", [
  { kind: "meteor", el: "fire", dmg: 420, radius: 16, range: 36, mods: { zone: 7 } }, { kind: "nova", el: "light", dmg: 180, radius: 22, delay: 1.2, mods: { heal: 80 } }, { kind: "meteor", el: "light", dmg: 70, radius: 5, range: 36, delay: 1.6, mods: { count: 6 } }], true),
  { parents: ["cataclysm", "celestialjudgment"], mastery: 3, sp: 6, level: 30, mats: { dragoncore: 1, seraphfeather: 1 }, bosses: ["inferno", "seraph"], hint: "Sovereign flame blessed by the Arbiter.", rarity: "Legendary" });
add(fuse("frostdragon", "Eternal Frost Dragon", "🐉", ["ice", "wind"], 100, 75, "LEGENDARY — a dragon of living winter.", [
  { kind: "dragon", el: "ice", dmg: 300, speed: 18, range: 45, radius: 7, mods: { freeze: 4, zone: 7 } }, { kind: "dragon", el: "wind", dmg: 140, speed: 22, range: 45, radius: 6, delay: 0.8, mods: { knock: 10 } }], true),
  { parents: ["absolutezero", "tornado"], mastery: 3, sp: 6, level: 30, mats: { glacialheart: 1 }, bosses: ["glacial"], hint: "The Monarch's heart given wings.", rarity: "Legendary" });
add(fuse("voidthunder", "Void Thunderstorm", "🌌", ["shadow", "lightning"], 100, 75, "LEGENDARY — black lightning rains from a void.", [
  { kind: "zone", el: "shadow", dmg: 45, radius: 14, duration: 7, range: 24, mods: { pull: 10, mark: 8 } }, { kind: "meteor", el: "lightning", dmg: 110, radius: 5, range: 24, delay: 0.6, mods: { count: 12, stun: 1 } }], true),
  { parents: ["abysscollapse", "divinethunder"], mastery: 3, sp: 6, level: 30, mats: { voidheart: 1 }, bosses: ["executioner"], hint: "The Executioner's void, the sky's anger.", rarity: "Legendary" });
add(fuse("celestialinferno", "Celestial Inferno", "🔥", ["light", "fire"], 95, 70, "LEGENDARY — holy dragons of flame.", [
  { kind: "dragon", el: "fire", dmg: 260, speed: 24, range: 45, radius: 6 }, { kind: "dragon", el: "light", dmg: 260, speed: 24, range: 45, radius: 6, delay: 0.7, mods: { zone: 6, heal: 50 } }], true),
  { parents: ["dragonflame", "sacreddomain"], mastery: 4, sp: 6, level: 32, mats: { dragoncore: 1, seraphfeather: 1 }, bosses: ["inferno", "seraph"], hint: "A dragon within a sacred circle.", rarity: "Legendary" });
add(fuse("eclipsedevastation", "Eclipse Devastation", "🌘", ["shadow", "light"], 120, 90, "LEGENDARY — the eclipse itself answers you.", [
  { kind: "zone", el: "shadow", dmg: 60, radius: 18, duration: 4, range: 20, mods: { pull: 16 } }, { kind: "nova", el: "light", dmg: 350, radius: 24, delay: 2.2, mods: { execute: 0.6 } }, { kind: "meteor", el: "shadow", dmg: 300, radius: 14, range: 20, delay: 3.2 }], true),
  { parents: ["phantomstrike", "divinejudgment"], mastery: 5, sp: 8, level: 40, mats: { eclipseshard: 1 }, bosses: ["eclipse"], hint: "Only one who has ended the Devourer may wield its sky.", rarity: "Legendary" });

/* ───────────── Passives & specialisations ───────────── */
export interface PassiveDef { id: string; el: Element; name: string; desc: string; max: number; cost: number; reqMastery: number; exclusive?: string }
export const PASSIVES: PassiveDef[] = [];
const P = (el: Element, id: string, name: string, desc: string, max = 3, reqMastery = 1, exclusive?: string) =>
  PASSIVES.push({ id, el, name, desc, max, cost: exclusive ? 2 : 1, reqMastery, exclusive });
P("fire", "burnDmg", "Searing Burns", "+30% burn damage per rank."); P("fire", "fireRes", "Ember Skin", "+15% fire resistance per rank."); P("fire", "fireCrit", "Flashpoint", "+6% fire critical chance per rank.", 3, 3); P("fire", "fireEnergy", "Kindled Soul", "Burning foes restore mana and ultimate energy.", 3, 4);
P("water", "waterEff", "Flowing Mana", "-7% mana costs per rank."); P("water", "healPower", "Spring of Life", "+15% healing per rank."); P("water", "waterRes", "Tideborn", "+15% water resistance per rank."); P("water", "controlDur", "Undertow", "+15% control duration per rank.", 3, 3);
P("earth", "earthDef", "Bedrock", "+10 defence per rank."); P("earth", "staggerDmg", "Crushing Weight", "+25% stagger per rank."); P("earth", "physRes", "Granite Flesh", "+6% physical resistance per rank.", 3, 3); P("earth", "noKnock", "Rooted", "-30% knockback taken per rank.");
P("ice", "freezeDur", "Deep Freeze", "+25% freeze duration per rank."); P("ice", "iceDmg", "Keen Frost", "+10% ice damage per rank."); P("ice", "shatter", "Shatter", "+20% damage to frozen foes per rank.", 3, 3); P("ice", "iceRes", "Winterblood", "+15% ice resistance per rank.");
P("lightning", "haste", "Quickened Nerves", "+7% attack speed per rank."); P("lightning", "critUp", "Static Focus", "+4% critical chance per rank.", 3, 2); P("lightning", "chainUp", "Conductor", "+1 chain jump per rank.", 3, 3); P("lightning", "boltRes", "Grounded", "+15% lightning resistance per rank.");
P("wind", "moveUp", "Zephyr Step", "+6% movement speed per rank."); P("wind", "dodgeUp", "Featherfall", "-15% dodge recovery per rank."); P("wind", "aerial", "Skyborne", "Unlocks double jump; +air control.", 2, 1); P("wind", "projSpeed", "Jet Stream", "+15% projectile speed per rank.", 3, 3);
P("shadow", "critDmg", "Cruelty", "+20% critical damage per rank."); P("shadow", "stealthUp", "Veil", "Enemies notice you 15% later per rank."); P("shadow", "shadowRes", "Nightborn", "+15% shadow resistance per rank."); P("shadow", "markDmg", "Predator", "+15% damage to marked foes per rank.", 3, 3);
P("light", "lightHeal", "Grace", "+12% healing per rank."); P("light", "protect", "Aegis", "+5% damage reduction per rank.", 3, 2); P("light", "purge", "Purifier", "+15% damage to corrupted per rank.", 3, 3); P("light", "lightRes", "Halo", "+15% light resistance per rank.");
const SPECS: [Element, string, string, string, string][] = [
  ["fire", "Pyromancer", "+20% fire damage, -10% defence.", "Ashwarden", "+40% fire zone duration."],
  ["water", "Tidecaller", "+20% water damage.", "Wellkeeper", "Heals also restore stamina; +25% healing."],
  ["earth", "Juggernaut", "+20% max HP.", "Geomancer", "+40% wall duration and +15% earth damage."],
  ["ice", "Cryomancer", "Frozen foes take +30% damage.", "Frostwarden", "Chill slows 25% more."],
  ["lightning", "Stormrider", "Dash abilities reset on kill.", "Thunderlord", "+20% lightning damage."],
  ["wind", "Skydancer", "+1 midair jump.", "Galecaller", "Vortexes are 25% larger."],
  ["shadow", "Nightblade", "Attacks from stealth deal triple damage.", "Voidweaver", "+20% shadow damage."],
  ["light", "Paladin", "+15 defence and +10% damage.", "Seraph", "+20% light damage."],
];
for (const [el, a, ad, c, cdsc] of SPECS) {
  P(el, "spec_" + a, "◆ " + a, ad, 1, 5, el); P(el, "spec_" + c, "◆ " + c, cdsc, 1, 5, el);
}

export const SKILL_COST: Record<number, number> = { 1: 1, 2: 2, 3: 3, 4: 5 };
export const TIER_REQ: Record<number, number> = { 1: 1, 2: 3, 3: 5, 4: 9 };
export const abilitiesOf = (el: Element) => Object.values(ABILITIES).filter((a) => !a.fusion && a.el === el).sort((a, b) => a.tier - b.tier);
