/* Persistent profile (IndexedDB with localStorage fallback) and settings. */
import { create } from 'zustand';
import { audio } from './audio';
import { el } from './fusion';
import { DEFAULT_BINDINGS, input, type Bindings } from './input';
import { ACHIEVEMENTS, ATTRIBUTES, GEAR, PVP_STATS, upgradeCost, xpForLevel, type AttrId, type ProfileStats, type Stats } from './progression';

export interface Profile {
  level: number; xp: number; points: number; essence: number;
  attrs: Partial<Record<AttrId, number>>;
  discovered: string[];
  mastery: Record<string, number>;
  upgrades: Record<string, number>; // `${element}:${slot}` -> level
  loadout: [string, string];
  p2Loadout: [string, string];
  looks: [string, string];
  passives: string[];
  gear: Partial<Record<'staff' | 'robe' | 'charm', string>>;
  ownedGear: string[];
  achievements: string[];
  trials: string[];
  title: string;
  cosmetic: string;
  stats: ProfileStats;
}

export interface Settings {
  quality: 'low' | 'medium' | 'high';
  volume: number; ambience: number;
  shake: boolean; numbers: boolean;
  bindings: [Bindings, Bindings];
}

const freshProfile = (): Profile => ({
  level: 1, xp: 0, points: 0, essence: 0, attrs: {}, discovered: [], mastery: {}, upgrades: {},
  loadout: ['fire', 'water'], p2Loadout: ['lightning', 'ice'], looks: ['hood', 'hat'], passives: [], gear: {}, ownedGear: [],
  achievements: [], trials: [], title: 'Novice', cosmetic: 'default',
  stats: { kills: 0, wins: 0, losses: 0, bosses: 0, fusions: 0, damage: 0, bestWave: 0, bestChallenge: 0, matches: 0, pvpMatches: 0, dungeons: 0 },
});

const freshSettings = (): Settings => ({
  quality: 'medium', volume: 0.7, ambience: 0.5, shake: true, numbers: true,
  bindings: [{ ...DEFAULT_BINDINGS[0] }, { ...DEFAULT_BINDINGS[1] }],
});

const DB = 'elemental-chaos', STORE = 'save', LS = 'elemental-chaos-save';

function openDB(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(STORE);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

interface SaveData { profile: Profile; settings: Settings; savedAt: number }

async function readSave(): Promise<SaveData | null> {
  let a: SaveData | null = null, b: SaveData | null = null;
  try {
    const db = await openDB();
    a = await new Promise((res) => {
      const q = db.transaction(STORE).objectStore(STORE).get('main');
      q.onsuccess = () => res(q.result ?? null);
      q.onerror = () => res(null);
    });
  } catch { /* IndexedDB unavailable */ }
  try { b = JSON.parse(localStorage.getItem(LS) ?? 'null'); } catch { /* ignore */ }
  if (a && b) return a.savedAt >= b.savedAt ? a : b;
  return a ?? b;
}

function writeSave(data: SaveData) {
  try { localStorage.setItem(LS, JSON.stringify(data)); } catch { /* quota / blocked */ }
  void openDB().then((db) => db.transaction(STORE, 'readwrite').objectStore(STORE).put(data, 'main')).catch(() => {});
}

export interface Toast { id: number; title: string; body: string; icon: string }

interface Store {
  ready: boolean;
  profile: Profile;
  settings: Settings;
  toasts: Toast[];
  load: () => Promise<void>;
  update: (fn: (p: Profile) => void) => void;
  setSettings: (s: Partial<Settings>) => void;
  discover: (id: string) => boolean;
  addXp: (xp: number, essence?: number) => void;
  buyAttr: (a: AttrId) => void;
  upgradeSpell: (element: string, slot: string) => void;
  toast: (title: string, body: string, icon?: string) => void;
  reset: () => void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let toastId = 1;

function applySettings(s: Settings) {
  audio.setVolume(s.volume, s.ambience);
  input.bindings = s.bindings;
}

export const useStore = create<Store>((set, get) => {
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => writeSave({ profile: get().profile, settings: get().settings, savedAt: Date.now() }), 250);
  };
  const checkAchievements = (p: Profile) => {
    for (const a of ACHIEVEMENTS) {
      if (!p.achievements.includes(a.id) && a.test(p.stats, p.discovered.length, p.level, p.trials.length)) {
        p.achievements = [...p.achievements, a.id];
        if (a.gear && !p.ownedGear.includes(a.gear)) p.ownedGear = [...p.ownedGear, a.gear];
        const g = GEAR.find((x) => x.id === a.gear);
        setTimeout(() => get().toast('Achievement: ' + a.name, a.desc + (g ? ` Reward: ${g.name}.` : ''), '🏆'), 0);
      }
    }
  };
  return {
    ready: false,
    profile: freshProfile(),
    settings: freshSettings(),
    toasts: [],
    load: async () => {
      const d = await readSave();
      const profile = { ...freshProfile(), ...d?.profile, stats: { ...freshProfile().stats, ...d?.profile?.stats } };
      profile.discovered = profile.discovered.filter((id) => el(id).id === id);
      const settings = { ...freshSettings(), ...d?.settings };
      applySettings(settings);
      set({ profile, settings, ready: true });
    },
    update: (fn) => {
      const p = { ...get().profile, stats: { ...get().profile.stats } };
      fn(p);
      checkAchievements(p);
      set({ profile: p });
      persist();
    },
    setSettings: (s) => {
      const settings = { ...get().settings, ...s };
      applySettings(settings);
      set({ settings });
      persist();
    },
    discover: (id) => {
      if (get().profile.discovered.includes(id)) return false;
      get().update((p) => { p.discovered = [...p.discovered, id]; p.essence += 25 * el(id).gen; });
      get().addXp(60 * el(id).gen);
      return true;
    },
    addXp: (xp, essence = 0) => {
      let ups = 0;
      get().update((p) => {
        p.xp += Math.round(xp);
        p.essence += Math.round(essence);
        while (p.xp >= xpForLevel(p.level)) { p.xp -= xpForLevel(p.level); p.level++; p.points += 3; ups++; }
      });
      if (ups) get().toast('Level Up!', `You are now level ${get().profile.level}. +${ups * 3} attribute points.`, '⭐');
    },
    buyAttr: (a) => get().update((p) => {
      const def = ATTRIBUTES.find((x) => x.id === a)!;
      const cur = p.attrs[a] ?? 0;
      if (p.points > 0 && cur < def.max) { p.points--; p.attrs = { ...p.attrs, [a]: cur + 1 }; }
    }),
    upgradeSpell: (element, slot) => get().update((p) => {
      const k = `${element}:${slot}`, cur = p.upgrades[k] ?? 0;
      if (cur < 3 && p.essence >= upgradeCost(cur)) { p.essence -= upgradeCost(cur); p.upgrades = { ...p.upgrades, [k]: cur + 1 }; }
    }),
    toast: (title, body, icon = '✨') => {
      const id = toastId++;
      set({ toasts: [...get().toasts.slice(-3), { id, title, body, icon }] });
      setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 4200);
    },
    reset: () => { set({ profile: freshProfile() }); persist(); },
  };
});

/** Total PvE stats: base + attributes + equipment. */
export function computeStats(p: Profile): Stats {
  const s: Stats = { ...PVP_STATS, hp: 240, crit: 0.05 };
  for (const a of ATTRIBUTES) s[a.id] += (p.attrs[a.id] ?? 0) * a.per;
  for (const gid of Object.values(p.gear)) {
    const g = GEAR.find((x) => x.id === gid);
    if (g) for (const [k, v] of Object.entries(g.stats)) s[k as AttrId] += v!;
  }
  return s;
}
