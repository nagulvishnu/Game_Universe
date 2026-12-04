"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { gsap } from "gsap";
import { useGames } from "@/components/providers/GamesProvider";
import { useSettings } from "@/components/providers/SettingsProvider";
import { useUI } from "@/components/providers/UIProvider";
import { isPlayable, pickRandomGame } from "@/games/registry/registry";
import { getGameTheme } from "@/games/theme";
import { originFromElement } from "@/ui/themeStyle";
import { isWebGLAvailable } from "@/utils/device";
import { useBrowserFlag } from "@/utils/hooks";
import { GameArt } from "@/components/games/GameArt";
import { OrbitalCard } from "@/components/universe/OrbitalCard";
import { RandomPickButton } from "@/components/universe/RandomPickButton";
import { SelectionReveal } from "@/components/universe/SelectionReveal";
import type { CardProjection, FrameProjection, HologramCard, HologramEngine } from "@/three/HologramEngine";
import { ORBIT_DRAG_SPIN } from "@/three/HologramEngine";

const HologramCanvas = dynamic(() => import("@/three/HologramCanvas"), {
  ssr: false,
  loading: () => null,
});

/** Pixels of travel before a press becomes a drag instead of a click. */
const DRAG_CLICK_THRESHOLD = 6;
/** Touch direction-lock threshold so vertical scrolling stays native. */
const TOUCH_LOCK_THRESHOLD = 9;
/** A release more than this long after the last move carries no flick. */
const DRAG_FLICK_MAX_IDLE_MS = 120;

interface OrbitDrag {
  pointerId: number;
  pointerType: string;
  lockedAxis: "none" | "x" | "y";
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastT: number;
  velX: number;
  moved: boolean;
}

export type PickPhase = "idle" | "spinning" | "revealing";

/**
 * The homepage centerpiece: a holographic machine with every registered game
 * orbiting it on a sphere, plus the cinematic RANDOM PICK sequence.
 */
export function HolographicUniverse() {
  const { games, getGame } = useGames();
  const {
    launch,
    openDetails,
    lastGameId,
    detailsId,
    settingsOpen,
    isFavorite,
    toggleFavorite,
  } = useUI();
  const { quality, reducedMotion, settings, sfx } = useSettings();

  const [webglFailed, setWebglFailed] = useState(false);
  const webglAvailable = useBrowserFlag(isWebGLAvailable, true);
  const [phase, setPhase] = useState<PickPhase>("idle");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [orbitPaused, setOrbitPaused] = useState(false);
  const stepIndexRef = useRef<number>(-1);

  const engineRef = useRef<HologramEngine | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const projectsRef = useRef(new Map<string, CardProjection>());
  const bloomRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const reducedRef = useRef(reducedMotion);
  const orbitPausedRef = useRef(orbitPaused);
  const busyRef = useRef(false);
  const dragRef = useRef<OrbitDrag | null>(null);
  const suppressClickRef = useRef(false);
  const [orbitDragging, setOrbitDragging] = useState(false);

  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    orbitPausedRef.current = orbitPaused;
  }, [orbitPaused]);

  const useWebgl = webglAvailable && !webglFailed;

  /* ---------------- orbital cards ---------------- */

  const cards: HologramCard[] = useMemo(
    () =>
      games.map((g) => {
        const t = getGameTheme(g);
        return {
          id: g.id,
          title: g.title,
          primary: t.primary,
          secondary: t.secondary,
          playable: isPlayable(g),
        };
      }),
    [games],
  );

  /**
   * The engine reports screen projections every frame. They are written straight
   * to the DOM (never through React state) so the animation stays smooth.
   */
  const onProject = useCallback((frame: FrameProjection) => {
    for (const p of frame.cards) {
      projectsRef.current.set(p.id, p);
      const el = cardRefs.current.get(p.id);
      if (!el) continue;
      const depth = p.facing;
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%) rotateY(${p.rotationY.toFixed(2)}deg) rotateX(${p.rotationX.toFixed(2)}deg) scale(${p.scale.toFixed(3)})`;
      el.style.opacity = (0.14 + Math.pow(depth, 1.35) * 0.86).toFixed(3);
      el.style.zIndex = String(1000 + Math.round(p.depth * 10));
    }
    const bloom = bloomRef.current;
    if (bloom) {
      bloom.style.transform = `translate3d(${frame.core.x.toFixed(1)}px, ${frame.core.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${frame.core.scale.toFixed(3)})`;
    }
  }, []);

  const onReady = useCallback((engine: HologramEngine | null) => {
    engineRef.current = engine;
    if (engine) engine.autoOrbit = !orbitPausedRef.current;
  }, []);

  const toggleOrbitPause = useCallback(() => {
    setOrbitPaused((prev) => {
      const next = !prev;
      const engine = engineRef.current;
      if (engine && phase === "idle") {
        engine.autoOrbit = !next;
      }
      return next;
    });
  }, [phase]);

  /* ---------------- random pick ---------------- */

  const reset = useCallback(() => {
    const engine = engineRef.current;
    timelineRef.current?.kill();
    timelineRef.current = null;
    if (engine) {
      engine.autoOrbit = !orbitPausedRef.current;
      engine.setBoost(0, 0.14);
      engine.setSelected(null);
      engine.setSelectionProgress(0);
    }
    setSelectedId(null);
    setPhase("idle");
    busyRef.current = false;
  }, []);

  const runPick = useCallback(() => {
    if (busyRef.current) return;
    const engine = engineRef.current;
    const chosen = pickRandomGame(games);
    if (!chosen) return;

    busyRef.current = true;
    setPhase("spinning");
    sfx("hologram");

    const index = cards.findIndex((c) => c.id === chosen.id);

    // Without WebGL there is no machine to spin — show the result immediately.
    if (!engine) {
      setSelectedId(chosen.id);
      setPhase("revealing");
      busyRef.current = false;
      sfx("reveal");
      return;
    }

    const reduced = reducedRef.current;
    const target = engine.landingTargetFor(index, reduced ? 0 : 3);

    if (reduced) {
      engine.autoOrbit = false;
      engine.orbitAngle = target;
      engine.setSelected(chosen.id);
      engine.setSelectionProgress(1);
      setSelectedId(chosen.id);
      setPhase("revealing");
      busyRef.current = false;
      sfx("reveal");
      return;
    }

    engine.autoOrbit = false;

    const timeline = gsap.timeline({
      onComplete: () => {
        setPhase("revealing");
        busyRef.current = false;
      },
    });
    timelineRef.current = timeline;

    // 1 — accelerate: the universe comes alive.
    timeline.to(engine, { orbitSpeed: 3.4, duration: 1.15, ease: "power2.in" }, 0);
    timeline.to(engine, { energy: 1, duration: 1.15, ease: "power2.in" }, 0);

    // 2 — the machine spins, chasing its target.
    timeline.to(engine, { orbitAngle: target, duration: 2.5, ease: "power3.inOut" }, 0.2);

    // 3 — decelerate into the chosen world.
    timeline.to(engine, { orbitSpeed: 0.14, duration: 1.3, ease: "power3.out" }, "-=0.4");
    timeline.to(engine, { energy: 0.55, duration: 1.3, ease: "power2.out" }, "<");

    // 4 — the chosen card breaks the sphere and emerges.
    timeline.call(() => {
      engine.setSelected(chosen.id);
      sfx("reveal");
    });
    timeline.to(engine, { selectionProgress: 1, duration: 1.05, ease: "power3.out" });
    timeline.call(() => setSelectedId(chosen.id));
  }, [cards, games, sfx]);

  // Restore auto-orbit if the component unmounts mid-sequence.
  useEffect(
    () => () => {
      timelineRef.current?.kill();
      const engine = engineRef.current;
      if (engine) {
        engine.autoOrbit = true;
        engine.setBoost(0, 0.14);
      }
    },
    [],
  );

  /* ---------------- interactions ---------------- */

  const onCardEnter = useCallback(
    (id: string) => {
      setHoveredId(id);
      sfx("hover");
    },
    [sfx],
  );

  const onCardLeave = useCallback(() => setHoveredId(null), []);

  const onCardSelect = useCallback(
    (id: string) => {
      if (busyRef.current || phase === "spinning") return;
      const game = getGame(id);
      if (!game) return;
      if (!isPlayable(game)) {
        openDetails(id);
        return;
      }
      timelineRef.current?.kill();
      timelineRef.current = null;
      const engine = engineRef.current;
      const index = cards.findIndex((c) => c.id === id);
      if (engine) {
        engine.autoOrbit = false;
        engine.setBoost(0, 0.14);
        if (index >= 0) engine.orbitAngle = engine.landingTargetFor(index, 0);
        engine.setSelected(id);
        engine.setSelectionProgress(1);
      }
      setSelectedId(id);
      setPhase("revealing");
      sfx("reveal");
    },
    [cards, getGame, openDetails, phase, sfx],
  );

  /* ---------------- keyboard stage navigation ---------------- */

  useEffect(() => {
    if (phase !== "idle" || detailsId || settingsOpen || games.length === 0) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="dialog"]',
        )
      ) {
        return;
      }

      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const delta = e.key === "ArrowRight" ? 1 : -1;
        const nextIdx =
          ((stepIndexRef.current < 0 ? 0 : stepIndexRef.current + delta) % games.length +
            games.length) %
          games.length;
        stepIndexRef.current = nextIdx;
        const nextGame = games[nextIdx];
        setHoveredId(nextGame.id);
        sfx("hover");

        const engine = engineRef.current;
        if (engine) {
          engine.autoOrbit = false;
          const targetAngle = engine.landingAngleFor(nextIdx);
          if (reducedRef.current) {
            engine.orbitAngle = targetAngle;
          } else {
            gsap.to(engine, { orbitAngle: targetAngle, duration: 0.55, ease: "power2.out" });
          }
        }
      } else if (
        e.key === " " &&
        (!target || target === document.body || target.id === "main")
      ) {
        e.preventDefault();
        runPick();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailsId, games, phase, runPick, settingsOpen, sfx]);

  /* ---------------- orbit drag (mouse + horizontal touch) ---------------- */

  const onStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (phase !== "idle" || !engineRef.current) return;
      const target = e.target as HTMLElement;
      if (target.closest("a, button, input, textarea, select, .gu-orbital")) {
        return;
      }

      const isTouch = e.pointerType === "touch";
      suppressClickRef.current = false;
      dragRef.current = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        lockedAxis: isTouch ? "none" : "x",
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        lastT: performance.now(),
        velX: 0,
        moved: false,
      };

      if (!isTouch) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Capture is best-effort.
        }
        document.body.style.userSelect = "none";
        document.documentElement.dataset.guCursor = "grab";
        setOrbitDragging(true);
      }
    },
    [phase],
  );

  const onStagePointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;

    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;

    // Touch direction-lock: vertical swipes yield to native page scroll.
    if (d.lockedAxis === "none") {
      if (Math.hypot(totalDx, totalDy) < TOUCH_LOCK_THRESHOLD) return;
      if (Math.abs(totalDx) > Math.abs(totalDy) * 1.15) {
        d.lockedAxis = "x";
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        setOrbitDragging(true);
      } else {
        dragRef.current = null;
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(now - d.lastT, 1) / 1000;
    const dx = e.clientX - d.lastX;
    const dy = d.pointerType === "touch" ? 0 : e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastT = now;
    if (!d.moved && Math.hypot(totalDx, totalDy) >= DRAG_CLICK_THRESHOLD) {
      d.moved = true;
    }
    d.velX = d.velX * 0.72 + (dx / dt) * 0.28;
    engineRef.current?.dragBy(dx, dy);
  }, []);

  const endStageDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>, allowFlick: boolean) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      dragRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Already released by the browser.
      }
      document.body.style.userSelect = "";
      delete document.documentElement.dataset.guCursor;
      setOrbitDragging(false);

      const engine = engineRef.current;
      if (engine && d.lockedAxis === "x") {
        const idleFor = performance.now() - d.lastT;
        const flick =
          allowFlick && d.moved && idleFor < DRAG_FLICK_MAX_IDLE_MS
            ? d.velX * ORBIT_DRAG_SPIN
            : 0;
        engine.endDrag(flick);
        if (orbitPausedRef.current) engine.autoOrbit = false;
      }
      if (d.moved) suppressClickRef.current = true;
    },
    [],
  );

  const onStagePointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => endStageDrag(e, true),
    [endStageDrag],
  );

  const onStagePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLElement>) => endStageDrag(e, false),
    [endStageDrag],
  );

  const onStageClickCapture = useCallback((e: React.MouseEvent) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.stopPropagation();
    e.preventDefault();
  }, []);

  useEffect(
    () => () => {
      dragRef.current = null;
      document.body.style.userSelect = "";
      delete document.documentElement.dataset.guCursor;
    },
    [],
  );

  const hovered = hoveredId ? getGame(hoveredId) : undefined;
  const selected = selectedId ? getGame(selectedId) : undefined;
  const lastGame = lastGameId ? getGame(lastGameId) : undefined;
  const canResume = !!lastGame && isPlayable(lastGame);

  /* ---------------- render ---------------- */

  if (games.length === 0) {
    return (
      <section className="gu-stage gu-stage--holo" aria-label="Game Universe">
        <div className="gu-holo-empty">
          <p className="gu-kicker">Signal not detected</p>
          <p className="gu-title mt-3 text-3xl">Your universe is waiting</p>
          <Link href="/explore" className="gu-btn gu-btn--primary mt-6">
            Explore
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section
      className="gu-stage gu-stage--holo"
      aria-label="Holographic game universe"
      data-testid="holographic-universe"
      data-phase={phase}
      data-webgl={useWebgl ? "on" : "off"}
      data-dragging={orbitDragging ? "true" : "false"}
      data-cursor={phase === "idle" && useWebgl ? "grab" : undefined}
      onPointerDown={onStagePointerDown}
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUp}
      onPointerCancel={onStagePointerCancel}
      onLostPointerCapture={onStagePointerCancel}
      onClickCapture={onStageClickCapture}
    >
      {useWebgl && (
        <HologramCanvas
          cards={cards}
          quality={quality}
          reducedMotion={reducedMotion}
          particles={settings.particles}
          onReady={onReady}
          onProject={onProject}
          onFail={() => setWebglFailed(true)}
        />
      )}

      {/* Orbital cards — real DOM so they stay crisp, focusable and clickable. */}
      <div
        className={useWebgl ? "gu-orbit-layer" : "gu-orbit-layer gu-orbit-layer--flat"}
        aria-label="Orbiting game worlds"
      >
        {games.map((g) => (
          <OrbitalCard
            key={g.id}
            game={g}
            registerRef={(el) => {
              if (el) cardRefs.current.set(g.id, el);
              else cardRefs.current.delete(g.id);
            }}
            onEnter={onCardEnter}
            onLeave={onCardLeave}
            onSelect={onCardSelect}
            active={hoveredId === g.id || selectedId === g.id}
            revealed={selectedId === g.id}
          />
        ))}
      </div>

      {/* Volumetric core bloom at sphere origin depth (z-index 1000). */}
      {useWebgl && <div ref={bloomRef} className="gu-holo-bloom" aria-hidden />}

      <div className="gu-stage-vignette" aria-hidden />

      {/* Title block */}
      <div className="gu-holo-head">
        <p className="gu-kicker gu-intro-line" style={{ animationDelay: "0.08s" }}>
          Holographic Game Launcher
        </p>
        <h1 className="gu-title gu-glow-text mt-3 text-[clamp(1.95rem,4.4vw,3.65rem)]">
          <span className="gu-gradient-text">Choose</span> your world
        </h1>
        <p className="gu-holo-description mt-3 max-w-sm text-[1.04rem] text-[#b4bdd3]">
          {games.length} {games.length === 1 ? "world" : "worlds"} orbiting the core. Drag or use{" "}
          <kbd className="gu-key">←</kbd> <kbd className="gu-key">→</kbd> to spin, or let the
          machine decide.
        </p>

        {/* At-a-glance numbers */}
        <ul className="gu-holo-stats" aria-label="Universe at a glance">
          <li>
            <strong>{games.length}</strong>
            <span>Worlds</span>
          </li>
          <li>
            <strong>{games.filter((g) => isPlayable(g)).length}</strong>
            <span>Ready to play</span>
          </li>
          <li>
            <strong>{new Set(games.map((g) => g.genre)).size}</strong>
            <span>Genres</span>
          </li>
        </ul>

        {/* Quick resume last played world */}
        {canResume && lastGame && (
          <div className="gu-holo-resume-wrap">
            <button
              type="button"
              className="gu-holo-resume"
              style={{ ["--c1" as string]: getGameTheme(lastGame).primary }}
              onClick={(e) => launch(lastGame.id, originFromElement(e.currentTarget))}
              data-cursor="play"
              data-testid="quick-resume"
            >
              <span className="gu-holo-resume__thumb" aria-hidden>
                <GameArt game={lastGame} className="h-full w-full" />
              </span>
              <span className="gu-holo-resume__text">
                <span className="gu-holo-resume__kicker">Continue playing</span>
                <span className="gu-holo-resume__title">{lastGame.title}</span>
              </span>
              <span className="gu-holo-resume__play" aria-hidden>
                ▶
              </span>
            </button>
          </div>
        )}

        {!useWebgl && (
          <p className="mt-3 max-w-md text-sm text-amber" role="note">
            3D view unavailable — showing the constellation grid. Every game still launches normally.
          </p>
        )}
      </div>

      {/* Hover readout HUD */}
      {hovered && hovered.id !== selectedId && (
        <div
          className="gu-holo-readout"
          style={{ ["--c1" as string]: getGameTheme(hovered).primary }}
          data-testid="holo-readout"
        >
          <span className="gu-holo-readout__thumb" aria-hidden>
            <GameArt game={hovered} className="h-full w-full" />
          </span>
          <span className="gu-holo-readout__body">
            <span className="gu-holo-readout__top">
              <span
                className="gu-holo-readout__dot"
                style={{ background: getGameTheme(hovered).primary }}
              />
              <span className="gu-holo-readout__title">{hovered.title}</span>
            </span>
            <span className="gu-holo-readout__meta">
              {hovered.category} · {hovered.genre} · {getGameTheme(hovered).world}
            </span>
          </span>
          <span className="gu-holo-readout__cta" aria-hidden>
            Inspect →
          </span>
        </div>
      )}

      {/* Pick & Orbit controls */}
      <div className="gu-holo-controls">
        <RandomPickButton
          phase={phase}
          disabled={games.length === 0}
          onClick={runPick}
          onReset={reset}
        />
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
          {useWebgl && phase === "idle" && (
            <button
              type="button"
              className="gu-holo-scroll"
              aria-pressed={orbitPaused}
              onClick={toggleOrbitPause}
              data-testid="orbit-pause-toggle"
            >
              {orbitPaused ? "▶ Resume orbit" : "⏸ Pause orbit"}
            </button>
          )}
          <a href="#featured" className="gu-holo-scroll">
            Featured &amp; Sectors <span aria-hidden>↓</span>
          </a>
        </div>
      </div>

      {/* Selected world reveal */}
      {selected && phase === "revealing" && (
        <SelectionReveal
          game={selected}
          onPlay={(origin) => launch(selected.id, origin)}
          onPickAgain={reset}
          onBackToUniverse={reset}
          onDetails={() => openDetails(selected.id)}
          favorited={isFavorite ? isFavorite(selected.id) : false}
          onToggleFavorite={toggleFavorite ? () => toggleFavorite(selected.id) : undefined}
        />
      )}

      <div className="gu-scanlines" aria-hidden />
    </section>
  );
}
