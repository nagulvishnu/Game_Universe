export type DistrictId = "neon" | "industrial" | "undercity" | "skyline" | "research" | "core";

export interface District {
  id: DistrictId;
  name: string;
  x: number;
  z: number;
  r: number;
  color: string;
  fog: string;
  accent: string[];
  level: number;
}

export const DISTRICTS: District[] = [
  { id: "neon", name: "Neon District", x: 0, z: 190, r: 150, color: "#ff4fd8", fog: "#1a0f2e", accent: ["#ff4fd8", "#4ff2ff", "#ffd166"], level: 1 },
  { id: "industrial", name: "Industrial Wastelands", x: -300, z: 90, r: 150, color: "#ffb347", fog: "#1f1710", accent: ["#ffb347", "#ff6b35", "#a3ff5c"], level: 4 },
  { id: "undercity", name: "Crimson Undercity", x: 300, z: 130, r: 125, color: "#ff3864", fog: "#22070f", accent: ["#ff3864", "#ff8a5c", "#c77dff"], level: 6 },
  { id: "skyline", name: "Skyline Sector", x: 0, z: -130, r: 135, color: "#4fc3ff", fog: "#0b1836", accent: ["#4fc3ff", "#ffffff", "#9d7bff"], level: 9 },
  { id: "research", name: "Forbidden Research Zone", x: -290, z: -240, r: 140, color: "#8dff6a", fog: "#0c1a12", accent: ["#8dff6a", "#4ff2c8", "#c77dff"], level: 12 },
  { id: "core", name: "Ether Core Facility", x: 270, z: -270, r: 140, color: "#d6b3ff", fog: "#150f2b", accent: ["#d6b3ff", "#4ff2ff", "#ffd1f0"], level: 15 },
];

export const WORLD_HALF = 460;
export const UNDER_DEPTH = -16;

export const SPAWN: [number, number, number] = [0, 0, 250];

export interface NpcDef {
  id: string;
  speaker: string;
  name: string;
  pos: [number, number, number];
  color: string;
  hair: string;
  shop?: string;
  workshop?: boolean;
  chat: string;
}

export const NPCS: NpcDef[] = [
  { id: "mara", speaker: "mara", name: "Mara Voss", pos: [-42, 0, 214], color: "#a8482a", hair: "#ff7a3c", chat: "chat_mara" },
  { id: "kessler", speaker: "kessler", name: "Dr. Kessler", pos: [46, 0, 222], color: "#d8e0e8", hair: "#8a93a0", chat: "chat_kessler" },
  { id: "juno", speaker: "juno", name: "Juno", pos: [20, 0, 170], color: "#7a2b6e", hair: "#ff77c8", shop: "juno", chat: "chat_juno" },
  { id: "pip", speaker: "pip", name: "Pip", pos: [-24, 0, 168], color: "#8a7a20", hair: "#ffe066", workshop: true, chat: "chat_pip" },
  { id: "dash", speaker: "citizen", name: "Dash", pos: [52, 0, 160], color: "#1f7a5a", hair: "#5cf2a2", chat: "chat_citizen2" },
  { id: "wren", speaker: "citizen", name: "Wren", pos: [-55, 0, 250], color: "#46506a", hair: "#c9b8a0", chat: "chat_citizen1" },
  { id: "bo", speaker: "citizen", name: "Station Keeper", pos: [14, 0, 112], color: "#384050", hair: "#222222", chat: "chat_citizen3" },
  { id: "silas", speaker: "silas", name: "Silas", pos: [282, -16, 160], color: "#3b2360", hair: "#c77dff", shop: "silas", chat: "chat_silas" },
  { id: "orchid", speaker: "orchid", name: "Madame Orchid", pos: [300, -16, 100], color: "#8c1530", hair: "#111111", chat: "chat_orchid" },
  { id: "mole", speaker: "citizen", name: "Tunnel Dweller", pos: [255, -16, 130], color: "#4a3030", hair: "#665544", chat: "chat_citizen4" },
];

export type InteractKind = "terminal" | "chest" | "log" | "console" | "vault" | "memory" | "recorder" | "jammer" | "crate" | "arena" | "trial" | "secretdoor" | "pylon" | "elevator" | "tram" | "car";

export interface InteractDef {
  id: string;
  kind: InteractKind;
  pos: [number, number, number];
  label: string;
  loot?: { credits?: number; shards?: number; scrip?: number; items?: Record<string, number> };
  logId?: string;
}

const terminal = (id: string, label: string, x: number, y: number, z: number): InteractDef => ({ id, kind: "terminal", label, pos: [x, y, z] });
const chest = (i: number, x: number, y: number, z: number, loot: InteractDef["loot"]): InteractDef => ({ id: `chest${i}`, kind: "chest", label: "Open cache", pos: [x, y, z], loot });
const log = (i: number, x: number, y: number, z: number): InteractDef => ({ id: `log${i}`, kind: "log", label: "Read data log", pos: [x, y, z], logId: `log${i}` });

export const INTERACTS: InteractDef[] = [
  terminal("t_neon", "Neon Plaza", 0, 0, 236),
  terminal("t_ind", "Foundry Gate", -205, 0, 110),
  terminal("t_under", "Undercity Market", 270, -16, 140),
  terminal("t_sky", "Skyline Base", 8, 0, -44),
  terminal("t_summit", "Skyline Summit", 0, 60, -182),
  terminal("t_res", "Research Perimeter", -220, 0, -175),
  terminal("t_core", "Core Threshold", 210, 0, -170),

  { id: "relay1", kind: "console", label: "Activate relay terminal", pos: [-88, 0, 160] },
  { id: "relay2", kind: "console", label: "Activate relay terminal", pos: [92, 0, 232] },
  { id: "console1", kind: "console", label: "Shut down production line", pos: [-262, 0, 52] },
  { id: "console2", kind: "console", label: "Shut down production line", pos: [-348, 0, 64] },
  { id: "console3", kind: "console", label: "Shut down production line", pos: [-300, 0, 152] },
  { id: "vault", kind: "vault", label: "Open Syndicate vault", pos: [378, -16, 130] },
  { id: "mem1", kind: "memory", label: "Restore memory archive", pos: [-250, 0, -196] },
  { id: "mem2", kind: "memory", label: "Restore memory archive", pos: [-352, 0, -230] },
  { id: "mem3", kind: "memory", label: "Restore memory archive", pos: [-268, 0, -316] },
  { id: "uplink1", kind: "console", label: "Disable security uplink", pos: [222, 0, -250] },
  { id: "uplink2", kind: "console", label: "Disable security uplink", pos: [320, 0, -250] },

  { id: "junocrate", kind: "crate", label: "Recover Juno's crate", pos: [104, 0, 118] },
  { id: "rec1", kind: "recorder", label: "Take recorder", pos: [-108, 0, 226] },
  { id: "rec2", kind: "recorder", label: "Take recorder", pos: [78, 0, 138] },
  { id: "rec3", kind: "recorder", label: "Take recorder", pos: [-12, 0, 292] },
  { id: "ada1", kind: "console", label: "Read Ada's terminal", pos: [-236, 0, 136] },
  { id: "ada2", kind: "console", label: "Read Ada's terminal", pos: [-372, 0, 130] },
  { id: "ada3", kind: "console", label: "Read Ada's terminal", pos: [-330, 0, 20] },
  { id: "jam1", kind: "jammer", label: "Destroy signal jammer", pos: [258, -16, 82] },
  { id: "jam2", kind: "jammer", label: "Destroy signal jammer", pos: [352, -16, 182] },
  { id: "jam3", kind: "jammer", label: "Destroy signal jammer", pos: [346, -16, 80] },
  { id: "arena_pit", kind: "arena", label: "Enter the Pit (arena)", pos: [300, -16, 186] },
  { id: "trial_rooftop", kind: "trial", label: "Start rooftop trial", pos: [58, 0, 188] },
  { id: "trial_sky", kind: "trial", label: "Start sky trial", pos: [30, 0, -60] },

  { id: "secret1", kind: "secretdoor", label: "Hack sealed door", pos: [-118, 0, 184] },
  { id: "secret2", kind: "secretdoor", label: "Hack sealed door", pos: [-364, 0, -288] },

  chest(1, -118, 0, 172, { credits: 300, items: { crystal: 3, sk_crimson: 1 } }),
  chest(2, 36, 14, 212, { credits: 200, items: { circuit: 4 } }),
  chest(3, -70, 22, 130, { shards: 4, items: { medgel: 2 } }),
  chest(4, 120, 0, 260, { credits: 180, items: { scrap: 10 } }),
  chest(5, -250, 0, 160, { credits: 250, items: { servo: 1, scrap: 8 } }),
  chest(6, -380, 0, 40, { shards: 5, items: { mod_volt: 1 } }),
  chest(7, -320, 13.6, 90, { credits: 400, items: { crystal: 2 } }),
  chest(8, 388, -16, 190, { credits: 500, scrip: 5 }),
  chest(9, 232, -16, 76, { items: { stim: 2, circuit: 5 } }),
  chest(10, -36, 24, -114, { shards: 8, items: { crystal: 3 } }),
  chest(11, 46, 44, -153, { credits: 800, items: { core: 1 } }),
  chest(12, 70, 0, -190, { credits: 300, items: { cell: 3 } }),
  chest(13, -364, 0, -300, { shards: 10, items: { acc_halo: 1, core: 1 } }),
  chest(14, -240, 0, -300, { credits: 600, items: { servo: 3 } }),
  chest(15, 350, 0, -330, { shards: 8, items: { core: 1, stim: 2 } }),
  chest(16, 190, 0, -330, { credits: 900, items: { medgel: 4, cell: 4 } }),
  chest(17, 150, 0, 20, { credits: 200, items: { scrap: 6, crystal: 1 } }),
  chest(18, -150, 0, -90, { shards: 4, items: { circuit: 6 } }),

  log(1, 12, 0, 264),
  log(2, 24, 0, 106),
  log(3, -300, 0, -262),
  log(4, -282, 0, 108),
  log(5, -74, 0, 278),
  log(6, 328, -16, 122),
  log(7, -330, 0, -196),
  log(8, 130, 0, 60),
  log(9, -54, 0, 198),
  log(10, 240, -16, 184),
  log(11, 12, 60, -188),
  log(12, 272, 0, -340),
  log(13, 130, -3.2, 120),
  log(14, -118, 0, 196),
];

export interface SpawnZone {
  id: string;
  district: DistrictId;
  pos: [number, number, number];
  types: string[];
  radius: number;
  /** only active when flag set / quest reached */
  minLevel?: number;
}

const z = (id: string, district: DistrictId, x: number, y: number, zz: number, types: string[], radius = 16): SpawnZone => ({ id, district, pos: [x, y, zz], types, radius });

export const SPAWN_ZONES: SpawnZone[] = [
  z("n0", "neon", 0, 0, 214, ["drone", "drone", "drone"], 10),
  z("n1", "neon", -100, 0, 130, ["drone", "soldier"]),
  z("n2", "neon", 105, 0, 196, ["drone", "drone", "soldier"]),
  z("n3", "neon", 0, 0, 62, ["soldier", "drone", "soldier"]),
  z("i1", "industrial", -240, 0, 80, ["soldier", "soldier", "enforcer"]),
  z("i2", "industrial", -340, 0, 120, ["mutant", "drone", "drone"]),
  z("i3", "industrial", -300, 0, 36, ["enforcer", "soldier", "drone"]),
  z("u1", "undercity", 260, -16, 108, ["assassin", "soldier"]),
  z("u2", "undercity", 344, -16, 140, ["soldier", "mutant", "assassin"]),
  z("u3", "undercity", 330, -16, 188, ["mutant", "mutant"]),
  z("s1", "skyline", -54, 0, -76, ["drone", "drone", "drone", "soldier"]),
  z("s2", "skyline", 70, 0, -150, ["hunter", "drone", "drone"]),
  z("s3", "skyline", -76, 0, -190, ["assassin", "assassin"]),
  z("r1", "research", -240, 0, -215, ["mutant", "mutant", "assassin"]),
  z("r2", "research", -340, 0, -260, ["hunter", "mutant"]),
  z("r3", "research", -260, 0, -290, ["enforcer", "mutant", "assassin"]),
  z("c1", "core", 224, 0, -224, ["hunter", "enforcer", "soldier"]),
  z("c2", "core", 316, 0, -224, ["assassin", "hunter", "drone"]),
  z("c3", "core", 270, 0, -250, ["enforcer", "enforcer", "drone", "drone"]),
  z("x1", "neon", -170, 0, 90, ["drone", "soldier", "soldier"]),
  z("x2", "neon", 150, 0, 40, ["soldier", "drone", "mutant"]),
  z("x3", "skyline", -150, 0, -130, ["assassin", "soldier", "drone"]),
];

/** Rooftop trial: rings collected in order. */
export const TRIALS: Record<string, { name: string; time: number; rings: [number, number, number][] }> = {
  rooftop: {
    name: "Rooftop Rush",
    time: 60,
    rings: [[58, 0, 197], [58, 4, 206], [56, 8, 216], [46, 11, 214], [36, 14, 212], [32, 17, 200], [42, 14, 188], [58, 0, 186]],
  },
  sky: {
    name: "Skyward Trial",
    time: 90,
    rings: [[14, 5, -72], [0, 11, -88], [-18, 17, -100], [-34, 24, -112], [-16, 31, -126], [4, 36, -136], [26, 40, -146], [44, 44, -154], [28, 50, -160], [14, 55, -166], [0, 60, -180]],
  },
};

/** Stepping platforms making up the vertical skyline climb: [x, topY, z, width, depth] */
export const PLATFORMS: [number, number, number, number, number][] = [
  // skyline ascent
  [14, 5, -72, 10, 10], [0, 11, -88, 9, 9], [-18, 17, -100, 9, 9], [-34, 24, -112, 12, 12],
  [-16, 31, -126, 8, 8], [4, 36, -136, 9, 9], [26, 40, -146, 8, 8], [44, 44, -154, 12, 12],
  [28, 50, -160, 8, 8], [14, 55, -166, 8, 8],
  // neon rooftop helpers
  [58, 4, 206, 6, 6], [56, 8, 216, 6, 6], [46, 11, 214, 6, 6], [36, 14, 212, 8, 8], [32, 17, 200, 8, 8], [42, 14, 188, 7, 7], [-70, 22, 130, 10, 10],
  // industrial catwalks
  [-300, 7, 90, 30, 4], [-320, 13.6, 90, 8, 8],
];

/** Grapple anchors */
export const ANCHORS: [number, number, number][] = [
  [0, 20, -88], [-20, 27, -100], [-36, 34, -114], [-12, 42, -128], [8, 46, -138], [30, 50, -148], [46, 54, -156], [20, 62, -164], [4, 68, -168],
  [58, 12, 212], [40, 24, 214], [36, 26, 196], [-62, 32, 130], [-40, 22, 150], [0, 18, 140],
  [-300, 18, 92], [-320, 24, 90], [-260, 14, 110],
  [-260, 18, -230], [-320, 20, -270], [240, 20, -250], [300, 24, -280], [270, 30, -240],
  [70, 24, -100], [-70, 24, -100], [0, 30, 60],
];

export const TRAM_STOPS: { name: string; pos: [number, number, number] }[] = [
  { name: "Neon Station", pos: [0, 0, 100] },
  { name: "Wastelands Station", pos: [-190, 0, 60] },
  { name: "Skyline Station", pos: [-30, 0, -40] },
  { name: "Eastside Station", pos: [160, 0, 70] },
];
