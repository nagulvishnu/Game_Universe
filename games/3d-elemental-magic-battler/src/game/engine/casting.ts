/* Spell system: turns data (pattern + params) into gameplay. */
import { audio } from '../audio';
import { el, resolveFusion, unstableFusion } from '../fusion';
import type { Slot, SpellSpec } from '../types';
import { newId, type Fighter, type Projectile, type Zone, type ZoneKind } from './entities';
import { ARENA_RADIUS, World } from './world';

export function spellFor(f: Fighter, slot: Exclude<Slot, 'fusion'>): { element: string; spec: SpellSpec } {
  const element = slot === 'primary' || slot === 'special' ? f.elements[0] : f.elements[1];
  return { element, spec: el(element)[slot] };
}

export function fusionFor(f: Fighter): { element: string; spec: SpellSpec; known: boolean } {
  const [a, b] = f.elements;
  const res = resolveFusion(a, b);
  if (res) return { element: res.id, spec: res.fusion!, known: true };
  const u = unstableFusion(a, b);
  return { element: u.element.id, spec: u.spell, known: false };
}

export const canAct = (f: Fighter) => !f.dead && !f.statuses.freeze && !f.statuses.paralyze && f.castLock <= 0;

export const manaCost = (spec: SpellSpec, charge = 0) => Math.round(spec.mana * (1 + charge * 0.6));

/** Turn toward the nearest foe (soft lock-on) and return the aim point. */
function aim(world: World, f: Fighter, range = 40) {
  const t = world.nearestFoe(f);
  if (t && Math.hypot(t.x - f.x, t.z - f.z) < range) {
    f.facing = Math.atan2(t.x - f.x, t.z - f.z);
    return { x: t.x, z: t.z, target: t };
  }
  const d = Math.min(range, 8);
  return { x: f.x + Math.sin(f.facing) * d, z: f.z + Math.cos(f.facing) * d, target: null };
}

const clampArena = (x: number, z: number) => {
  const d = Math.hypot(x, z), m = ARENA_RADIUS - 1;
  return d > m ? { x: (x * m) / d, z: (z * m) / d } : { x, z };
};

export function tryDodge(world: World, f: Fighter) {
  if (f.dead || f.cds.dodge > 0 || f.statuses.freeze || f.statuses.root || f.statuses.paralyze) return false;
  let dx = f.moveX, dz = f.moveZ;
  if (!dx && !dz) { dx = -Math.sin(f.facing); dz = -Math.cos(f.facing); }
  const l = Math.hypot(dx, dz);
  f.dashX = (dx / l) * 19; f.dashZ = (dz / l) * 19; f.dashT = 0.24; f.invuln = 0.34;
  const cd = f.passives.includes('fleet') ? 0.7 : 1.15;
  f.cds.dodge = cd; f.cdMax.dodge = cd;
  f.charge = null;
  if (f.anim !== 'ultimate') { f.castLock = 0; f.castSeq++; }
  world.setAnim(f, 'dodge', 0.36);
  world.fx.ring(f.x, f.z, f.color, 1.4, 0.3);
  audio.dodge();
  return true;
}

export type CastResult = 'ok' | 'cooldown' | 'mana' | 'ult' | 'busy';

/** Player casting: pays costs, plays the wind-up, then executes. */
export function playerCast(world: World, f: Fighter, slot: Slot, charge = 0, onDiscover?: (id: string) => void): CastResult {
  if (!canAct(f)) return 'busy';
  if (f.cds[slot] > 0) return 'cooldown';
  const info = slot === 'fusion' ? fusionFor(f) : spellFor(f, slot);
  const { element, spec } = info;
  let mana = manaCost(spec, charge);
  if (f.mana < mana && charge > 0) { charge = 0; mana = spec.mana; }
  if (f.mana < mana) return 'mana';
  if (slot === 'ultimate' && f.ult < 100) return 'ult';
  f.mana -= mana;
  if (slot === 'ultimate') f.ult = 0;
  const cd = spec.cd * (1 - Math.min(0.5, f.stats.cdr));
  f.cds[slot] = cd; f.cdMax[slot] = cd;
  if (slot === 'primary' || slot === 'secondary') f.lastCast[slot] = world.time;

  let power = (f.power[element] ?? 1) * (f.power[`${element}:${slot}`] ?? 1);
  aim(world, f);
  const def = el(element);
  f.gesture = def.styles[0];

  if (slot === 'fusion') {
    const [a, b] = f.elements;
    if (world.time - f.lastCast.primary < 4 && world.time - f.lastCast.secondary < 4) {
      power *= 1.25;
      world.fx.text(f.x, 3.6, f.z, 'RESONANCE +25%', '#ffe8a0', true);
    }
    f.castLock = 0.5;
    world.setAnim(f, 'fusion', 0.75);
    world.fx.gather(f.id, a, b, 0.45);
    audio.fusion(el(a).styles[0], el(b).styles[0]);
    execute(world, f, element, spec, slot, power, 0, 0.45, () => {
      world.fx.flash(def.color, 0.22);
      if ('known' in info && info.known) onDiscover?.(element);
    });
  } else if (slot === 'ultimate') {
    f.castLock = 0.85; f.invuln = 0.7;
    world.setAnim(f, 'ultimate', 1.15);
    world.fx.castCircle(f.id, element, 1.3);
    world.fx.text(f.x, 4, f.z, spec.name.toUpperCase(), def.color, true);
    world.fx.flash(def.color, 0.25);
    world.slowmo = 0.6;
    audio.ultimate(def.styles[0]);
    execute(world, f, element, spec, slot, power, 0, 0.62);
  } else {
    const windup = slot === 'primary' ? 0.07 : slot === 'secondary' ? 0.13 : 0.24;
    f.castLock = windup + (slot === 'primary' ? 0.12 : 0.18);
    world.setAnim(f, 'cast', windup + 0.25);
    if (slot === 'special') world.fx.castCircle(f.id, element, 0.6);
    audio.cast(def.styles[0], charge);
    execute(world, f, element, spec, slot, power, charge, windup);
  }
  return 'ok';
}

export function execute(world: World, f: Fighter, element: string, spec: SpellSpec, slot: Slot, power: number, charge: number, windup: number, onFire?: () => void) {
  const seq = f.castSeq;
  world.after(windup, () => {
    if (f.dead || (seq !== f.castSeq && slot !== 'ultimate')) return;
    onFire?.();
    release(world, f, element, spec, slot, power, charge);
  });
}

function release(world: World, f: Fighter, element: string, spec: SpellSpec, slot: Slot, power: number, charge: number) {
  const p = spec.p ?? {};
  const def = el(element);
  const style = def.styles[0];
  const dmg = spec.dmg * power * (1 + charge * 0.9);
  const at = aim(world, f);
  const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
  const hx = f.x + fx * 0.9, hz = f.z + fz * 0.9;
  const sizeK = (p.size ?? 1) * (1 + charge * 0.85);
  const status = p.status;

  const shoot = (angle: number, extra: Partial<Projectile> = {}) => {
    if (world.projectiles.length > 140) return;
    const wave = spec.pattern === 'wave';
    const size = wave ? 1 : sizeK * (slot === 'fusion' ? 1.35 : 1);
    world.projectiles.push({
      id: newId(), element, team: f.team, owner: f, x: f.x + fx * 0.9, y: wave ? 0.6 : 1.25, z: f.z + fz * 0.9,
      dx: Math.sin(angle), dz: Math.cos(angle), speed: (p.speed ?? 18) * f.projSpeed,
      radius: wave ? p.radius ?? 2.5 : 0.36 * size, size, life: wave ? 1.3 : 2.4, dmg, wave,
      pierce: !!p.pierce || wave, heavy: !!p.heavy, explode: (p.explode ?? 0) * (1 + charge * 0.4),
      homing: p.homing ?? 0, chain: p.chain ?? 0, kb: p.kb ?? 2, leave: p.leave ?? 0, pull: p.pull ?? 0,
      status, statusTime: p.statusTime, hit: new Set(), slot, charge, dead: false, ...extra,
    });
  };

  const zone = (kind: ZoneKind, x: number, z: number, extra: Partial<Zone> = {}) => {
    const c = clampArena(x, z);
    world.zones.push({
      id: newId(), kind, element, team: f.team, owner: f, x: c.x, z: c.z, radius: p.radius ?? 3, t: 0,
      dur: p.duration ?? 4, tick: 0.15, dmg, pull: p.pull ?? 0, status: status ?? def.status, statusTime: p.statusTime,
      chain: p.chain ?? 0, leave: p.leave ?? 0, slot, dead: false, ...extra,
    });
  };

  const reach = (range: number) => {
    const d = Math.hypot(at.x - f.x, at.z - f.z);
    return d > range ? { x: f.x + fx * range, z: f.z + fz * range } : { x: at.x, z: at.z };
  };

  const boltHeal = () => {
    if (def.styles.includes('nature') && def.styles.includes('water')) heal(world, f, spec.pattern === 'nova' ? 35 : 12);
    else if (element === 'sacred life') heal(world, f, 45);
  };

  switch (spec.pattern) {
    case 'bolt':
      shoot(f.facing);
      world.fx.muzzle(hx, 1.25, hz, element);
      break;
    case 'spread': {
      const n = p.count ?? 3, a = p.angle ?? 0.6;
      for (let i = 0; i < n; i++) shoot(f.facing - a / 2 + (a * i) / Math.max(1, n - 1));
      world.fx.muzzle(hx, 1.25, hz, element);
      break;
    }
    case 'volley': {
      const n = p.count ?? 5, a = p.angle ?? 0.4;
      for (let i = 0; i < n; i++) {
        world.after(i * 0.09, () => {
          if (f.dead) return;
          const cur = aim(world, f);
          const ang = f.facing + (Math.random() - 0.5) * a;
          shoot(ang, { y: 1.25 + Math.random() * 0.8 });
          world.fx.muzzle(f.x + Math.sin(f.facing), 1.4, f.z + Math.cos(f.facing), element);
          if (i % 3 === 0) audio.cast(style);
          return cur;
        });
      }
      break;
    }
    case 'wave':
      shoot(f.facing);
      world.fx.ring(hx, hz, def.color, p.radius ?? 2.5, 0.35);
      break;
    case 'beam': {
      const len = 19, width = (p.radius ?? 1) * (1 + charge * 0.5);
      const x2 = f.x + fx * len, z2 = f.z + fz * len;
      world.fx.beam(hx, hz, x2, z2, element, width);
      world.fx.shake(0.2);
      let first: Fighter | null = null;
      for (const t of world.foes(f.team)) {
        const rx = t.x - f.x, rz = t.z - f.z;
        const along = rx * fx + rz * fz;
        if (along > 0 && along < len && Math.abs(rx * fz - rz * fx) < width * 0.6 + t.radius) {
          world.areaHit(f, t.x, t.z, 0, dmg, { element, status, statusTime: p.statusTime, slot });
          world.fx.burst(t.x, 1.2, t.z, element, 1.5);
          first ??= t;
        }
      }
      if (p.chain && first) world.chain(f, first, dmg * 0.6, element, p.chain);
      for (const pr of world.projectiles) {
        const rx = pr.x - f.x, rz = pr.z - f.z;
        if (pr.team !== f.team && !pr.heavy && rx * fx + rz * fz > 0 && Math.abs(rx * fz - rz * fx) < width) pr.dead = true;
      }
      audio.impact(style, 1.5);
      break;
    }
    case 'nova': {
      const R = (p.radius ?? 4.5) * (1 + charge * 0.2);
      world.fx.explosion(f.x, f.z, element, R);
      world.fx.shake(0.4);
      audio.explosion(1.2);
      world.areaHit(f, f.x, f.z, R, dmg, { element, status, statusTime: p.statusTime, kb: p.kb, slot });
      for (const pr of world.projectiles) if (pr.team !== f.team && !pr.heavy && Math.hypot(pr.x - f.x, pr.z - f.z) < R) pr.dead = true;
      boltHeal();
      break;
    }
    case 'slam': {
      f.vy = 9; f.y = 0.05;
      world.setAnim(f, 'slam', 0.7);
      world.after(0.55, () => {
        if (f.dead) return;
        const R = p.radius ?? 5;
        world.fx.explosion(f.x, f.z, element, R);
        world.fx.shake(0.75);
        audio.explosion(1.6);
        world.areaHit(f, f.x, f.z, R, dmg, { element, status, statusTime: p.statusTime, kb: p.kb, slot });
      });
      break;
    }
    case 'zone': {
      const t = reach(11);
      zone('field', t.x, t.z, { pull: p.pull ?? 0 });
      world.fx.explosion(t.x, t.z, element, (p.radius ?? 3) * 0.7);
      audio.impact(style, 1.4);
      break;
    }
    case 'trap': {
      const t = reach(7);
      zone('trap', t.x, t.z);
      world.fx.ring(t.x, t.z, def.color, p.radius ?? 2.5, 0.6);
      break;
    }
    case 'tornado':
      zone('tornado', f.x + fx * 2.5, f.z + fz * 2.5);
      audio.impact('wind', 1.8);
      break;
    case 'singularity': {
      const t = reach(9);
      zone('singularity', t.x, t.z, { status: status ?? def.status });
      world.fx.flash('#100020', 0.35);
      audio.impact('gravity', 2);
      break;
    }
    case 'bladestorm':
      zone('bladestorm', f.x, f.z);
      break;
    case 'shield': {
      f.shield = spec.dmg * power * f.stats.spellPower; f.shieldT = p.duration ?? 6; f.shieldElement = element;
      world.fx.ring(f.x, f.z, def.color, 2.2, 0.5);
      world.fx.burst(f.x, 1.2, f.z, element, 2);
      audio.impact(style, 1);
      break;
    }
    case 'slash': {
      const R = p.radius ?? 3.5, A = p.angle ?? 2;
      world.fx.slash(f.x, f.z, f.facing, element, R, A);
      audio.impact(style, 1.2);
      const inCone = (x: number, z: number, pad: number) => {
        const d = Math.hypot(x - f.x, z - f.z);
        let a = Math.atan2(x - f.x, z - f.z) - f.facing;
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return d < R + pad && Math.abs(a) < A / 2 + 0.15;
      };
      for (const t of world.foes(f.team)) if (inCone(t.x, t.z, t.radius)) {
        world.areaHit(f, t.x, t.z, 0, dmg, { element, status, statusTime: p.statusTime, kb: p.kb, slot });
        world.fx.burst(t.x, 1.2, t.z, element, 1.4);
      }
      for (const pr of world.projectiles) if (pr.team !== f.team && inCone(pr.x, pr.z, pr.radius)) pr.dead = true;
      break;
    }
    case 'spikes': {
      const n = p.count ?? 8, hit = new Set<number>(), R = p.radius ?? 1.3;
      const ang = f.facing, ox = f.x, oz = f.z;
      for (let i = 0; i < n; i++) {
        const x = ox + Math.sin(ang) * (1.6 + i * 1.35), z = oz + Math.cos(ang) * (1.6 + i * 1.35);
        if (Math.hypot(x, z) > ARENA_RADIUS) break;
        world.after(i * 0.055, () => {
          world.fx.pillar(x, z, element, R);
          if (i % 2 === 0) audio.impact(style, 0.8);
          for (const t of world.foes(f.team)) if (!hit.has(t.id) && Math.hypot(t.x - x, t.z - z) < R + t.radius) {
            hit.add(t.id);
            world.areaHit(f, t.x, t.z, 0, dmg, { element, status, statusTime: p.statusTime, kb: p.kb, slot });
          }
          for (const pr of world.projectiles) if (pr.team !== f.team && !pr.heavy && Math.hypot(pr.x - x, pr.z - z) < R) pr.dead = true;
        });
      }
      break;
    }
    case 'strike':
    case 'eruption': {
      const n = p.count ?? 1, R = (p.radius ?? 2.5) * (1 + charge * 0.2);
      const sky = spec.pattern === 'strike';
      const delay = sky ? 0.72 : 0.5;
      const base = reach(14);
      for (let i = 0; i < n; i++) {
        world.after(i * (sky ? 0.24 : 0.2), () => {
          const foes = world.foes(f.team);
          let x = base.x, z = base.z;
          if (i > 0) {
            const t = foes.length ? foes[i % foes.length] : null;
            const spreadR = sky ? 3.2 : 4.5;
            x = (t ? t.x : base.x) + (Math.random() - 0.5) * spreadR * (i % 3 === 0 ? 0.3 : 2);
            z = (t ? t.z : base.z) + (Math.random() - 0.5) * spreadR * (i % 3 === 0 ? 0.3 : 2);
          }
          const c = clampArena(x, z);
          world.fx.warn(c.x, c.z, R, def.color, delay);
          if (sky) world.fx.drop(c.x, c.z, element, delay, R);
          world.after(delay, () => {
            if (!sky) world.fx.pillar(c.x, c.z, element, R);
            world.fx.explosion(c.x, c.z, element, R);
            world.fx.shake(n === 1 ? 0.8 : 0.3);
            audio.explosion(n === 1 ? 1.6 : 0.8);
            world.areaHit(f, c.x, c.z, R, dmg, { element, status, statusTime: p.statusTime, kb: p.kb ?? 4, slot, chain: p.chain });
            if (p.leave) zone('field', c.x, c.z, { radius: R * 0.85, dur: p.leave, dmg: dmg * 0.1, status: def.status, pull: 0 });
          });
        });
      }
      break;
    }
    case 'timestop': {
      const dur = p.duration ?? 3;
      world.timeStop = { team: f.team, until: world.time + dur };
      world.fx.flash('#7bf6ff', 0.4);
      world.fx.ring(f.x, f.z, def.color, 22, 1.2);
      audio.ultimate('time');
      for (const t of world.foes(f.team)) {
        t.statuses.timeslow = { t: dur, dps: 0, stacks: 1, src: f };
        world.fx.pillar(t.x, t.z, element, 2);
        world.after(dur * 0.55, () => {
          if (t.dead) return;
          world.fx.explosion(t.x, t.z, element, 3);
          world.areaHit(f, t.x, t.z, 0.5, dmg, { element, slot });
        });
      }
      break;
    }
  }
}

export function heal(world: World, f: Fighter, amt: number) {
  f.hp = Math.min(f.stats.hp, f.hp + amt);
  world.fx.text(f.x, 2.8, f.z, `+${Math.round(amt)}`, '#6dff9a', true);
  world.fx.ring(f.x, f.z, '#6dff9a', 2, 0.6);
}
