import type { PType } from './types';
export type BattleLook = 'physical' | 'embers' | 'splash' | 'leaves' | 'energy';
/** Presentation only. Never consulted by damage, cooldown or status logic. */
export function battleLook(type: PType, contact = false): BattleLook {
  if (type === 'fire') return 'embers';
  if (type === 'water') return 'splash';
  if (type === 'grass') return 'leaves';
  return contact || type === 'normal' || type === 'fighting' ? 'physical' : 'energy';
}
