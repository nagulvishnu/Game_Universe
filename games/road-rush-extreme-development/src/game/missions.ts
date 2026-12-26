export interface Stats {
  totalRaces: number;
  wins: number;
  totalDistance: number; // m
  bestSpeed: number; // km/h
  driftDistance: number; // m
  driftScore: number;
  nearMisses: number;
  overtakes: number;
  cleanRaces: number;
  mountainFinishes: number;
  bikeWins: number;
  trialTargets: number;
  trafficClears: number;
  bestEndless: number; // m
  coinsPicked: number;
  playTime: number;
}

export const EMPTY_STATS: Stats = {
  totalRaces: 0, wins: 0, totalDistance: 0, bestSpeed: 0, driftDistance: 0, driftScore: 0, nearMisses: 0, overtakes: 0,
  cleanRaces: 0, mountainFinishes: 0, bikeWins: 0, trialTargets: 0, trafficClears: 0, bestEndless: 0, coinsPicked: 0, playTime: 0,
};

export interface Goal {
  id: string;
  title: string;
  desc: string;
  stat: keyof Stats;
  target: number;
  coins: number;
  xp: number;
  unlock?: [slot: string, option: string];
  unit?: "m" | "km";
}

export const MISSIONS: Goal[] = [
  { id: "m200", title: "Double Ton", desc: "Reach 200 km/h", stat: "bestSpeed", target: 200, coins: 500, xp: 150 },
  { id: "m-over", title: "Passing Lane", desc: "Overtake 20 vehicles", stat: "overtakes", target: 20, coins: 700, xp: 200 },
  { id: "m10km", title: "Road Tripper", desc: "Travel 10 km", stat: "totalDistance", target: 10000, coins: 900, xp: 250, unit: "km" },
  { id: "m-drift", title: "Sideways", desc: "Drift for 500 m", stat: "driftDistance", target: 500, coins: 1000, xp: 250, unit: "m", unlock: ["neon", "amber"] },
  { id: "m-clean", title: "Spotless", desc: "Finish a race without crashing", stat: "cleanRaces", target: 1, coins: 1200, xp: 300 },
  { id: "m-trial", title: "Beat the Clock", desc: "Complete a time trial within target", stat: "trialTargets", target: 1, coins: 1000, xp: 250 },
  { id: "m-mtn", title: "Peak Performer", desc: "Complete a mountain road challenge", stat: "mountainFinishes", target: 1, coins: 1200, xp: 300, unlock: ["paint", "midnight"] },
  { id: "m-bike", title: "Two Wheel Champion", desc: "Win a motorcycle race", stat: "bikeWins", target: 1, coins: 2000, xp: 400, unlock: ["suit", "gold"] },
  { id: "m-3wins", title: "Hat Trick", desc: "Win three races", stat: "wins", target: 3, coins: 2500, xp: 500, unlock: ["decal", "champion"] },
  { id: "m300", title: "Triple Ton", desc: "Reach 300 km/h", stat: "bestSpeed", target: 300, coins: 3000, xp: 600, unlock: ["paint", "gold"] },
];

export const ACHIEVEMENTS: Goal[] = [
  { id: "a-first", title: "Green Light", desc: "Complete your first race", stat: "totalRaces", target: 1, coins: 200, xp: 80 },
  { id: "a-near", title: "Paint Trader", desc: "25 near misses", stat: "nearMisses", target: 25, coins: 800, xp: 200 },
  { id: "a-near2", title: "Nerves of Steel", desc: "150 near misses", stat: "nearMisses", target: 150, coins: 3000, xp: 700 },
  { id: "a-100km", title: "Century Rider", desc: "Travel 100 km", stat: "totalDistance", target: 100000, coins: 5000, xp: 1000, unit: "km" },
  { id: "a-drift", title: "Smoke Machine", desc: "Earn 20,000 drift score", stat: "driftScore", target: 20000, coins: 1500, xp: 350 },
  { id: "a-endless", title: "Long Haul", desc: "Survive 5 km in Endless", stat: "bestEndless", target: 5000, coins: 1500, xp: 350, unit: "km" },
  { id: "a-coins", title: "Coin Collector", desc: "Pick up 200 road coins", stat: "coinsPicked", target: 200, coins: 1200, xp: 250 },
  { id: "a-traffic", title: "Gap Finder", desc: "Clear 3 traffic challenges", stat: "trafficClears", target: 3, coins: 2000, xp: 450 },
  { id: "a-wins", title: "Living Legend", desc: "Win 15 races", stat: "wins", target: 15, coins: 8000, xp: 1500 },
];

export const formatGoal = (g: Goal, v: number) => {
  const x = Math.min(v, g.target);
  if (g.unit === "km") return `${(x / 1000).toFixed(1)} / ${g.target / 1000} km`;
  return `${Math.floor(x).toLocaleString()} / ${g.target.toLocaleString()}${g.unit === "m" ? " m" : ""}`;
};

/** Merge a single run's stats into lifetime stats. */
export function mergeStats(a: Stats, run: Partial<Stats>): Stats {
  const out = { ...a };
  for (const key of Object.keys(run) as (keyof Stats)[]) {
    const v = run[key] ?? 0;
    if (key === "bestSpeed" || key === "bestEndless") out[key] = Math.max(out[key], v);
    else out[key] += v;
  }
  return out;
}
