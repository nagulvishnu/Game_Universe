import { create } from "zustand";
import { persist } from "zustand/middleware";
import { BOARDS, BOARD_MAX_LEVEL, UPGRADES, UPGRADE_MAX, boardById, boardUpgradeCost, upgradeCost, type UpgradeId } from "../game/config";
import {
  ACHIEVEMENTS, MISSIONS, dailyFor, emptyRun, levelFromXp, tierReward, tierTarget, todayKey,
  type Lifetime, type MissionState, type RunStats,
} from "../game/progression";

export type Quality = "low" | "medium" | "high";
export interface Settings {
  music: number;
  sfx: number;
  quality: Quality;
  shake: boolean;
}

export interface Profile {
  wallet: number;
  xp: number;
  owned: string[];
  boardLevels: Record<string, number>;
  equipped: string;
  upgrades: Record<UpgradeId, number>;
  life: Lifetime;
  achievements: string[];
  missions: Record<string, MissionState>;
  dailyKey: string;
  daily: Record<string, MissionState>;
  missionsCompleted: number;
  settings: Settings;
}

export interface Unlocks {
  missions: string[];
  achievements: string[];
  levelUps: number[];
  xp: number;
}

interface Actions {
  buyBoard: (id: string) => boolean;
  equip: (id: string) => void;
  upgradeBoard: (id: string) => boolean;
  buyUpgrade: (id: UpgradeId) => boolean;
  setSettings: (s: Partial<Settings>) => void;
  ensureDaily: () => void;
  /** Feed stat deltas from the current run; returns anything newly completed. */
  progress: (delta: RunStats, run: RunStats) => Unlocks;
  finishRun: (run: RunStats, coinsBanked: number, runXp: number) => Unlocks;
  reset: () => void;
}

const fresh = (): Profile => ({
  wallet: 0,
  xp: 0,
  owned: ["pulse"],
  boardLevels: {},
  equipped: "pulse",
  upgrades: { magnet: 0, shield: 0, coinMult: 0, startBoost: 0, duration: 0, coinBonus: 0 },
  life: { distance: 0, bestDistance: 0, coins: 0, runs: 0, avoided: 0, powerups: 0, score: 0, bestScore: 0, boosts: 0, airCoins: 0, time: 0 },
  achievements: [],
  missions: {},
  dailyKey: "",
  daily: {},
  missionsCompleted: 0,
  settings: { music: 0.5, sfx: 0.7, quality: "high", shake: true },
});

export function boardLock(p: Profile, id: string): string | null {
  const b = boardById(id);
  if (b.achievement && !p.achievements.includes(b.achievement)) {
    const a = ACHIEVEMENTS.find((x) => x.id === b.achievement)!;
    return `Achievement “${a.name}”: ${a.desc}`;
  }
  if (b.level && levelFromXp(p.xp).level < b.level) return `Reach player level ${b.level}`;
  return null;
}

/** Grants XP and level-up coin rewards on a draft. */
function addXp(p: Profile, xp: number, out: Unlocks) {
  const before = levelFromXp(p.xp).level;
  p.xp += xp;
  out.xp += xp;
  const after = levelFromXp(p.xp).level;
  for (let l = before + 1; l <= after; l++) {
    p.wallet += 100 + l * 25;
    out.levelUps.push(l);
  }
}

function checkAchievements(p: Profile, run: RunStats, out: Unlocks) {
  for (const a of ACHIEVEMENTS) {
    if (p.achievements.includes(a.id)) continue;
    const v = a.value({ life: p.life, run, level: levelFromXp(p.xp).level, boards: p.owned.length, missions: p.missionsCompleted });
    if (v < a.goal) continue;
    p.achievements = [...p.achievements, a.id];
    p.wallet += a.coins;
    addXp(p, a.xp, out);
    if (a.board && !p.owned.includes(a.board)) p.owned = [...p.owned, a.board];
    out.achievements.push(a.id);
  }
}

const emptyUnlocks = (): Unlocks => ({ missions: [], achievements: [], levelUps: [], xp: 0 });
const clone = (s: Profile): Profile => ({
  ...s,
  life: { ...s.life },
  missions: { ...s.missions },
  daily: { ...s.daily },
  owned: [...s.owned],
});

export const useProfile = create<Profile & Actions>()(
  persist(
    (set, get) => ({
      ...fresh(),

      buyBoard: (id) => {
        const s = get();
        const b = boardById(id);
        if (s.owned.includes(id) || boardLock(s, id) || s.wallet < b.price) return false;
        const p = clone(s);
        p.wallet -= b.price;
        p.owned.push(id);
        p.equipped = id;
        checkAchievements(p, emptyRun(), emptyUnlocks());
        set(p);
        return true;
      },
      equip: (id) => {
        if (get().owned.includes(id)) set({ equipped: id });
      },
      upgradeBoard: (id) => {
        const s = get();
        const level = s.boardLevels[id] ?? 0;
        const cost = boardUpgradeCost(level);
        if (!s.owned.includes(id) || level >= BOARD_MAX_LEVEL || s.wallet < cost) return false;
        set({ wallet: s.wallet - cost, boardLevels: { ...s.boardLevels, [id]: level + 1 } });
        return true;
      },
      buyUpgrade: (id) => {
        const s = get();
        const def = UPGRADES.find((u) => u.id === id)!;
        const level = s.upgrades[id];
        const cost = upgradeCost(def.base, level);
        if (level >= UPGRADE_MAX || s.wallet < cost) return false;
        set({ wallet: s.wallet - cost, upgrades: { ...s.upgrades, [id]: level + 1 } });
        return true;
      },
      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
      ensureDaily: () => {
        const key = todayKey();
        if (get().dailyKey !== key) set({ dailyKey: key, daily: {} });
      },

      progress: (delta, run) => {
        get().ensureDaily();
        const p = clone(get());
        const out = emptyUnlocks();
        const L = p.life;
        L.distance += delta.distance;
        L.coins += delta.coins;
        L.avoided += delta.avoided;
        L.powerups += delta.powerups;
        L.boosts += delta.boosts;
        L.airCoins += delta.airCoins;
        L.time += delta.time;

        for (const m of MISSIONS) {
          const st = p.missions[m.id] ?? { progress: 0, tier: 0 };
          const target = tierTarget(m, st.tier);
          const progress = m.scope === "total" ? st.progress + delta[m.stat] : Math.max(st.progress, run[m.stat]);
          if (progress >= target) {
            p.wallet += tierReward(m.coins, st.tier);
            addXp(p, tierReward(m.xp, st.tier), out);
            p.missionsCompleted++;
            out.missions.push(m.title(target));
            // a single-run mission must not instantly re-complete from the same run
            p.missions[m.id] = { progress: 0, tier: st.tier + 1 };
          } else p.missions[m.id] = { progress, tier: st.tier };
        }

        for (const m of dailyFor(p.dailyKey)) {
          const st = p.daily[m.id] ?? { progress: 0, tier: 0 };
          if (st.done) continue;
          const progress = m.scope === "total" ? st.progress + delta[m.stat] : Math.max(st.progress, run[m.stat]);
          const done = progress >= m.target;
          if (done) {
            p.wallet += m.coins;
            addXp(p, m.xp, out);
            p.missionsCompleted++;
            out.missions.push(m.title(m.target));
          }
          p.daily[m.id] = { progress: Math.min(progress, m.target), tier: 0, done };
        }

        checkAchievements(p, run, out);
        set(p);
        return out;
      },

      finishRun: (run, coinsBanked, runXp) => {
        const p = clone(get());
        const out = emptyUnlocks();
        p.wallet += coinsBanked;
        p.life.runs++;
        p.life.bestDistance = Math.max(p.life.bestDistance, Math.floor(run.distance));
        p.life.bestScore = Math.max(p.life.bestScore, Math.floor(run.score));
        p.life.score += Math.floor(run.score);
        addXp(p, runXp, out);
        checkAchievements(p, run, out);
        set(p);
        return out;
      },

      reset: () => set({ ...fresh(), settings: get().settings }),
    }),
    {
      name: "neon-velocity-save-v1",
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<Profile>;
        const equipped = BOARDS.some((b) => b.id === s.equipped) ? s.equipped! : "pulse";
        return {
          ...current,
          ...s,
          equipped,
          upgrades: { ...current.upgrades, ...s.upgrades },
          life: { ...current.life, ...s.life },
          settings: { ...current.settings, ...s.settings },
        };
      },
    },
  ),
);
