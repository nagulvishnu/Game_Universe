// Zustand stores: persistent game progression + transient UI/HUD state
import { create } from 'zustand';
import { HERO_IDS, HEROES, GENERIC_STATS, MAX_LEVEL, newHeroSave, xpForLevel, type HeroId, type HeroSave } from './heroData';
import { DEFAULT_KEYS, type Action, type Settings } from './config';
import { SAVE_VERSION, loadSettings, storeSettings, type SaveData } from './save';

interface GameState {
  selected: HeroId;
  heroes: Record<HeroId, HeroSave>;
  currency: number;
  completed: string[];
  collected: string[];
  discovered: string[];
  rewards: string[];
  playtime: number;
  timeOfDay: number;
  settings: Settings;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  setKey: (a: Action, code: string) => void;
  resetKeys: () => void;
  select: (id: HeroId) => void;
  addXp: (id: HeroId, xp: number) => number;
  addCash: (n: number) => void;
  buyStat: (id: HeroId, key: string) => boolean;
  spendNode: (id: HeroId, nodeId: string) => boolean;
  completeMission: (id: string) => void;
  collect: (id: string) => void;
  discover: (id: string) => void;
  addReward: (r: string) => void;
  serialize: () => SaveData;
  load: (d: SaveData) => void;
  reset: () => void;
}

const freshHeroes = () => Object.fromEntries(HERO_IDS.map((h) => [h, newHeroSave()])) as Record<HeroId, HeroSave>;

export const useGame = create<GameState>((set, get) => ({
  selected: 'ironman',
  heroes: freshHeroes(),
  currency: 300,
  completed: [], collected: [], discovered: [], rewards: [],
  playtime: 0, timeOfDay: 10,
  settings: loadSettings(),
  setSetting: (k, v) => { const s = { ...get().settings, [k]: v }; storeSettings(s); set({ settings: s }); },
  setKey: (a, code) => {
    const keys = { ...get().settings.keys };
    for (const k of Object.keys(keys) as Action[]) if (keys[k] === code && k !== a) keys[k] = keys[a];
    keys[a] = code;
    const s = { ...get().settings, keys }; storeSettings(s); set({ settings: s });
  },
  resetKeys: () => { const s = { ...get().settings, keys: { ...DEFAULT_KEYS } }; storeSettings(s); set({ settings: s }); },
  select: (id) => set({ selected: id }),
  addXp: (id, xp) => {
    const heroes = { ...get().heroes };
    const h = { ...heroes[id] };
    let gained = 0;
    h.xp += xp;
    while (h.level < MAX_LEVEL && h.xp >= xpForLevel(h.level)) { h.xp -= xpForLevel(h.level); h.level++; h.sp++; gained++; }
    if (h.level >= MAX_LEVEL) h.xp = 0;
    heroes[id] = h; set({ heroes });
    return gained;
  },
  addCash: (n) => set({ currency: Math.max(0, get().currency + Math.round(n)) }),
  buyStat: (id, key) => {
    const st = GENERIC_STATS.find((s) => s.key === key); if (!st) return false;
    const h = get().heroes[id]; const rank = h.stats[key] || 0;
    const cost = st.base * (rank + 1);
    if (rank >= st.max || get().currency < cost) return false;
    set({ currency: get().currency - cost, heroes: { ...get().heroes, [id]: { ...h, stats: { ...h.stats, [key]: rank + 1 } } } });
    return true;
  },
  spendNode: (id, nodeId) => {
    const node = HEROES[id].tree.find((n) => n.id === nodeId); if (!node) return false;
    const h = get().heroes[id]; const rank = h.tree[nodeId] || 0;
    if (rank >= node.max || h.sp < node.cost) return false;
    const perks = node.perk && !h.perks.includes(node.perk) ? [...h.perks, node.perk] : h.perks;
    set({ heroes: { ...get().heroes, [id]: { ...h, sp: h.sp - node.cost, tree: { ...h.tree, [nodeId]: rank + 1 }, perks } } });
    return true;
  },
  completeMission: (id) => { if (!get().completed.includes(id)) set({ completed: [...get().completed, id] }); },
  collect: (id) => { if (!get().collected.includes(id)) set({ collected: [...get().collected, id] }); },
  discover: (id) => { if (!get().discovered.includes(id)) set({ discovered: [...get().discovered, id] }); },
  addReward: (r) => { if (!get().rewards.includes(r)) set({ rewards: [...get().rewards, r] }); },
  serialize: () => {
    const g = get();
    return {
      version: SAVE_VERSION, savedAt: Date.now(), selected: g.selected, heroes: g.heroes, currency: g.currency,
      completed: g.completed, collected: g.collected, discovered: g.discovered, rewards: g.rewards,
      playtime: g.playtime, timeOfDay: g.timeOfDay, settings: g.settings,
    };
  },
  load: (d) => {
    storeSettings(d.settings);
    set({
      selected: d.selected, heroes: d.heroes, currency: d.currency, completed: d.completed, collected: d.collected,
      discovered: d.discovered, rewards: d.rewards, playtime: d.playtime, timeOfDay: d.timeOfDay, settings: d.settings,
    });
  },
  reset: () => set({
    selected: 'ironman', heroes: freshHeroes(), currency: 300, completed: [], collected: [], discovered: [], rewards: [], playtime: 0, timeOfDay: 10,
  }),
}));

// ---------------- UI / HUD ----------------
export type Screen = 'menu' | 'playing' | 'pause' | 'map' | 'heroes' | 'skills' | 'missions' | 'shop' | 'settings' | 'controls' | 'credits' | 'saves';

export interface Hud {
  hero: HeroId; hp: number; hpMax: number; en: number; enMax: number; ult: number;
  cds: number[]; active: boolean[]; prompt: string; mission: string;
  objectives: { text: string; done: boolean }[]; timer: number | null;
  boss: { name: string; hp: number; phase: number; maxPhase: number } | null;
  party: { hp: number; max: number; dead: boolean }[];
  district: string; clock: string; weather: string; fps: number; mode: string; crosshair: string;
  combo: number; alert: number; lockCount: number; level: number; xpFrac: number; cash: number; extra: string;
}
export const emptyHud = (): Hud => ({
  hero: 'ironman', hp: 1, hpMax: 1, en: 1, enMax: 1, ult: 0, cds: [0, 0, 0, 0, 0, 0], active: [false, false, false, false, false, false],
  prompt: '', mission: '', objectives: [], timer: null, boss: null, party: [], district: '', clock: '', weather: '', fps: 60, mode: '',
  crosshair: 'default', combo: 0, alert: 0, lockCount: 0, level: 1, xpFrac: 0, cash: 0, extra: '',
});

export interface Toast { id: number; text: string; color?: string; icon?: string }
interface UIState {
  screen: Screen; from: Screen;
  go: (s: Screen) => void;
  hud: Hud; setHud: (h: Hud) => void;
  toasts: Toast[]; toast: (text: string, color?: string) => void;
  banner: { id: number; title: string; sub: string; color: string } | null; showBanner: (title: string, sub: string, color?: string) => void;
  intro: { id: number; title: string; sub: string } | null; showIntro: (title: string, sub: string, ms?: number) => void;
  switching: { id: number; hero: HeroId } | null; flashSwitch: (h: HeroId) => void;
  hit: number; damageFlash: () => void;
  portraits: Record<string, string>; setPortraits: (p: Record<string, string>) => void;
  msg: string; setMsg: (m: string) => void;
}
let tid = 1;
export const useUI = create<UIState>((set, get) => ({
  screen: 'menu', from: 'menu',
  go: (s) => set({ from: get().screen, screen: s }),
  hud: emptyHud(), setHud: (h) => set({ hud: h }),
  toasts: [],
  toast: (text, color) => {
    const id = tid++;
    set({ toasts: [...get().toasts.slice(-4), { id, text, color }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3200);
  },
  banner: null,
  showBanner: (title, sub, color = '#facc15') => {
    const id = tid++; set({ banner: { id, title, sub, color } });
    setTimeout(() => { if (get().banner?.id === id) set({ banner: null }); }, 3600);
  },
  intro: null,
  showIntro: (title, sub, ms = 3200) => {
    const id = tid++; set({ intro: { id, title, sub } });
    setTimeout(() => { if (get().intro?.id === id) set({ intro: null }); }, ms);
  },
  switching: null,
  flashSwitch: (hero) => { const id = tid++; set({ switching: { id, hero } }); setTimeout(() => { if (get().switching?.id === id) set({ switching: null }); }, 650); },
  hit: 0, damageFlash: () => set({ hit: get().hit + 1 }),
  portraits: {}, setPortraits: (p) => set({ portraits: p }),
  msg: '', setMsg: (m) => set({ msg: m }),
}));
