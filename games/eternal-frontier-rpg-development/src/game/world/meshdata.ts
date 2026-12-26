import { biomeIndexAt, colorAt, heightAt } from "./terrain";
import { BIOMES } from "./biomes";
import { hash2, noise } from "../core/random";

export interface ChunkRequest { key: string; x: number; z: number; size: number; segments: number; impostors: boolean }
export interface ChunkData {
  key: string;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint16Array;
  /** x,y,z,scale,r,g,b per distant tree */
  trees: Float32Array;
}

/** Builds one terrain tile. Pure: runs in the worker and in tests. Positions are local to the tile origin. */
export function buildChunk({ key, x, z, size, segments, impostors }: ChunkRequest): ChunkData {
  const n = segments + 1;
  const step = size / segments;
  const pad = n + 2;
  const heights = new Float32Array(pad * pad);
  for (let j = 0; j < pad; j++)
    for (let i = 0; i < pad; i++) heights[j * pad + i] = heightAt(x + (i - 1) * step, z + (j - 1) * step);

  const skirtCount = n * 4;
  const total = n * n + skirtCount;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const rgb = [0, 0, 0];

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = (j * n + i) * 3;
      const p = (j + 1) * pad + (i + 1);
      const h = heights[p];
      const dx = (heights[p + 1] - heights[p - 1]) / (2 * step);
      const dz = (heights[p + pad] - heights[p - pad]) / (2 * step);
      const len = Math.hypot(dx, 1, dz);
      positions[v] = i * step;
      positions[v + 1] = h;
      positions[v + 2] = j * step;
      normals[v] = -dx / len;
      normals[v + 1] = 1 / len;
      normals[v + 2] = -dz / len;
      colorAt(x + i * step, z + j * step, h, Math.hypot(dx, dz), rgb);
      // vertex colours are consumed in linear space
      colors[v] = Math.pow(rgb[0], 2.2);
      colors[v + 1] = Math.pow(rgb[1], 2.2);
      colors[v + 2] = Math.pow(rgb[2], 2.2);
    }
  }

  const indices: number[] = [];
  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * n + i;
      indices.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  // Skirts hide the cracks between neighbouring levels of detail.
  const drop = Math.max(4, step * 3);
  const edges = [
    (k: number) => k,
    (k: number) => (n - 1) * n + (n - 1 - k),
    (k: number) => (n - 1 - k) * n,
    (k: number) => k * n + (n - 1),
  ];
  let s = n * n;
  for (const edge of edges) {
    const first = s;
    for (let k = 0; k < n; k++, s++) {
      const src = edge(k) * 3;
      positions.set([positions[src], positions[src + 1] - drop, positions[src + 2]], s * 3);
      normals.set([normals[src], normals[src + 1], normals[src + 2]], s * 3);
      colors.set([colors[src], colors[src + 1], colors[src + 2]], s * 3);
    }
    for (let k = 0; k < segments; k++) {
      const a = edge(k), b = edge(k + 1), c = first + k, d = first + k + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const trees: number[] = [];
  if (impostors) {
    const spacing = size <= 256 ? 14 : 24;
    for (let gz = 0; gz < size / spacing; gz++) {
      for (let gx = 0; gx < size / spacing; gx++) {
        const wx = x + (gx + hash2(x + gx, z + gz, 5)) * spacing;
        const wz = z + (gz + hash2(x + gx, z + gz, 6)) * spacing;
        const biome = BIOMES[biomeIndexAt(wx, wz)];
        const clump = 0.5 + noise(wx / 110, wz / 110, 81);
        if (hash2(x + gx, z + gz, 7) > biome.treeDensity * clump * 1.3) continue;
        const h = heightAt(wx, wz);
        if (h < 2.2 || h > biome.snowLine + 60 || Math.abs(heightAt(wx + 4, wz) - h) > 3.4) continue;
        colorAt(wx, wz, h, 0, rgb);
        const scale = (0.8 + hash2(x + gx, z + gz, 8) * 0.7) * (biome.id === "ancient" ? 1.9 : 1) * (spacing > 14 ? 1.4 : 1);
        trees.push(wx - x, h, wz - z, scale, Math.pow(rgb[0] * 0.55, 2.2), Math.pow(rgb[1] * 0.7, 2.2), Math.pow(rgb[2] * 0.6, 2.2));
      }
    }
  }

  return { key, positions, normals, colors, indices: new Uint16Array(indices), trees: new Float32Array(trees) };
}
