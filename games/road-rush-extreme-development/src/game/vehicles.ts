export type Category = "car" | "bike";

export interface VehicleSpec {
  id: string;
  name: string;
  cat: Category;
  blurb: string;
  price: number;
  level: number;
  top: number; // km/h
  accel: number; // m/s^2 from standstill
  handling: number; // 1..10
  braking: number; // m/s^2
  stability: number; // 1..10
  nitro: number; // seconds of boost
  color: string;
  engine: { base: number; range: number; wave: OscillatorType; growl: number; electric?: boolean };
  offroad?: number; // 0..1 off-road ability
}

export const CARS: VehicleSpec[] = [
  { id: "coupe", name: "Vento Sports Coupe", cat: "car", blurb: "Balanced and forgiving. The perfect first ride.", price: 0, level: 1, top: 232, accel: 9, handling: 7, braking: 24, stability: 7, nitro: 4, color: "#d92d20", engine: { base: 48, range: 150, wave: "sawtooth", growl: 0.5 } },
  { id: "hatch", name: "Kestrel RS Hatch", cat: "car", blurb: "Short wheelbase, razor turn-in, punchy turbo.", price: 6500, level: 2, top: 238, accel: 10.2, handling: 8.6, braking: 26, stability: 6, nitro: 4, color: "#1769e0", engine: { base: 55, range: 175, wave: "sawtooth", growl: 0.35 } },
  { id: "classic", name: "Aurelia 67 Classic", cat: "car", blurb: "Timeless lines and a tail that loves to drift.", price: 9000, level: 3, top: 228, accel: 9.4, handling: 6.4, braking: 21, stability: 5, nitro: 4.5, color: "#0f6b4f", engine: { base: 44, range: 130, wave: "sawtooth", growl: 0.8 } },
  { id: "sedan", name: "Regent V8 Sedan", cat: "car", blurb: "Heavy, planted and unbothered by impacts.", price: 12000, level: 4, top: 256, accel: 9.6, handling: 6.6, braking: 26, stability: 9.5, nitro: 5, color: "#1c2333", engine: { base: 40, range: 120, wave: "triangle", growl: 0.6 } },
  { id: "suv", name: "Atlas Trail SUV", cat: "car", blurb: "Shrugs off shoulders, sand and crashes.", price: 14000, level: 4, top: 215, accel: 8.8, handling: 6, braking: 23, stability: 9, nitro: 5.5, color: "#6b6f4a", offroad: 0.95, engine: { base: 36, range: 105, wave: "square", growl: 0.7 } },
  { id: "muscle", name: "Brawler 440", cat: "car", blurb: "Brutal launch, big V8 rumble, wild rear end.", price: 18000, level: 5, top: 272, accel: 12.2, handling: 5.8, braking: 22, stability: 6.5, nitro: 5.5, color: "#f08a00", engine: { base: 34, range: 112, wave: "sawtooth", growl: 1 } },
  { id: "supercar", name: "Sirocco GT", cat: "car", blurb: "Mid-engine precision with serious pace.", price: 38000, level: 8, top: 312, accel: 13, handling: 8.4, braking: 31, stability: 7.5, nitro: 5, color: "#ffc400", engine: { base: 62, range: 230, wave: "sawtooth", growl: 0.6 } },
  { id: "electric", name: "Volta E-Hyper", cat: "car", blurb: "Instant silent torque. Near-zero lag.", price: 52000, level: 10, top: 305, accel: 16, handling: 8, braking: 32, stability: 8.5, nitro: 4.5, color: "#e8eef4", engine: { base: 120, range: 620, wave: "sine", growl: 0, electric: true } },
  { id: "track", name: "Apex R1 Track", cat: "car", blurb: "Huge downforce. Corners like it's on rails.", price: 64000, level: 12, top: 318, accel: 14, handling: 10, braking: 38, stability: 8, nitro: 4.5, color: "#0aa5a5", engine: { base: 74, range: 260, wave: "square", growl: 0.4 } },
  { id: "hypercar", name: "Imperator W16", cat: "car", blurb: "The fastest thing on four wheels.", price: 98000, level: 15, top: 372, accel: 15.4, handling: 8.8, braking: 36, stability: 9, nitro: 6, color: "#2436b8", engine: { base: 52, range: 210, wave: "sawtooth", growl: 0.9 } },
];

export const BIKES: VehicleSpec[] = [
  { id: "light", name: "Sparrow 300", cat: "bike", blurb: "Featherweight and flickable. Great for learning.", price: 0, level: 1, top: 196, accel: 9, handling: 8.8, braking: 23, stability: 5.5, nitro: 3.5, color: "#12a150", engine: { base: 80, range: 260, wave: "sawtooth", growl: 0.3 } },
  { id: "naked", name: "Riot 650 Naked", cat: "bike", blurb: "Upright street fighter with mid-range punch.", price: 5500, level: 2, top: 228, accel: 11, handling: 8.8, braking: 25, stability: 5.5, nitro: 4, color: "#ff5a1f", engine: { base: 66, range: 220, wave: "square", growl: 0.5 } },
  { id: "cruiser", name: "Ironclad Cruiser", cat: "bike", blurb: "Low, long and stable with thunderous V-twin.", price: 8000, level: 3, top: 206, accel: 9.8, handling: 6.4, braking: 21, stability: 8.5, nitro: 5, color: "#191919", engine: { base: 28, range: 80, wave: "square", growl: 1 } },
  { id: "adventure", name: "Nomad 900 ADV", cat: "bike", blurb: "Long travel suspension. Sand is no problem.", price: 11000, level: 4, top: 222, accel: 10.2, handling: 7.8, braking: 24, stability: 7.5, nitro: 4.5, color: "#d8a200", offroad: 0.95, engine: { base: 50, range: 150, wave: "sawtooth", growl: 0.6 } },
  { id: "sport", name: "Falcon 600 Sport", cat: "bike", blurb: "Full fairing, high revs, sharp handling.", price: 16000, level: 5, top: 268, accel: 12.6, handling: 9, braking: 28, stability: 6, nitro: 4, color: "#1366d6", engine: { base: 92, range: 320, wave: "sawtooth", growl: 0.35 } },
  { id: "touring", name: "Meridian GT Tourer", cat: "bike", blurb: "Comfortable, fast and very hard to upset.", price: 22000, level: 7, top: 255, accel: 11, handling: 7, braking: 26, stability: 9, nitro: 6, color: "#7a1531", engine: { base: 42, range: 120, wave: "triangle", growl: 0.5 } },
  { id: "superbike", name: "Raptor 1000 RR", cat: "bike", blurb: "A litre of fury. Wheelies on demand.", price: 36000, level: 9, top: 302, accel: 15, handling: 9.2, braking: 31, stability: 6, nitro: 4.5, color: "#e11d2e", engine: { base: 78, range: 300, wave: "sawtooth", growl: 0.6 } },
  { id: "racing", name: "GP Replica V4", cat: "bike", blurb: "Grand prix geometry for committed riders.", price: 52000, level: 11, top: 318, accel: 15.6, handling: 9.8, braking: 36, stability: 6.5, nitro: 4.5, color: "#f4f4f5", engine: { base: 86, range: 330, wave: "square", growl: 0.55 } },
  { id: "trackbike", name: "Scalpel Track R", cat: "bike", blurb: "Stripped for lap records. Ultimate lean.", price: 68000, level: 13, top: 322, accel: 16, handling: 10, braking: 39, stability: 7, nitro: 4, color: "#7c3aed", engine: { base: 96, range: 340, wave: "sawtooth", growl: 0.5 } },
  { id: "hyperbike", name: "Eclipse H2 Hyper", cat: "bike", blurb: "Supercharged missile. Hold on.", price: 95000, level: 16, top: 365, accel: 18, handling: 9, braking: 35, stability: 8, nitro: 6, color: "#0b3d2e", engine: { base: 70, range: 280, wave: "sawtooth", growl: 0.85 } },
];

export const ALL_VEHICLES = [...CARS, ...BIKES];
export const getVehicle = (id: string) => ALL_VEHICLES.find((v) => v.id === id) ?? CARS[0];

export const UPGRADE_KEYS = ["engine", "acceleration", "topSpeed", "brakes", "handling", "tires", "nitro", "suspension"] as const;
export type UpgradeKey = (typeof UPGRADE_KEYS)[number];
export type Upgrades = Partial<Record<UpgradeKey, number>>;
export const MAX_UPGRADE = 5;

export const UPGRADE_INFO: Record<UpgradeKey, { label: string; desc: string }> = {
  engine: { label: "Engine", desc: "+3% power and +1% top speed per level" },
  acceleration: { label: "Acceleration", desc: "+5% launch and mid-range pull per level" },
  topSpeed: { label: "Maximum Speed", desc: "+3% top speed per level" },
  brakes: { label: "Brakes", desc: "+7% stopping power per level" },
  handling: { label: "Handling", desc: "+5% steering response per level" },
  tires: { label: "Tires", desc: "+5% cornering grip per level" },
  nitro: { label: "Nitro Capacity", desc: "+14% boost duration per level" },
  suspension: { label: "Suspension", desc: "Better stability, less damage, better off-road" },
};

export interface Perf {
  top: number; // m/s
  accel: number;
  braking: number;
  response: number; // steering response multiplier
  grip: number; // lateral accel limit m/s^2
  stability: number;
  nitro: number;
  offroad: number;
}

export function computePerf(v: VehicleSpec, u: Upgrades = {}): Perf {
  const l = (k: UpgradeKey) => u[k] ?? 0;
  return {
    top: (v.top / 3.6) * (1 + 0.01 * l("engine") + 0.03 * l("topSpeed")),
    accel: v.accel * (1 + 0.03 * l("engine") + 0.05 * l("acceleration")),
    braking: v.braking * (1 + 0.07 * l("brakes")),
    response: (0.55 + v.handling * 0.075) * (1 + 0.05 * l("handling")),
    grip: (12 + v.handling * 1.35) * (1 + 0.05 * l("tires")),
    stability: Math.min(12, v.stability + 0.5 * l("suspension")),
    nitro: v.nitro * (1 + 0.14 * l("nitro")),
    offroad: Math.min(1, (v.offroad ?? 0.35) + 0.07 * l("suspension")),
  };
}

export function upgradeCost(v: VehicleSpec, level: number) {
  return Math.round((Math.max(700, v.price * 0.045) * (level + 1)) / 50) * 50;
}

/** 0..100 bars for UI */
export function statBars(v: VehicleSpec, u: Upgrades = {}) {
  const p = computePerf(v, u);
  const c = (n: number) => Math.max(5, Math.min(100, n));
  return [
    { label: "Top Speed", value: c(((p.top * 3.6 - 120) / 320) * 100), text: `${Math.round(p.top * 3.6)} km/h` },
    { label: "Acceleration", value: c((p.accel / 23) * 100), text: p.accel.toFixed(1) },
    { label: "Handling", value: c(((p.grip - 10) / 24) * 100), text: (p.grip / 2.8).toFixed(1) },
    { label: "Braking", value: c((p.braking / 52) * 100), text: p.braking.toFixed(0) },
    { label: "Stability", value: c((p.stability / 12) * 100), text: p.stability.toFixed(1) },
    { label: "Nitro", value: c((p.nitro / 10.5) * 100), text: `${p.nitro.toFixed(1)}s` },
  ];
}

// ---------------- Customisation ----------------
export interface Option {
  id: string;
  label: string;
  price: number;
  color?: string;
  level?: number;
  reward?: boolean; // only unlocked through missions
}

const paint = (id: string, label: string, color: string, price = 300, extra: Partial<Option> = {}): Option => ({ id, label, color, price, ...extra });

export const PAINTS: Option[] = [
  paint("stock", "Factory", "", 0),
  paint("red", "Rosso", "#c8102e"),
  paint("blue", "Azure", "#1565d8"),
  paint("yellow", "Solar", "#f7b500"),
  paint("green", "Racing Green", "#0b5d3b"),
  paint("white", "Pearl White", "#eef1f5"),
  paint("black", "Obsidian", "#0c0d10"),
  paint("silver", "Silver", "#9aa3ad"),
  paint("orange", "Sunset", "#ff6a13"),
  paint("purple", "Violet", "#5b21b6"),
  paint("pink", "Magenta", "#d61f7a"),
  paint("gold", "Champion Gold", "#c9a227", 0, { reward: true }),
  paint("midnight", "Midnight Teal", "#063f46", 0, { reward: true }),
];

export const CUSTOM_OPTIONS: Record<string, Option[]> = {
  paint: PAINTS,
  finish: [
    { id: "gloss", label: "Gloss", price: 0 },
    { id: "metallic", label: "Metallic", price: 600 },
    { id: "matte", label: "Matte", price: 800 },
    { id: "chrome", label: "Chrome", price: 2500, level: 6 },
  ],
  decal: [
    { id: "none", label: "None", price: 0 },
    { id: "stripes", label: "Twin Stripes", price: 500 },
    { id: "center", label: "Center Stripe", price: 450 },
    { id: "side", label: "Side Blades", price: 650 },
    { id: "number", label: "Race Number", price: 900 },
    { id: "champion", label: "Champion Livery", price: 0, reward: true },
  ],
  wheels: [
    { id: "five", label: "Five Spoke", price: 0 },
    { id: "multi", label: "Multi Spoke", price: 700 },
    { id: "mesh", label: "Cross Mesh", price: 1100 },
    { id: "aero", label: "Aero Disc", price: 1300 },
    { id: "goldr", label: "Gold Forged", price: 2400, level: 5 },
  ],
  spoiler: [
    { id: "stock", label: "Stock", price: 0 },
    { id: "lip", label: "Lip Spoiler", price: 500 },
    { id: "wing", label: "GT Wing", price: 1600 },
    { id: "bigwing", label: "Attack Wing", price: 2800, level: 4 },
  ],
  kit: [
    { id: "stock", label: "Stock", price: 0 },
    { id: "street", label: "Street Kit", price: 1200 },
    { id: "wide", label: "Widebody", price: 3200, level: 5 },
  ],
  headlights: [
    { id: "white", label: "Xenon White", price: 0, color: "#eaf4ff" },
    { id: "warm", label: "Warm Halogen", price: 300, color: "#ffd9a0" },
    { id: "ice", label: "Ice Blue", price: 600, color: "#8fd0ff" },
    { id: "lemon", label: "Le Mans Yellow", price: 600, color: "#ffe44d" },
  ],
  neon: [
    { id: "off", label: "Off", price: 0 },
    { id: "cyan", label: "Cyan", price: 900, color: "#00e5ff" },
    { id: "red", label: "Red", price: 900, color: "#ff2a3c" },
    { id: "violet", label: "Violet", price: 900, color: "#9d4dff" },
    { id: "lime", label: "Lime", price: 900, color: "#7dff3a" },
    { id: "amber", label: "Amber", price: 0, color: "#ffb000", reward: true },
  ],
  exhaust: [
    { id: "stock", label: "Stock", price: 0 },
    { id: "dual", label: "Big Bore", price: 600 },
    { id: "quad", label: "Titanium Race", price: 1500 },
  ],
  fairing: [
    { id: "stock", label: "Factory", price: 0 },
    { id: "race", label: "Race Fairing", price: 1500 },
    { id: "stripped", label: "Stripped", price: 900 },
    { id: "screen", label: "Tall Screen", price: 700 },
  ],
  suit: [
    { id: "black", label: "Black Leather", price: 0, color: "#17181c" },
    { id: "red", label: "Red", price: 400, color: "#a4161a" },
    { id: "blue", label: "Blue", price: 400, color: "#1d4ed8" },
    { id: "white", label: "White", price: 500, color: "#e5e7eb" },
    { id: "hivis", label: "Hi-Vis", price: 500, color: "#c6f000" },
    { id: "gold", label: "Legend Gold", price: 0, color: "#c9a227", reward: true },
  ],
  helmet: [
    { id: "gloss", label: "Solid White", price: 0, color: "#f1f5f9" },
    { id: "black", label: "Stealth", price: 350, color: "#111215" },
    { id: "red", label: "Flame", price: 500, color: "#dc2626" },
    { id: "cyan", label: "Wave", price: 500, color: "#06b6d4" },
    { id: "yellow", label: "Volt", price: 500, color: "#facc15" },
    { id: "chrome", label: "Mirror Chrome", price: 1800, color: "#cbd5e1", level: 6 },
  ],
};

export const CAR_SLOTS = ["paint", "finish", "decal", "wheels", "spoiler", "kit", "headlights", "neon", "exhaust"];
export const BIKE_SLOTS = ["paint", "finish", "fairing", "decal", "wheels", "exhaust", "suit", "helmet", "headlights"];
export const SLOT_LABEL: Record<string, string> = { paint: "Paint", finish: "Finish", decal: "Decals", wheels: "Wheels", spoiler: "Spoiler", kit: "Body Kit", headlights: "Headlights", neon: "Underglow", exhaust: "Exhaust", fairing: "Fairing", suit: "Rider Suit", helmet: "Helmet" };

export type Custom = Record<string, string>;
export function optionOf(slot: string, custom: Custom): Option {
  const list = CUSTOM_OPTIONS[slot];
  return list.find((o) => o.id === custom[slot]) ?? list[0];
}
export function paintColor(v: VehicleSpec, custom: Custom) {
  return optionOf("paint", custom).color || v.color;
}
