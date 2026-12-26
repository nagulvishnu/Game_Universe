/** Mutable per-frame simulation state. Deliberately outside React for performance. */
import type { PowerId } from "./config";
import { emptyRun, type RunStats } from "./progression";

export type ObKind =
  | "barrier" | "block" | "energywall" | "laser" | "roadblock" | "container" | "collapsed"
  | "drone" | "beam" | "swing" | "traffic" | "train" | "blade" | "platform" | "robot"
  | "gap" | "collapse" | "ceiling" | "debris" | "electric" | "narrow";

export interface Obstacle {
  id: number;
  kind: ObKind;
  lane: number; // 0..2 final lane
  from: number; // lane it slides in from (moving obstacles)
  d: number; // distance along track at which the player meets it
  seed: number;
  x: number; // current world x
  cd: number; // current distance (differs from d for traffic)
  disabled: boolean;
  passed: boolean;
  hit: boolean;
  sounded: boolean;
}

export interface Coin {
  d: number;
  x: number;
  y: number; // height above track
  token: boolean;
  taken: boolean;
  pulled: boolean;
}

export interface Pickup {
  d: number;
  lane: number;
  id: PowerId;
  taken: boolean;
}

export interface Player {
  lane: number;
  x: number;
  vx: number;
  y: number;
  vy: number;
  grounded: boolean;
  sliding: number;
  slideQueued: boolean;
  jumpBuffer: number;
  jumpHeld: boolean;
  invuln: number;
  landing: number; // landing reaction timer
  activate: number; // power-up activation pose timer
  falling: boolean;
}

export const newPlayer = (): Player => ({
  lane: 1, x: 0, vx: 0, y: 0, vy: 0, grounded: true, sliding: 0, slideQueued: false, jumpBuffer: 0, jumpHeld: false, invuln: 0, landing: 0, activate: 0, falling: false,
});

export type FxEvent =
  | { type: "coin"; x: number; y: number; token: boolean }
  | { type: "power"; color: string }
  | { type: "jump" | "land" | "lane"; x: number; y: number; dir?: number }
  | { type: "emp" }
  | { type: "shieldBreak" }
  | { type: "crash" }
  | { type: "text"; text: string; color: string; x: number; y: number };

export const world = {
  mode: "attract" as "attract" | "run" | "crash" | "over",
  paused: false,
  dist: 0,
  speed: 14,
  time: 0, // simulation clock (stops when paused)
  dt: 0, // last simulation delta, 0 when paused
  crashTime: 0,
  crashCount: 0,
  runId: 0,
  player: newPlayer(),
  obstacles: [] as Obstacle[],
  coins: [] as Coin[],
  pickups: [] as Pickup[],
  genD: 40,
  nextPickupD: 120,
  safeLane: 1,
  timers: {} as Partial<Record<PowerId, { left: number; total: number }>>,
  inventory: [] as PowerId[],
  cooldown: 0,
  emp: { active: false, r: 0 },
  shake: 0,
  run: emptyRun() as RunStats,
  synced: emptyRun() as RunStats,
  fx: [] as FxEvent[],
  drawDist: 190,
};

export const has = (id: PowerId) => (world.timers[id]?.left ?? 0) > 0;
