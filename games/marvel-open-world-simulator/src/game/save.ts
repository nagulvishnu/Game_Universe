// Versioned, validated persistence: localStorage (sync, with backup) mirrored to IndexedDB
import { HERO_IDS, HEROES, GENERIC_STATS, MAX_LEVEL, newHeroSave, type HeroId, type HeroSave } from './heroData';
import { DEFAULT_SETTINGS, DEFAULT_KEYS, type Action, type Settings } from './config';

export const SAVE_VERSION = 1;
export interface SaveData {
  version: number; savedAt: number; selected: HeroId;
  heroes: Record<HeroId, HeroSave>;
  currency: number; completed: string[]; collected: string[]; discovered: string[]; rewards: string[];
  playtime: number; timeOfDay: number; settings: Settings;
}

const num = (v: unknown, d: number, min = -Infinity, max = Infinity) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const strArr = (v: unknown, cap = 500): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, cap) : []);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

export function sanitizeSettings(raw: any): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } };
  if (!raw || typeof raw !== 'object') return s;
  s.quality = ['low', 'medium', 'high'].includes(raw.quality) ? raw.quality : s.quality;
  s.auto = bool(raw.auto, s.auto);
  s.sens = num(raw.sens, s.sens, 0.2, 3);
  s.invertY = bool(raw.invertY, s.invertY);
  s.fov = num(raw.fov, s.fov, 50, 100);
  s.master = num(raw.master, s.master, 0, 1);
  s.sfx = num(raw.sfx, s.sfx, 0, 1);
  s.music = num(raw.music, s.music, 0, 1);
  s.shake = num(raw.shake, s.shake, 0, 1);
  s.showFps = bool(raw.showFps, s.showFps);
  s.weather = bool(raw.weather, s.weather);
  s.dayCycle = bool(raw.dayCycle, s.dayCycle);
  if (raw.keys && typeof raw.keys === 'object') {
    for (const k of Object.keys(DEFAULT_KEYS) as Action[]) if (typeof raw.keys[k] === 'string' && raw.keys[k].length < 24) s.keys[k] = raw.keys[k];
  }
  return s;
}

function sanitizeHero(id: HeroId, raw: any): HeroSave {
  const h = newHeroSave();
  if (!raw || typeof raw !== 'object') return h;
  h.level = Math.round(num(raw.level, 1, 1, MAX_LEVEL));
  h.xp = Math.round(num(raw.xp, 0, 0, 1e7));
  h.sp = Math.round(num(raw.sp, 0, 0, 999));
  if (raw.tree && typeof raw.tree === 'object') {
    for (const n of HEROES[id].tree) h.tree[n.id] = Math.round(num(raw.tree[n.id], 0, 0, n.max));
  }
  if (raw.stats && typeof raw.stats === 'object') {
    for (const s of GENERIC_STATS) h.stats[s.key] = Math.round(num(raw.stats[s.key], 0, 0, s.max));
  }
  for (const n of HEROES[id].tree) if (n.perk && h.tree[n.id] > 0) h.perks.push(n.perk);
  return h;
}

export function validateSave(raw: any): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.version !== 'number' || raw.version > SAVE_VERSION || raw.version < 1) return null;
  const heroes = {} as Record<HeroId, HeroSave>;
  for (const id of HERO_IDS) heroes[id] = sanitizeHero(id, raw.heroes?.[id]);
  return {
    version: SAVE_VERSION,
    savedAt: num(raw.savedAt, Date.now()),
    selected: HERO_IDS.includes(raw.selected) ? raw.selected : 'ironman',
    heroes,
    currency: Math.round(num(raw.currency, 0, 0, 1e9)),
    completed: strArr(raw.completed), collected: strArr(raw.collected), discovered: strArr(raw.discovered), rewards: strArr(raw.rewards),
    playtime: num(raw.playtime, 0, 0, 1e9),
    timeOfDay: num(raw.timeOfDay, 10, 0, 24),
    settings: sanitizeSettings(raw.settings),
  };
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const keyOf = (slot: number) => `mh.save.v${SAVE_VERSION}.slot${slot}`;
const wrap = (d: SaveData) => { const body = JSON.stringify(d); return JSON.stringify({ sum: hash(body), body }); };
function unwrap(text: string | null): SaveData | null {
  if (!text) return null;
  try {
    const w = JSON.parse(text);
    if (typeof w.body !== 'string' || hash(w.body) !== w.sum) return null;
    return validateSave(JSON.parse(w.body));
  } catch { return null; }
}

// ---- IndexedDB mirror ----
function idb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      const rq = indexedDB.open('marvel-heroes', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('saves');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
}
async function idbPut(slot: number, text: string) {
  const db = await idb(); if (!db) return;
  try { db.transaction('saves', 'readwrite').objectStore('saves').put(text, keyOf(slot)); } catch { /* ignore */ }
}
async function idbGet(slot: number): Promise<string | null> {
  const db = await idb(); if (!db) return null;
  return new Promise((res) => {
    try {
      const rq = db.transaction('saves').objectStore('saves').get(keyOf(slot));
      rq.onsuccess = () => res((rq.result as string) ?? null);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
}

export function writeSlot(slot: number, data: SaveData): boolean {
  const text = wrap(data);
  let ok = false;
  try {
    const prev = localStorage.getItem(keyOf(slot));
    if (prev) localStorage.setItem(keyOf(slot) + '.bak', prev);
    localStorage.setItem(keyOf(slot), text);
    ok = true;
  } catch { /* quota or private mode */ }
  void idbPut(slot, text);
  return ok;
}
export function readSlot(slot: number): SaveData | null {
  try {
    return unwrap(localStorage.getItem(keyOf(slot))) ?? unwrap(localStorage.getItem(keyOf(slot) + '.bak'));
  } catch { return null; }
}
export async function readSlotAsync(slot: number): Promise<SaveData | null> {
  return readSlot(slot) ?? unwrap(await idbGet(slot));
}
export function deleteSlot(slot: number) {
  try { localStorage.removeItem(keyOf(slot)); localStorage.removeItem(keyOf(slot) + '.bak'); } catch { /* ignore */ }
}
export function newestSlot(): number | null {
  let best: number | null = null, t = -1;
  for (let s = 0; s <= 3; s++) { const d = readSlot(s); if (d && d.savedAt > t) { t = d.savedAt; best = s; } }
  return best;
}
export function loadSettings(): Settings {
  try { const t = localStorage.getItem('mh.settings.v1'); return sanitizeSettings(t ? JSON.parse(t) : null); } catch { return sanitizeSettings(null); }
}
export function storeSettings(s: Settings) { try { localStorage.setItem('mh.settings.v1', JSON.stringify(s)); } catch { /* ignore */ } }
