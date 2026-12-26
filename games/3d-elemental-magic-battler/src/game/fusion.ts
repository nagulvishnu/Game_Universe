/* Data-driven fusion engine. Add a row to RECIPES to add a new element —
 * generation, spells, visuals, audio and codex placement are all derived. */
import { BASE_ELEMENTS } from './elements';
import type { ElementDef, Pattern, SpellParams, SpellSpec, StatusId } from './types';

interface Recipe {
  a: string; b: string; name: string; icon: string; color: string; color2: string;
  pattern: Pattern; dmg: number; p: SpellParams; spell: string; desc: string;
  status?: StatusId; secret?: boolean;
}

const r = (
  a: string, b: string, name: string, icon: string, color: string, color2: string,
  spell: string, pattern: Pattern, dmg: number, p: SpellParams, desc: string,
  status?: StatusId, secret?: boolean,
): Recipe => ({ a, b, name, icon, color, color2, spell, pattern, dmg, p, desc, status, secret });

const RECIPES: Recipe[] = [
  /* generation 1 */
  r('fire', 'water', 'Steam', '♨️', '#9cc6de', '#ff8a5c', 'Scalding Vapor', 'bolt', 26, { speed: 15, explode: 3.2, leave: 4 }, 'A vapor blast that leaves a scalding cloud.', 'weaken'),
  r('fire', 'earth', 'Magma', '🌋', '#ff4a0a', '#ffb000', 'Magma Comet', 'bolt', 34, { speed: 13, explode: 3, leave: 5, heavy: true, size: 1.7, kb: 8 }, 'Molten rock that erupts into a lava pool.', 'burn'),
  r('fire', 'wind', 'Inferno', '🔥', '#ff3b1f', '#ffe066', 'Inferno Vortex', 'tornado', 11, { radius: 2.8, duration: 4, pull: 6 }, 'A roaming pillar of flame.', 'burn'),
  r('water', 'earth', 'Mud', '🟤', '#8a6238', '#6fb6d6', 'Mire Burst', 'zone', 8, { radius: 3.8, duration: 5 }, 'A sucking bog that slows everything inside.', 'slow'),
  r('water', 'wind', 'Mist', '🌫️', '#cfe9f2', '#7fd8ff', 'Mist Surge', 'wave', 24, { speed: 11, radius: 4, kb: 9 }, 'A rolling fog bank that soaks all it covers.', 'wet'),
  r('water', 'ice', 'Glacier', '🧊', '#6fc6ff', '#e8fbff', 'Glacial Rise', 'spikes', 28, { count: 10, radius: 1.7, status: 'freeze', statusTime: 1.4, kb: 5 }, 'Walls of ancient ice burst from the floor.', 'freeze'),
  r('lightning', 'water', 'Plasma', '🔵', '#5ad1ff', '#ff6bf1', 'Plasma Core', 'bolt', 32, { speed: 17, explode: 2.8, chain: 3, size: 1.5 }, 'Charged liquid that arcs to every nearby foe.', 'paralyze'),
  r('earth', 'wind', 'Sand', '🏜️', '#f0c878', '#fff0c0', 'Sandstorm', 'tornado', 9, { radius: 3.6, duration: 4.5, pull: 3 }, 'A blinding storm that grinds and slows.', 'weaken'),
  r('nature', 'water', 'Life', '🌱', '#6dffb0', '#e9ffd0', 'Wellspring', 'nova', 22, { radius: 4.8, kb: 7 }, 'Damages foes and restores the caster.'),
  r('light', 'shadow', 'Twilight', '🌘', '#b48cff', '#ffd9a0', 'Twilight Rend', 'beam', 33, { radius: 1.5 }, 'A blade of dusk that cuts across the arena.', 'weaken'),
  r('metal', 'lightning', 'Magnetism', '🧲', '#ff5470', '#5ac8ff', 'Magnetic Snare', 'zone', 9, { radius: 4, duration: 3.5, pull: 10 }, 'A polar field that drags foes to its heart.', 'paralyze'),
  r('poison', 'nature', 'Toxic Bloom', '🌺', '#c8ff3a', '#ff4fb0', 'Bloom Trap', 'trap', 32, { radius: 3.4, duration: 9, leave: 5 }, 'A lurking blossom that detonates into venom.', 'poison'),
  r('crystal', 'light', 'Prism', '🔷', '#ffffff', '#7df0ff', 'Prismatic Fan', 'spread', 13, { count: 7, angle: 1.2, speed: 24, pierce: true }, 'Splits light into seven cutting rays.'),
  r('gravity', 'arcane', 'Astral Force', '🌌', '#8f7bff', '#ffffff', 'Falling Stars', 'strike', 18, { count: 5, radius: 2.5 }, 'Calls astral bodies down upon foes.'),
  r('time', 'lightning', 'Chrono Spark', '⏱️', '#fff07a', '#5fffe0', 'Chrono Volley', 'volley', 10, { count: 6, speed: 30, angle: 0.25, chain: 1 }, 'Echoing bolts fired across split seconds.', 'timeslow'),
  r('sound', 'wind', 'Sonic Cyclone', '🌀', '#ff9ae8', '#a8fff0', 'Screaming Gyre', 'tornado', 11, { radius: 3, duration: 4, pull: 8 }, 'A howling vortex that shakes the bones.'),
  r('fire', 'metal', 'Molten Steel', '⚒️', '#ff8a30', '#dfe8ff', 'Forge Blades', 'spread', 15, { count: 5, angle: 0.7, speed: 21, pierce: true }, 'White-hot blades that sear through armor.', 'burn'),
  r('ice', 'shadow', 'Black Frost', '🖤', '#5a78ff', '#1b0b3a', 'Night Freeze', 'nova', 28, { radius: 5, status: 'freeze', statusTime: 1.6 }, 'A freezing darkness.', 'freeze'),
  r('earth', 'crystal', 'Geode', '🪩', '#c78bff', '#ffdca0', 'Geode Break', 'eruption', 18, { count: 4, radius: 2.5 }, 'Crystals burst from splitting stone.'),
  r('sound', 'arcane', 'Harmony', '🎼', '#ffb3ff', '#9fe0ff', 'Grand Chord', 'wave', 30, { speed: 15, radius: 4, kb: 11 }, 'A resonant wall of music.'),

  /* generation 2 */
  r('magma', 'lightning', 'Volcanic Plasma', '☄️', '#ff5a3c', '#8fd0ff', 'Magma Eruption', 'eruption', 25, { count: 6, radius: 3, leave: 5, chain: 2 }, 'Charged lava fountains across the arena.', 'burn'),
  r('steam', 'lightning', 'Storm Cloud', '⛈️', '#8a9ac8', '#fff36b', 'Stormhead', 'strike', 20, { count: 6, radius: 2.4, chain: 1, status: 'wet' }, 'A thunderhead that hunts its prey.', 'paralyze'),
  r('ice', 'wind', 'Blizzard', '🌨️', '#d8f4ff', '#7ab8ff', 'Whiteout', 'zone', 11, { radius: 5.2, duration: 5 }, 'A vast freezing storm.', 'freeze'),
  r('sand', 'fire', 'Glass', '🪟', '#bfffee', '#ffb060', 'Glass Shatter', 'spread', 14, { count: 9, angle: 1.6, speed: 24, pierce: true }, 'A scything fan of molten glass.'),
  r('life', 'light', 'Sacred Life', '🕊️', '#fff8c0', '#7dffb0', 'Sanctuary', 'nova', 34, { radius: 5.5, kb: 10 }, 'Holy vitality: smites foes, mends the caster.'),
  r('shadow', 'poison', 'Corruption', '🦠', '#a020c0', '#a8ff20', 'Blight Zone', 'zone', 14, { radius: 4.2, duration: 5.5, pull: 2 }, 'Spreading rot that weakens and withers.', 'poison'),
  r('magnetism', 'metal', 'Magnetic Storm', '🌩️', '#ff6a8a', '#c8d8ff', 'Iron Tempest', 'bladestorm', 13, { count: 14, radius: 4.5, duration: 5, pull: 5 }, 'Orbiting iron shreds all who near.', 'paralyze'),
  r('inferno', 'wind', 'Solar Cyclone', '🌞', '#ffb000', '#fff6c0', 'Solar Gyre', 'tornado', 17, { radius: 4, duration: 4.5, pull: 9 }, 'A sun-hot cyclone.', 'burn'),
  r('prism', 'arcane', 'Spectrum', '🌈', '#ff6ad5', '#6affd0', 'Spectral Barrage', 'volley', 12, { count: 14, speed: 22, homing: 2.5, angle: 2.2, explode: 1.5 }, 'Every color of magic at once.'),
  r('gravity', 'time', 'Singularity', '⚫', '#3a1c8a', '#ffb84a', 'Event Horizon', 'singularity', 72, { radius: 8, duration: 3, pull: 13 }, 'Space and time collapse, then implode.', 'timeslow'),
  r('glacier', 'crystal', 'Frozen Prism', '💠', '#a0f0ff', '#ffc8ff', 'Prism Cataclysm', 'eruption', 24, { count: 7, radius: 3, status: 'freeze', statusTime: 1.6 }, 'Refracting ice that imprisons.', 'freeze'),
  r('astral force', 'light', 'Starfire', '🌟', '#fff1b0', '#ff8a50', 'Supernova Ray', 'strike', 52, { count: 3, radius: 3.6, kb: 9 }, 'The light of a dying star.', 'burn'),
  r('mud', 'nature', 'Swamp', '🐸', '#6a8a30', '#c8ff70', 'Devouring Mire', 'zone', 12, { radius: 4.6, duration: 6, pull: 4 }, 'Living marsh that drags prey under.', 'root'),

  /* generation 3 */
  r('plasma', 'storm cloud', 'Tempest Core', '🌪️', '#6ae0ff', '#ffef5a', 'Eye of the Tempest', 'tornado', 20, { radius: 4.4, duration: 5, pull: 10, chain: 2 }, 'A living hurricane of lightning.', 'paralyze'),
  r('blizzard', 'shadow', 'Absolute Zero', '🥶', '#c0e8ff', '#4a2aa0', 'Zero Point', 'singularity', 70, { radius: 7, duration: 2.5, pull: 8, status: 'freeze', statusTime: 2 }, 'All motion ends.', 'freeze'),
  r('volcanic plasma', 'gravity', 'Core Collapse', '💥', '#ff3060', '#ffc040', 'Planet Heart', 'strike', 80, { count: 1, radius: 6, leave: 6, kb: 14 }, 'The heart of a world, dropped from above.', 'burn'),
  r('corruption', 'time', 'Entropy', '🥀', '#705080', '#c0ff90', 'Heat Death', 'zone', 18, { radius: 5.5, duration: 5, pull: 5 }, 'Decay accelerated a thousandfold.', 'timeslow'),
  r('sacred life', 'spectrum', 'Aurora', '🎆', '#7affc8', '#c88aff', 'Aurora Veil', 'eruption', 26, { count: 8, radius: 3 }, 'Curtains of living light.'),

  /* generation 4+ : legendary & secret */
  r('tempest core', 'singularity', 'Cataclysm', '🌠', '#ff7a40', '#8a60ff', 'World Ender', 'strike', 42, { count: 8, radius: 3.6, chain: 3, leave: 4 }, 'Legendary. The sky itself breaks.', 'paralyze', true),
  r('absolute zero', 'starfire', 'Genesis', '✨', '#ffffff', '#ffc0f0', 'First Light', 'singularity', 110, { radius: 9, duration: 3.2, pull: 14 }, 'Legendary. The fire and stillness before creation.', 'burn', true),
  r('cataclysm', 'genesis', 'Elemental Chaos', '👑', '#ff30a0', '#40ffff', 'Pure Chaos', 'eruption', 40, { count: 12, radius: 3.8, chain: 3, leave: 5, kb: 14 }, 'The secret eighteenth heaven of magic.', 'timeslow', true),
];

export const ELEMENTS: Record<string, ElementDef> = {};
for (const e of BASE_ELEMENTS) ELEMENTS[e.id] = e;

const key = (a: string, b: string) => [a, b].sort().join('+');
const RECIPE_MAP: Record<string, string> = {};

function buildFusion(rc: Recipe): ElementDef {
  const A = ELEMENTS[rc.a], B = ELEMENTS[rc.b];
  if (!A || !B) throw new Error(`Bad recipe ${rc.name}`);
  const gen = Math.max(A.gen, B.gen) + 1;
  const boost = 1 + Math.min(gen, 5) * 0.035;
  const styles = [...new Set([A.styles[0], B.styles[0], ...A.styles.slice(1), ...B.styles.slice(1)])].slice(0, 3);
  const derive = (s: SpellSpec, label: string): SpellSpec => ({
    ...s, name: label, dmg: Math.round(s.dmg * boost),
    p: { ...s.p, status: s.p?.status ?? rc.status, statusTime: s.p?.statusTime },
  });
  const noun = (s: string) => s.split(' ').slice(-1)[0];
  const status = rc.status;
  return {
    id: rc.name.toLowerCase(), name: rc.name, icon: rc.icon, gen, parents: [rc.a, rc.b],
    color: rc.color, color2: rc.color2, styles, status, desc: rc.desc, secret: rc.secret,
    primary: derive(A.primary, `${rc.name} ${noun(B.primary.name)}`),
    secondary: derive(B.secondary, `${rc.name} ${noun(B.secondary.name)}`),
    special: derive(A.special, `${rc.name} ${noun(A.special.name)}`),
    ultimate: derive(B.ultimate, `${rc.name} ${noun(B.ultimate.name)}`),
    fusion: { name: rc.spell, pattern: rc.pattern, dmg: rc.dmg, mana: 28 + Math.min(gen, 4) * 3, cd: 6 + Math.min(gen, 4) * 0.8, p: { ...rc.p, status: rc.p.status ?? status } },
  };
}

for (const rc of RECIPES) {
  const el = buildFusion(rc);
  ELEMENTS[el.id] = el;
  RECIPE_MAP[key(rc.a, rc.b)] = el.id;
}

export const ALL_ELEMENTS: ElementDef[] = Object.values(ELEMENTS);
export const FUSION_COUNT = RECIPES.length;

export const el = (id: string): ElementDef => ELEMENTS[id] ?? ELEMENTS.fire;

export function resolveFusion(a: string, b: string): ElementDef | null {
  const id = RECIPE_MAP[key(a, b)];
  return id ? ELEMENTS[id] : null;
}

/** Recipe not in the registry: a two-element burst with no discovery. */
export function unstableFusion(a: string, b: string): { element: ElementDef; spell: SpellSpec } {
  const A = el(a), B = el(b);
  const element: ElementDef = {
    ...A, id: `unstable:${a}+${b}`, name: 'Unstable Reaction', color2: B.color,
    styles: [A.styles[0], B.styles[0]], status: A.status ?? B.status,
  };
  ELEMENTS[element.id] ??= element;
  return { element, spell: { name: `${A.name}–${B.name} Burst`, pattern: 'bolt', dmg: 21, mana: 24, cd: 5, p: { speed: 18, explode: 2.6, size: 1.4, status: element.status } } };
}
