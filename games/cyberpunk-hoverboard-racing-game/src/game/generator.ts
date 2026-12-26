/**
 * Endless procedural generation.
 * Fairness rules:
 *  - rows are separated by a minimum *time* gap (scaled with speed) plus their own length
 *  - every row has at least one lane that is open, or clearable with one action (jump / slide)
 *  - moving obstacles finish moving into their final lane well before the player arrives
 *  - full-width rows only ever require a single action
 */
import { LANES, envIndexAt, type PowerId } from "./config";
import { world, type ObKind, type Obstacle } from "./runtime";

let uid = 0;
const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: T[]) => a[rnd(a.length)];
const chance = (p: number) => Math.random() < p;
const shuffle = () => [0, 1, 2].sort(() => Math.random() - 0.5);

export const difficultyAt = (d: number) => Math.min(1, d / 4000);

/** Half length (along the track) of each obstacle's hitbox. */
export const HALF_DEPTH: Record<ObKind, number> = {
  barrier: 0.4, block: 0.7, energywall: 0.3, laser: 0.2, roadblock: 0.6, container: 3, collapsed: 1.4,
  drone: 0.7, beam: 0.3, swing: 0.4, traffic: 2, train: 7, blade: 0.6, platform: 1, robot: 0.7,
  gap: 2.6, collapse: 2.8, ceiling: 4, debris: 0.9, electric: 2.6, narrow: 6,
};

/** [bottom, top] of the hitbox above the road. */
export const HEIGHT: Record<ObKind, [number, number]> = {
  barrier: [0, 1.0], block: [0, 1.05], energywall: [0, 4], laser: [1.25, 3.4], roadblock: [0, 3], container: [0, 3.4], collapsed: [0, 3],
  drone: [1.25, 2.7], beam: [0, 3.5], swing: [1.25, 3.2], traffic: [0, 2.8], train: [0, 3.6], blade: [0, 0.95], platform: [0, 0.9], robot: [0, 3],
  gap: [-1, 0.05], collapse: [-1, 0.05], ceiling: [1.25, 4.5], debris: [0, 2.6], electric: [0, 0.3], narrow: [0, 4],
};

export const ELECTRONIC: ObKind[] = ["drone", "laser", "beam", "energywall", "electric", "blade", "robot", "swing"];

type Action = "jump" | "slide" | "avoid";

function add(kind: ObKind, lane: number, d: number, from = lane) {
  const o: Obstacle = { id: ++uid, kind, lane, from, d, cd: d, x: LANES[from], seed: Math.random(), disabled: false, passed: false, hit: false, sounded: false };
  world.obstacles.push(o);
  return o;
}

function coin(d: number, x: number, y = 0.8, token = false) {
  world.coins.push({ d, x, y, token, taken: false, pulled: false });
}

/** Arc of coins that follows a jump trajectory centred on d. */
function arc(d: number, x: number, span: number, height = 2.2) {
  for (let i = -3; i <= 3; i++) {
    const k = i / 3;
    coin(d + (k * span) / 2, x, 0.8 + (height - 0.8) * (1 - k * k));
  }
}

function kindFor(action: Action, env: number, diff: number): ObKind {
  const early = diff < 0.08;
  if (action === "jump") {
    const pool: ObKind[] = ["barrier", "barrier", "block"];
    if (!early) pool.push("blade", "platform", "electric", "gap", "collapse");
    if (env === 3) pool.push("blade", "platform");
    if (env === 5) pool.push("electric", "electric");
    if (env === 2 || env === 1) pool.push("gap");
    return pick(pool);
  }
  if (action === "slide") {
    const pool: ObKind[] = ["laser"];
    if (!early) pool.push("drone", "swing", "ceiling");
    if (env === 3) pool.push("swing", "swing");
    if (env === 6 || env === 0) pool.push("drone", "drone");
    return pick(pool);
  }
  const pool: ObKind[] = ["roadblock", "container", "energywall"];
  if (!early) pool.push("robot", "traffic", "debris", "collapsed", "beam");
  if (env === 1) pool.push("traffic", "traffic", "traffic");
  if (env === 3) pool.push("robot", "robot", "container");
  if (env === 4) pool.push("train", "train", "train");
  if (env === 5) pool.push("energywall", "beam", "beam");
  if (env === 7) pool.push("debris", "collapsed");
  return pick(pool);
}

/** Moving obstacles slide in from a neighbouring lane. */
function spawn(kind: ObKind, lane: number, d: number) {
  let from = lane;
  if ((kind === "robot" || kind === "platform" || kind === "drone" || kind === "beam") && chance(0.65)) {
    from = lane === 1 ? pick([0, 2]) : 1;
  }
  return add(kind, lane, d, from);
}

/** Builds one row (or small combo) starting at d, returns the length it occupies. */
function row(d: number, speed: number): number {
  const diff = difficultyAt(d);
  const env = envIndexAt(d);
  const [a, b, c] = shuffle();
  const roll = Math.random();
  const jumpSpan = Math.min(22, speed * 0.62);

  // coins leading in along the previous safe lane, curving into the new one
  const lead = (lane: number) => {
    const from = LANES[world.safeLane];
    const to = LANES[lane];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const s = k * k * (3 - 2 * k);
      coin(d - speed * 0.55 + k * speed * 0.3, from + (to - from) * s);
    }
    world.safeLane = lane;
  };

  if (roll < 0.26 - diff * 0.1) {
    // single obstacle
    const action = pick<Action>(["jump", "slide", "avoid"]);
    const kind = kindFor(action, env, diff);
    const o = spawn(kind, a, d);
    const half = HALF_DEPTH[o.kind];
    if (action === "jump" && chance(0.7)) {
      arc(d, LANES[a], jumpSpan); // risk / reward arc
      world.safeLane = a;
    } else if (chance(0.7)) lead(b);
    return half * 2;
  }

  if (roll < 0.56) {
    // two lanes occupied, one free
    const k1 = kindFor(pick<Action>(["avoid", "avoid", "jump", "slide"]), env, diff);
    const k2 = kindFor(pick<Action>(["avoid", "jump", "slide"]), env, diff);
    spawn(k1, a, d);
    spawn(k2, b, d);
    lead(c);
    if (chance(0.4)) for (let i = 0; i < 5; i++) coin(d - 3 + i * 1.8, LANES[c]);
    return Math.max(HALF_DEPTH[k1], HALF_DEPTH[k2]) * 2;
  }

  if (roll < 0.68) {
    // full-width jump: gap, electrified road or barriers, with airborne coins
    const kind: ObKind = diff < 0.08 ? "barrier" : pick<ObKind>(["gap", "barrier", "electric", "collapse"]);
    for (let l = 0; l < 3; l++) add(kind, l, d);
    lead(a);
    arc(d, LANES[a], jumpSpan, 2.5);
    return HALF_DEPTH[kind] * 2;
  }

  if (roll < 0.78) {
    // full-width slide
    const kind: ObKind = diff < 0.1 ? "laser" : pick<ObKind>(["laser", "ceiling", "laser", "swing"]);
    for (let l = 0; l < 3; l++) add(kind, l, d);
    lead(a);
    for (let i = 0; i < 5; i++) coin(d - 3 + i * 1.6, LANES[a], 0.55);
    return HALF_DEPTH[kind] * 2;
  }

  if (roll < 0.78 + diff * 0.14 && diff > 0.1) {
    // advanced mix: every lane needs a different answer
    add(kindFor("avoid", env, diff), a, d);
    add(pick<ObKind>(["barrier", "blade", "gap"]), b, d);
    add(pick<ObKind>(["drone", "laser"]), c, d);
    lead(b);
    arc(d, LANES[b], jumpSpan);
    return 6;
  }

  if (roll < 0.9 && diff > 0.05) {
    // narrow passage
    add("narrow", a, d + 5);
    add("narrow", b, d + 5);
    lead(c);
    for (let i = 0; i < 8; i++) coin(d - 1 + i * 1.7, LANES[c]);
    return 14;
  }

  // traffic / slalom: two staggered blockers with generous spacing
  const gap = Math.max(14, speed * 0.75);
  const kind: ObKind = env === 4 ? "train" : chance(0.6) ? "traffic" : "container";
  const half = HALF_DEPTH[kind];
  add(kind, a, d + half);
  add(kind, b, d + half);
  lead(c);
  const d2 = d + half * 2 + gap;
  const open = pick([a, b]);
  for (let l = 0; l < 3; l++) if (l !== open) add("energywall", l, d2);
  for (let i = 0; i < 7; i++) {
    const k = i / 6;
    coin(d + half * 2 + 1 + k * (gap - 3), LANES[c] + (LANES[open] - LANES[c]) * k);
  }
  world.safeLane = open;
  return d2 - d + 1;
}

const POWER_WEIGHTS: PowerId[] = ["shield", "shield", "magnet", "magnet", "boost", "boost", "double", "emp", "slowmo", "multi"];

export function generate(speedAt: (d: number) => number) {
  while (world.genD < world.dist + world.drawDist) {
    const d = world.genD;
    const speed = speedAt(d);
    const diff = difficultyAt(d);
    const before = world.safeLane;
    const len = row(d, speed);
    // reaction window shrinks with difficulty but never below ~0.85 s
    const seconds = 1.45 - diff * 0.6 + Math.random() * 0.25;
    const gap = Math.max(17, speed * seconds);
    const restStart = d + len;

    if (restStart + gap * 0.5 > world.nextPickupD) {
      world.pickups.push({ d: restStart + gap * 0.45, lane: world.safeLane, id: pick(POWER_WEIGHTS), taken: false });
      world.nextPickupD = restStart + 150 + Math.random() * 160;
    } else if (chance(0.045)) {
      // rare energy token, placed high: needs a jump
      coin(restStart + gap * 0.45, LANES[before], 2.4, true);
    } else if (chance(0.25)) {
      const lane = rnd(3);
      const air = chance(0.35);
      for (let i = 0; i < 5; i++) {
        const k = (i - 2) / 2;
        coin(restStart + gap * 0.25 + i * 1.5, LANES[lane], air ? 1.2 + (1 - k * k) * 1.2 : 0.8);
      }
    }
    world.genD = restStart + gap;
  }
}

export function recycle() {
  const min = world.dist - 14;
  const compact = <T,>(arr: T[], keep: (t: T) => boolean) => {
    let n = 0;
    for (let i = 0; i < arr.length; i++) if (keep(arr[i])) arr[n++] = arr[i];
    arr.length = n;
  };
  compact(world.obstacles, (o) => o.cd + HALF_DEPTH[o.kind] > min);
  compact(world.coins, (c) => !c.taken && c.d > min);
  compact(world.pickups, (p) => !p.taken && p.d > min);
}
