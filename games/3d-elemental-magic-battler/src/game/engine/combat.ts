/* Damage, status effects and elemental reactions. */
import { audio } from '../audio';
import { el } from '../fusion';
import type { StatusId, Style } from '../types';
import type { Fighter } from './entities';
import type { World } from './world';

export const STATUS_COLOR: Record<StatusId, string> = {
  burn: '#ff7a2a', wet: '#4ab8ff', slow: '#9fd8ff', freeze: '#d8f6ff', poison: '#9dff20',
  paralyze: '#ffe93b', root: '#46e05a', weaken: '#b060ff', timeslow: '#ffcf6b',
};
const DEFAULT_TIME: Record<StatusId, number> = {
  burn: 3, wet: 5, slow: 2.5, freeze: 1.2, poison: 5, paralyze: 0.6, root: 1, weaken: 4, timeslow: 2.5,
};
const HARD_CC: StatusId[] = ['freeze', 'paralyze', 'root'];

export function applyStatus(world: World, t: Fighter, id: StatusId, src: Fighter | null, dmg: number, time?: number) {
  if (t.dead || t.invuln > 0) return;
  if (HARD_CC.includes(id) && (t.immune[id] ?? 0) > world.time) return;
  let dur = time ?? DEFAULT_TIME[id];
  if (t.kind === 'boss' && HARD_CC.includes(id)) dur *= 0.4;
  if (HARD_CC.includes(id)) t.immune[id] = world.time + dur + (t.kind === 'boss' ? 6 : 3);
  const prev = t.statuses[id];
  const stacks = id === 'poison' ? Math.min(3, (prev?.stacks ?? 0) + 1) : 1;
  const dps = id === 'burn' ? Math.max(3, dmg * 0.14) : id === 'poison' ? Math.max(2, dmg * 0.1) : 0;
  t.statuses[id] = { t: Math.max(dur, prev?.t ?? 0), dps: Math.max(dps, prev?.dps ?? 0), stacks, src };
  if (id === 'freeze') { t.charge = null; t.castSeq++; t.castLock = 0; }
  if (!prev && (id === 'freeze' || id === 'paralyze' || id === 'root')) {
    world.fx.text(t.x, 3.1, t.z, id === 'freeze' ? 'FROZEN' : id === 'root' ? 'ROOTED' : 'PARALYZED', STATUS_COLOR[id]);
  }
}

export interface HitOpts {
  element?: string;
  kb?: number;
  dx?: number; dz?: number;
  status?: StatusId;
  statusTime?: number;
  dot?: boolean;
  fusion?: boolean;
  noStatus?: boolean;
}

export function damage(world: World, src: Fighter | null, t: Fighter, amount: number, o: HitOpts = {}): boolean {
  if (t.dead || (t.invuln > 0 && !o.dot)) return false;
  const def = o.element ? el(o.element) : null;
  const styles: Style[] = def?.styles ?? [];
  let dmg = amount;
  let crit = false;
  if (src) {
    dmg *= src.stats.attack * src.stats.spellPower * src.dmgMult;
    if (src.statuses.weaken) dmg *= 0.75;
    if (!o.dot && Math.random() < src.stats.crit) { dmg *= src.stats.critDmg; crit = true; }
    if (o.fusion && src.passives.includes('overload')) dmg *= 1.2;
  }
  dmg *= 100 / (100 + t.stats.defense);

  if (!o.dot && def) {
    if (t.statuses.freeze && styles.includes('fire')) {
      dmg *= 1.6; delete t.statuses.freeze;
      react(world, t, 'MELT', '#ffb347', src);
    }
    if (t.statuses.wet && styles.includes('lightning')) {
      dmg *= 1.5; delete t.statuses.wet;
      applyStatus(world, t, 'paralyze', src, dmg, 0.8);
      react(world, t, 'CONDUCT', '#ffe93b', src);
      for (let i = 0; i < 4; i++) world.fx.lightning(t.x, 1.2, t.z, t.x + rnd(2.5), 0.1, t.z + rnd(2.5), '#aee4ff');
    }
    if (t.statuses.wet && styles.includes('ice')) {
      delete t.statuses.wet;
      applyStatus(world, t, 'freeze', src, dmg, 1.5);
      react(world, t, 'SHATTERFROST', '#d8f6ff', src, 'freeze');
    }
    if (t.statuses.burn && styles.includes('water') && !styles.includes('fire')) delete t.statuses.burn;
    if (styles.includes('wind') && (t.statuses.burn || t.statuses.poison)) {
      const id: StatusId = t.statuses.burn ? 'burn' : 'poison';
      let spread = false;
      for (const f of world.fighters) {
        if (f !== t && f.team === t.team && !f.dead && Math.hypot(f.x - t.x, f.z - t.z) < 5) { applyStatus(world, f, id, src, dmg); spread = true; }
      }
      dmg *= 1.2;
      if (spread || Math.random() < 0.5) react(world, t, 'FAN', id === 'burn' ? '#ff9040' : '#9dff20', src);
    }
  }

  dmg = Math.max(1, dmg);
  const raw = dmg;
  if (t.shield > 0 && !o.dot) {
    const a = Math.min(t.shield, dmg);
    t.shield -= a; dmg -= a;
    world.fx.burst(t.x, 1.2, t.z, t.shieldElement, 0.5);
    if (t.shield <= 0) world.fx.text(t.x, 3, t.z, 'SHIELD BROKEN', '#cfe8ff');
  }
  t.hp -= dmg;
  if (src && src.team !== t.team) {
    const dealt = Math.min(raw, dmg + Math.max(0, t.hp));
    src.dealt += dealt;
    src.ult = Math.min(100, src.ult + dealt * 0.28 * (src.passives.includes('fervor') ? 1.35 : 1) * (o.dot ? 0.5 : 1));
    if (src.passives.includes('siphon')) src.mana = Math.min(src.stats.mana, src.mana + dealt * 0.12);
    if (src.passives.includes('vampire')) src.hp = Math.min(src.stats.hp, src.hp + dealt * 0.04);
    world.hooks.onDamage?.(src, t, dealt, styles);
  }
  t.ult = Math.min(100, t.ult + dmg * 0.18);

  if (!o.dot) {
    t.flashT = 0.12;
    world.fx.text(t.x + rnd(0.6), 2.4, t.z + rnd(0.4), `${Math.round(raw)}${crit ? '!' : ''}`, crit ? '#ffd23f' : def?.color ?? '#ffffff', crit);
    if (t.kind === 'player') audio.hurt();
    const big = raw > 20;
    if (t.kind !== 'boss' && t.kind !== 'dummy') {
      if (o.kb) { t.kx += (o.dx ?? 0) * o.kb; t.kz += (o.dz ?? 0) * o.kb; }
      if (big && t.anim !== 'ultimate') {
        world.setAnim(t, 'hit', 0.28);
        t.castLock = Math.max(t.castLock, 0.2);
        if (t.kind === 'enemy' && t.ai) { t.ai.windup = 0; t.castSeq++; }
      }
    }
    world.hitstop = Math.max(world.hitstop, raw > 45 ? 0.08 : raw > 22 ? 0.035 : 0);
    if (def && !o.noStatus) {
      const s = o.status ?? def.status;
      if (s) applyStatus(world, t, s, src, raw, o.statusTime);
      if (styles.includes('lightning') && Math.random() < 0.12) applyStatus(world, t, 'paralyze', src, raw, 0.35);
    }
  }
  if (t.hp <= 0) {
    if (t.kind === 'dummy') t.hp = t.stats.hp;
    else world.kill(t, src);
  }
  return true;
}

function react(world: World, t: Fighter, label: string, color: string, src: Fighter | null, kind?: string) {
  world.fx.text(t.x, 3.3, t.z, label, color, true);
  world.fx.ring(t.x, t.z, color, 2.4, 0.4);
  world.hooks.onReaction?.(src, t, kind ?? label.toLowerCase());
}

const rnd = (s: number) => (Math.random() - 0.5) * s;
