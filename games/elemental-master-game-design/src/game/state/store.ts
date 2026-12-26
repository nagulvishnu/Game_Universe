import { create } from "zustand";

export type Panel = null | "pause" | "inventory" | "character" | "skills" | "garden" | "mastery" | "fusion" | "loadout" | "map" | "journal" | "bestiary" | "crafting" | "records" | "settings" | "shop" | "modes" | "inn";
export interface Hud {
  hp: number; maxHp: number; mp: number; maxMp: number; st: number; maxSt: number; shield: number; ult: number; breath: number;
  xp: number; xpNext: number; level: number; gold: number; weapon: string; weaponIcon: string; weaponLvl: number; dur: number;
  slots: { key: string; icon: string; name: string; cd: number; max: number; cost: number; el: string }[];
  region: string; weather: string; clock: string; quest: { name: string; step: string } | null; questDist: number; prompt: string; combo: number;
  target: { name: string; hp: number; max: number; stagger: number; statuses: string; level?: string } | null;
  boss: { name: string; title: string; hp: number; max: number; stagger: number; phase: string; statuses: string } | null;
  mode: string; buffs: string; fps: number; potions: number; compass: number; underwater: boolean; locked: boolean;
}
export interface Dialog { speaker: string; role?: string; text: string; options: { label: string; action: () => void }[] }
export interface Banner { title: string; sub: string; key: number }
export interface ResultScreen { win: boolean; title: string; lines: string[]; buttons: { label: string; action: () => void }[] }

interface State {
  screen: "title" | "playing";
  panel: Panel;
  panelArg: string;
  hud: Hud | null;
  dialog: Dialog | null;
  result: ResultScreen | null;
  toasts: { id: number; text: string; color: string }[];
  banner: Banner | null;
  version: number;
  loading: string;
  open: (p: Panel, arg?: string) => void;
  bump: () => void;
  set: (s: Partial<State>) => void;
}
export const useStore = create<State>((set) => ({
  screen: "title", panel: null, panelArg: "", hud: null, dialog: null, result: null, toasts: [], banner: null, version: 0, loading: "",
  open: (panel, panelArg = "") => set({ panel, panelArg }),
  bump: () => set((s) => ({ version: s.version + 1 })),
  set: (s) => set(s),
}));

let tid = 0;
export function toast(text: string, color = "#f4e7c3") {
  const id = ++tid;
  useStore.setState((s) => ({ toasts: [...s.toasts.slice(-5), { id, text, color }] }));
  setTimeout(() => useStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4200);
}
export function banner(title: string, sub = "") {
  const key = ++tid;
  useStore.setState({ banner: { title, sub, key } });
  setTimeout(() => useStore.setState((s) => (s.banner?.key === key ? { banner: null } : {})), 3600);
}
