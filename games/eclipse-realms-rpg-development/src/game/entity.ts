import type * as THREE from "three";
import type { ElementId } from "./data/combat";

export interface Status {
  burn: number;
  burnDps: number;
  chill: number;
  frozen: number;
  shock: number;
}
export const newStatus = (): Status => ({ burn: 0, burnDps: 0, chill: 0, frozen: 0, shock: 0 });

export interface Hit {
  amount: number;
  element?: ElementId;
  stagger: number;
  knock: number;
  from: THREE.Vector3;
  crit: boolean;
  heavy?: boolean;
  ranged?: boolean;
  dot?: boolean;
  point?: THREE.Vector3;
}

export interface Target {
  pos: THREE.Vector3;
  radius: number;
  height: number;
  alive: boolean;
  targetable: boolean;
  status: Status;
  weak?: ElementId;
  resist?: ElementId;
  isBoss?: boolean;
  takeHit: (hit: Hit) => number;
}

/** Resolve elemental affinity and reaction bonuses. Mutates the target status. */
export function resolveElement(t: Target, hit: Hit, wet: boolean, comboMult: number): { mult: number; label: string } {
  let mult = 1;
  let label = "";
  const s = t.status;
  const e = hit.element;
  if (e && t.weak === e) {
    mult *= 1.5;
    label = "WEAK";
  } else if (e && t.resist === e) {
    mult *= 0.55;
    label = "RESIST";
  }
  if (s.frozen > 0 && (hit.heavy || e === "lightning")) {
    mult *= 1 + 0.8 * comboMult;
    s.frozen = 0;
    s.chill = 0;
    label = "SHATTER";
  } else if (e === "lightning" && (wet || s.chill > 0)) {
    mult *= 1 + 0.35 * comboMult;
    label = "CONDUCT";
  } else if (e === "wind" && s.burn > 0) {
    mult *= 1 + 0.3 * comboMult;
    s.burnDps *= 1.6;
    s.burn = 4;
    label = "WILDFIRE";
  } else if (e === "fire" && s.chill > 0) {
    mult *= 1 + 0.4 * comboMult;
    s.chill = 0;
    s.frozen = 0;
    label = "MELT";
  }
  if (e === "fire" && t.resist !== "fire") {
    s.burn = 4;
    s.burnDps = Math.max(s.burnDps, hit.amount * 0.12);
  }
  if (e === "ice" && t.resist !== "ice") s.chill = 3.5;
  if (e === "lightning") s.shock = 0.5;
  return { mult, label };
}

export function tickStatus(s: Status, dt: number): number {
  let dmg = 0;
  if (s.burn > 0) {
    const before = Math.floor(s.burn * 2);
    s.burn -= dt;
    if (Math.floor(s.burn * 2) < before) dmg = s.burnDps * 0.5;
    if (s.burn <= 0) s.burnDps = 0;
  }
  s.chill = Math.max(0, s.chill - dt);
  s.frozen = Math.max(0, s.frozen - dt);
  s.shock = Math.max(0, s.shock - dt);
  return dmg;
}
