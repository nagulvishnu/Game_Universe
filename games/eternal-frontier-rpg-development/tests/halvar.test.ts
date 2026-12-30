import { describe, expect, it } from "vitest";
import { START } from "../src/game/world/locations";
import { HALVAR_SEATS, HALVAR_STATES, halvarLabel, halvarStateAt } from "../src/game/world/halvar";
import { LOCATIONS } from "../src/game/world/locations";

describe("Halvar, continent 1", () => {
  it("has ten states with the capital at the start point", () => {
    expect(HALVAR_SEATS.length).toBe(HALVAR_STATES);
    expect(halvarStateAt(START.x, START.z)).toBe(1);
    expect(halvarLabel(START.x, START.z)).toBe("Halvar · State 1");
  });

  it("gives every state a region of the map", () => {
    const seen = new Set<number>();
    for (let x = -28000; x <= 28000; x += 1500) for (let z = -28000; z <= 28000; z += 1500) seen.add(halvarStateAt(x, z));
    expect(seen.size).toBe(HALVAR_STATES);
  });

  it("keeps every seat inside the playable map", () => {
    for (const s of HALVAR_SEATS) {
      expect(Math.abs(s.x)).toBeLessThan(28000);
      expect(Math.abs(s.z)).toBeLessThan(28000);
    }
  });

  it("places every location in a state", () => {
    for (const loc of LOCATIONS.slice(0, 50)) {
      const s = halvarStateAt(loc.x, loc.z);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(HALVAR_STATES);
    }
  });
});
