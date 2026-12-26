export type ElementId = "fire" | "ice" | "lightning" | "wind" | "shadow" | "light";
export type WeaponId = "sword" | "daggers" | "greatsword" | "spear" | "bow" | "pistols" | "staff";

export const ELEMENTS: Record<ElementId, { name: string; color: number; css: string; imbue: string }> = {
  fire: { name: "Fire", color: 0xff6a2a, css: "#ff7a3d", imbue: "Hits ignite foes." },
  ice: { name: "Ice", color: 0x7fd8ff, css: "#8fe0ff", imbue: "Hits chill; chilled foes can be shattered." },
  lightning: { name: "Lightning", color: 0xc9a6ff, css: "#c9a6ff", imbue: "Hits arc to nearby foes." },
  wind: { name: "Wind", color: 0x8dffc4, css: "#8dffc4", imbue: "Hits release cutting gusts." },
  shadow: { name: "Shadow", color: 0x8a4dff, css: "#a678ff", imbue: "Hits restore health." },
  light: { name: "Light", color: 0xfff1a8, css: "#fff1a8", imbue: "Hits restore mana and add stagger." },
};
export const ELEMENT_IDS = Object.keys(ELEMENTS) as ElementId[];

export type SwingKind = "slashR" | "slashL" | "overhead" | "thrust" | "spin" | "shoot" | "dual" | "cast";

export interface Attack {
  swing: SwingKind;
  dur: number; // total seconds
  hitAt: number; // fraction of dur
  mult: number;
  range: number;
  arc: number; // radians
  stagger: number;
  knock: number;
  hitstop: number;
  lunge?: number;
  projectile?: { speed: number; count: number; spread: number; radius: number; pierce?: boolean; splash?: number };
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  desc: string;
  power: number;
  crit: number;
  color: number;
  light: Attack[];
  heavy: Attack;
  charged: Attack;
  special: Attack & { name: string; cooldown: number; stamina: number };
  sound: "blade" | "dagger" | "heavy" | "spear" | "bow" | "gun" | "magic";
}

const a = (swing: SwingKind, dur: number, mult: number, range: number, arc: number, stagger: number, knock: number, hitstop: number, extra: Partial<Attack> = {}): Attack => ({
  swing, dur, hitAt: 0.45, mult, range, arc, stagger, knock, hitstop, ...extra,
});
const shot = (speed: number, count = 1, spread = 0, radius = 0.35, pierce = false, splash = 0) => ({ projectile: { speed, count, spread, radius, pierce, splash } });

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: "sword", name: "Sword", desc: "Balanced combos and quick slashes. Forgiving and reliable.", power: 1, crit: 0.02, color: 0xcfe8ff, sound: "blade",
    light: [a("slashR", 0.38, 1, 2.8, 2.2, 8, 2, 0.04, { lunge: 3 }), a("slashL", 0.36, 1.1, 2.8, 2.2, 8, 2, 0.04, { lunge: 3 }), a("thrust", 0.4, 1.2, 3.3, 1, 10, 3, 0.05, { lunge: 5 }), a("spin", 0.55, 1.7, 3.2, 6.3, 18, 6, 0.09, { lunge: 2 })],
    heavy: a("overhead", 0.75, 2.3, 3.2, 1.8, 28, 7, 0.11, { lunge: 3 }),
    charged: a("spin", 0.8, 3.6, 4.2, 6.3, 45, 10, 0.16),
    special: { ...a("thrust", 0.55, 2.8, 4, 1.4, 30, 8, 0.12, { lunge: 16 }), name: "Comet Rush", cooldown: 6, stamina: 20 },
  },
  daggers: {
    id: "daggers", name: "Dual Daggers", desc: "Rapid strikes and mobility. High critical rate, short reach.", power: 0.66, crit: 0.14, color: 0x9affd0, sound: "dagger",
    light: [a("slashR", 0.22, 0.9, 2.2, 1.8, 4, 0.5, 0.02, { lunge: 4 }), a("slashL", 0.2, 0.9, 2.2, 1.8, 4, 0.5, 0.02, { lunge: 4 }), a("slashR", 0.2, 0.9, 2.2, 1.8, 4, 0.5, 0.02, { lunge: 4 }), a("thrust", 0.26, 1.2, 2.5, 1.2, 6, 1, 0.03, { lunge: 6 }), a("spin", 0.42, 2, 2.8, 6.3, 12, 3, 0.06)],
    heavy: a("spin", 0.55, 1.9, 2.8, 6.3, 16, 4, 0.07, { lunge: 9 }),
    charged: a("slashL", 0.5, 4, 3, 2.6, 25, 6, 0.14, { lunge: 14 }),
    special: { ...a("spin", 0.4, 2.4, 3, 6.3, 14, 2, 0.08, { lunge: 22 }), name: "Phantom Step", cooldown: 4, stamina: 18 },
  },
  greatsword: {
    id: "greatsword", name: "Greatsword", desc: "Slow, crushing blows with huge stagger.", power: 1.65, crit: 0, color: 0xffc27a, sound: "heavy",
    light: [a("slashR", 0.72, 1.15, 3.6, 2.6, 22, 6, 0.1, { lunge: 2 }), a("slashL", 0.72, 1.25, 3.6, 2.6, 22, 6, 0.1, { lunge: 2 }), a("overhead", 0.9, 1.8, 3.8, 1.6, 40, 9, 0.15, { lunge: 3 })],
    heavy: a("overhead", 1.15, 2.8, 4.2, 2, 60, 12, 0.18, { lunge: 2 }),
    charged: a("overhead", 1.2, 4.6, 5.5, 6.3, 90, 16, 0.22),
    special: { ...a("spin", 1.1, 3.4, 4.5, 6.3, 60, 12, 0.16, { lunge: 5 }), name: "Worldsplitter", cooldown: 9, stamina: 30 },
  },
  spear: {
    id: "spear", name: "Spear", desc: "Long reach and piercing thrusts. Keeps beasts at bay.", power: 1.05, crit: 0.05, color: 0xaad4ff, sound: "spear",
    light: [a("thrust", 0.4, 1, 4.4, 0.7, 9, 3, 0.04, { lunge: 2 }), a("thrust", 0.36, 1.05, 4.4, 0.7, 9, 3, 0.04, { lunge: 2 }), a("slashR", 0.55, 1.5, 4, 3, 18, 6, 0.08)],
    heavy: a("thrust", 0.75, 2.4, 5.4, 0.6, 32, 9, 0.11, { lunge: 9 }),
    charged: a("thrust", 0.8, 4, 8, 0.6, 55, 14, 0.17, { lunge: 16 }),
    special: { ...a("spin", 0.8, 2.6, 4.8, 6.3, 34, 11, 0.12), name: "Dragon Wheel", cooldown: 7, stamina: 24 },
  },
  bow: {
    id: "bow", name: "Bow", desc: "Precision ranged shots. Charge for piercing arrows.", power: 0.95, crit: 0.12, color: 0xd8ff9a, sound: "bow",
    light: [a("shoot", 0.45, 1, 40, 0.3, 6, 1, 0.02, shot(48))],
    heavy: a("shoot", 0.8, 1, 40, 0.3, 14, 4, 0.05, shot(45, 5, 0.42)),
    charged: a("shoot", 0.55, 3.8, 60, 0.2, 40, 8, 0.12, shot(75, 1, 0, 0.7, true)),
    special: { ...a("shoot", 0.7, 0.9, 40, 0.3, 8, 2, 0.04, shot(40, 11, 1.2)), name: "Starfall Volley", cooldown: 8, stamina: 22 },
  },
  pistols: {
    id: "pistols", name: "Dual Pistols", desc: "Fast aether shots while staying mobile.", power: 0.55, crit: 0.08, color: 0xffd27a, sound: "gun",
    light: [a("dual", 0.2, 1, 28, 0.3, 2.5, 0.3, 0, shot(70, 1, 0, 0.3)), a("dual", 0.2, 1, 28, 0.3, 2.5, 0.3, 0, shot(70, 1, 0, 0.3))],
    heavy: a("dual", 0.55, 0.8, 20, 0.6, 9, 3, 0.04, shot(60, 6, 0.55)),
    charged: a("dual", 0.6, 4, 35, 0.3, 30, 9, 0.11, shot(60, 1, 0, 0.8, false, 4)),
    special: { ...a("spin", 0.8, 0.85, 20, 6.3, 6, 2, 0.03, shot(45, 16, 6.28)), name: "Bullet Waltz", cooldown: 7, stamina: 20 },
  },
  staff: {
    id: "staff", name: "Magic Staff", desc: "Elemental bolts that scale with your chosen element.", power: 0.95, crit: 0.04, color: 0xc7a8ff, sound: "magic",
    light: [a("cast", 0.42, 1, 34, 0.3, 5, 1, 0.02, shot(34, 1, 0, 0.55)), a("cast", 0.42, 1, 34, 0.3, 5, 1, 0.02, shot(34, 1, 0, 0.55)), a("cast", 0.55, 1.6, 34, 0.3, 12, 4, 0.05, shot(30, 3, 0.3, 0.55))],
    heavy: a("cast", 0.8, 2.3, 34, 0.3, 24, 7, 0.08, shot(26, 1, 0, 0.9, false, 4)),
    charged: a("cast", 0.8, 4.2, 40, 0.3, 45, 12, 0.14, shot(24, 1, 0, 1.3, false, 7)),
    special: { ...a("cast", 0.75, 1.5, 34, 0.3, 14, 3, 0.05, shot(28, 7, 1.7, 0.6, false, 3)), name: "Arcane Bloom", cooldown: 8, stamina: 18 },
  },
};
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export type AbilityKind = "burst" | "wave" | "meteor" | "nova" | "prison" | "lance" | "strike" | "chain" | "dash" | "cutter" | "cyclone" | "airslash" | "shadowdash" | "void" | "clones" | "radiant" | "shield" | "judgment";

export interface AbilityDef {
  id: AbilityKind;
  element: ElementId;
  name: string;
  mana: number;
  cooldown: number;
  power: number;
  ultimate?: boolean;
  desc: string;
}
const ab = (id: AbilityKind, element: ElementId, name: string, mana: number, cooldown: number, power: number, desc: string, ultimate = false): AbilityDef => ({ id, element, name, mana, cooldown, power, desc, ultimate });

export const ABILITIES: Record<AbilityKind, AbilityDef> = {
  burst: ab("burst", "fire", "Flame Burst", 18, 4, 2.4, "Explosion around you that ignites."),
  wave: ab("wave", "fire", "Inferno Wave", 28, 8, 3, "A rolling wall of fire ahead."),
  meteor: ab("meteor", "fire", "Meteor Strike", 20, 3, 11, "Call a colossal meteor onto your target.", true),
  nova: ab("nova", "ice", "Frost Nova", 22, 7, 1.8, "Freeze everything nearby."),
  lance: ab("lance", "ice", "Frozen Spear", 18, 4, 3.1, "A piercing lance of ice."),
  prison: ab("prison", "ice", "Ice Prison", 20, 3, 8, "Entomb all foes in a vast area.", true),
  strike: ab("strike", "lightning", "Thunder Strike", 22, 5, 3.4, "Lightning falls on your target."),
  chain: ab("chain", "lightning", "Chain Lightning", 26, 7, 2.2, "Arcs through up to six foes."),
  dash: ab("dash", "lightning", "Lightning Dash", 20, 3, 9, "A storm of dashes through every nearby foe.", true),
  cutter: ab("cutter", "wind", "Wind Cutter", 14, 3, 2.2, "Three slicing crescents."),
  cyclone: ab("cyclone", "wind", "Cyclone", 30, 10, 0.6, "A vortex that pulls foes and deflects shots."),
  airslash: ab("airslash", "wind", "Skyfall Tempest", 20, 3, 10, "Leap and cleave the sky apart.", true),
  shadowdash: ab("shadowdash", "shadow", "Shadow Dash", 15, 4, 2.2, "Blink through foes, untouchable."),
  clones: ab("clones", "shadow", "Shadow Clones", 30, 16, 0.6, "Decoys draw aggression and strike."),
  void: ab("void", "shadow", "Void Explosion", 20, 3, 10, "Collapse space, then detonate.", true),
  radiant: ab("radiant", "light", "Radiant Spear", 18, 4, 2.9, "A blinding spear of light."),
  shield: ab("shield", "light", "Holy Shield", 30, 18, 0, "Absorb damage and mend wounds."),
  judgment: ab("judgment", "light", "Divine Judgment", 20, 3, 11, "Pillars of light smite all foes.", true),
};
export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityKind[];

export interface SkillNode {
  id: string;
  branch: "Weapon Mastery" | "Elemental Magic" | "Defense" | "Mobility" | "Critical Combat" | "Survival";
  name: string;
  desc: string;
  cost: number;
  req?: string;
  ability?: AbilityKind;
  mod?: Partial<Record<SkillMod, number>>;
}
export type SkillMod = "attack" | "magic" | "defense" | "maxHp" | "maxMana" | "maxStamina" | "crit" | "critDmg" | "speed" | "doubleJump" | "dodge" | "regen" | "cdr" | "luck" | "stagger" | "ult" | "comboElement" | "staminaRegen" | "lifesteal";

const sk = (id: string, branch: SkillNode["branch"], name: string, desc: string, cost: number, req?: string, extra: Partial<SkillNode> = {}): SkillNode => ({ id, branch, name, desc, cost, req, ...extra });

export const SKILLS: SkillNode[] = [
  sk("w1", "Weapon Mastery", "Keen Edge", "+10% weapon damage", 1, undefined, { mod: { attack: 0.1 } }),
  sk("w2", "Weapon Mastery", "Breaker", "+25% stagger damage", 1, "w1", { mod: { stagger: 0.25 } }),
  sk("w3", "Weapon Mastery", "Master at Arms", "+15% weapon damage", 2, "w2", { mod: { attack: 0.15 } }),
  sk("w4", "Weapon Mastery", "Battle Trance", "Ultimate charges 30% faster", 2, "w3", { mod: { ult: 0.3 } }),

  sk("e_burst", "Elemental Magic", "Flame Burst", "Unlock Flame Burst", 1, undefined, { ability: "burst" }),
  sk("e_nova", "Elemental Magic", "Frost Nova", "Unlock Frost Nova", 1, undefined, { ability: "nova" }),
  sk("e_strike", "Elemental Magic", "Thunder Strike", "Unlock Thunder Strike", 1, undefined, { ability: "strike" }),
  sk("e_cutter", "Elemental Magic", "Wind Cutter", "Unlock Wind Cutter", 1, undefined, { ability: "cutter" }),
  sk("e_sdash", "Elemental Magic", "Shadow Dash", "Unlock Shadow Dash", 1, undefined, { ability: "shadowdash" }),
  sk("e_radiant", "Elemental Magic", "Radiant Spear", "Unlock Radiant Spear", 1, undefined, { ability: "radiant" }),
  sk("e_wave", "Elemental Magic", "Inferno Wave", "Unlock Inferno Wave", 2, "e_burst", { ability: "wave" }),
  sk("e_lance", "Elemental Magic", "Frozen Spear", "Unlock Frozen Spear", 2, "e_nova", { ability: "lance" }),
  sk("e_chain", "Elemental Magic", "Chain Lightning", "Unlock Chain Lightning", 2, "e_strike", { ability: "chain" }),
  sk("e_cyclone", "Elemental Magic", "Cyclone", "Unlock Cyclone", 2, "e_cutter", { ability: "cyclone" }),
  sk("e_clones", "Elemental Magic", "Shadow Clones", "Unlock Shadow Clones", 2, "e_sdash", { ability: "clones" }),
  sk("e_shield", "Elemental Magic", "Holy Shield", "Unlock Holy Shield", 2, "e_radiant", { ability: "shield" }),
  sk("e_u1", "Elemental Magic", "Meteor Strike", "Fire ultimate", 3, "e_wave", { ability: "meteor" }),
  sk("e_u2", "Elemental Magic", "Ice Prison", "Ice ultimate", 3, "e_lance", { ability: "prison" }),
  sk("e_u3", "Elemental Magic", "Lightning Dash", "Lightning ultimate", 3, "e_chain", { ability: "dash" }),
  sk("e_u4", "Elemental Magic", "Skyfall Tempest", "Wind ultimate", 3, "e_cyclone", { ability: "airslash" }),
  sk("e_u5", "Elemental Magic", "Void Explosion", "Shadow ultimate", 3, "e_clones", { ability: "void" }),
  sk("e_u6", "Elemental Magic", "Divine Judgment", "Light ultimate", 3, "e_shield", { ability: "judgment" }),
  sk("m1", "Elemental Magic", "Attunement", "+15% ability damage", 1, undefined, { mod: { magic: 0.15 } }),
  sk("m2", "Elemental Magic", "Flow", "-15% cooldowns", 2, "m1", { mod: { cdr: 0.15 } }),
  sk("m3", "Elemental Magic", "Resonance", "Elemental combos deal +40%", 2, "m2", { mod: { comboElement: 0.4 } }),

  sk("d1", "Defense", "Iron Skin", "+8 defense", 1, undefined, { mod: { defense: 8 } }),
  sk("d2", "Defense", "Stalwart", "+60 health", 1, "d1", { mod: { maxHp: 60 } }),
  sk("d3", "Defense", "Bulwark", "+14 defense", 2, "d2", { mod: { defense: 14 } }),

  sk("a1", "Mobility", "Fleet", "+8% movement speed", 1, undefined, { mod: { speed: 0.08 } }),
  sk("a2", "Mobility", "Skybound", "Unlock double jump", 2, "a1", { mod: { doubleJump: 1 } }),
  sk("a3", "Mobility", "Evasive", "Dodge costs 35% less", 1, "a1", { mod: { dodge: 0.35 } }),
  sk("a4", "Mobility", "Tireless", "+30 stamina, faster recovery", 2, "a3", { mod: { maxStamina: 30, staminaRegen: 0.3 } }),

  sk("c1", "Critical Combat", "Precision", "+7% critical chance", 1, undefined, { mod: { crit: 0.07 } }),
  sk("c2", "Critical Combat", "Ruin", "+35% critical damage", 2, "c1", { mod: { critDmg: 0.35 } }),
  sk("c3", "Critical Combat", "Fortune", "+15 luck (better drops)", 1, "c1", { mod: { luck: 15 } }),
  sk("c4", "Critical Combat", "Executioner", "+8% critical chance", 2, "c2", { mod: { crit: 0.08 } }),

  sk("s1", "Survival", "Vigor", "+40 health", 1, undefined, { mod: { maxHp: 40 } }),
  sk("s2", "Survival", "Renewal", "Faster health regeneration", 1, "s1", { mod: { regen: 2 } }),
  sk("s3", "Survival", "Deep Well", "+50 mana", 1, "s1", { mod: { maxMana: 50 } }),
  sk("s4", "Survival", "Blood Pact", "3% of damage returns as health", 3, "s2", { mod: { lifesteal: 0.03 } }),
];
