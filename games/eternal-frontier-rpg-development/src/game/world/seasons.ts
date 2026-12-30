import { smoothstep } from "../core/random";
import type { BiomeId } from "./biomes";

/**
 * Seasons are derived from the in-game day counter, so they need no save data.
 * Pure logic only (no three.js) so it can be unit tested directly.
 */

export type SeasonId = "spring" | "summer" | "autumn" | "winter";
export type WeatherKind = "sunny" | "cloudy" | "rain" | "storm" | "fog" | "snow" | "windy";

/** In-game days per season. A full year is four seasons. */
export const DAYS_PER_SEASON = 6;

interface SeasonDef {
  id: SeasonId;
  name: string;
  /** Multiplies foliage and ground vertex colours (linear RGB). */
  tint: [number, number, number];
  /** How much snow covers up-facing surfaces, 0..1. */
  snow: number;
}

export const SEASONS: SeasonDef[] = [
  { id: "spring", name: "Spring", tint: [1.04, 1.1, 0.94], snow: 0.05 },
  { id: "summer", name: "Summer", tint: [1.0, 1.0, 0.96], snow: 0 },
  { id: "autumn", name: "Autumn", tint: [1.16, 0.9, 0.68], snow: 0 },
  { id: "winter", name: "Winter", tint: [0.86, 0.93, 1.05], snow: 0.75 },
];

export interface SeasonInfo {
  index: number;
  id: SeasonId;
  name: string;
  /** 1-based day within the current season. */
  dayInSeason: number;
  /** 0..1 progress through the current season. */
  progress: number;
}

/** Season at a given in-game day and hour (day is 0-based, hour 0..24). */
export function seasonAt(day: number, hour = 0): SeasonInfo {
  const d = Math.max(0, Math.floor(day));
  const within = d % DAYS_PER_SEASON;
  const index = Math.floor(d / DAYS_PER_SEASON) % SEASONS.length;
  const def = SEASONS[index];
  return {
    index,
    id: def.id,
    name: def.name,
    dayInSeason: within + 1,
    progress: (within + Math.min(Math.max(hour, 0), 24) / 24) / DAYS_PER_SEASON,
  };
}

export interface SeasonState {
  id: SeasonId;
  name: string;
  dayInSeason: number;
  tint: [number, number, number];
  snow: number;
}

/**
 * Season values blended into the next season over its last ~18% so colours
 * and snow change gradually instead of snapping at midnight.
 */
export function seasonState(day: number, hour = 0): SeasonState {
  const info = seasonAt(day, hour);
  const cur = SEASONS[info.index];
  const next = SEASONS[(info.index + 1) % SEASONS.length];
  const w = smoothstep(0.82, 1, info.progress);
  return {
    id: cur.id,
    name: cur.name,
    dayInSeason: info.dayInSeason,
    tint: [0, 1, 2].map((i) => cur.tint[i] + (next.tint[i] - cur.tint[i]) * w) as [number, number, number],
    snow: cur.snow + (next.snow - cur.snow) * w,
  };
}

/** Biomes where snow can settle on the ground (desert, coast and ember never do). */
export const SNOW_REGIONS: Partial<Record<BiomeId, { base: number; factor: number }>> = {
  frost: { base: 0.55, factor: 1 },
  verdant: { base: 0, factor: 0.8 },
  ancient: { base: 0, factor: 0.6 },
  crystal: { base: 0, factor: 0.5 },
  celestial: { base: 0, factor: 0.5 },
};

/** Ground snow cover target for a region in a season (0..1). */
export function snowCoverFor(biome: BiomeId, season: SeasonState, snowing: boolean): number {
  const region = SNOW_REGIONS[biome];
  if (!region) return 0;
  const cover = Math.max(region.base, season.snow * region.factor);
  return Math.min(1, snowing ? cover + 0.3 : cover);
}

/** Per-season multipliers on each weather type's chance. */
const SEASON_WEATHER: Record<SeasonId, Partial<Record<WeatherKind, number>>> = {
  spring: { rain: 1.5, storm: 0.8, fog: 1.1 },
  summer: { sunny: 1.35, storm: 1.3, rain: 0.6, fog: 0.5 },
  autumn: { fog: 1.4, windy: 1.6, rain: 1.2 },
  winter: { snow: 2.0, rain: 0.25, storm: 0.4, windy: 0.8 },
};

/** Regions where snow can fall as weather at all (desert and coast never get it). */
const SNOW_WEATHER_REGIONS: BiomeId[] = ["frost", "verdant", "ancient", "crystal", "celestial"];

/** Weighted weather table for one region in one season. */
export function seasonalWeatherTable(base: [WeatherKind, number][], biome: BiomeId, season: SeasonId): [WeatherKind, number][] {
  const weights = new Map<WeatherKind, number>();
  for (const [kind, p] of base) weights.set(kind, p);
  const mult = SEASON_WEATHER[season];
  for (const [kind, m] of Object.entries(mult) as [WeatherKind, number][]) {
    if (weights.has(kind)) weights.set(kind, (weights.get(kind) ?? 0) * m);
  }
  if (season === "winter" && SNOW_WEATHER_REGIONS.includes(biome)) {
    // winter in a snowy region adds a snow chance even where the base table had none
    weights.set("snow", (weights.get("snow") ?? 0) + 0.2);
  }
  if (season === "summer" && biome !== "frost") weights.delete("snow");
  return [...weights.entries()].filter(([, p]) => p > 0);
}
