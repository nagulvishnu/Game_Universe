import { useMemo } from "react";
import * as THREE from "three";

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cone: new THREE.ConeGeometry(0.5, 1, 10),
  torus: new THREE.TorusGeometry(0.5, 0.035, 6, 36),
  torusFat: new THREE.TorusGeometry(0.5, 0.11, 8, 24),
  arch: new THREE.TorusGeometry(0.5, 0.018, 6, 40, Math.PI),
  octa: new THREE.OctahedronGeometry(0.5),
  sphere: new THREE.SphereGeometry(0.5, 14, 10),
};

export const MAT = {
  solid: new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.42 }),
  glow: new THREE.MeshBasicMaterial({ toneMapped: false }),
  ghost: new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
};

const cache = new Map<string, THREE.Color>();
const col = (c: string) => {
  let v = cache.get(c);
  if (!v) cache.set(c, (v = new THREE.Color(c)));
  return v;
};

const dummy = new THREE.Object3D();
const tmp = new THREE.Color();

/** A fixed-capacity instanced mesh that is refilled every frame (object pool). */
export class Batch {
  mesh: THREE.InstancedMesh;
  n = 0;
  cap: number;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, tmp.set("#ffffff"));
    this.mesh.count = 0;
  }
  begin() {
    this.n = 0;
  }
  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, k = 1, rx = 0, ry = 0, rz = 0) {
    if (this.n >= this.cap) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(this.n, dummy.matrix);
    this.mesh.setColorAt(this.n, tmp.copy(col(color)).multiplyScalar(k));
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export function useBatch(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number) {
  return useMemo(() => new Batch(geo, mat, cap), [geo, mat, cap]);
}
