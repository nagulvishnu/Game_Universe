"use client";
import { useEffect, useRef } from "react";
import { Engine } from "@/game/engine";
import { useGame } from "@/game/store";
import { loadSettings } from "@/game/systems/save";
import { DEFAULT_SETTINGS } from "@/game/systems/rules";
import { Hud, Toasts } from "./Hud";
import { MainMenu } from "./MainMenu";
import { Panels } from "./Panels";

export default function GameRoot() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const screen = useGame((s) => s.screen);
  const error = useGame((s) => s.error);

  useEffect(() => {
    let engine: Engine | null = null;
    let cancelled = false;
    loadSettings()
      .catch(() => DEFAULT_SETTINGS)
      .then((settings) => {
        if (cancelled || !canvas.current) return;
        try {
          engine = new Engine(canvas.current, settings);
        } catch (e) {
          useGame.setState({ error: `This game needs WebGL 2. ${String(e)}` });
          return;
        }
        useGame.setState({ engine, settings, screen: "menu" });
        // handle for automated play-testing and debugging
        (window as unknown as { __ef?: unknown }).__ef = { engine, store: useGame };
      });
    return () => {
      cancelled = true;
      engine?.dispose();
      useGame.setState({ engine: null });
    };
  }, []);

  return (
    <main className="ef-game relative w-screen overflow-hidden">
      <canvas ref={canvas} className="ef-canvas block h-full w-full" data-testid="game-canvas" aria-label="Game world; drag to look on touch devices" />
      {screen === "menu" && <MainMenu />}
      {screen === "playing" && (
        <>
          <Hud />
          <Panels />
        </>
      )}
      {screen === "loading" && (
        <div className="ef-loading" role="status"><div className="ef-loading-ring" aria-hidden="true" /><div className="title-font">The frontier unfolds…</div><span>Preparing your journey</span></div>
      )}
      <Toasts />
      {error && <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0b0d1c] p-8 text-center text-rose-300">{error}</div>}
    </main>
  );
}
