import { describe, expect, it } from "vitest";
import { ITEMS } from "../src/game/data/items";
import { BOSSES, SPECIES } from "../src/game/data/species";
import { DUNGEON_SPECIES } from "../src/game/world/dungeon";
import { BIOMES } from "../src/game/world/biomes";
import { BOSS_SITES } from "../src/game/world/locations";
import { QUESTS } from "../src/game/data/quests";
import { BOSS_BY_ID, SPECIES_BY_ID } from "../src/game/data/species";
import { WILD_BOSSES } from "../src/game/data/wildBosses";
import { SUB_REGION_BY_ID } from "../src/game/world/regions";

describe("Halvar monster roster", () => {
  it("has eleven AI-beast species across seven families, and ten unique state bosses", () => {
    expect(SPECIES.length).toBe(11);
    expect(BOSSES.length).toBe(10);
    expect(new Set(BOSSES.map((b) => b.name)).size).toBe(10);
  });

  it("gives every biome at least one roaming species", () => {
    for (const b of BIOMES) expect(SPECIES.some((s) => s.biomes.includes(b.id)), b.id).toBe(true);
  });

  it("only drops items that exist", () => {
    for (const s of [...SPECIES, ...BOSSES]) for (const d of s.drops) expect(ITEMS.has(d), `${s.id} -> ${d}`).toBe(true);
  });

  it("points dungeons only at existing species", () => {
    for (const list of Object.values(DUNGEON_SPECIES)) for (const id of list) expect(SPECIES_BY_ID.has(id), id).toBe(true);
  });

  it("places every boss site on a real boss and every boss on a site", () => {
    for (const site of BOSS_SITES) expect(BOSS_BY_ID.has(site.bossId), site.bossId).toBe(true);
    for (const b of BOSSES) expect(BOSS_SITES.some((s) => s.bossId === b.id), b.id).toBe(true);
  });

  it("only targets monsters that exist in quests", () => {
    for (const q of QUESTS) for (const o of q.objectives) {
      if (o.type === "kill" && o.target !== "any") expect(SPECIES_BY_ID.has(o.target), `${q.id}: ${o.target}`).toBe(true);
      if (o.type === "boss" && o.target !== "any") expect(BOSS_BY_ID.has(o.target), `${q.id}: ${o.target}`).toBe(true);
    }
  });

  it("gives each area boss real drops and a real sub-region", () => {
    expect(WILD_BOSSES.length).toBe(8);
    for (const b of WILD_BOSSES) {
      expect(SUB_REGION_BY_ID.has(b.wild.region), b.id).toBe(true);
      for (const d of b.drops) expect(ITEMS.has(d), `${b.id} -> ${d}`).toBe(true);
    }
  });
});
