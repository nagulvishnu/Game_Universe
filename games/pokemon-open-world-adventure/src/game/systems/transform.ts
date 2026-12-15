import { rt } from '../rt';
import { useGame } from '../store';
import { MOVES, type Move } from '../data/moves';
import { GIGANTAMAX, gmaxFor, maxMoveFor, type GMaxDef } from '../data/transformations';
import { pl } from './state';
import { fx } from './fx';
import { sfx } from './audio';
import { refreshPlayerStats, setPlayerModel } from './ents';
import { transformBlock as pureBlock, canStartMax as pureCanMax, maxDuration, maxScale, maxHpBoost, restoredStats } from '../data/transformRules';

export function transformBlock(): string | null {
  return pureBlock({ evolving: !!rt.evolving, mega: rt.mega.active, maxActive: rt.max.active, zBusy: rt.zBusy, ultBusy: pl.ultBusy > 0, locked: rt.lockInput });
}

export function canStartMax(kind: 'dynamax' | 'gigantamax'): string | null {
  const p = rt.player, gs = useGame.getState();
  if (!p?.mon) return 'No active Pokémon.';
  return pureCanMax({ evolving: !!rt.evolving, mega: rt.mega.active, maxActive: rt.max.active, zBusy: rt.zBusy, ultBusy: pl.ultBusy > 0, locked: rt.lockInput }, gs.powers, kind, p.mon.sp, GIGANTAMAX);
}

export function startMax(kind: 'dynamax' | 'gigantamax'): boolean {
  const reason = canStartMax(kind);
  const gs = useGame.getState(), p = rt.player;
  if (reason || !p?.mon) { gs?.notify(reason ?? 'Cannot transform.', 'warn'); return false; }
  const g: GMaxDef | null = kind === 'gigantamax' ? gmaxFor(p.mon.sp) : null;
  const baseScale = p.scale, baseHeight = p.height, baseRadius = p.radius, baseMaxHp = p.maxHp;
  setPlayerModel(p, g ? g.form : p.mon.sp);
  const factor = maxScale(kind);
  p.m.group.scale.setScalar(1.12 * factor);
  p.scale = baseScale * factor; p.height = baseHeight * factor; p.radius = baseRadius * factor;
  p.maxHp = Math.ceil(baseMaxHp * maxHpBoost); p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - baseMaxHp));
  rt.max = { active: true, t: maxDuration(), kind, form: g?.form ?? '', uid: p.mon.uid, scale: baseScale, height: baseHeight, radius: baseRadius, maxHp: baseMaxHp, hp: p.hp };
  const c = kind === 'gigantamax' ? '#ffd84a' : '#b46aff';
  fx.burst(p.pos.clone().setY(p.pos.y + 1), c, 56, 12, 0.6, 1.6, 0, 4);
  fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, c, 9, 1.1);
  rt.cam.shake = Math.max(rt.cam.shake, 0.8); rt.slowT = 0.5;
  sfx('roar', 1, p.pos);
  gs.showBanner(kind === 'gigantamax' ? 'GIGANTAMAX!' : 'DYNAMAX!', p.name + ' surges with energy');
  if (g) gs.notify(g.desc, 'evo');
  return true;
}

export function endMax(silent = false): void {
  if (!rt.max.active) return;
  const p = rt.player;
  if (p) {
    if (p.mon) p.mon.hp = p.hp;
    setPlayerModel(p, p.mon?.sp ?? p.sp);
    p.scale = rt.max.scale; p.height = rt.max.height; p.radius = rt.max.radius;
    const restored = restoredStats({ scale: rt.max.scale, height: rt.max.height, radius: rt.max.radius, maxHp: rt.max.maxHp, hp: rt.max.hp });
    p.maxHp = restored.maxHp; p.hp = restored.hp;
    if (p.mon) p.mon.hp = p.hp;
    refreshPlayerStats(p);
    if (!silent) { fx.ring(p.pos.x, p.pos.y + 0.2, p.pos.z, '#ffffff', 6, 0.7); sfx('switch', 1, p.pos); }
  }
  rt.max = { active: false, t: 0, kind: '', form: '', uid: '', scale: 1, height: 1, radius: 1, maxHp: 0, hp: 0 };
}

export function updateMax(dt: number): void {
  if (!rt.max.active) return;
  rt.max.t -= dt;
  if (rt.max.t <= 0) endMax();
}

export function addZCharge(amount: number): void {
  if (rt.max.active || rt.mega.active) return;
  rt.zCharge = Math.min(100, rt.zCharge + amount);
}

export function consumeZCharge(): void { rt.zCharge = 0; }

export function transformMoveFor(p: typeof rt.player, id: string): Move {
  const base = MOVES[id];
  if (!rt.max.active || !base || !rt.player || p !== rt.player) return base;
  const g = p.mon ? gmaxFor(p.mon.sp) : null;
  if (g && rt.max.kind === 'gigantamax' && p.mon && useGame.getState().powers.gmax.includes(p.mon.sp)) {
    const gm = MOVES[g.move] ?? null;
    if (gm) return gm;
  }
  return maxMoveFor(id, p.types) ?? base;
}

export function maxEligibleMons(): string[] { return Object.keys(GIGANTAMAX); }
