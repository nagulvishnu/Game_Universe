import type { PType } from './types';

export type ModelT = 'quad' | 'bird' | 'fish' | 'blob' | 'worm' | 'squid' | 'crab' | 'star' | 'ray' | 'serp' | 'play';
export interface ModelSpec { t: ModelT; c: string; c2?: string; c3?: string; s?: number; x?: string[] }
export type Temper = 'timid' | 'friendly' | 'neutral' | 'aggressive' | 'predator' | 'territorial';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'special' | 'legend';

export interface Species {
  id: string; name: string; dex: number; types: PType[]; base: [number, number, number, number]; ability: string;
  model: ModelSpec; size: number; desc: string;
  next?: { to: string; level: number }; line?: string; learn?: [number, string][]; mega?: boolean; baseOf?: string;
  hab?: 'land' | 'water' | 'air'; reg?: string[]; rar?: Rarity; tmp?: Temper; noct?: boolean; grp?: [number, number];
  mv?: string[]; cr?: number; bio?: string[]; diet?: 'herb' | 'carn' | 'omni'; prey?: string[];
}

export const ABILITIES: Record<string, { name: string; desc: string }> = {
  blaze: { name: 'Blaze', desc: 'Fire moves +40% when HP is below 1/3.' },
  speedboost: { name: 'Speed Boost', desc: 'Speed rises while fighting.' },
  overgrow: { name: 'Overgrow', desc: 'Grass moves +40% when HP is below 1/3.' },
  torrent: { name: 'Torrent', desc: 'Water moves +40% when HP is below 1/3.' },
  toughclaws: { name: 'Tough Claws', desc: 'Contact moves deal +30% damage.' },
  drought: { name: 'Drought', desc: 'Summons harsh sunlight. Fire moves +30%.' },
  lightningrod: { name: 'Lightning Rod', desc: 'Immune to Electric moves.' },
  battlebond: { name: 'Battle Bond', desc: 'Bonded with its trainer-less friends: all moves +25%, shuriken speed up.' },
  static: { name: 'Static', desc: 'Contact moves have a 30% chance to paralyze the attacker.' },
  intimidate: { name: 'Intimidate', desc: 'Nearby foes are less likely to notice and engage you.' },
  keeneye: { name: 'Keen Eye', desc: 'Notices you from 30% farther away.' },
  guts: { name: 'Guts', desc: 'Moves deal +50% damage while afflicted by a status.' },
  swiftswim: { name: 'Swift Swim', desc: 'Swims much faster, and faster still in rain.' },
  naturalcure: { name: 'Natural Cure', desc: 'Recovers from status conditions twice as fast.' },
  pressure: { name: 'Pressure', desc: 'Guardian aura: takes 20% less damage and cannot be statused.' },
  levitate: { name: 'Levitate', desc: 'Immune to Ground moves and lava terrain.' },
};

const P = (
  id: string, name: string, dex: number, types: PType[], base: [number, number, number, number], ability: string,
  size: number, model: ModelSpec, desc: string, extra: Partial<Species>,
): Species => ({ id, name, dex, types, base, ability, size, model, desc, ...extra });

const play = (c: string): ModelSpec => ({ t: 'play', c });

export const PLAYABLE: Species[] = [
  P('charmander', 'Charmander', 4, ['fire'], [39, 52, 43, 65], 'blaze', 0.9, play('#ff8a3a'), 'A cheerful lizard whose tail flame mirrors its mood.',
    { line: 'charmander', next: { to: 'charmeleon', level: 8 }, learn: [[1, 'scratch'], [1, 'ember'], [4, 'flamethrower'], [6, 'thunderpunch'], [10, 'aerialace'], [16, 'blastburn']] }),
  P('charmeleon', 'Charmeleon', 5, ['fire'], [58, 64, 58, 80], 'blaze', 1.3, play('#e8452c'), 'Fiercer and bolder, with a burning temper.',
    { line: 'charmander', next: { to: 'charizard', level: 16 } }),
  P('charizard', 'Charizard', 6, ['fire', 'flying'], [78, 84, 78, 100], 'blaze', 2.1, play('#ff8a3a'), 'Rules the skies. Its wings carry it past the clouds.', { line: 'charmander' }),
  P('charizard-mega-x', 'Mega Charizard X', 6, ['fire', 'dragon'], [78, 130, 111, 100], 'toughclaws', 2.2, play('#2a2d3a'), 'Black flame-scaled dragon burning with blue fire.', { mega: true, baseOf: 'charizard' }),
  P('charizard-mega-y', 'Mega Charizard Y', 6, ['fire', 'flying'], [78, 130, 85, 100], 'drought', 2.3, play('#ff8a3a'), 'Vast wings; the sun answers its call.', { mega: true, baseOf: 'charizard' }),
  P('torchic', 'Torchic', 255, ['fire'], [45, 60, 40, 45], 'blaze', 0.7, play('#ffb03a'), 'A fluffy chick that hops everywhere with a warm belly.',
    { line: 'torchic', next: { to: 'combusken', level: 8 }, learn: [[1, 'scratch'], [1, 'ember'], [4, 'firepunch'], [8, 'blazekick'], [11, 'closecombat'], [16, 'bravebird']] }),
  P('combusken', 'Combusken', 256, ['fire', 'fighting'], [60, 85, 60, 55], 'speedboost', 1.4, play('#ff8a3a'), 'Trains with kicks that leave scorch marks.', { line: 'torchic', next: { to: 'blaziken', level: 16 } }),
  P('blaziken', 'Blaziken', 257, ['fire', 'fighting'], [80, 120, 70, 80], 'speedboost', 1.9, play('#d83a2a'), 'A blazing martial artist with legendary leaps.', { line: 'torchic' }),
  P('blaziken-mega', 'Mega Blaziken', 257, ['fire', 'fighting'], [80, 160, 80, 100], 'speedboost', 2.0, play('#d83a2a'), 'Flames surge from its fists in a fiery storm.', { mega: true, baseOf: 'blaziken' }),
  P('treecko', 'Treecko', 252, ['grass'], [40, 45, 35, 70], 'overgrow', 0.8, play('#5fcf4a'), 'A nimble forest dweller that clings to any wall.',
    { line: 'treecko', next: { to: 'grovyle', level: 8 }, learn: [[1, 'pound'], [1, 'absorb'], [4, 'leafblade'], [7, 'dragonrage'], [11, 'leafstorm'], [16, 'frenzyplant']] }),
  P('grovyle', 'Grovyle', 253, ['grass'], [50, 65, 45, 95], 'overgrow', 1.3, play('#4cbf3a'), 'Leaps through canopies with blade-like leaves.', { line: 'treecko', next: { to: 'sceptile', level: 16 } }),
  P('sceptile', 'Sceptile', 254, ['grass'], [70, 85, 65, 120], 'overgrow', 1.9, play('#3fae3a'), 'The forest guardian. Nothing outruns it in the trees.', { line: 'treecko' }),
  P('sceptile-mega', 'Mega Sceptile', 254, ['grass', 'dragon'], [70, 110, 75, 145], 'lightningrod', 2.1, play('#2d8a4a'), 'Ancient dragon power flows through its leaf-tail.', { mega: true, baseOf: 'sceptile' }),
  P('froakie', 'Froakie', 656, ['water'], [41, 56, 40, 71], 'torrent', 0.7, play('#4a8cff'), 'A bubbly frog that is never still.',
    { line: 'froakie', next: { to: 'frogadier', level: 8 }, learn: [[1, 'pound'], [1, 'watergun'], [4, 'nightslash'], [7, 'doubleteam'], [11, 'icepunch'], [16, 'watershuriken']] }),
  P('frogadier', 'Frogadier', 657, ['water'], [54, 63, 52, 97], 'torrent', 1.3, play('#3a74e8'), 'Hops lightly over water, silent as a ninja.', { line: 'froakie', next: { to: 'greninja', level: 16 } }),
  P('greninja', 'Greninja', 658, ['water', 'dark'], [72, 95, 67, 122], 'torrent', 1.9, play('#2a56c8'), 'A shadowy ninja that walks on water.', { line: 'froakie' }),
  P('greninja-bond', 'Battle Bond Greninja', 658, ['water', 'dark'], [72, 145, 67, 132], 'battlebond', 2.0, play('#1a2a5a'), 'Bonded with its friends, it awakens in a blaze of mist.', { mega: true, baseOf: 'greninja' }),
];

export const LINES: Record<string, string[]> = {
  charmander: ['charmander', 'charmeleon', 'charizard'],
  torchic: ['torchic', 'combusken', 'blaziken'],
  treecko: ['treecko', 'grovyle', 'sceptile'],
  froakie: ['froakie', 'frogadier', 'greninja'],
};
export const FINAL_FORMS = ['charizard', 'blaziken', 'sceptile', 'greninja'];
export const MEGA_FORMS: Record<string, { x: string; y?: string; stone: string; yStone?: string }> = {
  charizard: { x: 'charizard-mega-x', y: 'charizard-mega-y', stone: 'charizarditeX', yStone: 'charizarditeY' },
  blaziken: { x: 'blaziken-mega', stone: 'blazikenite' },
  sceptile: { x: 'sceptile-mega', stone: 'sceptilite' },
  greninja: { x: 'greninja-bond', stone: 'bondPendant' },
};

type WOpts = Partial<Species>;
const W = (id: string, name: string, dex: number, types: PType[], base: [number, number, number, number], size: number, model: ModelSpec,
  hab: 'land' | 'water' | 'air', reg: string[], rar: Rarity, tmp: Temper, mv: string[], cr: number, o: WOpts = {}): Species => ({
  id, name, dex, types, base, ability: o.ability ?? 'keeneye', size, model, desc: o.desc ?? `A ${rar} Pokémon native to ${reg[0]}.`,
  hab, reg, rar, tmp, mv, cr, ...o,
});
const Q = (c: string, c2: string, x: string[] = [], s = 1): ModelSpec => ({ t: 'quad', c, c2, x, s });

export const WILD: Species[] = [
  // ---- Verdant
  W('pidgey', 'Pidgey', 16, ['normal', 'flying'], [40, 45, 40, 56], 0.8, { t: 'bird', c: '#b88a5a', c2: '#f0e0c0', c3: '#d84a3a' }, 'air', ['verdant', 'metropolis'], 'common', 'timid', ['gust'], 200, { grp: [2, 4], desc: 'Common in forests; nests in tall trees.' }),
  W('rattata', 'Rattata', 19, ['normal'], [30, 56, 35, 72], 0.7, Q('#8a5ab0', '#f0e0c0', ['tail', 'ears', 'fangs']), 'land', ['verdant', 'metropolis'], 'common', 'neutral', ['tackle', 'bite'], 255, { ability: 'guts', grp: [1, 3] }),
  W('caterpie', 'Caterpie', 10, ['bug'], [45, 30, 35, 45], 0.58, { t: 'worm', c: '#78cf4a', c2: '#e04a3a' }, 'land', ['verdant'], 'common', 'timid', ['tackle'], 255, { bio: ['forest'] }),
  W('oddish', 'Oddish', 43, ['grass', 'poison'], [45, 50, 55, 30], 0.68, { t: 'blob', c: '#4a6ad0', c2: '#4aa84a', x: ['leaves'] }, 'land', ['verdant'], 'common', 'timid', ['wpoison', 'wleaf'], 255, { ability: 'naturalcure', noct: true, grp: [2, 4] }),
  W('bellsprout', 'Bellsprout', 69, ['grass', 'poison'], [50, 75, 35, 40], 0.9, { t: 'blob', c: '#e0d060', c2: '#4aa84a', x: ['leaves', 'tall'] }, 'land', ['verdant'], 'common', 'territorial', ['wleaf', 'wpoison'], 255),
  W('sentret', 'Sentret', 161, ['normal'], [35, 46, 34, 20], 0.7, Q('#b8905a', '#f0e0c0', ['tail', 'ears', 'tallbody']), 'land', ['verdant'], 'common', 'friendly', ['tackle'], 255, { grp: [2, 3] }),
  W('zigzagoon', 'Zigzagoon', 263, ['normal'], [38, 30, 41, 60], 0.7, Q('#b8905a', '#f0e0c0', ['tail', 'ears', 'stripes']), 'land', ['verdant'], 'common', 'friendly', ['tackle'], 255),
  W('mareep', 'Mareep', 179, ['electric'], [55, 40, 40, 35], 1, Q('#f0f0f0', '#ffe33a', ['wool', 'ears']), 'land', ['verdant'], 'uncommon', 'friendly', ['wspark'], 235, { grp: [3, 5], diet: 'herb' }),
  W('eevee', 'Eevee', 133, ['normal'], [55, 55, 50, 55], 0.8, Q('#b8844a', '#f0e0c0', ['tail', 'longears', 'ruff']), 'land', ['verdant', 'metropolis'], 'rare', 'friendly', ['tackle', 'bite'], 45),
  W('pikachu', 'Pikachu', 25, ['electric'], [35, 55, 40, 90], 0.8, Q('#ffd92f', '#e03a2a', ['bolttail', 'longears', 'cheeks']), 'land', ['verdant', 'metropolis'], 'rare', 'friendly', ['wspark'], 100, { ability: 'static', grp: [1, 2] }),
  W('lotad', 'Lotad', 270, ['water', 'grass'], [40, 30, 30, 30], 0.68, { t: 'blob', c: '#4a9cd8', c2: '#4aa84a', x: ['lily'] }, 'water', ['verdant', 'azure'], 'common', 'timid', ['wwater'], 255, { grp: [2, 4] }),
  W('poliwag', 'Poliwag', 60, ['water'], [40, 50, 40, 90], 0.68, { t: 'blob', c: '#4a74d8', c2: '#f0f0f8', x: ['swirl', 'tailfin'] }, 'water', ['verdant'], 'common', 'timid', ['wwater'], 255, { ability: 'swiftswim', grp: [2, 4] }),
  W('bulbasaur', 'Bulbasaur', 1, ['grass', 'poison'], [45, 49, 49, 45], 0.9, Q('#5ab8a0', '#3a8a4a', ['bulb', 'ears']), 'land', ['verdant'], 'uncommon', 'neutral', ['wleaf', 'tackle'], 45, { bio: ['forest', 'grass'] }),
  W('spearow', 'Spearow', 21, ['normal', 'flying'], [40, 60, 30, 70], 0.7, { t: 'bird', c: '#b8744a', c2: '#e8c8a0', c3: '#d84a3a' }, 'air', ['verdant'], 'common', 'aggressive', ['gust', 'tackle'], 255, { grp: [2, 3] }),
  W('ursaring', 'Ursaring', 217, ['normal'], [90, 130, 75, 55], 1.9, Q('#8a5a3a', '#e8c890', ['bear', 'ears', 'ring']), 'land', ['verdant', 'skylands'], 'rare', 'territorial', ['wclaw', 'wslam'], 60, { diet: 'omni', bio: ['forest', 'mountain'] }),
  W('snorlax', 'Snorlax', 143, ['normal'], [160, 110, 65, 30], 2.6, Q('#2a4a5a', '#f0e8c8', ['bear', 'ears', 'fat', 'belly']), 'land', ['verdant'], 'special', 'neutral', ['wslam'], 25, { desc: 'Sleeps nearly all the time. Very hungry.', diet: 'herb' }),
  W('shinx', 'Shinx', 403, ['electric'], [45, 65, 34, 45], 0.8, Q('#4a74c8', '#2a2a3a', ['tail', 'ears', 'star']), 'land', ['verdant', 'metropolis'], 'uncommon', 'aggressive', ['wspark', 'bite'], 235, { grp: [1, 3], diet: 'carn', prey: ['rattata', 'sentret', 'zigzagoon'] }),
  // ---- Flame
  W('growlithe', 'Growlithe', 58, ['fire'], [55, 70, 45, 60], 1, Q('#ff8a2a', '#f0e0c0', ['tail', 'ears', 'mane', 'stripes']), 'land', ['flame', 'metropolis'], 'common', 'friendly', ['wember', 'bite'], 190, { grp: [1, 3] }),
  W('vulpix', 'Vulpix', 37, ['fire'], [38, 41, 40, 65], 0.8, Q('#d8602a', '#f0d8b0', ['fluff', 'ears', 'ninetails']), 'land', ['flame'], 'uncommon', 'timid', ['wember'], 190),
  W('ponyta', 'Ponyta', 77, ['fire'], [50, 85, 55, 90], 1.5, Q('#f0e8d8', '#ff7a2a', ['horse', 'mane', 'fireTail']), 'land', ['flame'], 'uncommon', 'neutral', ['wember', 'wslam'], 190, { grp: [1, 2], diet: 'herb' }),
  W('slugma', 'Slugma', 218, ['fire'], [40, 40, 40, 20], 0.7, { t: 'blob', c: '#e04a2a', c2: '#ffb02a', x: ['lava'] }, 'land', ['flame'], 'common', 'neutral', ['wember'], 190, { grp: [2, 4] }),
  W('numel', 'Numel', 322, ['fire', 'ground'], [60, 60, 40, 35], 1, Q('#e8c050', '#c84a2a', ['hump', 'horns']), 'land', ['flame'], 'common', 'neutral', ['wember', 'tackle'], 255, { grp: [1, 2] }),
  W('torkoal', 'Torkoal', 324, ['fire'], [70, 85, 140, 20], 1.1, Q('#6a5a5a', '#e03a2a', ['shell', 'smoke']), 'land', ['flame'], 'uncommon', 'territorial', ['wember', 'wslam'], 90),
  W('houndour', 'Houndour', 228, ['dark', 'fire'], [45, 60, 30, 65], 0.9, Q('#2a2a30', '#d8c8a0', ['tail', 'horns', 'skull']), 'land', ['flame'], 'common', 'predator', ['bite', 'wember'], 120, { noct: true, grp: [2, 4], diet: 'carn', prey: ['numel', 'slugma', 'rattata', 'vulpix'] }),
  W('arcanine', 'Arcanine', 59, ['fire'], [90, 110, 80, 95], 1.9, Q('#ff8a2a', '#f0e0c0', ['tail', 'ears', 'mane', 'stripes', 'big']), 'land', ['flame'], 'rare', 'territorial', ['wember', 'bite', 'wslam'], 30, { ability: 'intimidate' }),
  W('camerupt', 'Camerupt', 323, ['fire', 'ground'], [70, 100, 70, 40], 2, Q('#c84a3a', '#e8c050', ['hump', 'horns', 'volcano']), 'land', ['flame'], 'rare', 'aggressive', ['wrock', 'wslam'], 150),
  W('fletchling', 'Fletchling', 661, ['normal', 'flying'], [45, 50, 43, 62], 0.66, { t: 'bird', c: '#d84a3a', c2: '#e8e0d0', c3: '#3a3a4a' }, 'air', ['flame', 'metropolis'], 'common', 'friendly', ['gust'], 255, { grp: [2, 3] }),
  // ---- Azure
  W('wingull', 'Wingull', 278, ['water', 'flying'], [40, 30, 30, 85], 1, { t: 'bird', c: '#f4f4fa', c2: '#4a8ad0', c3: '#f0a030', x: ['gull'] }, 'air', ['azure', 'metropolis'], 'common', 'friendly', ['gust', 'wwater'], 190, { grp: [3, 5] }),
  W('magikarp', 'Magikarp', 129, ['water'], [20, 10, 55, 80], 0.9, { t: 'fish', c: '#f06a3a', c2: '#f0d060', x: ['whiskers'] }, 'water', ['azure', 'verdant'], 'common', 'timid', ['tackle'], 255, { grp: [3, 6] }),
  W('tentacool', 'Tentacool', 72, ['water', 'poison'], [40, 40, 35, 70], 1, { t: 'squid', c: '#4a74d8', c2: '#e04a5a' }, 'water', ['azure'], 'common', 'neutral', ['wpoison', 'wwater'], 190, { grp: [2, 4] }),
  W('staryu', 'Staryu', 120, ['water'], [30, 45, 55, 85], 0.9, { t: 'star', c: '#c8903a', c2: '#e03a4a' }, 'water', ['azure'], 'common', 'neutral', ['wwater', 'tackle'], 225, { grp: [2, 3] }),
  W('krabby', 'Krabby', 98, ['water'], [30, 105, 90, 50], 0.7, { t: 'crab', c: '#e8603a', c2: '#f0f0e0' }, 'land', ['azure'], 'common', 'territorial', ['tackle', 'wclaw'], 225, { bio: ['beach'], grp: [2, 3] }),
  W('corsola', 'Corsola', 222, ['water', 'rock'], [65, 55, 95, 35], 1, Q('#f08aa0', '#f0d0d8', ['coral']), 'water', ['azure'], 'uncommon', 'timid', ['wwater', 'wrock'], 60),
  W('horsea', 'Horsea', 116, ['water'], [30, 40, 70, 60], 0.7, { t: 'fish', c: '#5a9cd8', c2: '#f0e8c0', x: ['seahorse'] }, 'water', ['azure'], 'common', 'timid', ['wwater'], 225, { ability: 'swiftswim', grp: [2, 4] }),
  W('mantine', 'Mantine', 226, ['water', 'flying'], [85, 40, 70, 70], 2.2, { t: 'ray', c: '#3a54a0', c2: '#f0f0f8' }, 'water', ['azure'], 'uncommon', 'friendly', ['wwater', 'gust'], 25, { grp: [1, 2] }),
  W('wailmer', 'Wailmer', 320, ['water'], [130, 70, 35, 60], 3, { t: 'fish', c: '#4a74d0', c2: '#f0f0f8', x: ['whale'] }, 'water', ['azure'], 'uncommon', 'friendly', ['wwater', 'wslam'], 125, { grp: [1, 2] }),
  W('finneon', 'Finneon', 456, ['water'], [49, 49, 56, 66], 0.7, { t: 'fish', c: '#5ab0e8', c2: '#f070a0', x: ['fins'] }, 'water', ['azure'], 'common', 'friendly', ['wwater'], 190, { grp: [3, 6] }),
  W('lapras', 'Lapras', 131, ['water', 'ice'], [130, 85, 80, 60], 2.8, { t: 'ray', c: '#4a8ad8', c2: '#e8e0c0', x: ['shell', 'neck'] }, 'water', ['azure'], 'special', 'friendly', ['wice', 'wwater'], 45, { desc: 'A gentle ferry of the seas.' }),
  W('gyarados', 'Gyarados', 130, ['water', 'flying'], [95, 125, 79, 81], 4.5, { t: 'serp', c: '#3a6ad0', c2: '#f0e8c0', c3: '#e0b030' }, 'water', ['azure'], 'rare', 'aggressive', ['whydro', 'bite', 'wslam'], 45, { desc: 'Rages through the deep trenches.' }),
  // ---- Skylands
  W('swablu', 'Swablu', 333, ['normal', 'flying'], [45, 40, 60, 50], 0.7, { t: 'bird', c: '#5a9cd8', c2: '#f4f4fa', c3: '#f4f4fa', x: ['cotton'] }, 'air', ['skylands'], 'common', 'friendly', ['gust'], 255, { grp: [3, 5] }),
  W('altaria', 'Altaria', 334, ['dragon', 'flying'], [75, 70, 90, 80], 1.6, { t: 'bird', c: '#5a9cd8', c2: '#f4f4fa', c3: '#f4f4fa', x: ['cotton', 'big'] }, 'air', ['skylands'], 'uncommon', 'friendly', ['gust', 'wdragon'], 45, { grp: [1, 2] }),
  W('skarmory', 'Skarmory', 227, ['steel', 'flying'], [65, 80, 140, 70], 1.5, { t: 'bird', c: '#a8b0c8', c2: '#d84a4a', c3: '#788098', x: ['steel', 'big'] }, 'air', ['skylands'], 'rare', 'territorial', ['gust', 'wclaw'], 25),
  W('hoppip', 'Hoppip', 187, ['grass', 'flying'], [35, 35, 40, 50], 0.58, { t: 'blob', c: '#f0a0c0', c2: '#4aa84a', x: ['leaves', 'float'] }, 'air', ['skylands', 'verdant'], 'common', 'friendly', ['wleaf'], 255, { grp: [3, 6] }),
  W('drifloon', 'Drifloon', 425, ['ghost', 'flying'], [90, 50, 34, 70], 1, { t: 'blob', c: '#c898e8', c2: '#e03a5a', x: ['float', 'balloon'] }, 'air', ['skylands'], 'uncommon', 'neutral', ['wpsy'], 125, { ability: 'levitate', grp: [1, 2] }),
  W('pidgeot', 'Pidgeot', 18, ['normal', 'flying'], [83, 80, 75, 101], 1.8, { t: 'bird', c: '#b88a5a', c2: '#f0e0c0', c3: '#e8503a', x: ['big', 'crest'] }, 'air', ['skylands', 'verdant'], 'rare', 'territorial', ['gust', 'wclaw'], 45),
  // ---- Metropolis pets
  W('meowth', 'Meowth', 52, ['normal'], [40, 45, 35, 90], 0.7, Q('#f0e0b0', '#c8a050', ['tail', 'ears', 'coin']), 'land', ['metropolis'], 'common', 'friendly', ['tackle', 'wclaw'], 255, { grp: [1, 2] }),
  W('skitty', 'Skitty', 300, ['normal'], [50, 45, 45, 50], 0.7, Q('#f0a0c0', '#f4e8d8', ['tail', 'ears']), 'land', ['metropolis'], 'common', 'friendly', ['tackle'], 255),
  // ---- Expansion: cave & underground families
  W('glimmer', 'Glimmer', 700, ['bug', 'fairy'], [38, 42, 40, 55], 0.6, { t: 'blob', c: '#7aff9a', c2: '#ff9ad8', x: ['glow', 'wings'] }, 'land', ['verdant'], 'uncommon', 'friendly', ['tackle', 'wleaf'], 190, { learn: [[1, 'tackle'], [4, 'wleaf'], [10, 'absorb']], next: { to: 'radiance', level: 18 }, desc: 'A bioluminescent spore-creature from the forgotten forest.' }),
  W('radiance', 'Radiance', 701, ['bug', 'fairy'], [62, 78, 68, 95], 1.2, { t: 'blob', c: '#9fffb0', c2: '#ffb0e0', x: ['glow', 'wings', 'big'] }, 'land', ['verdant'], 'rare', 'friendly', ['wleaf', 'absorb'], 80, { line: 'glimmer', ability: 'naturalcure', desc: 'Its glowing wings light the deepest tunnels.' }),
  W('emberling', 'Emberling', 702, ['fire'], [42, 58, 42, 60], 0.8, Q('#ff8a2a', '#ffe0a0', ['tail', 'horns']), 'land', ['flame'], 'uncommon', 'aggressive', ['wember', 'tackle'], 170, { learn: [[1, 'wember'], [5, 'tackle'], [12, 'firepunch']], next: { to: 'blazeforce', level: 20 }, desc: 'Lives in the cracks of volcanic chambers.' }),
  W('blazeforce', 'Blazeforce', 703, ['fire', 'rock'], [76, 108, 96, 72], 1.9, Q('#d83a2a', '#ff9a3a', ['horn', 'mane', 'big']), 'land', ['flame'], 'rare', 'territorial', ['wember', 'wrock'], 60, { line: 'emberling', ability: 'guts', desc: 'A living furnace wreathed in molten stone.' }),
  W('frostrill', 'Frostrill', 704, ['ice'], [40, 48, 45, 65], 0.7, { t: 'blob', c: '#a8e8ff', c2: '#e0f8ff', x: ['ice', 'tail'] }, 'water', ['azure', 'skylands'], 'uncommon', 'timid', ['wice', 'tackle'], 185, { learn: [[1, 'wice'], [6, 'tackle'], [14, 'icebeam']], next: { to: 'glacia', level: 20 }, desc: 'Its body is a perfectly preserved frozen droplet.' }),
  W('glacia', 'Glacia', 705, ['ice', 'water'], [72, 92, 88, 98], 1.8, { t: 'ray', c: '#9fe8ff', c2: '#4a9cd8', x: ['ice', 'big'] }, 'water', ['azure', 'skylands'], 'rare', 'territorial', ['wice', 'wwater'], 65, { line: 'frostrill', ability: 'swiftswim', desc: 'Guardian of the frozen abyss.' }),
  W('crystalix', 'Crystalix', 706, ['rock', 'psychic'], [46, 52, 62, 58], 0.9, { t: 'star', c: '#c08aff', c2: '#f0e0ff', x: ['crystal'] }, 'land', ['skylands', 'metropolis'], 'uncommon', 'neutral', ['wrock', 'wpsy'], 150, { learn: [[1, 'wrock'], [7, 'wpsy'], [15, 'shadowball']], next: { to: 'prismara', level: 22 }, ability: 'levitate', desc: 'Its facets remember the first Z-Crystal.' }),
  W('prismara', 'Prismara', 707, ['rock', 'psychic'], [78, 96, 104, 110], 2, { t: 'star', c: '#e0aaff', c2: '#ffffff', x: ['crystal', 'big'] }, 'land', ['skylands'], 'rare', 'neutral', ['wrock', 'wpsy'], 50, { line: 'crystalix', ability: 'levitate', desc: 'A prism that refracts ancient energy into light.' }),
  W('depthfin', 'Depthfin', 708, ['water'], [44, 54, 50, 72], 0.8, { t: 'fish', c: '#4ad8c8', c2: '#2a5a8a', x: ['fins'] }, 'water', ['azure'], 'uncommon', 'timid', ['wwater', 'tackle'], 175, { learn: [[1, 'wwater'], [6, 'tackle'], [13, 'hydropump']], next: { to: 'abyssfins', level: 20 }, desc: 'A swift swimmer of flooded cavern lakes.' }),
  W('abyssfins', 'Abyssfins', 709, ['water', 'dark'], [74, 100, 82, 112], 2.2, { t: 'fish', c: '#2a9ac8', c2: '#1a1a3a', x: ['fins', 'big'] }, 'water', ['azure'], 'rare', 'aggressive', ['wwater', 'bite'], 60, { line: 'depthfin', ability: 'swiftswim', desc: 'A predator of the deep underground rivers.' }),
  W('sproutle', 'Sproutle', 710, ['grass'], [45, 48, 44, 55], 0.7, { t: 'blob', c: '#7ad85a', c2: '#ffe8a0', x: ['leaves'] }, 'land', ['verdant', 'skylands'], 'common', 'friendly', ['wleaf', 'tackle'], 190, { learn: [[1, 'wleaf'], [1, 'tackle'], [8, 'absorb']], next: { to: 'bloomtail', level: 16 }, ability: 'overgrow', desc: 'A sapling Pokémon that stores sunlight in its leaves.' }),
  W('bloomtail', 'Bloomtail', 711, ['grass', 'fairy'], [62, 68, 62, 78], 1.2, { t: 'blob', c: '#9ae86a', c2: '#ffb0e0', x: ['leaves', 'glow'] }, 'land', ['verdant', 'skylands'], 'uncommon', 'friendly', ['wleaf', 'absorb'], 100, { line: 'sproutle', next: { to: 'canopyon', level: 30 }, ability: 'overgrow', desc: 'Its tail blooms into a crown of flowers at dusk.' }),
  W('canopyon', 'Canopyon', 712, ['grass', 'fairy'], [88, 96, 92, 105], 2.2, { t: 'blob', c: '#6fd45a', c2: '#ffd0f0', x: ['leaves', 'glow', 'big'] }, 'land', ['verdant', 'skylands'], 'rare', 'territorial', ['wleaf', 'absorb', 'dragonclaw'], 45, { line: 'sproutle', ability: 'overgrow', desc: 'A guardian of ancient groves, crowned in living blossoms.' }),
  W('sparkit', 'Sparkit', 713, ['electric'], [42, 58, 38, 72], 0.65, Q('#ffe04a', '#f0a030', ['tail', 'ears', 'bolt']), 'land', ['verdant', 'metropolis', 'skylands'], 'common', 'friendly', ['wspark', 'tackle'], 190, { learn: [[1, 'wspark'], [1, 'tackle'], [9, 'thunderbolt']], next: { to: 'voltcub', level: 16 }, ability: 'static', desc: 'Its cheeks spark when it is happy.' }),
  W('voltcub', 'Voltcub', 714, ['electric'], [64, 84, 60, 98], 1.3, Q('#ffd030', '#e07030', ['tail', 'mane', 'bolt']), 'land', ['metropolis', 'skylands'], 'uncommon', 'aggressive', ['wspark', 'thunderbolt'], 90, { line: 'sparkit', next: { to: 'thundermane', level: 30 }, ability: 'static', desc: 'A crackling guardian of the high plains.' }),
  W('thundermane', 'Thundermane', 715, ['electric', 'flying'], [92, 112, 82, 125], 2.1, Q('#ffe870', '#d8502a', ['mane', 'wings', 'bolttail', 'big']), 'air', ['skylands'], 'rare', 'territorial', ['wspark', 'thunderbolt', 'gust'], 40, { line: 'sparkit', ability: 'lightningrod', desc: 'Storm clouds gather wherever its mane flashes.' }),
  W('glimmerfin', 'Glimmerfin', 719, ['water', 'fairy'], [48, 52, 48, 70], 0.7, { t: 'fish', c: '#7fe3f0', c2: '#ffb0e0', x: ['fins', 'glow'] }, 'water', ['azure'], 'uncommon', 'friendly', ['wwater', 'tackle'], 190, { learn: [[1, 'wwater'], [6, 'tackle'], [12, 'icebeam']], next: { to: 'luminara', level: 20 }, ability: 'swiftswim', desc: 'A reef fish whose scales shimmer in deep water.' }),
  W('luminara', 'Luminara', 720, ['water', 'fairy'], [76, 92, 78, 108], 1.7, { t: 'ray', c: '#9fe8ff', c2: '#ffd0f0', x: ['fins', 'glow', 'big'] }, 'water', ['azure'], 'rare', 'territorial', ['wwater', 'icebeam', 'hydropump'], 60, { line: 'glimmerfin', ability: 'swiftswim', desc: 'Its light guides lost divers home.' }),
];

// Phase 3 habitat tagging: new species appear in biomes matching their identity.
const HABITAT_TAGS: Record<string, string[]> = {
  glimmer: ['forest'], radiance: ['forest'],
  emberling: ['volcanic', 'lava', 'ashforest'], blazeforce: ['volcanic', 'lava'],
  frostrill: ['snow', 'beach', 'sea'], glacia: ['snow', 'beach', 'sea'],
  crystalix: ['mountain', 'snow'], prismara: ['mountain', 'snow'],
  depthfin: ['beach', 'sea'], abyssfins: ['beach', 'sea'],
  sproutle: ['forest', 'grass'], bloomtail: ['forest', 'grass'], canopyon: ['forest', 'grass'],
  sparkit: ['city', 'grass', 'mountain'], voltcub: ['city', 'mountain', 'snow'], thundermane: ['mountain', 'snow'],
  glimmerfin: ['sea', 'beach'], luminara: ['sea', 'beach'],
};
for (const [id, bio] of Object.entries(HABITAT_TAGS)) { const sp = WILD.find((w) => w.id === id); if (sp && !sp.bio) sp.bio = bio; }

export const GMAX_SPECIES: Species[] = (['charizard', 'blaziken', 'sceptile', 'greninja', 'snorlax', 'lapras'] as const).map((base) => {
  const b = (PLAYABLE.find((s) => s.id === base) ?? WILD.find((s) => s.id === base))!;
  return { ...b, id: 'gmax-' + base, name: 'Gigantamax ' + b.name, baseOf: base, mega: undefined, size: b.size * 1.7, model: { ...b.model, c: '#ffe8a0' }, desc: 'A towering Gigantamax form wreathed in surge energy.' };
});

// ---- Guardians / bosses
export const GUARDIANS: Species[] = [
// ---- Phase 3.1 legendary species
  W('verdantor', 'Verdantor', 716, ['grass', 'fairy'], [100, 120, 100, 110], 3.2, Q('#6fd45a', '#ffd0f0', ['horns', 'mane', 'big']), 'land', ['verdant'], 'legend', 'territorial', ['leafblade', 'absorb', 'dragonclaw'], 3, { ability: 'pressure', desc: 'The ancient heart of the deepest grove.' }),
  W('abyssor', 'Abyssor', 717, ['water', 'ice'], [105, 115, 105, 120], 3.4, { t: 'ray', c: '#4ab8e8', c2: '#c8f0ff', x: ['fin', 'big'] }, 'water', ['azure'], 'legend', 'territorial', ['hydropump', 'icebeam', 'bite'], 3, { ability: 'pressure', desc: 'A Leviathan slumbering beneath the waves.' }),
  W('skywarde', 'Skywarde', 718, ['flying', 'dragon'], [100, 130, 95, 135], 3.6, { t: 'serp', c: '#c8a8ff', c2: '#ffe8a0', x: ['wings', 'sky'] }, 'air', ['skylands'], 'legend', 'aggressive', ['aerialace', 'dragonclaw', 'gust'], 3, { ability: 'pressure', desc: 'A living storm above the ancient temples.' }),

  W('virizion', 'Virizion', 640, ['grass', 'fighting'], [91, 90, 72, 108], 2, Q('#4aa84a', '#f0e0c0', ['horn', 'mane', 'longlegs', 'tail']), 'land', ['verdant'], 'legend', 'territorial', ['leafblade'], 3, { ability: 'pressure', desc: 'Guardian of the Mossveil. Swift as a spring breeze.' }),
  W('entei', 'Entei', 244, ['fire'], [115, 115, 85, 100], 2.6, Q('#8a5a3a', '#2a2a30', ['mane', 'tail', 'big', 'volcano']), 'land', ['flame'], 'legend', 'aggressive', ['wember'], 3, { ability: 'pressure', desc: 'Born from a volcano. Its roar splits the earth.' }),
  W('suicune', 'Suicune', 245, ['water'], [100, 75, 115, 85], 2.4, Q('#4ab8e8', '#f0f0f8', ['mane', 'tail', 'crest', 'longlegs']), 'land', ['azure'], 'legend', 'neutral', ['wwater'], 3, { ability: 'pressure', desc: 'Purifies water. Sovereign of the northern wind.' }),
  W('raikou', 'Raikou', 243, ['electric'], [90, 85, 75, 115], 2.4, Q('#e8c040', '#4a4a8a', ['mane', 'tail', 'big', 'bolttail']), 'land', ['metropolis'], 'legend', 'aggressive', ['wspark'], 3, { ability: 'pressure', desc: 'The thunderstorm given form.' }),
  W('rayquaza', 'Rayquaza', 384, ['dragon', 'flying'], [105, 150, 90, 95], 6.5, { t: 'serp', c: '#2a8a5a', c2: '#e8e0b0', c3: '#e0b030', x: ['sky'] }, 'air', ['skylands'], 'legend', 'aggressive', ['wdragon'], 3, { ability: 'pressure', desc: 'Dwells in the ozone layer. Protector of the Skylands.' }),
  W('mewtwo', 'Mewtwo', 150, ['psychic'], [106, 110, 90, 130], 2.2, { t: 'play', c: '#d8c8f0' }, 'land', ['skylands'], 'legend', 'neutral', ['wpsy'], 3, { desc: 'Created by science. Its power is beyond measure.' }),
];

// ---- Enemy actors (not collectable)
export const ENEMY_KINDS: Record<string, { name: string; hp: number; atk: number; def: number; spd: number; types: PType[]; size: number; tier: number }> = {
  grunt: { name: 'Order Grunt', hp: 40, atk: 55, def: 50, spd: 70, types: ['normal'], size: 1.8, tier: 1 },
  hunter: { name: 'Order Hunter', hp: 60, atk: 75, def: 70, spd: 90, types: ['normal'], size: 1.9, tier: 2 },
  mech: { name: 'Capture Mech', hp: 110, atk: 95, def: 120, spd: 40, types: ['steel'], size: 3.2, tier: 3 },
  commander: { name: 'Commander', hp: 100, atk: 100, def: 90, spd: 100, types: ['dark'], size: 2, tier: 4 },
};

export const ALL_SPECIES: Record<string, Species> = Object.fromEntries([...PLAYABLE, ...WILD, ...GUARDIANS, ...GMAX_SPECIES].map((s) => [s.id, s]));
export const DEX_ORDER: Species[] = [...PLAYABLE.filter((s) => !s.mega), ...WILD, ...GUARDIANS.filter((g) => g.id !== 'mewtwo')].sort((a, b) => a.dex - b.dex);

// ---- Stat formulas
export function statsFor(id: string, level: number) {
  const s = ALL_SPECIES[id];
  const [hp, atk, def, spd] = s.base;
  return {
    hp: Math.floor(((hp * 2 + 40) * level) / 50 + level + 22),
    atk: Math.floor(((atk * 2 + 20) * level) / 50 + 6),
    def: Math.floor(((def * 2 + 20) * level) / 50 + 6),
    spd: Math.floor(((spd * 2 + 20) * level) / 50 + 6),
  };
}
export const xpNeed = (l: number) => 30 + 12 * l + 3 * l * l;
export const MAX_LEVEL = 40;
export const bst = (id: string) => ALL_SPECIES[id].base.reduce((a, b) => a + b, 0);
