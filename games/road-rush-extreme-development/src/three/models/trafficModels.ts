import * as THREE from "three";
import { TRAFFIC_COLORS, TRAFFIC_SIZE, type TrafficKind } from "../../game/traffic";
import { Batch, PRIM, put } from "../batch";

export interface TrafficGeo {
  body: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  blinkL: THREE.BufferGeometry;
  blinkR: THREE.BufferGeometry;
  wheels: [number, number, number][];
  radius: number;
}

const cache = new Map<string, TrafficGeo>();

/** A tapered cabin box: narrower and shorter at the roof. */
function cabin(b: Batch, w: number, y0: number, y1: number, z0: number, z1: number, rake: number, rear: number, color: string) {
  const c = new THREE.Color(color);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tw = w * 0.82;
  const A = v(-w / 2, y0, z1), B = v(w / 2, y0, z1), C = v(tw / 2, y1, z1 - rake), D = v(-tw / 2, y1, z1 - rake);
  const E = v(-w / 2, y0, z0), F = v(w / 2, y0, z0), G = v(tw / 2, y1, z0 + rear), H = v(-tw / 2, y1, z0 + rear);
  b.quad(A, B, C, D, c);
  b.quad(F, E, H, G, c);
  b.quad(B, F, G, C, c);
  b.quad(E, A, D, H, c);
  b.quad(D, C, G, H, c);
}

export function trafficGeometry(kind: TrafficKind, colorIndex: number): TrafficGeo {
  const key = `${kind}:${colorIndex}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { len: L, wid: W } = TRAFFIC_SIZE[kind];
  const paint = "#" + TRAFFIC_COLORS[colorIndex].toString(16).padStart(6, "0");
  const glass = "#1c2b3a";
  const b = new Batch();
  const tail = new Batch();
  const head = new Batch();
  const bl = new Batch();
  const br = new Batch();
  let radius = 0.34;
  let wheels: [number, number, number][] = [];
  const axle = (z: number) => wheels.push([W / 2 - 0.12, radius, z], [-W / 2 + 0.12, radius, z]);
  let lampY = 0.72;

  if (kind === "moto") {
    radius = 0.31;
    wheels = [[0, radius, 0.7], [0, radius, -0.68]];
    put(b, PRIM.box, 0, 0.62, 0, 0.28, 0.3, 1.1, paint);
    put(b, PRIM.box, 0, 0.42, 0.05, 0.24, 0.3, 0.5, "#333840");
    put(b, PRIM.box, 0, 0.9, 0.62, 0.3, 0.35, 0.18, paint, 0, -0.35);
    put(b, PRIM.box, 0, 1.18, -0.08, 0.42, 0.62, 0.3, "#23262d", 0, 0.45);
    put(b, PRIM.ball, 0, 1.6, 0.18, 0.32, 0.32, 0.34, paint);
    for (const x of [-0.13, 0.13]) put(b, PRIM.box, x, 0.66, 0.02, 0.14, 0.6, 0.18, "#15171b", 0, -0.55);
    put(b, PRIM.box, 0, 1.02, 0.5, 0.7, 0.05, 0.05, "#888");
    lampY = 0.82;
  } else if (kind === "truck") {
    radius = 0.52;
    put(b, PRIM.box, 0, 0.85, 0, W * 0.8, 0.35, L, "#2a2d33");
    put(b, PRIM.box, 0, 2.35, -1.15, W, 2.7, L - 2.6, "#e4e6e8");
    put(b, PRIM.box, 0, 1.55, -1.15, W + 0.02, 0.25, L - 2.6, paint);
    put(b, PRIM.box, 0, 1.55, L / 2 - 1, W * 0.98, 1.4, 2, paint);
    cabin(b, W * 0.98, 2.25, 3.05, L / 2 - 2, L / 2, 0.35, 0.05, glass);
    put(b, PRIM.box, 0, 3.12, L / 2 - 1.2, W * 0.84, 0.16, 1.55, paint);
    axle(L / 2 - 1);
    axle(-L / 2 + 1);
    axle(-L / 2 + 2.3);
    lampY = 1.15;
  } else if (kind === "bus") {
    radius = 0.5;
    put(b, PRIM.box, 0, 1.15, 0, W, 1.3, L, paint);
    put(b, PRIM.box, 0, 2.25, 0, W - 0.06, 0.95, L - 0.12, glass);
    put(b, PRIM.box, 0, 2.93, 0, W, 0.45, L, "#eceae4");
    for (let z = -L / 2 + 0.6; z < L / 2; z += 1.6) put(b, PRIM.box, 0, 2.25, z, W, 0.95, 0.12, paint);
    axle(L / 2 - 1.8);
    axle(-L / 2 + 2.2);
    lampY = 0.95;
  } else {
    const tall = kind === "suv" || kind === "van";
    const sporty = kind === "sports";
    radius = tall ? 0.4 : 0.34;
    const belt = tall ? 1.15 : sporty ? 0.78 : 0.9;
    const low = tall ? 0.38 : 0.26;
    put(b, PRIM.box, 0, (low + belt) / 2, 0, W, belt - low, L - 0.35, paint);
    put(b, PRIM.box, 0, (low + belt) / 2 - 0.08, 0, W * 0.93, (belt - low) * 0.75, L, paint);
    put(b, PRIM.box, 0, low + 0.06, 0, W + 0.02, 0.16, L * 0.96, "#1b1e23");
    const roof = kind === "van" ? 2.25 : tall ? 1.85 : sporty ? 1.2 : 1.45;
    const z0 = kind === "van" || kind === "suv" ? -L / 2 + 0.15 : -L * 0.34;
    const z1 = kind === "van" ? L * 0.34 : L * 0.2;
    cabin(b, W * 0.94, belt, roof, z0, z1, kind === "van" ? 0.4 : 0.75, kind === "van" || kind === "suv" ? 0.12 : 0.55, glass);
    put(b, PRIM.box, 0, roof + 0.02, (z0 + z1) / 2 + (kind === "sedan" || sporty ? -0.1 : -0.3), W * 0.76, 0.09, (z1 - z0) * (kind === "van" ? 0.86 : 0.52), paint);
    if (kind === "van") put(b, PRIM.box, 0, (belt + roof) / 2, -L * 0.2, W * 0.9, roof - belt - 0.12, L * 0.52, paint);
    axle(L / 2 - 0.85);
    axle(-L / 2 + 0.85);
    lampY = belt - 0.17;
  }
  const hw = kind === "moto" ? 0 : W / 2 - 0.3;
  for (const x of hw ? [-hw, hw] : [0]) {
    put(tail, PRIM.box, x, lampY, -L / 2 - 0.01, hw ? 0.38 : 0.12, 0.12, 0.05, "#ffffff");
    put(head, PRIM.box, x, lampY, L / 2 + 0.01, hw ? 0.34 : 0.16, 0.12, 0.05, "#ffffff");
  }
  // +x is the driver's left
  for (const z of [-L / 2, L / 2]) {
    put(bl, PRIM.box, W / 2 - 0.06, lampY, z, 0.14, 0.14, 0.14, "#ffffff");
    put(br, PRIM.box, -W / 2 + 0.06, lampY, z, 0.14, 0.14, 0.14, "#ffffff");
  }
  const geo: TrafficGeo = { body: b.geometry(), tail: tail.geometry(), head: head.geometry(), blinkL: bl.geometry(), blinkR: br.geometry(), wheels, radius };
  cache.set(key, geo);
  return geo;
}
