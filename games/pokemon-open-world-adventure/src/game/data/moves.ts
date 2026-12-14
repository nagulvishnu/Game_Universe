import type { PType, Status } from './types';

export type MoveKind = 'melee' | 'projectile' | 'stream' | 'dash' | 'aoe' | 'multi' | 'self' | 'line';

export interface Move {
  id: string; name: string; type: PType; kind: MoveKind; power: number; cd: number; range: number; desc: string;
  ult?: boolean; status?: { s: Status; p: number }; crit?: number; heal?: number; fixed?: boolean; contact?: boolean;
  count?: number; size?: number; homing?: boolean; speed?: number; wild?: boolean; cost?: number; tutor?: number;
}

const list: Move[] = [
  // ---- shared basics
  { id: 'scratch', name: 'Scratch', type: 'normal', kind: 'melee', power: 48, cd: 0.45, range: 3.6, contact: true, crit: 0.12, cost: 2, desc: 'Lightning-fast rake that shreds openings and resets pressure quickly.' },
  { id: 'pound', name: 'Pound', type: 'normal', kind: 'melee', power: 58, cd: 0.7, range: 3.8, contact: true, cost: 3, desc: 'Heavy slam with chunky impact that staggers foes at close range.' },
  { id: 'peck', name: 'Peck', type: 'flying', kind: 'melee', power: 50, cd: 0.5, range: 3.4, contact: true, crit: 0.18, cost: 2, desc: 'Needle-precise jab that strikes fast and lands frequent crits.' },

  // ---- fire line
  { id: 'ember', name: 'Ember', type: 'fire', kind: 'projectile', power: 52, cd: 0.8, range: 34, status: { s: 'burn', p: 0.28 }, speed: 32, size: 0.45, cost: 4, desc: 'Ignites targets from range and sets up sustained burn pressure.' },
  { id: 'flamethrower', name: 'Flamethrower', type: 'fire', kind: 'stream', power: 110, cd: 3.8, range: 18, status: { s: 'burn', p: 0.45 }, count: 18, cost: 14, desc: 'Relentless inferno beam that melts lines of enemies and leaves them burning.' },
  { id: 'thunderpunch', name: 'Thunder Punch', type: 'electric', kind: 'melee', power: 92, cd: 2.6, range: 4, contact: true, status: { s: 'paralyze', p: 0.45 }, crit: 0.1, cost: 9, desc: 'Crackling haymaker that hits hard and can lock foes in paralysis.' },
  { id: 'aerialace', name: 'Aerial Ace', type: 'flying', kind: 'dash', power: 78, cd: 2.6, range: 18, contact: true, homing: true, cost: 8, desc: 'Blinding sky dash that tracks targets and slices through evasive foes.' },
  { id: 'blastburn', name: 'Blast Burn', type: 'fire', kind: 'aoe', power: 320, cd: 20, range: 15, ult: true, status: { s: 'burn', p: 1 }, cost: 30, desc: 'ULTIMATE. Cataclysmic sunburst that scorches everything in a massive radius.' },
  { id: 'dragonclaw', name: 'Dragon Claw', type: 'dragon', kind: 'melee', power: 105, cd: 2.8, range: 4.3, contact: true, crit: 0.2, tutor: 3, cost: 9, desc: 'Savage draconic slash with brutal cleave and high crit pressure.' },

  // ---- blaziken line
  { id: 'firepunch', name: 'Fire Punch', type: 'fire', kind: 'melee', power: 88, cd: 2.1, range: 4, contact: true, status: { s: 'burn', p: 0.4 }, cost: 7, desc: 'Explosive close-range strike that detonates on impact.' },
  { id: 'blazekick', name: 'Blaze Kick', type: 'fire', kind: 'melee', power: 108, cd: 3.0, range: 4.6, contact: true, crit: 0.38, status: { s: 'burn', p: 0.35 }, cost: 9, desc: 'Spinning flame kick built for highlight-reel crits and heavy punishment.' },
  { id: 'closecombat', name: 'Close Combat', type: 'fighting', kind: 'dash', power: 145, cd: 4.8, range: 11, contact: true, count: 6, cost: 14, desc: 'All-in blitz of unstoppable strikes that tears through clustered enemies.' },
  { id: 'bravebird', name: 'Brave Bird', type: 'flying', kind: 'dash', power: 320, cd: 18, range: 34, contact: true, ult: true, size: 2.4, homing: true, cost: 30, desc: 'ULTIMATE. Phoenix dive that rockets across the battlefield and annihilates targets in its path.' },

  // ---- sceptile line
  { id: 'absorb', name: 'Absorb', type: 'grass', kind: 'projectile', power: 45, cd: 0.9, range: 28, heal: 0.55, speed: 28, size: 0.35, homing: true, cost: 3, desc: 'Life-stealing seed shot that chases targets and rapidly restores vitality.' },
  { id: 'leafblade', name: 'Leaf Blade', type: 'grass', kind: 'melee', power: 108, cd: 2.2, range: 4.6, contact: true, crit: 0.42, cost: 8, desc: 'Razor leaf swords dance in a precise, lethal arc with exceptional crits.' },
  { id: 'dragonrage', name: 'Dragon Rage', type: 'dragon', kind: 'projectile', power: 0, cd: 2.0, range: 42, fixed: true, speed: 34, size: 0.75, homing: true, cost: 8, desc: 'Ancient draconic orb that always deals reliable fixed damage and tracks prey.' },
  { id: 'leafstorm', name: 'Leaf Storm', type: 'grass', kind: 'multi', power: 118, cd: 5.2, range: 30, count: 12, homing: true, speed: 30, size: 0.35, cost: 14, desc: 'Cyclone of guided blades that hunts multiple foes and overwhelms defenses.' },
  { id: 'frenzyplant', name: 'Frenzy Plant', type: 'grass', kind: 'line', power: 300, cd: 20, range: 34, ult: true, cost: 30, desc: 'ULTIMATE. Primeval roots erupt in a colossal path of destruction across the arena.' },

  // ---- greninja line
  { id: 'watergun', name: 'Water Gun', type: 'water', kind: 'projectile', power: 50, cd: 0.8, range: 34, speed: 34, size: 0.4, cost: 3, desc: 'Pressurized jet that snaps quickly and pierces distance with ease.' },
  { id: 'nightslash', name: 'Night Slash', type: 'dark', kind: 'melee', power: 96, cd: 2.1, range: 4.2, contact: true, crit: 0.45, cost: 8, desc: 'Assassin cut from the shadows with terrifying crit potential.' },
  { id: 'doubleteam', name: 'Double Team', type: 'normal', kind: 'self', power: 0, cd: 8, range: 0, cost: 10, desc: 'Vanish into afterimages, gaining heavy evasion and spawning decoys to confuse enemies.' },
  { id: 'icepunch', name: 'Ice Punch', type: 'ice', kind: 'melee', power: 92, cd: 2.6, range: 4, contact: true, status: { s: 'freeze', p: 0.42 }, cost: 9, desc: 'Glacial strike that can freeze targets solid on contact.' },
  { id: 'watershuriken', name: 'Giant Water Shuriken', type: 'water', kind: 'projectile', power: 320, cd: 18, range: 70, ult: true, homing: true, speed: 42, size: 2.4, cost: 30, desc: 'ULTIMATE. Massive tracking shuriken that carves through the battlefield and detonates on impact.' },

  // ---- tutor moves
  { id: 'shadowball', name: 'Shadow Ball', type: 'ghost', kind: 'projectile', power: 100, cd: 2.6, range: 38, speed: 30, size: 0.8, tutor: 3, homing: true, cost: 9, desc: 'Haunting orb that homes in and bursts with spectral force.' },
  { id: 'hydropump', name: 'Hydro Pump', type: 'water', kind: 'stream', power: 120, cd: 4.0, range: 20, count: 14, tutor: 4, cost: 14, desc: 'Devastating high-pressure torrent that blasts foes backward.' },
  { id: 'solarbeam', name: 'Solar Beam', type: 'grass', kind: 'line', power: 135, cd: 5.2, range: 36, tutor: 4, cost: 14, desc: 'Concentrated sunlance that pierces the field in a brilliant beam.' },
  { id: 'thunderbolt', name: 'Thunderbolt', type: 'electric', kind: 'projectile', power: 105, cd: 2.6, range: 40, speed: 50, size: 0.6, status: { s: 'paralyze', p: 0.35 }, tutor: 4, homing: true, cost: 9, desc: 'Sniping lightning bolt that strikes fast and can paralyze.' },
  { id: 'earthquake', name: 'Earthquake', type: 'ground', kind: 'aoe', power: 130, cd: 5.2, range: 11, tutor: 5, cost: 15, desc: 'Seismic shockwave that crushes everything around you.' },
  { id: 'icebeam', name: 'Ice Beam', type: 'ice', kind: 'stream', power: 110, cd: 3.6, range: 20, count: 14, status: { s: 'freeze', p: 0.28 }, tutor: 5, cost: 13, desc: 'Cryogenic beam that freezes lanes and locks targets down.' },
  { id: 'hurricane', name: 'Hurricane', type: 'flying', kind: 'aoe', power: 115, cd: 5.2, range: 12, tutor: 5, cost: 13, desc: 'Violent tempest that batters nearby enemies and launches them skyward.' },

  // ---- wild moves
  { id: 'tackle', name: 'Tackle', type: 'normal', kind: 'melee', power: 40, cd: 1.5, range: 3, wild: true, contact: true, desc: 'A reckless full-body charge.' },
  { id: 'bite', name: 'Bite', type: 'dark', kind: 'melee', power: 60, cd: 1.7, range: 3.1, wild: true, contact: true, crit: 0.1, desc: 'A vicious crunch with sharp fangs.' },
  { id: 'gust', name: 'Gust', type: 'flying', kind: 'projectile', power: 42, cd: 1.8, range: 22, speed: 20, size: 0.35, wild: true, desc: 'A slicing rush of wind.' },
  { id: 'wwater', name: 'Bubble', type: 'water', kind: 'projectile', power: 42, cd: 1.8, range: 22, speed: 18, size: 0.4, wild: true, desc: 'A pressurized burst of stinging bubbles.' },
  { id: 'wember', name: 'Ember', type: 'fire', kind: 'projectile', power: 46, cd: 2.0, range: 22, speed: 20, size: 0.4, wild: true, status: { s: 'burn', p: 0.1 }, desc: 'A puff of hot ash that can singe.' },
  { id: 'wleaf', name: 'Razor Leaf', type: 'grass', kind: 'projectile', power: 44, cd: 2.0, range: 22, speed: 22, size: 0.32, wild: true, crit: 0.15, desc: 'A volley of sharp cutting leaves.' },
  { id: 'wspark', name: 'Thunder Shock', type: 'electric', kind: 'projectile', power: 46, cd: 1.8, range: 24, speed: 30, size: 0.38, wild: true, status: { s: 'paralyze', p: 0.12 }, desc: 'A quick jolt of electricity.' },
  { id: 'wrock', name: 'Rock Throw', type: 'rock', kind: 'projectile', power: 56, cd: 2.2, range: 22, speed: 18, size: 0.55, wild: true, desc: 'A heavy jagged stone hurled with force.' },
  { id: 'wslam', name: 'Body Slam', type: 'normal', kind: 'dash', power: 70, cd: 2.8, range: 9, wild: true, contact: true, desc: 'A crushing body slam that bowls targets over.' },
  { id: 'wclaw', name: 'Slash', type: 'normal', kind: 'melee', power: 66, cd: 1.6, range: 3.5, wild: true, contact: true, crit: 0.2, desc: 'A clean, brutal claw slash.' },
  { id: 'wice', name: 'Icy Wind', type: 'ice', kind: 'projectile', power: 50, cd: 2.0, range: 22, speed: 20, size: 0.45, wild: true, status: { s: 'freeze', p: 0.12 }, desc: 'A chilling gust that can freeze.' },
  { id: 'wpoison', name: 'Poison Sting', type: 'poison', kind: 'projectile', power: 40, cd: 1.6, range: 20, speed: 26, size: 0.28, wild: true, status: { s: 'poison', p: 0.35 }, desc: 'A toxic barb that often poisons.' },
  { id: 'wpsy', name: 'Confusion', type: 'psychic', kind: 'projectile', power: 56, cd: 2.0, range: 24, speed: 22, size: 0.45, wild: true, homing: true, desc: 'A wave of psychic force that seeks its mark.' },
  { id: 'wdragon', name: 'Dragon Pulse', type: 'dragon', kind: 'projectile', power: 88, cd: 2.2, range: 30, speed: 24, size: 0.75, wild: true, desc: 'A concentrated draconic shockwave.' },
  { id: 'whydro', name: 'Hydro Cannon', type: 'water', kind: 'projectile', power: 82, cd: 2.2, range: 30, speed: 26, size: 0.75, wild: true, desc: 'A focused cannon blast of water.' },

  // ---- enemy gear
  { id: 'net', name: 'Capture Net', type: 'normal', kind: 'projectile', power: 42, cd: 2.8, range: 30, speed: 22, size: 0.55, wild: true, status: { s: 'paralyze', p: 0.55 }, desc: 'Weighted snare designed to cripple movement.' },
  { id: 'baton', name: 'Stun Baton', type: 'electric', kind: 'melee', power: 60, cd: 1.5, range: 3.2, wild: true, contact: true, status: { s: 'paralyze', p: 0.3 }, desc: 'Electrified baton crackling with stopping power.' },
];

export const MOVES: Record<string, Move> = Object.fromEntries(list.map((m) => [m.id, m]));
export const TUTOR_MOVES = list.filter((m) => m.tutor);
