"use client";

import { useEffect, useRef } from "react";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import { isPlayable } from "@/games/registry/registry";
import { getGameTheme } from "@/games/theme";
import { originFromElement, themeStyle } from "@/ui/themeStyle";
import { GameArt } from "./GameArt";
import { StatusBadge } from "./StatusBadge";

const FOCUSABLE = 'button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])';

/** Cinematic "game information screen". */
export function DetailsPanel() {
  const { detailsId, closeDetails, launch, isFavorite, toggleFavorite, getPlayCount } = useUI();
  const { getGame } = useGames();
  const game = detailsId ? getGame(detailsId) : undefined;
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!game) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDetails();
      } else if (e.key === "Tab" && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [game, closeDetails]);

  if (!game) return null;
  const theme = getGameTheme(game);
  const playable = isPlayable(game);
  const favorited = isFavorite ? isFavorite(game.id) : false;
  const plays = getPlayCount ? getPlayCount(game.id) : 0;

  const rows: Array<[string, string | undefined]> = [
    ["Genre", game.genre],
    ["Category", game.category],
    ["World Biome", theme.world],
    ["Version", game.version],
    ["Developer", game.developer],
    ["Release", game.releaseDate],
    ["Sessions", plays > 0 ? `${plays} played` : undefined],
  ];

  return (
    <>
      <div className="gu-backdrop" onClick={closeDetails} aria-hidden />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="details-title"
        className="gu-details"
        style={themeStyle(game)}
        data-testid="details-panel"
      >
        <div className="relative shrink-0 overflow-hidden">
          <GameArt game={game} variant="banner" className="aspect-[16/9] w-full" />
          <div className="gu-scanlines" />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#10151f] via-[#10151f]/55 to-transparent" />
          <button
            type="button"
            className="gu-iconbtn absolute right-4 top-4 z-10 bg-[#050812]/75 backdrop-blur-md"
            onClick={closeDetails}
            aria-label="Close details"
          >
            ×
          </button>
          <div className="absolute bottom-3 left-5 flex flex-wrap items-center gap-2">
            <StatusBadge game={game} />
            {game.flagship && (
              <span className="gu-badge" style={{ color: "#ffd24d" }}>
                ★ Flagship
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-6 px-7 pb-8 pt-5">
          <div>
            <p className="gu-kicker" style={{ color: "var(--c1)" }}>
              {`${game.category} // ${game.genre} // ${theme.world}`}
            </p>
            <h2 id="details-title" className="gu-title gu-glow-text mt-2 text-3xl sm:text-4xl">
              {game.title}
            </h2>
            <p className="mt-4 text-[1.06rem] leading-relaxed text-[#c3cadc]">{game.description}</p>
          </div>

          <dl className="rounded-xl border border-[var(--gu-line)] bg-white/[0.02] px-4 py-1">
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k} className="gu-details-row">
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            <div className="gu-details-row border-b-0">
              <dt>Status</dt>
              <dd>
                {game.status === "playable"
                  ? "Playable"
                  : game.status === "development"
                    ? "In development"
                    : "Coming soon"}
              </dd>
            </div>
          </dl>

          {game.tags.length > 0 && (
            <div>
              <h3 className="gu-kicker mb-3" style={{ color: "#7f88a4" }}>
                Tags
              </h3>
              <div className="flex flex-wrap gap-2">
                {game.tags.map((t) => (
                  <span key={t} className="gu-tag">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}

          {game.controls.length > 0 && (
            <div>
              <h3 className="gu-kicker mb-3" style={{ color: "#7f88a4" }}>
                Controls
              </h3>
              <div className="flex flex-wrap gap-2">
                {game.controls.map((c) => (
                  <kbd key={c} className="gu-key">
                    {c}
                  </kbd>
                ))}
              </div>
            </div>
          )}

          <div className="mt-auto flex flex-wrap gap-3 pt-4">
            <button
              type="button"
              className="gu-btn gu-btn--primary flex-1 sm:flex-initial"
              disabled={!playable}
              onClick={(e) => launch(game.id, originFromElement(e.currentTarget))}
              data-cursor="play"
            >
              {playable
                ? "▶ Play game"
                : game.status === "development"
                  ? "In development"
                  : "Coming soon"}
            </button>
            {toggleFavorite && (
              <button
                type="button"
                className="gu-btn"
                aria-pressed={favorited}
                onClick={() => toggleFavorite(game.id)}
                data-testid="details-favorite"
              >
                {favorited ? "★ Favorited" : "☆ Favorite"}
              </button>
            )}
            <button ref={closeRef} type="button" className="gu-btn" onClick={closeDetails}>
              Close
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
