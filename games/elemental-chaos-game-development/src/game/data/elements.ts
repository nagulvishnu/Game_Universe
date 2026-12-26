import { ElementDef, Spell, SpellInit, SpellSlot, mkSpell } from "../types";

// Mana/cooldown defaults per slot are set here; balance.ts can scale them globally.
const P = (e: string, c: string, c2: string, o: Partial<SpellInit>): Spell =>
  mkSpell({ id: `${e}.primary`, kind: "bolt", category: "Basic projectile", color: c, color2: c2, tags: [e], cost: 4, cd: 0.32, damage: 0.85, ...o } as SpellInit);
const A = (e: string, c: string, c2: string, o: Partial<SpellInit>): Spell =>
  mkSpell({ id: `${e}.alt`, kind: "bolt", category: "Alternate attack", color: c, color2: c2, tags: [e], cost: 14, cd: 3.5, damage: 2, ...o } as SpellInit);
const Q = (e: string, c: string, c2: string, o: Partial<SpellInit>): Spell =>
  mkSpell({ id: `${e}.aoe`, kind: "nova", category: "Area attack", color: c, color2: c2, tags: [e], cost: 24, cd: 9, damage: 2.4, radius: 8, ...o } as SpellInit);
const E = (e: string, c: string, c2: string, o: Partial<SpellInit>): Spell =>
  mkSpell({ id: `${e}.utility`, kind: "shield", category: "Defense / utility", color: c, color2: c2, tags: [e], cost: 18, cd: 11, damage: 0, ...o } as SpellInit);
const U = (e: string, c: string, c2: string, o: Partial<SpellInit>): Spell =>
  mkSpell({ id: `${e}.ultimate`, kind: "nova", category: "Ultimate", color: c, color2: c2, tags: [e], cost: 0, cd: 1, damage: 6, ultimate: true, ...o } as SpellInit);

interface Raw {
  id: string; name: string; color: string; color2: string; icon: string; theme: string; role: string; desc: string;
  statuses: ElementDef["statuses"];
  kit: Record<SpellSlot, Spell>;
  upgrades: string[];
}

const RAW: Raw[] = [
  {
    id: "fire", name: "Fire", color: "#ff5a1f", color2: "#ffd24a", icon: "🔥", theme: "Ember & flame",
    role: "Damage over time / burst", desc: "Volatile flames that burn, explode and melt ice. Burning enemies take constant damage.",
    statuses: ["burn"],
    upgrades: ["Cinder Touch: burns last longer", "Blazing Heart: explosions +20% radius", "Phoenix Mantle: ultimate leaves flames"],
    kit: {
      primary: P("fire", "#ff5a1f", "#ffd24a", { name: "Ember Bolt", speed: 38, status: [{ id: "burn", dur: 3 }], desc: "Quick firebolt that ignites." }),
      alt: A("fire", "#ff5a1f", "#ffd24a", { name: "Fireball", charge: 0.8, kind: "lob", speed: 30, arc: 6, radius: 4.5, size: 0.7, damage: 2.4, knockback: 6, status: [{ id: "burn", dur: 5, power: 1.4 }], desc: "Lobbed explosive fireball. Hold RMB to charge for up to +60% power." }),
      aoe: Q("fire", "#ff5a1f", "#ffd24a", { name: "Flame Ring", radius: 7.5, knockback: 10, status: [{ id: "burn", dur: 4 }], desc: "Ring of fire erupts around you." }),
      utility: E("fire", "#ff5a1f", "#ffd24a", { name: "Blazing Dash", kind: "dash", dashDist: 13, radius: 2.5, damage: 1.4, cd: 7, status: [{ id: "burn", dur: 3 }], desc: "Dash in a trail of flame." }),
      ultimate: U("fire", "#ff5a1f", "#ffd24a", { name: "Meteor Storm", kind: "zone", rain: true, radius: 12, size: 3.5, duration: 5, tick: 0.35, damage: 3.2, range: 40, status: [{ id: "burn", dur: 5 }], desc: "Rain meteors on the target area." }),
    },
  },
  {
    id: "water", name: "Water", color: "#2f8cff", color2: "#9be3ff", icon: "💧", theme: "Tide & flow",
    role: "Control / support", desc: "Fluid projectiles that soak foes, push them back and cleanse allies. Soaked foes conduct lightning and freeze faster.",
    statuses: ["wet"],
    upgrades: ["Deep Current: knockback +25%", "Purifying Rain: shield cleanses", "Leviathan: ultimate soaks everything"],
    kit: {
      primary: P("water", "#2f8cff", "#9be3ff", { name: "Water Jet", speed: 46, knockback: 2.5, damage: 0.8, status: [{ id: "wet", dur: 5 }], desc: "Soaks the target and pushes them." }),
      alt: A("water", "#2f8cff", "#9be3ff", { name: "Tidal Surge", kind: "cone", range: 13, spread: 38, knockback: 16, damage: 1.8, status: [{ id: "wet", dur: 6 }], desc: "Wide wave that shoves enemies away." }),
      aoe: Q("water", "#2f8cff", "#9be3ff", { name: "Whirlpool", kind: "zone", radius: 6.5, duration: 4, pull: 7, tick: 0.5, damage: 0.5, range: 25, status: [{ id: "wet", dur: 3 }, { id: "slow", dur: 1.5 }], desc: "Drags foes into a soaking vortex." }),
      utility: E("water", "#2f8cff", "#9be3ff", { name: "Bubble Ward", shield: 70, duration: 6, radius: 2.4, cleanse: true, heal: 20, desc: "Absorbs damage, cleanses debuffs and heals." }),
      ultimate: U("water", "#2f8cff", "#9be3ff", { name: "Tsunami", radius: 17, damage: 5, knockback: 28, status: [{ id: "wet", dur: 8 }, { id: "slow", dur: 3 }], desc: "A colossal wave sweeps the arena." }),
    },
  },
  {
    id: "earth", name: "Earth", color: "#a0713a", color2: "#d9b77a", icon: "⛰", theme: "Stone & soil",
    role: "Heavy hitter / zoning", desc: "Heavy impacts that break armor, plus walls that block enemy projectiles.",
    statuses: ["armorBreak", "stun"],
    upgrades: ["Granite Fist: armor break lasts longer", "Bedrock: walls +50% durability", "Titan: ultimate stuns"],
    kit: {
      primary: P("earth", "#a0713a", "#d9b77a", { name: "Rock Shot", speed: 26, size: 0.55, damage: 1.25, cd: 0.55, cost: 6, knockback: 3, status: [{ id: "armorBreak", dur: 4, chance: 0.4 }], desc: "Slow, heavy stone." }),
      alt: A("earth", "#a0713a", "#d9b77a", { name: "Quake Wall", kind: "wall", count: 5, duration: 8, shield: 90, radius: 1.6, range: 18, cd: 6, desc: "Raises a wall that blocks projectiles." }),
      aoe: Q("earth", "#a0713a", "#d9b77a", { name: "Seismic Slam", radius: 8, knockback: 7, damage: 2.8, status: [{ id: "stun", dur: 1.1 }, { id: "armorBreak", dur: 5 }], desc: "Ground slam stuns and shatters armor." }),
      utility: E("earth", "#a0713a", "#d9b77a", { name: "Stone Skin", shield: 110, duration: 7, radius: 2.4, selfStatus: [], desc: "Thick stone plating absorbs a lot of damage." }),
      ultimate: U("earth", "#a0713a", "#d9b77a", { name: "Titan Fist", kind: "lob", arc: 3, speed: 34, radius: 11, size: 1.4, damage: 8, knockback: 14, range: 40, status: [{ id: "stun", dur: 2.2 }, { id: "armorBreak", dur: 8 }], desc: "A colossal fist crashes down." }),
    },
  },
  {
    id: "wind", name: "Wind", color: "#9ff7d2", color2: "#e8fff6", icon: "🌀", theme: "Gale & breeze",
    role: "Mobility / control", desc: "Fast piercing projectiles that push enemies and spread fire and poison between foes.",
    statuses: ["slow"],
    upgrades: ["Tailwind: +8% move speed in combat", "Razor Gale: slashes pierce further", "Sky Sovereign: ultimate pulls enemies"],
    kit: {
      primary: P("wind", "#9ff7d2", "#e8fff6", { name: "Gale Dart", speed: 66, damage: 0.65, cd: 0.22, cost: 3, knockback: 2, desc: "Very fast, cheap projectile." }),
      alt: A("wind", "#9ff7d2", "#e8fff6", { name: "Wind Slash", speed: 55, size: 0.9, pierce: 4, damage: 1.6, knockback: 8, cd: 2.5, desc: "Piercing crescent that shoves foes." }),
      aoe: Q("wind", "#9ff7d2", "#e8fff6", { name: "Tornado", kind: "zone", radius: 5, duration: 5, pull: 9, tick: 0.4, damage: 0.7, range: 28, status: [{ id: "slow", dur: 1.2 }], desc: "A tornado drags enemies and spreads effects." }),
      utility: E("wind", "#9ff7d2", "#e8fff6", { name: "Gust Dash", kind: "dash", dashDist: 17, cd: 5, cost: 12, radius: 2, damage: 0.6, knockback: 8, desc: "Long burst of movement." }),
      ultimate: U("wind", "#9ff7d2", "#e8fff6", { name: "Hurricane", kind: "zone", radius: 14, duration: 6, pull: 12, tick: 0.35, damage: 1.2, range: 30, status: [{ id: "slow", dur: 2 }], desc: "A hurricane devours the battlefield." }),
    },
  },
  {
    id: "lightning", name: "Lightning", color: "#ffe94a", color2: "#fffbd0", icon: "⚡", theme: "Storm & voltage",
    role: "Chain / burst", desc: "Instant, chaining bolts that briefly paralyze. Soaked targets conduct lightning to everything nearby.",
    statuses: ["shock"],
    upgrades: ["Static Charge: +1 chain", "Conductor: wet targets take +25%", "Thor's Wrath: ultimate paralyzes"],
    kit: {
      primary: P("lightning", "#ffe94a", "#fffbd0", { name: "Spark", speed: 80, chain: 1, damage: 0.75, cd: 0.28, status: [{ id: "shock", dur: 0.35, chance: 0.25 }], desc: "Lightning-fast spark that arcs once." }),
      alt: A("lightning", "#ffe94a", "#fffbd0", { name: "Chain Lightning", speed: 90, chain: 4, homing: 0.4, damage: 1.7, status: [{ id: "shock", dur: 0.8 }], desc: "Leaps between up to 5 enemies." }),
      aoe: Q("lightning", "#ffe94a", "#fffbd0", { name: "Static Field", kind: "zone", radius: 7, duration: 5, tick: 0.6, damage: 0.8, range: 26, status: [{ id: "shock", dur: 0.5 }], desc: "Electrified ground zaps whoever lingers." }),
      utility: E("lightning", "#ffe94a", "#fffbd0", { name: "Lightning Step", kind: "dash", dashDist: 20, blink: true, cd: 6, cost: 14, radius: 3, damage: 1.2, status: [{ id: "shock", dur: 0.6 }], desc: "Blink in a flash, shocking the origin." }),
      ultimate: U("lightning", "#ffe94a", "#fffbd0", { name: "Thunderstorm", kind: "zone", rain: true, radius: 14, size: 3, duration: 6, tick: 0.3, damage: 2.6, range: 38, status: [{ id: "shock", dur: 1.2 }], desc: "Call a storm of lightning strikes." }),
    },
  },
  {
    id: "ice", name: "Ice", color: "#8fe3ff", color2: "#e9fbff", icon: "❄", theme: "Frost & glass",
    role: "Control / combo", desc: "Slows and freezes enemies. Frozen enemies shatter when struck by heavy impacts; fire melts ice.",
    statuses: ["slow", "freeze"],
    upgrades: ["Permafrost: slow +20%", "Shatter Mastery: shatter +25%", "Absolute: ultimate freezes longer"],
    kit: {
      primary: P("ice", "#8fe3ff", "#e9fbff", { name: "Frost Shard", speed: 44, status: [{ id: "slow", dur: 2.5 }], desc: "Chills the target." }),
      alt: A("ice", "#8fe3ff", "#e9fbff", { name: "Ice Lance", charge: 0.6, speed: 62, pierce: 2, size: 0.45, damage: 2.2, status: [{ id: "freeze", dur: 1.6, chance: 0.5 }], desc: "Piercing lance; freezes soaked foes outright. Hold RMB to charge." }),
      aoe: Q("ice", "#8fe3ff", "#e9fbff", { name: "Frost Nova", radius: 8, damage: 1.6, status: [{ id: "freeze", dur: 2.2 }], desc: "Freezes enemies around you." }),
      utility: E("ice", "#8fe3ff", "#e9fbff", { name: "Ice Armor", shield: 80, duration: 7, radius: 3.4, tick: 0.5, damage: 0.2, status: [{ id: "slow", dur: 1.5 }], desc: "Armor of ice that chills nearby attackers." }),
      ultimate: U("ice", "#8fe3ff", "#e9fbff", { name: "Absolute Zero", radius: 15, damage: 4.5, status: [{ id: "freeze", dur: 4 }], desc: "Flash-freezes the arena." }),
    },
  },
  {
    id: "nature", name: "Nature", color: "#52c25a", color2: "#c8ff9a", icon: "🌿", theme: "Roots & bloom",
    role: "Support / trapper", desc: "Roots enemies in place and regenerates allies. Grows stronger the longer a fight lasts.",
    statuses: ["root", "regen"],
    upgrades: ["Deep Roots: root lasts longer", "Verdant Spring: regen +30%", "Yggdrasil: ultimate summons a guardian"],
    kit: {
      primary: P("nature", "#52c25a", "#c8ff9a", { name: "Thorn Dart", speed: 48, status: [{ id: "root", dur: 1.2, chance: 0.2 }], desc: "Sharp thorns that sometimes root." }),
      alt: A("nature", "#52c25a", "#c8ff9a", { name: "Vine Snare", kind: "trap", radius: 4.5, duration: 20, range: 30, damage: 1.4, status: [{ id: "root", dur: 3 }], desc: "Hidden vines root whoever steps here." }),
      aoe: Q("nature", "#52c25a", "#c8ff9a", { name: "Wild Bloom", kind: "zone", radius: 7, duration: 6, tick: 0.6, heal: 6, damage: 0.5, range: 24, status: [{ id: "slow", dur: 1 }], desc: "Flowers heal allies and sap enemies." }),
      utility: E("nature", "#52c25a", "#c8ff9a", { name: "Regrowth", kind: "shield", shield: 30, duration: 6, heal: 35, radius: 2.2, selfStatus: [{ id: "regen", dur: 8, power: 1 }], desc: "Heal and regenerate." }),
      ultimate: U("nature", "#52c25a", "#c8ff9a", { name: "World Tree", kind: "summon", summon: "treant", count: 1, duration: 22, radius: 12, damage: 3, status: [{ id: "root", dur: 3 }], desc: "Summon a Treant guardian and root nearby foes." }),
    },
  },
  {
    id: "metal", name: "Metal", color: "#aab4c4", color2: "#eef2f8", icon: "⚙", theme: "Steel & forge",
    role: "Piercing / ricochet", desc: "Piercing shards that ricochet off walls and armor-piercing blades.",
    statuses: ["armorBreak"],
    upgrades: ["Hardened Steel: +1 ricochet", "Piercing Edge: armor break chance", "Iron Colossus: ultimate rains blades"],
    kit: {
      primary: P("metal", "#aab4c4", "#eef2f8", { name: "Iron Shard", speed: 60, pierce: 1, bounce: 2, size: 0.3, damage: 0.9, desc: "Ricochets off walls." }),
      alt: A("metal", "#aab4c4", "#eef2f8", { name: "Blade Fan", count: 5, spread: 36, speed: 54, pierce: 1, damage: 0.9, cd: 3, status: [{ id: "armorBreak", dur: 3, chance: 0.5 }], desc: "Fan of five spinning blades." }),
      aoe: Q("metal", "#aab4c4", "#eef2f8", { name: "Magnet Pulse", radius: 9, pull: 14, damage: 1.8, status: [{ id: "armorBreak", dur: 4 }], desc: "Yanks enemies in and cracks their armor." }),
      utility: E("metal", "#aab4c4", "#eef2f8", { name: "Iron Plating", shield: 120, duration: 7, radius: 2.4, desc: "Heavy absorb shield." }),
      ultimate: U("metal", "#aab4c4", "#eef2f8", { name: "Iron Rain", kind: "zone", rain: true, radius: 12, size: 1.8, duration: 5, tick: 0.2, damage: 1.9, range: 38, status: [{ id: "armorBreak", dur: 6 }], desc: "A downpour of falling blades." }),
    },
  },
  {
    id: "light", name: "Light", color: "#fff3a8", color2: "#ffffff", icon: "☀", theme: "Radiance & dawn",
    role: "Burst / purifier", desc: "Radiant attacks that purify allies and deal bonus damage to cursed foes.",
    statuses: [],
    upgrades: ["Dawnbreaker: +15% damage to cursed", "Beacon: heals more", "Celestial Judge: ultimate pierces"],
    kit: {
      primary: P("light", "#fff3a8", "#ffffff", { name: "Photon Bolt", speed: 90, damage: 0.9, size: 0.28, desc: "Near-instant bolt of light." }),
      alt: A("light", "#fff3a8", "#ffffff", { name: "Radiant Beam", kind: "beam", range: 32, duration: 1.6, tick: 0.12, damage: 0.55, cd: 4.5, cost: 20, desc: "Channeled piercing beam." }),
      aoe: Q("light", "#fff3a8", "#ffffff", { name: "Purifying Burst", radius: 8.5, damage: 2.1, heal: 25, cleanse: true, knockback: 4, desc: "Heals allies, cleanses, burns the cursed." }),
      utility: E("light", "#fff3a8", "#ffffff", { name: "Sanctuary", shield: 60, duration: 6, heal: 25, cleanse: true, radius: 2.4, desc: "Holy ward that heals and cleanses." }),
      ultimate: U("light", "#fff3a8", "#ffffff", { name: "Divine Judgement", kind: "zone", rain: true, radius: 11, size: 2.6, duration: 4, tick: 0.25, damage: 3.2, range: 40, desc: "Pillars of light strike the target area." }),
    },
  },
  {
    id: "shadow", name: "Shadow", color: "#7a3fc4", color2: "#1b0b33", icon: "☾", theme: "Dusk & void",
    role: "Sustain / disruption", desc: "Curses that weaken foes, concealment and life-draining attacks.",
    statuses: ["curse", "blind", "stealth"],
    upgrades: ["Hungry Dark: +10% life drain", "Cloak: stealth lasts longer", "Eclipse: ultimate drains more"],
    kit: {
      primary: P("shadow", "#7a3fc4", "#1b0b33", { name: "Shadow Bolt", speed: 42, leech: 0.25, status: [{ id: "curse", dur: 3, chance: 0.3 }], desc: "Drains life on hit." }),
      alt: A("shadow", "#7a3fc4", "#1b0b33", { name: "Soul Drain", kind: "beam", range: 20, duration: 2, tick: 0.2, damage: 0.55, leech: 0.7, cd: 5, cost: 20, status: [{ id: "curse", dur: 3 }], desc: "Channeled beam that steals life." }),
      aoe: Q("shadow", "#7a3fc4", "#1b0b33", { name: "Umbral Cloud", kind: "zone", radius: 7, duration: 6, tick: 0.6, damage: 0.6, range: 24, status: [{ id: "blind", dur: 2 }, { id: "curse", dur: 3 }], desc: "Cloud of darkness blinds and curses." }),
      utility: E("shadow", "#7a3fc4", "#1b0b33", { name: "Shadow Step", kind: "dash", dashDist: 16, blink: true, cd: 8, cost: 14, selfStatus: [{ id: "stealth", dur: 4 }], desc: "Blink and vanish from enemy sight." }),
      ultimate: U("shadow", "#7a3fc4", "#1b0b33", { name: "Eclipse", radius: 16, damage: 5, leech: 0.4, status: [{ id: "curse", dur: 8 }, { id: "blind", dur: 4 }], desc: "Darkness consumes all light." }),
    },
  },
  {
    id: "sound", name: "Sound", color: "#ff7ad9", color2: "#ffd1f2", icon: "♪", theme: "Resonance",
    role: "Disruptor", desc: "Shockwaves and resonant pulses that interrupt, stun and shatter frozen or brittle targets.",
    statuses: ["stun"],
    upgrades: ["Resonance: shatter bonus", "Crescendo: stun +0.3s", "Maestro: ultimate pulses twice"],
    kit: {
      primary: P("sound", "#ff7ad9", "#ffd1f2", { name: "Sonic Pulse", speed: 48, pierce: 99, range: 20, size: 0.6, damage: 0.55, cd: 0.4, status: [{ id: "stun", dur: 0.25, chance: 0.2 }], desc: "Piercing wave that passes through everything." }),
      alt: A("sound", "#ff7ad9", "#ffd1f2", { name: "Shockwave", kind: "cone", range: 12, spread: 55, knockback: 14, damage: 1.9, status: [{ id: "stun", dur: 0.8 }], desc: "Concussive cone interrupts enemies." }),
      aoe: Q("sound", "#ff7ad9", "#ffd1f2", { name: "Dissonance", kind: "zone", radius: 7, duration: 4, tick: 0.5, damage: 0.8, range: 24, status: [{ id: "stun", dur: 0.4 }], desc: "Disruptive zone that keeps enemies off balance." }),
      utility: E("sound", "#ff7ad9", "#ffd1f2", { name: "Sonic Boom", kind: "dash", dashDist: 12, radius: 3.5, knockback: 14, damage: 1.2, cd: 6, desc: "Dash that blasts enemies aside." }),
      ultimate: U("sound", "#ff7ad9", "#ffd1f2", { name: "Symphony of Ruin", kind: "zone", radius: 18, duration: 3, tick: 0.5, damage: 2.2, knockback: 9, range: 1, status: [{ id: "stun", dur: 0.9 }], desc: "A rolling crescendo shakes everything nearby." }),
    },
  },
  {
    id: "poison", name: "Poison", color: "#9be22b", color2: "#3d6b0a", icon: "☠", theme: "Venom & toxin",
    role: "Attrition", desc: "Stacking toxins that tick for lasting damage and linger in clouds. Wind spreads toxic clouds.",
    statuses: ["poison"],
    upgrades: ["Virulent: poison ticks faster", "Toxic Skin: aura damage", "Plague Lord: ultimate spreads on death"],
    kit: {
      primary: P("poison", "#9be22b", "#3d6b0a", { name: "Toxic Dart", speed: 42, damage: 0.55, status: [{ id: "poison", dur: 5, power: 1 }], desc: "Applies stacking poison." }),
      alt: A("poison", "#9be22b", "#3d6b0a", { name: "Venom Flask", kind: "lob", arc: 8, speed: 26, radius: 4, size: 0.5, duration: 5, damage: 1.2, range: 32, status: [{ id: "poison", dur: 6, power: 1.5 }], desc: "Shatters into a toxic cloud." }),
      aoe: Q("poison", "#9be22b", "#3d6b0a", { name: "Miasma", kind: "zone", radius: 8, duration: 7, tick: 0.5, damage: 0.5, range: 24, status: [{ id: "poison", dur: 4 }, { id: "slow", dur: 1 }], desc: "A thick poisonous fog." }),
      utility: E("poison", "#9be22b", "#3d6b0a", { name: "Toxic Skin", shield: 40, duration: 7, radius: 3.5, tick: 0.5, damage: 0.35, status: [{ id: "poison", dur: 3 }], desc: "Venomous aura poisons anyone near you." }),
      ultimate: U("poison", "#9be22b", "#3d6b0a", { name: "Plague", kind: "zone", radius: 14, duration: 8, tick: 0.5, damage: 1.1, range: 34, status: [{ id: "poison", dur: 8, power: 2 }, { id: "curse", dur: 4 }], desc: "A devastating pestilence." }),
    },
  },
  {
    id: "crystal", name: "Crystal", color: "#ff9bf2", color2: "#b9f6ff", icon: "◆", theme: "Prisms & facets",
    role: "Reflection / pierce", desc: "Reflective barriers that return enemy projectiles and piercing shards that bounce between facets.",
    statuses: [],
    upgrades: ["Facet Mastery: +1 bounce", "Mirror Cut: reflected shots +30%", "Crystal Heart: ultimate pierces more"],
    kit: {
      primary: P("crystal", "#ff9bf2", "#b9f6ff", { name: "Shard", speed: 64, pierce: 3, size: 0.3, damage: 0.7, desc: "Pierces up to four enemies." }),
      alt: A("crystal", "#ff9bf2", "#b9f6ff", { name: "Prism Bolt", speed: 40, bounce: 4, pierce: 1, size: 0.5, damage: 1.7, range: 70, desc: "Bounces wildly between surfaces." }),
      aoe: Q("crystal", "#ff9bf2", "#b9f6ff", { name: "Crystal Eruption", kind: "lob", arc: 5, speed: 30, radius: 5, damage: 2.4, range: 30, knockback: 6, desc: "Crystals burst from the ground." }),
      utility: E("crystal", "#ff9bf2", "#b9f6ff", { name: "Mirror Barrier", shield: 50, duration: 6, radius: 3, reflect: true, desc: "Reflects enemy projectiles back." }),
      ultimate: U("crystal", "#ff9bf2", "#b9f6ff", { name: "Crystal Cascade", kind: "bolt", count: 16, spread: 360, speed: 46, pierce: 3, bounce: 2, damage: 2.4, range: 50, desc: "Shards blast in every direction." }),
    },
  },
  {
    id: "gravity", name: "Gravity", color: "#6a5cff", color2: "#d0c8ff", icon: "◉", theme: "Mass & orbit",
    role: "Spatial control", desc: "Pulls, pushes and crushes. Gravity wells bend enemy projectiles.",
    statuses: ["slow"],
    upgrades: ["Event Horizon: larger wells", "Crushing Weight: slow stronger", "Singularity: ultimate stuns"],
    kit: {
      primary: P("gravity", "#6a5cff", "#d0c8ff", { name: "Gravity Orb", speed: 30, size: 0.55, pull: 4, damage: 0.9, cd: 0.5, cost: 6, status: [{ id: "slow", dur: 1.5 }], desc: "Dense orb that tugs enemies toward it." }),
      alt: A("gravity", "#6a5cff", "#d0c8ff", { name: "Singularity Pull", kind: "zone", radius: 5, duration: 2.5, pull: 18, tick: 0.3, damage: 0.8, range: 32, desc: "A tiny but very strong gravity well." }),
      aoe: Q("gravity", "#6a5cff", "#d0c8ff", { name: "Crushing Field", kind: "zone", radius: 8, duration: 5, tick: 0.5, damage: 0.9, pull: 3, range: 26, status: [{ id: "slow", dur: 1.5 }], desc: "Heavy gravity slows and crushes." }),
      utility: E("gravity", "#6a5cff", "#d0c8ff", { name: "Repulse", kind: "nova", radius: 7, knockback: 20, deflect: true, damage: 1, cd: 8, desc: "Blasts enemies away and destroys incoming projectiles." }),
      ultimate: U("gravity", "#6a5cff", "#d0c8ff", { name: "Black Hole", kind: "zone", radius: 13, duration: 6, pull: 22, tick: 0.3, damage: 1.5, range: 36, desc: "A black hole swallows the arena." }),
    },
  },
  {
    id: "time", name: "Time", color: "#79ffd8", color2: "#c8fff0", icon: "⌛", theme: "Clockwork & flow",
    role: "Tempo control", desc: "Slows enemies and projectiles, accelerates allies and rewinds mistakes.",
    statuses: ["timeSlow", "haste"],
    upgrades: ["Dilation: slow stronger", "Quick Hands: haste lasts longer", "Chronomancer: ultimate lasts longer"],
    kit: {
      primary: P("time", "#79ffd8", "#c8fff0", { name: "Temporal Bolt", speed: 44, status: [{ id: "timeSlow", dur: 2.5 }], desc: "Slows the target's flow of time." }),
      alt: A("time", "#79ffd8", "#c8fff0", { name: "Stasis Bolt", speed: 50, damage: 1.2, cd: 6, cost: 18, status: [{ id: "stun", dur: 1.6 }], desc: "Freezes a target in time for a moment." }),
      aoe: Q("time", "#79ffd8", "#c8fff0", { name: "Stasis Field", kind: "zone", radius: 8, duration: 6, tick: 0.5, damage: 0.4, range: 26, slowField: 0.3, desc: "Time crawls inside the field—including projectiles." }),
      utility: E("time", "#79ffd8", "#c8fff0", { name: "Rewind", kind: "shield", rewind: true, shield: 0, duration: 0.2, cd: 14, cost: 20, selfStatus: [{ id: "haste", dur: 3 }], desc: "Return to where you were 3 seconds ago, restoring health." }),
      ultimate: U("time", "#79ffd8", "#c8fff0", { name: "Time Stop", kind: "zone", radius: 40, duration: 4, tick: 0.5, damage: 0.2, range: 1, slowField: 0.05, desc: "Time nearly stops for everyone but you." }),
    },
  },
  {
    id: "arcane", name: "Arcane", color: "#d36bff", color2: "#ffd6ff", icon: "✦", theme: "Pure magic",
    role: "Versatile / amplifier", desc: "Homing missiles, marking and spell amplification.",
    statuses: ["marked", "empowered"],
    upgrades: ["Arcane Focus: homing stronger", "Overflow: empowered +20%", "Archmage: ultimate lasts longer"],
    kit: {
      primary: P("arcane", "#d36bff", "#ffd6ff", { name: "Arcane Missile", speed: 36, homing: 0.9, count: 2, spread: 14, damage: 0.5, desc: "Twin homing missiles." }),
      alt: A("arcane", "#d36bff", "#ffd6ff", { name: "Arcane Orb", charge: 0.9, speed: 28, size: 0.8, radius: 3.5, damage: 2.2, status: [{ id: "marked", dur: 5 }], desc: "Detonating orb that marks targets (+25% damage taken). Hold RMB to charge." }),
      aoe: Q("arcane", "#d36bff", "#ffd6ff", { name: "Arcane Burst", radius: 8, damage: 2.2, status: [{ id: "marked", dur: 6 }], knockback: 5, desc: "Burst of pure energy that marks foes." }),
      utility: E("arcane", "#d36bff", "#ffd6ff", { name: "Overcharge", kind: "shield", shield: 30, duration: 4, radius: 2.2, selfStatus: [{ id: "empowered", dur: 8 }], desc: "Empowers your next 8 seconds of spells by +40%." }),
      ultimate: U("arcane", "#d36bff", "#ffd6ff", { name: "Arcane Annihilation", kind: "beam", range: 40, duration: 4, tick: 0.1, damage: 1, cost: 0, status: [{ id: "marked", dur: 4 }], desc: "A devastating channeled beam of raw magic." }),
    },
  },
];

export const BASE_ELEMENTS: ElementDef[] = RAW.map((r) => ({
  id: r.id, name: r.name, generation: 0, color: r.color, color2: r.color2, icon: r.icon,
  theme: r.theme, role: r.role, desc: r.desc, statuses: r.statuses, tags: [r.id], kit: r.kit,
  upgrades: r.upgrades.map((u, i) => `${u.split(":")[0]}: ${["+10% status duration", "-10% mana cost", "+10% damage"][i]}`),
}));

export const BASE_IDS = BASE_ELEMENTS.map((e) => e.id);
