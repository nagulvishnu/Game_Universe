/** Per-run counters. Also used as deltas for lifetime statistics and mission progress. */
export interface RunStats {
  distance: number;
  coins: number;
  avoided: number;
  powerups: number;
  boosts: number;
  airCoins: number;
  time: number;
  cleanDistance: number;
  score: number;
  tokens: number;
}

export const emptyRun = (): RunStats => ({
  distance: 0, coins: 0, avoided: 0, powerups: 0, boosts: 0, airCoins: 0, time: 0, cleanDistance: 0, score: 0, tokens: 0,
});

export interface MissionDef {
  id: string;
  title: (t: number) => string;
  stat: keyof RunStats;
  target: number;
  /** "total" accumulates across runs, "run" must be achieved in a single run */
  scope: "total" | "run";
  coins: number;
  xp: number;
}

export const MISSIONS: MissionDef[] = [
  { id: "travel", title: (t) => `Travel ${t.toLocaleString()} meters`, stat: "distance", target: 2000, scope: "total", coins: 200, xp: 150 },
  { id: "coins", title: (t) => `Collect ${t} coins`, stat: "coins", target: 500, scope: "total", coins: 250, xp: 180 },
  { id: "avoid", title: (t) => `Avoid ${t} obstacles`, stat: "avoided", target: 100, scope: "total", coins: 250, xp: 200 },
  { id: "boost", title: (t) => `Use Speed Boost ${t} times`, stat: "boosts", target: 10, scope: "total", coins: 300, xp: 200 },
  { id: "power", title: (t) => `Collect ${t} power-ups`, stat: "powerups", target: 20, scope: "total", coins: 300, xp: 220 },
  { id: "survive", title: (t) => `Survive for ${Math.round(t / 60)} minutes in one run`, stat: "time", target: 300, scope: "run", coins: 800, xp: 500 },
  { id: "clean", title: (t) => `Travel ${t.toLocaleString()} m in one run without taking a hit`, stat: "cleanDistance", target: 1000, scope: "run", coins: 350, xp: 300 },
  { id: "air", title: (t) => `Collect ${t} coins while airborne`, stat: "airCoins", target: 50, scope: "total", coins: 250, xp: 200 },
];

export const DAILY_POOL: MissionDef[] = [
  { id: "d_dist", title: (t) => `Daily: ride ${t} m in one run`, stat: "distance", target: 1200, scope: "run", coins: 300, xp: 200 },
  { id: "d_coins", title: (t) => `Daily: grab ${t} coins`, stat: "coins", target: 200, scope: "total", coins: 250, xp: 150 },
  { id: "d_avoid", title: (t) => `Daily: dodge ${t} obstacles`, stat: "avoided", target: 60, scope: "total", coins: 250, xp: 150 },
  { id: "d_air", title: (t) => `Daily: ${t} airborne coins`, stat: "airCoins", target: 25, scope: "total", coins: 250, xp: 150 },
  { id: "d_power", title: (t) => `Daily: collect ${t} power-ups`, stat: "powerups", target: 8, scope: "total", coins: 250, xp: 150 },
  { id: "d_score", title: (t) => `Daily: score ${t.toLocaleString()} in one run`, stat: "score", target: 6000, scope: "run", coins: 350, xp: 200 },
  { id: "d_token", title: (t) => `Daily: find ${t} energy tokens`, stat: "tokens", target: 3, scope: "total", coins: 300, xp: 200 },
];

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function dailyFor(key: string): MissionDef[] {
  let seed = 0;
  for (const c of key) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const pool = [...DAILY_POOL];
  const out: MissionDef[] = [];
  for (let i = 0; i < 3; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    out.push(pool.splice((seed >>> 8) % pool.length, 1)[0]);
  }
  return out;
}

export interface MissionState {
  progress: number;
  tier: number;
  done?: boolean; // daily missions only complete once
}

/** General missions grow with each tier. */
export const tierTarget = (m: MissionDef, tier: number) => (m.stat === "time" ? m.target + tier * 60 : Math.round(m.target * (1 + tier * 0.5)));
export const tierReward = (v: number, tier: number) => Math.round(v * (1 + tier * 0.4));

export interface Lifetime {
  distance: number;
  bestDistance: number;
  coins: number;
  runs: number;
  avoided: number;
  powerups: number;
  score: number;
  bestScore: number;
  boosts: number;
  airCoins: number;
  time: number;
}

export interface AchievementCtx {
  life: Lifetime;
  run: RunStats;
  level: number;
  boards: number;
  missions: number;
}

export const ACHIEVEMENTS: { id: string; name: string; desc: string; goal: number; value: (c: AchievementCtx) => number; coins: number; xp: number; board?: string }[] = [
  { id: "first", name: "First Flight", desc: "Complete your first run", goal: 1, value: (c) => c.life.runs, coins: 100, xp: 100 },
  { id: "k1", name: "Kilometer Club", desc: "Reach 1,000 m in one run", goal: 1000, value: (c) => Math.max(c.run.distance, c.life.bestDistance), coins: 200, xp: 200 },
  { id: "marathon", name: "Neon Marathon", desc: "Reach 3,000 m in one run", goal: 3000, value: (c) => Math.max(c.run.distance, c.life.bestDistance), coins: 500, xp: 500, board: "inferno" },
  { id: "legend", name: "City Legend", desc: "Reach 6,000 m in one run", goal: 6000, value: (c) => Math.max(c.run.distance, c.life.bestDistance), coins: 1500, xp: 1200 },
  { id: "rich", name: "Credit Hoarder", desc: "Collect 2,500 coins in total", goal: 2500, value: (c) => c.life.coins, coins: 400, xp: 300 },
  { id: "dodger", name: "Ghost Protocol", desc: "Avoid 500 obstacles in total", goal: 500, value: (c) => c.life.avoided, coins: 500, xp: 500, board: "shadow" },
  { id: "collector", name: "Power Collector", desc: "Collect 50 power-ups", goal: 50, value: (c) => c.life.powerups, coins: 500, xp: 500, board: "frost" },
  { id: "overdrive", name: "Overdrive", desc: "Use Speed Boost 25 times", goal: 25, value: (c) => c.life.boosts, coins: 400, xp: 300 },
  { id: "airtime", name: "Sky Harvester", desc: "Collect 150 coins while airborne", goal: 150, value: (c) => c.life.airCoins, coins: 400, xp: 350 },
  { id: "flawless", name: "Untouchable", desc: "Ride 1,500 m without taking a hit", goal: 1500, value: (c) => c.run.cleanDistance, coins: 600, xp: 500 },
  { id: "score", name: "High Roller", desc: "Score 25,000 in one run", goal: 25000, value: (c) => Math.max(c.run.score, c.life.bestScore), coins: 700, xp: 600 },
  { id: "garage", name: "Board Baron", desc: "Own 5 hoverboards", goal: 5, value: (c) => c.boards, coins: 800, xp: 600 },
  { id: "agent", name: "Field Agent", desc: "Complete 10 missions", goal: 10, value: (c) => c.missions, coins: 700, xp: 500 },
  { id: "veteran", name: "Veteran Rider", desc: "Reach player level 10", goal: 10, value: (c) => c.level, coins: 1000, xp: 0 },
];

export const xpForLevel = (level: number) => 500 + (level - 1) * 250;

export function levelFromXp(xp: number) {
  let level = 1;
  let rest = xp;
  while (rest >= xpForLevel(level)) {
    rest -= xpForLevel(level);
    level++;
  }
  return { level, into: rest, need: xpForLevel(level) };
}
