import { clamp, damp, lerp } from "./physics";
import type { RoadPoint, Track } from "./track";

export type TrafficKind = "sedan" | "suv" | "truck" | "bus" | "van" | "sports" | "moto";

export const TRAFFIC_SIZE: Record<TrafficKind, { len: number; wid: number; speed: number }> = {
  sedan: { len: 4.5, wid: 1.9, speed: 25 },
  suv: { len: 4.7, wid: 2.05, speed: 24 },
  truck: { len: 9.5, wid: 2.5, speed: 19 },
  bus: { len: 10.5, wid: 2.55, speed: 18 },
  van: { len: 5.2, wid: 2.1, speed: 22 },
  sports: { len: 4.4, wid: 1.95, speed: 33 },
  moto: { len: 2.1, wid: 0.8, speed: 31 },
};

export interface TrafficCar {
  id: number;
  kind: TrafficKind;
  color: number;
  s: number;
  d: number;
  lane: number;
  target: number;
  dir: 1 | -1;
  v: number;
  base: number;
  len: number;
  wid: number;
  rel: number;
  signal: number; // >0 while indicating
  timer: number;
  hit: number; // collision cooldown
  spin: number;
  braking: boolean;
  active: boolean;
}

export const LANES = [-5.4, -1.8, 1.8, 5.4];
const KINDS: TrafficKind[] = ["sedan", "sedan", "sedan", "suv", "suv", "van", "truck", "bus", "sports", "moto"];
export const TRAFFIC_COLORS = [0xd9dde2, 0x2b2f36, 0x8f99a5, 0xb3242b, 0x1e4f9c, 0xf0f0ee, 0x2f6b4f, 0xd8a31a];

export class Traffic {
  cars: TrafficCar[] = [];
  private nextId = 1;
  constructor(public count: number) {
    for (let i = 0; i < count; i++) this.cars.push(this.blank());
  }

  private blank(): TrafficCar {
    return { id: this.nextId++, kind: "sedan", color: 0, s: 0, d: 0, lane: 2, target: 2, dir: 1, v: 20, base: 20, len: 4.5, wid: 1.9, rel: 0, signal: 0, timer: 3, hit: 0, spin: 0, braking: false, active: false };
  }

  private relative(track: Track, s: number, ps: number) {
    let r = s - ps;
    if (track.closed) r = ((((r + track.length / 2) % track.length) + track.length) % track.length) - track.length / 2;
    return r;
  }

  private spawn(c: TrafficCar, track: Track, ps: number, initial: boolean, speedMul: number) {
    const s = ps + (initial ? 70 + Math.random() * 520 : 300 + Math.random() * 280);
    const env = track.at(s).env;
    const twoWay = track.theme(s).twoWay;
    const lane = Math.floor(Math.random() * 4);
    const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
    const size = TRAFFIC_SIZE[kind];
    for (const o of this.cars) if (o.active && o !== c && o.lane === lane && Math.abs(o.s - s) < 28) return;
    // never wall off all lanes: keep at least one lane open around this point
    const lanesBusy = new Set(this.cars.filter((o) => o.active && o !== c && Math.abs(o.s - s) < 16).map((o) => o.lane));
    if (lanesBusy.size >= 2) return;
    c.id = this.nextId++;
    c.kind = kind;
    c.color = Math.floor(Math.random() * TRAFFIC_COLORS.length);
    c.lane = c.target = lane;
    c.d = LANES[lane];
    c.s = s;
    c.dir = twoWay && lane < 2 ? -1 : 1;
    c.base = size.speed * (0.85 + Math.random() * 0.3) * speedMul * (env === "city" ? 0.8 : 1) * (c.dir < 0 ? 0.75 : 1);
    c.v = c.base;
    c.len = size.len;
    c.wid = size.wid;
    c.rel = this.relative(track, s, ps);
    c.signal = 0;
    c.timer = 2 + Math.random() * 8;
    c.hit = 0;
    c.spin = 0;
    c.active = true;
  }

  update(dt: number, track: Track, ps: number, pd: number, pv: number, density: number, speedMul: number, initial = false) {
    const wanted = Math.min(this.cars.length, Math.round(14 * density));
    let active = 0;
    for (const c of this.cars) if (c.active) active++;
    const road = {} as RoadPoint;
    for (const c of this.cars) {
      if (!c.active) {
        if (active < wanted) {
          this.spawn(c, track, ps, initial, speedMul);
          if (c.active) active++;
        }
        continue;
      }
      const rel = this.relative(track, c.s, ps);
      if (rel < -90 || rel > 700) {
        c.active = false;
        continue;
      }
      // follow the leader in the same lane
      let gap = 999;
      let leaderV = c.base;
      for (const o of this.cars) {
        if (o === c || !o.active || o.dir !== c.dir || (o.lane !== c.lane && o.lane !== c.target)) continue;
        const g = (o.s - c.s) * c.dir - (o.len + c.len) / 2;
        if (g > -1 && g < gap) {
          gap = g;
          leaderV = o.v;
        }
      }
      // react to the player too
      if (Math.abs(pd - c.d) < 2.4) {
        const g = -rel * c.dir - c.len;
        if (c.dir === 1 && g > 0 && g < gap) {
          gap = g;
          leaderV = Math.max(0, pv);
        }
      }
      // oncoming drivers stop for a stranded player
      if (c.dir === -1 && Math.abs(pv) < 6 && Math.abs(pd - c.d) < 2.4) {
        const g = rel - c.len;
        if (g > 0 && g < gap) {
          gap = g;
          leaderV = 0;
        }
      }
      const safe = 6 + c.v * 0.9;
      let vt = c.base;
      if (gap < safe) vt = Math.min(vt, leaderV * clamp(gap / safe + 0.25, 0, 1));
      c.braking = vt < c.v - 1;
      c.v += clamp(vt - c.v, -14 * dt, 3.5 * dt);

      // careful lane changes (same direction only, with indicator)
      c.timer -= dt;
      if (c.signal > 0) {
        c.signal += dt;
        if (c.signal > 1.1) c.lane = c.target;
        if (c.signal > 1.1 && Math.abs(c.d - LANES[c.target]) < 0.05) c.signal = 0;
      } else if (c.timer <= 0) {
        c.timer = 4 + Math.random() * 9;
        const twoWay = track.theme(c.s).twoWay;
        const options = [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l < 4 && (!twoWay || l < 2 === c.lane < 2));
        const next = options[Math.floor(Math.random() * options.length)];
        if (next !== undefined && (Math.random() < 0.45 || gap < safe)) {
          const clear = !this.cars.some((o) => o !== c && o.active && (o.lane === next || o.target === next) && Math.abs(o.s - c.s) < 24);
          const playerClear = !(rel > -40 && rel < 25 && Math.abs(pd - LANES[next]) < 2.6);
          if (clear && playerClear) {
            c.target = next;
            c.signal = 0.01;
          }
        }
      }
      if (c.signal === 0 || c.signal > 1.1) c.d += clamp(LANES[c.target] - c.d, -1.9 * dt, 1.9 * dt);
      track.at(c.s, road);
      c.s += (c.v * c.dir * dt) / clamp(1 - c.d * road.curv, 0.6, 1.4);
      c.hit = Math.max(0, c.hit - dt);
      c.spin *= 1 - damp(1.5, dt);
    }
  }
}

// ------------------------------------------------------------------ AI racers
export interface Racer {
  name: string;
  vehicleId: string;
  color: string;
  s: number;
  d: number;
  v: number;
  psi: number;
  vLat: number;
  skill: number;
  aggression: number;
  bias: number;
  mistake: number;
  nextMistake: number;
  top: number;
  accel: number;
  brake: number;
  grip: number;
  len: number;
  wid: number;
  finish: number; // time, 0 while racing
  braking: boolean;
  lean: number;
  spin: number;
  steer: number;
}

export interface Obstacle {
  s: number;
  d: number;
  v: number;
  len: number;
  wid: number;
}

export function updateRacer(r: Racer, dt: number, track: Track, others: Obstacle[], player: Obstacle, catchup: number) {
  const hw = track.halfWidth;
  const road = track.at(r.s);
  const curvNow = road.curv;
  let vt = r.top;
  // braking points: look ahead at curvature
  for (const a of [6, 18, 32, 48, 68, 92, 120, 160]) {
    const k = Math.abs(track.at(r.s + a).curv);
    const vc = Math.sqrt(r.grip / Math.max(k, 0.0008));
    vt = Math.min(vt, Math.sqrt(vc * vc + 2 * r.brake * 0.6 * Math.max(0, a - 8)));
  }
  // racing line: turn-in toward the inside of the upcoming bend
  const ahead = track.at(r.s + 28).curv;
  let dt_ = clamp(ahead * 190, -1, 1) * (hw - 2) + r.bias;

  // awareness & overtaking
  for (const o of [...others, player]) {
    let rel = o.s - r.s;
    if (track.closed) rel = ((((rel + track.length / 2) % track.length) + track.length) % track.length) - track.length / 2;
    const reach = 10 + Math.max(0, r.v - o.v) * (1.4 - r.aggression * 0.5);
    if (rel > -r.len && rel < reach + o.len) {
      const lat = o.d - r.d;
      const clearW = (o.wid + r.wid) / 2 + 0.7;
      if (Math.abs(o.d - dt_) < clearW || Math.abs(lat) < clearW) {
        const left = o.d - clearW - 0.2;
        const right = o.d + clearW + 0.2;
        const canL = left > -hw + 1;
        const canR = right < hw - 1;
        if (canL && (!canR || r.d < o.d)) dt_ = left;
        else if (canR) dt_ = right;
        if (rel > 0 && rel < r.len + 4 && Math.abs(lat) < clearW - 0.5) vt = Math.min(vt, o.v * 0.96);
      }
    }
  }

  // occasional mistakes, with recovery
  r.nextMistake -= dt;
  if (r.nextMistake <= 0) {
    r.mistake = 0.8 + Math.random() * 1.2;
    r.nextMistake = 12 + Math.random() * 30 * r.skill;
  }
  if (r.mistake > 0) {
    r.mistake -= dt;
    dt_ += Math.sin(r.mistake * 5) * (1.3 - r.skill) * 6;
    vt *= 0.86;
  }
  // rivals use their own boost down long straights
  const boosting = vt >= r.top - 0.1 && r.nextMistake % 8 < 3;
  if (boosting) vt *= 1.07;
  vt *= catchup;
  dt_ = clamp(dt_, -hw + 1, hw - 1);

  const a = vt > r.v ? r.accel * (boosting ? 1.25 : 1) * (1 - Math.pow(r.v / (r.top * (boosting ? 1.2 : 1.1)), 2)) : -r.brake * clamp((r.v - vt) / 5, 0.2, 1);
  r.braking = a < -4;
  r.v = Math.max(0, r.v + a * dt);
  const maxLat = lerp(2, 8, clamp(r.v / 30, 0, 1)) * (0.8 + r.skill * 0.25);
  const want = clamp((dt_ - r.d) * 1.6, -maxLat, maxLat);
  r.vLat += (want - r.vLat) * damp(4.5, dt);
  r.d += r.vLat * dt;
  const wall = hw + 1.2;
  if (Math.abs(r.d) > wall) {
    r.d = Math.sign(r.d) * wall;
    r.vLat *= -0.3;
    r.v *= 0.97;
  }
  r.psi = Math.atan2(r.vLat, Math.max(8, r.v));
  r.steer = clamp(r.psi * 3 + curvNow * 25, -1, 1);
  r.lean += (clamp(Math.atan((r.v * r.v * curvNow + want - r.vLat) / 11), -0.85, 0.85) - r.lean) * damp(6, dt);
  r.s += (r.v * Math.cos(r.psi) * dt) / clamp(1 - r.d * curvNow, 0.6, 1.4);
  r.spin += r.v * dt;
}
