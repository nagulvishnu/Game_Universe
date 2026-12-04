"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { GameRecord } from "@/games/types";
import { pickRandomGame } from "@/games/registry/registry";
import { getGameTheme, statusLabel } from "@/games/theme";
import { useGames } from "@/components/providers/GamesProvider";
import { useUI } from "@/components/providers/UIProvider";
import { originFromElement, themeStyle } from "@/ui/themeStyle";
import { useFullscreen } from "@/utils/hooks";
import { GameArt } from "@/components/games/GameArt";
import { GameErrorBoundary } from "./GameErrorBoundary";
import { GameUnavailable } from "./GameUnavailable";

type Phase = "loading" | "ready" | "error";

const MIN_LOADER_MS = 1100;
const SLOW_MS = 20000;

function loaderText(progress: number): string {
  if (progress >= 100) return "READY";
  if (progress < 30) return "VERIFYING GAME FILES…";
  return "INITIALIZING WORLD…";
}

function LauncherInner({
  game,
  onRetry,
}: {
  game: GameRecord;
  onRetry: () => void;
}) {
  const router = useRouter();
  const { games } = useGames();
  const { cameFromHub, launching, launch, isFavorite, toggleFavorite } = useUI();
  const [phase, setPhase] = useState<Phase>("loading");
  const [progress, setProgress] = useState(4);
  const [src, setSrc] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string>("");
  const [controlsOpen, setControlsOpen] = useState(false);
  const [hudHidden, setHudHidden] = useState(false);
  const { supported: fsSupported, active: isFs } = useFullscreen();
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const startedAt = useRef(0);
  const showLoadingOverlay = phase === "loading" && !(launching?.id === game.id);
  const theme = getGameTheme(game);
  const favorited = isFavorite ? isFavorite(game.id) : false;

  const otherGames = games.filter((g) => g.id !== game.id);
  const canHopNext = pickRandomGame(otherGames.length > 0 ? otherGames : []) !== null;

  // 1) Preflight: verify the entry exists (real request), then mount the iframe.
  useEffect(() => {
    let cancelled = false;
    startedAt.current = performance.now();

    (async () => {
      if (!game.external) {
        try {
          let ok = false;
          let status = 0;
          try {
            const head = await fetch(game.launchUrl, { method: "HEAD", cache: "no-store" });
            ok = head.ok;
            status = head.status;
          } catch {
            ok = false;
          }
          if (!ok && (status === 0 || status === 403 || status === 404 || status === 405)) {
            try {
              const get = await fetch(game.launchUrl, {
                method: "GET",
                cache: "no-store",
                headers: { Range: "bytes=0-0" },
              });
              ok = get.ok || get.status === 416;
              status = get.status;
            } catch {
              ok = false;
            }
          }
          if (!ok) throw new Error(`Entry file responded with ${status || "network error"}`);
        } catch (err) {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : "Could not reach the game files.");
          setPhase("error");
          return;
        }
      }
      if (cancelled) return;
      setProgress(30);
      setSrc(game.launchUrl);
    })();

    return () => {
      cancelled = true;
    };
  }, [game]);

  // 2) Deterministic progress easing while the iframe loads (completes on the real `load` event).
  useEffect(() => {
    if (phase !== "loading" || !src) return;
    const id = setInterval(() => setProgress((p) => Math.min(p + (92 - p) * 0.07 + 0.3, 92)), 120);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearInterval(id);
      clearTimeout(slowTimer);
    };
  }, [phase, src]);

  // Escape closes the controls popover and returns focus to the game frame.
  useEffect(() => {
    if (!controlsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setControlsOpen(false);
        frameRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [controlsOpen]);

  const onFrameLoad = useCallback(() => {
    setProgress(100);
    setSlow(false);
    const elapsed = performance.now() - startedAt.current;
    setTimeout(() => {
      setPhase("ready");
      frameRef.current?.focus();
    }, Math.max(0, MIN_LOADER_MS - elapsed) + 250);
  }, []);

  const exit = () => {
    if (cameFromHub) router.back();
    else router.push("/universe");
  };

  const hopRandomNext = (el: HTMLElement) => {
    const next = pickRandomGame(otherGames);
    if (!next) return;
    launch(next.id, originFromElement(el));
  };

  const toggleFullscreen = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else
      void wrap
        .requestFullscreen()
        .then(() => frameRef.current?.focus())
        .catch(() => {});
  };

  if (phase === "error") {
    return (
      <GameUnavailable
        title={game.title}
        message={error ? `This game could not be loaded. (${error})` : undefined}
        onRetry={onRetry}
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-[20] flex flex-col bg-black"
      style={themeStyle(game)}
      data-testid="game-launcher"
    >
      {!hudHidden ? (
        <header className="gu-launcher-bar z-30 flex h-[54px] shrink-0 items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className="gu-navlink flex shrink-0 items-center gap-2 font-display text-[0.62rem] tracking-[0.2em] uppercase text-[#aab2c6] hover:text-white"
              onClick={exit}
            >
              <span aria-hidden>←</span>
              <span className="hidden sm:inline">Back to Universe</span>
              <span className="sm:hidden">Back</span>
            </button>
          </div>

          <div className="min-w-0 flex-1 text-center">
            <p className="truncate font-display text-[0.72rem] font-bold tracking-[0.22em] uppercase">
              {game.title}
            </p>
            <p className="hidden text-[0.68rem] tracking-[0.18em] text-dim sm:block">
              <span style={{ color: "var(--c1)" }}>{theme.world}</span> · {statusLabel(game.status)}
              {game.version ? ` · V${game.version}` : ""}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {toggleFavorite && (
              <button
                type="button"
                className="gu-iconbtn"
                aria-pressed={favorited}
                aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
                title={favorited ? "Favorited" : "Favorite this game"}
                onClick={() => {
                  toggleFavorite(game.id);
                  frameRef.current?.focus();
                }}
                data-testid="launcher-favorite"
              >
                {favorited ? "★" : "☆"}
              </button>
            )}
            <button
              type="button"
              className="gu-btn gu-btn--sm hidden md:inline-flex"
              onClick={onRetry}
              title="Restart game"
              data-testid="launcher-restart"
            >
              ↻ Restart
            </button>
            {canHopNext && (
              <button
                type="button"
                className="gu-btn gu-btn--sm hidden lg:inline-flex"
                onClick={(e) => hopRandomNext(e.currentTarget)}
                title="Jump to another random world"
                data-testid="launcher-next"
              >
                Next 🎲
              </button>
            )}
            {game.controls.length > 0 && (
              <button
                type="button"
                className="gu-btn gu-btn--sm"
                aria-expanded={controlsOpen}
                onClick={() => setControlsOpen((o) => !o)}
                data-testid="launcher-controls-toggle"
              >
                <span className="hidden sm:inline">Controls</span>
                <span className="sm:hidden">?</span>
              </button>
            )}
            <button
              type="button"
              className="gu-btn gu-btn--sm hidden sm:inline-flex"
              onClick={() => {
                setControlsOpen(false);
                setHudHidden(true);
                frameRef.current?.focus();
              }}
              title="Hide top bar for theater view"
              data-testid="launcher-hud-toggle"
            >
              Hide bar
            </button>
            <button
              type="button"
              className="gu-btn gu-btn--sm"
              onClick={toggleFullscreen}
              disabled={!fsSupported}
            >
              <span className="hidden sm:inline">{isFs ? "Exit fullscreen" : "Fullscreen"}</span>
              <span className="sm:hidden">{isFs ? "⤡" : "⤢"}</span>
            </button>
            <button type="button" className="gu-btn gu-btn--sm" onClick={exit}>
              Exit
            </button>
          </div>
        </header>
      ) : (
        <button
          type="button"
          className="gu-launcher-restore"
          onClick={() => {
            setHudHidden(false);
            frameRef.current?.focus();
          }}
          aria-label="Show launcher bar"
          data-testid="launcher-hud-restore"
        >
          Show HUD ▼
        </button>
      )}

      {controlsOpen && !hudHidden && (
        <>
          <div
            className="fixed inset-0 z-30 bg-black/45"
            onClick={() => {
              setControlsOpen(false);
              frameRef.current?.focus();
            }}
            aria-hidden
          />
          <aside
            role="dialog"
            aria-label={`${game.title} controls`}
            data-testid="launcher-controls-popover"
            className="gu-panel gu-clip-sm absolute right-3 top-[62px] z-40 w-[min(360px,calc(100vw-1.5rem))] p-5 sm:right-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="gu-kicker" style={{ color: "var(--c1)" }}>
                  Controls Guide
                </p>
                <h2 className="gu-title mt-1 text-lg">{game.title}</h2>
              </div>
              <button
                type="button"
                className="gu-chip"
                onClick={() => {
                  setControlsOpen(false);
                  frameRef.current?.focus();
                }}
              >
                Resume
              </button>
            </div>
            <p className="mt-2 text-sm text-dim">{game.description}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {game.controls.map((c) => (
                <kbd key={c} className="gu-key">
                  {c}
                </kbd>
              ))}
            </div>
          </aside>
        </>
      )}

      <div ref={wrapRef} className="relative min-h-0 flex-1 bg-black">
        {src && (
          <iframe
            key={src}
            ref={frameRef}
            src={src}
            title={`${game.title} — game`}
            className="absolute inset-0 h-full w-full border-0 bg-black"
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-modals allow-popups allow-downloads"
            allow="fullscreen; autoplay; gamepad; clipboard-write; accelerometer; gyroscope; xr-spatial-tracking"
            referrerPolicy="no-referrer"
            onLoad={onFrameLoad}
            onError={() => {
              setError("The game frame failed to load.");
              setPhase("error");
            }}
          />
        )}

        {phase === "loading" && (
          <div
            className={`absolute inset-0 z-20 grid place-items-center overflow-hidden px-6 ${
              showLoadingOverlay ? "bg-[#05070e]" : "pointer-events-none bg-transparent"
            }`}
            role="status"
            aria-live="polite"
            data-testid="game-loading"
          >
            {showLoadingOverlay && (
              <>
                <div
                  className="pointer-events-none absolute inset-0 opacity-22 blur-2xl scale-110"
                  aria-hidden
                >
                  <GameArt game={game} variant="banner" className="h-full w-full" />
                </div>
                <div
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(5,7,14,0.45),#05070e_78%)]"
                  aria-hidden
                />
                <div
                  className="gu-fallback-orb left-[15%] top-[20%] h-72 w-72"
                  style={{ background: "var(--c1)" }}
                  aria-hidden
                />
              </>
            )}
            <div className={`relative w-full max-w-xl text-center ${showLoadingOverlay ? "" : "opacity-0"}`}>
              <p className="gu-kicker" style={{ color: "var(--c1)" }}>
                {theme.world} · {game.genre}
              </p>
              <h1 className="gu-title gu-glow-text mt-3 text-3xl sm:text-5xl">{game.title}</h1>
              <div
                className="gu-bar mt-9"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress)}
                aria-label="Loading progress"
              >
                <i style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-4 flex items-center justify-center gap-3 font-display text-[0.7rem] tracking-[0.28em] text-dim">
                <span className="gu-pulse">{loaderText(progress)}</span>
                <span>{Math.round(progress)}%</span>
              </p>
              {game.controls.length > 0 && (
                <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                  <span className="font-display text-[0.58rem] tracking-[0.2em] uppercase text-dim">
                    Controls:
                  </span>
                  {game.controls.slice(0, 6).map((c) => (
                    <kbd key={c} className="gu-key">
                      {c}
                    </kbd>
                  ))}
                </div>
              )}
              {slow && (
                <div className="mt-8">
                  <p className="text-amber">This is taking longer than expected.</p>
                  <div className="mt-4 flex justify-center gap-3">
                    <button type="button" className="gu-btn gu-btn--sm" onClick={onRetry}>
                      Retry
                    </button>
                    <button type="button" className="gu-btn gu-btn--sm" onClick={exit}>
                      Exit
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Owns the retry counter so a retry remounts `LauncherInner` with pristine launch state. */
function GameLauncherSession({ game }: { game: GameRecord }) {
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return (
    <GameErrorBoundary title={game.title} key={attempt}>
      <LauncherInner game={game} onRetry={retry} />
    </GameErrorBoundary>
  );
}

export function GameLauncher({ game, requestedId }: { game: GameRecord | null; requestedId: string }) {
  if (!game) {
    return <GameUnavailable title={requestedId} message="No game with this id exists in the registry." />;
  }
  return <GameLauncherSession game={game} />;
}
