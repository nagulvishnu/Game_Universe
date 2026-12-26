import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ANCHORS, DISTRICTS, INTERACTS, NPCS, PLATFORMS, SPAWN_ZONES, TRAM_STOPS, TRIALS, UNDER_DEPTH, WORLD_HALF, type District, type InteractDef } from "../data/world";
import { box, cone, cyl, glow, mesh, sphere, torus, toon } from "./models";

export interface Box {
  x1: number; y1: number; z1: number;
  x2: number; y2: number; z2: number;
  off?: boolean;
  /** blocks movement but quantum dash may pass */
  phase?: boolean;
}

interface Pit {
  x1: number; x2: number; z1: number; z2: number;
  depth: number;
  water?: number;
  toxic?: boolean;
  ramp?: boolean;
}

export const PITS: Pit[] = [
  { x1: 215, x2: 400, z1: 60, z2: 205, depth: -UNDER_DEPTH },
  { x1: 175, x2: 215, z1: 115, z2: 145, depth: -UNDER_DEPTH, ramp: true },
  { x1: 112, x2: 170, z1: 88, z2: 135, depth: 5, water: -0.7 },
  { x1: -286, x2: -274, z1: 20, z2: 180, depth: 3, water: -0.7, toxic: true },
];

export const ARENAS: Record<string, { x: number; y: number; z: number; r: number }> = {
  titan: { x: -350, y: 0, z: 108, r: 30 },
  mother: { x: 250, y: UNDER_DEPTH, z: 170, r: 26 },
  seraph: { x: 0, y: 60, z: -197, r: 21 },
  ren: { x: -300, y: 0, z: -240, r: 28 },
  axiom: { x: 270, y: 0, z: -310, r: 34 },
  pit: { x: 300, y: UNDER_DEPTH, z: 168, r: 18 },
};

export function districtAt(x: number, z: number): District {
  if (x > 150 && z < -190) return DISTRICTS[5];
  let best = DISTRICTS[0];
  let bd = Infinity;
  for (const d of DISTRICTS) {
    if (d.id === "core") continue;
    const dist = Math.hypot(x - d.x, z - d.z) - d.r;
    if (dist < bd) {
      bd = dist;
      best = d;
    }
  }
  return best;
}

export function groundHeight(x: number, z: number): number {
  for (const p of PITS) {
    if (x > p.x1 && x < p.x2 && z > p.z1 && z < p.z2) {
      if (p.ramp) return -p.depth * ((x - p.x1) / (p.x2 - p.x1));
      return -p.depth;
    }
  }
  return 0;
}

export function waterAt(x: number, y: number, z: number): Pit | null {
  for (const p of PITS) if (p.water !== undefined && x > p.x1 && x < p.x2 && z > p.z1 && z < p.z2 && y < p.water) return p;
  return null;
}

const CELL = 16;

export class Colliders {
  private grid = new Map<number, Box[]>();
  private key(cx: number, cz: number) {
    return (cx + 512) * 2048 + cz + 512;
  }
  add(b: Box) {
    for (let cx = Math.floor(b.x1 / CELL); cx <= Math.floor(b.x2 / CELL); cx++)
      for (let cz = Math.floor(b.z1 / CELL); cz <= Math.floor(b.z2 / CELL); cz++) {
        const k = this.key(cx, cz);
        let l = this.grid.get(k);
        if (!l) this.grid.set(k, (l = []));
        l.push(b);
      }
    return b;
  }
  query(x: number, z: number, r: number, out: Box[] = []): Box[] {
    out.length = 0;
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
      for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
        const l = this.grid.get(this.key(cx, cz));
        if (l) for (const b of l) if (!b.off && !out.includes(b)) out.push(b);
      }
    return out;
  }
  /** Distance along a ray to the first solid, or max. */
  raycast(o: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    let best = max;
    const mid = o.clone().addScaledVector(dir, max / 2);
    for (const b of this.query(mid.x, mid.z, max / 2 + 1)) {
      let t0 = 0;
      let t1 = best;
      let hit = true;
      for (const [po, pd, lo, hi] of [[o.x, dir.x, b.x1, b.x2], [o.y, dir.y, b.y1, b.y2], [o.z, dir.z, b.z1, b.z2]]) {
        if (Math.abs(pd) < 1e-6) {
          if (po < lo || po > hi) hit = false;
          continue;
        }
        let a = (lo - po) / pd;
        let c = (hi - po) / pd;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, c);
        if (t0 > t1) hit = false;
      }
      if (hit && t0 < best) best = t0;
    }
    // ground
    const steps = 14;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * best;
      if (o.y + dir.y * t < groundHeight(o.x + dir.x * t, o.z + dir.z * t) + 0.25) return Math.max(0, t - best / steps);
    }
    return best;
  }
}

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export interface Crate {
  mesh: THREE.Mesh;
  alive: boolean;
  home: THREE.Vector3;
  respawn: number;
}

export interface Anchor {
  pos: THREE.Vector3;
}

export class World {
  group = new THREE.Group();
  colliders = new Colliders();
  anchors: Anchor[] = [];
  crates: Crate[] = [];
  interactMeshes = new Map<string, THREE.Group>();
  private chunks = new Map<string, { group: THREE.Group; x: number; z: number }>();
  private rain!: THREE.LineSegments;
  private rainMat!: THREE.ShaderMaterial;
  private sky!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private windowUniforms = { uTime: { value: 0 }, uNight: { value: 1 } };
  private hemi!: THREE.HemisphereLight;
  sun!: THREE.DirectionalLight;
  private lamps: THREE.PointLight[] = [];
  private lampSpots: { p: THREE.Vector3; c: string }[] = [];
  private signs: { tex: THREE.CanvasTexture; speed: number }[] = [];
  private holos: THREE.Object3D[] = [];
  private traffic: { mesh: THREE.InstancedMesh; data: { x: number; y: number; z: number; dir: number; axis: number; speed: number }[] } | null = null;
  private waterMats: THREE.ShaderMaterial[] = [];
  private gate!: THREE.Mesh;
  private gateBox!: Box;
  private gateOpen = false;
  lift!: { mesh: THREE.Group; box: Box; y: number; target: number; x: number; z: number };
  tram!: { group: THREE.Group; index: number; t: number; wait: number; pos: THREE.Vector3; yaw: number };
  private disposables: { dispose(): void }[] = [];
  private rainAmount = 1;
  private dummy = new THREE.Object3D();

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    scene.add(this.group);
    this.buildSkyAndLights();
    this.buildGround();
    this.buildCity();
    this.buildStructures();
    this.buildInteractables();
    this.buildAtmosphere();
    this.buildTransport();
    this.batchStatics();
  }

  /** Merge non-moving props that share a material into one draw call per map cell. */
  private batchStatics() {
    const moving = new Set<THREE.Object3D>([this.gate, this.sky, ...this.holos, ...this.crates.map((c) => c.mesh)]);
    const roots: THREE.Object3D[] = [this.group, ...[...this.chunks.values()].map((c) => c.group)];
    this.group.updateMatrixWorld(true);
    for (const root of roots) {
      const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
      const statics = root.children.filter(
        (o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !(o instanceof THREE.InstancedMesh) && !moving.has(o) && !((o as THREE.Mesh).material instanceof THREE.ShaderMaterial),
      );
      for (const top of statics) {
        top.traverse((o) => {
          const m = o as THREE.Mesh;
          const mat = m.material as THREE.Material;
          const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
          const key = `${mat.uuid}|${Math.floor(p.x / 180)},${Math.floor(p.z / 180)}`;
          let b = buckets.get(key);
          if (!b) buckets.set(key, (b = { mat, geos: [] }));
          b.geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
        });
        root.remove(top);
      }
      buckets.forEach(({ mat, geos }) => {
        const merged = new THREE.Mesh(this.track(mergeGeometries(geos)), mat);
        merged.receiveShadow = true;
        merged.castShadow = mat.side === THREE.FrontSide;
        root.add(merged);
        geos.forEach((g) => g.dispose());
      });
    }
  }

  private track<T extends { dispose(): void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private chunk(x: number, z: number): THREE.Group {
    const cx = Math.floor(x / 90);
    const cz = Math.floor(z / 90);
    const k = `${cx},${cz}`;
    let c = this.chunks.get(k);
    if (!c) {
      c = { group: new THREE.Group(), x: cx * 90 + 45, z: cz * 90 + 45 };
      this.chunks.set(k, c);
      this.group.add(c.group);
    }
    return c.group;
  }

  private buildSkyAndLights() {
    this.skyMat = this.track(new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color("#05030f") }, uHorizon: { value: new THREE.Color("#3a1458") }, uNight: { value: 1 }, uTime: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uTop,uHorizon; uniform float uNight,uTime; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){ vec3 d=normalize(vP); float t=pow(max(d.y,0.0),0.55);
          vec3 c=mix(uHorizon,uTop,t);
          c+=step(0.9975,h(floor(d*260.0)))*uNight*t*0.8;
          float a=atan(d.x,d.z);
          c+=vec3(0.25,0.1,0.45)*uNight*smoothstep(0.08,0.0,abs(d.y-0.35-0.08*sin(a*3.0+uTime*0.05)))*0.5;
          float m=distance(d,normalize(vec3(-0.45,0.5,-0.7)));
          c+=vec3(0.85,0.75,1.0)*smoothstep(0.06,0.055,m)+vec3(0.3,0.15,0.5)*smoothstep(0.3,0.0,m)*0.5;
          gl_FragColor=vec4(c,1.0); }`,
    }));
    this.sky = new THREE.Mesh(this.track(new THREE.SphereGeometry(900, 24, 16)), this.skyMat);
    this.sky.frustumCulled = false;
    this.group.add(this.sky);
    this.hemi = new THREE.HemisphereLight("#8a90ff", "#2a1030", 1.1);
    this.sun = new THREE.DirectionalLight("#b7c4ff", 1.3);
    this.sun.position.set(40, 70, 30);
    this.sun.shadow.mapSize.set(1024, 1024);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -40;
    c.right = c.top = 40;
    c.far = 200;
    this.sun.shadow.bias = -0.0008;
    this.group.add(this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight("#ff4fd8", 0, 30, 1.6);
      this.lamps.push(l);
      this.group.add(l);
    }
    // environment map for wet reflections
    const env = new THREE.Scene();
    env.background = new THREE.Color("#120a24");
    const cols = ["#ff4fd8", "#4ff2ff", "#ffd166", "#9d7bff", "#ff3864", "#4fc3ff"];
    const g = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % cols.length]).multiplyScalar(2) }));
      const a = (i / 24) * Math.PI * 2;
      m.position.set(Math.cos(a) * 20, 1 + (i % 5) * 2.2, Math.sin(a) * 20);
      m.scale.set(1.2 + (i % 3), 0.5 + (i % 4), 1.2);
      env.add(m);
    }
    const pm = new THREE.PMREMGenerator(this.renderer);
    const rt = this.track(pm.fromScene(env, 0.02));
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.7;
    pm.dispose();
    g.dispose();
    env.traverse((o) => (o as THREE.Mesh).material && ((o as THREE.Mesh).material as THREE.Material).dispose());
    this.scene.fog = new THREE.FogExp2("#1a0f2e", 0.0062);
  }

  private buildGround() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.fillStyle = "#777b8c";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 80 + Math.random() * 80;
      g.fillStyle = `rgb(${v},${v},${v + 14})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2);
    }
    g.strokeStyle = "#3a3d4c";
    g.lineWidth = 3;
    g.strokeRect(0, 0, 256, 256);
    g.strokeRect(0, 0, 128, 128);
    g.strokeRect(128, 128, 128, 128);
    const tex = this.track(new THREE.CanvasTexture(c));
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const groundMat = this.track(new THREE.MeshStandardMaterial({ map: tex, color: "#565a78", roughness: 0.42, metalness: 0.45 }));

    type R = [number, number, number, number];
    let rects: R[] = [[-WORLD_HALF, WORLD_HALF, -WORLD_HALF, WORLD_HALF]];
    for (const p of PITS) {
      const next: R[] = [];
      for (const [x1, x2, z1, z2] of rects) {
        if (p.x2 <= x1 || p.x1 >= x2 || p.z2 <= z1 || p.z1 >= z2) {
          next.push([x1, x2, z1, z2]);
          continue;
        }
        if (p.x1 > x1) next.push([x1, p.x1, z1, z2]);
        if (p.x2 < x2) next.push([p.x2, x2, z1, z2]);
        const a = Math.max(x1, p.x1);
        const b = Math.min(x2, p.x2);
        if (p.z1 > z1) next.push([a, b, z1, p.z1]);
        if (p.z2 < z2) next.push([a, b, p.z2, z2]);
      }
      rects = next;
    }
    const plane = (x1: number, x2: number, z1: number, z2: number, y1: number, y2 = y1, mat: THREE.Material = groundMat) => {
      const geo = this.track(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.Float32BufferAttribute([x1, y1, z1, x1, y1, z2, x2, y2, z2, x2, y2, z1], 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute([x1 / 8, z1 / 8, x1 / 8, z2 / 8, x2 / 8, z2 / 8, x2 / 8, z1 / 8], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      this.group.add(m);
    };
    rects.forEach(([a, b, cc, d]) => plane(a, b, cc, d, 0));
    const wallMat = this.track(new THREE.MeshStandardMaterial({ color: "#2b2236", roughness: 0.8, side: THREE.DoubleSide }));
    const wall = (ax: number, az: number, bx: number, bz: number, top: number, bottom: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const geo = this.track(new THREE.PlaneGeometry(len, top - bottom));
      const m = new THREE.Mesh(geo, wallMat);
      m.position.set((ax + bx) / 2, (top + bottom) / 2, (az + bz) / 2);
      m.rotation.y = Math.atan2(-(bz - az), bx - ax);
      this.group.add(m);
    };
    for (const p of PITS) {
      if (p.ramp) {
        plane(p.x1, p.x2, p.z1, p.z2, 0, -p.depth);
        wall(p.x1, p.z1, p.x2, p.z1, 0, -p.depth);
        wall(p.x1, p.z2, p.x2, p.z2, 0, -p.depth);
        continue;
      }
      plane(p.x1, p.x2, p.z1, p.z2, -p.depth);
      wall(p.x1, p.z1, p.x2, p.z1, 0, -p.depth);
      wall(p.x1, p.z2, p.x2, p.z2, 0, -p.depth);
      wall(p.x2, p.z1, p.x2, p.z2, 0, -p.depth);
      if (p.depth === -UNDER_DEPTH) {
        wall(p.x1, p.z1, p.x1, 115, 0, -p.depth);
        wall(p.x1, 145, p.x1, p.z2, 0, -p.depth);
      } else wall(p.x1, p.z1, p.x1, p.z2, 0, -p.depth);
      if (p.water !== undefined) {
        const mat = this.track(new THREE.ShaderMaterial({
          transparent: true,
          uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(p.toxic ? "#66ff33" : "#1f8fd8") } },
          vertexShader: `uniform float uTime; varying vec3 vW; void main(){ vec3 p=position; vec4 w=modelMatrix*vec4(p,1.0); w.y+=sin(w.x*0.6+uTime*2.0)*0.08+cos(w.z*0.8+uTime*1.4)*0.08; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vW; void main(){ float r=sin(vW.x*1.7+uTime)*sin(vW.z*1.3-uTime*1.3); gl_FragColor=vec4(uColor*(0.35+smoothstep(0.6,1.0,r)),0.72); }`,
        }));
        this.waterMats.push(mat);
        const geo = this.track(new THREE.PlaneGeometry(p.x2 - p.x1, p.z2 - p.z1, 16, 32));
        const m = new THREE.Mesh(geo, mat);
        m.rotation.x = -Math.PI / 2;
        m.position.set((p.x1 + p.x2) / 2, p.water, (p.z1 + p.z2) / 2);
        this.group.add(m);
      }
    }
    // road markings: neon strips linking the districts
    const strips: [number, number, number, number, string][] = [
      [0, 320, 0, -40, "#ff4fd8"], [-40, 110, -230, 100, "#ffb347"], [40, 130, 175, 130, "#ff3864"],
      [-20, -60, -240, -200, "#8dff6a"], [20, -60, 210, -180, "#d6b3ff"],
    ];
    for (const [ax, az, bx, bz, col] of strips) {
      for (const off of [-4.5, 4.5]) {
        const len = Math.hypot(bx - ax, bz - az);
        const geo = this.track(new THREE.PlaneGeometry(0.18, len));
        const m = new THREE.Mesh(geo, glow(col, 0.9));
        const ang = Math.atan2(bx - ax, bz - az);
        m.rotation.set(-Math.PI / 2, 0, ang);
        m.position.set((ax + bx) / 2 + Math.cos(ang) * off, 0.03, (az + bz) / 2 - Math.sin(ang) * off);
        this.group.add(m);
      }
    }
  }

  private windowMaterial(base: string, lit: string[]) {
    const m = this.track(new THREE.MeshStandardMaterial({ color: base, roughness: 0.55, metalness: 0.45 }));
    const u = this.windowUniforms;
    const cols = lit.map((c) => new THREE.Color(c));
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = u.uTime;
      s.uniforms.uNight = u.uNight;
      s.uniforms.uA = { value: cols[0] };
      s.uniforms.uB = { value: cols[1] };
      s.uniforms.uC = { value: cols[2] };
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWp; varying vec3 vWn;")
        .replace("#include <project_vertex>", `#include <project_vertex>
          vec4 wp=vec4(transformed,1.0); vec3 wn=objectNormal;
          #ifdef USE_INSTANCING
            wp=instanceMatrix*wp; wn=mat3(instanceMatrix)*wn;
          #endif
          vWp=(modelMatrix*wp).xyz; vWn=normalize(mat3(modelMatrix)*wn);`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform float uTime,uNight; uniform vec3 uA,uB,uC;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          if(abs(vWn.y)<0.5){
            float hx=abs(vWn.x)>0.5?vWp.z:vWp.x;
            vec2 g=vec2(hx/2.2, vWp.y/2.6); vec2 id=floor(g); vec2 f=fract(g);
            float win=step(0.18,f.x)*step(f.x,0.82)*step(0.25,f.y)*step(f.y,0.75);
            float r=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);
            vec3 wc=r>0.9?uA:(r>0.8?uB:uC);
            float on=step(0.66,r);
            totalEmissiveRadiance+=wc*win*on*(0.35+0.75*uNight);
            float trim=step(0.965,fract(vWp.y/13.0));
            totalEmissiveRadiance+=uA*trim*1.4;
          } else {
            totalEmissiveRadiance+=uB*0.015;
          }`);
    };
    return m;
  }

  private addBlock(x1: number, x2: number, z1: number, z2: number, y1: number, y2: number) {
    this.colliders.add({ x1, x2, z1, z2, y1, y2 });
  }

  private clearFor(x: number, z: number, half: number): boolean {
    const near = (px: number, pz: number, r: number) => Math.hypot(x - px, z - pz) < r + half;
    if (Math.abs(x) < 11 + half && z > -60 && z < 330) return false;
    for (const p of PITS) if (x + half > p.x1 - 4 && x - half < p.x2 + 4 && z + half > p.z1 - 4 && z - half < p.z2 + 4) return false;
    for (const n of NPCS) if (near(n.pos[0], n.pos[2], 6)) return false;
    for (const n of INTERACTS) if (near(n.pos[0], n.pos[2], 3.5)) return false;
    for (const n of SPAWN_ZONES) if (near(n.pos[0], n.pos[2], n.radius * 0.7)) return false;
    for (const a of Object.values(ARENAS)) if (near(a.x, a.z, a.r + 3)) return false;
    for (const p of PLATFORMS) if (near(p[0], p[1] ? p[2] : p[2], 8)) return false;
    for (const s of TRAM_STOPS) if (near(s.pos[0], s.pos[2], 9)) return false;
    for (const t of Object.values(TRIALS)) for (const r of t.rings) if (near(r[0], r[2], 4)) return false;
    // tram track
    for (let i = 0; i < TRAM_STOPS.length; i++) {
      const a = TRAM_STOPS[i].pos;
      const b = TRAM_STOPS[(i + 1) % TRAM_STOPS.length].pos;
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
      if (near(a[0] + dx * t, a[2] + dz * t, 4)) return false;
    }
    // ramp and main roads
    if (x + half > 160 && x - half < 220 && Math.abs(z - 130) < 18 + half) return false;
    return true;
  }

  private buildCity() {
    const rand = rng(90210);
    const signWords = ["ネオン", "HALCYON", "鳳凰", "VEX//9", "夢", "SYNTH NOODLE", "ORBITAL", "電脳", "REQUIEM", "KIRA-KIRA", "NULL BANK", "雨"];
    const signTex = signWords.map((w, i) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 128;
      const g = c.getContext("2d")!;
      const col = ["#ff4fd8", "#4ff2ff", "#ffd166", "#9d7bff", "#5cf2a2"][i % 5];
      g.fillStyle = "rgba(10,4,26,0.92)";
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = col;
      g.lineWidth = 6;
      g.strokeRect(8, 8, 240, 112);
      g.fillStyle = col;
      g.shadowColor = col;
      g.shadowBlur = 16;
      g.font = `900 ${w.length > 7 ? 30 : 52}px system-ui, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(w, 128, 56);
      g.font = "600 13px monospace";
      g.fillText("ELYSIUM-09 ▮▮▯ OPEN", 128, 100);
      const t = this.track(new THREE.CanvasTexture(c));
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      if (i % 3 === 0) this.signs.push({ tex: t, speed: 0.08 + (i % 4) * 0.03 });
      return this.track(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false }));
    });
    const signGeo = this.track(new THREE.PlaneGeometry(1, 1));
    const unit = this.track(new THREE.BoxGeometry(1, 1, 1));
    const styles: Record<string, { mat: THREE.Material; min: number; max: number; size: number; spacing: number; density: number }> = {
      neon: { mat: this.windowMaterial("#2a2350", ["#ff4fd8", "#4ff2ff", "#ffd9a0"]), min: 7, max: 34, size: 14, spacing: 25, density: 0.82 },
      industrial: { mat: this.windowMaterial("#4a382a", ["#ffb347", "#ff6b35", "#806040"]), min: 4, max: 15, size: 17, spacing: 36, density: 0.65 },
      skyline: { mat: this.windowMaterial("#24375c", ["#4fc3ff", "#ffffff", "#8fa8ff"]), min: 28, max: 84, size: 11, spacing: 30, density: 0.6 },
      research: { mat: this.windowMaterial("#26382e", ["#8dff6a", "#4ff2c8", "#3a6a50"]), min: 4, max: 17, size: 14, spacing: 34, density: 0.6 },
      core: { mat: this.windowMaterial("#2c244a", ["#d6b3ff", "#4ff2ff", "#8a70c0"]), min: 20, max: 60, size: 13, spacing: 36, density: 0.6 },
      outer: { mat: this.windowMaterial("#181430", ["#6040a0", "#305080", "#584070"]), min: 30, max: 90, size: 22, spacing: 34, density: 1 },
    };
    const buckets = new Map<THREE.Group, Map<THREE.Material, THREE.Matrix4[]>>();
    const put = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
      const ch = this.chunk(x, z);
      let b = buckets.get(ch);
      if (!b) buckets.set(ch, (b = new Map()));
      let l = b.get(mat);
      if (!l) b.set(mat, (l = []));
      this.dummy.position.set(x, y, z);
      this.dummy.scale.set(w, h, d);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      l.push(this.dummy.matrix.clone());
    };

    for (const d of DISTRICTS) {
      if (d.id === "undercity") continue;
      const st = styles[d.id];
      for (let gx = d.x - d.r; gx <= d.x + d.r; gx += st.spacing) {
        for (let gz = d.z - d.r; gz <= d.z + d.r; gz += st.spacing) {
          const x = gx + (rand() - 0.5) * 5;
          const z = gz + (rand() - 0.5) * 5;
          if (Math.hypot(x - d.x, z - d.z) > d.r || districtAt(x, z).id !== d.id) continue;
          if (rand() > st.density) continue;
          const w = st.size * (0.65 + rand() * 0.5);
          const dp = st.size * (0.65 + rand() * 0.5);
          if (!this.clearFor(x, z, Math.max(w, dp) / 2)) continue;
          if (Math.abs(x) > WORLD_HALF - 16 || Math.abs(z) > WORLD_HALF - 16) continue;
          let h = st.min + rand() * rand() * (st.max - st.min);
          if (d.id === "neon" && rand() < 0.3) h = 3.5 + rand() * 1.5;
          put(x, h / 2, z, w, h, dp, st.mat);
          this.addBlock(x - w / 2, x + w / 2, z - dp / 2, z + dp / 2, 0, h);
          // roof detail
          if (h > 9) put(x + w * 0.2, h + 0.6, z - dp * 0.2, w * 0.25, 1.2, dp * 0.25, st.mat);
          const ch = this.chunk(x, z);
          if (d.id === "neon" || (d.id === "skyline" && rand() < 0.4)) {
            const s = new THREE.Mesh(signGeo, signTex[Math.floor(rand() * signTex.length)]);
            const face = Math.floor(rand() * 4);
            const sw = Math.min(8, (face < 2 ? w : dp) * 0.7);
            s.scale.set(sw, sw * 0.5, 1);
            const y = Math.max(3, Math.min(h - sw * 0.3, 4 + rand() * 9));
            if (face === 0) s.position.set(x, y, z + dp / 2 + 0.08);
            else if (face === 1) {
              s.position.set(x, y, z - dp / 2 - 0.08);
              s.rotation.y = Math.PI;
            } else if (face === 2) {
              s.position.set(x + w / 2 + 0.08, y, z);
              s.rotation.y = Math.PI / 2;
            } else {
              s.position.set(x - w / 2 - 0.08, y, z);
              s.rotation.y = -Math.PI / 2;
            }
            ch.add(s);
            if (rand() < 0.4) this.lampSpots.push({ p: s.position.clone().add(new THREE.Vector3(0, -1, 2)), c: d.accent[Math.floor(rand() * 3)] });
          }
          if (d.id === "industrial" && rand() < 0.6) {
            const hh = h + 8 + rand() * 10;
            const m = mesh(ch, cyl(1.2, 1.6, 1, 10), toon("#3a2e28"), x - w * 0.25, hh / 2, z + dp * 0.2);
            m.scale.y = hh;
            mesh(ch, torus(1.35, 0.14), glow("#ff6b35", 1.6), x - w * 0.25, hh - 0.6, z + dp * 0.2).rotation.x = Math.PI / 2;
          }
          if (d.id === "core") mesh(ch, box(0.3, h, 0.3), glow("#d6b3ff", 1.3), x + w / 2, h / 2, z + dp / 2);
          if (d.id === "research" && rand() < 0.5) mesh(ch, sphere(2.2), glow("#3adf70", 0.7), x, h, z);
        }
      }
    }
    // skyline horizon outside the playable area
    for (let a = 0; a < 150; a++) {
      const side = a % 4;
      const t = (rand() - 0.5) * WORLD_HALF * 2.1;
      const off = WORLD_HALF + 12 + rand() * 40;
      const x = side === 0 ? off : side === 1 ? -off : t;
      const z = side === 2 ? off : side === 3 ? -off : t;
      const h = 30 + rand() * 80;
      put(x, h / 2, z, 16 + rand() * 14, h, 16 + rand() * 14, styles.outer.mat);
    }
    buckets.forEach((byMat, ch) =>
      byMat.forEach((list, mat) => {
        const im = new THREE.InstancedMesh(unit, mat, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.receiveShadow = true;
        ch.add(im);
      }),
    );
  }

  private solid(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: string, edge?: string) {
    const m = mesh(parent, box(1, 1, 1), toon(color), x, y, z);
    m.scale.set(w, h, d);
    m.receiveShadow = true;
    if (edge) {
      for (const s of [-1, 1]) {
        mesh(parent, box(1, 1, 1), glow(edge, 1.5), x, y + h / 2 + 0.03, z + (s * d) / 2).scale.set(w, 0.08, 0.12);
        mesh(parent, box(1, 1, 1), glow(edge, 1.5), x + (s * w) / 2, y + h / 2 + 0.03, z).scale.set(0.12, 0.08, d);
      }
    }
    return this.colliders.add({ x1: x - w / 2, x2: x + w / 2, y1: y - h / 2, y2: y + h / 2, z1: z - d / 2, z2: z + d / 2 });
  }

  private buildStructures() {
    const g = this.group;
    // climbable platforms
    for (const [x, top, z, w, d] of PLATFORMS) {
      this.solid(g, x, top - 0.4, z, w, 0.8, d, "#2c3660", "#4ff2ff");
      const col = mesh(g, cyl(0.25, 0.5, 1, 8), toon("#1a2038"), x, (top - 0.8) / 2, z);
      col.scale.y = Math.max(0.1, top - 0.8);
      col.visible = top < 20;
      if (top >= 20) mesh(g, cone(1.6, 3, 8), glow("#4fc3ff", 0.8), x, top - 2.3, z).rotation.x = Math.PI;
      this.anchors.push({ pos: new THREE.Vector3(x, top + 0.6, z) });
    }
    // summit
    this.solid(g, 0, 59.5, -197, 48, 1, 48, "#343c6c", "#ffd166");
    this.anchors.push({ pos: new THREE.Vector3(0, 60.6, -176) });
    for (const [x, z] of [[-22, -175], [22, -175], [-22, -219], [22, -219]]) {
      mesh(g, cyl(0.5, 0.8, 6), toon("#1c2244"), x, 63, z);
      mesh(g, sphere(0.6), glow("#4fc3ff", 2.5), x, 66.6, z);
    }
    for (const p of ANCHORS) {
      const v = new THREE.Vector3(...p);
      this.anchors.push({ pos: v });
      mesh(g, torus(0.6, 0.1), glow("#4fc3ff", 2.5), v.x, v.y, v.z);
      mesh(g, sphere(0.18), glow("#ffffff", 2), v.x, v.y, v.z);
    }
    // wall-run billboards on the neon boulevard
    for (const [x, z] of [[-12.5, 120], [12.5, 90], [-12.5, 60], [12.5, 30]]) this.solid(g, x, 3.5, z, 0.6, 7, 20, "#1c1638", "#ff4fd8");
    // Undercity roof, pillars and stalls
    this.colliders.add({ x1: 215, x2: 400, y1: -1.2, y2: 0, z1: 60, z2: 205 });
    const roofMat = this.track(new THREE.MeshStandardMaterial({ color: "#1c0d18", roughness: 0.9 }));
    const roof = new THREE.Mesh(this.track(new THREE.BoxGeometry(185, 1, 145)), roofMat);
    roof.position.set(307.5, -0.56, 132.5);
    g.add(roof);
    for (let x = 235; x < 400; x += 32)
      for (let z = 76; z < 205; z += 36) {
        const nearArena = Object.values(ARENAS).some((a) => Math.hypot(x - a.x, z - a.z) < a.r + 3);
        const nearStuff = [...NPCS, ...INTERACTS].some((n) => Math.hypot(x - n.pos[0], z - n.pos[2]) < 6);
        mesh(g, box(1.6, 0.12, 14), glow("#ff3864", 1.3), x, -1.3, z);
        if (nearArena || nearStuff) continue;
        this.solid(g, x, -8.6, z, 4, 14.8, 4, "#3a1c2c", "#ff8a5c");
        this.lampSpots.push({ p: new THREE.Vector3(x + 5, -9, z + 5), c: "#ff3864" });
      }
    for (const [x, z, col] of [[276, 152, "#c77dff"], [306, 92, "#ff3864"], [262, 140, "#ff8a5c"], [292, 122, "#ffd166"], [314, 118, "#4ff2ff"]] as const) {
      this.solid(g, x, -15.4, z, 5, 1.2, 1.6, "#4a2438", col);
      mesh(g, box(6, 0.15, 3), glow(col, 0.6), x, -12.6, z);
      for (const s of [-1, 1]) mesh(g, cyl(0.08, 0.08, 3), toon("#222233"), x + s * 2.7, -14.4, z);
      this.lampSpots.push({ p: new THREE.Vector3(x, -12, z + 1), c: col });
    }
    // secret rooms: sealed alcoves opened by hacking
    for (const id of ["secret1", "secret2"]) {
      const s = INTERACTS.find((i) => i.id === id)!;
      const [x, , z] = s.pos;
      this.solid(g, x, 3, z - 17, 12, 6, 1, "#241c3a", "#c77dff");
      for (const side of [-1, 1]) this.solid(g, x + side * 6, 3, z - 9, 1, 6, 17, "#241c3a", "#c77dff");
      this.solid(g, x - 4, 3, z - 1, 3, 6, 1, "#241c3a");
      this.solid(g, x + 4, 3, z - 1, 3, 6, 1, "#241c3a");
      this.solid(g, x, 6.3, z - 9, 13, 0.6, 17, "#1a1430");
    }
    // Ether Core perimeter and gate
    this.solid(g, 175, 20, -190, 50, 40, 2, "#261e44", "#d6b3ff");
    this.solid(g, 341, 20, -190, 238, 40, 2, "#261e44", "#d6b3ff");
    this.solid(g, 150, 20, -325, 2, 40, 270, "#261e44", "#d6b3ff");
    this.gate = mesh(g, box(22, 22, 0.8), this.track(new THREE.MeshBasicMaterial({ color: new THREE.Color("#b060ff").multiplyScalar(1.4), transparent: true, opacity: 0.45 })), 211, 11, -190);
    this.gateBox = this.colliders.add({ x1: 200, x2: 222, y1: 0, y2: 40, z1: -191, z2: -189 });
    // central core spire
    for (let i = 0; i < 6; i++) {
      const r = mesh(g, torus(10 - i, 0.35), glow(i % 2 ? "#4ff2ff" : "#d6b3ff", 1.8), 270, 20 + i * 9, -368);
      r.rotation.x = Math.PI / 2;
      this.holos.push(r);
    }
    mesh(g, cyl(2.5, 5, 90, 12), glow("#8a5cff", 1.1), 270, 45, -368);
    this.colliders.add({ x1: 265, x2: 275, y1: 0, y2: 90, z1: -373, z2: -363 });
    // boss arena pylons & boundary marks
    for (const [name, a] of Object.entries(ARENAS)) {
      const col = name === "pit" ? "#ff3864" : "#9d7bff";
      mesh(g, torus(a.r, 0.12), glow(col, 0.9), a.x, a.y + 0.06, a.z).rotation.x = Math.PI / 2;
    }
    // canal bridges
    for (const z of [62, 100]) this.solid(g, -280, -0.25, z, 16, 0.5, 6, "#4a3a2a", "#ffb347");
    this.solid(g, 141, -0.25, 111, 62, 0.5, 4, "#2a2448", "#4ff2ff");
    // machinery
    const rand = rng(777);
    for (let i = 0; i < 26; i++) {
      const x = -300 + (rand() - 0.5) * 230;
      const z = 90 + (rand() - 0.5) * 230;
      if (!this.clearFor(x, z, 4)) continue;
      const gear = mesh(g, torus(3, 0.6), toon("#6a4a30"), x, 3.4, z, 0.04);
      this.holos.push(gear);
      this.solid(g, x, 0.6, z, 5, 1.2, 2.4, "#33281f", "#ff6b35");
    }
    // destructible crates
    const crateMat = toon("#5a4a7a");
    const clusters: [number, number, number][] = [[14, 0, 205], [-16, 0, 190], [-245, 0, 70], [-330, 0, 135], [268, -16, 120], [330, -16, 170], [-10, 0, 40], [-230, 0, -225], [230, 0, -240], [80, 0, 175]];
    for (const [cx, cy, cz] of clusters)
      for (let i = 0; i < 4; i++) {
        const home = new THREE.Vector3(cx + (i % 2) * 1.3 + rand() * 0.4, cy + 0.55, cz + Math.floor(i / 2) * 1.3);
        const m = mesh(g, box(1.1, 1.1, 1.1), crateMat, home.x, home.y, home.z, 0.04);
        mesh(m, box(1.14, 0.1, 1.14), glow("#4ff2ff", 0.9));
        this.crates.push({ mesh: m, alive: true, home, respawn: 0 });
      }
    // lift to the summit (powered once SERAPH falls)
    const lift = new THREE.Group();
    mesh(lift, box(7, 0.5, 7), toon("#4a4470"), 0, -0.25, 0, 0.02);
    mesh(lift, torus(3, 0.1), glow("#ffd166", 1.8), 0, 0.03, 0).rotation.x = Math.PI / 2;
    lift.position.set(-28, 0.12, -184);
    g.add(lift);
    const lbox = this.colliders.add({ x1: -31.5, x2: -24.5, y1: -0.4, y2: 0.12, z1: -187.5, z2: -180.5 });
    this.lift = { mesh: lift, box: lbox, y: 0.12, target: 0.12, x: -28, z: -184 };
    // boundary walls
    const H = WORLD_HALF;
    this.addBlock(-H - 4, -H, -H, H, -20, 200);
    this.addBlock(H, H + 4, -H, H, -20, 200);
    this.addBlock(-H, H, -H - 4, -H, -20, 200);
    this.addBlock(-H, H, H, H + 4, -20, 200);
  }

  private buildInteractables() {
    for (const def of INTERACTS) {
      if (def.kind === "trial" || def.kind === "arena" || def.kind === "terminal" || def.kind === "chest") {
        /* handled by the switch below */
      }
      const g = new THREE.Group();
      g.position.set(...def.pos);
      this.buildProp(g, def);
      this.group.add(g);
      this.interactMeshes.set(def.id, g);
      if (def.kind === "secretdoor") {
        const [x, , z] = def.pos;
        g.userData.box = this.colliders.add({ x1: x - 2.5, x2: x + 2.5, y1: 0, y2: 6, z1: z - 1.5, z2: z - 0.5, phase: false });
      }
    }
  }

  private buildProp(g: THREE.Group, def: InteractDef) {
    const dark = toon("#252040");
    const spin = (o: THREE.Object3D) => {
      o.userData.spin = true;
      return o;
    };
    switch (def.kind) {
      case "terminal":
        mesh(g, cyl(1.1, 1.3, 0.25), dark, 0, 0.12, 0);
        mesh(g, box(0.5, 1.8, 0.3), dark, 0, 1, 0, 0.05);
        mesh(g, box(0.4, 0.5, 0.05), glow("#4ff2ff", 1.6), 0, 1.5, 0.18);
        spin(mesh(g, torus(0.9, 0.05), glow("#4ff2ff", 2), 0, 2.6, 0)).rotation.x = 1.2;
        break;
      case "chest":
        mesh(g, box(1.3, 0.6, 0.9), toon("#40366a"), 0, 0.32, 0, 0.05);
        g.userData.lid = mesh(g, box(1.34, 0.24, 0.94), toon("#6a5aa8"), 0, 0.74, 0, 0.05);
        mesh(g, box(1.36, 0.07, 0.96), glow("#ffd166", 2), 0, 0.61, 0);
        break;
      case "log":
        spin(mesh(g, box(0.4, 0.4, 0.4), glow("#5cf2a2", 1.5), 0, 1.3, 0)).rotation.set(0.7, 0.7, 0);
        break;
      case "console":
        mesh(g, box(1.4, 1, 0.8), dark, 0, 0.5, 0, 0.05);
        g.userData.screen = mesh(g, box(1.1, 0.6, 0.1), glow("#ffb347", 1.7), 0, 1.35, -0.1);
        break;
      case "vault":
        mesh(g, box(1, 4, 4), toon("#5a2a40"), 1, 2, 0, 0.03);
        g.userData.screen = mesh(g, torus(1.2, 0.2), glow("#ff3864", 2), 0.4, 2, 0);
        g.userData.screen.rotation.y = Math.PI / 2;
        break;
      case "memory":
        spin(mesh(g, cone(0.6, 1.6, 6), glow("#8dff6a", 1.4), 0, 2.2, 0));
        spin(mesh(g, cone(0.6, 0.8, 6), glow("#8dff6a", 1.4), 0, 1, 0)).rotation.x = Math.PI;
        mesh(g, cyl(0.9, 1.1, 0.3), dark, 0, 0.15, 0);
        break;
      case "recorder":
        spin(mesh(g, cyl(0.25, 0.25, 0.5), glow("#ff77c8", 1.3), 0, 1, 0));
        break;
      case "jammer":
        mesh(g, cyl(0.2, 0.5, 4), dark, 0, 2, 0, 0.06);
        g.userData.screen = mesh(g, sphere(0.5), glow("#ff2222", 2.5), 0, 4.3, 0);
        break;
      case "crate":
        mesh(g, box(1, 1, 1), toon("#b86a30"), 0, 0.5, 0, 0.06);
        spin(mesh(g, torus(0.5, 0.05), glow("#ffd166", 2), 0, 1.6, 0));
        break;
      case "arena":
        mesh(g, box(1, 1.2, 1), dark, 0, 0.6, 0, 0.05);
        mesh(g, sphere(0.35), glow("#ff2233", 2.5), 0, 1.4, 0);
        break;
      case "trial":
        mesh(g, cyl(0.7, 0.9, 0.3), dark, 0, 0.15, 0);
        mesh(g, cyl(0.25, 0.25, 6, 8), this.track(new THREE.MeshBasicMaterial({ color: new THREE.Color("#3aff88").multiplyScalar(2), transparent: true, opacity: 0.45 })), 0, 3, 0);
        break;
      case "secretdoor":
        g.userData.door = mesh(g, box(5, 6, 0.6), toon("#3a2a5c"), 0, 3, -1, 0.02);
        mesh(g.userData.door, box(3.5, 0.15, 0.1), glow("#c77dff", 2), 0, 0, 0.36);
        break;
    }
  }

  private buildAtmosphere() {
    const n = 2600;
    const pos = new Float32Array(n * 6);
    const end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 80;
      const y = Math.random() * 40;
      const z = (Math.random() - 0.5) * 80;
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2 + 1] = 1;
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    this.rainMat = this.track(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.35 } },
      vertexShader: `attribute float aEnd; uniform float uTime; void main(){ vec3 p=position; p.y=mod(p.y-uTime*34.0,40.0)-8.0-aEnd*0.8; p.x+=aEnd*0.08; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform float uOpacity; void main(){ gl_FragColor=vec4(0.6,0.75,1.0,uOpacity); }`,
    }));
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.rain.frustumCulled = false;
    this.group.add(this.rain);

    // holograms
    const holoMat = this.track(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.windowUniforms.uTime },
      vertexShader: `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uTime; varying vec3 vP; void main(){ float s=0.5+0.5*sin(vP.y*7.0-uTime*5.0); vec3 c=mix(vec3(0.2,0.9,1.0),vec3(1.0,0.3,0.85),0.5+0.5*sin(vP.y*0.5+uTime)); gl_FragColor=vec4(c,0.12+s*0.22); }`,
    }));
    const shapes = [new THREE.TorusKnotGeometry(2.4, 0.5, 80, 10), new THREE.IcosahedronGeometry(3, 0), new THREE.OctahedronGeometry(3.4)];
    shapes.forEach((s) => this.track(s));
    ([[0, 17, 196], [-34, 22, 110], [40, 15, 60], [-200, 20, 110], [0, 36, -60], [240, 30, -210]] as const).forEach(([x, y, z], i) => {
      const h = new THREE.Mesh(shapes[i % 3], holoMat);
      h.position.set(x, y, z);
      this.group.add(h);
      this.holos.push(h);
      this.lampSpots.push({ p: new THREE.Vector3(x, y - 8, z), c: i % 2 ? "#ff4fd8" : "#4ff2ff" });
    });
    // street lamps along the boulevard
    for (let z = -40; z <= 300; z += 34) {
      for (const s of [-1, 1]) {
        const x = s * 9;
        mesh(this.group, cyl(0.1, 0.16, 5), toon("#1c1a30"), x, 2.5, z);
        const col = (z / 34) % 2 === 0 ? "#4ff2ff" : "#ff4fd8";
        mesh(this.group, sphere(0.25), glow(col, 2.6), x, 5.2, z);
        this.lampSpots.push({ p: new THREE.Vector3(x * 0.8, 4.6, z), c: col });
      }
    }
    for (const a of Object.values(ARENAS)) this.lampSpots.push({ p: new THREE.Vector3(a.x, a.y + 10, a.z), c: "#b09aff" });
    for (const n of NPCS) this.lampSpots.push({ p: new THREE.Vector3(n.pos[0] + 2, n.pos[1] + 4, n.pos[2] + 2), c: "#ffd9b0" });
  }

  private buildTransport() {
    const rand = rng(4242);
    const data = Array.from({ length: 70 }, (_, i) => ({
      x: (rand() - 0.5) * 700,
      y: 38 + (i % 4) * 14,
      z: (rand() - 0.5) * 700,
      dir: rand() > 0.5 ? 1 : -1,
      axis: i % 2,
      speed: 18 + rand() * 24,
    }));
    const geo = this.track(new THREE.BoxGeometry(3.4, 0.7, 1.4));
    const im = new THREE.InstancedMesh(geo, glow("#7a5cff", 1.4), data.length);
    im.frustumCulled = false;
    this.group.add(im);
    this.traffic = { mesh: im, data };

    const tram = new THREE.Group();
    mesh(tram, box(3.4, 0.4, 9), toon("#4a4a78"), 0, 0.5, 0, 0.02);
    mesh(tram, box(3.6, 0.3, 9.4), toon("#6a6aa8"), 0, 3.6, 0, 0.02);
    for (const x of [-1.6, 1.6])
      for (const z of [-4.2, 0, 4.2]) mesh(tram, box(0.15, 2.8, 0.15), toon("#2a2a48"), x, 2.1, z);
    for (const x of [-1.72, 1.72]) mesh(tram, box(0.08, 0.15, 9), glow("#4ff2ff", 2), x, 0.75, 0);
    mesh(tram, box(2, 0.3, 0.1), glow("#ffd166", 3), 0, 3.2, 4.75);
    this.group.add(tram);
    this.tram = { group: tram, index: 0, t: 0, wait: 7, pos: new THREE.Vector3(...TRAM_STOPS[0].pos), yaw: 0 };
    for (let i = 0; i < TRAM_STOPS.length; i++) {
      const a = new THREE.Vector3(...TRAM_STOPS[i].pos);
      const b = new THREE.Vector3(...TRAM_STOPS[(i + 1) % TRAM_STOPS.length].pos);
      const len = a.distanceTo(b);
      const ang = Math.atan2(b.x - a.x, b.z - a.z);
      const rail = mesh(this.group, box(1, 1, 1), glow("#4ff2ff", 0.6), (a.x + b.x) / 2, 0.06, (a.z + b.z) / 2);
      rail.scale.set(0.25, 0.05, len);
      rail.rotation.y = ang;
      const s = TRAM_STOPS[i].pos;
      mesh(this.group, cyl(0.12, 0.12, 4), toon("#2a2a48"), s[0] + 3, 2, s[2]);
      mesh(this.group, box(1.6, 0.7, 0.15), glow("#ffd166", 1.5), s[0] + 3, 4.2, s[2]);
    }
  }

  setInteractState(id: string, opened: boolean) {
    const g = this.interactMeshes.get(id);
    if (!g) return;
    const def = INTERACTS.find((i) => i.id === id)!;
    if (def.kind === "chest") {
      const lid = g.userData.lid as THREE.Mesh;
      lid.position.set(0, opened ? 1 : 0.74, opened ? -0.4 : 0);
      lid.rotation.x = opened ? -1.1 : 0;
    } else if (def.kind === "secretdoor") {
      (g.userData.door as THREE.Mesh).visible = !opened;
      (g.userData.box as Box).off = opened;
    } else if (def.kind === "log" || def.kind === "recorder" || def.kind === "crate" || def.kind === "jammer") {
      g.visible = !opened;
    } else if (g.userData.screen) {
      (g.userData.screen as THREE.Mesh).material = glow(opened ? "#3aff88" : "#ffb347", 1.7);
    }
  }

  setGate(open: boolean) {
    if (open === this.gateOpen) return;
    this.gateOpen = open;
    this.gate.visible = !open;
    this.gateBox.off = open;
  }

  breakCrate(c: Crate) {
    c.alive = false;
    c.mesh.visible = false;
    c.respawn = 45;
  }

  update(dt: number, time: number, timeOfDay: number, focus: THREE.Vector3, camPos: THREE.Vector3, drawDist: number) {
    const night = 0.5 + 0.5 * Math.cos((timeOfDay - 0) * Math.PI * 2 + Math.PI * 0.4);
    const nightness = 0.35 + 0.65 * night;
    this.windowUniforms.uTime.value = time;
    this.windowUniforms.uNight.value = nightness;
    const d = districtAt(focus.x, focus.z);
    const under = focus.y < -4;
    const fog = this.scene.fog as THREE.FogExp2;
    const fogColor = new THREE.Color(under ? "#2a0812" : d.fog).lerp(new THREE.Color("#4a4f80"), (1 - nightness) * (under ? 0 : 0.6));
    fog.color.lerp(fogColor, 1 - Math.exp(-2 * dt));
    fog.density = under ? 0.016 : Math.max(0.0052, 1.5 / drawDist);
    this.skyMat.uniforms.uHorizon.value.lerp(new THREE.Color(d.color).multiplyScalar(0.22 + (1 - nightness) * 0.7), 1 - Math.exp(-dt));
    this.skyMat.uniforms.uTop.value.set("#05030f").lerp(new THREE.Color("#4a6ab0"), (1 - nightness) * 0.9);
    this.skyMat.uniforms.uNight.value = nightness;
    this.skyMat.uniforms.uTime.value = time;
    this.sky.position.copy(camPos);
    this.hemi.intensity = under ? 0.8 : 1.1 + (1 - nightness) * 1.2;
    this.sun.intensity = under ? 0.3 : 1.2 + (1 - nightness) * 1.4;
    this.sun.position.set(focus.x + 30, focus.y + 60, focus.z + 24);
    this.sun.target.position.copy(focus);

    this.rain.position.set(camPos.x, camPos.y - 14, camPos.z);
    this.rain.visible = !under && this.rainAmount > 0.02;
    const weather = 0.55 + 0.45 * Math.sin(time * 0.013 + 1);
    this.rainAmount = d.id === "core" ? 0.2 : weather;
    this.rainMat.uniforms.uTime.value = time;
    this.rainMat.uniforms.uOpacity.value = 0.34 * this.rainAmount;

    for (const s of this.signs) s.tex.offset.x = (time * s.speed) % 1;
    for (const h of this.holos) h.rotation.y += dt * 0.3;
    for (const m of this.waterMats) m.uniforms.uTime.value = time;
    this.interactMeshes.forEach((g) => {
      if (g.position.distanceToSquared(focus) < 3600) for (const c of g.children) if (c.userData.spin) c.rotation.y += dt * 1.6;
    });
    this.chunks.forEach((c) => (c.group.visible = Math.hypot(c.x - focus.x, c.z - focus.z) < drawDist + 70));

    // nearest light sources get the real point lights
    const near = this.lampSpots
      .map((l) => ({ l, d: l.p.distanceToSquared(focus) }))
      .sort((a, b) => a.d - b.d);
    this.lamps.forEach((light, i) => {
      const n = near[i];
      if (n && n.d < 2500) {
        light.position.copy(n.l.p);
        light.color.set(n.l.c);
        light.intensity = 14 * Math.min(1, (2500 - n.d) / 900) * (0.5 + nightness * 0.5);
      } else light.intensity = 0;
    });

    if (this.traffic) {
      this.traffic.data.forEach((v, i) => {
        if (v.axis) v.x += v.dir * v.speed * dt;
        else v.z += v.dir * v.speed * dt;
        if (Math.abs(v.x) > 400) v.x = -Math.sign(v.x) * 400;
        if (Math.abs(v.z) > 400) v.z = -Math.sign(v.z) * 400;
        this.dummy.position.set(v.x, v.y, v.z);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.rotation.set(0, v.axis ? 0 : Math.PI / 2, 0);
        this.dummy.updateMatrix();
        this.traffic!.mesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.traffic.mesh.instanceMatrix.needsUpdate = true;
    }

    // tram
    const tr = this.tram;
    if (tr.wait > 0) tr.wait -= dt;
    else {
      const a = new THREE.Vector3(...TRAM_STOPS[tr.index].pos);
      const b = new THREE.Vector3(...TRAM_STOPS[(tr.index + 1) % TRAM_STOPS.length].pos);
      const len = a.distanceTo(b);
      tr.t += (dt * 22) / len;
      tr.yaw = Math.atan2(b.x - a.x, b.z - a.z);
      if (tr.t >= 1) {
        tr.t = 0;
        tr.index = (tr.index + 1) % TRAM_STOPS.length;
        tr.wait = 7;
        tr.pos.copy(b);
      } else tr.pos.lerpVectors(a, b, tr.t);
    }
    tr.group.position.copy(tr.pos);
    tr.group.rotation.y = tr.yaw;

    // lift
    const l = this.lift;
    if (Math.abs(l.target - l.y) > 0.01) {
      l.y += Math.sign(l.target - l.y) * Math.min(Math.abs(l.target - l.y), 10 * dt);
      l.mesh.position.y = l.y;
      l.box.y2 = l.y;
      l.box.y1 = l.y - 0.5;
    }

    for (const c of this.crates) {
      if (!c.alive) {
        c.respawn -= dt;
        if (c.respawn <= 0 && c.home.distanceTo(focus) > 30) {
          c.alive = true;
          c.mesh.visible = true;
          c.mesh.position.copy(c.home);
        }
      }
    }
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose());
    this.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.scene.remove(this.group);
  }
}
