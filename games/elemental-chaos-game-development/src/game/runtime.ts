"use client";
import { audio } from "./audio";
import { ARENA_BY_ID } from "./data/arenas";
import { BOSSES, CHALLENGE_BY_ID, DUNGEON_ROOMS, TRIAL_BY_ID } from "./data/enemies";
import { cam, pollInput } from "./input";
import { Director, HudInfo } from "./sim/director";
import { GameEvent, World, WorldOpts } from "./sim/world";
import { MatchConfig, useGame } from "./store";
import { STATUS_INFO, StatusId, Spell } from "./types";
import { getEngine } from "./engine/fusion";
import { masteryLevel } from "./data/progression";

export interface FeedItem { id: number; text: string; color: string; t: number }
export interface SpellSnap { name: string; cd: number; max: number; cost: number; key: string; color: string; ready: boolean }
export interface HudSnap {
  hp: number; maxHp: number; mana: number; maxMana: number; ult: number; absorb: number; alive: boolean; respawn: number;
  active: number; slots: (string | null)[]; secondary: string; spells: Record<string, SpellSnap>; statuses: { id: StatusId; t: number }[];
  target: { name: string; hp: number; max: number; elite: boolean; boss: boolean; statuses: StatusId[] } | null; locked: boolean;
  fusion: { a: string; b: string; state: "known" | "unknown" | "locked" | "invalid" | "same"; name?: string; color?: string; role?: string; desc?: string; missing?: string[]; rarity?: string; gen?: number };
  info: HudInfo; feed: FeedItem[]; blind: boolean; charge: number; hurt: number; restriction: string; fps: number; normalized: boolean; element: string;
}

let feedId = 1;
export let currentMatch: Match | null = null;

export class Match {
  world: World; director: Director; cfg: MatchConfig;
  paused = false; ended = false; slowmo = 0; feed: FeedItem[] = []; discoveries: string[] = [];
  mastT = 0; hurtFlash = 0; fps = 60; frames = 0; fpsT = 0; lastFizzle = 0; music = "ambient";

  constructor(cfg: MatchConfig) {
    const st = useGame.getState();
    const save = st.save;
    const pvp = ["duel", "2v2", "4v4", "ffa", "ranked", "custom"].includes(cfg.mode);
    let arena = cfg.arena; const opts: Partial<WorldOpts> = {};
    if (cfg.mode === "trials") { const t = TRIAL_BY_ID.get(cfg.trialId ?? "flame")!; arena = t.arena; opts.restrict = { allowedTags: t.allowedTags, fusionOnly: t.fusionOnly, manaCap: t.manaCap }; }
    if (cfg.mode === "challenge") { const c = CHALLENGE_BY_ID.get(cfg.challengeId ?? "speed")!; arena = c.arena; opts.modifiers = c.modifiers; }
    if (cfg.mode === "bossrush") arena = BOSSES[0].arena;
    if (cfg.mode === "dungeon") arena = DUNGEON_ROOMS[0].arena;
    this.cfg = { ...cfg, arena };
    this.world = new World({
      arena, quality: save.settings.quality, pvp, save, knowledge: () => useGame.getState().knowledge(), difficulty: 1, ...opts,
    });
    this.director = new Director(this.world, this.cfg, save.rating);
    currentMatch = this;
    const a = ARENA_BY_ID.get(arena);
    audio.resume();
    audio.setVolumes({ master: save.settings.master, music: save.settings.music, sfx: save.settings.sfx });
    audio.startMusic(a?.music ?? 55);
    audio.setIntensity(0.2);
    this.say("WASD move · mouse aim · LMB/RMB cast · Q/E/R spells · C dodge · Tab lock-on", "#cfe8ff");
    if (save.recipes.length === 0) this.say("Tip: keys 1-8 pick your element, mouse wheel picks the 2nd. Press F to fuse — try Fire + Water!", "#ffd24a");
  }

  say(text: string, color = "#ffffff") {
    this.feed.push({ id: feedId++, text, color, t: 5.5 });
    if (this.feed.length > 7) this.feed.shift();
  }

  tick(dt: number) {
    if (this.ended) return;
    const w = this.world;
    this.frames++; this.fpsT += dt; if (this.fpsT >= 0.5) { this.fps = Math.round(this.frames / this.fpsT); this.frames = 0; this.fpsT = 0; }
    if (this.paused) return;
    pollInput(w.input, dt);
    this.slowmo = Math.max(0, this.slowmo - dt);
    w.update(dt * (this.slowmo > 0 ? 0.35 : 1));
    this.handleEvents();
    for (const f of this.feed) f.t -= dt;
    this.feed = this.feed.filter((f) => f.t > 0);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);
    this.mastT += dt;
    if (this.mastT > 4) { this.mastT = 0; this.flushMastery(); }
    // music intensity follows combat
    const hostile = w.actors.some((a) => a.alive && a.team !== w.player.team && Math.hypot(a.x - w.player.x, a.z - w.player.z) < 25);
    audio.setIntensity(hostile ? (w.actors.some((a) => a.kind === "boss" && a.alive) ? 1 : 0.65) : 0.2);
    if (w.over) this.end();
  }

  flushMastery() {
    const w = this.world; const st = useGame.getState();
    for (const [tag, xp] of Object.entries(w.mastery)) if (xp > 0) st.addMastery(tag, xp);
    w.mastery = {};
  }

  private near(e: GameEvent, r = 40) { const p = this.world.player; return e.x === undefined || Math.hypot((e.x ?? 0) - p.x, (e.z ?? 0) - p.z) < r; }

  handleEvents() {
    const w = this.world; const st = useGame.getState(); const evs = w.events; w.events = [];
    for (const e of evs) {
      switch (e.type) {
        case "cast": if (e.spell && e.actor && (e.actor === w.player || this.near({ x: e.actor.x, z: e.actor.z, type: "" }, 30))) audio.cast(e.spell.tags[e.spell.tags.length > 1 && e.actor === w.player ? 0 : 0], !!e.spell.ultimate); break;
        case "hit": if (e.actor === w.player || (e.actor && this.near(e))) audio.hit(!!e.crit); break;
        case "explosion": if (this.near(e, 45)) audio.explosion(e.num ?? 4); break;
        case "playerHurt": audio.hurt(); this.hurtFlash = 1; break;
        case "kill": if (e.actor && e.actor !== w.player) audio.enemyDie(); if (e.actor?.kind === "boss") this.say(`${e.actor.name} has fallen!`, "#ffd24a"); if (e.actor && e.actor.kind === "bot") this.say(`${w.actors.find((a) => a.id === e.actor!.lastAttacker)?.name ?? "?"} eliminated ${e.actor.name}`, "#ffb0b0"); break;
        case "reaction": audio.reaction(); this.say(`${e.text}!`, e.color ?? "#ffe94a"); break;
        case "fizzle": audio.fizzle(); if (e.text && performance.now() - this.lastFizzle > 700) { this.say(e.text, "#ff9a9a"); this.lastFizzle = performance.now(); } break;
        case "fusionFail": audio.fizzle(); this.say(e.text ?? "No reaction", "#aaaaaa"); break;
        case "fusionLocked": audio.fizzle(); this.say(e.text ?? "Locked", "#ffb84a"); break;
        case "fusion": { const r = getEngine().recipes.get(e.recipe ?? ""); audio.fusion(r?.generation ?? 1); this.say(`FUSION: ${e.text}`, r?.color ?? "#fff"); st.bump("fusionsCast", 1); break; }
        case "discover": {
          if (e.recipe && st.discoverRecipe(e.recipe)) { this.discoveries.push(e.recipe); audio.discover(); this.slowmo = 1.4; const r = getEngine().recipes.get(e.recipe); this.say(`NEW ELEMENT DISCOVERED: ${r?.name}`, "#ffd24a"); w.flashScreen = 0.6; w.flashColor = r?.color ?? "#fff"; }
          break;
        }
        case "ultimate": audio.ultimate(); break;
        case "dodge": audio.dodge(); break;
        case "jump": audio.jump(); break;
        case "block": audio.block(); break;
        case "reflect": case "ricochet": audio.block(); break;
        case "bossSpawn": audio.boss(); this.say(`⚠ ${e.text}`, e.color ?? "#ff6b6b"); break;
        case "bossPhase": this.say(`⚠ ${e.text}`, e.color ?? "#ff6b6b"); audio.boss(); break;
        case "bossDown": audio.victory(); break;
        case "msg": this.say(e.text ?? "", e.color ?? "#cfe8ff"); break;
        case "wave": this.say(`Wave ${e.num}`, "#9fd0ff"); break;
        case "select": case "secondary": audio.ui("hover"); break;
        case "victory": audio.victory(); break;
        case "defeatSfx": audio.defeat(); break;
        default: break;
      }
    }
  }

  end() {
    if (this.ended) return;
    this.ended = true;
    const w = this.world; const st = useGame.getState();
    this.flushMastery();
    st.bump("casts", w.stats.casts); st.bump("reactions", w.stats.reactions); st.bump("ultimates", w.stats.ultimates); st.bump("dodges", w.stats.dodges);
    const outcome = w.over?.outcome ?? "defeat";
    const res = this.director.buildResult(outcome);
    res.discoveries = this.discoveries;
    audio.stopMusic();
    if (document.pointerLockElement) document.exitPointerLock();
    st.finishMatch(res);
    currentMatch = null;
  }

  abandon() {
    if (this.ended) return;
    this.director.forfeit();
    if (!this.world.over) this.world.over = { outcome: this.director.endOutcome ?? "defeat" };
    this.end();
  }

  snapshot(): HudSnap {
    const w = this.world; const p = w.player; const eng = getEngine(); const st = useGame.getState();
    const el = w.elementOf(p);
    const mk = (s: Spell, key: string, fusion = false): SpellSnap => ({
      name: s.name, cd: p.cds[s.id] ?? 0, max: Math.max(0.1, s.cd * w.cdMult(p, fusion)), cost: Math.round(w.costOf(p, s, fusion)), key, color: s.color,
      ready: (p.cds[s.id] ?? 0) <= 0 && p.mana >= w.costOf(p, s, fusion),
    });
    const spells: Record<string, SpellSnap> = {
      primary: mk(el.kit.primary, "LMB"), alt: mk(el.kit.alt, "RMB"), aoe: mk(el.kit.aoe, "Q"), utility: mk(el.kit.utility, "E"),
      ultimate: { ...mk(el.kit.ultimate, "R"), cd: 0, max: 1, ready: p.ult >= 100, cost: 0 },
    };
    const a = p.slots[p.active]; const b = p.secondary;
    let fusion: HudSnap["fusion"] = { a: a ?? "", b, state: "same" };
    if (a && b && a !== b) {
      const res = eng.resolve(a, b, st.knowledge());
      if (res.status === "known") { fusion = { a, b, state: "known", name: res.recipe.name, color: res.recipe.color, role: res.recipe.role, desc: res.recipe.signature.desc, rarity: res.recipe.rarity, gen: res.recipe.generation }; spells.fusion = mk(res.recipe.signature, "F", true); }
      else {
        // Do not spoil experiments: only report invalid/locked once the player has actually tried this pair.
        const tested = w.tested[[a, b].sort().join("+")];
        if (tested === "locked" && res.status === "locked") fusion = { a, b, state: "locked", missing: res.missing };
        else if (tested === "invalid" && res.status === "invalid") fusion = { a, b, state: "invalid" };
        else fusion = { a, b, state: "unknown" };
      }
    }
    if (!spells.fusion) spells.fusion = { name: fusion.state === "unknown" ? "Experiment!" : "—", cd: 0, max: 1, cost: 28, key: "F", color: fusion.color ?? "#888", ready: fusion.state === "unknown" };
    const tgt = w.lockTarget ? w.actorById(w.lockTarget) : w.softTarget();
    const sv = (x: { status: Partial<Record<StatusId, unknown>> }) => Object.keys(x.status) as StatusId[];
    return {
      hp: p.hp, maxHp: p.maxHp, mana: p.mana, maxMana: p.maxMana, ult: p.ult, absorb: p.absorb, alive: p.alive, respawn: Math.max(0, p.respawnT),
      active: p.active, slots: p.slots, secondary: p.secondary, spells,
      statuses: (Object.keys(p.status) as StatusId[]).map((id) => ({ id, t: p.status[id]!.t })),
      target: tgt && tgt.alive ? { name: tgt.name, hp: tgt.hp, max: tgt.maxHp, elite: tgt.elite, boss: tgt.kind === "boss", statuses: sv(tgt) } : null, locked: !!w.lockTarget,
      fusion, info: { ...this.director.hud, scores: [...this.director.hud.scores] }, feed: [...this.feed],
      blind: !!p.status.blind, charge: p.chargeT > 0 ? p.chargeT / Math.max(0.1, el.kit.alt.charge || 1) : 0, hurt: this.hurtFlash,
      restriction: w.opts.restrict?.allowedTags ? `Only ${w.opts.restrict.allowedTags.join(" / ")}` : w.opts.restrict?.fusionOnly ? "Fusion spells only" : w.opts.restrict?.manaCap ? `Mana capped at ${w.opts.restrict.manaCap}` : "",
      fps: this.fps, normalized: w.loadout.normalized, element: el.id,
    };
  }
}

export function startMatch(cfg: MatchConfig) {
  if (currentMatch) currentMatch.ended = true;
  cam.yaw = 0; cam.pitch = 0.32;
  const m = new Match(cfg);
  useGame.getState().setConfig(cfg);
  useGame.getState().go("playing");
  return m;
}

export function masteryOf(el: string) { return masteryLevel(useGame.getState().save.mastery[el] ?? 0); }
export { STATUS_INFO };
