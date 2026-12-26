import type * as THREE from "three";
import { groundHeight, type Box, type Colliders } from "./world";

export interface MoveResult {
  grounded: boolean;
  wall: { box: Box | null; nx: number; nz: number } | null;
}

const scratch: Box[] = [];

/** Kinematic capsule-like body against static boxes and the terrain height function. */
export function moveBody(col: Colliders, pos: THREE.Vector3, vel: THREE.Vector3, dt: number, r: number, h: number, wasGrounded: boolean): MoveResult {
  const res: MoveResult = { grounded: false, wall: null };
  const steps = Math.max(1, Math.ceil((Math.max(Math.abs(vel.x), Math.abs(vel.z), Math.abs(vel.y)) * dt) / 0.3));
  const sdt = dt / steps;
  const STEP = 0.45;
  for (let s = 0; s < steps; s++) {
    for (const axis of ["x", "z"] as const) {
      const d = vel[axis] * sdt;
      if (!d) continue;
      const prev = pos[axis];
      pos[axis] += d;
      if (groundHeight(pos.x, pos.z) > pos.y + 0.7) {
        pos[axis] = prev;
        res.wall = { box: null, nx: axis === "x" ? -Math.sign(d) : 0, nz: axis === "z" ? -Math.sign(d) : 0 };
        continue;
      }
      for (const b of col.query(pos.x, pos.z, r + 0.1, scratch)) {
        if (b.y2 <= pos.y + 0.02 || b.y1 >= pos.y + h) continue;
        if (pos.x + r <= b.x1 || pos.x - r >= b.x2 || pos.z + r <= b.z1 || pos.z - r >= b.z2) continue;
        if (wasGrounded && b.y2 - pos.y <= STEP) {
          pos.y = b.y2;
          continue;
        }
        if (axis === "x") pos.x = d > 0 ? b.x1 - r - 0.001 : b.x2 + r + 0.001;
        else pos.z = d > 0 ? b.z1 - r - 0.001 : b.z2 + r + 0.001;
        res.wall = { box: b, nx: axis === "x" ? -Math.sign(d) : 0, nz: axis === "z" ? -Math.sign(d) : 0 };
      }
    }
    const prevY = pos.y;
    pos.y += vel.y * sdt;
    let floor = groundHeight(pos.x, pos.z);
    for (const b of col.query(pos.x, pos.z, r, scratch)) {
      if (pos.x + r * 0.7 <= b.x1 || pos.x - r * 0.7 >= b.x2 || pos.z + r * 0.7 <= b.z1 || pos.z - r * 0.7 >= b.z2) continue;
      if (b.y2 <= prevY + 0.3) floor = Math.max(floor, b.y2);
      else if (vel.y > 0 && b.y1 >= prevY + h - 0.2 && pos.y + h > b.y1) {
        pos.y = b.y1 - h;
        vel.y = 0;
      }
    }
    if (pos.y <= floor || (wasGrounded && vel.y <= 0 && pos.y - floor < 0.5)) {
      pos.y = floor;
      if (vel.y < 0) vel.y = 0;
      res.grounded = true;
    }
  }
  return res;
}

/** Nearest tall wall within `reach` of the body, used for wall running. */
export function probeWall(col: Colliders, pos: THREE.Vector3, r: number, reach: number): { box: Box; nx: number; nz: number } | null {
  for (const b of col.query(pos.x, pos.z, r + reach, scratch)) {
    if (b.y2 < pos.y + 2 || b.y1 > pos.y + 1) continue;
    const cx = Math.max(b.x1, Math.min(b.x2, pos.x));
    const cz = Math.max(b.z1, Math.min(b.z2, pos.z));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < r + reach) return { box: b, nx: dx / d, nz: dz / d };
  }
  return null;
}

export function angleDiff(a: number, b: number) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function turnToward(cur: number, target: number, rate: number, dt: number) {
  return cur + angleDiff(target, cur) * (1 - Math.exp(-rate * dt));
}
