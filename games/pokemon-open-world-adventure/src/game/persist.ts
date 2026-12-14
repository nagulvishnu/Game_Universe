// Save persistence: IndexedDB primary, LocalStorage mirror, checksum + version guarded.
export const SAVE_VERSION = 5;
const DB = 'pokeworld', STORE = 'saves', KEY = 'slot1', LS = 'pw_save_backup';

function sum(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h;
}
function openDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) { rej(e); }
  });
}
export interface Envelope { v: number; t: number; sum: number; body: string }
function pack(data: unknown): Envelope {
  const body = JSON.stringify(data);
  return { v: SAVE_VERSION, t: Date.now(), sum: sum(body), body };
}
function unpack<T>(env: Envelope | null | undefined): T | null {
  try {
    if (!env || typeof env.v !== 'number' || env.v > SAVE_VERSION || sum(env.body) !== env.sum) return null;
    const obj = JSON.parse(env.body) as any;
    if (obj && typeof obj === 'object') obj.__saveV = env.v;
    return obj as T;
  } catch { return null; }
}
export async function writeSave(data: unknown): Promise<boolean> {
  let env: Envelope;
  try { env = pack(data); } catch { return false; }
  let ok = false;
  try { localStorage.setItem(LS, JSON.stringify(env)); ok = true; } catch { /* quota */ }
  let db: IDBDatabase | null = null;
  try {
    db = await openDB();
    await new Promise<void>((res, rej) => {
      const tx = db!.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(env, KEY);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
    ok = true;
  } catch { /* fall back to LS only */ }
  finally { db?.close(); }
  return ok;
}
export async function readSave<T>(): Promise<T | null> {
  let dbEnv: Envelope | null | undefined;
  let db: IDBDatabase | null = null;
  try {
    db = await openDB();
    dbEnv = await new Promise<Envelope | undefined>((res, rej) => {
      const rq = db!.transaction(STORE).objectStore(STORE).get(KEY);
      rq.onsuccess = () => res(rq.result as Envelope | undefined);
      rq.onerror = () => rej(rq.error);
    });
  } catch { /* try LS */ }
  finally { db?.close(); }
  let lsEnv: Envelope | null = null;
  try { const raw = localStorage.getItem(LS); if (raw) lsEnv = JSON.parse(raw) as Envelope; } catch { /* corrupt */ }
  const dbOk = dbEnv && typeof dbEnv.v === 'number' && dbEnv.v <= SAVE_VERSION && sum(dbEnv.body) === dbEnv.sum;
  const lsOk = lsEnv && typeof lsEnv.v === 'number' && lsEnv.v <= SAVE_VERSION && sum(lsEnv.body) === lsEnv.sum;
  if (dbOk && (!lsOk || dbEnv!.t >= lsEnv!.t)) return unpack<T>(dbEnv);
  if (lsOk) return unpack<T>(lsEnv);
  return dbOk ? unpack<T>(dbEnv) : null;
}
export async function hasSave(): Promise<{ t: number } | null> {
  const d = await readSave<{ savedAt: number }>();
  return d ? { t: d.savedAt ?? 0 } : null;
}
export async function wipeSave() {
  try { localStorage.removeItem(LS); } catch { /* */ }
  let db: IDBDatabase | null = null;
  try {
    db = await openDB();
    db.transaction(STORE, 'readwrite').objectStore(STORE).delete(KEY);
  } catch { /* */ }
  finally { db?.close(); }
}
