import { describe, expect, it } from "vitest";
import { weatherFor } from "../src/game/render/sky";
import { BIOMES, BIOME_INDEX } from "../src/game/world/biomes";
import { DAYS_PER_SEASON, SEASONS, seasonAt, seasonState, seasonalWeatherTable, snowCoverFor } from "../src/game/world/seasons";

describe("seasons", () => {
  it("cycles spring, summer, autumn, winter every 12 days", () => {
    expect(seasonAt(0).id).toBe("spring");
    expect(seasonAt(DAYS_PER_SEASON).id).toBe("summer");
    expect(seasonAt(DAYS_PER_SEASON * 2).id).toBe("autumn");
    expect(seasonAt(DAYS_PER_SEASON * 3).id).toBe("winter");
    expect(seasonAt(DAYS_PER_SEASON * 4).id).toBe("spring");
  });

  it("counts days within a season from 1", () => {
    expect(seasonAt(0).dayInSeason).toBe(1);
    expect(seasonAt(DAYS_PER_SEASON - 1).dayInSeason).toBe(DAYS_PER_SEASON);
    expect(seasonAt(DAYS_PER_SEASON).dayInSeason).toBe(1);
  });

  it("blends into the next season near the end so colours do not snap", () => {
    const mid = seasonState(DAYS_PER_SEASON * 3 + Math.floor(DAYS_PER_SEASON / 2));
    expect(mid.snow).toBeCloseTo(SEASONS[3].snow);
    const end = seasonState(DAYS_PER_SEASON * 4 - 1, 23.9);
    expect(end.snow).toBeLessThan(SEASONS[3].snow);
    expect(end.snow).toBeGreaterThan(SEASONS[0].snow);
    for (const v of end.tint) expect(Number.isFinite(v)).toBe(true);
  });

  it("winter adds snow to snowy regions and not to the desert", () => {
    const verdant = seasonalWeatherTable([["sunny", 0.5], ["rain", 0.5]], "verdant", "winter");
    expect(verdant.some(([w]) => w === "snow")).toBe(true);
    const solara = seasonalWeatherTable([["sunny", 0.7], ["windy", 0.3]], "solara", "winter");
    expect(solara.some(([w]) => w === "snow")).toBe(false);
  });

  it("summer keeps snow only in the frost highlands", () => {
    expect(seasonalWeatherTable([["snow", 0.4], ["sunny", 0.6]], "verdant", "summer").some(([w]) => w === "snow")).toBe(false);
    expect(seasonalWeatherTable([["snow", 0.4], ["sunny", 0.6]], "frost", "summer").some(([w]) => w === "snow")).toBe(true);
  });

  it("snow cover follows region and season", () => {
    const winter = seasonState(DAYS_PER_SEASON * 3);
    const summer = seasonState(DAYS_PER_SEASON);
    expect(snowCoverFor("solara", winter, false)).toBe(0);
    expect(snowCoverFor("ember", winter, true)).toBe(0);
    expect(snowCoverFor("frost", summer, false)).toBeGreaterThan(0);
    expect(snowCoverFor("verdant", winter, false)).toBeGreaterThan(snowCoverFor("verdant", summer, false));
    expect(snowCoverFor("verdant", winter, true)).toBeGreaterThan(snowCoverFor("verdant", winter, false));
  });

  it("weather stays deterministic and valid in every season and region", () => {
    const valid = new Set(["sunny", "cloudy", "rain", "storm", "fog", "snow", "windy"]);
    for (let day = 0; day < DAYS_PER_SEASON * 4; day += 3) {
      for (let i = 0; i < BIOMES.length; i++) {
        const w = weatherFor(i, day, 9);
        expect(valid.has(w)).toBe(true);
        expect(weatherFor(i, day, 9)).toBe(w);
      }
    }
  });

  it("snow weather appears in winter for verdant but never in summer for the desert", () => {
    const verdant = BIOME_INDEX.verdant;
    const desert = BIOME_INDEX.solara;
    let winterSnow = 0, desertSnow = 0;
    for (let day = DAYS_PER_SEASON * 3; day < DAYS_PER_SEASON * 4; day++) for (let h = 0; h < 24; h += 4) {
      if (weatherFor(verdant, day, h) === "snow") winterSnow++;
      if (weatherFor(desert, day, h) === "snow") desertSnow++;
    }
    expect(winterSnow).toBeGreaterThan(0);
    expect(desertSnow).toBe(0);
  });
});
