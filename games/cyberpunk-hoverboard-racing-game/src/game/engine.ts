import { ENVS, LANES, POWERS, boardById, boardStats, envIndexAt, type PowerId } from "./config";
import { ELECTRONIC, HALF_DEPTH, HEIGHT, generate, recycle } from "./generator";
import { muteEngine, sfx, startEngine, updateEngine, stopEngine, initAudio } from "./audio";
import { has, newPlayer, world, type Obstacle } from "./runtime";
import { emptyRun, levelFromXp, ACHIEVEMENTS, type RunStats } from "./progression";
import { useProfile, type Unlocks } from "../store/profile";
import { useUI } from "../store/ui";

/** Board stats + permanent upgrades, resolved once per run. */
const tune = {
  top: 40, ramp: 900, handling: 14, jump: 11.2, durMult: 1, shieldExtra: 0, magnetExtra: 0, coinDouble: 0, coinBonus: 0, startBoost: 0,
};

let tookHit = false;
let hudClock = 0;
let countdown = 0;
let collected: Unlocks = { missions: [], achievements: [], levelUps: [], xp: 0 };
let prevBest = { d: 0, s: 0 };

const START_SPEED = 18;
export const speedAt = (d: number) => START_SPEED + (tune.top - START_SPEED) * (1 - Math.exp(-d / tune.ramp));

function loadTuning() {
  const p = useProfile.getState();
  const s = boardStats(boardById(p.equipped), p.boardLevels[p.equipped] ?? 0);
  tune.top = 30 + s.speed * 2;
  tune.ramp = 1500 - s.accel * 100;
  tune.handling = 8 + s.handling * 1.2;
  tune.jump = 10 + s.jump * 0.24;
  tune.durMult = (1 + (s.power - 5) * 0.05) * (1 + p.upgrades.duration * 0.08);
  tune.shieldExtra = p.upgrades.shield * 2;
  tune.magnetExtra = p.upgrades.magnet * 2;
  tune.coinDouble = p.upgrades.coinMult * 0.08;
  tune.coinBonus = p.upgrades.coinBonus * 0.1;
  tune.startBoost = p.upgrades.startBoost * 1.5;
}

function resetWorld() {
  world.player = newPlayer();
  world.obstacles.length = 0;
  world.coins.length = 0;
  world.pickups.length = 0;
  world.timers = {};
  world.inventory = [];
  world.cooldown = 0;
  world.emp = { active: false, r: 0 };
  world.shake = 0;
  world.run = emptyRun();
  world.synced = emptyRun();
  world.fx.length = 0;
  world.paused = false;
  world.crashTime = 0;
}

export function startRun() {
  initAudio();
  if (world.mode === "run") finalize(false);
  loadTuning();
  resetWorld();
  // jump to the start of a fresh city loop so every run opens in Neon Downtown
  world.dist = 0;
  world.speed = START_SPEED;
  world.genD = 55;
  world.nextPickupD = 110;
  world.safeLane = 1;
  world.mode = "run";
  world.runId++;
  for (let i = 0; i < 14; i++) world.coins.push({ d: 18 + i * 2, x: 0, y: 0.8, token: false, taken: false, pulled: false });
  tookHit = false;
  countdown = 0;
  collected = { missions: [], achievements: [], levelUps: [], xp: 0 };
  const p = useProfile.getState();
  p.ensureDaily();
  prevBest = { d: p.life.bestDistance, s: p.life.bestScore };
  if (tune.startBoost > 0) world.timers.boost = { left: tune.startBoost, total: tune.startBoost };
  startEngine(p.equipped);
  useUI.getState().setResult(null);
  useUI.getState().setScreen("playing");
  pushHud();
}

export function pauseGame() {
  if (world.mode !== "run" || world.paused) return;
  world.paused = true;
  muteEngine();
  useUI.getState().setScreen("paused");
}

export function resumeGame() {
  if (!world.paused) return;
  world.paused = false;
  countdown = 2.4;
  useUI.getState().setScreen("playing");
}

/** Leave the current run (banking what was earned) and return to the menu. */
export function quitToMenu() {
  if (world.mode === "run" || world.mode === "crash") finalize(false);
  resetWorld();
  world.mode = "attract";
  stopEngine();
  useUI.getState().setScreen("menu");
}

function announce(u: Unlocks) {
  const ui = useUI.getState();
  u.missions.forEach((m) => ui.toast(`✔ Mission complete: ${m}`, "#4dffb0"));
  u.achievements.forEach((id) => ui.toast(`🏆 ${ACHIEVEMENTS.find((a) => a.id === id)!.name} unlocked`, "#ffc93d"));
  u.levelUps.forEach((l) => ui.toast(`▲ Level ${l} reached`, "#b56bff"));
  if (u.missions.length || u.achievements.length || u.levelUps.length) sfx.reward();
  collected.missions.push(...u.missions);
  collected.achievements.push(...u.achievements);
  collected.levelUps.push(...u.levelUps);
  collected.xp += u.xp;
}

function syncProgress() {
  const run = world.run;
  const delta = emptyRun();
  (Object.keys(delta) as (keyof RunStats)[]).forEach((k) => (delta[k] = run[k] - world.synced[k]));
  world.synced = { ...run };
  announce(useProfile.getState().progress(delta, run));
}

function finalize(show: boolean) {
  if (world.run.distance < 5) {
    world.mode = "over";
    return;
  }
  syncProgress();
  const run = { ...world.run };
  run.coins = Math.floor(run.coins);
  const coinsBonus = Math.round(run.coins * tune.coinBonus);
  const runXp = Math.floor(run.distance / 10) + run.coins + run.avoided * 2 + run.powerups * 10;
  announce(useProfile.getState().finishRun(run, run.coins + coinsBonus, runXp));
  world.mode = "over";
  stopEngine();
  if (show) {
    useUI.getState().setResult({
      run, coinsBonus, xp: collected.xp,
      missions: collected.missions, achievements: collected.achievements, levelUps: collected.levelUps,
      prevBestDistance: prevBest.d, prevBestScore: prevBest.s,
    });
    useUI.getState().setScreen("gameover");
    sfx.gameover();
  }
}

/* ---------- player actions ---------- */
const controllable = () => world.mode === "run" && !world.paused && countdown <= 0;

export function moveLane(dir: -1 | 1) {
  if (!controllable()) return;
  const p = world.player;
  const next = Math.max(0, Math.min(2, p.lane + dir));
  if (next === p.lane) return;
  p.lane = next;
  sfx.lane(dir);
  if (p.grounded) world.fx.push({ type: "lane", x: p.x, y: p.y, dir });
}

export function jump() {
  if (!controllable()) return;
  world.player.jumpBuffer = 0.18;
  world.player.jumpHeld = true;
}
export function releaseJump() {
  world.player.jumpHeld = false;
}

export function slide() {
  if (!controllable()) return;
  const p = world.player;
  if (p.grounded) {
    p.sliding = 0.75;
    sfx.slide();
  } else {
    p.vy = Math.min(p.vy, -17);
    p.slideQueued = true;
  }
}

export function activatePower() {
  if (!controllable() || world.cooldown > 0 || !world.inventory.length) return;
  const id = world.inventory.shift()!;
  world.cooldown = 1.5;
  world.player.activate = 0.6;
  applyPower(id);
  if (id === "boost") world.run.boosts++;
  pushHud();
}

function applyPower(id: PowerId) {
  const def = POWERS[id];
  if (def.duration > 0) {
    const extra = id === "shield" ? tune.shieldExtra : id === "magnet" ? tune.magnetExtra : 0;
    const total = def.duration * tune.durMult + extra;
    world.timers[id] = { left: total, total };
  }
  world.fx.push({ type: "power", color: def.color });
  if (id === "emp") {
    world.emp = { active: true, r: 0 };
    world.fx.push({ type: "emp" });
    sfx.emp();
  } else if (id === "boost") sfx.boost();
  else if (id === "slowmo") sfx.slowmo();
  else if (id === "shield") sfx.shield();
}

function crash() {
  world.mode = "crash";
  world.crashTime = 0;
  world.crashCount++;
  world.shake = 1.2;
  world.timers = {};
  world.fx.push({ type: "crash" });
  sfx.crash();
  muteEngine();
}

function hit(o: Obstacle) {
  const p = world.player;
  const isGap = o.kind === "gap" || o.kind === "collapse";
  tookHit = true;
  o.hit = true;
  if (has("shield")) {
    delete world.timers.shield;
    p.invuln = 1.6;
    world.shake = 0.6;
    world.fx.push({ type: "shieldBreak" });
    sfx.shieldBreak();
    if (isGap) {
      p.vy = tune.jump;
      p.grounded = false;
      p.y = 0.1;
    } else o.disabled = true;
    return;
  }
  if (isGap) p.falling = true;
  crash();
}

/* ---------- simulation ---------- */
function updatePlayer(dt: number, sdt: number) {
  const p = world.player;
  const target = LANES[p.lane];
  const prevX = p.x;
  p.x += (target - p.x) * (1 - Math.exp(-tune.handling * dt));
  p.vx = (p.x - prevX) / Math.max(dt, 1e-4);

  p.jumpBuffer -= dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.landing = Math.max(0, p.landing - dt);
  p.activate = Math.max(0, p.activate - dt);
  if (p.sliding > 0) p.sliding -= sdt;

  if (p.jumpBuffer > 0 && p.grounded) {
    p.jumpBuffer = 0;
    p.grounded = false;
    p.sliding = 0;
    p.slideQueued = false;
    p.vy = tune.jump;
    world.fx.push({ type: "jump", x: p.x, y: p.y });
    sfx.jump();
  }
  if (!p.grounded) {
    // holding jump lets the board feather its descent (air hover)
    const gravity = p.vy < 0 && p.jumpHeld && !p.slideQueued ? 21 : 30;
    p.vy -= gravity * sdt;
    p.y += p.vy * sdt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.landing = 0.28;
      world.shake = Math.max(world.shake, 0.15);
      world.fx.push({ type: "land", x: p.x, y: 0 });
      sfx.land();
      if (p.slideQueued) {
        p.slideQueued = false;
        p.sliding = 0.65;
        sfx.slide();
      }
    }
  }
}

function collectCoins(prevDist: number, dt: number) {
  const p = world.player;
  const magnet = has("magnet");
  const cy = p.y + (p.sliding > 0 ? 0.5 : 0.9);
  for (const c of world.coins) {
    if (c.taken) continue;
    const rel = c.d - world.dist;
    if (magnet && rel < 16 && rel > -3) c.pulled = true;
    if (c.pulled) {
      const k = 1 - Math.exp(-12 * dt);
      c.x += (p.x - c.x) * k;
      c.y += (cy - c.y) * k;
      c.d += (world.dist - c.d) * k;
    }
    if (c.d > world.dist + 0.9 || c.d < prevDist - 0.9) continue;
    if (Math.abs(c.x - p.x) > 1.1 || Math.abs(c.y - cy) > 1.25) continue;
    c.taken = true;
    let value = c.token ? 25 : 1;
    if (Math.random() < tune.coinDouble) value *= 2;
    if (has("double")) value *= 2;
    world.run.coins += value;
    world.run.score += value * 10 * (has("multi") ? 3 : 1);
    if (!p.grounded) world.run.airCoins++;
    if (c.token) {
      world.run.tokens++;
      sfx.token();
    } else sfx.coin(c.x / 6);
    world.fx.push({ type: "coin", x: c.x, y: c.y, token: c.token });
    if (c.token || value > 1) world.fx.push({ type: "text", text: `+${value}`, color: c.token ? "#ff66f0" : "#ffd54a", x: c.x, y: c.y });
  }
}

function collide(prevDist: number, sdt: number) {
  const p = world.player;
  const height = p.sliding > 0 ? 0.85 : 1.9;
  const mult = has("multi") ? 3 : 1;
  for (const o of world.obstacles) {
    const rem = o.d - world.dist;
    // moving obstacles settle into their lane well before arrival
    const lock = Math.max(24, world.speed * 0.9);
    const k = Math.max(0, Math.min(1, (lock + 30 - rem) / 30));
    o.x = LANES[o.from] + (LANES[o.lane] - LANES[o.from]) * k * k * (3 - 2 * k);
    o.cd = o.kind === "traffic" || o.kind === "train" ? o.d + Math.max(0, Math.min(rem, 60)) * 0.2 : o.d;

    const rel = o.cd - world.dist;
    if (world.emp.active && !o.disabled && ELECTRONIC.includes(o.kind) && rel < world.emp.r && rel > -5) o.disabled = true;
    if (!o.sounded && rel < 8 && (o.kind === "drone" || o.kind === "traffic" || o.kind === "train")) {
      o.sounded = true;
      sfx.flyby((o.x - p.x) / 4);
    }

    const isGap = o.kind === "gap" || o.kind === "collapse";
    const half = HALF_DEPTH[o.kind] - (isGap ? 0.6 : 0.05);
    if (!o.passed && o.cd + half < prevDist - 0.6) {
      o.passed = true;
      if (!o.hit && !o.disabled) {
        world.run.avoided++;
        world.run.score += 25 * mult;
      }
    }
    if (o.hit || o.disabled || p.invuln > 0 || has("boost")) continue;
    if (o.cd - half > world.dist + 0.55 || o.cd + half < prevDist - 0.55) continue;
    const halfW = isGap ? 1.5 : o.kind === "ceiling" || o.kind === "electric" ? 1.5 : 1.15;
    if (Math.abs(p.x - o.x) >= halfW + (isGap ? 0 : 0.35)) continue;
    const [lo, hi] = HEIGHT[o.kind];
    if (p.y < hi && p.y + height > lo) {
      hit(o);
      if (world.mode !== "run") return;
    }
  }
  if (world.emp.active) {
    world.emp.r += 110 * sdt;
    if (world.emp.r > 90) world.emp.active = false;
  }
}

function collectPickups(prevDist: number) {
  const p = world.player;
  for (const u of world.pickups) {
    if (u.taken || u.d > world.dist + 1.4 || u.d < prevDist - 1.4) continue;
    if (Math.abs(LANES[u.lane] - p.x) > 1.4 || p.y > 2.6) continue;
    u.taken = true;
    world.run.powerups++;
    sfx.power(u.id);
    const def = POWERS[u.id];
    if (def.manual) {
      world.inventory.push(u.id);
      if (world.inventory.length > 3) world.inventory.shift();
      world.fx.push({ type: "power", color: def.color });
    } else applyPower(u.id);
    useUI.getState().toast(def.manual ? `${def.name} ready — press SPACE` : `${def.name} activated`, def.color);
  }
}

function pushHud() {
  const p = useProfile.getState();
  const active = (Object.keys(world.timers) as PowerId[]).map((id) => ({ id, ...world.timers[id]! }));
  useUI.getState().setHud({
    score: Math.floor(world.run.score),
    distance: Math.floor(world.run.distance),
    speed: Math.round(world.speed * 6),
    coins: Math.floor(world.run.coins),
    level: levelFromXp(p.xp).level,
    active,
    inventory: [...world.inventory],
    cooldown: Math.max(0, world.cooldown),
    multiplier: has("multi") ? 3 : 1,
    env: ENVS[envIndexAt(world.dist)].name,
    countdown: Math.ceil(countdown / 0.8),
  });
}

function substep(dt: number) {
  const p = world.player;
  const slow = has("slowmo") ? 0.55 : 1;
  const sdt = dt * slow;
  world.run.time += dt;

  for (const id of Object.keys(world.timers) as PowerId[]) {
    const t = world.timers[id]!;
    t.left -= dt;
    if (t.left <= 0) {
      delete world.timers[id];
      if (id === "boost") p.invuln = Math.max(p.invuln, 1.3);
    }
  }
  world.cooldown -= dt;

  const target = speedAt(world.dist) * (has("boost") ? 1.6 : 1);
  world.speed += (target - world.speed) * (1 - Math.exp(-3 * dt));

  updatePlayer(dt, sdt);
  const prev = world.dist;
  const moved = world.speed * sdt;
  world.dist += moved;
  world.run.distance += moved;
  world.run.score += moved * (has("multi") ? 3 : 1);
  if (!tookHit) world.run.cleanDistance += moved;

  collectCoins(prev, dt);
  collectPickups(prev);
  collide(prev, sdt);
}

export function step(rawDt: number) {
  const dt = Math.min(rawDt, 0.05);
  if (world.paused) {
    world.dt = 0;
    return;
  }
  if (countdown > 0) {
    countdown -= dt;
    world.dt = 0;
    pushHud();
    return;
  }
  world.dt = dt * (has("slowmo") ? 0.55 : 1);
  world.time += world.dt;
  world.shake *= Math.exp(-5 * dt);

  if (world.mode === "attract") {
    world.speed += (14 - world.speed) * dt;
    world.dist += world.speed * dt;
    return;
  }
  if (world.mode === "over") {
    world.speed *= Math.exp(-2 * dt);
    world.dist += world.speed * dt;
    return;
  }
  if (world.mode === "crash") {
    world.crashTime += dt;
    world.speed *= Math.exp(-4 * dt);
    world.dist += world.speed * dt * 0.4;
    const p = world.player;
    if (p.falling) p.y -= (4 + world.crashTime * 14) * dt;
    else if (p.y > 0) p.y = Math.max(0, p.y - 6 * dt);
    if (world.crashTime > 1.8) finalize(true);
    return;
  }

  const n = Math.ceil(dt / (1 / 120));
  for (let i = 0; i < n && world.mode === "run"; i++) substep(dt / n);
  generate(speedAt);
  recycle();
  updateEngine((world.speed - START_SPEED) / 32, has("boost"), !world.player.grounded);

  hudClock += dt;
  if (hudClock > 0.1) {
    hudClock = 0;
    pushHud();
    if (world.run.time - world.synced.time > 0.4) syncProgress();
  }
}
