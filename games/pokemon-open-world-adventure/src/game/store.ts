import { objectiveEvidence } from './data/campaign';
import { savePosition, restorePosition } from './data/checkpoints';
import { create } from 'zustand';
import { ALL_SPECIES, LINES, FINAL_FORMS, MAX_LEVEL, statsFor, xpNeed } from './data/species';
import { MOVES } from './data/moves';
import { initialMovesFor, learnAt, repairMonMoves } from './data/moveLogic';
import { QUESTS, QUEST_BY_ID, AUTO_START, type ObjType } from './data/quests';
import { ITEMS, NEW_GAME_ITEMS } from './data/items';
import { REGIONS } from './data/world';
import { rt } from './rt';
import { readSave, writeSave, wipeSave, saveRecovery, SAVE_VERSION } from './persist';

export interface Mon {
  uid: string; sp: string; level: number; xp: number; hp: number; fr: number; moves: string[]; learned: string[];
  orig?: boolean; nick?: string; how?: string; at: number; line?: string;
}
export type Panel = null | 'pause' | 'team' | 'dex' | 'map' | 'journal' | 'inv' | 'settings' | 'sanct' | 'shop' | 'tutor' | 'care' | 'help' | 'powers';
export type Quality = 'low' | 'med' | 'high';

export const DEFAULT_KEYS: Record<string, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', descend: 'ControlLeft',
  move1: 'KeyE', move2: 'KeyR', move3: 'KeyF', move4: 'KeyV', switch: 'Tab', interact: 'KeyQ', ball: 'KeyB', feed: 'KeyZ',
  mega: 'KeyG', megaY: 'KeyH', evolve: 'KeyY', target: 'KeyT', cycleBall: 'KeyX', map: 'KeyM', journal: 'KeyJ', inventory: 'KeyI', dex: 'KeyP', team: 'KeyC', max: 'KeyU', zmove: 'KeyN', powers: 'KeyL',
};
export const KEY_LABELS: Record<string, string> = {
  forward: 'Move Forward', back: 'Move Back', left: 'Move Left', right: 'Move Right', jump: 'Jump / Ascend / Takeoff (x2)', sprint: 'Sprint / Dodge / Boost',
  descend: 'Descend / Dive / Sneak', move1: 'Move 1', move2: 'Move 2', move3: 'Move 3', move4: 'Move 4 (Ultimate)', switch: 'Switch Pokémon (hold: wheel)',
  interact: 'Interact / Talk / Rescue', ball: 'Throw Poké Ball', feed: 'Feed Berry', mega: 'Mega Evolve / Battle Bond', megaY: 'Mega Evolve (Y form)',
  evolve: 'Evolve', target: 'Switch Target', cycleBall: 'Cycle Ball Type', map: 'World Map', journal: 'Quest Journal', inventory: 'Inventory', dex: 'Pokédex', team: 'Team & Sanctuary', max: 'Dynamax / Gigantamax', zmove: 'Z-Move', powers: 'Powers & Crystals',
};
export interface Settings { sens: number; invertY: boolean; fov: number; quality: Quality; master: number; music: number; sfx: number; amb: number; keys: Record<string, string>; shake: boolean }
const DEF_SETTINGS: Settings = { sens: 1, invertY: false, fov: 65, quality: 'med', master: 0.7, music: 0.5, sfx: 0.8, amb: 0.6, keys: { ...DEFAULT_KEYS }, shake: true };
function loadSettings(): Settings {
  const base = { ...DEF_SETTINGS, keys: { ...DEFAULT_KEYS } };
  try {
    const s = JSON.parse(localStorage.getItem('pw_settings') || 'null');
    if (!s || typeof s !== 'object') return base;
    const out: Settings = { ...base, ...s, keys: { ...DEFAULT_KEYS, ...(s.keys || {}) } };
    if (out.quality !== 'low' && out.quality !== 'med' && out.quality !== 'high') out.quality = base.quality;
    for (const k of ['sens', 'fov', 'master', 'music', 'sfx', 'amb'] as const) {
      if (typeof out[k] !== 'number' || !Number.isFinite(out[k])) (out as unknown as Record<string, number>)[k] = base[k];
    }
    for (const k of ['invertY', 'shake'] as const) if (typeof out[k] !== 'boolean') (out as unknown as Record<string, boolean>)[k] = base[k];
    for (const k of Object.keys(DEFAULT_KEYS)) if (typeof out.keys[k] !== 'string') out.keys[k] = DEFAULT_KEYS[k];
    return out;
  } catch { return base; }
}

export interface Notif { id: number; text: string; kind: string; t: number }
export interface Dialogue { lines: { who: string; text: string }[]; i: number; done?: () => void; doneCalled?: boolean }
export interface QState { state: 'active' | 'done'; prog: number[] }

export const ORIGINALS = ['o_charmander', 'o_torchic', 'o_treecko', 'o_froakie'] as const;
export const TEAM_SLOTS = 6;
export const FLEX_SLOTS = [4, 5] as const; // 0-based slot indexes for flexible slots
export type TeamSlots = [string, string, string, string, string | null, string | null];
export const emptyTeamSlots = (): TeamSlots => ['o_charmander', 'o_torchic', 'o_treecko', 'o_froakie', null, null];
export const normalizeTeamSlots = (raw: unknown, mons: Record<string, Mon>, _unlocked: Record<string, boolean>): TeamSlots => {
  const base = emptyTeamSlots();
  const arr = Array.isArray(raw) ? raw : [];
  for (let i = 0; i < 4; i++) {
    const uid = typeof arr[i] === 'string' ? arr[i] : base[i];
    base[i] = (ORIGINALS as readonly string[]).includes(uid) && mons[uid] ? uid : ORIGINALS[i];
  }
  const used = new Set<string>(base.slice(0, 4).filter((u): u is string => !!u));
  for (const i of FLEX_SLOTS) {
    const uid = arr[i];
    if (typeof uid === 'string' && mons[uid] && !mons[uid].orig && !used.has(uid)) { base[i] = uid as string; used.add(uid); }
    else base[i] = null;
  }
  return base;
};
export const activeTeamUids = (slots: TeamSlots) => slots.filter((u): u is string => !!u);
export const isFlexSlot = (i: number) => i === 4 || i === 5;
export const maxHpOf = (m: Mon) => statsFor(m.sp, m.level).hp;
export const lineOf = (sp: string) => ALL_SPECIES[sp].line ?? ALL_SPECIES[ALL_SPECIES[sp].baseOf ?? sp]?.line;

export function makeOriginal(line: string, level: number): Mon {
  const sp = LINES[line][0];
  const m: Mon = { uid: 'o_' + line, sp, level, xp: 0, hp: 1, fr: 70, moves: ['', '', '', ''], learned: [], orig: true, how: 'orig', at: Date.now(), line };
  for (const [lv, mv] of ALL_SPECIES[sp].learn!) if (lv <= level) learnMove(m, mv);
  repairMonMoves(m);
  m.hp = maxHpOf(m);
  return m;
}
export function learnMove(m: Mon, mv: string): boolean {
  if (!mv || m.learned.includes(mv) || !MOVES[mv]) return false;
  m.learned.push(mv);
  const ult = !!MOVES[mv].ult;
  if (ult) { if (!m.moves[3]) m.moves[3] = mv; }
  else { for (let i = 0; i < 3; i++) if (!m.moves[i]) { m.moves[i] = mv; break; } }
  return true;
}
export function makeWildMon(sp: string, level: number, how: string, fr = 40): Mon {
  const m: Mon = { uid: 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), sp, level, xp: 0, hp: 1, fr, moves: ['', '', '', ''], learned: [], how, at: Date.now() };
  for (const id of initialMovesFor(sp, level)) learnMove(m, id);
  repairMonMoves(m);
  m.hp = maxHpOf(m);
  return m;
}
export const canEvolve = (m: Mon) => { const n = ALL_SPECIES[m.sp].next; return !!n && m.level >= n.level; };
const countFinals = (mons: Record<string, Mon>, unlocked: Record<string, boolean>) => ORIGINALS.filter((u) => unlocked[u] && FINAL_FORMS.includes(mons[u]?.sp)).length;

const CAVES_FOR_MIGRATION = ['waterfall', 'crystal', 'volcanic', 'ruins', 'forest', 'frozen'];

const KNOWN_SAVE_KEYS = new Set(['v', 'savedAt', 'time', 'mons', 'unlocked', 'activeUid', 'teamSlots', 'inv', 'coins', 'dex', 'discRegions', 'discLocs', 'quests', 'flags', 'cleared', 'picked', 'bossesDone', 'freed', 'residents', 'megaEnergy', 'ballSel', 'stats', 'playTime', 'helped', 'pos', 'zCrystals', 'cavesCleared', 'powers', '__saveV']);

function validSave(d: unknown): d is Record<string, unknown> {
  if (!d || typeof d !== 'object') return false;
  const s = d as Record<string, unknown>;
  const mons = s.mons as Record<string, Mon> | undefined;
  if (!mons || typeof mons !== 'object' || !mons.o_charmander) return false;
  for (const u in mons) {
    const m = mons[u];
    if (!m || typeof m.sp !== 'string' || !ALL_SPECIES[m.sp]) return false;
    if (typeof m.level !== 'number' || !Number.isFinite(m.level) || m.level < 1 || m.level > MAX_LEVEL) return false;
    if (typeof m.xp !== 'number' || !Number.isFinite(m.xp) || typeof m.hp !== 'number' || !Number.isFinite(m.hp)) return false;
    if ((m.moves !== undefined && !Array.isArray(m.moves)) || (m.learned !== undefined && !Array.isArray(m.learned))) return false;
  }
  for (const k of ['unlocked', 'inv', 'dex', 'quests', 'flags', 'stats'] as const) {
    if (!s[k] || typeof s[k] !== 'object' || Array.isArray(s[k])) return false;
  }
  for (const k of ['discRegions', 'discLocs', 'cleared', 'picked', 'bossesDone', 'freed', 'residents', 'helped'] as const) {
    if (!Array.isArray(s[k])) return false;
  }
  if (Object.values(s.quests as Record<string, QState>).some((q) => !q || !['active', 'done'].includes(q.state) || !Array.isArray(q.prog) || q.prog.some((n) => !Number.isFinite(n) || n < 0))) return false;
  for (const k of ['discRegions', 'discLocs', 'cleared', 'picked', 'bossesDone', 'freed', 'residents', 'helped'] as const) if ((s[k] as unknown[]).some((v) => typeof v !== 'string')) return false;
  for (const k of ['inv', 'dex', 'stats'] as const) if (Object.values(s[k] as object).some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) return false;
  for (const k of ['coins', 'playTime', 'megaEnergy'] as const) if (s[k] !== undefined && (typeof s[k] !== 'number' || !Number.isFinite(s[k]) || (s[k] as number) < 0)) return false;
  if (s.teamSlots !== undefined && !Array.isArray(s.teamSlots)) return false;
  return true;
}

interface G {
  screen: 'menu' | 'play' | 'ending' | 'projectx';
  panel: Panel; hasSave: boolean | null; savedAt: number; settings: Settings; hud: number;
  notifs: Notif[]; dialogue: Dialogue | null; prompt: string; letterbox: boolean; banner: { text: string; sub: string; t: number } | null;
  fade: number; flashWhite: number; underwater: boolean; oxygen: number; shopKind: string; evoPrompt: string; capture: { text: string; t: number } | null;
  bossBar: { name: string; hp: number; max: number; shield: boolean; note: string } | null; siegeBar: { wave: number; integrity: number; text: string } | null; ringHud: string;
  // persistent
  mons: Record<string, Mon>; unlocked: Record<string, boolean>; activeUid: string; teamSlots: TeamSlots; inv: Record<string, number>; coins: number;
  dex: Record<string, number>; discRegions: string[]; discLocs: string[]; quests: Record<string, QState>; flags: Record<string, boolean>;
  cleared: string[]; picked: string[]; bossesDone: string[]; freed: string[]; residents: string[]; megaEnergy: number; ballSel: string;
  stats: { kills: number; captures: number; recruits: number; deaths: number }; playTime: number; pos: { x: number; y: number; z: number } | null; helped: string[];
  zCrystals: string[]; cavesCleared: string[]; powers: { max: boolean; gmax: string[] }; rawSave: Record<string, unknown>; cave: string | null; interior: string | null;
  // actions
  unlockCrystal(id: string): void; clearCave(id: string): void; unlockMax(): void; unlockGmax(sp: string): void; setCave(id: string | null): void; setInterior(id: string | null): void;
  init(): void; newGame(): void; loadGame(): Promise<boolean>; saveGame(manual?: boolean): Promise<void>; toMenu(): void; setPanel(p: Panel): void;
  setSettings(s: Partial<Settings>): void; bindKey(a: string, code: string): void; resetKeys(): void;
  notify(text: string, kind?: string): void; say(lines: { who: string; text: string }[], done?: () => void): void; advance(): void; setPrompt(p: string): void;
  bump(): void; emit(type: ObjType, key?: string, n?: number): void; startQuest(id: string): void; addItem(id: string, n?: number): void;
  giveXp(uid: string, amt: number): void; evolve(uid: string): void; evolveMon(uid: string): boolean; setMove(uid: string, slot: number, mv: string): void; addMon(m: Mon): void;
  useItem(id: string): boolean; seeDex(sp: string, lvl: 1 | 2): void; discover(kind: 'region' | 'loc', id: string): boolean; syncLevels(uid: string): void;
  setActive(uid: string): void; assignTeamSlot(slot: number, uid: string): boolean; clearTeamSlot(slot: number): boolean; repairMoves(uid: string): boolean; buy(id: string): void; learnTutor(uid: string, mv: string): boolean; releaseToSanctuary(uid: string): void; showBanner(text: string, sub: string): void;
  setFlag(f: string): void;
}

let nid = 0;
export const useGame = create<G>()((set, get) => ({
  screen: 'menu', panel: null, hasSave: null, savedAt: 0, settings: loadSettings(), hud: 0, notifs: [], dialogue: null, prompt: '', letterbox: false, banner: null,
  fade: 0, flashWhite: 0, underwater: false, oxygen: 1, shopKind: '', evoPrompt: '', capture: null, bossBar: null, siegeBar: null, ringHud: '',
  mons: {}, unlocked: {}, activeUid: 'o_charmander', teamSlots: emptyTeamSlots(), inv: {}, coins: 0, dex: {}, discRegions: [], discLocs: [], quests: {}, flags: {}, cleared: [], picked: [], bossesDone: [], freed: [],
  residents: [], megaEnergy: 0, ballSel: 'pokeBall', stats: { kills: 0, captures: 0, recruits: 0, deaths: 0 }, playTime: 0, pos: null, helped: [],
  zCrystals: [], cavesCleared: [], powers: { max: false, gmax: [] }, rawSave: {}, cave: null, interior: null,

  init() { readSave<{ savedAt: number }>(validSave).then((d) => set({ hasSave: !!d, savedAt: d?.savedAt ?? 0 })); },
  newGame() {
    const mons: Record<string, Mon> = {};
    for (const l of Object.keys(LINES)) mons['o_' + l] = makeOriginal(l, 5);
    wipeSave();
    rt.time = 8; rt.weather.kind = 'clear';
    set({
      screen: 'play', panel: null, mons, unlocked: { o_charmander: true }, activeUid: 'o_charmander', teamSlots: emptyTeamSlots(), inv: { ...NEW_GAME_ITEMS }, coins: 100, dex: { charmander: 2 },
      discRegions: ['verdant'], discLocs: [], quests: {}, flags: {}, cleared: [], picked: [], bossesDone: [], freed: [], residents: [], megaEnergy: 0, ballSel: 'pokeBall',
      stats: { kills: 0, captures: 0, recruits: 0, deaths: 0 }, playTime: 0, pos: null, notifs: [], dialogue: null, helped: [], hasSave: false,
      zCrystals: [], cavesCleared: [], powers: { max: false, gmax: [] }, rawSave: {}, cave: null, interior: null,
    });
    for (const q of AUTO_START) get().startQuest(q);
  },
  async loadGame() {
    const d = await readSave<unknown>(validSave);
    if (!validSave(d)) return false;
    try {
      const mons = d.mons as Record<string, Mon>;
      const unlocked = d.unlocked as Record<string, boolean>;
      for (const uid in mons) { repairMonMoves(mons[uid]); if (!mons[uid].orig) unlocked[uid] = true; }
      const teamSlots = normalizeTeamSlots((d as any).teamSlots, mons, unlocked);
      const activeUid = typeof d.activeUid === 'string' && mons[d.activeUid] && activeTeamUids(teamSlots).includes(d.activeUid) ? d.activeUid : teamSlots[0];
      rt.time = typeof d.time === 'number' && Number.isFinite(d.time) ? d.time : 8;
      set({
        screen: 'play', panel: null, mons, unlocked,
        activeUid, teamSlots, inv: d.inv as Record<string, number>,
        coins: (d.coins as number) ?? 0, dex: d.dex as Record<string, number>, discRegions: d.discRegions as string[], discLocs: d.discLocs as string[], quests: d.quests as Record<string, QState>,
        flags: d.flags as Record<string, boolean>, cleared: d.cleared as string[], picked: d.picked as string[], bossesDone: d.bossesDone as string[], freed: d.freed as string[],
        residents: (d.residents as string[]).filter((uid) => !!mons[uid] && !mons[uid].orig && !activeTeamUids(teamSlots).includes(uid)),
        megaEnergy: (d.megaEnergy as number) ?? 0, ballSel: (d.ballSel as string) ?? 'pokeBall', stats: d.stats as G['stats'], playTime: (d.playTime as number) ?? 0,
        pos: restorePosition(d.pos), helped: d.helped as string[], notifs: [], dialogue: null,
        zCrystals: Array.isArray(d.zCrystals) ? d.zCrystals as string[] : [],
        cavesCleared: Array.isArray(d.cavesCleared) ? d.cavesCleared as string[] : [],
        powers: d.powers && typeof d.powers === 'object' ? { max: !!(d.powers as any).max, gmax: Array.isArray((d.powers as any).gmax) ? (d.powers as any).gmax : [] } : { max: false, gmax: [] },
        rawSave: Object.fromEntries(Object.entries(d as Record<string, unknown>).filter(([k]) => !KNOWN_SAVE_KEYS.has(k))),
        cave: null, interior: null,
      });
      const qs = d.quests as Record<string, unknown>;
      const savedNotifs = get().notifs;
      for (const id of AUTO_START) if (!qs[id]) get().startQuest(id);
      for (const c of CAVES_FOR_MIGRATION) if ((d.discLocs as string[]).includes(c)) get().emit('discover', c);
      // Recover missing links in older saves and reconcile out-of-order actions.
      for (const q of QUESTS) if (get().quests[q.id]?.state === 'done') for (const next of q.next ?? []) get().startQuest(next);
      get().emit('flag', '__reconcile__', 0);
      set({ notifs: savedNotifs });
      if (saveRecovery.recovered) get().notify('Recovered your adventure from a valid backup.', 'info');
      return true;
    } catch { return false; }
  },
  async saveGame(manual) {
    const s = get();
    const p = rt.player;
    const data = {
      ...s.rawSave,
      v: SAVE_VERSION, savedAt: Date.now(), time: rt.time, mons: Object.fromEntries(Object.entries(s.mons).map(([uid, m]) => [uid, { ...m, hp: Math.max(0, Math.min(maxHpOf(m), m.hp)) }])), unlocked: s.unlocked, activeUid: s.activeUid, teamSlots: s.teamSlots, inv: s.inv, coins: s.coins, dex: s.dex,
      discRegions: s.discRegions, discLocs: s.discLocs, quests: s.quests, flags: s.flags, cleared: s.cleared, picked: s.picked, bossesDone: s.bossesDone, freed: s.freed,
      residents: s.residents, megaEnergy: s.megaEnergy, ballSel: s.ballSel, stats: s.stats, playTime: s.playTime, helped: s.helped,
      zCrystals: s.zCrystals, cavesCleared: s.cavesCleared, powers: s.powers,
      pos: savePosition(p?.pos ?? null, rt.cave, rt.interior, !!rt.siege, s.pos),
    };
    const ok = await writeSave(data);
    set({ hasSave: ok, savedAt: ok ? data.savedAt : get().savedAt });
    if (manual) get().notify(ok ? 'Game saved.' : 'Save failed!', ok ? 'info' : 'warn');
  },
  toMenu() { rt.playing = false; set({ screen: 'menu', panel: null, dialogue: null }); get().init(); },
  setPanel(p) { set({ panel: p }); if (p && document.pointerLockElement) document.exitPointerLock(); },
  setSettings(s) { const n = { ...get().settings, ...s }; try { localStorage.setItem('pw_settings', JSON.stringify(n)); } catch { /* */ } set({ settings: n }); },
  bindKey(a, code) { const keys = { ...get().settings.keys }; for (const k in keys) if (keys[k] === code && k !== a) keys[k] = keys[a]; keys[a] = code; get().setSettings({ keys }); },
  resetKeys() { get().setSettings({ keys: { ...DEFAULT_KEYS } }); },
  notify(text, kind = 'info') { const n = { id: ++nid, text, kind, t: Date.now() }; set({ notifs: [...get().notifs.slice(-5), n] }); },
  say(lines, done) {
    const prev = get().dialogue;
    if (prev?.done && !prev.doneCalled) { prev.doneCalled = true; try { prev.done(); } catch (e) { console.warn('dialogue callback error', e); } }
    set({ dialogue: { lines, i: 0, done } });
  },
  advance() {
    const d = get().dialogue;
    if (!d) return;
    if (d.i + 1 >= d.lines.length) { set({ dialogue: null }); d.doneCalled = true; d.done?.(); }
    else set({ dialogue: { ...d, i: d.i + 1 } });
  },
  setPrompt(p) { if (get().prompt !== p) set({ prompt: p }); },
  bump() { set({ hud: get().hud + 1 }); },
  showBanner(text, sub) { set({ banner: { text, sub, t: Date.now() } }); },
  setFlag(f) { set({ flags: { ...get().flags, [f]: true } }); },
  unlockCrystal(id) {
    if (get().zCrystals.includes(id)) return;
    set({ zCrystals: [...get().zCrystals, id] });
    get().notify('Z-Crystal unlocked: ' + id.toUpperCase() + '!', 'evo');
  },
  clearCave(id) {
    if (get().cavesCleared.includes(id)) return;
    set({ cavesCleared: [...get().cavesCleared, id] });
  },
  unlockMax() {
    if (get().powers.max) return;
    set({ powers: { ...get().powers, max: true } });
    get().notify('Dynamax energy unlocked!', 'evo');
  },
  unlockGmax(sp) {
    const p = get().powers;
    if (p.gmax.includes(sp)) return;
    set({ powers: { ...p, gmax: [...p.gmax, sp] } });
    get().notify('Gigantamax factor discovered for ' + (ALL_SPECIES[sp]?.name ?? sp) + '!', 'evo');
  },
  setCave(id) { set({ cave: id }); },
  setInterior(id) { set({ interior: id }); },
  syncLevels(uid) {
    const s = get(); const ms = Object.values(s.mons).filter((m) => m.orig && s.unlocked[m.uid] && m.uid !== uid);
    const avg = ms.length ? Math.round(ms.reduce((a, m) => a + m.level, 0) / ms.length) : 5;
    const m = s.mons[uid];
    if (m && m.level < avg - 1) {
      while (m.level < avg - 1) { m.level++; for (const mv of learnAt(m.sp, m.level)) learnMove(m, mv); }
      repairMonMoves(m);
      m.hp = maxHpOf(m); set({ hud: get().hud + 1 });
    }
  },
  emit(type, key, n = 1) {
    if (key && n > 0) set({ flags: { ...get().flags, ['event_' + type + ':' + key]: true } });
    const s = get(); const quests = { ...s.quests }; const done: string[] = []; let changed = false;
    for (const q of QUESTS) {
      const st = quests[q.id];
      if (!st || st.state !== 'active') continue;
      const prog = [...st.prog];
      q.objs.forEach((ob, i) => {
        if (ob.type !== type) return;
        if (ob.key && ob.key !== key) return;
        if (type === 'final') prog[i] = countFinals(s.mons, s.unlocked);
        else if (prog[i] < ob.n) prog[i] = Math.min(ob.n, prog[i] + n);
        changed = true;
      });
      q.objs.forEach((ob, i) => { const known = objectiveEvidence(ob, s); if (known > prog[i]) { prog[i] = known; changed = true; } });
      quests[q.id] = { ...st, prog };
      if (q.objs.every((ob, i) => prog[i] >= ob.n)) done.push(q.id);
    }
    if (changed) set({ quests });
    for (const id of done) {
      const q = QUEST_BY_ID[id];
      const cur = get();
      if (cur.quests[id]?.state !== 'active') continue; // Nested reward emissions may have completed it already.
      set({ quests: { ...cur.quests, [id]: { ...cur.quests[id], state: 'done' } } });
      get().notify(`Quest complete: ${q.title}`, 'quest');
      const r = q.reward;
      if (r.coins) set({ coins: get().coins + r.coins });
      if (r.items) for (const k in r.items) get().addItem(k, r.items[k]);
      if (r.xp) for (const u of ORIGINALS) if (get().unlocked[u]) get().giveXp(u, Math.round(r.xp / 2));
      if (r.flag) {
        get().setFlag(r.flag);
        if (r.flag === 'maxUnlocked') get().unlockMax();
        for (const g of ['charizard', 'blaziken', 'sceptile', 'greninja', 'snorlax', 'lapras']) if (r.flag === 'gmax_' + g) get().unlockGmax(g);
      }
      const gmaxQuest: Record<string, string> = { qz_volcanic: 'charizard', qz_crystal: 'blaziken', qz_waterfall: 'greninja' };
      if (gmaxQuest[id]) get().unlockGmax(gmaxQuest[id]);
      for (const nx of q.next ?? []) get().startQuest(nx);
      rt.hooks.questDone?.(id);
    }
  },
  startQuest(id) {
    const s = get();
    if (s.quests[id]) return;
    const q = QUEST_BY_ID[id];
    if (!q) return;
    const prog = q.objs.map((ob) => objectiveEvidence(ob, s));
    set({ quests: { ...s.quests, [id]: { state: 'active', prog } } });
    get().notify(`New quest: ${q.title}`, 'quest');
    if (q.objs.every((ob, i) => prog[i] >= ob.n)) get().emit('flag', '__reconcile__', 0);
  },
  addItem(id, n = 1) {
    const inv = { ...get().inv }; inv[id] = (inv[id] ?? 0) + n;
    set({ inv });
    if (id.startsWith('zCrystal') && n > 0) get().unlockCrystal(id.slice(8).toLowerCase());
    if (n > 0) { get().notify(`+${n} ${ITEMS[id]?.name ?? id}`, 'item'); get().emit('collect', id, n); }
  },
  useItem(id) {
    const s = get(); const it = ITEMS[id];
    if (!it || (s.inv[id] ?? 0) <= 0) return false;
    const m = s.mons[s.activeUid];
    if (!m) return false;
    if (id === 'rareCandy') { if (m.level >= MAX_LEVEL) return false; get().giveXp(m.uid, xpNeed(m.level) - m.xp); }
    else if (it.heal) { const mh = maxHpOf(m); if (m.hp >= mh) return false; m.hp = Math.min(mh, m.hp + it.heal); if (rt.player) rt.player.hp = m.hp; }
    else return false;
    set({ inv: { ...s.inv, [id]: s.inv[id] - 1 } });
    return true;
  },
  giveXp(uid, amt) {
    const m = get().mons[uid];
    if (!m || amt <= 0) return;
    m.xp += amt;
    let leveled = false;
    while (m.level < MAX_LEVEL && m.xp >= xpNeed(m.level)) {
      m.xp -= xpNeed(m.level); m.level++; leveled = true;
      const oldMax = statsFor(m.sp, m.level - 1).hp, nm = maxHpOf(m);
      m.hp = Math.min(nm, m.hp + (nm - oldMax));
      for (const mv of learnAt(m.sp, m.level)) if (learnMove(m, mv)) get().notify(ALL_SPECIES[m.sp].name + ' learned ' + (MOVES[mv]?.name ?? mv) + '!', 'quest');
      repairMonMoves(m);
    }
    if (m.level >= MAX_LEVEL) m.xp = 0;
    if (leveled) {
      get().notify((m.nick ?? ALL_SPECIES[m.sp].name) + ' reached Lv.' + m.level + '!', 'level');
      if (canEvolve(m)) get().notify(ALL_SPECIES[m.sp].name + ' is ready to evolve!', 'evo');
      if (rt.player && rt.player.mon === m) { rt.player.level = m.level; rt.player.maxHp = maxHpOf(m); rt.player.hp = Math.min(m.hp, rt.player.maxHp); }
    }
    set({ hud: get().hud + 1, mons: { ...get().mons } });
  },
  evolve(uid) {
    const m = get().mons[uid];
    if (!m || !ALL_SPECIES[m.sp]) return;
    const n = ALL_SPECIES[m.sp].next;
    if (!n || m.level < n.level) return;
    const from = m.sp;
    m.sp = n.to;
    m.hp = maxHpOf(m);
    for (const id of initialMovesFor(m.sp, m.level)) learnMove(m, id);
    repairMonMoves(m);
    const dex = { ...get().dex }; dex[n.to] = 2;
    set({ dex, mons: { ...get().mons } });
    get().notify((m.nick ?? ALL_SPECIES[from].name) + ' evolved into ' + ALL_SPECIES[n.to].name + '!', 'evo');
    if (FINAL_FORMS.includes(n.to) && m.orig) get().emit('final', undefined, 1);
    if (canEvolve(m)) get().notify(ALL_SPECIES[m.sp].name + ' is ready to evolve!', 'evo');
    set({ hud: get().hud + 1 });
  },
  evolveMon(uid) {
    const s = get(); const m = s.mons[uid];
    if (!m || !canEvolve(m)) { s.notify('This Pokémon cannot evolve right now.', 'info'); return false; }
    if (s.activeUid === uid && rt.player && rt.playing) { (rt.hooks as any).requestEvolve?.(uid); return true; }
    s.evolve(uid);
    return true;
  },
  setMove(uid, slot, mv) {
    const m = get().mons[uid];
    if (!m || (mv && (!MOVES[mv] || !m.learned.includes(mv)))) return;
    if (mv && !!MOVES[mv]?.ult !== (slot === 3)) { get().notify(slot === 3 ? 'Only ultimate moves fit slot 4.' : 'Ultimates must go in slot 4.', 'warn'); return; }
    const mv2 = [...m.moves];
    const prev = mv ? mv2.indexOf(mv) : -1;
    if (mv && prev >= 0) mv2[prev] = mv2[slot];
    mv2[slot] = mv; m.moves = mv2;
    set({ hud: get().hud + 1, mons: { ...get().mons } });
  },
  addMon(m) {
    const s = get();
    repairMonMoves(m);
    const inTeam = activeTeamUids(s.teamSlots).includes(m.uid);
    const residents = (m.orig || inTeam || s.residents.includes(m.uid)) ? s.residents.filter((r) => r !== m.uid || !inTeam) : [...s.residents.filter((r) => r !== m.uid), m.uid];
    set({ mons: { ...s.mons, [m.uid]: m }, unlocked: { ...s.unlocked, [m.uid]: true }, residents });
    get().seeDex(m.sp, 2);
  },
  repairMoves(uid) {
    const s = get(); const m = s.mons[uid];
    if (!m) return false;
    if (!repairMonMoves(m)) return false;
    set({ mons: { ...s.mons }, unlocked: { ...s.unlocked, [uid]: true }, hud: s.hud + 1 });
    return true;
  },
  seeDex(sp, lvl) {
    const d = get().dex;
    if ((d[sp] ?? 0) >= lvl) return;
    set({ dex: { ...d, [sp]: lvl } });
    if (lvl === 1) get().notify(`Pokédex: ${ALL_SPECIES[sp].name} registered`, 'discover');
  },
  discover(kind, id) {
    const s = get();
    if (kind === 'region') {
      if (s.discRegions.includes(id)) return false;
      set({ discRegions: [...s.discRegions, id] });
      const r = REGIONS.find((x) => x.id === id)!;
      get().showBanner(r.name, 'New region discovered');
      get().emit('reach', id);
      return true;
    }
    if (s.discLocs.includes(id)) return false;
    set({ discLocs: [...s.discLocs, id] });
    return true;
  },
  setActive(uid) { const s=get(); if (!activeTeamUids(s.teamSlots).includes(uid) || !s.mons[uid]) return; set({ activeUid: uid }); },
  assignTeamSlot(slot, uid) {
    const s = get();
    if (!isFlexSlot(slot)) { s.notify('Original team slots are permanent.', 'warn'); return false; }
    const m = s.mons[uid];
    if (!m || m.orig) { s.notify('Only recruited Pokémon can fill flexible slots.', 'warn'); return false; }
    if (activeTeamUids(s.teamSlots).includes(uid)) { s.notify('That Pokémon is already in your team.', 'warn'); return false; }
    const prev = s.teamSlots[slot];
    const teamSlots = [...s.teamSlots] as TeamSlots;
    teamSlots[slot] = uid;
    const residents = s.residents.filter((r) => r !== uid);
    if (prev && s.mons[prev] && !s.mons[prev].orig && !residents.includes(prev)) residents.push(prev);
    set({ teamSlots, residents, mons: { ...s.mons } });
    s.notify(ALL_SPECIES[m.sp].name + ' joined team slot ' + (slot + 1) + '.', 'info');
    return true;
  },
  clearTeamSlot(slot) {
    const s = get();
    if (!isFlexSlot(slot)) { s.notify('Original team slots are permanent.', 'warn'); return false; }
    const uid = s.teamSlots[slot];
    if (!uid) return false;
    if (s.activeUid === uid) { s.notify('Switch out before removing this Pokémon.', 'warn'); return false; }
    const teamSlots = [...s.teamSlots] as TeamSlots;
    teamSlots[slot] = null;
    const residents = s.residents.includes(uid) ? s.residents : [...s.residents, uid];
    set({ teamSlots, residents });
    s.notify(ALL_SPECIES[s.mons[uid].sp].name + ' returned to the Sanctuary.', 'info');
    return true;
  },
  buy(id) {
    const it = ITEMS[id]; const s = get();
    if (!it?.price || s.coins < it.price) { get().notify('Not enough coins.', 'warn'); return; }
    set({ coins: s.coins - it.price, inv: { ...s.inv, [id]: (s.inv[id] ?? 0) + 1 } });
    get().notify(`Bought ${it.name}`, 'item');
  },
  learnTutor(uid, mv) {
    const s = get(); const m = s.mons[uid]; const mo = MOVES[mv];
    if (!m || !mo?.tutor || m.learned.includes(mv)) return false;
    if ((s.inv.starShard ?? 0) < mo.tutor) { get().notify(`Needs ${mo.tutor} Star Shards.`, 'warn'); return false; }
    set({ inv: { ...s.inv, starShard: s.inv.starShard - mo.tutor } });
    learnMove(m, mv);
    get().notify(`${ALL_SPECIES[m.sp].name} learned ${mo.name}!`, 'quest');
    set({ mons: { ...get().mons } });
    return true;
  },
  releaseToSanctuary(uid) { const s = get(); const m=s.mons[uid]; if (!m || m.orig || activeTeamUids(s.teamSlots).includes(uid) || s.residents.includes(uid)) return; set({ residents: [...s.residents, uid] }); },
}));
