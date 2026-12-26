import * as THREE from "three";
import { VFX, C } from "./vfx";
import { audio } from "./audio";
import { getElement } from "./elements";
import { input } from "./input";
import { updateFighter } from "./casting";
import { aiIntent } from "./ai";
import type { BaseId, ElementDef, Fighter, Intent, SpellDef, StatusId, StatusSpec, Stats } from "./types";
import { useStore } from "./store";

const V = THREE.Vector3;
export const ARENA_R = 15.5;
export const PILLARS = [
  { x: 6.2, z: 6.2, r: 0.95 }, { x: -6.2, z: 6.2, r: 0.95 }, { x: 6.2, z: -6.2, r: 0.95 }, { x: -6.2, z: -6.2, r: 0.95 },
];
export const rnd = (a = 1) => Math.random() * a;
export const rs = () => Math.random() * 2 - 1;

export interface Proj {
  id: number; owner: Fighter; team: number; pos: THREE.Vector3; vel: THREE.Vector3; spell: SpellDef; el: ElementDef;
  dmg: number; charge: number; scale: number; radius: number; age: number; life: number; vis: THREE.Group | null;
  hit: Set<number>; homing: number; grav: number; waveW: number; trailT: number; dead: boolean; pull: number; reflected: boolean; speed: number;
  aoe: number; pierce: boolean; clash: number; tags: BaseId[]; target: Fighter | null; mini: boolean; echoT: number;
}
export interface Zone {
  id: number; owner: Fighter; team: number; pos: THREE.Vector3; radius: number; baseR: number; t: number; dur: number; spell: SpellDef; el: ElementDef;
  dmg: number; tickT: number; pull: number; slow: number; blocks: boolean; hp: number; follow: boolean; drift: number;
  disc: any; endDmg: number; endRadius: number; scale: number; grown: Set<number>; fxT: number; kind: string; endFired: boolean; vortex: boolean;
}
export interface Strike {
  pos: THREE.Vector3; t: number; delay: number; spell: SpellDef; el: ElementDef; owner: Fighter; dmg: number; radius: number; sky: string;
  disc: any; vis: THREE.Group | null; start: THREE.Vector3; fired: boolean; scale: number; boltPre: boolean; residue?: string;
}
export interface BeamE {
  owner: Fighter; spell: SpellDef; el: ElementDef; t: number; dur: number; tickT: number; handle: any; dmg: number; dir: THREE.Vector3; width: number; range: number; scale: number; ticks: number;
}
export interface ModeCtl {
  update(w: World, dt: number): void;
  onKill?(w: World, f: Fighter, killer: Fighter | null): void;
  onPlayerDown?(w: World, f: Fighter): void;
  dispose?(): void;
}

export interface MakeFighterOpts {
  kind: "player" | "enemy" | "dummy"; team: number; slot?: number; name: string; role?: string; color: string; accent: string; hat: string; scale?: number;
  stats: Stats; elements: [string, string]; pos: THREE.Vector3; flags?: string[]; mastery?: Record<string, number>; mb?: number;
  statusResist?: number; immune?: string[]; weak?: string[]; xp?: number; boss?: boolean; noMana?: boolean; spells?: SpellDef[];
}

const EMPTY_ATK = () => ({ pressed: false, held: false, released: false });
export const idleIntent = (): Intent => ({ mx: 0, mz: 0, jump: false, dodge: false, atk: [EMPTY_ATK(), EMPTY_ATK()], special: false, fusion: false, ultimate: false });

export class World {
  fighters: Fighter[] = [];
  projs: Proj[] = [];
  zones: Zone[] = [];
  strikes: Strike[] = [];
  beams: BeamE[] = [];
  timers: { t: number; fn: () => void }[] = [];
  vfx: VFX;
  time = 0;
  slowmo = 1; slowmoT = 0;
  paused = false;
  inputOn = true;
  nextId = 1;
  version = 0;
  mode: ModeCtl | null = null;
  camFwd = new V(0, 0, -1);
  counters = { damage: 0, casts: 0, fusions: 0, ults: 0, crits: 0, perfect: 0, kills: 0 };
  arena = "ember";
  pvp = false;
  onFloat: ((text: string, color?: string) => void) | null = null;
  banner: { text: string; sub?: string; t: number } | null = null;
  onFusion: (() => void) | null = null;

  constructor(public quality: "low" | "medium" | "high") {
    this.vfx = new VFX(quality);
  }

  after(t: number, fn: () => void) { this.timers.push({ t, fn }); }
  announce(text: string, sub?: string, t = 2) { this.banner = { text, sub, t }; }
  hitSlow(scale: number, dur: number) { this.slowmo = scale; this.slowmoT = dur; }

  // ---------------------------------------------------------------- fighters
  makeFighter(o: MakeFighterOpts): Fighter {
    const sc = o.scale ?? 1;
    const f: Fighter = {
      id: this.nextId++, kind: o.kind, team: o.team, slot: o.slot ?? -1, name: o.name, role: o.role ?? "player",
      color: o.color, accent: o.accent, hat: o.hat, scale: sc, pos: o.pos.clone(), vel: new V(), kv: new V(), yaw: 0, vy: 0, onGround: true,
      hp: o.stats.hp, maxHp: o.stats.hp, mana: o.stats.mana, maxMana: o.stats.mana, shield: 0, shieldT: 0, reflectT: 0,
      stats: { ...o.stats }, elements: o.elements, focus: 0, cd: {}, st: {}, alive: true, action: null, charge: null, chargeAmt: 0,
      dodgeT: 0, dodgeCd: 0, dodgeDir: new V(), iframes: 0, fusionPrime: 0,
      anim: { state: "idle", t: Math.random() * 5, hitT: 0, landT: 0, castAnim: "throw", wasAir: false, gait: 0, victory: false },
      target: null, timeScale: 1, immuneTags: o.immune ?? [], weakTags: o.weak ?? [], freezeImmune: 0, tickT: 0, isBoss: o.boss,
      statusResist: o.statusResist ?? 0, hitFlash: 0, lastHitBy: -1, dmgMult: 1, mastery: o.mastery ?? {}, chargeVis: null, statusFx: 0,
      noMana: o.noMana, spellList: o.spells ?? [], xpValue: o.xp ?? 0, stunned: 0, dead_t: 0, mb: o.mb ?? 0, flags: o.flags ?? [],
      radius: 0.55 * sc, hasteT: 0, lastCastElem: 0,
    };
    f.yaw = o.pos.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.fighters.push(f);
    this.version++;
    return f;
  }
  removeFighter(f: Fighter) {
    this.fighters = this.fighters.filter((x) => x !== f);
    if (f.chargeVis) { this.vfx.releaseProj(f.chargeVis); f.chargeVis = null; }
    this.version++;
  }
  enemiesOf(f: Fighter) { return this.fighters.filter((x) => x.alive && x.team !== f.team); }
  nearestEnemy(f: Fighter): Fighter | null {
    let best: Fighter | null = null, bd = 1e9;
    for (const x of this.fighters) {
      if (!x.alive || x.team === f.team) continue;
      const d = (x.pos.x - f.pos.x) ** 2 + (x.pos.z - f.pos.z) ** 2;
      if (d < bd) { bd = d; best = x; }
    }
    return best;
  }
  fwd(f: Fighter, out = new V()) { return out.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)); }
  handPos(f: Fighter, out = new V()) {
    const s = f.scale;
    return out.set(f.pos.x + Math.sin(f.yaw) * 0.8 * s, f.pos.y + 1.4 * s, f.pos.z + Math.cos(f.yaw) * 0.8 * s);
  }
  chest(f: Fighter, out = new V()) { return out.set(f.pos.x, f.pos.y + 1.1 * f.scale, f.pos.z); }
  aimDir(f: Fighter, from: THREE.Vector3, out = new V()) {
    if (f.target && f.target.alive) { this.chest(f.target, out).sub(from); } else this.fwd(f, out);
    return out.normalize();
  }
  groundTarget(f: Fighter, lead = 0, out = new V()) {
    const t = f.target && f.target.alive ? f.target : this.nearestEnemy(f);
    if (t) {
      out.set(t.pos.x + (t.vel.x + t.kv.x) * lead, 0, t.pos.z + (t.vel.z + t.kv.z) * lead);
    } else { this.fwd(f, out).multiplyScalar(8).add(f.pos); out.y = 0; }
    const r = Math.hypot(out.x, out.z);
    if (r > ARENA_R - 1) { out.x *= (ARENA_R - 1) / r; out.z *= (ARENA_R - 1) / r; }
    return out;
  }

  // ---------------------------------------------------------------- status
  applyStatus(tgt: Fighter, spec: StatusSpec, src: Fighter | null, tags: BaseId[] = []) {
    if (!tgt.alive) return;
    if (spec.chance !== undefined && Math.random() > spec.chance) return;
    let id = spec.id;
    let dur = spec.dur * (1 - tgt.statusResist);
    const power = spec.power ?? 1;
    const st = tgt.st;
    if (tgt.immuneTags.some((t) => tags.includes(t as BaseId)) && id !== "soaked") dur *= 0.4;
    if (id === "freeze") {
      if (tgt.freezeImmune > 0 || st.freeze) { id = "slow"; }
      else if (tgt.isBoss) dur *= 0.5;
    }
    if (id === "burn" && st.soaked) { delete st.soaked; return; }
    const cur = st[id];
    const p = id === "poison" ? Math.min(5, (cur?.p ?? 0) + 1) : id === "burn" ? Math.max(cur?.p ?? 0, power) : power;
    st[id] = { t: Math.max(cur?.t ?? 0, dur), p, src: src?.id ?? -1 };
    if (id === "soaked") delete st.burn;
    if (id === "freeze") {
      this.vfx.burst(this.chest(tgt), { n: 20, speed: 4, life: 0.6, s0: 0.3, s1: 0.1, c0: C("#ffffff"), c1: C("#8fe3ff"), hard: 1 });
      this.vfx.ring(new V(tgt.pos.x, 0.1, tgt.pos.z), "#aeeaff", 0.2, 2, 0.4);
      tgt.vel.set(0, 0, 0);
    }
    if (id === "paralyze") { tgt.vel.set(0, 0, 0); if (tgt.action && !tgt.action.fired && !tgt.isBoss) tgt.action = null; }
    if (id === "slow" && src) { /* power ignored */ }
    if (tgt.kind === "player") audio.status(id);
    if (id === "freeze" || id === "paralyze") { if (tgt.action && !tgt.action.fired) tgt.action = null; tgt.charge = null; }
  }

  interactions(tgt: Fighter, o: DmgOpts, dmg: number): number {
    const st = tgt.st;
    const tags = o.tags;
    const has = (t: BaseId) => tags.includes(t);
    const at = this.chest(tgt);
    let m = 1;
    if (has("fire")) {
      if (st.freeze) { delete st.freeze; tgt.freezeImmune = 1.5; m *= 1.35; this.vfx.burst(at, { n: 22, speed: 3, up: 3, life: 1.1, s0: 0.8, s1: 2.2, c0: C("#ffffff"), c1: C("#b8d8ee"), additive: false, grav: -2 }); this.float(at, "MELT", "#ffb070"); }
      if (st.slow && o.elem === "fire") delete st.slow;
      if (st.soaked) { delete st.soaked; this.vfx.burst(at, { n: 16, speed: 2, up: 2, life: 1.2, s0: 0.7, s1: 2, c0: C("#eaf6ff"), c1: C("#9ab"), additive: false, grav: -2 }); this.float(at, "STEAM", "#dff"); }
    }
    if (has("water") && st.burn) { delete st.burn; this.float(at, "DOUSED", "#7cf"); }
    if (has("lightning") && st.soaked) {
      m *= 1.5; this.float(at, "CONDUCTED!", "#ffe94d");
      this.applyStatus(tgt, { id: "paralyze", dur: 0.9 }, null, tags);
      this.vfx.bolt(new V(at.x, at.y + 2, at.z), new V(at.x + rs(), at.y - 1, at.z + rs()), "#ffe94d", 0.25, 0.4, 2);
    }
    if (has("ice") && st.soaked) { delete st.soaked; this.applyStatus(tgt, { id: "freeze", dur: 1.6 }, null, tags); this.float(at, "FLASH FREEZE", "#aef"); }
    if ((has("earth") || has("sound") || has("crystal") || has("metal") || has("gravity")) && st.freeze) {
      delete st.freeze; tgt.freezeImmune = 1.5; m *= 1.45; this.float(at, "SHATTER!", "#bff");
      this.vfx.burst(at, { n: 30, speed: 8, up: 3, life: 0.9, s0: 0.3, s1: 0.12, c0: C("#ffffff"), c1: C("#8fe3ff"), grav: 12, hard: 1 });
      audio.impactBase("ice", 1.2);
    }
    if (has("wind") && st.burn) { st.burn.p += 0.5; st.burn.t += 1; }
    if (has("poison") && st.burn) m *= 1.1;
    if (tgt.immuneTags.some((t) => tags.includes(t as BaseId))) m *= 0.4;
    if (tgt.weakTags.some((t) => tags.includes(t as BaseId))) m *= 1.5;
    return dmg * m;
  }
  float(at: THREE.Vector3, text: string, color: string) { this.vfx.damageNumber(new V(at.x, at.y + 0.3, at.z), text, color, false); }

  damage(src: Fighter | null, tgt: Fighter, base: number, o: DmgOpts): number {
    if (!tgt.alive || this.ended) return 0;
    if (tgt.iframes > 0 && !o.dot) return 0;
    let d = base;
    let crit = false;
    if (src && !o.noCrit && !o.dot && Math.random() < src.stats.critChance) { crit = true; d *= src.stats.critDmg; if (src.kind === "player") this.counters.crits++; }
    if (!o.dot) d = this.interactions(tgt, o, d);
    if (src?.st.weaken) d *= 0.75;
    d *= 100 / (100 + tgt.stats.defense * 1.5);
    if (o.dot) d = base;
    if (tgt.shield > 0 && !o.dot) {
      const ab = Math.min(tgt.shield, d); tgt.shield -= ab; d -= ab;
      if (ab > 0) this.vfx.burst(this.chest(tgt), { n: 6, speed: 4, life: 0.3, s0: 0.25, s1: 0.05, c0: C(o.color), c1: C("#ffffff") });
    }
    tgt.hp -= d;
    tgt.lastHitBy = src?.id ?? -1;
    tgt.hitFlash = 0.14;
    if (d >= 1) {
      this.vfx.damageNumber(this.chest(tgt), `${Math.round(d)}`, crit ? "#ffd23f" : o.dot ? "#d9c4a0" : "#ffffff", crit);
      if (src && src.kind === "player") this.counters.damage += d;
    }
    if (!o.dot) {
      if (d > 0.5 && !tgt.isBoss) tgt.anim.hitT = 0.28;
      if (tgt.kind === "player") audio.hurt(d > 30);
      if (src && src.flags.includes("lifesteal") && src.alive) src.hp = Math.min(src.maxHp, src.hp + d * 0.04);
      if (o.stun && o.stun > 0) {
        tgt.stunned = Math.max(tgt.stunned, o.stun * (tgt.isBoss ? 0.35 : 1));
        if (!tgt.isBoss && o.stun >= 0.35 && tgt.action && !tgt.action.fired) tgt.action = null;
      }
      if (o.knock) { const k = tgt.isBoss ? 0.35 : 1; tgt.kv.x += o.knock.x * k; tgt.kv.z += o.knock.z * k; if (o.knock.y > 0 && tgt.onGround) { tgt.vy = o.knock.y * k; tgt.onGround = false; } }
      if (o.status) this.applyStatus(tgt, o.status, src, o.tags);
    }
    if (tgt.hp <= 0) this.kill(tgt, src);
    return d;
  }

  kill(tgt: Fighter, src: Fighter | null) {
    if (!tgt.alive) return;
    tgt.alive = false; tgt.hp = 0; tgt.action = null; tgt.charge = null; tgt.dead_t = 0; tgt.st = {};
    if (tgt.chargeVis) { this.vfx.releaseProj(tgt.chargeVis); tgt.chargeVis = null; }
    const at = this.chest(tgt);
    this.vfx.burst(at, { n: 36, speed: 7, up: 3, life: 0.9, s0: 0.5, s1: 0, c0: C(tgt.accent), c1: C(tgt.color) });
    this.vfx.ring(new V(tgt.pos.x, 0.1, tgt.pos.z), tgt.accent, 0.3, 3.5, 0.5);
    this.vfx.shake(tgt.kind === "player" ? 0.5 : 0.2);
    if (tgt.kind === "player") audio.lose(); else audio.boom(0.5);
    if (src && src.kind === "player") this.counters.kills += tgt.kind === "enemy" ? 1 : 0;
    this.mode?.onKill?.(this, tgt, src);
    if (tgt.kind === "player") this.mode?.onPlayerDown?.(this, tgt);
  }
  ended = false;

  impactFx(el: ElementDef, pos: THREE.Vector3, k: number, intensity = 1) {
    const v = el.vis;
    this.vfx.impact(v.a, pos, k, v.c1, v.c2);
    if (v.b && v.b !== v.a) this.vfx.impact(v.b, pos, k * 0.85, v.c2, v.c1);
    audio.impact(v.a, v.b, intensity * Math.min(1.8, 0.7 + k * 0.4));
  }

  explode(o: { pos: THREE.Vector3; owner: Fighter; spell: SpellDef; el: ElementDef; radius: number; dmg: number; knock?: number; stun?: number; status?: StatusSpec; byDist?: boolean; heal?: number; skipId?: number; falloff?: number }) {
    const { pos, owner, radius } = o;
    for (const t of this.fighters) {
      if (!t.alive || t.team === owner.team || t.id === o.skipId) continue;
      const dx = t.pos.x - pos.x, dz = t.pos.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > radius + t.radius) continue;
      const fo = o.falloff ?? 0.45;
      const mult = 1 - fo * Math.min(1, d / radius);
      const dirx = d > 0.01 ? dx / d : rs(), dirz = d > 0.01 ? dz / d : rs();
      const kn = (o.knock ?? 0) * (1 - 0.4 * Math.min(1, d / radius));
      const apply = () => {
        if (!t.alive) return;
        this.damage(owner, t, o.dmg * mult, {
          tags: o.el.tags, elem: o.el.id, style: o.el.vis.a, color: o.el.color, status: o.status ?? o.spell.status, stun: o.stun ?? o.spell.stun,
          knock: kn > 0 ? new V(dirx * kn, kn > 8 ? 4 : 0, dirz * kn) : undefined,
        });
      };
      if (o.byDist) this.after(d / 16, apply); else apply();
    }
    if (o.heal && owner.alive) { owner.hp = Math.min(owner.maxHp, owner.hp + o.heal); this.float(this.chest(owner), `+${o.heal}`, "#7fffa0"); }
  }

  // ---------------------------------------------------------------- projectiles
  spawnProj(owner: Fighter, spell: SpellDef, el: ElementDef, pos: THREE.Vector3, dir: THREE.Vector3, o: { dmg: number; scale?: number; charge?: number; speedMul?: number; mini?: boolean; target?: Fighter | null; grav?: number; vy?: number } ): Proj {
    const scale = o.scale ?? 1;
    const speed = (spell.speed ?? 18) * (o.speedMul ?? 1);
    const isWave = spell.kind === "wave";
    const radius = (spell.radius ?? 0.5) * scale;
    const p: Proj = {
      id: this.nextId++, owner, team: owner.team, pos: pos.clone(), vel: dir.clone().normalize().multiplyScalar(speed), spell, el, dmg: o.dmg, charge: o.charge ?? 0,
      scale, radius, age: 0, life: spell.life ?? 2, vis: null, hit: new Set(), homing: spell.homing ?? 0, grav: o.grav ?? spell.grav ?? 0, waveW: isWave ? (spell.width ?? 5) * scale : 0,
      trailT: 0, dead: false, pull: spell.pull ?? 0, reflected: false, speed, aoe: (spell.aoe ?? 0) * scale, pierce: !!spell.pierce || isWave, clash: (spell.clash ?? 0) + (scale > 1.3 ? 1 : 0),
      tags: el.tags, target: o.target ?? owner.target, mini: !!o.mini, echoT: 0,
    };
    if (o.vy !== undefined) p.vel.y = o.vy;
    if (isWave) {
      p.vis = this.vfx.acquireWave(el.vis.c1, el.vis.c2);
      p.vis.scale.set(p.waveW / 1.62, 1.1 * Math.min(1.4, scale), p.waveW / 1.62);
    } else {
      p.vis = this.vfx.acquireProj(el.vis.a, el.vis.b, el.vis.c1, el.vis.c2);
      p.vis.scale.setScalar(Math.max(0.6, radius / 0.5) * (spell.slot === "fusion" ? 1.15 : 1));
    }
    p.vis.position.copy(p.pos);
    this.orient(p);
    this.projs.push(p);
    return p;
  }
  private orient(p: Proj) {
    if (!p.vis) return;
    const l = p.vel.length();
    if (l > 0.01) {
      if (p.waveW) p.vis.rotation.y = Math.atan2(p.vel.x, p.vel.z);
      else p.vis.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);
    }
  }
  killProj(p: Proj, impact: boolean, at?: THREE.Vector3) {
    if (p.dead) return;
    p.dead = true;
    if (p.vis) { this.vfx.releaseProj(p.vis); p.vis = null; }
    if (impact) {
      const pos = at ?? p.pos;
      const k = Math.min(3.2, (0.75 + (p.aoe || p.radius) * 0.32) * (1 + p.charge * 0.35));
      this.impactFx(p.el, pos, k, p.spell.slot === "fusion" ? 1.5 : 1);
      if (p.spell.shake) this.vfx.shake(p.spell.shake * (p.spell.slot === "fusion" ? 1 : 0.8));
    }
  }
  projHit(p: Proj, t: Fighter | null, at: THREE.Vector3) {
    const kn = p.spell.knock ?? 0;
    if (t) {
      const dir = new V(p.vel.x, 0, p.vel.z).normalize();
      this.damage(p.owner, t, p.dmg, {
        tags: p.tags, elem: p.el.id, style: p.el.vis.a, color: p.el.color, status: p.spell.status, stun: p.spell.stun,
        knock: kn ? new V(dir.x * kn, 0, dir.z * kn) : (p.spell.slot === "fusion" ? new V(dir.x * 5, 0, dir.z * 5) : new V(dir.x * 1.5, 0, dir.z * 1.5)),
      });
    }
    if (p.aoe > 0) {
      this.explode({ pos: at, owner: p.owner, spell: p.spell, el: p.el, radius: p.aoe, dmg: p.dmg * 0.7, knock: kn * 0.6 + 3, skipId: t?.id, status: p.spell.status });
    }
    if (p.spell.residue && p.spell.residue !== "none") this.spawnResidue(p.owner, p.spell, at, Math.max(2.2, p.aoe * 0.8), p.spell.residue, p.dmg * 0.08);
  }

  updateProjs(dt: number) {
    for (const p of this.projs) {
      if (p.dead) continue;
      let pdt = dt;
      // time zones slow enemy projectiles; gravity zones pull them
      for (const z of this.zones) {
        if (z.team === p.team) continue;
        const d = Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z);
        if (d > z.radius) continue;
        if (z.slow) pdt *= z.slow;
        if (z.pull) { const k = (z.pull * 0.6 * dt) / Math.max(1, d); p.vel.x += (z.pos.x - p.pos.x) * k; p.vel.z += (z.pos.z - p.pos.z) * k; }
      }
      p.age += pdt;
      if (p.homing > 0) {
        const t = p.target && p.target.alive && p.target.team !== p.team ? p.target : this.nearestEnemy(p.owner);
        if (t) {
          const want = this.chest(t).sub(p.pos).normalize().multiplyScalar(p.speed);
          const k = Math.min(1, p.homing * pdt * (p.age < 0.2 ? 0.2 : 1));
          p.vel.lerp(want, k);
          p.vel.setLength(p.speed);
        }
      }
      if (p.grav) p.vel.y -= p.grav * pdt;
      p.pos.x += p.vel.x * pdt; p.pos.y += p.vel.y * pdt; p.pos.z += p.vel.z * pdt;
      if (p.vis) { p.vis.position.copy(p.pos); this.orient(p); }
      // trails
      const dirN = new V(p.vel.x, p.vel.y, p.vel.z).normalize();
      const v = p.el.vis;
      if (p.waveW) {
        const n = Math.ceil(p.waveW * 1.6 * dt * 60 * 0.18 * (this.quality === "low" ? 0.5 : 1));
        const perpx = -dirN.z, perpz = dirN.x;
        for (let i = 0; i < n; i++) {
          const lat = rs() * p.waveW * 0.5;
          const q = new V(p.pos.x + perpx * lat - dirN.x * lat * lat * 0.05, 0.3 + rnd(1.2), p.pos.z + perpz * lat - dirN.z * lat * lat * 0.05);
          this.vfx.trail(v.a, q, dirN, 1.1, v.c1, v.c2);
          if (v.b && Math.random() < 0.5) this.vfx.trail(v.b, q, dirN, 1, v.c2, v.c1);
        }
      } else {
        const k = Math.max(0.7, p.radius / 0.5);
        this.vfx.trail(v.a, p.pos, dirN, k, v.c1, v.c2);
        if (v.b && v.b !== v.a) this.vfx.trail(v.b, p.pos, dirN, k * 0.9, v.c2, v.c1);
      }
      if (p.pull > 0) this.pullFrom(p.pos, 4.5, p.pull, p.team, dt);
      // wind spreads fire/poison fields
      if (p.tags.includes("wind")) {
        for (const z of this.zones) {
          if (z.kind !== "spread" || z.grown.has(p.id)) continue;
          if (Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z) < z.radius + 0.5) {
            z.grown.add(p.id); z.radius = Math.min(z.baseR * 1.9, z.radius * 1.3); z.dur += 1.2;
            this.float(new V(z.pos.x, 1.5, z.pos.z), "SPREAD", "#bff");
            this.vfx.burst(new V(z.pos.x, 0.5, z.pos.z), { n: 14, speed: 4, life: 0.8, s0: 0.5, s1: 0.1, c0: C(z.el.color), c1: C("#ffffff"), swirl: 6, shape: "disc" });
          }
        }
      }
      // collisions
      const r = Math.hypot(p.pos.x, p.pos.z);
      if (p.age >= p.life) { this.killProj(p, p.aoe > 0 || p.grav > 0 || p.spell.slot === "fusion"); if (p.aoe > 0) this.projHit(p, null, p.pos.clone()); continue; }
      if (r > ARENA_R + 2) { this.killProj(p, false); continue; }
      if (p.pos.y < 0.12 && p.vel.y < 0) { this.projHit(p, null, new V(p.pos.x, 0.1, p.pos.z)); this.killProj(p, true, new V(p.pos.x, 0.1, p.pos.z)); continue; }
      if (!p.waveW) {
        let blocked = false;
        for (const pl of PILLARS) {
          if (Math.hypot(pl.x - p.pos.x, pl.z - p.pos.z) < pl.r + p.radius * 0.6 && p.pos.y < 6) { blocked = true; break; }
        }
        if (blocked) { if (p.aoe > 0) this.projHit(p, null, p.pos.clone()); this.killProj(p, true); continue; }
        for (const z of this.zones) {
          if (!z.blocks || z.team === p.team) continue;
          if (Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z) < z.radius * 0.95 && p.pos.y < 4.5) {
            blocked = true; z.hp -= 1;
            this.vfx.burst(p.pos, { n: 10, speed: 5, life: 0.4, s0: 0.25, s1: 0.05, c0: C(z.el.color), c1: C("#ffffff"), hard: 1 });
            if (z.spell.kind === "wall" && z.hp <= 0) z.t = z.dur;
            break;
          }
        }
        if (blocked) { this.killProj(p, true); continue; }
        // clash
        if (p.clash > 0 || true) {
          for (const q of this.projs) {
            if (q === p || q.dead || q.team === p.team || q.waveW) continue;
            if (p.clash <= 0 && q.clash <= 0) continue;
            if (p.pos.distanceToSquared(q.pos) < (p.radius + q.radius + 0.3) ** 2) {
              if (p.clash > q.clash) { this.killProj(q, true); this.vfx.flash(q.pos, p.el.color, 1, 0.15); }
              else if (p.clash < q.clash) { this.killProj(p, true); }
              else { this.killProj(p, true); this.killProj(q, true); }
              break;
            }
          }
          if (p.dead) continue;
        }
      }
      // fighters
      let consumed = false;
      for (const t of this.fighters) {
        if (!t.alive || t.team === p.team || p.hit.has(t.id)) continue;
        let hit = false;
        if (p.waveW) {
          const rx = t.pos.x - p.pos.x, rz = t.pos.z - p.pos.z;
          const dn = Math.hypot(p.vel.x, p.vel.z) || 1; const dx = p.vel.x / dn, dz = p.vel.z / dn;
          const along = rx * dx + rz * dz, lat = rx * -dz + rz * dx;
          hit = Math.abs(along) < 1.0 + t.radius && Math.abs(lat) < p.waveW / 2 + t.radius && t.pos.y < 1.3;
        } else {
          const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z;
          const rr = t.radius + p.radius;
          if (dx * dx + dz * dz < rr * rr) {
            const cy = t.pos.y + 1.0 * t.scale;
            hit = Math.abs(p.pos.y - cy) < 1.05 * t.scale + p.radius;
          }
        }
        if (!hit) continue;
        if (t.iframes > 0) {
          if (!p.hit.has(-t.id)) {
            p.hit.add(-t.id);
            if (t.kind === "player") {
              this.counters.perfect++;
              const bonus = t.flags.includes("dodge_mana") ? 18 : 8;
              t.mana = Math.min(t.maxMana, t.mana + bonus); this.float(this.chest(t), "PERFECT DODGE", "#8ff");
            }
          }
          continue;
        }
        if (t.reflectT > 0 && !p.waveW) {
          p.owner = t; p.team = t.team; p.target = null; p.hit.clear();
          const back = this.chest(p.owner === t ? t : t).clone();
          void back;
          p.vel.negate(); p.reflected = true; p.dmg *= 1.2;
          this.vfx.ring(p.pos, t.accent, 0.2, 2, 0.3); this.vfx.flash(p.pos, "#ffffff", 1.2, 0.15);
          audio.impactBase("metal", 1);
          continue;
        }
        p.hit.add(t.id);
        this.projHit(p, t, p.pos.clone());
        if (!p.pierce) { this.killProj(p, true); consumed = true; break; }
        else { this.impactFx(p.el, p.pos.clone(), 0.7, 0.6); }
      }
      if (consumed) continue;
    }
    this.projs = this.projs.filter((p) => !p.dead);
  }

  pullFrom(center: THREE.Vector3, radius: number, strength: number, team: number, dt: number) {
    for (const t of this.fighters) {
      if (!t.alive || t.team === team) continue;
      const dx = center.x - t.pos.x, dz = center.z - t.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > radius || d < 0.3) continue;
      const f = strength * (1 - d / radius * 0.5) * dt * (t.isBoss ? 0.4 : 1);
      t.kv.x += (dx / d) * f * 4; t.kv.z += (dz / d) * f * 4;
    }
  }

  // ---------------------------------------------------------------- zones
  spawnZone(owner: Fighter, spell: SpellDef, el: ElementDef, pos: THREE.Vector3, o: { dmg: number; scale?: number; radius?: number; dur?: number; kind?: string; hp?: number; endDmg?: number }) {
    const radius = (o.radius ?? spell.radius ?? 4) * (o.scale ?? 1);
    const disc = this.vfx.acquireDisc("rune", el.vis.c1);
    const z: Zone = {
      id: this.nextId++, owner, team: owner.team, pos: pos.clone(), radius, baseR: radius, t: 0, dur: o.dur ?? spell.dur ?? 4, spell, el, dmg: o.dmg, tickT: 0,
      pull: spell.pull ?? 0, slow: spell.slow ?? 0, blocks: !!spell.blocks || spell.kind === "wall", hp: o.hp ?? 99, follow: !!spell.follow, drift: spell.drift ?? 0,
      disc, endDmg: o.endDmg ?? spell.endDmg ?? 0, endRadius: (spell.endRadius ?? radius) * (o.scale ?? 1), scale: o.scale ?? 1, grown: new Set(), fxT: 0,
      kind: o.kind ?? "", endFired: false, vortex: !!spell.pull,
    };
    if (disc) { disc.m.position.set(pos.x, disc.m.position.y, pos.z); disc.m.scale.setScalar(radius); }
    this.zones.push(z);
    return z;
  }

  zoneFx(z: Zone, dt: number) {
    const v = z.el.vis;
    z.fxT += dt;
    const rate = Math.min(60, z.radius * 7) * dt * (this.quality === "low" ? 0.5 : this.quality === "medium" ? 0.75 : 1);
    let n = Math.floor(rate + Math.random());
    const a = C(v.c1), b = C(v.c2);
    const style = v.a;
    for (; n > 0; n--) {
      const ang = rnd(6.28), rr = Math.sqrt(Math.random()) * z.radius;
      const px = z.pos.x + Math.cos(ang) * rr, pz = z.pos.z + Math.sin(ang) * rr;
      const P = new V(px, 0.1, pz);
      if (z.vortex) {
        const edge = z.radius * (0.4 + rnd(0.6));
        const x2 = z.pos.x + Math.cos(ang) * edge, z2 = z.pos.z + Math.sin(ang) * edge;
        const tx = -Math.sin(ang), tz = Math.cos(ang);
        const inward = -z.pull * 0.12;
        this.vfx.spark(new V(x2, 0.2 + rnd(0.5), z2), tx * 5 + Math.cos(ang) * inward, 1.5 + rnd(5), tz * 5 + Math.sin(ang) * inward, 0.8, 0.35, 0.05, a, b, { swirl: 3, drag: 0.8, hard: style === "gravity" || style === "shadow" ? 0 : 0.3 });
        continue;
      }
      switch (style) {
        case "fire": this.vfx.spark(P, 0, 1.5 + rnd(2), 0, 0.7, 0.6, 0.05, b, a, { grav: -1 }); break;
        case "poison": this.vfx.spark(P, rs() * 0.4, 0.5 + rnd(0.5), rs() * 0.4, 1.6, 1.1, 2.2, C("#6aaa30"), C("#1a3a1a"), { additive: false, gain: 0.8 }); if (Math.random() < 0.4) this.vfx.spark(P, 0, 0.8, 0, 1.2, 0.2, 0.1, a, b, { hard: 0.6 }); break;
        case "ice": this.vfx.spark(new V(px, 3 + rnd(2), pz), rs() * 2, -3 - rnd(3), rs() * 2, 1, 0.18, 0.1, C("#ffffff"), a, { hard: 1 }); break;
        case "nature": this.vfx.spark(P, 0, 1 + rnd(1.5), 0, 0.8, 0.25, 0.06, a, b, { grav: -1, hard: 1 }); break;
        case "time": this.vfx.spark(P, 0, 0.6, 0, 1.2, 0.3, 0.1, a, b, { hard: 0.7 }); break;
        case "arcane": this.vfx.spark(P, 0, 1.2, 0, 1, 0.22, 0.04, a, b, { swirl: 5, hard: 1 }); break;
        case "wind": this.vfx.spark(P, -Math.sin(ang) * 3, 1 + rnd(2), Math.cos(ang) * 3, 0.7, 0.3, 0.06, a, b, { swirl: 4 }); break;
        default: this.vfx.spark(P, 0, 0.8 + rnd(1), 0, 0.9, 0.35, 0.05, a, b, {});
      }
    }
  }

  updateZones(dt: number) {
    for (const z of this.zones) {
      z.t += dt;
      if (z.follow && z.owner.alive) z.pos.set(z.owner.pos.x, 0, z.owner.pos.z);
      if (z.drift > 0) {
        const t = this.nearestEnemy(z.owner);
        if (t) { const dx = t.pos.x - z.pos.x, dz = t.pos.z - z.pos.z, d = Math.hypot(dx, dz) || 1; z.pos.x += (dx / d) * z.drift * dt; z.pos.z += (dz / d) * z.drift * dt; }
      }
      const u = z.t / z.dur;
      if (z.disc) {
        z.disc.m.position.x = z.pos.x; z.disc.m.position.z = z.pos.z;
        z.disc.m.scale.setScalar(z.radius * (u < 0.1 ? 0.5 + 5 * u : 1));
        z.disc.m.rotation.y += dt * (z.vortex ? 2.5 : 0.7);
        z.disc.mat.opacity = Math.min(1, z.t * 5) * (u > 0.85 ? (1 - u) / 0.15 : 1) * (0.55 + Math.sin(this.time * 4) * 0.1);
      }
      this.zoneFx(z, dt);
      if (z.pull) this.pullFrom(z.pos, z.radius, z.pull, z.team, dt);
      if (z.dmg > 0 || z.spell.status || z.spell.knock) {
        z.tickT += dt;
        const tick = z.spell.tick ?? 0.5;
        if (z.tickT >= tick) {
          z.tickT -= tick;
          for (const t of this.fighters) {
            if (!t.alive || t.team === z.team) continue;
            const dx = t.pos.x - z.pos.x, dz = t.pos.z - z.pos.z, d = Math.hypot(dx, dz);
            if (d > z.radius + t.radius * 0.5) continue;
            const kn = z.spell.knock ?? 0;
            const dm = z.dmg;
            if (dm > 0.5 || z.spell.status) {
              this.damage(z.owner, t, dm, {
                tags: z.el.tags, elem: z.el.id, style: z.el.vis.a, color: z.el.color, status: z.spell.status, dot: false, noCrit: true,
                knock: kn ? new V((dx / (d || 1)) * kn, 0, (dz / (d || 1)) * kn) : undefined, stun: z.spell.stun && z.spell.stun < 0.4 ? z.spell.stun : 0,
              });
            }
            if (z.spell.kind === "zone" && z.spell.slow && !z.pull) this.applyStatus(t, { id: "slow", dur: 1.2 }, z.owner, z.el.tags);
          }
          if (z.spell.haste && z.owner.alive && Math.hypot(z.owner.pos.x - z.pos.x, z.owner.pos.z - z.pos.z) < z.radius) {
            this.applyStatus(z.owner, { id: "haste", dur: 0.8 }, z.owner);
          }
          if (z.follow) this.vfx.ring(new V(z.pos.x, 0.4 + rnd(1), z.pos.z), z.el.vis.c1, 1, z.radius, 0.25, { op: 0.5 });
        }
      }
      if (z.spell.kind === "zone" && z.spell.id.endsWith("_secondary") && z.spell.elem === "poison") z.kind = "spread";
      if (z.t >= z.dur && !z.endFired) {
        z.endFired = true;
        if (z.endDmg > 0) {
          const p = new V(z.pos.x, 0.5, z.pos.z);
          this.explode({ pos: p, owner: z.owner, spell: z.spell, el: z.el, radius: z.endRadius, dmg: z.endDmg, knock: z.spell.knock ?? (z.vortex ? -0 : 10) + 12, stun: 0.6, falloff: 0.35 });
          this.impactFx(z.el, p, Math.min(3.4, z.endRadius * 0.45), 2);
          this.vfx.flash(p, z.el.vis.c1, 3.5, 0.5);
          this.vfx.shake(0.9);
          this.vfx.screenFlash = { color: z.el.vis.c1, a: 0.45 };
        }
      }
    }
    this.zones = this.zones.filter((z) => {
      if (z.t < z.dur) return true;
      this.vfx.releaseDisc(z.disc); return false;
    });
  }

  // ---------------------------------------------------------------- strikes
  spawnStrike(owner: Fighter, spell: SpellDef, el: ElementDef, pos: THREE.Vector3, o: { dmg: number; radius: number; delay: number; scale?: number; sky?: string; residue?: string }) {
    const disc = this.vfx.acquireDisc("rune", el.vis.c1);
    const s: Strike = {
      pos: pos.clone(), t: 0, delay: o.delay, spell, el, owner, dmg: o.dmg, radius: o.radius, sky: o.sky ?? spell.sky ?? "fall", disc, vis: null,
      start: new V(pos.x + 7 + rnd(3), 28, pos.z + 3 + rnd(3)), fired: false, scale: o.scale ?? 1, boltPre: false, residue: o.residue,
    };
    if (disc) { disc.m.position.set(pos.x, disc.m.position.y, pos.z); disc.m.scale.setScalar(o.radius); }
    if (s.sky === "fall") {
      s.vis = this.vfx.acquireProj(el.vis.a, el.vis.b, el.vis.c1, el.vis.c2);
      s.vis.scale.setScalar(Math.max(1.4, o.radius * 0.7));
      s.vis.position.copy(s.start);
    }
    this.strikes.push(s);
  }
  updateStrikes(dt: number) {
    for (const s of this.strikes) {
      s.t += dt;
      const u = Math.min(1, s.t / s.delay);
      const v = s.el.vis;
      if (s.disc) {
        s.disc.m.position.x = s.pos.x; s.disc.m.position.z = s.pos.z;
        s.disc.m.scale.setScalar(s.radius * (0.6 + 0.4 * u));
        s.disc.m.rotation.y += dt * (1 + u * 8);
        s.disc.mat.opacity = s.fired ? Math.max(0, s.disc.mat.opacity - dt * 4) : 0.25 + u * 0.7;
      }
      if (!s.fired) {
        if (s.sky === "fall" && s.vis) {
          const e = u * u;
          s.vis.position.set(s.start.x + (s.pos.x - s.start.x) * e, s.start.y + (0.6 - s.start.y) * e, s.start.z + (s.pos.z - s.start.z) * e);
          const dir = new V(s.pos.x - s.start.x, -s.start.y, s.pos.z - s.start.z).normalize();
          this.vfx.trail(v.a, s.vis.position, dir, 1.9, v.c1, v.c2);
          this.vfx.trail(v.a, s.vis.position, dir, 1.9, v.c1, v.c2);
          if (v.b) this.vfx.trail(v.b, s.vis.position, dir, 1.6, v.c2, v.c1);
        }
        if (s.sky === "bolt" && !s.boltPre && s.t > s.delay - 0.22) {
          s.boltPre = true; this.vfx.bolt(new V(s.pos.x + rs(), 30, s.pos.z + rs()), new V(s.pos.x, 12, s.pos.z), v.c2, 0.2, 1, 0); audio.noise({ dur: 0.1, vol: 0.1, f0: 3000, type: "highpass" });
        }
        if (s.sky === "pillar" || s.sky === "crush") {
          this.vfx.gather(new V(s.pos.x, 1.2 + u * 2, s.pos.z), v.a, v.c1, v.c2, 0.5 + u, dt);
        }
        if (s.t >= s.delay) this.fireStrike(s);
      } else if (s.t > s.delay + 0.5) s.t = 999;
    }
    this.strikes = this.strikes.filter((s) => {
      if (s.t < 900) return true;
      this.vfx.releaseDisc(s.disc); return false;
    });
  }
  fireStrike(s: Strike) {
    s.fired = true;
    const v = s.el.vis;
    if (s.vis) { this.vfx.releaseProj(s.vis); s.vis = null; }
    const p = new V(s.pos.x, 0.3, s.pos.z);
    const k = Math.min(3.4, s.radius * 0.5 + 0.4);
    switch (s.sky) {
      case "bolt": {
        const top = new V(s.pos.x + rs() * 2, 32, s.pos.z + rs() * 2);
        this.vfx.bolt(top, p, v.c1, 0.35, 1.3, 3); this.vfx.bolt(top, p, "#ffffff", 0.25, 0.9, 1);
        this.vfx.skyBeam(p, v.c1, s.radius * 0.5, 0.25);
        this.vfx.flash(p, v.c1, 3.5, 0.3);
        this.vfx.screenFlash = { color: "#cfe8ff", a: 0.2 };
        break;
      }
      case "pillar": {
        this.vfx.skyBeam(p, v.c1, s.radius * 1.6, 0.7);
        this.vfx.flash(p, v.c1, 5, 0.6);
        this.vfx.screenFlash = { color: v.c1, a: 0.5 };
        break;
      }
      case "erupt": this.vfx.eruption(p, v.c1, v.c2, Math.max(0.8, s.radius * 0.45)); break;
      case "crush": this.vfx.skyBeam(p, v.c1, s.radius * 0.9, 0.25, "#000000"); break;
      default: break;
    }
    this.impactFx(s.el, p, k, 1.3);
    this.vfx.shake(s.spell.shake ? s.spell.shake * 0.6 : 0.3);
    this.explode({ pos: p, owner: s.owner, spell: s.spell, el: s.el, radius: s.radius, dmg: s.dmg, knock: s.spell.knock ?? (s.sky === "crush" ? 2 : 6), stun: s.spell.stun, falloff: 0.3 });
    const resid = s.residue ?? s.spell.residue;
    if (resid && resid !== "none") this.spawnResidue(s.owner, s.spell, p, s.radius * 0.8, resid, s.dmg * 0.06);
  }
  spawnResidue(owner: Fighter, spell: SpellDef, p: THREE.Vector3, radius: number, kind: string, dmg: number) {
    const el = kind === "fire" ? getElement("fire") : kind === "poison" ? getElement("poison") : getElement("steam");
    const status: StatusSpec = kind === "fire" ? { id: "burn", dur: 2.5, chance: 1 } : kind === "poison" ? { id: "poison", dur: 3, chance: 1 } : { id: "slow", dur: 1.5, chance: 1 };
    const rs2: SpellDef = { ...spell, kind: "zone", dur: 4.5, tick: 0.5, status, pull: 0, slow: 0, endDmg: 0, id: spell.id + "_res", stun: 0, knock: 0, haste: 0 };
    const z = this.spawnZone(owner, rs2, el, new V(p.x, 0, p.z), { dmg, radius, dur: 4.5, kind: "spread" });
    z.kind = "spread";
    this.vfx.burst(new V(p.x, 0.5, p.z), { n: 14, speed: 2, up: 1, life: 1.2, s0: 1, s1: 2.6, c0: C(el.color), c1: C(el.color2), additive: false, grav: -0.6, shape: "disc", gain: 0.8 });
  }

  // ---------------------------------------------------------------- beams
  spawnBeam(owner: Fighter, spell: SpellDef, el: ElementDef, dmg: number, scale: number) {
    const h = this.handPos(owner);
    const dir = this.aimDir(owner, h);
    const handle = this.vfx.acquireBeam(el.vis.c1, el.vis.c2 === "#000000" ? "#ffffff" : "#ffffff");
    const ticks = Math.max(1, Math.round((spell.dur ?? 0.6) / (spell.tick ?? 0.1)));
    this.beams.push({ owner, spell, el, t: 0, dur: spell.dur ?? 0.6, tickT: 0, handle, dmg: dmg / ticks, dir: dir.clone(), width: (spell.width ?? 1) * scale, range: spell.range ?? 20, scale, ticks });
  }
  updateBeams(dt: number) {
    for (const b of this.beams) {
      b.t += dt;
      const o = b.owner;
      if (!o.alive || o.stunned > 0.3 || o.st.freeze || o.st.paralyze) { b.t = b.dur + 1; }
      const h = this.handPos(o);
      const want = this.aimDir(o, h, new V());
      b.dir.lerp(want, Math.min(1, 3.5 * dt)).normalize();
      const end = new V(h.x + b.dir.x * b.range, h.y + b.dir.y * b.range, h.z + b.dir.z * b.range);
      // pillar clip
      for (let s = 1; s <= 24; s++) {
        const px = h.x + (b.dir.x * b.range * s) / 24, pz = h.z + (b.dir.z * b.range * s) / 24;
        if (PILLARS.some((pl) => Math.hypot(pl.x - px, pl.z - pz) < pl.r)) { end.set(px, h.y + (b.dir.y * b.range * s) / 24, pz); break; }
      }
      if (b.handle) {
        const fade = b.t < 0.08 ? b.t / 0.08 : b.t > b.dur - 0.12 ? Math.max(0.05, (b.dur - b.t) / 0.12) : 1;
        this.vfx.setBeam(b.handle, h, end, b.width * fade);
      }
      const v = b.el.vis;
      // particles along the beam
      const len = h.distanceTo(end);
      const n = Math.floor(len * 1.3 * dt * 60 * 0.3 * (this.quality === "low" ? 0.5 : 1) + Math.random());
      for (let i = 0; i < n; i++) {
        const t = Math.random();
        const q = new V(h.x + (end.x - h.x) * t, h.y + (end.y - h.y) * t, h.z + (end.z - h.z) * t);
        this.vfx.spark(q, rs() * 1.5, rs() * 1.5, rs() * 1.5, 0.4, 0.3 * b.scale, 0.04, C(v.c2), C(v.c1), { swirl: 6, hard: 0.5 });
      }
      this.vfx.burst(end, { n: 2, speed: 4, life: 0.35, s0: 0.35, s1: 0.04, c0: C("#ffffff"), c1: C(v.c1) });
      b.tickT += dt;
      const tick = b.spell.tick ?? 0.1;
      if (b.tickT >= tick && b.t < b.dur) {
        b.tickT -= tick;
        for (const t of this.fighters) {
          if (!t.alive || t.team === o.team) continue;
          const c = this.chest(t);
          // distance from point to segment
          const abx = end.x - h.x, aby = end.y - h.y, abz = end.z - h.z;
          const apx = c.x - h.x, apy = c.y - h.y, apz = c.z - h.z;
          const tt = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz)));
          const d = Math.hypot(apx - abx * tt, apy - aby * tt, apz - abz * tt);
          if (d < b.width * 0.5 + t.radius + 0.4) {
            this.damage(o, t, b.dmg, { tags: b.el.tags, elem: b.el.id, style: v.a, color: b.el.color, status: b.spell.status && Math.random() < 0.3 ? b.spell.status : undefined, knock: new V(b.dir.x * 0.8, 0, b.dir.z * 0.8) });
            this.vfx.burst(c, { n: 3, speed: 5, life: 0.3, s0: 0.3, s1: 0.04, c0: C("#ffffff"), c1: C(v.c1), hard: 1 });
          }
        }
        this.vfx.shake(0.04);
      }
    }
    this.beams = this.beams.filter((b) => {
      if (b.t < b.dur) return true;
      this.vfx.releaseBeam(b.handle); return false;
    });
  }

  // ---------------------------------------------------------------- main loop
  playerIntent(f: Fighter): Intent {
    if (!this.inputOn) return idleIntent();
    return input.intent(f.slot, this.camFwd.x, this.camFwd.z);
  }

  update(rawDt: number) {
    if (this.paused) return;
    let dt = Math.min(rawDt, 1 / 20);
    if (this.slowmoT > 0) { this.slowmoT -= rawDt; dt *= this.slowmo; if (this.slowmoT <= 0) this.slowmo = 1; }
    this.time += dt;
    if (this.banner) { this.banner.t -= rawDt; if (this.banner.t <= 0) this.banner = null; }
    for (const f of this.fighters) f.timeScale = 1;
    for (const z of this.zones) {
      if (!z.slow) continue;
      for (const f of this.fighters) {
        if (f.team !== z.team && f.alive && Math.hypot(f.pos.x - z.pos.x, f.pos.z - z.pos.z) < z.radius) f.timeScale = Math.min(f.timeScale, z.slow);
      }
    }
    for (const f of this.fighters) {
      let I: Intent;
      if (f.kind === "player") I = this.playerIntent(f);
      else if (f.kind === "enemy" && f.alive && !this.ended) I = aiIntent(this, f, dt);
      else I = idleIntent();
      updateFighter(this, f, I, dt);
    }
    // soft separation
    const fs = this.fighters;
    for (let i = 0; i < fs.length; i++) {
      for (let j = i + 1; j < fs.length; j++) {
        const a = fs[i], b = fs[j];
        if (!a.alive || !b.alive) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz), min = a.radius + b.radius;
        if (d < min && d > 0.001) {
          const push = (min - d) * 0.5;
          const wa = a.isBoss ? 0.2 : 1, wb = b.isBoss ? 0.2 : 1, tw = wa + wb;
          a.pos.x -= (dx / d) * push * 2 * (wa / tw); a.pos.z -= (dz / d) * push * 2 * (wa / tw);
          b.pos.x += (dx / d) * push * 2 * (wb / tw); b.pos.z += (dz / d) * push * 2 * (wb / tw);
        }
      }
    }
    this.updateProjs(dt);
    this.updateZones(dt);
    this.updateStrikes(dt);
    this.updateBeams(dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i]; t.t -= dt;
      if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); }
    }
    // cleanup dead enemies
    for (const f of this.fighters) {
      if (!f.alive && f.kind === "enemy" && f.dead_t > 1.6) this.removeFighter(f);
    }
    this.mode?.update(this, dt);
  }

  dispose() {
    this.mode?.dispose?.();
    for (const p of this.projs) if (p.vis) this.vfx.releaseProj(p.vis);
    this.vfx.dispose();
    this.projs = []; this.zones = []; this.fighters = []; this.strikes = []; this.beams = [];
  }
}

export interface DmgOpts {
  tags: BaseId[]; elem: string; style: BaseId; color: string; status?: StatusSpec; knock?: THREE.Vector3; stun?: number; noCrit?: boolean; dot?: boolean;
}

export function flushCounters(w: World) {
  const s = useStore.getState();
  const c = w.counters;
  if (c.damage > 0) s.bump("damage", Math.round(c.damage));
  if (c.casts) s.bump("casts", c.casts);
  if (c.fusions) s.bump("fusions", c.fusions);
  if (c.ults) s.bump("ults", c.ults);
  if (c.crits) s.bump("crits", c.crits);
  if (c.perfect) s.bump("perfectDodges", c.perfect);
  if (c.kills) s.bump("kills", c.kills);
  w.counters = { damage: 0, casts: 0, fusions: 0, ults: 0, crits: 0, perfect: 0, kills: 0 };
  s.checkAch();
}

export type { StatusId };
