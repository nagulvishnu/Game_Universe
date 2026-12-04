"use client";

import { useCallback, useRef } from "react";
import type { GameRecord } from "@/games/types";
import { isPlayable } from "@/games/registry/registry";
import { getGameTheme } from "@/games/theme";
import { useUI } from "@/components/providers/UIProvider";
import { useSettings } from "@/components/providers/SettingsProvider";
import { originFromElement, themeStyle } from "@/ui/themeStyle";
import { GameArt } from "./GameArt";
import { StatusBadge } from "./StatusBadge";

const MAX_TILT = 8;

/**
 * A premium game card for the explore grid: artwork, metadata, tags, favorite
 * bookmark, and play action, all tilting together as one cohesive holographic slab.
 */
export function GameCard({ game }: { game: GameRecord }) {
  const { openDetails, launch, isFavorite, toggleFavorite, getPlayCount } = useUI();
  const { sfx, reducedMotion } = useSettings();
  const playable = isPlayable(game);
  const theme = getGameTheme(game);
  const favorited = isFavorite ? isFavorite(game.id) : false;
  const plays = getPlayCount ? getPlayCount(game.id) : 0;
  const cardRef = useRef<HTMLElement>(null);
  const launchedRef = useRef(false);

  const triggerLaunch = useCallback(
    (el: HTMLElement) => {
      if (!playable || launchedRef.current) return;
      launchedRef.current = true;
      launch(game.id, originFromElement(el));
      setTimeout(() => {
        launchedRef.current = false;
      }, 1500);
    },
    [game.id, launch, playable],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const el = cardRef.current;
      if (!el || reducedMotion) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--tilt-x", `${(-py * MAX_TILT).toFixed(2)}deg`);
      el.style.setProperty("--tilt-y", `${(px * MAX_TILT).toFixed(2)}deg`);
      el.style.setProperty("--glare-x", `${((px + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty("--glare-y", `${((py + 0.5) * 100).toFixed(1)}%`);
    },
    [reducedMotion],
  );

  const onPointerLeave = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
  }, []);

  return (
    <article
      ref={cardRef}
      className="gu-card"
      style={themeStyle(game)}
      data-testid="game-card"
      data-game-id={game.id}
      onPointerEnter={() => sfx("hover")}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div className="gu-card__tilt">
        <span className="gu-card__topline" aria-hidden />

        <div className="relative overflow-hidden">
          <GameArt game={game} className="aspect-[16/10] w-full" />
          <div className="gu-card__scrim" aria-hidden />
          <div className="absolute left-3 top-3 z-[4] flex flex-wrap items-center gap-1.5">
            <StatusBadge game={game} />
            {game.flagship && (
              <span className="gu-badge" style={{ color: "#ffd24d" }}>
                ★ Flagship
              </span>
            )}
          </div>

          {toggleFavorite && (
            <button
              type="button"
              className="gu-card__fav"
              aria-pressed={favorited}
              aria-label={
                favorited
                  ? `Remove ${game.title} from favorites`
                  : `Add ${game.title} to favorites`
              }
              title={favorited ? "Remove from favorites" : "Add to favorites"}
              data-testid="favorite-toggle"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(game.id);
              }}
            >
              {favorited ? "★" : "☆"}
            </button>
          )}

          <span className="gu-card__biome" aria-hidden>
            {theme.world}
          </span>
          <button
            type="button"
            className="absolute inset-0 z-[5] cursor-pointer"
            onClick={() => openDetails(game.id)}
            aria-label={`${game.title} - view details`}
            data-cursor={playable ? "play" : undefined}
            tabIndex={-1}
          />
        </div>

        <button
          type="button"
          className="flex flex-1 flex-col gap-2 px-5 pt-4 pb-3 text-left"
          onClick={() => openDetails(game.id)}
          aria-label={`${game.title} — view details`}
        >
          <p className="gu-kicker" style={{ color: "var(--c1)", letterSpacing: "0.2em" }}>
            {game.category} · {game.genre}
          </p>
          <h3 className="gu-title line-clamp-1 text-xl uppercase">{game.title}</h3>
          <p className="line-clamp-2 text-[0.98rem] leading-snug text-[#aab2c6]">
            {game.description}
          </p>
          {game.tags.length > 0 && (
            <div className="gu-card__tags mt-auto pt-2">
              {game.tags.slice(0, 4).map((t) => (
                <span key={t} className="gu-tag">
                  {t}
                </span>
              ))}
            </div>
          )}
        </button>

        <div className="gu-card__footer">
          <div className="flex items-center gap-2">
            <span className="font-display text-[0.6rem] tracking-[0.18em] text-[#75809a]">
              {plays > 0
                ? `PLAYED ${plays}×`
                : game.version
                  ? `V${game.version}`
                  : game.category}
            </span>
            <button
              type="button"
              className="gu-card__info-btn"
              onClick={() => openDetails(game.id)}
              aria-label={`Inspect ${game.title}`}
            >
              Details
            </button>
          </div>

          <button
            type="button"
            className={`gu-btn gu-btn--sm ${playable ? "gu-btn--primary" : ""}`}
            disabled={!playable}
            onClick={(e) => {
              e.stopPropagation();
              triggerLaunch(e.currentTarget);
            }}
            data-cursor={playable ? "play" : undefined}
            aria-label={playable ? `Play ${game.title}` : `${game.title} is not playable yet`}
          >
            {playable
              ? "▶ Play"
              : game.status === "development"
                ? "In development"
                : "Coming soon"}
          </button>
        </div>

        <span className="gu-card__glare" aria-hidden />
      </div>
    </article>
  );
}
