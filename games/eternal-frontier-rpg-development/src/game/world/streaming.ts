import * as THREE from "three";
import { clamp, hash2, makeRng, noise } from "../core/random";
import { FLORA_COLLIDER, floraGeometry, FLORA_VARIANTS } from "../render/flora";
import { ball, box, cone, cyl, merge, seasonalToon, toon, uniforms, windMaterial } from "../render/geo";
import { buildArena, buildDungeonEntrance, buildLandmark, buildSettlement, buildSkyIsland, type Collider, type Structure } from "../render/structures";
import { BIOMES, type FloraKind } from "./biomes";
import { LOCATIONS, type WorldLocation } from "./locations";
import { buildChunk, type ChunkData, type ChunkRequest } from "./meshdata";
import { biomeIndexAt, colorAt, heightAt, islandsNear, slopeAt, WORLD_HALF, type SkyIsland } from "./terrain";

export interface Quality { detail: number; view: number; split: number; grass: number; shadow: number; pixelRatio: number }
export const QUALITY: Record<"low" | "medium" | "high" | "ultra", Quality> = {
  low: { detail: 2, view: 1, split: 1.0, grass: 0, shadow: 0, pixelRatio: 0.75 },
  medium: { detail: 2, view: 1, split: 1.3, grass: 2, shadow: 1024, pixelRatio: 1 },
  high: { detail: 3, view: 2, split: 1.6, grass: 3, shadow: 2048, pixelRatio: 1.25 },
  ultra: { detail: 4, view: 2, split: 2.1, grass: 4, shadow: 4096, pixelRatio: 2 },
};

const ROOT = 4096;
const CELL = 128;
const GRASS_TILE = 16;

export interface HarvestNode { id: string; item: string; x: number; y: number; z: number; mesh: THREE.Object3D }

interface Chunk { x: number; z: number; size: number; mesh: THREE.Mesh; trees: THREE.InstancedMesh | null }
interface Cell { cx: number; cz: number; group: THREE.Group; colliders: Collider[]; nodes: HarvestNode[] }

const NODE_ITEMS: Record<string, string[]> = {
  verdant: ["sunleaf", "sunleaf", "iron_ore", "hardwood"], frost: ["frostbloom", "iron_ore", "silver_ore"], solara: ["sandroot", "iron_ore", "sunstone"],
  azure: ["tidepearl", "sunleaf", "hardwood"], ember: ["emberbloom", "emberite", "iron_ore"], crystal: ["glowcap", "mana_crystal", "silver_ore"],
  celestial: ["skypetal", "starsilver", "mana_crystal"], ancient: ["ancient_bark", "starsilver", "glowcap"],
};

function nodeMesh(item: string): THREE.Mesh {
  const ore = /ore|stone|crystal|emberite|starsilver/.test(item);
  const tint: Record<string, number> = {
    sunleaf: 0xffe36b, frostbloom: 0x9fe6ff, sandroot: 0xd9a25f, tidepearl: 0xf5e9ff, emberbloom: 0xff7733, glowcap: 0x8effd5, skypetal: 0xd9a8ff,
    iron_ore: 0xc9a48a, silver_ore: 0xe6eef5, sunstone: 0xffb020, emberite: 0xff5522, mana_crystal: 0x6fb8ff, starsilver: 0xcfe0ff, hardwood: 0xc8904f, ancient_bark: 0x9ccf6a,
  };
  const c = tint[item] ?? 0xffffff;
  const geo = ore
    ? merge([
        { geo: ball(0.55, 0), color: 0x6d6a66, pos: [0, 0.25, 0] },
        { geo: new THREE.OctahedronGeometry(0.28), color: c, pos: [0.25, 0.7, 0.1] },
        { geo: new THREE.OctahedronGeometry(0.2), color: c, pos: [-0.3, 0.55, 0.2] },
      ])
    : item === "hardwood" || item === "ancient_bark"
      ? merge([
          { geo: cyl(0.3, 0.3, 1.5), color: c, pos: [0, 0.3, 0], rot: [0, 0, Math.PI / 2] },
          { geo: cyl(0.22, 0.22, 1.2), color: 0x8a5c38, pos: [0, 0.65, 0.1], rot: [0, 0.5, Math.PI / 2] },
        ])
      : merge([
          { geo: cyl(0.03, 0.04, 0.8, 4), color: 0x3f8f45, pos: [0, 0.4, 0] },
          { geo: ball(0.2, 0), color: c, pos: [0, 0.85, 0] },
          { geo: cone(0.12, 0.5, 4), color: 0x57b055, pos: [0.22, 0.25, 0], rot: [0, 0, -0.9] },
          { geo: cone(0.12, 0.5, 4), color: 0x57b055, pos: [-0.22, 0.2, 0], rot: [0, 0, 0.9] },
          { geo: ball(0.09, 0), color: c, pos: [0.3, 0.55, 0.1] },
        ]);
  const m = new THREE.Mesh(geo, toon({ vertexColors: true, emissive: c, emissiveIntensity: 0.18 }));
  return m;
}

const waterMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSky: { value: new THREE.Color(0x9fd8ff) }, uLight: { value: 1 } }]),
    vertexShader: `#include <fog_pars_vertex>
      varying vec3 vWorld;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vWorld=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime; uniform vec3 uSky; uniform float uLight; varying vec3 vWorld;
      void main(){
        vec2 p = vWorld.xz;
        float a = sin(p.x*0.31+uTime*1.3)+sin(p.y*0.27-uTime*1.1)+sin((p.x+p.y)*0.13+uTime*0.7);
        float b = sin(p.x*1.1-uTime*1.9+sin(p.y*0.4))*sin(p.y*0.9+uTime*1.4+sin(p.x*0.3));
        vec3 view = normalize(cameraPosition - vWorld);
        float fres = pow(1.0-clamp(view.y,0.0,1.0),3.0);
        vec3 col = mix(vec3(0.07,0.43,0.62), vec3(0.16,0.66,0.76), 0.5+a*0.17) * uLight;
        col = mix(col, uSky, fres*0.75);
        col += smoothstep(0.9,0.99,b) * 0.22 * uLight;
        gl_FragColor = vec4(col, mix(0.7,0.95,fres));
        #include <fog_fragment>
      }`,
  });

export class WorldStreamer {
  root = new THREE.Group();
  private terrainMaterial = seasonalToon({ vertexColors: true });
  private floraMaterial = windMaterial();
  private chunks = new Map<string, Chunk>();
  private wanted = new Map<string, ChunkRequest>();
  private pending = new Set<string>();
  private workers: Worker[] = [];
  private nextWorker = 0;
  private queue: ChunkRequest[] = [];
  private cells = new Map<string, Cell>();
  private structures = new Map<string, Structure & { loc: WorldLocation }>();
  private islands = new Map<string, { island: SkyIsland; group: THREE.Group }>();
  private grass = new Map<string, THREE.InstancedMesh>();
  private grassGeo: THREE.BufferGeometry;
  private impostorGeo: THREE.BufferGeometry;
  private water: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private lastSelect = { x: Infinity, z: Infinity };
  quality: Quality;
  isHarvested: (id: string) => boolean = () => false;

  constructor(quality: Quality) {
    this.quality = quality;
    this.grassGeo = merge(
      Array.from({ length: 6 }, (_, i) => ({
        geo: cone(0.055, 0.55 + (i % 3) * 0.14, 3),
        color: 0xffffff,
        pos: [Math.cos(i * 2.4) * 0.3, 0.26, Math.sin(i * 2.4) * 0.3] as [number, number, number],
        rot: [Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3] as [number, number, number],
      })),
    );
    const pos = this.grassGeo.attributes.position, sway = this.grassGeo.attributes.sway as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) sway.setX(i, Math.max(0, pos.getY(i)) * 0.55);
    this.impostorGeo = merge([
      { geo: cyl(0.25, 0.35, 2.4, 4), color: 0x7a6a55, pos: [0, 1.2, 0] },
      { geo: ball(2.2, 0), color: 0xffffff, pos: [0, 3.8, 0], scale: [1, 1.2, 1] },
      { geo: cone(1.5, 2.8, 5), color: 0xffffff, pos: [0, 6, 0] },
    ]);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000, 1, 1), waterMaterial());
    this.water.rotation.x = -Math.PI / 2;
    this.water.frustumCulled = false;
    this.root.add(this.water);
    this.startWorkers();
  }

  private startWorkers() {
    if (typeof Worker === "undefined") return;
    try {
      for (let i = 0; i < 2; i++) {
        const w = new Worker(new URL("./chunk-worker.js", window.location.href), { type: "module" });
        w.onmessage = (e: MessageEvent<ChunkData>) => {
          this.receive(e.data);
          this.dispatch(); // keep workers busy regardless of frame rate
        };
        w.onerror = () => {
          this.workers.forEach((q) => q.terminate());
          this.workers = [];
          this.pending.clear();
        };
        this.workers.push(w);
      }
    } catch {
      this.workers = [];
    }
  }

  get stats() {
    return { wanted: this.wanted.size, chunks: this.chunks.size, cells: this.cells.size, pending: this.wanted.size - [...this.wanted.keys()].filter((k) => this.chunks.has(k)).length, structures: this.structures.size };
  }

  setQuality(q: Quality) {
    this.quality = q;
    for (const c of this.cells.values()) this.dropCell(c);
    this.cells.clear();
    for (const g of this.grass.values()) { this.root.remove(g); g.dispose(); }
    this.grass.clear();
    this.lastSelect.x = Infinity;
  }

  setSky(color: THREE.Color, light: number) {
    this.water.material.uniforms.uSky.value.copy(color);
    this.water.material.uniforms.uLight.value = light;
  }

  private select(px: number, pz: number) {
    this.wanted.clear();
    const visit = (x: number, z: number, size: number) => {
      const dx = Math.max(x - px, 0, px - (x + size));
      const dz = Math.max(z - pz, 0, pz - (z + size));
      if (size > CELL && Math.hypot(dx, dz) < size * this.quality.split) {
        const h = size / 2;
        visit(x, z, h); visit(x + h, z, h); visit(x, z + h, h); visit(x + h, z + h, h);
        return;
      }
      const key = `${x}:${z}:${size}`;
      this.wanted.set(key, { key, x, z, size, segments: size === CELL ? 48 : 32, impostors: size <= 512 });
    };
    const rx = Math.floor(px / ROOT), rz = Math.floor(pz / ROOT), v = this.quality.view;
    for (let i = -v; i <= v; i++)
      for (let j = -v; j <= v; j++) {
        const x = (rx + i) * ROOT, z = (rz + j) * ROOT;
        if (x >= -WORLD_HALF - ROOT && x <= WORLD_HALF && z >= -WORLD_HALF - ROOT && z <= WORLD_HALF) visit(x, z, ROOT);
      }
  }

  private receive(data: ChunkData) {
    this.pending.delete(data.key);
    const req = this.wanted.get(data.key);
    if (!req || this.chunks.has(data.key)) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.terrainMaterial);
    mesh.position.set(req.x, 0, req.z);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    let trees: THREE.InstancedMesh | null = null;
    const count = data.trees.length / 7;
    if (count) {
      trees = new THREE.InstancedMesh(this.impostorGeo, this.terrainMaterial, count);
      const m = new THREE.Matrix4(), c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const o = i * 7, s = data.trees[o + 3];
        m.makeScale(s, s, s).setPosition(data.trees[o], data.trees[o + 1] - 0.4, data.trees[o + 2]);
        trees.setMatrixAt(i, m);
        trees.setColorAt(i, c.setRGB(data.trees[o + 4], data.trees[o + 5], data.trees[o + 6]));
      }
      trees.computeBoundingSphere();
      mesh.add(trees);
    }
    mesh.visible = ![...this.chunks.values()].some((c) => overlaps(c, req));
    this.root.add(mesh);
    this.chunks.set(data.key, { x: req.x, z: req.z, size: req.size, mesh, trees });
  }

  private pumpChunks(px: number, pz: number, budget: number) {
    const missing = [...this.wanted.values()].filter((r) => !this.chunks.has(r.key) && !this.pending.has(r.key));
    missing.sort((a, b) => dist(a, px, pz) - dist(b, px, pz));
    if (this.workers.length) {
      this.queue = missing;
      this.dispatch();
    } else {
      for (const req of missing.slice(0, budget)) this.receive(buildChunk(req));
    }
    // retire stale tiles only once their replacements exist, so there are never holes
    for (const [key, chunk] of this.chunks) {
      if (this.wanted.has(key)) continue;
      let ready = true;
      for (const req of this.wanted.values()) if (overlaps(chunk, req) && !this.chunks.has(req.key)) { ready = false; break; }
      if (!ready) continue;
      this.root.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.trees?.dispose();
      this.chunks.delete(key);
    }
    const stale = [...this.chunks.entries()].filter(([k]) => !this.wanted.has(k)).map(([, c]) => c);
    for (const [key, chunk] of this.chunks) {
      if (this.wanted.has(key) && !chunk.mesh.visible) chunk.mesh.visible = !stale.some((s) => overlaps(s, chunk));
    }
  }

  private dispatch() {
    while (this.pending.size < 4 && this.queue.length && this.workers.length) {
      const req = this.queue.shift()!;
      if (this.chunks.has(req.key) || this.pending.has(req.key) || !this.wanted.has(req.key)) continue;
      this.pending.add(req.key);
      this.workers[this.nextWorker++ % this.workers.length].postMessage(req);
    }
  }

  private buildCell(cx: number, cz: number): Cell {
    const group = new THREE.Group();
    const colliders: Collider[] = [];
    const nodes: HarvestNode[] = [];
    const buckets = new Map<FloraKind, { m: THREE.Matrix4; c: THREE.Color }[]>();
    const sites = LOCATIONS.filter((l) => Math.abs(l.x - (cx + 0.5) * CELL) < 260 && Math.abs(l.z - (cz + 0.5) * CELL) < 260);
    const clear = (x: number, z: number) => sites.some((l) => Math.hypot(l.x - x, l.z - z) < l.radius * (l.kind === "city" ? 1.18 : l.kind === "village" ? 1.1 : 1) + (l.kind === "city" || l.kind === "village" ? 6 : 3));
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
    const place = (kind: FloraKind, x: number, y: number, z: number, scale: number, turn: number, tint: number) => {
      const m = new THREE.Matrix4().compose(v.set(x, y, z), q.setFromAxisAngle(up, turn), s.setScalar(scale));
      let list = buckets.get(kind);
      if (!list) buckets.set(kind, (list = []));
      list.push({ m, c: new THREE.Color().setRGB(tint, tint, tint * 0.96 + 0.04) });
    };
    const scatter = (spacing: number, salt: number, tree: boolean) => {
      const n = Math.floor(CELL / spacing);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const ix = cx * n + i, iz = cz * n + j;
          const x = (ix + 0.1 + hash2(ix, iz, salt) * 0.8) * (CELL / n);
          const z = (iz + 0.1 + hash2(ix, iz, salt + 1) * 0.8) * (CELL / n);
          const biome = BIOMES[biomeIndexAt(x, z)];
          const clump = 0.55 + noise(x / 110, z / 110, 81);
          const chance = tree ? biome.treeDensity * clump * 0.9 : 0.34 + noise(x / 40, z / 40, 82) * 0.3;
          if (hash2(ix, iz, salt + 2) > chance) continue;
          if (clear(x, z)) continue;
          const h = heightAt(x, z);
          if (h < 1.1 || (tree && (h > biome.snowLine + 60 || slopeAt(x, z) > 0.75))) continue;
          const list = tree ? biome.trees : biome.undergrowth;
          const kind = list[Math.floor(hash2(ix, iz, salt + 3) * list.length)];
          const scale = 0.75 + hash2(ix, iz, salt + 4) * 0.65;
          place(kind, x, h - 0.15, z, scale, hash2(ix, iz, salt + 5) * 6.28, 0.82 + hash2(ix, iz, salt + 6) * 0.3);
          const r = FLORA_COLLIDER[kind] * scale;
          if (r > 0.3) colliders.push({ x, z, r });
        }
    };
    scatter(10.6, 100, true);
    scatter(9.1, 200, false);
    for (const [kind, list] of buckets) {
      const variant = Math.floor(hash2(cx, cz, kind.length) * FLORA_VARIANTS);
      const inst = new THREE.InstancedMesh(floraGeometry(kind, variant), this.floraMaterial, list.length);
      list.forEach((e, i) => { inst.setMatrixAt(i, e.m); inst.setColorAt(i, e.c); });
      inst.computeBoundingSphere();
      inst.receiveShadow = true;
      inst.userData.shadows = FLORA_COLLIDER[kind] > 0;
      group.add(inst);
    }
    const rng = makeRng(Math.imul(cx, 92821) ^ Math.imul(cz, 68917));
    for (let i = 0; i < 4; i++) {
      const x = (cx + rng()) * CELL, z = (cz + rng()) * CELL;
      const h = heightAt(x, z);
      const table = NODE_ITEMS[BIOMES[biomeIndexAt(x, z)].id];
      const item = table[Math.floor(rng() * table.length)];
      const id = `n${cx},${cz},${i}`;
      if (h < 0.8 || slopeAt(x, z) > 0.8 || clear(x, z)) continue;
      const m = nodeMesh(item);
      m.position.set(x, h, z);
      m.visible = !this.isHarvested(id);
      group.add(m);
      nodes.push({ id, item, x, y: h, z, mesh: m });
    }
    this.root.add(group);
    return { cx, cz, group, colliders, nodes };
  }

  private dropCell(cell: Cell) {
    this.root.remove(cell.group);
    cell.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
  }

  private updateCells(px: number, pz: number, budget: number) {
    const pcx = Math.floor(px / CELL), pcz = Math.floor(pz / CELL), r = this.quality.detail;
    for (const [key, cell] of this.cells) {
      const d = Math.max(Math.abs(cell.cx - pcx), Math.abs(cell.cz - pcz));
      if (d > r + 1) { this.dropCell(cell); this.cells.delete(key); continue; }
      for (const child of cell.group.children) if (child instanceof THREE.InstancedMesh) child.castShadow = d <= 1 && child.userData.shadows;
    }
    for (let ring = 0; ring <= r && budget > 0; ring++)
      for (let i = -ring; i <= ring && budget > 0; i++)
        for (let j = -ring; j <= ring && budget > 0; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const key = `${pcx + i},${pcz + j}`;
          if (this.cells.has(key)) continue;
          this.cells.set(key, this.buildCell(pcx + i, pcz + j));
          budget--;
        }
    // distant impostor trees give way to real ones where detail cells exist
    for (const chunk of this.chunks.values()) {
      if (!chunk.trees) continue;
      const mx = Math.floor((chunk.x + chunk.size / 2) / CELL), mz = Math.floor((chunk.z + chunk.size / 2) / CELL);
      chunk.trees.visible = !(chunk.size === CELL && this.cells.has(`${mx},${mz}`));
    }
  }

  private updateGrass(px: number, pz: number, budget: number) {
    const r = this.quality.grass;
    const tx = Math.floor(px / GRASS_TILE), tz = Math.floor(pz / GRASS_TILE);
    for (const [key, m] of this.grass) {
      const [x, z] = key.split(",").map(Number);
      if (Math.hypot(x - tx, z - tz) > r + 1.2) { this.root.remove(m); m.dispose(); this.grass.delete(key); }
    }
    for (let i = -r; i <= r && budget > 0; i++)
      for (let j = -r; j <= r && budget > 0; j++) {
        if (Math.hypot(i, j) > r + 0.4) continue;
        const gx = tx + i, gz = tz + j, key = `${gx},${gz}`;
        if (this.grass.has(key)) continue;
        budget--;
        const n = 14, step = GRASS_TILE / n;
        const inst = new THREE.InstancedMesh(this.grassGeo, this.floraMaterial, n * n);
        const sites = LOCATIONS.filter((l) => (l.kind === "city" || l.kind === "village") && Math.hypot(l.x - gx * GRASS_TILE, l.z - gz * GRASS_TILE) < l.radius + 30);
        const m = new THREE.Matrix4(), c = new THREE.Color(), rgb = [0, 0, 0];
        let count = 0;
        const centerBiome = BIOMES[biomeIndexAt((gx + 0.5) * GRASS_TILE, (gz + 0.5) * GRASS_TILE)];
        if (centerBiome.grass) {
          for (let a = 0; a < n; a++)
            for (let b = 0; b < n; b++) {
              const ix = gx * n + a, iz = gz * n + b;
              const x = (ix + hash2(ix, iz, 301)) * step, z = (iz + hash2(ix, iz, 302)) * step;
              const h = heightAt(x, z);
              const slope = Math.abs(heightAt(x + 1, z) - h);
              if (h < 1.6 || slope > 0.7) continue;
              if (sites.some((l) => Math.hypot(l.x - x, l.z - z) < 23 || Math.abs(x - l.x) < 3.6 || Math.abs(z - l.z) < 3.6)) continue;
              const s = 0.7 + hash2(ix, iz, 303) * 0.8;
              m.makeRotationY(hash2(ix, iz, 304) * 6.28).scale(new THREE.Vector3(s, s, s)).setPosition(x, h - 0.05, z);
              colorAt(x, z, h, slope, rgb);
              c.setRGB(clamp(rgb[0] * 1.08, 0, 1), clamp(rgb[1] * 1.1, 0, 1), rgb[2], THREE.SRGBColorSpace);
              inst.setMatrixAt(count, m);
              inst.setColorAt(count++, c);
            }
        }
        inst.count = count;
        inst.computeBoundingSphere();
        inst.receiveShadow = true;
        this.root.add(inst);
        this.grass.set(key, inst);
      }
  }

  private updateStructures(px: number, pz: number, budget: number) {
    for (const loc of LOCATIONS) {
      const d = Math.hypot(loc.x - px, loc.z - pz);
      const range = loc.kind === "landmark" ? 4500 : loc.kind === "city" ? 3200 : loc.kind === "village" ? 1500 : 800;
      const existing = this.structures.get(loc.id);
      if (existing) {
        if (d > range + 250) {
          this.root.remove(existing.group);
          existing.group.traverse((o) => {
            if (o instanceof THREE.Mesh && !(o.parent && loc.landmark === "elderwood")) o.geometry.dispose();
          });
          this.structures.delete(loc.id);
        }
        continue;
      }
      if (d > range || budget <= 0) continue;
      budget--;
      const s = loc.kind === "city" || loc.kind === "village" ? buildSettlement(loc) : loc.kind === "landmark" ? buildLandmark(loc) : loc.kind === "dungeon" ? buildDungeonEntrance(loc) : buildArena(loc);
      s.group.position.set(loc.x, loc.y, loc.z);
      this.root.add(s.group);
      this.structures.set(loc.id, { ...s, loc, colliders: s.colliders.map((c) => ({ ...c, x: c.x + loc.x, z: c.z + loc.z })) });
    }
    const seen = new Set<string>();
    for (const island of islandsNear(px, pz, 2600)) {
      const key = `${island.x | 0},${island.z | 0}`;
      seen.add(key);
      if (!this.islands.has(key)) {
        const group = buildSkyIsland(island);
        group.position.set(island.x, island.y, island.z);
        this.root.add(group);
        this.islands.set(key, { island, group });
      }
    }
    for (const [key, v] of this.islands) {
      if (seen.has(key)) continue;
      this.root.remove(v.group);
      v.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      this.islands.delete(key);
    }
  }

  /** Call every frame. `burst` builds everything nearby immediately (new game, teleport). */
  update(px: number, pz: number, time: number, burst = false) {
    if (burst || Math.hypot(px - this.lastSelect.x, pz - this.lastSelect.z) > 24) {
      this.select(px, pz);
      this.lastSelect.x = px;
      this.lastSelect.z = pz;
    }
    this.pumpChunks(px, pz, burst ? 40 : 2);
    this.updateCells(px, pz, burst ? 9 : 1);
    this.updateGrass(px, pz, burst ? 60 : 2);
    this.updateStructures(px, pz, burst ? 12 : 1);
    this.water.position.set(px, 0, pz);
    this.water.material.uniforms.uTime.value = time;
    uniforms.time.value = time;
    for (const s of this.structures.values()) for (const a of s.animated) a(time);
  }

  *collidersNear(x: number, z: number): Generator<Collider> {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const cell = this.cells.get(`${cx + i},${cz + j}`);
        if (cell) for (const c of cell.colliders) if (Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 8) yield c;
      }
    for (const s of this.structures.values()) {
      if (Math.abs(s.loc.x - x) > 180 || Math.abs(s.loc.z - z) > 180) continue;
      for (const c of s.colliders) if (Math.abs(c.x - x) < 30 && Math.abs(c.z - z) < 30) yield c;
    }
  }

  nearestNode(x: number, z: number, range: number): HarvestNode | null {
    let best: HarvestNode | null = null, bd = range;
    for (const cell of this.cells.values())
      for (const n of cell.nodes) {
        const d = Math.hypot(n.x - x, n.z - z);
        if (n.mesh.visible && d < bd) { bd = d; best = n; }
      }
    return best;
  }

  dispose() {
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
  }
}

function overlaps(a: { x: number; z: number; size: number }, b: { x: number; z: number; size: number }) {
  return a.x < b.x + b.size && b.x < a.x + a.size && a.z < b.z + b.size && b.z < a.z + a.size;
}
function dist(r: { x: number; z: number; size: number }, px: number, pz: number) {
  return Math.hypot(r.x + r.size / 2 - px, r.z + r.size / 2 - pz);
}

export { box };
