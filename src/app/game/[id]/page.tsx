import type { Metadata } from "next";
import { GameLauncher } from "@/components/launcher/GameLauncher";
import { games, getGame } from "@/games/registry";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return games.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const game = getGame(decodeURIComponent(id));
  if (!game) {
    return { title: "Game unavailable" };
  }
  const image = game.bannerUrl ?? game.thumbnailUrl ?? undefined;
  return {
    title: `Playing ${game.title}`,
    description: game.description,
    openGraph: {
      title: `${game.title} | Game Universe`,
      description: game.description,
      images: image ? [{ url: image, alt: game.title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `${game.title} | Game Universe`,
      description: game.description,
      images: image ? [image] : undefined,
    },
  };
}

// Dynamic route: any registered game resolves from the registry — no per-game routes.
export default async function GamePage({ params }: Props) {
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  const game = getGame(decoded) ?? null;
  return <GameLauncher game={game} requestedId={decoded} />;
}
