import { useEffect, useRef, useState } from "react";
import { useStore, toast } from "./game/state/store";
import { Game, mapImage } from "./game/engine/game";
import { session, quitToTitle } from "./ui/session";
import { Title } from "./ui/Title";
import { Hud } from "./ui/Hud";
import { Panels } from "./ui/Panels";
import { Btn } from "./ui/kit";

function GameView() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const loading = useStore((s) => s.loading);
  const [error, setError] = useState("");

  useEffect(() => {
    let game: Game | null = null;
    // give the loading veil a frame to paint before the synchronous world build
    const timer = window.setTimeout(() => {
      const pending = session.pending;
      if (!pending || !canvas.current || !layer.current) return;
      try {
        mapImage();
        game = new Game(canvas.current, layer.current, pending.char);
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      session.game = game;
      if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
      useStore.setState({ loading: "" });
      if (pending.open) game.openPanel(pending.open);
      else if (pending.intro) {
        useStore.setState({ dialog: { speaker: "Prologue", role: "The Awakening", text: "Eight hundred years ago a people who could speak to Fire, Water, Earth, Ice, Lightning, Wind, Shadow and Light sealed a hunger beneath the world: the Eclipse Devourer.\n\nThen they vanished.\n\nTonight the seals are failing. You wake beside a humming shrine in Willowmere with a warm relic in your hand and no memory of how it came to you.", options: [{ label: "Rise", action: () => { useStore.setState({ dialog: null }); session.game?.input.lock(); toast("WASD to move · G to talk · follow the gold marker", "#ffe9a0"); } }] } });
      } else toast("Welcome back, Sealbearer. Click to capture the mouse.");
      game.autosave();
    }, 60);
    // Ctrl+W cannot be intercepted by pages: ask before the tab closes mid-adventure
    const leave = (e: BeforeUnloadEvent) => { game?.autosave(); e.preventDefault(); };
    window.addEventListener("beforeunload", leave);
    return () => { window.removeEventListener("beforeunload", leave); clearTimeout(timer); game?.dispose(); if (session.game === game) session.game = null; };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <canvas ref={canvas} className="block h-full w-full" />
      <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <Hud />
      <Dialogs />
      <Panels />
      <Result />
      {(loading || error) && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-amber-100">
          {error ? (<><div className="mb-3 max-w-md text-center text-red-300">Could not start the 3D engine: {error}<br />A browser with WebGL2 and hardware acceleration is required.</div><Btn onClick={quitToTitle}>Back</Btn></>)
            : (<><div className="font-display animate-pulse text-2xl tracking-[0.3em]">{loading}</div><div className="mt-2 text-sm text-slate-500">Seven regions · eight elements</div></>)}
        </div>
      )}
    </div>
  );
}

function Dialogs() {
  const d = useStore((s) => s.dialog);
  // free the cursor so the choices can be clicked
  useEffect(() => { if (d) session.game?.input.unlock(); }, [d]);
  if (!d) return null;
  const choose = (action: () => void) => {
    action();
    const s = useStore.getState();
    if (!s.dialog && !s.panel && !s.result) session.game?.input.lock();
  };
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-3">
      <div className="max-h-[75vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-amber-300/50 bg-slate-950/95 p-4 text-slate-100 shadow-2xl">
        <div className="font-display text-lg font-bold text-amber-200">{d.speaker} <span className="text-xs font-normal text-slate-400">{d.role}</span></div>
        <p className="my-2 whitespace-pre-line text-sm leading-relaxed">{d.text}</p>
        <div className={d.options.length > 5 ? "grid gap-1 sm:grid-cols-2" : "flex flex-col gap-1"}>
          {d.options.map((o, i) => <Btn key={i} tone="ghost" className="text-left" onClick={() => choose(o.action)}><span className="mr-2 text-amber-400">{i + 1}</span>{o.label}</Btn>)}
        </div>
      </div>
    </div>
  );
}

function Result() {
  const r = useStore((s) => s.result);
  useEffect(() => { if (r) session.game?.input.unlock(); }, [r]);
  if (!r) return null;
  return (
    <div className={`absolute inset-0 z-40 flex items-center justify-center p-4 ${r.win ? "bg-black/55" : "bg-red-950/70"}`}>
      <div className="max-w-lg rounded-xl border border-amber-300/50 bg-slate-950/95 p-6 text-center text-slate-100">
        <div className={`font-display text-3xl font-black uppercase tracking-[0.2em] ${r.win ? "text-amber-300" : "text-red-400"}`}>{r.win ? "Victory" : "Defeat"}</div>
        <div className="font-display mt-1 text-lg">{r.title}</div>
        <div className="my-3 space-y-1 text-sm text-slate-300">{r.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
        <div className="flex justify-center gap-2">{r.buttons.map((b) => <Btn key={b.label} onClick={b.action}>{b.label}</Btn>)}</div>
      </div>
    </div>
  );
}

export default function App() {
  const screen = useStore((s) => s.screen);
  const toasts = useStore((s) => s.toasts);
  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-950">
      {screen === "title" ? (
        <>
          <Title />
          <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 space-y-1">{toasts.map((t) => <div key={t.id} className="rounded bg-black/80 px-3 py-1 text-sm text-amber-100">{t.text}</div>)}</div>
        </>
      ) : <GameView />}
    </div>
  );
}
