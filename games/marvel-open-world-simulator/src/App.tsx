import { useEffect, useRef, useState } from 'react';
import { Engine } from './game/core/engine';
import { useUI, useGame } from './game/store';
import { renderPortraits, setEngine, getEngine } from './ui/portraits';
import { back, resume } from './ui/nav';
import Hud from './ui/Hud';
import { MainMenu, Controls, Credits } from './ui/Menu';
import { HeroSelect, SkillTree, Shop, Missions } from './ui/Screens';
import { WorldMap, Pause, Settings, Saves } from './ui/Screens2';

function GameHost({ onReady }: { onReady: () => void }) {
  const ref = useRef<HTMLDivElement>(null); const [pct, setPct] = useState(0); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  useEffect(() => {
    let cancelled = false; let eng: Engine | null = null;
    const t = setTimeout(() => {
      try {
        eng = new Engine(); eng.mount(ref.current!); setPct(8);
        setTimeout(() => {
          try {
            eng!.init((f) => setPct(10 + f * 80)); if (cancelled) { eng!.dispose(); return; }
            setEngine(eng); (window as any).__mh = eng; setPct(95);
            setTimeout(() => { useUI.getState().setPortraits(renderPortraits()); setPct(100); setDone(true); onReady(); }, 30);
          } catch (e: any) { console.error(e); setErr(String(e?.message ?? e)); }
        }, 50);
      } catch (e: any) { console.error(e); setErr(String(e?.message ?? e)); }
    }, 30);
    return () => { cancelled = true; clearTimeout(t); if (eng) { setEngine(null); eng.dispose(); } };
  }, []);
  return (
    <>
      <div ref={ref} className="absolute inset-0" />
      {!done && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center" style={{ background: 'radial-gradient(circle at 50% 40%, #12234a, #03050c)' }}>
          <div className="title-font text-8xl text-white" style={{ transform: 'skewX(-7deg)', textShadow: '5px 5px 0 #ef2d3a' }}>MARVEL <span className="text-amber-300">HEROES</span></div>
          <div className="text-sky-300 tracking-[0.4em] text-sm mt-1 mb-8">BUILDING THE CITY…</div>
          <div className="w-[420px] h-3 bg-black/60 border border-sky-400/40 skew-x-[-20deg] overflow-hidden"><div className="h-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg,#ef2d3a,#facc15)', transition: 'width .2s' }} /></div>
          {err && <div className="mt-6 max-w-xl text-center text-red-300 text-sm">Could not start the 3D engine: {err}. Please use a browser with WebGL enabled.</div>}
        </div>
      )}
    </>
  );
}

export default function App() {
  const screen = useUI((s) => s.screen); const [ready, setReady] = useState(false); const from = useUI((s) => s.from);
  const e = getEngine();
  useEffect(() => { const eng = getEngine(); if (!eng) return; eng.setActive(screen === 'playing'); }, [screen, ready]);
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      const s = useUI.getState().screen; if (s === 'menu' || s === 'playing') return;
      const keys = useGame.getState().settings.keys; const eng = getEngine();
      if (ev.code === 'Escape') { ev.preventDefault(); if (s === 'pause') resume(); else back(); return; }
      const toggle: Record<string, string> = { [keys.map]: 'map', [keys.heroMenu]: 'heroes', [keys.skills]: 'skills', [keys.missions]: 'missions' };
      if (eng?.mode === 'game' && toggle[ev.code] === s) { ev.preventDefault(); resume(); }
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, []);
  const inGame = ready && e?.mode === 'game' && screen !== 'menu';
  return (
    <div className="app">
      <GameHost onReady={() => setReady(true)} />
      {ready && inGame && <Hud />}
      {ready && screen === 'menu' && <MainMenu />}
      {ready && screen === 'pause' && <Pause />}
      {ready && screen === 'heroes' && <HeroSelect />}
      {ready && screen === 'skills' && <SkillTree />}
      {ready && screen === 'shop' && <Shop />}
      {ready && screen === 'missions' && <Missions />}
      {ready && screen === 'map' && <WorldMap />}
      {ready && screen === 'settings' && <Settings />}
      {ready && screen === 'controls' && <Controls />}
      {ready && screen === 'credits' && <Credits />}
      {ready && screen === 'saves' && <Saves />}
      {ready && screen === 'playing' && from !== 'playing' && e && e.input && !e.input.locked && e.active && <ClickHint />}
    </div>
  );
}

function ClickHint() {
  return <div className="absolute left-1/2 bottom-24 -translate-x-1/2 panel cut-sm px-4 py-1 text-sm text-sky-200 pointer-events-none">Click the game to capture the mouse • arrow keys also rotate the camera</div>;
}
