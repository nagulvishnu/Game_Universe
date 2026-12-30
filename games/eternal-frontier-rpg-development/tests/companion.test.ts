import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../src/game/engine";
import { buildCompanion, PET_FLIGHT, PET_SPEEDS } from "../src/game/entities/companion";
import { Player } from "../src/game/entities/player";
import { Zephyr } from "../src/game/entities/zephyr";
import { keyLabel } from "../src/game/input";
import { DEFAULT_KEYS, DEFAULT_SETTINGS, mergeSettings, migrate, newGame } from "../src/game/systems/rules";

function setup() {
  const scene = new THREE.Scene();
  const world = { ground: 0, depth: 0, dungeon: null as object | null };
  const engine = {
    scene, data: newGame(), settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }, inCombat: false, monsters: [], context: {},
    get dungeon() { return world.dungeon; },
    isMenu: false,
    groundAt: () => world.ground,
    terrainOnly: () => world.ground,
    depthAt: () => world.depth,
    resolve: vi.fn(), blockedAt: () => false, bestTarget: () => null, say: vi.fn(), toast: vi.fn(), onKill: vi.fn(),
    audio: { play: vi.fn() },
    fx: { burst: vi.fn(), number: vi.fn(), addTrail: vi.fn(), shockwave: vi.fn(), telegraph: vi.fn() },
  } as unknown as Engine & { player: Player; zephyr: Zephyr };
  const player = new Player(engine);
  engine.player = player;
  engine.zephyr = new Zephyr(engine);
  player.attach(scene);
  engine.zephyr.attach(scene);
  return { player, engine, world, scene, zephyr: engine.zephyr };
}

function advance(player: Player, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) player.update(1 / 60);
}

function speed(flight: boolean, boost: boolean) {
  const { player, engine } = setup();
  player.togglePetMount();
  if (flight) { player.jump(); advance(player, 1); }
  player.keys.add("KeyW");
  if (boost) player.keys.add("ShiftRight");
  advance(player, 3);
  return { player, engine, speed: Math.hypot(player.vel.x, player.vel.z) };
}

describe("Zephyr travel companion", () => {
  it("is summoned from the start and available on old saves without unlocking other mounts", () => {
    const { player, engine, scene } = setup();
    expect(engine.data.world.unlocks).toEqual([]);
    expect(engine.data.companion.present).toBe(true);
    const old = migrate({ ...engine.data, version: 1, companion: undefined });
    expect(old?.world.unlocks).toEqual([]);
    expect(old?.companion).toEqual({ level: 1, xp: 0, present: true });
    player.togglePetMount();
    expect(player.mount).toBe("pet");
    expect(player.petFlight).toBe("ground");
    expect(scene.getObjectByName("Zephyr")).not.toBeUndefined();
    expect(engine.say).not.toHaveBeenCalled();
    player.togglePetMount();
    expect(player.mount).toBe("none");
    expect(scene.getObjectByName("Zephyr")).not.toBeUndefined();
  });

  it("P sends Zephyr away and summons it again, but never while mounted", () => {
    const { player, engine, zephyr } = setup();
    player.togglePetMount();
    player.summonPet();
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Dismount Zephyr first/));
    player.togglePetMount();
    player.summonPet();
    expect(engine.data.companion.present).toBe(false);
    expect(zephyr.present).toBe(false);
    player.togglePetMount();
    expect(player.mount).toBe("pet");
    expect(engine.data.companion.present).toBe(true);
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

  it("Space takes off and rises, C lands, and landing never drops you from altitude", () => {
    const { player, engine } = setup();
    player.togglePetMount();
    player.jump();
    expect(player.petFlight).toBe("flying");
    advance(player, 1.3);
    expect(player.pos.y).toBeCloseTo(PET_FLIGHT.takeoff, 1);
    const hover = player.pos.y; advance(player, 0.5);
    expect(player.pos.y).toBeCloseTo(hover, 2);
    player.keys.add("Space"); advance(player, 0.7); player.keys.clear();
    const high = player.pos.y;
    expect(high).toBeGreaterThan(hover + 6);
    player.togglePetMount();
    expect(player.mount).toBe("pet");
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Land first/));
    player.keys.add("KeyC"); advance(player, 0.4); player.keys.clear();
    expect(player.pos.y).toBeLessThan(high);
    player.landPet();
    expect(player.petFlight).toBe("landing");
    advance(player, 3);
    expect(player.petFlight).toBe("ground");
    expect(player.pos.y).toBe(0);
    expect(player.onGround).toBe(true);
    expect(engine.data.player.hp).toBe(player.stats.health);
    player.togglePetMount();
    expect(player.mount).toBe("none");
  });

  it("can take off with jump and can cancel landing, but never rides underground", () => {
    const { player, engine, world } = setup();
    player.togglePetMount(); player.jump();
    expect(player.petFlight).toBe("flying");
    advance(player, 1);
    player.landPet(); expect(player.petFlight).toBe("landing");
    player.jump(); expect(player.petFlight).toBe("flying");
    advance(player, 1); player.landPet(); advance(player, 3);
    player.togglePetMount();
    expect(player.mount).toBe("none");
    world.dungeon = {};
    player.togglePetMount();
    expect(player.mount).toBe("none");
    expect(engine.say).toHaveBeenCalledWith("You cannot do that underground");
  });

  it("takes off in deep water and hovers there instead of repeatedly landing", () => {
    const { player, world } = setup();
    world.ground = -8; world.depth = 8;
    player.togglePetMount();
    player.jump();
    expect(player.petFlight).toBe("flying");
    advance(player, 1.2);
    expect(player.pos.y).toBeGreaterThan(3);
    player.landPet(); advance(player, 1.5);
    expect(player.petFlight).toBe("flying");
    expect(player.pos.y).toBeCloseTo(0.2, 2);
    player.togglePetMount();
    expect(player.mount).toBe("none");
  });

  it("preserves existing mounts and their unlock gates", () => {
    const { player, engine } = setup();
    player.toggleMount("horse"); expect(player.mount).toBe("none");
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Signal in the Ruins/));
    engine.data.world.unlocks.push("horse", "griffin", "boat");
    player.toggleMount("horse"); expect(player.mount).toBe("horse");
    player.toggleMount("pet"); expect(player.mount).toBe("pet");
    player.toggleMount("griffin"); expect(player.mount).toBe("griffin");
    player.toggleMount("pet"); expect(player.mount).toBe("pet");
  });
});

describe("companion model and key migration", () => {
  it("folds wings on the ground, opens them and flaps in flight, and trots its legs when moving", () => {
    const model = buildCompanion();
    const wing = model.root.getObjectByName("wing-0")!, leg = model.root.getObjectByName("leg-0")!;
    expect(model.root.name).toBe("Zephyr");
    expect(model.height).toBeGreaterThan(2);
    const idle = wing.scale.x;
    expect(idle).toBeLessThan(1);
    for (let i = 0; i < 60; i++) model.pose({ flying: true, moving: true, boost: false, special: null, specialT: 0, speed: 30, mounted: true }, i / 60, i * 0.3, 1 / 60);
    expect(wing.scale.x).toBeGreaterThan(0.95);
    const flapping = new Set<number>();
    for (let i = 0; i < 30; i++) { model.pose({ flying: true, moving: true, boost: false, special: null, specialT: 0, speed: 30, mounted: true }, 2 + i / 60, 0, 1 / 60); flapping.add(Math.round(wing.rotation.z * 100)); }
    expect(flapping.size).toBeGreaterThan(5);
    const legs = new Set<number>();
    for (let i = 0; i < 60; i++) { model.pose({ flying: false, moving: true, boost: false, special: null, specialT: 0, speed: 8, mounted: false }, i / 60, i * 0.2, 1 / 60); legs.add(Math.round(leg.rotation.x * 100)); }
    expect(legs.size).toBeGreaterThan(10);
    expect(model.root.getObjectByName("scarf")).not.toBeUndefined();
    expect(model.root.getObjectByName("crystal-0")).not.toBeUndefined();
  });

  it("keeps the old travel bindings out of the way of the new Zephyr controls", () => {
    const merged = mergeSettings({ keys: { ...DEFAULT_KEYS, zephyrSummon: undefined, zephyrMount: undefined, interact: "KeyP", heavy: "KeyV" } as unknown as Record<string, string> });
    expect(merged.keys.interact).toBe("KeyP"); expect(merged.keys.heavy).toBe("KeyV");
    expect(merged.keys.zephyrSummon).toBe("KeyO");
    expect(merged.keys.zephyrMount).toBe("KeyY");
    expect(mergeSettings().keys.zephyrSummon).toBe("KeyP");
    expect(mergeSettings().keys.zephyrMount).toBe("KeyV");
    expect(mergeSettings().keys.zephyr).toBe("KeyN");
    expect(mergeSettings().keys.zephyr1).toBe("Digit5");
    expect(keyLabel("ShiftLeft")).toBe("Shift"); expect(keyLabel("KeyP")).toBe("P"); expect(keyLabel("")).toBe("—");
  });
});
