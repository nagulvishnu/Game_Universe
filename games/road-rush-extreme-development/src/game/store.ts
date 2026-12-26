import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ALL_VEHICLES, CUSTOM_OPTIONS, getVehicle, MAX_UPGRADE, upgradeCost, type Custom, type Upgrades, type UpgradeKey } from "./vehicles";
import { ACHIEVEMENTS, EMPTY_STATS, MISSIONS, mergeStats, type Goal, type Stats } from "./missions";
import type { EnvId, ModeId } from "./world-data";

export type Screen = "menu" | "modes" | "garage" | "upgrades" | "custom" | "missions" | "achievements" | "stats" | "settings" | "game";
export type Graphics = "low" | "medium" | "high";
export type Difficulty = "easy" | "medium" | "hard";

export interface Settings {
  graphics: Graphics;
  music: number;
  sfx: number;
  difficulty: Difficulty;
  assist: number; // 0..1
  camera: number;
  touch: "auto" | "on" | "off";
}

export interface RunConfig {
  mode: ModeId;
  trackId?: string;
  env?: EnvId | "tour";
  vehicleId: string;
}

export interface Records {
  bestLap: Record<string, number>;
  bestRace: Record<string, number>;
  bestTrial: Record<string, number>;
  medals: Record<string, number>;
}

export interface Profile {
  coins: number;
  xp: number;
  owned: string[];
  equipped: string;
  upgrades: Record<string, Upgrades>;
  custom: Record<string, Custom>;
  purchased: Record<string, string[]>; // vehicleId -> "slot:option"
  rewards: string[]; // "slot:option" mission unlocks
  claimed: string[];
  stats: Stats;
  records: Records;
  settings: Settings;
}

export const levelFromXp = (xp: number) => {
  let level = 1;
  let need = 400;
  let rest = xp;
  while (rest >= need) {
    rest -= need;
    level++;
    need = 400 + (level - 1) * 180;
  }
  return { level, into: rest, need };
};

const fresh = (): Profile => ({
  coins: 2500,
  xp: 0,
  owned: ["coupe", "light"],
  equipped: "coupe",
  upgrades: {},
  custom: {},
  purchased: {},
  rewards: [],
  claimed: [],
  stats: { ...EMPTY_STATS },
  records: { bestLap: {}, bestRace: {}, bestTrial: {}, medals: {} },
  settings: { graphics: "medium", music: 0.35, sfx: 0.7, difficulty: "medium", assist: 0.65, camera: 0, touch: "auto" },
});

export interface RunCommit {
  stats: Partial<Stats>;
  coins: number;
  xp: number;
  lap?: [string, number];
  race?: [string, number];
  trial?: [string, number, number]; // id, time, medal
}

interface Store extends Profile {
  screen: Screen;
  run: RunConfig | null;
  runKey: number;
  selected: string; // previewed vehicle in menus
  go: (s: Screen) => void;
  select: (id: string) => void;
  startRun: (c: RunConfig) => void;
  restartRun: () => void;
  buyVehicle: (id: string) => boolean;
  equip: (id: string) => void;
  buyUpgrade: (id: string, key: UpgradeKey) => boolean;
  applyOption: (id: string, slot: string, option: string) => boolean;
  setSettings: (s: Partial<Settings>) => void;
  commitRun: (r: RunCommit) => Goal[];
  reset: () => void;
}

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...fresh(),
      screen: "menu",
      run: null,
      runKey: 0,
      selected: "coupe",
      go: (screen) => set({ screen }),
      select: (selected) => set({ selected }),
      startRun: (run) => set((s) => ({ run, screen: "game", runKey: s.runKey + 1 })),
      restartRun: () => set((s) => ({ runKey: s.runKey + 1 })),
      buyVehicle: (id) => {
        const s = get();
        const v = getVehicle(id);
        if (s.owned.includes(id) || s.coins < v.price || levelFromXp(s.xp).level < v.level) return false;
        set({ coins: s.coins - v.price, owned: [...s.owned, id], equipped: id });
        return true;
      },
      equip: (id) => {
        if (get().owned.includes(id)) set({ equipped: id });
      },
      buyUpgrade: (id, key) => {
        const s = get();
        if (!s.owned.includes(id)) return false;
        const level = s.upgrades[id]?.[key] ?? 0;
        const cost = upgradeCost(getVehicle(id), level);
        if (level >= MAX_UPGRADE || s.coins < cost) return false;
        set({ coins: s.coins - cost, upgrades: { ...s.upgrades, [id]: { ...s.upgrades[id], [key]: level + 1 } } });
        return true;
      },
      applyOption: (id, slot, option) => {
        const s = get();
        const o = CUSTOM_OPTIONS[slot].find((x) => x.id === option);
        if (!o || !s.owned.includes(id)) return false;
        const key = `${slot}:${option}`;
        const have = (o.price === 0 && !o.reward) || s.purchased[id]?.includes(key) || (o.reward && s.rewards.includes(key));
        let coins = s.coins;
        let purchased = s.purchased;
        if (!have) {
          if (o.reward || coins < o.price || levelFromXp(s.xp).level < (o.level ?? 1)) return false;
          coins -= o.price;
          purchased = { ...purchased, [id]: [...(purchased[id] ?? []), key] };
        }
        set({ coins, purchased, custom: { ...s.custom, [id]: { ...s.custom[id], [slot]: option } } });
        return true;
      },
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      commitRun: (r) => {
        const s = get();
        const stats = mergeStats(s.stats, r.stats);
        const done = [...MISSIONS, ...ACHIEVEMENTS].filter((g) => !s.claimed.includes(g.id) && stats[g.stat] >= g.target);
        const records: Records = {
          bestLap: { ...s.records.bestLap },
          bestRace: { ...s.records.bestRace },
          bestTrial: { ...s.records.bestTrial },
          medals: { ...s.records.medals },
        };
        const best = (m: Record<string, number>, k: string, v: number) => {
          if (!m[k] || v < m[k]) m[k] = v;
        };
        if (r.lap) best(records.bestLap, ...r.lap);
        if (r.race) best(records.bestRace, ...r.race);
        if (r.trial) {
          best(records.bestTrial, r.trial[0], r.trial[1]);
          records.medals[r.trial[0]] = Math.max(records.medals[r.trial[0]] ?? 0, r.trial[2]);
        }
        set({
          stats,
          records,
          coins: s.coins + r.coins + done.reduce((a, g) => a + g.coins, 0),
          xp: s.xp + r.xp + done.reduce((a, g) => a + g.xp, 0),
          claimed: [...s.claimed, ...done.map((g) => g.id)],
          rewards: [...s.rewards, ...done.flatMap((g) => (g.unlock ? [g.unlock.join(":")] : []))],
        });
        return done;
      },
      reset: () => set({ ...fresh(), selected: "coupe" }),
    }),
    {
      name: "road-rush-extreme-v1",
      partialize: (s) => ({
        coins: s.coins, xp: s.xp, owned: s.owned, equipped: s.equipped, upgrades: s.upgrades, custom: s.custom,
        purchased: s.purchased, rewards: s.rewards, claimed: s.claimed, stats: s.stats, records: s.records, settings: s.settings,
      }),
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<Profile>;
        const equipped = ALL_VEHICLES.some((v) => v.id === p.equipped) ? p.equipped! : current.equipped;
        return {
          ...current,
          ...p,
          equipped,
          selected: equipped,
          stats: { ...EMPTY_STATS, ...p.stats },
          records: { ...current.records, ...p.records },
          settings: { ...current.settings, ...p.settings },
        };
      },
    },
  ),
);
