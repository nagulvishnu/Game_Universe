import type { Profile, Quality } from '../types';
import { DEFAULT_BINDINGS, type Bindings } from './input';
import { WEAPON_IDS } from '../data/combat';

export const SAVE_VERSION = 1;

export interface Settings {
  quality: Quality;
  master: number;
  music: number;
  sfx: number;
  shake: number;
  sensitivity: number;
  damageNumbers: boolean;
  bindings: Bindings;
}
export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium', master: 0.7, music: 0.5, sfx: 0.8, shake: 1, sensitivity: 1, damageNumbers: true, bindings: { ...DEFAULT_BINDINGS },
};

const SETTINGS_KEY = 'eclipse-realms:settings';
export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...DEFAULT_SETTINGS, ...raw, bindings: { ...DEFAULT_BINDINGS, ...(raw.bindings || {}) } };
  } catch {
    return { ...DEFAULT_SETTINGS, bindings: { ...DEFAULT_BINDINGS } };
  }
}
export function storeSettings(s: Settings) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
}

interface Envelope { data: string; checksum: number; ts: number }

export function checksum(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const memory = new Map<string, Envelope>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function db(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open('eclipse-realms', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('saves');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
      setTimeout(() => resolve(null), 2500);
    });
  }
  return dbPromise;
}

async function read(key: string): Promise<Envelope | null> {
  const d = await db();
  if (d) {
    const v = await new Promise<Envelope | null>((res) => {
      try {
        const r = d.transaction('saves', 'readonly').objectStore('saves').get(key);
        r.onsuccess = () => res((r.result as Envelope) ?? null);
        r.onerror = () => res(null);
      } catch { res(null); }
    });
    if (v) return v;
  }
  try {
    const l = localStorage.getItem('eclipse-realms:' + key);
    if (l) return JSON.parse(l) as Envelope;
  } catch { /* ignore */ }
  return memory.get(key) ?? null;
}

async function write(key: string, env: Envelope) {
  memory.set(key, env);
  const d = await db();
  if (d) {
    const ok = await new Promise<boolean>((res) => {
      try {
        const tx = d.transaction('saves', 'readwrite');
        tx.objectStore('saves').put(env, key);
        tx.oncomplete = () => res(true);
        tx.onerror = () => res(false);
        tx.onabort = () => res(false);
      } catch { res(false); }
    });
    if (ok) return;
  }
  try { localStorage.setItem('eclipse-realms:' + key, JSON.stringify(env)); } catch { /* quota */ }
}

/** Structural validation so a damaged or hand-edited save can never crash the game. */
export function validateProfile(p: unknown): p is Profile {
  if (!p || typeof p !== 'object') return false;
  const o = p as Profile;
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (o.version !== SAVE_VERSION || !num(o.level) || !num(o.xp) || !num(o.gold)) return false;
  if (!o.attrs || !num(o.attrs.vigor) || !num(o.attrs.might)) return false;
  if (!Array.isArray(o.skills) || !Array.isArray(o.gear) || !Array.isArray(o.bosses) || !Array.isArray(o.elements) || !o.elements.length) return false;
  if (!o.weapons || !WEAPON_IDS.every((w) => o.weapons[w] && num(o.weapons[w].level))) return false;
  if (!WEAPON_IDS.includes(o.weapon) || !Array.isArray(o.pos) || o.pos.length !== 3 || !o.pos.every(num)) return false;
  return !!o.inv && !!o.quests && !!o.flags && !!o.bestiary && !!o.bossLog && !!o.equipped && !!o.storage;
}

function unpack(env: Envelope | null): Profile | null {
  if (!env || typeof env.data !== 'string' || checksum(env.data) !== env.checksum) return null;
  try {
    const p = JSON.parse(env.data);
    return validateProfile(p) ? p : null;
  } catch {
    return null;
  }
}

export type Slot = 'auto' | 'manual';

export async function saveProfile(slot: Slot, p: Profile) {
  const data = JSON.stringify(p);
  const prev = await read(slot);
  if (unpack(prev)) await write(slot + ':backup', prev!);
  await write(slot, { data, checksum: checksum(data), ts: Date.now() });
}

export async function loadProfile(slot: Slot): Promise<{ profile: Profile; ts: number; recovered: boolean } | null> {
  const env = await read(slot);
  const p = unpack(env);
  if (p) return { profile: p, ts: env!.ts, recovered: false };
  const backup = await read(slot + ':backup');
  const b = unpack(backup);
  return b ? { profile: b, ts: backup!.ts, recovered: true } : null;
}

/** Most recent valid save across slots. */
export async function latestSave() {
  const [a, m] = await Promise.all([loadProfile('auto'), loadProfile('manual')]);
  if (a && m) return a.ts >= m.ts ? a : m;
  return a ?? m;
}

export interface Records { bossRush: number; survival: number; trials: Record<string, number>; dungeons: Record<string, number>; expeditions: number; hunts: Record<string, number> }
const REC_KEY = 'eclipse-realms:records';
export function loadRecords(): Records {
  const base: Records = { bossRush: 0, survival: 0, trials: {}, dungeons: {}, expeditions: 0, hunts: {} };
  try { return { ...base, ...JSON.parse(localStorage.getItem(REC_KEY) || '{}') }; } catch { return base; }
}
export function storeRecords(r: Records) {
  try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch { /* ignore */ }
}
