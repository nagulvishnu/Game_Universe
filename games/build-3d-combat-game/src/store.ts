import { create } from 'zustand';
import type { SkillId } from './game/data';

export type Screen = 'loading' | 'menu' | 'playing' | 'paused' | 'victory' | 'defeat';
export type Panel = 'none' | 'settings' | 'forge' | 'controls';
export type Mode = 'campaign' | 'training';
export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  quality: Quality;
  sensitivity: number;
  shake: number;
  numbers: boolean;
  invertY: boolean;
}

export interface Save {
  level: number;
  xp: number;
  gold: number;
  weaponLv: number[];
  hpLv: number;
  stLv: number;
  mpLv: number;
  unlocked: SkillId[];
  slots: [SkillId, SkillId];
  highScore: number;
  bestWave: number;
}

const SAVE_KEY = 'aether-blades-save-v1';
const SET_KEY = 'aether-blades-settings-v1';

export const freshSave = (): Save => ({
  level: 1,
  xp: 0,
  gold: 0,
  weaponLv: [0, 0, 0, 0, 0, 0],
  hpLv: 0,
  stLv: 0,
  mpLv: 0,
  unlocked: ['flame', 'thunder'],
  slots: ['flame', 'thunder'],
  highScore: 0,
  bestWave: 0,
});

const defaultSettings: Settings = {
  master: 0.8,
  music: 0.5,
  sfx: 0.8,
  quality: 'high',
  sensitivity: 1,
  shake: 1,
  numbers: true,
  invertY: false,
};

function load<T extends object>(key: string, def: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return { ...def, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return def;
}

function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export interface RunStats {
  score: number;
  kills: number;
  maxCombo: number;
  wave: number;
  time: number;
  newHigh: boolean;
  gold: number;
}

interface AppState {
  screen: Screen;
  panel: Panel;
  mode: Mode;
  settings: Settings;
  save: Save;
  stats: RunStats;
  setScreen: (s: Screen) => void;
  setPanel: (p: Panel) => void;
  setSettings: (s: Partial<Settings>) => void;
  setSave: (s: Partial<Save>) => void;
  resetSave: () => void;
}

export const useApp = create<AppState>((set) => ({
  screen: 'loading',
  panel: 'none',
  mode: 'campaign',
  settings: load(SET_KEY, defaultSettings),
  save: load(SAVE_KEY, freshSave()),
  stats: { score: 0, kills: 0, maxCombo: 0, wave: 0, time: 0, newHigh: false, gold: 0 },
  setScreen: (screen) => set({ screen }),
  setPanel: (panel) => set({ panel }),
  setSettings: (s) =>
    set((st) => {
      const settings = { ...st.settings, ...s };
      persist(SET_KEY, settings);
      return { settings };
    }),
  setSave: (s) =>
    set((st) => {
      const save = { ...st.save, ...s };
      persist(SAVE_KEY, save);
      return { save };
    }),
  resetSave: () => {
    const save = freshSave();
    persist(SAVE_KEY, save);
    set({ save });
  },
}));

export interface SkillHud {
  id: SkillId;
  cd: number;
  frac: number;
  cost: number;
}

export interface HudState {
  hp: number;
  maxHp: number;
  st: number;
  maxSt: number;
  mp: number;
  maxMp: number;
  ult: number;
  weapon: number;
  skills: SkillHud[];
  specialCd: number;
  specialFrac: number;
  wave: number;
  totalWaves: number;
  enemiesLeft: number;
  combo: number;
  comboFrac: number;
  score: number;
  gold: number;
  boss: { hp: number; max: number; phase: number } | null;
  feed: { id: number; text: string; color: string }[];
  banner: { id: number; title: string; sub: string; danger?: boolean } | null;
  locked: boolean;
  zone: string;
  charge: number;
  pointer: boolean;
  intermission: number;
}

export const useHud = create<HudState>(() => ({
  hp: 100,
  maxHp: 100,
  st: 100,
  maxSt: 100,
  mp: 100,
  maxMp: 100,
  ult: 0,
  weapon: 0,
  skills: [],
  specialCd: 0,
  specialFrac: 0,
  wave: 0,
  totalWaves: 7,
  enemiesLeft: 0,
  combo: 0,
  comboFrac: 0,
  score: 0,
  gold: 0,
  boss: null,
  feed: [],
  banner: null,
  locked: false,
  zone: '',
  charge: 0,
  pointer: false,
  intermission: 0,
}));
