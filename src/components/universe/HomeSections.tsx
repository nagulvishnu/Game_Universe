"use client";

import Link from "next/link";
import type { GameRecord } from "@/games/types";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import { isPlayable } from "@/games/registry/registry";
import { Reveal } from "@/components/ui/Reveal";
import { Footer } from "@/components/ui/Footer";
import { GameArt } from "@/components/games/GameArt";
import { StatusBadge } from "@/components/games/StatusBadge";
import { getGameTheme } from "@/games/theme";
import { originFromElement, themeStyle } from "@/ui/themeStyle";

function Spotlight({ game, big }: { game: GameRecord; big: boolean }) {
  const { launch, openDetails, isFavorite, toggleFavorite } = useUI();
  const playable = isPlayable(game);
  const theme = getGameTheme(game);
  const favorited = isFavorite ? isFavorite(game.id) : false;

  return (
    <article
      className={`gu-clip gu-spotlight group ${big ? "gu-spotlight--big" : ""}`}
      style={themeStyle(game)}
      data-testid="featured-game"
    >
      <div className="gu-spotlight__art">
        <GameArt
          game={game}
          variant="banner"
          className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.04]"
        />
      </div>
      <div className="gu-spotlight__veil" aria-hidden />
      <div className="gu-scanlines" aria-hidden />

      <div className="gu-spotlight__body min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge game={game} />
          {game.flagship && (
            <span className="gu-badge" style={{ color: "#ffd24d" }}>
              ★ Flagship
            </span>
          )}
          <span className="gu-kicker" style={{ color: "var(--c1)", letterSpacing: "0.2em" }}>
            {game.category} · {game.genre} · {theme.world}
          </span>
        </div>

        <h3
          className={`gu-title gu-glow-text ${big ? "text-3xl sm:text-5xl lg:text-6xl" : "text-2xl sm:text-4xl"}`}
        >
          {game.title}
        </h3>

        <p className="line-clamp-3 max-w-xl text-[1.04rem] leading-relaxed text-[#ccd3e6]">
          {game.description}
        </p>

        {game.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {game.tags.slice(0, 4).map((t) => (
              <span key={t} className="gu-tag">
                {t}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            className="gu-btn gu-btn--primary"
            disabled={!playable}
            onClick={(e) => launch(game.id, originFromElement(e.currentTarget))}
            data-cursor={playable ? "play" : undefined}
          >
            {playable
              ? "▶ Play now"
              : game.status === "development"
                ? "In development"
                : "Coming soon"}
          </button>
          <button type="button" className="gu-btn" onClick={() => openDetails(game.id)}>
            World details
          </button>
          {toggleFavorite && (
            <button
              type="button"
              className="gu-btn gu-btn--ghost"
              aria-pressed={favorited}
              onClick={() => toggleFavorite(game.id)}
            >
              {favorited ? "★ Favorited" : "☆ Favorite"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

/** Supporting homepage sections below the holographic stage. */
export function HomeSections() {
  const { games, featured, getGame } = useGames();
  const {
    recentGames = [],
    favorites = [],
    launch,
    openDetails,
    clearRecentGames,
    isFavorite,
  } = useUI();

  if (games.length === 0) return null;

  const [first, ...rest] = featured.length > 0 ? featured : games.slice(0, 3);

  // Build personal "Jump Back In" shelf from recent play history + favorites.
  const shelfIds = new Set<string>();
  const shelfItems: Array<{ game: GameRecord; plays: number; fav: boolean }> = [];
  for (const r of recentGames) {
    const g = getGame(r.id);
    if (!g || shelfIds.has(g.id)) continue;
    shelfIds.add(g.id);
    shelfItems.push({ game: g, plays: r.plays, fav: isFavorite ? isFavorite(g.id) : false });
  }
  for (const id of favorites) {
    const g = getGame(id);
    if (!g || shelfIds.has(g.id)) continue;
    shelfIds.add(g.id);
    shelfItems.push({ game: g, plays: 0, fav: true });
  }
  const personalShelf = shelfItems.slice(0, 6);

  // Group sectors by genre so the Universe Map showcases every distinct style.
  const sectorMap = new Map<string, GameRecord[]>();
  for (const g of games) {
    const key = (g.genre || g.category).trim();
    if (!key) continue;
    const list = sectorMap.get(key);
    if (list) list.push(g);
    else sectorMap.set(key, [g]);
  }
  const sectors = [...sectorMap.entries()]
    .map(([name, list]) => ({
      name,
      games: list,
      theme: getGameTheme(list[0]),
    }))
    .sort((a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name));

  return (
    <>
      {personalShelf.length > 0 && (
        <section
          id="jump-back-in"
          aria-labelledby="recent-heading"
          className="gu-page border-b border-[var(--gu-line)]"
          data-testid="personal-shelf"
        >
          <div className="mx-auto max-w-[1400px] px-[clamp(1rem,4vw,4rem)] pt-20 pb-14">
            <Reveal>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="gu-kicker">Your Library</p>
                  <h2 id="recent-heading" className="gu-title mt-2 text-2xl sm:text-4xl">
                    Jump <span className="gu-gradient-text">back in</span>
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {favorites.length > 0 && (
                    <Link href="/explore?category=FAVORITES" className="gu-chip">
                      ★ {favorites.length} {favorites.length === 1 ? "Favorite" : "Favorites"}
                    </Link>
                  )}
                  {recentGames.length > 0 && clearRecentGames && (
                    <button
                      type="button"
                      className="gu-chip"
                      onClick={clearRecentGames}
                      data-testid="clear-recent"
                    >
                      Clear history
                    </button>
                  )}
                </div>
              </div>
            </Reveal>

            <div className="gu-shelf mt-8">
              {personalShelf.map(({ game, plays, fav }, i) => {
                const playable = isPlayable(game);
                const theme = getGameTheme(game);
                return (
                  <Reveal key={game.id} delay={i * 55}>
                    <div
                      className="gu-shelf__card"
                      style={{ ["--c1" as string]: theme.primary }}
                      data-testid="shelf-item"
                    >
                      <button
                        type="button"
                        className="gu-shelf__main"
                        onClick={(e) =>
                          playable
                            ? launch(game.id, originFromElement(e.currentTarget))
                            : openDetails(game.id)
                        }
                        data-cursor={playable ? "play" : undefined}
                      >
                        <span className="gu-shelf__thumb">
                          <GameArt game={game} className="h-full w-full" />
                        </span>
                        <span className="gu-shelf__info">
                          <span className="gu-shelf__title">{game.title}</span>
                          <span className="gu-shelf__meta">
                            {fav && "★ Fav · "}
                            {plays > 0 ? `Played ${plays}×` : `${game.category} · ${game.genre}`}
                          </span>
                        </span>
                        <span className="gu-shelf__play" aria-hidden>
                          {playable ? "▶" : "i"}
                        </span>
                      </button>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section id="featured" aria-labelledby="featured-heading" className="gu-page">
        <div className="mx-auto max-w-[1400px] px-[clamp(1rem,4vw,4rem)] py-24">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="gu-kicker">Featured worlds</p>
                <h2 id="featured-heading" className="gu-title mt-3 text-3xl sm:text-5xl">
                  Enter the <span className="gu-gradient-text">spotlight</span>
                </h2>
              </div>
              <Link href="/explore" className="gu-btn self-start sm:self-auto">
                Browse all {games.length} worlds →
              </Link>
            </div>
          </Reveal>

          {first && (
            <Reveal className="mt-10" delay={80}>
              <Spotlight game={first} big />
            </Reveal>
          )}

          {rest.length > 0 && (
            <div className="mt-6 grid gap-6 md:grid-cols-2">
              {rest.slice(0, 4).map((g, i) => (
                <Reveal key={g.id} delay={i * 75}>
                  <Spotlight game={g} big={false} />
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      <section id="universe-map" aria-labelledby="map-heading" className="gu-page gu-page--alt">
        <div className="mx-auto max-w-[1400px] px-[clamp(1rem,4vw,4rem)] py-24">
          <Reveal>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="gu-kicker">Universe map</p>
                <h2 id="map-heading" className="gu-title mt-3 text-3xl sm:text-5xl">
                  Choose a <span className="gu-gradient-text">sector</span>
                </h2>
                <p className="mt-3 max-w-2xl text-lg text-[#aab2c6]">
                  Every world sits in a sector of the collection. Pick a genre sector to jump straight
                  into its worlds.
                </p>
              </div>
              <Link href="/categories" className="gu-btn self-start sm:self-auto">
                Open full atlas →
              </Link>
            </div>
          </Reveal>

          <div className="gu-sectors mt-10">
            {sectors.map((sector, i) => (
              <Reveal key={sector.name} delay={Math.min(i, 8) * 50}>
                <Link
                  href={`/explore?category=${encodeURIComponent(sector.name)}`}
                  className="gu-sector"
                  style={
                    {
                      ["--c1" as string]: sector.theme.primary,
                      ["--c2" as string]: sector.theme.secondary,
                    } as React.CSSProperties
                  }
                  data-testid="sector-link"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="gu-sector__biome">{sector.theme.world}</span>
                    <span className="gu-sector__pill">
                      {sector.games.length} {sector.games.length === 1 ? "world" : "worlds"}
                    </span>
                  </div>

                  <span className="gu-sector__name">{sector.name}</span>

                  <div className="gu-sector__thumbs" aria-hidden>
                    {sector.games.slice(0, 3).map((g) => (
                      <span key={g.id} className="gu-sector__thumb">
                        <GameArt game={g} className="h-full w-full" />
                      </span>
                    ))}
                  </div>

                  <span className="gu-sector__footer">
                    <span className="truncate text-xs text-dim">
                      {sector.games
                        .slice(0, 2)
                        .map((g) => g.title)
                        .join(" · ")}
                    </span>
                    <span className="gu-sector__arrow" aria-hidden>
                      →
                    </span>
                  </span>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export { Footer };
