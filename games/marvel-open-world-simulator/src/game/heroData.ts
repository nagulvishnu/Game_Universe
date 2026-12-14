// Hero definitions, abilities, skill trees and progression math
export type HeroId = 'ironman' | 'cap' | 'hulk' | 'thor' | 'hawkeye' | 'widow' | 'spiderman';
export const HERO_IDS: HeroId[] = ['ironman', 'cap', 'hulk', 'thor', 'hawkeye', 'widow', 'spiderman'];
export type Slot = 'LMB' | 'RMB' | 'E' | 'Q' | 'R' | 'G';
export const SLOTS: Slot[] = ['LMB', 'RMB', 'E', 'Q', 'R', 'G'];

export interface AbilityDef { slot: Slot; name: string; desc: string; cd: number; cost: number; icon: string }
export interface SkillNode { id: string; name: string; desc: string; max: number; cost: number; key: string; per: number; perk?: string; branch: string }
export interface HeroDef {
  id: HeroId; name: string; alias: string; role: string; tagline: string;
  color: string; accent: string; scale: number; hp: number; energy: number; regen: number;
  abilities: AbilityDef[]; tree: SkillNode[]; controls: string[];
}

export const HEROES: Record<HeroId, HeroDef> = {
  ironman: {
    id: 'ironman', name: 'Iron Man', alias: 'Tony Stark', role: 'Tech • Flight • Ranged', tagline: 'Armored genius. Rules the sky.',
    color: '#e11d2e', accent: '#fbbf24', scale: 1, hp: 420, energy: 140, regen: 7,
    abilities: [
      { slot: 'LMB', name: 'Hand Repulsors', desc: 'Rapid-fire repulsor bolts from your palms. Precise and destructive.', cd: 0.16, cost: 1.5, icon: 'Zap' },
      { slot: 'RMB', name: 'Target Lock', desc: 'Hold to mark multiple enemies in your view. Missiles and bolts track locked targets.', cd: 0.5, cost: 0, icon: 'Crosshair' },
      { slot: 'E', name: 'Chest Unibeam', desc: 'Charge and fire a concentrated, high-damage energy beam that burns through structures.', cd: 8, cost: 30, icon: 'Sun' },
      { slot: 'Q', name: 'Energy Shield', desc: 'Deploy a barrier that absorbs incoming damage for a few seconds.', cd: 14, cost: 20, icon: 'Shield' },
      { slot: 'R', name: 'Missile Barrage', desc: 'Launch a swarm of homing micro-missiles at locked targets (or your crosshair).', cd: 9, cost: 25, icon: 'Rocket' },
      { slot: 'G', name: 'Maximum Overdrive', desc: 'ULTIMATE: Overclock the armor. Faster, stronger, constant repulsor volleys and orbital-grade blasts.', cd: 0, cost: 0, icon: 'Flame' },
    ],
    controls: ['Double-tap Space: Toggle flight ON / OFF', 'Space / C in flight: Ascend / Descend', 'Shift: Boost', 'WASD: Fly forward / back / sideways', 'Land by descending to the ground', 'F: Interact'],
    tree: [
      { id: 'repulsor', name: 'Repulsor Amplifiers', desc: '+15% repulsor and beam damage per rank.', max: 5, cost: 1, key: 'repulsor', per: 0.15, branch: 'Armor Tech' },
      { id: 'missiles', name: 'Missile Capacity', desc: '+2 missiles per barrage per rank.', max: 4, cost: 1, key: 'missiles', per: 2, branch: 'Armor Tech' },
      { id: 'lockcap', name: 'Multi-Lock Computer', desc: '+1 simultaneous lock target per rank.', max: 3, cost: 2, key: 'lockcap', per: 1, branch: 'Armor Tech' },
      { id: 'flight', name: 'Flight Efficiency', desc: '-15% flight energy use & +6% flight speed per rank.', max: 4, cost: 1, key: 'flight', per: 0.15, branch: 'Propulsion' },
      { id: 'nano', name: 'Nano Armor', desc: '+30% energy shield capacity per rank.', max: 3, cost: 1, key: 'nano', per: 0.3, branch: 'Propulsion' },
      { id: 'overload', name: 'Shield Overload', desc: 'UNLOCK: The shield detonates in a shockwave when it expires.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'overload', branch: 'Propulsion' },
    ],
  },
  cap: {
    id: 'cap', name: 'Captain America', alias: 'Steve Rogers', role: 'Shield • Melee • Tactics', tagline: 'The living legend with the star-spangled shield.',
    color: '#2563eb', accent: '#f8fafc', scale: 1, hp: 520, energy: 100, regen: 6,
    abilities: [
      { slot: 'LMB', name: 'Combo Strikes', desc: 'Four-hit shield-and-fist combo. Final hit launches enemies.', cd: 0.3, cost: 0, icon: 'Swords' },
      { slot: 'RMB', name: 'Shield Block', desc: 'Hold to raise the shield. Blocks bullets and melee. Perfect-timing parries stagger enemies.', cd: 0, cost: 0, icon: 'Shield' },
      { slot: 'E', name: 'Shield Throw', desc: 'Hurl the vibranium shield. It spins, ricochets between enemies, wrecks props and magnetically returns.', cd: 3.5, cost: 8, icon: 'Disc' },
      { slot: 'Q', name: 'Shield Bash', desc: 'Powerful close-range charge that smashes and staggers a cone of enemies.', cd: 6, cost: 10, icon: 'Hand' },
      { slot: 'R', name: 'Magnetic Recall', desc: 'Instantly summon the shield. It tears through everything on the way back.', cd: 1.5, cost: 0, icon: 'Magnet' },
      { slot: 'G', name: 'Vibranium Storm', desc: 'ULTIMATE: Unleash a blistering multi-target shield barrage that ricochets through every nearby foe.', cd: 0, cost: 0, icon: 'Star' },
    ],
    controls: ['Ctrl/C while sprinting: Slide', 'V: Combat roll', 'RMB: Hold to block', 'E: Throw shield, R: Recall', 'Space: Jump'],
    tree: [
      { id: 'shieldDmg', name: 'Vibranium Edge', desc: '+20% shield damage per rank.', max: 5, cost: 1, key: 'shieldDmg', per: 0.2, branch: 'Shield' },
      { id: 'ricochet', name: 'Ricochet Mastery', desc: '+1 ricochet bounce per rank.', max: 4, cost: 1, key: 'ricochet', per: 1, branch: 'Shield' },
      { id: 'return', name: 'Magnetic Return', desc: '+25% shield speed per rank.', max: 3, cost: 1, key: 'return', per: 0.25, branch: 'Shield' },
      { id: 'def', name: 'Defensive Training', desc: '-8% damage taken per rank (and stronger blocks).', max: 4, cost: 1, key: 'def', per: 0.08, branch: 'Soldier' },
      { id: 'reflect', name: 'Vibranium Reflect', desc: 'UNLOCK: Blocked bullets are reflected back at enemies.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'reflect', branch: 'Soldier' },
    ],
  },
  hulk: {
    id: 'hulk', name: 'Hulk', alias: 'Bruce Banner', role: 'Strength • Destruction • Heavy', tagline: 'The strongest one there is.',
    color: '#4ade80', accent: '#a855f7', scale: 1.9, hp: 900, energy: 100, regen: 5,
    abilities: [
      { slot: 'LMB', name: 'Punch Combo', desc: 'Heavy alternating fists that crush enemies and smash building sections.', cd: 0.45, cost: 0, icon: 'Hand' },
      { slot: 'RMB', name: 'Hulk Smash', desc: 'Overhead two-fisted ground smash. Cracks the street and launches everything nearby.', cd: 3.5, cost: 8, icon: 'Hammer' },
      { slot: 'E', name: 'Grab & Throw', desc: 'Grab an enemy, press E again to hurl them. Thrown foes crash through others.', cd: 1.5, cost: 0, icon: 'Grab' },
      { slot: 'Q', name: 'Shockwave', desc: 'Clap to release a devastating shockwave that shatters buildings and hurls enemies across the street.', cd: 8, cost: 25, icon: 'Waves' },
      { slot: 'R', name: 'Vehicle Throw', desc: 'Rip up the nearest vehicle and press R again to hurl it.', cd: 4, cost: 8, icon: 'Car' },
      { slot: 'G', name: 'RAGE MODE', desc: 'ULTIMATE: Rage! More damage, faster attacks, bigger destruction radius and stronger shockwaves.', cd: 0, cost: 0, icon: 'Flame' },
    ],
    controls: ['Hold Space: Jump higher the longer you hold', 'Space again in mid-air: Double jump (hold for more height)', 'C in mid-air: Ground pound', 'Hold W into a building + Space: Climb', 'Higher falls = far more destructive landing shockwaves'],
    tree: [
      { id: 'str', name: 'Raw Strength', desc: '+15% melee damage per rank.', max: 5, cost: 1, key: 'str', per: 0.15, branch: 'Power' },
      { id: 'jump', name: 'Leg Day', desc: '+12% jump and leap distance per rank.', max: 4, cost: 1, key: 'jump', per: 0.12, branch: 'Power' },
      { id: 'rage', name: 'Endless Fury', desc: '+4s Rage duration per rank.', max: 4, cost: 1, key: 'rage', per: 4, branch: 'Rage' },
      { id: 'destroy', name: 'Demolition Expert', desc: '+25% destruction power per rank.', max: 4, cost: 1, key: 'destroy', per: 0.25, branch: 'Rage' },
      { id: 'thunderclap', name: 'Thunderclap', desc: 'UNLOCK: Ground impacts stun enemies for 2s.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'thunderclap', branch: 'Rage' },
    ],
  },
  thor: {
    id: 'thor', name: 'Thor', alias: 'God of Thunder', role: 'Lightning • Melee • Flight', tagline: 'Two hammers. One storm.',
    color: '#60a5fa', accent: '#e11d48', scale: 1.1, hp: 640, energy: 150, regen: 6,
    abilities: [
      { slot: 'LMB', name: 'Dual Hammer Combo', desc: 'Alternating strikes with both hammers. The finisher is a lightning-charged double slam.', cd: 0.34, cost: 0, icon: 'Hammer' },
      { slot: 'RMB', name: 'Hammer Throw', desc: 'Hurl a hammer. Press again to summon it back through enemies.', cd: 3, cost: 6, icon: 'Disc' },
      { slot: 'E', name: 'Lightning Bolt', desc: 'Call a bolt on your target that chains between nearby enemies.', cd: 4, cost: 15, icon: 'Zap' },
      { slot: 'Q', name: 'Thunder Wave', desc: 'Release an expanding lightning shockwave that flings enemies away.', cd: 8, cost: 25, icon: 'Waves' },
      { slot: 'R', name: 'Storm Call', desc: 'Summon lightning strikes all around you.', cd: 14, cost: 35, icon: 'CloudLightning' },
      { slot: 'G', name: 'GOD OF THUNDER', desc: 'ULTIMATE: Summon a massive thunderstorm with repeated strikes and a devastating final impact.', cd: 0, cost: 0, icon: 'CloudLightning' },
    ],
    controls: ['Space in air: Begin flight', 'Space / C in flight: Ascend / Descend', 'Shift: Boost', 'RMB: Throw / recall hammer'],
    tree: [
      { id: 'lightning', name: 'Lightning Mastery', desc: '+15% lightning damage per rank.', max: 5, cost: 1, key: 'lightning', per: 0.15, branch: 'Thunder' },
      { id: 'hammer', name: 'Uru Hammers', desc: '+15% hammer damage per rank.', max: 5, cost: 1, key: 'hammer', per: 0.15, branch: 'Thunder' },
      { id: 'storm', name: 'Storm Lord', desc: '+3s storm duration per rank (ultimate).', max: 3, cost: 1, key: 'storm', per: 3, branch: 'Storm' },
      { id: 'chain', name: 'Chain Lightning', desc: '+1 chain jump per rank.', max: 3, cost: 2, key: 'chain', per: 1, branch: 'Storm' },
      { id: 'overcharge', name: 'Mjolnir Overcharge', desc: 'UNLOCK: Hammer hits release a mini shockwave.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'overcharge', branch: 'Storm' },
    ],
  },
  hawkeye: {
    id: 'hawkeye', name: 'Hawkeye', alias: 'Clint Barton', role: 'Precision • Long Range', tagline: 'He never misses.',
    color: '#8b5cf6', accent: '#f59e0b', scale: 1, hp: 380, energy: 120, regen: 8,
    abilities: [
      { slot: 'LMB', name: 'Fire Arrow', desc: 'Release the selected arrow (Precision, Explosive or Electric). Hold RMB first for a full draw.', cd: 0.4, cost: 4, icon: 'Target' },
      { slot: 'RMB', name: 'Aim / Draw', desc: 'Hold to zoom in and draw the bow for a steady, powerful shot.', cd: 0, cost: 0, icon: 'Crosshair' },
      { slot: 'E', name: 'Multi-Shot', desc: 'Fire a volley that seeks several enemies at once.', cd: 7, cost: 20, icon: 'Layers' },
      { slot: 'Q', name: 'Sniper Focus', desc: 'Slow time and zoom in for critical precision shots.', cd: 14, cost: 25, icon: 'Eye' },
      { slot: 'R', name: 'Arrow Select', desc: 'Cycle between Precision, Explosive and Electric arrows.', cd: 0.2, cost: 0, icon: 'Repeat' },
      { slot: 'G', name: 'ARROW RAIN', desc: 'ULTIMATE: Call down a barrage of arrows on the targeted area.', cd: 0, cost: 0, icon: 'CloudRain' },
    ],
    controls: ['L: Toggle SNIPER MODE (powerful long-range shot)', 'RMB: Hold to aim (zoom camera)', 'R: Cycle arrows', 'C: Crouch (tactical stance)', 'V: Dodge roll', 'G: Arrow Rain at crosshair'],
    tree: [
      { id: 'arrow', name: 'Tempered Heads', desc: '+15% arrow damage per rank.', max: 5, cost: 1, key: 'arrow', per: 0.15, branch: 'Marksman' },
      { id: 'precision', name: 'Steady Aim', desc: 'Tighter spread and +8% crit chance per rank.', max: 4, cost: 1, key: 'precision', per: 0.08, branch: 'Marksman' },
      { id: 'radius', name: 'Blast Radius', desc: '+20% explosion radius per rank.', max: 4, cost: 1, key: 'radius', per: 0.2, branch: 'Tactics' },
      { id: 'multi', name: 'Multi-Target', desc: '+2 arrows in Multi-Shot per rank.', max: 3, cost: 2, key: 'multi', per: 2, branch: 'Tactics' },
      { id: 'quickdraw', name: 'Quickdraw', desc: 'UNLOCK: Bow draw time is halved.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'quickdraw', branch: 'Marksman' },
    ],
  },
  spiderman: {
    id: 'spiderman', name: 'Spider-Man', alias: 'Peter Parker', role: 'Agility • Web-Slinging • Acrobatics', tagline: 'Your friendly neighborhood superhero.',
    color: '#e11d2e', accent: '#38bdf8', scale: 0.96, hp: 400, energy: 130, regen: 9,
    abilities: [
      { slot: 'LMB', name: 'Web Shot', desc: 'Rapid webbing shots. Up close, unleash a flying spider-kick combo instead.', cd: 0.18, cost: 2, icon: 'Target' },
      { slot: 'RMB', name: 'Web Swing', desc: 'Hold to aim at a building and press Space to fire a web. The web reels you in — press Space again in mid-air to fire from the other hand toward a new building.', cd: 0, cost: 0, icon: 'Crosshair' },
      { slot: 'E', name: 'Web Trap', desc: 'Fire a web burst that ensnares and stuns enemies in an area.', cd: 7, cost: 18, icon: 'Layers' },
      { slot: 'Q', name: 'Spider-Sense', desc: 'Brief invulnerability, faster energy regen and greatly reduced damage.', cd: 9, cost: 15, icon: 'Eye' },
      { slot: 'R', name: 'Web Zip', desc: 'Fire a web and rocket toward your aim point, even through the air.', cd: 3.5, cost: 12, icon: 'Magnet' },
      { slot: 'G', name: 'AMAZING SPIDER-MAN', desc: 'ULTIMATE: Web-burst everything nearby, then fight in a frenzy of web shots and strikes.', cd: 0, cost: 0, icon: 'Star' },
    ],
    controls: ['RMB + Space: Fire a web — it pulls you toward the building', 'Space again in air: Fire from the other hand at a new building', 'Release Space: Let go (Shift to pump speed)', 'Space: Acrobatic jump', 'Ctrl/C while sprinting: Slide', 'V: Combat roll', 'R: Web Zip toward your aim point', 'E: Web Trap', 'Q: Spider-Sense (dodge damage)'],
    tree: [
      { id: 'webDmg', name: 'Web Fluid Pressure', desc: '+15% web shot, trap and strike damage per rank.', max: 5, cost: 1, key: 'webDmg', per: 0.15, branch: 'Web Slinging' },
      { id: 'webCap', name: 'Web Cartridges', desc: '-10% web ability energy cost per rank.', max: 4, cost: 1, key: 'webCap', per: 0.1, branch: 'Web Slinging' },
      { id: 'zip', name: 'Swing Mastery', desc: '+20% Web Zip range and speed per rank.', max: 4, cost: 1, key: 'zip', per: 0.2, branch: 'Web Slinging' },
      { id: 'sense', name: 'Spider-Sense', desc: '+0.6s Spider-Sense duration and +8% frenzy power per rank.', max: 4, cost: 1, key: 'sense', per: 0.6, branch: 'Spider Instinct' },
      { id: 'trap', name: 'Sticky Webbing', desc: '+0.5s web trap stun duration per rank.', max: 4, cost: 1, key: 'trap', per: 0.5, branch: 'Spider Instinct' },
      { id: 'spiderperk', name: 'Backflip', desc: 'UNLOCK: Dodge rolls restore energy and reset your web shot.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'backflip', branch: 'Spider Instinct' },
    ],
  },
  widow: {
    id: 'widow', name: 'Black Widow', alias: 'Natasha Romanoff', role: 'Stealth • Infiltration', tagline: 'You never see her coming.',
    color: '#ef4444', accent: '#38bdf8', scale: 0.96, hp: 360, energy: 120, regen: 8,
    abilities: [
      { slot: 'LMB', name: 'Twin Laser Guns', desc: 'Fast, precise twin laser beams. Heat up targets from the shadows.', cd: 0.13, cost: 0.6, icon: 'Crosshair' },
      { slot: 'RMB', name: 'Steady Aim', desc: 'Hold to zoom and tighten your spread.', cd: 0, cost: 0, icon: 'Target' },
      { slot: 'E', name: 'Stealth Mode', desc: 'Toggle near-invisibility. Enemies struggle to detect you; attacks from stealth deal double damage.', cd: 5, cost: 10, icon: 'EyeOff' },
      { slot: 'Q', name: 'Electric Shock', desc: 'Widow\'s Bite arc: disables enemies and robots, and sets off explosives.', cd: 8, cost: 20, icon: 'Zap' },
      { slot: 'R', name: 'Tactical Scan', desc: 'Pulse that reveals enemies, collectibles and objectives through walls.', cd: 16, cost: 20, icon: 'Scan' },
      { slot: 'G', name: 'GHOST ASSAULT', desc: 'ULTIMATE: Vanish and blitz every marked enemy in a lethal sequence of strikes.', cd: 0, cost: 0, icon: 'Ghost' },
    ],
    controls: ['B: Plant detonator on a nearby enemy (press B again to explode)', 'C: Crouch / stealth walk', 'Crouch next to a wall: Take cover', 'F near enemy: Silent takedown', 'F near cars/props: Plant timed explosive charge', 'V: Combat roll'],
    tree: [
      { id: 'stealth', name: 'Ghost Protocol', desc: '+3s stealth duration per rank.', max: 4, cost: 1, key: 'stealth', per: 3, branch: 'Infiltration' },
      { id: 'detect', name: 'Detection Resistance', desc: '-10% enemy detection range per rank.', max: 4, cost: 1, key: 'detect', per: 0.1, branch: 'Infiltration' },
      { id: 'gadget', name: 'Gadget Power', desc: '+20% shock and charge power per rank.', max: 5, cost: 1, key: 'gadget', per: 0.2, branch: 'Gadgets' },
      { id: 'takedown', name: 'Takedown Efficiency', desc: '+1.5m takedown range & cheaper takedowns per rank.', max: 3, cost: 1, key: 'takedown', per: 1.5, branch: 'Gadgets' },
      { id: 'ghoststep', name: 'Ghost Step', desc: 'UNLOCK: Stealth costs no energy while crouching.', max: 1, cost: 3, key: 'perk', per: 0, perk: 'ghoststep', branch: 'Infiltration' },
    ],
  },
};

export const GENERIC_STATS = [
  { key: 'hp', name: 'Armor Plating', desc: '+10% max health per rank', per: 0.1, max: 5, base: 150 },
  { key: 'energy', name: 'Energy Core', desc: '+10% max energy per rank', per: 0.1, max: 5, base: 150 },
  { key: 'damage', name: 'Combat Training', desc: '+8% damage per rank', per: 0.08, max: 5, base: 200 },
  { key: 'cd', name: 'Rapid Recovery', desc: '-6% ability cooldowns per rank', per: 0.06, max: 5, base: 200 },
  { key: 'move', name: 'Agility Training', desc: '+4% movement speed per rank', per: 0.04, max: 5, base: 150 },
  { key: 'ult', name: 'Ultimate Charge', desc: '+12% ultimate power & charge rate per rank', per: 0.12, max: 5, base: 250 },
] as const;

export interface HeroSave {
  level: number; xp: number; sp: number;
  tree: Record<string, number>;
  stats: Record<string, number>;
  perks: string[];
}
export const MAX_LEVEL = 20;
export const xpForLevel = (lv: number) => 90 + lv * 70;
export function newHeroSave(): HeroSave { return { level: 1, xp: 0, sp: 1, tree: {}, stats: {}, perks: [] }; }

/** Sum of all modifiers for a key (tree nodes + shop stat ranks). */
export function modOf(id: HeroId, hs: HeroSave, key: string): number {
  let v = 0;
  for (const n of HEROES[id].tree) if (n.key === key) v += (hs.tree[n.id] || 0) * n.per;
  const g = GENERIC_STATS.find((s) => s.key === key);
  if (g) v += (hs.stats[key] || 0) * g.per;
  return v;
}
export const levelDmg = (hs: HeroSave) => 1 + (hs.level - 1) * 0.035;
export const levelHp = (hs: HeroSave) => 1 + (hs.level - 1) * 0.04;
export function maxHpOf(id: HeroId, hs: HeroSave) { return Math.round(HEROES[id].hp * levelHp(hs) * (1 + modOf(id, hs, 'hp'))); }
export function maxEnergyOf(id: HeroId, hs: HeroSave) { return Math.round(HEROES[id].energy * (1 + modOf(id, hs, 'energy'))); }
export function upgradeSummary(id: HeroId, hs: HeroSave): string {
  let spent = 0, total = 0;
  for (const n of HEROES[id].tree) { spent += hs.tree[n.id] || 0; total += n.max; }
  for (const s of GENERIC_STATS) { spent += hs.stats[s.key] || 0; total += s.max; }
  return `${spent}/${total}`;
}
