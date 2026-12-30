import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import type { Engine } from "../src/game/engine";
import { Player } from "../src/game/entities/player";
import { Zephyr } from "../src/game/entities/zephyr";
import { DEFAULT_KEYS, DEFAULT_SETTINGS, newGame } from "../src/game/systems/rules";
import {
  grantZephyrXp, specialsUnlocked, veilShield, ZEPHYR_MAX_LEVEL, ZEPHYR_SPECIALS, zephyrStats, zephyrXpToNext,
} from "../src/game/systems/zephyr";

function setup() {
  const scene = new THREE.Scene();
  const world = { ground: 0, depth: 0, dungeon: null as object | null };
  const monsters: { alive: boolean; pos: THREE.Vector3; radius: number; defense: number; model: { height: number }; damage: ReturnType<typeof vi.fn> }[] = [];
  const engine = {
    scene, data: newGame(), settings: { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } }, monsters, context: {},
    get dungeon() { return world.dungeon; },
    isMenu: false,
    groundAt: () => world.ground,
    terrainOnly: () => world.ground,
    depthAt: () => world.depth,
    resolve: vi.fn(), blockedAt: () => false, bestTarget: () => null, say: vi.fn(), toast: vi.fn(), onKill: vi.fn(),
    audio: { play: vi.fn() },
    fx: { burst: vi.fn(), number: vi.fn(), addTrail: vi.fn(), shockwave: vi.fn(), telegraph: vi.fn((_at: THREE.Vector3, _r: number, _d: number, _c: number, done?: () => void) => done?.()) },
  } as unknown as Engine & { player: Player; zephyr: Zephyr };
  const player = new Player(engine);
  engine.player = player;
  engine.zephyr = new Zephyr(engine);
  player.attach(scene);
  engine.zephyr.attach(scene);
  return { player, engine, world, zephyr: engine.zephyr, monsters };
}

function tick(zephyr: Zephyr, player: Player, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    player.update(1 / 60);
    zephyr.update(1 / 60);
  }
}

describe("Zephyr level and stats", () => {
  it("starts at level 1 with the baseline stats, and grows with level", () => {
    const one = zephyrStats(1);
    expect(one.speed).toBe(1);
    expect(one.health).toBe(80);
    expect(zephyrStats(10).attack).toBeGreaterThan(one.attack);
    expect(zephyrStats(10).health).toBeGreaterThan(one.health);
    expect(zephyrStats(10).energy).toBeGreaterThan(one.energy);
    expect(zephyrStats(ZEPHYR_MAX_LEVEL).speed).toBeLessThan(1.25);
    expect(zephyrStats(-4).health).toBe(one.health);
  });

  it("gains levels from XP, carries the remainder, and stops at the cap", () => {
    const zephyr = { level: 1, xp: 0, present: true };
    const gained = grantZephyrXp(zephyr, zephyrXpToNext(1) + 5);
    expect(gained).toBe(1);
    expect(zephyr.level).toBe(2);
    expect(zephyr.xp).toBe(5);
    grantZephyrXp(zephyr, 10_000_000);
    expect(zephyr.level).toBe(ZEPHYR_MAX_LEVEL);
    expect(zephyr.xp).toBe(0);
  });

  it("unlocks special attacks at increasing levels", () => {
    expect(specialsUnlocked(1).map((s) => s.id)).toEqual(["gale"]);
    expect(specialsUnlocked(4).map((s) => s.id)).toEqual(["gale", "talon"]);
    expect(specialsUnlocked(10).map((s) => s.id)).toEqual(["gale", "talon", "gust", "veil"]);
    expect(ZEPHYR_SPECIALS.every((s) => s.cooldown > 0 && s.energy > 0)).toBe(true);
    expect(veilShield(10)).toBeGreaterThan(veilShield(1));
  });
});

describe("Zephyr companion behaviour", () => {
  it("follows the rider on foot, behind and to the side, without overlapping them", () => {
    const { player, zephyr } = setup();
    player.teleport(0, 0, 0);
    player.yaw = 0;
    tick(zephyr, player, 4);
    const gap = Math.hypot(zephyr.pos.x - player.pos.x, zephyr.pos.z - player.pos.z);
    expect(gap).toBeGreaterThan(2);
    expect(gap).toBeLessThan(5);
  });

  it("keeps up with a rider who runs away", () => {
    const { player, zephyr } = setup();
    player.teleport(0, 0, 0);
    player.keys.add("KeyW");
    tick(zephyr, player, 3);
    player.keys.clear();
    tick(zephyr, player, 6);
    const gap = Math.hypot(zephyr.pos.x - player.pos.x, zephyr.pos.z - player.pos.z);
    expect(gap).toBeLessThan(6);
  });

  it("teleports back to the rider when left far behind", () => {
    const { player, zephyr } = setup();
    player.teleport(0, 0, 0);
    tick(zephyr, player, 0.5);
    player.teleport(500, 500, 0);
    tick(zephyr, player, 0.05);
    expect(Math.hypot(zephyr.pos.x - player.pos.x, zephyr.pos.z - player.pos.z)).toBeLessThan(6);
  });

  it("fades out when dismissed and cannot follow underground", () => {
    const { player, zephyr, engine, world } = setup();
    player.teleport(0, 0, 0);
    tick(zephyr, player, 0.2);
    player.summonPet();
    tick(zephyr, player, 1);
    expect(zephyr.model.root.visible).toBe(false);
    player.summonPet();
    tick(zephyr, player, 1);
    expect(zephyr.model.root.visible).toBe(true);
    world.dungeon = {};
    tick(zephyr, player, 1);
    expect(zephyr.model.root.visible).toBe(false);
    player.summonPet();
    expect(engine.say).toHaveBeenCalledWith(expect.stringMatching(/underground/));
  });

  it("earns XP only while summoned, and levels up", () => {
    const { zephyr, engine } = setup();
    zephyr.gainXp(100);
    expect(engine.data.companion.xp).toBeGreaterThan(0);
    const before = engine.data.companion.xp;
    engine.data.companion.present = false;
    zephyr.gainXp(100);
    expect(engine.data.companion.xp).toBe(before);
    engine.data.companion.present = true;
    zephyr.gainXp(10_000);
    expect(engine.data.companion.level).toBeGreaterThan(1);
    expect(engine.toast).toHaveBeenCalledWith(expect.stringMatching(/Zephyr level/), expect.any(String), "level");
  });

  it("shields the rider with the Prism Veil and gives the shield back when it runs out", () => {
    const { player, zephyr, engine } = setup();
    engine.data.companion.level = 10;
    zephyr.energy = zephyr.maxEnergy;
    expect(zephyr.useSpecial("veil")).toBeNull();
    tick(zephyr, player, 0.1);
    expect(zephyr.shield).toBe(veilShield(10));
    expect(zephyr.absorb(10)).toBe(0);
    expect(zephyr.shield).toBe(veilShield(10) - 10);
    expect(zephyr.absorb(10_000)).toBeGreaterThan(0);
    expect(zephyr.shield).toBe(0);
  });

  it("refuses specials that are locked, need flight, lack energy, or cannot follow", () => {
    const { player, zephyr, engine, world } = setup();
    expect(zephyr.useSpecial("talon")).toMatch(/unlocks at Zephyr level 4/);
    engine.data.companion.level = 10;
    expect(zephyr.useSpecial("talon")).toMatch(/needs flight/);
    zephyr.energy = 0;
    expect(zephyr.useSpecial("gale")).toMatch(/breeze energy/);
    zephyr.energy = zephyr.maxEnergy;
    world.dungeon = {};
    expect(zephyr.useSpecial("gale")).toMatch(/underground/);
    world.dungeon = null;
    engine.data.companion.present = false;
    expect(zephyr.useSpecial("gale")).toMatch(/Summon Zephyr/);
    void player;
  });

  it("Gale Dash strikes foes in its lane and spends energy with a cooldown", () => {
    const { player, zephyr, monsters, engine } = setup();
    player.teleport(0, 0, 0);
    player.yaw = 0;
    tick(zephyr, player, 0.2);
    const forward = Math.sin(zephyr.yaw), forwardZ = Math.cos(zephyr.yaw);
    const inLane = { alive: true, pos: new THREE.Vector3(zephyr.pos.x + forward * 4, 0, zephyr.pos.z + forwardZ * 4), radius: 0.6, defense: 0, model: { height: 2 }, damage: vi.fn(() => 12) };
    const behind = { alive: true, pos: new THREE.Vector3(zephyr.pos.x - forward * 4, 0, zephyr.pos.z - forwardZ * 4), radius: 0.6, defense: 0, model: { height: 2 }, damage: vi.fn(() => 12) };
    monsters.push(inLane, behind);
    zephyr.energy = zephyr.maxEnergy;
    expect(zephyr.useSpecial("gale")).toBeNull();
    tick(zephyr, player, 0.5);
    expect(inLane.damage).toHaveBeenCalled();
    expect(behind.damage).not.toHaveBeenCalled();
    expect(zephyr.cooldown("gale")).toBeGreaterThan(0);
    expect(zephyr.useSpecial("gale")).toBeNull();
    expect(zephyr.energy).toBeLessThan(zephyr.maxEnergy);
    expect(engine.say).not.toHaveBeenCalled();
  });

  it("Skyfall Talon needs Zephyr to be mounted and flying", () => {
    const { player, zephyr, engine } = setup();
    engine.data.companion.level = 4;
    zephyr.energy = zephyr.maxEnergy;
    player.togglePetMount();
    expect(zephyr.useSpecial("talon")).toMatch(/needs flight/);
    player.jump();
    tick(zephyr, player, 1.5);
    expect(zephyr.useSpecial("talon")).toBeNull();
  });
});
