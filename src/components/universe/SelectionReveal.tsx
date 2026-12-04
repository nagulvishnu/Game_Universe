"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import type { GameRecord } from "@/games/types";
import { isPlayable } from "@/games/registry/registry";
import { getGameTheme } from "@/games/theme";
import { originFromElement, themeStyle } from "@/ui/themeStyle";
import { GameArt } from "@/components/games/GameArt";
import { StatusBadge } from "@/components/games/StatusBadge";

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export interface SelectionRevealProps {
  game: GameRecord;
  onPlay: (origin?: { x: number; y: number }) => void;
  onPickAgain: () => void;
  onBackToUniverse: () => void;
  onDetails: () => void;
  favorited?: boolean;
  onToggleFavorite?: () => void;
}

/**
 * The payoff of the RANDOM PICK sequence: the chosen world is revealed with
 * its artwork, category and description, keyboard focus trap + Escape dismissal.
 */
export function SelectionReveal({
  game,
  onPlay,
  onPickAgain,
  onBackToUniverse,
  onDetails,
  favorited = false,
  onToggleFavorite,
}: SelectionRevealProps) {
  const playable = isPlayable(game);
  const theme = getGameTheme(game);
  const cardRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const fallbackFocusRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (playable) primaryRef.current?.focus();
    else fallbackFocusRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onBackToUniverse();
      } else if (e.key === "Tab" && cardRef.current) {
        const items = Array.from(cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onBackToUniverse, playable]);

  return (
    <motion.div
      className="gu-reveal"
      style={themeStyle(game)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reveal-world-title"
      data-testid="selection-reveal"
      data-game-id={game.id}
      onClick={(e) => {
        if (e.target === e.currentTarget) onBackToUniverse();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 0.61, 0.21, 1] }}
    >
      <motion.div
        ref={cardRef}
        className="gu-reveal__card gu-panel gu-clip"
        initial={{ y: 26, scale: 0.96 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
      >
        <div className="gu-reveal__art">
          <GameArt game={game} variant="banner" className="h-full w-full" />
          <div className="gu-reveal__scrim" aria-hidden />
          <div className="gu-reveal__badge flex items-center gap-2">
            <StatusBadge game={game} />
            <span className="gu-badge" style={{ color: "var(--c1)" }}>
              {theme.world}
            </span>
          </div>
        </div>

        <div className="gu-reveal__body">
          <p className="gu-kicker" style={{ color: "var(--c1)" }}>
            Your destiny has been chosen!
          </p>
          <h2 id="reveal-world-title" className="gu-title gu-glow-text mt-2 text-2xl sm:text-4xl">
            {game.title}
          </h2>
          <p className="gu-reveal__meta">
            {game.category} · {game.genre}
            {game.version ? ` · V${game.version}` : ""}
          </p>
          <p className="gu-reveal__desc">{game.description}</p>

          {game.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {game.tags.slice(0, 4).map((t) => (
                <span key={t} className="gu-tag">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="gu-reveal__actions">
            <button
              ref={primaryRef}
              type="button"
              className="gu-btn gu-btn--primary"
              disabled={!playable}
              onClick={(e) => onPlay(originFromElement(e.currentTarget))}
              data-cursor={playable ? "play" : undefined}
              data-testid="reveal-play"
            >
              {playable
                ? "▶ Play now"
                : game.status === "development"
                  ? "In development"
                  : "Coming soon"}
            </button>
            <button
              ref={fallbackFocusRef}
              type="button"
              className="gu-btn"
              onClick={onPickAgain}
              data-testid="reveal-pick-again"
            >
              Pick again
            </button>
            {onToggleFavorite && (
              <button
                type="button"
                className="gu-btn"
                aria-pressed={favorited}
                onClick={onToggleFavorite}
                data-testid="reveal-favorite"
              >
                {favorited ? "★ Favorited" : "☆ Favorite"}
              </button>
            )}
            <button type="button" className="gu-btn gu-btn--ghost" onClick={onDetails}>
              Details
            </button>
            <button
              type="button"
              className="gu-btn gu-btn--ghost"
              onClick={onBackToUniverse}
              data-testid="reveal-back-to-universe"
            >
              Back to universe
            </button>
          </div>
        </div>

        <span className="gu-reveal__glow" aria-hidden style={{ background: theme.primary }} />
      </motion.div>
    </motion.div>
  );
}
