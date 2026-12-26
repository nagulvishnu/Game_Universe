export type RegionId = "verdant" | "tidemark" | "ashen" | "shadowfall" | "celestial" | "frostveil" | "abyss";

export interface RegionDef {
  id: RegionId; name: string; x: number; z: number; level: number; ground: number; ground2: number; sky: number; fog: number; base: number; hill: number;
  weathers: Weather[]; boss: string; creatures: string[]; music: { root: number; scale: number[]; bpm: number }; desc: string;
}
export type Weather = "clear" | "rain" | "storm" | "snow" | "fog" | "wind" | "blizzard" | "ash";

export const REGIONS: Record<RegionId, RegionDef> = {
  verdant: { id: "verdant", name: "Verdant Reach", x: 0, z: 0, level: 1, ground: 0x4f9a43, ground2: 0x7bbd50, sky: 0x8fd0ff, fog: 0xbfe4d8, base: 6, hill: 9, weathers: ["clear", "clear", "rain", "fog", "wind"], boss: "elderwood", creatures: ["deer", "wisp", "wolf", "wolf", "spider", "thornbeast", "treant", "blightwolf"], music: { root: 57, scale: [0, 2, 4, 7, 9], bpm: 78 }, desc: "Ancient forests, rivers and forgotten temples." },
  tidemark: { id: "tidemark", name: "Tidemark Coast", x: -540, z: 150, level: 7, ground: 0xd9c48a, ground2: 0x86b86a, sky: 0x86d8f0, fog: 0xc0e8ee, base: 2, hill: 7, weathers: ["clear", "rain", "storm", "wind", "fog"], boss: "leviathan", creatures: ["gull", "crab", "raider", "coral", "sharkfin", "serpent"], music: { root: 62, scale: [0, 2, 3, 7, 10], bpm: 72 }, desc: "Cliffs, islands, shipwrecks and drowned ruins." },
  ashen: { id: "ashen", name: "Ashen Highlands", x: 540, z: 130, level: 13, ground: 0x3c3230, ground2: 0x6a4a3c, sky: 0x7a3a2a, fog: 0x8a4a38, base: 10, hill: 22, weathers: ["ash", "ash", "clear", "wind"], boss: "inferno", creatures: ["salamander", "firewolf", "magmagolem", "wyvern", "giant"], music: { root: 50, scale: [0, 1, 4, 5, 7], bpm: 92 }, desc: "Lava rivers, fire caves and dragon fortresses." },
  shadowfall: { id: "shadowfall", name: "Shadowfall", x: 410, z: -390, level: 19, ground: 0x33333f, ground2: 0x43384f, sky: 0x2a2440, fog: 0x3a3054, base: 6, hill: 11, weathers: ["fog", "fog", "storm", "rain"], boss: "executioner", creatures: ["assassin", "cursedknight", "phantom", "darkbeast", "blightwolf"], music: { root: 49, scale: [0, 2, 3, 7, 8], bpm: 66 }, desc: "Cursed villages, graveyards and shadow portals." },
  celestial: { id: "celestial", name: "Celestial Dominion", x: 0, z: -600, level: 25, ground: 0x9fd8a0, ground2: 0xe8e0c0, sky: 0xaabcff, fog: 0xdce4ff, base: 46, hill: 4, weathers: ["clear", "wind", "clear", "fog"], boss: "seraph", creatures: ["skyhare", "windspirit", "celknight", "sentinel", "griffin"], music: { root: 65, scale: [0, 2, 4, 6, 9], bpm: 70 }, desc: "Floating islands, sky waterfalls and temples." },
  frostveil: { id: "frostveil", name: "Frostveil Expanse", x: -420, z: -420, level: 31, ground: 0xe8f0f8, ground2: 0xb8cce0, sky: 0x9ab8d8, fog: 0xc8d8ea, base: 9, hill: 24, weathers: ["snow", "snow", "blizzard", "clear", "fog"], boss: "glacial", creatures: ["snowfox", "frostwolf", "icetroll", "frozenspirit", "frostdrake"], music: { root: 59, scale: [0, 2, 3, 5, 10], bpm: 60 }, desc: "Frozen lakes, ice caves and a stilled civilisation." },
  abyss: { id: "abyss", name: "Abyssal Depths", x: 0, z: 570, level: 37, ground: 0x2c2638, ground2: 0x1e3a40, sky: 0x08040f, fog: 0x140a22, base: 5, hill: 5, weathers: ["fog", "clear"], boss: "eclipse", creatures: ["glowgrub", "crawler", "voidling", "horror", "ancientguard"], music: { root: 45, scale: [0, 1, 3, 6, 7], bpm: 58 }, desc: "A buried world of dark rivers and lost cities." },
};
export const REGION_IDS = Object.keys(REGIONS) as RegionId[];
export const WORLD_R = 900;

export type PoiType = "village" | "dungeon" | "boss" | "temple" | "portal" | "seal" | "chest" | "camp" | "landmark" | "lore" | "secret" | "wreck" | "forge";
export interface Poi { id: string; type: PoiType; name: string; x: number; z: number; region: RegionId; data?: string }
export const POIS: Poi[] = [];
const P = (region: RegionId, type: PoiType, id: string, name: string, dx: number, dz: number, data?: string) =>
  POIS.push({ id, type, name, region, x: REGIONS[region].x + dx, z: REGIONS[region].z + dz, data });

// villages (safe zones: inn, merchant, smith, healer, quest board, guild)
P("verdant", "village", "v_verdant", "Willowmere", 0, 0);
P("tidemark", "village", "v_tidemark", "Saltwind Harbor", 70, 20);
P("ashen", "village", "v_ashen", "Emberforge Hold", -80, 20);
P("shadowfall", "village", "v_shadowfall", "Last Lantern", -60, 60);
P("celestial", "village", "v_celestial", "Cloudrest Sanctum", 0, 78);
P("frostveil", "village", "v_frostveil", "Hearthhollow", 60, 70);
P("abyss", "village", "v_abyss", "Delvers' Camp", 0, -80);
// boss arenas
P("verdant", "boss", "b_elderwood", "Titan's Grove", -30, -150, "elderwood");
P("tidemark", "boss", "b_leviathan", "Drowned Throne", -125, -20, "leviathan");
P("ashen", "boss", "b_inferno", "Sovereign's Caldera", 130, 10, "inferno");
P("shadowfall", "boss", "b_executioner", "The Scaffold", 80, -80, "executioner");
P("celestial", "boss", "b_seraph", "Throne of Verdicts", 0, -90, "seraph");
P("frostveil", "boss", "b_glacial", "The Stilled Court", -90, -80, "glacial");
P("abyss", "boss", "b_eclipse", "The Eighth Door", 0, 130, "eclipse");
// seals & story sites
P("verdant", "seal", "s_verdant", "Seal of Root", -30, -186);
P("tidemark", "seal", "s_tidemark", "Seal of Tides", -125, -55);
P("ashen", "seal", "s_ashen", "Seal of Embers", 160, -10);
P("shadowfall", "seal", "s_shadowfall", "Seal of Dusk", 105, -100);
P("celestial", "seal", "s_celestial", "Seal of Dawn", 0, -122);
P("frostveil", "seal", "s_frostveil", "Seal of Stillness", -115, -105);
P("abyss", "seal", "s_abyss", "The Last Seal", 0, 165);
P("verdant", "landmark", "relicshrine", "Relic Shrine", 34, 22);
P("verdant", "landmark", "ruin_verdant", "Mossbound Ruins", 110, -80);
P("tidemark", "wreck", "wreck1", "Wreck of the Merrow", -70, 90);
P("tidemark", "landmark", "ruin_tidemark", "Sunken Forum", -135, 62, "underwater");
P("ashen", "forge", "dragonforge", "Ancient Dragonforge", 40, -100);
P("ashen", "landmark", "ruin_ashen", "Obsidian Fortress", 60, 110);
P("shadowfall", "landmark", "ruin_shadowfall", "Hollow Village", -20, -20);
P("celestial", "landmark", "ruin_celestial", "Hall of Memory", 70, -10);
P("frostveil", "landmark", "ruin_frostveil", "Clockless Plaza", -20, -20);
P("abyss", "landmark", "ruin_abyss", "Library of Names", -90, 40);
// elemental temples: puzzles unlocked by element interactions
P("verdant", "temple", "temple_verdant", "Temple of the Braziers", -120, 60, "fire");
P("tidemark", "temple", "temple_tidemark", "Temple of the Storm Coil", 30, -110, "lightning");
P("ashen", "temple", "temple_ashen", "Temple of Quenching", -40, 130, "water");
P("shadowfall", "temple", "temple_shadowfall", "Temple of Lost Light", -110, -60, "light");
P("celestial", "temple", "temple_celestial", "Temple of Winds", -80, -20, "wind");
P("frostveil", "temple", "temple_frostveil", "Temple of Thaw", 90, -60, "fire");
P("abyss", "temple", "temple_abyss", "Temple of the Deep Stone", 100, 20, "earth");
// dungeons
P("verdant", "dungeon", "d_verdant", "Rootbound Hollow", 140, 70);
P("tidemark", "dungeon", "d_tidemark", "Tidecaller Caves", -30, 140);
P("ashen", "dungeon", "d_ashen", "Cinder Vaults", 30, 90);
P("shadowfall", "dungeon", "d_shadowfall", "Gravewarden Crypt", 40, 90);
P("celestial", "dungeon", "d_celestial", "Aerie of Trials", 80, -60);
P("frostveil", "dungeon", "d_frostveil", "Glacier Maw", -110, 30);
P("abyss", "dungeon", "d_abyss", "Labyrinth of Echoes", -110, -30);
// secrets
P("verdant", "secret", "sec_falls", "Cave Behind the Falls", -160, -40, "lore_first");
P("tidemark", "secret", "sec_grotto", "Pearl Grotto", -160, 110, "lore_sand");
P("ashen", "secret", "sec_smith", "Smith's Hidden Vault", 100, -110, "mythril");
P("shadowfall", "secret", "sec_grave", "Unmarked Grave", 150, 20, "lore_twilight");
P("celestial", "secret", "sec_nest", "Sky Nest", 120, 40, "mythril");
P("frostveil", "secret", "sec_cavern", "Singing Ice Cavern", 0, -150, "mythril");
P("abyss", "secret", "sec_sealwright", "Sealwright's Sanctum", 130, -90, "sealkeeper");
// legendary creature territories
export const LEGENDARY_SPOTS: Record<string, { x: number; z: number; clue: string }> = {
  whitehart: { x: -100, z: -70, clue: "Golden hoofprints north-west of Willowmere, visible at any hour." },
  stormfang: { x: -340, z: -500, clue: "Scorched paw prints in the snow east of the Stilled Court." },
  cinderking: { x: 610, z: 230, clue: "Molten footprints in the south-east of the Highlands." },
  nightmother: { x: 480, z: -300, clue: "Webbed gravestones south-east of Last Lantern." },
};
// roads between regions
export const ROADS: [number, number][][] = [
  [[0, 0], [-120, 40], [-280, 90], [-470, 170]],
  [[0, 0], [150, 30], [300, 110], [460, 150]],
  [[470, 110], [470, -100], [430, -250], [350, -330]],
  [[0, 0], [-90, -140], [-230, -260], [-360, -350]],
  [[0, 0], [10, -180], [0, -330], [0, -440], [0, -522]],
  [[0, 0], [20, 170], [-10, 300], [0, 420], [0, 490]],
  [[-360, -350], [-200, -430], [-80, -520], [0, -522]],
];
export const CELESTIAL_ISLANDS: [number, number, number][] = [
  [0, -522, 46], [-80, -620, 40], [0, -610, 34], [80, -610, 36], [0, -690, 58], [0, -725, 30], [80, -660, 26], [120, -560, 24], [-80, -560, 20],
];
export const CELESTIAL_BRIDGES: [number, number, number, number][] = [
  [0, -522, 0, -610], [0, -610, -80, -620], [0, -610, 80, -610], [0, -610, 0, -690], [80, -610, 80, -660], [80, -610, 120, -560], [-80, -620, -80, -560],
];

export const poi = (id: string) => POIS.find((p) => p.id === id)!;
