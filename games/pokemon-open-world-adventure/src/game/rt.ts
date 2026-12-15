import * as THREE from 'three';
import type { PType, Status } from './data/types';
import type { Move } from './data/moves';
import type { Temper } from './data/species';
import type { Mon } from './store';

export interface ModelHandle {
  group: THREE.Group; mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; cur: string;
  play(name: string, fade?: number, speed?: number): void; mats: THREE.MeshToonMaterial[]; flames: THREE.Object3D[]; h: number;
  joints: Record<string, THREE.Object3D>; setOpacity(o: number): void; flash(v: number): void;
}
export type EntKind = 'player' | 'wild' | 'enemy' | 'boss' | 'npc' | 'ally' | 'sanct' | 'captive' | 'decoy' | 'root' | 'hurt';
export type Team = 'player' | 'wild' | 'order' | 'sanct' | 'neutral';

export interface Telegraph { t: number; dur: number; move: string; x: number; z: number; r: number; kind: 'circle' | 'line' | 'cone'; dx?: number; dz?: number }
export interface AI {
  state: string; t: number; home: THREE.Vector3; tx: number; tz: number; target: Ent | null; temper: Temper; group: number;
  parent: Ent | null; atk: number; tele: Telegraph | null; panic: number; fed: number; curious: number; sleepy: boolean;
  aggro: boolean; dodge: number; phase: number; wing: number; special: number; strafe: number;
  adaptT: number; adaptType: PType;
}
export interface BossState { id: string; phase: number; t: number; shield: boolean; shieldHp: number; atkIdx: number; enrage: boolean; arena: { x: number; z: number; r: number; y?: number }; mech: string; adds: Ent[]; charged: boolean; exhausted: number; hazards: { x: number; z: number; r: number; t: number; kind: string; dmg: number }[]; flag: number }

let uid = 0;
export class Ent {
  id = ++uid; kind: EntKind; team: Team; sp: string; name = ''; level = 1; hp = 1; maxHp = 1; atk = 10; def = 10; spd = 10;
  types: PType[] = ['normal']; pos = new THREE.Vector3(); vel = new THREE.Vector3(); yaw = 0; radius = 0.6; height = 1.6; scale = 1;
  m!: ModelHandle; grounded = true; swimming = false; flying = false; alive = true; deadT = 0;
  status: Status | null = null; statusT = 0; stun = 0; flash = 0; knock = new THREE.Vector3(); inv = 0;
  cd: Record<string, number> = {}; trust = 0; chunk = -1; rid = ''; mon?: Mon; boss?: BossState; lod = 0; speedMul = 1;
  humanoid = false; captiveOf = ''; campId = ''; npcId = ''; isRare = false; sleeping = false; bossId = ''; dmgTaken = 0; lastHit = 0; shieldT = 0; xpValue = 0; ball = false;
  animT = 0; animName = ''; dash: null | { t: number; dur: number; dir: THREE.Vector3; speed: number; hit: Set<number>; mv: Move; mult: number; next: number; ult: boolean; r: number } = null; dmgAcc = 0; dmgAccT = 0; dmgAccCol = '#fff'; megaForm = ''; decoyT = 0; isHuman = false; vy0 = 0; spawnT = 0; hoverY = 0; chunkKey = ''; sanctDome = -1; shelter = false; atkMsg = 0;
  catchRate = 100; maxHpBase = 0; juvenile = false; inCage = false; caught = false; evade = 0; atkMul = 1;
  ai: AI = {
    state: 'idle', t: 0, home: new THREE.Vector3(), tx: 0, tz: 0, target: null, temper: 'neutral', group: 0, parent: null, atk: 1, tele: null,
    panic: 0, fed: 0, curious: 0, sleepy: false, aggro: false, dodge: 0, phase: 0, wing: 0, special: 0, strafe: 1,
    adaptT: 0, adaptType: 'normal',
  };
  constructor(kind: EntKind, team: Team, sp: string) { this.kind = kind; this.team = team; this.sp = sp; }
}

export interface Proj {
  pos: THREE.Vector3; vel: THREE.Vector3; owner: Ent; team: Team; move: Move; mult: number; life: number; mesh: THREE.Object3D | null;
  color: string; homing: Ent | null; radius: number; aoe: number; type: PType; pierce: boolean; hit: Set<number>; age: number; ball?: string; net?: boolean; dmgOverride?: number; berry?: boolean;
}

export type Weather = 'clear' | 'rain' | 'fog' | 'storm';
export interface Cine { t: number; dur: number; fn: (k: number, cam: THREE.PerspectiveCamera) => void; done?: () => void }

export const rt = {
  ents: [] as Ent[], projs: [] as Proj[], player: null as Ent | null, group: new THREE.Group(),
  camera: null as THREE.PerspectiveCamera | null, scene: null as THREE.Scene | null,
  time: 8, timeScale: 1, slowT: 0, weather: { kind: 'clear' as Weather, t: 0, next: 90, k: 0, ash: 0 }, region: 'verdant', biome: 'grass',
  input: { keys: new Set<string>(), pressed: new Set<string>(), released: new Set<string>(), dx: 0, dy: 0, locked: false, shiftAt: 0, tab: 0, tabHeld: false, taps: {} as Record<string, number> },
  cam: { yaw: 0, pitch: 0.28, dist: 7, shake: 0, fov: 65, cine: null as Cine | null, pos: new THREE.Vector3(), under: false },
  target: null as Ent | null, mega: { active: false, t: 0, form: '' }, evolving: null as null | { t: number; from: string; to: string; uid: string; swapped: boolean },
  playing: false, frame: 0, fps: 60, lockInput: false, wheel: false, wheelSel: -1, time2: 0, cave: null as string | null, interior: null as string | null,
  max: { active: false, t: 0, kind: '' as '' | 'dynamax' | 'gigantamax', form: '', uid: '', scale: 1, height: 1, radius: 1, maxHp: 0, hp: 0 },
  zCharge: 0, zBusy: false, zUsed: false,
  fishing: null as null | { spot: string; t: number; biteAt: number; state: 'waiting' | 'bite' },
  underwaterZone: null as string | null,
  challenge: null as null | { id: string; remaining: number },
  hooks: {} as { questDone?: (id: string) => void; requestEvolve?: (uid: string) => void },
  siege: null as null | { wave: number; t: number; integrity: number; state: string; foes: Ent[]; allies: Ent[]; done: boolean; commander: Ent | null; banner: string },
  rings: { active: false, idx: 0, t: 0, meshes: [] as THREE.Mesh[] },
  ball: { throwing: false },
  stats: { hits: 0 },
  hitStop: 0, quality: 'med' as 'low' | 'med' | 'high', spawnBudget: 0,
  campState: {} as Record<string, { alive: boolean[]; spawned: boolean }>,
  savedTimer: 0, playTimeAcc: 0, underFlag: false, doubleTeamT: 0, sneak: false,
};

/** Dispose instance-owned animation bindings/materials, never shared template geometry. */
export function disposeModel(model: ModelHandle) {
  model.mixer.stopAllAction(); model.mixer.uncacheRoot(model.mixer.getRoot());
  for (const material of model.mats) material.dispose();
}
export function addEnt(e: Ent) { rt.ents.push(e); if (e.m) rt.group.add(e.m.group); }
export function removeEnt(e: Ent) {
  const i = rt.ents.indexOf(e);
  if (i >= 0) rt.ents.splice(i, 1);
  if (e.m) {
    rt.group.remove(e.m.group);
    disposeModel(e.m);
  }
  for (const o of rt.ents) if (o.ai.target === e) o.ai.target = null;
  if (rt.target === e) rt.target = null;
}
export const dist2D = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
