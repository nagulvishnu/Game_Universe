/** Deterministic dungeon layouts: rooms on a grid with keys, traps, a rune puzzle and a hidden room. */
import { hashString, makeRng } from "../core/random";
import { BIOMES } from "./biomes";
import type { DungeonType, WorldLocation } from "./locations";

export const ROOM = 18;
export type RoomKind = "entry" | "fight" | "trap" | "key" | "miniboss" | "boss" | "puzzle" | "vault" | "secret";
export interface Room { gx: number; gz: number; kind: RoomKind }
export type LinkKind = "open" | "locked" | "cracked" | "sealed";
export interface Link { a: number; b: number; kind: LinkKind }
export interface DungeonLayout {
  type: DungeonType;
  level: number;
  rooms: Room[];
  links: Link[];
  runeOrder: number[];
  keyRoom: number;
  bossRoom: number;
}

export const DUNGEON_SPECIES: Record<DungeonType, string[]> = {
  ruins: ["recon_scout", "crawler", "walker"], labyrinth: ["crawler", "tunnel_stinger", "recon_scout"], castle: ["walker", "shield_bearer", "crawler"],
  nest: ["tunnel_stinger", "nano_swarm", "siege_crab"], cave: ["crawler", "tunnel_stinger", "patrol_drone"], temple: ["shield_bearer", "siege_crab", "patrol_drone"],
  arcane: ["patrol_drone", "walker", "bulwark_titan"], sunken: ["siege_crab", "nano_swarm", "patrol_drone"],
};

export const RUNE_NAMES = ["Sun", "Moon", "Star", "Leaf"];

export function dungeonLevel(loc: WorldLocation): number {
  if (loc.id === "mossroot") return 4;
  const base = BIOMES.find((b) => b.id === loc.biome)!.level;
  return base + (hashString(loc.id) % 7);
}

export function generateDungeon(loc: WorldLocation): DungeonLayout {
  const rng = makeRng(hashString(loc.id) * 3 + 11);
  const rooms: Room[] = [{ gx: 0, gz: 0, kind: "entry" }];
  const links: Link[] = [];
  const at = (x: number, z: number) => rooms.findIndex((r) => r.gx === x && r.gz === z);
  const dirs = [[1, 0], [-1, 0], [0, -1], [0, -1]];
  const grow = (from: number, kind: RoomKind, link: LinkKind): number => {
    const r = rooms[from];
    const options = [[1, 0], [-1, 0], [0, -1]].filter(([dx, dz]) => at(r.gx + dx, r.gz + dz) < 0);
    if (!options.length) return -1;
    const [dx, dz] = options[Math.floor(rng() * options.length)];
    rooms.push({ gx: r.gx + dx, gz: r.gz + dz, kind });
    links.push({ a: from, b: rooms.length - 1, kind: link });
    return rooms.length - 1;
  };

  // main path heads "north" so it can never trap itself
  const length = 4 + Math.floor(rng() * 3);
  const path = [0];
  let x = 0, z = 0, lastDx = 0;
  for (let i = 1; i <= length; i++) {
    let [dx, dz] = dirs[Math.floor(rng() * dirs.length)];
    if (dx && dx === -lastDx) [dx, dz] = [0, -1];
    if (at(x + dx, z + dz) >= 0) [dx, dz] = [0, -1];
    x += dx;
    z += dz;
    lastDx = dx;
    rooms.push({ gx: x, gz: z, kind: i === length ? "miniboss" : i % 2 ? "fight" : "trap" });
    links.push({ a: path[i - 1], b: rooms.length - 1, kind: "open" });
    path.push(rooms.length - 1);
  }
  rooms.push({ gx: x, gz: z - 1, kind: "boss" });
  const bossRoom = rooms.length - 1;
  links.push({ a: path[path.length - 1], b: bossRoom, kind: "locked" });

  const branch = (kind: RoomKind, link: LinkKind) => {
    const order = path.map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k);
    for (const { p } of order) {
      const made = grow(p, kind, link);
      if (made >= 0) return made;
    }
    return -1;
  };
  let keyRoom = branch("key", "open");
  if (keyRoom < 0) keyRoom = path[1];
  const puzzle = branch("puzzle", "open");
  if (puzzle >= 0) grow(puzzle, "vault", "sealed");
  branch("secret", "cracked");

  const runeOrder = [0, 1, 2, 3].map((v) => ({ v, k: rng() })).sort((a, b) => a.k - b.k).map((e) => e.v);
  return { type: loc.dungeonType ?? "ruins", level: dungeonLevel(loc), rooms, links, runeOrder, keyRoom, bossRoom };
}
