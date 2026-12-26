import { audio } from "./audio";
import { MISSIONS, mergeStats, formatGoal, type Goal, type Stats } from "./missions";
import { clamp, createState, stepVehicle, type Controls, type VehicleState } from "./physics";
import { useStore, type RunConfig } from "./store";
import { Track, mulberry32 } from "./track";
import { LANES, Traffic, updateRacer, type Obstacle, type Racer } from "./traffic";
import { BIKES, CARS, computePerf, getVehicle, type Perf, type VehicleSpec } from "./vehicles";
import { CIRCUITS, TRAFFIC_LEVELS, TRIALS, trialPar } from "./world-data";

export type Phase = "countdown" | "running" | "finishing" | "finished";

export interface Pickup {
  s: number;
  d: number;
  kind: "coin" | "nitro";
  taken: number; // respawn timer
}

export interface Popup {
  id: number;
  text: string;
  tone: "good" | "bad" | "info" | "gold";
  t: number;
}

export interface Result {
  title: string;
  subtitle: string;
  success: boolean;
  position?: number;
  entrants?: number;
  time: number;
  bestLap?: number;
  distance: number;
  topSpeed: number;
  coins: number;
  xp: number;
  breakdown: [string, number][];
  medal?: number;
  previousBest?: number;
  newBest?: boolean;
  completed: Goal[];
  standings?: { name: string; time: number; you: boolean }[];
  targets?: [string, number][];
}

const AI_NAMES = ["Rex Calloway", "Mina Sato", "Dario Volpe", "Ingrid Falk", "Tariq Hale", "Lena Ortiz", "Jax Morrow"];
const AI_COLORS = ["#e5e7eb", "#2563eb", "#f59e0b", "#16a34a", "#7c3aed", "#0891b2"];

export class GameSession {
  spec: VehicleSpec;
  perf: Perf;
  isBike: boolean;
  track: Track;
  player: VehicleState;
  traffic: Traffic;
  racers: Racer[] = [];
  pickups: Pickup[] = [];
  phase: Phase;
  paused = false;
  countdown = 3.6;
  time = 0;
  distance = 0;
  topSpeed = 0;
  score = 0;
  health = 100;
  laps = 0;
  lap = 1;
  lapStart = 0;
  lapTimes: number[] = [];
  position = 1;
  finishS = 0;
  startS = 0;
  checkpoints: { s: number; passed: boolean }[] = [];
  checkpointText = "";
  coins = 0;
  nearMisses = 0;
  overtakes = 0;
  crashes = 0;
  driftScore = 0;
  driftDistance = 0;
  driftBank = 0;
  private driftGrace = 0;
  combo = 0;
  private comboT = 0;
  popups: Popup[] = [];
  private popupId = 1;
  shake = 0;
  density = 0;
  private nextPickupS = 90;
  private invuln = 0;
  private stuck = 0;
  private finishTimer = 0;
  private lastCount = 4;
  private committed = false;
  private claimedLive = new Set<string>();
  private missionCheck = 0;
  private endlessTier = 0;
  result: Result | null = null;
  controls: Controls = { steer: 0, throttle: 0, brake: 0, handbrake: false, nitro: false };
  title = "";
  par: [number, number, number] = [0, 0, 0]; // gold silver bronze
  goalDistance = 0;
  trackKey = "";

  constructor(public config: RunConfig) {
    const profile = useStore.getState();
    this.spec = getVehicle(config.vehicleId);
    this.perf = computePerf(this.spec, profile.upgrades[this.spec.id]);
    this.isBike = this.spec.cat === "bike";
    const mode = config.mode;
    this.phase = mode === "free" || mode === "endless" ? "running" : "countdown";
    let trafficCount = 0;

    if (mode === "circuit") {
      const def = CIRCUITS.find((c) => c.id === config.trackId) ?? CIRCUITS[0];
      this.track = Track.circuit(def);
      this.title = def.name;
      this.trackKey = def.id;
      this.laps = def.laps;
      this.player = createState(-30, 2.2);
      this.finishS = def.laps * this.track.length;
    } else if (mode === "timetrial") {
      const def = TRIALS.find((c) => c.id === config.trackId) ?? TRIALS[0];
      this.track = Track.open(def.env, def.seed, def.length + 900);
      this.title = def.name;
      this.trackKey = def.id;
      this.startS = 40;
      this.finishS = 40 + def.length;
      this.player = createState(this.startS, 1.8);
      for (let i = 1; i <= 5; i++) this.checkpoints.push({ s: 40 + (def.length * i) / 5, passed: false });
      this.par = trialPar(def.length);
    } else if (mode === "traffic") {
      const def = TRAFFIC_LEVELS.find((c) => c.id === config.trackId) ?? TRAFFIC_LEVELS[0];
      this.track = Track.open(def.env, Math.floor(Math.random() * 1e6), def.distance + 900);
      this.title = def.name;
      this.trackKey = def.id;
      this.startS = 40;
      this.finishS = 40 + def.distance;
      this.goalDistance = def.distance;
      this.player = createState(this.startS, 1.8);
      this.density = def.density;
      trafficCount = 30;
    } else if (mode === "endless") {
      this.track = Track.open(config.env ?? "highway", Math.floor(Math.random() * 1e6), 1800);
      this.title = "Endless Highway";
      this.player = createState(40, 1.8);
      this.player.v = 22;
      this.startS = 40;
      this.density = 0.9;
      trafficCount = 32;
    } else {
      this.track = Track.tour();
      this.title = "Free Drive";
      const zones = ["highway", "coast", "country", "mountain", "desert", "city"];
      const zone = Math.max(0, zones.indexOf(config.env ?? "highway"));
      this.player = createState(this.track.length * (zone / 6) + 60, 1.8);
      this.density = 0.55;
      trafficCount = 12;
    }

    this.player.y = this.track.at(this.player.s).y;
    this.traffic = new Traffic(trafficCount);
    if (trafficCount) this.traffic.update(0.016, this.track, this.player.s, this.player.d, 30, this.density, 1, true);
    for (let i = 0; i < 6 && trafficCount; i++) this.traffic.update(0.016, this.track, this.player.s, this.player.d, 30, this.density, 1, true);

    if (mode === "circuit") this.spawnRacers();
    if (this.track.closed && mode === "circuit") {
      for (let s = 180; s < this.track.length - 80; s += 310) this.pickups.push({ s, d: ((s / 310) % 3 - 1) * 3, kind: "nitro", taken: 0 });
    } else if (this.track.closed) {
      const rng = mulberry32(5);
      for (let s = 120; s < this.track.length - 40; s += 130) this.addCoinRow(s, LANES[Math.floor(rng() * 4)], rng() < 0.15);
    }
  }

  private spawnRacers() {
    const diff = useStore.getState().settings.difficulty;
    const skill = diff === "easy" ? 0.9 : diff === "medium" ? 0.958 : 1.005;
    const pool = this.isBike ? BIKES : CARS;
    const idx = pool.findIndex((v) => v.id === this.spec.id);
    for (let i = 0; i < 5; i++) {
      // rivals ride machines from the same performance bracket
      const v = pool[clamp(idx + [1, 0, -1, 2, 0][i], 0, pool.length - 1)];
      const p = this.perf;
      const s = skill * (0.965 + i * 0.015);
      const row = Math.floor(i / 2);
      this.racers.push({
        name: AI_NAMES[i], vehicleId: v.id, color: AI_COLORS[i], s: -6 - row * 8 - (i % 2) * 3, d: i % 2 ? 2.4 : -2.4, v: 0, psi: 0, vLat: 0,
        skill: s, aggression: Math.random(), bias: (Math.random() - 0.5) * 1.8, mistake: 0, nextMistake: 8 + Math.random() * 20,
        top: p.top * (0.9 + 0.1 * s) * (0.97 + Math.random() * 0.05),
        accel: p.accel * s * (diff === "easy" ? 0.86 : 0.98),
        brake: p.braking * s * 0.95,
        grip: p.grip * s * s,
        len: this.isBike ? 2.1 : 4.5, wid: this.isBike ? 0.8 : 1.95, finish: 0, braking: false, lean: 0, spin: 0, steer: 0,
      });
    }
  }

  private addCoinRow(s: number, d: number, nitro: boolean) {
    if (nitro) this.pickups.push({ s, d, kind: "nitro", taken: 0 });
    else for (let i = 0; i < 5; i++) this.pickups.push({ s: s + i * 5, d, kind: "coin", taken: 0 });
  }

  get speedKmh() {
    return Math.abs(this.player.v) * 3.6;
  }

  popup(text: string, tone: Popup["tone"] = "info", life = 1.8) {
    this.popups.push({ id: this.popupId++, text, tone, t: life });
    if (this.popups.length > 4) this.popups.shift();
  }

  private relS(s: number) {
    let r = s - this.player.s;
    if (this.track.closed) r = ((((r + this.track.length / 2) % this.track.length) + this.track.length) % this.track.length) - this.track.length / 2;
    return r;
  }

  update(dt: number, input: Controls) {
    if (this.paused) return;
    dt = Math.min(dt, 0.05);
    this.controls = input;
    for (const p of this.popups) p.t -= dt;
    this.popups = this.popups.filter((p) => p.t > 0);
    this.shake *= Math.exp(-6 * dt);

    if (this.phase === "countdown") {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.6);
      if (n !== this.lastCount && n >= 0 && n <= 3) {
        this.lastCount = n;
        audio.beep(n === 0 ? 880 : 440, n === 0 ? 0.5 : 0.18);
      }
      this.player.rpm += ((input.throttle ? 0.75 : 0.15) - this.player.rpm) * 0.08;
      if (this.countdown <= 0.6) this.phase = "running";
      return;
    }
    const finishing = this.phase === "finishing";
    const controls: Controls = finishing ? { steer: 0, throttle: 0, brake: this.player.v > 14 ? 0.45 : 0, handbrake: false, nitro: false } : input;
    const steps = Math.ceil(dt / (1 / 90));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.tick(h, controls);

    if (finishing) {
      this.finishTimer -= dt;
      if (this.finishTimer <= 0) this.phase = "finished";
    }
  }

  private tick(dt: number, controls: Controls) {
    if (this.phase === "finished") return;
    const running = this.phase === "running";
    const st = this.player;
    const settings = useStore.getState().settings;
    const prevS = st.s;
    const res = stepVehicle(st, controls, this.perf, this.track, { isBike: this.isBike, assist: this.phase === "finishing" ? 1 : settings.assist, free: this.config.mode === "free", width: this.isBike ? 0.8 : 1.95 }, dt);
    if (running) {
      this.time += dt;
      this.distance += Math.abs(st.v) * dt;
    }
    this.topSpeed = Math.max(this.topSpeed, this.speedKmh);
    this.invuln -= dt;
    if (res.shifted) audio.shift();
    if (res.landed > 3) {
      this.shake = Math.min(1, res.landed * 0.08);
      audio.impact(res.landed * 0.05);
    }
    if (res.wall > 0.5) {
      this.shake = Math.min(1, this.shake + res.wall * 0.03);
      if (res.wall > 4 && this.invuln <= 0) this.crash(res.wall * 0.8);
      else if (this.invuln <= 0) audio.scrape();
    }

    // drifting
    if (st.drifting && Math.abs(st.drift) > 0.12 && st.v > 12 && running) {
      const gain = Math.abs(st.drift) * st.v * dt * 10;
      this.driftBank += gain;
      this.driftDistance += st.v * dt;
      this.driftGrace = 0.7;
    } else if (this.driftBank > 0) {
      this.driftGrace -= dt;
      if (this.driftGrace <= 0) {
        if (this.driftBank > 60) {
          const bonus = Math.round(this.driftBank);
          this.driftScore += bonus;
          this.score += bonus;
          st.nitro = Math.min(1, st.nitro + Math.min(0.3, bonus / 2500));
          this.popup(`Drift +${bonus}`, "gold");
        }
        this.driftBank = 0;
      }
    }
    this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (running) this.score += st.v > 0 ? (st.v * dt * (st.v > 50 ? 2 : 1)) : 0;

    // ---- traffic ----
    if (this.traffic.count) {
      let speedMul = 1;
      if (this.config.mode === "endless") {
        const tier = Math.floor(this.distance / 1000);
        if (tier > this.endlessTier) {
          this.endlessTier = tier;
          this.popup(`Level ${tier + 1} — traffic rising, +${tier * 80} bonus`, "gold", 2.5);
          this.score += tier * 80;
          st.nitro = Math.min(1, st.nitro + 0.25);
        }
        this.density = Math.min(2.2, 0.9 + this.distance / 4500);
        speedMul = 1 + Math.min(0.35, this.distance / 20000);
      }
      this.traffic.update(dt, this.track, st.s, st.d, st.v, this.density, speedMul);
      this.collideTraffic();
    }

    // ---- AI ----
    if (this.racers.length) this.updateRacers(dt, running);

    this.updatePickups(dt);
    if (running) this.updateRules(dt, prevS);
    this.missionCheck -= dt;
    if (this.missionCheck <= 0) {
      this.missionCheck = 0.5;
      this.checkMissions();
    }
  }

  private crash(impact: number) {
    this.invuln = 1.1;
    this.crashes++;
    this.combo = 0;
    this.driftBank = 0;
    this.shake = Math.min(1.2, 0.3 + impact * 0.035);
    audio.impact(clamp(impact / 18, 0.25, 1));
    const armour = 1.45 - this.perf.stability / 13;
    if (this.config.mode === "endless" || this.config.mode === "traffic") {
      const damage = clamp(impact * 2.1 * armour, 6, 60);
      this.health = Math.max(0, this.health - damage);
      this.popup(`Impact! −${Math.round(damage)}% hull`, "bad");
      if (this.health <= 0) this.finish(false, "Vehicle Wrecked");
    } else this.popup("Crash!", "bad", 1);
  }

  private collideTraffic() {
    const st = this.player;
    const len = this.isBike ? 2.1 : 4.5;
    const wid = this.isBike ? 0.75 : 1.9;
    for (const c of this.traffic.cars) {
      if (!c.active) continue;
      const rel = this.relS(c.s);
      const lat = c.d - st.d;
      const ox = (len + c.len) / 2 - 0.15 - Math.abs(rel);
      const oy = (wid + c.wid) / 2 - 0.12 - Math.abs(lat);
      if (ox > 0 && oy > 0 && !(st.airborne && st.y > this.track.at(st.s).y + 1.5)) {
        const along = st.v * Math.cos(st.psi);
        const relV = Math.abs(along - c.v * c.dir);
        const side = -Math.sign(lat || 1);
        // head-on contact always deflects sideways so nobody gets dragged along
        if (oy < 0.55 || ox > 1.6 || c.dir < 0) {
          // side swipe
          st.d += side * oy;
          c.d -= side * Math.min(oy, 0.2);
          st.psi = side * Math.max(0.04, Math.abs(st.psi) * 0.35);
          st.v *= 0.985;
          if (c.hit <= 0 && this.invuln <= 0) this.crash(Math.min(14, 3 + Math.abs(st.v * Math.sin(st.psi)) + relV * 0.12));
        } else {
          st.s -= Math.sign(rel) * ox;
          if (rel > 0) {
            const tv = c.v * c.dir;
            if (c.hit <= 0 && this.invuln <= 0) this.crash(relV);
            st.v = tv > 0 ? tv * 0.82 : st.v * 0.25;
            if (c.dir > 0) c.v += Math.min(9, relV * 0.45);
            else c.v *= 0.3;
          } else {
            c.v = Math.max(0, st.v * 0.8);
          }
          c.spin = side * 0.25;
          st.d += side * 0.5;
        }
        c.hit = 1.5;
      }
      // near misses & overtakes: detect passing
      const passed = c.rel > 0 && rel <= 0;
      c.rel = rel;
      if (passed && st.v > 12 && this.phase === "running") {
        const gap = Math.abs(lat) - (wid + c.wid) / 2;
        if (c.dir === 1) this.overtakes++;
        if (c.hit <= 0) {
          if (c.dir === 1) st.nitro = Math.min(1, st.nitro + 0.045);
          if (gap < 1.35 && gap > -0.2 && st.v > 20) {
            this.nearMisses++;
            this.combo++;
            this.comboT = 4;
            const pts = 100 * Math.min(8, this.combo) * (c.dir < 0 ? 2 : 1);
            this.score += pts;
            st.nitro = Math.min(1, st.nitro + 0.1);
            this.popup(`${c.dir < 0 ? "Oncoming " : ""}Near miss ×${this.combo}  +${pts}`, "good");
            audio.whoosh();
          }
        }
      }
    }
  }

  private updateRacers(dt: number, running: boolean) {
    const st = this.player;
    const pw = this.isBike ? 0.8 : 1.95;
    const playerOb: Obstacle = { s: st.s, d: st.d, v: st.v, len: this.isBike ? 2.1 : 4.5, wid: pw };
    const diff = useStore.getState().settings.difficulty;
    for (const r of this.racers) {
      const gap = st.s - r.s;
      // gentle pack-keeping so the race stays contested
      const catchup = gap > 60 ? 1 + Math.min(diff === "easy" ? 0.02 : 0.08, (gap - 60) / 2500) : gap < -90 ? 1 - Math.min(diff === "hard" ? 0.03 : 0.1, (-gap - 90) / 2000) : 1;
      updateRacer(r, dt, this.track, this.racers.filter((o) => o !== r), playerOb, catchup);
      if (!r.finish && r.s >= this.finishS && running) r.finish = this.time;
      // contact with player
      const rel = this.relS(r.s);
      const lat = r.d - st.d;
      const ox = (playerOb.len + r.len) / 2 - 0.2 - Math.abs(rel);
      const oy = (pw + r.wid) / 2 - 0.1 - Math.abs(lat);
      if (ox > 0 && oy > 0) {
        const side = Math.sign(lat || 1);
        if (oy < ox) {
          r.d += side * oy * 0.6;
          st.d -= side * oy * 0.4;
          r.vLat = side * 1.5;
          st.v *= 0.998;
        } else if (rel > 0) {
          r.s += ox * 0.6;
          st.s -= ox * 0.4;
          const dv = st.v - r.v;
          if (dv > 0) {
            st.v -= dv * 0.6;
            r.v += dv * 0.5;
            if (dv > 9 && this.invuln <= 0) this.crash(dv * 0.6);
          }
        } else {
          r.s -= ox;
          r.v = Math.min(r.v, st.v * 0.97);
        }
        this.shake = Math.max(this.shake, 0.15);
      }
    }
    // AI vs AI separation
    for (let i = 0; i < this.racers.length; i++)
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const oy = (a.wid + b.wid) / 2 - Math.abs(a.d - b.d);
        if (Math.abs(a.s - b.s) < (a.len + b.len) / 2 && oy > 0) {
          const side = Math.sign(a.d - b.d || 1);
          a.d += side * oy * 0.5;
          b.d -= side * oy * 0.5;
        }
      }
    const ahead = this.racers.filter((r) => (r.finish ? true : r.s > st.s)).length;
    if (running) this.position = ahead + 1;
  }

  private updatePickups(dt: number) {
    const st = this.player;
    const open = !this.track.closed;
    if (open && this.config.mode !== "timetrial") {
      while (this.nextPickupS < st.s + 450) {
        this.addCoinRow(this.nextPickupS, LANES[Math.floor(Math.random() * 4)], Math.random() < 0.18);
        this.nextPickupS += 90 + Math.random() * 90;
      }
      if (this.pickups.length && this.pickups[0].s < st.s - 60) this.pickups = this.pickups.filter((p) => p.s > st.s - 40);
    } else if (open) {
      if (!this.pickups.length) for (let s = 260; s < this.finishS; s += 420) this.pickups.push({ s, d: LANES[(s / 20) % 4 | 0], kind: "nitro", taken: 0 });
    }
    for (const p of this.pickups) {
      if (p.taken > 0) {
        if (this.track.closed) p.taken = Math.max(0, p.taken - dt);
        continue;
      }
      if (Math.abs(this.relS(p.s)) < 2.6 && Math.abs(p.d - st.d) < (this.isBike ? 1.2 : 1.7)) {
        p.taken = 12;
        if (p.kind === "coin") {
          this.coins += 3;
          this.score += 50;
          audio.coin();
        } else {
          st.nitro = Math.min(1, st.nitro + 0.45);
          this.popup("Nitro refill", "info", 1);
          audio.coin(true);
        }
      }
    }
  }

  private updateRules(dt: number, prevS: number) {
    const st = this.player;
    const mode = this.config.mode;
    if (mode === "circuit") {
      const L = this.track.length;
      const lapNow = Math.floor(st.s / L) + 1;
      if (lapNow > this.lap && prevS < st.s) {
        const t = this.time - this.lapStart;
        this.lapTimes.push(t);
        this.lapStart = this.time;
        this.lap = lapNow;
        if (lapNow <= this.laps) {
          this.popup(lapNow === this.laps ? `Final lap!  ${fmtTime(t)}` : `Lap ${lapNow}  —  ${fmtTime(t)}`, "info", 2.5);
          audio.beep(660, 0.25);
        }
      }
      if (st.s >= this.finishS) this.finish(true, "Race Finished");
    } else if (mode === "timetrial") {
      for (let i = 0; i < this.checkpoints.length; i++) {
        const c = this.checkpoints[i];
        if (!c.passed && st.s >= c.s) {
          c.passed = true;
          const split = (this.par[0] * (i + 1)) / this.checkpoints.length;
          const delta = this.time - split;
          this.checkpointText = `${delta <= 0 ? "−" : "+"}${Math.abs(delta).toFixed(2)}s vs gold`;
          if (i < this.checkpoints.length - 1) {
            this.popup(`Checkpoint ${i + 1}/5   ${this.checkpointText}`, delta <= 0 ? "good" : "info", 2.2);
            audio.beep(760, 0.2);
            st.nitro = Math.min(1, st.nitro + 0.2);
          }
        }
      }
      if (st.s >= this.finishS) this.finish(this.time <= this.par[2], this.time <= this.par[2] ? "Target Beaten" : "Over Target");
      else if (this.time > this.par[2] * 1.5) this.finish(false, "Out of Time");
    } else if (mode === "traffic") {
      if (st.s >= this.finishS) this.finish(true, "Challenge Complete");
    } else if (mode === "endless") {
      // a stalled wreck with little hull left cannot sit forever
      this.stuck = st.v < 1 && this.distance > 100 ? this.stuck + dt : 0;
      if (this.stuck > 12) this.finish(false, "Run Ended");
    }
  }

  runStats(): Partial<Stats> {
    return {
      totalDistance: this.distance, bestSpeed: this.topSpeed, driftDistance: this.driftDistance, driftScore: this.driftScore,
      nearMisses: this.nearMisses, overtakes: this.overtakes, coinsPicked: Math.floor(this.coins / 3), playTime: this.time,
      bestEndless: this.config.mode === "endless" ? this.distance : 0,
    };
  }

  private checkMissions() {
    const { stats, claimed } = useStore.getState();
    const merged = mergeStats(stats, this.runStats());
    for (const m of MISSIONS)
      if (!claimed.includes(m.id) && !this.claimedLive.has(m.id) && merged[m.stat] >= m.target) {
        this.claimedLive.add(m.id);
        this.popup(`Mission complete: ${m.title}`, "gold", 3);
        audio.coin(true);
      }
  }

  /** Live progress of the most relevant unfinished missions for the HUD. */
  missionProgress() {
    const { stats, claimed } = useStore.getState();
    const merged = mergeStats(stats, this.runStats());
    return MISSIONS.filter((m) => !claimed.includes(m.id) && merged[m.stat] < m.target)
      .sort((a, b) => merged[b.stat] / b.target - merged[a.stat] / a.target)
      .slice(0, 2)
      .map((m) => ({ title: m.desc, text: formatGoal(m, merged[m.stat]), pct: (merged[m.stat] / m.target) * 100 }));
  }

  finish(success: boolean, title: string) {
    if (this.phase === "finished" || this.phase === "finishing" || this.committed) return;
    this.phase = "finishing";
    this.finishTimer = 2.4;
    this.shake = 0.3;
    if (this.driftBank > 60) this.driftScore += Math.round(this.driftBank);
    audio.fanfare(success);
    this.popup(success ? "FINISH!" : title.toUpperCase(), success ? "gold" : "bad", 2.4);
    this.result = this.commit(true, success, title);
  }

  /** Bank rewards & stats exactly once (also used when quitting mid-run). */
  commit(completed: boolean, success = false, title = "Run Ended"): Result | null {
    if (this.committed) return this.result;
    this.committed = true;
    const store = useStore.getState();
    const mode = this.config.mode;
    const diffMul = store.settings.difficulty === "hard" ? 1.35 : store.settings.difficulty === "easy" ? 0.8 : 1;
    const breakdown: [string, number][] = [];
    const add = (label: string, v: number) => {
      if (v >= 1) breakdown.push([label, Math.round(v)]);
    };
    add("Road coins", this.coins);
    add("Distance", (this.distance / 1000) * 70);
    add("Near misses", this.nearMisses * 15);
    add("Overtakes", this.overtakes * 5);
    add("Drifting", this.driftScore / 30);
    const stats: Partial<Stats> = this.runStats();
    let xp = this.distance / 12 + this.nearMisses * 8 + this.overtakes * 3 + this.driftScore / 80;
    const out: Result = {
      title, subtitle: this.title, success, time: this.time, distance: this.distance, topSpeed: this.topSpeed, coins: 0, xp: 0, breakdown, completed: [],
    };
    const commit: Parameters<typeof store.commitRun>[0] = { stats, coins: 0, xp: 0 };
    const env = this.track.at(this.player.s).env;

    if (completed && mode === "circuit") {
      const def = CIRCUITS.find((c) => c.id === this.trackKey)!;
      const place = this.position;
      out.position = place;
      out.entrants = this.racers.length + 1;
      out.title = place === 1 ? "Victory!" : `Finished ${ordinal(place)}`;
      add(`${ordinal(place)} place`, def.reward * [1, 0.65, 0.45, 0.3, 0.2, 0.12][place - 1] * diffMul);
      xp += 250 + Math.max(0, 6 - place) * 70;
      stats.totalRaces = 1;
      if (place === 1) {
        stats.wins = 1;
        if (this.isBike) stats.bikeWins = 1;
      }
      if (this.crashes === 0) {
        stats.cleanRaces = 1;
        add("Clean race", 300);
      }
      if (def.env === "mountain") stats.mountainFinishes = 1;
      if (this.lapTimes.length) out.bestLap = Math.min(...this.lapTimes);
      const key = `${def.id}:${this.spec.cat}`;
      out.previousBest = store.records.bestRace[key];
      out.newBest = !out.previousBest || this.time < out.previousBest;
      commit.race = [key, this.time];
      if (out.bestLap) commit.lap = [key, out.bestLap];
      out.standings = [
        ...this.racers.map((r) => ({ name: r.name, you: false, time: r.finish || this.time + Math.max(0.2, (this.finishS - r.s) / Math.max(20, r.s / Math.max(1, this.time))) })),
        { name: "You", you: true, time: this.time },
      ].sort((a, b) => a.time - b.time);
    } else if (completed && mode === "timetrial") {
      const def = TRIALS.find((c) => c.id === this.trackKey)!;
      const reached = this.player.s >= this.finishS;
      const medal = !reached ? 0 : this.time <= this.par[0] ? 3 : this.time <= this.par[1] ? 2 : this.time <= this.par[2] ? 1 : 0;
      out.medal = medal;
      out.targets = [["Gold", this.par[0]], ["Silver", this.par[1]], ["Bronze", this.par[2]]];
      stats.totalRaces = 1;
      if (medal) {
        stats.trialTargets = 1;
        add(["", "Bronze", "Silver", "Gold"][medal] + " medal", def.reward * [0, 0.45, 0.7, 1][medal]);
        xp += 150 + medal * 90;
        if (def.env === "mountain") stats.mountainFinishes = 1;
      }
      if (this.crashes === 0 && reached) stats.cleanRaces = 1;
      if (reached) {
        const key = `${def.id}:${this.spec.cat}`;
        out.previousBest = store.records.bestTrial[key];
        out.newBest = !out.previousBest || this.time < out.previousBest;
        if (out.newBest && out.previousBest) add("New personal best", 250);
        commit.trial = [key, this.time, medal];
      }
    } else if (completed && mode === "traffic") {
      const def = TRAFFIC_LEVELS.find((c) => c.id === this.trackKey)!;
      stats.totalRaces = 1;
      if (success) {
        stats.trafficClears = 1;
        add("Objective", def.reward * diffMul);
        add("Hull bonus", this.health * 4);
        xp += 300;
        if (this.crashes === 0) stats.cleanRaces = 1;
        const key = `${def.id}:${this.spec.cat}`;
        out.previousBest = store.records.bestRace[key];
        out.newBest = !out.previousBest || this.time < out.previousBest;
        commit.race = [key, this.time];
      }
    } else if (mode === "endless") {
      add("Survival score", this.score / 90);
      stats.totalRaces = completed ? 1 : 0;
      out.previousBest = store.stats.bestEndless || undefined;
      out.newBest = this.distance > (out.previousBest ?? 0);
    }
    if (env === "mountain" && mode === "free" && this.distance > 2000) stats.mountainFinishes = 1;
    out.coins = breakdown.reduce((a, b) => a + b[1], 0);
    out.xp = Math.round(xp);
    commit.coins = out.coins;
    commit.xp = out.xp;
    out.completed = store.commitRun(commit);
    return out;
  }
}

export const fmtTime = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
};
export const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10]}`;
