import { ARENA_BY_ID, ArenaDef, Hazard, Obstacle } from "../data/arenas";
import { BALANCE } from "../data/balance";
import { BossDef, ENEMY_BY_ID, EnemyDef } from "../data/enemies";
import { Loadout, Mods, ElemBonus, computeLoadout, defaultMods, masteryLevel } from "../data/progression";
import { FusionEngine, Knowledge, getEngine } from "../engine/fusion";
import { SaveData } from "../save";
import { CombatStats, Quality, Spell, StatusApp, StatusId, mkSpell } from "../types";
import { FxState } from "./fx";
import { updateAI } from "./ai";
import type { Director } from "./director";

export interface StatusState { t: number; power: number; dps: number; src: number }
export interface V3 { x: number; y: number; z: number }

export interface Actor {
  id: number; name: string; team: number; kind: "player" | "enemy" | "summon" | "bot" | "boss";
  def?: EnemyDef; boss?: BossDef; elite: boolean; affix: string; shape: string;
  element: string; color: string; color2: string; scale: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; kx: number; kz: number; wx: number; wz: number;
  yaw: number; radius: number; height: number; onGround: boolean; flying: boolean;
  hp: number; maxHp: number; mana: number; maxMana: number; ult: number;
  stats: CombatStats; mods: Mods; elem: Record<string, ElemBonus>; baseDmg: number; speed: number;
  status: Partial<Record<StatusId, StatusState>>;
  cds: Record<string, number>;
  absorb: number; absorbT: number; shieldRadius: number; shieldReflect: boolean; shieldColor: string;
  aura?: { spell: Spell; t: number; tickT: number };
  dodgeT: number; dodgeCd: number; dashT: number; dashX: number; dashZ: number; dashSpeed: number; dashSpell?: Spell; dashHit: number[];
  invuln: number; blocking: boolean; castT: number; castSlot: string; hitT: number; flash: number; chargeT: number; beamT: number;
  slots: (string | null)[]; active: number; secondary: string;
  spells: { key: string; spell: Spell }[];
  ai: { target: number; t: number; atk: number; state: string; strafe: number; t2: number; pat: number; phase: number; wx: number; wz: number; ability: number; dodge: number };
  alive: boolean; deadT: number; respawnT: number;
  kills: number; deaths: number; damageDealt: number; lastAttacker: number;
  history: { t: number; x: number; y: number; z: number; hp: number }[]; histT: number;
  aimX: number; aimY: number; aimZ: number;
  life: number; owner: number; freezeImmune: number; ts: number; telegraphT: number;
}

export interface Projectile {
  id: number; alive: boolean; spell: Spell; owner: number; team: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  life: number; size: number; mult: number; pierce: number; bounce: number; hit: number[]; traveled: number; trailT: number; ts: number;
  enemyDmg: number; // base damage for non-player owners
}

export interface Zone {
  id: number; alive: boolean; mode: "dot" | "trap" | "telegraph"; owner: number; team: number; spell: Spell;
  x: number; y: number; z: number; radius: number; t: number; maxT: number; tickT: number; follow: boolean; armed: number; mult: number;
  strike: number; // rain strike radius
}
export interface Beam { id: number; alive: boolean; owner: number; spell: Spell; t: number; tickT: number; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; len: number }

export interface GameEvent {
  type: string; x?: number; y?: number; z?: number; text?: string; color?: string; spell?: Spell; actor?: Actor; recipe?: string; num?: number; element?: string; crit?: boolean; missing?: string[];
}

export interface PlayerInput {
  ax: number; az: number; yaw: number; pitch: number;
  jump: boolean; sprint: boolean; dodge: boolean; block: boolean;
  primary: boolean; alt: boolean; aoe: boolean; utility: boolean; ultimate: boolean; fusion: boolean; fuseHold: boolean;
  select: number; cycle: number; setSecondary: number; lock: boolean;
  camX: number; camY: number; camZ: number; dirX: number; dirY: number; dirZ: number;
}
export const emptyInput = (): PlayerInput => ({
  ax: 0, az: 0, yaw: 0, pitch: 0, jump: false, sprint: false, dodge: false, block: false, primary: false, alt: false, aoe: false,
  utility: false, ultimate: false, fusion: false, fuseHold: false, select: -1, cycle: 0, setSecondary: -1, lock: false,
  camX: 0, camY: 5, camZ: 8, dirX: 0, dirY: 0, dirZ: -1,
});

export interface WorldOpts {
  arena: string; quality: Quality; pvp: boolean; save: SaveData; knowledge: () => Knowledge; difficulty?: number;
  restrict?: { allowedTags?: string[]; fusionOnly?: boolean; manaCap?: number };
  modifiers?: { playerDmg?: number; dmgTaken?: number; manaRegen?: number; enemySpeed?: number; enemyHp?: number };
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const GRAV = 30;
const DEBUFFS: StatusId[] = ["burn", "wet", "freeze", "slow", "shock", "root", "poison", "curse", "stun", "armorBreak", "blind", "marked", "timeSlow"];

export class World {
  opts: WorldOpts;
  engine: FusionEngine;
  arena!: ArenaDef;
  arenaKey = 0;
  obstacles: Obstacle[] = [];
  hazards: Hazard[] = [];
  hazardT: number[] = [];
  actors: Actor[] = [];
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  beams: Beam[] = [];
  fx: FxState;
  events: GameEvent[] = [];
  player!: Actor;
  input: PlayerInput = emptyInput();
  loadout: Loadout;
  t = 0;
  nextId = 1;
  shake = 0;
  flashScreen = 0;
  flashColor = "#ffffff";
  lockTarget = 0;
  score: Record<number, number> = {};
  director: Director | null = null;
  over: { outcome: "victory" | "defeat" | "draw" } | null = null;
  stats = { kills: 0, deaths: 0, damage: 0, reactions: 0, fusions: 0, casts: 0, dodges: 0, ultimates: 0, xp: 0, gold: 0, eliteKills: 0 };
  mastery: Record<string, number> = {};
  difficulty: number;
  prevOnGround = true;
  chargeReady = false;
  tested: Record<string, string> = {};

  constructor(opts: WorldOpts) {
    this.opts = opts;
    this.engine = getEngine();
    this.difficulty = opts.difficulty ?? 1;
    this.fx = new FxState(opts.quality === "high" ? 3000 : opts.quality === "medium" ? 1500 : 600);
    this.loadout = computeLoadout({ level: opts.save.level, attrs: opts.save.attrs, skills: opts.save.skills, passives: opts.save.passives, equipment: opts.save.equipment, mastery: opts.save.mastery }, opts.pvp);
    if (opts.restrict?.manaCap) this.loadout.stats.maxMana = Math.min(this.loadout.stats.maxMana, opts.restrict.manaCap);
    this.setArena(opts.arena);
    this.player = this.makePlayer();
    this.actors.push(this.player);
  }

  // ───────────── setup ─────────────
  setArena(id: string) {
    const a = ARENA_BY_ID.get(id) ?? ARENA_BY_ID.get("ember")!;
    this.arena = a;
    this.arenaKey++;
    let oid = 1;
    this.obstacles = a.obstacles.map((o) => ({ ...o, id: oid++ }));
    this.hazards = a.hazards.map((h) => ({ ...h }));
    this.hazardT = this.hazards.map(() => rnd(1, 4));
    this.projectiles.forEach((p) => (p.alive = false));
    this.zones.length = 0;
    this.beams.length = 0;
    if (this.player) {
      this.player.x = 0; this.player.z = a.radius * 0.45; this.player.y = 0; this.player.vx = this.player.vz = 0;
    }
  }

  private blank(name: string, team: number, kind: Actor["kind"], stats: CombatStats): Actor {
    return {
      id: this.nextId++, name, team, kind, elite: false, affix: "", shape: "mage", element: "arcane", color: "#fff", color2: "#fff", scale: 1,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, wx: 0, wz: 0, yaw: 0, radius: 0.6, height: 1.8, onGround: true, flying: false,
      hp: stats.maxHp, maxHp: stats.maxHp, mana: stats.maxMana, maxMana: stats.maxMana, ult: 0, stats, mods: defaultMods(), elem: {}, baseDmg: 0, speed: stats.moveSpeed,
      status: {}, cds: {}, absorb: 0, absorbT: 0, shieldRadius: 2.4, shieldReflect: false, shieldColor: "#fff",
      dodgeT: 0, dodgeCd: 0, dashT: 0, dashX: 0, dashZ: 0, dashSpeed: 0, dashHit: [], invuln: 0, blocking: false, castT: 0, castSlot: "", hitT: 0, flash: 0, chargeT: 0, beamT: 0,
      slots: [], active: 0, secondary: "", spells: [],
      ai: { target: 0, t: rnd(0, 1), atk: rnd(0.5, 1.5), state: "chase", strafe: Math.random() < 0.5 ? 1 : -1, t2: 0, pat: 0, phase: 0, wx: 0, wz: 0, ability: rnd(3, 6), dodge: 0 },
      alive: true, deadT: 0, respawnT: 0, kills: 0, deaths: 0, damageDealt: 0, lastAttacker: 0, history: [], histT: 0,
      aimX: 0, aimY: 0, aimZ: 1, life: 0, owner: 0, freezeImmune: 0, ts: 1, telegraphT: 0,
    };
  }

  private makePlayer(): Actor {
    const lo = this.loadout;
    const a = this.blank(this.opts.save.name || "You", 0, "player", lo.stats);
    a.mods = lo.mods; a.elem = lo.elem;
    a.slots = this.opts.save.slots.map((s) => (s && this.opts.save.discovered.includes(s) ? s : null));
    if (!a.slots.some(Boolean)) a.slots[0] = "fire";
    a.active = Math.max(0, a.slots.findIndex(Boolean));
    a.secondary = this.opts.save.secondary;
    a.element = a.slots[a.active] ?? "fire";
    a.z = this.arena.radius * 0.45;
    a.yaw = Math.PI;
    a.scale = 1;
    this.score[0] = 0;
    return a;
  }

  elementOf(a: Actor) {
    return this.engine.get(a.slots[a.active] ?? a.element) ?? this.engine.get("fire")!;
  }

  knowledge() { return this.opts.knowledge(); }

  // ───────────── spawning ─────────────
  spawnEnemy(defId: string, element: string, x: number, z: number, o: { elite?: boolean; level?: number } = {}): Actor {
    const def = ENEMY_BY_ID.get(defId)!;
    const el = this.engine.get(element) ?? this.engine.get("fire")!;
    const m = this.opts.modifiers ?? {};
    const lvl = o.level ?? 1;
    const hpScale = (1 + 0.12 * (lvl - 1)) * this.difficulty * (m.enemyHp ?? 1) * (o.elite ? 2.6 : 1);
    const stats: CombatStats = { maxHp: def.hp * hpScale, maxMana: 999, attack: 0, defense: 3 + lvl, spellPower: 0, critChance: 0, critDamage: 150, moveSpeed: def.speed * (m.enemySpeed ?? 1) * (o.elite ? 1.1 : 1), cdr: 0, mastery: 0 };
    const a = this.blank(`${el.name} ${def.name}`, 1, "enemy", stats);
    a.def = def; a.element = element; a.color = el.color; a.color2 = el.color2; a.shape = def.archetype;
    a.scale = def.scale * (o.elite ? 1.25 : 1); a.radius = def.radius * (o.elite ? 1.2 : 1); a.height = def.height * (o.elite ? 1.15 : 1);
    a.flying = !!def.flying; a.elite = !!o.elite;
    a.baseDmg = def.damage * (1 + 0.08 * (lvl - 1)) * (0.8 + 0.2 * this.difficulty) * (o.elite ? 1.35 : 1);
    a.x = x; a.z = z; a.y = a.flying ? 2.2 : 0;
    if (o.elite) {
      a.affix = ["swift", "shielded", "explosive"][Math.floor(Math.random() * 3)];
      a.name = `Elite ${el.name} ${def.name}`;
      if (a.affix === "swift") a.speed = stats.moveSpeed *= 1.35;
      if (a.affix === "shielded") { a.absorb = a.maxHp * 0.4; a.absorbT = 9999; a.shieldColor = el.color; a.shieldRadius = a.radius + 1; }
    }
    a.speed = stats.moveSpeed;
    a.spells = this.enemySpells(el.id);
    a.yaw = Math.atan2(this.player.x - x, this.player.z - z);
    this.actors.push(a);
    this.fx.burst(x, 0.5, z, el.color, 18, 6, 0.6, 0.25, 4, 3);
    this.fx.ring(x, 0.05, z, el.color, 0.5, 3, 0.5);
    return a;
  }

  enemySpells(element: string) {
    const kit = this.engine.get(element)?.kit;
    if (!kit) return [];
    const out: { key: string; spell: Spell }[] = [];
    const ok = (s: Spell) => ["bolt", "lob", "cone", "beam"].includes(s.kind);
    if (ok(kit.primary)) out.push({ key: kit.primary.id, spell: kit.primary });
    if (ok(kit.alt)) out.push({ key: kit.alt.id, spell: kit.alt });
    if (!out.length) out.push({ key: "x", spell: mkSpell({ id: "x", name: "Bolt", kind: "bolt", color: "#fff", tags: [element] }) });
    return out;
  }

  spawnBoss(def: BossDef, x: number, z: number, level = 1): Actor {
    const el = this.engine.get(def.element)!;
    const hp = def.hp * this.difficulty * (1 + 0.15 * (level - 1)) * (this.opts.modifiers?.enemyHp ?? 1);
    const stats: CombatStats = { maxHp: hp, maxMana: 999, attack: 0, defense: 10 + level * 2, spellPower: 0, critChance: 0, critDamage: 150, moveSpeed: def.speed, cdr: 0, mastery: 0 };
    const a = this.blank(def.name, 1, "boss", stats);
    a.boss = def; a.element = def.element; a.color = def.color; a.color2 = def.color2; a.shape = "boss"; a.scale = def.scale;
    a.radius = def.scale * 0.55; a.height = def.scale * 1.9; a.baseDmg = 9.5 * (0.85 + 0.15 * this.difficulty) * (1 + 0.1 * (level - 1));
    a.x = x; a.z = z; a.spells = this.enemySpells(el.id);
    a.ai.state = "boss"; a.ai.t2 = 2.2; a.ai.phase = 0;
    this.actors.push(a);
    this.fx.burst(x, 2, z, def.color, 60, 14, 1.2, 0.5, 2, 3);
    this.fx.ring(x, 0.05, z, def.color, 1, 14, 0.9);
    this.shake = Math.max(this.shake, 1);
    this.events.push({ type: "bossSpawn", text: `${def.name}, ${def.title}`, color: def.color, actor: a });
    return a;
  }

  /** Bot used for PvP practice. Uses real kits and the same spell engine as the player. */
  spawnBot(name: string, team: number, elements: string[], x: number, z: number, skill = 0.6): Actor {
    const p = BALANCE.pvp;
    const stats: CombatStats = { maxHp: p.hp, maxMana: p.mana, attack: p.attack, defense: p.defense, spellPower: p.spellPower, critChance: p.critChance, critDamage: p.critDamage, moveSpeed: p.moveSpeed * (0.9 + skill * 0.1), cdr: p.cdr, mastery: 0 };
    const a = this.blank(name, team, "bot", stats);
    const el = this.engine.get(elements[0])!;
    a.element = el.id; a.color = el.color; a.color2 = el.color2; a.shape = "mage";
    a.slots = elements; a.active = 0; a.x = x; a.z = z; a.speed = stats.moveSpeed;
    a.ai.ability = skill; // reuse as skill
    a.spells = [];
    for (const id of elements) {
      const k = this.engine.get(id)?.kit;
      if (!k) continue;
      a.spells.push({ key: k.primary.id, spell: k.primary }, { key: k.alt.id, spell: k.alt }, { key: k.aoe.id, spell: k.aoe });
      a.spells.push({ key: k.utility.id, spell: k.utility });
    }
    this.score[team] = this.score[team] ?? 0;
    this.actors.push(a);
    this.fx.ring(x, 0.05, z, el.color, 0.5, 3, 0.5);
    return a;
  }

  // ───────────── helpers ─────────────
  actorById(id: number) { return this.actors.find((a) => a.id === id); }
  isHostile(a: Actor, b: Actor) { return a.team !== b.team || a.team === -1; }

  enemiesOf(a: Actor, range = 999): Actor[] {
    const out: Actor[] = [];
    for (const o of this.actors) {
      if (!o.alive || o.team === a.team || o.invuln > 5) continue;
      if (range < 999 && Math.hypot(o.x - a.x, o.z - a.z) > range) continue;
      out.push(o);
    }
    return out;
  }
  nearestEnemy(a: Actor, range = 999, ignoreStealth = false): Actor | null {
    let best: Actor | null = null; let bd = range;
    for (const o of this.actors) {
      if (!o.alive || o.team === a.team) continue;
      let d = Math.hypot(o.x - a.x, o.z - a.z);
      if (o.status.stealth && !ignoreStealth) d *= 4;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  push(e: GameEvent) { if (this.events.length < 200) this.events.push(e); }

  muzzle(a: Actor): V3 { return { x: a.x + a.aimX * 0.8, y: a.y + a.height * 0.72, z: a.z + a.aimZ * 0.8 }; }

  /** Aim point from the camera ray: soft-target on enemies, otherwise ground / far point. */
  computeAim(): V3 {
    const i = this.input; const p = this.player;
    if (this.lockTarget) {
      const t = this.actorById(this.lockTarget);
      if (t && t.alive) return { x: t.x, y: t.y + t.height * 0.55, z: t.z };
      this.lockTarget = 0;
    }
    const ox = i.camX, oy = i.camY, oz = i.camZ, dx = i.dirX, dy = i.dirY, dz = i.dirZ;
    let bestT = 60; let hit: Actor | null = null;
    for (const a of this.actors) {
      if (!a.alive || a.team === p.team) continue;
      const cx = a.x - ox, cy = a.y + a.height * 0.55 - oy, cz = a.z - oz;
      const tt = cx * dx + cy * dy + cz * dz;
      if (tt < 3 || tt > bestT) continue;
      const px = cx - dx * tt, py = cy - dy * tt, pz = cz - dz * tt;
      const r = a.radius + 0.9 + tt * 0.025;
      if (px * px + py * py + pz * pz < r * r) { bestT = tt; hit = a; }
    }
    if (hit) return { x: hit.x, y: hit.y + hit.height * 0.55, z: hit.z };
    let t = 55;
    if (dy < -0.02) t = Math.min(t, (0.3 - oy) / dy);
    return { x: ox + dx * t, y: Math.max(0.3, oy + dy * t), z: oz + dz * t };
  }

  softTarget(): Actor | null {
    // enemy closest to crosshair
    const i = this.input; let best: Actor | null = null; let bs = 0.82;
    for (const a of this.actors) {
      if (!a.alive || a.team === this.player.team || a.status.stealth) continue;
      const dx = a.x - i.camX, dy = a.y + a.height * 0.5 - i.camY, dz = a.z - i.camZ;
      const l = Math.hypot(dx, dy, dz) || 1;
      if (l > 55) continue;
      const s = (dx * i.dirX + dy * i.dirY + dz * i.dirZ) / l;
      if (s > bs) { bs = s; best = a; }
    }
    return best;
  }

  // ───────────── damage ─────────────
  damageOf(src: Actor | null, spell: Spell, mult: number): number {
    if (!src) return spell.damage * 14 * mult;
    if (src.kind === "enemy" || src.kind === "boss") return spell.damage * src.baseDmg * mult;
    let eb = 0; let n = 0;
    for (const t of spell.tags) { eb += src.elem[t]?.dmg ?? 1; n++; }
    const em = n ? eb / n : 1;
    let d = spell.damage * (10 + src.stats.attack * 1.1) * (1 + src.stats.spellPower / 100) * em * src.mods.dmg * mult;
    if (src.status.empowered) d *= 1.4;
    if (src.hp < src.maxHp * 0.3) d *= 1 + src.mods.lowHp;
    if (src.status.curse) d *= 0.8;
    if (src === this.player) d *= this.opts.modifiers?.playerDmg ?? 1;
    if (this.arena.affinity && spell.tags.includes(this.arena.affinity)) d *= 1 + this.arena.affinityBonus;
    return d;
  }

  heal(a: Actor, amt: number) {
    if (!a.alive || amt <= 0) return;
    const real = Math.min(a.maxHp - a.hp, amt);
    if (real <= 0) return;
    a.hp += real;
    if (a === this.player || real > 8) this.fx.number(a.x, a.y + a.height + 0.4, a.z, `+${Math.round(real)}`, "#6bff9b");
    this.fx.burst(a.x, a.y + 1, a.z, "#6bff9b", 6, 2, 0.6, 0.15, -1, 1.5);
  }
  cleanse(a: Actor) { for (const d of DEBUFFS) delete a.status[d]; }

  addStatus(t: Actor, s: StatusApp, src: Actor | null, durMult = 1, dpsBase = 6) {
    if (s.chance !== undefined && Math.random() > s.chance) return;
    if (!t.alive) return;
    let dur = s.dur * durMult;
    const power = s.power ?? 1;
    if (t.kind === "boss") { if (s.id === "freeze" || s.id === "stun" || s.id === "root" || s.id === "shock") dur *= 0.3; if (s.id === "timeSlow" || s.id === "slow") dur *= 0.6; }
    else if (t.elite && DEBUFFS.includes(s.id)) dur *= 0.65;
    if (s.id === "freeze") { if (t.freezeImmune > 0) return; t.freezeImmune = dur + 3; }
    if (t.def?.archetype === "brute" && (s.id === "stun" || s.id === "root")) dur *= 0.4;
    if (t.status.stealth && DEBUFFS.includes(s.id)) delete t.status.stealth;
    const cur = t.status[s.id];
    const sp = src ? 1 + src.stats.spellPower / 100 : 1;
    const dps = dpsBase * power * sp;
    if (cur) {
      cur.t = Math.max(cur.t, dur);
      if (s.id === "poison") { cur.power = Math.min(5, cur.power + 0.5 * power); cur.dps = dps * cur.power; }
      else { cur.power = Math.max(cur.power, power); cur.dps = Math.max(cur.dps, dps); }
    } else {
      t.status[s.id] = { t: dur, power, dps, src: src?.id ?? 0 };
      if (t === this.player && DEBUFFS.includes(s.id)) this.push({ type: "debuff", text: s.id });
    }
  }

  private reactions(t: Actor, spell: Spell, src: Actor | null): { mult: number; chainBonus: number } {
    let mult = 1; let chainBonus = 0;
    const tags = spell.tags; const has = (s: StatusId) => !!t.status[s];
    const cat = src?.mods.reaction ?? 1;
    const react = (text: string, color: string, m: number) => {
      mult *= 1 + (m - 1) * cat;
      this.stats.reactions++;
      this.fx.number(t.x, t.y + t.height + 0.9, t.z, text.toUpperCase() + "!", color, false, true);
      this.fx.burst(t.x, t.y + 1, t.z, color, 14, 6, 0.6, 0.2);
      this.push({ type: "reaction", text, color, x: t.x, y: t.y, z: t.z });
    };
    if (tags.includes("lightning") && has("wet")) { react("Electrocute", "#ffe94a", 1.5); chainBonus += 2; }
    if (tags.includes("ice") && has("wet") && !has("freeze") && t.freezeImmune <= 0) { delete t.status.wet; this.addStatus(t, { id: "freeze", dur: 2.4 }, src); react("Flash Freeze", "#9fe8ff", 1.15); }
    if (tags.includes("fire") && has("freeze")) { delete t.status.freeze; this.addStatus(t, { id: "wet", dur: 3 }, src); react("Melt", "#ff9a4a", 1.45); }
    else if (tags.includes("fire") && has("wet")) {
      delete t.status.wet; this.addStatus(t, { id: "blind", dur: 1.8 }, src); react("Vaporize", "#e8f0ff", 1.25);
      this.fx.ring(t.x, 0.1, t.z, "#e8f0ff", 0.5, 3.5, 0.5);
    }
    if (has("freeze") && tags.some((x) => ["earth", "sound", "metal", "crystal", "gravity"].includes(x))) { delete t.status.freeze; react("Shatter", "#bff6ff", 1.8); this.fx.burst(t.x, t.y + 1, t.z, "#bff6ff", 30, 9, 0.8, 0.2, 8); }
    if (tags.includes("wind") && (has("burn") || has("poison"))) {
      const which: StatusId = has("burn") ? "burn" : "poison";
      let spread = 0;
      for (const o of this.actors) if (o.alive && o !== t && o.team === t.team && Math.hypot(o.x - t.x, o.z - t.z) < 7 && !o.status[which]) { this.addStatus(o, { id: which, dur: 4 }, src); spread++; this.fx.arc(t.x, t.y + 1, t.z, o.x, o.y + 1, o.z, which === "burn" ? "#ff8a2a" : "#9be22b"); }
      if (spread) react(which === "burn" ? "Wildfire Spread" : "Toxic Spread", which === "burn" ? "#ff8a2a" : "#9be22b", 1.1);
    }
    if (tags.includes("light") && has("curse")) { delete t.status.curse; react("Purify", "#fff3a8", 1.45); }
    if (tags.includes("metal") && has("shock")) react("Conduct", "#c0d0ff", 1.3);
    if (tags.includes("poison") && has("burn")) react("Toxic Fumes", "#c8e04a", 1.25);
    if (tags.includes("earth") && has("wet")) react("Mudslide", "#a07a4a", 1.15);
    return { mult, chainBonus };
  }

  /** Apply a spell hit to a target (damage + statuses + reactions + knockback + chain). */
  strike(src: Actor | null, t: Actor, spell: Spell, mult: number, o: { dx?: number; dz?: number; knock?: number; pull?: { x: number; z: number; s: number }; noChain?: boolean; dot?: boolean } = {}): number {
    if (!t.alive) return 0;
    const re = this.reactions(t, spell, src);
    let raw = this.damageOf(src, spell, mult) * re.mult;
    let crit = false;
    if (src && (src.kind === "player" || src.kind === "bot") && Math.random() * 100 < src.stats.critChance) { crit = true; raw *= src.stats.critDamage / 100; }
    const dealt = this.hurt(t, raw, src, spell, { crit, dx: o.dx, dz: o.dz });
    if (!t.alive && !t.status) return dealt;
    const dm = src ? (src.elem[spell.tags[0]]?.status ?? 1) : 1;
    const dpsBase = src ? (src.kind === "enemy" || src.kind === "boss" ? src.baseDmg * 0.35 : 6 + src.stats.attack * 0.5) : 6;
    for (const s of spell.status) this.addStatus(t, s, src, dm, dpsBase);
    const kn = o.knock ?? spell.knockback;
    if (kn > 0 && o.dx !== undefined && o.dz !== undefined) this.knock(t, o.dx * kn, o.dz * kn);
    if (o.pull) { const dx = o.pull.x - t.x, dz = o.pull.z - t.z; const l = Math.hypot(dx, dz) || 1; this.knock(t, (dx / l) * o.pull.s, (dz / l) * o.pull.s); }
    const ch = spell.chain + re.chainBonus;
    if (ch > 0 && !o.noChain && t.alive) this.chainFrom(src, t, spell, mult, ch);
    return dealt;
  }

  knock(t: Actor, vx: number, vz: number) {
    const res = t.kind === "boss" ? 0.12 : t.def?.archetype === "brute" ? 0.35 : t.def?.archetype === "knight" ? 0.6 : 1;
    if (t.status.freeze) return;
    t.kx += vx * res; t.kz += vz * res;
  }

  chainFrom(src: Actor | null, from: Actor, spell: Spell, mult: number, n: number) {
    const hit = [from.id]; let cur = from;
    for (let i = 0; i < n; i++) {
      let best: Actor | null = null; let bd = 11;
      for (const o of this.actors) {
        if (!o.alive || hit.includes(o.id) || (src && o.team === src.team && o.team !== -1)) continue;
        const d = Math.hypot(o.x - cur.x, o.z - cur.z) - (o.status.wet ? 4 : 0);
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) break;
      hit.push(best.id);
      this.fx.arc(cur.x, cur.y + cur.height * 0.6, cur.z, best.x, best.y + best.height * 0.6, best.z, spell.color);
      this.strike(src, best, spell, mult * 0.7, { noChain: true });
      cur = best;
    }
  }

  hurt(t: Actor, raw: number, src: Actor | null, spell: Spell | null, o: { crit?: boolean; dx?: number; dz?: number; dot?: boolean } = {}): number {
    if (!t.alive) return 0;
    if (t.invuln > 0 && !o.dot) return 0;
    let d = raw;
    const tags = spell?.tags ?? [];
    const def = t.stats.defense * (t.status.armorBreak ? 0.4 : 1);
    d *= BALANCE.defenseConstant / (BALANCE.defenseConstant + def);
    d *= t.mods.dmgTaken;
    if (t === this.player) d *= this.opts.modifiers?.dmgTaken ?? 1;
    if (t.status.marked) d *= 1.25;
    if (t.status.freeze) d *= 1.15;
    if (t.def) for (const tag of tags) { if (t.def.weakness?.includes(tag)) d *= 1.3; if (t.def.resist?.includes(tag)) d *= 0.65; }
    if (t.def?.archetype === "knight" && t.blocking && o.dx !== undefined && !t.status.armorBreak) {
      const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw);
      if (-(o.dx ?? 0) * fx - (o.dz ?? 0) * fz > 0.3) { d *= 0.2; this.fx.burst(t.x + fx, t.y + 1.2, t.z + fz, "#cfd8e6", 6, 4, 0.3, 0.15); this.push({ type: "block", x: t.x, y: t.y, z: t.z }); }
    }
    if (t === this.player && t.blocking && !o.dot) {
      const cost = d * 0.5;
      if (t.mana >= cost) { t.mana -= cost; d *= 0.25; this.push({ type: "block", x: t.x, y: t.y, z: t.z }); this.fx.ring(t.x, t.y + 1, t.z, "#9fd0ff", 0.6, 1.8, 0.25); }
      else { t.mana = 0; t.blocking = false; t.hitT = 0.5; }
    }
    // absorb shield
    if (t.absorb > 0) {
      const a = Math.min(t.absorb, d); t.absorb -= a; d -= a;
      if (a > 0) this.fx.burst(t.x, t.y + t.height * 0.6, t.z, t.shieldColor, 5, 3, 0.3, 0.12);
      if (t.absorb <= 0) { t.absorbT = 0; this.fx.ring(t.x, t.y + 1, t.z, t.shieldColor, 1, 3.5, 0.4); }
    }
    if (d <= 0.01) return 0;
    t.hp -= d;
    t.flash = 0.12;
    if (!o.dot) t.hitT = Math.max(t.hitT, t.kind === "boss" || t.def?.archetype === "brute" ? 0 : 0.18);
    t.lastAttacker = src?.id ?? t.lastAttacker;
    if (src && t.ai.target === 0 && t.team === 1) t.ai.target = src.id;
    if (src) {
      src.damageDealt += d;
      if (src === this.player) { this.stats.damage += d; }
      if (src.kind === "player") src.ult = Math.min(BALANCE.ultimateMax, src.ult + d * BALANCE.ultimatePerDamage * src.mods.ultGain);
      const lf = (spell?.leech ?? 0) + src.mods.leech;
      if (lf > 0 && src.alive) this.heal(src, d * lf);
      if (src === this.player && spell) for (const tg of spell.tags) this.mastery[tg] = (this.mastery[tg] ?? 0) + Math.max(0.2, d * 0.04);
    }
    if (t === this.player) { t.ult = Math.min(BALANCE.ultimateMax, t.ult + d * 0.12); this.shake = Math.max(this.shake, Math.min(0.8, d / 40)); this.push({ type: "playerHurt", num: d, x: t.x, y: t.y, z: t.z }); }
    if (!o.dot && (src === this.player || t === this.player || t.kind === "boss")) {
      this.fx.number(t.x + rnd(-0.3, 0.3), t.y + t.height + 0.3, t.z, String(Math.round(d)), o.crit ? "#ffd24a" : t === this.player ? "#ff6b6b" : "#ffffff", !!o.crit);
    }
    if (!o.dot) { this.push({ type: "hit", x: t.x, y: t.y + t.height * 0.6, z: t.z, color: spell?.color, crit: o.crit, num: d, actor: t }); if (spell) this.fx.burst(t.x, t.y + t.height * 0.6, t.z, spell.color, o.crit ? 14 : 7, 5, 0.4, 0.16); }
    if (t.hp <= 0) this.kill(t, src, spell);
    return d;
  }

  kill(t: Actor, src: Actor | null, spell: Spell | null) {
    t.hp = 0; t.alive = false; t.deadT = 0; t.deaths++;
    if (t.kind === "bot" || t.kind === "player") t.respawnT = 3.2;
    t.status = {};
    const killer = src ?? this.actorById(t.lastAttacker) ?? null;
    if (killer && killer !== t) killer.kills++;
    this.fx.burst(t.x, t.y + t.height * 0.5, t.z, t.color, 34, 9, 0.9, 0.3, 6, 3);
    this.fx.ring(t.x, t.y + 0.1, t.z, t.color, 0.5, 3.5, 0.5);
    this.push({ type: "kill", actor: t, x: t.x, y: t.y, z: t.z, color: t.color });
    if (t.kind === "player") { this.stats.deaths++; this.shake = 1; this.push({ type: "death", actor: t }); }
    if (killer === this.player && t.kind !== "player") {
      this.stats.kills++;
      if (t.elite) this.stats.eliteKills++;
      const p = this.player;
      p.ult = Math.min(100, p.ult + 5);
      if (p.mods.killMana) p.mana = Math.min(p.maxMana, p.mana + p.mods.killMana);
      if (t.def) { this.stats.xp += t.def.xp * (t.elite ? 2.2 : 1) * this.difficulty; this.stats.gold += t.def.gold * (t.elite ? 2 : 1); }
      if (t.boss) { this.stats.xp += t.boss.xp; this.stats.gold += t.boss.gold; }
      // drop: mana orb
      p.mana = Math.min(p.maxMana, p.mana + 6);
    }
    if (t.affix === "explosive") {
      const boom = mkSpell({ id: "affix.explode", name: "Volatile", kind: "nova", color: t.color, tags: [t.element], damage: 1.6, radius: 5 });
      this.areaHit(boom, t, t.x, t.y, t.z, 5, 1, { noHeal: true });
      this.fx.burst(t.x, 1, t.z, t.color, 30, 10, 0.7, 0.3);
    }
    if (t.kind === "bot" || t.kind === "player") { if (t.team in this.score && killer && killer.team !== t.team) this.score[killer.team] = (this.score[killer.team] ?? 0) + 1; }
    this.director?.onKill(t, killer);
  }

  areaHit(spell: Spell, owner: Actor | null, x: number, y: number, z: number, radius: number, mult: number, o: { noHeal?: boolean; knock?: number; pull?: number } = {}) {
    const team = owner ? owner.team : -1;
    let hits = 0;
    for (const a of this.actors) {
      if (!a.alive) continue;
      const dx = a.x - x, dz = a.z - z;
      const d = Math.hypot(dx, dz);
      if (d > radius + a.radius) continue;
      if (Math.abs(a.y + a.height * 0.5 - y) > Math.max(radius, 3) + 2 && !a.flying) continue;
      if (team !== -1 && a.team === team) {
        if (!o.noHeal) { if (spell.heal > 0) this.heal(a, spell.heal * (owner ? 1 + owner.stats.spellPower / 100 : 1)); if (spell.cleanse) this.cleanse(a); }
        continue;
      }
      const fall = 1 - 0.35 * Math.min(1, d / radius);
      const l = d || 1;
      this.strike(owner, a, spell, mult * fall, { dx: dx / l, dz: dz / l, knock: o.knock ?? spell.knockback, pull: (o.pull ?? spell.pull) > 0 ? { x, z, s: o.pull ?? spell.pull } : undefined });
      hits++;
    }
    // destructible props
    for (const ob of this.obstacles) {
      if (ob.hp === undefined) continue;
      if (Math.hypot(ob.x - x, ob.z - z) < radius + ob.r) this.damageProp(ob, spell.damage * 12 * mult, spell);
    }
    return hits;
  }

  damageProp(ob: Obstacle, d: number, spell: Spell) {
    if (ob.hp === undefined) return;
    const mul = spell.tags.includes("fire") && (ob.kind === "tree" || ob.kind === "spire" || ob.kind === "mushroom") ? 3 : 1;
    ob.hp -= d * mul;
    if (ob.hp <= 0) {
      this.fx.burst(ob.x, ob.h * 0.5, ob.z, this.arena.propColor2, 30, 8, 0.9, 0.3, 8);
      this.fx.ring(ob.x, 0.1, ob.z, this.arena.propColor, 0.5, ob.r * 3, 0.4);
      this.obstacles = this.obstacles.filter((x) => x !== ob);
      this.push({ type: "propBreak", x: ob.x, y: 1, z: ob.z });
      this.player.mana = Math.min(this.player.maxMana, this.player.mana + 4);
    }
  }

  // ───────────── casting ─────────────
  cdMult(a: Actor, fusion: boolean) { return (1 - a.stats.cdr / 100) * a.mods.cdMult * (fusion ? a.mods.fusionCd : 1); }
  costOf(a: Actor, s: Spell, fusion: boolean) {
    let c = s.cost;
    if (a.kind === "player") { let m = 0, n = 0; for (const t of s.tags) { m += a.elem[t]?.cost ?? 1; n++; } c *= n ? m / n : 1; if (fusion) c *= a.mods.fusionCost; }
    return c;
  }

  restrictionFor(spell: Spell, fusion: boolean): string {
    const r = this.opts.restrict; if (!r) return "";
    if (r.allowedTags && !spell.tags.every((t) => r.allowedTags!.includes(t))) return `Trial: only ${r.allowedTags.join(" / ")} spells`;
    if (r.fusionOnly && !fusion && spell.tags.length < 2) return "Trial: only fusion spells";
    return "";
  }

  canAct(a: Actor) { return a.alive && !a.status.freeze && !a.status.stun && !a.status.shock; }

  tryCast(a: Actor, spell: Spell, o: { fusion?: boolean; mult?: number; free?: boolean; silent?: boolean } = {}): boolean {
    if (!this.canAct(a)) return false;
    const key = spell.id;
    if ((a.cds[key] ?? 0) > 0) { if (a === this.player && !o.silent) this.push({ type: "fizzle", text: "On cooldown" }); return false; }
    const isUlt = spell.ultimate && a.kind === "player";
    if (isUlt && a.ult < BALANCE.ultimateMax) { if (!o.silent) this.push({ type: "fizzle", text: "Ultimate not ready" }); return false; }
    const cost = o.free ? 0 : this.costOf(a, spell, !!o.fusion);
    if (a.mana < cost) { if (a === this.player && !o.silent) this.push({ type: "fizzle", text: "Not enough mana" }); return false; }
    if (a === this.player) { const msg = this.restrictionFor(spell, !!o.fusion); if (msg) { this.push({ type: "fizzle", text: msg }); return false; } }
    a.mana -= cost;
    a.cds[key] = spell.cd * this.cdMult(a, !!o.fusion);
    if (isUlt) { a.ult = 0; if (a === this.player) { this.stats.ultimates++; this.shake = 0.9; this.flashScreen = 0.5; this.flashColor = spell.color; this.push({ type: "ultimate", spell }); } }
    this.castSpell(a, spell, o.mult ?? 1);
    return true;
  }

  castSpell(a: Actor, spell: Spell, mult = 1) {
    let aim: V3;
    if (a === this.player) aim = this.computeAim();
    else {
      const tg = this.actorById(a.ai.target);
      if (tg && tg.alive) {
        const dist = Math.hypot(tg.x - a.x, tg.z - a.z); const lead = Math.min(0.9, dist / Math.max(12, spell.speed)) * (a.kind === "bot" ? 0.8 : 0.55);
        aim = { x: tg.x + tg.vx * lead, y: tg.y + tg.height * 0.55, z: tg.z + tg.vz * lead };
      } else aim = { x: a.x + a.aimX * 20, y: a.y + 1, z: a.z + a.aimZ * 20 };
    }
    const m = this.muzzle(a);
    let dx = aim.x - m.x, dy = aim.y - m.y, dz = aim.z - m.z;
    let l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    if (a.status.blind && a.kind !== "player") { const j = rnd(-0.5, 0.5); const c = Math.cos(j), s = Math.sin(j); const nx = dx * c - dz * s; dz = dx * s + dz * c; dx = nx; }
    a.aimX = dx; a.aimZ = dz; a.aimY = dy;
    const hl = Math.hypot(dx, dz) || 1;
    a.yaw = Math.atan2(dx, dz);
    a.castT = 0.35; a.castSlot = spell.kind;
    if (a.status.stealth) delete a.status.stealth;
    if (a === this.player) this.stats.casts++;
    this.push({ type: "cast", spell, actor: a, x: a.x, y: a.y, z: a.z });
    const el = spell.color;
    switch (spell.kind) {
      case "bolt": {
        const n = Math.max(1, spell.count);
        for (let i = 0; i < n; i++) {
          let ang = 0;
          if (n > 1) ang = spell.spread >= 359 ? (i / n) * Math.PI * 2 : ((i / (n - 1)) - 0.5) * (spell.spread * Math.PI) / 180;
          else if (spell.spread > 0) ang = rnd(-0.5, 0.5) * spell.spread * Math.PI / 180;
          else if (a.kind !== "player") ang = rnd(-0.04, 0.04) * (1.6 - (a.ai.ability <= 1 ? a.ai.ability : 0.6));
          const c = Math.cos(ang), s = Math.sin(ang);
          const vx = (dx / hl) * c - (dz / hl) * s, vz = (dx / hl) * s + (dz / hl) * c;
          const horiz = spell.spread >= 359 ? 1 : hl;
          this.spawnProjectile(a, spell, m.x, m.y, m.z, vx * horiz, dy * (spell.spread >= 359 ? 0 : 1), vz * horiz, mult);
        }
        break;
      }
      case "lob": {
        const dist = Math.min(Math.hypot(aim.x - a.x, aim.z - a.z), spell.range);
        const dirx = (aim.x - a.x), dirz = (aim.z - a.z); const dl = Math.hypot(dirx, dirz) || 1;
        const sp = Math.max(8, spell.speed);
        const tt = Math.max(0.3, dist / sp);
        const g = spell.arc || 8;
        const tgtY = a.kind === "player" ? Math.max(0, aim.y - 0.6) : 0.5;
        const vy = (tgtY - m.y) / tt + 0.5 * g * tt;
        this.spawnProjectile(a, spell, m.x, m.y, m.z, (dirx / dl) * (dist / tt) / sp, vy / sp, (dirz / dl) * (dist / tt) / sp, mult, sp);
        break;
      }
      case "beam": {
        this.beams.push({ id: this.nextId++, alive: true, owner: a.id, spell, t: spell.duration, tickT: 0, ox: m.x, oy: m.y, oz: m.z, dx, dy, dz, len: spell.range });
        a.beamT = spell.duration;
        break;
      }
      case "nova": {
        this.fx.ring(a.x, a.y + 0.2, a.z, el, 0.6, spell.radius, 0.5);
        this.fx.ring(a.x, a.y + 0.3, a.z, spell.color2, 0.3, spell.radius * 0.7, 0.4);
        this.fx.burst(a.x, a.y + 1, a.z, el, 50, spell.radius * 1.6, 0.7, 0.3);
        this.areaHit(spell, a, a.x, a.y, a.z, spell.radius, mult);
        if (spell.heal > 0) this.heal(a, spell.heal * (1 + a.stats.spellPower / 100) * (a.mods.dmg > 0 ? 1 : 1));
        if (spell.cleanse) this.cleanse(a);
        if (spell.shield > 0) this.giveShield(a, spell);
        if (spell.deflect) this.deflectProjectiles(a.x, a.z, spell.radius, a.team);
        this.shake = Math.max(this.shake, spell.ultimate ? 1 : 0.25);
        break;
      }
      case "cone": {
        const half = (spell.spread * Math.PI) / 180;
        this.fx.ring(a.x + dx * 3, a.y + 1, a.z + dz * 3, el, 0.5, spell.range * 0.5, 0.35);
        for (let i = 0; i < 40 * this.fx.quality; i++) {
          const ang = rnd(-half, half); const c = Math.cos(ang), s = Math.sin(ang);
          const vx = (dx / hl) * c - (dz / hl) * s, vz = (dx / hl) * s + (dz / hl) * c; const sp = rnd(spell.range * 0.8, spell.range * 1.8);
          this.fx.particles.spawn(m.x, m.y, m.z, vx * sp, rnd(-1, 2), vz * sp, [parseInt(el.slice(1, 3), 16) / 255 || 1, parseInt(el.slice(3, 5), 16) / 255 || 1, parseInt(el.slice(5, 7), 16) / 255 || 1], 0.5, 0.3);
        }
        for (const t of this.actors) {
          if (!t.alive || t.team === a.team) continue;
          const tx = t.x - a.x, tz = t.z - a.z; const d = Math.hypot(tx, tz);
          if (d > spell.range + t.radius) continue;
          const dot = (tx * dx + tz * dz) / (d * hl || 1);
          if (Math.acos(clamp(dot, -1, 1)) <= half) this.strike(a, t, spell, mult, { dx: tx / (d || 1), dz: tz / (d || 1) });
        }
        this.shake = Math.max(this.shake, 0.2);
        break;
      }
      case "shield": this.giveShield(a, spell); break;
      case "trap":
      case "zone": {
        let px = aim.x, pz = aim.z;
        const follow = spell.range <= 1;
        if (follow) { px = a.x; pz = a.z; }
        else { const dd = Math.hypot(px - a.x, pz - a.z); if (dd > spell.range) { px = a.x + ((px - a.x) / dd) * spell.range; pz = a.z + ((pz - a.z) / dd) * spell.range; } }
        const lim = this.arena.radius - 1; const pr = Math.hypot(px, pz); if (pr > lim) { px = (px / pr) * lim; pz = (pz / pr) * lim; }
        this.addZone(a, spell, px, pz, mult, follow);
        break;
      }
      case "dash": this.startDash(a, spell, dx, dz, hl); break;
      case "wall": {
        let px = aim.x, pz = aim.z; const dd = Math.hypot(px - a.x, pz - a.z);
        if (dd > spell.range) { px = a.x + ((px - a.x) / dd) * spell.range; pz = a.z + ((pz - a.z) / dd) * spell.range; }
        if (dd < 4) { px = a.x + (dx / hl) * 4; pz = a.z + (dz / hl) * 4; }
        const nx = -dz / hl, nz = dx / hl; const n = Math.max(1, spell.count);
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * spell.radius * 1.5;
          const wx = px + nx * off, wz = pz + nz * off;
          this.obstacles.push({ x: wx, z: wz, r: spell.radius, h: 3.2, kind: "rock", hp: spell.shield * (1 + a.stats.spellPower / 200), ttl: spell.duration, team: a.team, reflect: spell.reflect, id: this.nextId++, color: spell.color, solid: true });
          this.fx.burst(wx, 0.5, wz, spell.color, 14, 6, 0.6, 0.25, 6, 3);
        }
        this.fx.ring(px, 0.1, pz, el, 0.5, n * spell.radius, 0.5);
        this.shake = Math.max(this.shake, 0.3);
        break;
      }
      case "summon": this.summon(a, spell, mult); break;
    }
    for (const s of spell.selfStatus) this.addStatus(a, s, a);
    if (spell.rewind && a.history.length) {
      const h = a.history[0];
      this.fx.burst(a.x, a.y + 1, a.z, el, 30, 8, 0.6, 0.25);
      a.x = h.x; a.y = h.y; a.z = h.z; a.hp = Math.max(a.hp, Math.min(a.maxHp, h.hp)); a.vx = a.vz = 0;
      this.fx.burst(a.x, a.y + 1, a.z, el, 30, 8, 0.6, 0.25);
      this.fx.ring(a.x, a.y + 0.2, a.z, el, 0.5, 4, 0.5);
    }
    if (spell.heal > 0 && spell.kind === "shield") this.heal(a, spell.heal * (1 + a.stats.spellPower / 100));
    if (spell.cleanse && spell.kind === "shield") this.cleanse(a);
    // mastery gain for player casts
    if (a === this.player) for (const tg of spell.tags) this.mastery[tg] = (this.mastery[tg] ?? 0) + (spell.ultimate ? 6 : spell.cost > 15 ? 2.5 : 0.4);
  }

  giveShield(a: Actor, spell: Spell) {
    if (spell.shield > 0) { a.absorb = Math.max(a.absorb, spell.shield * (1 + a.stats.spellPower / 150)); a.absorbT = spell.duration; a.shieldColor = spell.color; a.shieldRadius = Math.max(a.radius + 0.9, spell.radius * 0.6); a.shieldReflect = spell.reflect; }
    if (spell.tick > 0 && spell.damage > 0 && spell.duration > 0) a.aura = { spell, t: spell.duration, tickT: 0 };
    this.fx.ring(a.x, a.y + 0.2, a.z, spell.color, 0.5, 3, 0.4);
    this.fx.burst(a.x, a.y + 1, a.z, spell.color, 20, 5, 0.6, 0.2);
  }

  deflectProjectiles(x: number, z: number, r: number, team: number) {
    for (const p of this.projectiles) if (p.alive && p.team !== team && Math.hypot(p.x - x, p.z - z) < r) { p.alive = false; this.fx.burst(p.x, p.y, p.z, p.spell.color, 8, 4, 0.3, 0.15); }
  }

  startDash(a: Actor, spell: Spell, dx: number, dz: number, hl: number) {
    let ux = dx / hl, uz = dz / hl;
    if (a === this.player && (this.input.ax || this.input.az)) { const f = this.moveDir(); ux = f.x; uz = f.z; }
    if (spell.blink) {
      this.fx.burst(a.x, a.y + 1, a.z, spell.color, 30, 8, 0.6, 0.25);
      if (spell.damage > 0) this.areaHit(spell, a, a.x, a.y, a.z, spell.radius, 1);
      let nx = a.x + ux * spell.dashDist, nz = a.z + uz * spell.dashDist;
      const lim = this.arena.radius - a.radius - 0.5; const r = Math.hypot(nx, nz); if (r > lim) { nx = (nx / r) * lim; nz = (nz / r) * lim; }
      for (const ob of this.obstacles) if (ob.solid !== false && Math.hypot(nx - ob.x, nz - ob.z) < ob.r + a.radius) { const d = Math.hypot(nx - ob.x, nz - ob.z) || 1; nx = ob.x + ((nx - ob.x) / d) * (ob.r + a.radius + 0.1); nz = ob.z + ((nz - ob.z) / d) * (ob.r + a.radius + 0.1); }
      a.x = nx; a.z = nz;
      this.fx.burst(a.x, a.y + 1, a.z, spell.color, 30, 8, 0.6, 0.25);
      this.fx.ring(a.x, a.y + 0.2, a.z, spell.color, 0.4, 3, 0.4);
    } else {
      a.dashT = 0.28; a.dashX = ux; a.dashZ = uz; a.dashSpeed = spell.dashDist / 0.28; a.dashSpell = spell; a.dashHit = []; a.invuln = Math.max(a.invuln, 0.3);
    }
    a.yaw = Math.atan2(ux, uz);
  }

  addZone(a: Actor | null, spell: Spell, x: number, z: number, mult: number, follow = false) {
    const mode: Zone["mode"] = spell.kind === "trap" ? "trap" : "dot";
    this.zones.push({
      id: this.nextId++, alive: true, mode, owner: a?.id ?? 0, team: a ? a.team : -1, spell, x, y: 0, z,
      radius: spell.radius, t: spell.duration || 0.5, maxT: spell.duration || 0.5, tickT: 0, follow, armed: mode === "trap" ? 0.7 : 0, mult, strike: spell.rain ? spell.size : 0,
    });
    this.fx.ring(x, 0.1, z, spell.color, 0.5, spell.radius, 0.5);
    if (spell.ultimate || spell.radius > 12) this.shake = Math.max(this.shake, 0.6);
  }

  telegraph(owner: Actor | null, spell: Spell, x: number, z: number, radius: number, delay: number, mult: number) {
    this.zones.push({ id: this.nextId++, alive: true, mode: "telegraph", owner: owner?.id ?? 0, team: owner ? owner.team : -1, spell, x, y: 0, z, radius, t: delay, maxT: delay, tickT: 0, follow: false, armed: 0, mult, strike: 0 });
  }

  summon(a: Actor, spell: Spell, mult: number) {
    const n = Math.max(1, spell.count);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + a.yaw;
      const tre = spell.summon === "treant";
      const s = this.blank(tre ? "Treant" : spell.summon === "stormcore" ? "Tempest Core" : "Shade", a.team, "summon", { ...a.stats, maxHp: tre ? 260 : 70, moveSpeed: 0 });
      s.element = spell.tags[0]; s.color = spell.color; s.color2 = spell.color2; s.shape = spell.summon || "shade";
      s.x = a.x + Math.cos(ang) * 2.2; s.z = a.z + Math.sin(ang) * 2.2; s.y = spell.summon === "stormcore" ? 2.8 : 0; s.flying = spell.summon !== "treant";
      s.radius = tre ? 1.2 : 0.6; s.height = tre ? 4 : 1.6; s.scale = tre ? 1.1 : 1;
      s.life = spell.duration; s.owner = a.id; s.mods = a.mods; s.elem = a.elem; s.baseDmg = 0;
      const atk = mkSpell({ id: `${spell.id}.sum`, name: spell.name, kind: "bolt", color: spell.color, color2: spell.color2, tags: spell.tags, damage: Math.max(0.5, spell.damage * (tre ? 0.7 : 0.55)) * mult, speed: 36, cd: tre ? 1.3 : 0.9, chain: spell.chain, status: spell.status.map((x) => ({ ...x, dur: Math.min(x.dur, 2.5) })), homing: 0.2, size: tre ? 0.5 : 0.3 });
      s.spells = [{ key: atk.id, spell: atk }];
      s.ai.state = "turret";
      this.actors.push(s);
      this.fx.burst(s.x, s.y + 1, s.z, spell.color, 24, 6, 0.7, 0.25);
      this.fx.ring(s.x, 0.1, s.z, spell.color, 0.4, 3, 0.5);
    }
    if (spell.radius > 0 && spell.damage > 0 && spell.status.length) this.areaHit(spell, a, a.x, a.y, a.z, spell.radius, 0.6, { noHeal: true });
    if (spell.radius > 0) this.fx.ring(a.x, 0.1, a.z, spell.color, 0.5, spell.radius, 0.6);
  }

  spawnProjectile(a: Actor | null, spell: Spell, x: number, y: number, z: number, dx: number, dy: number, dz: number, mult: number, speedOverride?: number) {
    let p = this.projectiles.find((q) => !q.alive);
    if (!p) { if (this.projectiles.length >= 500) return; p = { id: 0, alive: false, spell, owner: 0, team: 0, x, y, z, vx: 0, vy: 0, vz: 0, life: 0, size: 0, mult: 1, pierce: 0, bounce: 0, hit: [], traveled: 0, trailT: 0, ts: 1, enemyDmg: 0 }; this.projectiles.push(p); }
    const sp = speedOverride ?? spell.speed * (a && a.kind !== "player" && a.kind !== "bot" && spell.speed > 40 ? 0.7 : 1);
    p.id = this.nextId++; p.alive = true; p.spell = spell; p.owner = a?.id ?? 0; p.team = a ? a.team : -1;
    p.x = x; p.y = y; p.z = z; p.vx = dx * sp; p.vy = dy * sp; p.vz = dz * sp;
    p.life = Math.max(0.2, spell.range / Math.max(1, sp)) * (spell.bounce > 0 ? 1.5 : 1); p.size = spell.size; p.mult = mult; p.pierce = spell.pierce; p.bounce = spell.bounce; p.hit.length = 0; p.traveled = 0; p.trailT = 0; p.ts = 1; p.enemyDmg = 0;
    if (a === this.player && spell.size > 0.3) p.size = spell.size;
  }

  moveDir(): { x: number; z: number } {
    const i = this.input; const sy = Math.sin(i.yaw), cy = Math.cos(i.yaw);
    let x = -sy * i.az + cy * i.ax, z = -cy * i.az - sy * i.ax; const l = Math.hypot(x, z);
    if (l > 0) { x /= l; z /= l; }
    return { x, z };
  }

  // ───────────── update ─────────────
  update(dtRaw: number) {
    const dt = Math.min(0.05, dtRaw);
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.flashScreen = Math.max(0, this.flashScreen - dt * 1.8);
    if (!this.over) {
      this.updatePlayerControl(dt);
      for (let i = 0; i < this.actors.length; i++) this.updateActor(this.actors[i], dt);
      this.updateProjectiles(dt);
      this.updateZones(dt);
      this.updateBeams(dt);
      this.updateHazards(dt);
      this.separate();
      for (const o of this.obstacles) if (o.ttl !== undefined) { o.ttl -= dt; if (o.ttl <= 0) { this.fx.burst(o.x, 1, o.z, o.color ?? "#fff", 10, 4, 0.5, 0.2); o.hp = -1; } }
      this.obstacles = this.obstacles.filter((o) => !(o.ttl !== undefined && o.ttl <= 0));
      for (let i = this.actors.length - 1; i >= 1; i--) {
        const a = this.actors[i];
        if (!a.alive) { a.deadT += dt; if (a.deadT > (a.kind === "boss" ? 2.5 : 1.2) && a.kind !== "bot") this.actors.splice(i, 1); }
      }
      this.director?.update(dt);
    }
    this.fx.update(dt);
  }

  private updatePlayerControl(dt: number) {
    const p = this.player; const inp = this.input;
    if (!p.alive) { inp.jump = inp.dodge = inp.aoe = inp.utility = inp.ultimate = inp.fusion = inp.lock = false; inp.select = -1; inp.cycle = 0; return; }
    if (inp.select >= 0) {
      if (inp.fuseHold || inp.setSecondary >= 0) { const el = p.slots[inp.select]; if (el) { p.secondary = el; this.push({ type: "secondary", element: el }); } }
      else if (p.slots[inp.select]) { p.active = inp.select; p.element = p.slots[inp.select]!; this.push({ type: "select", element: p.element }); }
      inp.select = -1;
    }
    if (inp.cycle) {
      const list = p.slots.filter((s): s is string => !!s);
      if (list.length) { let idx = list.indexOf(p.secondary); idx = (idx + (inp.cycle > 0 ? 1 : -1) + list.length) % list.length; if (list[idx] === p.slots[p.active] && list.length > 1) idx = (idx + (inp.cycle > 0 ? 1 : -1) + list.length) % list.length; p.secondary = list[idx]; this.push({ type: "secondary", element: p.secondary }); }
      inp.cycle = 0;
    }
    if (inp.lock) {
      inp.lock = false;
      if (this.lockTarget) this.lockTarget = 0;
      else { const t = this.softTarget(); if (t) { this.lockTarget = t.id; this.push({ type: "msg", text: `Locked on: ${t.name}` }); } }
    }
    const aim = this.computeAim();
    const m = this.muzzle(p);
    let ax = aim.x - p.x, az = aim.z - p.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    p.aimX = ax; p.aimZ = az; p.aimY = (aim.y - m.y) / (Math.hypot(aim.x - m.x, aim.y - m.y, aim.z - m.z) || 1);
    // movement intent
    const mv = this.moveDir();
    let speed = p.stats.moveSpeed * (inp.sprint && (inp.ax || inp.az) ? 1.55 : 1) * (p.blocking ? 0.5 : 1) * (p.beamT > 0 ? 0.55 : 1);
    if (p.status.slow) speed *= 0.55 / Math.max(1, p.status.slow.power * 0.5);
    if (p.status.haste) speed *= 1.25;
    p.wx = mv.x * speed; p.wz = mv.z * speed;
    if (inp.jump) { inp.jump = false; if (p.onGround && this.canMove(p)) { p.vy = 11.5; p.onGround = false; this.push({ type: "jump" }); } }
    p.blocking = inp.block && p.mana > 1 && this.canAct(p);
    if (p.blocking) p.mana = Math.max(0, p.mana - 4 * dt);
    if (inp.dodge) {
      inp.dodge = false;
      if (p.dodgeCd <= 0 && this.canMove(p)) {
        const d = mv.x || mv.z ? mv : { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
        p.dodgeT = 0.32; p.dodgeCd = 0.85 * (1 - p.stats.cdr / 200); p.dashT = 0.32; p.dashX = d.x; p.dashZ = d.z; p.dashSpeed = 22; p.dashSpell = undefined; p.invuln = Math.max(p.invuln, 0.34);
        this.stats.dodges++; this.push({ type: "dodge" });
        this.fx.burst(p.x, p.y + 0.8, p.z, "#cfe8ff", 10, 4, 0.4, 0.15);
      }
    }
    const el = this.elementOf(p);
    // face aim while casting / holding fire
    if (inp.primary || inp.alt || p.castT > 0) p.yaw = this.lerpAngle(p.yaw, Math.atan2(ax, az), Math.min(1, dt * 16));
    else if (mv.x || mv.z) p.yaw = this.lerpAngle(p.yaw, Math.atan2(mv.x, mv.z), Math.min(1, dt * 12));
    if (this.canAct(p) && !p.blocking) {
      if (inp.primary) this.tryCast(p, el.kit.primary, { silent: true });
      const alt = el.kit.alt;
      if (alt.charge > 0) {
        if (inp.alt) { p.chargeT = Math.min(alt.charge, p.chargeT + dt); }
        else if (p.chargeT > 0) { const r = p.chargeT / alt.charge; p.chargeT = 0; this.tryCast(p, alt, { mult: 0.7 + 0.9 * r }); }
      } else if (inp.alt) this.tryCast(p, alt);
      if (inp.aoe) { inp.aoe = false; this.tryCast(p, el.kit.aoe); }
      if (inp.utility) { inp.utility = false; this.tryCast(p, el.kit.utility); }
      if (inp.ultimate) { inp.ultimate = false; this.tryCast(p, el.kit.ultimate); }
      if (inp.fusion) { inp.fusion = false; this.fuse(); }
    } else { inp.aoe = inp.utility = inp.ultimate = inp.fusion = false; p.chargeT = 0; }
  }

  canMove(a: Actor) { return a.alive && !a.status.freeze && !a.status.stun && !a.status.shock && !a.status.root; }

  /** Live fusion: resolve the currently selected pair via the data-driven engine. */
  fuse() {
    const p = this.player;
    const a = p.slots[p.active]; const b = p.secondary;
    if (!a || !b || a === b) { this.push({ type: "fizzle", text: "Select two different elements (wheel / X changes the second)" }); return; }
    const res = this.engine.resolve(a, b, this.knowledge());
    const an = this.engine.get(a)!, bn = this.engine.get(b)!;
    const pk = [a, b].sort().join("+");
    if (res.status === "invalid") {
      this.tested[pk] = "invalid";
      p.mana = Math.max(0, p.mana - 6);
      this.fx.burst(p.x + p.aimX, p.y + 1.4, p.z + p.aimZ, "#888888", 14, 3, 0.5, 0.16);
      this.push({ type: "fusionFail", text: `${an.name} + ${bn.name}: no reaction`, element: "none" });
      return;
    }
    if (res.status === "unowned") { this.push({ type: "fizzle", text: "Element not unlocked" }); return; }
    if (res.status === "locked") {
      this.tested[pk] = "locked";
      p.mana = Math.max(0, p.mana - 6);
      this.fx.burst(p.x + p.aimX, p.y + 1.4, p.z + p.aimZ, "#ffb84a", 18, 4, 0.6, 0.18);
      this.push({ type: "fusionLocked", text: `${an.name} + ${bn.name} resonate... but you lack: ${res.missing.join(", ")}`, missing: res.missing });
      return;
    }
    const spell = res.recipe.signature;
    if (!this.tryCast(p, spell, { fusion: true })) return;
    this.stats.fusions++;
    for (const t of [a, b]) this.mastery[t] = (this.mastery[t] ?? 0) + 3;
    this.push({ type: "fusion", recipe: res.recipe.id, spell, element: res.recipe.id, text: res.recipe.name });
    this.fx.ring(p.x, p.y + 0.2, p.z, spell.color, 0.5, 4, 0.6);
    this.fx.burst(p.x, p.y + 1.2, p.z, spell.color2, 40, 7, 0.8, 0.25);
    if (res.status === "new") this.push({ type: "discover", recipe: res.recipe.id, text: res.recipe.name });
  }

  private lerpAngle(a: number, b: number, t: number) {
    let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  private timeScale(a: Actor): number {
    let ts = 1;
    if (a.status.timeSlow) ts *= 0.4;
    if (a.status.haste) ts *= 1.3;
    for (const z of this.zones) {
      if (!z.alive || z.spell.slowField <= 0 || z.mode === "telegraph") continue;
      if (a.id === z.owner || (a.team === z.team && z.team !== -1 && z.spell.ultimate)) continue;
      if (Math.hypot(a.x - z.x, a.z - z.z) < z.radius) ts = Math.min(ts, z.spell.slowField);
    }
    return ts;
  }

  updateActor(a: Actor, rdt: number) {
    if (!a.alive) {
      if (a.kind === "bot" || a.kind === "player") { a.respawnT -= rdt; }
      return;
    }
    const ts = this.timeScale(a); a.ts = ts;
    const dt = rdt * ts;
    // cooldowns & timers
    for (const k in a.cds) if (a.cds[k] > 0) a.cds[k] = Math.max(0, a.cds[k] - dt);
    a.castT = Math.max(0, a.castT - dt); a.hitT = Math.max(0, a.hitT - dt); a.flash = Math.max(0, a.flash - dt);
    a.invuln = Math.max(0, a.invuln - dt); a.dodgeCd = Math.max(0, a.dodgeCd - dt); a.freezeImmune = Math.max(0, a.freezeImmune - dt); a.beamT = Math.max(0, a.beamT - dt);
    if (a.absorbT > 0 && a.absorbT < 9000) { a.absorbT -= dt; if (a.absorbT <= 0) a.absorb = 0; }
    if (a.life > 0) { a.life -= dt; if (a.life <= 0) { this.kill(a, null, null); return; } }
    // status
    for (const k in a.status) {
      const id = k as StatusId; const s = a.status[id]!;
      s.t -= dt;
      if (id === "burn" || id === "poison") {
        const src = this.actorById(s.src) ?? null;
        const d = s.dps * dt;
        a.hp -= d; a.lastAttacker = s.src || a.lastAttacker;
        if (src) { src.damageDealt += d; if (src === this.player) this.stats.damage += d; }
        if (Math.random() < dt * 2) { this.fx.trail(a.x, a.y + a.height * 0.6, a.z, id === "burn" ? "#ff8a2a" : "#9be22b", 0.18, 0.5); }
        if (a.hp <= 0) { this.kill(a, src, null); return; }
        if (src === this.player && id === "burn" && Math.random() < dt * 1.2) this.fx.number(a.x, a.y + a.height + 0.3, a.z, String(Math.max(1, Math.round(s.dps))), "#ff9a4a");
      } else if (id === "regen") this.heal(a, 3.5 * s.power * dt * (a === this.player ? 1 : 0.5) + 0);
      if (s.t <= 0) delete a.status[id];
    }
    if (!a.alive) return;
    if (a.status.wet && a.status.burn) { delete a.status.wet; }
    // mana
    if (a.kind === "player" || a.kind === "bot") {
      const reg = BALANCE.manaRegen * a.mods.manaRegen * (this.opts.modifiers?.manaRegen ?? 1) * (a.castT > 0 ? 0.6 : 1);
      a.mana = Math.min(a.maxMana, a.mana + reg * dt);
      if (a.kind === "player") a.ult = Math.min(100, a.ult + BALANCE.ultimatePerSecond * a.mods.ultGain * dt);
      if (a.kind === "player") { a.histT -= dt; if (a.histT <= 0) { a.histT = 0.25; a.history.push({ t: this.t, x: a.x, y: a.y, z: a.z, hp: a.hp }); if (a.history.length > 13) a.history.shift(); } }
    }
    if (a.aura) {
      a.aura.t -= dt; a.aura.tickT -= dt;
      if (a.aura.tickT <= 0) {
        a.aura.tickT = a.aura.spell.tick;
        const sp = a.aura.spell; this.areaHit(sp, a, a.x, a.y, a.z, Math.max(sp.radius, 2.5), 1, { noHeal: true });
        this.fx.ring(a.x, a.y + 0.2, a.z, sp.color, 0.5, Math.max(sp.radius, 2.5), 0.4);
      }
      if (a.aura.t <= 0) a.aura = undefined;
    }
    // AI decides wx/wz
    if (a.kind !== "player") updateAI(this, a, dt);
    this.physics(a, dt);
  }

  private physics(a: Actor, dt: number) {
    const frozen = !this.canMove(a);
    let dwx = frozen ? 0 : a.wx, dwz = frozen ? 0 : a.wz;
    if (a.status.slow && a.kind !== "player") { const f = 0.55 / Math.max(1, a.status.slow.power * 0.5); dwx *= f; dwz *= f; }
    if (a.status.timeSlow) { /* already scaled by dt */ }
    const acc = a.onGround ? 14 : 4;
    a.vx += (dwx - a.vx) * Math.min(1, acc * dt);
    a.vz += (dwz - a.vz) * Math.min(1, acc * dt);
    let mx = a.vx + a.kx, mz = a.vz + a.kz;
    a.kx *= Math.max(0, 1 - 6 * dt); a.kz *= Math.max(0, 1 - 6 * dt);
    if (a.dashT > 0) {
      a.dashT -= dt; mx = a.dashX * a.dashSpeed; mz = a.dashZ * a.dashSpeed;
      if (a.dashSpell) {
        const s = a.dashSpell;
        this.fx.trail(a.x, a.y + 0.8, a.z, s.color, 0.35, 0.5);
        for (const t of this.actors) if (t.alive && t.team !== a.team && !a.dashHit.includes(t.id) && Math.hypot(t.x - a.x, t.z - a.z) < s.radius + t.radius) { a.dashHit.push(t.id); this.strike(a, t, s, 1, { dx: a.dashX, dz: a.dashZ }); }
      }
    }
    // vertical
    if (a.flying && a.kind !== "player") { const ty = a.kind === "summon" ? 2.8 : 2.3 + Math.sin(this.t * 2 + a.id) * 0.4; a.y += (ty - a.y) * Math.min(1, 3 * dt); a.onGround = true; }
    else {
      if (!a.onGround || a.vy > 0) { a.vy -= GRAV * dt; }
      a.y += a.vy * dt;
      if (a.y <= 0) { if (!a.onGround && a === this.player && a.vy < -8) { this.push({ type: "land" }); this.fx.burst(a.x, 0.1, a.z, "#cccccc", 8, 3, 0.4, 0.15); } a.y = 0; a.vy = 0; a.onGround = true; } else a.onGround = false;
    }
    let nx = a.x + mx * dt, nz = a.z + mz * dt;
    // collisions with obstacles
    for (const ob of this.obstacles) {
      if (ob.solid === false || a.y > ob.h - 0.1) continue;
      const dx = nx - ob.x, dz = nz - ob.z; const min = ob.r + a.radius * 0.8; const d2 = dx * dx + dz * dz;
      if (d2 < min * min) { const d = Math.sqrt(d2) || 0.001; nx = ob.x + (dx / d) * min; nz = ob.z + (dz / d) * min; }
    }
    const lim = this.arena.radius - a.radius;
    const r = Math.hypot(nx, nz);
    if (r > lim) { nx = (nx / r) * lim; nz = (nz / r) * lim; }
    a.x = nx; a.z = nz;
    if (a.kind !== "player") { /* ai handles yaw */ }
  }

  private separate() {
    const list = this.actors;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (!b.alive) continue;
        if (a.flying !== b.flying && (a.flying ? a.kind !== "summon" : b.kind !== "summon") && false) continue;
        const dx = b.x - a.x, dz = b.z - a.z; const min = (a.radius + b.radius) * 0.85; const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 0.0001) { const d = Math.sqrt(d2); const push = (min - d) * 0.5; a.x -= (dx / d) * push; a.z -= (dz / d) * push; b.x += (dx / d) * push; b.z += (dz / d) * push; }
      }
    }
  }

  private projTs(p: Projectile): number {
    let ts = 1;
    for (const z of this.zones) {
      if (!z.alive || z.spell.slowField <= 0 || z.mode === "telegraph") continue;
      if (p.owner === z.owner) continue;
      if (Math.hypot(p.x - z.x, p.z - z.z) < z.radius) ts = Math.min(ts, z.spell.slowField);
    }
    return ts;
  }

  private updateProjectiles(rdt: number) {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      const dt = rdt * this.projTs(p);
      const s = p.spell;
      const owner = this.actorById(p.owner) ?? null;
      // homing
      if (s.homing > 0) {
        let best: Actor | null = null; let bd = 28;
        for (const a of this.actors) { if (!a.alive || a.team === p.team) continue; const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { const sp = Math.hypot(p.vx, p.vz) || 1; const dot = ((a.x - p.x) * p.vx + (a.z - p.z) * p.vz) / (d * sp); if (dot > -0.2) { bd = d; best = a; } } }
        if (best) {
          const sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
          const tx = best.x - p.x, ty = best.y + best.height * 0.55 - p.y, tz = best.z - p.z; const tl = Math.hypot(tx, ty, tz) || 1;
          const k = Math.min(1, s.homing * 3.2 * dt);
          p.vx += ((tx / tl) * sp - p.vx) * k; p.vy += ((ty / tl) * sp - p.vy) * k; p.vz += ((tz / tl) * sp - p.vz) * k;
          const nl = Math.hypot(p.vx, p.vy, p.vz) || 1; p.vx *= sp / nl; p.vy *= sp / nl; p.vz *= sp / nl;
        }
      }
      // gravity wells bend projectiles
      for (const z of this.zones) {
        if (!z.alive || z.mode === "telegraph" || z.team === p.team || (z.spell.pull < 5 && !z.spell.deflect)) continue;
        const dx = z.x - p.x, dz = z.z - p.z; const d = Math.hypot(dx, dz);
        if (d < z.radius) {
          if (z.spell.deflect && d < z.radius * 0.6) { p.alive = false; this.fx.burst(p.x, p.y, p.z, p.spell.color, 8, 4, 0.3, 0.15); break; }
          p.vx += (dx / (d || 1)) * z.spell.pull * 2 * dt; p.vz += (dz / (d || 1)) * z.spell.pull * 2 * dt;
        }
      }
      if (s.arc > 0) p.vy -= s.arc * (s.kind === "lob" ? Math.max(8, s.speed) : 1) * dt;
      const ox = p.x, oz = p.z;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.traveled += Math.hypot(p.vx, p.vy, p.vz) * dt;
      p.life -= dt;
      p.trailT -= dt;
      if (p.trailT <= 0) { p.trailT = 0.03; this.fx.trail(p.x, p.y, p.z, Math.random() < 0.3 ? s.color2 : s.color, 0.16 + p.size * 0.25, 0.3); }
      if (p.life <= 0) { this.projEnd(p, owner, false); continue; }
      // ground
      if (p.y < 0.1 && (s.kind === "lob" || s.arc > 0 || p.vy < 0)) { p.y = 0.1; this.projEnd(p, owner, true); continue; }
      if (p.y > 40) { p.alive = false; continue; }
      // shields (actor absorb domes) & reflect
      for (const a of this.actors) {
        if (!a.alive || a.team === p.team || a.absorb <= 0 && !a.shieldReflect) continue;
        if (a.absorbT <= 0 && a.absorb <= 0) continue;
        if (Math.hypot(a.x - p.x, a.z - p.z) < a.shieldRadius + p.size && p.y < a.y + a.height + 0.8 && a.shieldReflect && a.absorb > 0) {
          p.vx = -p.vx; p.vy = -p.vy * 0.5; p.vz = -p.vz; p.team = a.team; p.owner = a.id; p.mult *= 1.2; this.fx.burst(p.x, p.y, p.z, a.shieldColor, 10, 5, 0.3, 0.15); this.push({ type: "reflect", x: p.x, y: p.y, z: p.z });
          p.hit.length = 0; p.x += p.vx * dt * 2; p.z += p.vz * dt * 2;
        }
      }
      // obstacles
      let consumed = false;
      for (const ob of this.obstacles) {
        if (p.y > ob.h || (ob.team !== undefined && ob.team === p.team)) continue;
        const dx = p.x - ob.x, dz = p.z - ob.z; const min = ob.r + p.size * 0.5;
        if (dx * dx + dz * dz < min * min) {
          if (ob.hp !== undefined) this.damageProp(ob, this.damageOf(owner, s, p.mult) * 0.8 + 6, s);
          if (ob.reflect) { p.vx = -p.vx; p.vz = -p.vz; p.team = ob.team ?? p.team; p.hit.length = 0; this.fx.burst(p.x, p.y, p.z, ob.color ?? "#fff", 8, 5, 0.3, 0.15); continue; }
          if (p.bounce > 0) {
            const d = Math.hypot(dx, dz) || 1; const nx = dx / d, nz = dz / d; const dot = p.vx * nx + p.vz * nz;
            p.vx -= 2 * dot * nx; p.vz -= 2 * dot * nz; p.x = ob.x + nx * (min + 0.05); p.z = ob.z + nz * (min + 0.05); p.bounce--; p.hit.length = 0;
            this.fx.burst(p.x, p.y, p.z, s.color, 6, 4, 0.3, 0.14); this.push({ type: "ricochet", x: p.x, y: p.y, z: p.z });
          } else { this.projEnd(p, owner, true); consumed = true; }
          break;
        }
      }
      if (consumed || !p.alive) continue;
      // arena boundary
      const r = Math.hypot(p.x, p.z);
      if (r > this.arena.radius + 1) {
        if (p.bounce > 0) { const nx = -p.x / r, nz = -p.z / r; const dot = p.vx * nx + p.vz * nz; p.vx -= 2 * dot * nx; p.vz -= 2 * dot * nz; p.x = (p.x / r) * (this.arena.radius + 0.9); p.z = (p.z / r) * (this.arena.radius + 0.9); p.bounce--; p.hit.length = 0; this.push({ type: "ricochet", x: p.x, y: p.y, z: p.z }); }
        else { this.projEnd(p, owner, true); continue; }
      }
      // actors
      for (const a of this.actors) {
        if (!a.alive || a.team === p.team && p.team !== -1 || p.hit.includes(a.id)) continue;
        if (a.invuln > 0 && a.dashT > 0) continue;
        const dx = a.x - p.x, dz = a.z - p.z; const rr = a.radius + p.size;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (p.y < a.y - 0.4 || p.y > a.y + a.height + 0.4) continue;
        p.hit.push(a.id);
        const l = Math.hypot(p.vx, p.vz) || 1;
        const dirx = p.vx / l, dirz = p.vz / l;
        if (s.radius > 0) { this.explode(p, owner, p.x, p.y, p.z); p.alive = false; consumed = true; break; }
        this.strike(owner, a, s, p.mult, { dx: dirx, dz: dirz, pull: s.pull > 0 ? { x: p.x, z: p.z, s: s.pull } : undefined });
        this.fx.burst(p.x, p.y, p.z, s.color, 10, 5, 0.4, 0.18);
        if (p.pierce > 0) { p.pierce--; } else { p.alive = false; consumed = true; break; }
      }
      void ox; void oz;
    }
  }

  private projEnd(p: Projectile, owner: Actor | null, impact: boolean) {
    const s = p.spell;
    if (s.radius > 0 && (impact || s.kind === "lob")) this.explode(p, owner, p.x, Math.max(0.1, p.y), p.z);
    else if (impact) this.fx.burst(p.x, p.y, p.z, s.color, 8, 4, 0.3, 0.15);
    p.alive = false;
  }

  private explode(p: Projectile, owner: Actor | null, x: number, y: number, z: number) {
    const s = p.spell;
    this.fx.burst(x, y, z, s.color, 40, s.radius * 1.5, 0.7, 0.3, 3);
    this.fx.burst(x, y, z, s.color2, 20, s.radius, 0.5, 0.22);
    this.fx.ring(x, 0.15, z, s.color, 0.4, s.radius, 0.45);
    this.areaHit(s, owner, x, y, z, s.radius, p.mult);
    this.push({ type: "explosion", x, y, z, color: s.color, num: s.radius });
    this.shake = Math.max(this.shake, Math.min(0.7, s.radius / 12));
    if (s.kind === "lob" && s.duration > 0) this.addZone(owner, { ...s, kind: "zone", range: 99 }, x, z, p.mult * 0.6);
  }

  private updateZones(rdt: number) {
    for (let zi = this.zones.length - 1; zi >= 0; zi--) {
      const z = this.zones[zi];
      if (!z.alive) { this.zones.splice(zi, 1); continue; }
      const owner = this.actorById(z.owner) ?? null;
      const dt = rdt;
      if (z.follow && owner && owner.alive) { z.x = owner.x; z.z = owner.z; }
      z.t -= dt;
      const s = z.spell;
      if (z.mode === "telegraph") {
        if (z.t <= 0) {
          this.fx.burst(z.x, 0.5, z.z, s.color, 30, z.radius * 1.4, 0.6, 0.3, 4, 3);
          this.fx.ring(z.x, 0.1, z.z, s.color, 0.4, z.radius, 0.35);
          if (s.rain || s.kind === "bolt" || s.id.startsWith("boss.") || true) this.fx.arc(z.x, 14, z.z, z.x, 0, z.z, s.color);
          this.areaHit(s, owner, z.x, 0.5, z.z, z.radius, z.mult, { noHeal: true });
          this.push({ type: "explosion", x: z.x, y: 0.5, z: z.z, color: s.color, num: z.radius });
          this.shake = Math.max(this.shake, 0.25);
          z.alive = false;
        }
        continue;
      }
      if (z.mode === "trap") {
        z.armed -= dt;
        if (z.armed <= 0) {
          for (const a of this.actors) {
            if (a.alive && a.team !== z.team && Math.hypot(a.x - z.x, a.z - z.z) < z.radius * 0.7 && a.y < 2) {
              this.fx.burst(z.x, 0.5, z.z, s.color, 40, 8, 0.7, 0.3, 3, 3); this.fx.ring(z.x, 0.1, z.z, s.color, 0.4, z.radius, 0.4);
              this.areaHit(s, owner, z.x, 0.3, z.z, z.radius, z.mult);
              this.push({ type: "explosion", x: z.x, y: 0.5, z: z.z, color: s.color, num: z.radius });
              z.alive = false; break;
            }
          }
        }
        if (z.t <= 0) z.alive = false;
        continue;
      }
      // dot zones
      z.tickT -= dt;
      if (z.tickT <= 0) {
        z.tickT = s.tick;
        if (s.rain) {
          const a = Math.random() * Math.PI * 2; const d = Math.sqrt(Math.random()) * z.radius;
          const st = mkSpell({ id: `${s.id}.strike`, name: s.name, kind: "nova", color: s.color, color2: s.color2, tags: s.tags, damage: s.damage, status: s.status, knockback: s.knockback, radius: z.strike });
          this.telegraph(owner, st, z.x + Math.cos(a) * d, z.z + Math.sin(a) * d, z.strike, 0.5, z.mult);
        } else {
          let any = false;
          for (const a of this.actors) {
            if (!a.alive) continue;
            const dx = a.x - z.x, dz = a.z - z.z; const d = Math.hypot(dx, dz);
            if (d > z.radius + a.radius) continue;
            if (a.team === z.team && z.team !== -1) { if (s.heal > 0) this.heal(a, s.heal * (owner ? 1 + owner.stats.spellPower / 100 : 1)); if (s.cleanse) this.cleanse(a); continue; }
            any = true;
            if (s.damage > 0 || s.status.length) this.strike(owner, a, s, z.mult * 0.6, { dx: d ? dx / d : 0, dz: d ? dz / d : 0, knock: s.knockback > 0 ? s.knockback * 0.5 : 0, noChain: true });
            this.fx.trail(a.x, a.y + 1, a.z, s.color, 0.2, 0.4);
          }
          void any;
          this.fx.burst(z.x + rnd(-z.radius, z.radius) * 0.7, 0.3, z.z + rnd(-z.radius, z.radius) * 0.7, s.color, 3, 2, 0.8, 0.25, -1, 1);
        }
      }
      // continuous pull each frame
      if (s.pull !== 0 && !s.rain || (s.pull !== 0 && s.rain)) {
        for (const a of this.actors) {
          if (!a.alive || (a.team === z.team && z.team !== -1)) continue;
          const dx = z.x - a.x, dz = z.z - a.z; const d = Math.hypot(dx, dz);
          if (d < z.radius && d > 0.4) { const k = (s.pull * dt * (a.kind === "boss" ? 0.25 : a.def?.archetype === "brute" ? 0.5 : 1)); a.x += (dx / d) * k * Math.min(1, d / 3); a.z += (dz / d) * k * Math.min(1, d / 3); }
        }
      }
      if (Math.random() < 0.5) this.fx.trail(z.x + rnd(-z.radius, z.radius) * 0.8, 0.3, z.z + rnd(-z.radius, z.radius) * 0.8, s.color, 0.3, 0.6);
      if (z.t <= 0) z.alive = false;
    }
  }

  private updateBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      const o = this.actorById(b.owner);
      b.t -= dt;
      if (!o || !o.alive || b.t <= 0 || !this.canAct(o)) { this.beams.splice(i, 1); if (o) o.beamT = 0; continue; }
      const m = this.muzzle(o);
      b.ox = m.x; b.oy = m.y; b.oz = m.z;
      let dx = o.aimX, dy = o.aimY, dz = o.aimZ;
      if (o !== this.player) { const t = this.actorById(o.ai.target); if (t) { dx = t.x - m.x; dy = t.y + t.height * 0.5 - m.y; dz = t.z - m.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; o.aimX = dx; o.aimZ = dz; o.aimY = dy; } }
      else { const aim = this.computeAim(); dx = aim.x - m.x; dy = aim.y - m.y; dz = aim.z - m.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; }
      b.dx = dx; b.dy = dy; b.dz = dz;
      o.yaw = Math.atan2(dx, dz); o.castT = 0.2;
      let len = b.spell.range;
      for (const ob of this.obstacles) {
        if (ob.h < b.oy || (ob.team !== undefined && ob.team === o.team)) continue;
        const cx = ob.x - b.ox, cz = ob.z - b.oz; const tt = cx * dx + cz * dz; if (tt < 0 || tt > len) continue;
        const px = cx - dx * tt, pz = cz - dz * tt; if (px * px + pz * pz < ob.r * ob.r) len = tt;
      }
      b.len = len;
      b.tickT -= dt;
      if (b.tickT <= 0) {
        b.tickT = b.spell.tick;
        for (const a of this.actors) {
          if (!a.alive || a.team === o.team) continue;
          const cx = a.x - b.ox, cy = a.y + a.height * 0.5 - b.oy, cz = a.z - b.oz; const tt = cx * dx + cy * dy + cz * dz;
          if (tt < 0 || tt > len) continue;
          const px = cx - dx * tt, py = cy - dy * tt, pz = cz - dz * tt;
          if (px * px + py * py + pz * pz < (a.radius + 0.6) ** 2) { this.strike(o, a, b.spell, 1, { dx, dz, noChain: false }); this.fx.burst(a.x, a.y + 1, a.z, b.spell.color, 4, 4, 0.3, 0.15); }
        }
        this.fx.trail(b.ox + dx * len, b.oy + dy * len, b.oz + dz * len, b.spell.color2, 0.3, 0.4);
      }
    }
  }

  private updateHazards(dt: number) {
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (h.kind === "lightning" || h.kind === "crystal") {
        this.hazardT[i] -= dt;
        if (this.hazardT[i] <= 0) {
          this.hazardT[i] = rnd(3.5, 6);
          const col = h.kind === "lightning" ? "#ffe94a" : "#ff9bf2";
          const sp = mkSpell({ id: "hazard." + h.kind, name: "Hazard", kind: "nova", color: col, tags: [h.kind === "lightning" ? "lightning" : "crystal"], damage: 1.8, status: h.kind === "lightning" ? [{ id: "shock", dur: 0.6 }] : [{ id: "slow", dur: 1.5 }] });
          const a = Math.random() * Math.PI * 2; const d = Math.sqrt(Math.random()) * h.r;
          this.telegraph(null, sp, h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, 3.2, 1.3, 1);
        }
      }
    }
    for (const a of this.actors) {
      if (!a.alive || a.y > 1.5) continue;
      for (const h of this.hazards) {
        const dx = h.x - a.x, dz = h.z - a.z; const d = Math.hypot(dx, dz);
        if (d > h.r) continue;
        if (h.kind === "lava") { this.addStatus(a, { id: "burn", dur: 1.5 }, null, 1, 5); this.hurt(a, 7 * dt, null, null, { dot: true }); }
        else if (h.kind === "ice") this.addStatus(a, { id: "slow", dur: 0.4 }, null);
        else if (h.kind === "poison") this.addStatus(a, { id: "poison", dur: 1.5 }, null, 1, 4);
        else if (h.kind === "void") { a.x += (dx / (d || 1)) * 4 * dt; a.z += (dz / (d || 1)) * 4 * dt; this.addStatus(a, { id: "curse", dur: 0.5 }, null); }
        else if (h.kind === "gravity") { a.x += (dx / (d || 1)) * 2.5 * dt; a.z += (dz / (d || 1)) * 2.5 * dt; }
      }
    }
    if (Math.random() < 0.3) for (const h of this.hazards) { const c = h.kind === "lava" ? "#ff5a1f" : h.kind === "poison" ? "#9be22b" : h.kind === "void" ? "#9d5bff" : h.kind === "ice" ? "#e8f6ff" : h.kind === "gravity" ? "#b8b0ff" : ""; if (c) this.fx.trail(h.x + rnd(-h.r, h.r) * 0.8, 0.2, h.z + rnd(-h.r, h.r) * 0.8, c, 0.3, 0.9); }
  }

  /** summary for HUD (called a few times per second) */
  respawn(a: Actor, x: number, z: number) {
    a.alive = true; a.hp = a.maxHp; a.mana = a.maxMana; a.status = {}; a.absorb = 0; a.x = x; a.z = z; a.y = 0; a.invuln = 2.2; a.kx = a.kz = 0; a.vx = a.vz = 0; a.aura = undefined;
    this.fx.ring(x, 0.1, z, a.color, 0.5, 4, 0.6); this.fx.burst(x, 1, z, a.color, 30, 7, 0.8, 0.25);
    this.push({ type: "respawn", actor: a });
  }

  masteryLevelOf(el: string) { return masteryLevel(this.opts.save.mastery[el] ?? 0); }
}
