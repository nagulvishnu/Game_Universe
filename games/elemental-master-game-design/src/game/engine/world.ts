import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { REGIONS, POIS, CELESTIAL_ISLANDS, type RegionId, type Weather, type Poi } from "../data/world";
import { height, surface, colorAt, regionAt, lavaAt, roadDist, noise, rng, inCelestial, instance, INSTANCE_X } from "./worldgen";
import { settings } from "../state/settings";

type Part = [THREE.BufferGeometry, number, number?, number?, number?, number?, number?, number?, number?, number?, number?];
const tmpC = new THREE.Color();
export function compose(parts: Part[]) {
  const list = parts.map(([g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1]) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    c.deleteAttribute("uv");
    c.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
    tmpC.setHex(color);
    const n = c.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b; }
    c.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.dispose();
    return c;
  });
  const out = mergeGeometries(list)!;
  list.forEach((g) => g.dispose());
  return out;
}
const cyl = (a: number, b: number, h: number, s = 6) => new THREE.CylinderGeometry(a, b, h, s);
const cone = (r: number, h: number, s = 6) => new THREE.ConeGeometry(r, h, s);
const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/* Vegetation & scenery templates */
const T: Record<string, () => THREE.BufferGeometry> = {
  oak: () => compose([[cyl(0.3, 0.5, 3.4), 0x6a4a30, 0, 1.7], [ico(2.1), 0x3f8f3a, 0, 4.4], [ico(1.5), 0x56a844, 1.4, 3.7, 0.5], [ico(1.4), 0x347c34, -1.3, 3.9, -0.4], [ico(1.2), 0x63b84a, 0.1, 5.8, 0.2]]),
  pine: () => compose([[cyl(0.2, 0.36, 2.2), 0x5a3e28, 0, 1.1], [cone(1.9, 2.6), 0x2f6e3e, 0, 2.8], [cone(1.5, 2.3), 0x3a7e46, 0, 4.1], [cone(1.0, 2), 0x4a9050, 0, 5.3]]),
  giant: () => compose([[cyl(1.1, 2.1, 13, 8), 0x5c402a, 0, 6.5], [ico(5.5), 0x2f7a3a, 0, 15], [ico(4), 0x4a9a44, 3.8, 13, 1], [ico(4), 0x388a3a, -3.6, 13.5, -1.5]]),
  bush: () => compose([[ico(0.8), 0x4a9440, 0, 0.5], [ico(0.55), 0x62ac48, 0.6, 0.4, 0.3], [ico(0.5), 0x3c8038, -0.55, 0.35, -0.2]]),
  grass: () => compose([[cone(0.07, 0.7, 3), 0x72bc48, 0, 0.3], [cone(0.06, 0.55, 3), 0x8ad056, 0.2, 0.24, 0.1, 0, 0, -0.3], [cone(0.06, 0.5, 3), 0x5ca440, -0.18, 0.2, -0.08, 0, 0, 0.35]]),
  flower: () => compose([[cyl(0.02, 0.02, 0.4, 4), 0x5ca440, 0, 0.2], [ico(0.11), 0xffd0f0, 0, 0.44], [ico(0.09), 0xfff080, 0.25, 0.32, 0.1], [ico(0.09), 0xa0c8ff, -0.2, 0.3, -0.15]]),
  rock: () => compose([[ico(1), 0x8a8478, 0, 0.4, 0, 0.3, 0.7, 0.1, 1.2, 0.8, 1], [ico(0.5), 0x767064, 0.9, 0.2, 0.4]]),
  palm: () => compose([[cyl(0.2, 0.34, 2.6), 0x9a7a4a, 0.1, 1.3, 0, 0, 0, -0.08], [cyl(0.16, 0.2, 2.4), 0xa8864e, 0.45, 3.6, 0, 0, 0, -0.22], [cone(0.35, 2.6, 4), 0x3fa45a, 1.9, 4.6, 0, 0, 0, -1.9], [cone(0.35, 2.6, 4), 0x48b060, -0.5, 4.7, 0.7, 0.7, 0, 1.7], [cone(0.35, 2.6, 4), 0x379a52, 0.3, 4.7, -1.1, -1.8, 0, 0], [ico(0.22), 0x7a4a20, 0.75, 4.6]]),
  coralr: () => compose([[cone(0.25, 1.4, 5), 0xff7a8a, 0, 0.6], [cone(0.2, 1, 5), 0xffa060, 0.4, 0.4, 0.2, 0, 0, -0.6], [cone(0.18, 0.9, 5), 0xc070e0, -0.35, 0.4, -0.2, 0, 0, 0.6]]),
  dead: () => compose([[cyl(0.16, 0.4, 3.6), 0x2e2624, 0, 1.8], [cyl(0.05, 0.14, 1.8), 0x2e2624, 0.7, 3.2, 0, 0, 0, -0.9], [cyl(0.04, 0.12, 1.5), 0x2e2624, -0.6, 2.6, 0.2, 0.3, 0, 1], [cyl(0.03, 0.08, 1.1), 0x2e2624, 0.1, 3.9, -0.3, -0.6]]),
  basalt: () => compose([[cyl(0.7, 0.85, 3, 5), 0x2a2426, 0, 1.4], [cyl(0.5, 0.6, 2.1, 5), 0x342c2c, 0.9, 1, 0.3], [cyl(0.4, 0.5, 1.3, 5), 0x3c2e2a, -0.7, 0.6, -0.4]]),
  grave: () => compose([[box(0.9, 1.2, 0.22), 0x7a7888, 0, 0.6], [cyl(0.45, 0.45, 0.22, 10), 0x7a7888, 0, 1.2, 0, Math.PI / 2], [box(0.12, 0.9, 0.12), 0x5a5868, 1.3, 0.45, 0.4], [box(0.55, 0.12, 0.12), 0x5a5868, 1.3, 0.65, 0.4]]),
  snowpine: () => compose([[cyl(0.2, 0.36, 2), 0x4a382c, 0, 1], [cone(1.9, 2.4), 0x3a6a68, 0, 2.6], [cone(1.35, 1.4), 0xf4faff, 0, 3.55], [cone(1.4, 2.1), 0x44787a, 0, 4], [cone(0.9, 1.5), 0xf4faff, 0, 5]]),
  icicle: () => compose([[cone(0.55, 2.8, 5), 0xbfeaff, 0, 1.2], [cone(0.4, 1.8, 5), 0xdcf6ff, 0.6, 0.7, 0.2, 0, 0, -0.35], [cone(0.35, 1.4, 5), 0xa0d8f8, -0.55, 0.6, -0.2, 0, 0, 0.4]]),
  mushroom: () => compose([[cyl(0.14, 0.24, 1.5), 0xc8c0d8, 0, 0.75], [cone(1, 0.55, 9), 0x40e0c0, 0, 1.65], [cyl(0.08, 0.12, 0.8), 0xc8c0d8, 0.75, 0.4, 0.3], [cone(0.45, 0.3, 8), 0xb060ff, 0.75, 0.9, 0.3]]),
  pillar: () => compose([[box(1.3, 0.4, 1.3), 0x9a94a0, 0, 0.2], [cyl(0.45, 0.5, 3.4, 8), 0xb0aab4, 0, 2], [box(1.1, 0.35, 1.1), 0x9a94a0, 0.05, 3.85, 0, 0, 0.3, 0.08]]),
  cherry: () => compose([[cyl(0.2, 0.38, 2.6), 0x7a5a50, 0, 1.3], [ico(1.7), 0xffb8d8, 0, 3.5], [ico(1.2), 0xffd0e8, 1.1, 3.1, 0.3], [ico(1.1), 0xf8a0c8, -1.1, 3.3, -0.3]]),
};
const TREE_SETS: Record<RegionId, { list: [string, number, number][]; density: number; grass: number }> = {
  verdant: { list: [["oak", 0.42, 0.7], ["pine", 0.22, 0.6], ["giant", 0.025, 1.8], ["bush", 0.18, 0], ["rock", 0.08, 1], ["pillar", 0.015, 0.7]], density: 46, grass: 260 },
  tidemark: { list: [["palm", 0.4, 0.45], ["rock", 0.25, 1], ["bush", 0.2, 0], ["coralr", 0.15, 0]], density: 22, grass: 90 },
  ashen: { list: [["basalt", 0.4, 1], ["dead", 0.25, 0.4], ["rock", 0.35, 1]], density: 24, grass: 0 },
  shadowfall: { list: [["dead", 0.45, 0.45], ["grave", 0.18, 0.5], ["pine", 0.2, 0.6], ["pillar", 0.05, 0.7], ["rock", 0.12, 1]], density: 34, grass: 60 },
  celestial: { list: [["cherry", 0.55, 0.55], ["pillar", 0.12, 0.7], ["bush", 0.33, 0]], density: 14, grass: 180 },
  frostveil: { list: [["snowpine", 0.6, 0.6], ["icicle", 0.2, 0.7], ["rock", 0.2, 1]], density: 30, grass: 0 },
  abyss: { list: [["mushroom", 0.4, 0.4], ["pillar", 0.2, 0.7], ["rock", 0.25, 1], ["icicle", 0.15, 0.7]], density: 24, grass: 40 },
};

export type PropKind = "herb" | "moonbloom" | "iron" | "emberstone" | "frostcrystal" | "voidessence" | "skyshard" | "wood" | "mythril" | "rock" | "bush" | "corrupt" | "crate";
export interface Prop { id: string; kind: PropKind; x: number; y: number; z: number; r: number; mesh: THREE.Object3D; alive: boolean; burning: number; vx: number; vz: number; chunk: string }
const NODE_SETS: Record<RegionId, PropKind[]> = {
  verdant: ["herb", "herb", "moonbloom", "wood", "iron", "rock", "bush", "bush", "corrupt"],
  tidemark: ["herb", "iron", "wood", "rock", "crate", "crate"],
  ashen: ["emberstone", "iron", "iron", "rock", "rock", "mythril"],
  shadowfall: ["voidessence", "moonbloom", "bush", "corrupt", "corrupt", "rock"],
  celestial: ["skyshard", "skyshard", "moonbloom", "herb", "crate"],
  frostveil: ["frostcrystal", "frostcrystal", "iron", "rock", "wood", "mythril"],
  abyss: ["voidessence", "mythril", "corrupt", "rock", "moonbloom"],
};
const NODE_COLOR: Record<PropKind, number> = { herb: 0x8aff60, moonbloom: 0xffa0f0, iron: 0xb0b8c8, emberstone: 0xff7a20, frostcrystal: 0x90e8ff, voidessence: 0xb050ff, skyshard: 0x80d0ff, wood: 0x9a6a3a, mythril: 0xd0fff0, rock: 0x948a78, bush: 0x8a8a30, corrupt: 0x8a2ab0, crate: 0xa87840 };

interface Chunk { group: THREE.Group; lod: number; colliders: [number, number, number][]; props: Prop[]; grass?: THREE.InstancedMesh }
export interface Collider { x: number; z: number; r: number }
const CS = 64;

export class World {
  chunks = new Map<string, Chunk>();
  props: Prop[] = [];
  private statics: { group: THREE.Group; x: number; z: number }[] = [];
  private staticCols: Collider[] = [];
  private harvested = new Map<string, number>();
  private templates = new Map<string, THREE.BufferGeometry>();
  private terrainMat: THREE.MeshLambertMaterial;
  private vegMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private water: THREE.Mesh;
  private sky: THREE.Mesh;
  private skyU = { top: { value: new THREE.Color(0x5090e0) }, bot: { value: new THREE.Color(0xc0e0ff) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 } };
  private waterU = { t: { value: 0 }, fogColor: { value: new THREE.Color() }, fogFar: { value: 300 }, light: { value: 1 } };
  sun = new THREE.DirectionalLight(0xfff0d8, 2);
  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6a5a48, 1.1);
  fog = new THREE.Fog(0xbfe4d8, 60, 260);
  private weatherPts: THREE.Points;
  weather: Weather = "clear";
  private weatherT = 20;
  private flash = 0;
  private instanceGroup: THREE.Group | null = null;
  private portalMats: THREE.MeshBasicMaterial[] = [];
  private t = 0;
  onThunder: () => void = () => {};
  private skyDeco: THREE.Object3D[] = [];
  private roof: THREE.Object3D | null = null;

  constructor(private scene: THREE.Scene) {
    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.terrainMat.onBeforeCompile = (s) => {
      s.vertexShader = "attribute float glow;\nvarying float vGlow;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vGlow = glow;");
      s.fragmentShader = "varying float vGlow;\n" + s.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vGlow * 1.3;");
    };
    scene.fog = this.fog;
    scene.add(this.hemi, this.sun, this.sun.target);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -40;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 40;
    this.sun.shadow.camera.far = 160; this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 14), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform vec3 sunDir; uniform float night; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5); }
        void main(){ float y = max(vP.y,0.); vec3 c = mix(bot, top, pow(y,.55));
          float s = max(dot(vP,sunDir),0.); c += vec3(1.,.85,.6)*(pow(s,600.)*2. + pow(s,12.)*.18)*(1.-night);
          c += vec3(.8,.85,1.)*pow(max(dot(vP,-sunDir),0.),900.)*night;
          c += vec3(step(.997, h(floor(vP*160.))))*night*y;
          gl_FragColor = vec4(c,1.); }`,
    }));
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; scene.add(this.sky);

    const wg = new THREE.PlaneGeometry(1000, 1000, 120, 120); wg.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(wg, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, uniforms: this.waterU,
      vertexShader: "uniform float t; varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix*vec4(position,1.); w.y += sin(w.x*.14+t*1.4)*.1 + cos(w.z*.18+t*1.1)*.1; vW=w.xyz; vec4 mv = viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }",
      fragmentShader: `uniform float t; uniform vec3 fogColor; uniform float fogFar; uniform float light; varying vec3 vW; varying float vD;
        void main(){ float a = sin(vW.x*.55+t*1.7+sin(vW.z*.3+t))*sin(vW.z*.6-t*1.3+sin(vW.x*.25));
          vec3 c = mix(vec3(.07,.36,.55), vec3(.18,.62,.72), .5+.5*a);
          c += vec3(.7)*smoothstep(.86,1.,a)*.6; c *= light;
          c = mix(c, fogColor, smoothstep(fogFar*.3, fogFar, vD));
          gl_FragColor = vec4(c,.76); }`,
    }));
    scene.add(this.water);

    const wp = new Float32Array(1500 * 3);
    for (let i = 0; i < wp.length; i += 3) { wp[i] = (Math.random() - 0.5) * 60; wp[i + 1] = Math.random() * 30; wp[i + 2] = (Math.random() - 0.5) * 60; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(wp, 3));
    this.weatherPts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.7, depthWrite: false }));
    this.weatherPts.frustumCulled = false; scene.add(this.weatherPts);
    this.buildStatics();
  }

  private template(name: string) { let g = this.templates.get(name); if (!g) { g = T[name](); this.templates.set(name, g); } return g; }

  /* ── Collision ── */
  collide(p: THREE.Vector3, r: number) {
    const push = (cx: number, cz: number, cr: number) => {
      const dx = p.x - cx, dz = p.z - cz, m = r + cr, d2 = dx * dx + dz * dz;
      if (d2 < m * m && d2 > 1e-6) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * m; p.z = cz + (dz / d) * m; }
    };
    if (p.x > 2000) return;
    const kx = Math.floor(p.x / CS), kz = Math.floor(p.z / CS);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const c = this.chunks.get(`${kx + i},${kz + j}`); if (!c) continue;
      for (const [x, z, cr] of c.colliders) if (Math.abs(p.x - x) < 6 && Math.abs(p.z - z) < 6) push(x, z, cr);
    }
    for (const s of this.staticCols) if (Math.abs(p.x - s.x) < 8 && Math.abs(p.z - s.z) < 8) push(s.x, s.z, s.r);
  }

  /** True when a building or large structure would hide the camera. */
  blocksCamera(x: number, z: number) {
    for (const s of this.staticCols) if (s.r > 1.5 && Math.abs(x - s.x) < s.r && Math.abs(z - s.z) < s.r) return true;
    return false;
  }

  /* ── Chunk streaming ── */
  private buildChunk(cx: number, cz: number, lod: number): Chunk {
    const group = new THREE.Group();
    const res = lod === 0 ? 32 : 10;
    const g = new THREE.PlaneGeometry(CS, CS, res, res); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3), glow = new Float32Array(pos.count);
    const ox = cx * CS + CS / 2, oz = cz * CS + CS / 2;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + ox, z = pos.getZ(i) + oz, h = height(x, z);
      const slope = Math.max(Math.abs(height(x + 1.5, z) - h), Math.abs(height(x, z + 1.5) - h)) / 1.5;
      pos.setY(i, h - (lavaAt(x, z) ? 0.2 : 0));
      glow[i] = colorAt(x, z, h, slope, c);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("glow", new THREE.BufferAttribute(glow, 1));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, this.terrainMat); mesh.position.set(ox, 0, oz); mesh.receiveShadow = true;
    group.add(mesh);

    const chunk: Chunk = { group, lod, colliders: [], props: [] };
    const rand = rng(cx * 7349 + cz * 9151 + 17);
    const region = regionAt(ox, oz);
    const set = TREE_SETS[region];
    const low = settings.preset === "performance" || settings.preset === "low";
    const buckets = new Map<string, THREE.Matrix4[]>();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const clear = (x: number, z: number, pad: number) => roadDist(x, z) > 5 && !POIS.some((p) => Math.hypot(p.x - x, p.z - z) < (p.type === "village" || p.type === "boss" ? 33 : p.type === "temple" ? 14 : 8) + pad);
    const count = Math.round(set.density * (low ? 0.6 : 1) * (lod ? 0.45 : 1));
    for (let i = 0; i < set.density; i++) {
      const x = cx * CS + rand() * CS, z = cz * CS + rand() * CS;
      let pick = rand(); const sc = 0.75 + rand() * 0.55, rot = rand() * 6.28;
      if (i >= count) continue;
      let name = set.list[0][0], col2 = set.list[0][2];
      for (const [n, w, cr] of set.list) { if (pick < w) { name = n; col2 = cr; break; } pick -= w; }
      const h = height(x, z);
      if (h < (name === "coralr" ? -4 : 0.4) || lavaAt(x, z) || !clear(x, z, 2)) continue;
      if (inCelestial(x, z) && (h < 45 || height(x + 3, z) < 45 || height(x - 3, z) < 45 || height(x, z + 3) < 45)) continue;
      m.compose(v.set(x, h - 0.15, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot), s.setScalar(sc));
      if (!buckets.has(name)) buckets.set(name, []);
      buckets.get(name)!.push(m.clone());
      if (col2 && lod === 0) chunk.colliders.push([x, z, col2 * sc]);
    }
    for (const [name, list] of buckets) {
      const im = new THREE.InstancedMesh(this.template(name), this.vegMat, list.length);
      list.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = lod === 0 && name !== "bush"; im.receiveShadow = false;
      im.computeBoundingSphere();
      group.add(im);
    }
    if (lod === 0) {
      const gn = Math.round(set.grass * settings.effects);
      if (gn > 0) {
        const list: THREE.Matrix4[] = [], flowers: THREE.Matrix4[] = [];
        for (let i = 0; i < gn; i++) {
          const x = cx * CS + rand() * CS, z = cz * CS + rand() * CS, h = height(x, z);
          if (h < 0.5 || roadDist(x, z) < 4 || (inCelestial(x, z) && h < 45)) continue;
          m.compose(v.set(x, h - 0.05, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * 6), s.setScalar(0.6 + rand() * 0.8));
          (rand() < 0.07 ? flowers : list).push(m.clone());
        }
        for (const [name, l] of [["grass", list], ["flower", flowers]] as const) {
          if (!l.length) continue;
          const im = new THREE.InstancedMesh(this.template(name), this.vegMat, l.length);
          l.forEach((mm, i) => im.setMatrixAt(i, mm)); im.computeBoundingSphere(); group.add(im);
          if (name === "grass") chunk.grass = im;
        }
      }
      // interactive props: gathering nodes, breakables, combustibles, corruption
      const kinds = NODE_SETS[region];
      for (let i = 0; i < 7; i++) {
        const x = cx * CS + 4 + rand() * (CS - 8), z = cz * CS + 4 + rand() * (CS - 8);
        const kind = kinds[Math.floor(rand() * kinds.length)];
        const h = height(x, z), id = `${cx},${cz},${i}`;
        if (h < 0.5 || lavaAt(x, z) || (inCelestial(x, z) && h < 45) || !clear(x, z, 0)) continue;
        if ((this.harvested.get(id) || 0) > performance.now()) continue;
        const prop: Prop = { id, kind, x, y: h, z, r: kind === "rock" ? 1.3 : 0.8, mesh: this.propMesh(kind), alive: true, burning: 0, vx: 0, vz: 0, chunk: `${cx},${cz}` };
        prop.mesh.position.set(x, h, z); group.add(prop.mesh); chunk.props.push(prop); this.props.push(prop);
      }
    }
    this.scene.add(group);
    return chunk;
  }
  private propMesh(kind: PropKind) {
    let g = this.templates.get("prop_" + kind);
    const c = NODE_COLOR[kind];
    if (!g) {
      if (kind === "herb" || kind === "moonbloom") g = compose([[cone(0.12, 0.7, 4), 0x50a840, 0, 0.3], [cone(0.12, 0.6, 4), 0x60b848, 0.2, 0.25, 0.1, 0, 0, -0.5], [ico(0.2), c, 0, 0.75], [ico(0.14), c, 0.3, 0.55, 0.1]]);
      else if (kind === "wood") g = compose([[cyl(0.3, 0.3, 1.6), c, 0, 0.3, 0, 0, 0, Math.PI / 2], [cyl(0.25, 0.25, 1.3), 0x8a5a30, 0.1, 0.7, 0, 0, 0.3, Math.PI / 2]]);
      else if (kind === "rock") g = compose([[ico(1.3), c, 0, 0.9, 0, 0.4, 0.2], [box(0.12, 2, 0.14), 0x302820, 0.3, 1.2, 1.05, 0, 0, 0.6], [box(0.1, 1.2, 0.14), 0x302820, -0.3, 0.9, 1.12, 0, 0, -0.5]]);
      else if (kind === "bush") g = compose([[ico(0.8), c, 0, 0.6], [ico(0.6), 0xa89a38, 0.55, 0.45, 0.3], [cyl(0.05, 0.05, 1.3), 0x6a4a20, -0.3, 0.8, 0, 0, 0, 0.5]]);
      else if (kind === "crate") g = compose([[box(1.1, 1.1, 1.1), c, 0, 0.55], [box(1.18, 0.16, 1.18), 0x70501e, 0, 0.3], [box(1.18, 0.16, 1.18), 0x70501e, 0, 0.85]]);
      else g = compose([[cone(0.3, 1.3, 5), c, 0, 0.65], [cone(0.22, 0.9, 5), c, 0.35, 0.4, 0.1, 0, 0, -0.45], [cone(0.2, 0.7, 5), c, -0.3, 0.32, -0.15, 0, 0, 0.5], [ico(0.4), 0x605860, 0, 0.1]]);
      this.templates.set("prop_" + kind, g);
    }
    const glowing = !["rock", "bush", "crate", "wood", "iron"].includes(kind);
    const mat = glowing ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: c, emissiveIntensity: 0.35, flatShading: true }) : this.vegMat;
    const mesh = new THREE.Mesh(g, mat); mesh.userData.own = glowing;
    return mesh;
  }
  removeProp(p: Prop, respawn = 180000) {
    p.alive = false; p.mesh.visible = false;
    this.harvested.set(p.id, performance.now() + respawn);
  }
  private disposeChunk(c: Chunk) {
    this.scene.remove(c.group);
    c.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh) { if (o.material === this.terrainMat) o.geometry.dispose(); else if (o.userData.own) (o.material as THREE.Material).dispose(); }
    });
    const gone = new Set(c.props);
    this.props = this.props.filter((p) => !gone.has(p));
  }
  refresh() { for (const c of this.chunks.values()) this.disposeChunk(c); this.chunks.clear(); }

  stream(px: number, pz: number, budget = 2) {
    if (px > 2000) return 0;
    const view = settings.viewDistance;
    const R = Math.ceil(view / CS), kx = Math.floor(px / CS), kz = Math.floor(pz / CS);
    const want: [number, number, number, number][] = [];
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const cx = kx + i, cz = kz + j;
      const d = Math.hypot((cx + 0.5) * CS - px, (cz + 0.5) * CS - pz);
      if (d > view + CS * 0.5) continue;
      const lod = d < Math.min(125, view * 0.7) ? 0 : 1;
      const cur = this.chunks.get(`${cx},${cz}`);
      if (!cur || (cur.lod !== lod && (lod === 0 || d > Math.min(125, view * 0.7) + 40))) want.push([d, cx, cz, lod]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, cx, cz, lod] of want.slice(0, budget)) {
      const k = `${cx},${cz}`, old = this.chunks.get(k);
      if (old) this.disposeChunk(old);
      this.chunks.set(k, this.buildChunk(cx, cz, lod));
    }
    for (const [k, c] of this.chunks) {
      const [cx, cz] = k.split(",").map(Number);
      if (Math.hypot((cx + 0.5) * CS - px, (cz + 0.5) * CS - pz) > view + CS * 1.6) { this.disposeChunk(c); this.chunks.delete(k); }
    }
    return want.length;
  }

  /* ── Settlements, temples, arenas and landmarks ── */
  private buildStatics() {
    const solid = this.vegMat;
    const add = (p: { x: number; z: number }, parts: Part[], cols: [number, number, number][] = [], glow?: { color: number; parts: Part[] }) => {
      const group = new THREE.Group();
      const y = height(p.x, p.z);
      if (parts.length) { const m = new THREE.Mesh(compose(parts), solid); m.castShadow = true; m.receiveShadow = true; group.add(m); }
      if (glow) { const mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: glow.color }); this.portalMats.push(mat); group.add(new THREE.Mesh(compose(glow.parts), mat)); }
      group.position.set(p.x, y, p.z);
      this.scene.add(group); this.statics.push({ group, x: p.x, z: p.z });
      for (const [x, z, r] of cols) this.staticCols.push({ x: p.x + x, z: p.z + z, r });
    };
    const roofColors: Record<RegionId, number> = { verdant: 0xb04a38, tidemark: 0x2a7a9a, ashen: 0x6a3028, shadowfall: 0x3a2a5a, celestial: 0xe0b040, frostveil: 0xdfeaf8, abyss: 0x2a5a58 };
    for (const p of POIS) {
      if (p.type === "village") {
        const parts: Part[] = [], cols: [number, number, number][] = [], lamps: Part[] = [];
        const roof = roofColors[p.region];
        const house = (x: number, z: number, w: number, ry: number) => {
          parts.push([box(w, 3.2, w * 0.8), 0xe8dcc0, x, 1.6, z, 0, ry], [cone(w * 0.82, 2.4, 4), roof, x, 4.4, z, 0, ry + Math.PI / 4], [box(w + 0.1, 0.25, w * 0.8 + 0.1), 0x6a4a30, x, 0.15, z, 0, ry], [box(w + 0.08, 0.2, w * 0.8 + 0.08), 0x6a4a30, x, 3.1, z, 0, ry]);
          const fx = Math.sin(ry), fz = Math.cos(ry);
          parts.push([box(1, 1.8, 0.15), 0x6a3a20, x + fx * w * 0.4, 0.9, z + fz * w * 0.4, 0, ry]);
          lamps.push([box(0.7, 0.7, 0.12), 0xffe0a0, x + fx * w * 0.4 + Math.cos(ry) * 1.3, 1.9, z + fz * w * 0.4 - Math.sin(ry) * 1.3, 0, ry]);
          cols.push([x, z, w * 0.52]);
        };
        house(-22, -14, 6, 0.9); house(22, -16, 6.5, -0.9); house(-25, 10, 5.5, 1.9); house(24, 12, 6, -1.8); house(12, 24, 7, Math.PI); house(-14, 24, 5.5, 2.7);
        // forge, stall, well, board
        parts.push([box(2.2, 1, 1.4), 0x55504a, 16, 0.5, -13], [box(0.9, 0.4, 0.5), 0x2a2a30, 14, 1.2, -11.5], [cyl(0.1, 0.1, 3), 0x6a4a30, -14.5, 1.5, -12.5], [cyl(0.1, 0.1, 3), 0x6a4a30, -10, 1.5, -12.5], [box(5.2, 0.2, 2.6), roof, -12.2, 3.1, -12, 0.15], [box(4.4, 0.9, 0.8), 0x8a6a40, -12.2, 0.45, -11.2]);
        parts.push([cyl(1.2, 1.3, 1, 10), 0x8a8478, -5, 0.5, -15], [box(2.4, 1.6, 0.2), 0x7a5a34, -7, 1.8, 11], [cyl(0.1, 0.1, 2.6), 0x5a3a20, -8, 1.3, 11], [cyl(0.1, 0.1, 2.6), 0x5a3a20, -6, 1.3, 11], [box(0.5, 0.6, 0.05), 0xf0e8d0, -7.4, 1.9, 11.13], [box(0.45, 0.55, 0.05), 0xf0e8d0, -6.6, 1.7, 11.13]);
        for (const [x, z] of [[9, 9], [-9, 9], [9, -12], [-9, -6]]) { parts.push([cyl(0.08, 0.12, 2.8), 0x3a3030, x, 1.4, z]); lamps.push([ico(0.28), 0xffcc66, x, 2.95, z]); cols.push([x, z, 0.3]); }
        parts.push([cyl(0.14, 0.14, 2), 0x8a6a40, 0, 1, 16.5], [box(2.6, 0.7, 0.14), 0x3a2a60, 0, 2.3, 16.5]);
        cols.push([16, -13, 1.3], [-12, -11.2, 1.6], [-5, -15, 1.3]);
        add(p, parts, cols, { color: 0xffffff, parts: lamps });
      } else if (p.type === "boss") {
        const parts: Part[] = [], cols: [number, number, number][] = [], glow: Part[] = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, x = Math.sin(a) * 33, z = Math.cos(a) * 33;
          if (i % 4 === 0) continue;
          parts.push([box(2.4, 7 + (i % 3) * 2, 1.6), 0x5a5460, x, 3, z, 0, a, (i % 2 ? 0.08 : -0.06)]); glow.push([box(0.3, 2.4, 0.1), 0xffffff, x * 0.97, 3, z * 0.97, 0, a]); cols.push([x, z, 1.4]);
        }
        const colr: Record<string, number> = { elderwood: 0x60ff60, leviathan: 0x40e0ff, inferno: 0xff6020, executioner: 0xa040ff, seraph: 0xffe070, glacial: 0xa0e8ff, eclipse: 0xff2080 };
        add(p, parts, cols, { color: colr[p.data!] || 0xffffff, parts: glow });
      } else if (p.type === "seal") {
        add(p, [[cyl(4, 4.6, 0.6, 8), 0x6a6470, 0, 0.3], [cyl(2.6, 3, 0.5, 8), 0x7a7480, 0, 0.8], [box(1.6, 6, 1.6), 0x4a4458, 0, 4, 0, 0, Math.PI / 4]], [[0, 0, 1.2]], { color: 0x80f0ff, parts: [[ico(0.9), 0xffffff, 0, 8], [new THREE.TorusGeometry(2.2, 0.12, 6, 32), 0xffffff, 0, 1.2, 0, Math.PI / 2]] });
      } else if (p.type === "temple") {
        const parts: Part[] = [[cyl(11, 12, 0.5, 12), 0xc8c0a8, 0, 0.1]];
        const cols: [number, number, number][] = [];
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39, x = Math.sin(a) * 10, z = Math.cos(a) * 10; parts.push([cyl(0.5, 0.6, 5.5, 8), 0xe0d8c0, x, 2.9, z], [box(1.5, 0.4, 1.5), 0xa89870, x, 5.8, z]); cols.push([x, z, 0.65]); }
        parts.push([box(2.4, 1.4, 1.4), 0x9a8a68, 0, 1, -7]);
        add(p, parts, cols);
      } else if (p.type === "dungeon") {
        add(p, [[box(1.6, 6, 2), 0x4a4450, -3, 3, 0, 0, 0, 0.06], [box(1.6, 6, 2), 0x4a4450, 3, 3, 0, 0, 0, -0.06], [box(8.4, 1.6, 2.4), 0x3a3440, 0, 6.4], [ico(2.8), 0x55505a, -4, 1, -2], [ico(3.2), 0x55505a, 3.6, 1.4, -2.6]], [[-3, 0, 1.1], [3, 0, 1.1], [0, -2.6, 2.6]], { color: 0x8040d0, parts: [[new THREE.CircleGeometry(2.2, 20), 0xffffff, 0, 2.8, -0.3, 0, 0, 0, 1, 1.35, 1]] });
      } else if (p.type === "wreck") {
        add(p, [[cyl(3, 2, 12, 6), 0x6a4a30, 0, 1, 0, Math.PI / 2, 0, 0.5, 1, 1, 0.7], [cyl(0.25, 0.3, 9), 0x5a3a20, 0, 4.5, 1, 0.25, 0, 0.35], [box(4, 0.2, 2.5), 0xd8d0c0, -0.8, 6, 1.5, 0.2, 0, 0.35]], [[0, -3, 2.4], [0, 2, 2.4]]);
      } else if (p.type === "forge" || (p.type === "landmark" && p.id === "relicshrine")) {
        add(p, [[cyl(3.5, 4, 0.5, 8), 0x8a8478, 0, 0.2], [box(1.4, 1.2, 1.4), 0x55505a, 0, 1], [box(0.5, 3.6, 0.5), 0x6a6470, -3, 1.8, -1.6], [box(0.5, 3.6, 0.5), 0x6a6470, 3, 1.8, -1.6]], [[0, 0, 0.9]], { color: p.type === "forge" ? 0xff8030 : 0x60ffff, parts: [[ico(0.5), 0xffffff, 0, 2.3], [new THREE.TorusGeometry(1, 0.06, 6, 24), 0xffffff, 0, 2.3]] });
      } else if (p.type === "landmark") {
        const parts: Part[] = [[cyl(6, 6.5, 0.3, 10), 0x8a8490, 0, 0.1]];
        const cols: [number, number, number][] = [];
        for (let i = 0; i < 7; i++) { const a = i * 0.9, x = Math.sin(a) * 6.5, z = Math.cos(a) * 6.5, h = 2 + ((i * 37) % 30) / 10; parts.push([cyl(0.55, 0.65, h, 8), 0xa8a2ac, x, h / 2, z]); cols.push([x, z, 0.7]); }
        parts.push([box(2, 1, 1), 0x6a6470, 0, 0.6], [box(1.2, 2.2, 0.3), 0x5a5468, 0, 2, -0.3]);
        cols.push([0, 0, 1]);
        add(p, parts, cols, { color: 0x70e0ff, parts: [[box(0.7, 1.2, 0.05), 0xffffff, 0, 2.2, -0.12]] });
      } else if (p.type === "secret") {
        add(p, [[ico(2.6), 0x6a645a, -2.5, 0.8, -2], [ico(2.2), 0x746e62, 2.6, 0.6, -2.2], [box(1.2, 0.8, 0.9), 0x8a6a30, 0, 0.4, -1], [box(1.25, 0.2, 0.95), 0xd8b040, 0, 0.85, -1]], [[-2.5, -2, 2.2], [2.6, -2.2, 1.9]], { color: 0xffe080, parts: [[ico(0.15), 0xffffff, 0, 1.5, -1]] });
      }
    }
    // floating isle undersides and decorative sky rocks
    const under: Part[] = [];
    for (const [x, z, r] of CELESTIAL_ISLANDS) under.push([cone(r * 0.96, r * 0.9, 11), 0x8a7a90, x, 43.5 - r * 0.45, z, Math.PI]);
    for (let i = 0; i < 14; i++) { const a = i * 1.7, d = 110 + ((i * 29) % 50), x = Math.sin(a) * d, z = -620 + Math.cos(a) * d; const r = 4 + (i % 5) * 2, y = 30 + (i * 13) % 50; under.push([cone(r, r * 1.6, 7), 0x8a7a90, x, y - r * 0.8, z, Math.PI], [cyl(r, r, 1, 7), 0x90c890, x, y + 0.4, z]); }
    const um = new THREE.Mesh(compose(under), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, emissive: 0x4a4660 })); this.scene.add(um); this.skyDeco.push(um);
    // clouds beneath the Celestial Dominion and the roof of the Abyss
    const puffs: Part[] = [];
    const r = rng(99);
    for (let i = 0; i < 90; i++) puffs.push([ico(6 + r() * 10, 1), 0xf4f4ff, (r() - 0.5) * 320, 6 + r() * 6, -630 + (r() - 0.5) * 250, 0, 0, 0, 1, 0.35, 1]);
    const clouds = new THREE.Mesh(compose(puffs), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
    this.scene.add(clouds); this.skyDeco.push(clouds);
    const roof: Part[] = [];
    for (let i = 0; i < 130; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 180, x = Math.sin(a) * d, z = 570 + Math.cos(a) * d; const s = 5 + r() * 12; roof.push([cone(s, s * 2.2, 5), 0x1c1628, x, 62 - s * 0.4 + r() * 6, z, Math.PI]); if (r() < 0.2) roof.push([ico(1.2), 0x80ffd0, x, 44 + r() * 8, z]); }
    this.roof = new THREE.Mesh(compose(roof), solid); this.scene.add(this.roof);
    // waterfalls
    const fallMat = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    for (const [x, y, z, h] of [[52, 45, -690, 36], [-118, 45, -620, 36], [-160, 16, -40, 16]] as const) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(5, h), fallMat); f.position.set(x, y - h / 2, z); this.scene.add(f);
    }
  }

  setInstance(theme: RegionId, circles: [number, number, number][], rects: [number, number, number, number][], color: number) {
    this.clearInstance();
    Object.assign(instance, { active: true, theme, color, circles: circles.map(([x, z, r]) => [x + INSTANCE_X, z, r]), rects: rects.map(([a, b, c, d]) => [a + INSTANCE_X, b, c + INSTANCE_X, d]) });
    const g = new THREE.Group();
    const floor: Part[] = [], walls: Part[] = [];
    const rand = rng(5);
    for (const [x, z, r] of instance.circles) {
      floor.push([cyl(r, r + 1, 2, 40), color, x, 0, z]);
      floor.push([new THREE.TorusGeometry(r * 0.6, 0.12, 4, 48), 0xd0c090, x, 1.02, z, Math.PI / 2]);
      for (let i = 0; i < Math.floor(r); i++) { const a = (i / Math.floor(r)) * 6.28, h = 3 + rand() * 5; walls.push([cyl(0.8, 1, h, 6), 0x5a5466, x + Math.sin(a) * (r + 1.6), h / 2, z + Math.cos(a) * (r + 1.6)]); }
    }
    for (const [x0, z0, x1, z1] of instance.rects) {
      floor.push([box(x1 - x0, 2, z1 - z0), color, (x0 + x1) / 2, -0.02, (z0 + z1) / 2]);
      for (let z = z0; z < z1; z += 6) for (const x of [x0 - 1, x1 + 1]) if (!instance.circles.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) walls.push([box(1.6, 4 + rand() * 2, 3), 0x4a4456, x, 2, z]);
    }
    const fm = new THREE.Mesh(compose(floor), this.vegMat); fm.receiveShadow = true; g.add(fm);
    if (walls.length) g.add(new THREE.Mesh(compose(walls), this.vegMat));
    this.scene.add(g); this.instanceGroup = g;
  }
  clearInstance() {
    if (this.instanceGroup) { this.scene.remove(this.instanceGroup); this.instanceGroup.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose()); this.instanceGroup = null; }
    instance.active = false; instance.circles = []; instance.rects = [];
  }

  /* ── Sky, lighting & weather ── */
  setWeather(w: Weather, dur = 60) { this.weather = w; this.weatherT = dur; }
  update(dt: number, px: number, py: number, pz: number, time: number, region: RegionId) {
    this.t += dt;
    const R = REGIONS[region];
    const inside = px > 2000;
    this.weatherT -= dt;
    if (this.weatherT <= 0 || !R.weathers.includes(this.weather)) {
      this.weather = R.weathers[Math.floor(Math.random() * R.weathers.length)];
      this.weatherT = 45 + Math.random() * 60;
    }
    const w: Weather = inside || region === "abyss" ? "clear" : this.weather;
    const sunAng = (time - 0.25) * Math.PI * 2;
    const sy = Math.sin(sunAng);
    const day = Math.min(1, Math.max(0, sy * 2.2 + 0.35));
    const under = region === "abyss";
    const gloom = w === "storm" || w === "blizzard" ? 0.55 : w === "rain" || w === "fog" || w === "ash" ? 0.75 : 1;
    const light = (under ? 0.35 : 0.22 + day * 0.78) * gloom;
    const sunDir = new THREE.Vector3(Math.cos(sunAng) * 0.6, Math.max(0.12, Math.abs(sy)), 0.45).normalize();
    this.sun.position.set(px, py, pz).addScaledVector(sunDir, 70);
    this.sun.target.position.set(px, py, pz);
    this.sun.intensity = (under ? 0.6 : 0.35 + day * 1.8) * gloom + this.flash * 4;
    this.sun.color.setHex(day > 0.75 ? 0xfff2dc : day > 0.2 ? 0xffc890 : 0x90a8ff);
    this.hemi.intensity = (under ? 1.7 : 0.55 + day * 0.75) * gloom + this.flash * 2;
    this.hemi.color.setHex(under ? 0x8070c0 : day > 0.4 ? 0xcfe6ff : 0x6070b0);
    const k = 1 - Math.exp(-dt * 1.2);
    const sky = new THREE.Color(R.sky).multiplyScalar(under ? 0.6 : light);
    const fogC = new THREE.Color(R.fog).multiplyScalar(under ? 0.8 : 0.18 + light * 0.82);
    if (!under && day < 0.4) { sky.lerp(new THREE.Color(0x0a1030), 0.6 * (1 - day)); fogC.lerp(new THREE.Color(0x1a2448), 0.55 * (1 - day)); }
    this.skyU.top.value.lerp(sky, k); this.skyU.bot.value.lerp(fogC, k);
    this.skyU.sunDir.value.copy(sunDir); this.skyU.night.value = under ? 0 : 1 - day;
    this.fog.color.lerp(fogC, k);
    let far = inside ? 160 : settings.viewDistance * 0.95;
    if (w === "fog") far *= 0.45; else if (w === "blizzard") far *= 0.35; else if (w === "storm" || w === "ash") far *= 0.7;
    if (under) far = Math.min(far, 130);
    this.fog.far += (far - this.fog.far) * k; this.fog.near = this.fog.far * (w === "fog" || w === "blizzard" ? 0.06 : 0.3);
    this.sky.position.set(px, 0, pz);
    this.water.visible = !inside && region !== "abyss";
    this.water.position.set(Math.round(px / 20) * 20, region === "frostveil" ? 0.12 : 0, Math.round(pz / 20) * 20);
    this.waterU.t.value = region === "frostveil" ? 0.2 : this.t; this.waterU.fogColor.value.copy(this.fog.color); this.waterU.fogFar.value = this.fog.far; this.waterU.light.value = region === "frostveil" ? light * 2.1 : light;

    // precipitation
    const pm = this.weatherPts.material as THREE.PointsMaterial;
    const speeds: Partial<Record<Weather, [number, number, number, number, number]>> = { rain: [28, 2, 0x9fc4ff, 0.09, 0.8], storm: [36, 8, 0x90b0ee, 0.1, 1], snow: [3, 1, 0xffffff, 0.16, 0.8], blizzard: [7, 18, 0xffffff, 0.18, 1], ash: [1.4, 1.5, 0xff9a60, 0.11, 0.6], wind: [0.4, 14, 0xe8ffe0, 0.08, 0.3] };
    let sp = speeds[w];
    if (inside) sp = undefined;
    this.weatherPts.visible = !!sp;
    if (sp) {
      const [fall, drift, color, size, amount] = sp;
      pm.color.setHex(color); pm.size = size;
      const arr = this.weatherPts.geometry.attributes.position.array as Float32Array;
      const n = Math.floor(1500 * amount * Math.max(0.3, settings.effects));
      this.weatherPts.geometry.setDrawRange(0, n);
      for (let i = 0; i < n * 3; i += 3) {
        arr[i + 1] -= fall * dt * (0.7 + (i % 7) * 0.08); arr[i] += drift * dt;
        if (arr[i + 1] < -2) arr[i + 1] += 26;
        if (arr[i] > 30) arr[i] -= 60;
      }
      this.weatherPts.geometry.attributes.position.needsUpdate = true;
      this.weatherPts.position.set(px, py - 2, pz);
    }
    this.flash = Math.max(0, this.flash - dt * 4);
    if (w === "storm" && Math.random() < dt * 0.12) { this.flash = 1; this.onThunder(); }
    // region-scale set dressing is only drawn when its region is nearby
    const celestialNear = Math.hypot(px, pz + 620) < 380;
    this.skyDeco.forEach((o) => (o.visible = celestialNear));
    if (this.roof) this.roof.visible = Math.hypot(px, pz - 570) < 330;
    for (const s of this.statics) s.group.visible = Math.abs(s.x - px) < settings.viewDistance && Math.abs(s.z - pz) < settings.viewDistance;
  }

  /** Temporary walkable ice over water (Freezing interaction). */
  isDeepWater(x: number, z: number) { const s = surface(x, z); return s.water && s.y < -1; }
  dispose() {
    this.refresh(); this.clearInstance();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose(); });
  }
}
export const villageName = (p: Poi) => p.name;
export const noiseAt = noise;
