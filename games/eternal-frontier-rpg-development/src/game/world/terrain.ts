import { clamp, fbm, hash2, lerp, noise, ridged, smoothstep, WORLD_SEED } from "../core/random";
import { BIOMES } from "./biomes";

/** World coordinates are metres. +x is east, -z is north. The world spans 64 x 64 km. */
export const WORLD_HALF = 32000;
export const SEA_LEVEL = 0;

export interface FlatZone { x: number; z: number; r: number; y: number }

const ZONE_CELL = 1000;
const zones = new Map<string, FlatZone[]>();

export function registerFlatZones(list: FlatZone[]) {
  zones.clear();
  for (const zone of list) {
    const reach = zone.r * 2.2;
    for (let cx = Math.floor((zone.x - reach) / ZONE_CELL); cx <= Math.floor((zone.x + reach) / ZONE_CELL); cx++) {
      for (let cz = Math.floor((zone.z - reach) / ZONE_CELL); cz <= Math.floor((zone.z + reach) / ZONE_CELL); cz++) {
        const key = `${cx},${cz}`;
        const bucket = zones.get(key);
        if (bucket) bucket.push(zone);
        else zones.set(key, [zone]);
      }
    }
  }
}

/**
 * A pond or lake: a bowl that dips below sea level inside its shore. The sea
 * plane then fills the bowl, so water stays flat and shares the one water mesh.
 */
export interface Basin { x: number; z: number; r: number }
const BASIN_DEPTH = 2.4;
const basins = new Map<string, Basin[]>();

export function registerBasins(list: Basin[]) {
  basins.clear();
  for (const b of list) {
    const reach = b.r * 1.4;
    for (let cx = Math.floor((b.x - reach) / ZONE_CELL); cx <= Math.floor((b.x + reach) / ZONE_CELL); cx++) {
      for (let cz = Math.floor((b.z - reach) / ZONE_CELL); cz <= Math.floor((b.z + reach) / ZONE_CELL); cz++) {
        const key = `${cx},${cz}`;
        const bucket = basins.get(key);
        if (bucket) bucket.push(b);
        else basins.set(key, [b]);
      }
    }
  }
}

const weightBuf = new Float64Array(BIOMES.length);

/** Smooth biome weights (natural, noise-warped borders). Returns a shared buffer. */
export function biomeWeights(x: number, z: number): Float64Array {
  const wx = x + fbm(x / 2400, z / 2400, 3, 91) * 2600;
  const wz = z + fbm(x / 2400, z / 2400, 3, 92) * 2600;
  let min = Infinity;
  for (let i = 0; i < BIOMES.length; i++) {
    const [ax, az] = BIOMES[i].anchor;
    const d = Math.hypot(wx - ax, wz - az);
    weightBuf[i] = d;
    if (d < min) min = d;
  }
  let total = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const w = Math.exp(-(weightBuf[i] - min) / 450);
    weightBuf[i] = w < 0.002 ? 0 : w;
    total += weightBuf[i];
  }
  for (let i = 0; i < BIOMES.length; i++) weightBuf[i] /= total;
  return weightBuf;
}

export function biomeIndexAt(x: number, z: number): number {
  const w = biomeWeights(x, z);
  let best = 0;
  for (let i = 1; i < w.length; i++) if (w[i] > w[best]) best = i;
  return best;
}

/** Terrain height without settlement flattening. */
export function rawHeight(x: number, z: number): number {
  const w = biomeWeights(x, z);
  let base = 0, hill = 0, mountain = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    if (!w[i]) continue;
    base += w[i] * BIOMES[i].base;
    hill += w[i] * BIOMES[i].hill;
    mountain += w[i] * BIOMES[i].mountain;
  }
  const desert = w[2];
  let h = base + fbm(x / 380, z / 380, 4) * hill + fbm(x / 70, z / 70, 2, 5) * 2.4;
  const range = smoothstep(0.02, 0.42, fbm(x / 2300, z / 2300, 3, 7));
  if (range > 0) {
    const r = ridged(x / 760, z / 760, 4, 9);
    h += Math.pow(r, 2.2) * mountain * range;
  }
  if (desert > 0.01) {
    const dune = 1 - Math.abs(noise(x / 90 + noise(x / 300, z / 300, 3) * 2, z / 210, 4));
    h += dune * dune * 9 * desert;
  }
  const lowland = 1 - smoothstep(30, 75, h);
  if (lowland > 0) {
    // lakes
    const lake = noise(x / 620, z / 620, 23);
    if (lake < -0.58 && desert < 0.5) h = lerp(h, -7, smoothstep(0.58, 0.82, -lake) * lowland);
    // meandering rivers with banks
    const rx = x + fbm(x / 500, z / 500, 2, 41) * 260;
    const rz = z + fbm(x / 500, z / 500, 2, 42) * 260;
    const river = Math.abs(noise(rx / 1700, rz / 1700, 43));
    if (river < 0.07 && desert < 0.5) {
      h = lerp(h, 2.2, (1 - smoothstep(0.018, 0.07, river)) * lowland);
      h = lerp(h, -3.4, (1 - smoothstep(0.006, 0.022, river)) * lowland);
    }
  }
  // Western ocean with islands, and the sea that rings the world.
  const coast = -12200 + fbm(z / 2000, 0.5, 3, 51) * 1500;
  const west = smoothstep(coast + 1200, coast - 700, x) * smoothstep(-9000, -6000, z) * (1 - smoothstep(10000, 14000, z));
  const rim = smoothstep(WORLD_HALF - 3500, WORLD_HALF - 800, Math.max(Math.abs(x), Math.abs(z)) + fbm(x / 1500, z / 1500, 3, 52) * 900);
  const sea = Math.max(west, rim);
  if (sea > 0) {
    let floor = -26 + fbm(x / 160, z / 160, 3, 53) * 9;
    const island = noise(x / 520, z / 520, 54) + noise(x / 170, z / 170, 55) * 0.3;
    if (rim < 0.5 && island > 0.55) floor = lerp(floor, 16, smoothstep(0.55, 0.95, island));
    h = lerp(h, floor, sea);
  }
  return h;
}

export function heightAt(x: number, z: number): number {
  let h = rawHeight(x, z);
  const key = `${Math.floor(x / ZONE_CELL)},${Math.floor(z / ZONE_CELL)}`;
  const bucket = zones.get(key);
  if (bucket) {
    for (const zone of bucket) {
      const d = Math.hypot(x - zone.x, z - zone.z);
      if (d < zone.r * 2.2) h = lerp(zone.y, h, smoothstep(zone.r, zone.r * 2.2, d));
    }
  }
  const pools = basins.get(key);
  if (pools) {
    for (const b of pools) {
      const d = Math.hypot(x - b.x, z - b.z);
      if (d >= b.r * 1.3) continue;
      const bowl = -BASIN_DEPTH * (1 - Math.min(1, (d / b.r) ** 2));
      h = Math.min(h, lerp(bowl, h, smoothstep(b.r * 0.9, b.r * 1.3, d)));
    }
  }
  return h;
}

export function slopeAt(x: number, z: number, e = 1.5): number {
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

const tmpA = [0, 0, 0];
const hexToRgb = (hex: number, out: number[]) => {
  out[0] = ((hex >> 16) & 255) / 255;
  out[1] = ((hex >> 8) & 255) / 255;
  out[2] = (hex & 255) / 255;
  return out;
};

/** sRGB ground colour for a point, given its height and slope. */
export function colorAt(x: number, z: number, h: number, slope: number, out: number[]): number[] {
  const w = biomeWeights(x, z).slice();
  const patch = smoothstep(-0.25, 0.3, fbm(x / 95, z / 95, 3, 61));
  let r = 0, g = 0, b = 0, rr = 0, rg = 0, rb = 0, snow = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const weight = w[i];
    if (!weight) continue;
    const biome = BIOMES[i];
    hexToRgb(biome.ground, out);
    hexToRgb(biome.ground2, tmpA);
    r += weight * lerp(out[0], tmpA[0], patch);
    g += weight * lerp(out[1], tmpA[1], patch);
    b += weight * lerp(out[2], tmpA[2], patch);
    hexToRgb(biome.rock, out);
    rr += weight * out[0];
    rg += weight * out[1];
    rb += weight * out[2];
    snow += weight * Math.min(biome.snowLine, 600);
  }
  const rocky = smoothstep(0.62, 1.05, slope);
  r = lerp(r, rr, rocky);
  g = lerp(g, rg, rocky);
  b = lerp(b, rb, rocky);
  const snowy = smoothstep(snow - 8, snow + 25, h + noise(x / 40, z / 40, 62) * 14) * (1 - smoothstep(0.9, 1.4, slope));
  r = lerp(r, 0.82, snowy);
  g = lerp(g, 0.88, snowy);
  b = lerp(b, 0.96, snowy);
  // beaches and submerged ground
  const beach = 1 - smoothstep(0.9, 2.6, h);
  if (beach > 0 && w[1] < 0.5 && w[4] < 0.5) {
    r = lerp(r, 0.93, beach);
    g = lerp(g, 0.83, beach);
    b = lerp(b, 0.6, beach);
  }
  const deep = smoothstep(0, -18, h);
  r = lerp(r, 0.14, deep);
  g = lerp(g, 0.36, deep);
  b = lerp(b, 0.46, deep);
  const shade = 1 + noise(x / 13, z / 13, 63) * 0.05;
  out[0] = clamp(r * shade, 0, 1);
  out[1] = clamp(g * shade, 0, 1);
  out[2] = clamp(b * shade, 0, 1);
  return out;
}

export interface SkyIsland { x: number; z: number; y: number; r: number }

const ISLAND_CELL = 420;

const islandCache = new Map<string, SkyIsland | null>();

/** Deterministic floating island in the grid cell, if any (memoised: queried every frame). */
export function islandInCell(cx: number, cz: number): SkyIsland | null {
  const key = `${cx},${cz}`;
  let island = islandCache.get(key);
  if (island === undefined) islandCache.set(key, (island = makeIsland(cx, cz)));
  return island;
}

function makeIsland(cx: number, cz: number): SkyIsland | null {
  if (hash2(cx, cz, WORLD_SEED + 71) > 0.42) return null;
  const x = (cx + 0.2 + hash2(cx, cz, 72) * 0.6) * ISLAND_CELL;
  const z = (cz + 0.2 + hash2(cx, cz, 73) * 0.6) * ISLAND_CELL;
  if (biomeWeights(x, z)[6] < 0.8) return null;
  return { x, z, r: 26 + hash2(cx, cz, 74) * 45, y: rawHeight(x, z) + 55 + hash2(cx, cz, 75) * 110 };
}

export function islandsNear(x: number, z: number, radius: number): SkyIsland[] {
  const out: SkyIsland[] = [];
  for (let cx = Math.floor((x - radius) / ISLAND_CELL); cx <= Math.floor((x + radius) / ISLAND_CELL); cx++)
    for (let cz = Math.floor((z - radius) / ISLAND_CELL); cz <= Math.floor((z + radius) / ISLAND_CELL); cz++) {
      const island = islandInCell(cx, cz);
      if (island) out.push(island);
    }
  return out;
}
