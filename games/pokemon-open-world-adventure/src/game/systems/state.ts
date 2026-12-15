import { create } from 'zustand';
import type { Ent } from '../rt';
import type { Obs } from '../world/terrain';

export type Mode = 'ground' | 'fly' | 'swim' | 'climb';
export const pl = {
  energy: 100, maxEnergy: 100, mode: 'ground' as Mode, jumps: 0, dodgeT: 0, dodgeCd: 0, atkLock: 0, tree: null as Obs | null, climbAng: 0, coyote: 0, lastSpace: -9,
  sprint: false, wallCd: 0, switchCd: 0, breath: 1, lastCombat: -99, speedBoost: 0, sneak: false, hurtT: 0, faint: 0, landT: 0, facing: 0, wading: false, onWater: false,
  vyPrev: 0, spaceHeld: false, blocked: false, noEnergyT: 0, boost: false, ultBusy: 0, lastSlot: -1, evoNotified: {} as Record<string, boolean>, iframes: 0, diving: false, spawnProtect: 0, wallTouchT: 0,
};
export const hooks = {
  onKill: (_e: Ent, _by: Ent | null) => {},
  onPlayerDown: () => {},
  onCapture: (_e: Ent) => {},
  onRecruit: (_e: Ent) => {},
  onFreed: (_id: string) => {},
  requestEvolve: (_uid: string) => {},
};
export interface Popup { x: number; y: number; z: number; text: string; color: string; t: number; big?: boolean }
export const popups: Popup[] = [];
export const pop = (x: number, y: number, z: number, text: string, color = '#fff', big = false) => { popups.push({ x, y, z, text, color, t: 0, big }); if (popups.length > 28) popups.shift(); };

export const useUI = create<{ wheel: boolean; sel: number; inspect: string; teamTab: string; locked: boolean }>(() => ({ wheel: false, sel: -1, inspect: '', teamTab: 'team', locked: false }));
