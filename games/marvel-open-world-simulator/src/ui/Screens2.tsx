import { useEffect, useRef, useState } from 'react';
import { useGame, useUI } from '../game/store';
import { ACTION_LABELS, DISTRICTS, HALF, PRESETS, keyLabel, type Action, type DistrictId } from '../game/config';
import { HEROES, HERO_IDS } from '../game/heroData';
import { deleteSlot, readSlot, readSlotAsync, type SaveData } from '../game/save';
import { ScreenFrame } from './Menu';
import { drawMap } from './Hud';
import { getEngine } from './portraits';
import { back, resume, inGame } from './nav';
import { snapRoad } from './Screens';

// ------------------------------------------------------------------ World map
export function WorldMap() {
  const ref = useRef<HTMLCanvasElement>(null); const discovered = useGame((s) => s.discovered); const completed = useGame((s) => s.completed); const e = getEngine();
  const [selId, setSel] = useState<string | null>(null);
  const W = 880, H = 760; const scale = 0.52; const cx = 0, cz = -20;
  const sx = (x: number) => W / 2 + (x - cx) * scale, sy = (z: number) => H / 2 + (z - cz) * scale;
  const icons = () => {
    const out: { id: string; kind: 'mission' | 'land'; name: string; x: number; z: number; color: string; sub: string }[] = [];
    if (!e) return out;
    for (const d of e.missions.defs) { const st = e.missions.status(d); out.push({ id: d.id, kind: 'mission', name: d.name, x: d.pos.x, z: d.pos.z, color: st === 'completed' ? '#4ade80' : st === 'locked' ? '#94a3b8' : d.type.includes('Boss') ? '#ff4a4a' : '#facc15', sub: d.type }); }
    for (const l of e.city.landmarks) if (discovered.includes(l.id)) out.push({ id: l.id, kind: 'land', name: l.name, x: l.x, z: l.z, color: '#7ac8ff', sub: DISTRICTS[l.district].name });
    return out;
  };
  useEffect(() => {
    let raf = 0; const cv = ref.current!; const ctx = cv.getContext('2d')!;
    const loop = () => {
      raf = requestAnimationFrame(loop); if (!e) return; const st = e.mapState();
      drawMap(ctx, W, H, scale, cx, cz, 0, true);
      ctx.font = 'bold 15px Rajdhani'; ctx.textAlign = 'center';
      (Object.keys(DISTRICTS) as DistrictId[]).filter((d) => d !== 'underground').forEach((d) => {
        const p: Record<string, [number, number]> = { downtown: [-20, -230], financial: [440, -120], residential: [-480, -170], industrial: [-380, 270], military: [380, 270], waterfront: [0, 468] };
        ctx.fillStyle = DISTRICTS[d].color; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(DISTRICTS[d].name.toUpperCase(), sx(p[d][0]), sy(p[d][1])); ctx.fillText(DISTRICTS[d].name.toUpperCase(), sx(p[d][0]), sy(p[d][1]));
      });
      for (const it of icons()) {
        const x = sx(it.x), y = sy(it.z); ctx.beginPath(); if (it.kind === 'mission') { ctx.moveTo(x, y - 9); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 8, y); ctx.closePath(); } else ctx.arc(x, y, 5.5, 0, 7);
        ctx.fillStyle = it.color; ctx.fill(); ctx.strokeStyle = it.id === selId ? '#fff' : '#000'; ctx.lineWidth = it.id === selId ? 3 : 1.5; ctx.stroke();
        if (it.kind === 'land') { ctx.font = '600 12px Rajdhani'; ctx.fillStyle = '#cfe8ff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(it.name, x, y + 18); ctx.fillText(it.name, x, y + 18); }
      }
      for (const h of e.city.hatches) if (h.id !== 'h-exit' && discovered.includes('subway')) { ctx.fillStyle = '#c084fc'; ctx.fillRect(sx(h.pos.x) - 4, sy(h.pos.z) - 4, 8, 8); }
      if (!st.ug) { ctx.save(); ctx.translate(sx(st.px), sy(st.pz)); ctx.rotate(-st.yaw + Math.PI); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore(); }
      else { ctx.fillStyle = '#c084fc'; ctx.font = 'bold 18px Rajdhani'; ctx.fillText('YOU ARE UNDERGROUND (Black Site Omega)', W / 2, 30); }
      ctx.textAlign = 'left'; ctx.font = '600 13px Rajdhani'; ctx.fillStyle = '#fff'; ctx.fillText(`Discovered: ${discovered.filter((d) => !d.startsWith('d:')).length}/${e.city.landmarks.length} locations`, 12, H - 12);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [selId, discovered.length, completed.length]);
  const click = (ev: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect(); const mx = (ev.clientX - r.left) * (W / r.width), my = (ev.clientY - r.top) * (H / r.height);
    let best: string | null = null, bd = 18; for (const it of icons()) { const d = Math.hypot(sx(it.x) - mx, sy(it.z) - my); if (d < bd) { bd = d; best = it.id; } }
    setSel(best);
  };
  const sel = icons().find((i) => i.id === selId); const def = e?.missions.defs.find((d) => d.id === selId);
  const travel = () => { if (!sel || !e) return; const [x, z] = snapRoad(sel.x, sel.z); e.fastTravel(x + 6, z); resume(); };
  return (
    <ScreenFrame title="WORLD MAP" sub="Click a diamond (mission) or dot (discovered location)" wide>
      <div className="grid grid-cols-[minmax(0,880px)_minmax(220px,1fr)] gap-5">
        <canvas ref={ref} width={W} height={H} onClick={click} className="card w-full cursor-crosshair overflow-hidden" style={{ height: 'auto', aspectRatio: `${W}/${H}`, border: '1px solid rgba(120,170,255,.3)' }} />
        <div className="flex flex-col gap-3 min-w-[240px]">
          <div className="card p-3 text-sm space-y-1.5">
            <div className="title-font text-xl text-sky-300 mb-0.5">LEGEND</div>
            <div className="flex items-center gap-2"><span className="text-white" style={{ fontSize: 20 }}>▲</span><span className="font-bold text-white">You</span></div>
            <div className="flex items-center gap-2"><span className="text-amber-300" style={{ fontSize: 20 }}>◆</span><span className="font-bold">Missions</span></div>
            <div className="flex items-center gap-2"><span className="text-red-400" style={{ fontSize: 20 }}>◆</span><span className="font-bold text-red-400">Bosses</span></div>
            <div className="flex items-center gap-2"><span className="text-emerald-400" style={{ fontSize: 20 }}>◆</span><span className="font-bold text-emerald-400">Completed</span></div>
            <div className="flex items-center gap-2"><span className="text-sky-300" style={{ fontSize: 20 }}>●</span><span className="font-bold text-slate-300">Discovered locations</span></div>
            <div className="flex items-center gap-2"><span className="text-red-400" style={{ fontSize: 20 }}>●</span><span className="font-bold text-red-400">Hostiles</span></div>
            <div className="flex items-center gap-2"><span className="text-purple-300" style={{ fontSize: 20 }}>■</span><span className="font-bold text-purple-300">Underground hatch</span></div>
            <div className="text-xs text-slate-400 mt-1">Underground facility (Black Site Omega) lies beneath the city — find the Subway Terminal hatch in the west.</div>
          </div>
          {sel ? <div className="card p-3 anim-pop">
            <div className="title-font text-3xl" style={{ color: sel.color, textShadow: `0 0 14px ${sel.color}` }}>{sel.name}</div>
            <div className="flex items-center gap-2 mt-1"><span className="chip" style={{ background: sel.color + '33', color: sel.color }}>{sel.sub}</span></div>
            {def && <div className="text-[13px] text-slate-300 mt-2">{def.desc}</div>}
            <div className="flex gap-2 mt-3">{def && e!.missions.status(def) !== 'locked' && <button className="btn gold !text-base anim-pop" style={{ animationDelay: '0.05s' }} onClick={() => { if (e!.missions.start(def.id)) resume(); }}>START</button>}<button className="btn !text-base" onClick={travel}>FAST TRAVEL</button></div>
          </div> : <div className="card p-3 text-slate-400 text-sm">Select a marker to see details or fast travel.</div>}
          <div className="card p-3">
            <div className="title-font text-xl text-amber-300 mb-2 flex items-center gap-3">DISTRICTS</div>
            <div className="space-y-1.5">{(Object.keys(DISTRICTS) as DistrictId[]).map((d) => <div key={d} className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full" style={{ background: DISTRICTS[d].color }} />
              <span className="text-slate-300 flex-1">{DISTRICTS[d].name}</span>
              {discovered.includes('d:' + d) ? <span className="text-emerald-400 font-bold">✔ discovered</span> : null}
            </div>)}</div>
          </div>
        </div>
      </div>
    </ScreenFrame>
  );
}
void HALF;

// ------------------------------------------------------------------ Pause
export function Pause() {
  const go = useUI((s) => s.go); const e = getEngine();
  const selected = useGame((s) => s.selected); const hud = useUI((s) => s.hud); const timeOfDay = useGame((s) => s.timeOfDay);
  const hero = HEROES[selected];
  const quit = () => { e?.saveGame(0); e?.returnToMenu(); go('menu'); };
  const items: [string, string, () => void][] = [['RESUME', '#4ade80', resume], ['HEROES', '#38bdf8', () => go('heroes')], ['MISSIONS', '#facc15', () => go('missions')], ['WORLD MAP', '#7ac8ff', () => go('map')], ['SKILL TREES', '#c084fc', () => go('skills')], ['UPGRADE SHOP', '#fb923c', () => go('shop')], ['SAVE / LOAD', '#a78bfa', () => go('saves')], ['SETTINGS', '#4ade80', () => go('settings')], ['CONTROLS', '#fb923c', () => go('controls')], ['QUIT TO MENU', '#ef2d3a', quit]];
  const hour = Math.floor(timeOfDay); const minute = Math.round((timeOfDay - hour) * 60); const label = ['AM', 'PM'][hour >= 12 ? 1 : 0];
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center anim-fade" style={{ background: 'rgba(3,6,16,.72)', backdropFilter: 'blur(5px)' }}>
      <div className="halftone absolute inset-0 opacity-50" />
      <div className="relative flex flex-col gap-1.5 w-[min(660px,94vw)] max-h-[94vh] overflow-y-auto px-2" style={{ animation: 'slide-in-bottom .5s cubic-bezier(.2,.8,.2,1) both' }}>
        <div className="title-font text-6xl text-white" style={{ transform: 'skewX(-7deg)', textShadow: '4px 4px 0 #ef2d3a, 0 0 24px rgba(239,45,58,.5)' }}>PAUSED</div>
        <div className="title-font text-lg tracking-[0.3em] text-amber-300 -mt-1" style={{ color: timeOfDay >= 19 || timeOfDay < 6 ? '#9db4ff' : '#facc15', fontFamily: 'Rajdhani' }}>{String(hour % 12 || 12).padStart(2, '0')}:{String(minute).padStart(2, '0')} {label}</div>
        <div className="flex items-center gap-2 mt-1">
          <div className="stat-card !flex-row !items-center !justify-start !gap-3 !p-2.5 !w-auto flex-1">
            <div className="w-9 h-9 shrink-0 rounded-full overflow-hidden" style={{ background: hero.color + '33', border: `1px solid ${hero.color}88` }}><img src={useUI((s) => s.portraits)[selected]} className="w-9 h-9 object-cover" /></div>
            <div className="text-left"><div className="stat-label !m-0">Selected Hero</div><div className="title-font text-xl leading-none" style={{ color: hero.color }}>{hero.name}</div></div>
          </div>
          <div className="stat-card !p-2.5 min-w-[80px]"><div className="stat-label !text-[10px]">Level</div><div className="stat-value text-xl !mt-0">{hud.level}</div></div>
        </div>
        <div className="flex gap-2 -mt-1">
          {(['hp', 'en'] as const).map((k) => { const max = k === 'hp' ? hud.hpMax : hud.enMax; return <div key={k} className="stat-card !flex-row !gap-2 !items-center !p-2.5 flex-1"><div className="stat-label !m-0 !text-[10px]">{k === 'hp' ? 'Health' : 'Energy'}</div><div className="h-3 bg-black/60 rounded-full overflow-hidden flex-1"><div className="h-full rounded-full transition-all" style={{ width: `${(hud[k] / max) * 100}%`, background: k === 'hp' ? '#4ade80' : '#38bdf8', boxShadow: k === 'hp' ? '0 0 12px rgba(74,222,128,.6)' : '0 0 10px rgba(56,189,248,.5)' }} /></div><span className="stat-label !m-0 !text-sm !font-bold text-white !w-auto">{Math.ceil(hud[k])}/{Math.ceil(max)}</span></div>; })}
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 mt-2">
          {items.map(([t, c, f], i) => <button key={t} className="btn-hero anim-left !text-xl !py-1.5 !pr-4" style={{ ['--c' as any]: c, animationDelay: `${i * 0.03}s`, boxShadow: '0 6px 24px rgba(0,0,0,.5)' }} onClick={f}>{t}</button>)}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Settings
function KeyRow({ a }: { a: Action }) {
  const keys = useGame((s) => s.settings.keys); const setKey = useGame((s) => s.setKey); const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return; const h = (ev: KeyboardEvent) => { ev.preventDefault(); ev.stopPropagation(); if (ev.code !== 'Escape') setKey(a, ev.code); setOn(false); };
    window.addEventListener('keydown', h, true); return () => window.removeEventListener('keydown', h, true);
  }, [on]);
  return <div className="flex items-center justify-between py-1.5 border-b border-white/5 last:border-b-0">
    <span className="text-[15px] text-slate-200">{ACTION_LABELS[a]}</span>
    <button className="kbd-edit !kbd !border" style={{ borderColor: on ? '#facc15' : undefined }} onClick={() => setOn(true)}>{on ? 'press a key…' : keyLabel(keys[a])}</button>
  </div>;
}
export function Settings() {
  const s = useGame((st) => st.settings); const set = useGame((st) => st.setSetting); const reset = useGame((st) => st.resetKeys); const selected = useGame((st) => st.selected);
  const actions: Action[] = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'crouch', 'dodge', 'e', 'q', 'r', 'interact', 'ult', 'lock', 'heroMenu', 'map', 'skills', 'missions', 'pause'];
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex items-center justify-between gap-4 py-1.5">
    <span className="text-[15px] font-semibold min-w-[200px]">{label}</span><div className="flex items-center gap-3">{children}</div></div>;
  const Slider = ({ k, min, max, step = 0.05, unit = '' }: { k: 'sens' | 'fov' | 'master' | 'sfx' | 'music' | 'shake'; min: number; max: number; step?: number; unit?: string }) => {
    const v = s[k]; const pct = ((v - min) / (max - min)) * 100;
    return <><input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(k, +e.target.value as never)} style={{ '--pos': `${pct}%`, '--accent': '#38bdf8' } as React.CSSProperties} /><span className="w-16 text-right text-sm font-bold font-mono text-slate-300">{k === 'fov' ? v : v.toFixed(2)}{unit}</span></>;
  };
  const Toggle = ({ k }: { k: 'invertY' | 'showFps' | 'weather' | 'dayCycle' | 'auto' }) => <button className="tpill" data-on={s[k] ? 'true' : 'false'} onClick={() => set(k, !s[k] as never)}>{s[k] ? 'ON' : 'OFF'}</button>;
  const Q = (['low', 'medium', 'high'] as const);
  return (
    <ScreenFrame title="SETTINGS" sub="Graphics • Audio • Controls" wide>
      <div className="grid md:grid-cols-3 gap-8">
        <div>
          <div className="title-font text-2xl text-sky-300 mb-1 flex items-center gap-3"><span className="w-2 h-6 rounded-full" style={{ background: '#38bdf8' }} />GRAPHICS</div>
          <Row label="Quality preset"><div className="tabs !p-1 !bg-transparent !border-0 flex-1"><div className="flex gap-1">{Q.map((q) => <button key={q} className="tab !p-2 !text-base" style={{ background: s.quality === q ? 'var(--card)' : 'transparent', border: s.quality === q ? '1px solid #38bdf8' : '1px solid transparent' }} onClick={() => set('quality', q)}>{q.toUpperCase()}</button>)}</div></div></Row>
          <div className="text-xs text-slate-400 -mt-1 mb-3">{(() => { const p = PRESETS[s.quality]; return `Shadows ${p.shadow ? p.shadow + 'px' : 'off'} · particles ${p.particles} · debris ${p.debris} · enemy cap ${p.enemies} · traffic ${p.traffic} · view ${p.far}m`; })()}</div>
          <Row label="Adaptive quality (auto-lowers if FPS drops)"><Toggle k="auto" /></Row>
          <Row label="Field of view"><Slider k="fov" min={55} max={100} step={1} unit="°" /></Row>
          <Row label="Screen shake"><Slider k="shake" min={0} max={1} /></Row>
          <Row label="Show FPS"><Toggle k="showFps" /></Row>
          <Row label="Weather (rain & thunderstorms)"><Toggle k="weather" /></Row>
          <Row label="Day / night cycle"><Toggle k="dayCycle" /></Row>
        </div>
        <div>
          <div className="title-font text-2xl text-sky-300 mb-1 flex items-center gap-3"><span className="w-2 h-6 rounded-full" style={{ background: '#f87171' }} />AUDIO</div>
          <Row label="Master volume"><Slider k="master" min={0} max={1} /></Row>
          <Row label="Effects volume"><Slider k="sfx" min={0} max={1} /></Row>
          <Row label="Music volume"><Slider k="music" min={0} max={1} /></Row>
          <div className="mt-2 px-2 py-1 rounded" style={{ background: 'rgba(250,204,21,.08)', border: '1px solid rgba(250,204,21,.25)' }}><div className="title-font text-xl text-gold font-bold">Tone preview</div><div className="h-2 bg-black/40 mt-1 overflow-hidden"><div className="h-full rounded" style={{ width: '60%', background: 'linear-gradient(90deg,#f87171,#facc15,#4ade80,#38bdf8,#a78bfa)' }} /></div></div>
        </div>
        <div>
          <div className="title-font text-2xl text-sky-300 mb-1 flex items-center gap-3"><span className="w-2 h-6 rounded-full" style={{ background: '#4ade80' }} />CAMERA</div>
          <Row label="Mouse sensitivity"><Slider k="sens" min={0.2} max={3} step={0.1} /></Row>
          <Row label="Invert Y axis"><Toggle k="invertY" /></Row>
          <div className="stat-card mt-3 px-3 py-2" style={{ background: 'rgba(56,189,248,.08)' }}>
            <div className="stat-label !m-0">Selected Hero</div>
            <div className="title-font text-2xl !mt-0 leading-none" style={{ color: HEROES[selected].color }}>{HEROES[selected].name}</div>
            <div className="h-2 mt-2 bg-black/40"><div className="h-full rounded" style={{ width: '42%', background: HEROES[selected].color }} /></div>
          </div>
        </div>
        <div className="md:col-span-2">
          <div className="flex items-center justify-between border-b border-white/10 mb-2">
            <div className="title-font text-2xl text-sky-300">KEY BINDINGS</div>
            <button className="btn ghost !text-sm !py-1 anim-pop" onClick={reset}>Reset</button>
          </div>
          <div className="text-xs text-slate-400 mb-1">Click a binding, then press the new key. Mouse buttons: LMB attack, RMB aim/secondary.</div>
          <div className="card p-2 mt-2">{actions.map((a) => <KeyRow key={a} a={a} />)}</div>
        </div>
      </div>
    </ScreenFrame>
  );
}

// ------------------------------------------------------------------ Save / Load
export function Saves() {
  const [tick, setTick] = useState(0); const live = inGame(); const e = getEngine(); const go = useUI((s) => s.go); const portraits = useUI((s) => s.portraits);
  const info = (n: number) => { const d = readSlot(n); return d; };
  const load = async (n: number) => { const d: SaveData | null = await readSlotAsync(n); if (!d) { useUI.getState().toast('Save is missing or corrupt', '#ff6b4a'); return; } e?.startGame('continue', d); go('playing'); e?.input.requestLock(); };
  return (
    <ScreenFrame title="SAVE / LOAD" sub="Versioned saves with integrity checks (localStorage + IndexedDB mirror)">
      <div className="grid gap-4">
        {[0, 1, 2, 3].map((n) => { const d = info(n); const lv = d ? HERO_IDS.reduce((a, h) => a + d.heroes[h].level, 0) : 0; const h = d ? HEROES[d.selected] : null;
          return (
            <div key={n} className="card flex items-stretch overflow-hidden" style={{ boxShadow: d ? undefined : '0 4px 20px rgba(0,0,0,.35)' }}>
              <div className="w-36 shrink-0 relative flex items-center justify-center" style={{ background: h ? h.color + '33' : '#0b1220' }}>
                {h && portraits[h.id] ? <img src={portraits[h.id]} className="absolute inset-0 w-full h-full object-cover opacity-40" /> : null}
                <div className="relative title-font text-4xl" style={{ color: n === 0 ? '#facc15' : h?.color ?? '#38bdf8' }}>{n === 0 ? 'AUTO' : `S${n}`}</div>
              </div>
              <div className="flex flex-col justify-center gap-1.5 flex-1 px-4 py-3">
                {d ? <>
                  <div className="flex items-center gap-2"><span className="chip" style={{ background: h!.color + '33', color: h!.color }}>{h!.name}</span><span className="chip silver">total levels {lv}</span><span className="chip golden">{d.completed.length} missions</span><span className="chip silver">${d.currency}</span></div>
                  <div className="text-[13px] text-slate-400"><b className="text-white">{new Date(d.savedAt).toLocaleString()}</b> · playtime {Math.floor(d.playtime / 60)}m · {d.discovered.length} discoveries</div>
                  <div className="flex gap-2 mt-1.5">{n !== 0 && live && <button className="btn gold" onClick={() => { e?.saveGame(n); setTick(tick + 1); }}>SAVE</button>}<button className="btn" onClick={() => load(n)}>LOAD</button>{n !== 0 && <button className="btn red" onClick={() => { deleteSlot(n); setTick(tick + 1); }}>DELETE</button>}</div>
                </> : <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-semibold">Empty — {n === 0 ? 'autosaves are written during missions' : 'save to capture your progress'}</span>
                  {n !== 0 && live && <button className="btn gold" onClick={() => { e?.saveGame(n); setTick(tick + 1); }}>SAVE</button>}
                </div>}
              </div>
            </div>); })}
      </div>
      <div className="mt-4 text-xs text-slate-400">Slots 1–3 are manual saves. Autosave (Slot 0) is written as you play. Loaded saves require a game restart to verify the world state.</div>
    </ScreenFrame>
  );
}
void back;
