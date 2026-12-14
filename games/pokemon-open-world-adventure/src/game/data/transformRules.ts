export interface TransformView {
  evolving: boolean; mega: boolean; maxActive: boolean; zBusy: boolean; ultBusy: boolean; locked: boolean;
}
export interface PowerView { max: boolean; gmax: string[] }

export function transformBlock(s: TransformView): string | null {
  if (s.evolving) return 'Cannot transform during evolution.';
  if (s.mega) return 'Mega Evolution is active.';
  if (s.maxActive) return 'A transformation is already active.';
  if (s.zBusy || s.ultBusy) return 'A move is already in progress.';
  if (s.locked) return 'Wait for the current action to finish.';
  return null;
}

export function canStartMax(s: TransformView, powers: PowerView, kind: 'dynamax' | 'gigantamax', species: string, gmaxEligible: Record<string, unknown>): string | null {
  const blocked = transformBlock(s);
  if (blocked) return blocked;
  if (!powers.max) return 'Dynamax energy has not been unlocked.';
  if (kind === 'gigantamax') {
    if (!gmaxEligible[species]) return 'This Pokémon cannot Gigantamax.';
    if (!powers.gmax.includes(species)) return 'Its Gigantamax factor is still undiscovered.';
  }
  return null;
}

export const DYNAMAX_DURATION_SECONDS = 30;
export const maxDuration = (seconds = DYNAMAX_DURATION_SECONDS) => seconds;
export const maxScale = (kind: 'dynamax' | 'gigantamax') => kind === 'gigantamax' ? 2.4 : 1.85;
export const maxHpBoost = 1.6;

export function restoredStats(base: { scale: number; height: number; radius: number; maxHp: number; hp: number }) {
  return { ...base, hp: Math.min(base.maxHp, Math.max(1, base.hp)) };
}

export interface ZView { charge: number; used: boolean }
export function zUseError(v: ZView): string | null {
  if (v.used) return 'Z-Move already used in this battle.';
  if (v.charge < 100) return 'Z-Energy is not charged yet.';
  return null;
}
export const zAfterBattle = () => ({ charge: 0, used: false });
export const consumeZ = () => ({ charge: 0, used: true });
