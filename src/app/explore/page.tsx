import type { Metadata } from "next";
import { ExploreGames } from "@/components/explore/ExploreGames";
import { GAME_SORT_MODES } from "@/games/registry/registry";
import type { GameSortMode } from "@/games/registry/registry";

export const metadata: Metadata = {
  title: "Explore Games",
  description:
    "Search, filter and sort every registered game in the universe by name, genre, biome, tag or category.",
};

function firstParam(val: string | string[] | undefined): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string | string[];
    q?: string | string[];
    sort?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const initialCategory = firstParam(params.category);
  const initialQuery = firstParam(params.q);
  const rawSort = firstParam(params.sort);
  const initialSort =
    rawSort && (GAME_SORT_MODES as readonly string[]).includes(rawSort)
      ? (rawSort as GameSortMode)
      : undefined;

  return (
    <ExploreGames
      initialCategory={initialCategory}
      initialQuery={initialQuery}
      initialSort={initialSort}
    />
  );
}
