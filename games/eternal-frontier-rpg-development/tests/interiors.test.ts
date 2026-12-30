import { describe, expect, it } from "vitest";
import { InteriorScene, LIGHTHOUSE, type InteriorSpec } from "../src/game/systems/interiorScene";
import type { Collider } from "../src/game/render/structures";

const house: InteriorSpec = { kind: "house", name: "Test House", seed: 7, wall: 0xd9c49a, accent: 0x7a5a8a };
const shop: InteriorSpec = { kind: "shop", name: "Test Shop", seed: 9, wall: 0xd9c49a, accent: 0xe8604c, service: "merchant" };
const tower: InteriorSpec = { kind: "lighthouse", name: "Test Light", seed: 3, wall: 0xd9d4c8, accent: 0xe8bd55 };

/** Whether a point (with a small body radius) overlaps any collider. */
function blocked(c: Collider[], x: number, z: number, body = 0.4) {
  return c.some((k) => {
    if (k.hw === undefined) return Math.hypot(x - k.x, z - k.z) < k.r + body;
    const cos = Math.cos(k.rot ?? 0), sin = Math.sin(k.rot ?? 0);
    const dx = x - k.x, dz = z - k.z;
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    return Math.abs(lx) < k.hw + body && Math.abs(lz) < (k.hd ?? 0) + body;
  });
}

describe("interiors", () => {
  it("builds a house, a shop and the lighthouse", () => {
    for (const spec of [house, shop, tower]) {
      const s = new InteriorScene(spec);
      expect(s.scene.children.length).toBeGreaterThan(0);
      expect(s.targets.some((t) => t.kind === "exit")).toBe(true);
    }
  });

  it("leaves the entry point free of walls and furniture", () => {
    for (const spec of [house, shop, tower]) {
      const s = new InteriorScene(spec);
      const [x, z] = s.entry;
      expect(blocked(s.colliders, x, z), spec.kind).toBe(false);
    }
  });

  it("gives the shop a counter that can be used from the floor", () => {
    const s = new InteriorScene(shop);
    const counter = s.targets.find((t) => t.kind === "counter")!;
    expect(counter.service).toBe("merchant");
    expect(blocked(s.colliders, counter.x, counter.z)).toBe(false);
  });

  it("lets the lighthouse be climbed: ground rises smoothly to the gallery", () => {
    const s = new InteriorScene(tower);
    expect(s.floorAt(0, 0)).toBe(LIGHTHOUSE.top);
    expect(s.floorAt(6.5, 0)).toBe(0);
    let prev = s.floorAt(LIGHTHOUSE.rampOut * Math.cos(0.001), LIGHTHOUSE.rampOut * Math.sin(0.001));
    expect(prev).toBeLessThan(0.1);
    // one full turn: each step rises by a small, walkable amount
    const steps = 360;
    const r = (LIGHTHOUSE.rampIn + LIGHTHOUSE.rampOut) / 2;
    for (let i = 1; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const h = s.floorAt(Math.cos(a) * r, Math.sin(a) * r);
      expect(h - prev).toBeGreaterThanOrEqual(-0.01);
      expect(h - prev).toBeLessThan(0.2);
      prev = h;
    }
    expect(prev).toBeGreaterThan(LIGHTHOUSE.top - 0.5);
  });

  it("keeps the tower entrance open and the gallery rail closed except at the top of the ramp", () => {
    const s = new InteriorScene(tower);
    const [ex, ez] = s.entry;
    expect(blocked(s.colliders, ex, ez)).toBe(false);
    // a point on the gallery edge, away from the ramp arrival, is walled
    expect(blocked(s.colliders, LIGHTHOUSE.rampIn * Math.cos(Math.PI), LIGHTHOUSE.rampIn * Math.sin(Math.PI))).toBe(true);
  });
});

import { migrate } from "../src/game/systems/rules";
import { newGame } from "../src/game/systems/rules";
import { LOCATIONS } from "../src/game/world/locations";

describe("save migration", () => {
  it("sets a save inside an old town footprint down on the plaza", () => {
    const town = LOCATIONS.find((l) => l.kind === "city")!;
    const raw = { ...newGame("Test"), version: 2, player: { ...newGame("Test").player, x: town.x + 1, z: town.z + 1 } };
    const data = migrate(raw)!;
    expect(data.player.x).toBe(town.x);
    expect(data.player.z).toBe(town.z);
  });

  it("leaves current saves alone", () => {
    const town = LOCATIONS.find((l) => l.kind === "city")!;
    const base = newGame("Test");
    const data = migrate({ ...base, version: 3, player: { ...base.player, x: town.x + 1, z: town.z + 1 } })!;
    expect(data.player.x).toBe(town.x + 1);
  });
});
