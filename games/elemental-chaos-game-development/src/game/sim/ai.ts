import { BossPattern } from "../data/enemies";
import { Spell, mkSpell } from "../types";
import type { Actor, World } from "./world";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const meleeCache = new Map<string, Spell>();

function meleeSpell(w: World, a: Actor): Spell {
  const key = `${a.element}.${a.def?.id}`;
  let s = meleeCache.get(key);
  if (!s) {
    const kit = w.engine.get(a.element)?.kit.primary;
    const st = kit?.status[0];
    s = mkSpell({ id: `melee.${key}`, name: "Strike", kind: "cone", color: a.color, color2: a.color2, tags: [a.element], damage: 1, status: st ? [{ ...st, dur: Math.min(st.dur, 2.5), chance: 0.3 }] : [], knockback: 3 });
    meleeCache.set(key, s);
  }
  return s;
}

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function moveTo(w: World, a: Actor, tx: number, tz: number, sm = 1, faceTarget = false) {
  let dx = tx - a.x, dz = tz - a.z;
  const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  for (const ob of w.obstacles) {
    if (ob.solid === false) continue;
    const ox = ob.x - a.x, oz = ob.z - a.z; const od = Math.hypot(ox, oz); const rr = ob.r + a.radius + 1.6;
    if (od < rr + 2.5 && (ox * dx + oz * dz) / (od || 1) > 0.15) {
      const s = -dz * ox + dx * oz; const k = (1 - Math.min(1, (od - rr) / 2.5)) * 1.6 + 0.4;
      dx += -dz * (s > 0 ? -1 : 1) * k; dz += dx * 0; // perpendicular push
      const px = dx, pz = dz; const l = Math.hypot(px, pz) || 1; dx = px / l; dz = pz / l;
    }
  }
  const sp = a.speed * sm;
  a.wx = dx * sp; a.wz = dz * sp;
  if (!faceTarget && (dx || dz)) a.yaw = lerpAngle(a.yaw, Math.atan2(dx, dz), 0.2);
}
function stop(a: Actor) { a.wx = 0; a.wz = 0; }
function face(a: Actor, tx: number, tz: number, k = 0.25) { a.yaw = lerpAngle(a.yaw, Math.atan2(tx - a.x, tz - a.z), k); }

function acquire(w: World, a: Actor, dt: number): Actor | null {
  a.ai.t -= dt;
  let t = w.actorById(a.ai.target);
  if (!t || !t.alive || t.team === a.team || (t.status.stealth && Math.hypot(t.x - a.x, t.z - a.z) > 8)) t = undefined;
  if (!t || a.ai.t <= 0) {
    a.ai.t = 0.5;
    const n = w.nearestEnemy(a, a.kind === "bot" ? 80 : 120);
    if (n) { a.ai.target = n.id; t = n; }
  }
  return t ?? null;
}

function aimAt(a: Actor, t: Actor) {
  const dx = t.x - a.x, dz = t.z - a.z; const l = Math.hypot(dx, dz) || 1;
  a.aimX = dx / l; a.aimZ = dz / l; a.aimY = 0;
}

function threatened(w: World, a: Actor): { x: number; z: number } | null {
  for (const p of w.projectiles) {
    if (!p.alive || p.team === a.team) continue;
    const dx = a.x - p.x, dz = a.z - p.z; const d = Math.hypot(dx, dz);
    if (d > 9 || d < 0.5) continue;
    const sp = Math.hypot(p.vx, p.vz) || 1;
    if ((dx * p.vx + dz * p.vz) / (d * sp) > 0.9) return { x: p.vx / sp, z: p.vz / sp };
  }
  return null;
}

function tryDodge(w: World, a: Actor, chance: number) {
  if (a.dodgeCd > 0 || a.dashT > 0 || !w.canMove(a)) return;
  const th = threatened(w, a);
  if (!th || Math.random() > chance) return;
  const s = Math.random() < 0.5 ? 1 : -1;
  a.dashX = -th.z * s; a.dashZ = th.x * s; a.dashT = 0.26; a.dashSpeed = 17; a.dashSpell = undefined; a.dodgeCd = 1.6; a.invuln = 0.22;
  w.fx.burst(a.x, a.y + 1, a.z, a.color, 6, 3, 0.3, 0.14);
}

export function updateAI(w: World, a: Actor, dt: number) {
  a.ai.atk -= dt; a.ai.ability -= a.kind === "bot" ? 0 : dt; a.ai.dodge -= dt; a.ai.t2 -= dt;
  if (a.kind === "summon") return turret(w, a, dt);
  if (a.status.stun || a.status.freeze || a.status.shock) { stop(a); return; }
  const t = acquire(w, a, dt);
  if (a.kind === "boss") return boss(w, a, dt, t);
  if (!t) { stop(a); return; }
  if (a.status.blind && Math.random() < dt * 2) { a.ai.wx = rnd(-1, 1); a.ai.wz = rnd(-1, 1); }
  const dx = t.x - a.x, dz = t.z - a.z; const dist = Math.hypot(dx, dz);
  if (a.kind === "bot") return bot(w, a, dt, t, dist);
  const def = a.def!;
  if (a.hitT > 0 && def.archetype !== "brute") { stop(a); return; }
  switch (def.archetype) {
    case "melee": return melee(w, a, dt, t, dist);
    case "ranged": return ranged(w, a, dt, t, dist, 14, false);
    case "mage": return ranged(w, a, dt, t, dist, 15, true);
    case "flyer": return flyer(w, a, dt, t, dist);
    case "brute": return brute(w, a, dt, t, dist);
    case "knight": return knight(w, a, dt, t, dist);
    case "assassin": return assassin(w, a, dt, t, dist);
    case "summoner": return summoner(w, a, dt, t, dist);
  }
}

function meleeStrike(w: World, a: Actor, t: Actor, reach: number, mult = 1) {
  const dx = t.x - a.x, dz = t.z - a.z; const d = Math.hypot(dx, dz) || 1;
  w.fx.arc(a.x, a.y + a.height * 0.6, a.z, a.x + (dx / d) * reach, a.y + a.height * 0.5, a.z + (dz / d) * reach, a.color);
  if (d < reach + t.radius) w.strike(a, t, meleeSpell(w, a), mult, { dx: dx / d, dz: dz / d });
}

function melee(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  const reach = a.def!.range;
  if (a.ai.state === "windup") {
    stop(a); face(a, t.x, t.z); a.ai.t2 -= 0; a.telegraphT -= dt;
    if (a.telegraphT <= 0) { meleeStrike(w, a, t, reach + 0.6); a.ai.state = "chase"; a.ai.atk = a.def!.attackCd * rnd(0.9, 1.3); a.castT = 0.3; }
    return;
  }
  const swirl = a.ai.strafe * Math.min(1, 6 / (dist + 1)) * 0.5;
  if (dist > reach + t.radius) { moveTo(w, a, t.x - (t.z - a.z) * swirl * 0.1, t.z + (t.x - a.x) * swirl * 0.1, 1); }
  else { stop(a); face(a, t.x, t.z); if (a.ai.atk <= 0) { a.ai.state = "windup"; a.telegraphT = 0.35; } }
}

function ranged(w: World, a: Actor, dt: number, t: Actor, dist: number, ideal: number, mage: boolean) {
  const def = a.def!;
  tryDodge(w, a, 0.5);
  if (dist < ideal - 4) { moveTo(w, a, a.x - (t.x - a.x), a.z - (t.z - a.z), 0.9, true); }
  else if (dist > ideal + 4) moveTo(w, a, t.x, t.z, 1, true);
  else {
    if (a.ai.t2 <= 0) { a.ai.strafe *= -1; a.ai.t2 = rnd(1.5, 3.5); }
    const px = -(t.z - a.z) / (dist || 1), pz = (t.x - a.x) / (dist || 1);
    moveTo(w, a, a.x + px * a.ai.strafe * 5, a.z + pz * a.ai.strafe * 5, 0.75, true);
  }
  face(a, t.x, t.z, 0.2);
  if (a.ai.atk <= 0 && dist < def.range + 4 && !a.status.blind || (a.ai.atk <= 0 && a.status.blind && Math.random() < 0.3)) {
    aimAt(a, t);
    let sp = a.spells[0]?.spell;
    if (mage && a.spells[1] && dist > 7 && Math.random() < 0.55) sp = a.spells[1].spell;
    if (sp) { w.castSpell(a, sp, 1); a.ai.atk = def.attackCd * rnd(0.85, 1.25); }
  }
}

function flyer(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  moveTo(w, a, t.x, t.z, 1, false);
  if (dist < 2.8) {
    const boom = mkSpell({ id: "wisp.boom", name: "Burst", kind: "nova", color: a.color, tags: [a.element], damage: 1, radius: 4.5, knockback: 8, status: w.engine.get(a.element)?.kit.primary.status.slice(0, 1) ?? [] });
    w.areaHit(boom, a, a.x, 1, a.z, 4.5, 1, { noHeal: true });
    w.fx.burst(a.x, a.y, a.z, a.color, 30, 9, 0.6, 0.3); w.fx.ring(a.x, 0.1, a.z, a.color, 0.4, 4.5, 0.4);
    a.lastAttacker = 0;
    w.kill(a, a, null);
  }
}

function brute(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  if (a.ai.state === "windup") {
    stop(a); face(a, t.x, t.z, 0.1); a.telegraphT -= dt;
    if (a.telegraphT <= 0) { a.ai.state = "chase"; a.ai.atk = a.def!.attackCd * rnd(1, 1.3); a.castT = 0.5; w.shake = Math.max(w.shake, 0.4); }
    return;
  }
  if (dist > 5) moveTo(w, a, t.x, t.z, 1);
  else {
    stop(a); face(a, t.x, t.z);
    if (a.ai.atk <= 0) {
      a.ai.state = "windup"; a.telegraphT = 1.0;
      const slam = mkSpell({ id: "brute.slam", name: "Slam", kind: "nova", color: a.color, color2: a.color2, tags: [a.element, "earth"], damage: 1.1, knockback: 14, status: [{ id: "stun", dur: 0.7 }] });
      w.telegraph(a, slam, a.x + Math.sin(a.yaw) * 1.5, a.z + Math.cos(a.yaw) * 1.5, 6, 1.0, 1);
    }
  }
}

function knight(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  if (a.ai.state === "windup") {
    stop(a); face(a, t.x, t.z); a.blocking = false; a.telegraphT -= dt;
    if (a.telegraphT <= 0) { meleeStrike(w, a, t, a.def!.range + 0.8, 1.2); a.ai.state = "chase"; a.ai.atk = a.def!.attackCd * rnd(0.9, 1.4); a.castT = 0.3; }
    return;
  }
  a.blocking = dist < 14;
  if (a.ai.ability <= 0 && dist > 8 && dist < 20) {
    a.ai.ability = 8; a.dashT = 0.55; a.dashX = (t.x - a.x) / dist; a.dashZ = (t.z - a.z) / dist; a.dashSpeed = 17;
    a.dashSpell = mkSpell({ id: "knight.charge", name: "Charge", kind: "dash", color: a.color, tags: [a.element], damage: 1.2, radius: 1.6, knockback: 8 });
    a.dashHit = []; w.fx.ring(a.x, 0.1, a.z, a.color, 0.4, 2.5, 0.3);
    return;
  }
  if (dist > a.def!.range + t.radius) moveTo(w, a, t.x, t.z, a.blocking ? 0.7 : 1);
  else { stop(a); face(a, t.x, t.z); if (a.ai.atk <= 0) { a.ai.state = "windup"; a.telegraphT = 0.5; } }
}

function assassin(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  tryDodge(w, a, 0.7);
  if (a.ai.state === "windup") {
    stop(a); face(a, t.x, t.z); a.telegraphT -= dt;
    if (a.telegraphT <= 0) { meleeStrike(w, a, t, a.def!.range + 0.8); a.ai.state = "chase"; a.ai.atk = a.def!.attackCd; a.castT = 0.25; }
    return;
  }
  if (a.ai.ability <= 0 && dist > 5) {
    a.ai.ability = rnd(5, 7);
    w.fx.burst(a.x, a.y + 1, a.z, a.color, 20, 6, 0.5, 0.2);
    const bx = t.x - Math.sin(t.yaw) * 2.2, bz = t.z - Math.cos(t.yaw) * 2.2;
    const r = Math.hypot(bx, bz); const lim = w.arena.radius - 1;
    a.x = r > lim ? (bx / r) * lim : bx; a.z = r > lim ? (bz / r) * lim : bz;
    w.fx.burst(a.x, a.y + 1, a.z, a.color, 20, 6, 0.5, 0.2);
    a.ai.atk = 0.3; return;
  }
  if (dist > a.def!.range + t.radius) moveTo(w, a, t.x, t.z, 1);
  else { stop(a); face(a, t.x, t.z); if (a.ai.atk <= 0) { a.ai.state = "windup"; a.telegraphT = 0.22; } }
}

function summoner(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  if (dist < 11) moveTo(w, a, a.x - (t.x - a.x), a.z - (t.z - a.z), 0.9, true);
  else if (dist > 19) moveTo(w, a, t.x, t.z, 0.9, true); else stop(a);
  face(a, t.x, t.z, 0.2);
  if (a.ai.ability <= 0) {
    a.ai.ability = 11;
    const minions = w.actors.filter((x) => x.alive && x.def?.id === "imp").length;
    if (minions < 9) for (let i = 0; i < 2; i++) w.spawnEnemy("imp", a.element, a.x + rnd(-2, 2), a.z + rnd(-2, 2));
    w.fx.ring(a.x, 0.1, a.z, a.color, 0.5, 4, 0.5);
    return;
  }
  if (a.ai.atk <= 0) {
    a.ai.atk = a.def!.attackCd;
    const hurt = w.actors.filter((x) => x.alive && x.team === a.team && x !== a && x.hp < x.maxHp * 0.65 && Math.hypot(x.x - a.x, x.z - a.z) < 20).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0];
    if (hurt) { w.heal(hurt, hurt.maxHp * 0.25); w.fx.arc(a.x, a.y + 1.5, a.z, hurt.x, hurt.y + 1, hurt.z, "#6bff9b"); }
    else if (a.spells[0]) {
      aimAt(a, t);
      const curse = mkSpell({ ...a.spells[0].spell, id: "shaman.curse", color: "#8a3dd6", color2: "#1b0b33", tags: ["shadow"], status: [{ id: "curse", dur: 4 }], speed: 22 });
      w.castSpell(a, curse, 1);
    }
  }
}

function turret(w: World, a: Actor, dt: number) {
  const t = w.nearestEnemy(a, 30, true);
  stop(a);
  if (!t || !a.spells[0]) return;
  face(a, t.x, t.z, 0.3);
  if (a.ai.atk <= 0) {
    a.ai.target = t.id; aimAt(a, t);
    const sp = a.spells[0].spell;
    w.castSpell(a, sp, 1);
    a.ai.atk = sp.cd;
  }
}

function bot(w: World, a: Actor, dt: number, t: Actor, dist: number) {
  const skill = a.ai.ability <= 1 ? a.ai.ability : 0.6;
  tryDodge(w, a, 0.25 + skill * 0.5);
  face(a, t.x, t.z, 0.25);
  const ideal = 11;
  if (a.ai.t2 <= 0) { a.ai.strafe *= Math.random() < 0.5 ? -1 : 1; a.ai.t2 = rnd(0.8, 2.2); }
  const px = -(t.z - a.z) / (dist || 1), pz = (t.x - a.x) / (dist || 1);
  if (dist > ideal + 4) moveTo(w, a, t.x, t.z, 1, true);
  else if (dist < ideal - 4) moveTo(w, a, a.x - (t.x - a.x), a.z - (t.z - a.z), 0.9, true);
  else moveTo(w, a, a.x + px * a.ai.strafe * 6, a.z + pz * a.ai.strafe * 6, 0.85, true);
  if (a.onGround && Math.random() < dt * 0.25) { a.vy = 10; a.onGround = false; }
  if (a.ai.atk > 0 || a.status.blind && Math.random() < 0.5) return;
  aimAt(a, t);
  const find = (re: RegExp) => a.spells.filter((s) => re.test(s.key) && (a.cds[s.key] ?? 0) <= 0 && a.mana >= s.spell.cost);
  const hpR = a.hp / a.maxHp;
  let pick: { key: string; spell: Spell } | undefined;
  if (hpR < 0.5) { const u = find(/utility$/).filter((s) => s.spell.kind === "shield" || s.spell.kind === "dash"); if (u.length && !a.absorb) pick = u[0]; }
  if (!pick && dist < 8) pick = find(/aoe$/)[0];
  if (!pick && dist > 5) pick = find(/alt$/)[0];
  if (!pick || (pick && Math.random() > 0.5 + skill * 0.4)) pick = find(/primary$/)[Math.floor(Math.random() * 2)] ?? find(/primary$/)[0] ?? pick;
  if (pick) {
    const s = pick.spell;
    a.active = Math.max(0, a.slots.findIndex((x) => s.id.startsWith(x + ".")));
    if (w.tryCast(a, s, { silent: true })) a.ai.atk = (s.id.endsWith("primary") ? 0.45 : 1.0) * (1.7 - skill);
  }
}

// ───────────── Boss ─────────────
function bspell(w: World, a: Actor, p: BossPattern, extra: Partial<Spell> = {}): Spell {
  const kit = w.engine.get(a.element)!.kit;
  const st = kit.primary.status.map((s) => ({ ...s, chance: undefined, dur: Math.min(s.dur, 2.5) }));
  return mkSpell({ id: `boss.${p.kind}`, name: p.kind, kind: "nova", color: a.color, color2: a.color2, tags: [a.element], damage: p.damage, status: st, knockback: 4, ...extra });
}

function boss(w: World, a: Actor, dt: number, t: Actor | null) {
  const b = a.boss!;
  const ratio = a.hp / a.maxHp;
  let ph = 0;
  for (let i = 0; i < b.phases.length; i++) if (ratio <= b.phases[i].at) ph = i;
  if (ph !== a.ai.phase) {
    a.ai.phase = ph; a.invuln = 1.2; a.ai.t = 1.6; a.ai.pat = 0;
    w.fx.ring(a.x, 0.1, a.z, a.color, 1, 16, 0.9); w.fx.burst(a.x, 2, a.z, a.color, 60, 14, 1, 0.5, 2, 3);
    w.shake = 1; w.push({ type: "bossPhase", text: `${b.name}: ${b.phases[ph].label}`, color: a.color });
    w.deflectProjectiles(a.x, a.z, 30, a.team);
  }
  if (!t) { stop(a); return; }
  const dist = Math.hypot(t.x - a.x, t.z - a.z);
  if (a.dashT <= 0) {
    if (a.ai.state === "bosswind") { stop(a); }
    else if (dist > 13) moveTo(w, a, t.x, t.z, 0.8); else if (dist < 6) moveTo(w, a, a.x - (t.x - a.x), a.z - (t.z - a.z), 0.6, true); else stop(a);
    if (a.ai.state !== "bosswind") face(a, t.x, t.z, 0.1);
  }
  if (a.ai.state === "bosswind") {
    a.telegraphT -= dt;
    if (a.telegraphT <= 0) {
      a.ai.state = "boss";
      if (a.ai.strafe === 2) {
        const dx = a.ai.wx - a.x, dz = a.ai.wz - a.z; const d = Math.hypot(dx, dz) || 1;
        a.dashX = dx / d; a.dashZ = dz / d; a.dashSpeed = 20; a.dashT = Math.min(1.2, d / 20); a.dashHit = [];
        a.dashSpell = mkSpell({ id: "boss.charge", name: "Charge", kind: "dash", color: a.color, tags: [a.element], damage: 2, radius: a.radius + 1, knockback: 12 });
      }
      a.ai.strafe = 1;
    }
  }
  if (a.ai.t2 <= 0 && a.ai.state === "boss") {
    const pats = b.phases[ph].patterns;
    const p = pats[a.ai.pat % pats.length]; a.ai.pat++;
    runPattern(w, a, t, p);
    a.ai.t2 = p.rest + (p.delay ?? 0.5) * 0.6;
  }
}

function runPattern(w: World, a: Actor, t: Actor, p: BossPattern) {
  const delay = p.delay ?? 1;
  a.castT = 0.6;
  aimAt(a, t);
  switch (p.kind) {
    case "volley": {
      const base = w.engine.get(a.element)!.kit.primary;
      const sp = mkSpell({ ...base, id: "boss.volley", kind: "bolt", count: p.n ?? 5, spread: 60, speed: 22, size: 0.55, damage: p.damage, range: 60, pierce: 0, chain: 0, homing: 0, bounce: 0, radius: 0, cd: 1 });
      w.castSpell(a, sp, 1); break;
    }
    case "eruption": {
      const sp = bspell(w, a, p);
      for (let i = 0; i < (p.n ?? 4); i++) {
        const ox = i === 0 ? 0 : rnd(-9, 9), oz = i === 0 ? 0 : rnd(-9, 9);
        w.telegraph(a, sp, t.x + t.vx * 0.3 + ox, t.z + t.vz * 0.3 + oz, p.radius ?? 4, delay + i * 0.15, 1);
      }
      break;
    }
    case "ring": case "nova": {
      const sp = bspell(w, a, p, { knockback: p.kind === "nova" ? 14 : 6 });
      w.telegraph(a, sp, a.x, a.z, (p.radius ?? 10) * 0.75, delay + 0.3, 1);
      a.ai.state = "bosswind"; a.telegraphT = delay + 0.3; a.ai.strafe = 1;
      break;
    }
    case "rain": {
      const sp = bspell(w, a, p);
      for (let i = 0; i < (p.n ?? 8); i++) { const ang = Math.random() * Math.PI * 2; const d = Math.sqrt(Math.random()) * 16; w.telegraph(a, sp, t.x + Math.cos(ang) * d, t.z + Math.sin(ang) * d, p.radius ?? 3.5, delay + i * 0.12, 1); }
      break;
    }
    case "wells": {
      const sp = bspell(w, a, p, { pull: 16, knockback: 0 });
      for (let i = 0; i < (p.n ?? 3); i++) { const ang = Math.random() * Math.PI * 2; const d = rnd(0, 8); w.telegraph(a, sp, t.x + Math.cos(ang) * d, t.z + Math.sin(ang) * d, p.radius ?? 5, delay + i * 0.2, 1); }
      break;
    }
    case "sweep": {
      const sp = bspell(w, a, p);
      const dx = (t.x - a.x), dz = (t.z - a.z); const l = Math.hypot(dx, dz) || 1;
      for (let i = 1; i <= (p.n ?? 7); i++) w.telegraph(a, sp, a.x + (dx / l) * i * (p.radius ?? 3) * 1.7, a.z + (dz / l) * i * (p.radius ?? 3) * 1.7, p.radius ?? 3, delay + i * 0.09, 1);
      break;
    }
    case "summon": {
      const alive = w.actors.filter((x) => x.alive && x.team === a.team && x.kind === "enemy").length;
      if (alive < 8) for (let i = 0; i < (p.n ?? 3); i++) { const ang = (i / (p.n ?? 3)) * Math.PI * 2; w.spawnEnemy(Math.random() < 0.3 ? "wisp" : "imp", a.element, a.x + Math.cos(ang) * 4, a.z + Math.sin(ang) * 4); }
      break;
    }
    case "teleport": {
      w.fx.burst(a.x, a.y + 2, a.z, a.color, 40, 10, 0.7, 0.4);
      const ang = Math.random() * Math.PI * 2; const d = rnd(10, 18);
      const nx = t.x + Math.cos(ang) * d, nz = t.z + Math.sin(ang) * d; const r = Math.hypot(nx, nz); const lim = w.arena.radius - 3;
      a.x = r > lim ? (nx / r) * lim : nx; a.z = r > lim ? (nz / r) * lim : nz;
      w.fx.burst(a.x, a.y + 2, a.z, a.color, 40, 10, 0.7, 0.4); w.fx.ring(a.x, 0.1, a.z, a.color, 1, 7, 0.5);
      break;
    }
    case "charge": {
      const sp = bspell(w, a, p, { knockback: 10 });
      w.telegraph(a, sp, t.x, t.z, 3, delay, 1);
      a.ai.state = "bosswind"; a.telegraphT = delay; a.ai.strafe = 2; a.ai.wx = t.x; a.ai.wz = t.z; a.ai.pat += 0;
      break;
    }
  }
}
