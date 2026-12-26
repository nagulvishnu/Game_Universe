import { DEFAULT_SETTINGS, type Profile, type Settings } from "./state";

const DB = "eclipse-realms";
const STORE = "saves";

interface Envelope {
  version: 1;
  savedAt: number;
  label: string;
  checksum: number;
  data: string;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function validate(env: Envelope | undefined): Profile | null {
  if (!env || env.version !== 1 || typeof env.data !== "string" || hash(env.data) !== env.checksum) return null;
  try {
    const p = JSON.parse(env.data) as Profile;
    const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
    if (p.version !== 1 || !num(p.level) || !num(p.gold) || !num(p.xp) || !Array.isArray(p.gear) || !Array.isArray(p.skills)) return null;
    if (!p.quests || !p.inventory || !p.equipped || !num(p.pos?.x) || !num(p.pos?.z) || !num(p.checkpoint?.x)) return null;
    return p;
  } catch {
    return null;
  }
}

let writing: Promise<unknown> = Promise.resolve();

/** Writes the new save and keeps the previous good one as a backup, atomically. */
export function saveGame(profile: Profile, label: string): Promise<boolean> {
  const data = JSON.stringify(profile);
  const env: Envelope = { version: 1, savedAt: Date.now(), label, checksum: hash(data), data };
  const job = writing.then(async () => {
    try {
      const db = await open();
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const prev = (await req(store.get("main"))) as Envelope | undefined;
      if (validate(prev)) store.put(prev, "backup");
      store.put(env, "main");
      await new Promise<void>((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
        tx.onabort = () => rej(tx.error);
      });
      db.close();
      return true;
    } catch (e) {
      console.warn("Save failed", e);
      return false;
    }
  });
  writing = job;
  return job;
}

export async function loadGame(): Promise<{ profile: Profile; label: string; savedAt: number; recovered: boolean } | null> {
  try {
    await writing;
    const db = await open();
    const store = db.transaction(STORE, "readonly").objectStore(STORE);
    const [main, backup] = (await Promise.all([req(store.get("main")), req(store.get("backup"))])) as (Envelope | undefined)[];
    db.close();
    const a = validate(main);
    if (a) return { profile: a, label: main!.label, savedAt: main!.savedAt, recovered: false };
    const b = validate(backup);
    if (b) return { profile: b, label: backup!.label, savedAt: backup!.savedAt, recovered: true };
    return null;
  } catch {
    return null;
  }
}

const SKEY = "eclipse-settings";
export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SKEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}
export function storeSettings(s: Settings) {
  localStorage.setItem(SKEY, JSON.stringify(s));
}

export interface Records {
  bossRushBest?: number;
  bossRushClears?: number;
  survival: { wave: number; score: number; date: string }[];
  trials: Record<string, number>;
  dungeons: number;
  expeditions: number;
  hunts: string[];
}
export function loadRecords(): Records {
  const base: Records = { survival: [], trials: {}, dungeons: 0, expeditions: 0, hunts: [] };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem("eclipse-records") ?? "{}") };
  } catch {
    return base;
  }
}
export function storeRecords(fn: (r: Records) => void) {
  const r = loadRecords();
  fn(r);
  localStorage.setItem("eclipse-records", JSON.stringify(r));
}
