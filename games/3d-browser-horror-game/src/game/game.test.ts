import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GameAudio } from './audio';
import { Granny, GrannyModel, type GrannyEnv } from './granny';
import { ITEM_SPOTS, NAV_NODES, ROOMS, findPath, roomAt } from './layout';
import {
  makeBottle,
  makeCrossbow,
  makeDart,
  makeHammer,
  makeKey,
  makeTorch,
  makeTrap,
  setTrapAngle,
} from './props';
import { loadEscapeStats, recordEscape, recordRunStart, saveEscapeStats } from './storage';
import { Viewmodel } from './viewmodel';
import { World } from './world';

function countMeshes(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((c) => {
    if (c instanceof THREE.Mesh) n++;
  });
  return n;
}

test('High-detail 3D GrannyModel & Barbed-Wire Nail Bat rig construct and animate cleanly', () => {
  const model = new GrannyModel();
  const meshes = countMeshes(model.group);
  assert.ok(meshes >= 55, `Expected sculpted GrannyModel to contain >= 55 meshes, got ${meshes}`);

  model.setRage(0.9);
  model.update(0.16, { speed: 2.8, running: true, attackT: 0.3, stun: false, look: 0.2, time: 1.2 });
  model.update(0.16, { speed: 0, running: false, attackT: -1, stun: true, look: 0, time: 1.36 });
  assert.ok(Number.isFinite(model.group.position.y));
});

test('3D Survival Arsenal (Crossbow, Syringe Dart, Claw Hammer, Victorian Keys, Torch & Bear Trap) build valid meshes', () => {
  const bowLoaded = makeCrossbow(true);
  assert.ok(bowLoaded.getObjectByName('loaded_dart'), 'Loaded crossbow should embed loaded_dart mesh');
  assert.ok(countMeshes(bowLoaded) >= 20, 'Crossbow + dart should have detailed multi-mesh geometry');

  const bowEmpty = makeCrossbow(false);
  assert.equal(bowEmpty.getObjectByName('loaded_dart'), undefined);

  const hammer = makeHammer();
  assert.ok(countMeshes(hammer) >= 9, 'Claw hammer should include shaft, grip, eye, face & split claws');

  const dart = makeDart();
  assert.ok(countMeshes(dart) >= 7);

  for (const id of ['brass_key', 'silver_key', 'padlock_key', 'door_key'] as const) {
    const key = makeKey(id);
    assert.ok(countMeshes(key) >= 10, `${id} should feature trefoil bow, collars, teeth & tag`);
  }

  const bottle = makeBottle();
  assert.ok(countMeshes(bottle) >= 6);

  const { group: torch, lensMat } = makeTorch();
  assert.ok(countMeshes(torch) >= 10);
  assert.ok(lensMat.emissiveIntensity > 0);

  const trap = makeTrap();
  setTrapAngle(trap, 1);
  assert.ok(trap.jawL.rotation.z < 0 && trap.jawR.rotation.z > 0);
});

test('Dual-hand 3D Viewmodel switches right-hand tools, updates recoil/swing, and disposes cleanly', () => {
  const vm = new Viewmodel(16 / 9);
  for (const tool of ['none', 'bottle', 'crossbow', 'hammer'] as const) {
    vm.update(0.05, {
      yaw: 0.2,
      pitch: -0.1,
      bob: 1.1,
      speed: 2.4,
      sprinting: false,
      crouch: false,
      hidden: false,
      flashOn: true,
      fear: 0.4,
      trapped: false,
      shake: 0,
      throwing: tool === 'bottle',
      swinging: tool === 'hammer',
      tool,
      dartLoaded: true,
      time: 2.5,
    });
  }
  assert.ok(countMeshes(vm.scene) >= 40, 'Dual-hand rig + torch + tools should populate viewmodel scene');
  vm.dispose();
});

test('2-Floor 14-Room Victorian Manor layout, A* stair pathfinding, and Front Door 3-stage locks work', () => {
  assert.ok(ROOMS.length >= 14, 'Manor should have >= 14 rooms across 2 floors');
  assert.ok(ITEM_SPOTS.length >= 16, 'Manor should have >= 16 randomized item spots');
  assert.ok(NAV_NODES.length >= 30);

  const startRoom = roomAt(3.5, 5.0, 1);
  assert.ok(startRoom, 'Player spawn should lie inside an upstairs bedroom');

  const path = findPath('kC', 'uH1');
  assert.ok(path.length >= 3, 'A* nav-graph should connect ground-floor kitchen to upstairs hallway via stairs');

  const world = new World();
  assert.ok(world.frontLocks?.plank, 'Front door should build nailed wooden plank barricade');
  assert.ok(world.frontLocks?.padlock, 'Front door should build padlock');
  assert.ok(world.frontLocks?.deadbolt, 'Front door should build deadbolt');
});

test('Granny AI tranquilizer stun duration scales and ticks down accurately', () => {
  const scene = new THREE.Scene();
  const world = new World();
  const g = new Granny(scene);
  g.reset('kC');
  const dummyEnv: GrannyEnv = {
    player: { x: 3.5, y: 3.2, z: 5.0, floor: 1, hidden: false, hideIndex: -1, crouch: false, flashlight: false, speed: 0, seenHiding: false },
    hides: world.hides,
    world,
    audio: new GameAudio(),
    noises: [],
    onCatch: () => {},
  };
  g.stun(dummyEnv, 15);
  assert.equal(g.state, 'stunned');
  assert.equal(g.stunLeft, 15);

  g.update(1.0, dummyEnv);
  assert.ok(Math.abs(g.stunLeft - 14.0) < 0.01);
});

test('Escape Dossier storage tracks escapes, fastest time, fewest days, and Nightmare clearance', () => {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };

  saveEscapeStats({ escapes: 0, bestTimeSec: null, bestDays: null, nightmareCleared: false, runsPlayed: 0 });
  recordRunStart();
  recordEscape(245, 3, 'normal');
  const s1 = loadEscapeStats();
  assert.equal(s1.escapes, 1);
  assert.equal(s1.bestTimeSec, 245);
  assert.equal(s1.bestDays, 3);
  assert.equal(s1.nightmareCleared, false);

  recordEscape(198, 2, 'nightmare');
  const s2 = loadEscapeStats();
  assert.equal(s2.escapes, 2);
  assert.equal(s2.bestTimeSec, 198);
  assert.equal(s2.bestDays, 2);
  assert.equal(s2.nightmareCleared, true);
});
