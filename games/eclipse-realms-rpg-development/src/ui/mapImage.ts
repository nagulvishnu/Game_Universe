import { REGIONS } from "@/game/data/world";
import { height, regionAt, roadInfo, waterLevel, lavaLevel } from "@/game/world/terrain";

export const MAP_EXTENT = 860;
const SIZE = 360;
let cache: HTMLCanvasElement | null = null;

/** Parchment-style world map rendered once from the real terrain function. */
export function mapImage(): HTMLCanvasElement {
  if (cache) return cache;
  const c = document.createElement("canvas");
  c.width = c.height = SIZE;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(SIZE, SIZE);
  const step = (MAP_EXTENT * 2) / SIZE;
  let prevRow: number[] = [];
  for (let j = 0; j < SIZE; j++) {
    const row: number[] = [];
    for (let i = 0; i < SIZE; i++) {
      const x = -MAP_EXTENT + i * step, z = -MAP_EXTENT + j * step;
      const h = height(x, z);
      row.push(h);
      const region = REGIONS[regionAt(x, z)];
      const col = region.ground[h > region.base + 10 ? 2 : 0];
      let r = (col >> 16) & 255, g = (col >> 8) & 255, b = col & 255;
      if (roadInfo(x, z).d < 7 && z < 600) [r, g, b] = [200, 170, 115];
      const shade = 1 + Math.max(-0.35, Math.min(0.35, (h - (prevRow[i] ?? h)) * 0.07));
      r *= shade; g *= shade; b *= shade;
      if (h < waterLevel(x, z) - 0.2) [r, g, b] = region.id === "abyss" ? [52, 26, 96] : [34, 96, 140];
      if (h < lavaLevel(x, z)) [r, g, b] = [240, 110, 30];
      img.data.set([r, g, b, 255], (j * SIZE + i) * 4);
    }
    prevRow = row;
  }
  ctx.putImageData(img, 0, 0);
  cache = c;
  return c;
}
export const toMap = (v: number, size: number) => ((v + MAP_EXTENT) / (MAP_EXTENT * 2)) * size;
