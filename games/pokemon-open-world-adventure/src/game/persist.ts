// Version 5 remains readable. Serialized operations prevent save/wipe races;
// two independent stores plus a previous generation protect interrupted writes.
export const SAVE_VERSION = 5;
const DB = 'pokeworld', STORE = 'saves', KEY = 'slot1', LS = 'pw_save_backup', PREV = 'pw_save_previous';
const IO_TIMEOUT = 1800;
let operations: Promise<unknown> = Promise.resolve(), stamp = 0;
export const saveRecovery = { source: '', recovered: false };
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const result = operations.then(fn, fn); operations = result.catch(() => {}); return result;
};
export interface Envelope { v: number; t: number; sum: number; body: string }
export function checksum(s: string) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
export function packSave(data: unknown): Envelope {
  const body = JSON.stringify(data); if (typeof body !== 'string') throw new Error('Invalid save');
  stamp = Math.max(Date.now(), stamp + 1);
  return { v: SAVE_VERSION, t: stamp, sum: checksum(body), body };
}
export function unpackSave<T>(value: unknown, validate?: (data: unknown) => boolean): T | null {
  try {
    if (!value || typeof value !== 'object') return null;
    const e = value as Envelope;
    if (!Number.isInteger(e.v) || e.v < 1 || e.v > SAVE_VERSION || !Number.isFinite(e.t) || typeof e.body !== 'string' || e.body.length > 8_000_000 || checksum(e.body) !== e.sum) return null;
    const data = JSON.parse(e.body);
    if (!data || typeof data !== 'object' || Array.isArray(data) || (validate && !validate(data))) return null;
    data.__saveV = e.v; return data as T;
  } catch { return null; }
}
function local(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => { settled = true; reject(new Error('Save database timed out')); }, IO_TIMEOUT);
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
      r.onsuccess = () => { clearTimeout(timer); if (settled) r.result.close(); else { settled = true; resolve(r.result); } };
      r.onerror = () => { clearTimeout(timer); if (!settled) { settled = true; reject(r.error); } };
    } catch (e) { clearTimeout(timer); settled = true; reject(e); }
  });
}
function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode, action: (store: IDBObjectStore, result: (v: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode); let value: T;
    const timer = setTimeout(() => { try { tx.abort(); } catch { /* already closed */ } reject(new Error('Save transaction timed out')); }, IO_TIMEOUT);
    tx.oncomplete = () => { clearTimeout(timer); resolve(value); };
    tx.onerror = tx.onabort = () => { clearTimeout(timer); reject(tx.error ?? new Error('Save transaction failed')); };
    try { action(tx.objectStore(STORE), (v) => { value = v; }); } catch (e) { clearTimeout(timer); try { tx.abort(); } catch { /* */ } reject(e); }
  });
}
export function writeSave(data: unknown): Promise<boolean> {
  // Snapshot now, not after another operation completes: callers mutate live mons.
  let env: Envelope; try { env = packSave(data); } catch { return Promise.resolve(false); }
  return serial(async () => {
    let ok = false;
    try {
      const previous = local(LS);
      // A full previous-generation slot must not prevent replacing the primary.
      try { if (unpackSave(previous)) localStorage.setItem(PREV, JSON.stringify(previous)); } catch { /* best-effort rotation */ }
      localStorage.setItem(LS, JSON.stringify(env)); ok = true;
    } catch { /* database remains independently usable */ }
    let db: IDBDatabase | null = null;
    try {
      db = await openDB();
      await transaction<void>(db, 'readwrite', (store, result) => {
        const old = store.get(KEY);
        old.onsuccess = () => { if (unpackSave(old.result)) store.put(old.result, KEY + '.previous'); store.put(env, KEY); result(undefined); };
      }); ok = true;
    } catch { /* local mirror remains usable */ } finally { db?.close(); }
    return ok;
  });
}
export function readSave<T>(validate?: (data: unknown) => boolean): Promise<T | null> {
  return serial(async () => {
    const candidates: { source: string; envelope: unknown }[] = [ { source: 'local', envelope: local(LS) }, { source: 'local-previous', envelope: local(PREV) } ];
    let db: IDBDatabase | null = null;
    try {
      db = await openDB();
      const records = await transaction<unknown[]>(db, 'readonly', (store, result) => {
        const list: unknown[] = [];
        for (const key of [KEY, KEY + '.previous']) { const rq = store.get(key); rq.onsuccess = () => { list[key === KEY ? 0 : 1] = rq.result; result(list); }; }
      });
      records.forEach((envelope, i) => candidates.push({ source: i === 0 ? 'database' : 'database-previous', envelope }));
    } catch { /* unavailable/blocked IndexedDB must not hide the local backup */ } finally { db?.close(); }
    candidates.sort((a, b) => ((b.envelope as Envelope)?.t || 0) - ((a.envelope as Envelope)?.t || 0));
    saveRecovery.source = ''; saveRecovery.recovered = false;
    for (let i = 0; i < candidates.length; i++) {
      const { envelope, source } = candidates[i], data = unpackSave<T>(envelope, validate);
      if (data) { saveRecovery.source = source; saveRecovery.recovered = source.endsWith('previous') || candidates.slice(0, i).some((c) => c.envelope != null); return data; }
    }
    return null;
  });
}
export async function hasSave(): Promise<{ t: number } | null> { const d = await readSave<{ savedAt: number }>(); return d ? { t: d.savedAt ?? 0 } : null; }
export function wipeSave(): Promise<void> {
  return serial(async () => {
    for (const key of [LS, PREV]) try { localStorage.removeItem(key); } catch { /* */ }
    let db: IDBDatabase | null = null;
    try { db = await openDB(); await transaction<void>(db, 'readwrite', (store, result) => { store.delete(KEY); store.delete(KEY + '.previous'); result(undefined); }); }
    catch { /* storage may be disabled */ } finally { db?.close(); }
  });
}
