/** IndexedDB persistence with 3 slots, a rolling backup per slot, versioning and recovery. */
import { DEFAULT_KEYS, DEFAULT_SETTINGS, migrate, type GameData, type Settings } from "./rules";

const DB = "eternal-frontier";
const STORE = "saves";
export const SLOTS = [1, 2, 3];

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req ? req.result : undefined); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export async function saveSlot(slot: number, data: GameData) {
  data.savedAt = Date.now();
  const copy = structuredClone(data);
  const previous = await run("readonly", (s) => s.get(`slot${slot}`));
  await run("readwrite", (s) => {
    if (previous && migrate(previous)) s.put(previous, `backup${slot}`);
    s.put(copy, `slot${slot}`);
  });
}

export async function loadSlot(slot: number): Promise<{ data: GameData; recovered: boolean } | null> {
  const main = migrate(await run("readonly", (s) => s.get(`slot${slot}`)));
  if (main) return { data: main, recovered: false };
  const backup = migrate(await run("readonly", (s) => s.get(`backup${slot}`)));
  return backup ? { data: backup, recovered: true } : null;
}

export async function deleteSlot(slot: number) {
  await run("readwrite", (s) => { s.delete(`slot${slot}`); s.delete(`backup${slot}`); });
}

export interface SlotInfo { slot: number; data: GameData | null }
export async function listSlots(): Promise<SlotInfo[]> {
  return Promise.all(SLOTS.map(async (slot) => ({ slot, data: (await loadSlot(slot))?.data ?? null })));
}

export async function saveSettings(settings: Settings) {
  await run("readwrite", (s) => { s.put(settings, "settings"); });
}

export async function loadSettings(): Promise<Settings> {
  const raw = (await run("readonly", (s) => s.get("settings"))) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...raw, keys: { ...DEFAULT_KEYS, ...raw?.keys } };
}
