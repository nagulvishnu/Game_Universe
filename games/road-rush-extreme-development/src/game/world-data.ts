export type EnvId = "city" | "highway" | "mountain" | "coast" | "country" | "desert";

export interface EnvTheme {
  id: EnvId;
  name: string;
  skyTop: string;
  skyBottom: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sun: string;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ground: string;
  ground2: string;
  twoWay: boolean;
  night: number; // how lit windows / lamps are 0..1
}

export const ENVS: Record<EnvId, EnvTheme> = {
  city: { id: "city", name: "City Streets", skyTop: "#1d2b53", skyBottom: "#f29e6d", fog: "#b9877b", fogNear: 90, fogFar: 520, sun: "#ffc08a", sunIntensity: 1.7, sunDir: [-0.6, 0.35, 0.5], hemiSky: "#a9b9e8", hemiGround: "#4a3f3a", hemiIntensity: 1.1, ground: "#4c4f55", ground2: "#5a5d63", twoWay: true, night: 1 },
  highway: { id: "highway", name: "Interstate Highway", skyTop: "#2f6fc4", skyBottom: "#c9def0", fog: "#bfd4e6", fogNear: 140, fogFar: 700, sun: "#fff3da", sunIntensity: 2.4, sunDir: [0.4, 0.8, 0.3], hemiSky: "#cfe4ff", hemiGround: "#5b6b45", hemiIntensity: 1.0, ground: "#567d3a", ground2: "#6b8c42", twoWay: false, night: 0 },
  mountain: { id: "mountain", name: "Mountain Pass", skyTop: "#3b6fb0", skyBottom: "#d6e4ee", fog: "#b7c9d6", fogNear: 100, fogFar: 600, sun: "#fff0d6", sunIntensity: 2.2, sunDir: [-0.5, 0.6, -0.4], hemiSky: "#c5dcf5", hemiGround: "#4b4a40", hemiIntensity: 1.0, ground: "#47603a", ground2: "#77716a", twoWay: true, night: 0 },
  coast: { id: "coast", name: "Coastal Road", skyTop: "#1477d1", skyBottom: "#ffe2b8", fog: "#cfe0e8", fogNear: 160, fogFar: 800, sun: "#ffe6b5", sunIntensity: 2.7, sunDir: [-0.8, 0.45, 0.2], hemiSky: "#d4ecff", hemiGround: "#8a7a58", hemiIntensity: 1.0, ground: "#b9a36c", ground2: "#718a48", twoWay: true, night: 0 },
  country: { id: "country", name: "Countryside", skyTop: "#3f87d6", skyBottom: "#dcecf6", fog: "#c5dbe0", fogNear: 130, fogFar: 650, sun: "#fff1cf", sunIntensity: 2.4, sunDir: [0.6, 0.6, -0.3], hemiSky: "#d2e8ff", hemiGround: "#56622f", hemiIntensity: 1.05, ground: "#5f8f36", ground2: "#a8a043", twoWay: true, night: 0 },
  desert: { id: "desert", name: "Desert Highway", skyTop: "#3a3170", skyBottom: "#ff9a52", fog: "#e39a6c", fogNear: 150, fogFar: 750, sun: "#ffab5c", sunIntensity: 2.6, sunDir: [0.15, 0.22, 0.95], hemiSky: "#ffd0b0", hemiGround: "#7a4a30", hemiIntensity: 0.95, ground: "#c98a4f", ground2: "#d9a266", twoWay: false, night: 0.4 },
};

export const ENV_ORDER: EnvId[] = ["highway", "coast", "country", "mountain", "desert", "city"];

export interface CircuitDef {
  id: string;
  name: string;
  env: EnvId;
  laps: number;
  reward: number;
  difficulty: string;
  /** control points [x, z, y] */
  points: [number, number, number][];
  tunnel?: [number, number]; // fraction of lap
  bridge?: [number, number];
}

const polar = (radii: number[], heights: number[], sx = 1, sz = 1): [number, number, number][] =>
  radii.map((r, i) => {
    const a = (i / radii.length) * Math.PI * 2;
    return [Math.sin(a) * r * sx, Math.cos(a) * r * sz, heights[i % heights.length]];
  });

export const CIRCUITS: CircuitDef[] = [
  { id: "harbor", name: "Downtown Grand Prix", env: "city", laps: 3, reward: 1400, difficulty: "Technical",
    points: [[0, 0, 0], [0, 180, 0], [0, 330, 0], [50, 390, 0], [160, 400, 0], [300, 400, 4], [370, 340, 8], [360, 240, 8], [270, 200, 4], [260, 110, 0], [360, 60, 0], [380, -60, 0], [320, -150, 0], [180, -160, 0], [50, -150, 0], [5, -100, 0]],
    bridge: [0.36, 0.45] },
  { id: "speedway", name: "Interstate Loop", env: "highway", laps: 3, reward: 1200, difficulty: "Fast", points: polar([330, 350, 420, 470, 380, 300, 330, 440, 480, 400, 340, 320], [0, 0, 3, 8, 8, 3, 0, 0, 0, 0, 0, 0], 1, 1.25), tunnel: [0.62, 0.7], bridge: [0.22, 0.29] },
  { id: "summit", name: "Summit Serpent", env: "mountain", laps: 2, reward: 1700, difficulty: "Hairpins",
    points: [[0, 0, 0], [0, 200, 6], [20, 330, 14], [100, 390, 20], [220, 380, 28], [330, 420, 36], [430, 370, 40], [420, 270, 36], [320, 240, 32], [210, 250, 28], [150, 200, 24], [180, 130, 20], [290, 120, 18], [420, 110, 22], [500, 30, 24], [470, -80, 18], [360, -100, 14], [280, -40, 12], [190, -60, 10], [160, -150, 7], [60, -170, 3], [0, -110, 0]],
    tunnel: [0.08, 0.15] },
  { id: "azure", name: "Azure Coastline", env: "coast", laps: 2, reward: 1600, difficulty: "Flowing", points: polar([420, 470, 390, 300, 380, 500, 520, 420, 330, 250, 330, 420, 380, 370], [2, 6, 12, 8, 3, 2, 2, 5, 14, 18, 10, 4, 2, 2], 0.85, 1.3) },
  { id: "meadow", name: "Meadowbrook Run", env: "country", laps: 3, reward: 1300, difficulty: "Rolling", points: polar([280, 330, 250, 190, 290, 360, 330, 240, 300, 340, 260, 240], [0, 6, 13, 5, 0, 8, 2, 0, 9, 16, 7, 1], 1.05, 1.1), bridge: [0.55, 0.61] },
  { id: "mesa", name: "Mesa Sunset", env: "desert", laps: 3, reward: 1500, difficulty: "Top speed", points: [[0, 0, 0], [0, 300, 0], [0, 560, 0], [60, 660, 2], [180, 670, 4], [260, 590, 4], [250, 470, 6], [330, 380, 10], [470, 340, 6], [520, 220, 0], [480, 60, 0], [500, -100, 8], [420, -220, 8], [260, -240, 2], [100, -230, 0], [10, -150, 0]] },
];

export type ModeId = "endless" | "circuit" | "timetrial" | "traffic" | "free";

export const MODES: { id: ModeId; name: string; icon: string; desc: string }[] = [
  { id: "endless", name: "Endless Highway", icon: "∞", desc: "Dodge traffic, grab coins, survive. Speed and density climb the further you go." },
  { id: "circuit", name: "Circuit Racing", icon: "🏁", desc: "Grid start against five AI rivals over multiple laps on designed tracks." },
  { id: "timetrial", name: "Time Trial", icon: "⏱", desc: "Hit every checkpoint and beat bronze, silver and gold target times." },
  { id: "traffic", name: "Traffic Challenge", icon: "🚦", desc: "Cover the distance through dense traffic. Near misses pay. Crashes don't." },
  { id: "free", name: "Free Drive", icon: "🧭", desc: "No clock, no pressure. Tour all six regions, turn around, test any ride." },
];

export interface TrialDef { id: string; name: string; env: EnvId; length: number; seed: number; reward: number }
export const TRIALS: TrialDef[] = [
  { id: "t-coast", name: "Lighthouse Sprint", env: "coast", length: 3200, seed: 11, reward: 900 },
  { id: "t-country", name: "Orchard Dash", env: "country", length: 3800, seed: 23, reward: 1100 },
  { id: "t-mountain", name: "Eagle Ridge Climb", env: "mountain", length: 4200, seed: 37, reward: 1500 },
  { id: "t-desert", name: "Dust Devil Mile", env: "desert", length: 5200, seed: 51, reward: 1600 },
  { id: "t-city", name: "Midtown Rush", env: "city", length: 3600, seed: 77, reward: 1300 },
];

export const trialPar = (length: number): [number, number, number] => [length / 60, length / 51, length / 40];

export interface TrafficDef { id: string; name: string; env: EnvId; distance: number; density: number; reward: number }
export const TRAFFIC_LEVELS: TrafficDef[] = [
  { id: "c1", name: "Morning Commute", env: "highway", distance: 2500, density: 1.0, reward: 800 },
  { id: "c2", name: "Desert Convoy", env: "desert", distance: 4000, density: 1.35, reward: 1400 },
  { id: "c3", name: "Downtown Gridlock", env: "city", distance: 4500, density: 1.6, reward: 2000 },
  { id: "c4", name: "Holiday Exodus", env: "highway", distance: 7000, density: 2.0, reward: 3500 },
];
