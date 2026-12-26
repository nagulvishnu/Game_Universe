import type { Character } from "./character";
import { newCharacter } from "./character";
import { ITEMS } from "../data/items";
import { ABILITIES } from "../data/elements";

const VERSION = 1;
export type SlotId = "auto" | "manual1" | "manual2" | "manual3";
interface SaveRecord { version: number; checksum: number; data: string; time: number; level: number }

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const memory = new Map<string, SaveRecord>(); // fallback when IndexedDB is unavailable

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const req = indexedDB.open("elemental-master", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("saves");
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function get(key: string): Promise<SaveRecord | undefined> {
  try {
    const d = await db();
    return await new Promise((res, rej) => { const r = d.transaction("saves").objectStore("saves").get(key); r.onsuccess = () => { res(r.result); d.close(); }; r.onerror = () => rej(r.error); });
  } catch { return memory.get(key); }
}
async function put(key: string, rec: SaveRecord) {
  memory.set(key, rec);
  try {
    const d = await db();
    await new Promise<void>((res, rej) => { const t = d.transaction("saves", "readwrite"); t.objectStore("saves").put(rec, key); t.oncomplete = () => { res(); d.close(); }; t.onerror = () => rej(t.error); });
  } catch { /* memory fallback already stored */ }
}

export async function saveGame(slot: SlotId, c: Character) {
  const data = JSON.stringify(c);
  const prev = await get(slot);
  if (prev && hash(prev.data) === prev.checksum) await put(slot + ":backup", prev);
  await put(slot, { version: VERSION, checksum: hash(data), data, time: Date.now(), level: c.level });
}

/** Validate a record and repair missing / unknown fields; returns null when corrupt. */
function decode(rec?: SaveRecord): Character | null {
  if (!rec || typeof rec.data !== "string" || hash(rec.data) !== rec.checksum || rec.version > VERSION) return null;
  try {
    const raw = JSON.parse(rec.data) as Partial<Character>;
    if (typeof raw.level !== "number" || !raw.attrs || !Array.isArray(raw.inventory)) return null;
    const base = newCharacter();
    const c = { ...base, ...raw } as Character;
    c.records = { ...base.records, ...raw.records }; c.stats = { ...base.stats, ...raw.stats }; c.loadout = { ...base.loadout, ...raw.loadout };
    c.elements = { ...base.elements, ...raw.elements }; c.weapons = { ...base.weapons, ...raw.weapons };
    c.inventory = c.inventory.filter((i) => ITEMS[i.id]);
    c.storage = c.storage.filter((i) => ITEMS[i.id]);
    for (const k of Object.keys(c.skills)) if (!ABILITIES[k]) delete c.skills[k];
    return c;
  } catch { return null; }
}

export async function loadGame(slot: SlotId): Promise<Character | null> {
  return decode(await get(slot)) || decode(await get(slot + ":backup"));
}
export async function listSaves() {
  const out: { slot: SlotId; time: number; level: number }[] = [];
  for (const slot of ["auto", "manual1", "manual2", "manual3"] as SlotId[]) {
    const r = (await get(slot)) || (await get(slot + ":backup"));
    if (r) out.push({ slot, time: r.time, level: r.level });
  }
  return out.sort((a, b) => b.time - a.time);
}
