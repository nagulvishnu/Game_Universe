import type { BaseId, ElementDef, SpellDef, SpellKind, SpellSlot, StatusId } from "./types";

export const SPELLS: Record<string, SpellDef> = {};
export const ELEMENTS: Record<string, ElementDef> = {};
export const BASE_IDS: BaseId[] = [
  "fire", "water", "earth", "wind", "lightning", "ice", "nature", "metal",
  "light", "shadow", "sound", "poison", "crystal", "gravity", "time", "arcane",
];

const KIND_DEFAULT: Record<SpellKind, { anim: SpellDef["anim"]; windup: number }> = {
  bolt: { anim: "throw", windup: 0.12 },
  volley: { anim: "push", windup: 0.2 },
  beam: { anim: "push", windup: 0.3 },
  wave: { anim: "push", windup: 0.22 },
  nova: { anim: "slam", windup: 0.3 },
  zone: { anim: "raise", windup: 0.3 },
  strike: { anim: "raise", windup: 0.32 },
  rain: { anim: "raise", windup: 0.5 },
  shield: { anim: "raise", windup: 0.18 },
  spikes: { anim: "slam", windup: 0.25 },
  chain: { anim: "throw", windup: 0.18 },
  wall: { anim: "slam", windup: 0.25 },
  melee: { anim: "throw", windup: 0.25 },
};

type Opt = Partial<SpellDef>;
export function mkSpell(elem: string, slot: SpellSlot, name: string, kind: SpellKind, cost: number, cd: number, dmg: number, o: Opt = {}): SpellDef {
  const d = KIND_DEFAULT[kind];
  const ult = slot === "ultimate" || slot === "fusion";
  const s: SpellDef = {
    id: `${elem}_${slot}`, elem, name, slot, kind, cost, cd, dmg,
    anim: d.anim, windup: ult ? Math.max(d.windup, slot === "ultimate" ? 0.7 : 0.62) : d.windup,
    ...o,
  };
  if (ult && !o.anim) s.anim = "raise";
  SPELLS[s.id] = s;
  return s;
}

interface BaseSpec {
  id: BaseId; name: string; icon: string; color: string; color2: string; dtype: string; status: StatusId; desc: string;
  p: (e: string) => SpellDef; s: (e: string) => SpellDef; sp: (e: string) => SpellDef; u: (e: string) => SpellDef;
}

const st = (id: StatusId, dur: number, chance = 1, power = 1) => ({ id, dur, chance, power });

const BASES: BaseSpec[] = [
  {
    id: "fire", name: "Fire", icon: "🔥", color: "#ff5a1f", color2: "#ffd23f", dtype: "Burn", status: "burn",
    desc: "Ravenous flame. Burns targets over time, melts ice and boils the soaked.",
    p: (e) => mkSpell(e, "primary", "Fireball", "bolt", 7, 0.45, 14, { speed: 20, radius: 0.5, aoe: 1.8, life: 2, status: st("burn", 2.5, 0.35), shake: 0.15 }),
    s: (e) => mkSpell(e, "secondary", "Flame Wave", "wave", 20, 4, 26, { speed: 14, width: 5.5, life: 0.95, status: st("burn", 3, 0.8), charge: true, shake: 0.25 }),
    sp: (e) => mkSpell(e, "special", "Fire Explosion", "nova", 28, 9, 40, { radius: 5.5, knock: 12, status: st("burn", 3.5, 1), shake: 0.5 }),
    u: (e) => mkSpell(e, "ultimate", "Meteor Shower", "rain", 70, 32, 38, { count: 7, radius: 2.7, area: 6.5, delay: 0.9, stagger: 0.22, sky: "fall", residue: "fire", status: st("burn", 4, 1), shake: 0.5 }),
  },
  {
    id: "water", name: "Water", icon: "💧", color: "#2f9bff", color2: "#a8e8ff", dtype: "Hydro", status: "soaked",
    desc: "Fluid and relentless. Soaks foes, extinguishing flames and conducting lightning.",
    p: (e) => mkSpell(e, "primary", "Water Orb", "bolt", 7, 0.45, 13, { speed: 17, radius: 0.55, homing: 1.3, aoe: 1.6, life: 2.2, status: st("soaked", 5, 1), shake: 0.1 }),
    s: (e) => mkSpell(e, "secondary", "Water Spear", "bolt", 18, 3.2, 30, { speed: 36, radius: 0.45, pierce: true, life: 1.4, status: st("soaked", 5, 1), charge: true, knock: 6 }),
    sp: (e) => mkSpell(e, "special", "Water Wave", "wave", 26, 8, 28, { speed: 12, width: 8, life: 1.1, knock: 16, status: st("soaked", 6, 1), shake: 0.3 }),
    u: (e) => mkSpell(e, "ultimate", "Tidal Explosion", "nova", 70, 30, 72, { radius: 9.5, knock: 24, status: st("soaked", 8, 1), shake: 0.8 }),
  },
  {
    id: "earth", name: "Earth", icon: "🪨", color: "#a87a45", color2: "#e3c79a", dtype: "Impact", status: "slow",
    desc: "Heavy and unyielding. Boulders crush projectiles and shatter frozen foes.",
    p: (e) => mkSpell(e, "primary", "Rock Shot", "bolt", 8, 0.55, 16, { speed: 16, radius: 0.6, aoe: 1.3, knock: 4, clash: 2, life: 2.2, shake: 0.2 }),
    s: (e) => mkSpell(e, "secondary", "Earth Spike", "spikes", 20, 4, 24, { count: 7, range: 14, stagger: 0.06, radius: 1.4, knock: 6, stun: 0.5, charge: true, status: st("slow", 2, 0.7) }),
    sp: (e) => mkSpell(e, "special", "Ground Slam", "nova", 28, 9, 38, { radius: 5.2, knock: 11, stun: 0.7, status: st("slow", 3, 1), shake: 0.7 }),
    u: (e) => mkSpell(e, "ultimate", "Boulder Barrage", "rain", 70, 30, 38, { count: 9, radius: 2.5, area: 7, delay: 0.85, stagger: 0.2, sky: "fall", stun: 0.6, shake: 0.5 }),
  },
  {
    id: "wind", name: "Wind", icon: "🌪️", color: "#9ef0d0", color2: "#ffffff", dtype: "Aero", status: "slow",
    desc: "Swift and sweeping. Fans flames and poison clouds, bends the battlefield.",
    p: (e) => mkSpell(e, "primary", "Wind Blade", "bolt", 6, 0.35, 11, { speed: 30, radius: 0.5, pierce: true, knock: 3, life: 1.2 }),
    s: (e) => mkSpell(e, "secondary", "Gale Burst", "volley", 18, 3.5, 11, { count: 5, spread: 38, speed: 25, knock: 7, life: 1.2, charge: true }),
    sp: (e) => mkSpell(e, "special", "Tornado", "zone", 28, 9, 7, { at: "target", dur: 4.5, radius: 3.2, pull: 13, tick: 0.3, drift: 2.2, knock: 3, status: st("slow", 1.5, 0.8) }),
    u: (e) => mkSpell(e, "ultimate", "Cyclone Burst", "zone", 70, 30, 4, { at: "self", dur: 1.0, radius: 9, pull: 22, tick: 0.25, endDmg: 62, endRadius: 8.5, knock: 30, shake: 0.9 }),
  },
  {
    id: "lightning", name: "Lightning", icon: "⚡", color: "#ffe94d", color2: "#8fd4ff", dtype: "Shock", status: "paralyze",
    desc: "Fast and shocking. Paralyzes foes and ravages the soaked.",
    p: (e) => mkSpell(e, "primary", "Electric Bolt", "bolt", 7, 0.4, 12, { speed: 40, radius: 0.45, life: 0.9, status: st("paralyze", 0.5, 0.18) }),
    s: (e) => mkSpell(e, "secondary", "Chain Lightning", "chain", 20, 3.5, 22, { jumps: 4, range: 11, status: st("paralyze", 0.7, 0.45), charge: true, shake: 0.2 }),
    sp: (e) => mkSpell(e, "special", "Thunder Strike", "strike", 28, 8, 48, { radius: 2.6, delay: 0.75, sky: "bolt", status: st("paralyze", 1, 0.9), shake: 0.6 }),
    u: (e) => mkSpell(e, "ultimate", "Lightning Storm", "rain", 70, 30, 30, { count: 14, radius: 2.1, area: 8, delay: 0.7, stagger: 0.14, sky: "bolt", status: st("paralyze", 0.8, 0.5), shake: 0.5 }),
  },
  {
    id: "ice", name: "Ice", icon: "❄️", color: "#8fe3ff", color2: "#ffffff", dtype: "Frost", status: "freeze",
    desc: "Cold precision. Slows and freezes — frozen foes shatter under heavy blows.",
    p: (e) => mkSpell(e, "primary", "Ice Shard", "bolt", 7, 0.5, 13, { speed: 24, radius: 0.45, life: 1.6, status: st("slow", 2, 1) }),
    s: (e) => mkSpell(e, "secondary", "Frozen Spear", "bolt", 18, 4, 28, { speed: 32, radius: 0.5, pierce: true, life: 1.5, status: st("freeze", 1.2, 0.65), charge: true }),
    sp: (e) => mkSpell(e, "special", "Ice Explosion", "nova", 28, 9, 36, { radius: 5.2, status: st("freeze", 1.4, 1), shake: 0.5 }),
    u: (e) => mkSpell(e, "ultimate", "Blizzard", "zone", 70, 32, 9, { at: "target", dur: 6, radius: 8, tick: 0.4, slow: 0.5, status: st("freeze", 1, 0.2), shake: 0.3 }),
  },
  {
    id: "nature", name: "Nature", icon: "🌿", color: "#4ccf5a", color2: "#c2f26b", dtype: "Verdant", status: "root",
    desc: "Living growth. Entangles enemies and festers with poison.",
    p: (e) => mkSpell(e, "primary", "Thorn Shot", "volley", 7, 0.5, 6, { count: 3, spread: 12, speed: 24, radius: 0.35, life: 1.4, status: st("poison", 4, 0.3) }),
    s: (e) => mkSpell(e, "secondary", "Vine Attack", "spikes", 18, 3.5, 20, { count: 6, range: 12, stagger: 0.07, radius: 1.3, status: st("root", 1.4, 1), charge: true }),
    sp: (e) => mkSpell(e, "special", "Root Trap", "zone", 26, 9, 5, { at: "target", dur: 5, radius: 3.4, tick: 0.5, status: st("root", 1.2, 1) }),
    u: (e) => mkSpell(e, "ultimate", "Nature Eruption", "rain", 70, 30, 34, { count: 10, radius: 2.3, area: 7.5, delay: 0.8, stagger: 0.16, sky: "erupt", status: st("root", 1.8, 1), shake: 0.4 }),
  },
  {
    id: "metal", name: "Metal", icon: "⚙️", color: "#c4ccd6", color2: "#ffd9a0", dtype: "Pierce", status: "slow",
    desc: "Dense and precise. Pierces, reflects and slices through defenses.",
    p: (e) => mkSpell(e, "primary", "Steel Shard", "bolt", 8, 0.55, 17, { speed: 26, radius: 0.5, clash: 3, life: 1.6, knock: 3 }),
    s: (e) => mkSpell(e, "secondary", "Piercing Blades", "volley", 18, 3.5, 12, { count: 4, spread: 22, speed: 34, pierce: true, radius: 0.4, life: 1.2, charge: true }),
    sp: (e) => mkSpell(e, "special", "Metal Shield", "shield", 25, 10, 0, { shield: 70, dur: 5, reflect: true }),
    u: (e) => mkSpell(e, "ultimate", "Blade Storm", "zone", 70, 30, 11, { at: "self", follow: true, dur: 4, radius: 4.4, tick: 0.2, knock: 4, blocks: true, shake: 0.3 }),
  },
  {
    id: "light", name: "Light", icon: "✨", color: "#fff3b0", color2: "#ffffff", dtype: "Radiant", status: "weaken",
    desc: "Pure radiance. Blinding speed, healing bursts and judgment from above.",
    p: (e) => mkSpell(e, "primary", "Radiant Bolt", "bolt", 6, 0.4, 12, { speed: 36, radius: 0.45, life: 1, status: st("weaken", 2, 0.2) }),
    s: (e) => mkSpell(e, "secondary", "Light Beam", "beam", 20, 4, 30, { range: 22, width: 1.1, dur: 0.6, tick: 0.1, charge: true, status: st("weaken", 3, 0.6) }),
    sp: (e) => mkSpell(e, "special", "Holy Burst", "nova", 28, 9, 34, { radius: 5.2, knock: 8, heal: 20, shake: 0.4 }),
    u: (e) => mkSpell(e, "ultimate", "Celestial Ray", "strike", 75, 33, 115, { radius: 3.6, delay: 1.05, sky: "pillar", status: st("weaken", 4, 1), shake: 1 }),
  },
  {
    id: "shadow", name: "Shadow", icon: "🌑", color: "#8a3cff", color2: "#1a0830", dtype: "Dark", status: "weaken",
    desc: "Creeping darkness. Saps strength and drags foes into the void.",
    p: (e) => mkSpell(e, "primary", "Dark Bolt", "bolt", 7, 0.5, 14, { speed: 18, radius: 0.55, homing: 0.7, aoe: 1.5, life: 2.4, status: st("weaken", 3, 0.5) }),
    s: (e) => mkSpell(e, "secondary", "Shadow Slash", "wave", 18, 3.5, 26, { speed: 24, width: 4.8, life: 0.45, knock: 5, status: st("weaken", 4, 1), charge: true }),
    sp: (e) => mkSpell(e, "special", "Shadow Explosion", "nova", 28, 9, 38, { radius: 5.4, knock: 7, status: st("weaken", 5, 1), shake: 0.5 }),
    u: (e) => mkSpell(e, "ultimate", "Dark Vortex", "zone", 70, 32, 6, { at: "target", dur: 3.2, radius: 7.5, pull: 17, tick: 0.3, endDmg: 72, endRadius: 6.5, status: st("weaken", 5, 1), shake: 0.7 }),
  },
  {
    id: "sound", name: "Sound", icon: "🔊", color: "#ff8fe0", color2: "#ffffff", dtype: "Sonic", status: "paralyze",
    desc: "Resonant force. Staggers, shatters frozen foes and ignores cover.",
    p: (e) => mkSpell(e, "primary", "Sonic Bolt", "bolt", 6, 0.4, 11, { speed: 40, radius: 0.5, knock: 5, clash: 1, life: 1 }),
    s: (e) => mkSpell(e, "secondary", "Shockwave", "wave", 18, 3.5, 24, { speed: 24, width: 6.5, life: 0.5, knock: 13, stun: 0.45, charge: true }),
    sp: (e) => mkSpell(e, "special", "Resonance Burst", "nova", 26, 9, 32, { radius: 5.6, stun: 1.0, status: st("paralyze", 0.6, 0.6), shake: 0.5 }),
    u: (e) => mkSpell(e, "ultimate", "Sonic Explosion", "nova", 70, 30, 72, { radius: 10.5, knock: 28, stun: 1.2, status: st("paralyze", 1, 0.8), shake: 1 }),
  },
  {
    id: "poison", name: "Poison", icon: "☠️", color: "#9cff2e", color2: "#5a2c8c", dtype: "Toxic", status: "poison",
    desc: "Virulent decay. Stacking venom that lingers in the air.",
    p: (e) => mkSpell(e, "primary", "Toxic Bolt", "bolt", 7, 0.5, 10, { speed: 17, radius: 0.55, aoe: 1.5, life: 2.2, status: st("poison", 5, 1) }),
    s: (e) => mkSpell(e, "secondary", "Poison Cloud", "zone", 20, 6, 5, { at: "target", dur: 6, radius: 4, tick: 0.5, status: st("poison", 4, 1), charge: true }),
    sp: (e) => mkSpell(e, "special", "Toxic Explosion", "nova", 28, 9, 30, { radius: 5.2, residue: "poison", status: st("poison", 6, 1), shake: 0.4 }),
    u: (e) => mkSpell(e, "ultimate", "Venom Eruption", "rain", 70, 30, 30, { count: 9, radius: 2.4, area: 7, delay: 0.8, stagger: 0.18, sky: "erupt", residue: "poison", status: st("poison", 7, 1), shake: 0.4 }),
  },
  {
    id: "crystal", name: "Crystal", icon: "💎", color: "#ff6bf0", color2: "#6bf0ff", dtype: "Prismatic", status: "slow",
    desc: "Brilliant geometry. Splintering shards and refracting barriers.",
    p: (e) => mkSpell(e, "primary", "Crystal Shard", "bolt", 8, 0.5, 15, { speed: 26, radius: 0.5, aoe: 1.6, life: 1.6, status: st("slow", 1.5, 0.5) }),
    s: (e) => mkSpell(e, "secondary", "Crystal Spear", "bolt", 18, 3.5, 30, { speed: 38, radius: 0.5, pierce: true, life: 1.4, knock: 4, charge: true }),
    sp: (e) => mkSpell(e, "special", "Crystal Barrier", "wall", 24, 9, 0, { dur: 5, wallHp: 4, shield: 25, radius: 2.8 }),
    u: (e) => mkSpell(e, "ultimate", "Crystal Explosion", "nova", 70, 30, 70, { radius: 8.5, knock: 14, status: st("slow", 3, 1), shake: 0.9 }),
  },
  {
    id: "gravity", name: "Gravity", icon: "🌀", color: "#6a4cff", color2: "#000000", dtype: "Gravitic", status: "slow",
    desc: "Crushing mass. Bends space, pulling foes and projectiles inward.",
    p: (e) => mkSpell(e, "primary", "Gravity Orb", "bolt", 8, 0.6, 12, { speed: 11, radius: 0.65, pull: 7, aoe: 2.6, life: 2.6, status: st("slow", 2, 0.6) }),
    s: (e) => mkSpell(e, "secondary", "Pulling Field", "zone", 20, 5, 4, { at: "target", dur: 3.2, radius: 5.2, pull: 13, tick: 0.5, charge: true }),
    sp: (e) => mkSpell(e, "special", "Gravity Crush", "strike", 28, 9, 44, { radius: 3.3, delay: 0.55, sky: "crush", stun: 0.8, status: st("slow", 3, 1), shake: 0.7 }),
    u: (e) => mkSpell(e, "ultimate", "Singularity", "zone", 75, 34, 5, { at: "target", dur: 2.8, radius: 8.5, pull: 23, tick: 0.3, endDmg: 88, endRadius: 6.8, shake: 1 }),
  },
  {
    id: "time", name: "Time", icon: "⏳", color: "#ffd36b", color2: "#6bffe8", dtype: "Temporal", status: "slow",
    desc: "Stretch and fracture moments. Slows foes and projectiles, quickens you.",
    p: (e) => mkSpell(e, "primary", "Temporal Bolt", "bolt", 8, 0.5, 12, { speed: 20, radius: 0.55, life: 2, status: st("slow", 3, 1, 1.5) }),
    s: (e) => mkSpell(e, "secondary", "Time Slow Field", "zone", 20, 6, 3, { at: "target", dur: 5, radius: 5.2, tick: 0.6, slow: 0.4, status: st("slow", 2, 1), charge: true }),
    sp: (e) => mkSpell(e, "special", "Temporal Burst", "nova", 26, 9, 30, { radius: 5.4, haste: 3.5, status: st("slow", 3, 1), shake: 0.4 }),
    u: (e) => mkSpell(e, "ultimate", "Time Distortion", "zone", 70, 34, 3, { at: "self", dur: 6, radius: 11, tick: 0.6, slow: 0.3, haste: 6, status: st("slow", 2, 1), shake: 0.4 }),
  },
  {
    id: "arcane", name: "Arcane", icon: "🔮", color: "#c04dff", color2: "#ff8cf5", dtype: "Mystic", status: "weaken",
    desc: "Raw magic, unaligned and versatile. Homing bolts, beams and eruptions.",
    p: (e) => mkSpell(e, "primary", "Arcane Bolt", "bolt", 7, 0.4, 13, { speed: 22, radius: 0.45, homing: 2.4, life: 2.2 }),
    s: (e) => mkSpell(e, "secondary", "Magic Beam", "beam", 20, 4, 34, { range: 22, width: 1.2, dur: 0.7, tick: 0.1, charge: true }),
    sp: (e) => mkSpell(e, "special", "Arcane Explosion", "nova", 28, 9, 40, { radius: 5.6, knock: 9, shake: 0.5 }),
    u: (e) => mkSpell(e, "ultimate", "Arcane Eruption", "rain", 70, 30, 36, { count: 10, radius: 2.4, area: 7.5, delay: 0.8, stagger: 0.15, sky: "erupt", shake: 0.5 }),
  },
];

for (const b of BASES) {
  const sp = {
    primary: b.p(b.id).id, secondary: b.s(b.id).id, special: b.sp(b.id).id, ultimate: b.u(b.id).id,
  };
  ELEMENTS[b.id] = {
    id: b.id, name: b.name, gen: 0, icon: b.icon, desc: b.desc, dtype: b.dtype, color: b.color, color2: b.color2,
    vis: { a: b.id, c1: b.color, c2: b.color2 }, tags: [b.id], status: b.status, spells: sp,
  };
}

export function getElement(id: string): ElementDef {
  return ELEMENTS[id] ?? ELEMENTS.arcane;
}
export function getSpell(id: string): SpellDef {
  return SPELLS[id];
}
export function elemSpell(elemId: string, slot: "primary" | "secondary" | "special" | "ultimate"): SpellDef {
  return SPELLS[getElement(elemId).spells[slot]];
}

/** Opposing weaknesses used for AI elementals. */
export const WEAK_TO: Record<string, string[]> = {
  fire: ["water", "ice"], water: ["lightning", "nature"], earth: ["wind", "nature"], wind: ["earth", "lightning"],
  lightning: ["earth", "metal"], ice: ["fire", "metal"], nature: ["fire", "poison"], metal: ["lightning", "water"],
  light: ["shadow"], shadow: ["light"], sound: ["earth"], poison: ["light", "fire"], crystal: ["sound"],
  gravity: ["time"], time: ["gravity"], arcane: ["shadow"],
};
