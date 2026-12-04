"use client";

import { usePathname } from "next/navigation";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import { getGameTheme } from "@/games/theme";
import { themeStyle } from "@/ui/themeStyle";

/**
 * Portal expansion that grows radially from the clicked card's screen origin
 * (`--ox`, `--oy`) to bridge the hub and the fullscreen game launcher.
 */
export function LaunchOverlay() {
  const { launching } = useUI();
  const { getGame } = useGames();
  const pathname = usePathname();
  if (!launching) return null;
  const game = getGame(launching.id);
  if (!game) return null;
  const leaving = pathname.startsWith("/game/");
  const theme = getGameTheme(game);

  return (
    <div
      className="gu-launch"
      data-leaving={leaving}
      role="status"
      aria-live="polite"
      style={
        {
          ...themeStyle(game),
          "--ox": `${launching.origin.x}px`,
          "--oy": `${launching.origin.y}px`,
        } as React.CSSProperties
      }
    >
      <span className="gu-launch__rings" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <div className="relative z-10 px-6 text-center">
        <p className="gu-kicker" style={{ color: "var(--c1)" }}>
          Entering {theme.world}
        </p>
        <p className="gu-title gu-glow-text mt-3 text-3xl sm:text-5xl">{game.title}</p>
        <p className="mt-3 font-display text-[0.62rem] tracking-[0.26em] uppercase text-dim">
          {game.category} · {game.genre}
        </p>
      </div>
    </div>
  );
}
