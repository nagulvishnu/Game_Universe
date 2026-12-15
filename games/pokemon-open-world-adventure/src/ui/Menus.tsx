import PartnerGallery from './PartnerGallery';
import { useEffect, useId, useRef, useState, Fragment, type ReactNode } from 'react';
import { useGame, KEY_LABELS, DEFAULT_KEYS } from '../game/store';
import { initAudio, sfx } from '../game/systems/audio';

export const Modal = ({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) => {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () => box.current ? Array.from(box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')) : [];
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const f = focusables(); if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); prev?.focus(); };
  }, [onClose]);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 backdrop-blur-md pointer-events-auto p-4" onMouseDown={(e) => e.stopPropagation()}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ animation: 'popin .18s ease-out both' }}
        className={`${wide ? 'w-[min(1120px,96vw)]' : 'w-[min(680px,94vw)]'} max-h-[92vh] flex flex-col rounded-[1.75rem] ui-panel text-white overflow-hidden`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-gradient-to-r from-white/10 via-white/5 to-transparent">
          <div id={titleId} className="text-xl sm:text-2xl font-black tracking-[0.18em] uppercase text-shadow-sm">{title}</div>
          <button onClick={onClose} aria-label={`Close ${title}`} className="w-10 h-10 rounded-full bg-white/10 hover:bg-red-500/80 border border-white/15 text-xl font-black transition active:scale-95">×</button>
        </div>
        <div className="p-5 sm:p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const Btn = ({ children, onClick, tone = 'slate', disabled, small }: { children: ReactNode; onClick?: () => void; tone?: string; disabled?: boolean; small?: boolean }) => {
  const tones: Record<string, string> = {
    slate: 'from-slate-600 to-slate-700 hover:from-slate-500 border-slate-400/20',
    amber: 'from-amber-500 to-orange-600 hover:from-amber-400 border-amber-200/30 text-slate-950',
    green: 'from-emerald-500 to-teal-600 hover:from-emerald-400 border-emerald-200/30',
    red: 'from-rose-600 to-red-700 hover:from-rose-500 border-rose-200/30',
    blue: 'from-sky-500 to-indigo-600 hover:from-sky-400 border-sky-200/30',
    purple: 'from-fuchsia-500 to-purple-700 hover:from-fuchsia-400 border-fuchsia-200/30',
  };
  return (
    <button
      disabled={disabled}
      onClick={() => { sfx('ui'); onClick?.(); }}
      className={`${small ? 'px-3.5 py-1.5 text-sm' : 'px-5 py-3 text-base'} rounded-xl font-bold bg-gradient-to-b ${tones[tone] ?? tones.slate} border shadow-lg shadow-black/25 hover:shadow-xl hover:brightness-105 active:scale-[0.97] transition disabled:opacity-40 disabled:pointer-events-none disabled:shadow-none`}
    >
      {children}
    </button>
  );
};

export function MainMenu() {
  const gs = useGame();
  const [sub, setSub] = useState<'' | 'settings' | 'controls' | 'confirm' | 'gallery'>('');
  useEffect(() => { gs.init(); }, []);
  const start = (fn: () => void) => { initAudio(); fn(); };
  const features = ['Six-member team', 'Secret underground caves', 'Z-Moves & Dynamax', 'A living, changing world'];
  return (
    <div className="absolute inset-0 overflow-hidden text-white" style={{ background: 'linear-gradient(180deg,#070b21 0%,#172050 32%,#4b3a7e 55%,#b4617f 74%,#f2a86a 90%,#ffe0a3 100%)' }}>
      <div className="menu-aurora" style={{ background: 'radial-gradient(ellipse at 22% 18%, rgba(120,150,255,0.38), transparent 55%)' }} />
      <div className="menu-aurora menu-aurora-b" style={{ background: 'radial-gradient(ellipse at 78% 26%, rgba(255,140,190,0.32), transparent 55%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 16%, rgba(255,255,255,0.10), transparent 46%)' }} />
      {Array.from({ length: 54 }).map((_, i) => (
        <div key={i} className="absolute rounded-full bg-white pointer-events-none" style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 53 + 7) % 54}%`, width: 1 + (i % 3), height: 1 + (i % 3), opacity: 0.3 + (i % 5) * 0.12, animation: 'twinkle ' + (2 + (i % 4)) + 's ease-in-out infinite ' + (i % 3) + 's' }} />
      ))}
      <div className="menu-sun" style={{ background: 'radial-gradient(circle at 36% 34%,#fffbe8,#ffd88a 48%,rgba(255,168,86,0) 72%)' }} />
      <svg className="absolute bottom-0 w-full h-[46%] pointer-events-none" viewBox="0 0 1200 400" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 214 Q160 118 330 198 T660 166 T980 196 T1200 144 V400 H0Z" fill="#3b2a6a" opacity="0.9" />
        <path d="M0 270 Q210 192 410 266 T820 246 T1200 254 V400 H0Z" fill="#254b5c" opacity="0.94" />
        <path d="M0 326 Q260 276 510 326 T1010 316 T1200 336 V400 H0Z" fill="#1c6a4a" />
        <path d="M0 370 Q300 338 600 370 T1200 362 V400 H0Z" fill="#0e3527" />
      </svg>
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-5 sm:px-9 py-4 text-[11px] font-bold tracking-[0.3em] text-amber-50/75 uppercase">
        <span>{'The Living Realms'}</span>
        <span className="hidden sm:inline">Open-world adventure</span>
      </div>

      <div className="absolute inset-0 overflow-y-auto">
        <div className="min-h-full flex items-center justify-center px-5 sm:px-8 py-16">
          <div className="w-full max-w-6xl grid lg:grid-cols-[1.15fr_0.85fr] gap-8 lg:gap-14 items-center">
            <div className="text-center lg:text-left" style={{ animation: 'slideup .55s ease-out both' }}>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-200/35 bg-black/20 backdrop-blur-sm text-[11px] font-black tracking-[0.34em] text-amber-100/90 uppercase">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
                {'The Living Realms'}
              </div>
              <h1 className="mt-5 text-[min(13vw,104px)] leading-[0.88] font-black tracking-[0.02em]" style={{ background: 'linear-gradient(180deg,#fffbe2 0%,#ffd166 44%,#ff9f43 70%,#ff6a2a 100%)', WebkitBackgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 7px 0 rgba(60,18,30,0.5)) drop-shadow(0 0 30px rgba(255,170,70,0.4))' }}>
                {'POK\u00c9MON'}<br />WORLD
              </h1>
              <p className="mt-5 text-base sm:text-lg leading-relaxed text-amber-50/95 max-w-xl mx-auto lg:mx-0 text-shadow-sm">
                {'You are not a trainer. You are a '}<b className="text-amber-200">{'Pok\u00e9mon'}</b>{' \u2014 free, curious, and the last hope of a world under net.'}
              </p>
              <div className="mt-6 flex flex-wrap justify-center lg:justify-start gap-2">
                {features.map((f) => (
                  <span key={f} className="px-3 py-1.5 rounded-xl text-xs font-bold border border-white/15 bg-white/8 backdrop-blur-sm text-white/85 hover:bg-white/15 transition">
                    {f}
                  </span>
                ))}
              </div>
            </div>

            <div className="ui-panel rounded-[1.8rem] p-5 sm:p-7 shadow-2xl" style={{ animation: 'slideup .6s .08s ease-out both' }}>
              <div className="mb-5">
                <div className="text-[11px] font-black tracking-[0.32em] text-amber-300/85 uppercase">{'Begin your journey'}</div>
                <div className="text-2xl font-black mt-1 text-shadow-sm">{'Welcome back'}</div>
                <div className="h-px mt-4 bg-gradient-to-r from-amber-300/50 to-transparent" />
              </div>
              <div className="flex flex-col gap-3">
                <Btn tone="amber" onClick={() => (gs.hasSave ? setSub('confirm') : start(() => gs.newGame()))}>
                  {'New Adventure'}
                </Btn>
                <Btn tone="green" disabled={!gs.hasSave} onClick={() => start(() => { gs.loadGame(); })}>
                  {'Continue'}
                  {gs.hasSave && gs.savedAt ? <span className="ml-2 text-xs opacity-80 font-semibold">{'(' + new Date(gs.savedAt).toLocaleString() + ')'}</span> : null}
                </Btn>
                <Btn tone="purple" onClick={() => setSub('gallery')}>Partner Gallery</Btn>
                <div className="grid grid-cols-2 gap-3">
                  <Btn tone="blue" onClick={() => setSub('settings')}>{'Settings'}</Btn>
                  <Btn onClick={() => setSub('controls')}>{'Controls'}</Btn>
                </div>
              </div>
              <div className="mt-5 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-[11px] leading-relaxed text-white/65">
                {'Progress saves locally and automatically. Your four original companions always remain at the heart of the team \u2014 two flexible slots are yours to fill.'}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-3 inset-x-0 text-center text-[11px] font-semibold text-white/60 tracking-wide px-4">
        {'Procedural 3D world | React Three Fiber | Local save with recovery'}
      </div>

      {sub === 'confirm' && (
        <Modal title="Start a new game?" onClose={() => setSub('')}>
          <p className="mb-5 text-white/85">A saved game exists. Starting a new adventure will overwrite it.</p>
          <div className="flex flex-wrap gap-3">
            <Btn tone="red" onClick={() => start(() => gs.newGame())}>Overwrite & Start</Btn>
            <Btn onClick={() => setSub('')}>Cancel</Btn>
          </div>
        </Modal>
      )}
      {sub === 'gallery' && <Modal title="Partner Gallery" onClose={() => setSub('')} wide><PartnerGallery /></Modal>}
      {sub === 'settings' && <SettingsPanel onClose={() => setSub('')} />}
      {sub === 'controls' && <Controls onClose={() => setSub('')} />}
    </div>
  );
}

export function PauseMenu() {
  const gs = useGame();
  return (
    <Modal title="Paused" onClose={() => gs.setPanel(null)}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Btn tone="amber" onClick={() => { gs.setPanel(null); if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => { document.querySelector('canvas')?.requestPointerLock?.()?.catch(() => {}); }, 50); }}>Resume</Btn>
        <Btn tone="green" onClick={() => gs.saveGame(true)}>Save Game</Btn>
        <Btn onClick={() => gs.setPanel('team')}>Team & Sanctuary <span className="opacity-70">(C)</span></Btn>
        <Btn onClick={() => gs.setPanel('inv')}>Inventory <span className="opacity-70">(I)</span></Btn>
        <Btn onClick={() => gs.setPanel('journal')}>Quest Journal <span className="opacity-70">(J)</span></Btn>
        <Btn onClick={() => gs.setPanel('map')}>World Map <span className="opacity-70">(M)</span></Btn>
        <Btn onClick={() => gs.setPanel('dex')}>Pokédex <span className="opacity-70">(P)</span></Btn>
        <Btn tone="purple" onClick={() => gs.setPanel('powers')}>Powers & Crystals <span className="opacity-70">(L)</span></Btn>
        <Btn tone="blue" onClick={() => gs.setPanel('settings')}>Settings & Keys</Btn>
        <Btn onClick={() => gs.setPanel('help')}>How to Play</Btn>
        <Btn tone="red" onClick={async () => { await gs.saveGame(); gs.toMenu(); }}>Save & Quit to Menu</Btn>
      </div>
      <div className="mt-5 rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white/75 flex flex-wrap gap-x-4 gap-y-1">
        <span>Playtime {Math.floor(gs.playTime / 3600)}h {Math.floor((gs.playTime % 3600) / 60)}m</span>
        <span>·</span><span>Kills {gs.stats.kills}</span>
        <span>·</span><span>Captures {gs.stats.captures}</span>
        <span>·</span><span>Friends {gs.stats.recruits}</span>
        <span>·</span><span className="text-amber-300 font-semibold">Coins {gs.coins}</span>
      </div>
    </Modal>
  );
}

const Slider = ({ label, v, min, max, step, onChange }: { label: string; v: number; min: number; max: number; step: number; onChange: (n: number) => void }) => (
  <label className="flex items-center gap-3 text-sm rounded-lg bg-white/5 border border-white/10 px-3 py-2">
    <span className="w-36 sm:w-40 text-white/85">{label}</span>
    <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-amber-400" />
    <span className="w-12 text-right font-semibold text-amber-200 tabular-nums">{v.toFixed(2).replace(/\.?0+$/, '')}</span>
  </label>
);

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const gs = useGame(); const s = gs.settings;
  const [rebind, setRebind] = useState('');
  useEffect(() => {
    if (!rebind) return;
    const h = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') gs.bindKey(rebind, e.code); setRebind(''); };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  }, [rebind]);
  return (
    <Modal title="Settings" onClose={onClose} wide>
      <div className="grid md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div className="font-black text-amber-300 tracking-[0.2em] text-xs">GRAPHICS</div>
          <div className="flex gap-2 flex-wrap">{(['low', 'med', 'high'] as const).map((q) => <Btn key={q} small tone={s.quality === q ? 'amber' : 'slate'} onClick={() => { gs.setSettings({ quality: q }); if (gs.screen === 'play') gs.notify('Graphics changes fully apply on next load (Save & re-enter).', 'info'); }}>{q === 'med' ? 'Medium' : q === 'low' ? 'Low' : 'High'}</Btn>)}</div>
          <div className="text-xs text-white/55 leading-relaxed">Low: short draw distance, no shadows. Medium: balanced. High: long view distance, shadows, dense vegetation.</div>
          <Slider label="Field of view" v={s.fov} min={50} max={95} step={1} onChange={(n) => gs.setSettings({ fov: n })} />
          <label className="flex gap-2.5 items-center text-sm rounded-lg bg-white/5 border border-white/10 px-3 py-2"><input type="checkbox" checked={s.shake} onChange={(e) => gs.setSettings({ shake: e.target.checked })} /> Camera shake</label>
          <div className="font-black text-amber-300 tracking-[0.2em] text-xs pt-2">CAMERA</div>
          <Slider label="Mouse sensitivity" v={s.sens} min={0.2} max={3} step={0.05} onChange={(n) => gs.setSettings({ sens: n })} />
          <label className="flex gap-2.5 items-center text-sm rounded-lg bg-white/5 border border-white/10 px-3 py-2"><input type="checkbox" checked={s.invertY} onChange={(e) => gs.setSettings({ invertY: e.target.checked })} /> Invert Y axis</label>
          <div className="font-black text-amber-300 tracking-[0.2em] text-xs pt-2">AUDIO</div>
          <Slider label="Master" v={s.master} min={0} max={1} step={0.05} onChange={(n) => gs.setSettings({ master: n })} />
          <Slider label="Music" v={s.music} min={0} max={1} step={0.05} onChange={(n) => gs.setSettings({ music: n })} />
          <Slider label="Effects" v={s.sfx} min={0} max={1} step={0.05} onChange={(n) => gs.setSettings({ sfx: n })} />
          <Slider label="Ambience" v={s.amb} min={0} max={1} step={0.05} onChange={(n) => gs.setSettings({ amb: n })} />
        </div>
        <div>
          <div className="flex items-center justify-between mb-2"><div className="font-black text-amber-300 tracking-[0.2em] text-xs">KEY BINDINGS</div><Btn small onClick={() => gs.resetKeys()}>Reset</Btn></div>
          <div className="space-y-1.5 max-h-[54vh] overflow-y-auto pr-1">
            {Object.keys(DEFAULT_KEYS).map((a) => (
              <div key={a} className="flex items-center justify-between gap-3 text-sm bg-white/5 border border-white/10 rounded-lg px-3 py-2">
                <span className="text-white/85">{KEY_LABELS[a]}</span>
                <button onClick={() => setRebind(a)} className={`min-w-[110px] px-3 py-1.5 rounded-md font-bold border transition ${rebind === a ? 'bg-amber-500 text-slate-950 border-amber-200 animate-pulse' : 'bg-slate-800 hover:bg-slate-700 border-white/10'}`}>{rebind === a ? 'Press a key…' : prettyKey(s.keys[a] ?? DEFAULT_KEYS[a])}</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

const prettyKey = (code: string) => (code ?? '')
  .replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ')
  .replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→')
  .replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift')
  .replace('ControlLeft', 'Ctrl').replace('ControlRight', 'R-Ctrl')
  .replace('Space', 'Space').replace('Escape', 'Esc');

export function Controls({ onClose }: { onClose: () => void }) {
  const keys = useGame((s) => s.settings.keys);
  const k = (a: string) => prettyKey(keys[a] ?? DEFAULT_KEYS[a]);
  const rows: [string, string][] = [
    [[k('forward'), k('left'), k('back'), k('right')].join(' '), 'Move'],
    ['Mouse', 'Camera'],
    [k('jump'), 'Jump (Charizard: double-tap to take off; hold to rise)'],
    [k('sprint'), 'Sprint · tap in combat to dodge · flight boost'],
    [k('descend'), 'Sneak · dive underwater · descend in flight'],
    [[k('move1'), k('move2'), k('move3'), k('move4')].join(' '), 'Moves 1–4 (last = Ultimate)'],
    [k('switch'), 'Next team member · hold for the wheel'],
    [k('interact'), 'Interact / talk / free captives / pet'],
    [`${k('ball')} / ${k('cycleBall')}`, 'Throw Poké Ball / cycle ball'],
    [k('feed'), 'Feed a berry to build friendship'],
    [k('target'), 'Switch target'],
    [`${k('mega')} / ${k('megaY')}`, 'Mega Evolve / Battle Bond'],
    [k('evolve'), 'Evolve when ready'],
    [k('max'), 'Dynamax / Gigantamax (30s real-time)'],
    [k('zmove'), 'Z-Move when Z-Energy is full'],
    [k('powers'), 'Powers & Crystals panel'],
    [[k('map'), k('journal'), k('inventory'), k('dex'), k('team')].join(' '), 'Map, Journal, Inventory, Pokédex, Team'],
    ['Esc', 'Pause'],
  ];
  return (
    <Modal title="Controls" onClose={onClose}>
      <div className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2 text-sm">
        {rows.map(([key, desc]) => (
          <Fragment key={key}>
            <div className="font-black text-amber-300 text-shadow-sm">{key}</div>
            <div className="text-white/85 leading-relaxed">{desc}</div>
          </Fragment>
        ))}
      </div>
      <div className="mt-5 rounded-xl bg-white/5 border border-white/10 p-4 text-xs text-white/70 space-y-2 leading-relaxed">
        <div><b className="text-amber-200">Charmander line:</b> fire-flinger; Charizard flies. <b className="text-amber-200">Blaziken:</b> fastest, double jump. <b className="text-amber-200">Sceptile:</b> climb trees (run into a trunk while jumping), wall-jump, scramble cliffs. <b className="text-amber-200">Greninja:</b> water-walking, fast swimming, stealth with Ctrl.</div>
        <div>Fire types struggle in deep water (limited air). Rain weakens fire and boosts water; storms boost electric.</div>
      </div>
    </Modal>
  );
}

export function Help({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to Play" onClose={onClose}>
      <div className="space-y-4 text-sm leading-relaxed text-white/85">
        <p><b className="text-amber-300">Goal.</b> You are Charmander. Free your three future friends, find the Sanctuary, grow stronger, and stop the Obsidian Order. Follow the Quest Journal (J) or wander freely.</p>
        <p><b className="text-amber-300">Combat.</b> Moves lock on automatically (T switches targets). Watch for the red <b className="text-red-300">!</b> and flashing telegraphs — then dodge (tap Shift) or jump. Super-effective moves deal double damage. Fill the Mega gauge by fighting.</p>
        <p><b className="text-amber-300">Collecting.</b> Weaken a wild Pokémon then throw a ball (B). Or feed berries (Z) until its trust hits 100% and it joins you voluntarily. Rescue injured Pokémon and free caged ones. All go to the Sanctuary.</p>
        <p><b className="text-amber-300">Evolution.</b> At the required level press Y. Mega Stones are earned from five guardians. Greninja’s Battle Bond is awakened by the Bond Pendant.</p>
        <p><b className="text-amber-300">Saving.</b> The game auto-saves every 45 seconds and at key events (IndexedDB + LocalStorage backup).</p>
      </div>
    </Modal>
  );
}
