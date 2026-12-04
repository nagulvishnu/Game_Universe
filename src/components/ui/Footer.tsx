"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import { isPlayable } from "@/games/registry/registry";

export function Footer() {
  const pathname = usePathname();
  const { games } = useGames();
  const { setSettingsOpen } = useUI();

  if (pathname?.startsWith("/game/")) return null;

  const playableCount = games.filter((g) => isPlayable(g)).length;

  return (
    <footer className="gu-footer">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-[clamp(1rem,4vw,4rem)] py-10 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/" className="gu-nav__brand" aria-label="Game Universe — home">
            <span className="gu-nav__mark" aria-hidden>
              <svg width="13" height="14" viewBox="0 0 13 14" fill="none">
                <path d="M12 7 1 0.5v13L12 7v-0.5Z" fill="currentColor" />
              </svg>
            </span>
            <span className="gu-nav__wordmark">
              Game <span className="gu-nav__wordmark-accent">Universe</span>
            </span>
          </Link>
          <span className="gu-footer__telemetry">
            <i aria-hidden />
            {playableCount} {playableCount === 1 ? "world" : "worlds"} online
          </span>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-dim">
          <Link href="/" className="transition-colors hover:text-white">
            Home
          </Link>
          <Link href="/explore" className="transition-colors hover:text-white">
            Explore Games
          </Link>
          <Link href="/categories" className="transition-colors hover:text-white">
            Categories
          </Link>
          <Link href="/about" className="transition-colors hover:text-white">
            About
          </Link>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="cursor-pointer transition-colors hover:text-white"
          >
            Settings
          </button>
        </nav>

        <p className="flex items-center gap-2 text-sm text-dim">
          <span>Every world is an independent game.</span>
          <span className="hidden items-center gap-1.5 lg:inline-flex">
            <kbd className="gu-key">⌘K</kbd>
            <span className="text-xs opacity-75">Search</span>
          </span>
        </p>
      </div>
    </footer>
  );
}
