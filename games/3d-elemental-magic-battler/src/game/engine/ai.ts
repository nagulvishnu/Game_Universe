/* Enemy roster and AI behaviours. */
import { audio } from '../audio';
import { el } from '../fusion';
import { PVP_STATS } from '../progression';
import type { SpellSpec } from '../types';
import { canAct, execute, tryDodge } from './casting';
import { makeFighter, type AIRole, type Fighter, type KitSpell } from './entities';
import type { World } from './world';

const kit = (element: string, spec: SpellSpec, cd: number, range: number, dmgScale = 1): KitSpell =>
  ({ element, spec: { ...spec, dmg: spec.dmg * dmgScale }, cd, t: 1 + Math.random() * cd * 0.6, range });

const slashSpec: SpellSpec = { name: 'Claw', pattern: 'slash', dmg: 17, mana: 0, cd: 0, p: { radius: 2.8, angle: 1.9, kb: 6 } };

const ENEMY_COLORS: Record<AIRole, string> = { brute: '#a8402c', caster: '#7a3aa8', guardian: '#5a6478', wisp: '#2a9a9a', elite: '#c08a18', boss: '#601030', dummy: '#a08050' };
const ROLE_NAME: Record<AIRole, string> = { brute: 'Brute', caster: 'Hexer', guardian: 'Warden', wisp: 'Wisp', elite: 'Elite', boss: 'Boss', dummy: 'Training Dummy' };

export function makeEnemy(role: AIRole, element: string, level: number): Fighter {
  const d = el(element);
  const hpBase = { brute: 75, caster: 55, guardian: 130, wisp: 38, elite: 210, boss: 900, dummy: 9999 }[role];
  const hp = role === 'dummy' ? 9999 : Math.round(hpBase * (1 + (level - 1) * 0.17));
  const speed = { brute: 4.4, caster: 3.8, guardian: 2.7, wisp: 6.8, elite: 4.6, boss: 3.4, dummy: 0 }[role];
  const f = makeFighter({
    team: 1, kind: role === 'dummy' ? 'dummy' : 'enemy', name: role === 'dummy' ? 'Training Dummy' : `${d.name} ${ROLE_NAME[role]}`,
    color: ENEMY_COLORS[role], elements: [element, element],
    stats: { ...PVP_STATS, hp, speed, crit: 0.04, defense: role === 'guardian' ? 35 : 0 },
    scale: { brute: 1.05, caster: 0.95, guardian: 1.3, wisp: 0.75, elite: 1.3, boss: 2, dummy: 1.1 }[role],
    radius: { brute: 0.65, caster: 0.6, guardian: 0.85, wisp: 0.5, elite: 0.85, boss: 1.4, dummy: 0.7 }[role],
    dmgMult: 0.55 + Math.min(0.95, (level - 1) * 0.075),
    projSpeed: 0.7,
  });
  const bolt = { ...d.primary, p: { ...d.primary.p, homing: (d.primary.p?.homing ?? 0) * 0.4 } };
  const spells: KitSpell[] = [];
  if (role === 'brute') spells.push(kit(element, slashSpec, 1.8, 2.6));
  if (role === 'caster') spells.push(kit(element, bolt, 2.3, 15), kit(element, d.secondary, 8, 12, 0.8));
  if (role === 'guardian') spells.push(kit(element, slashSpec, 2.4, 2.8), kit(element, { name: 'Guard', pattern: 'shield', dmg: 45 + level * 4, mana: 0, cd: 0, p: { duration: 5 } }, 11, 99), kit(element, { ...d.special, pattern: 'nova', p: { radius: 4, kb: 8, status: d.special.p?.status } }, 7, 3.8, 0.8));
  if (role === 'wisp') spells.push(kit(element, bolt, 1.5, 11, 0.7));
  if (role === 'elite') spells.push(kit(element, bolt, 1.6, 15), kit(element, d.secondary, 5, 12), kit(element, d.special, 9, 9, 0.8));
  f.ai = { role, skill: Math.min(1, 0.25 + level * 0.07), think: 0, strafe: Math.random() < 0.5 ? -1 : 1, kit: spells, phase: 1, windup: 0, dodgeCd: 2 };
  return f;
}

export interface BossDef { id: string; name: string; title: string; element: string; phases: [string, string]; hp: number; theme: string; desc: string; level: number }
export const BOSSES: BossDef[] = [
  { id: 'ignar', name: 'Ignar', title: 'the Ember Tyrant', element: 'fire', phases: ['magma', 'inferno'], hp: 850, theme: 'ember', level: 2, desc: 'Meteors, magma pools and a relentless inferno.' },
  { id: 'glacia', name: 'Glacia', title: 'the Winter Regent', element: 'ice', phases: ['glacier', 'blizzard'], hp: 1050, theme: 'frozen', level: 4, desc: 'Freezing storms. Fire melts her ice.' },
  { id: 'voltaris', name: 'Voltaris', title: 'the Storm Sovereign', element: 'lightning', phases: ['plasma', 'storm cloud'], hp: 1200, theme: 'storm', level: 6, desc: 'Blinding bolts and a hunting thunderhead.' },
  { id: 'nyx', name: 'Nyx', title: 'the Devouring Dark', element: 'shadow', phases: ['corruption', 'singularity'], hp: 1500, theme: 'shadow', level: 8, desc: 'Collapses space. Stay away from her vortices.' },
];

export function makeBoss(def: BossDef, scale = 1): Fighter {
  const f = makeEnemy('boss', def.element, def.level);
  f.kind = 'boss';
  f.name = `${def.name}, ${def.title}`;
  f.color = el(def.element).color;
  f.stats = { ...f.stats, hp: Math.round(def.hp * scale), defense: 10 };
  f.hp = f.stats.hp;
  f.dmgMult = 0.7 + def.level * 0.028;
  f.ai!.kit = bossKit(def, 1);
  f.ai!.skill = 0.5;
  (f as Fighter & { boss: BossDef }).boss = def;
  return f;
}

function bossKit(def: BossDef, phase: number): KitSpell[] {
  const a = el(def.element), b = el(def.phases[0]), c = el(def.phases[1]);
  const fan: SpellSpec = { name: 'Fan', pattern: 'spread', dmg: a.primary.dmg, mana: 0, cd: 0, p: { count: 3 + phase * 2, angle: 1.1 + phase * 0.3, speed: 15 } };
  const list = [kit(def.element, fan, 2.6 - phase * 0.3, 30), kit(def.element, a.secondary, 6, 14), kit(def.element, a.special, 10, 8, 0.8), kit(def.element, a.ultimate, 17 - phase * 2, 30, 0.6)];
  if (phase >= 2) list.push(kit(b.id, b.fusion!, 8, 30, 0.75));
  if (phase >= 3) list.push(kit(c.id, c.fusion!, 9, 30, 0.75), kit(def.element, { name: 'Ring', pattern: 'volley', dmg: 9, mana: 0, cd: 0, p: { count: 24, angle: 6.28, speed: 11 } }, 11, 30));
  return list;
}

export function updateAI(world: World, f: Fighter, dt: number) {
  const ai = f.ai;
  if (!ai || f.dead || ai.role === 'dummy') { f.moveX = f.moveZ = 0; return; }
  const boss = (f as Fighter & { boss?: BossDef }).boss;

  if (boss) {
    const frac = f.hp / f.stats.hp;
    const want = frac < 0.33 ? 3 : frac < 0.66 ? 2 : 1;
    if (want > ai.phase) {
      ai.phase = want;
      ai.kit = bossKit(boss, want);
      f.invuln = 1.2; f.statuses = {};
      f.elements = [boss.phases[want - 2], boss.element];
      world.setAnim(f, 'ultimate', 1.3);
      f.castLock = 1.3;
      world.fx.text(f.x, 5, f.z, `PHASE ${want} — ${el(boss.phases[want - 2]).name.toUpperCase()}`, el(boss.phases[want - 2]).color, true);
      world.fx.explosion(f.x, f.z, boss.phases[want - 2], 7);
      world.fx.shake(1);
      audio.ultimate(el(boss.element).styles[0]);
      world.areaHit(f, f.x, f.z, 6, 12, { element: boss.element, kb: 18 });
    }
  }

  const t = world.nearestFoe(f);
  if (!t) { f.moveX = f.moveZ = 0; return; }
  const dx = t.x - f.x, dz = t.z - f.z, d = Math.hypot(dx, dz) || 0.01;
  const nx = dx / d, nz = dz / d;
  const rate = f.statuses.timeslow ? 0.45 : 1;
  for (const s of ai.kit) s.t -= dt * rate;

  ai.think -= dt;
  if (ai.think <= 0) { ai.think = 0.8 + Math.random() * 1.4; if (Math.random() < 0.5) ai.strafe *= -1; }

  /* dodge incoming shots */
  ai.dodgeCd -= dt;
  if (ai.dodgeCd <= 0 && (ai.role === 'wisp' || ai.role === 'elite' || ai.role === 'caster')) {
    const incoming = world.projectiles.some((p) => p.team !== f.team && Math.hypot(p.x - f.x, p.z - f.z) < 4 && p.dx * (f.x - p.x) + p.dz * (f.z - p.z) > 0);
    if (incoming) {
      ai.dodgeCd = ai.role === 'wisp' ? 2 : 3.5;
      if (Math.random() < ai.skill) { f.moveX = -nz * ai.strafe; f.moveZ = nx * ai.strafe; tryDodge(world, f); f.invuln = 0.18; }
    }
  }

  let mx = 0, mz = 0;
  const melee = ai.role === 'brute' || ai.role === 'guardian';
  if (melee) {
    if (d > 2.1) { mx = nx; mz = nz; }
  } else {
    const want = ai.role === 'wisp' ? 6 : ai.role === 'boss' ? 7 : 9;
    const radial = d > want + 1.5 ? 1 : d < want - 2 ? -1 : 0;
    const side = ai.role === 'boss' ? 0.35 : 0.8;
    mx = nx * radial - nz * ai.strafe * side;
    mz = nz * radial + nx * ai.strafe * side;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    if (Math.hypot(f.x, f.z) > 13) { mx -= f.x * 0.06; mz -= f.z * 0.06; ai.strafe *= Math.random() < 0.05 ? -1 : 1; }
  }
  if (ai.windup > 0) { ai.windup -= dt; mx = mz = 0; }
  f.moveX = mx; f.moveZ = mz;

  if (!canAct(f) || ai.windup > 0) return;
  const ready = ai.kit.filter((s) => s.t <= 0 && d <= s.range + t.radius);
  if (!ready.length) return;
  const s = ready.sort((a, b) => b.cd - a.cd)[0];
  s.t = s.cd * (0.85 + Math.random() * 0.4);
  f.facing = Math.atan2(dx, dz);
  const isMelee = s.spec.pattern === 'slash' && ai.role !== 'elite';
  const windup = isMelee ? 0.55 : s.cd >= 10 ? 0.9 : 0.4;
  ai.windup = windup;
  f.castLock = windup + (ai.role === 'boss' ? 0.5 : 0.3);
  world.setAnim(f, s.cd >= 10 ? 'ultimate' : 'cast', windup + 0.3);
  const def = el(s.element);
  f.gesture = def.styles[0];
  if (isMelee) world.fx.warn(f.x + nx * 1.6, f.z + nz * 1.6, 1.6, '#ff3030', windup);
  else world.fx.castCircle(f.id, s.element, windup);
  if (s.cd >= 10 && ai.role === 'boss') world.fx.text(f.x, 5, f.z, s.spec.name, def.color, true);
  audio.enemy();
  execute(world, f, s.element, s.spec, 'special', 1, 0, windup);
}
