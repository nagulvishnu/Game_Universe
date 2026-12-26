import * as THREE from "three";
import { C } from "./vfx";
import { audio } from "./audio";
import { elemSpell, getElement } from "./elements";
import { resolveFusion } from "./fusions";
import { masteryLevel } from "./progression";
import { useStore } from "./store";
import { ARENA_R, PILLARS, rnd, rs } from "./world";
import type { World } from "./world";
import type { Fighter, Intent, SpellDef } from "./types";

const V = THREE.Vector3;

function mLevel(f: Fighter, elem: string) {
  if (f.mb <= 0) return 1;
  return masteryLevel(f.mastery[elem] ?? 0);
}

export function spellCost(f: Fighter, s: SpellDef) {
  let c = s.cost;
  if (s.slot === "primary" && mLevel(f, s.elem) >= 3) c *= 0.85;
  if (s.slot === "fusion") { if (f.flags.includes("fusion_adept")) c *= 0.75; if (f.fusionPrime > 0) c *= 0.6; }
  return c;
}
export function spellCd(f: Fighter, s: SpellDef) {
  let c = s.cd * (1 - f.stats.cdr);
  if (s.slot === "special" && mLevel(f, s.elem) >= 7) c *= 0.8;
  return c;
}
export function spellDmg(f: Fighter, s: SpellDef, charge: number) {
  let d = s.dmg * (f.stats.attack / 100) * (1 + f.stats.spellPower / 100) * f.dmgMult;
  const L = mLevel(f, s.elem);
  d *= 1 + (L - 1) * 0.03 * Math.max(1, f.mb);
  if (s.slot === "secondary" && L >= 5) d *= 1.2;
  if (s.slot === "ultimate" && L >= 10) d *= 1.25;
  if (s.slot === "fusion" && f.fusionPrime > 0) d *= 1.3;
  if (s.charge) d *= 1 + charge * 0.8;
  return d;
}
export function canCast(f: Fighter, s: SpellDef) {
  if (f.action || !f.alive) return false;
  if ((f.cd[s.id] ?? 0) > 0) return false;
  if (!f.noMana && f.mana < spellCost(f, s)) return false;
  return true;
}

export function beginCast(w: World, f: Fighter, s: SpellDef, charge: number, extra?: { a?: string; b?: string; recipeId?: string; prime?: boolean }): boolean {
  if (!canCast(f, s)) return false;
  if (!f.noMana) f.mana -= spellCost(f, s);
  const prime = s.slot === "fusion" && f.fusionPrime > 0;
  f.cd[s.id] = spellCd(f, s);
  const recover = s.slot === "ultimate" ? 0.5 : s.slot === "fusion" ? 0.35 : s.kind === "bolt" ? 0.16 : 0.28;
  const windup = s.windup * (s.kind === "bolt" ? 1 : 1) * (f.st.haste ? 0.8 : 1);
  f.action = { spell: s, t: 0, windup, dur: windup + recover + (s.kind === "beam" ? s.dur ?? 0.6 : 0), charge, fired: false, fusionPrimed: prime, fusionId: extra?.recipeId, unstable: extra?.a && !extra.recipeId ? [extra.a, extra.b!] : undefined };
  f.anim.castAnim = s.anim;
  if (prime) f.fusionPrime = 0;
  f.charge = null;
  const el = getElement(s.elem);
  if (s.slot === "fusion") audio.fusion(el.vis.a, el.vis.b ?? el.vis.a);
  else if (s.slot === "ultimate") { audio.ultimate(); w.vfx.shake(0.15); }
  else audio.cast(el.vis.a, el.vis.b, s.slot === "primary" ? 0.8 : 1.1 + charge * 0.6);
  if (f.kind === "player") {
    w.counters.casts++;
    if (s.slot === "fusion") w.counters.fusions++;
    if (s.slot === "ultimate") w.counters.ults++;
    const gain = s.slot === "primary" ? 1 : s.slot === "secondary" ? 3 : s.slot === "ultimate" ? 10 : 5;
    useStore.getState().addMastery(s.elem, gain);
  }
  return true;
}

function beginFusion(w: World, f: Fighter) {
  const [a, b] = f.elements;
  const { spell, recipe } = resolveFusion(a, b);
  if ((f.cd[spell.id] ?? 0) > 0 || f.action) return;
  if (!f.noMana && f.mana < spellCost(f, spell)) { if (f.kind === "player") audio.ui("back"); w.float(w.chest(f), "NOT ENOUGH MANA", "#7aaaff"); return; }
  beginCast(w, f, spell, 0, { a, b, recipeId: recipe?.result });
}

function rotY(v: THREE.Vector3, ang: number) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const x = v.x * c + v.z * s, z = -v.x * s + v.z * c;
  v.x = x; v.z = z; return v;
}

function novaFx(w: World, pos: THREE.Vector3, radius: number, c1: string, c2: string, style: any, ult: boolean) {
  const steps = ult ? 10 : 7;
  for (let i = 1; i <= steps; i++) {
    w.after((i / steps) * (radius / 16), () => {
      const r = (i / steps) * radius;
      const n = Math.round((10 + r * 4) * w.vfx.q);
      for (let k = 0; k < n; k++) {
        const a = rnd(6.28);
        const p = new V(pos.x + Math.cos(a) * r, 0.2, pos.z + Math.sin(a) * r);
        const out = 3 + rnd(3);
        w.vfx.spark(p, Math.cos(a) * out, 2 + rnd(4), Math.sin(a) * out, 0.6, 0.5, 0.05, C(k % 2 ? c1 : c2), C(c1), { grav: 5, hard: style === "earth" || style === "crystal" || style === "ice" || style === "metal" ? 1 : 0 });
      }
    });
  }
  w.vfx.ring(new V(pos.x, 0.12, pos.z), c1, 0.5, radius, radius / 14, { op: 1 });
  w.vfx.ring(new V(pos.x, 0.2, pos.z), c2, 0.3, radius * 0.75, radius / 18, { op: 0.9, delay: 0.04 });
  w.vfx.mark(pos, "rune", c1, radius * 0.9, ult ? 2.2 : 1.2, 0.7);
}

export function executeSpell(w: World, f: Fighter, s: SpellDef, charge: number) {
  const el = getElement(s.elem);
  const v = el.vis;
  const act = f.action!;
  const cscale = s.charge ? 1 + charge * 0.5 : 1;
  const dmg = spellDmg(f, s, charge);
  const h = w.handPos(f);
  const fwd = w.fwd(f);

  // Fusion discovery & merge flash
  if (s.slot === "fusion") {
    const front = new V(h.x + fwd.x * 0.6, h.y, h.z + fwd.z * 0.6);
    w.vfx.fusionMerge(front, v.c1, v.c2);
    if (f.kind === "player") w.onFusion?.();
    if (act.fusionId && f.kind === "player") {
      const isNew = useStore.getState().discover(act.fusionId);
      if (isNew) { w.hitSlow(0.25, 0.7); w.vfx.screenFlash = { color: v.c1, a: 0.6 }; audio.discovery(); }
    }
    w.announce(f.kind === "player" ? s.name.toUpperCase() : s.name.toUpperCase(), act.fusionPrimed ? "PRIMED FUSION" : "FUSION", 1.4);
  }
  if (s.slot === "ultimate" || s.slot === "fusion") {
    w.vfx.screenFlash = { color: v.c1, a: 0.3 };
    w.vfx.shake(s.slot === "ultimate" ? 0.5 : 0.35);
    if (s.slot === "ultimate") w.hitSlow(0.3, 0.18);
  }

  switch (s.kind) {
    case "bolt": {
      const dir = w.aimDir(f, h);
      if (s.grav) {
        const tg = w.groundTarget(f);
        const dx = tg.x - h.x, dz = tg.z - h.z;
        const d = Math.hypot(dx, dz) || 1;
        const sp = s.speed ?? 15;
        const t = d / sp;
        const vy = (1.0 - h.y) / t + 0.5 * s.grav * t;
        const dirH = new V(dx / d, 0, dz / d);
        w.spawnProj(f, s, el, h, dirH, { dmg, scale: cscale, charge, vy, grav: s.grav });
      } else w.spawnProj(f, s, el, h, dir, { dmg, scale: cscale, charge });
      break;
    }
    case "volley": {
      const n = (s.count ?? 3) + (charge > 0.6 ? 1 : 0);
      const base = w.aimDir(f, h);
      const spread = ((s.spread ?? 20) * Math.PI) / 180;
      for (let i = 0; i < n; i++) {
        const ang = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread;
        const d = rotY(base.clone(), ang);
        const spawn = () => { if (f.alive || true) w.spawnProj(f, s, el, new V(h.x, h.y, h.z), d, { dmg, scale: cscale, charge, mini: true }); };
        if (s.stagger) w.after(i * s.stagger, spawn); else spawn();
      }
      break;
    }
    case "beam": w.spawnBeam(f, s, el, dmg, cscale); break;
    case "wave": {
      const dir = w.aimDir(f, h); dir.y = 0; dir.normalize();
      const p0 = new V(f.pos.x + dir.x * 1.2, 0.2, f.pos.z + dir.z * 1.2);
      w.spawnProj(f, s, el, p0, dir, { dmg, scale: cscale, charge });
      break;
    }
    case "nova": {
      const pos = new V(f.pos.x, 0.2, f.pos.z);
      const scale = cscale;
      const radius = (s.radius ?? 5) * scale;
      novaFx(w, pos, radius, v.c1, v.c2, v.a, s.slot === "ultimate" || s.slot === "fusion");
      w.impactFx(el, pos, Math.min(3.6, radius * 0.42), s.slot === "ultimate" ? 2 : 1.3);
      if (v.b && v.b !== v.a) w.vfx.flash(pos, v.c2, 2.5, 0.3);
      w.vfx.shake(s.shake ?? 0.4);
      w.explode({ pos, owner: f, spell: s, el, radius, dmg, knock: s.knock ?? 6, stun: s.stun, byDist: true, heal: s.heal, falloff: 0.4 });
      if (s.haste) w.applyStatus(f, { id: "haste", dur: s.haste }, f);
      break;
    }
    case "zone": {
      let pos: THREE.Vector3;
      if (s.at === "self") pos = new V(f.pos.x, 0, f.pos.z);
      else if (s.at === "ahead") pos = new V(f.pos.x + fwd.x * 6, 0, f.pos.z + fwd.z * 6);
      else pos = w.groundTarget(f, 0.25);
      const kind = el.tags.includes("poison") || el.tags.includes("fire") ? "spread" : "";
      const z = w.spawnZone(f, s, el, pos, { dmg, scale: cscale, kind });
      w.vfx.ring(new V(pos.x, 0.15, pos.z), v.c1, 0.5, z.radius, 0.5);
      w.vfx.flash(new V(pos.x, 0.5, pos.z), v.c1, 1.6, 0.3);
      w.vfx.burst(new V(pos.x, 0.4, pos.z), { n: 24, speed: 4, up: 4, life: 0.8, s0: 0.4, s1: 0.05, c0: C(v.c2), c1: C(v.c1), shape: "disc" });
      if (s.haste) w.applyStatus(f, { id: "haste", dur: s.haste }, f);
      if (s.at === "self" && s.slot === "ultimate") { w.impactFx(el, new V(f.pos.x, 0.3, f.pos.z), 1.6, 1.5); }
      break;
    }
    case "strike": {
      const pos = w.groundTarget(f, (s.delay ?? 0.7) * 0.5);
      w.spawnStrike(f, s, el, pos, { dmg, radius: (s.radius ?? 3) * cscale, delay: s.delay ?? 0.7, sky: s.sky });
      break;
    }
    case "rain": {
      const base = w.groundTarget(f, (s.delay ?? 0.8) * 0.4);
      const n = s.count ?? 8;
      const area = (s.area ?? 6) * cscale;
      for (let i = 0; i < n; i++) {
        const a = rnd(6.28), r = i === 0 ? 0 : Math.sqrt(Math.random()) * area;
        const pos = new V(base.x + Math.cos(a) * r, 0, base.z + Math.sin(a) * r);
        const rr = Math.hypot(pos.x, pos.z);
        if (rr > ARENA_R - 0.8) { pos.x *= (ARENA_R - 0.8) / rr; pos.z *= (ARENA_R - 0.8) / rr; }
        w.after(i * (s.stagger ?? 0.15), () => { w.spawnStrike(f, s, el, pos, { dmg, radius: s.radius ?? 2.5, delay: s.delay ?? 0.8, sky: s.sky, residue: s.residue }); });
      }
      break;
    }
    case "shield": {
      f.shield = (s.shield ?? 50) * (1 + f.stats.spellPower / 200); f.shieldT = s.dur ?? 5; f.reflectT = s.reflect ? (s.dur ?? 5) : 0;
      w.vfx.ring(new V(f.pos.x, 0.2, f.pos.z), v.c1, 0.4, 2.8, 0.5);
      w.vfx.burst(w.chest(f), { n: 26, speed: 4, life: 0.7, s0: 0.4, s1: 0.05, c0: C(v.c2), c1: C(v.c1), shape: "sphere" });
      w.impactFx(el, new V(f.pos.x, 0.5, f.pos.z), 1, 0.6);
      break;
    }
    case "spikes": {
      const dir = w.aimDir(f, h); dir.y = 0; dir.normalize();
      const n = s.count ?? 6 + (charge > 0.6 ? 2 : 0);
      const range = (s.range ?? 12) * cscale;
      for (let i = 0; i < n; i++) {
        const dist = 2 + ((range - 2) * i) / Math.max(1, n - 1);
        const pos = new V(f.pos.x + dir.x * dist, 0, f.pos.z + dir.z * dist);
        w.after(0.12 + i * (s.stagger ?? 0.07), () => {
          for (let k = 0; k < 3; k++) w.vfx.prop(new V(pos.x + rs() * 0.5, 0, pos.z + rs() * 0.5), k % 2 ? v.c1 : v.c2, 1.6 + rnd(1.4), 0.32 + rnd(0.15), rnd(0.04), 1.1, 0.3);
          w.vfx.burst(new V(pos.x, 0.3, pos.z), { n: 12, speed: 3.5, up: 4, life: 0.7, s0: 0.35, s1: 0.06, c0: C(v.c2), c1: C(v.c1), grav: 8, hard: v.a === "earth" ? 1 : 0, shape: "hemi" });
          w.vfx.ring(new V(pos.x, 0.1, pos.z), v.c1, 0.2, (s.radius ?? 1.4) * 1.5, 0.3);
          audio.impactBase(v.a, 0.6);
          w.vfx.shake(0.06);
          for (const t of w.fighters) {
            if (!t.alive || t.team === f.team) continue;
            if (Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z) < (s.radius ?? 1.4) + t.radius) {
              w.damage(f, t, dmg, { tags: el.tags, elem: el.id, style: v.a, color: el.color, status: s.status, stun: s.stun, knock: new V(0, 6.5, 0) });
            }
          }
        });
      }
      break;
    }
    case "chain": {
      const range = (s.range ?? 10) * cscale;
      const jumps = (s.jumps ?? 4) + (charge > 0.6 ? 1 : 0);
      const hit = new Set<number>();
      let from = h.clone();
      let ref = f.pos.clone();
      let first = true;
      let fired = false;
      for (let j = 0; j < jumps; j++) {
        let best: Fighter | null = null, bd = 1e9;
        for (const t of w.fighters) {
          if (!t.alive || t.team === f.team || hit.has(t.id)) continue;
          const d = Math.hypot(t.pos.x - ref.x, t.pos.z - ref.z);
          if (d < (first ? range * 1.8 : range) && d < bd) { bd = d; best = t; }
        }
        if (!best) break;
        first = false; fired = true;
        hit.add(best.id);
        const tgt = best, src = from.clone(), dm = dmg * (1 - j * 0.1);
        const at = w.chest(tgt);
        from = at.clone(); ref = tgt.pos.clone();
        w.after(j * 0.09, () => {
          w.vfx.bolt(src, at, v.c1, 0.3, 0.7, 1); w.vfx.bolt(src, at, "#ffffff", 0.2, 0.45, 0);
          w.damage(f, tgt, dm, { tags: el.tags, elem: el.id, style: v.a, color: el.color, status: s.status });
          w.impactFx(el, at, 0.7, 0.6); w.vfx.flash(at, v.c1, 1.2, 0.15); w.vfx.shake(0.08);
        });
      }
      if (!fired) { const e = new V(h.x + fwd.x * 8, h.y, h.z + fwd.z * 8); w.vfx.bolt(h, e, v.c1, 0.3, 0.7, 2); }
      break;
    }
    case "wall": {
      const pos = new V(f.pos.x + fwd.x * 3.4, 0, f.pos.z + fwd.z * 3.4);
      const z = w.spawnZone(f, s, el, pos, { dmg: 0, hp: s.wallHp ?? 4, scale: cscale });
      void z;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.28;
        w.vfx.prop(new V(pos.x + Math.cos(a) * (s.radius ?? 2.8) * 0.85, 0, pos.z + Math.sin(a) * (s.radius ?? 2.8) * 0.85), i % 2 ? v.c1 : v.c2, 2.4 + rnd(1.2), 0.45, i * 0.03, s.dur ?? 5, 0.12);
      }
      f.shield = Math.max(f.shield, s.shield ?? 20); f.shieldT = s.dur ?? 5;
      w.vfx.ring(new V(pos.x, 0.15, pos.z), v.c1, 0.4, s.radius ?? 2.8, 0.5);
      w.impactFx(el, new V(pos.x, 0.5, pos.z), 1, 0.8);
      break;
    }
    case "melee": {
      const range = s.range ?? 2.8;
      const sx = f.pos.x + fwd.x * 1.2, sz = f.pos.z + fwd.z * 1.2;
      for (let i = -5; i <= 5; i++) {
        const a = (i / 5) * 0.9;
        const d = rotY(fwd.clone(), a);
        w.vfx.spark(new V(f.pos.x + d.x * 1.3, 1.1 * f.scale + rs() * 0.3, f.pos.z + d.z * 1.3), d.x * 5, 0.5, d.z * 5, 0.3, 0.5, 0.05, C(v.c2), C(v.c1), {});
      }
      audio.enemyAttack();
      for (const t of w.fighters) {
        if (!t.alive || t.team === f.team) continue;
        const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz);
        if (d > range + t.radius) continue;
        const dot = (dx * fwd.x + dz * fwd.z) / (d || 1);
        if (dot < 0.2) continue;
        w.damage(f, t, dmg, { tags: el.tags, elem: el.id, style: v.a, color: el.color, status: s.status, knock: new V(fwd.x * (s.knock ?? 5), 0, fwd.z * (s.knock ?? 5)), stun: s.stun });
        w.impactFx(el, w.chest(t), 0.7, 0.8);
      }
      void sx; void sz;
      break;
    }
  }
}

// ----------------------------------------------------------------------------- fighter update
function statusTick(w: World, f: Fighter, dt: number) {
  const st = f.st;
  f.tickT += dt;
  const tick = f.tickT >= 0.5;
  if (tick) f.tickT -= 0.5;
  for (const k of Object.keys(st) as (keyof typeof st)[]) {
    const s = st[k]!;
    s.t -= dt;
    if (s.t <= 0) {
      if (k === "freeze") f.freezeImmune = 2.2;
      delete st[k];
      continue;
    }
    if (tick) {
      if (k === "burn") w.damage(null, f, 3.2 * s.p, { tags: ["fire"], elem: "fire", style: "fire", color: "#ff7a2a", dot: true });
      if (k === "poison") w.damage(null, f, 2.4 * s.p, { tags: ["poison"], elem: "poison", style: "poison", color: "#9cff2e", dot: true });
    }
  }
  if (st.freeze) { f.vel.set(0, 0, 0); }
  // visuals
  f.statusFx += dt;
  if (f.statusFx > 0.07) {
    f.statusFx = 0;
    const c = w.chest(f);
    const sc = f.scale;
    if (st.burn) w.vfx.spark(new V(c.x + rs() * 0.3, c.y - 0.4 + rnd(1), c.z + rs() * 0.3), rs() * 0.5, 2 + rnd(2), rs() * 0.5, 0.5, 0.45 * sc, 0.05, C("#ffd23f"), C("#ff4a12"), { grav: -2 });
    if (st.poison) w.vfx.spark(new V(c.x + rs() * 0.4, c.y + rs(), c.z + rs() * 0.4), 0, 1.2, 0, 0.9, 0.22, 0.08, C("#9cff2e"), C("#4a8a1a"), { hard: 0.6 });
    if (st.freeze) w.vfx.spark(new V(c.x + rs() * 0.5, c.y + rs(), c.z + rs() * 0.5), 0, 0.4, 0, 0.7, 0.2, 0.05, C("#ffffff"), C("#8fe3ff"), { hard: 1 });
    if (st.paralyze) { w.vfx.spark(new V(c.x + rs() * 0.5, c.y + rs(), c.z + rs() * 0.5), rs() * 3, rs() * 3, rs() * 3, 0.15, 0.25, 0.04, C("#ffffff"), C("#ffe94d"), { hard: 1 }); if (Math.random() < 0.3) w.vfx.bolt(new V(c.x, c.y + 1, c.z), new V(c.x + rs(), c.y - 0.5, c.z + rs()), "#ffe94d", 0.1, 0.3); }
    if (st.soaked) w.vfx.spark(new V(c.x + rs() * 0.4, c.y + 0.6 + rnd(0.4), c.z + rs() * 0.4), 0, -0.5, 0, 0.6, 0.12, 0.08, C("#9fd8ff"), C("#2f9bff"), { grav: 8, hard: 0.6 });
    if (st.root) w.vfx.spark(new V(f.pos.x + rs() * 0.5, 0.1, f.pos.z + rs() * 0.5), 0, 1.5, 0, 0.6, 0.25, 0.1, C("#4ccf5a"), C("#c2f26b"), { hard: 1 });
    if (st.weaken) w.vfx.spark(new V(c.x + rs() * 0.4, c.y + 0.9, c.z + rs() * 0.4), 0, 0.8, 0, 0.9, 0.35, 0.1, C("#8a3cff"), C("#2a0a4a"), { additive: false });
    if (st.slow) w.vfx.spark(new V(c.x + rs() * 0.4, c.y + rs() * 0.5, c.z + rs() * 0.4), 0, 0.2, 0, 0.7, 0.18, 0.1, C("#6bffe8"), C("#ffd36b"), { hard: 0.8 });
    if (st.haste) w.vfx.spark(new V(c.x + rs() * 0.3, c.y + rs() * 0.5 - 0.3, c.z + rs() * 0.3), -f.vel.x * 0.3, 0, -f.vel.z * 0.3, 0.4, 0.5 * sc, 0.1, C("#ffd36b"), C("#6bffe8"), { gain: 0.8 });
    if (f.shield > 0) w.vfx.spark(new V(c.x + rs() * 0.8, c.y + rs() * 0.8, c.z + rs() * 0.8), 0, 0.2, 0, 0.35, 0.18, 0.02, C("#ffffff"), C(f.accent), { hard: 1 });
  }
}

export function updateFighter(w: World, f: Fighter, I: Intent, dt0: number) {
  const ts = f.timeScale * (f.st.haste ? 1.3 : 1);
  const dt = dt0 * ts;
  const A = f.anim;
  A.t += dt0; A.hitT = Math.max(0, A.hitT - dt0); A.landT = Math.max(0, A.landT - dt0);
  f.hitFlash = Math.max(0, f.hitFlash - dt0);
  if (!f.alive) {
    f.dead_t += dt0;
    f.kv.multiplyScalar(Math.exp(-4 * dt0));
    f.pos.x += f.kv.x * dt0; f.pos.z += f.kv.z * dt0;
    return;
  }
  for (const k in f.cd) if (f.cd[k] > 0) f.cd[k] -= dt;
  f.dodgeCd -= dt; f.iframes -= dt; f.fusionPrime -= dt; f.hasteT -= dt; f.stunned -= dt0; f.freezeImmune -= dt0;
  if (f.shieldT > 0) { f.shieldT -= dt; if (f.shieldT <= 0) f.shield = 0; }
  if (f.reflectT > 0) f.reflectT -= dt;
  statusTick(w, f, dt);
  if (!f.alive) return;
  const locked = !!f.st.freeze || !!f.st.paralyze || f.stunned > 0;
  f.mana = f.noMana ? f.maxMana : Math.min(f.maxMana, f.mana + f.stats.manaRegen * dt);

  // target
  if (!f.target || !f.target.alive || (w.time * 4) % 1 < dt * 4) f.target = w.nearestEnemy(f);

  // dodge
  if (f.dodgeT <= 0 && !locked && I.dodge && f.dodgeCd <= 0) {
    const d = new V(I.mx, 0, I.mz);
    if (d.lengthSq() < 0.01) {
      if (f.target) d.set(f.pos.x - f.target.pos.x, 0, f.pos.z - f.target.pos.z); else d.copy(w.fwd(f)).negate();
    }
    d.normalize();
    f.dodgeDir.copy(d); f.dodgeT = 0.3; f.iframes = 0.36;
    f.dodgeCd = 1.15 * (f.flags.includes("agile") ? 0.65 : 1);
    f.action = null; f.charge = null;
    audio.dodge();
    w.vfx.burst(new V(f.pos.x, 0.3, f.pos.z), { n: 14, speed: 3, life: 0.5, s0: 0.5, s1: 0.1, c0: C(f.accent), c1: C(f.color), shape: "disc" });
    w.vfx.ring(new V(f.pos.x, 0.1, f.pos.z), f.accent, 0.3, 1.8, 0.3, { op: 0.7 });
  }
  if (f.dodgeT > 0) {
    f.dodgeT -= dt;
    if (Math.random() < 0.8) w.vfx.spark(new V(f.pos.x, 0.8 * f.scale + rs() * 0.4, f.pos.z), 0, 0.3, 0, 0.35, 0.8 * f.scale, 0.1, C(f.accent), C(f.color), { gain: 0.7 });
  }

  // actions
  if (!locked && f.dodgeT <= 0) {
    if (f.action) {
      if (f.kind === "player") for (const sl of [0, 1] as const) if (I.atk[sl].pressed) (f as any).buf = { slot: sl, t: 0.3 };
      const a = f.action;
      a.t += dt;
      const s = a.spell;
      const el = getElement(s.elem);
      if (!a.fired) {
        const hp = w.handPos(f);
        const pr = Math.min(1, a.t / a.windup);
        if (s.slot === "fusion") {
          const side = new V(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
          const front = new V(hp.x + Math.sin(f.yaw) * 0.6, hp.y, hp.z + Math.cos(f.yaw) * 0.6);
          w.vfx.fusionGather(front, side, el.vis.a, (el.vis.b ?? el.vis.a), el.vis.c1, el.vis.c2, pr, dt0);
        } else w.vfx.gather(hp, el.vis.a, el.vis.c1, el.vis.c2, s.slot === "ultimate" ? 2 : s.slot === "primary" ? 0.7 : 1.1 + a.charge, dt0);
        if (s.slot === "ultimate" && f.kind !== "dummy") w.vfx.shake(0.01);
        if (a.t >= a.windup) { a.fired = true; executeSpell(w, f, s, a.charge); }
      }
      if (a.t >= a.dur) f.action = null;
    } else {
      // buffered attack press from during the previous cast
      const bf = (f as any).buf;
      if (bf) {
        bf.t -= dt;
        if (bf.t <= 0) (f as any).buf = null;
        else if (!f.charge && f.kind === "player" && !I.fusion && !I.ultimate && !I.special) { f.charge = { slot: bf.slot, t: 0 }; (f as any).buf = null; }
      }
      // new input
      if (I.cast) {
        beginCast(w, f, I.cast.spell, I.cast.charge);
      } else if (f.kind === "player") {
        if (I.fusion) { beginFusion(w, f); }
        else if (I.ultimate) {
          const s = elemSpell(f.elements[f.focus], "ultimate");
          if (!beginCast(w, f, s, 0) && f.kind === "player") { if (!f.action && (f.cd[s.id] ?? 0) <= 0) w.float(w.chest(f), "NOT ENOUGH MANA", "#7aaaff"); }
        } else if (I.special) {
          const s = elemSpell(f.elements[f.focus], "special");
          if (!beginCast(w, f, s, 0) && (f.cd[s.id] ?? 0) <= 0) w.float(w.chest(f), "NOT ENOUGH MANA", "#7aaaff");
        } else {
          if (!f.charge) { for (const sl of [0, 1] as const) if (I.atk[sl].pressed) { f.charge = { slot: sl, t: 0 }; break; } }
          if (f.charge) {
            const sl = f.charge.slot;
            f.charge.t += dt * (f.flags.includes("overcharge") ? 1.45 : 1);
            const t = f.charge.t;
            f.chargeAmt = t > 0.28 ? Math.min(1, (t - 0.28) / 1.1) : 0;
            const rel = I.atk[sl].released || !I.atk[sl].held;
            if (rel) {
              f.charge = null;
              const eid = f.elements[sl];
              const prim = elemSpell(eid, "primary"), sec = elemSpell(eid, "secondary");
              f.focus = sl;
              const ca = f.chargeAmt; f.chargeAmt = 0;
              if (t < 0.28) {
                if (!beginCast(w, f, prim, 0) && (f.cd[prim.id] ?? 0) <= 0 && f.mana < spellCost(f, prim) && f.kind === "player") audio.ui("back");
              } else if (!beginCast(w, f, sec, ca)) beginCast(w, f, prim, 0);
              // fusion priming: cast both elements in quick succession
              if (f.action) {
                if (f.lastCastElem !== sl && f.hasteT > 0) { f.fusionPrime = 5; w.float(w.chest(f), "FUSION PRIMED", "#ffd0ff"); w.vfx.ring(new V(f.pos.x, 0.2, f.pos.z), "#ffd0ff", 0.3, 2, 0.4); }
                f.lastCastElem = sl; f.hasteT = 3.2;
              }
            }
          }
        }
      }
    }
  } else if (locked) { if (f.action && !f.action.fired) f.action = null; f.charge = null; }

  // charging visuals
  const charging = f.charge && f.charge.t > 0.28;
  if (charging) {
    const el = getElement(f.elements[f.charge!.slot]);
    const hp = w.handPos(f); hp.y += 0.3 * f.scale;
    if (!f.chargeVis) f.chargeVis = w.vfx.acquireProj(el.vis.a, el.vis.b, el.vis.c1, el.vis.c2);
    f.chargeVis.position.copy(hp);
    f.chargeVis.scale.setScalar(0.5 + f.chargeAmt * 1.3);
    w.vfx.gather(hp, el.vis.a, el.vis.c1, el.vis.c2, 0.8 + f.chargeAmt * 1.6, dt0);
    if (f.chargeAmt >= 1 && Math.random() < 0.2) w.vfx.ring(hp, el.vis.c1, 0.2, 1.4, 0.3);
    audio.charge(f.chargeAmt);
  } else if (f.chargeVis) { w.vfx.releaseProj(f.chargeVis); f.chargeVis = null; }
  if (!f.alive || (f.action && f.chargeVis)) { if (f.chargeVis) { w.vfx.releaseProj(f.chargeVis); f.chargeVis = null; } }

  // movement
  let sp = f.stats.speed * (f.st.slow ? 0.5 : 1) * (f.st.haste ? 1.3 : 1);
  if (f.action) sp *= f.action.spell.slot === "ultimate" ? 0.25 : f.action.fired ? 0.75 : 0.5;
  if (charging) sp *= 0.45;
  if (f.st.root || locked) sp = 0;
  if (f.dodgeT > 0) {
    const e = Math.max(0, f.dodgeT / 0.3);
    f.vel.set(f.dodgeDir.x * 19 * (0.35 + e * 0.65), 0, f.dodgeDir.z * 19 * (0.35 + e * 0.65));
  } else {
    const k = Math.min(1, 14 * dt);
    f.vel.x += (I.mx * sp - f.vel.x) * k; f.vel.z += (I.mz * sp - f.vel.z) * k;
  }
  if (!locked && I.jump && f.onGround && f.dodgeT <= 0) { f.vy = 10; f.onGround = false; A.wasAir = true; w.vfx.burst(new V(f.pos.x, 0.1, f.pos.z), { n: 8, speed: 2, life: 0.4, s0: 0.5, s1: 0.1, c0: C("#ffffff"), c1: C(f.accent), shape: "disc", additive: false, gain: 0.5 }); }
  f.kv.multiplyScalar(Math.exp(-5 * dt));
  f.pos.x += (f.vel.x + f.kv.x) * dt; f.pos.z += (f.vel.z + f.kv.z) * dt;
  f.vy -= 30 * dt; f.pos.y += f.vy * dt;
  if (f.pos.y <= 0) {
    if (!f.onGround && f.vy < -4) { A.landT = 0.2; w.vfx.burst(new V(f.pos.x, 0.1, f.pos.z), { n: 8, speed: 2.5, life: 0.4, s0: 0.5, s1: 0.1, c0: C("#ffffff"), c1: C(f.accent), shape: "disc", additive: false, gain: 0.5 }); }
    f.pos.y = 0; f.vy = 0; f.onGround = true;
  } else f.onGround = false;
  // bounds + pillars
  const r = Math.hypot(f.pos.x, f.pos.z), mr = ARENA_R - 0.7;
  if (r > mr) { f.pos.x *= mr / r; f.pos.z *= mr / r; f.kv.multiplyScalar(0.5); }
  for (const p of PILLARS) {
    const dx = f.pos.x - p.x, dz = f.pos.z - p.z, d = Math.hypot(dx, dz), m = p.r + f.radius;
    if (d < m && d > 0.001) { f.pos.x = p.x + (dx / d) * m; f.pos.z = p.z + (dz / d) * m; }
  }
  // facing
  let want = f.yaw;
  const t = f.target;
  if (f.dodgeT > 0) want = Math.atan2(f.dodgeDir.x, f.dodgeDir.z) + Math.PI * 0 + (t ? 0 : 0);
  if (t && t.alive && f.dodgeT <= 0) want = Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z);
  else if (f.dodgeT <= 0 && Math.hypot(I.mx, I.mz) > 0.1) want = Math.atan2(I.mx, I.mz);
  if (f.kind === "dummy") want = f.yaw;
  if (f.dodgeT > 0 && t) want = Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z);
  let dy = want - f.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
  if (!locked) f.yaw += dy * Math.min(1, 18 * dt);

  // anim state
  const spd = Math.hypot(f.vel.x, f.vel.z);
  let state: any = "idle";
  if (f.st.freeze) state = "frozen";
  else if (A.hitT > 0) state = "hit";
  else if (f.dodgeT > 0) state = "dodge";
  else if (charging) state = "charge";
  else if (f.action) state = f.action.fired ? "attack" : "cast";
  else if (!f.onGround) state = "jump";
  else if (A.landT > 0) state = "land";
  else if (spd > 0.6) state = spd > f.stats.speed * 0.7 ? "run" : "walk";
  A.state = state;
  A.gait += spd * dt0 * 1.25;
}
