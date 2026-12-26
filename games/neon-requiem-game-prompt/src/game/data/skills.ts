export type TreeId = "sword" | "firearms" | "mobility" | "requiem" | "defense";

export interface SkillNode {
  id: string;
  tree: TreeId;
  tier: number;
  name: string;
  desc: string;
  cost: number;
  requires?: string;
  minLevel?: number;
}

export const TREES: { id: TreeId; name: string; color: string }[] = [
  { id: "sword", name: "Sword Mastery", color: "#ff5c8a" },
  { id: "firearms", name: "Firearms Mastery", color: "#ffb347" },
  { id: "mobility", name: "Mobility", color: "#5cf2a2" },
  { id: "requiem", name: "Requiem Core", color: "#c77dff" },
  { id: "defense", name: "Cybernetic Defense", color: "#4fc3ff" },
];

const n = (tree: TreeId, tier: number, id: string, name: string, desc: string, cost = 1, requires?: string, minLevel?: number): SkillNode => ({
  id, tree, tier, name, desc, cost, requires, minLevel,
});

export const SKILLS: SkillNode[] = [
  n("sword", 0, "sw_edge", "Keen Edge", "Melee damage +12%."),
  n("sword", 1, "sw_launch", "Rising Fang", "Hold heavy attack to launch enemies and follow them into the air.", 1, "sw_edge"),
  n("sword", 2, "sw_air", "Sky Dancer", "Air combos gain an extra finisher hit and deal +20%.", 1, "sw_launch"),
  n("sword", 3, "sw_charge", "Charged Severance", "Fully charged heavy attacks release a shockwave.", 2, "sw_air", 5),
  n("sword", 4, "sw_counter", "Mirror Counter", "Counters after perfect dodge or parry deal double damage.", 2, "sw_charge", 8),
  n("sword", 5, "sw_final", "Thousand Petals", "FINAL: finishers and weapon skills strike every nearby enemy.", 3, "sw_counter", 12),

  n("firearms", 0, "fi_grip", "Steady Grip", "Ranged damage +15%."),
  n("firearms", 1, "fi_rate", "Hair Trigger", "Fire rate +25%.", 1, "fi_grip"),
  n("firearms", 2, "fi_pierce", "Piercing Rounds", "Shots pass through one extra enemy.", 1, "fi_rate"),
  n("firearms", 3, "fi_charge", "Capacitor", "Charged shots build twice as fast.", 2, "fi_pierce", 5),
  n("firearms", 4, "fi_crit", "Deadeye", "Ranged attacks gain +20% critical chance.", 2, "fi_charge", 8),
  n("firearms", 5, "fi_final", "Ricochet Choir", "FINAL: ranged hits arc to a second target.", 3, "fi_crit", 12),

  n("mobility", 0, "mo_double", "Double Jump", "Jump again while airborne."),
  n("mobility", 1, "mo_dash", "Vector Dash", "Air dash once per jump (dodge while airborne).", 1, "mo_double"),
  n("mobility", 2, "mo_wall", "Gecko Field", "Wall running lasts twice as long.", 1, "mo_dash"),
  n("mobility", 3, "mo_grapple", "Long Tether", "Grapple range +50% and faster reel.", 1, "mo_wall"),
  n("mobility", 4, "mo_stamina", "Second Wind", "Sprinting costs no stamina outside combat; dodges cost 30% less.", 2, "mo_grapple", 7),
  n("mobility", 5, "mo_final", "Weightless", "FINAL: third jump and +15% movement speed.", 3, "mo_stamina", 12),

  n("requiem", 0, "rq_flow", "Core Flow", "Energy regenerates 40% faster."),
  n("requiem", 1, "rq_time", "Temporal Mastery", "Time abilities last 50% longer. Unlocks Stasis.", 1, "rq_flow"),
  n("requiem", 2, "rq_quantum", "Phase Echo", "Quantum Dash leaves a damaging afterimage and counters.", 1, "rq_time"),
  n("requiem", 3, "rq_grav", "Graviton Grip", "Gravity abilities gain +35% radius. Unlocks Singularity.", 2, "rq_quantum", 6),
  n("requiem", 4, "rq_amp", "Resonance", "All ability damage +30%.", 2, "rq_grav", 9),
  n("requiem", 5, "rq_nova", "Requiem Nova", "FINAL: unlocks the ultimate attack. Overdrive lasts longer.", 3, "rq_amp", 12),

  n("defense", 0, "df_plate", "Subdermal Plate", "Defense +8."),
  n("defense", 1, "df_parry", "Wide Parry", "Parry and perfect dodge windows +40%.", 1, "df_plate"),
  n("defense", 2, "df_regen", "Nanite Mending", "Slowly regenerate health.", 1, "df_parry"),
  n("defense", 3, "df_barrier", "Hardlight Barrier", "Barrier absorbs more and reflects projectiles.", 2, "df_regen", 5),
  n("defense", 4, "df_poise", "Iron Core", "Light hits no longer interrupt you.", 2, "df_barrier", 8),
  n("defense", 5, "df_final", "Deathless", "FINAL: once every 90 seconds, survive a lethal blow.", 3, "df_poise", 12),
];

export const SKILL_MAP: Record<string, SkillNode> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

export interface AbilityDef {
  id: string;
  name: string;
  school: "Time" | "Quantum" | "Energy" | "Gravity" | "Overdrive";
  icon: string;
  cost: number;
  cooldown: number;
  color: string;
  desc: string;
  unlock: { text: string; level?: number; skill?: string; flag?: string };
}

export const ABILITIES: AbilityDef[] = [
  { id: "bolt", name: "Ether Bolt", school: "Energy", icon: "✦", cost: 15, cooldown: 2, color: "#4ff2ff", desc: "Fire a homing lance of energy.", unlock: { text: "Always available" } },
  { id: "qdash", name: "Quantum Dash", school: "Quantum", icon: "⇶", cost: 18, cooldown: 3, color: "#9d7bff", desc: "Teleport through attacks and barriers, leaving afterimages.", unlock: { text: "Always available" } },
  { id: "timeslow", name: "Time Dilation", school: "Time", icon: "⧗", cost: 35, cooldown: 16, color: "#7ad7ff", desc: "Slow nearby enemies while you move at full speed.", unlock: { text: "Level 2", level: 2 } },
  { id: "shockwave", name: "Shockwave", school: "Energy", icon: "◎", cost: 28, cooldown: 8, color: "#ffd166", desc: "Release a ring that blasts enemies back.", unlock: { text: "Level 3", level: 3 } },
  { id: "pull", name: "Gravity Well", school: "Gravity", icon: "❂", cost: 30, cooldown: 11, color: "#c77dff", desc: "Drag enemies and loose crates into a point, then launch them.", unlock: { text: "Level 4", level: 4 } },
  { id: "barrier", name: "Hardlight Barrier", school: "Energy", icon: "⬡", cost: 30, cooldown: 18, color: "#5cf2a2", desc: "A shield that absorbs damage.", unlock: { text: "Defeat the Foundry Titan", flag: "boss_titan" } },
  { id: "slam", name: "Graviton Slam", school: "Gravity", icon: "⤓", cost: 32, cooldown: 10, color: "#b388ff", desc: "Crush all nearby enemies to the ground.", unlock: { text: "Level 6", level: 6 } },
  { id: "stasis", name: "Stasis", school: "Time", icon: "❄", cost: 45, cooldown: 24, color: "#cfefff", desc: "Freeze weaker enemies solid.", unlock: { text: "Skill: Temporal Mastery", skill: "rq_time" } },
  { id: "singularity", name: "Singularity", school: "Gravity", icon: "●", cost: 55, cooldown: 30, color: "#8a4fff", desc: "A lasting gravity field that devours the battlefield.", unlock: { text: "Skill: Graviton Grip", skill: "rq_grav" } },
  { id: "overdrive", name: "Cybernetic Overdrive", school: "Overdrive", icon: "⚡", cost: 50, cooldown: 40, color: "#ff4fd8", desc: "Attack and move faster, hit far harder.", unlock: { text: "Level 5", level: 5 } },
  { id: "nova", name: "Requiem Nova", school: "Overdrive", icon: "✹", cost: 90, cooldown: 60, color: "#ff3864", desc: "Ultimate. Time stops; a star is born.", unlock: { text: "Skill: Requiem Nova", skill: "rq_nova" } },
];

export const ABILITY_MAP: Record<string, AbilityDef> = Object.fromEntries(ABILITIES.map((a) => [a.id, a]));
