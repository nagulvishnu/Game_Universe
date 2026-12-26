import type { Perf } from "./vehicles";
import type { RoadPoint, Track } from "./track";

export interface Controls {
  steer: number; // -1 left .. 1 right
  throttle: number;
  brake: number;
  handbrake: boolean;
  nitro: boolean;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** frame-rate independent smoothing factor */
export const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

export interface VehicleState {
  s: number; // distance along road
  d: number; // lateral offset (+ right)
  psi: number; // heading relative to road (+ right)
  v: number; // m/s
  yawRate: number;
  steer: number;
  drift: number; // drift / slip angle
  drifting: boolean;
  nitro: number; // 0..1
  nitroOn: boolean;
  y: number;
  vy: number;
  airborne: boolean;
  // visual suspension state
  roll: number;
  rollV: number;
  pitch: number;
  pitchV: number;
  heave: number;
  heaveV: number;
  lean: number;
  wheelie: number;
  spin: number;
  gear: number;
  rpm: number;
  offroad: boolean;
  braking: boolean;
  accel: number;
  latAccel: number;
}

export function createState(s: number, d: number): VehicleState {
  return {
    s, d, psi: 0, v: 0, yawRate: 0, steer: 0, drift: 0, drifting: false, nitro: 0.6, nitroOn: false, y: 0, vy: 0, airborne: false,
    roll: 0, rollV: 0, pitch: 0, pitchV: 0, heave: 0, heaveV: 0, lean: 0, wheelie: 0, spin: 0, gear: 0, rpm: 0.15, offroad: false,
    braking: false, accel: 0, latAccel: 0,
  };
}

export interface StepOptions {
  isBike: boolean;
  assist: number;
  free: boolean; // free drive allows turning around
  width: number;
}

export interface StepResult {
  wall: number; // impact speed into barrier
  landed: number;
  shifted: boolean;
}

const road = {} as RoadPoint;
const probe = {} as RoadPoint;
const probe2 = {} as RoadPoint;
const GEARS = [0, 0.15, 0.29, 0.44, 0.61, 0.79, 1.02];

export function stepVehicle(st: VehicleState, c: Controls, p: Perf, track: Track, opt: StepOptions, dt: number): StepResult {
  const res: StepResult = { wall: 0, landed: 0, shifted: false };
  track.at(st.s, road);
  const speed = Math.abs(st.v);

  // ---- steering input filtering ----
  const target = clamp(c.steer, -1, 1);
  const returning = target === 0 || Math.sign(target) !== Math.sign(st.steer);
  const rate = (returning ? 10 : lerp(7.5, 4.2, clamp(speed / 70, 0, 1))) * p.response;
  st.steer += (target - st.steer) * damp(rate, dt);

  // ---- surface ----
  const shoulderEdge = track.halfWidth - 0.3;
  st.offroad = Math.abs(st.d) > shoulderEdge && !road.bridge && !road.tunnel;
  const surfaceGrip = st.offroad ? lerp(0.6, 0.93, p.offroad) : 1;
  const grip = p.grip * surfaceGrip;

  // ---- drift ----
  const wantDrift = c.handbrake && Math.abs(st.steer) > 0.25 && st.v > 14 && !st.airborne;
  const holdDrift = st.drifting && st.v > 11 && Math.abs(st.drift) > 0.1 && c.throttle > 0 && st.steer * st.drift > 0.05;
  st.drifting = wantDrift || holdDrift;
  const maxSlip = (opt.isBike ? 0.24 : 0.6) * (1.3 - p.stability / 22);
  const slipTarget = st.drifting ? st.steer * maxSlip : 0;
  st.drift += (slipTarget - st.drift) * damp(st.drifting ? 3.2 : 4.5, dt);

  // ---- longitudinal ----
  const nitroWanted = c.nitro && st.nitro > 0.01 && st.v > 3;
  st.nitroOn = nitroWanted;
  if (st.nitroOn) st.nitro = Math.max(0, st.nitro - dt / p.nitro);
  else st.nitro = Math.min(1, st.nitro + dt * (st.drifting ? 0.09 : 0.012));
  let top = p.top * (st.nitroOn ? 1.17 : 1);
  if (st.offroad) top *= lerp(0.42, 0.85, p.offroad);
  let a = 0;
  st.braking = false;
  const throttle = st.nitroOn ? 1 : c.throttle;
  if (throttle > 0) {
    if (st.v >= -0.5) {
      const r = clamp(st.v / top, 0, 1);
      a += throttle * p.accel * (1 - r * r) * (st.v < 8 ? 0.85 : 1);
      if (st.nitroOn && st.v < top) a += p.accel * 0.55 + 3;
    } else {
      a += p.braking;
      st.braking = true;
    }
  }
  if (c.brake > 0) {
    if (st.v > 0.4) {
      a -= p.braking * c.brake;
      st.braking = true;
    } else if (throttle === 0) {
      const max = opt.isBike ? -3.5 : -13;
      if (st.v > max) a -= 6 * c.brake;
    }
  }
  if (c.handbrake) {
    a -= st.drifting ? 3.2 : st.v > 0 ? p.braking * 0.55 : 0;
    st.braking = true;
  }
  if (throttle === 0 && c.brake === 0) a -= Math.sign(st.v) * (1.3 + speed * speed * 0.0007);
  if (st.v > top) a -= (st.v - top) * 0.9 + 1;
  if (st.offroad) a -= st.v * 0.09 * (1.1 - p.offroad);
  if (st.drifting) a -= Math.abs(st.drift) * 2.5;
  a -= 9.8 * road.slope * 0.35 * Math.cos(st.psi);
  if (st.airborne) a = -0.5;
  const prevV = st.v;
  st.v += a * dt;
  if (throttle === 0 && c.brake === 0 && Math.abs(st.v) < 0.4) st.v = 0;
  if (prevV > 0 && st.v < 0 && c.brake > 0 && prevV > 0.4) st.v = 0;
  st.accel += ((st.v - prevV) / dt - st.accel) * damp(10, dt);

  // ---- yaw ----
  // Free Drive allows a much tighter lock at walking pace for easy U-turns
  const minRadius = opt.free && speed < 9 ? 4.8 : opt.isBike ? 7 : 8;
  let maxYaw = Math.min(speed / minRadius, grip / Math.max(speed, 1));
  if (speed > 12) maxYaw *= lerp(1, 0.86, clamp((speed - 12) / 60, 0, 1));
  const dir = st.v < -0.1 ? -1 : 1;
  const yawTarget = st.steer * maxYaw * (st.drifting ? 1.3 : 1) * dir;
  st.yawRate += (yawTarget - st.yawRate) * damp((opt.isBike ? 8.5 : 6.5) * p.response, dt);
  if (st.airborne) st.yawRate *= 1 - damp(3, dt);

  const cosP = Math.cos(st.psi);
  const sinP = Math.sin(st.psi);
  const lateralSlide = -st.drift * speed * 0.09;
  const sdot = (st.v * cosP - lateralSlide * sinP) / clamp(1 - st.d * road.curv, 0.5, 1.5);

  // road-following assist: feed curvature forward and gently self-align
  const assist = opt.assist * (Math.abs(cosP) > 0.5 ? 1 : 0);
  let total = st.yawRate + assist * road.curv * sdot;
  if (speed > 6) {
    const limit = (grip * (st.drifting ? 1.5 : 1.15)) / speed; // understeer beyond grip
    total = clamp(total, -limit, limit);
  }
  let align = 0;
  if (speed > 2 && Math.abs(cosP) > 0.3 && !st.drifting) {
    const off = cosP > 0 ? st.psi : st.psi - Math.sign(st.psi) * Math.PI;
    align = -off * (0.35 + opt.assist * 2.6) * (1 - Math.min(1, Math.abs(c.steer))) * dir;
  }
  st.psi += (total + align - road.curv * sdot) * dt;
  if (!opt.free) {
    const maxPsi = lerp(1.15, 0.3, clamp(speed / 55, 0, 1));
    if (Math.abs(st.psi) > maxPsi) st.psi += (Math.sign(st.psi) * maxPsi - st.psi) * damp(9, dt);
  } else if (Math.abs(st.psi) > Math.PI) st.psi -= Math.sign(st.psi) * Math.PI * 2;

  st.s += sdot * dt;
  st.d += (st.v * sinP + lateralSlide * cosP) * dt;
  if (!track.closed && st.s < 4) {
    st.s = 4;
    if (st.v > 0 && cosP < 0) st.v = 0;
    if (st.v < 0) st.v = 0;
  }

  // ---- barriers ----
  const narrow = road.bridge || road.tunnel;
  const limit = track.halfWidth + (narrow ? 0.3 : track.shoulder) - opt.width / 2;
  if (Math.abs(st.d) > limit) {
    const side = Math.sign(st.d);
    st.d = side * limit;
    const into = st.v * Math.sin(st.psi) * side;
    if (opt.free && Math.abs(into) < 7) {
      // gentle contact in Free Drive: slide along the barrier without losing your heading
      st.v *= 1 - 0.4 * dt;
    } else if (into > 0.3) {
      res.wall = into;
      st.v *= 1 - clamp(into / 45, 0.01, 0.5);
      const bounce = clamp(into * 0.012, 0.015, 0.14);
      st.psi = Math.cos(st.psi) >= 0 ? -side * bounce : Math.PI - side * bounce;
      st.yawRate *= 0.3;
      st.rollV += side * into * 0.05;
      st.drift *= 0.5;
    }
  }

  // ---- elevation & jumps ----
  track.at(st.s, road);
  const ry = road.y - st.d * road.bank;
  if (!st.airborne) {
    // vertical acceleration the road demands; beyond gravity the tyres leave the ground
    const bend = (track.at(st.s + 4, probe).slope - track.at(st.s - 4, probe2).slope) / 8;
    const demand = bend * st.v * st.v * Math.cos(st.psi);
    const roadVy = road.slope * st.v * Math.cos(st.psi);
    st.y = ry;
    st.vy = clamp(roadVy, -14, 14);
    if (demand < -10.5 && speed > 35) st.airborne = true;
  } else {
    st.vy -= 9.8 * dt;
    st.y += st.vy * dt;
    if (st.y <= ry) {
      res.landed = Math.max(0, -st.vy + road.slope * st.v);
      st.heaveV -= clamp(res.landed * 0.25, 0, 1.8);
      st.y = ry;
      st.vy = road.slope * st.v;
      st.airborne = false;
    }
  }

  // ---- body dynamics ----
  st.latAccel += (st.v * total - st.latAccel) * damp(9, dt);
  const soft = clamp(1.45 - p.stability / 12, 0.45, 1.2);
  const spring = (x: number, v: number, t: number, k: number, c2: number): [number, number] => {
    v += ((t - x) * k - v * c2) * dt;
    return [x + v * dt, v];
  };
  [st.roll, st.rollV] = spring(st.roll, st.rollV, clamp(-st.latAccel * 0.0042 * soft, -0.085, 0.085), 90, 12);
  [st.pitch, st.pitchV] = spring(st.pitch, st.pitchV, clamp(-st.accel * 0.0032 * soft, -0.055, 0.075), 80, 11);
  const rough = st.offroad ? (Math.random() - 0.5) * speed * 0.05 : (Math.random() - 0.5) * speed * 0.0015;
  st.heaveV += rough;
  [st.heave, st.heaveV] = spring(st.heave, st.heaveV, 0, 130, 13);
  st.heave = clamp(st.heave, -0.16, 0.16);

  const leanFade = clamp((speed - 2) / 14, 0, 1);
  const leanTarget = opt.isBike ? clamp(Math.atan(st.latAccel / 11) * leanFade + st.drift * 0.5, -0.9, 0.9) : 0;
  st.lean += (leanTarget - st.lean) * damp(7.5, dt);
  const canWheelie = opt.isBike && c.throttle > 0 && p.accel > 10.5 && st.v > 2 && Math.abs(st.steer) < 0.2 && (st.nitroOn ? st.v < p.top * 0.6 : st.v < p.top * 0.22);
  const wheelieT = canWheelie ? clamp((p.accel - 9) / 10, 0.1, 0.8) * 0.55 : 0;
  st.wheelie += (wheelieT - st.wheelie) * damp(wheelieT > st.wheelie ? 3.5 : 6, dt);

  st.spin += st.v * dt;

  // ---- gearbox ----
  const ratio = clamp(speed / p.top, 0, 1.0);
  let gear = st.gear;
  if (st.v < -0.5) gear = -1;
  else if (speed < 0.5) gear = 0;
  else {
    if (gear < 1) gear = 1;
    while (gear < 6 && ratio > GEARS[gear]) gear++;
    while (gear > 1 && ratio < GEARS[gear - 1] - 0.025) gear--;
  }
  if (gear > st.gear && st.gear >= 1) res.shifted = true;
  st.gear = gear;
  const lo = gear >= 1 ? GEARS[gear - 1] : 0;
  const hi = gear >= 1 ? GEARS[gear] : 0.2;
  let rpm = gear === 0 ? 0.12 + c.throttle * 0.5 : 0.3 + 0.7 * clamp((ratio - lo) / (hi - lo), 0, 1);
  if (gear === 1) rpm = 0.15 + 0.85 * clamp(ratio / hi, 0, 1);
  st.rpm += (rpm - st.rpm) * damp(12, dt);
  return res;
}
