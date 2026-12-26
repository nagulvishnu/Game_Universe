export interface ArenaTheme {
  id: string; name: string; desc: string; icon: string;
  skyTop: string; skyBottom: string; fog: string; fogDensity: number;
  floor: string; floor2: string; rune: string; rune2: string;
  hemiSky: string; hemiGround: string; hemiI: number; sun: string; sunI: number; sunPos: [number, number, number];
  point1: string; point2: string;
  particles: { kind: "rise" | "fall" | "float"; color: string; size: number; count: number; speed: number };
  backdrop: "volcano" | "ice" | "storm" | "trees" | "shadow" | "arcane" | "crystals" | "celestial";
  ambience: [number, number];
  accent: string; stars: boolean;
}

export const ARENAS: ArenaTheme[] = [
  { id: "ember", name: "Ember Arena", desc: "A basalt ring above a lake of molten rock. Embers drift on scorching updrafts.", icon: "🌋",
    skyTop: "#1a0505", skyBottom: "#7a2a08", fog: "#3a0d04", fogDensity: 0.012, floor: "#3b3034", floor2: "#241a1c", rune: "#ff6a1f", rune2: "#ffc35a",
    hemiSky: "#ff9a5a", hemiGround: "#2a0a05", hemiI: 0.55, sun: "#ffb070", sunI: 1.5, sunPos: [10, 22, 8], point1: "#ff5a1f", point2: "#ff8a2a",
    particles: { kind: "rise", color: "#ff9a3a", size: 0.2, count: 220, speed: 1.8 }, backdrop: "volcano", ambience: [55, 500], accent: "#ff6a1f", stars: false },
  { id: "frozen", name: "Frozen Arena", desc: "A glacial dais ringed by ice spires under a shimmering aurora.",  icon: "❄️",
    skyTop: "#071a33", skyBottom: "#5fa8d8", fog: "#9cc8e8", fogDensity: 0.011, floor: "#7d9fb8", floor2: "#4e6f88", rune: "#8fe3ff", rune2: "#ffffff",
    hemiSky: "#cfeeff", hemiGround: "#3a5a78", hemiI: 0.85, sun: "#e6f4ff", sunI: 1.6, sunPos: [-12, 22, 10], point1: "#7fd8ff", point2: "#b9a8ff",
    particles: { kind: "fall", color: "#ffffff", size: 0.16, count: 240, speed: 1.6 }, backdrop: "ice", ambience: [90, 1800], accent: "#8fe3ff", stars: true },
  { id: "storm", name: "Storm Arena", desc: "A wind-lashed platform in the eye of a thunderhead. Lightning dances overhead.", icon: "⛈️",
    skyTop: "#0a0d1a", skyBottom: "#3c4668", fog: "#2a3250", fogDensity: 0.014, floor: "#4a4f60", floor2: "#2c3040", rune: "#ffe94d", rune2: "#8fd4ff",
    hemiSky: "#8aa0d8", hemiGround: "#1a2038", hemiI: 0.6, sun: "#b0c4ff", sunI: 1.1, sunPos: [6, 24, -8], point1: "#ffe94d", point2: "#6a8aff",
    particles: { kind: "fall", color: "#b8d0ff", size: 0.1, count: 300, speed: 14 }, backdrop: "storm", ambience: [70, 1200], accent: "#ffe94d", stars: false },
  { id: "nature", name: "Nature Arena", desc: "An overgrown grove where ancient stone meets glowing moss and fireflies.", icon: "🌿",
    skyTop: "#0b2a1a", skyBottom: "#7acf8a", fog: "#3d7a50", fogDensity: 0.012, floor: "#566650", floor2: "#33432f", rune: "#6bff8a", rune2: "#d6ff7a",
    hemiSky: "#c8ffd0", hemiGround: "#243a20", hemiI: 0.8, sun: "#fff3c0", sunI: 1.6, sunPos: [12, 24, 6], point1: "#6bff8a", point2: "#ffe27a",
    particles: { kind: "float", color: "#e8ff8a", size: 0.2, count: 160, speed: 0.6 }, backdrop: "trees", ambience: [110, 2200], accent: "#6bff8a", stars: false },
  { id: "shadow", name: "Shadow Arena", desc: "A cursed ruin beneath a black moon. Wisps of darkness circle the pit.", icon: "🌑",
    skyTop: "#020006", skyBottom: "#2a1048", fog: "#120620", fogDensity: 0.02, floor: "#2d2540", floor2: "#150f22", rune: "#a24bff", rune2: "#ff4ad0",
    hemiSky: "#7a5ab8", hemiGround: "#0a0414", hemiI: 0.5, sun: "#b890ff", sunI: 1.0, sunPos: [-8, 20, -12], point1: "#a24bff", point2: "#ff4ad0",
    particles: { kind: "float", color: "#b070ff", size: 0.24, count: 140, speed: 0.8 }, backdrop: "shadow", ambience: [45, 400], accent: "#a24bff", stars: true },
  { id: "arcane", name: "Arcane Arena", desc: "A floating sanctum of rotating rune-rings and starlit mana.", icon: "🔮",
    skyTop: "#0a0620", skyBottom: "#4a2a9a", fog: "#241450", fogDensity: 0.011, floor: "#3a3566", floor2: "#211c44", rune: "#c04dff", rune2: "#6bf0ff",
    hemiSky: "#a58aff", hemiGround: "#1a1038", hemiI: 0.7, sun: "#d8c4ff", sunI: 1.3, sunPos: [0, 25, 10], point1: "#c04dff", point2: "#4ad0ff",
    particles: { kind: "rise", color: "#d8b0ff", size: 0.17, count: 200, speed: 0.9 }, backdrop: "arcane", ambience: [80, 1500], accent: "#c04dff", stars: true },
  { id: "crystal", name: "Crystal Arena", desc: "A prismatic cavern of towering gems that refract every spell.", icon: "💎",
    skyTop: "#081a2a", skyBottom: "#2a6a8a", fog: "#1a4a66", fogDensity: 0.013, floor: "#3a5a78", floor2: "#203850", rune: "#6bf0ff", rune2: "#ff6bf0",
    hemiSky: "#a8e8ff", hemiGround: "#142a40", hemiI: 0.75, sun: "#e6ccff", sunI: 1.4, sunPos: [-10, 22, 8], point1: "#ff6bf0", point2: "#6bf0ff",
    particles: { kind: "float", color: "#ffffff", size: 0.15, count: 200, speed: 0.4 }, backdrop: "crystals", ambience: [120, 3000], accent: "#6bf0ff", stars: false },
  { id: "celestial", name: "Celestial Arena", desc: "A golden platform above the clouds, bathed in the light of a colossal sun.", icon: "☀️",
    skyTop: "#2a3a8a", skyBottom: "#ffd9a0", fog: "#ffe8c0", fogDensity: 0.008, floor: "#c8bda8", floor2: "#9a8f7a", rune: "#ffd23f", rune2: "#fff6c0",
    hemiSky: "#fff0d0", hemiGround: "#9a8f9a", hemiI: 1.0, sun: "#fff2c8", sunI: 2.0, sunPos: [-14, 26, -10], point1: "#ffd23f", point2: "#ffb0e0",
    particles: { kind: "rise", color: "#fff2b0", size: 0.2, count: 180, speed: 0.7 }, backdrop: "celestial", ambience: [100, 2600], accent: "#ffd23f", stars: false },
];

export function getArena(id: string) { return ARENAS.find((a) => a.id === id) ?? ARENAS[0]; }
