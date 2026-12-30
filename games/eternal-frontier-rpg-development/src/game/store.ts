"use client";
import { create } from "zustand";
import type { Engine } from "./engine";
import type { PetFlight } from "./entities/companion";
import { DEFAULT_SETTINGS, type Settings } from "./systems/rules";

export type PanelId = "inventory" | "character" | "map" | "journal" | "craft" | "shop" | "smith" | "bestiary" | "settings" | "travel" | "pause" | "saves" | "zephyr";

export interface Toast { id: number; title: string; text?: string; tone: "info" | "good" | "discover" | "level" | "warn" }
export interface Dialogue { name: string; text: string; options: { label: string; action: string }[] }

export interface ZephyrHud {
  present: boolean; mounted: boolean; level: number; xp: number; xpNext: number;
  hp: number; maxHp: number; energy: number; maxEnergy: number; shield: number;
  attack: number; speed: number;
  specials: { id: string; name: string; icon: string; level: number; energy: number; flight: boolean; unlocked: boolean; ready: number }[];
}

export interface Hud {
  hp: number; maxHp: number; mp: number; maxMp: number; sp: number; maxSp: number;
  level: number; xp: number; xpNext: number; gold: number;
  heading: number; region: string; place: string; time: string; weather: string;
  prompt: string;
  scoped: boolean;
  quest: { name: string; objectives: { text: string; done: boolean }[] } | null;
  compass: { bearing: number; label: string; distance: number; kind: string }[];
  boss: { name: string; title: string; hp: number; max: number; phase: number } | null;
  target: { name: string; level: number; hp: number; max: number } | null;
  skills: { id: string; icon: string; name: string; ready: number; unlocked: boolean; level: number }[];
  mode: string;
  petMode: PetFlight | null;
  petBoosting: boolean;
  zephyr: ZephyrHud;
  underground: boolean;
  weapon: string;
  potions: number;
  dead: boolean;
  underwater: boolean;
  fps: number;
}

interface State {
  screen: "menu" | "loading" | "playing";
  panel: PanelId | null;
  version: number;
  hud: Hud | null;
  toasts: Toast[];
  dialogue: Dialogue | null;
  engine: Engine | null;
  settings: Settings;
  slot: number;
  error: string | null;
  bump(): void;
  toast(title: string, text?: string, tone?: Toast["tone"]): void;
  setPanel(panel: PanelId | null): void;
}

let toastId = 0;

export const useGame = create<State>((set, get) => ({
  screen: "menu",
  panel: null,
  version: 0,
  hud: null,
  toasts: [],
  dialogue: null,
  engine: null,
  settings: DEFAULT_SETTINGS,
  slot: 1,
  error: null,
  bump: () => set((s) => ({ version: s.version + 1 })),
  toast: (title, text, tone = "info") => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, title, text, tone }] }));
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 4500);
  },
  setPanel: (panel) => {
    set({ panel, dialogue: null });
    if (panel) get().engine?.releasePointer();
  },
}));
