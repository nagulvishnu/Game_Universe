import * as THREE from "three";
import { ELEMENTS, SPELLS, WEAK_TO, elemSpell, getElement } from "./elements";
import { canCast } from "./casting";
import { idleIntent, rnd, rs } from "./world";
import type { World } from "./world";
import type { Fighter, Intent, SpellDef, Stats } from "./types";
import { BASE_STATS } from "./progression";
import { C } from "./vfx";

const V = THREE.Vector3;

export type Role = "melee" | "caster" | "defender" | "fast" | "elite" | "elemental" | "boss";

interface AIState {
  role: Role; level: number; atkT: number; strafe: number; strafeT: number; dodgeT: number; range: number; interval: number; spells: SpellDef[];
  melee?: SpellDef; dodger: boolean; phase: number; aggro: number; shieldRegen: number; think: number; mx: number; mz: number; dodgeNow: boolean;
}

const meleeCache = new Map<string, SpellDef>();
export function meleeSpell(elemId: string, dmg = 13): SpellDef {
  const k = elemId + dmg;
  let s = meleeCache.get(k);
  if (!s) {
    const el = getElement(elemId);
    s = {
      id: `melee_${elemId}_${dmg}`, elem: elemId, name: "Strike", slot: "primary", kind: "melee", cost: 0, cd: 0.9, dmg, anim: "throw", windup: 0.32, range: 2.9, knock: 5,
      status: el.status ? { id: el.status, dur: 2, chance: 0.25 } : undefined,
    };
    SPELLS[s.id] = s; meleeCache.set(k, s);
  }
  return s;
}

export interface EnemySpec { role: Role; elem: string; level: number; name?: string; scale?: number; boss?: boolean; hpMult?: number }

const ROLE_INFO: Record<Role, { hp: number; speed: number; range: number; interval: number; scale: number; xp: number; names: string[] }> = {
  melee: { hp: 70, speed: 5.2, range: 1.7, interval: 1.2, scale: 1.1, xp: 12, names: ["Brawler", "Husk", "Cultist", "Raider"] },
  caster: { hp: 52, speed: 4.4, range: 10, interval: 1.7, scale: 1.0, xp: 16, names: ["Acolyte", "Adept", "Invoker", "Mystic"] },
  defender: { hp: 150, speed: 3.6, range: 2.2, interval: 1.9, scale: 1.3, xp: 20, names: ["Warden", "Bulwark", "Guardian"] },
  fast: { hp: 42, speed: 8.8, range: 2.2, interval: 0.85, scale: 0.9, xp: 14, names: ["Skirmisher", "Wisp", "Darter"] },
  elite: { hp: 240, speed: 5, range: 7, interval: 1.05, scale: 1.35, xp: 50, names: ["Archmage", "Champion", "Elementalist"] },
  elemental: { hp: 95, speed: 4.6, range: 8, interval: 1.5, scale: 1.15, xp: 22, names: ["Spirit", "Elemental", "Sprite"] },
  boss: { hp: 1100, speed: 4.6, range: 8, interval: 1.0, scale: 2.1, xp: 300, names: ["Boss"] },
};

export function enemyColors(elemId: string) {
  const el = getElement(elemId);
  const c = new THREE.Color(el.color).multiplyScalar(0.7);
  const h = new THREE.Color(el.color).multiplyScalar(0.35);
  return { color: "#" + c.getHexString(), accent: el.color2 === "#000000" ? el.color : el.color2, hat: "#" + h.getHexString() };
}

export function spawnEnemy(w: World, spec: EnemySpec, pos: THREE.Vector3): Fighter {
  const info = ROLE_INFO[spec.role];
  const lvl = spec.level;
  const el = getElement(spec.elem);
  const hp = info.hp * (1 + lvl * 0.16) * (spec.hpMult ?? 1);
  const stats: Stats = {
    ...BASE_STATS, hp, mana: 100, attack: 85 + lvl * 5, defense: 4 + lvl * 1.2 + (spec.role === "defender" ? 10 : 0), speed: info.speed * (1 + Math.min(0.2, lvl * 0.01)),
    spellPower: 0, critChance: 0.04, critDmg: 1.4, cdr: 0, manaRegen: 20,
  };
  const col = enemyColors(spec.elem);
  const name = spec.name ?? `${el.name} ${info.names[Math.floor(Math.random() * info.names.length)]}`;
  const f = w.makeFighter({
    kind: "enemy", team: 2, name, role: spec.role, color: col.color, accent: col.accent, hat: col.hat, scale: spec.scale ?? info.scale,
    stats, elements: [spec.elem, spec.elem], pos, xp: info.xp * (1 + lvl * 0.12), boss: spec.boss, noMana: true,
    immune: spec.role === "elemental" || spec.role === "boss" ? el.tags : [], weak: WEAK_TO[el.tags[0]] ?? [],
    statusResist: spec.boss ? 0.4 : spec.role === "elite" ? 0.25 : 0,
  });
  let spells: SpellDef[] = [];
  const prim = elemSpell(spec.elem, "primary"), sec = elemSpell(spec.elem, "secondary"), spc = elemSpell(spec.elem, "special"), ult = elemSpell(spec.elem, "ultimate");
  const md = 10 + lvl * 1.2;
  switch (spec.role) {
    case "melee": spells = [meleeSpell(spec.elem, md)]; break;
    case "fast": spells = [meleeSpell(spec.elem, md * 0.7)]; break;
    case "defender": spells = [meleeSpell(spec.elem, md * 1.3), spc.kind === "nova" || spc.kind === "zone" ? spc : prim]; f.shield = 60 + lvl * 8; f.shieldT = 9999; break;
    case "caster": spells = [prim, sec]; break;
    case "elemental": spells = [prim, sec, spc]; break;
    case "elite": spells = [prim, sec, spc, meleeSpell(spec.elem, md * 1.5)]; break;
    case "boss": spells = [prim, sec, spc, ult]; break;
  }
  f.spellList = spells;
  const ai: AIState = {
    role: spec.role, level: lvl, atkT: 1 + rnd(1.5), strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(2), dodgeT: 0, range: info.range,
    interval: info.interval * (1 - Math.min(0.35, lvl * 0.025)), spells, dodger: ["fast", "elite", "boss", "elemental"].includes(spec.role) && lvl >= 0,
    phase: 0, aggro: 1, shieldRegen: 0, think: 0, mx: 0, mz: 0, dodgeNow: false,
  };
  f.ai = ai;
  f.bossPhase = 1;
  if (spec.role === "boss") f.stats.defense += 6;
  // spawn burst
  w.vfx.ring(new V(pos.x, 0.1, pos.z), col.accent, 0.3, 3 * f.scale, 0.5);
  w.vfx.burst(new V(pos.x, 0.6, pos.z), { n: 24, speed: 4, up: 4, life: 0.8, s0: 0.5, s1: 0.05, c0: C(col.accent), c1: C(el.color), shape: "disc" });
  w.vfx.flash(new V(pos.x, 0.5, pos.z), el.color, 1.2, 0.3);
  return f;
}

export function aiIntent(w: World, f: Fighter, dt: number): Intent {
  const I = idleIntent();
  const ai = f.ai as AIState | undefined;
  if (!ai || !f.alive) return I;
  const t = f.target;
  if (!t || !t.alive) return I;
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z;
  const d = Math.hypot(dx, dz) || 0.001;
  const ux = dx / d, uz = dz / d;
  ai.strafeT -= dt; ai.atkT -= dt; ai.dodgeT -= dt;
  if (ai.strafeT <= 0) { ai.strafe = Math.random() < 0.5 ? 1 : -1; ai.strafeT = 1 + rnd(2); }

  // boss phases
  if (ai.role === "boss") {
    const ratio = f.hp / f.maxHp;
    const phase = ratio < 0.33 ? 3 : ratio < 0.66 ? 2 : 1;
    if (phase !== ai.phase) {
      if (ai.phase !== 0) {
        w.announce(`${f.name}`, phase === 3 ? "ENRAGED!" : "PHASE II", 2.2);
        w.vfx.ring(new V(f.pos.x, 0.2, f.pos.z), f.accent, 0.5, 12, 0.7); w.vfx.flash(new V(f.pos.x, 1, f.pos.z), f.accent, 4, 0.5); w.vfx.shake(0.8);
        w.vfx.burst(new V(f.pos.x, 1, f.pos.z), { n: 50, speed: 9, life: 0.8, s0: 0.7, s1: 0, c0: C(f.accent), c1: C(f.color) });
        f.shield = 60 + phase * 40; f.shieldT = 8;
        (w.mode as any)?.onBossPhase?.(w, f, phase);
      }
      ai.phase = phase; f.bossPhase = phase;
      ai.interval = ROLE_INFO.boss.interval * (phase === 1 ? 1 : phase === 2 ? 0.75 : 0.55);
      f.stats.speed = ROLE_INFO.boss.speed * (phase === 3 ? 1.3 : 1);
    }
  }

  // dodge incoming projectiles
  if (ai.dodger && ai.dodgeT <= 0 && f.dodgeCd <= 0 && f.dodgeT <= 0) {
    ai.dodgeT = 0.12;
    for (const p of w.projs) {
      if (p.team === f.team || p.waveW) continue;
      const rx = f.pos.x - p.pos.x, rz = f.pos.z - p.pos.z;
      const sp = Math.hypot(p.vel.x, p.vel.z) || 1;
      const along = (rx * p.vel.x + rz * p.vel.z) / sp;
      if (along < 0 || along > 7) continue;
      const lat = (rx * -p.vel.z + rz * p.vel.x) / sp;
      if (Math.abs(lat) < 1.3 && Math.random() < (ai.role === "boss" ? 0.25 : 0.55)) {
        const s = lat >= 0 ? 1 : -1;
        I.dodge = true; I.mx = (-p.vel.z / sp) * s; I.mz = (p.vel.x / sp) * s; return I;
      }
    }
  }

  // movement
  let mx = 0, mz = 0;
  const R = ai.range;
  const px = -uz * ai.strafe, pz = ux * ai.strafe;
  if (ai.role === "melee" || ai.role === "defender") {
    if (d > R) { mx = ux; mz = uz; } else { mx = px * 0.3; mz = pz * 0.3; }
  } else if (ai.role === "fast") {
    if (d > 4) { mx = ux * 0.8 + px * 0.5; mz = uz * 0.8 + pz * 0.5; }
    else if (d > R) { mx = ux; mz = uz; } else { mx = px; mz = pz; }
  } else {
    if (d > R + 2) { mx = ux; mz = uz; }
    else if (d < R - 3) { mx = -ux * 0.9 + px * 0.4; mz = -uz * 0.9 + pz * 0.4; }
    else { mx = px * 0.8; mz = pz * 0.8; }
  }
  const r = Math.hypot(f.pos.x, f.pos.z);
  if (r > 12.5) { mx -= (f.pos.x / r) * 1.2; mz -= (f.pos.z / r) * 1.2; }
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  if (f.action) { mx *= 0.3; mz *= 0.3; }
  I.mx = mx; I.mz = mz;

  // defender shield regen
  if (ai.role === "defender") {
    ai.shieldRegen += dt;
    if (ai.shieldRegen > 6 && f.shield < 30) { f.shield = 50 + ai.level * 6; f.shieldT = 9999; ai.shieldRegen = 0; w.vfx.ring(new V(f.pos.x, 0.2, f.pos.z), f.accent, 0.3, 2.2, 0.4); }
  }

  // attacks
  if (ai.atkT <= 0 && !f.action && f.dodgeT <= 0) {
    let pick: SpellDef | null = null;
    const list = ai.spells;
    if (ai.role === "melee" || ai.role === "fast") {
      if (d < 3.3) pick = list[0];
    } else if (ai.role === "defender") {
      if (d < 3.3) pick = list[0];
      else if (d < 6 && canCast(f, list[1]) && Math.random() < 0.4) pick = list[1];
    } else {
      const cands: SpellDef[] = [];
      for (const s of list) {
        if (!canCast(f, s)) continue;
        if (s.kind === "melee") { if (d < 3.2) cands.push(s, s); continue; }
        if (s.slot === "primary") { if (d < 22) cands.push(s, s, s); }
        else if (s.slot === "secondary") { if (d < 18) cands.push(s, s); }
        else if (s.slot === "special") { if (d < (s.kind === "nova" ? 7 : 16)) cands.push(s); }
        else if (s.slot === "ultimate") { if (ai.phase >= 2 && d < 20) cands.push(s, s); }
      }
      if (cands.length) pick = cands[Math.floor(Math.random() * cands.length)];
    }
    if (pick && canCast(f, pick)) {
      I.cast = { spell: pick, charge: pick.charge && Math.random() < 0.4 ? 0.5 : 0 };
      ai.atkT = ai.interval * (0.7 + rnd(0.7));
      void rs;
    } else ai.atkT = 0.15;
  }
  return I;
}

export { ELEMENTS };
