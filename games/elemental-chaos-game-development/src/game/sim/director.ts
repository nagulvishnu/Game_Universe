import { ARENA_BY_ID } from "../data/arenas";
import { BASE_IDS } from "../data/elements";
import { BOSSES, CHALLENGE_BY_ID, DUNGEON_ROOMS, ENEMIES, TRIAL_BY_ID, BossDef } from "../data/enemies";
import type { MatchConfig, MatchResult, ModeId } from "../store";
import type { Actor, World } from "./world";

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const BOT_NAMES = ["Kaito", "Mizuki", "Ryuga", "Sakura", "Hikari", "Yuna", "Kenji", "Aiko", "Raiden", "Tsubasa", "Nami", "Daichi", "Rei", "Haruka"];

export interface HudInfo {
  label: string; objective: string; timer: number | null; wave: number; scores: { team: number; score: number; name: string; you: boolean }[];
  scoreLimit: number; boss: Actor | null; banner: string; remaining: number; progress: string;
}

export const PVP_MODES: ModeId[] = ["duel", "2v2", "4v4", "ffa", "ranked", "custom"];

export class Director {
  w: World; cfg: MatchConfig; mode: ModeId;
  hud: HudInfo = { label: "", objective: "", timer: null, wave: 0, scores: [], scoreLimit: 0, boss: null, banner: "", remaining: 0, progress: "" };
  elapsed = 0; wave = 0; stage = 0; breakT = 3; spawnQueue: { def: string; elite: boolean; boss?: BossDef }[] = []; spawnT = 0;
  kills = 0; eliteKills = 0; bossesDefeated: string[] = []; endT = -1; endOutcome: "victory" | "defeat" | "draw" | null = null;
  timeLeft: number | null = null; scoreLimit = 0; bonusXp = 0; bonusGold = 0; trialId?: string; ratingDelta = 0; opponentRating = 1000; botNames = new Set<string>();
  playerRating = 1000; banner = ""; bannerT = 0; finished = false;
  rushIndex = 0;

  constructor(w: World, cfg: MatchConfig, rating = 1000) {
    this.w = w; this.cfg = cfg; this.mode = cfg.mode; this.playerRating = rating;
    w.director = this;
    this.setup();
  }

  get pvp() { return PVP_MODES.includes(this.mode); }

  private say(t: string) { this.banner = t; this.bannerT = 3.2; }

  private setup() {
    const w = this.w; const cfg = this.cfg;
    switch (this.mode) {
      case "survival": this.hud.label = "Survival"; this.breakT = 3; this.say("Survive the waves"); break;
      case "bossrush": this.hud.label = "Boss Rush"; this.breakT = 3; this.say("Boss Rush"); break;
      case "trials": { const t = TRIAL_BY_ID.get(cfg.trialId ?? "flame")!; this.hud.label = t.name; this.trialId = t.id; this.timeLeft = t.timeLimit ?? null; this.say(t.desc); break; }
      case "challenge": { const c = CHALLENGE_BY_ID.get(cfg.challengeId ?? "speed")!; this.hud.label = c.name; this.timeLeft = c.timeLimit; this.say(c.desc); break; }
      case "dungeon": this.hud.label = "Dungeon"; this.breakT = 2; this.say("Enter the dungeon"); break;
      default: this.setupPvp(); break;
    }
    void w;
  }

  private spawnPoint(team: number, i: number, teams: number): { x: number; z: number } {
    const R = this.w.arena.radius * 0.62;
    const a = teams <= 2 ? (team === 0 ? Math.PI / 2 : -Math.PI / 2) + (i - 1.5) * 0.35 : (team / teams) * Math.PI * 2 + Math.PI / 2;
    return { x: Math.cos(a) * R, z: Math.sin(a) * R };
  }

  private botKit(): string[] {
    const w = this.w; const k = w.knowledge();
    const fusions = [...w.engine.recipes.values()].filter((r) => r.generation <= 2 && !r.secret && r.requires === undefined).map((r) => r.id);
    const a = pick(BASE_IDS); let b = pick(BASE_IDS); while (b === a) b = pick(BASE_IDS);
    void k;
    return Math.random() < 0.35 ? [pick(fusions), a] : [a, b];
  }

  private setupPvp() {
    const w = this.w; const cfg = this.cfg; const m = this.mode;
    let allies = 0, foes = 1, ffa = false;
    this.hud.label = { duel: "1v1 Duel", "2v2": "2v2 Team Battle", "4v4": "4v4 Team Battle", ffa: "Free-for-all", ranked: "Ranked Arena (practice bots)", custom: cfg.label ?? "Custom Room" }[m as string] ?? "PvP";
    if (m === "duel" || m === "ranked") { this.scoreLimit = 5; this.timeLeft = 240; }
    else if (m === "2v2") { allies = 1; foes = 2; this.scoreLimit = 15; this.timeLeft = 300; }
    else if (m === "4v4") { allies = 3; foes = 4; this.scoreLimit = 30; this.timeLeft = 360; }
    else if (m === "ffa") { ffa = true; foes = 7; this.scoreLimit = 12; this.timeLeft = 300; }
    else { const n = cfg.bots ?? 3; foes = cfg.teamMode ? Math.ceil(n / 2) + (n % 2 ? 0 : 0) : n; allies = cfg.teamMode ? Math.floor(n / 2) : 0; ffa = !cfg.teamMode; if (cfg.teamMode) { foes = n - allies; } this.scoreLimit = cfg.scoreLimit ?? 10; this.timeLeft = cfg.timeLimit ?? 300; }
    const skill = m === "ranked" ? Math.min(0.95, Math.max(0.35, 0.4 + (this.playerRating - 800) / 1500)) : 0.6;
    this.opponentRating = Math.round(this.playerRating + rnd(-120, 120));
    const total = allies + foes;
    const used = new Set<string>();
    const nameFor = () => { let n = pick(BOT_NAMES); let g = 0; while (used.has(n) && g++ < 20) n = pick(BOT_NAMES); used.add(n); return n; };
    let idx = 0;
    for (let i = 0; i < allies; i++) { const p = this.spawnPoint(0, i + 1, 2); w.spawnBot(`${nameFor()} (ally)`, 0, this.botKit(), p.x, p.z, skill); }
    for (let i = 0; i < foes; i++) {
      const team = ffa ? i + 1 : 1; const p = ffa ? this.spawnPoint(team, 0, total + 1) : this.spawnPoint(1, i, 2);
      w.spawnBot(nameFor(), team, this.botKit(), p.x, p.z, skill); idx++;
    }
    void idx;
    const pp = this.spawnPoint(0, 0, ffa ? total + 1 : 2);
    w.player.x = pp.x; w.player.z = pp.z;
    this.say(m === "ranked" ? `Ranked practice vs bots · opponent rating ~${this.opponentRating}` : `${this.hud.label} — first to ${this.scoreLimit}`);
  }

  // ───── spawning helpers ─────
  private randomEnemyPos(minDist = 14) {
    const w = this.w; const R = w.arena.radius * 0.85;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2; const r = rnd(R * 0.5, R);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.hypot(x - w.player.x, z - w.player.z) > minDist) return { x, z };
    }
    return { x: 0, z: -R };
  }
  private elementPick() {
    const w = this.w;
    return Math.random() < 0.45 ? w.arena.affinity : pick(BASE_IDS);
  }
  private spawnFromQueue() {
    const w = this.w; const q = this.spawnQueue.shift(); if (!q) return;
    const pos = this.randomEnemyPos(q.boss ? 20 : 14);
    if (q.boss) { w.spawnBoss(q.boss, pos.x, pos.z, this.mode === "bossrush" ? 1 + Math.floor(this.rushIndex / BOSSES.length) : Math.max(1, this.wave / 5)); return; }
    w.spawnEnemy(q.def, this.elementPick(), pos.x, pos.z, { elite: q.elite, level: Math.max(1, this.mode === "survival" ? this.wave : this.mode === "dungeon" ? this.stage + 1 : 2) });
  }
  private aliveEnemies() { return this.w.actors.filter((a) => a.alive && a.team === 1 && a.kind !== "summon").length; }

  private buildWave(n: number) {
    const pool = ENEMIES.filter((e) => e.minWave <= n);
    const count = Math.min(34, 3 + Math.floor(n * 1.9));
    const eliteChance = n >= 3 ? Math.min(0.35, 0.06 * n) : 0;
    this.spawnQueue = [];
    if (n % 5 === 0) {
      const boss = BOSSES[(n / 5 - 1) % BOSSES.length];
      this.spawnQueue.push({ def: "", elite: false, boss });
      for (let i = 0; i < Math.floor(count / 3); i++) this.spawnQueue.push({ def: pick(pool).id, elite: false });
    } else {
      for (let i = 0; i < count; i++) {
        const weights = pool.map((e) => (e.archetype === "brute" || e.archetype === "summoner" ? 0.35 : 1));
        let r = Math.random() * weights.reduce((x, y) => x + y, 0); let k = 0; while (r > weights[k]) { r -= weights[k]; k++; if (k >= pool.length - 1) break; }
        this.spawnQueue.push({ def: pool[k].id, elite: Math.random() < eliteChance });
      }
    }
  }

  onKill(victim: Actor, killer: Actor | null) {
    const w = this.w;
    if (this.pvp && (victim.kind === "bot" || victim.kind === "player")) { victim.respawnT = 3.2; return; }
    if (victim.kind === "enemy" || victim.kind === "boss") {
      if (killer && (killer === w.player || killer.owner === w.player.id)) { this.kills++; if (victim.elite) this.eliteKills++; }
      if (victim.boss && killer) { if (!this.bossesDefeated.includes(victim.boss.id)) this.bossesDefeated.push(victim.boss.id); w.stats.xp += 0; this.say(`${victim.boss.name} defeated!`); w.flashScreen = 0.6; w.flashColor = victim.boss.color; w.push({ type: "bossDown", actor: victim }); }
    }
  }

  private finish(outcome: "victory" | "defeat" | "draw", delay = 1.6) {
    if (this.endT >= 0) return;
    this.endT = delay; this.endOutcome = outcome;
    this.say(outcome === "victory" ? "VICTORY" : outcome === "defeat" ? "DEFEAT" : "DRAW");
    this.w.push({ type: outcome === "victory" ? "victory" : "defeatSfx" });
  }
  /** Called by the pause menu "Leave match" */
  forfeit() {
    if (this.endT >= 0) return;
    const o = this.mode === "survival" && this.wave >= 5 ? "victory" : "defeat";
    this.finish(o, 0.05);
  }

  update(dt: number) {
    const w = this.w; const p = w.player;
    this.elapsed += dt;
    this.bannerT = Math.max(0, this.bannerT - dt);
    if (this.endT >= 0) { this.endT -= dt; if (this.endT <= 0 && !w.over) w.over = { outcome: this.endOutcome ?? "defeat" }; this.updateHud(); return; }
    if (this.timeLeft !== null) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.onTimeUp(); }
    }
    if (!this.pvp && !p.alive) { this.finish("defeat", 1.8); this.updateHud(); return; }
    switch (this.mode) {
      case "survival": this.updateSurvival(dt); break;
      case "bossrush": this.updateBossRush(dt); break;
      case "trials": this.updateTrial(dt); break;
      case "challenge": this.updateChallenge(dt); break;
      case "dungeon": this.updateDungeon(dt); break;
      default: this.updatePvp(dt); break;
    }
    this.updateHud();
  }

  private onTimeUp() {
    if (this.pvp) {
      const sc = this.w.score; const mine = sc[this.w.player.team] ?? 0;
      const best = Math.max(...Object.entries(sc).filter(([t]) => Number(t) !== this.w.player.team).map(([, v]) => v), -1);
      this.finish(mine > best ? "victory" : mine === best ? "draw" : "defeat");
    } else if (this.mode === "challenge" && CHALLENGE_BY_ID.get(this.cfg.challengeId ?? "")?.goal.survive) this.finish("victory");
    else this.finish("defeat");
  }

  private updateSurvival(dt: number) {
    const w = this.w;
    if (this.wave === 0 || (this.spawnQueue.length === 0 && this.aliveEnemies() === 0)) {
      this.breakT -= dt;
      if (this.breakT <= 0) {
        if (this.wave > 0) { w.heal(w.player, w.player.maxHp * 0.3); w.player.mana = w.player.maxMana; }
        this.wave++; this.buildWave(this.wave); this.breakT = 4.5;
        this.say(this.wave % 5 === 0 ? `Wave ${this.wave} — GUARDIAN` : `Wave ${this.wave}`);
        w.push({ type: "wave", num: this.wave });
      }
      return;
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.spawnQueue.length && this.aliveEnemies() < 12 + Math.min(8, this.wave)) { this.spawnFromQueue(); this.spawnT = 0.55; }
  }

  private updateBossRush(dt: number) {
    const w = this.w;
    const alive = this.aliveEnemies();
    if (alive === 0 && this.spawnQueue.length === 0) {
      this.breakT -= dt;
      if (this.breakT <= 0) {
        if (this.rushIndex >= BOSSES.length) { this.finish("victory"); return; }
        const b = BOSSES[this.rushIndex];
        if (this.rushIndex > 0) { w.heal(w.player, w.player.maxHp * 0.5); w.player.mana = w.player.maxMana; }
        w.setArena(b.arena);
        this.spawnQueue.push({ def: "", elite: false, boss: b });
        this.say(`Boss ${this.rushIndex + 1}/${BOSSES.length}: ${b.name}, ${b.title}`);
        this.rushIndex++; this.breakT = 5; this.spawnT = 1.2;
      }
      return;
    }
    this.spawnT -= dt;
    if (this.spawnQueue.length && this.spawnT <= 0) this.spawnFromQueue();
  }

  private continuousSpawn(dt: number, defs: string[], maxAlive: number, rate: number, eliteOnly = false) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.aliveEnemies() < maxAlive) {
      this.spawnT = rate;
      const pos = this.randomEnemyPos();
      this.w.spawnEnemy(pick(defs), this.elementPick(), pos.x, pos.z, { elite: eliteOnly || Math.random() < 0.08, level: 2 + Math.floor(this.elapsed / 40) });
    }
  }

  private updateTrial(dt: number) {
    const t = TRIAL_BY_ID.get(this.trialId!)!; const w = this.w;
    this.continuousSpawn(dt, t.enemies, 5, 2.2);
    const g = t.goal;
    const parts: string[] = []; let done = true;
    if (g.kills) { parts.push(`Kills ${Math.min(this.kills, g.kills)}/${g.kills}`); if (this.kills < g.kills) done = false; }
    if (g.fusions) { parts.push(`Fusions ${Math.min(w.stats.fusions, g.fusions)}/${g.fusions}`); if (w.stats.fusions < g.fusions) done = false; }
    if (g.reactions) { parts.push(`Reactions ${Math.min(w.stats.reactions, g.reactions)}/${g.reactions}`); if (w.stats.reactions < g.reactions) done = false; }
    this.hud.progress = parts.join("  ·  ");
    if (done) { this.bonusXp += t.reward.xp; this.bonusGold += t.reward.gold; this.finish("victory"); }
  }

  private updateChallenge(dt: number) {
    const c = CHALLENGE_BY_ID.get(this.cfg.challengeId ?? "speed")!; const g = c.goal;
    this.continuousSpawn(dt, c.enemies, g.elites ? 2 : 6, g.elites ? 4 : 1.6, !!g.elites);
    let done = false;
    if (g.kills) { this.hud.progress = `Kills ${Math.min(this.kills, g.kills)}/${g.kills}`; done = this.kills >= g.kills; }
    else if (g.elites) { this.hud.progress = `Elites ${Math.min(this.eliteKills, g.elites)}/${g.elites}`; done = this.eliteKills >= g.elites; }
    else this.hud.progress = "Survive!";
    if (done) { this.bonusXp += c.reward.xp; this.bonusGold += c.reward.gold; this.finish("victory"); }
  }

  private updateDungeon(dt: number) {
    const w = this.w;
    const room = DUNGEON_ROOMS[this.stage];
    if (!room) return;
    if (this.spawnQueue.length === 0 && this.aliveEnemies() === 0) {
      if (this.breakT > 100) { this.roomCleared(); return; }
      this.breakT -= dt;
      if (this.breakT <= 0) {
        // enter the room (stage already incremented when cleared)
        w.setArena(room.arena);
        this.spawnQueue = [];
        if (room.boss) this.spawnQueue.push({ def: "", elite: false, boss: BOSSES.find((b) => b.id === room.boss)! });
        for (let i = 0; i < room.count; i++) this.spawnQueue.push({ def: pick(room.enemies), elite: i === 0 && this.stage >= 2 });
        this.say(`Room ${this.stage + 1}/${DUNGEON_ROOMS.length}: ${room.name}`);
        this.spawnT = 1; this.breakT = 999;
      }
      return;
    }
    this.spawnT -= dt;
    if (this.spawnQueue.length && this.spawnT <= 0) { this.spawnFromQueue(); this.spawnT = 0.5; }
  }
  private roomCleared() {
    const w = this.w;
    const gold = 25 + this.stage * 15, xp = 40 + this.stage * 25;
    this.bonusGold += gold; this.bonusXp += xp;
    w.heal(w.player, w.player.maxHp * 0.35); w.player.mana = w.player.maxMana;
    w.push({ type: "msg", text: `Room cleared! Chest: +${gold} gold, +${xp} xp`, color: "#ffd24a" });
    this.stage++;
    if (this.stage >= DUNGEON_ROOMS.length) { this.bonusXp += 200; this.bonusGold += 120; this.finish("victory"); this.stage = DUNGEON_ROOMS.length - 1; return; }
    this.breakT = 4; this.say("Room cleared — the door opens...");
  }

  private updatePvp(dt: number) {
    const w = this.w;
    for (const a of w.actors) {
      if ((a.kind === "bot" || a.kind === "player") && !a.alive && a.respawnT <= 0) {
        const teams = new Set(w.actors.map((x) => x.team)).size;
        const p = this.spawnPoint(a.team, Math.floor(Math.random() * 3), teams);
        w.respawn(a, p.x, p.z);
      }
    }
    void dt;
    const sc = w.score;
    let leader = -1; let best = -1;
    for (const [t, v] of Object.entries(sc)) if (v > best) { best = v; leader = Number(t); }
    if (best >= this.scoreLimit) this.finish(leader === w.player.team ? "victory" : "defeat");
  }

  private updateHud() {
    const w = this.w; const h = this.hud;
    h.timer = this.timeLeft; h.wave = this.wave; h.scoreLimit = this.scoreLimit; h.banner = this.bannerT > 0 ? this.banner : "";
    h.boss = w.actors.find((a) => a.alive && a.kind === "boss") ?? null;
    h.remaining = this.aliveEnemies();
    if (this.pvp) {
      const ffa = new Set(w.actors.map((a) => a.team)).size > 2;
      h.scores = Object.entries(w.score).map(([t, v]) => {
        const team = Number(t); const who = w.actors.find((a) => a.team === team);
        return { team, score: v, name: ffa ? who?.name ?? `P${team}` : team === w.player.team ? "Your team" : "Enemy team", you: team === w.player.team };
      }).sort((a, b) => b.score - a.score).slice(0, ffa ? 4 : 2);
      h.objective = `First to ${this.scoreLimit}`;
    } else if (this.mode === "survival") h.objective = this.spawnQueue.length || h.remaining ? `Wave ${this.wave} · ${h.remaining + this.spawnQueue.length} enemies` : `Next wave in ${Math.max(0, Math.ceil(this.breakT))}…`;
    else if (this.mode === "bossrush") h.objective = `Boss ${Math.min(this.rushIndex, BOSSES.length)}/${BOSSES.length}`;
    else if (this.mode === "dungeon") h.objective = `Room ${this.stage + 1}/${DUNGEON_ROOMS.length} · ${h.remaining + this.spawnQueue.length} foes`;
    else h.objective = h.progress;
  }

  /** Build the match result with rewards; the store applies it. */
  buildResult(outcome: "victory" | "defeat" | "draw"): Omit<MatchResult, "xp" | "gold" | "levelsGained" | "newAchievements"> & { xp: number; gold: number } {
    const w = this.w; const p = w.player;
    let xp = w.stats.xp + this.bonusXp; let gold = w.stats.gold + this.bonusGold;
    if (this.pvp) {
      xp = 40 + p.kills * 18 + (outcome === "victory" ? 90 : outcome === "draw" ? 30 : 10);
      gold = 20 + p.kills * 6 + (outcome === "victory" ? 45 : 5);
      if (this.mode === "ranked") {
        const expected = 1 / (1 + Math.pow(10, (this.opponentRating - this.playerRating) / 400));
        this.ratingDelta = Math.round(24 * ((outcome === "victory" ? 1 : outcome === "draw" ? 0.5 : 0) - expected));
      }
    } else if (this.mode === "survival") { xp += this.wave * 25; gold += this.wave * 6; }
    else if (this.mode === "bossrush") { if (outcome === "victory") { xp += 400; gold += 250; } }
    else if (outcome !== "victory" && (this.mode === "trials" || this.mode === "challenge")) { xp = Math.round(xp * 0.3); gold = Math.round(gold * 0.3); }
    const board = w.actors.filter((a) => a.kind === "bot" || a.kind === "player").map((a) => ({ name: a.name, team: a.team, kills: a.kills, deaths: a.deaths, you: a === p })).sort((a, b) => b.kills - a.kills);
    return {
      config: this.cfg, outcome, kills: this.pvp ? p.kills : w.stats.kills, deaths: p.deaths, damage: w.stats.damage, duration: this.elapsed,
      wave: this.mode === "survival" ? Math.max(0, this.wave - (outcome === "victory" ? 0 : 1)) + (this.spawnQueue.length === 0 && this.aliveEnemies() === 0 ? 1 : 0) : undefined,
      bossesDefeated: this.bossesDefeated, trialId: this.trialId, discoveries: [], xp: Math.round(xp), gold: Math.round(gold),
      scoreboard: this.pvp ? board : undefined, ratingDelta: this.ratingDelta,
    };
  }
}
export { ARENA_BY_ID };
