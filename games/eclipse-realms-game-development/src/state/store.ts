import { create } from 'zustand';
import type { DialogueLine, ModeId } from '../game/types';

export type Screen = 'menu' | 'loading' | 'game';
export type Panel = null | 'pause' | 'map' | 'inventory' | 'journal' | 'skills' | 'bestiary' | 'crafting' | 'shop' | 'settings' | 'records' | 'storage' | 'board' | 'ending' | 'defeat' | 'victory' | 'fishing';

export interface Hud {
  hp: number; maxHp: number; mana: number; maxMana: number; stamina: number; maxStamina: number; ult: number;
  xp: number; xpNext: number; level: number; gold: number; potions: number;
  weapon: string; weaponIcon: string; element: string; elementCss: string;
  skills: { key: string; name: string; cd: number; max: number; ready: boolean; icon: string }[];
  weapons: { icon: string; owned: boolean; active: boolean }[];
  combo: number; charge: number;
  region: string; hour: number; weather: string;
  boss: null | { name: string; title: string; phase: string; hp: number; max: number; poise: number; enraged: boolean; armored: boolean; exposed: boolean };
  target: null | { name: string; hp: number; max: number; level: number };
  quest: { name: string; text: string; progress: string; dist: number | null } | null;
  mode: { title: string; lines: string[] } | null;
  locked: boolean; pointerLocked: boolean; swimming: boolean; buffs: string[]; fps: number; heading: number;
}

interface UI {
  screen: Screen;
  panel: Panel;
  mode: ModeId;
  hud: Hud | null;
  prompt: string | null;
  toasts: { id: number; text: string; tone: 'info' | 'good' | 'bad' }[];
  banner: { id: number; title: string; sub: string } | null;
  flash: { id: number; color: string } | null;
  dialogue: { lines: DialogueLine[]; index: number; reply: string | null } | null;
  result: { title: string; lines: string[] } | null;
  version: number;
  set: (p: Partial<UI>) => void;
  toast: (text: string, tone?: 'info' | 'good' | 'bad') => void;
  bump: () => void;
}

let toastId = 1;
export const useUI = create<UI>((set, get) => ({
  screen: 'menu', panel: null, mode: 'story', hud: null, prompt: null, toasts: [], banner: null, flash: null, dialogue: null, result: null, version: 0,
  set: (p) => set(p),
  bump: () => set({ version: get().version + 1 }),
  toast: (text, tone = 'info') => {
    const id = toastId++;
    if (get().toasts.at(-1)?.text === text) return;
    set({ toasts: [...get().toasts.slice(-3), { id, text, tone }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 3800);
  },
}));
