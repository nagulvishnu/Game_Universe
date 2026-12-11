// ---------- TYPES ----------
export type TypeId =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice' | 'fighting'
  | 'poison' | 'ground' | 'flying' | 'psychic' | 'rock' | 'steel' | 'dragon';

export const TYPES: TypeId[] = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting',
  'poison', 'ground', 'flying', 'psychic', 'rock', 'steel', 'dragon',
];

export const TYPE_COLOR: Record<TypeId, string> = {
  normal: '#b8b0a0', fire: '#ff7a2f', water: '#3d9bff', electric: '#ffd62e', grass: '#5fcf4e',
  ice: '#8fe3ff', fighting: '#d9442f', poison: '#b05ad6', ground: '#d4a64f', flying: '#9fb4ff',
  psychic: '#ff6fb5', rock: '#a89868', steel: '#9fb0c2', dragon: '#6a5cff',
};

export const TYPE_ICON: Record<TypeId, string> = {
  normal: '⚪', fire: '🔥', water: '💧', electric: '⚡', grass: '🍃', ice: '❄️', fighting: '🥊',
  poison: '☠️', ground: '⛰️', flying: '🕊️', psychic: '🔮', rock: '🪨', steel: '⚙️', dragon: '🐉',
};

const SE: Record<TypeId, TypeId[]> = {
  normal: [],
  fire: ['grass', 'ice', 'steel'],
  water: ['fire', 'ground', 'rock'],
  electric: ['water', 'flying'],
  grass: ['water', 'ground', 'rock'],
  ice: ['grass', 'ground', 'flying', 'dragon'],
  fighting: ['normal', 'ice', 'rock', 'steel'],
  poison: ['grass'],
  ground: ['fire', 'electric', 'poison', 'rock', 'steel'],
  flying: ['grass', 'fighting'],
  psychic: ['fighting', 'poison'],
  rock: ['fire', 'ice', 'flying'],
  steel: ['ice', 'rock'],
  dragon: ['dragon'],
};
const NVE: Record<TypeId, TypeId[]> = {
  normal: ['rock', 'steel'],
  fire: ['fire', 'water', 'rock', 'dragon'],
  water: ['water', 'grass', 'dragon'],
  electric: ['electric', 'grass', 'dragon'],
  grass: ['fire', 'grass', 'poison', 'flying', 'dragon', 'steel'],
  ice: ['fire', 'water', 'ice', 'steel'],
  fighting: ['poison', 'flying', 'psychic'],
  poison: ['poison', 'ground', 'rock'],
  ground: ['grass'],
  flying: ['electric', 'rock', 'steel'],
  psychic: ['psychic', 'steel'],
  rock: ['fighting', 'ground', 'steel'],
  steel: ['fire', 'water', 'electric', 'steel'],
  dragon: ['steel'],
};
const IMM: Partial<Record<TypeId, TypeId[]>> = { electric: ['ground'], ground: ['flying'] };

export function typeMult(atk: TypeId, defTypes: TypeId[]): number {
  let m = 1;
  for (const d of defTypes) {
    if (IMM[atk]?.includes(d)) return 0;
    if (SE[atk].includes(d)) m *= 2;
    else if (NVE[atk].includes(d)) m *= 0.5;
  }
  return m;
}
export function weaknessesOf(types: TypeId[]): TypeId[] {
  return TYPES.filter((t) => typeMult(t, types) > 1);
}

// ---------- MOVES & SKILLS ----------
export interface Move {
  id: string; name: string; type: TypeId; power: number; acc: number; prio?: number; burst?: boolean;
}
const PHYSICAL: TypeId[] = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'steel'];
export const isPhysical = (t: TypeId) => PHYSICAL.includes(t);

const MOVE_NAMES: Record<TypeId, [string, string, string, string]> = {
  normal: ['Quick Strike', 'Body Slam', 'Hyper Beam', 'Aether Nova'],
  fire: ['Ember', 'Flame Burst', 'Inferno Blast', 'Pyroclasm'],
  water: ['Water Gun', 'Bubble Beam', 'Hydro Pump', 'Abyssal Surge'],
  electric: ['Spark', 'Thunderbolt', 'Thunder Crash', 'Tempest Lance'],
  grass: ['Vine Whip', 'Razor Leaf', 'Solar Beam', 'Verdant Wrath'],
  ice: ['Ice Shard', 'Frost Beam', 'Blizzard', 'Glacial Ruin'],
  fighting: ['Karate Chop', 'Cross Chop', 'Close Combat', 'Meteor Fist'],
  poison: ['Poison Sting', 'Sludge Bomb', 'Toxic Burst', 'Venom Eclipse'],
  ground: ['Mud Shot', 'Bulldoze', 'Earthquake', 'Tectonic Crush'],
  flying: ['Gust', 'Wing Attack', 'Sky Dive', 'Celestial Dive'],
  psychic: ['Confusion', 'Psybeam', 'Psychic Wave', 'Astral Collapse'],
  rock: ['Rock Throw', 'Rock Slide', 'Stone Edge', 'Diamond Spire'],
  steel: ['Metal Claw', 'Iron Head', 'Flash Cannon', 'Aegis Railgun'],
  dragon: ['Dragon Breath', 'Dragon Claw', 'Draco Meteor', 'Sovereign Wyrm'],
};

const BURST_NAMES: Record<TypeId, string> = {
  normal: 'Starlight Overdrive',
  fire: 'Solar Supernova',
  water: 'Leviathan Maelstrom',
  electric: 'Heavenly Volt Spear',
  grass: 'Worldtree Bloom',
  ice: 'Absolute Zero',
  fighting: 'Sovereign Breaker',
  poison: 'Miasma Cataclysm',
  ground: 'Continent Shatter',
  flying: 'Stratos Hurricane',
  psychic: 'Cosmic Singularity',
  rock: 'Meteor Bastion',
  steel: 'Chrono Cannon',
  dragon: 'Astral Dragonstar',
};

const TIER = [
  { power: 45, acc: 100 },
  { power: 70, acc: 95 },
  { power: 95, acc: 92 },
  { power: 112, acc: 95 },
];
export function getMove(type: TypeId, tier: 0 | 1 | 2 | 3): Move {
  const t = TIER[tier];
  return {
    id: `${type}${tier}`,
    name: MOVE_NAMES[type][tier],
    type,
    power: type === 'normal' && tier === 0 ? 42 : t.power,
    acc: t.acc,
    prio: (type === 'normal' || type === 'ice') && tier === 0 ? 1 : 0,
  };
}
export function burstMoveOf(m: Mon): Move {
  const t = SPECIES[m.sp].types[0];
  return {
    id: `burst_${t}`,
    name: BURST_NAMES[t],
    type: t,
    power: 120,
    acc: 100,
    prio: 1,
    burst: true,
  };
}
export const TACKLE: Move = { id: 'tackle', name: 'Tackle', type: 'normal', power: 40, acc: 100 };

// ---------- SPECIES ----------
export type Shape = 'blob' | 'biped' | 'quad' | 'serpent' | 'bird';
type Role = 'attacker' | 'special' | 'tank' | 'speedy' | 'balanced' | 'bulky';

export interface Species {
  id: string; name: string; types: TypeId[]; bst: number; role: Role;
  c1: string; c2: string; shape: Shape; cr: number; stage: number;
  evo?: { lvl: number; to: string }; from?: string;
  lore?: string;
}

const ROLE_W: Record<Role, number[]> = {
  attacker: [1, 1.5, 0.9, 0.6, 0.8, 1.2],
  special: [0.9, 0.6, 0.8, 1.5, 1.0, 1.2],
  tank: [1.3, 0.9, 1.5, 0.6, 1.2, 0.5],
  speedy: [0.8, 1, 0.7, 1, 0.8, 1.7],
  balanced: [1, 1, 1, 1, 1, 1],
  bulky: [1.3, 1.4, 1.1, 0.6, 0.9, 0.7],
};

export const SPECIES: Record<string, Species> = {};
function S(
  id: string, name: string, types: TypeId[], bst: number, role: Role, c1: string, c2: string,
  shape: Shape, cr: number, stage: number, evo?: [number, string], lore?: string,
) {
  SPECIES[id] = { id, name, types, bst, role, c1, c2, shape, cr, stage, evo: evo ? { lvl: evo[0], to: evo[1] } : undefined, lore };
}
// starters
S('embertail', 'Embertail', ['fire'], 310, 'special', '#f4813a', '#ffd27a', 'quad', 45, 1, [16, 'blazefang'], 'Its tail flame brightens whenever its trainer faces danger.');
S('blazefang', 'Blazefang', ['fire'], 410, 'special', '#e2552b', '#ffc062', 'quad', 45, 2, [36, 'infernox'], 'Sprints across volcanic ridges leaving trails of golden cinders.');
S('infernox', 'Infernox', ['fire', 'fighting'], 535, 'attacker', '#c93a22', '#ffb347', 'biped', 45, 3, undefined, 'Crowned in solar fire, its fists can shatter mountain gates.');
S('aquip', 'Aquip', ['water'], 310, 'special', '#4aa8f0', '#bfe8ff', 'blob', 45, 1, [16, 'torrentide'], 'Senses distant ocean tides through the fin atop its crest.');
S('torrentide', 'Torrentide', ['water'], 405, 'balanced', '#2f86e0', '#a8dcff', 'biped', 45, 2, [36, 'leviathor'], 'Commands whirlpools to shield coastal villages from storms.');
S('leviathor', 'Leviathor', ['water', 'dragon'], 535, 'special', '#2a62d1', '#9ad7ff', 'serpent', 45, 3, undefined, 'An ancient sea sovereign spoken of in Tidehaven legends.');
S('sproutle', 'Sproutle', ['grass'], 310, 'balanced', '#6ccf5a', '#e8ff9a', 'biped', 45, 1, [16, 'thornvine'], 'Drinks morning dew and shares sweet nectar with travellers.');
S('thornvine', 'Thornvine', ['grass'], 405, 'bulky', '#4cb84a', '#d6f58a', 'quad', 45, 2, [36, 'floradon'], 'Armored vines weave a living shield around its companions.');
S('floradon', 'Floradon', ['grass', 'poison'], 535, 'bulky', '#2f9a47', '#c28ae0', 'quad', 45, 3, undefined, 'Where Floradon steps, barren stone blooms into emerald groves.');
// wild
S('pidgel', 'Pidgel', ['normal', 'flying'], 270, 'speedy', '#c9a27a', '#fff0d6', 'bird', 255, 1, [18, 'galewing'], 'Carries letters between Greenfield and Pearl Port.');
S('galewing', 'Galewing', ['normal', 'flying'], 430, 'speedy', '#b98a5e', '#fff0d6', 'bird', 120, 2, undefined, 'Dives faster than a gale to outmaneuver thunderclouds.');
S('rattik', 'Rattik', ['normal'], 250, 'attacker', '#a98ccf', '#f0e0ff', 'quad', 255, 1, [18, 'rattigan'], 'Quick-footed scout that hoards shiny pebbles.');
S('rattigan', 'Rattigan', ['normal'], 400, 'attacker', '#8e6cbf', '#f0e0ff', 'quad', 127, 2, undefined, 'Its incisors can gnaw clean through iron chains.');
S('voltik', 'Voltik', ['electric'], 290, 'speedy', '#ffd93b', '#fff6a8', 'blob', 190, 1, [24, 'thundrix'], 'crackles with static whenever storms gather.');
S('thundrix', 'Thundrix', ['electric'], 440, 'special', '#f5c000', '#fff6a8', 'quad', 90, 2, undefined, 'Calls lightning from clear skies to power Dynamo.');
S('pebblit', 'Pebblit', ['rock', 'ground'], 290, 'tank', '#9a8f84', '#d6c8b8', 'blob', 190, 1, [28, 'boulderon'], 'Rolls down Rockridge slopes disguised as a boulder.');
S('boulderon', 'Boulderon', ['rock', 'ground'], 460, 'tank', '#7d7268', '#cdbfae', 'biped', 90, 2, undefined, 'Granite plates shrug off even cannon impacts.');
S('frostkit', 'Frostkit', ['ice'], 290, 'speedy', '#8fd8ff', '#ffffff', 'quad', 150, 1, [28, 'glacivor'], 'Playfully skates over frozen mountain lakes.');
S('glacivor', 'Glacivor', ['ice'], 460, 'special', '#62bff0', '#ffffff', 'quad', 75, 2, undefined, 'Exhales diamond-dust blizzards across Frostpeak.');
S('venomite', 'Venomite', ['poison'], 280, 'speedy', '#9b59c9', '#e6b3ff', 'serpent', 190, 1, [26, 'toxiserp'], 'Hides beneath glowing mushrooms in Venomwood.');
S('toxiserp', 'Toxiserp', ['poison'], 450, 'attacker', '#7d3aa8', '#e6b3ff', 'serpent', 90, 2, undefined, 'Distills potent alchemical venom in its twin fangs.');
S('boltcog', 'Boltcog', ['steel'], 290, 'tank', '#9aa7b5', '#e0e7ee', 'blob', 150, 1, [30, 'gearon'], 'Born inside ancient clockwork ruins.');
S('gearon', 'Gearon', ['steel'], 470, 'tank', '#7f8fa0', '#dfe6ee', 'biped', 75, 2, undefined, 'Precision alloy armor forged in Cinder Keep.');
S('magnebolt', 'Magnebolt', ['electric', 'steel'], 330, 'special', '#8fb0d9', '#ffd93b', 'blob', 120, 1, [34, 'magnoton'], 'Floats on magnetic currents above power lines.');
S('magnoton', 'Magnoton', ['electric', 'steel'], 480, 'special', '#6f95c8', '#ffd93b', 'blob', 60, 2, undefined, 'Generates railgun-grade electromagnetic pulses.');
S('brawlo', 'Brawlo', ['fighting'], 290, 'attacker', '#d4553a', '#f2d2a0', 'biped', 150, 1, [30, 'brawlord'], 'Trains daily by shattering waterfall boulders.');
S('brawlord', 'Brawlord', ['fighting'], 480, 'attacker', '#b93a24', '#f2d2a0', 'biped', 70, 2, undefined, 'Grandmaster of the Hundred-Strike dojo art.');
S('magmole', 'Magmole', ['fire', 'ground'], 300, 'bulky', '#b5532c', '#ff9a3c', 'quad', 120, 1, [32, 'magmaw'], 'Tunnels through magma veins beneath Emberforge.');
S('magmaw', 'Magmaw', ['fire', 'ground'], 490, 'bulky', '#9a3d1c', '#ff9a3c', 'quad', 60, 2, undefined, 'Its molten背 shell glows like a miniature sun.');
S('mindle', 'Mindle', ['psychic'], 300, 'special', '#d98ad9', '#fbe0fb', 'biped', 120, 1, [30, 'psyclone'], 'Communicates via gentle telepathic chimes.');
S('psyclone', 'Psyclone', ['psychic'], 480, 'special', '#b562c9', '#fbe0fb', 'biped', 60, 2, undefined, 'Bends starlight and gravity with its forehead gem.');
S('dratling', 'Dratling', ['dragon'], 300, 'balanced', '#5f7cf2', '#cdd6ff', 'serpent', 45, 1, [28, 'draconis'], 'Rare wyrm hatchling nesting high on Dragonspire.');
S('draconis', 'Draconis', ['dragon'], 470, 'balanced', '#4560e0', '#cdd6ff', 'serpent', 45, 2, [48, 'drakonor'], 'Rides auroras above the highest mountain clouds.');
S('drakonor', 'Drakonor', ['dragon', 'flying'], 600, 'attacker', '#3a3fc8', '#ffe28a', 'bird', 30, 3, undefined, 'Herald of the Star Crown, matched only by Champions.');
S('wavelet', 'Wavelet', ['water', 'flying'], 300, 'speedy', '#5cc8e8', '#ffffff', 'bird', 150, 1, [28, 'tidewing'], 'Skims ocean crests alongside merchant ships.');
S('tidewing', 'Tidewing', ['water', 'flying'], 460, 'special', '#2fa8d8', '#ffffff', 'bird', 75, 2, undefined, 'Summons cleansing squalls with a single wingbeat.');
S('snowseal', 'Snowseal', ['ice', 'water'], 300, 'bulky', '#e8f6ff', '#6ec6ff', 'quad', 120, 1, [32, 'glaciseal'], 'Claps its flippers when auroras shimmer overhead.');
S('glaciseal', 'Glaciseal', ['ice', 'water'], 470, 'bulky', '#cfeaff', '#4fb0f5', 'quad', 60, 2, undefined, 'Crushes icebergs to clear safe harbor lanes.');
S('cactusk', 'Cactusk', ['grass', 'ground'], 300, 'attacker', '#4fa05a', '#f0d36b', 'biped', 150, 1, [30, 'cactyrant'], 'Stores gallons of rainwater inside its thorny crest.');
S('cactyrant', 'Cactyrant', ['grass', 'ground'], 460, 'attacker', '#3a8a4a', '#f0d36b', 'biped', 75, 2, undefined, 'Undisputed guardian of sun-baked canyons.');
S('sludgeon', 'Sludgeon', ['poison', 'ground'], 300, 'bulky', '#7a5a8a', '#b09060', 'blob', 150, 1, [32, 'sludgolem'], 'Absorbs swamp minerals to harden its core.');
S('sludgolem', 'Sludgolem', ['poison', 'ground'], 470, 'bulky', '#654878', '#b09060', 'biped', 75, 2, undefined, 'Towering bog colossus loyal to patient tamers.');
S('ferrock', 'Ferrock', ['rock', 'steel'], 350, 'tank', '#7d8fa0', '#c8a070', 'quad', 90, 1, [36, 'ferrodon'], 'Feeds on iron ore seams deep underground.');
S('ferrodon', 'Ferrodon', ['rock', 'steel'], 500, 'tank', '#66798c', '#d8b080', 'quad', 45, 2, undefined, 'Unbreakable fortress beast of ancient kings.');

for (const s of Object.values(SPECIES)) if (s.evo) SPECIES[s.evo.to].from = s.id;

export function rootOf(id: string): string {
  let s = SPECIES[id];
  while (s.from) s = SPECIES[s.from];
  return s.id;
}
export function formAt(root: string, level: number): string {
  let s = SPECIES[root];
  while (s.evo && level >= s.evo.lvl) s = SPECIES[s.evo.to];
  return s.id;
}
export const stoneName = (root: string) => `${SPECIES[root].name}ite`;

// ---------- MONSTERS ----------
export interface Mon {
  uid: string; sp: string; level: number; xp: number; hp: number; item?: string;
}
export interface Stats { hp: number; atk: number; def: number; spa: number; spd: number; spe: number }

export const xpNeed = (l: number) => 2 * l * l + 20;

export function baseStats(sp: Species): Stats {
  const w = ROLE_W[sp.role];
  const k = sp.bst / 6;
  const b = w.map((x) => k * x);
  return { hp: b[0], atk: b[1], def: b[2], spa: b[3], spd: b[4], spe: b[5] };
}

export function calcStats(m: Mon): Stats {
  const b = baseStats(SPECIES[m.sp]);
  const L = m.level;
  const f = (v: number) => Math.floor((2 * v * L) / 100) + 5;
  const s: Stats = {
    hp: Math.floor((2 * b.hp * L) / 100) + L + 10, atk: f(b.atk), def: f(b.def), spa: f(b.spa), spd: f(b.spd), spe: f(b.spe),
  };
  const it = m.item ? ITEMS[m.item] : undefined;
  if (it?.kind === 'held' && it.stat && it.stat !== 'xp' && it.stat !== 'dmg') s[it.stat] = Math.floor(s[it.stat] * it.mult!);
  return s;
}
export const maxHp = (m: Mon) => calcStats(m).hp;

export function movesOf(m: Mon): Move[] {
  const sp = SPECIES[m.sp];
  const [t1, t2] = sp.types;
  const L = m.level;
  const list: Move[] = [TACKLE, getMove(t1, 0)];
  if (t2 && L >= 8) list.push(getMove(t2, 0));
  if (L >= 12) list.push(getMove(t1, 1));
  if (t2 && L >= 18) list.push(getMove(t2, 1));
  if (L >= 26) list.push(getMove(t1, 2));
  if (t2 && L >= 32) list.push(getMove(t2, 2));
  if (L >= 38) list.push(getMove(t1, 3));
  if (t2 && L >= 44) list.push(getMove(t2, 3));
  while (list.length > 4) {
    let mi = 0;
    for (let i = 1; i < list.length; i++) if (list[i].power < list[mi].power) mi = i;
    list.splice(mi, 1);
  }
  return list;
}

// ---------- ITEMS & BATTLE WEAPON RELICS ----------
export interface ItemDef {
  id: string; name: string; desc: string; price: number; icon: string;
  kind: 'heal' | 'revive' | 'orb' | 'held' | 'candy';
  amount?: number; mult?: number; stat?: keyof Stats | 'xp' | 'dmg';
  boostTypes?: TypeId[]; typeMultBonus?: number;
}
export const ITEMS: Record<string, ItemDef> = {};
function I(d: ItemDef) { ITEMS[d.id] = d; }
I({ id: 'potion', name: 'Potion', desc: 'Restores 40 HP.', price: 100, icon: '🧪', kind: 'heal', amount: 40 });
I({ id: 'super', name: 'Super Potion', desc: 'Restores 110 HP.', price: 260, icon: '💊', kind: 'heal', amount: 110 });
I({ id: 'hyper', name: 'Hyper Potion', desc: 'Restores 280 HP.', price: 520, icon: '🍶', kind: 'heal', amount: 280 });
I({ id: 'revive', name: 'Revive', desc: 'Revives a fainted monster at half HP.', price: 450, icon: '💖', kind: 'revive' });
I({ id: 'candy', name: 'Rare Candy', desc: 'Instantly raises a monster by one level.', price: 700, icon: '🍬', kind: 'candy' });
I({ id: 'orb', name: 'Capture Orb', desc: 'Standard orb for catching wild monsters.', price: 80, icon: '🔴', kind: 'orb', mult: 1 });
I({ id: 'great', name: 'Great Orb', desc: 'Catch rate x1.6.', price: 200, icon: '🔵', kind: 'orb', mult: 1.6 });
I({ id: 'ultra', name: 'Ultra Orb', desc: 'Catch rate x2.4.', price: 450, icon: '🟡', kind: 'orb', mult: 2.4 });
I({ id: 'powerband', name: 'Power Band', desc: 'Holder: Attack +25%.', price: 1000, icon: '💪', kind: 'held', stat: 'atk', mult: 1.25 });
I({ id: 'ironvest', name: 'Iron Vest', desc: 'Holder: Defense +25%.', price: 1000, icon: '🛡️', kind: 'held', stat: 'def', mult: 1.25 });
I({ id: 'mindlens', name: 'Mind Lens', desc: 'Holder: Sp. Atk +25%.', price: 1000, icon: '🔭', kind: 'held', stat: 'spa', mult: 1.25 });
I({ id: 'wardcloak', name: 'Ward Cloak', desc: 'Holder: Sp. Def +25%.', price: 1000, icon: '🧣', kind: 'held', stat: 'spd', mult: 1.25 });
I({ id: 'swiftboots', name: 'Swift Boots', desc: 'Holder: Speed +30%.', price: 1100, icon: '👟', kind: 'held', stat: 'spe', mult: 1.3 });
I({ id: 'vitalcharm', name: 'Vital Charm', desc: 'Holder: Max HP +20%.', price: 1100, icon: '❤️‍🔥', kind: 'held', stat: 'hp', mult: 1.2 });
I({ id: 'luckyegg', name: 'Lucky Egg', desc: 'Holder earns +50% EXP.', price: 1400, icon: '🥚', kind: 'held', stat: 'xp', mult: 1.5 });
I({ id: 'lifecrystal', name: 'Life Crystal', desc: 'Holder: all moves +15% damage.', price: 1600, icon: '💎', kind: 'held', stat: 'dmg', mult: 1.15 });
// Elemental Battle Weapon Relics (visibly orbit holder!)
I({ id: 'solarfist', name: 'Solar Blade', desc: 'Weapon Relic: ATK +15% & Fire/Fighting/Normal moves +25%.', price: 1450, icon: '🗡️', kind: 'held', stat: 'atk', mult: 1.15, boostTypes: ['fire', 'fighting', 'normal'], typeMultBonus: 1.25 });
I({ id: 'tidetrident', name: 'Tide Trident', desc: 'Weapon Relic: SPA +15% & Water/Ice/Psychic moves +25%.', price: 1450, icon: '🔱', kind: 'held', stat: 'spa', mult: 1.15, boostTypes: ['water', 'ice', 'psychic'], typeMultBonus: 1.25 });
I({ id: 'stormlance', name: 'Storm Lance', desc: 'Weapon Relic: SPE +18% & Electric/Flying/Dragon moves +25%.', price: 1500, icon: '⚡', kind: 'held', stat: 'spe', mult: 1.18, boostTypes: ['electric', 'flying', 'dragon'], typeMultBonus: 1.25 });
I({ id: 'gaiahammer', name: 'Gaia Hammer', desc: 'Weapon Relic: DEF +18% & Grass/Ground/Rock/Steel/Poison +25%.', price: 1500, icon: '🔨', kind: 'held', stat: 'def', mult: 1.18, boostTypes: ['grass', 'ground', 'rock', 'steel', 'poison'], typeMultBonus: 1.25 });

export const SHOP_CONSUMABLES = ['orb', 'great', 'ultra', 'potion', 'super', 'hyper', 'revive', 'candy'];
export const SHOP_HELD = ['solarfist', 'tidetrident', 'stormlance', 'gaiahammer', 'powerband', 'ironvest', 'mindlens', 'wardcloak', 'swiftboots', 'vitalcharm', 'luckyegg', 'lifecrystal'];
export const STONE_PRICE = 2500;

// ---------- REGIONS & STORY CHRONICLE ----------
export interface Palette {
  ground: string; ground2: string; tall: string; tall2: string; tree: string; tree2: string; water: string; water2: string;
  path: string; skyTop: string; skyBot: string; accent: string; trunk: string;
}
export interface RegionDef {
  name: string; town: string; pal: Palette; gymType: TypeId; leader: string; title: string; badge: string;
  pool: string[]; rare: string[]; trainerCls: string[]; gym: string[]; line: string;
  chapter: string; story: string; sageName: string; sageLine: string; sageGift: string; scoutLine: string;
}

export const REGIONS: RegionDef[] = [
  {
    name: 'Greenfield', town: 'Leafton', gymType: 'normal', leader: 'Wren', title: 'Gym Leader', badge: 'Plain Badge',
    pal: { ground: '#7ccf62', ground2: '#6dbf55', tall: '#3f9e45', tall2: '#2f8438', tree: '#2f7d3b', tree2: '#3f9a4a', water: '#4aa8f0', water2: '#8ad0ff', path: '#e8d49a', skyTop: '#6ec6ff', skyBot: '#d8f3ff', accent: '#ffd23f', trunk: '#6b4a2b' },
    pool: ['pidgel', 'rattik', 'rattik', 'pidgel', 'voltik'], rare: ['pebblit'], trainerCls: ['Youngster', 'Lass', 'Rookie'],
    gym: ['rattik', 'pidgel', 'galewing'], line: 'Normal is no weakness... prove your bond can weather the wind!',
    chapter: 'Ch. I — Whispers of the Star Crown',
    story: 'Eight Star Shards resonate inside the Gym Badges of Aetheria. Earn Wren’s Plain Badge in Leafton to begin the pilgrimage.',
    sageName: 'Elder Rowan',
    sageLine: 'Long ago, the Star Crown united human and monster hearts. Take these Great Orbs — bond with allies before challenging Wren!',
    sageGift: 'great',
    scoutLine: 'Scout Tip: Rare Pebblit hide in Greenfield grass! Leader Wren’s Galewing hits fast — bring Voltik for ×2 Electric strikes!',
  },
  {
    name: 'Rockridge', town: 'Cobble Town', gymType: 'rock', leader: 'Granite', title: 'Gym Leader', badge: 'Boulder Badge',
    pal: { ground: '#c9b48a', ground2: '#bba67c', tall: '#8a9a4a', tall2: '#6f8038', tree: '#6a6a58', tree2: '#85857a', water: '#4a9ad8', water2: '#8ac4f0', path: '#e8dcc0', skyTop: '#9cc4e8', skyBot: '#f2e6cc', accent: '#a89868', trunk: '#5a4a3a' },
    pool: ['pebblit', 'pebblit', 'brawlo', 'boltcog', 'rattik'], rare: ['ferrock', 'sproutle'], trainerCls: ['Hiker', 'Miner', 'Climber'],
    gym: ['pebblit', 'boulderon', 'ferrock'], line: 'Mountains bow only to torrents, roots, and iron resolve!',
    chapter: 'Ch. II — Echoes Under Stone',
    story: 'Tremors shake the ancient quarry of Cobble Town. Defeat Warden Granite to stabilize the Earth Shard.',
    sageName: 'Mason Orin',
    sageLine: 'Granite’s Ferrock wears living steel! Wield this Gaia Hammer relic — equip it in your Bag to empower your vanguard!',
    sageGift: 'gaiahammer',
    scoutLine: 'Scout Tip: Brawlo & wild Sproutle roam Rockridge! Water, Grass, and Fighting moves deal massive damage to Granite’s team.',
  },
  {
    name: 'Tidehaven', town: 'Pearl Port', gymType: 'water', leader: 'Marina', title: 'Gym Leader', badge: 'Wave Badge',
    pal: { ground: '#f0dca0', ground2: '#e6cf8c', tall: '#58b88a', tall2: '#3f9e72', tree: '#2f9a6a', tree2: '#4cbf84', water: '#2f9bea', water2: '#7cd0ff', path: '#fff0c4', skyTop: '#58c0f0', skyBot: '#e6fbff', accent: '#3d9bff', trunk: '#8a6a3a' },
    pool: ['wavelet', 'wavelet', 'snowseal', 'sludgeon', 'pidgel'], rare: ['aquip', 'frostkit'], trainerCls: ['Swimmer', 'Sailor', 'Fisher'],
    gym: ['wavelet', 'snowseal', 'tidewing'], line: 'The Abyssal Tide answers my song — show me your spark!',
    chapter: 'Ch. III — Song of the Pearl Harbor',
    story: 'High tides flood the lighthouse reefs of Pearl Port. Earn Marina’s Wave Badge to calm the sea lanes.',
    sageName: 'Captain Lyra',
    sageLine: 'Beyond Pearl Port, storms brew over Dynamo. Take this Tide Trident — forged from sea-glass by ancient mariners!',
    sageGift: 'tidetrident',
    scoutLine: 'Scout Tip: Marina’s Tidewing is Water/Flying — a single Electric move deals ×4 quadruple damage!',
  },
  {
    name: 'Voltcity', town: 'Dynamo', gymType: 'electric', leader: 'Volta', title: 'Gym Leader', badge: 'Spark Badge',
    pal: { ground: '#a6b0bc', ground2: '#98a2ae', tall: '#7aa64a', tall2: '#5d8a38', tree: '#58708a', tree2: '#7a94ad', water: '#3a7acc', water2: '#7ab0f0', path: '#d6dde6', skyTop: '#7a9ccc', skyBot: '#e0e8f4', accent: '#ffd62e', trunk: '#3a4a5a' },
    pool: ['voltik', 'voltik', 'magnebolt', 'boltcog', 'mindle', 'rattigan'], rare: ['thundrix'], trainerCls: ['Engineer', 'Biker', 'Techie'],
    gym: ['thundrix', 'magnebolt', 'magnoton'], line: 'Ten million volts surge through Dynamo! Ground us if you dare!',
    chapter: 'Ch. IV — The Overcharged Spire',
    story: 'Dynamo’s reactor hums in resonance with the Thunder Shard. Best Chief Engineer Volta to claim the Spark Badge.',
    sageName: 'Archivist Tesla',
    sageLine: 'Synergy Energy builds in every clash — unleash ⚡ BURST [Q] at 100% for an unstoppable Sovereign strike! Take this Rare Candy!',
    sageGift: 'candy',
    scoutLine: 'Scout Tip: Volta’s Magnoton is Electric/Steel — Ground moves ignore its electricity AND strike for ×4 damage!',
  },
  {
    name: 'Venomwood', town: 'Mossgrave', gymType: 'poison', leader: 'Morgan', title: 'Gym Leader', badge: 'Toxin Badge',
    pal: { ground: '#6a8a5a', ground2: '#5c7a4e', tall: '#4a6a3a', tall2: '#3a5a2e', tree: '#3a4a3a', tree2: '#566a4a', water: '#6a4a9a', water2: '#9a7acb', path: '#b8a888', skyTop: '#7a6a9a', skyBot: '#c8bcd8', accent: '#b05ad6', trunk: '#3a2a2a' },
    pool: ['venomite', 'venomite', 'sludgeon', 'cactusk', 'mindle'], rare: ['toxiserp', 'sproutle'], trainerCls: ['Witch', 'Herbalist', 'Ranger'],
    gym: ['venomite', 'sludgeon', 'toxiserp'], line: 'Every thorn in Venomwood answers my brew. Tread carefully!',
    chapter: 'Ch. V — Twilight Canopy',
    story: 'Luminous spores shroud Mossgrave Shrine. Prove your wisdom against Alchemist Morgan for the Toxin Badge.',
    sageName: 'Seeress Vespera',
    sageLine: 'Mindle’s Psychic clarity pierces Venomwood’s mist. Accept this Mind Lens to sharpen your team’s mystic power!',
    sageGift: 'mindlens',
    scoutLine: 'Scout Tip: Catch a Mindle right here in Venomwood — Psychic and Ground attacks tear through Morgan’s Poison lineup!',
  },
  {
    name: 'Frostpeak', town: 'Icicle Hold', gymType: 'ice', leader: 'Glacia', title: 'Gym Leader', badge: 'Glacier Badge',
    pal: { ground: '#eaf6ff', ground2: '#d8ecfa', tall: '#9ac8e0', tall2: '#78aac8', tree: '#4a8a8a', tree2: '#e8f8ff', water: '#5ab0e8', water2: '#b6e4ff', path: '#c8d8e6', skyTop: '#9ad0f0', skyBot: '#f4fbff', accent: '#8fe3ff', trunk: '#5a4a3a' },
    pool: ['frostkit', 'frostkit', 'snowseal', 'pebblit', 'ferrock', 'wavelet'], rare: ['glacivor'], trainerCls: ['Skier', 'Boarder', 'Yeti Fan'],
    gym: ['frostkit', 'snowseal', 'glacivor', 'glaciseal'], line: 'Only a blazing heart survives the whiteout of Icicle Hold!',
    chapter: 'Ch. VI — Crown of Borealis',
    story: 'Aurora curtains dance above Icicle Hold where Glacia guards the Frost Shard.',
    sageName: 'Chronicler Boreas',
    sageLine: 'Even eternal rime yields to sunfire. Take this Solar Blade relic — let its warmth guide you up the peak!',
    sageGift: 'solarfist',
    scoutLine: 'Scout Tip: Fire, Fighting, Rock, and Steel all hit Ice super-effectively, but watch out for Glaciseal’s Water moves!',
  },
  {
    name: 'Emberforge', town: 'Cinder Keep', gymType: 'fire', leader: 'Cinder', title: 'Gym Leader', badge: 'Magma Badge',
    pal: { ground: '#6a4a46', ground2: '#5c403c', tall: '#a8603a', tall2: '#884a2c', tree: '#3a2a2a', tree2: '#5a3a30', water: '#ff6a2a', water2: '#ffb347', path: '#9a7a66', skyTop: '#c8503a', skyBot: '#ffc27a', accent: '#ff7a2f', trunk: '#2a1a1a' },
    pool: ['magmole', 'magmole', 'brawlo', 'gearon', 'sludgeon', 'boulderon'], rare: ['magmaw', 'embertail'], trainerCls: ['Smith', 'Firebug', 'Blackbelt'],
    gym: ['magmole', 'embertail', 'magmaw', 'blazefang'], line: 'Steel and courage are tempered in Cinder Keep’s caldera!',
    chapter: 'Ch. VII — Anvil of the Caldera',
    story: 'Forge-Lord Cinder tests challengers beside rivers of magma before Dragonspire’s ascent.',
    sageName: 'Master Forger Vulcan',
    sageLine: 'Only one gate remains before Skyreach! Take this Storm Lance — dragons and sky-lords respect swiftness above all!',
    sageGift: 'stormlance',
    scoutLine: 'Scout Tip: Cinder’s Magmaw is Fire/Ground — Water attacks douse it for ×4 super-effective damage!',
  },
  {
    name: 'Dragonspire', town: 'Skyreach', gymType: 'dragon', leader: 'Drax', title: 'Dragon Master', badge: 'Dragon Badge',
    pal: { ground: '#8a7ac8', ground2: '#7a6ab8', tall: '#5a4a9a', tall2: '#46387e', tree: '#3a3470', tree2: '#5a52a0', water: '#6a8aff', water2: '#aac0ff', path: '#d6cff0', skyTop: '#5a4aa8', skyBot: '#e6d6ff', accent: '#6a5cff', trunk: '#2a2050' },
    pool: ['dratling', 'dratling', 'psyclone', 'galewing', 'brawlord', 'glacivor', 'thundrix'], rare: ['draconis', 'drakonor'], trainerCls: ['Tamer', 'Mystic', 'Cooltrainer'],
    gym: ['draconis', 'psyclone', 'drakonor', 'leviathor'], line: 'Eight Star Shards converge! Show me a heart worthy of Champion Aurora!',
    chapter: 'Ch. VIII — Sanctuary of Wyrms',
    story: 'High among floating temples, Dragon Master Drax guards the eighth and final Shard.',
    sageName: 'Oracle Celestia',
    sageLine: 'Your monsters shine like constellations! Accept this Life Crystal — when Drax falls, Victory Plaza awaits!',
    sageGift: 'lifecrystal',
    scoutLine: 'Scout Tip: Ice shards strike Drakonor for ×4 damage! Stock up on Hyper Potions & Mega Stones at the Mart!',
  },
  {
    name: 'Champion Hall', town: 'Victory Plaza', gymType: 'dragon', leader: 'Aurora', title: 'Champion', badge: 'Champion Crown',
    pal: { ground: '#e8dcc0', ground2: '#ddd0b0', tall: '#c8b070', tall2: '#a8924c', tree: '#8a7a3a', tree2: '#b8a45a', water: '#6ab0ff', water2: '#b8e0ff', path: '#fff4d0', skyTop: '#ffb347', skyBot: '#fff2c8', accent: '#ffd23f', trunk: '#6a5a2a' },
    pool: [], rare: [], trainerCls: [], gym: [], line: '',
    chapter: 'Finale — The Star Crown Tournament',
    story: 'All 8 Badges shine as one! Enter Champion Arena to face Rival Kai, Elite Sable, and Grand Champion Aurora!',
    sageName: 'Professor Willow',
    sageLine: 'Look how far you and your partner have come! Take this Rare Candy — step into Champion Arena and claim your legend!',
    sageGift: 'candy',
    scoutLine: 'Rival Kai: "Hey! I made the Quarterfinals too! Heal up at the Center and meet me inside Champion Arena!"',
  },
];

export const TOURNAMENT = [
  { name: 'Rival Kai', cls: 'Rival', team: ['blazefang', 'galewing', 'thundrix'], lvl: 46, line: 'Quarterfinals! I chased your footsteps across all 8 realms — let’s go all out!' },
  { name: 'Elite Sable', cls: 'Elite Four', team: ['psyclone', 'gearon', 'glaciseal', 'toxiserp'], lvl: 49, line: 'Semifinals! Only a master of type synergy can breach my formation!' },
  { name: 'Champion Aurora', cls: 'Champion', team: ['drakonor', 'infernox', 'leviathor', 'floradon', 'magnoton', 'brawlord'], lvl: 53, line: 'The Grand Final! Let the Star Crown witness the bond between you and your monsters!' },
];

export const STARTERS = ['embertail', 'aquip', 'sproutle'];
