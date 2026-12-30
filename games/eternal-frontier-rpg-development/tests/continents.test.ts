import { describe, expect, it } from "vitest";
import { CONTINENTS, TOTAL_STATES } from "../src/game/data/aiBeasts";
import { CONTINENT_GEO, SEA_ROUTES, STATES_PER_CONTINENT, continentAt, coastRadius, seaDistance, stateAt, stateSeats } from "../src/game/world/continents";
import { WORLD_HALF } from "../src/game/world/terrain";

describe("continent geography", () => {
  it("has seven continents with names and ten states each", () => {
    expect(CONTINENT_GEO.length).toBe(7);
    expect(CONTINENTS.length).toBe(7);
    expect(STATES_PER_CONTINENT * CONTINENT_GEO.length).toBe(TOTAL_STATES);
  });

  it("keeps every continent inside the playable world", () => {
    for (const c of CONTINENT_GEO) {
      const reach = c.radius * 1.3;
      expect(Math.abs(c.x) + reach).toBeLessThan(WORLD_HALF);
      expect(Math.abs(c.z) + reach).toBeLessThan(WORLD_HALF);
    }
  });

  it("keeps continents apart with open sea between them", () => {
    for (let i = 0; i < CONTINENT_GEO.length; i++)
      for (let j = i + 1; j < CONTINENT_GEO.length; j++) {
        const a = CONTINENT_GEO[i], b = CONTINENT_GEO[j];
        const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.radius * 1.3 - b.radius * 1.3;
        expect(gap, `${a.number}-${b.number}`).toBeGreaterThan(1000);
      }
  });

  it("puts each capital on its own continent and sea outside every coast", () => {
    for (const c of CONTINENT_GEO) expect(continentAt(c.x, c.z)).toBe(c.number);
    expect(continentAt(WORLD_HALF - 500, WORLD_HALF - 500)).toBeNull();
  });

  it("gives every state seat to a state on its own continent", () => {
    for (const c of CONTINENT_GEO) {
      const seats = stateSeats(c);
      expect(seats.length).toBe(STATES_PER_CONTINENT);
      seats.forEach((s, i) => {
        expect(continentAt(s.x, s.z), `${c.number}.${i + 1}`).toBe(c.number);
        expect(stateAt(s.x, s.z)).toEqual({ continent: c.number, state: i + 1 });
      });
    }
  });

  it("splits land into states that always belong to their continent", () => {
    for (const c of CONTINENT_GEO) {
      const seen = new Set<number>();
      for (let k = 0; k < 400; k++) {
        const a = (k / 400) * Math.PI * 2, r = c.radius * 0.95 * Math.sqrt((k % 20) / 20);
        const s = stateAt(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r);
        if (!s) continue;
        expect(s.continent).toBe(c.number);
        seen.add(s.state);
      }
      expect(seen.size).toBeGreaterThan(5);
    }
  });

  it("keeps coastlines irregular but within a sane range", () => {
    for (const c of CONTINENT_GEO) for (let k = 0; k < 64; k++) {
      const r = coastRadius(c, (k / 64) * Math.PI * 2);
      expect(r).toBeGreaterThan(c.radius * 0.7);
      expect(r).toBeLessThan(c.radius * 1.3);
    }
  });

  it("links the continents in one sea route chain ending at Veyra", () => {
    expect(SEA_ROUTES.length).toBe(6);
    expect(SEA_ROUTES[SEA_ROUTES.length - 1][1]).toBe(7);
    for (const [a, b] of SEA_ROUTES) expect(seaDistance(a, b)).toBeGreaterThan(0);
  });
});
