import { describe, expect, it } from "vitest";
import { ITEMS } from "../src/game/data/items";
import { SPECIES } from "../src/game/data/species";
import { WILD_BOSSES, WILD_BY_ID } from "../src/game/data/wildBosses";
import { BIOMES } from "../src/game/world/biomes";
import { biomeIndexAt } from "../src/game/world/terrain";
import { SUB_REGIONS, SUB_REGION_BY_ID, subRegionAt } from "../src/game/world/regions";

describe("sub-regions", () => {
  it("gives every biome three distinct sub-regions", () => {
    for (const biome of BIOMES) {
      const list = SUB_REGIONS.filter((r) => r.biome === biome.id);
      expect(list).toHaveLength(3);
      expect(new Set(list.map((r) => r.name)).size).toBe(3);
    }
    expect(SUB_REGION_BY_ID.size).toBe(SUB_REGIONS.length);
  });

  it("covers each biome with every sub-region holding a real share of its land", () => {
    const counts = new Map<string, number>();
    let total = 0;
    for (let x = -20000; x <= 20000; x += 400) {
      for (let z = -20000; z <= 20000; z += 400) {
        const b = BIOMES[biomeIndexAt(x, z)].id;
        const r = subRegionAt(x, z, b).id;
        counts.set(r, (counts.get(r) ?? 0) + 1);
        total++;
      }
    }
    expect(total).toBeGreaterThan(0);
    for (const biome of BIOMES) {
      const inBiome = SUB_REGIONS.filter((r) => r.biome === biome.id);
      const biomeTotal = inBiome.reduce((s, r) => s + (counts.get(r.id) ?? 0), 0);
      if (biomeTotal < 20) continue; // biome barely sampled in this window
      for (const r of inBiome) expect((counts.get(r.id) ?? 0) / biomeTotal).toBeGreaterThan(0.05);
    }
  });
});

describe("region species and wild bosses", () => {
  it("only zones species into a real sub-region of the same biome", () => {
    for (const s of SPECIES.filter((x) => x.zone)) {
      const region = SUB_REGION_BY_ID.get(s.zone!);
      expect(region, s.id).toBeDefined();
      expect(s.biomes, s.id).toEqual([region!.biome]);
    }
  });

  it("keeps species ids unique", () => {
    const ids = [...SPECIES.map((s) => s.id), ...WILD_BOSSES.map((b) => b.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every species and wild boss drops that exist as items", () => {
    for (const s of SPECIES) for (const d of s.drops) expect(ITEMS.has(d), `${s.id} drops ${d}`).toBe(true);
    for (const b of WILD_BOSSES) for (const d of b.drops) expect(ITEMS.has(d), `${b.id} drops ${d}`).toBe(true);
  });

  it("gives each wild boss a weapon and an ornament as loot", () => {
    for (const b of WILD_BOSSES) {
      const [weapon, ornament] = b.drops.map((d) => ITEMS.get(d)!);
      expect(weapon.kind).toBe("weapon");
      expect(ornament.kind).toBe("armor");
      expect(ornament.slot).toBe("accessory");
    }
  });

  it("places each wild boss in a real sub-region of its own biome and gives it a condition", () => {
    for (const b of WILD_BOSSES) {
      const region = SUB_REGION_BY_ID.get(b.wild.region);
      expect(region, b.id).toBeDefined();
      expect(b.biomes).toEqual([region!.biome]);
      expect(b.wild.when.minLevel).toBeGreaterThan(0);
      expect(b.wild.when.text.length).toBeGreaterThan(10);
      expect(WILD_BY_ID.get(b.id)).toBe(b);
    }
  });
});
