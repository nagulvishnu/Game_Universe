import { describe, expect, it } from "vitest";
import { ZEPHYR_SPECIALS } from "../src/game/systems/zephyr";
import { ENHANCEMENT_TREES, ENHANCEMENT_BY_ID, enhancementPoints } from "../src/game/data/enhancements";
import { BEAST_FAMILIES, CONTINENTS, TOTAL_STATES } from "../src/game/data/aiBeasts";

describe("Zephyr re-theme", () => {
  it("keeps the four special ids and gives them the new names", () => {
    expect(ZEPHYR_SPECIALS.map((s) => s.id)).toEqual(["gale", "talon", "gust", "veil"]);
    expect(ZEPHYR_SPECIALS.map((s) => s.name)).toEqual(["Thruster Dash", "Orbital Strike", "Pulse Shockwave", "Shield Matrix"]);
  });
});

describe("enhancement trees", () => {
  it("has five trees with four tiers each", () => {
    expect(ENHANCEMENT_TREES).toHaveLength(5);
    for (const t of ENHANCEMENT_TREES) expect(t.tiers).toHaveLength(4);
  });

  it("gives every tier a unique id and rising points", () => {
    const ids = ENHANCEMENT_TREES.flatMap((t) => t.tiers.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of ENHANCEMENT_TREES) {
      const amounts = t.tiers.map((x) => x.amount);
      expect([...amounts].sort((a, b) => a - b)).toEqual(amounts);
    }
  });

  it("unlocks each tree from a scientist on a real continent, one tree per continent", () => {
    const continents = ENHANCEMENT_TREES.map((t) => t.continent);
    expect(new Set(continents).size).toBe(continents.length);
    for (const c of continents) expect(c).toBeGreaterThanOrEqual(1);
    expect(ENHANCEMENT_BY_ID.get("strength")?.name).toBe("Muscle Synthesis");
  });

  it("computes points by tier, with none at tier 0", () => {
    const tree = ENHANCEMENT_TREES[0];
    expect(enhancementPoints(tree, 0)).toBe(0);
    expect(enhancementPoints(tree, 4)).toBe(tree.tiers[3].amount);
  });
});

describe("AI-beast roster and continents", () => {
  it("has seven continents of ten states each, with mixed environments", () => {
    expect(CONTINENTS).toHaveLength(7);
    expect(TOTAL_STATES).toBe(70);
    for (const c of CONTINENTS) {
      expect(c.states).toBe(10);
      expect(c.environments.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("gives each continent its own commander", () => {
    expect(new Set(CONTINENTS.map((c) => c.commander)).size).toBe(7);
  });

  it("orders beast families by threat from 1 to 4", () => {
    const threats = BEAST_FAMILIES.map((f) => f.threat);
    expect(Math.min(...threats)).toBe(1);
    expect(Math.max(...threats)).toBe(4);
    expect(new Set(BEAST_FAMILIES.map((f) => f.id)).size).toBe(BEAST_FAMILIES.length);
  });
});
