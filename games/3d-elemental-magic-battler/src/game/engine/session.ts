/* Game modes: PvE (survival, boss, trials, dungeon, challenge), practice and local PvP. */
import { create } from 'zustand';
import { audio } from '../audio';
import { ALL_ELEMENTS, el, resolveFusion } from '../fusion';
import { input } from '../input';
import { masteryLevel, PVP_STATS } from '../progression';
import { computeStats, useStore } from '../store';
import type { Slot, StatusId } from '../types';
import { BOSSES, makeBoss, makeEnemy, updateAI } from './ai';
import { fusionFor, playerCast, spellFor, tryDodge } from './casting';
import { makeFighter, type AIRole, type Fighter } from './entities';
import type { FX } from './fx';
import { World } from './world';

export type Mode = 'survival' | 'boss' | 'trial' | 'dungeon' | 'challenge' | 'practice' | 'pvp';
export interface SessionConfig {
  mode: Mode;
  theme: string;
  p1: [string, string];
  p2?: [string, string];
  bestOf?: number;
  bossId?: string;
  trialId?: string;
  looks?: [string, string];
}

export interface Trial { id: string; name: string; desc: string; loadout: [string, string]; goal: number; kind: string; enemies: [AIRole, string][]; theme: string; xp: number }
export const TRIALS: Trial[] = [
  { id: 'thaw', name: 'Thaw the Frozen', desc: 'Freeze foes with Ice Explosion (special), then hit them with Flame Wave (secondary). Trigger MELT 4 times.', loadout: ['ice', 'fire'], goal: 4, kind: 'melt', enemies: [['brute', 'earth'], ['brute', 'nature'], ['guardian', 'water']], theme: 'frozen', xp: 140 },
  { id: 'conduct', name: 'The Conductor', desc: 'Soak enemies with water, then strike with Chain Lightning. Trigger CONDUCT 6 times.', loadout: ['water', 'lightning'], goal: 6, kind: 'conduct', enemies: [['brute', 'water'], ['caster', 'earth'], ['guardian', 'metal']], theme: 'storm', xp: 160 },
  { id: 'shatter', name: 'Frost Sculptor', desc: 'Ice freezes soaked targets. Trigger SHATTERFROST 5 times using Water then Ice.', loadout: ['ice', 'water'], goal: 5, kind: 'freeze', enemies: [['brute', 'fire'], ['brute', 'poison'], ['caster', 'sound']], theme: 'crystal', xp: 160 },
  { id: 'wildfire', name: 'Wildfire', desc: 'Set foes ablaze, then fan the flames with wind. Trigger FAN 6 times.', loadout: ['fire', 'wind'], goal: 6, kind: 'fan', enemies: [['brute', 'nature'], ['brute', 'ice'], ['brute', 'nature']], theme: 'ember', xp: 160 },
  { id: 'endure', name: 'Stillness in Chaos', desc: 'Survive 45 seconds against a swarm of wisps and hexers.', loadout: ['time', 'crystal'], goal: 45, kind: 'survive', enemies: [['wisp', 'shadow'], ['wisp', 'sound'], ['caster', 'poison'], ['wisp', 'lightning']], theme: 'celestial', xp: 180 },
  { id: 'alchemy', name: 'Living Alchemy', desc: 'Land 8 hits with the Magma fusion attack (fusion key).', loadout: ['fire', 'earth'], goal: 8, kind: 'fusion', enemies: [['brute', 'metal'], ['guardian', 'crystal'], ['brute', 'arcane']], theme: 'arcane', xp: 180 },
];

export interface Reward { id: string; name: string; desc: string; icon: string }
const REWARDS: Reward[] = [
  { id: 'heal', name: 'Renewal', desc: 'Restore 65% health', icon: '❤️' },
  { id: 'power', name: 'Empower', desc: '+15% damage this run', icon: '⚔️' },
  { id: 'mana', name: 'Deep Well', desc: '+30 max mana', icon: '🔷' },
  { id: 'haste', name: 'Quickening', desc: '+12% cooldown reduction', icon: '⏩' },
  { id: 'vitality', name: 'Vitality', desc: '+50 max health and heal 50', icon: '🛡️' },
  { id: 'crit', name: 'Precision', desc: '+10% critical chance', icon: '🎯' },
];

export interface HudPlayer {
  name: string; color: string; hp: number; maxHp: number; mana: number; maxMana: number; ult: number; shield: number;
  elements: [string, string]; fusion: string; fusionKnown: boolean; statuses: StatusId[];
  cds: Record<Slot | 'dodge', [number, number]>;
  spells: Record<Slot, { name: string; mana: number; element: string }>;
  charge: number;
}
export interface Hud {
  mode: Mode; phase: Phase; countdown: number; timer: number | null; objective: string; sub: string;
  players: HudPlayer[];
  boss: { name: string; hp: number; max: number; color: string } | null;
  scores: [number, number]; round: number; bestOf: number;
  discovery: { id: string; key: number } | null;
  announce: { text: string; key: number } | null;
  result: { win: boolean; title: string; lines: string[] } | null;
  rewards: Reward[] | null;
}
export const useHud = create<{ hud: Hud | null }>(() => ({ hud: null }));

export type Phase = 'countdown' | 'fight' | 'intermission' | 'reward' | 'over';

const POOL = ['fire', 'water', 'earth', 'wind', 'lightning', 'ice', 'nature', 'metal', 'shadow', 'poison', 'crystal', 'arcane', 'sound', 'light', 'gravity', 'time'];
const rand = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const KILL_XP: Record<string, number> = { brute: 14, caster: 16, guardian: 24, wisp: 12, elite: 50, boss: 260, dummy: 0 };

export class Session {
  world: World;
  players: Fighter[] = [];
  phase: Phase = 'countdown';
  phaseT = 3.2;
  paused = false;
  elapsed = 0;
  wave = 0;
  private lastBeep = 4;
  private scores: [number, number] = [0, 0];
  private round = 1;
  private progress = 0;
  private score = 0;
  private kills = 0;
  private trial?: Trial;
  private discovery: Hud['discovery'] = null;
  private announceMsg: Hud['announce'] = null;
  private result: Hud['result'] = null;
  private rewards: Reward[] | null = null;
  private mastery: Record<string, number> = {};
  private dmgTotal = 0;
  private hudT = 0;
  private commitT = 0;
  private respawnT = 0;
  private buffer: ({ slot: Slot; charge: number; t: number } | null)[] = [null, null];
  private sparring = false;

  constructor(public cfg: SessionConfig, fx: FX) {
    this.world = new World(fx, {
      onDamage: (src, t, amount, styles) => this.onDamage(src, t, amount, styles),
      onKill: (t) => this.onKill(t),
      onReaction: (src, _t, kind) => {
        if (src?.kind === 'player' && this.trial && this.phase === 'fight' && kind === this.trial.kind) this.progress++;
      },
    });
    this.trial = TRIALS.find((t) => t.id === cfg.trialId);
    this.setupPlayers();
    if (cfg.mode === 'pvp') this.resetRound();
    else {
      if (cfg.mode === 'practice') this.spawnDummy();
      else this.startEncounter();
    }
    useStore.getState().update((p) => { p.stats.matches++; });
    this.pushHud();
  }

  get pvp() { return this.cfg.mode === 'pvp'; }

  private setupPlayers() {
    const { profile } = useStore.getState();
    const pvp = this.pvp;
    const list: [string, string][] = pvp ? [this.cfg.p1, this.cfg.p2!] : [this.trial?.loadout ?? this.cfg.p1];
    this.players = list.map((elements, i) => {
      const stats = pvp ? { ...PVP_STATS } : computeStats(profile);
      const color = pvp ? (i === 0 ? '#2f7bff' : '#ff3b52') : profile.cosmetic === 'default' ? '#2f7bff' : ({ jade: '#1fbf7a', violet: '#8e4dff', gold: '#e0a520', obsidian: '#3a3552', rose: '#e0508a' } as Record<string, string>)[profile.cosmetic] ?? '#2f7bff';
      const power: Record<string, number> = {};
      if (!pvp) {
        for (const e of ALL_ELEMENTS) {
          const lv = e.styles.reduce((s, st) => s + masteryLevel(profile.mastery[st] ?? 0), 0) / e.styles.length;
          if (lv) power[e.id] = 1 + lv * 0.03;
        }
        for (const [k, v] of Object.entries(profile.upgrades)) power[k] = 1 + v * 0.1;
      }
      const f = makeFighter({ team: pvp ? i : 0, kind: 'player', name: pvp ? `Player ${i + 1}` : 'You', stats, elements: [...elements], color, power, passives: pvp ? [] : [...profile.passives], look: (this.cfg.looks ?? profile.looks)[i] });
      if (f.passives.includes('aegis')) { f.shield = 60; f.shieldT = 999; f.shieldElement = 'light'; }
      return f;
    });
    this.world.fighters = [...this.players];
    this.players[0].x = pvp ? -7 : 0;
    this.players[0].z = pvp ? 0 : 6;
    this.players[0].facing = pvp ? Math.PI / 2 : Math.PI;
    if (this.players[1]) { this.players[1].x = 7; this.players[1].facing = -Math.PI / 2; }
  }

  private announce(text: string) { this.announceMsg = { text, key: Date.now() + Math.random() }; }

  private resetRound() {
    this.world.clearHazards();
    this.setupPlayers();
    this.buffer = [null, null];
    this.phase = 'countdown'; this.phaseT = 3.2; this.lastBeep = 4; this.elapsed = 0;
    this.announce(`Round ${this.round}`);
  }

  private spawn(role: AIRole, element: string, level: number) {
    const e = makeEnemy(role, element, level);
    this.place(e);
    this.world.fighters.push(e);
    return e;
  }

  private place(e: Fighter) {
    const p = this.players[0];
    let x = 0, z = 0;
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, r = 9 + Math.random() * 5;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
      if (Math.hypot(x - p.x, z - p.z) > 8) break;
    }
    e.x = x; e.z = z; e.facing = Math.atan2(p.x - x, p.z - z);
    e.castLock = 1;
    this.world.fx.pillar(x, z, e.elements[0], e.radius * 2);
  }

  private spawnDummy() {
    const d = makeEnemy('dummy', 'arcane', 1);
    d.x = 0; d.z = -3;
    this.world.fighters.push(d);
    const d2 = makeEnemy('dummy', 'arcane', 1);
    d2.x = 4.5; d2.z = -4;
    this.world.fighters.push(d2);
  }

  private startEncounter() {
    const m = this.cfg.mode;
    const lvl = useStore.getState().profile.level;
    this.wave++;
    const n = this.wave;
    this.world.fighters = this.world.fighters.filter((f) => !f.dead || f.kind === 'player');
    if (m === 'survival') {
      this.announce(`Wave ${n}`);
      if (n % 10 === 0) this.addBoss(rand(BOSSES).id, 0.55 + n * 0.02);
      else {
        const roles: AIRole[] = ['brute', 'caster'];
        if (n >= 2) roles.push('wisp');
        if (n >= 3) roles.push('guardian');
        const count = Math.min(7, 2 + Math.floor(n * 0.6));
        for (let i = 0; i < count; i++) this.spawn(n === 1 ? 'brute' : rand(roles), rand(POOL), n);
        if (n % 5 === 0) this.spawn('elite', rand(POOL), n);
      }
    } else if (m === 'boss') {
      this.addBoss(this.cfg.bossId ?? 'ignar', 1);
    } else if (m === 'dungeon') {
      this.announce(`Chamber ${n} of 5`);
      const rooms: [AIRole, string][][] = [
        [['brute', 'earth'], ['brute', 'earth'], ['caster', 'nature']],
        [['guardian', 'ice'], ['caster', 'water'], ['caster', 'ice'], ['brute', 'ice']],
        [['wisp', 'lightning'], ['wisp', 'wind'], ['wisp', 'sound'], ['elite', 'metal']],
        [['elite', 'poison'], ['elite', 'shadow'], ['guardian', 'gravity'], ['caster', 'arcane']],
      ];
      if (n <= 4) rooms[n - 1].forEach(([r, e]) => this.spawn(r, e, n + Math.floor(lvl / 3)));
      else this.addBoss(Math.random() < 0.5 ? 'ignar' : 'nyx', 0.8);
    } else if (m === 'challenge') {
      this.announce('Defeat as many as you can!');
      for (let i = 0; i < 3; i++) this.spawn(i === 2 ? 'caster' : 'brute', rand(POOL), 2);
    } else if (m === 'trial') {
      this.announce(this.trial!.name);
      this.trial!.enemies.forEach(([r, e]) => this.spawn(r, e, 2));
    }
  }

  private addBoss(id: string, scale: number) {
    const def = BOSSES.find((b) => b.id === id)!;
    const b = makeBoss(def, scale);
    b.x = 0; b.z = -8; b.castLock = 1.5;
    this.world.fighters.push(b);
    this.world.fx.pillar(0, -8, def.element, 4);
    this.announce(`${def.name}, ${def.title}`);
  }

  private onDamage(src: Fighter, t: Fighter, amount: number, styles: string[]) {
    if (src.kind !== 'player' || this.pvp) return;
    if (this.trial?.kind === 'fusion' && this.phase === 'fight' && styles.includes('fire') && styles.includes('earth') && amount > 10) this.progress++;
    if (this.cfg.mode === 'practice' || t.kind === 'dummy') return;
    this.dmgTotal += amount;
    for (const s of styles) this.mastery[s] = (this.mastery[s] ?? 0) + amount * 0.25;
  }

  private commit() {
    const m = this.mastery, d = this.dmgTotal;
    if (!d) return;
    this.mastery = {}; this.dmgTotal = 0;
    useStore.getState().update((p) => {
      p.mastery = { ...p.mastery };
      for (const [k, v] of Object.entries(m)) p.mastery[k] = (p.mastery[k] ?? 0) + v;
      p.stats.damage += Math.round(d);
    });
  }

  private onKill(t: Fighter) {
    if (t.kind === 'player' || this.pvp || !t.ai || this.cfg.mode === 'practice') return;
    this.kills++;
    const role = t.kind === 'boss' ? 'boss' : t.ai.role;
    this.score += role === 'elite' ? 300 : role === 'guardian' ? 150 : role === 'boss' ? 1000 : 100;
    const xp = KILL_XP[role] ?? 10;
    const s = useStore.getState();
    s.update((p) => { p.stats.kills++; if (role === 'boss') p.stats.bosses++; });
    s.addXp(this.cfg.mode === 'trial' ? xp * 0.3 : xp, xp * 0.35);
    if (role !== 'boss' && this.players[0]) this.players[0].hp = Math.min(this.players[0].stats.hp, this.players[0].hp + 6);
  }

  discover(id: string) {
    const s = useStore.getState();
    if (s.discover(id)) {
      this.discovery = { id, key: Date.now() };
      this.world.slowmo = 1.1;
      audio.discovery();
    }
    s.update((p) => { p.stats.fusions++; });
  }

  private finish(win: boolean, title: string, lines: string[]) {
    this.phase = 'over';
    this.result = { win, title, lines };
    for (const f of this.players) {
      f.charge = null;
      if (!f.dead && win) this.world.setAnim(f, 'victory', 99);
    }
    audio.fanfare(win);
    this.commit();
    this.pushHud();
  }

  private control(i: number, dt: number) {
    const f = this.players[i];
    if (!f || f.dead) return;
    const p = this.pvp ? i : 0;
    let mx = (input.isHeld(p, 'right') ? 1 : 0) - (input.isHeld(p, 'left') ? 1 : 0);
    let mz = (input.isHeld(p, 'down') ? 1 : 0) - (input.isHeld(p, 'up') ? 1 : 0);
    const l = Math.hypot(mx, mz);
    if (l) { mx /= l; mz /= l; }
    f.moveX = mx; f.moveZ = mz;

    if (input.wasPressed(p, 'dodge')) { tryDodge(this.world, f); this.buffer[i] = null; }
    for (const slot of ['primary', 'secondary'] as const) {
      if (input.wasPressed(p, slot)) { f.charge = { slot, t: 0 }; }
    }
    if (f.charge) {
      const c = f.charge;
      const before = c.t;
      c.t += dt;
      if (before < 1.1 && c.t >= 1.1) {
        /* fully charged */
        const e = el(f.elements[c.slot === 'primary' ? 0 : 1]);
        this.world.fx.ring(f.x, f.z, e.color, 2.2, 0.35);
        audio.cast(e.styles[0], 1);
      }
      const amount = Math.max(0, Math.min(1, (c.t - 0.25) / 0.85));
      if (input.wasReleased(p, c.slot) || !input.isHeld(p, c.slot)) {
        f.charge = null;
        this.buffer[i] = { slot: c.slot, charge: amount, t: 0.3 };
      } else if (f.anim === 'idle' && c.t > 0.2) this.world.setAnim(f, 'charge', 99);
    }
    if (!f.charge && f.anim === 'charge') this.world.setAnim(f, 'idle', 1);

    for (const slot of ['fusion', 'special', 'ultimate'] as const) {
      if (input.wasPressed(p, slot)) this.buffer[i] = { slot, charge: 0, t: 0.25 };
    }
    const b = this.buffer[i];
    if (b) {
      const r = playerCast(this.world, f, b.slot, b.charge, (id) => this.discover(id));
      b.t -= dt;
      if (r === 'ok') this.buffer[i] = null;
      else if (r === 'mana' || r === 'ult' || b.t <= 0) {
        if (r !== 'busy' && b.slot !== 'primary') this.world.fx.text(f.x, 2.8, f.z, r === 'mana' ? 'NO MANA' : r === 'ult' ? 'ULTIMATE NOT CHARGED' : 'NOT READY', '#aab4ce');
        this.buffer[i] = null;
      }
    }
  }

  private practiceKeys() {
    const f = this.players[0];
    const unlocked = [...ALL_ELEMENTS.filter((e) => e.gen === 0).map((e) => e.id), ...useStore.getState().profile.discovered];
    for (const [code, idx] of [['Digit1', 0], ['Digit2', 1]] as const) {
      if (input.held.has(code)) {
        input.held.delete(code);
        let j = unlocked.indexOf(f.elements[idx]);
        do { j = (j + 1) % unlocked.length; } while (unlocked[j] === f.elements[1 - idx]);
        f.elements[idx] = unlocked[j];
        f.cds.fusion = 0;
        this.announce(`${idx ? 'Secondary' : 'Primary'}: ${el(unlocked[j]).name}`);
        audio.ui(true);
      }
    }
    if (input.held.has('Digit3')) {
      input.held.delete('Digit3');
      this.sparring = !this.sparring;
      if (this.sparring) this.spawn('elite', rand(POOL), 2);
      else this.world.fighters = this.world.fighters.filter((x) => x.kind !== 'enemy');
    }
    f.mana = f.stats.mana; f.ult = 100; f.hp = Math.max(f.hp, f.stats.hp * 0.5);
    this.respawnT -= 1 / 60;
    if (this.sparring && !this.world.fighters.some((x) => x.kind === 'enemy' && !x.dead)) {
      this.world.fighters = this.world.fighters.filter((x) => x.kind !== 'enemy');
      this.spawn('elite', rand(POOL), 2);
    }
  }

  chooseReward(id: string) {
    const f = this.players[0];
    if (id === 'heal') f.hp = Math.min(f.stats.hp, f.hp + f.stats.hp * 0.65);
    if (id === 'power') f.stats = { ...f.stats, attack: f.stats.attack + 0.15 };
    if (id === 'mana') { f.stats = { ...f.stats, mana: f.stats.mana + 30 }; f.mana = f.stats.mana; }
    if (id === 'haste') f.stats = { ...f.stats, cdr: f.stats.cdr + 0.12 };
    if (id === 'vitality') { f.stats = { ...f.stats, hp: f.stats.hp + 50 }; f.hp += 50; }
    if (id === 'crit') f.stats = { ...f.stats, crit: f.stats.crit + 0.1 };
    this.rewards = null;
    f.x = 0; f.z = 6;
    this.world.clearHazards();
    this.phase = 'countdown'; this.phaseT = 2; this.lastBeep = 4;
    this.startEncounter();
    this.pushHud();
  }

  update(realDt: number) {
    if (this.paused) { input.endFrame(); return; }
    let dt = Math.min(realDt, 1 / 30);
    const w = this.world;
    if (w.hitstop > 0) { w.hitstop -= dt; this.tickHud(dt); return; }
    if (w.slowmo > 0) { w.slowmo -= dt; dt *= 0.4; }

    if (this.phase === 'countdown') {
      this.phaseT -= dt;
      const c = Math.ceil(this.phaseT - 0.2);
      if (c < this.lastBeep && c >= 0) { this.lastBeep = c; audio.beep(c === 0); }
      if (this.phaseT <= 0) this.phase = 'fight';
      w.update(dt * 0.6);
      input.endFrame();
      this.tickHud(realDt);
      return;
    }

    if (this.phase === 'fight' || this.phase === 'intermission') {
      this.players.forEach((_, i) => this.control(i, dt));
      for (const f of w.fighters) if (f.kind !== 'player') updateAI(w, f, dt);
    } else for (const f of w.fighters) { f.moveX = f.moveZ = 0; f.charge = null; }
    w.update(dt);
    input.endFrame();
    if (this.phase !== 'over' && this.phase !== 'reward') { this.elapsed += dt; this.rules(dt); }
    this.commitT += realDt;
    if (this.commitT > 5) { this.commitT = 0; this.commit(); }
    this.tickHud(realDt);
  }

  private rules(dt: number) {
    const m = this.cfg.mode, w = this.world;
    const enemies = w.fighters.filter((f) => f.team === 1 && !f.dead);
    if (m === 'pvp') return this.pvpRules(dt);
    if (m === 'practice') return this.practiceKeys();
    const p = this.players[0];
    const store = useStore.getState();
    if (p.dead) {
      if (p.deadT < 1.4) return;
      const lines = [`Enemies defeated: ${this.kills}`];
      if (m === 'survival') lines.unshift(`You reached wave ${this.wave}`);
      if (m === 'challenge') lines.unshift(`Score: ${this.score}`);
      store.update((s) => { s.stats.losses++; });
      return this.finish(false, 'Defeated', lines);
    }
    if (m === 'survival') {
      store.profile.stats.bestWave < this.wave && store.update((s) => { s.stats.bestWave = this.wave; });
      if (this.phase === 'fight' && !enemies.length) {
        this.phase = 'intermission'; this.phaseT = 3;
        this.announce(`Wave ${this.wave} cleared!`);
        store.addXp(20 + this.wave * 8, 10 + this.wave * 2);
        p.hp = Math.min(p.stats.hp, p.hp + p.stats.hp * 0.25);
        p.mana = p.stats.mana;
      } else if (this.phase === 'intermission' && (this.phaseT -= dt) <= 0) { this.phase = 'fight'; this.startEncounter(); }
    } else if (m === 'boss' || m === 'dungeon') {
      if (this.phase === 'fight' && !enemies.length) { this.phase = 'intermission'; this.phaseT = 2; }
      else if (this.phase === 'intermission' && (this.phaseT -= dt) <= 0) {
        if (m === 'boss') {
          store.update((s) => { s.stats.wins++; });
          store.addXp(150, 80);
          this.finish(true, 'Victory!', [`Time: ${this.elapsed.toFixed(1)}s`, 'Bonus: +150 XP, +80 Essence']);
        } else if (this.wave >= 5) {
          store.update((s) => { s.stats.wins++; s.stats.dungeons++; });
          store.addXp(300, 150);
          this.finish(true, 'Dungeon Cleared!', [`Time: ${this.elapsed.toFixed(1)}s`, 'Treasure: +300 XP, +150 Essence']);
        } else {
          this.phase = 'reward';
          this.rewards = [...REWARDS].sort(() => Math.random() - 0.5).slice(0, 3);
          store.addXp(40, 25);
          this.pushHud();
        }
      }
    } else if (m === 'challenge') {
      this.respawnT -= dt;
      if (enemies.length < 3 + Math.floor(this.elapsed / 30) && this.respawnT <= 0) {
        this.respawnT = 1.1;
        w.fighters = w.fighters.filter((f) => !f.dead || f.deadT < 1.5);
        const r = Math.random();
        this.spawn(r < 0.07 ? 'elite' : r < 0.35 ? 'caster' : r < 0.5 ? 'wisp' : r < 0.6 ? 'guardian' : 'brute', rand(POOL), 2 + Math.floor(this.elapsed / 30));
      }
      if (this.elapsed >= 90) {
        const medal = this.score >= 2800 ? '🥇 Gold' : this.score >= 1800 ? '🥈 Silver' : this.score >= 900 ? '🥉 Bronze' : 'No medal';
        store.update((s) => { s.stats.bestChallenge = Math.max(s.stats.bestChallenge, this.score); s.stats.wins++; });
        store.addXp(this.score / 15, this.score / 25);
        this.finish(true, 'Time!', [`Score: ${this.score}`, medal, `Kills: ${this.kills}`]);
      }
    } else if (m === 'trial') {
      const t = this.trial!;
      if (t.kind === 'survive') this.progress = this.elapsed;
      this.respawnT -= dt;
      if (enemies.length < t.enemies.length && this.respawnT <= 0) {
        this.respawnT = 2.5;
        w.fighters = w.fighters.filter((f) => !f.dead || f.deadT < 1.5);
        const [r, e] = rand(t.enemies);
        this.spawn(r, e, 2);
      }
      if (this.progress >= t.goal) {
        const first = !store.profile.trials.includes(t.id);
        store.update((s) => { if (first) s.trials = [...s.trials, t.id]; s.stats.wins++; });
        store.addXp(first ? t.xp : t.xp / 4, first ? 60 : 10);
        for (const e of enemies) w.kill(e, null);
        this.finish(true, 'Trial Complete!', [t.name, first ? `+${t.xp} XP, +60 Essence` : 'Replay bonus awarded']);
      }
    }
  }

  private pvpRules(dt: number) {
    const [a, b] = this.players;
    if (this.phase === 'intermission') {
      if ((this.phaseT -= dt) > 0) return;
      const need = Math.ceil((this.cfg.bestOf ?? 3) / 2);
      const w = this.scores[0] >= need ? 0 : this.scores[1] >= need ? 1 : -1;
      if (w >= 0) {
        useStore.getState().update((s) => { s.stats.pvpMatches++; });
        useStore.getState().addXp(60, 20);
        for (const f of this.players) if (f.team === w) this.world.setAnim(f, 'victory', 99);
        this.finish(true, `Player ${w + 1} Wins!`, [`Final score ${this.scores[0]} — ${this.scores[1]}`]);
      } else { this.round++; this.resetRound(); }
      return;
    }
    const timeUp = this.elapsed >= 90;
    if (!a.dead && !b.dead && !timeUp) return;
    let winner = -1;
    if (a.dead !== b.dead) winner = a.dead ? 1 : 0;
    else if (timeUp) {
      const fa = a.hp / a.stats.hp, fb = b.hp / b.stats.hp;
      if (Math.abs(fa - fb) > 0.001) winner = fa > fb ? 0 : 1;
    }
    if (winner >= 0) {
      this.scores[winner]++;
      this.world.setAnim(this.players[winner], 'victory', 99);
      this.announce(`Player ${winner + 1} takes the round!`);
      if (timeUp) this.world.kill(this.players[1 - winner], this.players[winner]);
    } else this.announce('Draw!');
    this.world.projectiles = [];
    this.phase = 'intermission'; this.phaseT = 3;
  }

  private tickHud(dt: number) {
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.06; this.pushHud(); }
  }

  pushHud() {
    const m = this.cfg.mode;
    const players: HudPlayer[] = this.players.map((f) => {
      const fu = fusionFor(f);
      const spells = {} as HudPlayer['spells'];
      for (const s of ['primary', 'secondary', 'special', 'ultimate'] as const) {
        const i = spellFor(f, s);
        spells[s] = { name: i.spec.name, mana: i.spec.mana, element: i.element };
      }
      spells.fusion = { name: fu.spec.name, mana: fu.spec.mana, element: fu.element };
      const cds = {} as HudPlayer['cds'];
      for (const k of ['primary', 'secondary', 'special', 'fusion', 'ultimate', 'dodge'] as const) cds[k] = [f.cds[k], f.cdMax[k] || 1];
      return {
        name: f.name, color: f.color, hp: f.hp, maxHp: f.stats.hp, mana: f.mana, maxMana: f.stats.mana, ult: f.ult, shield: f.shield,
        elements: [...f.elements] as [string, string], fusion: fu.element, fusionKnown: fu.known && useStore.getState().profile.discovered.includes(resolveFusion(...f.elements)?.id ?? ''),
        statuses: Object.keys(f.statuses) as StatusId[], cds, spells, charge: f.charge ? Math.max(0, Math.min(1, (f.charge.t - 0.25) / 0.85)) : 0,
      };
    });
    const boss = this.world.fighters.find((f) => f.kind === 'boss' && !f.dead);
    const enemies = this.world.fighters.filter((f) => f.team === 1 && !f.dead).length;
    let objective = '', sub = '', timer: number | null = null;
    if (m === 'survival') { objective = `Wave ${this.wave}`; sub = `${enemies} enemies · ${this.kills} defeated`; }
    if (m === 'boss') { objective = 'Boss Challenge'; timer = this.elapsed; }
    if (m === 'dungeon') { objective = `Chamber ${this.wave}/5`; sub = `${enemies} enemies remain`; }
    if (m === 'challenge') { objective = `Score ${this.score}`; sub = 'Bronze 900 · Silver 1800 · Gold 2800'; timer = Math.max(0, 90 - this.elapsed); }
    if (m === 'trial') { objective = this.trial!.name; sub = `${Math.min(this.trial!.goal, Math.floor(this.progress))} / ${this.trial!.goal}${this.trial!.kind === 'survive' ? 's' : ''} — ${this.trial!.desc}`; }
    if (m === 'practice') { objective = 'Practice Grounds'; sub = '[1] cycle primary · [2] cycle secondary · [3] sparring partner · infinite mana'; }
    if (m === 'pvp') { objective = `Round ${this.round}`; timer = Math.max(0, 90 - this.elapsed); }
    useHud.setState({
      hud: {
        mode: m, phase: this.phase, countdown: Math.max(0, Math.ceil(this.phaseT - 0.2)), timer, objective, sub, players,
        boss: boss ? { name: boss.name, hp: boss.hp, max: boss.stats.hp, color: boss.color } : null,
        scores: [...this.scores], round: this.round, bestOf: this.cfg.bestOf ?? 1,
        discovery: this.discovery, announce: this.announceMsg, result: this.result, rewards: this.rewards,
      },
    });
  }

  dispose() { this.commit(); useHud.setState({ hud: null }); }
}
