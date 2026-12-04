"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useGames } from "./GamesProvider";
import { useSettings } from "./SettingsProvider";
import { HUB_KEYS, removeHub, writeHub } from "@/utils/storage";
import type { RecentPlayEntry } from "@/utils/storage";
import { useHubJSON } from "@/utils/hooks";
import { isPlayable } from "@/games/registry/registry";

export interface LaunchState {
  id: string;
  /** Viewport coordinates the portal expansion grows from (defaults to center). */
  origin: { x: number; y: number };
}

interface UIContextValue {
  detailsId: string | null;
  openDetails: (id: string) => void;
  closeDetails: () => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  launching: LaunchState | null;
  /** Start the cinematic launch → /game/:id. Non-playable games open their details instead. */
  launch: (id: string, origin?: { x: number; y: number }) => void;
  /** True once the user has navigated from the hub into a game during this session. */
  cameFromHub: boolean;
  /** Most recently launched game id persisted in gu-last-game. */
  lastGameId?: string | null;
  /** Clear the persisted last-played game. */
  clearLastGame?: () => void;
  /** User-bookmarked game ids persisted in gu-favorites. */
  favorites?: string[];
  /** Check if a game id is currently favorited. */
  isFavorite?: (id: string) => boolean;
  /** Toggle favorite status for a game id. */
  toggleFavorite?: (id: string) => void;
  /** Recently played games persisted in gu-recent-games (newest first). */
  recentGames?: RecentPlayEntry[];
  /** Number of recorded play sessions for a game id. */
  getPlayCount?: (id: string) => number;
  /** Clear the recently played history. */
  clearRecentGames?: () => void;
}

const noop = () => {};
const EMPTY_FAVORITES: string[] = [];
const EMPTY_RECENT: RecentPlayEntry[] = [];

const UIContext = createContext<UIContextValue>({
  detailsId: null,
  openDetails: noop,
  closeDetails: noop,
  settingsOpen: false,
  setSettingsOpen: noop,
  launching: null,
  launch: noop,
  cameFromHub: false,
  lastGameId: null,
  clearLastGame: noop,
  favorites: EMPTY_FAVORITES,
  isFavorite: () => false,
  toggleFavorite: noop,
  recentGames: EMPTY_RECENT,
  getPlayCount: () => 0,
  clearRecentGames: noop,
});

export { UIContext };

const MAX_RECENT_GAMES = 12;

function parseLastGame(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "string" && parsed.trim() ? parsed : null;
  } catch {
    return null;
  }
}

function parseFavorites(raw: string | null): string[] {
  if (!raw) return EMPTY_FAVORITES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_FAVORITES;
    const clean = parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    return [...new Set(clean)];
  } catch {
    return EMPTY_FAVORITES;
  }
}

function parseRecentGames(raw: string | null): RecentPlayEntry[] {
  if (!raw) return EMPTY_RECENT;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_RECENT;
    const out: RecentPlayEntry[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.trim() : "";
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const plays = typeof r.plays === "number" && Number.isFinite(r.plays) ? Math.max(1, Math.floor(r.plays)) : 1;
      const lastPlayedAt =
        typeof r.lastPlayedAt === "number" && Number.isFinite(r.lastPlayedAt) ? r.lastPlayedAt : 0;
      out.push({ id, plays, lastPlayedAt });
    }
    return out.slice(0, MAX_RECENT_GAMES);
  } catch {
    return EMPTY_RECENT;
  }
}

export function UIProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { getGame } = useGames();
  const { reducedMotion, sfx } = useSettings();

  const persistedLastGame = useHubJSON<string | null>(HUB_KEYS.lastGame, parseLastGame, null);
  const [lastGameOverride, setLastGameOverride] = useState<string | null | undefined>(undefined);
  const lastGameId = lastGameOverride !== undefined ? lastGameOverride : persistedLastGame;

  const persistedFavorites = useHubJSON<string[]>(HUB_KEYS.favorites, parseFavorites, EMPTY_FAVORITES);
  const [favoritesOverride, setFavoritesOverride] = useState<string[] | undefined>(undefined);
  const favorites = favoritesOverride !== undefined ? favoritesOverride : persistedFavorites;

  const persistedRecent = useHubJSON<RecentPlayEntry[]>(
    HUB_KEYS.recentGames,
    parseRecentGames,
    EMPTY_RECENT,
  );
  const [recentOverride, setRecentOverride] = useState<RecentPlayEntry[] | undefined>(undefined);
  const recentGames = recentOverride !== undefined ? recentOverride : persistedRecent;

  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [launching, setLaunching] = useState<LaunchState | null>(null);
  const [cameFromHub, setCameFromHub] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lastPath, setLastPath] = useState(pathname);

  if (lastPath !== pathname) {
    setLastPath(pathname);
    setDetailsId(null);
  }

  const openDetails = useCallback(
    (id: string) => {
      sfx("open");
      setDetailsId(id);
    },
    [sfx],
  );
  const closeDetails = useCallback(() => setDetailsId(null), []);

  const clearLastGame = useCallback(() => {
    removeHub(HUB_KEYS.lastGame);
    setLastGameOverride(null);
  }, []);

  const favoriteSet = useMemo(() => new Set(favorites.map((id) => id.toLowerCase())), [favorites]);

  const isFavorite = useCallback(
    (id: string) => favoriteSet.has(id.toLowerCase()),
    [favoriteSet],
  );

  const toggleFavorite = useCallback(
    (id: string) => {
      sfx("click");
      setFavoritesOverride((prev) => {
        const base = prev ?? persistedFavorites;
        const lower = id.toLowerCase();
        const exists = base.some((x) => x.toLowerCase() === lower);
        const next = exists ? base.filter((x) => x.toLowerCase() !== lower) : [id, ...base];
        writeHub(HUB_KEYS.favorites, next);
        return next;
      });
    },
    [persistedFavorites, sfx],
  );

  const playCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of recentGames) map.set(r.id.toLowerCase(), r.plays);
    return map;
  }, [recentGames]);

  const getPlayCount = useCallback(
    (id: string) => playCountMap.get(id.toLowerCase()) ?? 0,
    [playCountMap],
  );

  const clearRecentGames = useCallback(() => {
    removeHub(HUB_KEYS.recentGames);
    removeHub(HUB_KEYS.lastGame);
    setRecentOverride(EMPTY_RECENT);
    setLastGameOverride(null);
  }, []);

  const recordPlay = useCallback(
    (id: string) => {
      writeHub(HUB_KEYS.lastGame, id);
      setLastGameOverride(id);
      setRecentOverride((prev) => {
        const base = prev ?? persistedRecent;
        const lower = id.toLowerCase();
        const existing = base.find((r) => r.id.toLowerCase() === lower);
        const entry: RecentPlayEntry = {
          id,
          plays: (existing?.plays ?? 0) + 1,
          lastPlayedAt: Date.now(),
        };
        const next = [entry, ...base.filter((r) => r.id.toLowerCase() !== lower)].slice(
          0,
          MAX_RECENT_GAMES,
        );
        writeHub(HUB_KEYS.recentGames, next);
        return next;
      });
    },
    [persistedRecent],
  );

  const launch = useCallback(
    (id: string, origin?: { x: number; y: number }) => {
      const game = getGame(id);
      if (!game) return;
      if (!isPlayable(game)) {
        setDetailsId(id);
        return;
      }
      if (timer.current) return; // already launching
      setDetailsId(null);
      sfx("launch");
      recordPlay(game.id);
      setCameFromHub(true);
      setLaunching({
        id: game.id,
        origin: origin ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 },
      });
      timer.current = setTimeout(
        () => {
          timer.current = null;
          router.push(`/game/${encodeURIComponent(game.id)}`);
        },
        reducedMotion ? 200 : 1050,
      );
    },
    [getGame, recordPlay, reducedMotion, router, sfx],
  );

  // Once the game route is mounted, hand off quickly to the in-game launcher loader.
  useEffect(() => {
    if (!launching) return;
    if (pathname.startsWith("/game/")) {
      const t = setTimeout(() => setLaunching(null), 120);
      return () => clearTimeout(t);
    }
  }, [pathname, launching]);

  // Safety net: never leave the overlay stuck.
  useEffect(() => {
    if (!launching) return;
    const t = setTimeout(() => {
      setLaunching(null);
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    }, 8000);
    return () => clearTimeout(t);
  }, [launching]);

  const value = useMemo<UIContextValue>(
    () => ({
      detailsId,
      openDetails,
      closeDetails,
      settingsOpen,
      setSettingsOpen,
      launching,
      launch,
      cameFromHub,
      lastGameId,
      clearLastGame,
      favorites,
      isFavorite,
      toggleFavorite,
      recentGames,
      getPlayCount,
      clearRecentGames,
    }),
    [
      detailsId,
      openDetails,
      closeDetails,
      settingsOpen,
      launching,
      launch,
      cameFromHub,
      lastGameId,
      clearLastGame,
      favorites,
      isFavorite,
      toggleFavorite,
      recentGames,
      getPlayCount,
      clearRecentGames,
    ],
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  return useContext(UIContext);
}

/** Read inside event handlers (value from the ref-backed context at call time). */
export function useCameFromHub() {
  const ui = useUI();
  return ui.cameFromHub;
}
