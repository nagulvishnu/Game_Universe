import { useState } from 'react';
import { useGame, useUI } from '../game/store';
import { HEROES, HERO_IDS } from '../game/heroData';
import { ACTION_LABELS, keyLabel, type Action } from '../game/config';
import { newestSlot, readSlotAsync } from '../game/save';
import { getEngine } from './portraits';
import { back, resume } from './nav';
import { AbilityIcon } from './icons';

export function ScreenFrame({ title, sub, children, right, wide = false }: { title: string; sub?: string; children: React.ReactNode; right?: React.ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center anim-fade" style={{ background: 'radial-gradient(ellipse at center, rgba(6,10,22,.8), rgba(2,4,10,.96))', backdropFilter: 'blur(8px)' }}>
      <div className="absolute inset-0 halftone opacity-50 pointer-events-none" />
      <div className={`relative ${wide ? 'w-[min(1280px,96vw)]' : 'w-[min(980px,94vw)]'} max-h-[92vh] flex flex-col anim-rise`}>
        <div className="flex items-end justify-between gap-6 mb-3 px-2">
          <div>
            <div className="title-font text-6xl leading-none text-white" style={{ transform: 'skewX(-6deg)', textShadow: '0 6px 0 rgba(239,45,58,.85), 0 0 26px rgba(239,45,58,.4)' }}>{title}</div>
            {sub && <div className="text-sky-300 font-semibold tracking-[0.3em] uppercase text-sm mt-1.5">{sub}</div>}
          </div>
          <div className="flex items-center gap-3">{right}<button className="btn red anim-pulse" onClick={back}>✕ BACK</button></div>
        </div>
        <div className="panel cut p-6 overflow-auto min-h-0">{children}</div>
      </div>
    </div>
  );
}

export function MainMenu() {
  const go = useUI((s) => s.go); const portraits = useUI((s) => s.portraits); const heroes = useGame((s) => s.heroes); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const hasSave = newestSlot() !== null; const e = getEngine();
  const begin = (kind: 'new' | 'continue', data?: any) => { e?.startGame(kind, data); go('playing'); e?.input.requestLock(); };
  const cont = async () => { setBusy(true); const s = newestSlot(); const d = s !== null ? await readSlotAsync(s) : null; setBusy(false); if (d) begin('continue', d); };
  return (
    <div className="absolute inset-0 z-20 overflow-hidden">
      <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(3,6,16,.92) 0%, rgba(3,6,16,.55) 42%, rgba(3,6,16,.1) 70%), linear-gradient(0deg, rgba(3,6,16,.85), transparent 35%)' }} />
      <div className="absolute inset-0 halftone opacity-50" />
      <div className="absolute left-[6vw] top-[7vh] anim-left">
        <div className="text-sky-300 font-bold tracking-[0.5em] text-sm">OPEN WORLD SUPERHERO SIMULATOR</div>
        <div className="title-font leading-[0.85] text-[min(11vw,118px)] text-white" style={{ transform: 'skewX(-7deg)', textShadow: '6px 6px 0 #ef2d3a, 12px 12px 0 #0b1b4a' }}>MARVEL<br /><span style={{ color: '#facc15' }}>HEROES</span></div>
      </div>
      <div className="absolute right-[4vw] top-[4vh] z-10 text-right">
          <div className="title-font text-2xl tracking-[0.3em] text-sky-300">THE ROSTER</div>
          <div className="text-[11px] tracking-[0.25em] text-slate-400 uppercase">Click a hero to view details</div>
        </div>
        <div className="absolute right-[4vw] top-[10vh] grid grid-cols-2 gap-2.5 z-10">
          {HERO_IDS.map((id, i) => {
            const h = HEROES[id];
            return (
              <button key={id} onClick={() => go('heroes')} className="card anim-pop text-left flex items-center gap-2.5 px-2.5 py-2 hover:scale-[1.03] hover:border-white/30" style={{ animationDelay: `${0.12 + i * 0.07}s`, border: `1px solid ${h.color}66`, boxShadow: `0 6px 22px rgba(0,0,0,.45), 0 0 12px ${h.color}22`, width: 236 }}>
                <img src={portraits[id]} className="w-11 h-14 object-cover rounded-sm shadow shrink-0" style={{ filter: `drop-shadow(0 0 6px ${h.color}88)` }} />
                <div className="flex flex-col leading-tight min-w-0">
                  <div className="title-font text-xl leading-none truncate" style={{ color: h.color }}>{h.name}</div>
                  <div className="text-[10px] tracking-wider uppercase mt-1 text-slate-400 truncate">{h.alias}</div>
                  <div className="text-[10px] text-slate-300 truncate">{h.role}</div>
                  <div className="title-font text-sm tracking-wider mt-1" style={{ color: h.accent }}>LV {heroes[id].level}</div>
                </div>
              </button>);
          })}
        </div>
        <div className="absolute left-[6vw] bottom-[5vh] flex flex-col gap-1.5 w-[340px] z-10">
          {confirm ? (
            <div className="panel cut p-4 anim-rise"><div className="title-font text-2xl text-amber-300">Start a new game?</div><div className="text-sm text-slate-300 my-2">Your current progress in this session will be reset. Saved slots are kept until you overwrite them.</div><div className="flex gap-2"><button className="btn gold" onClick={() => begin('new')}>START NEW</button><button className="btn ghost" onClick={() => setConfirm(false)}>CANCEL</button></div></div>
          ) : (
            <>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#ef2d3a', animationDelay: '.02s' }} onClick={() => (hasSave ? setConfirm(true) : begin('new'))}>PLAY</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#facc15', animationDelay: '.07s' }} disabled={!hasSave || busy} onClick={cont}>CONTINUE</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#38bdf8', animationDelay: '.12s' }} onClick={() => go('heroes')}>HEROES</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#a78bfa', animationDelay: '.17s' }} onClick={() => go('saves')}>SAVE / LOAD</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#4ade80', animationDelay: '.22s' }} onClick={() => go('settings')}>SETTINGS</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#fb923c', animationDelay: '.27s' }} onClick={() => go('controls')}>CONTROLS</button>
              <button className="btn-hero anim-left" style={{ ['--c' as any]: '#94a3b8', animationDelay: '.32s' }} onClick={() => go('credits')}>CREDITS</button>
            </>
          )}
        </div>
      <div className="absolute right-[1vw] bottom-0 flex items-end -space-x-8 pointer-events-none opacity-70">
        {HERO_IDS.map((id, i) => <div key={id} className="relative anim-rise" style={{ animationDelay: `${0.2 + i * 0.1}s`, marginBottom: (i % 2) * 14, filter: `drop-shadow(0 0 14px ${HEROES[id].color}66)` }}>{portraits[id + '_full'] ? <img src={portraits[id + '_full']} className="h-[min(32vh,300px)] w-auto" style={{ animation: `floaty ${3 + i * 0.4}s ease-in-out infinite` }} /> : <div className="h-32 w-16" />}</div>)}
      </div>
    </div>
  );
}

export function Controls() {
  const keys = useGame((s) => s.settings.keys); const sel = useGame((s) => s.selected); const [h, setH] = useState(sel);
  const K = (a: Action) => <span className="kbd">{keyLabel(keys[a])}</span>;
  const hero = HEROES[h];
  return (
    <ScreenFrame title="CONTROLS" sub="Keyboard & mouse — rebind keys in Settings" wide>
      <div className="grid md:grid-cols-2 gap-6">
        <div>
          <div className="title-font text-2xl text-amber-300 mb-2">COMMON</div>
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 items-center text-[15px]">
            <span><span className="kbd">W</span><span className="kbd">A</span><span className="kbd">S</span><span className="kbd">D</span></span><span>Move (camera-relative)</span>
            <span className="kbd">Mouse</span><span>Look / camera (click to capture the mouse; arrow keys also rotate)</span>
            <span className="kbd">LMB</span><span>Primary attack</span><span className="kbd">RMB</span><span>Aim / secondary attack</span>
            {(['jump', 'sprint', 'crouch', 'dodge', 'e', 'q', 'r', 'interact', 'ult', 'lock', 'heroMenu', 'map', 'skills', 'missions', 'pause'] as Action[]).map((a) => <><span key={a + 'k'}>{K(a)}</span><span key={a}>{ACTION_LABELS[a]}</span></>)}
            <span><span className="kbd">1</span>–<span className="kbd">6</span></span><span>Switch hero directly</span>
          </div>
        </div>
        <div>
          <div className="tabs mb-3">{HERO_IDS.map((id) => <button key={id} className="tab" aria-pressed={h === id} style={{ color: h === id ? '#fff' : '#94a3b8' }} onClick={() => setH(id)}><span className="chip" style={{ padding: 0, background: h === id ? 'var(--card)' : 'rgba(255,255,255,.1)', border: h === id ? `1px solid ${HEROES[id].color}` : undefined }}><span className="w-2.5 h-2.5 rounded-full" style={{ background: h === id ? HEROES[id].color : 'transparent' }} />{HEROES[id].name}</span></button>)}</div>
          <div className="title-font text-2xl mb-2" style={{ color: hero.color }}>{hero.name.toUpperCase()}</div>
          <div className="space-y-2">{hero.abilities.map((a) => <div key={a.slot} className="card flex gap-3 items-start px-3 py-2.5"><div className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg bg-white/10 border border-white/10"><AbilityIcon name={a.icon} size={18} /></div><div><div className="font-bold text-[15px] flex items-center gap-2"><span className="kbd">{a.slot === 'LMB' || a.slot === 'RMB' ? a.slot : a.slot === 'G' ? keyLabel(keys.ult) : keyLabel(keys[a.slot.toLowerCase() as Action])}</span>{a.name}</div><div className="text-[13px] text-slate-300 leading-snug">{a.desc}</div></div></div>)}</div>
          <div className="mt-3 text-[13px] text-sky-200 space-y-0.5">{hero.controls.map((c) => <div key={c}>▸ {c}</div>)}</div>
        </div>
      </div>
    </ScreenFrame>
  );
}

export function Credits() {
  return (
    <ScreenFrame title="CREDITS" sub="Built with love for superhero fans">
      <div className="text-[16px] leading-relaxed space-y-3 text-slate-200">
        <p><b className="text-amber-300">MARVEL HEROES — Open World Superhero Simulator</b> is a fan-made, non-commercial tribute project. Hero names and likenesses are referenced for homage only; all characters here are original procedural stylizations.</p>
        <div className="grid md:grid-cols-2 gap-3 text-[15px]">
          <div className="card px-4 py-3"><div className="title-font text-lg text-sky-300 mb-1">TECHNOLOGY</div><div className="space-y-0.5 text-sm text-slate-300"><div>React 19 + TypeScript · Three.js (WebGL) · Zustand</div><div>Vite 7 · Tailwind CSS v4 · Lucide icons · Web Audio API</div></div></div>
          <div className="card px-4 py-3"><div className="title-font text-lg text-sky-300 mb-1">ASSETS</div><div className="space-y-0.5 text-sm text-slate-300"><div>Every 3D model, animation, texture, particle, sound and music cue is generated procedurally at runtime.</div><div className="text-xs text-slate-400">No ripped or unlicensed movie assets.</div></div></div>
          <div className="card px-4 py-3"><div className="title-font text-lg text-sky-300 mb-1">SYSTEMS</div><div className="space-y-0.5 text-sm text-slate-300"><div>Modular city streaming &amp; instancing</div><div>Kinematic physics &amp; collision grid</div><div>Destruction (sections, debris, vehicles)</div><div>Enemy AI with detection &amp; cover</div><div>Missions, bosses, per-hero progression</div><div>Versioned IndexedDB/localStorage saves</div></div></div>
        </div>
        <div className="card px-4 py-3 mt-2"><div className="title-font text-lg text-sky-300 mb-1">THIS PROJECT</div><div className="text-sm text-slate-300">A fan-made, non-commercial superhero open-world simulator. Hero names and likenesses are referenced for homage only; all 3D models and visuals are original procedural stylizations. No ripped or unlicensed movie assets are used.</div></div>
      </div>
    </ScreenFrame>
  );
}
void resume;
