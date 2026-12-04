"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { GameRecord } from "@/games/types";
import { isPlayable, searchGames } from "@/games/registry/registry";
import { getGameTheme } from "@/games/theme";
import { originFromElement } from "@/ui/themeStyle";
import { GameArt } from "@/components/games/GameArt";

export interface GlobalSearchProps {
  games: GameRecord[];
  lastGameId?: string | null;
  favorites?: string[];
  onClose: () => void;
  onNavigate: (href: string) => void;
  onLaunch?: (id: string, origin?: { x: number; y: number }) => void;
  onInspect?: (id: string) => void;
}

/**
 * Command-palette style search across every registered game.
 * Uses the registry's own search so results always match the real data.
 */
export function GlobalSearch({
  games,
  lastGameId,
  favorites = [],
  onClose,
  onNavigate,
  onLaunch,
  onInspect,
}: GlobalSearchProps) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const favSet = useMemo(() => new Set(favorites.map((id) => id.toLowerCase())), [favorites]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const results = useMemo(() => {
    if (query.trim()) return searchGames(games, query).slice(0, 9);
    // Empty query: surface last-played first, then favorites, then flagship & featured worlds.
    const ranked = [...games].sort((a, b) => {
      const aLast = lastGameId && a.id === lastGameId ? 1 : 0;
      const bLast = lastGameId && b.id === lastGameId ? 1 : 0;
      if (aLast !== bLast) return bLast - aLast;
      const aFav = favSet.has(a.id.toLowerCase()) ? 1 : 0;
      const bFav = favSet.has(b.id.toLowerCase()) ? 1 : 0;
      if (aFav !== bFav) return bFav - aFav;
      if (a.flagship !== b.flagship) return Number(b.flagship) - Number(a.flagship);
      if (a.featured !== b.featured) return Number(b.featured) - Number(a.featured);
      return a.title.localeCompare(b.title);
    });
    return ranked.slice(0, 8);
  }, [favSet, games, lastGameId, query]);

  const selectGame = (game: GameRecord, el?: HTMLElement | null) => {
    if (onLaunch) {
      onClose();
      onLaunch(game.id, el ? originFromElement(el) : undefined);
      return;
    }
    onNavigate(`/game/${encodeURIComponent(game.id)}`);
  };

  const inspectGame = (game: GameRecord) => {
    if (onInspect) {
      onClose();
      onInspect(game.id);
      return;
    }
    selectGame(game);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = results.length ? (cursor + 1) % results.length : 0;
      setCursor(next);
      listRef.current?.children[next]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = results.length ? (cursor - 1 + results.length) % results.length : 0;
      setCursor(prev);
      listRef.current?.children[prev]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      const g = results[cursor];
      if (!g) return;
      if (e.shiftKey) inspectGame(g);
      else selectGame(g, inputRef.current);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <motion.div
      className="gu-search"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <div className="gu-search__backdrop" onClick={onClose} aria-hidden />
      <motion.div
        className="gu-search__panel gu-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Search games"
        data-testid="global-search"
        initial={{ y: -16, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -10, opacity: 0, scale: 0.98 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="gu-search__field">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search worlds, genres, biomes, tags…"
            aria-label="Search games"
            autoComplete="off"
            className="gu-search__input"
          />
          {query && (
            <button
              type="button"
              className="gu-chip"
              onClick={() => {
                setQuery("");
                setCursor(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
            >
              Clear
            </button>
          )}
          <button type="button" className="gu-chip" onClick={onClose}>
            Esc
          </button>
        </div>

        <p className="gu-search__section-label">
          {query.trim()
            ? `${results.length} ${results.length === 1 ? "world" : "worlds"} found`
            : "Recent, Favorites & Featured Worlds"}
        </p>

        <ul
          ref={listRef}
          className="gu-search__results"
          role="listbox"
          aria-label="Search results"
        >
          {results.length === 0 && (
            <li className="gu-search__empty">No worlds match “{query}”.</li>
          )}
          {results.map((g, i) => {
            const theme = getGameTheme(g);
            const playable = isPlayable(g);
            const isRecent = !!lastGameId && g.id === lastGameId;
            const isFav = favSet.has(g.id.toLowerCase());
            return (
              <li key={g.id} className="gu-search__row">
                <button
                  type="button"
                  role="option"
                  aria-selected={i === cursor}
                  className="gu-search__result"
                  data-active={i === cursor ? "true" : "false"}
                  data-testid="search-result"
                  onPointerEnter={() => setCursor(i)}
                  onClick={(e) => selectGame(g, e.currentTarget)}
                >
                  <span
                    className="gu-search__thumb"
                    style={{ ["--c1" as string]: theme.primary }}
                    aria-hidden
                  >
                    <GameArt game={g} className="h-full w-full" />
                  </span>
                  <span className="gu-search__info">
                    <span className="gu-search__title-row">
                      <span
                        className="gu-search__dot"
                        style={{ background: theme.primary, color: theme.primary }}
                        aria-hidden
                      />
                      <span className="gu-search__result-title">{g.title}</span>
                      {isRecent && (
                        <span className="gu-search__pill gu-search__pill--recent">Recent</span>
                      )}
                      {isFav && (
                        <span className="gu-search__pill gu-search__pill--flagship">★ Fav</span>
                      )}
                      {!isRecent && !isFav && g.flagship && (
                        <span className="gu-search__pill gu-search__pill--flagship">Flagship</span>
                      )}
                    </span>
                    <span className="gu-search__result-sub">
                      {g.category} · {g.genre} · {theme.world}
                    </span>
                  </span>
                  <span className="gu-search__result-cta" aria-hidden>
                    {playable ? "▶ Play" : "Details"}
                  </span>
                </button>
                {onInspect && (
                  <button
                    type="button"
                    className="gu-search__inspect"
                    onClick={() => inspectGame(g)}
                    aria-label={`Details for ${g.title}`}
                    title="View details"
                  >
                    i
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <div className="gu-search__footer">
          <p className="gu-search__hint">
            <kbd className="gu-key">↑</kbd>
            <kbd className="gu-key">↓</kbd> navigate · <kbd className="gu-key">↵</kbd> launch ·{" "}
            <kbd className="gu-key">⇧↵</kbd> details · <kbd className="gu-key">esc</kbd> close
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
