import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../src/game/engine";
import { buildCompanion } from "../src/game/entities/companion";
import { HOVER_FLIGHT, HOVER_SPEEDS } from "../src/game/entities/hoverboard";
import { Player } from "../src/game/entities/player";
import { Zephyr } from "../src/game/entities/zephyr";
import { keyLabel } from "../src/game/input";
import { DEFAULT_KEYS, DEFAULT_SETTINGS, mergeSettings, migrate, newGame } from "../src/game/systems/rules";

function setup() {
  const scene = new THREE.Scene();
  const world = { ground: 0, depth: 0, dungeon: null as object | null };
  const engine = {
    scene, data: newGame(), settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }, inCombat: false, monsters: [] as unknown[], context: {},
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
  player.toggleMount();
  if (flight) { player.jump(); advance(player, 1); }
  player.keys.add("KeyW");
  if (boost) player.keys.add("ShiftRight");
  advance(player, 3);
  return { player, engine, speed: Math.hypot(player.vel.x, player.vel.z) };
}

describe("hoverboard mount", () => {
  it("is always available from the start: V rides it and V steps off, with no unlock", () => {
    const { player, engine, scene } = setup();
    expect(engine.data.world.unlocks).toEqual([]);
    player.toggleMount();
    expect(player.mount).toBe("hoverboard");
    expect(player.hoverFlight).toBe("ground");
    expect(engine.say).not.toHaveBeenCalled();
    expect(scene.children.length).toBeGreaterThan(1);
    player.toggleMount();
    expect(player.mount).toBe("none");
  });

  it("runs faster when boosted with either Shift key, without using stamina", () => {
    const ground = speed(false, false), boostedGround = speed(false, true);
    const flight = speed(true, false), boostedFlight = speed(true, true);
    expect(ground.speed).toBeCloseTo(HOVER_SPEEDS.ground.normal, 3);
    expect(boostedGround.speed).toBeCloseTo(HOVER_SPEEDS.ground.boost, 3);
    expect(flight.speed).toBeCloseTo(HOVER_SPEEDS.hover.normal, 3);
    expect(boostedFlight.speed).toBeCloseTo(HOVER_SPEEDS.hover.boost, 3);
    expect(boostedGround.player.hoverBoosting).toBe(true);
    expect(boostedFlight.player.hoverBoosting).toBe(true);
    boostedGround.engine.data.player.sp = 0;
    advance(boostedGround.player, 0.1);
    expect(boostedGround.engine.data.player.sp).toBeGreaterThan(0);
    boostedGround.player.keys.clear(); boostedGround.player.keys.add("ShiftLeft");
    advance(boostedGround.player, 0.1);
    expect(boostedGround.player.hoverBoosting).toBe(false);
  });

  it("Space lifts off and hovers, the height is capped low, and C lands safely", () => {
    const { player, engine } = setup();
    player.toggleMount();
    player.jump();
    expect(player.hoverFlight).toBe("flying");
    expect(player.hovering).toBe(true);
    advance(player, 1.3);
    expect(player.pos.y).toBeCloseTo(HOVER_FLIGHT.takeoff, 1);
    player.keys.add("Space"); advance(player, 4); player.keys.clear();
    expect(player.pos.y).toBeLessThanOrEqual(HOVER_FLIGHT.maxAltitude + 0.01);
    const high = player.pos.y;
    expect(high).toBeGreaterThan(HOVER_FLIGHT.takeoff + 2);
    player.toggleMount();
    expect(player.mount).toBe("hoverboard");
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/Land first/));
    player.landHover();
    expect(player.hoverFlight).toBe("landing");
    advance(player, 4);
    expect(player.hoverFlight).toBe("ground");
    expect(player.pos.y).toBe(0);
    expect(player.onGround).toBe(true);
    expect(engine.data.player.hp).toBe(player.stats.health);
    player.toggleMount();
    expect(player.mount).toBe("none");
  });

  it("never rides underground", () => {
    const { player, engine, world } = setup();
    world.dungeon = {};
    player.toggleMount();
    expect(player.mount).toBe("none");
    expect(engine.say).toHaveBeenCalledWith("You cannot ride underground");
  });

  it("lifts off by itself over deep water and hovers there instead of sinking", () => {
    const { player, world } = setup();
    world.ground = -8; world.depth = 8;
    player.toggleMount();
    expect(player.hoverFlight).toBe("flying");
    advance(player, 1.2);
    expect(player.pos.y).toBeGreaterThan(1);
    player.landHover(); advance(player, 1.5);
    expect(player.hoverFlight).toBe("flying");
    expect(player.pos.y).toBeCloseTo(0.2, 2);
    player.toggleMount();
    expect(player.mount).toBe("none");
  });
});

describe("Zephyr companion", () => {
  it("is not with you before the opening story, joins at its end, and stays", () => {
    const { engine, zephyr } = setup();
    expect(engine.data.companion.present).toBe(false);
    zephyr.join();
    expect(zephyr.present).toBe(true);
    zephyr.reset();
    expect(zephyr.present).toBe(true);
  });

  it("old saves whose story is done get Zephyr back with the rider", () => {
    const { engine, zephyr } = setup();
    engine.data.companion.present = false;
    engine.data.world.introSeen = true;
    zephyr.reset();
    expect(zephyr.present).toBe(true);
    const old = migrate({ ...engine.data, version: 1, companion: undefined });
    expect(old?.world.unlocks).toEqual([]);
    expect(old?.companion).toEqual({ level: 1, xp: 0, present: true });
  });

  it("follows the rider on foot and keeps up when the rider lifts off", () => {
    const { player, zephyr } = setup();
    zephyr.join();
    player.pos.set(40, 0, 0);
    advance(player, 0.1);
    for (let i = 0; i < 6 * 60; i++) { player.pos.x += 0.05; zephyr.update(1 / 60); }
    expect(Math.hypot(zephyr.pos.x - player.pos.x, zephyr.pos.z - player.pos.z)).toBeLessThan(6);
    player.toggleMount();
    player.jump();
    advance(player, 1.5);
    for (let i = 0; i < 2 * 60; i++) zephyr.update(1 / 60);
    expect(zephyr.pos.y).toBeGreaterThan(player.pos.y - 1.5);
  });

  it("fights on its own: strikes the nearest hostile foe in reach, and never a passive creature", () => {
    const { engine, zephyr } = setup();
    zephyr.join();
    const hostile = { alive: true, pos: zephyr.pos.clone().add(new THREE.Vector3(2, 0, 0)), radius: 0.5, defense: 0, species: { temperament: "aggressive" }, model: { height: 1 }, damage: vi.fn(() => 6) };
    const calm = { alive: true, pos: zephyr.pos.clone().add(new THREE.Vector3(1, 0, 0)), radius: 0.5, defense: 0, species: { temperament: "passive" }, model: { height: 1 }, damage: vi.fn(() => 6) };
    engine.monsters = [calm, hostile] as never;
    zephyr.update(1 / 60);
    expect(hostile.damage).toHaveBeenCalledTimes(1);
    expect(calm.damage).not.toHaveBeenCalled();
    zephyr.update(1 / 60);
    expect(hostile.damage).toHaveBeenCalledTimes(1);
  });

  it("gives its specials at the right levels, and flight specials need the hoverboard lifted off", () => {
    const { engine, zephyr, player } = setup();
    zephyr.join();
    engine.data.companion.level = 4;
    zephyr.energy = zephyr.maxEnergy;
    expect(zephyr.useSpecial("talon")).toMatch(/needs flight: ride the hoverboard/);
    player.toggleMount();
    player.jump();
    advance(player, 1.2);
    expect(zephyr.useSpecial("talon")).toBeNull();
    expect(zephyr.useSpecial("gale")).toBeNull();
  });
});

describe("controls and model", () => {
  it("builds Zephyr's model with wings and legs", () => {
    const model = buildCompanion();
    const wing = model.root.getObjectByName("wing-0")!, leg = model.root.getObjectByName("leg-0")!;
    expect(model.root.name).toBe("Zephyr");
    expect(model.height).toBeGreaterThan(2);
    for (let i = 0; i < 60; i++) model.pose({ flying: true, moving: true, boost: false, special: null, specialT: 0, speed: 30 }, i / 60, i * 0.3, 1 / 60);
    expect(wing.scale.x).toBeGreaterThan(0.95);
    const legs = new Set<number>();
    for (let i = 0; i < 60; i++) { model.pose({ flying: false, moving: true, boost: false, special: null, specialT: 0, speed: 8 }, i / 60, i * 0.2, 1 / 60); legs.add(Math.round(leg.rotation.x * 100)); }
    expect(legs.size).toBeGreaterThan(10);
  });

  it("maps the mount key to V and drops the old Zephyr summon and mount keys", () => {
    const merged = mergeSettings({ keys: { ...DEFAULT_KEYS, interact: "KeyP" } });
    expect(merged.keys.mount).toBe("KeyV");
    expect(merged.keys.interact).toBe("KeyP");
    expect(merged.keys.zephyrSummon).toBeUndefined();
    expect(merged.keys.zephyrMount).toBeUndefined();
    expect(merged.keys.fly).toBeUndefined();
    expect(merged.keys.boat).toBeUndefined();
    expect(mergeSettings().keys.zephyr).toBe("KeyN");
    expect(mergeSettings().keys.zephyr1).toBe("Digit5");
    expect(keyLabel("ShiftLeft")).toBe("Shift"); expect(keyLabel("KeyV")).toBe("V"); expect(keyLabel("")).toBe("—");
  });
});
