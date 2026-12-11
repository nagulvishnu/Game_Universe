import {
  ITEMS, REGIONS, SPECIES, TOURNAMENT, TYPE_COLOR,
  burstMoveOf, calcStats, formAt, isPhysical, maxHp, movesOf, rootOf, stoneName, typeMult, xpNeed,
  type Mon, type Move, type TypeId,
} from './data';
import { drawMonster, drawOrb, drawPerson, drawStar, mix, rgba, type PersonColors } from './art';
import { DX, DY, MAP_H, MAP_W, T, TILE, genRegion, isSolid, renderMap, type RegionMap, type TownNpc, type Trainer } from './world';

// ---------- AUDIO ----------
class Sound {
  ctx: AudioContext | null = null;
  muted = false;
  private ac(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (C) this.ctx = new C();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(f: number, d = 0.09, type: OscillatorType = 'triangle', vol = 0.14, to?: number, delay = 0) {
    const c = this.ac(); if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + d + 0.02);
  }
  noise(d = 0.1, vol = 0.14, delay = 0) {
    const c = this.ac(); if (!c) return;
    const n = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, n, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(c.destination);
    s.start(c.currentTime + delay);
  }
  click() { this.tone(660, 0.05, 'sine', 0.1, 880); }
  step() { this.tone(150, 0.035, 'sine', 0.04, 110); }
  hit(mult: number) {
    this.noise(0.11, 0.18);
    if (mult > 1) { this.tone(520, 0.09, 'square', 0.14, 920); this.tone(920, 0.12, 'square', 0.12, 1240, 0.07); }
    else if (mult < 1) this.tone(240, 0.12, 'sawtooth', 0.1, 140);
    else this.tone(360, 0.09, 'square', 0.12, 220);
  }
  faint() { this.tone(420, 0.35, 'sawtooth', 0.14, 95); }
  heal() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.13, undefined, i * 0.08)); }
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.14, undefined, i * 0.09)); }
  evo() { [392, 494, 587, 784, 988, 1175].forEach((f, i) => this.tone(f, 0.2, 'sine', 0.14, undefined, i * 0.09)); }
  burst() { [440, 554, 659, 880, 1175, 1319].forEach((f, i) => this.tone(f, 0.18, 'sawtooth', 0.13, undefined, i * 0.06)); }
  shake() { this.tone(440, 0.07, 'sine', 0.11, 520); }
  alert() { this.tone(740, 0.07, 'square', 0.14, 1100); }
}

// ---------- SAVE ----------
const SAVE_KEY = 'monsterQuestSave_v1';
let uidSeq = 1;
export function makeMon(sp: string, level: number, item?: string): Mon {
  const m: Mon = { uid: `${Date.now().toString(36)}_${uidSeq++}`, sp, level, xp: 0, hp: 1, item };
  m.hp = maxHp(m); return m;
}

export interface PlayerState {
  x: number; y: number; px: number; py: number; dir: number;
  moving: boolean; moveT: number; sx: number; sy: number; tx: number; ty: number;
  trail: { x: number; y: number }[];
  region: number;
  team: Mon[]; box: Mon[];
  bag: Record<string, number>; stones: Record<string, boolean>;
  money: number; badges: boolean[];
  defeated: Record<string, boolean>; picked: Record<string, boolean>; talked: Record<string, boolean>;
  seen: Record<string, boolean>; caught: Record<string, boolean>;
  champion: boolean; score: number;
}

export interface Dialogue {
  name: string;
  title: string;
  line: string;
  giftText?: string;
}

const PLAYER_COLORS: PersonColors = { skin: '#f5cfa8', shirt: '#e8453c', pants: '#2f4a7a', hat: '#e8453c', hair: '#2a1d18', role: 'player' };

export type Screen = 'title' | 'starter' | 'world' | 'battle' | 'evolution' | 'victory';
export type Modal = null | 'team' | 'bag' | 'shop' | 'center' | 'map' | 'badges';

interface Particle {
  x: number; y: number; vx: number; vy: number; r: number; color: string;
  life: number; max: number; shape: 'dot' | 'ring' | 'star' | 'leaf'; g?: number;
}
interface Projectile { x0: number; y0: number; x1: number; y1: number; t: number; dur: number; color: string; type: TypeId }
interface OrbAnim {
  item: string; phase: 'throw' | 'absorb' | 'drop' | 'shake' | 'done';
  t: number; shakes: number; cur: number; caught: boolean;
}

export interface Battle {
  kind: 'wild' | 'trainer' | 'gym' | 'tournament';
  enemy: Mon[]; ei: number; pIdx: number;
  pMega: boolean; pMegaUsed: boolean; eMega: boolean;
  synergy: number; burstAnim: number;
  trainer?: { name: string; cls: string; prize: number; colors?: PersonColors; id?: string; gymIdx?: number; tourIdx?: number };
  menu: boolean; log: string;
  anim: { pLunge: number; eLunge: number; pFlash: number; eFlash: number; pHide: number; eHide: number; megaAnim: number; shake: number };
  proj: Projectile | null; orb: OrbAnim | null;
  queue: (() => number)[]; wait: number;
  pendingEvos: { mon: Mon; from: string; to: string }[];
}

export type BattleAction =
  | { t: 'move'; move: Move }
  | { t: 'burst' }
  | { t: 'mega' }
  | { t: 'item'; id: string; target?: number }
  | { t: 'switch'; idx: number }
  | { t: 'run' };

// ---------- ENGINE ----------
export class Game {
  screen: Screen = 'title';
  modal: Modal = null;
  dialogue: Dialogue | null = null;
  p!: PlayerState;
  maps: (RegionMap | null)[] = Array(9).fill(null);
  mapCanvas: HTMLCanvasElement | null = null;
  battle: Battle | null = null;
  evoQueue: { mon: Mon; from: string; to: string }[] = [];
  get curEvo() { return this.evoQueue[0]; }
  evoT = 0;
  particles: Particle[] = [];
  toast: { text: string; t: number } | null = null;
  keys = new Set<string>();
  dpad: number | null = null;
  time = 0;
  fade = 0;
  vw = 960; vh = 600;
  sfx = new Sound();
  private subs = new Set<() => void>();
  onChange(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  emit() { this.subs.forEach((f) => f()); }

  notify(text: string, dur = 2.4) { this.toast = { text, t: dur }; this.emit(); }

  hasSave(): boolean {
    try { return typeof localStorage !== 'undefined' && !!localStorage.getItem(SAVE_KEY); } catch { return false; }
  }
  save() {
    if (!this.p) return;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(SAVE_KEY, JSON.stringify(this.p)); } catch { /* ignore */ }
  }
  loadSave(): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return false;
      this.p = JSON.parse(raw);
      if (!this.p.talked) this.p.talked = {};
      this.p.px = this.p.x; this.p.py = this.p.y; this.p.moving = false;
      this.enterRegion(this.p.region, { x: this.p.x, y: this.p.y });
      this.screen = 'world'; this.dialogue = null; this.emit(); return true;
    } catch { return false; }
  }

  startNew(starterId: string) {
    const mon = makeMon(starterId, 5);
    this.p = {
      x: 6, y: 8, px: 6, py: 8, dir: 0, moving: false, moveT: 0, sx: 6, sy: 8, tx: 6, ty: 8,
      trail: [{ x: 6, y: 8 }, { x: 6, y: 7 }],
      region: 0, team: [mon], box: [],
      bag: { potion: 5, orb: 10, great: 2, revive: 1 },
      stones: { [starterId]: true },
      money: 900, badges: Array(8).fill(false),
      defeated: {}, picked: {}, talked: {},
      seen: { [starterId]: true }, caught: { [starterId]: true },
      champion: false, score: 0,
    };
    this.maps = Array(9).fill(null);
    this.enterRegion(0);
    this.screen = 'world';
    this.dialogue = null;
    this.notify(`Chose ${SPECIES[starterId].name}! Speak with ${REGIONS[0].sageName} by the fountain!`);
    this.save(); this.emit();
  }

  getMap(i = this.p.region): RegionMap {
    if (!this.maps[i]) this.maps[i] = genRegion(i);
    return this.maps[i]!;
  }
  gateOpen(i = this.p.region) { return i < 8 && !!this.p.badges[i]; }
  rebuildMapCanvas() { this.mapCanvas = renderMap(this.getMap(), this.p.region, this.gateOpen()); }

  enterRegion(i: number, pos?: { x: number; y: number }) {
    this.p.region = i;
    const m = this.getMap(i);
    const sp = pos ?? m.spawn;
    this.p.x = sp.x; this.p.y = sp.y; this.p.px = sp.x; this.p.py = sp.y;
    this.p.moving = false;
    this.p.trail = [{ x: sp.x, y: sp.y }, { x: Math.max(1, sp.x - 1), y: sp.y }];
    this.dialogue = null;
    this.rebuildMapCanvas();
    this.fade = 0.45;
  }

  travelTo(i: number) {
    if (i > this.highestRegion() || this.screen !== 'world') return;
    this.modal = null; this.enterRegion(i);
    this.notify(`${REGIONS[i].name} — ${REGIONS[i].town}`);
    this.save(); this.emit();
  }
  highestRegion(): number {
    let r = 0;
    for (let i = 0; i < 8; i++) if (this.p.badges[i]) r = i + 1; else break;
    return r;
  }

  // ---------- NPC STORY & DIALOGUE ----------
  nearbyNpc(): TownNpc | null {
    if (!this.p || this.screen !== 'world') return null;
    const m = this.getMap();
    const fx = this.p.x + DX[this.p.dir], fy = this.p.y + DY[this.p.dir];
    const faced = m.npcs.find((n) => n.x === fx && n.y === fy);
    if (faced) return faced;
    return m.npcs.find((n) => Math.abs(n.x - this.p.x) + Math.abs(n.y - this.p.y) === 1) ?? null;
  }

  talkToNpc(npc = this.nearbyNpc()): boolean {
    if (!npc) return false;
    const dx = npc.x - this.p.x, dy = npc.y - this.p.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      if (dy > 0) { this.p.dir = 0; npc.dir = 3; }
      else if (dy < 0) { this.p.dir = 3; npc.dir = 0; }
      else if (dx < 0) { this.p.dir = 1; npc.dir = 2; }
      else { this.p.dir = 2; npc.dir = 1; }
    }
    let giftText: string | undefined;
    if (!this.p.talked[npc.id]) {
      this.p.talked[npc.id] = true;
      this.p.score += 100;
      if (npc.gift && ITEMS[npc.gift]) {
        const qty = npc.gift === 'great' ? 3 : 1;
        this.p.bag[npc.gift] = (this.p.bag[npc.gift] || 0) + qty;
        giftText = `Received ${ITEMS[npc.gift].icon} ${ITEMS[npc.gift].name}${qty > 1 ? ` ×${qty}` : ''}!`;
        this.sfx.heal();
      } else {
        this.sfx.click();
      }
      this.burstWorld(npc.x * TILE + 24, npc.y * TILE + 20, '#ffd23f', 16);
      this.save();
    } else {
      this.sfx.click();
    }
    this.dialogue = { name: npc.name, title: npc.title, line: npc.line, giftText };
    this.emit();
    return true;
  }

  closeDialogue() {
    if (this.dialogue) {
      this.dialogue = null;
      this.sfx.click();
      this.emit();
    }
  }

  // ---------- INPUT ----------
  keyDown(code: string) {
    this.keys.add(code);
    if (code === 'Escape') {
      if (this.dialogue) { this.closeDialogue(); return; }
      if (this.modal) { this.modal = null; this.emit(); return; }
    }
    if ((code === 'Space' || code === 'Enter' || code === 'KeyE') && this.screen === 'world' && !this.modal) {
      if (this.dialogue) { this.closeDialogue(); return; }
      if (this.nearbyNpc()) { this.talkToNpc(); return; }
    }
    if (this.screen === 'battle' && this.battle?.menu) {
      const m = movesOf(this.activePlayer());
      if (code === 'Digit1' && m[0]) this.act({ t: 'move', move: m[0] });
      if (code === 'Digit2' && m[1]) this.act({ t: 'move', move: m[1] });
      if (code === 'Digit3' && m[2]) this.act({ t: 'move', move: m[2] });
      if (code === 'Digit4' && m[3]) this.act({ t: 'move', move: m[3] });
      if (code === 'KeyE' && this.canMega()) this.act({ t: 'mega' });
      if (code === 'KeyQ' && this.canBurst()) this.act({ t: 'burst' });
    }
  }
  keyUp(code: string) { this.keys.delete(code); }

  private wantDir(): number | null {
    if (this.dpad !== null) return this.dpad;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) return 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) return 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) return 2;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) return 3;
    return null;
  }

  // ---------- UPDATE ----------
  update(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt);
    if (this.toast) { this.toast.t -= dt; if (this.toast.t <= 0) { this.toast = null; this.emit(); } }
    this.updateParticles(dt);

    if (this.screen === 'world') this.updateWorld(dt);
    else if (this.screen === 'battle') this.updateBattle(dt);
    else if (this.screen === 'evolution') {
      this.evoT += dt;
      if (Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2;
        this.particles.push({
          x: this.vw / 2 + Math.cos(a) * 30, y: this.vh / 2 + Math.sin(a) * 30,
          vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 20, r: 4 + Math.random() * 4,
          color: Math.random() < 0.5 ? '#ffe066' : '#ffffff', life: 0, max: 0.9, shape: 'star',
        });
      }
      if (this.evoT >= 3.2) this.finishOneEvo();
    }
  }

  private updateWorld(dt: number) {
    const p = this.p, m = this.getMap();
    for (const tr of m.trainers) {
      tr.fx += (tr.x - tr.fx) * Math.min(1, dt * 10);
      tr.fy += (tr.y - tr.fy) * Math.min(1, dt * 10);
      if (tr.alert > 0) {
        tr.alert -= dt;
        if (tr.alert <= 0) { this.startTrainerBattle(tr); return; }
      }
    }
    if (this.modal || this.dialogue || m.trainers.some((t) => t.alert > 0)) return;

    if (p.moving) {
      p.moveT += dt * 5.6;
      if (p.moveT >= 1) {
        p.x = p.tx; p.y = p.ty; p.px = p.x; p.py = p.y; p.moving = false; p.moveT = 0;
        this.onArrive();
        if (this.screen !== 'world' || this.modal || this.dialogue) return;
      } else {
        p.px = p.sx + (p.tx - p.sx) * p.moveT;
        p.py = p.sy + (p.ty - p.sy) * p.moveT;
        return;
      }
    }
    const d = this.wantDir();
    if (d !== null) this.step(d);
  }

  private step(d: number) {
    const p = this.p, m = this.getMap();
    p.dir = d;
    const nx = p.x + DX[d], ny = p.y + DY[d];
    if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) return;
    const tile = m.tiles[ny * m.w + nx];
    if (tile === T.GATE && !this.gateOpen()) {
      this.notify(`Locked! Beat Leader ${REGIONS[p.region].leader} at the Gym first.`);
      return;
    }
    if (isSolid(tile) && tile !== T.GATE) return;
    const npc = m.npcs.find((n) => n.x === nx && n.y === ny);
    if (npc) {
      this.talkToNpc(npc);
      return;
    }
    const tr = m.trainers.find((t) => t.x === nx && t.y === ny);
    if (tr) {
      if (!p.defeated[tr.id]) { tr.dir = [3, 2, 1, 0][d]; this.startTrainerBattle(tr); }
      return;
    }
    p.trail.unshift({ x: p.x, y: p.y });
    if (p.trail.length > 4) p.trail.pop();
    p.sx = p.x; p.sy = p.y; p.tx = nx; p.ty = ny; p.moving = true; p.moveT = 0;
    this.sfx.step();
  }

  private onArrive() {
    const p = this.p, m = this.getMap();
    const tile = m.tiles[p.y * m.w + p.x];
    // pickup
    const pk = m.pickups.find((o) => o.x === p.x && o.y === p.y && !p.picked[o.id]);
    if (pk) {
      p.picked[pk.id] = true;
      this.sfx.heal();
      if (pk.money) { p.money += pk.money; this.notify(`Found $${pk.money}!`); }
      else if (pk.item) { p.bag[pk.item] = (p.bag[pk.item] || 0) + 1; this.notify(`Found ${ITEMS[pk.item].icon} ${ITEMS[pk.item].name}!`); }
      this.burstWorld(p.x * TILE + 24, p.y * TILE + 24, '#ffe066', 14);
      this.save();
    }
    // doors
    if (tile === T.DOOR_C) { this.healTeam(); this.modal = 'center'; this.emit(); return; }
    if (tile === T.DOOR_M) { this.modal = 'shop'; this.emit(); return; }
    if (tile === T.DOOR_G) {
      p.y += 1; p.py = p.y; p.dir = 3;
      if (p.region === 8) this.startTournament(0);
      else this.startGym(p.region);
      return;
    }
    if (tile === T.GATE && this.gateOpen() && p.region < 8) {
      const next = p.region + 1;
      this.enterRegion(next);
      this.notify(`Entered ${REGIONS[next].name} — ${REGIONS[next].chapter}`);
      this.save(); this.emit(); return;
    }
    if (p.x <= 1 && p.region > 0 && p.dir === 1) {
      const prev = p.region - 1;
      this.enterRegion(prev, { x: MAP_W - 2, y: 8 });
      this.notify(`Back in ${REGIONS[prev].name}`);
      this.save(); this.emit(); return;
    }
    // trainer LOS
    for (const tr of m.trainers) {
      if (p.defeated[tr.id]) continue;
      for (let s = 1; s <= 4; s++) {
        const cx = tr.x + DX[tr.dir] * s, cy = tr.y + DY[tr.dir] * s;
        if (cx === p.x && cy === p.y) {
          tr.x = p.x - DX[tr.dir]; tr.y = p.y - DY[tr.dir];
          tr.alert = 0.55; this.sfx.alert(); return;
        }
        const tt = m.tiles[cy * m.w + cx];
        if (isSolid(tt)) break;
      }
    }
    // wild
    if (tile === T.TALL && Math.random() < 0.16) this.startWild();
  }

  healTeam() {
    for (const m of this.p.team) m.hp = maxHp(m);
    this.sfx.heal();
    this.save();
  }

  // ---------- BATTLE SETUP ----------
  activePlayer(): Mon { return this.p.team[this.battle!.pIdx]; }
  activeEnemy(): Mon { return this.battle!.enemy[this.battle!.ei]; }
  firstAlive(arr: Mon[]): number { return arr.findIndex((m) => m.hp > 0); }

  canMega(): boolean {
    const b = this.battle; if (!b || b.pMegaUsed || b.pMega) return false;
    const m = this.activePlayer();
    return !!this.p.stones[rootOf(m.sp)];
  }

  canBurst(): boolean {
    const b = this.battle;
    return !!b && b.menu && b.synergy >= 100;
  }

  private beginBattle(b: Battle) {
    const pi = this.firstAlive(this.p.team);
    if (pi < 0) { this.healTeam(); }
    b.pIdx = Math.max(0, this.firstAlive(this.p.team));
    for (const em of b.enemy) this.p.seen[em.sp] = true;
    this.battle = b; this.screen = 'battle'; this.modal = null; this.dialogue = null; this.fade = 0.35;
    this.emit();
  }
  private blankBattle(kind: Battle['kind'], enemy: Mon[], log: string, trainer?: Battle['trainer']): Battle {
    return {
      kind, enemy, ei: 0, pIdx: 0, pMega: false, pMegaUsed: false, eMega: false,
      synergy: kind === 'gym' || kind === 'tournament' ? 45 : 30,
      burstAnim: 0,
      trainer, menu: true, log,
      anim: { pLunge: 0, eLunge: 0, pFlash: 0, eFlash: 0, pHide: 0, eHide: 0, megaAnim: 0, shake: 0 },
      proj: null, orb: null, queue: [], wait: 0, pendingEvos: [],
    };
  }

  startWild() {
    const R = REGIONS[this.p.region];
    if (!R.pool.length) return;
    const useRare = R.rare.length > 0 && Math.random() < 0.16;
    const list = useRare ? R.rare : R.pool;
    const root = list[Math.floor(Math.random() * list.length)];
    const lvl = Math.max(2, 2 + this.p.region * 5 + Math.floor(Math.random() * 4));
    const sp = formAt(root, lvl);
    const foe = makeMon(sp, lvl);
    this.beginBattle(this.blankBattle('wild', [foe], `A wild ${SPECIES[sp].name} appeared!`));
  }

  startTrainerBattle(tr: Trainer) {
    const enemy = tr.team.map((d) => makeMon(d.sp, d.level));
    this.beginBattle(this.blankBattle('trainer', enemy, `${tr.name}: "${tr.line}"`,
      { name: tr.name, cls: tr.cls, prize: tr.prize, colors: tr.colors, id: tr.id }));
  }

  startGym(idx: number) {
    const R = REGIONS[idx];
    const base = 7 + idx * 5;
    const relics = ['powerband', 'gaiahammer', 'tidetrident', 'stormlance', 'mindlens', 'solarfist', 'lifecrystal', 'stormlance'];
    const enemy = R.gym.map((sp, k) => makeMon(sp, base + k + (k === R.gym.length - 1 ? 2 : 0), k === R.gym.length - 1 ? relics[idx] : undefined));
    const b = this.blankBattle('gym', enemy, `${R.title} ${R.leader}: "${R.line}"`,
      { name: `${R.title} ${R.leader}`, cls: R.title, prize: 600 + idx * 350, gymIdx: idx,
        colors: { skin: '#f2c9a0', shirt: TYPE_COLOR[R.gymType], pants: '#2a2a3e', hat: TYPE_COLOR[R.gymType], hair: '#231a18', role: 'trainer' } });
    this.beginBattle(b);
  }

  startTournament(round: number) {
    const T0 = TOURNAMENT[round];
    const enemy = T0.team.map((sp, k) => makeMon(sp, T0.lvl + (k === T0.team.length - 1 ? 2 : 0), k === 0 ? 'solarfist' : 'lifecrystal'));
    const b = this.blankBattle('tournament', enemy, `${T0.name}: "${T0.line}"`,
      { name: T0.name, cls: T0.cls, prize: 1500 + round * 1200, tourIdx: round,
        colors: { skin: '#f2c9a0', shirt: round === 2 ? '#ffd23f' : '#7a5ae8', pants: '#222238', hat: round === 2 ? '#ffd23f' : '#44348a', hair: '#1d1830', role: 'trainer' } });
    this.beginBattle(b);
  }

  // ---------- BATTLE FLOW ----------
  private push(fn: () => number) { this.battle!.queue.push(fn); }
  private say(msg: string, w = 0.65) { this.push(() => { this.battle!.log = msg; this.emit(); return w; }); }

  private updateBattle(dt: number) {
    const b = this.battle!;
    // decay anims
    b.anim.pLunge = Math.max(0, b.anim.pLunge - dt * 3.5);
    b.anim.eLunge = Math.max(0, b.anim.eLunge - dt * 3.5);
    b.anim.pFlash = Math.max(0, b.anim.pFlash - dt * 4);
    b.anim.eFlash = Math.max(0, b.anim.eFlash - dt * 4);
    b.anim.shake = Math.max(0, b.anim.shake - dt * 3);
    if (b.burstAnim > 0) b.burstAnim = Math.max(0, b.burstAnim - dt * 1.4);
    if (b.anim.megaAnim > 0) {
      b.anim.megaAnim = Math.max(0, b.anim.megaAnim - dt);
      if (Math.random() < 0.7) {
        const pos = this.playerPos();
        const a = Math.random() * Math.PI * 2;
        this.particles.push({
          x: pos.x + Math.cos(a) * 20, y: pos.y - 50 + Math.sin(a) * 20,
          vx: Math.cos(a) * 110, vy: Math.sin(a) * 110 - 30, r: 5,
          color: Math.random() < 0.5 ? '#ffe066' : TYPE_COLOR[SPECIES[this.activePlayer().sp].types[0]],
          life: 0, max: 0.7, shape: 'star',
        });
      }
    }
    if (b.proj) {
      b.proj.t += dt;
      if (b.proj.t >= b.proj.dur) b.proj = null;
    }
    if (b.orb) this.stepOrb(dt);
    if (b.wait > 0) { b.wait -= dt; return; }
    while (b.queue.length > 0 && b.wait <= 0) {
      const fn = b.queue.shift()!;
      b.wait = fn();
    }
  }

  act(a: BattleAction) {
    const b = this.battle; if (!b || !b.menu) return;
    if (a.t === 'mega') {
      if (!this.canMega()) return;
      b.pMega = true; b.pMegaUsed = true; b.anim.megaAnim = 1.1;
      b.synergy = Math.min(100, b.synergy + 25);
      this.sfx.evo();
      b.log = `${SPECIES[this.activePlayer().sp].name} Mega Evolved! Stats surged +30%!`;
      this.emit(); return;
    }
    b.menu = false; this.emit();

    if (a.t === 'run') {
      if (b.kind !== 'wild') { this.say("Can't flee from a trainer battle!"); this.endTurn(); return; }
      const ps = calcStats(this.activePlayer()).spe, es = calcStats(this.activeEnemy()).spe;
      if (ps >= es || Math.random() < 0.72) {
        this.say('Got away safely!', 0.6);
        this.push(() => { this.closeBattle(); return 0; });
      } else {
        this.say("Couldn't get away!");
        this.queueEnemyMove();
        this.endTurn();
      }
      return;
    }
    if (a.t === 'switch') {
      const target = a.idx;
      if (target === b.pIdx || this.p.team[target].hp <= 0) { b.menu = true; this.emit(); return; }
      this.push(() => { b.pIdx = target; b.pMega = false; b.log = `Go, ${SPECIES[this.activePlayer().sp].name}!`; this.sfx.click(); this.emit(); return 0.6; });
      if (this.activePlayer().hp > 0) this.queueEnemyMove();
      this.endTurn(); return;
    }
    if (a.t === 'item') {
      const def = ITEMS[a.id];
      if (!def || (this.p.bag[a.id] || 0) <= 0) { b.menu = true; this.emit(); return; }
      if (def.kind === 'orb') {
        if (b.kind !== 'wild') { b.menu = true; b.log = "You can't catch another trainer's monster!"; this.emit(); return; }
        this.p.bag[a.id]--;
        this.throwOrb(a.id);
        return;
      }
      const ti = a.target ?? b.pIdx;
      const mon = this.p.team[ti];
      if (def.kind === 'heal') {
        if (mon.hp <= 0 || mon.hp >= maxHp(mon)) { b.menu = true; b.log = "It won't have any effect."; this.emit(); return; }
        this.p.bag[a.id]--;
        this.push(() => {
          const g = Math.min(def.amount!, maxHp(mon) - mon.hp);
          mon.hp += g; this.sfx.heal();
          b.log = `${SPECIES[mon.sp].name} recovered ${g} HP!`; this.emit(); return 0.75;
        });
      } else if (def.kind === 'revive') {
        if (mon.hp > 0) { b.menu = true; b.log = "It isn't fainted!"; this.emit(); return; }
        this.p.bag[a.id]--;
        this.push(() => {
          mon.hp = Math.max(1, Math.floor(maxHp(mon) / 2)); this.sfx.heal();
          b.log = `${SPECIES[mon.sp].name} is back in the fight!`; this.emit(); return 0.75;
        });
      }
      this.queueEnemyMove(); this.endTurn(); return;
    }
    if (a.t === 'burst') {
      if (b.synergy < 100) { b.menu = true; this.emit(); return; }
      const pm = this.activePlayer();
      const burstMv = burstMoveOf(pm);
      this.push(() => {
        b.synergy = 0;
        b.burstAnim = 1.1;
        const healAmt = Math.min(maxHp(pm) - pm.hp, Math.max(10, Math.round(maxHp(pm) * 0.18)));
        pm.hp += healAmt;
        this.sfx.burst();
        const pos = this.playerPos();
        for (let i = 0; i < 26; i++) {
          const ang = (i / 26) * Math.PI * 2;
          this.particles.push({
            x: pos.x, y: pos.y - 46, vx: Math.cos(ang) * 180, vy: Math.sin(ang) * 150,
            r: 6, color: i % 2 ? '#ffd23f' : '#ffffff', life: 0, max: 0.7, shape: 'star',
          });
        }
        b.log = `⚡ SYNERGY OVERDRIVE! ${SPECIES[pm.sp].name} unleashes ${burstMv.name}!`;
        this.emit();
        return 0.65;
      });
      this.queueMove('p', burstMv);
      this.queueMove('e', this.pickEnemyMove());
      this.endTurn();
      return;
    }
    // move
    const pm = this.activePlayer(), em = this.activeEnemy();
    const emv = this.pickEnemyMove();
    const pp = a.move.prio || 0, ep = emv.prio || 0;
    const ps = calcStats(pm).spe * (b.pMega ? 1.3 : 1);
    const es = calcStats(em).spe * (b.eMega ? 1.3 : 1);
    const pFirst = pp !== ep ? pp > ep : ps >= es;
    if (pFirst) { this.queueMove('p', a.move); this.queueMove('e', emv); }
    else { this.queueMove('e', emv); this.queueMove('p', a.move); }
    this.endTurn();
  }

  private pickEnemyMove(): Move {
    const b = this.battle!;
    const em = this.activeEnemy(), pm = this.activePlayer();
    if ((b.kind === 'gym' || b.kind === 'tournament') && b.ei === b.enemy.length - 1 && !b.eMega) {
      b.eMega = true;
      this.say(`Foe ${SPECIES[em.sp].name} unleashed Mega Power!`, 0.8);
    }
    const ms = movesOf(em);
    if (b.kind === 'wild') return ms[Math.floor(Math.random() * ms.length)];
    let best = ms[0], bs = -1;
    for (const mv of ms) {
      const sc = mv.power * typeMult(mv.type, SPECIES[pm.sp].types) * (SPECIES[em.sp].types.includes(mv.type) ? 1.35 : 1) * (0.9 + Math.random() * 0.2);
      if (sc > bs) { bs = sc; best = mv; }
    }
    return best;
  }
  private queueEnemyMove() { this.queueMove('e', this.pickEnemyMove()); }

  private queueMove(who: 'p' | 'e', mv: Move) {
    const b = this.battle!;
    this.push(() => {
      const atk = who === 'p' ? this.activePlayer() : this.activeEnemy();
      const def = who === 'p' ? this.activeEnemy() : this.activePlayer();
      if (atk.hp <= 0 || def.hp <= 0) return 0;
      b.log = `${who === 'p' ? '' : 'Foe '}${SPECIES[atk.sp].name} used ${mv.name}!`;
      if (who === 'p') b.anim.pLunge = 1; else b.anim.eLunge = 1;
      const from = who === 'p' ? this.playerPos() : this.enemyPos();
      const to = who === 'p' ? this.enemyPos() : this.playerPos();
      b.proj = { x0: from.x, y0: from.y - 50, x1: to.x, y1: to.y - 50, t: 0, dur: 0.34, color: mv.burst ? '#ffd23f' : TYPE_COLOR[mv.type], type: mv.type };
      this.emit();
      return 0.36;
    });
    this.push(() => {
      const atk = who === 'p' ? this.activePlayer() : this.activeEnemy();
      const def = who === 'p' ? this.activeEnemy() : this.activePlayer();
      if (atk.hp <= 0 || def.hp <= 0) return 0;
      if (Math.random() * 100 > mv.acc) { b.log = `${SPECIES[atk.sp].name}'s attack missed!`; this.emit(); return 0.65; }
      const { dmg, mult, crit } = this.computeDmg(atk, def, mv, who === 'p' ? b.pMega : b.eMega, who === 'p' ? b.eMega : b.pMega);
      if (mult === 0) { b.log = `It doesn't affect ${SPECIES[def.sp].name}...`; this.emit(); return 0.7; }
      def.hp = Math.max(0, def.hp - dmg);
      if (!mv.burst) {
        if (who === 'p') b.synergy = Math.min(100, b.synergy + (mult > 1 ? 42 : 28));
        else b.synergy = Math.min(100, b.synergy + 24);
      }
      if (who === 'p') b.anim.eFlash = 1; else b.anim.pFlash = 1;
      b.anim.shake = mv.burst ? 1.25 : mult > 1 ? 0.9 : 0.45;
      const to = who === 'p' ? this.enemyPos() : this.playerPos();
      this.spawnHit(to.x, to.y - 50, mv.type, mult > 1 || !!mv.burst ? 26 : 14);
      this.sfx.hit(mult);
      const notes: string[] = [];
      if (crit) notes.push('Critical hit!');
      if (mult >= 2) notes.push("It's super effective!");
      else if (mult < 1) notes.push("It's not very effective...");
      if (notes.length) b.log = notes.join(' ');
      this.emit();
      return 0.65;
    });
    this.push(() => this.checkFaints());
  }

  private computeDmg(atk: Mon, def: Mon, mv: Move, aMega: boolean, dMega: boolean) {
    const as = calcStats(atk), ds = calcStats(def);
    const phys = isPhysical(mv.type);
    const A = (phys ? as.atk : as.spa) * (aMega ? 1.32 : 1);
    const D = (phys ? ds.def : ds.spd) * (dMega ? 1.25 : 1);
    const stab = SPECIES[atk.sp].types.includes(mv.type) ? 1.5 : 1;
    const mult = mv.burst ? Math.max(1, typeMult(mv.type, SPECIES[def.sp].types)) : typeMult(mv.type, SPECIES[def.sp].types);
    const crit = Math.random() < (mv.burst ? 0.25 : 1 / 16);
    const it = atk.item ? ITEMS[atk.item] : undefined;
    let itemK = it?.stat === 'dmg' ? it.mult! : 1;
    if (it?.boostTypes?.includes(mv.type)) itemK *= it.typeMultBonus ?? 1.25;
    const burstK = mv.burst ? 1.2 : 1;
    const base = (((2 * atk.level) / 5 + 2) * mv.power * (A / D)) / 50 + 2;
    const dmg = mult === 0 ? 0 : Math.max(1, Math.floor(base * stab * mult * (crit ? 1.5 : 1) * itemK * burstK * (0.88 + Math.random() * 0.12)));
    return { dmg, mult, crit };
  }

  private checkFaints(): number {
    const b = this.battle!;
    const em = this.activeEnemy(), pm = this.activePlayer();
    if (em.hp <= 0 && b.anim.eHide < 1) {
      b.anim.eHide = 1; this.sfx.faint();
      b.log = `Foe ${SPECIES[em.sp].name} fainted!`;
      this.grantXp(em);
      const next = b.enemy.findIndex((m, idx) => idx > b.ei && m.hp > 0);
      const any = next >= 0 ? next : this.firstAlive(b.enemy);
      if (any >= 0) {
        this.push(() => {
          b.ei = any; b.eMega = false; b.anim.eHide = 0;
          b.log = `${b.trainer?.name ?? 'Foe'} sent out ${SPECIES[this.activeEnemy().sp].name}!`;
          this.emit(); return 0.75;
        });
      } else {
        this.winBattle();
      }
      this.emit(); return 0.7;
    }
    if (pm.hp <= 0) {
      this.sfx.faint();
      const nx = this.firstAlive(this.p.team);
      if (nx >= 0) {
        b.pIdx = nx; b.pMega = false;
        b.log = `${SPECIES[pm.sp].name} fainted! Go, ${SPECIES[this.activePlayer().sp].name}!`;
        b.queue.length = 0; b.menu = true;
        this.emit(); return 0.8;
      }
      // blackout
      b.queue.length = 0;
      const lost = Math.min(this.p.money, 120);
      this.p.money -= lost;
      b.log = `Your team fainted! Rushed back to the Center (-$${lost}).`;
      this.push(() => {
        this.healTeam();
        this.closeBattle(false);
        this.enterRegion(this.p.region);
        this.emit(); return 0;
      });
      this.emit(); return 1.1;
    }
    return 0;
  }

  private grantXp(foe: Mon) {
    const b = this.battle!;
    const mult = b.kind === 'wild' ? 1 : 1.45;
    const base = Math.round(((SPECIES[foe.sp].bst * foe.level) / 9) * mult);
    const active = this.activePlayer();
    for (const m of this.p.team) {
      if (m.hp <= 0) continue;
      const share = m === active ? 1 : 0.45;
      const egg = m.item === 'luckyegg' ? 1.5 : 1;
      const gain = Math.max(4, Math.round(base * share * egg));
      m.xp += gain;
      if (m === active) this.say(`${SPECIES[m.sp].name} gained ${gain} EXP!`, 0.55);
      while (m.xp >= xpNeed(m.level) && m.level < 100) {
        m.xp -= xpNeed(m.level);
        const oldMax = maxHp(m);
        m.level++;
        m.hp += Math.max(1, maxHp(m) - oldMax);
        const nm = movesOf(m);
        const sp = SPECIES[m.sp];
        this.say(`${sp.name} grew to Lv. ${m.level}!`, 0.65);
        // check new move announcement
        if ([8, 12, 18, 26, 32, 38, 44].includes(m.level)) {
          const last = nm[nm.length - 1];
          this.say(`${sp.name} learned ${last.name}!`, 0.65);
        }
        if (sp.evo && m.level >= sp.evo.lvl && !b.pendingEvos.some((e) => e.mon === m)) {
          b.pendingEvos.push({ mon: m, from: m.sp, to: sp.evo.to });
        }
      }
    }
    this.p.score += Math.round(foe.level * 12);
  }

  private winBattle() {
    const b = this.battle!;
    b.queue.length = 0;
    this.push(() => { this.sfx.win(); return 0.1; });
    if (b.kind === 'wild') {
      const cash = 35 + this.activeEnemy().level * 8;
      this.p.money += cash;
      this.say(`Victory! Picked up $${cash}.`, 0.7);
      this.push(() => { this.closeBattle(true); return 0; });
      return;
    }
    const tr = b.trainer!;
    this.p.money += tr.prize;
    this.say(`Defeated ${tr.name}! Won $${tr.prize}!`, 0.9);
    if (tr.id) this.p.defeated[tr.id] = true;

    if (b.kind === 'gym' && tr.gymIdx !== undefined) {
      const R = REGIONS[tr.gymIdx];
      const first = !this.p.badges[tr.gymIdx];
      this.p.badges[tr.gymIdx] = true;
      if (first) {
        this.p.score += 1000;
        const dropRoot = rootOf(R.gym[R.gym.length - 1]);
        this.p.stones[dropRoot] = true;
        this.say(`Received the ${R.badge} from ${R.leader}!`, 1.0);
        this.say(`Found a ${stoneName(dropRoot)}! East gate unlocked!`, 1.0);
      }
      this.push(() => { this.rebuildMapCanvas(); this.closeBattle(true); return 0; });
      return;
    }
    if (b.kind === 'tournament' && tr.tourIdx !== undefined) {
      const next = tr.tourIdx + 1;
      this.p.score += 1500;
      if (next < TOURNAMENT.length) {
        this.say(`Advancing to round ${next + 1}! Your team catches its breath...`, 1.0);
        this.push(() => {
          for (const m of this.p.team) m.hp = Math.min(maxHp(m), m.hp + Math.round(maxHp(m) * 0.4));
          this.startTournament(next);
          return 0;
        });
      } else {
        this.p.champion = true; this.p.score += 5000;
        this.say('You defeated Champion Aurora! You are the new CHAMPION!', 1.3);
        this.push(() => { this.closeBattle(true, true); return 0; });
      }
      return;
    }
    this.push(() => { this.closeBattle(true); return 0; });
  }

  private endTurn() {
    this.push(() => {
      if (this.battle && this.screen === 'battle') { this.battle.menu = true; this.emit(); }
      return 0;
    });
  }

  private closeBattle(runEvos = false, toVictory = false) {
    const evos = runEvos && this.battle ? [...this.battle.pendingEvos] : [];
    this.battle = null;
    this.save();
    if (evos.length > 0) {
      this.evoQueue = evos; this.evoT = 0; this.screen = 'evolution'; this.sfx.evo();
      if (toVictory) (this as unknown as { _afterEvoVictory: boolean })._afterEvoVictory = true;
    } else if (toVictory) {
      this.screen = 'victory';
    } else {
      this.screen = 'world';
    }
    this.fade = 0.3;
    this.emit();
  }

  private finishOneEvo() {
    const cur = this.evoQueue.shift();
    if (cur) {
      const oldMax = maxHp(cur.mon);
      cur.mon.sp = cur.to;
      cur.mon.hp = Math.min(maxHp(cur.mon), cur.mon.hp + Math.max(1, maxHp(cur.mon) - oldMax));
      this.p.seen[cur.to] = true; this.p.caught[cur.to] = true;
      this.p.score += 400;
    }
    if (this.evoQueue.length > 0) { this.evoT = 0; this.sfx.evo(); this.emit(); return; }
    const flag = (this as unknown as { _afterEvoVictory?: boolean });
    if (flag._afterEvoVictory) { flag._afterEvoVictory = false; this.screen = 'victory'; }
    else this.screen = 'world';
    this.save(); this.emit();
  }

  // ---------- CAPTURE ----------
  private throwOrb(itemId: string) {
    const b = this.battle!, foe = this.activeEnemy();
    const mult = ITEMS[itemId].mult || 1;
    const mhp = maxHp(foe);
    const rate = (((3 * mhp - 2 * foe.hp) / (3 * mhp)) * SPECIES[foe.sp].cr * mult) / 255;
    const p = Math.min(0.97, Math.max(0.06, rate));
    const caught = Math.random() < p;
    const shakes = caught ? 3 : Math.floor(Math.random() * 3);
    b.orb = { item: itemId, phase: 'throw', t: 0, shakes, cur: 0, caught };
    b.log = `You threw a ${ITEMS[itemId].name}!`;
    this.sfx.tone(380, 0.14, 'sine', 0.12, 720);
    this.emit();
  }

  private stepOrb(dt: number) {
    const b = this.battle!, o = b.orb!;
    o.t += dt;
    const ep = this.enemyPos();
    if (o.phase === 'throw' && o.t >= 0.45) {
      o.phase = 'absorb'; o.t = 0;
      this.spawnHit(ep.x, ep.y - 45, 'psychic', 16);
      this.sfx.tone(880, 0.15, 'sine', 0.13, 440);
    } else if (o.phase === 'absorb') {
      b.anim.eHide = Math.min(1, o.t / 0.3);
      if (o.t >= 0.32) { o.phase = 'drop'; o.t = 0; }
    } else if (o.phase === 'drop' && o.t >= 0.28) {
      o.phase = 'shake'; o.t = 0;
    } else if (o.phase === 'shake') {
      if (o.t >= 0.62) {
        o.t = 0;
        if (o.cur < o.shakes) { o.cur++; this.sfx.shake(); }
        else {
          o.phase = 'done';
          if (o.caught) {
            const foe = this.activeEnemy();
            this.sfx.win();
            this.burstWorld(ep.x, ep.y - 10, '#ffe066', 22, true);
            const firstNew = !this.p.caught[foe.sp];
            this.p.caught[foe.sp] = true; this.p.seen[foe.sp] = true;
            this.p.score += firstNew ? 350 : 120;
            const dest = this.p.team.length < 6 ? 'team' : 'Storage Box';
            if (this.p.team.length < 6) this.p.team.push(foe); else this.p.box.push(foe);
            b.log = `Gotcha! ${SPECIES[foe.sp].name} was caught! (Sent to ${dest})`;
            b.orb = null;
            this.push(() => 1.1);
            this.push(() => { this.closeBattle(true); return 0; });
            this.emit();
          } else {
            b.anim.eHide = 0; b.orb = null;
            this.sfx.tone(240, 0.18, 'sawtooth', 0.13, 140);
            b.log = `Oh no! ${SPECIES[this.activeEnemy().sp].name} broke free!`;
            this.push(() => 0.65);
            this.queueEnemyMove();
            this.endTurn();
            this.emit();
          }
        }
      }
    }
  }

  // ---------- BAG / TEAM ACTIONS OUTSIDE BATTLE ----------
  useBagItem(id: string, targetIdx: number): string {
    const def = ITEMS[id]; if (!def || (this.p.bag[id] || 0) <= 0) return 'None left.';
    const m = this.p.team[targetIdx]; if (!m) return '';
    if (def.kind === 'heal') {
      if (m.hp <= 0 || m.hp >= maxHp(m)) return 'No effect.';
      const g = Math.min(def.amount!, maxHp(m) - m.hp); m.hp += g; this.p.bag[id]--;
      this.sfx.heal(); this.save(); this.emit(); return `${SPECIES[m.sp].name} +${g} HP!`;
    }
    if (def.kind === 'revive') {
      if (m.hp > 0) return 'Already awake.';
      m.hp = Math.max(1, Math.floor(maxHp(m) / 2)); this.p.bag[id]--;
      this.sfx.heal(); this.save(); this.emit(); return `${SPECIES[m.sp].name} revived!`;
    }
    if (def.kind === 'candy') {
      if (m.level >= 100) return 'Max level!';
      this.p.bag[id]--;
      const old = maxHp(m); m.level++; m.xp = 0; m.hp += Math.max(1, maxHp(m) - old);
      const sp = SPECIES[m.sp];
      this.sfx.heal();
      if (sp.evo && m.level >= sp.evo.lvl) {
        this.modal = null; this.evoQueue = [{ mon: m, from: m.sp, to: sp.evo.to }]; this.evoT = 0; this.screen = 'evolution'; this.sfx.evo();
      }
      this.save(); this.emit();
      return `${sp.name} grew to Lv. ${m.level}!`;
    }
    if (def.kind === 'held') {
      if (m.item) this.p.bag[m.item] = (this.p.bag[m.item] || 0) + 1;
      m.item = id; this.p.bag[id]--;
      m.hp = Math.min(m.hp, maxHp(m));
      this.sfx.click(); this.save(); this.emit();
      return `Equipped ${def.name} on ${SPECIES[m.sp].name}!`;
    }
    return 'Use that in battle!';
  }

  unequip(mon: Mon) {
    if (!mon.item) return;
    this.p.bag[mon.item] = (this.p.bag[mon.item] || 0) + 1;
    mon.item = undefined; mon.hp = Math.min(mon.hp, maxHp(mon));
    this.sfx.click(); this.save(); this.emit();
  }
  swapTeam(a: number, b: number) {
    const t = this.p.team; [t[a], t[b]] = [t[b], t[a]];
    this.sfx.click(); this.save(); this.emit();
  }
  toBox(teamIdx: number) {
    if (this.p.team.length <= 1) { this.notify('Keep at least one monster in your party!'); return; }
    const [m] = this.p.team.splice(teamIdx, 1); this.p.box.push(m);
    this.sfx.click(); this.save(); this.emit();
  }
  fromBox(boxIdx: number) {
    if (this.p.team.length >= 6) { this.notify('Party is full (6/6)! Deposit one first.'); return; }
    const [m] = this.p.box.splice(boxIdx, 1); this.p.team.push(m);
    this.sfx.click(); this.save(); this.emit();
  }
  buyItem(id: string, qty = 1) {
    const d = ITEMS[id]; const cost = d.price * qty;
    if (this.p.money < cost) { this.notify('Not enough money!'); return; }
    this.p.money -= cost; this.p.bag[id] = (this.p.bag[id] || 0) + qty;
    this.sfx.click(); this.save(); this.emit();
  }
  buyStone(root: string, price: number) {
    if (this.p.stones[root]) return;
    if (this.p.money < price) { this.notify('Not enough money!'); return; }
    this.p.money -= price; this.p.stones[root] = true;
    this.sfx.evo(); this.notify(`Obtained ${stoneName(root)}!`); this.save(); this.emit();
  }

  // ---------- PARTICLES ----------
  private spawnHit(x: number, y: number, type: TypeId, n: number) {
    const col = TYPE_COLOR[type];
    this.particles.push({ x, y, vx: 0, vy: 0, r: 10, color: col, life: 0, max: 0.35, shape: 'ring' });
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 170;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, r: 4 + Math.random() * 5,
        color: i % 3 === 0 ? '#ffffff' : col, life: 0, max: 0.45 + Math.random() * 0.25,
        shape: type === 'grass' ? 'leaf' : type === 'electric' || type === 'psychic' ? 'star' : 'dot', g: 220,
      });
    }
  }
  private burstWorld(x: number, y: number, col: string, n: number, screenSpace = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 110;
      this.particles.push({
        x: screenSpace ? x : x - this.camX(), y: screenSpace ? y : y - this.camY(),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, r: 4 + Math.random() * 3,
        color: i % 2 ? col : '#fff', life: 0, max: 0.6, shape: 'star',
      });
    }
  }
  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt; if (p.life >= p.max) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.g) p.vy += p.g * dt;
    }
  }
  private drawParticles(c: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const k = 1 - p.life / p.max;
      c.save(); c.globalAlpha = Math.max(0, k);
      if (p.shape === 'ring') {
        c.strokeStyle = p.color; c.lineWidth = 4 * k;
        c.beginPath(); c.arc(p.x, p.y, p.r + (1 - k) * 58, 0, Math.PI * 2); c.stroke();
      } else if (p.shape === 'star') {
        c.fillStyle = p.color; drawStar(c, p.x, p.y, p.r * (0.5 + k * 0.6), p.life * 6); c.fill();
      } else if (p.shape === 'leaf') {
        c.translate(p.x, p.y); c.rotate(p.life * 8); c.fillStyle = p.color;
        c.beginPath(); c.ellipse(0, 0, p.r, p.r * 0.5, 0, 0, Math.PI * 2); c.fill();
      } else {
        c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.r * k, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    }
  }

  // ---------- RENDER ----------
  private camX() {
    const mw = MAP_W * TILE;
    if (mw <= this.vw) return -(this.vw - mw) / 2;
    return Math.max(0, Math.min(mw - this.vw, this.p.px * TILE + TILE / 2 - this.vw / 2));
  }
  private camY() {
    const mh = MAP_H * TILE;
    if (mh <= this.vh) return -(this.vh - mh) / 2;
    return Math.max(0, Math.min(mh - this.vh, this.p.py * TILE + TILE / 2 - this.vh / 2));
  }
  private playerPos() { return { x: this.vw * 0.25, y: this.vh * 0.62 }; }
  private enemyPos() { return { x: this.vw * 0.74, y: this.vh * 0.36 }; }

  render(c: CanvasRenderingContext2D, w: number, h: number) {
    this.vw = w; this.vh = h;
    if (this.screen === 'title' || this.screen === 'starter') { this.drawTitleBg(c, w, h); }
    else if (this.screen === 'world') this.drawWorld(c, w, h);
    else if (this.screen === 'battle') this.drawBattle(c, w, h);
    else if (this.screen === 'evolution') this.drawEvolution(c, w, h);
    else if (this.screen === 'victory') this.drawVictoryBg(c, w, h);

    this.drawParticles(c);
    if (this.fade > 0) { c.fillStyle = `rgba(15,15,28,${Math.min(1, this.fade * 2)})`; c.fillRect(0, 0, w, h); }
  }

  private drawTitleBg(c: CanvasRenderingContext2D, w: number, h: number) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3a6fe8'); g.addColorStop(0.58, '#8fd4ff'); g.addColorStop(1, '#baf2c2');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // clouds
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 230 + this.time * (14 + i * 3)) % (w + 260)) - 130;
      const cy = 60 + (i % 3) * 55;
      c.beginPath(); c.arc(cx, cy, 34, 0, 7); c.arc(cx + 28, cy + 4, 26, 0, 7); c.arc(cx - 26, cy + 8, 22, 0, 7); c.fill();
    }
    // rolling hills
    c.fillStyle = '#6ccf62';
    c.beginPath(); c.moveTo(0, h * 0.74);
    for (let x = 0; x <= w; x += 40) c.lineTo(x, h * 0.74 + Math.sin(x * 0.006 + 1) * 26);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.fillStyle = '#4fb04c';
    c.beginPath(); c.moveTo(0, h * 0.84);
    for (let x = 0; x <= w; x += 40) c.lineTo(x, h * 0.84 + Math.sin(x * 0.009 + 3) * 18);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    if (this.screen === 'title') {
      drawMonster(c, 'infernox', w * 0.14, h * 0.86, 130, { facing: 1, t: this.time, item: 'solarfist' });
      drawMonster(c, 'leviathor', w * 0.86, h * 0.86, 130, { facing: -1, t: this.time + 1, item: 'tidetrident' });
      drawMonster(c, 'drakonor', w * 0.86, h * 0.34, 110, { facing: -1, t: this.time + 2, mega: true });
    }
  }

  private drawWorld(c: CanvasRenderingContext2D, w: number, h: number) {
    const pal = REGIONS[this.p.region].pal;
    c.fillStyle = mix(pal.tree, '#0a0e18', 0.45); c.fillRect(0, 0, w, h);
    if (!this.mapCanvas) this.rebuildMapCanvas();
    const cx = Math.round(this.camX()), cy = Math.round(this.camY());
    c.save(); c.translate(-cx, -cy);
    if (this.mapCanvas) c.drawImage(this.mapCanvas, 0, 0);
    const m = this.getMap();

    // Animated fountain water droplets & ripples
    for (const f of m.fountains) {
      const fx = f.x * TILE + 24, fy = f.y * TILE + 24;
      const r = 6 + ((this.time * 12) % 9);
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(fx, fy + 2, r, 0, Math.PI * 2); c.stroke();
      for (let k = 0; k < 4; k++) {
        const a = this.time * 2.8 + (k * Math.PI) / 2;
        const p = (this.time * 2.2 + k * 0.25) % 1;
        const dx = Math.cos(a) * p * 11;
        const dy = -Math.sin(p * Math.PI) * 12 + p * 4;
        c.fillStyle = '#dff6ff';
        c.beginPath(); c.arc(fx + dx, fy - 4 + dy, 2.2, 0, 7); c.fill();
      }
    }

    // Warm street lamp glow halos
    for (const lm of m.lamps) {
      const lx = lm.x * TILE + 24, ly = lm.y * TILE + 10;
      const g = c.createRadialGradient(lx, ly, 2, lx, ly, 34 + Math.sin(this.time * 4) * 3);
      g.addColorStop(0, 'rgba(255,235,140,0.45)');
      g.addColorStop(1, 'rgba(255,210,80,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(lx, ly, 36, 0, Math.PI * 2); c.fill();
    }

    // pickups
    for (const pk of m.pickups) {
      if (this.p.picked[pk.id]) continue;
      const bob = Math.sin(this.time * 4 + pk.x) * 3;
      drawOrb(c, pk.x * TILE + 24, pk.y * TILE + 26 + bob, 11, 0, pk.money ? '#f5b932' : '#e8453c');
    }

    // depth-sorted actors
    const actors: { y: number; draw: () => void }[] = [];
    // follower monster
    const lead = this.p.team.find((mm) => mm.hp > 0) || this.p.team[0];
    if (lead && this.p.trail[0]) {
      const fx = this.p.moving ? this.p.trail[0].x + (this.p.sx - this.p.trail[0].x) * this.p.moveT : this.p.trail[0].x;
      const fy = this.p.moving ? this.p.trail[0].y + (this.p.sy - this.p.trail[0].y) * this.p.moveT : this.p.trail[0].y;
      actors.push({
        y: fy,
        draw: () => drawMonster(c, lead.sp, fx * TILE + 24, fy * TILE + 40 + Math.abs(Math.sin(this.time * 6)) * -2, 38,
          { facing: this.p.px >= fx ? 1 : -1, t: this.time, item: lead.item }),
      });
    }
    actors.push({
      y: this.p.py,
      draw: () => drawPerson(c, this.p.px * TILE + 24, this.p.py * TILE + 42, this.p.dir, this.p.moving ? this.p.moveT : 0, PLAYER_COLORS, 0.92, this.time),
    });

    // Friendly Town NPCs
    for (const npc of m.npcs) {
      actors.push({
        y: npc.y,
        draw: () => {
          drawPerson(c, npc.x * TILE + 24, npc.y * TILE + 42, npc.dir, 0, npc.colors, 0.92, this.time + npc.x);
          const hasGift = !this.p.talked[npc.id] && !!npc.gift;
          const bob = Math.sin(this.time * 4.2 + npc.x) * 2.5;
          const bx = npc.x * TILE + 24, by = npc.y * TILE - 18 + bob;
          c.fillStyle = hasGift ? '#ffd23f' : '#ffffff';
          c.strokeStyle = '#1d1a33'; c.lineWidth = 2;
          c.beginPath(); c.roundRect(bx - 12, by - 10, 24, 18, 6); c.fill(); c.stroke();
          c.font = '11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillStyle = '#1d1a33';
          c.fillText(hasGift ? '🎁' : '💬', bx, by - 1);
        },
      });
    }

    for (const tr of m.trainers) {
      actors.push({
        y: tr.fy,
        draw: () => {
          const walk = Math.hypot(tr.x - tr.fx, tr.y - tr.fy) > 0.05 ? (this.time * 4) % 1 : 0;
          drawPerson(c, tr.fx * TILE + 24, tr.fy * TILE + 42, tr.dir, walk, tr.colors, 0.92, this.time);
          if (this.p.defeated[tr.id]) {
            c.fillStyle = 'rgba(30,220,100,0.9)'; c.beginPath(); c.arc(tr.fx * TILE + 38, tr.fy * TILE + 4, 7, 0, 7); c.fill();
          } else if (tr.alert > 0) {
            c.fillStyle = '#fff'; c.strokeStyle = '#1d1a33'; c.lineWidth = 2.5;
            c.beginPath(); c.roundRect(tr.fx * TILE + 14, tr.fy * TILE - 22, 20, 22, 5); c.fill(); c.stroke();
            c.fillStyle = '#e8453c'; c.font = 'bold 16px system-ui'; c.textAlign = 'center';
            c.fillText('!', tr.fx * TILE + 24, tr.fy * TILE - 6);
          }
        },
      });
    }
    actors.sort((a, b) => a.y - b.y).forEach((a) => a.draw());

    // tall-grass foreground blades over player feet
    const pt = m.tiles[this.p.y * m.w + this.p.x];
    if (pt === T.TALL) {
      c.strokeStyle = pal.tall2; c.lineWidth = 3;
      const gx = this.p.px * TILE + 24, gy = this.p.py * TILE + 42;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(gx + i * 6, gy + 2); c.lineTo(gx + i * 6 + 2, gy - 8); c.stroke(); }
    }
    c.restore();
  }

  private drawBattle(c: CanvasRenderingContext2D, w: number, h: number) {
    const b = this.battle!;
    const pal = REGIONS[this.p.region].pal;
    const sh = b.anim.shake > 0 ? (Math.random() - 0.5) * 12 * b.anim.shake : 0;
    c.save(); c.translate(sh, sh * 0.6);

    // sky
    const g = c.createLinearGradient(0, 0, 0, h * 0.68);
    g.addColorStop(0, pal.skyTop); g.addColorStop(1, pal.skyBot);
    c.fillStyle = g; c.fillRect(-20, -20, w + 40, h * 0.7 + 20);

    if (b.burstAnim > 0) {
      c.fillStyle = rgba('#ffd23f', b.burstAnim * 0.25);
      c.fillRect(-20, -20, w + 40, h + 40);
    }

    // distant silhouettes
    c.fillStyle = rgba(pal.tree, 0.35);
    c.beginPath(); c.moveTo(0, h * 0.52);
    for (let x = 0; x <= w; x += 60) c.lineTo(x, h * 0.46 - Math.abs(Math.sin(x * 0.01 + this.p.region)) * 55);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    // ground
    const gg = c.createLinearGradient(0, h * 0.48, 0, h);
    gg.addColorStop(0, pal.ground2); gg.addColorStop(1, mix(pal.ground, '#000000', 0.25));
    c.fillStyle = gg; c.fillRect(-20, h * 0.48, w + 40, h * 0.55);

    const pp = this.playerPos(), ep = this.enemyPos();
    // platforms
    const plat = (x: number, y: number, rx: number, ry: number) => {
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(x, y + 7, rx * 1.03, ry * 1.05, 0, 0, 7); c.fill();
      c.fillStyle = pal.path; c.strokeStyle = mix(pal.ground2, '#000000', 0.35); c.lineWidth = 4;
      c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, y - 2, rx * 0.82, ry * 0.72, 0, 0, 7); c.stroke();
    };
    plat(ep.x, ep.y + 8, Math.min(150, w * 0.16), 30);
    plat(pp.x, pp.y + 10, Math.min(180, w * 0.19), 36);

    // enemy trainer sprite behind platform
    if (b.trainer?.colors) {
      drawPerson(c, ep.x + Math.min(130, w * 0.14), ep.y - 4, 0, 0, b.trainer.colors, 1.05, this.time);
    }

    const mSize = Math.min(165, Math.max(105, Math.min(w, h) * 0.23));
    const em = this.activeEnemy(), pm = this.activePlayer();
    // enemy monster
    if (b.anim.eHide < 1) {
      const lx = -Math.sin(b.anim.eLunge * Math.PI) * 55;
      const ly = Math.sin(b.anim.eLunge * Math.PI) * 24;
      drawMonster(c, em.sp, ep.x + lx, ep.y + ly, mSize * 0.94 * (1 - b.anim.eHide * 0.85), {
        facing: -1, t: this.time, mega: b.eMega, flash: b.anim.eFlash, alpha: 1 - b.anim.eHide, shadow: false, item: em.item,
      });
    }
    // player monster
    if (pm.hp > 0) {
      const lx = Math.sin(b.anim.pLunge * Math.PI) * 60;
      const ly = -Math.sin(b.anim.pLunge * Math.PI) * 26;
      drawMonster(c, pm.sp, pp.x + lx, pp.y + ly, mSize * 1.06, {
        facing: 1, t: this.time, mega: b.pMega, burst: b.synergy >= 100 || b.burstAnim > 0, flash: b.anim.pFlash, shadow: false, item: pm.item,
      });
    }

    // projectile
    if (b.proj) {
      const p = b.proj, k = Math.min(1, p.t / p.dur);
      const x = p.x0 + (p.x1 - p.x0) * k, y = p.y0 + (p.y1 - p.y0) * k - Math.sin(k * Math.PI) * 40;
      const g2 = c.createRadialGradient(x, y, 2, x, y, 32);
      g2.addColorStop(0, '#fff'); g2.addColorStop(0.4, p.color); g2.addColorStop(1, rgba(p.color, 0));
      c.fillStyle = g2; c.beginPath(); c.arc(x, y, 32, 0, 7); c.fill();
      for (let i = 1; i <= 4; i++) {
        const kk = Math.max(0, k - i * 0.05);
        const tx = p.x0 + (p.x1 - p.x0) * kk, ty = p.y0 + (p.y1 - p.y0) * kk - Math.sin(kk * Math.PI) * 40;
        c.fillStyle = rgba(p.color, 0.45 - i * 0.09); c.beginPath(); c.arc(tx, ty, 14 - i * 2, 0, 7); c.fill();
      }
    }

    // capture orb
    if (b.orb) {
      const o = b.orb;
      const col = o.item === 'ultra' ? '#f5c430' : o.item === 'great' ? '#3c8ae8' : '#e8453c';
      let ox = ep.x, oy = ep.y, rot = 0, open = 0;
      if (o.phase === 'throw') {
        const k = o.t / 0.45;
        ox = pp.x + (ep.x - pp.x) * k; oy = pp.y - 40 + (ep.y - 60 - (pp.y - 40)) * k - Math.sin(k * Math.PI) * 130;
        rot = k * 11;
      } else if (o.phase === 'absorb') { oy = ep.y - 60; open = Math.sin((o.t / 0.32) * Math.PI); }
      else if (o.phase === 'drop') { const k = o.t / 0.28; oy = ep.y - 60 + k * k * 60; }
      else if (o.phase === 'shake') { rot = Math.sin(o.t * 22) * 0.4 * Math.max(0, 1 - o.t * 1.6); }
      drawOrb(c, ox, oy, 17, rot, col, open);
    }
    c.restore();
  }

  private drawEvolution(c: CanvasRenderingContext2D, w: number, h: number) {
    const cur = this.evoQueue[0]; if (!cur) return;
    const g = c.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, '#5a3ec8'); g.addColorStop(1, '#0d0a22');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    // rotating beams
    c.save(); c.translate(w / 2, h * 0.52); c.rotate(this.evoT * 0.8);
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.fillStyle = 'rgba(255,230,130,0.09)';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-36, -Math.max(w, h)); c.lineTo(36, -Math.max(w, h)); c.closePath(); c.fill();
    }
    c.restore();
    const k = this.evoT / 3.2;
    const showNew = k > 0.62 ? true : k > 0.28 ? Math.sin(this.evoT * (14 + k * 35)) > 0 : false;
    const white = k > 0.25 && k < 0.72 ? Math.min(1, Math.sin(((k - 0.25) / 0.47) * Math.PI) * 1.2) : 0;
    const sp = showNew ? cur.to : cur.from;
    const pulse = 1 + (k > 0.62 ? Math.sin((k - 0.62) * 12) * 0.06 : 0);
    drawMonster(c, sp, w / 2, h * 0.64, Math.min(w, h) * 0.34 * pulse, { t: this.time, flash: white, mega: k > 0.7, item: cur.mon.item });
  }

  private drawVictoryBg(c: CanvasRenderingContext2D, w: number, h: number) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1c1442'); g.addColorStop(0.6, '#472c8a'); g.addColorStop(1, '#f4a640');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (Math.random() < 0.35) {
      this.particles.push({
        x: Math.random() * w, y: -10, vx: (Math.random() - 0.5) * 40, vy: 70 + Math.random() * 60,
        r: 5, color: ['#ffd23f', '#ff6fb5', '#6ec6ff', '#6ccf5a'][Math.floor(Math.random() * 4)],
        life: 0, max: 4, shape: 'star',
      });
    }
  }
}
