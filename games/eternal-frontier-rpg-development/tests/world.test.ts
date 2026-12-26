import { describe, expect, it } from "vitest";
import { BIOMES } from "../src/game/world/biomes";
import { generateDungeon, type DungeonLayout } from "../src/game/world/dungeon";
import { BOSS_SITES, LOCATIONS } from "../src/game/world/locations";
import { buildChunk } from "../src/game/world/meshdata";
import { biomeIndexAt, heightAt, rawHeight, WORLD_HALF } from "../src/game/world/terrain";

const of = (kind: string) => LOCATIONS.filter((l) => l.kind === kind);

describe("world", () => {
  it("is deterministic and finite across the full 64 km", () => {
    for (let x = -WORLD_HALF; x <= WORLD_HALF; x += 3173)
      for (let z = -WORLD_HALF; z <= WORLD_HALF; z += 2917) {
        expect(Number.isFinite(heightAt(x, z))).toBe(true);
        expect(heightAt(x, z)).toBe(heightAt(x, z));
      }
  });

  it("is ringed by sea instead of invisible walls", () => {
    for (let t = -25000; t <= 25000; t += 5000) {
      expect(rawHeight(t, WORLD_HALF)).toBeLessThan(0);
      expect(rawHeight(WORLD_HALF, t)).toBeLessThan(0);
    }
  });

  it("contains all eight regions at their anchors", () => {
    BIOMES.forEach((b, i) => expect(biomeIndexAt(...b.anchor)).toBe(i));
  });

  it("has no cliffs at biome borders (continuous terrain)", () => {
    let worst = 0;
    for (let x = -16000; x < 17000; x += 40) worst = Math.max(worst, Math.abs(heightAt(x + 1, -3000) - heightAt(x, -3000)));
    expect(worst).toBeLessThan(8);
  });

  it("meets the settlement, dungeon and boss targets", () => {
    expect(of("city").length).toBeGreaterThanOrEqual(8);
    expect(of("village").length).toBeGreaterThanOrEqual(30);
    expect(of("dungeon").length).toBeGreaterThanOrEqual(50);
    expect(of("boss").length).toBe(BOSS_SITES.length);
    expect(new Set(LOCATIONS.map((l) => l.id)).size).toBe(LOCATIONS.length);
  });

  it("flattens ground under settlements", () => {
    for (const l of [...of("city"), ...of("village")]) expect(heightAt(l.x + 20, l.z - 20)).toBeCloseTo(l.y, 5);
  });
});

describe("chunk streaming data", () => {
  it("shares identical edges between neighbouring tiles", () => {
    const size = 128, segments = 48, n = segments + 1;
    const a = buildChunk({ key: "a", x: 256, z: -512, size, segments, impostors: false });
    const b = buildChunk({ key: "b", x: 384, z: -512, size, segments, impostors: false });
    for (let j = 0; j < n; j++) {
      const right = (j * n + segments) * 3, left = j * n * 3;
      expect(a.positions[right + 1]).toBe(b.positions[left + 1]);
      expect(a.normals[right]).toBeCloseTo(b.normals[left], 5);
      expect(a.colors[right]).toBeCloseTo(b.colors[left], 5);
    }
  });

  it("only indexes vertices that exist", () => {
    const c = buildChunk({ key: "c", x: 0, z: 0, size: 1024, segments: 32, impostors: false });
    expect(Math.max(...c.indices)).toBeLessThan(c.positions.length / 3);
  });
});

/** Can the player reach `goal`, given which door kinds are passable? */
function reachable(layout: DungeonLayout, goal: number, pass: string[]) {
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const at = queue.pop()!;
    for (const l of layout.links) {
      if (!pass.includes(l.kind) || (l.a !== at && l.b !== at)) continue;
      const next = l.a === at ? l.b : l.a;
      if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  return seen.has(goal);
}

describe("dungeons", () => {
  it("are all solvable: key before the locked boss door, no overlapping rooms", () => {
    for (const loc of of("dungeon")) {
      const d = generateDungeon(loc);
      expect(new Set(d.rooms.map((r) => `${r.gx},${r.gz}`)).size).toBe(d.rooms.length);
      expect(reachable(d, d.keyRoom, ["open"])).toBe(true);
      expect(reachable(d, d.bossRoom, ["open"])).toBe(false);
      expect(reachable(d, d.bossRoom, ["open", "locked"])).toBe(true);
      expect([...d.runeOrder].sort()).toEqual([0, 1, 2, 3]);
    }
  });
});
