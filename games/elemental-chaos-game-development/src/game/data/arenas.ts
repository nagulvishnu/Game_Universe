export type PropKind = "pillar" | "spire" | "crystal" | "tree" | "statue" | "rock" | "brazier" | "obelisk" | "mushroom";
export interface Obstacle { x: number; z: number; r: number; h: number; kind: PropKind; hp?: number; ttl?: number; team?: number; reflect?: boolean; id?: number; color?: string; solid?: boolean }
export type HazardKind = "lava" | "ice" | "lightning" | "poison" | "void" | "crystal" | "gravity" | "thorns";
export interface Hazard { x: number; z: number; r: number; kind: HazardKind }

export interface ArenaDef {
  id: string; name: string; desc: string; radius: number; affinity: string; affinityBonus: number;
  ground: string; ground2: string; sky: string; fog: string; fogFar: number; ambient: number; sun: string; accent: string;
  hazardDesc: string; interaction: string; music: number; // root frequency for ambient music
  obstacles: Obstacle[]; hazards: Hazard[];
  stars?: boolean; floating?: boolean; propColor: string; propColor2: string;
}

function ring(count: number, radius: number, r: number, h: number, kind: PropKind, phase = 0, hp?: number): Obstacle[] {
  return Array.from({ length: count }, (_, i) => {
    const a = phase + (i / count) * Math.PI * 2;
    return { x: Math.cos(a) * radius, z: Math.sin(a) * radius, r, h, kind, hp };
  });
}
const hz = (kind: HazardKind, count: number, radius: number, r: number, phase = 0): Hazard[] =>
  Array.from({ length: count }, (_, i) => { const a = phase + (i / count) * Math.PI * 2; return { x: Math.cos(a) * radius, z: Math.sin(a) * radius, r, kind }; });

export const ARENAS: ArenaDef[] = [
  {
    id: "ember", name: "Ember Colosseum", desc: "A ruined volcanic colosseum ringed by lava channels and burning braziers.", radius: 38, affinity: "fire", affinityBonus: 0.15,
    ground: "#3b2219", ground2: "#6b2c14", sky: "#2a0d08", fog: "#3d1409", fogFar: 120, ambient: 0.55, sun: "#ff9a5a", accent: "#ff5a1f",
    hazardDesc: "Lava pools burn anything that stands in them.", interaction: "Fire spells +15%. Water or ice on lava produce steam clouds (blind).", music: 55,
    propColor: "#5a4036", propColor2: "#ff6a2b",
    obstacles: [...ring(10, 31, 1.6, 9, "pillar"), ...ring(4, 14, 1.2, 1.1, "brazier", 0.4, 40), ...ring(3, 8, 1.2, 4, "rock", 1, 60)],
    hazards: hz("lava", 4, 22, 3.6, 0.8),
  },
  {
    id: "frozen", name: "Frozen Sanctuary", desc: "A snow-bound temple of ice spires beneath a pale aurora.", radius: 36, affinity: "ice", affinityBonus: 0.15,
    ground: "#a9c9dc", ground2: "#e8f6ff", sky: "#0c1c33", fog: "#a8cfe6", fogFar: 95, ambient: 0.75, sun: "#d6f0ff", accent: "#8fe3ff",
    hazardDesc: "Slick ice patches slow movement.", interaction: "Ice spells +15%. Fire melts ice props; frozen foes shatter.", music: 62, stars: true,
    propColor: "#bfe8ff", propColor2: "#ffffff",
    obstacles: [...ring(9, 29, 1.4, 11, "spire"), ...ring(5, 15, 1.1, 5, "crystal", 0.3, 50), ...ring(3, 7, 1, 1, "rock", 2, 30)],
    hazards: hz("ice", 5, 19, 4, 0.2),
  },
  {
    id: "storm", name: "Storm Citadel", desc: "A fortress atop a thundercloud, struck by lightning without mercy.", radius: 36, affinity: "lightning", affinityBonus: 0.15,
    ground: "#2f3547", ground2: "#4a5575", sky: "#0b0f1d", fog: "#202a44", fogFar: 100, ambient: 0.5, sun: "#a9b8ff", accent: "#ffe94a",
    hazardDesc: "Lightning periodically strikes telegraphed spots.", interaction: "Lightning +15%. Soaked targets conduct chain lightning.", music: 73,
    propColor: "#59627e", propColor2: "#ffe94a",
    obstacles: [...ring(8, 30, 1.5, 10, "obelisk"), ...ring(4, 13, 1.3, 7, "pillar", 0.8, 80), ...ring(4, 20, 1, 1, "rock", 0.1, 30)],
    hazards: hz("lightning", 3, 16, 3, 0.5),
  },
  {
    id: "verdant", name: "Verdant Ruins", desc: "An overgrown temple reclaimed by roots, mushrooms and ancient trees.", radius: 38, affinity: "nature", affinityBonus: 0.15,
    ground: "#2c4a2a", ground2: "#4e7a3a", sky: "#0f2a1a", fog: "#2e5a3a", fogFar: 85, ambient: 0.65, sun: "#ffe9a0", accent: "#52c25a",
    hazardDesc: "Thorn beds and toxic spores poison the careless.", interaction: "Nature +15%. Fire burns trees (destructible); poison clouds spread by wind.", music: 58,
    propColor: "#3d6b34", propColor2: "#c8ff9a",
    obstacles: [...ring(9, 30, 2, 12, "tree", 0, 90), ...ring(5, 17, 1.2, 4, "statue"), ...ring(5, 10, 0.9, 1.6, "mushroom", 0.6, 25)],
    hazards: hz("poison", 3, 20, 3.8, 0.4),
  },
  {
    id: "rift", name: "Shadow Rift", desc: "A broken island floating above an endless void, lit by cursed moons.", radius: 34, affinity: "shadow", affinityBonus: 0.15,
    ground: "#150d24", ground2: "#2d1a4d", sky: "#05020c", fog: "#10081e", fogFar: 80, ambient: 0.35, sun: "#8f6bff", accent: "#7a3fc4",
    hazardDesc: "Void tears pull you toward their center.", interaction: "Shadow +15%. Light spells deal bonus damage to the cursed.", music: 49, stars: true, floating: true,
    propColor: "#2d1a4d", propColor2: "#9d5bff",
    obstacles: [...ring(7, 27, 1.3, 9, "spire"), ...ring(4, 14, 1.2, 5, "obelisk", 0.5, 70)],
    hazards: hz("void", 3, 18, 3.5, 1),
  },
  {
    id: "nexus", name: "Arcane Nexus", desc: "A floating library-observatory where runes feed raw magic into the air.", radius: 36, affinity: "arcane", affinityBonus: 0.15,
    ground: "#241a44", ground2: "#4a3a8a", sky: "#0a0620", fog: "#1d1442", fogFar: 100, ambient: 0.6, sun: "#d9a6ff", accent: "#d36bff",
    hazardDesc: "Unstable rune circles randomly pulse arcane energy.", interaction: "Arcane +15%. Marked enemies take bonus damage.", music: 66, stars: true, floating: true,
    propColor: "#5a46a8", propColor2: "#ff9bff",
    obstacles: [...ring(8, 28, 1.3, 8, "obelisk"), ...ring(4, 12, 1, 3, "crystal", 0.7, 50), ...ring(2, 5, 0.8, 1.2, "rock", 0.2, 30)],
    hazards: hz("gravity", 2, 17, 3.5, 0.3),
  },
  {
    id: "cavern", name: "Crystal Cavern", desc: "A glittering cave of giant crystals that refract and reflect magic.", radius: 34, affinity: "crystal", affinityBonus: 0.15,
    ground: "#2a2440", ground2: "#4f4577", sky: "#0b0a18", fog: "#1d1838", fogFar: 75, ambient: 0.55, sun: "#ffc2ff", accent: "#ff9bf2",
    hazardDesc: "Unstable geodes shatter, dealing damage nearby.", interaction: "Crystal +15%. Crystal props are destructible and bounce projectiles.", music: 70,
    propColor: "#b884ff", propColor2: "#7affff",
    obstacles: [...ring(11, 28, 1.5, 9, "crystal", 0, 60), ...ring(6, 15, 1.3, 5, "crystal", 0.2, 50), ...ring(3, 6, 1, 3, "crystal", 1.3, 40)],
    hazards: hz("crystal", 3, 21, 3, 0.9),
  },
  {
    id: "celestial", name: "Celestial Arena", desc: "A sunlit marble platform among the clouds and drifting islands.", radius: 38, affinity: "light", affinityBonus: 0.15,
    ground: "#d9d4c4", ground2: "#fff6dc", sky: "#4a7ad0", fog: "#bcd6ff", fogFar: 130, ambient: 0.95, sun: "#fff4d0", accent: "#fff3a8",
    hazardDesc: "Gravity anomalies drift across the platform.", interaction: "Light +15%. Gravity anomalies pull projectiles off course.", music: 82, floating: true,
    propColor: "#f4eee0", propColor2: "#ffd24a",
    obstacles: [...ring(12, 32, 1.2, 10, "pillar"), ...ring(4, 14, 1.1, 5, "statue", 0.4, 70)],
    hazards: hz("gravity", 3, 20, 3.6, 0.1),
  },
];
export const ARENA_BY_ID = new Map(ARENAS.map((a) => [a.id, a]));
