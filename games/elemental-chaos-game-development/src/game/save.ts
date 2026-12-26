import { get, set } from "idb-keyval";
import { BASE_IDS } from "./data/elements";
import { Quality } from "./types";

export const SAVE_VERSION = 3;
const KEY = "elemental-chaos/save";
const BACKUP_KEY = "elemental-chaos/save-backup";

export const DEFAULT_KEYS: Record<string, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", sprint: "ShiftLeft", dodge: "KeyC",
  aoe: "KeyQ", utility: "KeyE", ultimate: "KeyR", fusion: "KeyF", block: "KeyB", lockon: "Tab", cycle: "KeyX", fuseHold: "KeyG",
};

export interface Settings {
  quality: Quality; master: number; music: number; sfx: number; sensitivity: number; fov: number; invertY: boolean;
  shake: boolean; damageNumbers: boolean; showFps: boolean; keys: Record<string, string>;
}

export interface MatchRecord {
  id: string; time: number; mode: string; arena: string; result: "victory" | "defeat" | "draw"; kills: number; deaths: number;
  damage: number; xp: number; gold: number; duration: number; local: boolean;
}

export interface SaveData {
  version: number;
  name: string;
  title: string;
  titles: string[];
  createdAt: number;
  level: number; xp: number; attrPoints: number; skillPoints: number;
  attrs: Record<string, number>;
  gold: number;
  mastery: Record<string, number>;
  discovered: string[]; // element ids (base + fusion outputs)
  recipes: string[]; // discovered recipe ids
  history: { recipeId: string; time: number }[];
  skills: Record<string, number>;
  unlockedPassives: string[];
  passives: string[];
  ownedItems: string[];
  equipment: { staff: string; robe: string; charm: string };
  ownedCosmetics: string[];
  cosmetics: { hair: string; robe: string; aura: string };
  slots: (string | null)[];
  secondary: string;
  achievements: string[];
  stats: Record<string, number>;
  matches: MatchRecord[];
  rating: number;
  progress: { bosses: string[]; trials: string[]; bestWave: number; bestDungeon: number };
  settings: Settings;
}

export function defaultSettings(): Settings {
  return { quality: "medium", master: 0.8, music: 0.5, sfx: 0.8, sensitivity: 1, fov: 70, invertY: false, shake: true, damageNumbers: true, showFps: false, keys: { ...DEFAULT_KEYS } };
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION, name: "Wanderer", title: "Novice", titles: ["Novice"], createdAt: Date.now(),
    level: 1, xp: 0, attrPoints: 0, skillPoints: 0, attrs: {}, gold: 100, mastery: {},
    discovered: [...BASE_IDS], recipes: [], history: [], skills: {}, unlockedPassives: [], passives: [],
    ownedItems: ["apprentice_staff", "traveler_robe", "plain_charm"],
    equipment: { staff: "apprentice_staff", robe: "traveler_robe", charm: "plain_charm" },
    ownedCosmetics: ["hair_azure", "hair_crimson", "robe_indigo", "robe_ember", "aura_none", "aura_element"],
    cosmetics: { hair: "hair_azure", robe: "robe_indigo", aura: "aura_element" },
    slots: ["fire", "water", "earth", "wind", "lightning", "ice", "nature", "light"],
    secondary: "water", achievements: [], stats: {}, matches: [], rating: 1000,
    progress: { bosses: [], trials: [], bestWave: 0, bestDungeon: 0 },
    settings: defaultSettings(),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, d: number, min = -Infinity, max = Infinity) => (typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : d);
const str = (x: unknown, d: string) => (typeof x === "string" ? x : d);
const strArr = (x: unknown, d: string[]) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : d);
const numRec = (x: unknown) => {
  const o: Record<string, number> = {};
  if (isObj(x)) for (const [k, v] of Object.entries(x)) if (typeof v === "number" && Number.isFinite(v)) o[k] = v;
  return o;
};

/** Validate + migrate any unknown input into a valid current-version SaveData. */
export function migrate(raw: unknown): { data: SaveData; notes: string[] } {
  const notes: string[] = [];
  const d = defaultSave();
  if (!isObj(raw)) { notes.push("Save was not an object; created new save."); return { data: d, notes }; }
  const ver = num(raw.version, 0);
  if (ver > SAVE_VERSION) notes.push(`Save version ${ver} is newer than supported (${SAVE_VERSION}); loading best-effort.`);
  // v1 → v2: element list was called "elements" and recipes "unlocked"
  const src: Record<string, unknown> = { ...raw };
  if (ver < 2) {
    if (src.elements && !src.discovered) src.discovered = src.elements;
    if (src.unlocked && !src.recipes) src.recipes = src.unlocked;
    notes.push("Migrated from v1 schema.");
  }
  // v2 → v3: settings gained keybinds & quality; mastery stored as xp
  d.name = str(src.name, d.name).slice(0, 20) || d.name;
  d.title = str(src.title, d.title);
  d.titles = strArr(src.titles, d.titles);
  d.createdAt = num(src.createdAt, d.createdAt);
  d.level = Math.round(num(src.level, 1, 1, 50));
  d.xp = Math.max(0, num(src.xp, 0));
  d.attrPoints = Math.round(num(src.attrPoints, 0, 0, 9999));
  d.skillPoints = Math.round(num(src.skillPoints, 0, 0, 9999));
  d.attrs = numRec(src.attrs);
  d.gold = Math.round(num(src.gold, d.gold, 0));
  d.mastery = numRec(src.mastery);
  d.discovered = Array.from(new Set([...BASE_IDS, ...strArr(src.discovered, [])]));
  d.recipes = strArr(src.recipes, []);
  d.history = Array.isArray(src.history)
    ? src.history.filter((h): h is { recipeId: string; time: number } => isObj(h) && typeof h.recipeId === "string").map((h) => ({ recipeId: h.recipeId, time: num(h.time, 0) }))
    : [];
  d.skills = numRec(src.skills);
  d.unlockedPassives = strArr(src.unlockedPassives, []);
  d.passives = strArr(src.passives, []).slice(0, 3);
  d.ownedItems = Array.from(new Set([...d.ownedItems, ...strArr(src.ownedItems, [])]));
  if (isObj(src.equipment)) d.equipment = { staff: str(src.equipment.staff, d.equipment.staff), robe: str(src.equipment.robe, d.equipment.robe), charm: str(src.equipment.charm, d.equipment.charm) };
  d.ownedCosmetics = Array.from(new Set([...d.ownedCosmetics, ...strArr(src.ownedCosmetics, [])]));
  if (isObj(src.cosmetics)) d.cosmetics = { hair: str(src.cosmetics.hair, d.cosmetics.hair), robe: str(src.cosmetics.robe, d.cosmetics.robe), aura: str(src.cosmetics.aura, d.cosmetics.aura) };
  if (Array.isArray(src.slots)) {
    const s = src.slots.slice(0, 8).map((v) => (typeof v === "string" ? v : null));
    while (s.length < 8) s.push(null);
    d.slots = s;
  }
  d.secondary = str(src.secondary, d.secondary);
  d.achievements = strArr(src.achievements, []);
  d.stats = numRec(src.stats);
  d.matches = Array.isArray(src.matches) ? (src.matches.filter(isObj).slice(0, 50) as unknown as MatchRecord[]) : [];
  d.rating = Math.round(num(src.rating, 1000, 0, 5000));
  if (isObj(src.progress)) {
    d.progress = { bosses: strArr(src.progress.bosses, []), trials: strArr(src.progress.trials, []), bestWave: num(src.progress.bestWave, 0), bestDungeon: num(src.progress.bestDungeon, 0) };
  }
  if (isObj(src.settings)) {
    const s = src.settings;
    const ds = defaultSettings();
    d.settings = {
      quality: s.quality === "low" || s.quality === "high" || s.quality === "medium" ? s.quality : ds.quality,
      master: num(s.master, ds.master, 0, 1), music: num(s.music, ds.music, 0, 1), sfx: num(s.sfx, ds.sfx, 0, 1),
      sensitivity: num(s.sensitivity, 1, 0.2, 3), fov: num(s.fov, 70, 50, 110), invertY: !!s.invertY,
      shake: s.shake !== false, damageNumbers: s.damageNumbers !== false, showFps: !!s.showFps,
      keys: { ...DEFAULT_KEYS, ...(isObj(s.keys) ? Object.fromEntries(Object.entries(s.keys).filter(([, v]) => typeof v === "string")) as Record<string, string> : {}) },
    };
  }
  d.version = SAVE_VERSION;
  return { data: d, notes };
}

export async function loadSave(): Promise<{ data: SaveData; notes: string[] }> {
  try {
    const raw = await get(KEY);
    if (raw === undefined) return { data: defaultSave(), notes: [] };
    try {
      return migrate(raw);
    } catch (e) {
      await set(BACKUP_KEY, raw);
      return { data: defaultSave(), notes: ["Save was corrupted; a backup was kept and a new save was created."] };
    }
  } catch {
    // IndexedDB unavailable (private mode) – fall back to localStorage
    try {
      const ls = localStorage.getItem(KEY);
      if (ls) return migrate(JSON.parse(ls));
    } catch { /* ignore */ }
    return { data: defaultSave(), notes: ["Persistent storage unavailable; progress will not be saved."] };
  }
}

export async function writeSave(data: SaveData): Promise<void> {
  try {
    await set(KEY, data);
  } catch {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
  }
}
