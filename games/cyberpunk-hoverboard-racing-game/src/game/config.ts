export const LANES = [-3, 0, 3];
export const ENV_LENGTH = 420;

export type StatKey = "speed" | "accel" | "handling" | "jump" | "power";

export interface BoardDef {
  id: string;
  name: string;
  tagline: string;
  deck: string;
  accent: string;
  glow: string;
  trail: string;
  trail2: string;
  shape: "pulse" | "phantom" | "blade" | "thunder" | "plasma" | "quantum" | "shadow" | "inferno" | "frost" | "galaxy";
  stats: Record<StatKey, number>; // 1..10
  price: number;
  /** achievement that must be earned before it unlocks (free once earned) */
  achievement?: string;
  /** minimum player level */
  level?: number;
  hover: { amp: number; freq: number };
  sound: { wave: OscillatorType; base: number; detune: number };
}

export const BOARDS: BoardDef[] = [
  { id: "pulse", name: "Pulse Rider", tagline: "Balanced starter deck", deck: "#1b2740", accent: "#e8f0ff", glow: "#2ee6ff", trail: "#2ee6ff", trail2: "#3b6bff", shape: "pulse", stats: { speed: 5, accel: 5, handling: 5, jump: 5, power: 5 }, price: 0, hover: { amp: 0.07, freq: 3 }, sound: { wave: "sawtooth", base: 62, detune: 7 } },
  { id: "phantom", name: "Neon Phantom", tagline: "Silent blue apparition", deck: "#0a1a4a", accent: "#4f8cff", glow: "#3d7bff", trail: "#5aa2ff", trail2: "#b8d4ff", shape: "phantom", stats: { speed: 6, accel: 5, handling: 7, jump: 5, power: 5 }, price: 600, hover: { amp: 0.1, freq: 2.2 }, sound: { wave: "triangle", base: 90, detune: 3 } },
  { id: "blade", name: "Cyber Blade", tagline: "Razor aerodynamics", deck: "#2a2d36", accent: "#ff2bd6", glow: "#ff2bd6", trail: "#ff2bd6", trail2: "#ffffff", shape: "blade", stats: { speed: 7, accel: 7, handling: 6, jump: 4, power: 4 }, price: 1800, hover: { amp: 0.04, freq: 5 }, sound: { wave: "sawtooth", base: 78, detune: 14 } },
  { id: "thunder", name: "Thunder X", tagline: "Electric acceleration", deck: "#111111", accent: "#ffd400", glow: "#ffe11a", trail: "#ffe11a", trail2: "#ffffff", shape: "thunder", stats: { speed: 7, accel: 9, handling: 6, jump: 5, power: 4 }, price: 3500, hover: { amp: 0.05, freq: 7 }, sound: { wave: "square", base: 55, detune: 11 } },
  { id: "plasma", name: "Plasma Drift", tagline: "Violet energy core", deck: "#24104a", accent: "#b45bff", glow: "#a43cff", trail: "#a43cff", trail2: "#ff66f0", shape: "plasma", stats: { speed: 7, accel: 6, handling: 8, jump: 6, power: 7 }, price: 6000, hover: { amp: 0.12, freq: 2.6 }, sound: { wave: "sine", base: 110, detune: 9 } },
  { id: "quantum", name: "Quantum Surfer", tagline: "Phase-split levitation", deck: "#d9e6ee", accent: "#19f5c1", glow: "#19f5c1", trail: "#19f5c1", trail2: "#2ee6ff", shape: "quantum", stats: { speed: 8, accel: 7, handling: 8, jump: 8, power: 7 }, price: 10000, hover: { amp: 0.14, freq: 1.8 }, sound: { wave: "sine", base: 140, detune: 4 } },
  { id: "shadow", name: "Shadow Runner", tagline: "Stealth interceptor", deck: "#07070b", accent: "#2b2b38", glow: "#7a2cff", trail: "#4a1d99", trail2: "#8d8da8", shape: "shadow", stats: { speed: 8, accel: 8, handling: 9, jump: 6, power: 5 }, price: 0, achievement: "dodger", hover: { amp: 0.03, freq: 2 }, sound: { wave: "triangle", base: 48, detune: 2 } },
  { id: "inferno", name: "Inferno Core", tagline: "Molten overdrive", deck: "#3a0d08", accent: "#ff5a1f", glow: "#ff4d12", trail: "#ff6a00", trail2: "#ffd23f", shape: "inferno", stats: { speed: 10, accel: 8, handling: 6, jump: 6, power: 6 }, price: 0, achievement: "marathon", hover: { amp: 0.08, freq: 6 }, sound: { wave: "sawtooth", base: 44, detune: 20 } },
  { id: "frost", name: "Frost Glide", tagline: "Cryo-stabilised flight", deck: "#bfe9ff", accent: "#6fd6ff", glow: "#9fe8ff", trail: "#bff2ff", trail2: "#5ab8ff", shape: "frost", stats: { speed: 8, accel: 6, handling: 9, jump: 9, power: 8 }, price: 0, achievement: "collector", hover: { amp: 0.11, freq: 2.4 }, sound: { wave: "triangle", base: 120, detune: 6 } },
  { id: "galaxy", name: "Galaxy Vortex", tagline: "Premium cosmic drive", deck: "#140b33", accent: "#ff9de2", glow: "#7c5cff", trail: "#7c5cff", trail2: "#ff9de2", shape: "galaxy", stats: { speed: 10, accel: 9, handling: 9, jump: 8, power: 9 }, price: 18000, level: 10, hover: { amp: 0.13, freq: 1.6 }, sound: { wave: "sine", base: 72, detune: 24 } },
];

export const boardById = (id: string) => BOARDS.find((b) => b.id === id) ?? BOARDS[0];

export const BOARD_MAX_LEVEL = 5;
export const boardUpgradeCost = (level: number) => Math.round(250 * Math.pow(1.7, level));

export function boardStats(def: BoardDef, level: number): Record<StatKey, number> {
  const bonus = level * 0.4;
  return {
    speed: def.stats.speed + bonus,
    accel: def.stats.accel + bonus,
    handling: def.stats.handling + bonus,
    jump: def.stats.jump + bonus,
    power: def.stats.power + bonus,
  };
}

export type UpgradeId = "magnet" | "shield" | "coinMult" | "startBoost" | "duration" | "coinBonus";

export const UPGRADES: { id: UpgradeId; name: string; icon: string; desc: string; effect: (l: number) => string; base: number }[] = [
  { id: "magnet", name: "Magnet Duration", icon: "🧲", desc: "Magnetic field lasts longer.", effect: (l) => `+${l * 2}s magnet`, base: 200 },
  { id: "shield", name: "Shield Duration", icon: "🛡️", desc: "Energy barrier holds longer.", effect: (l) => `+${l * 2}s shield`, base: 220 },
  { id: "coinMult", name: "Coin Multiplier", icon: "✨", desc: "Chance for each coin to count double.", effect: (l) => `${l * 8}% double chance`, base: 350 },
  { id: "startBoost", name: "Starting Boost", icon: "🚀", desc: "Launch each run with a speed boost.", effect: (l) => (l ? `${l * 1.5}s launch boost` : "No launch boost"), base: 300 },
  { id: "duration", name: "Power-Up Duration", icon: "⏳", desc: "All timed power-ups last longer.", effect: (l) => `+${l * 8}% duration`, base: 280 },
  { id: "coinBonus", name: "Coin Collection Bonus", icon: "💰", desc: "Extra coins banked after every run.", effect: (l) => `+${l * 10}% end bonus`, base: 320 },
];
export const UPGRADE_MAX = 5;
export const upgradeCost = (base: number, level: number) => Math.round((base * Math.pow(1.85, level)) / 10) * 10;

export type PowerId = "shield" | "magnet" | "boost" | "double" | "emp" | "slowmo" | "multi";

export const POWERS: Record<PowerId, { name: string; icon: string; color: string; duration: number; manual: boolean }> = {
  shield: { name: "Shield", icon: "🛡️", color: "#35e0ff", duration: 10, manual: false },
  magnet: { name: "Magnet", icon: "🧲", color: "#ff3d7f", duration: 9, manual: false },
  double: { name: "Double Coins", icon: "×2", color: "#ffc93d", duration: 10, manual: false },
  multi: { name: "Score Multiplier", icon: "★", color: "#b56bff", duration: 12, manual: false },
  boost: { name: "Speed Boost", icon: "⚡", color: "#ff8a1f", duration: 4.5, manual: true },
  emp: { name: "EMP Blast", icon: "💥", color: "#4d7dff", duration: 0, manual: true },
  slowmo: { name: "Slow Motion", icon: "⏱", color: "#4dffb0", duration: 6, manual: true },
};

export interface EnvDef {
  name: string;
  sky: string;
  horizon: string;
  fog: string;
  fogDensity: number;
  road: string;
  line: string;
  edge: string;
  windows: string[];
  hill: number;
  buildingScale: number;
}

export const ENVS: EnvDef[] = [
  { name: "Neon Downtown", sky: "#070824", horizon: "#3a1670", fog: "#1a0f40", fogDensity: 0.0095, road: "#141828", line: "#2ee6ff", edge: "#ff2bd6", windows: ["#2ee6ff", "#ff2bd6", "#8a5bff", "#ffb347"], hill: 0.5, buildingScale: 1 },
  { name: "Cyber Highway", sky: "#04122e", horizon: "#0f5a8a", fog: "#0a2748", fogDensity: 0.0075, road: "#182033", line: "#ffffff", edge: "#2ee6ff", windows: ["#2ee6ff", "#3d7bff", "#ffffff"], hill: 1.4, buildingScale: 0.8 },
  { name: "Sky District", sky: "#1a1454", horizon: "#e2639a", fog: "#4a2a6e", fogDensity: 0.0065, road: "#23223f", line: "#ffd9f2", edge: "#ff8ad0", windows: ["#ff9de2", "#9ad8ff", "#ffd27a"], hill: 2.0, buildingScale: 1.5 },
  { name: "Industrial Sector", sky: "#140a0a", horizon: "#7a2e0c", fog: "#2a140e", fogDensity: 0.011, road: "#1d1a18", line: "#ffb000", edge: "#ff6a00", windows: ["#ff8a1f", "#ffb000", "#ff4d12"], hill: 0.6, buildingScale: 0.7 },
  { name: "Underground Metro", sky: "#020307", horizon: "#07121a", fog: "#050b12", fogDensity: 0.014, road: "#12151b", line: "#4dffb0", edge: "#2ee6ff", windows: ["#4dffb0", "#2ee6ff"], hill: 0, buildingScale: 0.5 },
  { name: "Energy District", sky: "#02141a", horizon: "#0b7a6a", fog: "#062a2c", fogDensity: 0.009, road: "#101f24", line: "#19f5c1", edge: "#19f5c1", windows: ["#19f5c1", "#2ee6ff", "#c8ff4d"], hill: 0.8, buildingScale: 0.9 },
  { name: "Digital Skyline", sky: "#05021a", horizon: "#2b1fa8", fog: "#0e0838", fogDensity: 0.008, road: "#0d0b24", line: "#8a5bff", edge: "#2ee6ff", windows: ["#8a5bff", "#2ee6ff", "#ff2bd6"], hill: 1.6, buildingScale: 1.1 },
  { name: "Nightfall District", sky: "#010207", horizon: "#1a0a33", fog: "#070414", fogDensity: 0.012, road: "#0c0d15", line: "#ff2bd6", edge: "#ff8a1f", windows: ["#ff2bd6", "#ff8a1f", "#2ee6ff"], hill: 0.7, buildingScale: 1.2 },
];

export const envIndexAt = (d: number) => Math.floor(Math.max(0, d) / ENV_LENGTH) % ENVS.length;

/** Track elevation. Amplitude is blended across environment borders so there are no seams. */
export function hillAt(d: number) {
  const x = Math.max(0, d);
  const i = Math.floor(x / ENV_LENGTH);
  const local = x - i * ENV_LENGTH;
  const cur = ENVS[i % ENVS.length].hill;
  const prev = i > 0 ? ENVS[(i - 1) % ENVS.length].hill : cur;
  const k = Math.min(1, local / 90);
  const amp = prev + (cur - prev) * k * k * (3 - 2 * k);
  return Math.sin(x * 0.035) * amp;
}

/** Deterministic pseudo random in [0,1). */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
