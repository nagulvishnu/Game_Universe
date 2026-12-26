"use client";
import { create } from "zustand";
import { BALANCE, xpForLevel } from "./data/balance";
import { ACHIEVEMENTS, COSMETIC_BY_ID, ITEM_BY_ID, MAX_PASSIVES, PASSIVES, SKILL_BY_ID, masteryLevel } from "./data/progression";
import { getEngine, Knowledge } from "./engine/fusion";
import { SaveData, defaultSave, loadSave, writeSave, MatchRecord, migrate } from "./save";
import { ATTR_IDS, ATTR_INFO, AttrId } from "./types";

export type Screen =
  | "menu" | "profile" | "character" | "loadout" | "codex" | "progression" | "pve" | "pvp" | "lobby" | "matchmaking"
  | "settings" | "playing" | "results" | "rewards" | "shop" | "report";

export type ModeId =
  | "survival" | "bossrush" | "trials" | "dungeon" | "challenge" | "duel" | "2v2" | "4v4" | "ffa" | "ranked" | "custom";

export interface MatchConfig {
  mode: ModeId;
  arena: string;
  trialId?: string;
  challengeId?: string;
  bots?: number; // custom bots count
  teamMode?: boolean;
  scoreLimit?: number;
  timeLimit?: number;
  roomCode?: string;
  label?: string;
}

export interface MatchResult {
  config: MatchConfig;
  outcome: "victory" | "defeat" | "draw";
  kills: number;
  deaths: number;
  damage: number;
  duration: number;
  wave?: number;
  bossesDefeated: string[];
  trialId?: string;
  discoveries: string[];
  xp: number;
  gold: number;
  levelsGained: number;
  newAchievements: string[];
  scoreboard?: { name: string; team: number; kills: number; deaths: number; you?: boolean }[];
  ratingDelta?: number;
}

export interface Toast { id: number; text: string; color?: string; kind?: "info" | "achievement" | "level" | "warn" }

interface GameState {
  loaded: boolean;
  notes: string[];
  save: SaveData;
  screen: Screen;
  config: MatchConfig;
  result: MatchResult | null;
  toasts: Toast[];
  discoveryQueue: string[];
  justDiscovered: string[];
  init: () => Promise<void>;
  go: (s: Screen) => void;
  setConfig: (c: MatchConfig) => void;
  patch: (fn: (s: SaveData) => void) => void;
  toast: (text: string, kind?: Toast["kind"], color?: string) => void;
  knowledge: () => Knowledge;
  discoverRecipe: (id: string) => boolean;
  popDiscovery: () => void;
  grantXp: (n: number) => number;
  addMastery: (element: string, xp: number) => void;
  bump: (key: string, n?: number) => void;
  setMax: (key: string, v: number) => void;
  checkAchievements: () => string[];
  spendAttr: (a: AttrId) => void;
  respec: () => void;
  spendSkill: (id: string) => void;
  unlockPassive: (id: string) => void;
  togglePassive: (id: string) => void;
  buyItem: (id: string) => void;
  equipItem: (id: string) => void;
  buyCosmetic: (id: string) => void;
  equipCosmetic: (id: string) => void;
  setSlot: (i: number, el: string | null) => void;
  setSecondary: (el: string) => void;
  finishMatch: (r: Omit<MatchResult, "xp" | "gold" | "levelsGained" | "newAchievements" | "discoveries"> & { discoveries: string[]; xp: number; gold: number }) => void;
  resetSave: () => void;
  importSave: (json: string) => boolean;
}

let toastId = 1;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export const useGame = create<GameState>((set, get) => ({
  loaded: false,
  notes: [],
  save: defaultSave(),
  screen: "menu",
  config: { mode: "survival", arena: "ember" },
  result: null,
  toasts: [],
  discoveryQueue: [],
  justDiscovered: [],

  init: async () => {
    if (get().loaded) return;
    const { data, notes } = await loadSave();
    set({ save: data, notes, loaded: true });
    const unsub = useGame.subscribe((st, prev) => {
      if (st.save !== prev.save) {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => void writeSave(useGame.getState().save), 350);
      }
    });
    void unsub;
    if (typeof window !== "undefined") window.addEventListener("beforeunload", () => void writeSave(useGame.getState().save));
  },

  go: (screen) => set({ screen }),
  setConfig: (config) => set({ config }),
  patch: (fn) => set((st) => { const s = structuredClone(st.save); fn(s); return { save: s }; }),
  toast: (text, kind = "info", color) => {
    const id = toastId++;
    set((st) => ({ toasts: [...st.toasts.slice(-4), { id, text, kind, color }] }));
    setTimeout(() => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })), 3800);
  },

  knowledge: () => {
    const s = get().save;
    return {
      discoveredElements: new Set(s.discovered),
      discoveredRecipes: new Set(s.recipes),
      level: s.level,
      masteryLevel: (e) => masteryLevel(s.mastery[e] ?? 0),
    };
  },

  discoverRecipe: (id) => {
    const eng = getEngine();
    const r = eng.recipes.get(id);
    if (!r || get().save.recipes.includes(id)) return false;
    get().patch((s) => {
      s.recipes.push(id);
      if (!s.discovered.includes(id)) s.discovered.push(id);
      s.history.unshift({ recipeId: id, time: Date.now() });
      s.stats.discoveries = s.recipes.length;
      s.stats.maxGen = Math.max(s.stats.maxGen ?? 0, r.generation);
    });
    set((st) => ({ discoveryQueue: [...st.discoveryQueue, id], justDiscovered: [...st.justDiscovered, id] }));
    get().grantXp(60 * r.generation);
    get().checkAchievements();
    return true;
  },
  popDiscovery: () => set((st) => ({ discoveryQueue: st.discoveryQueue.slice(1) })),

  grantXp: (n) => {
    let gained = 0;
    get().patch((s) => {
      s.xp += Math.round(n);
      while (s.level < BALANCE.maxLevel && s.xp >= xpForLevel(s.level)) {
        s.xp -= xpForLevel(s.level);
        s.level++;
        s.attrPoints += 3;
        s.skillPoints += 1;
        gained++;
      }
      s.stats.level = s.level;
      if (s.level >= BALANCE.maxLevel) s.xp = 0;
    });
    if (gained) { get().toast(`LEVEL UP! You are now level ${get().save.level}  (+${gained * 3} attribute points, +${gained} skill points)`, "level"); get().checkAchievements(); }
    return gained;
  },

  addMastery: (element, xp) => {
    const before = masteryLevel(get().save.mastery[element] ?? 0);
    const bonus = 1 + (get().save.attrs.mastery ?? 0) * 0.02;
    get().patch((s) => { s.mastery[element] = (s.mastery[element] ?? 0) + xp * bonus; });
    const after = masteryLevel(get().save.mastery[element] ?? 0);
    if (after > before) get().toast(`${getEngine().get(element)?.name ?? element} mastery reached level ${after}!`, "level");
  },

  bump: (key, n = 1) => get().patch((s) => { s.stats[key] = (s.stats[key] ?? 0) + n; }),
  setMax: (key, v) => get().patch((s) => { s.stats[key] = Math.max(s.stats[key] ?? 0, v); }),

  checkAchievements: () => {
    const s = get().save;
    const done: string[] = [];
    for (const a of ACHIEVEMENTS) {
      if (s.achievements.includes(a.id)) continue;
      const v = a.stat === "level" ? s.level : s.stats[a.stat] ?? 0;
      if (v >= a.goal) done.push(a.id);
    }
    if (done.length) {
      get().patch((sv) => {
        for (const id of done) {
          const a = ACHIEVEMENTS.find((x) => x.id === id)!;
          sv.achievements.push(id);
          sv.gold += a.gold;
          if (a.title && !sv.titles.includes(a.title)) sv.titles.push(a.title);
        }
      });
      for (const id of done) get().toast(`Achievement: ${ACHIEVEMENTS.find((x) => x.id === id)!.name}`, "achievement");
    }
    return done;
  },

  spendAttr: (a) => {
    const s = get().save;
    if (s.attrPoints <= 0 || (s.attrs[a] ?? 0) >= ATTR_INFO[a].cap) return;
    get().patch((sv) => { sv.attrPoints--; sv.attrs[a] = (sv.attrs[a] ?? 0) + 1; });
  },
  respec: () => {
    const s = get().save;
    const cost = 100 + s.level * 20;
    if (s.gold < cost) { get().toast(`Respec costs ${cost} gold`, "warn"); return; }
    get().patch((sv) => {
      let pts = 0;
      for (const a of ATTR_IDS) pts += sv.attrs[a] ?? 0;
      sv.attrs = {}; sv.attrPoints += pts; sv.gold -= cost;
    });
    get().toast("Attributes refunded.");
  },
  spendSkill: (id) => {
    const node = SKILL_BY_ID.get(id);
    const s = get().save;
    if (!node || s.skillPoints <= 0) return;
    const rank = s.skills[id] ?? 0;
    if (rank >= node.max) return;
    if (node.req && (s.skills[node.req] ?? 0) < 1) { get().toast("Requires the Intensity node first.", "warn"); return; }
    get().patch((sv) => { sv.skillPoints--; sv.skills[id] = rank + 1; });
  },
  unlockPassive: (id) => {
    const p = PASSIVES.find((x) => x.id === id);
    const s = get().save;
    if (!p || s.unlockedPassives.includes(id)) return;
    if (s.level < p.level) { get().toast(`Requires level ${p.level}`, "warn"); return; }
    if (s.skillPoints < p.cost) { get().toast(`Needs ${p.cost} skill points`, "warn"); return; }
    get().patch((sv) => { sv.skillPoints -= p.cost; sv.unlockedPassives.push(id); });
  },
  togglePassive: (id) => {
    const s = get().save;
    if (!s.unlockedPassives.includes(id)) return;
    if (s.passives.includes(id)) get().patch((sv) => { sv.passives = sv.passives.filter((p) => p !== id); });
    else if (s.passives.length >= MAX_PASSIVES) get().toast(`Only ${MAX_PASSIVES} passives can be equipped.`, "warn");
    else get().patch((sv) => { sv.passives.push(id); });
  },
  buyItem: (id) => {
    const it = ITEM_BY_ID.get(id);
    const s = get().save;
    if (!it || s.ownedItems.includes(id)) return;
    if (s.gold < it.cost) { get().toast("Not enough gold.", "warn"); return; }
    get().patch((sv) => { sv.gold -= it.cost; sv.ownedItems.push(id); sv.equipment[it.slot] = id; });
  },
  equipItem: (id) => {
    const it = ITEM_BY_ID.get(id);
    if (!it || !get().save.ownedItems.includes(id)) return;
    get().patch((sv) => { sv.equipment[it.slot] = id; });
  },
  buyCosmetic: (id) => {
    const c = COSMETIC_BY_ID.get(id);
    const s = get().save;
    if (!c || s.ownedCosmetics.includes(id)) return;
    if (s.gold < c.cost) { get().toast("Not enough gold.", "warn"); return; }
    get().patch((sv) => { sv.gold -= c.cost; sv.ownedCosmetics.push(id); sv.cosmetics[c.kind] = id; });
  },
  equipCosmetic: (id) => {
    const c = COSMETIC_BY_ID.get(id);
    if (!c || !get().save.ownedCosmetics.includes(id)) return;
    get().patch((sv) => { sv.cosmetics[c.kind] = id; });
  },
  setSlot: (i, el) => get().patch((sv) => {
    if (el && !sv.discovered.includes(el)) return;
    // keep elements unique within the loadout
    if (el) sv.slots = sv.slots.map((x) => (x === el ? null : x));
    sv.slots[i] = el;
  }),
  setSecondary: (el) => get().patch((sv) => { if (sv.discovered.includes(el)) sv.secondary = el; }),

  finishMatch: (r) => {
    const before = get().save.level;
    const win = r.outcome === "victory";
    get().patch((s) => {
      s.gold += r.gold;
      s.stats.matches = (s.stats.matches ?? 0) + 1;
      s.stats.kills = (s.stats.kills ?? 0) + r.kills;
      s.stats.deaths = (s.stats.deaths ?? 0) + r.deaths;
      s.stats.damage = (s.stats.damage ?? 0) + Math.round(r.damage);
      if (win) s.stats.wins = (s.stats.wins ?? 0) + 1;
      const pvp = ["duel", "2v2", "4v4", "ffa", "ranked", "custom"].includes(r.config.mode);
      if (pvp && win) s.stats.pvpWins = (s.stats.pvpWins ?? 0) + 1;
      if (r.wave) { s.stats.maxWave = Math.max(s.stats.maxWave ?? 0, r.wave); s.progress.bestWave = Math.max(s.progress.bestWave, r.wave); }
      for (const b of r.bossesDefeated) if (!s.progress.bosses.includes(b)) s.progress.bosses.push(b);
      s.stats.bosses = (s.stats.bosses ?? 0) + r.bossesDefeated.length;
      if (r.trialId && win && !s.progress.trials.includes(r.trialId)) s.progress.trials.push(r.trialId);
      if (r.config.mode === "ranked" && r.ratingDelta) s.rating = Math.max(0, s.rating + r.ratingDelta);
      const rec: MatchRecord = {
        id: Math.random().toString(36).slice(2, 9), time: Date.now(), mode: r.config.label ?? r.config.mode, arena: r.config.arena,
        result: r.outcome, kills: r.kills, deaths: r.deaths, damage: Math.round(r.damage), xp: r.xp, gold: r.gold, duration: Math.round(r.duration), local: true,
      };
      s.matches.unshift(rec);
      s.matches = s.matches.slice(0, 50);
    });
    get().grantXp(r.xp);
    const ach = get().checkAchievements();
    const after = get().save.level;
    set({ result: { ...r, levelsGained: after - before, newAchievements: ach }, screen: "results" });
  },

  resetSave: () => { set({ save: defaultSave(), screen: "menu" }); },
  importSave: (json) => {
    try {
      const { data } = migrate(JSON.parse(json));
      set({ save: data });
      return true;
    } catch { return false; }
  },
}));
