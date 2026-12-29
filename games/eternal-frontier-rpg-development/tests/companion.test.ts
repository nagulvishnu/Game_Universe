import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../src/game/engine";
import { buildCompanion, PET_FLIGHT, PET_SPEEDS } from "../src/game/entities/companion";
import { Player } from "../src/game/entities/player";
import { keyLabel } from "../src/game/input";
import { DEFAULT_KEYS, DEFAULT_SETTINGS, mergeSettings, migrate, newGame } from "../src/game/systems/rules";

function setup() {
  const scene = new THREE.Scene();
  const world = { ground: 0, depth: 0, dungeon: null as object | null };
  const engine = {
    scene, data: newGame(), settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }, inCombat: false, monsters: [],
    get dungeon() { return world.dungeon; },
    groundAt: () => world.ground,
    terrainOnly: () => world.ground,
    depthAt: () => world.depth,
    resolve: vi.fn(), blockedAt: () => false, bestTarget: () => null, say: vi.fn(),
    audio: { play: vi.fn() }, fx: { burst: vi.fn(), number: vi.fn(), addTrail: vi.fn() },
  };
  const player = new Player(engine as unknown as Engine);
  player.attach(scene);
  return { player, engine, world, scene };
}

function advance(player: Player, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) player.update(1 / 60);
}

function speed(flight: boolean, boost: boolean) {
  const { player, engine } = setup();
  player.toggleMount("pet");
  if (flight) { player.togglePetFlight(); advance(player, 1); }
  player.keys.add("KeyW");
  if (boost) player.keys.add("ShiftRight");
  advance(player, 3);
  return { player, engine, speed: Math.hypot(player.vel.x, player.vel.z) };
}

describe("Zephyr travel pet", () => {
  it("is available immediately and on old saves without unlocking other mounts", () => {
    const { player, engine, scene } = setup();
    expect(engine.data.world.unlocks).toEqual([]);
    const old = migrate({ ...engine.data, version: 1 });
    expect(old?.world.unlocks).toEqual([]);
    player.toggleMount("pet");
    expect(player.mount).toBe("pet");
    expect(player.petFlight).toBe("ground");
    expect(scene.getObjectByName("Zephyr")).not.toBeUndefined();
    expect(engine.say).not.toHaveBeenCalled();
    player.toggleMount("pet");
    expect(player.mount).toBe("none");
    expect(scene.getObjectByName("Zephyr")).toBeUndefined();
  });

  it("runs and flies faster normally and boosts further with either Shift key without using stamina", () => {
    const ground = speed(false, false), boostedGround = speed(false, true);
    const flight = speed(true, false), boostedFlight = speed(true, true);
    expect(ground.speed).toBeCloseTo(PET_SPEEDS.ground.normal, 3);
    expect(boostedGround.speed).toBeCloseTo(PET_SPEEDS.ground.boost, 3);
    expect(flight.speed).toBeCloseTo(PET_SPEEDS.flight.normal, 3);
    expect(boostedFlight.speed).toBeCloseTo(PET_SPEEDS.flight.boost, 3);
    expect(PET_SPEEDS.ground.normal).toBeGreaterThan(12.5);
    expect(PET_SPEEDS.flight.normal).toBeGreaterThan(26);
    expect(boostedGround.player.petBoosting).toBe(true);
    expect(boostedFlight.player.petBoosting).toBe(true);
    expect(boostedGround.engine.fx.burst).toHaveBeenCalled();
    boostedGround.engine.data.player.sp = 0;
    advance(boostedGround.player, 0.1);
    expect(boostedGround.player.petBoosting).toBe(true);
    expect(boostedGround.engine.data.player.sp).toBeGreaterThan(0);
    boostedGround.player.keys.clear(); boostedGround.player.keys.add("ShiftLeft");
    advance(boostedGround.player, 0.1);
    expect(boostedGround.player.petBoosting).toBe(false);
  });

  it("takes off, hovers, rises, descends and lands safely without a fall", () => {
    const { player, engine } = setup();
    player.togglePetFlight();
    expect(player.mount).toBe("pet");
    expect(player.petFlight).toBe("flying");
    advance(player, 1.3);
    expect(player.pos.y).toBeCloseTo(PET_FLIGHT.takeoff, 1);
    const hover = player.pos.y; advance(player, 0.5);
    expect(player.pos.y).toBeCloseTo(hover, 2);
    player.keys.add("Space"); advance(player, 0.7); player.keys.clear();
    const high = player.pos.y;
    expect(high).toBeGreaterThan(hover + 6);
    player.toggleMount("pet");
    expect(player.mount).toBe("pet");
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Land before dismounting/));
    player.keys.add("KeyC"); advance(player, 0.4); player.keys.clear();
    expect(player.pos.y).toBeLessThan(high);
    player.togglePetFlight();
    expect(player.petFlight).toBe("landing");
    advance(player, 2);
    expect(player.petFlight).toBe("ground");
    expect(player.pos.y).toBe(0);
    expect(player.onGround).toBe(true);
    expect(engine.data.player.hp).toBe(player.stats.health);
    player.toggleMount("pet");
    expect(player.mount).toBe("none");
  });

  it("can take off with jump and can cancel landing, but never flies underground", () => {
    const { player, engine, world } = setup();
    player.toggleMount("pet"); player.jump();
    expect(player.petFlight).toBe("flying");
    advance(player, 1);
    player.togglePetFlight(); expect(player.petFlight).toBe("landing");
    player.jump(); expect(player.petFlight).toBe("flying");
    player.togglePetFlight(); advance(player, 1); player.toggleMount("pet");
    world.dungeon = {};
    player.toggleMount("pet"); player.togglePetFlight();
    expect(player.mount).toBe("none");
    expect(engine.say).toHaveBeenCalledWith("You cannot do that underground");
  });

  it("takes off in deep water and hovers there instead of repeatedly landing", () => {
    const { player, world } = setup();
    world.ground = -8; world.depth = 8;
    player.togglePetFlight();
    expect(player.petFlight).toBe("flying");
    advance(player, 1.2);
    expect(player.pos.y).toBeGreaterThan(3);
    player.togglePetFlight(); advance(player, 1.5);
    expect(player.petFlight).toBe("flying");
    expect(player.pos.y).toBeCloseTo(0.2, 2);
    player.toggleMount("pet");
    expect(player.mount).toBe("none");
  });

  it("preserves existing mounts and their unlock gates", () => {
    const { player, engine } = setup();
    player.toggleMount("horse"); expect(player.mount).toBe("none");
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Roots of the Past/));
    engine.data.world.unlocks.push("horse", "griffin", "boat");
    player.toggleMount("horse"); expect(player.mount).toBe("horse");
    player.toggleMount("pet"); expect(player.mount).toBe("pet");
    player.toggleMount("griffin"); expect(player.mount).toBe("griffin");
    player.toggleMount("pet"); expect(player.mount).toBe("pet");
  });
});

describe("companion model and key migration", () => {
  it("folds wings on the ground, flaps them in flight and animates running legs", () => {
    const model = buildCompanion();
    const wing = model.root.getObjectByName("wing-0")!, leg = model.root.getObjectByName("leg-0")!;
    expect(model.root.name).toBe("Zephyr");
    expect(model.height).toBeGreaterThan(2);
    expect(wing.scale.x).toBeLessThan(1);
    model.animate("attack", 0.2, 0, 1, 1);
    expect(wing.scale.x).toBe(1);
    expect(wing.rotation.z).toBeGreaterThan(0.2);
    model.animate("move", 0.2, 1, 0, 1);
    expect(leg.rotation.x).toBeGreaterThan(0.4);
    expect(wing.scale.x).toBeLessThan(1);
  });

  it("merges new keys into old settings without stealing custom bindings", () => {
    const merged = mergeSettings({ keys: { ...DEFAULT_KEYS, pet: undefined, petFlight: undefined, interact: "KeyP", heavy: "KeyV" } as unknown as Record<string, string> });
    expect(merged.keys.interact).toBe("KeyP"); expect(merged.keys.heavy).toBe("KeyV");
    expect(merged.keys.pet).toBe("KeyN"); expect(merged.keys.petFlight).toBe("KeyY");
    expect(mergeSettings().keys.pet).toBe("KeyP"); expect(mergeSettings().keys.petFlight).toBe("KeyV");
    expect(keyLabel("ShiftLeft")).toBe("Shift"); expect(keyLabel("KeyP")).toBe("P"); expect(keyLabel("")).toBe("—");
  });
});
