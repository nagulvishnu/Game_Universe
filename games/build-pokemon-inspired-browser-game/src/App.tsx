import { useEffect, useRef, useState } from 'react';
import { ITEMS, REGIONS, SPECIES, TYPE_ICON, maxHp } from './game/data';
import { Game } from './game/engine';
import { BattlePanel } from './ui/battle';
import { HpBar } from './ui/common';
import { BagMenu, CenterMenu, MapMenu, ShopMenu, TeamMenu } from './ui/menus';
import { EvolutionOverlay, StarterScreen, TitleScreen, VictoryScreen } from './ui/screens';

export default function App() {

  const gRef = useRef<Game | null>(null);
  if (!gRef.current) gRef.current = new Game();
  const g = gRef.current;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = g.onChange(() => setTick((v) => v + 1));
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      g.update(dt);
      const cv = canvasRef.current;
      if (cv) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = cv.clientWidth || window.innerWidth;
        const h = cv.clientHeight || window.innerHeight;
        if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
          cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        }
        const ctx = cv.getContext('2d')!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.render(ctx, w, h);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const kd = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      g.keyDown(e.code);
    };
    const ku = (e: KeyboardEvent) => g.keyUp(e.code);
    const blur = () => g.keys.clear();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', blur);
    return () => {
      cancelAnimationFrame(raf); unsub();
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
    };
  }, [g]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      <canvas ref={canvasRef} className="block w-full h-full" />

      {g.screen === 'title' && <TitleScreen g={g} />}
      {g.screen === 'starter' && <StarterScreen g={g} />}
      {g.screen === 'world' && <WorldHud g={g} />}
      {g.screen === 'battle' && g.battle && <BattlePanel g={g} />}
      {g.screen === 'evolution' && <EvolutionOverlay g={g} />}
      {g.screen === 'victory' && <VictoryScreen g={g} />}

      {g.modal === 'team' && <TeamMenu g={g} onClose={() => { g.modal = null; g.emit(); }} />}
      {g.modal === 'bag' && <BagMenu g={g} onClose={() => { g.modal = null; g.emit(); }} />}
      {g.modal === 'shop' && <ShopMenu g={g} onClose={() => { g.modal = null; g.emit(); }} />}
      {g.modal === 'center' && <CenterMenu g={g} onClose={() => { g.modal = null; g.emit(); }} />}
      {g.modal === 'map' && <MapMenu g={g} onClose={() => { g.modal = null; g.emit(); }} />}

      {g.toast && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4">
          <div className="card-ui rounded-full px-4 py-1.5 text-xs sm:text-sm font-extrabold text-amber-200 shadow-lg whitespace-nowrap">
            {g.toast.text}
          </div>
        </div>
      )}
    </div>
  );
}

function WorldHud({ g }: { g: Game }) {
  const R = REGIONS[g.p.region];
  const badgeCount = g.p.badges.filter(Boolean).length;
  const lead = g.p.team[0];
  const nearNpc = g.nearbyNpc();
  const dpadBtn = (dir: number, label: string, cls: string) => (
    <button
      onPointerDown={(e) => { e.preventDefault(); g.dpad = dir; }}
      onPointerUp={() => { if (g.dpad === dir) g.dpad = null; }}
      onPointerLeave={() => { if (g.dpad === dir) g.dpad = null; }}
      onPointerCancel={() => { if (g.dpad === dir) g.dpad = null; }}
      className={`btn-game w-12 h-12 rounded-xl bg-slate-800/90 text-white font-black text-lg flex items-center justify-center ${cls}`}
    >{label}</button>
  );

  const questDone = g.p.region < 8 ? g.p.badges[g.p.region] : g.p.champion;
  const questGoal = g.p.region === 8
    ? (g.p.champion ? '★ Star Crown Restored — Catch all 44 Monsters!' : 'Challenge Champion Aurora in Champion Arena!')
    : questDone
      ? `✓ ${R.badge} earned! Head East through the Gate →`
      : `Beat ${R.title} ${R.leader} (${R.gymType.toUpperCase()}) at the Gym`;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2.5 sm:p-3.5">
      {/* Top bar */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto card-ui rounded-2xl px-3.5 py-2 flex flex-col gap-1 max-w-md">
          <div className="flex items-center gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">{R.chapter}</div>
              <div className="font-extrabold text-sm sm:text-base leading-tight flex items-center gap-1.5">
                <span>{TYPE_ICON[R.gymType]}</span>{R.name} <span className="text-xs text-white/60 font-semibold">• {R.town}</span>
              </div>
            </div>
            <div className="h-7 w-px bg-white/15 ml-auto" />
            <div className="text-xs font-extrabold text-emerald-300 shrink-0">${g.p.money}</div>
            <div className="text-xs font-extrabold text-amber-300 shrink-0">★ {badgeCount}/8</div>
          </div>
          <div className="text-[11px] text-sky-200/90 font-semibold border-t border-white/10 pt-1">
            🎯 {questGoal}
          </div>
        </div>

        {/* Menu buttons */}
        <div className="pointer-events-auto flex flex-wrap gap-1.5">
          {nearNpc && !g.dialogue && (
            <button onClick={() => g.talkToNpc(nearNpc)} className="btn-game px-3 py-1.5 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm animate-bounce">
              💬 Talk: {nearNpc.name} [E]
            </button>
          )}
          <button onClick={() => { g.sfx.click(); g.modal = 'team'; g.emit(); }} className="btn-game px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm">🐾 Team &amp; Dex</button>
          <button onClick={() => { g.sfx.click(); g.modal = 'bag'; g.emit(); }} className="btn-game px-3 py-1.5 rounded-xl bg-sky-400 text-slate-950 font-extrabold text-xs sm:text-sm">🎒 Bag</button>
          <button onClick={() => { g.sfx.click(); g.modal = 'map'; g.emit(); }} className="btn-game px-3 py-1.5 rounded-xl bg-violet-400 text-slate-950 font-extrabold text-xs sm:text-sm">🗺️ Map</button>
          <button
            onClick={() => { g.sfx.muted = !g.sfx.muted; g.emit(); }}
            className="btn-game px-2.5 py-1.5 rounded-xl bg-slate-800 text-white font-bold text-xs sm:text-sm"
            title="Toggle sound"
          >{g.sfx.muted ? '🔇' : '🔊'}</button>
        </div>
      </div>

      {/* NPC Story Dialogue Box */}
      {g.dialogue && (
        <div className="pointer-events-auto card-ui rounded-2xl p-4 max-w-xl w-full mx-auto my-auto border-2 border-amber-300/70 shadow-2xl">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div>
              <span className="font-extrabold text-amber-300 text-base">{g.dialogue.name}</span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/80 font-semibold">{g.dialogue.title}</span>
            </div>
            <button onClick={() => g.closeDialogue()} className="btn-game px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs">
              Continue [Space]
            </button>
          </div>
          <p className="text-sm text-white/95 leading-relaxed mt-1">&ldquo;{g.dialogue.line}&rdquo;</p>
          {g.dialogue.giftText && (
            <div className="mt-2.5 px-3 py-1.5 rounded-xl bg-emerald-500/25 border border-emerald-300/50 text-xs font-extrabold text-emerald-200">
              🎁 {g.dialogue.giftText}
            </div>
          )}
        </div>
      )}

      {/* Bottom row: party mini-strip + mobile D-pad */}
      <div className="flex items-end justify-between gap-2">
        {lead && (
          <button
            onClick={() => { g.sfx.click(); g.modal = 'team'; g.emit(); }}
            className="pointer-events-auto card-ui rounded-2xl px-3 py-2 flex items-center gap-2.5 text-left max-w-xs"
          >
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate flex items-center gap-1">
                <span>{SPECIES[lead.sp].name}</span>
                {lead.item && <span>{ITEMS[lead.item]?.icon}</span>}
                <span className="text-amber-300">Lv.{lead.level}</span>
              </div>
              <div className="w-32 my-0.5"><HpBar hp={lead.hp} max={maxHp(lead)} /></div>
              <div className="flex gap-1 mt-1">
                {g.p.team.map((m) => (
                  <span key={m.uid} className={`w-2 h-2 rounded-full ${m.hp > 0 ? 'bg-emerald-400' : 'bg-rose-500'}`} />
                ))}
              </div>
            </div>
          </button>
        )}

        {/* Touch / mouse D-pad */}
        <div className="pointer-events-auto grid grid-cols-3 gap-1 sm:opacity-75 hover:opacity-100">
          <div />
          {dpadBtn(3, '▲', '')}
          <div />
          {dpadBtn(1, '◀', '')}
          {nearNpc ? (
            <button
              onClick={() => g.talkToNpc(nearNpc)}
              className="btn-game w-12 h-12 rounded-xl bg-amber-400 text-slate-950 font-black text-base flex items-center justify-center"
              title="Talk"
            >💬</button>
          ) : <div className="w-12 h-12" />}
          {dpadBtn(2, '▶', '')}
          <div />
          {dpadBtn(0, '▼', '')}
          <div />
        </div>
      </div>
    </div>
  );
}
