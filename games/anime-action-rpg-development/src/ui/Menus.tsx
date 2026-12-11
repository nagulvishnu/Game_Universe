import { useEffect, useState } from 'react';
import { useGame, Panel } from '../game/store';
import { game } from '../game/engine';
import { audio } from '../game/audio';
import { INTRO_CARDS, ENDING_CARDS, WType, WTYPES, WEAPON_META } from '../game/data';
import { WT_ICON } from './common';
import Preview3D from './Preview3D';

export function MainMenu() {
  const s = useGame();
  const [confirm, setConfirm] = useState(false);
  const [starterWtype, setStarterWtype] = useState<WType>('sword');
  const meta = WEAPON_META[starterWtype];

  const play = () => {
    audio.init();
    if (s.hasSave && !confirm) {
      setConfirm(true);
      return;
    }
    s.newGame(starterWtype);
    game?.begin(true);
  };
  const cont = () => {
    audio.init();
    if (s.continueGame()) game?.begin(false);
  };
  const open = (p: Panel) => {
    audio.init();
    audio.play('ui');
    s.openPanel(p);
  };

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col justify-between overflow-y-auto p-6 lg:flex-row lg:items-center lg:px-12"
      style={{ background: 'linear-gradient(90deg, rgba(5,3,12,.93) 0%, rgba(5,3,12,.72) 48%, rgba(5,3,12,.35) 100%)' }}
    >
      <div className="flex w-full max-w-[540px] flex-col justify-center">
        <div className="mb-1 text-xs font-bold uppercase tracking-[.55em] text-violet-300">An Original 3D Anime Action RPG · v2.0</div>
        <h1 className="title-grad text-6xl font-black leading-[.95] tracking-tight">
          DUNGEON<br />AWAKENING
        </h1>
        <div className="mt-2 text-base font-bold tracking-[.48em] text-rose-300">RISE FROM THE ABYSS</div>

        {/* Starter Arsenal Selector */}
        <div className="mt-5 rounded-xl border border-violet-400/25 bg-black/55 p-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-violet-300">
            <span>Starting Weapon Class</span>
            <span className="text-amber-300">{meta.style}</span>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {WTYPES.map((wt) => {
              const active = starterWtype === wt;
              return (
                <button
                  key={wt}
                  type="button"
                  onClick={() => {
                    audio.init();
                    audio.play('ui');
                    setStarterWtype(wt);
                  }}
                  title={WEAPON_META[wt].label}
                  className={`flex flex-col items-center justify-center rounded-lg border py-1.5 transition ${
                    active
                      ? 'border-violet-300 bg-violet-600/50 shadow-[0_0_14px_rgba(168,85,247,.55)]'
                      : 'border-white/10 bg-white/5 hover:bg-white/15'
                  }`}
                >
                  <span className="text-lg leading-none">{WT_ICON[wt]}</span>
                  <span className="mt-0.5 text-[9px] font-bold uppercase text-zinc-200">
                    {wt === 'greatsword' ? 'G.Sword' : wt === 'gauntlets' ? 'Claws' : wt}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 text-xs leading-snug">
            <b className="text-violet-200">{meta.label}:</b>{' '}
            <span className="text-zinc-300">{meta.desc}</span>
          </div>
        </div>

        <div className="mt-5 max-w-md space-y-1">
          {!confirm ? (
            <>
              <button className="menu-btn" onClick={play}>
                ▶ New Awakening <span className="ml-1 text-xs normal-case tracking-normal text-violet-300">({meta.label})</span>
              </button>
              <button className="menu-btn" disabled={!s.hasSave} onClick={cont}>
                ⟳ Continue {s.hasSave && <span className="ml-1 text-xs normal-case tracking-normal text-zinc-400">Lv {s.player.level}</span>}
              </button>
              <div className="grid grid-cols-3 gap-1 pt-1">
                <button className="btn !py-1.5 !text-xs" onClick={() => open('character')}>Character</button>
                <button className="btn !py-1.5 !text-xs" onClick={() => open('inventory')}>Inventory</button>
                <button className="btn !py-1.5 !text-xs" onClick={() => open('skills')}>Skills</button>
                <button className="btn !py-1.5 !text-xs" onClick={() => open('quests')}>Quests</button>
                <button className="btn !py-1.5 !text-xs" onClick={() => open('map')}>World Map</button>
                <button className="btn !py-1.5 !text-xs" onClick={() => open('settings')}>Settings</button>
              </div>
            </>
          ) : (
            <div className="glass rounded-xl p-4">
              <div className="font-bold text-rose-300">Start a new game with {meta.label}?</div>
              <div className="text-sm text-zinc-300">Your existing save (Level {s.player.level}) will be overwritten.</div>
              <div className="mt-3 flex gap-2">
                <button className="btn btn-red" onClick={() => { s.newGame(starterWtype); setConfirm(false); game?.begin(true); }}>Overwrite & Play</button>
                <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
              </div>
            </div>
          )}
        </div>
        <div className="mt-5 max-w-md text-[11px] leading-relaxed text-zinc-400">
          <b className="text-violet-300">WASD</b> move · <b className="text-violet-300">Mouse</b> camera · <b className="text-violet-300">F / LMB</b> combo · <b className="text-violet-300">E / R / V</b> skills · <b className="text-violet-300">T</b> transform · <b className="text-violet-300">Esc</b> pause.
        </div>
      </div>

      {/* Right: Interactive 360° 3D Armory Showcase */}
      <div className="mt-6 w-full max-w-[380px] lg:mt-0">
        <div className="glass rounded-2xl p-4">
          <Preview3D previewWtype={starterWtype} height={330} />
          <div className="mt-3 flex items-center justify-between text-xs">
            <button
              type="button"
              className="btn !px-2.5 !py-1 !text-xs"
              onClick={() => s.setAppearance({ hair: (s.appearance.hair + 1) % 4 })}
            >
              ✂ Hair: {['Spiky', 'Flowing', 'Ponytail', 'Twin-Tails'][s.appearance.hair] || 'Spiky'}
            </button>
            <span className="font-bold text-violet-200">{WT_ICON[starterWtype]} {meta.label}</span>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 right-4 text-[11px] text-zinc-500">
        Save v2 · 7 Weapon Classes · 360° 3D Armory
      </div>
    </div>
  );
}

export function PauseMenu() {
  const s = useGame(); if (!s.paused || s.panel) return null;
  const resume = () => { s.setPaused(false); game?.requestLock(); };
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60">
      <div className="glass w-80 rounded-2xl p-6" style={{ animation: 'fadeUp .2s' }}>
        <div className="mb-4 text-center text-2xl font-black tracking-[.3em] text-violet-200">PAUSED</div>
        <div className="space-y-1">
          <button className="menu-btn" onClick={resume}>Resume</button>
          {([['inventory', 'Inventory'], ['character', 'Character'], ['skills', 'Skills'], ['quests', 'Quests'], ['map', 'World Map'], ['settings', 'Settings']] as const).map(([k, n]) => (<button key={k} className="menu-btn" onClick={() => s.openPanel(k)}>{n}</button>))}
          <button className="menu-btn" onClick={() => { game?.quitToMenu(); }}>Main Menu</button>
        </div>
        <div className="mt-4 text-center text-[11px] text-zinc-400">The mouse cursor is released. Click <b>Resume</b> (or press Esc) to recapture it.</div>
      </div>
    </div>
  );
}

function Cards({ cards, onDone, title }: { cards: string[]; onDone: () => void; title?: string }) {
  const [i, setI] = useState(0);
  const next = () => { if (i + 1 >= cards.length) onDone(); else setI(i + 1); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); next(); } if (e.code === 'Escape') onDone(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); });
  return (
    <div className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black" onClick={next}>
      <div key={i} className="max-w-3xl whitespace-pre-line px-8 text-center text-2xl font-semibold leading-relaxed text-zinc-100" style={{ animation: 'fadeUp 1s' }}>{title && i === 0 && <div className="mb-6 text-sm font-bold uppercase tracking-[.6em] text-violet-300">{title}</div>}{cards[i]}</div>
      <div className="absolute bottom-6 text-xs text-zinc-500">Click or press Enter to continue · Esc to skip</div>
      <button className="btn absolute right-6 top-6 !py-1 !text-xs" onClick={(e) => { e.stopPropagation(); onDone(); }}>Skip ›</button>
    </div>
  );
}
export function Intro() { const intro = useGame((s) => s.intro); if (!intro) return null; return <Cards cards={INTRO_CARDS} title="Chapter 1" onDone={() => { useGame.getState().setIntro(false); game?.requestLock(); }} />; }
export function Ending() { const e = useGame((s) => s.ending); if (!e) return null; return <Cards cards={ENDING_CARDS} title="Chapter 6 — Complete" onDone={() => { useGame.getState().setEnding(false); useGame.getState().save(); game?.requestLock(); }} />; }
