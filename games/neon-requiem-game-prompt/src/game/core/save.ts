import { ITEMS, WEAPON_ORDER } from "../data/items";
import { ABILITY_MAP, SKILL_MAP } from "../data/skills";
import { QUEST_MAP } from "../data/story";
import { DEFAULT_SETTINGS, type SaveData, type Settings, type WeaponId } from "../types";
import { newSave, SAVE_VERSION } from "./progression";

export const SLOTS = ["auto", "slot1", "slot2", "slot3"] as const;
export type SlotId = (typeof SLOTS)[number];

interface Envelope {
  savedAt: number;
  checksum: number;
  data: SaveData;
}

export interface SlotInfo {
  slot: SlotId;
  savedAt: number;
  data: SaveData;
  recovered: boolean;
}

export function checksum(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, d: number, min = 0, max = 1e9) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const strArr = (v: unknown, d: string[]) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : d);
const numRec = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (isObj(v)) for (const [k, x] of Object.entries(v)) if (typeof x === "number" && Number.isFinite(x)) out[k] = x;
  return out;
};

/** Validates and repairs untrusted save data. Returns null when it is not a save at all. */
export function sanitizeSave(raw: unknown): SaveData | null {
  if (!isObj(raw) || typeof raw.version !== "number" || raw.version > SAVE_VERSION || typeof raw.level !== "number") return null;
  const d = newSave();
  const r = raw as Record<string, unknown>;
  d.name = typeof r.name === "string" ? r.name.slice(0, 20) : d.name;
  if (isObj(r.appearance)) {
    for (const k of Object.keys(d.appearance) as (keyof SaveData["appearance"])[]) {
      const v = r.appearance[k];
      if (typeof v === typeof d.appearance[k]) (d.appearance as unknown as Record<string, unknown>)[k] = v;
    }
  }
  d.level = Math.floor(num(r.level, 1, 1, 40));
  d.xp = num(r.xp, 0);
  d.attrPoints = num(r.attrPoints, 0, 0, 999);
  d.skillPoints = num(r.skillPoints, 0, 0, 999);
  const attrs = numRec(r.attributes);
  for (const k of Object.keys(d.attributes) as (keyof SaveData["attributes"])[]) d.attributes[k] = num(attrs[k], 0, 0, 999);
  d.skills = strArr(r.skills, []).filter((x) => SKILL_MAP[x]);
  d.inventory = {};
  for (const [k, v] of Object.entries(numRec(r.inventory))) if (ITEMS[k] && v > 0) d.inventory[k] = Math.floor(v);
  d.weapons = strArr(r.weapons, ["katana"]).filter((x): x is WeaponId => WEAPON_ORDER.includes(x as WeaponId));
  if (!d.weapons.length) d.weapons = ["katana"];
  d.equippedWeapon = d.weapons.includes(r.equippedWeapon as WeaponId) ? (r.equippedWeapon as WeaponId) : d.weapons[0];
  d.weaponLevels = numRec(r.weaponLevels);
  if (isObj(r.weaponMods)) for (const [k, v] of Object.entries(r.weaponMods)) if (WEAPON_ORDER.includes(k as WeaponId) && typeof v === "string" && ITEMS[v]) d.weaponMods[k as WeaponId] = v;
  d.armor = strArr(r.armor, ["jacket"]).filter((x) => ITEMS[x]?.kind === "armor");
  if (!d.armor.length) d.armor = ["jacket"];
  d.armorLevels = numRec(r.armorLevels);
  d.equippedArmor = d.armor.includes(r.equippedArmor as string) ? (r.equippedArmor as string) : d.armor[0];
  d.implants = strArr(r.implants, []).filter((x) => ITEMS[x]?.kind === "implant").slice(0, 3);
  d.wheel = strArr(r.wheel, d.wheel).filter((x) => ABILITY_MAP[x]);
  if (!d.wheel.length) d.wheel = ["bolt"];
  d.equippedAbility = d.wheel.includes(r.equippedAbility as string) ? (r.equippedAbility as string) : d.wheel[0];
  const cur = numRec(r.currency);
  d.currency = { credits: num(cur.credits, 0), shards: num(cur.shards, 0), scrip: num(cur.scrip, 0) };
  if (isObj(r.quests)) {
    d.quests = {};
    for (const [id, p] of Object.entries(r.quests)) {
      const q = QUEST_MAP[id];
      if (!q || !isObj(p)) continue;
      const done = p.done === true;
      d.quests[id] = { stage: Math.floor(num(p.stage, 0, 0, done ? q.stages.length : q.stages.length - 1)), count: num(p.count, 0), done, seen: strArr(p.seen, []) };
    }
    if (!d.quests.m1) d.quests.m1 = { stage: 0, count: 0, done: false, seen: [] };
  }
  d.trackedQuest = typeof r.trackedQuest === "string" ? r.trackedQuest : "";
  d.flags = numRec(r.flags);
  const rel = numRec(r.relations);
  d.relations = { mara: rel.mara ?? 0, orchid: rel.orchid ?? 0, lyra: rel.lyra ?? 0, ren: rel.ren ?? 0 };
  d.discovered = strArr(r.discovered, ["neon"]);
  d.opened = strArr(r.opened, []);
  d.logs = strArr(r.logs, []);
  d.bosses = strArr(r.bosses, []);
  d.terminals = strArr(r.terminals, ["t_neon"]);
  d.trials = numRec(r.trials);
  d.playtime = num(r.playtime, 0);
  if (Array.isArray(r.position) && r.position.length === 3 && r.position.every((x) => typeof x === "number" && Math.abs(x) < 1000)) {
    d.position = [r.position[0], r.position[1], r.position[2]];
  }
  d.timeOfDay = num(r.timeOfDay, 0.8, 0, 1);
  d.ending = typeof r.ending === "string" ? r.ending : "";
  return d;
}

export function makeEnvelope(data: SaveData): string {
  const body = JSON.stringify(data);
  return JSON.stringify({ savedAt: Date.now(), checksum: checksum(body), data } satisfies Envelope);
}

export function openEnvelope(text: unknown): { savedAt: number; data: SaveData } | null {
  if (typeof text !== "string") return null;
  try {
    const env = JSON.parse(text) as Envelope;
    if (checksum(JSON.stringify(env.data)) !== env.checksum) return null;
    const data = sanitizeSave(env.data);
    return data ? { savedAt: env.savedAt, data } : null;
  } catch {
    return null;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("neon-requiem", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("saves");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction("saves", mode);
        const req = fn(tx.objectStore("saves"));
        tx.oncomplete = () => {
          resolve(req.result);
          db.close();
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export async function writeSave(slot: SlotId, data: SaveData): Promise<void> {
  const prev = await idb("readonly", (s) => s.get(slot));
  if (openEnvelope(prev)) await idb("readwrite", (s) => s.put(prev, `${slot}:backup`));
  const env = makeEnvelope(data);
  await idb("readwrite", (s) => s.put(env, slot));
}

export async function readSave(slot: SlotId): Promise<SlotInfo | null> {
  const main = openEnvelope(await idb("readonly", (s) => s.get(slot)));
  if (main) return { slot, ...main, recovered: false };
  const backup = openEnvelope(await idb("readonly", (s) => s.get(`${slot}:backup`)));
  return backup ? { slot, ...backup, recovered: true } : null;
}

export async function listSaves(): Promise<(SlotInfo | null)[]> {
  return Promise.all(SLOTS.map((s) => readSave(s).catch(() => null)));
}

export async function deleteSave(slot: SlotId) {
  await idb("readwrite", (s) => s.delete(slot));
  await idb("readwrite", (s) => s.delete(`${slot}:backup`));
}

const SETTINGS_KEY = "nr-settings";

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...raw, keys: { ...DEFAULT_SETTINGS.keys, ...(raw.keys ?? {}) } };
  } catch {
    return { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys } };
  }
}

export function storeSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}
