import * as THREE from "three";
import { mulberry32, type RoadPoint, type Track } from "../game/track";
import { ENVS, type EnvId } from "../game/world-data";
import { Batch, color, PRIM, put } from "./batch";
import { bannerTexture, roadTexture, signTexture, windowTextures } from "./textures";

const CHUNK = 100;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const w = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz);
  const b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1);
  const d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}

export type Quality = "low" | "medium" | "high";

export class World {
  group = new THREE.Group();
  private chunks = new Map<number, THREE.Group>();
  private solidMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private roadMats: Record<string, THREE.MeshStandardMaterial> = {};
  private windowMat: THREE.MeshLambertMaterial;
  private signMats: THREE.MeshBasicMaterial[];
  private bannerMat: THREE.MeshBasicMaterial;
  private shared: (THREE.Material | THREE.Texture)[] = [];
  private ahead: number;
  private detail: number;
  private isCircuit: boolean;
  private tunnelMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color("#2a2018") });

  constructor(private track: Track, quality: Quality, isCircuit: boolean, banner: string) {
    this.isCircuit = isCircuit;
    this.ahead = quality === "low" ? 4 : quality === "medium" ? 6 : 8;
    this.detail = quality === "low" ? 0.45 : quality === "medium" ? 0.75 : 1;
    for (const kind of ["oneway", "twoway", "race"] as const) {
      const map = roadTexture(kind);
      this.roadMats[kind] = new THREE.MeshStandardMaterial({ map, roughness: 0.82, metalness: 0.05 });
      this.shared.push(map);
    }
    const w = windowTextures();
    this.windowMat = new THREE.MeshLambertMaterial({ map: w.map, emissiveMap: w.emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.9, vertexColors: true });
    this.signMats = ([["DOWNTOWN", "EXIT 12 ↗"], ["COAST ROAD", "2 km ↑"], ["SUMMIT PASS", "KEEP RIGHT"], ["MESA VALLEY", "NEXT FUEL 40 km"]] as [string, string][]).map(
      (l) => new THREE.MeshBasicMaterial({ map: signTexture(l) }),
    );
    this.bannerMat = new THREE.MeshBasicMaterial({ map: bannerTexture(banner.toUpperCase()), side: THREE.DoubleSide });
    this.shared.push(w.map, w.emissive, ...this.signMats.map((m) => m.map!), this.bannerMat.map!);
  }

  /** Terrain height beside the road; also used to sit scenery on the ground. */
  private height(p: RoadPoint, x: number, z: number, lat: number, side: number) {
    const env = p.env;
    const edge = this.track.halfWidth + this.track.shoulder;
    if (p.bridge) return p.y - 16;
    const base = p.y - 0.12 - side * edge * p.bank;
    const n = noise(x * 0.018, z * 0.018);
    const n2 = noise(x * 0.055 + 9, z * 0.055);
    const far = smooth(edge + 2, 60, lat);
    let h = base;
    if (env === "mountain") h += side < 0 ? far * (n * 46 + n2 * 12) : (n * 30 - 16) * far + smooth(70, 170, lat) * n2 * 40;
    else if (env === "coast") h += side > 0 ? -smooth(edge + 3, 42, lat) * 16 : far * (n * 26 + n2 * 6 - 3);
    else if (env === "country") h += (n - 0.45) * 18 * far + (n2 - 0.5) * 2 * far;
    else if (env === "desert") h += (n - 0.5) * 8 * far + smooth(90, 160, lat) * Math.max(0, n2 - 0.5) * 50;
    else if (env === "highway") h += (n - 0.45) * 13 * smooth(14, 60, lat);
    else h = base + 0.03;
    if (p.tunnel) return lat <= edge + 0.1 ? base : p.y + 8.5 + n * 12 + far * 8;
    if (lat <= edge + 0.1) return base + 0.08;
    return Math.min(h, this.track.clearance(x, z).limit);
  }

  private point(p: RoadPoint, lat: number, y?: number) {
    return new THREE.Vector3(p.x - Math.cos(p.heading) * lat, y ?? p.y - lat * p.bank, p.z + Math.sin(p.heading) * lat);
  }

  private chunkCount() {
    return this.track.closed ? Math.ceil(this.track.length / CHUNK) : Infinity;
  }

  update(s: number, force = false) {
    const count = this.chunkCount();
    const cur = Math.floor(this.track.wrap(s) / CHUNK);
    const wanted: number[] = [];
    if (this.isCircuit) for (let i = 0; i < count; i++) wanted.push(i);
    else
      for (let i = -2; i <= this.ahead; i++) {
        const c = cur + i;
        if (this.track.closed) wanted.push(((c % count) + count) % count);
        else if (c >= 0) wanted.push(c);
      }
    // free drive may face backwards: keep a little more behind on loops
    if (!this.isCircuit && this.track.closed) for (let i = 3; i <= 4; i++) wanted.push((((cur - i) % count) + count) % count);
    let built = 0;
    wanted.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
    for (const c of wanted) {
      if (this.chunks.has(c)) continue;
      if (!force && built >= 1) break;
      const g = this.build(c);
      this.chunks.set(c, g);
      this.group.add(g);
      built++;
    }
    for (const [key, g] of this.chunks)
      if (!wanted.includes(key)) {
        this.disposeChunk(g);
        this.chunks.delete(key);
      }
  }

  private disposeChunk(g: THREE.Group) {
    g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.group.remove(g);
  }

  dispose() {
    for (const g of this.chunks.values()) this.disposeChunk(g);
    this.chunks.clear();
    [this.solidMat, this.groundMat, this.glowMat, this.windowMat, this.bannerMat, this.tunnelMat, ...this.signMats, ...Object.values(this.roadMats), ...this.shared].forEach((m) => m.dispose());
  }

  private build(index: number) {
    const track = this.track;
    const group = new THREE.Group();
    const s0 = index * CHUNK;
    if (!track.closed) track.ensure(s0 + CHUNK + 400);
    const s1 = track.closed ? Math.min(track.length, s0 + CHUNK) : s0 + CHUNK;
    const solid = new Batch();
    const ground = new Batch();
    const glow = new Batch();
    const tunnel = new Batch();
    const windows = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[] };
    const rng = mulberry32(index * 9301 + 77);
    const hw = track.halfWidth;
    const sh = track.shoulder;
    const edge = hw + sh;

    const pts: { s: number; p: RoadPoint }[] = [];
    for (let s = s0; s < s1; s += 2) pts.push({ s, p: { ...track.at(s) } });
    pts.push({ s: s1, p: { ...track.at(s1) } });
    const mid = pts[Math.floor(pts.length / 2)].p;
    const env = mid.env;
    const theme = ENVS[env];

    // ---------------- road surface ----------------
    const kind = this.isCircuit ? "race" : theme.twoWay ? "twoway" : "oneway";
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    pts.forEach(({ s, p }, i) => {
      const a = this.point(p, -hw);
      const b = this.point(p, hw);
      pos.push(a.x, a.y + 0.012, a.z, b.x, b.y + 0.012, b.z);
      uv.push(0, s / 12, 1, s / 12);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    rg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const road = new THREE.Mesh(rg, this.roadMats[kind]);
    road.receiveShadow = true;
    group.add(road);

    // shoulders, curbs, barriers
    const shoulderColor = color(env === "city" ? "#8a8d93" : env === "desert" ? "#b98a5c" : env === "coast" ? "#bcae8a" : "#6d685e");
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i].p;
      const b = pts[i + 1].p;
      const s = pts[i].s;
      for (const side of [-1, 1]) {
        const q = (p: RoadPoint, lat: number, lift = 0) => {
          const v = this.point(p, side * lat);
          v.y += lift;
          return v;
        };
        const outer = a.bridge || a.tunnel ? hw + 1.2 : edge;
        if (side > 0) solid.quad(q(a, hw), q(a, outer), q(b, outer), q(b, hw), shoulderColor);
        else solid.quad(q(a, outer), q(a, hw), q(b, hw), q(b, outer), shoulderColor);
        if (this.isCircuit && Math.abs(a.curv) > 0.006) {
          const c = color(Math.floor(s / 4) % 2 ? "#d92d20" : "#f4f4f4");
          if (side > 0) solid.quad(q(a, hw - 0.15, 0.04), q(a, hw + 0.9, 0.05), q(b, hw + 0.9, 0.05), q(b, hw - 0.15, 0.04), c);
          else solid.quad(q(a, hw + 0.9, 0.05), q(a, hw - 0.15, 0.04), q(b, hw - 0.15, 0.04), q(b, hw + 0.9, 0.05), c);
        }
        if (a.tunnel) continue;
        const e = a.bridge ? hw + 1.1 : edge + 0.25;
        const base = this.point(a, side * e);
        const next = this.point(b, side * e);
        const len = base.distanceTo(next) + 0.05;
        const yaw = Math.atan2(next.x - base.x, next.z - base.z);
        const cx = (base.x + next.x) / 2;
        const cy = (base.y + next.y) / 2;
        const cz = (base.z + next.z) / 2;
        const rail = (h: number, th: number, w: number, c: string) => put(solid, PRIM.box, cx, cy + h, cz, w, th, len, c, yaw, -Math.atan2(next.y - base.y, len));
        const barrier = a.bridge || this.isCircuit || env === "highway" || env === "mountain" || (env === "coast" && side > 0);
        if (barrier) {
          if (env === "coast" && !a.bridge) rail(0.38, 0.75, 0.42, Math.floor(s / 6) % 2 ? "#f1ede2" : "#d9d3c3");
          else if (env === "city") rail(0.45, 0.9, 0.4, "#b9bcc2");
          else {
            rail(0.62, 0.28, 0.08, "#c4c9cf");
            if (i % 2 === 0) put(solid, PRIM.box, base.x, base.y + 0.35, base.z, 0.1, 0.75, 0.14, "#8d949c", yaw);
            if (i % 6 === 0) put(glow, PRIM.box, base.x, base.y + 0.82, base.z, 0.08, 0.08, 0.08, "#ffb020");
          }
        } else if (env === "country") {
          rail(0.75, 0.09, 0.07, "#8a6a47");
          rail(0.45, 0.09, 0.07, "#8a6a47");
          if (i % 2 === 0) put(solid, PRIM.box, base.x, base.y + 0.45, base.z, 0.14, 0.95, 0.14, "#6e5236", yaw);
        }
      }
    }

    // ---------------- terrain ----------------
    const lats = [edge, edge + 2.5, 19, 32, 52, 90, 170];
    const tints = [color(theme.ground), color(theme.ground2)];
    const rockC = color(env === "desert" ? "#9a4f30" : "#6e6a66");
    const terrainColor = (v: THREE.Vector3, roadY: number) => {
      if (env === "coast" && v.y < roadY - 9) return color("#d8c690");
      if ((env === "mountain" || env === "coast") && Math.abs(v.y - roadY) > 17) return env === "mountain" && v.y - roadY > 42 ? color("#e8edf2") : rockC;
      return tints[noise(v.x * 0.04, v.z * 0.04) > 0.52 ? 1 : 0];
    };
    const every = 3;
    const rows: { p: RoadPoint; v: THREE.Vector3[][] }[] = [];
    for (let i = 0; i < pts.length; i += every) rows.push(this.terrainRow(pts[i].p, lats));
    if ((pts.length - 1) % every) rows.push(this.terrainRow(pts[pts.length - 1].p, lats));
    for (let i = 0; i < rows.length - 1; i++)
      for (let k = 0; k < 2; k++) {
        const A = rows[i].v[k];
        const B = rows[i + 1].v[k];
        for (let j = 0; j < lats.length - 1; j++) {
          const c = terrainColor(B[j + 1], rows[i].p.y);
          if (k === 1) ground.quad(A[j], A[j + 1], B[j + 1], B[j], c);
          else ground.quad(A[j + 1], A[j], B[j], B[j + 1], c);
        }
      }

    // water beneath bridges
    for (let i = 0; i < pts.length - 1; i += 2) {
      const a = pts[i].p;
      const b = pts[Math.min(pts.length - 1, i + 2)].p;
      if (!a.bridge) continue;
      ground.quad(this.point(a, -170, a.y - 11), this.point(a, 170, a.y - 11), this.point(b, 170, b.y - 11), this.point(b, -170, b.y - 11), color("#2a6f8f"));
    }

    // ---------------- structures along the road ----------------
    const place = (p: RoadPoint, side: number, lat: number) => {
      const v = this.point(p, side * lat);
      const c = track.clearance(v.x, v.z);
      v.y = this.height(p, v.x, v.z, lat, side);
      return { v, clear: c.dist };
    };
    const yawFace = (p: RoadPoint, side: number) => p.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2);

    pts.slice(0, -1).forEach(({ s, p }, i) => {
      // tunnels
      if (p.tunnel) {
        const n = pts[i + 1].p;
        const ring = (q: RoadPoint, k: number) => {
          const a = (k / 10) * Math.PI;
          return this.point(q, Math.cos(a) * (hw + 1.25), q.y + Math.sin(a) * 6.8 + 0.02);
        };
        for (let k = 0; k < 10; k++) {
          const c = color(k === 0 || k === 9 ? "#8a7f74" : Math.floor(s / 8) % 2 ? "#4a4744" : "#524e4a");
          tunnel.quad(ring(p, k), ring(p, k + 1), ring(n, k + 1), ring(n, k), c);
        }
        // hillside above the bore
        const cap = (q: RoadPoint, lat: number) => this.point(q, lat, q.y + 8.8 + Math.abs(lat) * 0.02);
        ground.quad(cap(p, -edge - 2.5), cap(p, edge + 2.5), cap(n, edge + 2.5), cap(n, -edge - 2.5), color(theme.ground));
        if (i % 5 === 0) for (const lat of [-3, 3]) {
          const v = this.point(p, lat, p.y + 6.45);
          put(glow, PRIM.box, v.x, v.y, v.z, 0.35, 0.12, 3.2, "#ffd49a", p.heading);
        }
        const before = track.at(s - 2).tunnel;
        const after = pts[i + 1].p.tunnel;
        if (!before || !after) {
          const q = !before ? p : n;
          for (const side of [-1, 1]) {
            const v = this.point(q, side * (hw + 2.6), q.y + 4.4);
            put(solid, PRIM.box, v.x, v.y, v.z, 2.6, 9, 1.4, "#9a958c", q.heading);
          }
          const v = this.point(q, 0, q.y + 8);
          put(solid, PRIM.box, v.x, v.y, v.z, hw * 2 + 8, 2.6, 1.4, "#a8a299", q.heading);
        }
      }
      // bridges: deck skirt, piers and pylons
      if (p.bridge) {
        const n = pts[i + 1].p;
        for (const side of [-1, 1]) {
          const q = (r: RoadPoint, dy: number) => this.point(r, side * (hw + 1.3), r.y + dy);
          solid.quad(q(p, 0), q(p, -1.3), q(n, -1.3), q(n, 0), color("#8f949b"));
          if (i % 12 === 0) {
            const v = q(p, 7);
            put(solid, PRIM.box, v.x, v.y, v.z, 0.6, 15, 0.9, env === "city" || env === "coast" ? "#b4382c" : "#9aa0a8", p.heading);
            const far = this.point(track.at(s + 12), side * (hw + 1.3));
            const top = q(p, 14);
            const dir = far.clone().sub(top);
            const c = top.clone().add(far).multiplyScalar(0.5);
            put(solid, PRIM.box, c.x, c.y, c.z, 0.08, 0.08, dir.length(), "#d0d4da", Math.atan2(dir.x, dir.z), -Math.asin(dir.y / dir.length()));
          }
        }
        if (i % 14 === 0) {
          const v = this.point(p, 0, p.y - 9);
          put(solid, PRIM.box, v.x, v.y, v.z, hw * 1.3, 15, 2.2, "#7d828a", p.heading);
        }
      }
      if (p.tunnel || p.bridge) return;

      // street lights
      if ((p.env === "city" || p.env === "highway" || p.env === "coast") && s % 34 < 2) {
        const side = Math.floor(s / 34) % 2 ? 1 : -1;
        const v = this.point(p, side * (edge + 0.9));
        const arm = this.point(p, side * (edge - 0.5));
        put(solid, PRIM.cyl, v.x, v.y + 3.6, v.z, 0.18, 7.2, 0.18, "#4c525a");
        put(solid, PRIM.box, (v.x + arm.x) / 2, v.y + 7.15, (v.z + arm.z) / 2, 2.3, 0.1, 0.12, "#4c525a", p.heading);
        put(glow, PRIM.box, arm.x, v.y + 7.05, arm.z, 0.7, 0.12, 0.34, ENVS[p.env].night ? "#ffe2a8" : "#c9d2da", p.heading);
      }

      if (p.env === "city") {
        for (const side of [-1, 1]) {
          const q = (r: RoadPoint, lat: number) => this.point(r, side * lat, r.y + 0.16);
          const n = pts[i + 1].p;
          if (side > 0) solid.quad(q(p, edge + 0.3), q(p, edge + 4.5), q(n, edge + 4.5), q(n, edge + 0.3), color("#a7a6a2"));
          else solid.quad(q(p, edge + 4.5), q(p, edge + 0.3), q(n, edge + 0.3), q(n, edge + 4.5), color("#a7a6a2"));
          if (s % 16 < 2) {
            const w = 11 + rng() * 4;
            const h = 9 + rng() * rng() * 34;
            const b = place(p, side, edge + 6 + w / 2 + rng() * 2);
            if (b.clear > edge + 4 + w / 2) {
              this.building(windows, b.v, p.heading, w, h, 13, rng);
              put(solid, PRIM.box, b.v.x, b.v.y + h + 0.25, b.v.z, w + 0.4, 0.5, 13.4, "#6b625c", p.heading);
              const front = this.point(p, side * (edge + 5.7 + Math.max(0, b.v.distanceTo(this.point(p, 0, b.v.y)) - (edge + 6 + w / 2))));
              put(solid, PRIM.box, front.x, p.y + 3, front.z, 1.2, 0.25, 9, ["#c0392b", "#1f7a8c", "#e0a100", "#35507a"][Math.floor(rng() * 4)], p.heading);
              put(glow, PRIM.box, front.x, p.y + 1.6, front.z, 0.1, 1.9, 7, "#ffe4ae", p.heading);
            }
            if (rng() < 0.6 * this.detail) {
              const far = place(p, side, edge + 34 + rng() * 25);
              if (far.clear > edge + 18) this.building(windows, far.v, p.heading, 15, 25 + rng() * 45, 15, rng);
            }
          }
          if (s % 10 < 2 && rng() < 0.45 * this.detail) {
            const v = this.point(p, side * (edge + 1.5 + rng() * 2.5), p.y + 0.16);
            put(solid, PRIM.cyl, v.x, v.y + 0.75, v.z, 0.42, 1.2, 0.3, ["#b03a3a", "#2e5fa8", "#d6d0c4", "#333840"][Math.floor(rng() * 4)], p.heading);
            put(solid, PRIM.ball, v.x, v.y + 1.55, v.z, 0.32, 0.34, 0.32, "#c99272");
          }
        }
        // signalled intersection with crossing
        if (s % 200 < 2 && s > 20) {
          for (let k = -6; k <= 6; k++) {
            const v = this.point(p, k * 1.1, p.y - k * 1.1 * p.bank + 0.03);
            put(solid, PRIM.box, v.x, v.y, v.z, 0.6, 0.02, 3, "#e9e9e6", p.heading);
          }
          for (const side of [-1, 1]) {
            const v = this.point(p, side * (edge + 1.2));
            put(solid, PRIM.cyl, v.x, v.y + 3, v.z, 0.22, 6, 0.22, "#2c3036");
            const a = this.point(p, side * (edge - 2.4));
            put(solid, PRIM.box, (v.x + a.x) / 2, v.y + 5.9, (v.z + a.z) / 2, 3.8, 0.14, 0.14, "#2c3036", p.heading);
            put(solid, PRIM.box, a.x, v.y + 5.4, a.z, 0.42, 1.15, 0.35, "#181a1e", p.heading);
            put(glow, PRIM.ball, a.x - Math.sin(p.heading) * 0.2, v.y + 5.05, a.z - Math.cos(p.heading) * 0.2, 0.26, 0.26, 0.1, "#33ff77", p.heading);
            const c = this.point(p, side * (edge + 24), p.y + 0.02);
            if (track.clearance(c.x, c.z).dist > 18) put(solid, PRIM.box, c.x, c.y, c.z, 39, 0.05, 9, "#3b3d42", p.heading);
          }
        }
      }

      // gantry signs and overpasses
      if (p.env === "highway" && !this.isCircuit) {
        if (s % 420 >= 200 && s % 420 < 202) this.gantry(group, solid, p, this.signMats[Math.floor(s / 420) % 4], 10, 3.6);
        if (s % 700 >= 600 && s % 700 < 602) {
          const v = this.point(p, 0, p.y + 7.4);
          put(solid, PRIM.box, v.x, v.y, v.z, 70, 1.2, 9, "#a9a49b", p.heading);
          for (const o of [-4.3, 4.3]) put(solid, PRIM.box, v.x + Math.sin(p.heading) * o, v.y + 1.1, v.z + Math.cos(p.heading) * o, 70, 1, 0.3, "#8f8a82", p.heading);
          for (const side of [-1, 1]) {
            const q = this.point(p, side * (edge + 2), p.y + 3.4);
            put(solid, PRIM.box, q.x, q.y, q.z, 1.4, 7.2, 3, "#97928a", p.heading);
          }
        }
      }
      if (p.env !== "city" && s % 530 >= 90 && s % 530 < 92) {
        const v = this.point(p, edge + 1.6);
        const sm = this.signMats[p.env === "coast" ? 1 : p.env === "mountain" ? 2 : p.env === "desert" ? 3 : 0];
        put(solid, PRIM.box, v.x, v.y + 1.3, v.z, 0.15, 2.6, 0.15, "#777d85");
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), sm);
        sign.position.set(v.x, v.y + 3, v.z);
        sign.rotation.y = p.heading + Math.PI;
        group.add(sign);
      }

      // mountain viewpoints
      if (p.env === "mountain" && s % 600 >= 300 && s % 600 < 302) {
        const v = this.point(p, edge + 6, p.y - 0.2);
        if (track.clearance(v.x, v.z).dist > edge + 3) {
          put(solid, PRIM.box, v.x, v.y - 1.4, v.z, 8, 3, 14, "#8c857b", p.heading);
          for (let k = -3; k <= 3; k++) {
            const r = this.point(track.at(s + k * 2.2), edge + 9.8, p.y);
            put(solid, PRIM.box, r.x, r.y + 0.8, r.z, 0.1, 1.2, 0.1, "#3b4048");
            put(solid, PRIM.box, r.x, r.y + 1.4, r.z, 0.1, 0.1, 2.3, "#3b4048", p.heading);
          }
          put(solid, PRIM.cyl, v.x, v.y + 0.8, v.z, 0.18, 1.4, 0.18, "#2d3138");
          put(solid, PRIM.box, v.x, v.y + 1.6, v.z, 0.6, 0.3, 0.35, "#2f6fd1", p.heading);
        }
      }
    });

    // ---------------- natural scenery ----------------
    const scatter = (count: number, minLat: number, maxLat: number, fn: (v: THREE.Vector3, p: RoadPoint, side: number) => void, sides = [-1, 1]) => {
      for (let i = 0; i < count * this.detail; i++) {
        const { s } = pts[Math.floor(rng() * (pts.length - 1))];
        const p = track.at(s + rng() * 2);
        if (p.tunnel || p.bridge) continue;
        const side = sides[Math.floor(rng() * sides.length)];
        const lat = minLat + Math.pow(rng(), 1.4) * (maxLat - minLat);
        const q = place(p, side, lat);
        if (q.clear < edge + Math.min(3, minLat - edge)) continue;
        fn(q.v, p, side);
      }
    };
    const pine = (v: THREE.Vector3) => {
      const k = 0.7 + rng() * 0.9;
      put(solid, PRIM.cyl, v.x, v.y + k, v.z, 0.45 * k, 2.4 * k, 0.45 * k, "#5a4030");
      const c = rng() < 0.5 ? "#2f5233" : "#3a6140";
      for (let j = 0; j < 3; j++) put(solid, PRIM.cone, v.x, v.y + (2.6 + j * 1.4) * k, v.z, (3.8 - j * 0.9) * k, 2.6 * k, (3.8 - j * 0.9) * k, c, rng());
    };
    const tree = (v: THREE.Vector3) => {
      const k = 0.7 + rng() * 0.8;
      put(solid, PRIM.cyl, v.x, v.y + 1.3 * k, v.z, 0.5 * k, 2.6 * k, 0.5 * k, "#6b4a33");
      const c = ["#4c7d2f", "#5f9138", "#3f6b2a", "#7a9a34"][Math.floor(rng() * 4)];
      put(solid, PRIM.ball, v.x, v.y + 3.8 * k, v.z, 3.8 * k, 3.3 * k, 3.8 * k, c, rng() * 3);
      put(solid, PRIM.ball, v.x + k, v.y + 3 * k, v.z + 0.6 * k, 2.4 * k, 2.2 * k, 2.4 * k, c, rng() * 3);
    };
    const palm = (v: THREE.Vector3) => {
      const k = 0.8 + rng() * 0.5;
      const lean = (rng() - 0.5) * 0.25;
      let x = v.x;
      for (let j = 0; j < 5; j++) {
        x += lean * j * 0.25;
        put(solid, PRIM.cyl, x, v.y + (j + 0.5) * 1.25 * k, v.z, 0.42 - j * 0.035, 1.35 * k, 0.42 - j * 0.035, j % 2 ? "#8b6b45" : "#7a5c3a", 0, 0, -lean * j * 0.18);
      }
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2;
        put(solid, PRIM.cone, x + Math.sin(a) * 1.5 * k, v.y + 6.2 * k, v.z + Math.cos(a) * 1.5 * k, 0.9, 3.6 * k, 0.18, j % 2 ? "#3d7f35" : "#4d9440", a, Math.PI / 2 + 0.32);
      }
      put(solid, PRIM.ball, x, v.y + 6.1 * k, v.z, 0.8, 0.8, 0.8, "#6b5030");
    };
    const rock = (v: THREE.Vector3, k: number, c: string) => put(solid, PRIM.rock, v.x, v.y + k * 0.25, v.z, k * (1 + rng()), k * (0.7 + rng() * 0.7), k * (1 + rng() * 0.6), c, rng() * 6, rng() * 0.5);
    const house = (v: THREE.Vector3, p: RoadPoint, side: number, barn = false) => {
      const yaw = yawFace(p, side);
      const wall = barn ? "#a8362a" : ["#e8dcc0", "#d9d9d4", "#c9a27a"][Math.floor(rng() * 3)];
      put(solid, PRIM.box, v.x, v.y + 2, v.z, 8, 4.4, barn ? 7 : 6, wall, yaw);
      put(solid, PRIM.cyl, v.x, v.y + 4.2, v.z, 5.6, 8.6, 5.6, barn ? "#4a4e55" : "#8b3f2e", yaw, 0, Math.PI / 2);
      put(solid, PRIM.box, v.x - Math.sin(yaw) * (barn ? 3.55 : 3.05), v.y + 1.2, v.z - Math.cos(yaw) * (barn ? 3.55 : 3.05), barn ? 3 : 1.2, 2.4, 0.1, "#4a3424", yaw);
    };

    if (env === "mountain") {
      scatter(75, edge + 3, 95, pine);
      scatter(20, edge + 1.5, 40, (v) => rock(v, 1 + rng() * 2.6, rng() < 0.5 ? "#77716a" : "#8a847b"));
      scatter(3, 40, 130, (v) => rock(v, 10 + rng() * 12, "#6b6661"));
    } else if (env === "highway") {
      scatter(36, edge + 6, 110, (v) => (rng() < 0.5 ? tree(v) : pine(v)));
      scatter(14, edge + 4, 40, (v) => put(solid, PRIM.ball, v.x, v.y + 0.4, v.z, 1.8, 1.1, 1.8, "#4a7230"));
    } else if (env === "country") {
      scatter(32, edge + 4, 110, tree);
      scatter(3, 22, 55, (v, p, side) => house(v, p, side, rng() < 0.4));
      scatter(12, edge + 4, 45, (v, p) => put(solid, PRIM.cyl, v.x, v.y + 0.7, v.z, 1.5, 1.4, 1.5, "#d9b44a", p.heading, 0, Math.PI / 2));
      scatter(45, edge + 1.5, 45, (v) => put(solid, PRIM.cone, v.x, v.y + 0.25, v.z, 0.5, 0.6, 0.5, rng() < 0.2 ? "#e8d34c" : "#4f7f2a"));
    } else if (env === "coast") {
      scatter(16, edge + 2.5, 14, palm);
      scatter(22, edge + 14, 70, tree, [-1]);
      scatter(12, edge + 6, 36, (v) => rock(v, 2 + rng() * 4, "#8f7d66"), [1]);
      scatter(2, 24, 50, (v, p, side) => house(v, p, side), [-1]);
      if (index % 11 === 5) {
        const q = place(mid, 1, 46);
        const y = mid.y - 8;
        put(solid, PRIM.cyl, q.v.x, y + 8, q.v.z, 4, 17, 4, "#f1f1ee");
        put(solid, PRIM.cyl, q.v.x, y + 10, q.v.z, 4.15, 3, 4.15, "#c8372d");
        put(glow, PRIM.cyl, q.v.x, y + 17.7, q.v.z, 2.6, 2, 2.6, "#fff0b0");
        put(solid, PRIM.cone, q.v.x, y + 19.7, q.v.z, 4, 2, 4, "#c8372d");
        rock(new THREE.Vector3(q.v.x, y - 4, q.v.z), 9, "#8f7d66");
      }
    } else if (env === "desert") {
      scatter(20, edge + 3, 80, (v) => {
        const k = 0.7 + rng() * 0.8;
        const yaw = rng() * 3;
        put(solid, PRIM.cyl, v.x, v.y + 2 * k, v.z, 0.7 * k, 4 * k, 0.7 * k, "#4f7a48");
        put(solid, PRIM.ball, v.x, v.y + 4 * k, v.z, 0.7 * k, 0.7 * k, 0.7 * k, "#4f7a48");
        for (const sd of [-1, 1]) {
          if (rng() < 0.3) continue;
          const dx = Math.cos(yaw) * sd * 0.8 * k;
          const dz = Math.sin(yaw) * sd * 0.8 * k;
          put(solid, PRIM.box, v.x + dx / 2, v.y + (1.8 + sd * 0.3) * k, v.z + dz / 2, 0.95 * k, 0.4 * k, 0.4 * k, "#4f7a48", -yaw);
          put(solid, PRIM.cyl, v.x + dx, v.y + (2.6 + sd * 0.3) * k, v.z + dz, 0.45 * k, 1.8 * k, 0.45 * k, "#4f7a48");
        }
      });
      scatter(26, edge + 2, 70, (v) => (rng() < 0.6 ? rock(v, 0.6 + rng() * 2, "#a85d38") : put(solid, PRIM.ball, v.x, v.y + 0.25, v.z, 1.1, 0.6, 1.1, "#9a8a4e")));
      scatter(1.4, 55, 130, (v) => {
        const w = 14 + rng() * 22;
        put(solid, PRIM.cyl, v.x, v.y + 6, v.z, w * 1.25, 14, w, "#a4512f", rng());
        put(solid, PRIM.cyl, v.x, v.y + 17, v.z, w * 0.8, 9, w * 0.65, "#b7653c", rng());
      });
      for (const { s, p } of pts) if (s % 40 < 2 && !p.tunnel && !p.bridge) {
        const v = this.point(p, -(edge + 4));
        put(solid, PRIM.cyl, v.x, v.y + 4, v.z, 0.22, 8, 0.22, "#5b4332");
        put(solid, PRIM.box, v.x, v.y + 7.6, v.z, 2, 0.14, 0.14, "#5b4332", p.heading);
        const n = this.point(track.at(s + 40), -(edge + 4));
        const d = n.clone().sub(v);
        put(solid, PRIM.box, (v.x + n.x) / 2, (v.y + n.y) / 2 + 7.65, (v.z + n.z) / 2, 0.03, 0.03, d.length(), "#222", Math.atan2(d.x, d.z), -Math.asin(d.y / d.length()));
      }
    }

    // start / finish banner
    if (this.isCircuit && index === 0) this.finishLine(group, solid, 0);

    const addMesh = (b: Batch, mat: THREE.Material, receive: boolean, cast = false) => {
      if (b.empty) return;
      const m = new THREE.Mesh(b.geometry(), mat);
      m.receiveShadow = receive;
      m.castShadow = cast;
      group.add(m);
    };
    addMesh(solid, this.solidMat, true, this.detail > 0.9);
    addMesh(ground, this.groundMat, true);
    addMesh(glow, this.glowMat, false);
    addMesh(tunnel, this.tunnelMat, false);
    if (windows.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(windows.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(windows.nor, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(windows.uv, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(windows.col, 3));
      group.add(new THREE.Mesh(g, this.windowMat));
    }
    return group;
  }

  private terrainRow(p: RoadPoint, lats: number[]) {
    return {
      p,
      v: [-1, 1].map((side) =>
        lats.map((lat) => {
          const v = this.point(p, side * lat);
          v.y = this.height(p, v.x, v.z, lat, side);
          return v;
        }),
      ),
    };
  }

  private building(out: { pos: number[]; nor: number[]; uv: number[]; col: number[] }, at: THREE.Vector3, yaw: number, w: number, h: number, d: number, rng: () => number) {
    const tint = color(["#d9b99b", "#c7cdd6", "#e4ddd0", "#a9785f", "#8fa3b8", "#bfa7a0"][Math.floor(rng() * 6)]);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const corner = (x: number, z: number, y: number) => [at.x + x * cos + z * sin, at.y - 1 + y, at.z - x * sin + z * cos];
    const faces: [number, number, number, number, number, number, number][] = [
      [-w / 2, d / 2, w / 2, d / 2, 0, 1, w],
      [w / 2, d / 2, w / 2, -d / 2, 1, 0, d],
      [w / 2, -d / 2, -w / 2, -d / 2, 0, -1, w],
      [-w / 2, -d / 2, -w / 2, d / 2, -1, 0, d],
    ];
    const u0 = Math.floor(rng() * 4) / 4;
    for (const [x1, z1, x2, z2, nx, nz, span] of faces) {
      const a = corner(x1, z1, 0);
      const b = corner(x2, z2, 0);
      const c = corner(x2, z2, h + 1);
      const e = corner(x1, z1, h + 1);
      const U = u0 + span / 12;
      const V = h / 13;
      for (const [v, uv] of [[a, [u0, 0]], [b, [U, 0]], [c, [U, V]], [a, [u0, 0]], [c, [U, V]], [e, [u0, V]]] as [number[], number[]][]) {
        out.pos.push(...v);
        out.nor.push(nx * cos + nz * sin, 0, -nx * sin + nz * cos);
        out.uv.push(...uv);
        out.col.push(tint.r, tint.g, tint.b);
      }
    }
  }

  private gantry(group: THREE.Group, solid: Batch, p: RoadPoint, mat: THREE.Material, width: number, height: number) {
    const edge = this.track.halfWidth + this.track.shoulder;
    for (const side of [-1, 1]) {
      const v = this.point(p, side * (edge + 0.6));
      put(solid, PRIM.cyl, v.x, v.y + 3.9, v.z, 0.35, 7.8, 0.35, "#8a9098");
    }
    const c = this.point(p, 0, p.y + 7.6);
    put(solid, PRIM.box, c.x, c.y, c.z, edge * 2 + 1.4, 0.3, 0.3, "#8a9098", p.heading);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
    sign.position.copy(this.point(p, 2.5, p.y + 8));
    sign.rotation.y = p.heading + Math.PI;
    group.add(sign);
  }

  finishLine(group: THREE.Group, solid: Batch, s: number) {
    const p = { ...this.track.at(s) };
    const hw = this.track.halfWidth;
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 3; j++) {
        const lat = -hw + ((i + 0.5) * hw) / 8;
        const q = this.track.at(s + j * 0.9);
        const v = this.point(q, lat);
        put(solid, PRIM.box, v.x, v.y + 0.025, v.z, hw / 8, 0.01, 0.9, (i + j) % 2 ? "#111111" : "#f4f4f4", q.heading);
      }
    this.gantry(group, solid, p, this.bannerMat, this.track.halfWidth * 2 + 3, 2.1);
  }

  /** Finish gantry for point-to-point events and checkpoint arches. */
  marker(s: number, finish: boolean) {
    const g = new THREE.Group();
    const b = new Batch();
    if (finish) this.finishLine(g, b, s);
    else {
      const p = { ...this.track.at(s) };
      const edge = this.track.halfWidth + 0.8;
      for (const side of [-1, 1]) {
        const v = this.point(p, side * edge);
        put(b, PRIM.cyl, v.x, v.y + 3, v.z, 0.5, 6, 0.5, "#19d3ff");
      }
      const c = this.point(p, 0, p.y + 6);
      put(b, PRIM.box, c.x, c.y, c.z, edge * 2 + 0.5, 0.45, 0.4, "#19d3ff", p.heading);
    }
    g.add(new THREE.Mesh(b.geometry(), finish ? this.solidMat : this.glowMat));
    return g;
  }

  envAt(s: number): EnvId {
    return this.track.at(s).env;
  }
}
