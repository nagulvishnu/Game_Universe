import * as THREE from 'three';
import { NPCS, OBJECTS, REGIONS, REGION_IDS, TOWNS } from '../data/world';
import { BOSSES } from '../data/bosses';
import { Geo, sharedToon, disposeObject, toonMat } from '../models/toon';
import { CLIMBS } from '../data/climbs';
import { propGeometry, TREE_RADIUS } from './props';
import { buildRegion, type Built } from './structures';
import { terrainHeight, cellRegion, hash, noise, clamp, smooth, roadDistance, liquidAt, RIVERS, onIce, ARENA_ORIGIN } from './terrain';
import type { Physics, Obstacle } from './physics';
import type { Quality, RegionId } from '../types';

export const CHUNK = 50;
export const QUALITY: Record<Quality, { radius: number; seg: number; grass: number; trees: number; shadows: number; dpr: number; particles: number }> = {
  performance: { radius: 2, seg: 14, grass: 0, trees: 0.6, shadows: 0, dpr: 0.75, particles: 0.4 },
  low: { radius: 2, seg: 18, grass: 60, trees: 0.8, shadows: 0, dpr: 1, particles: 0.6 },
  medium: { radius: 3, seg: 22, grass: 180, trees: 1, shadows: 1024, dpr: 1.25, particles: 1 },
  high: { radius: 4, seg: 25, grass: 380, trees: 1, shadows: 2048, dpr: 1.5, particles: 1 },
};

interface Chunk { group: THREE.Group; obstacles: Obstacle[] }

/** Vegetation dissolves when it would sit between the camera and the hero. */
const foliageMat = toonMat();
foliageMat.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    float camDist = length(vViewPosition);
    if (camDist < 7.0 && fract(dot(floor(gl_FragCoord.xy), vec2(0.7548777, 0.5698403))) > smoothstep(3.0, 7.0, camDist)) discard;`);
};

const liquidShader = (a: number, b: number, lava: boolean) =>
  new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { a: { value: new THREE.Color(a) }, b: { value: new THREE.Color(b) } }]),
    fog: true,
    transparent: !lava,
    side: THREE.DoubleSide,
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float uTime; varying vec3 vP;
      void main(){ vec4 wp = modelMatrix*vec4(position,1.0);
        wp.y += sin(wp.x*.35+uTime*1.6)*.07 + cos(wp.z*.27+uTime*1.1)*.07; vP = wp.xyz;
        vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform vec3 a; uniform vec3 b; uniform float uTime; varying vec3 vP;
      void main(){
        float w = sin(vP.x*.55+uTime*1.3+sin(vP.z*.4))*sin(vP.z*.6-uTime+sin(vP.x*.3));
        float l = smoothstep(.45,.75,abs(w));
        vec3 c = mix(a,b,l);
        ${lava ? 'c += vec3(.25,.08,0.)*(0.5+0.5*sin(uTime*2.+vP.x*.2));' : 'c += vec3(.55)*smoothstep(.93,1.,abs(w));'}
        gl_FragColor = vec4(c, ${lava ? '1.0' : '0.78'});
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`,
  });

export class World {
  root = new THREE.Group();
  private chunks = new Map<string, Chunk>();
  private regions = new Map<RegionId, Built>();
  private liquids = new THREE.Group();
  private time = { value: 0 };
  quality: Quality = 'medium';
  opened = new Set<string>();

  sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
  hemi = new THREE.HemisphereLight(0xcfe6ff, 0x556644, 1.1);
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private clouds = new THREE.Group();
  private weatherPts: THREE.Points;
  private weatherKind = 'clear';
  private fogColor = new THREE.Color();
  private skyColor = new THREE.Color();
  private scene: THREE.Scene;
  private phys: Physics;

  constructor(scene: THREE.Scene, phys: Physics) {
    this.scene = scene;
    this.phys = phys;
    scene.add(this.root, this.liquids, this.hemi, this.sun, this.sun.target);
    scene.fog = new THREE.Fog(0xbfdcc8, 60, 200);
    scene.background = new THREE.Color(0x87c8f0);
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -38;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 38;
    this.sun.shadow.camera.far = 140;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float day; varying vec3 vD;
        void main(){ float h = clamp(vD.y*1.6,0.,1.); vec3 c = mix(bottom, top, pow(h,.7));
          float s = max(dot(vD, sunDir),0.); c += vec3(1.,.85,.6)*(pow(s,600.)*1.5+pow(s,12.)*.18)*day;
          float m = max(dot(vD, -sunDir),0.); c += vec3(.8,.85,1.)*smoothstep(.9993,.9996,m)*(1.-day);
          gl_FragColor = vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 14), this.skyMat);
    this.sky.frustumCulled = false;
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = hash(i, 1) * Math.PI * 2, e = Math.asin(hash(i, 2));
      sp.set([Math.cos(a) * Math.cos(e) * 400, Math.sin(e) * 400 + 4, Math.sin(a) * Math.cos(e) * 400], i * 3);
    }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, transparent: true, fog: false, sizeAttenuation: false }));
    const cg = new Geo();
    for (let i = 0; i < 26; i++) {
      const a = hash(i, 11) * Math.PI * 2, r = 130 + hash(i, 12) * 200, y = 70 + hash(i, 13) * 50;
      for (let j = 0; j < 4; j++) cg.add(new THREE.IcosahedronGeometry(9 + hash(i, j) * 8, 1), 0xffffff, { p: [Math.cos(a) * r + j * 11 - 16, y + (j % 2) * 4, Math.sin(a) * r], s: [1.2, 0.45, 0.8] });
    }
    const cm = new THREE.Mesh(cg.build(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false, depthWrite: false }));
    this.clouds.add(cm);
    scene.add(this.sky, this.stars, this.clouds);

    const wp = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) wp.set([(Math.random() - 0.5) * 60, Math.random() * 30, (Math.random() - 0.5) * 60], i * 3);
    this.weatherPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wp, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false }));
    this.weatherPts.frustumCulled = false;
    scene.add(this.weatherPts);
    this.buildLiquids();
  }

  private buildLiquids() {
    const water = liquidShader(0x1f86b8, 0x56c8d8, false);
    const lava = liquidShader(0xd9360a, 0xffc22a, true);
    for (const m of [water, lava]) m.uniforms.uTime = this.time;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(260, 520, 64, 100).rotateX(-Math.PI / 2), water);
    sea.position.set(-468, 0, 0);
    this.liquids.add(sea);
    for (const r of RIVERS) {
      const pos: number[] = [];
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
        const nx = (-dz / l) * (r.width + 0.5), nz = (dx / l) * (r.width + 0.5);
        const n = Math.ceil(l / 3);
        for (let j = 0; j < n; j++) {
          const t0 = j / n, t1 = (j + 1) / n;
          const p = (t: number, s: number) => [ax + dx * t + nx * s, r.level + i * 0.004, az + dz * t + nz * s];
          pos.push(...p(t0, -1), ...p(t0, 1), ...p(t1, -1), ...p(t0, 1), ...p(t1, 1), ...p(t1, -1));
        }
      }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.liquids.add(new THREE.Mesh(g, r.kind === 'water' ? water : lava));
    }
  }

  setQuality(q: Quality) {
    if (q === this.quality && this.chunks.size) return;
    this.quality = q;
    const s = QUALITY[q].shadows;
    this.sun.castShadow = s > 0;
    if (s) { this.sun.shadow.mapSize.set(s, s); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.clear();
  }

  private clearChunk(c: Chunk) {
    c.obstacles.forEach((o) => this.phys.remove(o));
    c.group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      else if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
    c.group.removeFromParent();
  }

  clear() {
    this.chunks.forEach((c) => this.clearChunk(c));
    this.chunks.clear();
    this.regions.forEach((b) => this.clearRegion(b));
    this.regions.clear();
  }

  private clearRegion(b: Built) {
    b.obstacles.forEach((o) => this.phys.remove(o));
    disposeObject(b.group);
  }

  rebuildRegion(id: RegionId) {
    const b = this.regions.get(id);
    if (b) { this.clearRegion(b); this.regions.delete(id); }
  }
  object(id: string) {
    for (const b of this.regions.values()) { const o = b.objects.get(id); if (o) return o; }
    return undefined;
  }
  get stats() { return { chunks: this.chunks.size, regions: this.regions.size }; }

  private blocked(x: number, z: number) {
    for (const t of Object.values(TOWNS)) if ((x - t.x) ** 2 + (z - t.z) ** 2 < 31 * 31) return true;
    for (const b of Object.values(BOSSES)) if ((x - b.arena[0]) ** 2 + (z - b.arena[1]) ** 2 < 39 * 39) return true;
    for (const o of OBJECTS) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.kind === 'thorns' ? 49 : 20)) return true;
    for (const n of NPCS) if ((x - n.x) ** 2 + (z - n.z) ** 2 < 9) return true;
    if (Math.abs(x) < 10 && Math.abs(z - 150) < 28) return true;
    for (const c of CLIMBS) if ((x - c.x) ** 2 + (z - c.z) ** 2 < 100) return true;
    return false;
  }

  private buildChunk(cx: number, cz: number, detail: boolean): Chunk {
    const q = QUALITY[this.quality];
    const group = new THREE.Group();
    const obstacles: Obstacle[] = [];
    const x0 = cx * CHUNK, z0 = cz * CHUNK, seg = q.seg, st = CHUNK / seg;
    const pos = new Float32Array((seg + 1) * (seg + 1) * 3), col = new Float32Array((seg + 1) * (seg + 1) * 3);
    const c = new THREE.Color(), c2 = new THREE.Color();
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const x = x0 + i * st, z = z0 + j * st, k = (j * (seg + 1) + i) * 3;
      const h = terrainHeight(x, z);
      pos.set([x, h, z], k);
      const id = cellRegion(x, z);
      const R = id ? REGIONS[id] : REGIONS.tidemark;
      const n = noise(x * 0.09, z * 0.09);
      c.set(R.ground).lerp(c2.set(R.ground2), smooth((n - 0.35) * 3));
      const slope = Math.abs(terrainHeight(x + 1, z) - h) + Math.abs(terrainHeight(x, z + 1) - h);
      if (slope > 0.8) c.lerp(c2.set(R.rock), clamp((slope - 0.8) * 1.2, 0, 1));
      if (id === 'celestial') c.set(0xe8ecff).lerp(c2.set(0xc4ccf5), n);
      else if (roadDistance(x, z) < 3.6) c.lerp(c2.set(id === 'frost' ? 0xb8c4d4 : id === 'abyss' ? 0x555d7d : 0xbfa374), 0.75);
      const liq = liquidAt(x, z);
      if (liq && h < liq.level + 0.6) c.lerp(c2.set(liq.kind === 'lava' ? 0x1b1212 : h < liq.level - 2 ? 0x3d6f6a : 0xd8c690), 0.8);
      if (id === 'frost' && onIce(x, z)) c.set(0x9fd0f0);
      if (roadDistance(x, z) >= 3.6 && !(id === 'frost' && onIce(x, z))) c.multiplyScalar(0.86 + noise(x * 0.035 + 11, z * 0.035) * 0.2 + noise(x * 0.3, z * 0.3) * 0.08);
      const v = 0.95 + hash(x, z) * 0.1;
      col.set([c.r * v, c.g * v, c.b * v], k);
    }
    const idx: number[] = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const terrain = new THREE.Mesh(g, sharedToon);
    terrain.receiveShadow = true;
    group.add(terrain);

    // vegetation
    const trees = new Map<string, THREE.Matrix4[]>();
    const push = (kind: string, m: THREE.Matrix4) => { let a = trees.get(kind); if (!a) trees.set(kind, (a = [])); a.push(m); };
    const tmp = new THREE.Object3D();
    const place = (x: number, y: number, z: number, s: number, ry: number, sy = s) => {
      tmp.position.set(x, y, z); tmp.scale.set(s, sy, s); tmp.rotation.set(0, ry, 0); tmp.updateMatrix(); return tmp.matrix.clone();
    };
    const step = 7;
    for (let i = 0; i < CHUNK / step; i++) for (let j = 0; j < CHUNK / step; j++) {
      const sx = x0 + i * step + hash(x0 + i, z0 + j) * 5, sz = z0 + j * step + hash(z0 + j, x0 + i) * 5;
      const id = cellRegion(sx, sz);
      if (!id || id === 'celestial') continue;
      const R = REGIONS[id];
      const forest = noise(sx * 0.03 + 7, sz * 0.03 + 3);
      const r = hash(sx, sz);
      const h = terrainHeight(sx, sz);
      const liq = liquidAt(sx, sz);
      if (liq && h < liq.level + 0.3) continue;
      if (roadDistance(sx, sz) < 7 || this.blocked(sx, sz) || (id === 'frost' && onIce(sx, sz))) continue;
      if (r < R.treeDensity * q.trees * (forest > 0.5 ? 0.7 : 0.12)) {
        const kind = id === 'verdant' && hash(sz, sx) < 0.08 ? 'ancient' : R.tree;
        const s = 0.75 + hash(sx + 1, sz) * 0.6;
        push(kind, place(sx, h - 0.15, sz, s, r * 20));
        obstacles.push(this.phys.cylinder(sx, h, sz, TREE_RADIUS[kind] * s, 5));
      } else if (r > 0.92) {
        const s = 0.6 + hash(sx, sz + 2) * 1.1;
        push('rock', place(sx, h - 0.1, sz, s, r * 33));
        if (s > 0.9) obstacles.push(this.phys.cylinder(sx, h, sz, s * 0.75, 1.6));
      }
    }
    if (detail && q.grass) {
      for (let i = 0; i < q.grass; i++) {
        const x = x0 + hash(x0 + i, z0 - i) * CHUNK, z = z0 + hash(z0 + i, x0 + i * 3) * CHUNK;
        const id = cellRegion(x, z);
        if (!id || id === 'celestial' || id === 'ashen' && i % 3 || roadDistance(x, z) < 4.5) continue;
        const h = terrainHeight(x, z);
        const liq = liquidAt(x, z);
        if ((liq && h < liq.level + 0.4) || (id === 'tidemark' && h < 2 && i % 4)) continue;
        push(i % 17 === 0 && id !== 'ashen' ? 'flower' : 'grass', place(x, h, z, 0.7 + hash(x, z) * 0.7, i, 0.6 + hash(z, x) * 0.9));
      }
    }
    const rid = cellRegion(x0 + CHUNK / 2, z0 + CHUNK / 2) ?? 'tidemark';
    for (const [kind, ms] of trees) {
      const inst = new THREE.InstancedMesh(propGeometry(kind), foliageMat, ms.length);
      ms.forEach((m, i) => inst.setMatrixAt(i, m));
      if (kind === 'rock') ms.forEach((_, i) => inst.setColorAt(i, c.set(REGIONS[rid].rock)));
      if (kind === 'grass') ms.forEach((_, i) => inst.setColorAt(i, c.set(rid === 'frost' ? 0xcfe0ee : REGIONS[rid].ground).multiplyScalar(1.12)));
      if (kind === 'flower') ms.forEach((_, i) => inst.setColorAt(i, c.set([0xffffff, 0xffa8d0, 0xffe070, 0xa8c8ff][i % 4])));
      inst.castShadow = kind !== 'grass' && kind !== 'flower' && detail;
      inst.computeBoundingSphere();
      group.add(inst);
    }
    this.root.add(group);
    return { group, obstacles };
  }

  /** Streams chunks and region structures around the player. */
  stream(x: number, z: number, all = false) {
    if (x > ARENA_ORIGIN / 2) return;
    const q = QUALITY[this.quality];
    const pcx = Math.floor(x / CHUNK), pcz = Math.floor(z / CHUNK);
    const need: [number, number, number][] = [];
    for (let i = -q.radius; i <= q.radius; i++) for (let j = -q.radius; j <= q.radius; j++) {
      const key = `${pcx + i},${pcz + j}`;
      if (!this.chunks.has(key)) need.push([pcx + i, pcz + j, i * i + j * j]);
    }
    need.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz, d] of need.slice(0, all ? need.length : 1)) this.chunks.set(`${cx},${cz}`, this.buildChunk(cx, cz, d <= 2));
    for (const [key, c] of this.chunks) {
      const [cx, cz] = key.split(',').map(Number);
      if (Math.abs(cx - pcx) > q.radius + 1 || Math.abs(cz - pcz) > q.radius + 1) { this.clearChunk(c); this.chunks.delete(key); }
    }
    let built = 0;
    for (const id of REGION_IDS) {
      const R = REGIONS[id];
      const d = Math.max(Math.abs(x - R.cx) - 150, Math.abs(z - R.cz) - 150);
      const has = this.regions.get(id);
      if (!has && d < 90 && (all || built === 0)) {
        const b = buildRegion(id, this.phys, this.opened);
        this.root.add(b.group);
        this.regions.set(id, b);
        built++;
      }
      else if (has && d > 150) { this.clearRegion(has); this.regions.delete(id); }
    }
  }

  setArena(active: boolean) {
    this.root.visible = !active;
    this.liquids.visible = !active;
    if (active) this.clear();
  }

  update(dt: number, player: THREE.Vector3, camera: THREE.Vector3, hour: number, weather: string, region: RegionId) {
    this.time.value += dt;
    const R = REGIONS[region];
    const day = smooth((Math.sin(((hour - 6) / 24) * Math.PI * 2) + 0.25) * 1.6);
    const underground = region === 'abyss' && player.x < ARENA_ORIGIN / 2;
    const gloom = weather === 'storm' ? 0.55 : weather === 'rain' || weather === 'fog' || weather === 'ash' ? 0.78 : 1;
    const dusk = Math.max(0, 1 - Math.abs(day - 0.45) * 2.5);
    const night = new THREE.Color(0x0d1433);
    this.skyColor.set(R.sky).multiplyScalar(gloom);
    this.fogColor.set(R.fog).multiplyScalar(gloom);
    if (!underground) {
      this.skyColor.lerp(night, (1 - day) * 0.9);
      this.fogColor.lerp(night, (1 - day) * 0.8);
      this.fogColor.lerp(new THREE.Color(0xff9a62), dusk * 0.45);
    }
    const k = Math.min(1, dt * 1.2);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.lerp(this.fogColor, k);
    (this.scene.background as THREE.Color).copy(fog.color);
    const view = (QUALITY[this.quality].radius + 0.3) * CHUNK;
    const thick = weather === 'fog' ? 0.45 : weather === 'storm' || weather === 'snow' ? 0.7 : 1;
    const submerged = camera.y < -0.15 && region === 'tidemark';
    fog.near += ((submerged ? 2 : view * 0.35 * thick) - fog.near) * k;
    fog.far += ((submerged ? 38 : Math.max(75, view * 1.15 * thick)) - fog.far) * k;
    if (submerged) fog.color.set(0x0f5070);

    (this.skyMat.uniforms.top.value as THREE.Color).lerp(this.skyColor, k);
    (this.skyMat.uniforms.bottom.value as THREE.Color).copy(fog.color);
    const sunA = ((hour - 6) / 24) * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(sunA), Math.sin(sunA), 0.35).normalize();
    (this.skyMat.uniforms.sunDir.value as THREE.Vector3).copy(sunDir);
    this.skyMat.uniforms.day.value = underground ? 0 : day;
    this.sky.position.copy(camera);
    this.stars.position.copy(camera);
    (this.stars.material as THREE.PointsMaterial).opacity = underground ? 0.5 : 1 - day;
    this.clouds.position.set(camera.x + ((this.time.value * 1.2) % 60) - 30, 0, camera.z);
    this.clouds.visible = !underground && this.quality !== 'performance';

    const lightDir = sunDir.y > 0.05 ? sunDir : sunDir.clone().negate();
    lightDir.y = Math.max(0.35, lightDir.y);
    this.sun.position.copy(player).addScaledVector(lightDir.normalize(), 60);
    this.sun.target.position.copy(player);
    this.sun.intensity = underground ? 0.8 : (0.45 + day * 1.9) * gloom;
    this.sun.color.set(underground ? 0x8a7aff : day > 0.5 ? 0xfff0d6 : day > 0.15 ? 0xffb27a : 0x8fa8ff);
    this.hemi.intensity = underground ? 2.3 : 0.75 + day * 0.65;
    this.hemi.color.set(underground ? 0x66ddff : 0xcfe6ff);
    this.hemi.groundColor.set(underground ? 0x33224f : R.ground2);

    // weather particles
    this.weatherKind = underground ? 'spores' : weather;
    const w = this.weatherKind;
    const active = w === 'rain' || w === 'storm' || w === 'snow' || w === 'ash' || w === 'spores' || (region === 'celestial' && w === 'clear');
    this.weatherPts.visible = active && player.x < ARENA_ORIGIN / 2;
    if (this.weatherPts.visible) {
      const m = this.weatherPts.material as THREE.PointsMaterial;
      const rain = w === 'rain' || w === 'storm';
      m.color.set(rain ? 0x9fc8ff : w === 'ash' ? 0xff9a55 : w === 'spores' ? 0x66ffe0 : region === 'celestial' ? 0xffc6e0 : 0xffffff);
      m.size = rain ? 0.09 : 0.14;
      const vy = rain ? -28 : w === 'snow' ? -3.5 : w === 'ash' ? 1.2 : w === 'spores' ? 0.5 : -1;
      const attr = this.weatherPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      const a = attr.array as Float32Array;
      this.weatherPts.geometry.setDrawRange(0, Math.floor(1400 * QUALITY[this.quality].particles * (rain ? 1 : w === 'snow' ? 0.8 : 0.25)));
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] += vy * dt;
        if (!rain) a[i] += Math.sin(this.time.value + i) * dt * 0.8;
        if (a[i + 1] < 0) a[i + 1] += 30;
        if (a[i + 1] > 30) a[i + 1] -= 30;
      }
      attr.needsUpdate = true;
      this.weatherPts.position.set(player.x, player.y - 4, player.z);
    }
  }

  dispose() {
    this.clear();
    this.liquids.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.scene.remove(this.root, this.liquids, this.hemi, this.sun, this.sun.target, this.sky, this.stars, this.clouds, this.weatherPts);
  }
}
