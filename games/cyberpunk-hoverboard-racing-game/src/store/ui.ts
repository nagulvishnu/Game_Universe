import { create } from "zustand";
import type { PowerId } from "../game/config";
import type { RunStats } from "../game/progression";

export type Screen = "menu" | "playing" | "paused" | "gameover" | "garage" | "upgrades" | "missions" | "achievements" | "stats" | "settings";

export interface Hud {
  score: number;
  distance: number;
  speed: number;
  coins: number;
  level: number;
  active: { id: PowerId; left: number; total: number }[];
  inventory: PowerId[];
  cooldown: number;
  multiplier: number;
  env: string;
  countdown: number;
}

export interface RunResult {
  run: RunStats;
  coinsBonus: number;
  xp: number;
  missions: string[];
  achievements: string[];
  levelUps: number[];
  prevBestDistance: number;
  prevBestScore: number;
}

export interface Toast {
  id: number;
  text: string;
  color: string;
}

interface UI {
  screen: Screen;
  /** settings opened on top of the pause menu */
  pauseSettings: boolean;
  hud: Hud;
  result: RunResult | null;
  toasts: Toast[];
  setScreen: (s: Screen) => void;
  setPauseSettings: (v: boolean) => void;
  setHud: (h: Hud) => void;
  setResult: (r: RunResult | null) => void;
  toast: (text: string, color?: string) => void;
}

let toastId = 0;

export const useUI = create<UI>()((set) => ({
  screen: "menu",
  pauseSettings: false,
  hud: { score: 0, distance: 0, speed: 0, coins: 0, level: 1, active: [], inventory: [], cooldown: 0, multiplier: 1, env: "", countdown: 0 },
  result: null,
  toasts: [],
  setScreen: (screen) => set({ screen, pauseSettings: false }),
  setPauseSettings: (pauseSettings) => set({ pauseSettings }),
  setHud: (hud) => set({ hud }),
  setResult: (result) => set({ result }),
  toast: (text, color = "#2ee6ff") => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, color }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 2600);
  },
}));
