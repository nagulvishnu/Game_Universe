import * as THREE from "three";

export const uniforms = {
  time: { value: 0 },
  wind: { value: 0.4 },
  wet: { value: 0 },
  snow: { value: 0 },
  seasonTint: { value: new THREE.Color(1, 1, 1) },
};

/**
 * Season hook shared by terrain and foliage: tints vertex colours by the current
 * season and whitens up-facing surfaces by the snow cover amount.
 */
function seasonHooks(shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) {
  shader.uniforms.uSeasonTint = uniforms.seasonTint;
  shader.uniforms.uSnow = uniforms.snow;
  shader.vertexShader = "varying float vUp;\n" + shader.vertexShader.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
      vec3 seasonNormal = objectNormal;
      #ifdef USE_INSTANCING
        seasonNormal = mat3(instanceMatrix) * seasonNormal;
      #endif
      vUp = normalize(mat3(modelMatrix) * seasonNormal).y;`,
  );
  shader.fragmentShader = "uniform vec3 uSeasonTint;\nuniform float uSnow;\nvarying float vUp;\n" + shader.fragmentShader.replace(
    "#include <color_fragment>",
    `#include <color_fragment>
      diffuseColor.rgb *= uSeasonTint;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), smoothstep(0.45, 0.8, vUp) * clamp(uSnow, 0.0, 1.0));`,
  );
}

/** Vertex-coloured toon material that follows the seasons (used for terrain). */
export function seasonalToon(params: THREE.MeshToonMaterialParameters = {}) {
  const material = toon(params);
  material.onBeforeCompile = (shader) => seasonHooks(shader);
  material.customProgramCacheKey = () => "season";
  return material;
}

let gradient: THREE.DataTexture | null = null;
function gradientMap() {
  if (!gradient) {
    const data = new Uint8Array([110, 110, 185, 255, 255]);
    gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export function toon(params: THREE.MeshToonMaterialParameters = {}) {
  return new THREE.MeshToonMaterial({ gradientMap: gradientMap(), ...params });
}

const cache = new Map<string, THREE.MeshToonMaterial>();
export function flat(color: number, emissive = 0): THREE.MeshToonMaterial {
  const key = `${color}:${emissive}`;
  let m = cache.get(key);
  if (!m) {
    m = toon({ color, emissive: emissive ? color : 0, emissiveIntensity: emissive });
    cache.set(key, m);
  }
  return m;
}

/** Vertex-coloured toon material with wind sway driven by the `sway` attribute. */
export function windMaterial(extra: THREE.MeshToonMaterialParameters = {}) {
  const material = toon({ vertexColors: true, ...extra });
  material.onBeforeCompile = (shader) => {
    seasonHooks(shader);
    shader.uniforms.uTime = uniforms.time;
    shader.uniforms.uWind = uniforms.wind;
    shader.vertexShader = "attribute float sway;\nuniform float uTime;\nuniform float uWind;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float ph = uTime * 1.7 + ip.x * 0.11 + ip.z * 0.13 + position.y * 0.4;
      transformed.x += sin(ph) * sway * uWind * 0.45;
      transformed.z += cos(ph * 0.8) * sway * uWind * 0.3;`,
    );
  };
  material.customProgramCacheKey = () => "wind";
  return material;
}

export interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number] | number;
  sway?: number;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

/** Merge coloured primitives into one non-indexed geometry (one draw call). */
export function merge(parts: Part[]): THREE.BufferGeometry {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], sway: number[] = [];
  const color = new THREE.Color();
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    const s = part.scale ?? 1;
    tmpQuat.setFromEuler(tmpEuler.set(...(part.rot ?? [0, 0, 0])));
    tmpMatrix.compose(
      new THREE.Vector3(...(part.pos ?? [0, 0, 0])),
      tmpQuat,
      typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
    );
    g.applyMatrix4(tmpMatrix);
    color.setHex(part.color);
    const p = g.attributes.position, nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i));
      colors.push(color.r, color.g, color.b);
      sway.push(part.sway ?? 0);
    }
    g.dispose();
    part.geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  out.setAttribute("sway", new THREE.Float32BufferAttribute(sway, 1));
  out.computeBoundingSphere();
  return out;
}

export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const cyl = (top: number, bottom: number, h: number, seg = 7) => new THREE.CylinderGeometry(top, bottom, h, seg);
export const cone = (r: number, h: number, seg = 7) => new THREE.ConeGeometry(r, h, seg);
export const ball = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
export const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, pos?: [number, number, number], parent?: THREE.Object3D) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  m.castShadow = true;
  parent?.add(m);
  return m;
}

const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x1b1526, side: THREE.BackSide });
outlineMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normalize(normal) * 0.016;");
};

/** Inked anime silhouette using the inverted-hull technique. */
export function addOutlines(root: THREE.Object3D) {
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !o.userData.noOutline) targets.push(o);
  });
  for (const t of targets) {
    const hull = new THREE.Mesh(t.geometry, outlineMaterial);
    hull.userData.noOutline = true;
    t.add(hull);
  }
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      if (o.userData.ownMaterial) (o.material as THREE.Material).dispose();
    }
  });
}

/**
 * Collapse the static parts of each joint into one vertex-coloured mesh, which
 * cuts character draw calls by more than half. Animated parts set userData.keep.
 */
export function bake(root: THREE.Object3D, material: THREE.Material) {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => { if (!(o instanceof THREE.Mesh)) groups.push(o); });
  for (const group of groups) {
    const parts = group.children.filter(
      (c): c is THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial> =>
        c instanceof THREE.Mesh && !c.children.length && !c.userData.keep && !c.userData.noOutline &&
        c.material instanceof THREE.MeshToonMaterial && !c.material.transparent && c.material.side === THREE.FrontSide && c.material.emissive.getHex() === 0,
    );
    if (parts.length < 2) continue;
    const merged = merge(parts.map((p) => {
      p.updateMatrix();
      p.geometry.applyMatrix4(p.matrix);
      group.remove(p);
      return { geo: p.geometry, color: p.material.color.getHex() };
    }));
    const out = new THREE.Mesh(merged, material);
    out.castShadow = true;
    group.add(out);
  }
}

let dotTexture: THREE.DataTexture | null = null;
/** Soft round sprite so particles never show as squares. */
export function dot() {
  if (!dotTexture) {
    const size = 32, data = new Uint8Array(size * size * 4).fill(255);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
        data[(y * size + x) * 4 + 3] = Math.max(0, Math.min(1, (1 - d) * 2.2)) * 255;
      }
    dotTexture = new THREE.DataTexture(data, size, size);
    dotTexture.needsUpdate = true;
  }
  return dotTexture;
}
