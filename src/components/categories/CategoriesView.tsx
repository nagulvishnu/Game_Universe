"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import {
  groupByCategory,
  groupByGenre,
  groupByWorld,
  isPlayable,
} from "@/games/registry/registry";
import type { CategoryGroup } from "@/games/registry/registry";
import { Reveal } from "@/components/ui/Reveal";
import { GameArt } from "@/components/games/GameArt";
import { getGameTheme } from "@/games/theme";
import { originFromElement } from "@/ui/themeStyle";
import { EmptyUniverse } from "@/components/games/EmptyUniverse";

type AtlasLens = "genre" | "world" | "category";

const LENSES: Array<{ id: AtlasLens; label: string; hint: string }> = [
  { id: "genre", label: "By Genre", hint: "Action, RPG, Racing, Strategy and more" },
  { id: "world", label: "By World Biome", hint: "Arcane Realms, Neon Speedways, Corrupted Zones" },
  { id: "category", label: "By Dimension", hint: "3D & 2D engine classifications" },
];

const PREVIEW_CAP = 6;

function AtlasGroupCard({ group }: { group: CategoryGroup }) {
  const { openDetails, launch } = useUI();
  const [expanded, setExpanded] = useState(false);
  const accent = group.games[0] ? getGameTheme(group.games[0]).primary : "#4f8cff";
  const visible = expanded ? group.games : group.games.slice(0, PREVIEW_CAP);
  const remaining = group.games.length - visible.length;

  return (
    <article
      className="gu-cat"
      style={{ ["--c1" as string]: accent }}
      data-testid="category-group"
      data-category={group.key}
    >
      <div className="gu-cat__head">
        <div>
          <span className="gu-cat__eyebrow" style={{ color: accent }}>
            Sector // {group.count} {group.count === 1 ? "world" : "worlds"}
          </span>
          <h2 className="gu-title mt-1 text-2xl">{group.label}</h2>
        </div>
        <Link
          href={`/explore?category=${encodeURIComponent(group.key)}`}
          className="gu-btn gu-btn--sm"
        >
          Filter →
        </Link>
      </div>

      <ul className="gu-cat__list">
        {visible.map((g) => {
          const theme = getGameTheme(g);
          const playable = isPlayable(g);
          return (
            <li key={g.id} className="gu-cat__row">
              <button
                type="button"
                className="gu-cat__item"
                onClick={() => openDetails(g.id)}
                aria-label={`${g.title} — view details`}
              >
                <span className="gu-cat__thumb" style={{ ["--c1" as string]: theme.primary }}>
                  <GameArt game={g} className="h-full w-full" />
                </span>
                <span className="gu-cat__info">
                  <span className="gu-cat__title">{g.title}</span>
                  <span className="gu-cat__genre">
                    {g.category} · {g.genre}
                  </span>
                </span>
              </button>
              {playable && (
                <button
                  type="button"
                  className="gu-cat__play"
                  onClick={(e) => launch(g.id, originFromElement(e.currentTarget))}
                  aria-label={`Play ${g.title}`}
                  title={`Launch ${g.title}`}
                  data-cursor="play"
                >
                  ▶
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {(remaining > 0 || expanded) && (
        <button
          type="button"
          className="gu-cat__more"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Show fewer worlds ↑" : `Show ${remaining} more ${remaining === 1 ? "world" : "worlds"} ↓`}
        </button>
      )}
    </article>
  );
}

/**
 * Multi-lens Universe Atlas. Groups are derived dynamically from registry
 * metadata (Genre, World Biome, or 3D/2D Dimension).
 */
export function CategoriesView() {
  const { games } = useGames();
  const [lens, setLens] = useState<AtlasLens>("genre");

  const groups = useMemo(() => {
    switch (lens) {
      case "world":
        return groupByWorld(games);
      case "category":
        return groupByCategory(games);
      case "genre":
      default:
        return groupByGenre(games);
    }
  }, [games, lens]);

  const activeLens = LENSES.find((l) => l.id === lens)!;

  return (
    <section className="gu-page" aria-labelledby="categories-heading">
      <div className="mx-auto max-w-[1400px] px-[clamp(1rem,4vw,4rem)] pb-24 pt-32">
        <Reveal>
          <p className="gu-kicker">Universe Atlas</p>
          <h1 id="categories-heading" className="gu-title mt-3 text-4xl sm:text-6xl">
            Browse by <span className="gu-gradient-text">sector</span>
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-[#aab2c6]">
            Every world is indexed automatically from its manifest. Switch lenses below to explore
            by gameplay genre, atmospheric biome, or engine dimension.
          </p>

          {games.length > 0 && (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Atlas grouping lens">
                {LENSES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="gu-chip"
                    aria-pressed={lens === item.id}
                    onClick={() => setLens(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="text-sm text-dim">{activeLens.hint}</span>
            </div>
          )}
        </Reveal>

        {groups.length === 0 ? (
          <EmptyUniverse />
        ) : (
          <div className="gu-cats mt-10">
            {groups.map((group, i) => (
              <Reveal key={`${lens}-${group.key}`} delay={Math.min(i, 8) * 60}>
                <AtlasGroupCard group={group} />
              </Reveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
