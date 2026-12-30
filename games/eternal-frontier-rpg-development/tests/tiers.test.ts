import { describe, expect, it } from "vitest";
import { LOCATIONS } from "../src/game/world/locations";
import { tierName } from "../src/game/world/tiers";

describe("settlement tiers", () => {
  it("names developed cities metropolises and the rest towns", () => {
    const elder = LOCATIONS.find((l) => l.id === "city-relay-haven")!;
    expect(tierName(elder)).toBe("Metropolis");
    const larkspire = LOCATIONS.find((l) => l.id === "city-greenmoor-depot")!;
    expect(tierName(larkspire)).toBe("Town");
  });

  it("gives every village one of the village tiers", () => {
    const villages = LOCATIONS.filter((l) => l.kind === "village");
    expect(villages.length).toBeGreaterThan(0);
    for (const v of villages) expect(["Forest hamlet", "Frontier settlement", "Farming village"]).toContain(tierName(v));
  });

  it("returns no tier for other places", () => {
    const dungeon = LOCATIONS.find((l) => l.kind === "dungeon")!;
    expect(tierName(dungeon)).toBeNull();
  });
});
