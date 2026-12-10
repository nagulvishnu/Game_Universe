import type { Difficulty, LiveryStyle } from "../game/data";

const P = "turbo-horizon.";

export function loadBest(trackId: string): number {
  try {
    if (typeof localStorage === "undefined") return Infinity;
    const v = localStorage.getItem(P + "best." + trackId);
    return v ? parseFloat(v) : Infinity;
  } catch {
    return Infinity;
  }
}

export function saveBest(trackId: string, t: number) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(P + "best." + trackId, String(t));
  } catch {
    /* ignore */
  }
}

export interface Prefs {
  trackId: string;
  carId: string;
  color: number;
  livery: LiveryStyle;
  laps: number;
  aiCount: number;
  difficulty: Difficulty;
}

export const DEFAULT_PREFS: Prefs = {
  trackId: "coast",
  carId: "spectre",
  color: 0x14b8e6,
  livery: "stripe",
  laps: 3,
  aiCount: 5,
  difficulty: "medium",
};

export function loadPrefs(): Prefs {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_PREFS };
    const v = localStorage.getItem(P + "prefs");
    if (v) return { ...DEFAULT_PREFS, ...JSON.parse(v) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(p: Prefs) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(P + "prefs", JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export type TrophyTier = "gold" | "silver" | "bronze";

export interface CareerStats {
  wins: number;
  podiums: number;
  races: number;
  careerPts: number;
  bestDrift: number;
  trophies: Record<string, TrophyTier>;
}

const DEFAULT_CAREER: CareerStats = {
  wins: 0,
  podiums: 0,
  races: 0,
  careerPts: 0,
  bestDrift: 0,
  trophies: {},
};

const F1_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const TIER_RANK: Record<TrophyTier, number> = { bronze: 1, silver: 2, gold: 3 };

export function loadCareer(): CareerStats {
  try {
    if (typeof localStorage === "undefined") return { ...DEFAULT_CAREER, trophies: {} };
    const raw = localStorage.getItem(P + "career.v2");
    if (!raw) return { ...DEFAULT_CAREER, trophies: {} };
    const parsed = JSON.parse(raw) as Partial<CareerStats>;
    return {
      wins: typeof parsed.wins === "number" ? parsed.wins : 0,
      podiums: typeof parsed.podiums === "number" ? parsed.podiums : 0,
      races: typeof parsed.races === "number" ? parsed.races : 0,
      careerPts: typeof parsed.careerPts === "number" ? parsed.careerPts : 0,
      bestDrift: typeof parsed.bestDrift === "number" ? parsed.bestDrift : 0,
      trophies: parsed.trophies && typeof parsed.trophies === "object" ? { ...parsed.trophies } : {},
    };
  } catch {
    return { ...DEFAULT_CAREER, trophies: {} };
  }
}

export function recordRaceResult(trackId: string, place: number, driftPts: number): { career: CareerStats; ptsEarned: number } {
  const cur = loadCareer();
  const ptsEarned = F1_POINTS[place - 1] ?? 0;
  const trophies = { ...cur.trophies };
  const earnedTier: TrophyTier | null = place === 1 ? "gold" : place === 2 ? "silver" : place === 3 ? "bronze" : null;
  if (earnedTier) {
    const prev = trophies[trackId];
    if (!prev || TIER_RANK[earnedTier] > TIER_RANK[prev]) trophies[trackId] = earnedTier;
  }
  const career: CareerStats = {
    wins: cur.wins + (place === 1 ? 1 : 0),
    podiums: cur.podiums + (place <= 3 ? 1 : 0),
    races: cur.races + 1,
    careerPts: cur.careerPts + ptsEarned,
    bestDrift: Math.max(cur.bestDrift, Math.round(driftPts)),
    trophies,
  };
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(P + "career.v2", JSON.stringify(career));
    }
  } catch {
    /* ignore */
  }
  return { career, ptsEarned };
}
