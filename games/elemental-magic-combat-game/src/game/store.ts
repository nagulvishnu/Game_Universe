import { create } from "zustand";
import { ACHIEVEMENTS, BASE_STATS, CHARACTERS, DEFAULT_COUNTERS, ITEMS, PASSIVES, STAT_UPGRADES, masteryLevel, xpForLevel } from "./progression";
import type { Counters, StatKey } from "./progression";
import type { Stats } from "./types";
import { RECIPES, recipeOf } from "./fusions";
import { ELEMENTS } from "./elements";

export type Quality = "low" | "medium" | "high";
export type Action = "up" | "down" | "left" | "right" | "jump" | "primary" | "secondary" | "fusion" | "special" | "dodge" | "ultimate";
export const ACTIONS: Action[] = ["up", "down", "left", "right", "jump", "primary", "secondary", "fusion", "special", "dodge", "ultimate"];
export const ACTION_LABEL: Record<Action, string> = {
  up: "Move Forward", down: "Move Back", left: "Move Left", right: "Move Right", jump: "Jump", primary: "Primary Element",
  secondary: "Secondary Element", fusion: "Fusion", special: "Special", dodge: "Dodge", ultimate: "Ultimate",
};
export type Bindings = [Record<Action, string>, Record<Action, string>];
export const DEFAULT_BINDINGS: Bindings = [
  { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", primary: "KeyF", secondary: "KeyG", fusion: "KeyR", special: "KeyQ", dodge: "KeyE", ultimate: "KeyT" },
  { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", jump: "Enter", primary: "KeyK", secondary: "KeyL", fusion: "KeyO", special: "KeyI", dodge: "KeyP", ultimate: "KeyU" },
];

export interface Notice { id: number; kind: "discovery" | "achievement" | "level" | "info"; title: string; sub?: string; a?: string; b?: string; r?: string; ttl: number }

export interface Profile {
  level: number; xp: number; points: number; essence: number;
  upgrades: Record<StatKey, number>;
  discovered: string[];
  mastery: Record<string, number>;
  passivesOwned: string[]; passivesOn: string[];
  itemsOwned: string[]; equipped: { weapon: string; robe: string; relic: string };
  achievements: string[]; title: string;
  counters: Counters;
  loadouts: { p1: [string, string]; p2: [string, string]; pve: [string, string] };
  chars: [string, string];
  settings: { quality: Quality; volume: number; ambient: number; shake: number; bindings: Bindings };
  unlockedBosses: string[];
  trialsDone: string[];
}

export type Mode = "pvp" | "practice" | "survival" | "boss" | "trial" | "dungeon" | "challenge";
export interface Session {
  mode: Mode; arena: string; bestOf: number; bossId?: string; trialId?: string; challengeId?: string; nonce: number;
}
export type Screen = "menu" | "pve" | "pvp" | "codex" | "profile" | "loadout" | "settings" | "game";

export function defaultProfile(): Profile {
  const upgrades = {} as Record<StatKey, number>;
  STAT_UPGRADES.forEach((u) => (upgrades[u.key] = 0));
  return {
    level: 1, xp: 0, points: 0, essence: 0, upgrades, discovered: [], mastery: {},
    passivesOwned: [], passivesOn: [], itemsOwned: ["w_oak", "r_cloth", "x_none"], equipped: { weapon: "w_oak", robe: "r_cloth", relic: "x_none" },
    achievements: [], title: "Apprentice", counters: { ...DEFAULT_COUNTERS },
    loadouts: { p1: ["fire", "water"], p2: ["lightning", "ice"], pve: ["fire", "water"] },
    chars: ["azure", "crimson"],
    settings: { quality: "medium", volume: 0.7, ambient: 0.5, shake: 1, bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) },
    unlockedBosses: ["pyro"], trialsDone: [],
  };
}

interface GameStore {
  loaded: boolean;
  profile: Profile;
  screen: Screen;
  session: Session | null;
  notices: Notice[];
  lastDiscovered: string | null;
  setScreen: (s: Screen) => void;
  start: (s: Omit<Session, "nonce">) => void;
  notify: (n: Omit<Notice, "id" | "ttl"> & { ttl?: number }) => void;
  dismiss: (id: number) => void;
  hydrate: (p: Partial<Profile> | null) => void;
  patch: (fn: (p: Profile) => void) => void;
  discover: (id: string) => boolean;
  addXp: (n: number, silent?: boolean) => void;
  addMastery: (elem: string, xp: number) => void;
  bump: (k: keyof Counters, n?: number) => void;
  setBest: (k: "survivalBest" | "challengeBest", v: number) => void;
  upgrade: (k: StatKey) => void;
  buyItem: (id: string) => void;
  equip: (id: string) => void;
  buyPassive: (id: string) => void;
  togglePassive: (id: string) => void;
  grantEssence: (n: number) => void;
  checkAch: () => void;
  resetProfile: () => void;
}

let noticeId = 1;

export const useStore = create<GameStore>((set, get) => ({
  loaded: false,
  profile: defaultProfile(),
  screen: "menu",
  session: null,
  notices: [],
  lastDiscovered: null,
  setScreen: (screen) => set({ screen }),
  start: (s) => set({ session: { ...s, nonce: Date.now() }, screen: "game" }),
  notify: (n) => {
    const id = noticeId++;
    set((st) => ({ notices: [...st.notices, { ttl: n.kind === "discovery" ? 5200 : 3200, ...n, id }].slice(-5) }));
  },
  dismiss: (id) => set((st) => ({ notices: st.notices.filter((n) => n.id !== id) })),
  hydrate: (p) => {
    const base = defaultProfile();
    if (p) {
      const merged = { ...base, ...p, settings: { ...base.settings, ...(p.settings || {}) }, counters: { ...base.counters, ...(p.counters || {}) }, upgrades: { ...base.upgrades, ...(p.upgrades || {}) } };
      merged.discovered = (merged.discovered || []).filter((d) => ELEMENTS[d]);
      set({ profile: merged, loaded: true });
    } else set({ profile: base, loaded: true });
  },
  patch: (fn) => {
    const p = structuredClone(get().profile);
    fn(p);
    set({ profile: p });
  },
  discover: (id) => {
    const p = get().profile;
    if (p.discovered.includes(id)) return false;
    const r = recipeOf(id);
    get().patch((q) => { q.discovered.push(id); });
    set({ lastDiscovered: id });
    get().notify({ kind: "discovery", title: ELEMENTS[id].name, sub: `Generation ${ELEMENTS[id].gen} • New element discovered!`, a: r?.a, b: r?.b, r: id });
    get().addXp(40 + (r?.gen ?? 1) * 25, true);
    get().grantEssence(20 + (r?.gen ?? 1) * 10);
    get().checkAch();
    return true;
  },
  addXp: (n, silent) => {
    get().patch((p) => {
      p.xp += Math.round(n);
      while (p.xp >= xpForLevel(p.level)) {
        p.xp -= xpForLevel(p.level);
        p.level++;
        p.points += 2;
        if (!silent || true) setTimeout(() => get().notify({ kind: "level", title: `Level ${p.level}!`, sub: "+2 attribute points" }), 0);
      }
    });
    get().checkAch();
  },
  addMastery: (elem, xp) => {
    const p = get().profile;
    const gain = xp * (1 + p.upgrades.mastery * 0.06);
    const before = masteryLevel(p.mastery[elem] ?? 0);
    get().patch((q) => { q.mastery[elem] = (q.mastery[elem] ?? 0) + gain; });
    const after = masteryLevel(get().profile.mastery[elem]);
    if (after > before) get().notify({ kind: "info", title: `${ELEMENTS[elem]?.name} Mastery ${after}`, sub: "Mastery increased" });
  },
  bump: (k, n = 1) => {
    get().patch((p) => { p.counters[k] += n; });
  },
  setBest: (k, v) => {
    if (get().profile.counters[k] < v) get().patch((p) => { p.counters[k] = v; });
    get().checkAch();
  },
  upgrade: (k) => {
    const p = get().profile;
    const def = STAT_UPGRADES.find((u) => u.key === k)!;
    if (p.points < 1 || p.upgrades[k] >= def.max) return;
    get().patch((q) => { q.points--; q.upgrades[k]++; });
  },
  buyItem: (id) => {
    const it = ITEMS.find((i) => i.id === id)!;
    const p = get().profile;
    if (p.itemsOwned.includes(id) || p.essence < it.cost || p.level < it.level) return;
    get().patch((q) => { q.essence -= it.cost; q.itemsOwned.push(id); q.equipped[it.slot] = id; });
  },
  equip: (id) => {
    const it = ITEMS.find((i) => i.id === id)!;
    if (!get().profile.itemsOwned.includes(id)) return;
    get().patch((q) => { q.equipped[it.slot] = id; });
  },
  buyPassive: (id) => {
    const ps = PASSIVES.find((i) => i.id === id)!;
    const p = get().profile;
    if (p.passivesOwned.includes(id) || p.essence < ps.cost || p.level < ps.level) return;
    get().patch((q) => { q.essence -= ps.cost; q.passivesOwned.push(id); if (q.passivesOn.length < 3) q.passivesOn.push(id); });
  },
  togglePassive: (id) => {
    get().patch((q) => {
      if (!q.passivesOwned.includes(id)) return;
      if (q.passivesOn.includes(id)) q.passivesOn = q.passivesOn.filter((x) => x !== id);
      else if (q.passivesOn.length < 3) q.passivesOn.push(id);
    });
  },
  grantEssence: (n) => get().patch((p) => { p.essence += Math.round(n); }),
  checkAch: () => {
    const p = get().profile;
    const fresh = ACHIEVEMENTS.filter((a) => !p.achievements.includes(a.id) && a.check(p.counters, p.discovered.length, p.level));
    if (!fresh.length) return;
    get().patch((q) => {
      fresh.forEach((a) => { q.achievements.push(a.id); q.essence += 30; });
    });
    fresh.forEach((a) => get().notify({ kind: "achievement", title: a.name, sub: a.desc + (a.title ? ` • Title: ${a.title}` : "") }));
  },
  resetProfile: () => set({ profile: defaultProfile() }),
}));

export function unlockedElements(p: Profile): string[] {
  return [...Object.keys(ELEMENTS).filter((id) => ELEMENTS[id].gen === 0), ...p.discovered];
}
export function titlesOf(p: Profile): string[] {
  const t = ["Apprentice"];
  ACHIEVEMENTS.forEach((a) => { if (a.title && p.achievements.includes(a.id)) t.push(a.title); });
  return t;
}
export function availableChars(p: Profile) { return CHARACTERS.filter((c) => c.level <= p.level); }

/** Compute effective combat stats. PvP uses normalized baseline stats. */
export function computeStats(p: Profile, normalized: boolean): { stats: Stats; flags: string[]; masteryBonus: number } {
  const s = { ...BASE_STATS };
  if (normalized) return { stats: s, flags: [], masteryBonus: 0 };
  const u = p.upgrades;
  s.hp += u.health * 14 + (p.level - 1) * 6;
  s.mana += u.mana * 6;
  s.attack += u.attack * 3;
  s.defense += u.defense * 1.5;
  s.spellPower += u.spellPower * 3;
  s.critChance += u.critChance * 0.01;
  s.critDmg += u.critDmg * 0.05;
  s.speed += u.speed * 0.12;
  s.cdr += u.cdr * 0.01;
  const add = (b: Partial<Stats>) => {
    (Object.keys(b) as (keyof Stats)[]).forEach((k) => { s[k] += b[k] as number; });
  };
  Object.values(p.equipped).forEach((id) => { const it = ITEMS.find((i) => i.id === id); if (it) add(it.bonus); });
  p.passivesOn.forEach((id) => { const ps = PASSIVES.find((i) => i.id === id); if (ps?.bonus) add(ps.bonus); });
  s.cdr = Math.min(0.45, s.cdr);
  return { stats: s, flags: [...p.passivesOn], masteryBonus: 1 + u.mastery * 0.06 };
}

export { RECIPES };

// ---------- Persistence (IndexedDB with localStorage fallback) ----------
const DB = "elemental-chaos", STORE = "kv", KEY = "profile";
function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbGet(): Promise<any> {
  const db = await openDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readonly");
    const rq = tx.objectStore(STORE).get(KEY);
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
async function idbSet(v: any): Promise<void> {
  const db = await openDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(v, KEY);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function initSave() {
  let data: any = null;
  try { data = await idbGet(); } catch { /* ignore */ }
  if (!data) { try { const s = localStorage.getItem("ec_profile"); if (s) data = JSON.parse(s); } catch { /* ignore */ } }
  useStore.getState().hydrate(data);
  let timer: any = null;
  let last = useStore.getState().profile;
  useStore.subscribe((st) => {
    if (st.profile === last) return;
    last = st.profile;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const snap = JSON.parse(JSON.stringify(useStore.getState().profile));
      try { await idbSet(snap); } catch { try { localStorage.setItem("ec_profile", JSON.stringify(snap)); } catch { /* ignore */ } }
    }, 400);
  });
}
