import * as THREE from "three";

/** Accumulates many tiny primitives into one vertex-coloured geometry (= one draw call). */
export class Batch {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];

  add(template: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color) {
    const p = template.attributes.position;
    const n = template.attributes.normal;
    nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      this.col.push(color.r, color.g, color.b);
    }
  }

  /** flat shaded triangle */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    e1.cross(e2).normalize();
    for (const p of [a, b, c]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(e1.x, e1.y, e1.z);
      this.col.push(color.r, color.g, color.b);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color) {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }

  get empty() {
    return this.pos.length === 0;
  }
}

const v = new THREE.Vector3();
const e1 = new THREE.Vector3();
const e2 = new THREE.Vector3();
const nm = new THREE.Matrix3();

const flat = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

export const PRIM = {
  box: flat(new THREE.BoxGeometry(1, 1, 1)),
  cyl: flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 8)),
  cone: flat(new THREE.ConeGeometry(0.5, 1, 7)),
  ball: flat(new THREE.IcosahedronGeometry(0.5, 1)),
  rock: flat(new THREE.DodecahedronGeometry(0.5, 0)),
};

const mtx = new THREE.Matrix4();
const q = new THREE.Quaternion();
const eu = new THREE.Euler();
const sc = new THREE.Vector3();
const tr = new THREE.Vector3();
const colorCache = new Map<string, THREE.Color>();
export const color = (hex: string) => {
  let c = colorCache.get(hex);
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)));
  return c;
};

export function put(b: Batch, prim: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: string | THREE.Color, ry = 0, rx = 0, rz = 0) {
  eu.set(rx, ry, rz, "YXZ");
  q.setFromEuler(eu);
  mtx.compose(tr.set(x, y, z), q, sc.set(sx, sy, sz));
  b.add(prim, mtx, typeof hex === "string" ? color(hex) : hex);
}
