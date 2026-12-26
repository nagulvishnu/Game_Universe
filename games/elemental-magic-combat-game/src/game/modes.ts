import * as THREE from "three";
import { create } from "zustand";
import { World } from "./world";
import type { ModeCtl } from "./world";
import { spawnEnemy } from "./ai";
import type { EnemySpec, Role } from "./ai";
import { BASE_IDS, elemSpell, getElement } from "./elements";
import { resolveFusion } from "./fusions";
import { CHARACTERS } from "./progression";
import { computeStats, unlockedElements, useStore } from "./store";
import type { Profile, Session } from "./store";
import { flushCounters } from "./world";
import { audio } from "./audio";
import { spellCd } from "./casting";
import type { Fighter, HudPlayer } from "./types";
import { C } from "./vfx";

const V = THREE.Vector3;
const rnd = (a = 1) => Math.random() * a;

export interface GameResult {
  win: boolean; title: string; subtitle: string; lines: string[]; xp: number; essence: number; mode: string; hasNext?: boolean; score?: number;
}
export interface DungeonChoice { id: string; name: string; desc: string; icon: string }

interface GameUi {
  hud: any; result: GameResult | null; paused: boolean; arena: string; nonce: number;
  setResult: (r: GameResult | null) => void;
}
export const useGameUi = create<GameUi>((set) => ({
  hud: null, result: null, paused: false, arena: "ember", nonce: 0,
  setResult: (result) => set({ result }),
}));

export const BOSSES = [
  { id: "pyro", name: "Ignareth the Pyrolord", elem: "fire", arena: "ember", hp: 1100, desc: "A towering flame tyrant. Meteors and fire waves." },
  { id: "frost", name: "Glacia the Frozen Queen", elem: "ice", arena: "frozen", hp: 1200, desc: "Freezes the arena itself. Bring fire." },
  { id: "storm", name: "Zephyros Stormcaller", elem: "lightning", arena: "storm", hp: 1300, desc: "Lightning storms and chain arcs. Stay dry." },
  { id: "thorn", name: "Thornmother Verdana", elem: "nature", arena: "nature", hp: 1400, desc: "Roots, thorns and venom. Burn the vines." },
  { id: "void", name: "Nihil the Void Archon", elem: "shadow", arena: "shadow", hp: 1550, desc: "Dark vortexes and draining shadow." },
  { id: "arcane", name: "Aetheron the Arcane Sovereign", elem: "arcane", arena: "arcane", hp: 1800, desc: "Master of all magic. The final test." },
];

export interface Trial { id: string; name: string; desc: string; arena: string; lock: [string, string]; goal: "kills" | "time" | "fusions" | "clear"; value: number; time?: number; enemies: { role: Role; elem: string }[]; endless?: { roles: Role[]; elems: string[]; every: number; max: number }; rewardXp: number }
export const TRIALS: Trial[] = [
  { id: "flame", name: "Trial of Flame", desc: "Fire + Wind locked. Defeat 10 frost foes.", arena: "ember", lock: ["fire", "wind"], goal: "kills", value: 10, enemies: Array.from({ length: 12 }, (_, i) => ({ role: (i % 4 === 3 ? "caster" : "melee") as Role, elem: "ice" })), rewardXp: 160 },
  { id: "frost", name: "Trial of Frost", desc: "Ice + Water locked. Survive 60 seconds against flame.", arena: "frozen", lock: ["ice", "water"], goal: "time", value: 60, enemies: [], endless: { roles: ["melee", "caster", "fast"], elems: ["fire"], every: 3.2, max: 6 }, rewardXp: 170 },
  { id: "storm", name: "Trial of Storms", desc: "Lightning + Water locked. Cast 3 fusions (Plasma!) and survive.", arena: "storm", lock: ["lightning", "water"], goal: "fusions", value: 3, enemies: Array.from({ length: 6 }, () => ({ role: "caster" as Role, elem: "earth" })), endless: { roles: ["melee", "fast"], elems: ["earth", "metal"], every: 5, max: 4 }, rewardXp: 180 },
  { id: "stone", name: "Trial of Stone", desc: "Earth + Fire locked. Topple the Stone Champion.", arena: "ember", lock: ["earth", "fire"], goal: "clear", value: 0, enemies: [{ role: "elite", elem: "earth" }, { role: "defender", elem: "earth" }, { role: "defender", elem: "metal" }], rewardXp: 200 },
  { id: "shadow", name: "Trial of Shadow", desc: "Shadow + Light locked. 12 kills in 90 seconds.", arena: "shadow", lock: ["shadow", "light"], goal: "kills", value: 12, time: 90, enemies: Array.from({ length: 16 }, (_, i) => ({ role: (i % 3 === 0 ? "fast" : "melee") as Role, elem: i % 2 ? "light" : "shadow" })), rewardXp: 220 },
  { id: "gravity", name: "Trial of Gravity", desc: "Gravity + Time locked. Survive 75 seconds. Singularity awaits!", arena: "arcane", lock: ["gravity", "time"], goal: "time", value: 75, enemies: [], endless: { roles: ["melee", "fast", "caster", "defender"], elems: ["arcane", "crystal", "sound"], every: 2.6, max: 7 }, rewardXp: 240 },
  { id: "verdant", name: "Trial of Venom", desc: "Nature + Poison locked. Purge the elementals.", arena: "nature", lock: ["nature", "poison"], goal: "clear", value: 0, enemies: Array.from({ length: 5 }, (_, i) => ({ role: "elemental" as Role, elem: ["fire", "metal", "light", "fire", "lightning"][i] })), rewardXp: 210 },
  { id: "arcane", name: "Trial of the Arcane", desc: "Arcane + Crystal locked. Cast 4 fusions while fending off shadow foes.", arena: "crystal", lock: ["arcane", "crystal"], goal: "fusions", value: 4, enemies: [{ role: "elite", elem: "shadow" }, { role: "caster", elem: "shadow" }, { role: "caster", elem: "poison" }], endless: { roles: ["fast", "melee"], elems: ["shadow", "poison"], every: 6, max: 3 }, rewardXp: 260 },
];

export interface Challenge { id: string; name: string; desc: string; arena: string; time: number; goal: "kills" | "time"; value: number; roles: Role[]; elems: string[]; every: number; max: number; elite?: boolean }
export const CHALLENGES: Challenge[] = [
  { id: "speed", name: "Speed Kill", desc: "Defeat 12 enemies in 60 seconds.", arena: "celestial", time: 60, goal: "kills", value: 12, roles: ["melee", "fast", "caster"], elems: ["fire", "wind", "light"], every: 1.6, max: 6 },
  { id: "laststand", name: "Last Stand", desc: "Survive 90 seconds against a relentless swarm.", arena: "storm", time: 90, goal: "time", value: 90, roles: ["melee", "fast", "fast"], elems: ["lightning", "wind", "sound"], every: 1.5, max: 8 },
  { id: "elite", name: "Elite Hunt", desc: "Defeat 3 elites in 120 seconds.", arena: "crystal", time: 120, goal: "kills", value: 3, roles: ["elite"], elems: ["crystal", "gravity", "time", "arcane"], every: 9, max: 2, elite: true },
  { id: "gauntlet", name: "Gauntlet", desc: "Defeat 20 enemies in 120 seconds.", arena: "shadow", time: 120, goal: "kills", value: 20, roles: ["melee", "caster", "defender", "fast", "elemental"], elems: ["shadow", "poison", "earth", "metal"], every: 1.8, max: 6 },
  { id: "blitz", name: "Elemental Blitz", desc: "Defeat 15 elementals in 100 seconds.", arena: "nature", time: 100, goal: "kills", value: 15, roles: ["elemental"], elems: [...BASE_IDS], every: 2.2, max: 5 },
];

// ----------------------------------------------------------------------------- helpers
function pickRandom<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

export function resetFighter(f: Fighter, pos: THREE.Vector3, yaw: number) {
  f.hp = f.maxHp; f.mana = f.maxMana; f.shield = 0; f.shieldT = 0; f.reflectT = 0; f.st = {}; f.cd = {}; f.alive = true; f.action = null; f.charge = null; f.chargeAmt = 0;
  f.pos.copy(pos); f.vel.set(0, 0, 0); f.kv.set(0, 0, 0); f.vy = 0; f.onGround = true; f.dodgeT = 0; f.dodgeCd = 0; f.iframes = 0; f.fusionPrime = 0; f.stunned = 0;
  f.anim.victory = false; f.anim.hitT = 0; f.yaw = yaw; f.dead_t = 0; f.target = null; f.hitFlash = 0;
}

function validElems(p: Profile, pair: [string, string]): [string, string] {
  const ok = unlockedElements(p);
  return [ok.includes(pair[0]) ? pair[0] : "fire", ok.includes(pair[1]) ? pair[1] : "water"];
}

function makePlayer(w: World, slot: number, team: number, pos: THREE.Vector3, p: Profile, pvp: boolean, lock?: [string, string]) {
  const { stats, flags, masteryBonus } = computeStats(p, pvp);
  const ch = CHARACTERS.find((c) => c.id === p.chars[slot]) ?? CHARACTERS[slot];
  const pair = lock ?? (slot === 0 ? (pvp ? p.loadouts.p1 : p.loadouts.pve) : p.loadouts.p2);
  const f = w.makeFighter({
    kind: "player", team, slot, name: slot === 0 ? "Player 1" : "Player 2", color: ch.robe, accent: ch.accent, hat: ch.hat, stats, elements: validElems(p, pair),
    pos, flags, mastery: pvp ? {} : p.mastery, mb: pvp ? 0 : masteryBonus, role: "player",
  });
  f.yaw = pos.x > 0 ? -Math.PI / 2 : Math.PI / 2;
  if (!pvp && slot === 0) f.yaw = Math.PI;
  return f;
}

export function createGame(session: Session, p: Profile): World {
  const w = new World(p.settings.quality);
  w.arena = session.arena;
  w.onFusion = () => noteFusion(w);
  useGameUi.setState({ arena: session.arena, result: null, paused: false, hud: null, nonce: session.nonce });
  const mode = session.mode;
  if (mode === "pvp" || mode === "practice") {
    w.pvp = true;
    const a = makePlayer(w, 0, 1, new V(-6.5, 0, 0), p, true);
    const b = makePlayer(w, 1, 2, new V(6.5, 0, 0), p, true);
    if (mode === "pvp") w.mode = new PvPMode(w, a, b, session.bestOf);
    else {
      a.noMana = true; b.noMana = true; a.team = 1; b.team = 1;
      w.mode = new PracticeMode(w);
    }
  } else {
    const pl = makePlayer(w, 0, 1, new V(0, 0, 6), p, false, mode === "trial" ? TRIALS.find((t) => t.id === session.trialId)?.lock : undefined);
    w.mode = new EncounterMode(w, pl, session, p);
  }
  return w;
}

// ----------------------------------------------------------------------------- PvP
class PvPMode implements ModeCtl {
  phase: "intro" | "fight" | "roundEnd" | "matchEnd" = "intro";
  t = 3.4; round = 1; score = [0, 0]; timeLeft = 90; need: number; lastText = ""; counted = 3; winner = -1; roundMsg = "";
  constructor(public w: World, public a: Fighter, public b: Fighter, public bestOf: number) {
    this.need = Math.ceil(bestOf / 2);
    w.inputOn = false;
    w.announce(`ROUND 1`, "Get ready", 1.6);
  }
  endRound(winner: number) {
    if (this.phase !== "fight") return;
    this.phase = "roundEnd"; this.t = 3.2; this.winner = winner;
    const w = this.w;
    w.inputOn = false;
    if (winner >= 0) this.score[winner]++;
    const wf = winner === 0 ? this.a : winner === 1 ? this.b : null;
    if (wf) { wf.anim.victory = true; w.vfx.burst(w.chest(wf), { n: 50, speed: 8, life: 1, s0: 0.5, s1: 0, c0: C(wf.accent), c1: C(wf.color) }); audio.win(); }
    this.roundMsg = wf ? `${wf.name.toUpperCase()} WINS THE ROUND` : "DRAW";
    w.announce(this.roundMsg, `${this.score[0]} - ${this.score[1]}`, 3);
    w.hitSlow(0.3, 0.9);
    if (this.score[0] >= this.need || this.score[1] >= this.need) this.winner = this.score[0] > this.score[1] ? 0 : 1;
  }
  onPlayerDown(_w: World, f: Fighter) {
    if (this.phase !== "fight") return;
    this.endRound(f === this.a ? 1 : 0);
  }
  update(w: World, dt: number) {
    if (this.phase === "intro") {
      this.t -= dt;
      const c = Math.ceil(this.t);
      if (c !== this.counted && c > 0) { this.counted = c; audio.roundStart(); }
      if (this.t <= 0) { this.phase = "fight"; w.inputOn = true; w.announce("FIGHT!", undefined, 1); audio.ui("ok"); this.timeLeft = 90; }
    } else if (this.phase === "fight") {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        const ra = this.a.hp / this.a.maxHp, rb = this.b.hp / this.b.maxHp;
        this.endRound(Math.abs(ra - rb) < 0.005 ? -1 : ra > rb ? 0 : 1);
      }
    } else if (this.phase === "roundEnd") {
      this.t -= dt;
      if (this.t <= 0) {
        if (this.score[0] >= this.need || this.score[1] >= this.need) this.finish();
        else {
          this.round++;
          w.projs.forEach((p) => w.killProj(p, false)); w.projs = [];
          w.zones.forEach((z) => w.vfx.releaseDisc(z.disc)); w.zones = [];
          w.strikes.forEach((s) => { w.vfx.releaseDisc(s.disc); if (s.vis) w.vfx.releaseProj(s.vis); }); w.strikes = [];
          resetFighter(this.a, new V(-6.5, 0, 0), Math.PI / 2); resetFighter(this.b, new V(6.5, 0, 0), -Math.PI / 2);
          this.phase = "intro"; this.t = 3.4; this.counted = 3; w.inputOn = false;
          w.announce(`ROUND ${this.round}`, `${this.score[0]} - ${this.score[1]}`, 1.8);
        }
      }
    }
  }
  finish() {
    this.phase = "matchEnd";
    const w = this.w; w.ended = true; w.inputOn = false;
    const win = this.score[0] > this.score[1] ? 0 : 1;
    const st = useStore.getState();
    st.bump("pvpMatches"); st.bump("pvpWins");
    st.addXp(70 + this.score[win] * 15); st.grantEssence(40);
    flushCounters(w);
    audio.win();
    useGameUi.getState().setResult({
      win: true, title: `PLAYER ${win + 1} WINS!`, subtitle: `Final score ${this.score[0]} - ${this.score[1]} (Best of ${this.bestOf})`,
      lines: [`Round time remaining: ${Math.ceil(this.timeLeft)}s`, "Winner +XP awarded to your profile", "Normalized stats: skill decides!"], xp: 70, essence: 40, mode: "pvp",
    });
  }
  hud() {
    return { kind: "pvp", round: this.round, score: this.score, time: Math.max(0, Math.ceil(this.timeLeft)), phase: this.phase, count: Math.max(1, Math.ceil(this.t)), bestOf: this.bestOf };
  }
}

class PracticeMode implements ModeCtl {
  dummy: Fighter;
  respawn = 0; lastHp = 3000; lastHitT = -10;
  constructor(public w: World) {
    const stats = { hp: 3000, mana: 100, attack: 100, defense: 10, spellPower: 0, critChance: 0, critDmg: 1, speed: 0, cdr: 0, manaRegen: 0 };
    this.dummy = w.makeFighter({ kind: "dummy", team: 3, name: "Training Dummy", role: "dummy", color: "#8a6a48", accent: "#ffd36b", hat: "#5a3a1a", stats, elements: ["arcane", "arcane"], pos: new V(0, 0, -4), scale: 1.15 });
    this.dummy.yaw = 0;
    w.announce("PRACTICE MODE", "Infinite mana • ESC to exit", 3);
  }
  update(w: World, dt: number) {
    const d = this.dummy;
    if (d.alive) {
      if (d.hp < this.lastHp - 0.01) this.lastHitT = w.time;
      if (w.time - this.lastHitT > 3 && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + 400 * dt);
      this.lastHp = d.hp;
    }
    else { this.respawn += dt; if (this.respawn > 1.8) { this.respawn = 0; resetFighter(d, new V(0, 0, -4), 0); } }
    d.statusResist = 0.5;
    for (const f of w.fighters) if (f.kind === "player" && !f.alive) { resetFighter(f, new V(f.slot === 0 ? -6.5 : 6.5, 0, 0), 0); }
  }
  hud() { return { kind: "practice" }; }
}

// ----------------------------------------------------------------------------- PvE encounters
interface Stage {
  title: string; objective: string; arena?: string; queue: EnemySpec[]; endless?: { roles: Role[]; elems: string[]; every: number; max: number; level: number };
  goal: "clear" | "kills" | "time" | "fusions"; value: number; time?: number; maxAlive: number; boss?: boolean; heal?: boolean;
}

const DUNGEON_REWARDS: DungeonChoice[] = [
  { id: "dmg", name: "Arcane Fury", desc: "+20% spell damage for this run", icon: "⚔️" },
  { id: "heal", name: "Restoration", desc: "Restore 70% HP and all mana", icon: "💖" },
  { id: "hp", name: "Vitality", desc: "+40 max HP and heal 40", icon: "❤️" },
  { id: "regen", name: "Mana Spring", desc: "+4 mana regeneration", icon: "💧" },
  { id: "speed", name: "Swiftness", desc: "+0.8 movement speed", icon: "👟" },
  { id: "def", name: "Stoneskin", desc: "+8 defense", icon: "🛡️" },
  { id: "crit", name: "Keen Eye", desc: "+10% crit chance", icon: "🎯" },
];

class EncounterMode implements ModeCtl {
  stageIdx = -1; stage!: Stage; state: "intro" | "fight" | "between" | "done" | "choose" = "intro"; t = 2.2;
  queue: EnemySpec[] = []; spawnT = 0; kills = 0; stageKills = 0; elapsed = 0; stageTime = 0; fusions = 0; fusionBase = 0; wave = 0; totalXp = 0; totalEss = 0; choices: DungeonChoice[] | null = null;
  baseLevel: number; boss: Fighter | null = null; endlessT = 0; totalKills = 0; bossDef: any = null; dungeonBoss: any = null;
  constructor(public w: World, public player: Fighter, public session: Session, public p: Profile) {
    this.baseLevel = Math.floor((p.level - 1) * 0.5);
    w.inputOn = false;
    this.nextStage();
  }
  roles(n: number): Role[] {
    const r: Role[] = ["melee"];
    if (n >= 2) r.push("caster"); if (n >= 3) r.push("fast"); if (n >= 4) r.push("defender"); if (n >= 5) r.push("elemental");
    return r;
  }
  makeStage(i: number): Stage | null {
    const s = this.session, L = this.baseLevel;
    if (s.mode === "survival") {
      const n = i + 1;
      const roles = this.roles(n);
      const q: EnemySpec[] = [];
      const cnt = 3 + n + Math.floor(n / 3);
      for (let k = 0; k < cnt; k++) q.push({ role: pickRandom(roles), elem: pickRandom(BASE_IDS as string[]), level: L + Math.floor(n * 0.8) });
      if (n % 5 === 0) q.push({ role: "elite", elem: pickRandom(BASE_IDS as string[]), level: L + n }, { role: "elite", elem: pickRandom(BASE_IDS as string[]), level: L + n });
      else if (n % 3 === 0) q.push({ role: "elite", elem: pickRandom(BASE_IDS as string[]), level: L + n });
      return { title: `Wave ${n}`, objective: "Defeat all enemies", queue: q, goal: "clear", value: 0, maxAlive: Math.min(3 + Math.floor(n / 2), 8), heal: true };
    }
    if (s.mode === "boss") {
      if (i > 0) return null;
      const b = BOSSES.find((x) => x.id === s.bossId) ?? BOSSES[0]; this.bossDef = b;
      return { title: b.name, objective: "Defeat the boss", arena: b.arena, queue: [{ role: "boss", elem: b.elem, level: L + 2, name: b.name, boss: true, hpMult: b.hp / 1100 }], goal: "clear", value: 0, maxAlive: 4, boss: true };
    }
    if (s.mode === "trial") {
      if (i > 0) return null;
      const t = TRIALS.find((x) => x.id === s.trialId) ?? TRIALS[0];
      return {
        title: t.name, objective: t.desc, arena: t.arena, queue: t.enemies.map((e) => ({ ...e, level: L + 1 })), goal: t.goal, value: t.value, time: t.time,
        endless: t.endless ? { ...t.endless, level: L + 1 } : undefined, maxAlive: t.endless ? t.endless.max : 5,
      };
    }
    if (s.mode === "challenge") {
      if (i > 0) return null;
      const c = CHALLENGES.find((x) => x.id === s.challengeId) ?? CHALLENGES[0];
      return { title: c.name, objective: c.desc, arena: c.arena, queue: [], goal: c.goal, value: c.value, time: c.time, endless: { roles: c.roles, elems: c.elems, every: c.every, max: c.max, level: L + 2 }, maxAlive: c.max };
    }
    if (s.mode === "dungeon") {
      const arenas = ["ember", "frozen", "nature", "shadow", "arcane"];
      if (i >= 5) return null;
      const n = i + 1;
      if (i === 4) {
        const b = pickRandom(BOSSES.slice(0, 5)); this.dungeonBoss = b;
        return { title: `Room 5: ${b.name}`, objective: "Defeat the dungeon guardian", arena: b.arena, queue: [{ role: "boss", elem: b.elem, level: L + 3, name: b.name, boss: true, hpMult: 0.75 }], goal: "clear", value: 0, maxAlive: 4, boss: true };
      }
      const roles = this.roles(n + 1);
      const q: EnemySpec[] = [];
      for (let k = 0; k < 4 + n * 2; k++) q.push({ role: pickRandom(roles), elem: pickRandom(BASE_IDS as string[]), level: L + n });
      if (i === 2) q.push({ role: "elite", elem: pickRandom(BASE_IDS as string[]), level: L + n + 1 });
      return { title: `Room ${n}`, objective: "Clear the room", arena: arenas[i], queue: q, goal: "clear", value: 0, maxAlive: 4 + Math.floor(i / 2) };
    }
    return null;
  }
  nextStage() {
    this.stageIdx++;
    const st = this.makeStage(this.stageIdx);
    if (!st) { this.victory(); return; }
    this.stage = st; this.queue = [...st.queue]; this.stageKills = 0; this.stageTime = 0; this.endlessT = 1; this.fusionBase = this.fusions;
    this.state = "intro"; this.t = this.stageIdx === 0 ? 2.4 : 1.4; this.w.inputOn = this.stageIdx > 0 && !st.boss;
    if (st.arena) { this.w.arena = st.arena; useGameUi.setState({ arena: st.arena }); }
    this.w.announce(st.title.toUpperCase(), st.objective, 2.4);
    this.player.target = null;
    this.w.projs.forEach((p) => this.w.killProj(p, false)); this.w.projs = [];
    this.w.zones.forEach((z) => this.w.vfx.releaseDisc(z.disc)); this.w.zones = [];
    if (this.stageIdx > 0 && this.session.mode === "dungeon") {
      this.player.pos.set(0, 0, 6); this.player.vel.set(0, 0, 0);
    }
  }
  spawn(spec: EnemySpec) {
    const w = this.w, pl = this.player;
    let pos = new V();
    for (let tries = 0; tries < 8; tries++) {
      const a = rnd(6.28), r = 9 + rnd(3.5);
      pos.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      if (Math.hypot(pos.x - pl.pos.x, pos.z - pl.pos.z) > 8) break;
    }
    if (spec.role === "boss") pos = new V(0, 0, -8);
    const f = spawnEnemy(w, spec, pos);
    if (spec.boss) { this.boss = f; w.vfx.shake(0.6); audio.boom(1.5); }
    return f;
  }
  onBossPhase(w: World, boss: Fighter, phase: number) {
    const n = phase === 2 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + rnd(1);
      spawnEnemy(w, { role: phase === 2 ? "caster" : "fast", elem: getElement(boss.elements[0]).id, level: this.baseLevel + 1 }, new V(boss.pos.x + Math.cos(a) * 4, 0, boss.pos.z + Math.sin(a) * 4));
    }
  }
  onKill(w: World, f: Fighter, killer: Fighter | null) {
    if (f.kind !== "enemy") return;
    this.kills++; this.stageKills++; this.totalKills++;
    const st = useStore.getState();
    const xp = Math.round(f.xpValue);
    st.addXp(xp); st.grantEssence(Math.round(xp * 0.35));
    this.totalXp += xp; this.totalEss += Math.round(xp * 0.35);
    void killer;
    w.vfx.flash(w.chest(f), f.accent, 1.5, 0.2);
  }
  onPlayerDown(w: World) {
    if (this.state === "done") return;
    this.defeat();
    void w;
  }
  aliveEnemies() { return this.w.fighters.filter((f) => f.kind === "enemy" && f.alive); }
  stageComplete() {
    const w = this.w, st = this.stage;
    audio.win();
    w.announce(this.session.mode === "survival" ? `WAVE ${this.stageIdx + 1} CLEARED` : "CLEARED!", undefined, 2);
    // clear leftover enemies
    this.aliveEnemies().forEach((f) => w.kill(f, this.player));
    if (this.session.mode === "survival") {
      useStore.getState().setBest("survivalBest", this.stageIdx + 1);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.25);
      this.player.mana = this.player.maxMana;
    }
    if (this.session.mode === "dungeon" && this.stageIdx < 4) {
      this.state = "choose"; this.t = 0; w.inputOn = false;
      const pool = [...DUNGEON_REWARDS].sort(() => Math.random() - 0.5).slice(0, 3);
      this.choices = pool; return;
    }
    this.state = "between"; this.t = 3;
    void st;
  }
  pick(id: string) {
    const f = this.player;
    switch (id) {
      case "dmg": f.dmgMult *= 1.2; break;
      case "heal": f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.7); f.mana = f.maxMana; break;
      case "hp": f.maxHp += 40; f.hp = Math.min(f.maxHp, f.hp + 40); break;
      case "regen": f.stats.manaRegen += 4; break;
      case "speed": f.stats.speed += 0.8; break;
      case "def": f.stats.defense += 8; break;
      case "crit": f.stats.critChance += 0.1; break;
    }
    audio.ui("ok");
    this.choices = null; this.state = "between"; this.t = 1.2;
    f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.15);
  }
  victory() {
    if (this.state === "done") return;
    this.state = "done"; const w = this.w; w.ended = true; w.inputOn = false;
    this.player.anim.victory = true;
    const st = useStore.getState();
    const lines: string[] = [`Enemies defeated: ${this.totalKills}`];
    let xp = 0, ess = 0, title = "VICTORY!", sub = this.stage?.title ?? "";
    const m = this.session.mode;
    if (m === "boss") {
      xp = 250; ess = 120; st.bump("bosses"); st.patch((q) => { const i = BOSSES.findIndex((b) => b.id === this.bossDef.id); const nx = BOSSES[i + 1]; if (nx && !q.unlockedBosses.includes(nx.id)) q.unlockedBosses.push(nx.id); q.points += 1; });
      lines.push("Boss defeated! +1 attribute point"); sub = this.bossDef.name;
    } else if (m === "dungeon") { xp = 300; ess = 150; st.bump("dungeons"); lines.push("Dungeon cleared!"); title = "DUNGEON CLEARED!"; sub = "All 5 rooms conquered"; }
    else if (m === "trial") {
      const t = TRIALS.find((x) => x.id === this.session.trialId)!;
      xp = t.rewardXp; ess = Math.round(t.rewardXp * 0.5);
      if (!this.p.trialsDone.includes(t.id)) { st.patch((q) => { q.trialsDone.push(t.id); }); st.bump("trials"); lines.push("First clear bonus!"); xp += 60; }
      title = "TRIAL COMPLETE!"; sub = t.name;
    } else if (m === "challenge") {
      const left = Math.max(0, Math.ceil((this.stage.time ?? 0) - this.stageTime));
      const score = this.totalKills * 10 + left * 2;
      st.setBest("challengeBest", score);
      xp = 100 + this.totalKills * 4; ess = 70; lines.push(`Time bonus: ${left}s`, `Score: ${score}`);
      title = "CHALLENGE COMPLETE!";
    }
    st.addXp(xp); st.grantEssence(ess); flushCounters(w); audio.win();
    useGameUi.getState().setResult({ win: true, title, subtitle: sub, lines: [...lines, `XP from kills: ${this.totalXp}`], xp: xp + this.totalXp, essence: ess + this.totalEss, mode: m });
  }
  defeat(reason = "You were defeated") {
    if (this.state === "done") return;
    this.state = "done"; const w = this.w; w.ended = true; w.inputOn = false;
    const st = useStore.getState();
    st.bump("deaths");
    const m = this.session.mode;
    const lines = [reason, `Enemies defeated: ${this.totalKills}`];
    let title = "DEFEATED";
    let sub = this.stage?.title ?? "";
    if (m === "survival") { title = "YOU FELL"; sub = `Reached wave ${this.stageIdx + 1}`; st.setBest("survivalBest", this.stageIdx + 1); const xp = this.stageIdx * 10; st.addXp(xp); this.totalXp += xp; lines.push(`Best wave: ${Math.max(this.p.counters.survivalBest, this.stageIdx + 1)}`); }
    else if (m === "challenge") { const sc = this.totalKills * 10; st.setBest("challengeBest", sc); lines.push(`Score: ${sc}`); }
    st.addXp(15); flushCounters(w); audio.lose();
    useGameUi.getState().setResult({ win: false, title, subtitle: sub, lines, xp: this.totalXp + 15, essence: this.totalEss, mode: m, score: m === "survival" ? this.stageIdx + 1 : undefined });
  }
  update(w: World, dt: number) {
    if (this.state === "done") return;
    const pl = this.player;
    if (this.state === "intro") {
      this.t -= dt; if (this.t <= 0) { this.state = "fight"; w.inputOn = true; if (this.stage.boss) w.announce("FIGHT!", undefined, 1); }
      return;
    }
    if (this.state === "between") {
      this.t -= dt; w.inputOn = true;
      if (this.t <= 0) this.nextStage();
      return;
    }
    if (this.state === "choose") return;
    // fight
    const st = this.stage;
    this.stageTime += dt;
    const alive = this.aliveEnemies();
    this.spawnT -= dt;
    if (this.spawnT <= 0 && alive.length < st.maxAlive) {
      if (this.queue.length) { this.spawn(this.queue.shift()!); this.spawnT = 0.9; }
    }
    if (st.endless) {
      this.endlessT -= dt;
      if (this.endlessT <= 0 && alive.length < st.endless.max) {
        this.endlessT = st.endless.every;
        this.spawn({ role: pickRandom(st.endless.roles), elem: pickRandom(st.endless.elems), level: st.endless.level + Math.floor(this.stageTime / 30) });
      }
    }
    // goals
    let done = false;
    if (st.goal === "clear") done = this.queue.length === 0 && alive.length === 0 && this.stageTime > 1;
    else if (st.goal === "kills") done = this.stageKills >= st.value;
    else if (st.goal === "time") done = this.stageTime >= st.value;
    else if (st.goal === "fusions") done = this.fusionsCast() - this.fusionBase >= st.value;
    if (done) { this.stageComplete(); return; }
    if (st.time && st.goal !== "time" && this.stageTime >= st.time) { this.defeat("Out of time!"); return; }
    void pl;
  }
  fusionsCast() { return this.fusionCounter; }
  fusionCounter = 0;
  hud() {
    const st = this.stage; if (!st) return null;
    const alive = this.aliveEnemies();
    let progress = "";
    if (st.goal === "kills") progress = `${Math.min(this.stageKills, st.value)} / ${st.value} defeated`;
    else if (st.goal === "time") progress = `Survive ${Math.max(0, Math.ceil(st.value - this.stageTime))}s`;
    else if (st.goal === "fusions") progress = `Fusions cast: ${Math.min(this.fusionsCast() - this.fusionBase, st.value)} / ${st.value}`;
    else progress = `${alive.length + this.queue.length} enemies remaining`;
    const timer = st.time ? Math.max(0, Math.ceil(st.time - this.stageTime)) : null;
    const boss = this.boss && this.boss.alive ? { name: this.boss.name, hp: this.boss.hp, max: this.boss.maxHp, phase: this.boss.bossPhase ?? 1, shield: this.boss.shield } : null;
    return { kind: "pve", mode: this.session.mode, title: st.title, objective: st.objective, progress, timer, boss, choices: this.choices, state: this.state, stage: this.stageIdx + 1, kills: this.totalKills };
  }
}

// fusion counting hook: increments when a player casts a fusion spell
export function noteFusion(w: World) {
  const m = w.mode as any;
  if (m && typeof m.fusionCounter === "number") m.fusionCounter++;
}

// ----------------------------------------------------------------------------- HUD snapshot
export function buildHud(w: World): any {
  const players: HudPlayer[] = [];
  for (const f of w.fighters) {
    if (f.kind !== "player") continue;
    const { spell: fs } = resolveFusion(f.elements[0], f.elements[1]);
    const mk = (id: string, cd: number): [number, number] => [Math.max(0, f.cd[id] ?? 0), cd];
    const e0 = f.elements[0], e1 = f.elements[1], fe = f.elements[f.focus];
    const p0 = elemSpell(e0, "primary"), p1 = elemSpell(e1, "primary"), sp = elemSpell(fe, "special"), ul = elemSpell(fe, "ultimate");
    const s0 = elemSpell(e0, "secondary"), s1 = elemSpell(e1, "secondary");
    players.push({
      slot: f.slot, name: f.name, hp: f.hp, maxHp: f.maxHp, mana: f.mana, maxMana: f.maxMana, shield: f.shield, elements: f.elements, focus: f.focus,
      cds: { F: mk(p0.id, spellCd(f, p0)), G: mk(p1.id, spellCd(f, p1)), Q: mk(sp.id, spellCd(f, sp)), T: mk(ul.id, spellCd(f, ul)), R: mk(fs.id, spellCd(f, fs)), E: [Math.max(0, f.dodgeCd), 1.15],
        F2: mk(s0.id, spellCd(f, s0)), G2: mk(s1.id, spellCd(f, s1)) },
      fusionReady: (f.cd[fs.id] ?? 0) <= 0 && (f.noMana || f.mana >= fs.cost * 0.6), fusionPrimed: f.fusionPrime > 0, fusionName: fs.slot === "fusion" && !fs.id.startsWith("mix_") ? fs.name : "Unstable Blend",
      status: Object.keys(f.st), charge: f.chargeAmt, alive: f.alive, color: f.accent,
    });
  }
  const mc: any = w.mode;
  return { players, mode: mc?.hud?.() ?? null, banner: w.banner ? { text: w.banner.text, sub: w.banner.sub } : null, boss: null };
}
