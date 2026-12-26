import * as THREE from "three";
import { REGIONS, REGION_IDS, POIS, type RegionDef, type RegionId } from "../data/world";
import type { Physics, ColliderHandle } from "../physics";
import { buildPoi, type Built } from "./structures";
import { propKinds } from "./props";
import { POOLS, height, noise, regionAt, regionWeights, roadInfo, waterLevel, isInstance, smooth } from "./terrain";

export type Weather = RegionDef["weathers"][number];
export interface Quality { radius: number; shadows: number; density: number; seg: number; pixelRatio: number }
export const QUALITY: Record<"low" | "medium" | "high", Quality> = {
  low: { radius: 2, shadows: 0, density: 0.35, seg: 24, pixelRatio: 0.8 },
  medium: { radius: 3, shadows: 1024, density: 0.7, seg: 32, pixelRatio: 1 },
  high: { radius: 4, shadows: 2048, density: 1, seg: 32, pixelRatio: 1.5 },
};

const CHUNK = 64;

interface Chunk {
  cx: number;
  cz: number;
  near: boolean;
  group: THREE.Group;
  colliders: ColliderHandle[];
  trees: { x: number; z: number; r: number; wood: boolean; harvested: number }[];
}

const waterVert = /* glsl */ `
uniform float time; varying vec3 vW; varying float vWave;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float wave = sin(w.x * 0.22 + time * 1.4) * 0.09 + sin(w.z * 0.31 + time * 1.1) * 0.08 + sin((w.x + w.z) * 0.67 + time * 2.3) * 0.03;
  w.y += wave; vWave = wave; vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const waterFrag = /* glsl */ `
uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 sky; uniform float alpha; uniform float lava;
uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
varying vec3 vW; varying float vWave;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main() {
  vec3 view = normalize(cameraPosition - vW);
  float a = n(vW.xz * 0.35 + vec2(time * 0.35, time * 0.2));
  float b = n(vW.xz * 0.8 - vec2(time * 0.25, -time * 0.3));
  float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 3.0);
  vec3 col = mix(deep, shallow, a * 0.7 + vWave);
  float alphaOut = alpha;
  if (lava > 0.5) {
    float crust = smoothstep(0.45, 0.62, n(vW.xz * 0.18 + time * 0.05) * 0.7 + b * 0.3);
    col = mix(vec3(1.0, 0.55, 0.05) + b * 0.3, vec3(0.16, 0.04, 0.03), crust);
  } else {
    col = mix(col, sky, fres * 0.65);
    col += smoothstep(0.72, 0.95, a * b * 1.7) * 0.55;
    alphaOut = mix(alpha, 0.95, fres);
  }
  float fog = smoothstep(fogNear, fogFar, length(cameraPosition - vW));
  gl_FragColor = vec4(mix(col, fogColor, fog), alphaOut);
}`;

const skyVert = "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }";
const skyFrag = /* glsl */ `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform float night; uniform float flash;
varying vec3 vP;
float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
void main() {
  vec3 d = normalize(vP);
  vec3 col = mix(horizon, top, smoothstep(0.0, 0.55, d.y));
  float s = max(dot(d, sunDir), 0.0);
  col += sunColor * (smoothstep(0.9993, 0.9996, s) + pow(s, 60.0) * 0.35);
  float star = step(0.9975, h(floor(d * 190.0))) * night * step(0.05, d.y);
  col += star * 0.9;
  float m = max(dot(d, normalize(vec3(-0.4, 0.62, -0.65))), 0.0);
  col += vec3(0.75, 0.82, 1.0) * smoothstep(0.9990, 0.9993, m) * night;
  col += vec3(0.5, 0.55, 0.7) * flash;
  gl_FragColor = vec4(col, 1.0);
}`;

const precipVert = /* glsl */ `
uniform float time; uniform vec3 center; uniform float speed; uniform float drift; uniform float size;
attribute float seed;
void main() {
  vec3 p = position;
  p.y = mod(p.y - time * speed * (0.8 + seed * 0.4), 30.0) - 8.0;
  p.x = mod(p.x + sin(time * 0.7 + seed * 20.0) * drift + time * drift - center.x + 30.0, 60.0) - 30.0;
  p.z = mod(p.z - center.z + 30.0, 60.0) - 30.0;
  vec4 mv = viewMatrix * vec4(p + center, 1.0);
  gl_PointSize = min(size * 60.0 / -mv.z, size * 7.0);
  gl_Position = projectionMatrix * mv;
}`;
const precipFrag = /* glsl */ `
uniform vec3 color; uniform float streak; uniform float opacity;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  if (streak > 0.5) { if (abs(c.x) > 0.06) discard; } else if (length(c) > 0.5) discard;
  gl_FragColor = vec4(color, opacity);
}`;

export class World {
  group = new THREE.Group();
  private chunks = new Map<string, Chunk>();
  private built = new Map<string, Built>();
  private queue: { cx: number; cz: number; near: boolean; d: number }[] = [];
  private lastKey = "";
  private propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glowMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x333344 });
  private groundMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private farUniforms = { uCenter: { value: new THREE.Vector2() }, uHalf: { value: 200 } };
  private far!: THREE.Mesh;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xbfd8ff, 0x50402a, 1.1);
  private torch = new THREE.PointLight(0xffb060, 0, 34, 1.4);
  private sky: THREE.Mesh;
  private precip: THREE.Points;
  private waters: THREE.ShaderMaterial[] = [];
  private waterGeo = new THREE.PlaneGeometry(CHUNK, CHUNK, 16, 16).rotateX(-Math.PI / 2);
  private ocean: THREE.Mesh;
  private abyssWater: THREE.ShaderMaterial;
  private lavaMat: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog(0xa9d4e0, 40, 300);
  weather: Weather = "clear";
  private weatherTimer = 40;
  private weatherRegion: RegionId = "verdant";
  flash = 0;
  night = 0;
  region: RegionId = "verdant";
  onThunder: (() => void) | null = null;
  quality: Quality = QUALITY.medium;
  private clock = 0;

  constructor(private scene: THREE.Scene, private physics: Physics) {
    scene.add(this.group);
    scene.fog = this.fog;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.group.add(this.sun, this.sun.target, this.hemi, this.torch);

    const water = (deep: number, shallow: number, alpha: number, lava = 0) => {
      const m = new THREE.ShaderMaterial({ vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: lava > 0, uniforms: { time: { value: 0 }, deep: { value: new THREE.Color(deep) }, shallow: { value: new THREE.Color(shallow) }, sky: { value: new THREE.Color(0x9fd0ff) }, alpha: { value: alpha }, lava: { value: lava }, fogColor: { value: new THREE.Color() }, fogNear: { value: 40 }, fogFar: { value: 300 } } });
      this.waters.push(m);
      return m;
    };
    this.waterMat = water(0x0e4a7a, 0x38c0c8, 0.72);
    this.abyssWater = water(0x0a0418, 0x40207a, 0.85);
    this.lavaMat = water(0x000000, 0x000000, 1, 1);
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 140, 140).rotateX(-Math.PI / 2), this.waterMat);
    this.ocean.frustumCulled = false;
    this.group.add(this.ocean);
    for (const p of POOLS) {
      const len = Math.hypot(p.bx - p.ax, p.bz - p.az);
      const g = new THREE.PlaneGeometry(p.r * 2 + 3, len + p.r * 1.2, 8, Math.max(8, Math.round(len / 4))).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, this.waterMat);
      m.position.set((p.ax + p.bx) / 2, p.level - 0.05, (p.az + p.bz) / 2);
      m.rotation.y = Math.atan2(p.bx - p.ax, p.bz - p.az);
      this.group.add(m);
    }

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color(0xfff0c0) }, night: { value: 0 }, flash: { value: 0 } } }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    this.group.add(this.sky);

    const n = 1400;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 60, Math.random() * 30, (Math.random() - 0.5) * 60], i * 3);
      seed[i] = Math.random();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    pg.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    this.precip = new THREE.Points(pg, new THREE.ShaderMaterial({ vertexShader: precipVert, fragmentShader: precipFrag, transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, speed: { value: 20 }, drift: { value: 0 }, size: { value: 3 }, color: { value: new THREE.Color(0xaaccff) }, streak: { value: 1 }, opacity: { value: 0.5 } } }));
    this.precip.frustumCulled = false;
    this.group.add(this.precip);
    this.buildFar();
  }

  private colorAt(x: number, z: number, h: number, slope: number, out: THREE.Color) {
    const { weights } = regionWeights(x, z);
    let r = 0, g = 0, b = 0;
    const tint = noise(x * 0.06, z * 0.06);
    const rocky = smooth(0.65, 1.15, slope);
    for (let i = 0; i < 7; i++) {
      const w = weights[i];
      if (w < 0.001) continue;
      const c = REGIONS[REGION_IDS[i]].ground;
      out.setHex(c[0]).lerp(tmpColor.setHex(c[1]), smooth(0.25, 0.75, tint));
      if (rocky > 0) out.lerp(tmpColor.setHex(c[2]), rocky);
      r += out.r * w; g += out.g * w; b += out.b * w;
    }
    out.setRGB(r, g, b);
    const road = roadInfo(x, z).d;
    if (road < 8 && z < 600) out.lerp(tmpColor.setHex(0xb99a6a), smooth(8, 3, road) * 0.7);
    if (h < 1.3 && !isInstance(x)) out.lerp(tmpColor.setHex(0xe8d39a), smooth(1.4, 0.5, h) * (h > -4 ? 1 : 0.4));
    out.multiplyScalar(0.93 + noise(x * 0.31, z * 0.31) * 0.14);
    return out;
  }

  private terrainGeometry(x0: number, z0: number, size: number, seg: number, lower: number, skirt: number) {
    const n = seg + 1, step = size / seg;
    const hs = new Float32Array((n + 2) * (n + 2));
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) hs[(j + 1) * (n + 2) + i + 1] = height(x0 + i * step, z0 + j * step);
    const H = (i: number, j: number) => hs[(j + 1) * (n + 2) + i + 1];
    const total = n * n + (skirt ? n * 4 : 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const idx: number[] = [];
    const c = new THREE.Color(), nv = new THREE.Vector3();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, x = x0 + i * step, z = z0 + j * step, h = H(i, j);
      pos.set([x, h - lower, z], k * 3);
      const dx = (H(i + 1, j) - H(i - 1, j)) / (2 * step), dz = (H(i, j + 1) - H(i, j - 1)) / (2 * step);
      nv.set(-dx, 1, -dz).normalize().toArray(nor, k * 3);
      this.colorAt(x, z, h, Math.hypot(dx, dz), c);
      col.set([c.r, c.g, c.b], k * 3);
      if (i < seg && j < seg) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
    const mainCount = idx.length;
    if (skirt) {
      let v = n * n;
      const edge = [(t: number) => t, (t: number) => seg * n + t, (t: number) => t * n, (t: number) => t * n + seg];
      edge.forEach((e, side) => {
        for (let t = 0; t < n; t++, v++) {
          const k = e(t);
          pos.set([pos[k * 3], pos[k * 3 + 1] - skirt, pos[k * 3 + 2]], v * 3);
          nor.set(nor.subarray(k * 3, k * 3 + 3), v * 3);
          col.set(col.subarray(k * 3, k * 3 + 3), v * 3);
          if (t < seg) {
            const a = e(t), b = e(t + 1);
            if (side === 0 || side === 3) idx.push(a, b, v, b, v + 1, v);
            else idx.push(a, v, b, b, v, v + 1);
          }
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    return { geo: g, pos: pos.subarray(0, n * n * 3), idx: idx.slice(0, mainCount) };
  }

  private buildFar() {
    const { geo } = this.terrainGeometry(-1000, -1000, 2000, 180, 2.5, 0);
    this.farMat.onBeforeCompile = (s) => {
      s.uniforms.uCenter = this.farUniforms.uCenter;
      s.uniforms.uHalf = this.farUniforms.uHalf;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vXZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvXZ = position.xz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vXZ; uniform vec2 uCenter; uniform float uHalf;").replace("#include <clipping_planes_fragment>", "if (max(abs(vXZ.x - uCenter.x), abs(vXZ.y - uCenter.y)) < uHalf) discard;\n#include <clipping_planes_fragment>");
    };
    this.far = new THREE.Mesh(geo, this.farMat);
    this.group.add(this.far);
  }

  private buildChunk(cx: number, cz: number, near: boolean): Chunk {
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    const q = this.quality;
    const group = new THREE.Group();
    const chunk: Chunk = { cx, cz, near, group, colliders: [], trees: [] };
    const { geo, pos, idx } = this.terrainGeometry(x0, z0, CHUNK, near ? q.seg : 12, 0, 4);
    const ground = new THREE.Mesh(geo, this.groundMat);
    ground.receiveShadow = true;
    group.add(ground);
    if (near) chunk.colliders.push(this.physics.trimesh(new Float32Array(pos), new Uint32Array(idx)));

    const mx = x0 + CHUNK / 2, mz = z0 + CHUNK / 2;
    let minH = Infinity;
    for (let i = 1; i < pos.length; i += 3) minH = Math.min(minH, pos[i]);
    const region = regionAt(mx, mz);
    if ((region === "ashen" && minH < 10.4) || (region === "abyss" && minH < 1.2)) {
      const w = new THREE.Mesh(this.waterGeo, region === "ashen" ? this.lavaMat : this.abyssWater);
      w.position.set(mx, region === "ashen" ? 10.4 : 1.2, mz);
      group.add(w);
    }

    // deterministic vegetation
    let s = (Math.imul(cx + 1000, 73856093) ^ Math.imul(cz + 1000, 19349663)) >>> 0;
    const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
    const kinds = propKinds();
    const lists = new Map<string, THREE.Matrix4[]>();
    const dummy = new THREE.Object3D();
    const poisHere = POIS.filter((p) => p.x > x0 - 40 && p.x < x0 + CHUNK + 40 && p.z > z0 - 40 && p.z < z0 + CHUNK + 40);
    for (const { kind, density } of REGIONS[region].props) {
      const def = kinds[kind];
      const small = def.radius === 0;
      if (small && !near) continue;
      const count = Math.round(density * (small ? q.density : 1) * (0.6 + rnd() * 0.8));
      for (let i = 0; i < count; i++) {
        const x = x0 + rnd() * CHUNK, z = z0 + rnd() * CHUNK;
        const rot = rnd() * 6.283, sc = def.scale[0] + rnd() * (def.scale[1] - def.scale[0]);
        const h = height(x, z);
        const reg = regionAt(x, z);
        if (reg !== region && !REGIONS[reg].props.some((p) => p.kind === kind)) continue;
        const wl = waterLevel(x, z);
        if (kind === "coral" ? h > 1.5 || h < -7 : h < wl + 0.5) continue;
        if (region === "ashen" && h < 11) continue;
        if (roadInfo(x, z).d < (small ? 4 : 9)) continue;
        if (Math.abs(height(x + 1.5, z) - h) > 1.6 || Math.abs(height(x, z + 1.5) - h) > 1.6) continue;
        let blocked = false;
        for (const p of poisHere) {
          const clear = p.kind === "village" ? 36 : p.kind === "lair" ? 30 : p.kind === "clue" || p.kind.startsWith("node") || p.kind === "chest" || p.kind === "lore" ? 3.5 : 13;
          if (Math.hypot(p.x - x, p.z - z) < clear) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        dummy.position.set(x, h - 0.08, z);
        dummy.rotation.set(0, rot, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        let l = lists.get(kind);
        if (!l) lists.set(kind, (l = []));
        l.push(dummy.matrix.clone());
        if (def.radius > 0) {
          chunk.trees.push({ x, z, r: def.radius * sc, wood: !!def.wood, harvested: 0 });
          if (near) chunk.colliders.push(this.physics.cylinder(x, h + (def.height * sc) / 2, z, (def.height * sc) / 2, def.radius * sc * 0.85));
        }
      }
    }
    if (region === "abyss") {
      const l: THREE.Matrix4[] = [];
      for (let i = 0; i < 6; i++) {
        dummy.position.set(x0 + rnd() * CHUNK, 36 + rnd() * 14, z0 + rnd() * CHUNK);
        dummy.rotation.set(0, rnd() * 6, 0);
        dummy.scale.setScalar(0.8 + rnd() * 1.5);
        dummy.updateMatrix();
        l.push(dummy.matrix.clone());
      }
      lists.set("stalactite", l);
    }
    for (const [kind, matrices] of lists) {
      const def = kinds[kind];
      const mesh = new THREE.InstancedMesh(def.geo, def.emissive ? this.glowMat : this.propMat, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = !!def.shadow && near;
      mesh.receiveShadow = def.radius === 0;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.group.add(group);
    return chunk;
  }

  private dropChunk(key: string) {
    const c = this.chunks.get(key);
    if (!c) return;
    this.group.remove(c.group);
    c.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh && o.geometry !== this.waterGeo) o.geometry.dispose();
    });
    for (const col of c.colliders) this.physics.remove(col);
    this.chunks.delete(key);
  }

  /** Stream terrain chunks and points of interest around a position. */
  stream(x: number, z: number, budget = 1) {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    const R = this.quality.radius;
    const key = `${cx},${cz},${R}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.queue = [];
      const want = new Set<string>();
      if (!isInstance(x)) {
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
          const k = `${cx + dx},${cz + dz}`;
          want.add(k);
          const near = Math.max(Math.abs(dx), Math.abs(dz)) <= 1;
          const have = this.chunks.get(k);
          if (!have || have.near !== near) this.queue.push({ cx: cx + dx, cz: cz + dz, near, d: dx * dx + dz * dz });
        }
      }
      for (const k of this.chunks.keys()) if (!want.has(k)) this.dropChunk(k);
      this.queue.sort((a, b) => a.d - b.d);
    }
    for (let i = 0; i < budget && this.queue.length; i++) {
      const q = this.queue.shift()!;
      this.dropChunk(`${q.cx},${q.cz}`);
      this.chunks.set(`${q.cx},${q.cz}`, this.buildChunk(q.cx, q.cz, q.near));
    }
    // the far backdrop is hidden exactly under the fully loaded square
    this.far.visible = !isInstance(x);
    this.farUniforms.uCenter.value.set(cx * CHUNK + CHUNK / 2, cz * CHUNK + CHUNK / 2);
    this.farUniforms.uHalf.value = this.queue.length > 6 ? 0 : (R + 0.5) * CHUNK - 1;
  }

  streamPois(x: number, z: number, onBuild: (b: Built) => void) {
    let made = 0;
    for (const p of POIS) {
      const d = Math.abs(p.x - x) + Math.abs(p.z - z);
      const has = this.built.get(p.id);
      if (!has && d < 210 && made < 3) {
        const b = buildPoi(p, this.physics);
        this.group.add(b.group);
        this.built.set(p.id, b);
        onBuild(b);
        made++;
      } else if (has && d > 260) this.dropPoi(p.id);
    }
  }
  private dropPoi(id: string) {
    const b = this.built.get(id);
    if (!b) return;
    this.group.remove(b.group);
    for (const c of b.colliders) this.physics.remove(c);
    this.built.delete(id);
  }
  get structures() {
    return this.built.values();
  }
  structure(id: string) {
    return this.built.get(id);
  }
  get pending() {
    return this.queue.length;
  }
  get loadedChunks() {
    return this.chunks.size;
  }

  harvestTree(x: number, z: number, reach: number, now: number) {
    for (const c of this.chunks.values()) {
      if (!c.near) continue;
      for (const t of c.trees) {
        if (t.wood && now - t.harvested > 60 && Math.hypot(t.x - x, t.z - z) < reach + t.r) {
          t.harvested = now;
          return t;
        }
      }
    }
    return null;
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.sun.castShadow = q.shadows > 0;
    if (q.shadows) {
      this.sun.shadow.mapSize.set(q.shadows, q.shadows);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      const c = this.sun.shadow.camera;
      c.left = c.bottom = -38;
      c.right = c.top = 38;
      c.near = 1;
      c.far = 160;
      c.updateProjectionMatrix();
    }
    for (const k of [...this.chunks.keys()]) this.dropChunk(k);
    this.lastKey = "";
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.Vector3, time: number) {
    this.clock += dt;
    const t = this.clock;
    const instance = isInstance(player.x);
    const region = instance ? this.region : regionAt(player.x, player.z);
    this.region = region;
    const def = REGIONS[region];

    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0 || region !== this.weatherRegion) {
      this.weatherRegion = region;
      this.weatherTimer = 70 + Math.random() * 80;
      this.weather = def.weathers[Math.floor(Math.random() * def.weathers.length)];
    }

    // day / night
    const sunA = ((time - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(sunA);
    const day = region === "abyss" ? 0.45 : smooth(-0.18, 0.3, elev);
    this.night = 1 - smooth(-0.18, 0.3, elev);
    const dim = this.weather === "storm" ? 0.55 : this.weather === "rain" || this.weather === "fog" ? 0.75 : 1;

    this.flash = Math.max(0, this.flash - dt * 3.5);
    if (this.weather === "storm" && !instance && Math.random() < dt * 0.12) {
      this.flash = 1;
      this.onThunder?.();
    }

    const k = 1 - Math.exp(-dt * 1.5);
    const sky = tmpColor.setHex(def.sky).multiplyScalar(dim);
    const horizon = new THREE.Color(def.fog).multiplyScalar(dim);
    horizon.lerp(new THREE.Color(0x151a36), (1 - day) * (region === "abyss" ? 0.5 : 0.88));
    sky.lerp(new THREE.Color(0x080c22), (1 - day) * (region === "abyss" ? 0.5 : 0.93));
    const dusk = region === "abyss" ? 0 : Math.max(0, 1 - Math.abs(elev) * 4);
    horizon.lerp(new THREE.Color(0xff8a55), dusk * 0.55 * dim);
    const underground = player.x < -2500;
    if (underground) {
      sky.setHex(0x05040a);
      horizon.setHex(0x0c0916);
    }
    this.torch.intensity = underground ? 26 : 0;
    this.torch.position.set(player.x, player.y + 4.5, player.z);

    const su = (this.sky.material as THREE.ShaderMaterial).uniforms;
    su.top.value.lerp(sky, k);
    su.horizon.value.lerp(horizon, k);
    const sunDir = new THREE.Vector3(Math.cos(sunA), elev, 0.35).normalize();
    su.sunDir.value.copy(sunDir);
    su.night.value = this.night;
    su.flash.value = this.flash;
    (su.sunColor.value as THREE.Color).setHex(dim < 0.9 ? 0x333333 : 0xfff0c0).multiplyScalar(day);
    this.sky.position.copy(camera);

    this.fog.color.lerp(horizon, k);
    const q = this.quality.radius;
    const farTarget = instance ? 150 : Math.min(def.fogFar, 110 + q * 80) * (this.weather === "fog" ? 0.45 : this.weather === "storm" || this.weather === "snow" || this.weather === "ash" ? 0.7 : 1);
    this.fog.far += (farTarget - this.fog.far) * k;
    this.fog.near = this.fog.far * 0.2;
    this.scene.background = this.fog.color;

    const lightDir = elev > -0.05 ? sunDir.clone() : new THREE.Vector3(-0.4, 0.62, -0.65);
    if (lightDir.y < 0.25) lightDir.y = 0.25;
    lightDir.normalize();
    this.sun.position.copy(player).addScaledVector(lightDir, 70);
    this.sun.target.position.copy(player);
    const moon = elev > -0.05 ? 1 : 0.45;
    this.sun.color.lerp(tmpColor.setHex(elev > -0.05 ? def.light : 0x8aa0ff), k);
    if (elev > -0.05 && dusk > 0.2) this.sun.color.lerp(tmpColor.setHex(0xff9a60), k);
    this.sun.intensity = def.lightIntensity * dim * (region === "abyss" ? 0.8 : moon * (0.35 + 0.65 * Math.max(day, 0.35))) + this.flash * 2;
    this.hemi.intensity = (region === "abyss" || region === "shadow" ? 0.85 : 0.6 + day * 0.6) + this.flash;
    this.hemi.color.setHex(region === "abyss" ? 0x8a6ad8 : day > 0.5 ? 0xcfe4ff : 0x6a7ac0);
    this.hemi.groundColor.setHex(region === "ashen" ? 0x702a18 : 0x5a4a38);

    for (const w of this.waters) {
      w.uniforms.time.value = t;
      w.uniforms.fogColor.value.copy(this.fog.color);
      w.uniforms.fogNear.value = this.fog.near;
      w.uniforms.fogFar.value = this.fog.far;
      w.uniforms.sky.value.copy(su.horizon.value);
    }
    this.ocean.visible = !instance && region !== "ashen" && region !== "abyss" && region !== "celestial" && region !== "frost";
    this.ocean.position.set(Math.round(player.x / 10) * 10, 0, Math.round(player.z / 10) * 10);

    const pu = (this.precip.material as THREE.ShaderMaterial).uniforms;
    const w = this.weather;
    this.precip.visible = !instance && (w === "rain" || w === "storm" || w === "snow" || w === "ash" || w === "wind");
    pu.time.value = t;
    pu.center.value.copy(camera);
    if (w === "rain" || w === "storm") {
      pu.speed.value = 26; pu.drift.value = w === "storm" ? 2 : 0.3; pu.size.value = 5; pu.streak.value = 1; pu.opacity.value = 0.32; pu.color.value.setHex(0xbcd4ff);
    } else if (w === "snow") {
      pu.speed.value = 2.4; pu.drift.value = 1.4; pu.size.value = 1.4; pu.streak.value = 0; pu.opacity.value = 0.85; pu.color.value.setHex(0xffffff);
    } else if (w === "ash") {
      pu.speed.value = -1; pu.drift.value = 1; pu.size.value = 1.6; pu.streak.value = 0; pu.opacity.value = 0.8; pu.color.value.setHex(0xff8a40);
    } else {
      pu.speed.value = 0.6; pu.drift.value = 7; pu.size.value = 2; pu.streak.value = 0; pu.opacity.value = 0.6; pu.color.value.setHex(0xd8f0c0);
    }

    for (const b of this.built.values()) b.update?.(t, dt);
  }

  dispose() {
    for (const k of [...this.chunks.keys()]) this.dropChunk(k);
    for (const k of [...this.built.keys()]) this.dropPoi(k);
    this.far.geometry.dispose();
    this.ocean.geometry.dispose();
    this.waterGeo.dispose();
    this.waters.forEach((m) => m.dispose());
    this.propMat.dispose();
    this.glowMat.dispose();
    this.groundMat.dispose();
    this.farMat.dispose();
    this.sun.shadow.map?.dispose();
    this.scene.remove(this.group);
    this.scene.fog = null;
  }
}
const tmpColor = new THREE.Color();
