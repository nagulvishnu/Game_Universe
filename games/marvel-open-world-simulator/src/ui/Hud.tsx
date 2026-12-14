import { useEffect, useRef } from 'react';
import { useUI, useGame } from '../game/store';
import { HEROES, HERO_IDS, SLOTS } from '../game/heroData';
import { CELL, GRID, HALF, ROAD, COAST_Z, DISTRICTS, districtAtCell, keyLabel } from '../game/config';
import { AbilityIcon } from './icons';
import { getEngine } from './portraits';

const slotKey = (slot: string, keys: Record<string, string>) => (slot === 'LMB' ? 'LMB' : slot === 'RMB' ? 'RMB' : slot === 'G' ? keyLabel(keys.ult) : keyLabel(keys[slot.toLowerCase()]));

export function drawMap(ctx: CanvasRenderingContext2D, W: number, H: number, scale: number, cx: number, cz: number, rot: number, detail: boolean) {
  const e = getEngine(); if (!e) return;
  const st = e.mapState();
  ctx.save(); ctx.fillStyle = '#071322'; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2); if (rot) ctx.rotate(rot); ctx.scale(scale, scale); ctx.translate(-cx, -cz);
  if (st.ug && detail === false) { // underground: simple plan
    ctx.fillStyle = '#1b2130'; ctx.fillRect(1000 - 150, -80, 300, 160);
  } else {
    // water
    ctx.fillStyle = '#0b3a66'; ctx.fillRect(-1500, COAST_Z, 3000, 1200);
    ctx.fillStyle = '#10241a'; ctx.fillRect(-1500, -1500, 3000, 1500 + COAST_Z);
    for (let gz = 0; gz < 14; gz++) for (let gx = 0; gx < GRID; gx++) {
      const d = districtAtCell(gx, gz); const x = -HALF + gx * CELL, z = -HALF + gz * CELL;
      ctx.fillStyle = '#3a4252'; ctx.fillRect(x, z, CELL, CELL);
      ctx.fillStyle = DISTRICTS[d].color + '55'; ctx.fillRect(x + ROAD, z + ROAD, CELL - ROAD, CELL - ROAD);
    }
  }
  // markers
  for (const m of st.markers) { ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(m.pos.x, m.pos.z, 7 / scale * (detail ? 0.9 : 1.1), 0, 7); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5 / scale; ctx.stroke(); }
  for (const r of st.random) { ctx.strokeStyle = '#ffb84a'; ctx.lineWidth = 2 / scale; ctx.beginPath(); ctx.arc(r.pos.x, r.pos.z, 9 / scale, 0, 7); ctx.stroke(); }
  for (const en of st.enemies) { const dx = en.pos.x - st.px, dz = en.pos.z - st.pz; if (!detail && dx * dx + dz * dz > 230 * 230) continue; ctx.fillStyle = en.state === 'combat' ? '#ff3b3b' : '#ffb020'; ctx.beginPath(); ctx.arc(en.pos.x, en.pos.z, (en.boss ? 6 : 3.2) / scale, 0, 7); ctx.fill(); }
  if (detail || st.scan) { const got = useGame.getState().collected; for (const c of st.collectibles) if (!c.got && (st.scan || got.includes(c.id) === false) && st.scan) { ctx.fillStyle = '#7ff0ff'; ctx.fillRect(c.pos.x - 2 / scale, c.pos.z - 2 / scale, 4 / scale, 4 / scale); } }
  ctx.restore();
}

function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0, last = 0; const cv = ref.current!; const ctx = cv.getContext('2d')!;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); if (t - last < 60) return; last = t; const e = getEngine(); if (!e) return;
      const st = e.mapState(); drawMap(ctx, cv.width, cv.height, 0.55, st.px, st.pz, st.yaw - Math.PI, false);
      ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} width={190} height={190} className="rounded-full border-2 border-sky-300/60 bg-sky-950/60 shadow-[0_0_24px_rgba(56,189,248,0.35)]" style={{ filter: 'drop-shadow(0 0 14px rgba(56,189,248,0.4))' }} />;
}

export default function Hud() {
  const hud = useUI((s) => s.hud); const banner = useUI((s) => s.banner); const toasts = useUI((s) => s.toasts); const intro = useUI((s) => s.intro);
  const switching = useUI((s) => s.switching); const hit = useUI((s) => s.hit); const portraits = useUI((s) => s.portraits);
  const keys = useGame((s) => s.settings.keys); const showFps = useGame((s) => s.settings.showFps);
  const hero = HEROES[hud.hero]; const flash = useRef<HTMLDivElement>(null);
  const e = getEngine();
  useEffect(() => { const f = flash.current; if (!f || !hit) return; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = 'hitvig .5s ease-out'; }, [hit]);
  const lowHp = hud.hp / hud.hpMax < 0.3;
  const mm = hud.timer !== null ? `${Math.floor(Math.max(0, hud.timer) / 60)}:${String(Math.floor(Math.max(0, hud.timer) % 60)).padStart(2, '0')}` : null;
  return (
    <div className="absolute inset-0 pointer-events-none select-none" style={{ fontFamily: 'Rajdhani' }}>
      <div className="absolute inset-x-0 bottom-0 h-44" style={{ background: 'linear-gradient(0deg, rgba(2,5,14,.72), transparent)' }} />
      <div className="absolute inset-x-0 top-0 h-24" style={{ background: 'linear-gradient(180deg, rgba(2,5,14,.45), transparent)' }} />
      <div ref={flash} className="absolute inset-0" style={{ boxShadow: 'inset 0 0 160px 40px rgba(255,0,0,.8)', opacity: 0 }} />
      {lowHp && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 120px 10px rgba(255,0,0,.35)' }} />}
      {e && <FlashOverlay />}
      {/* crosshair */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {hud.crosshair === 'sniper' ? (
          <div className="relative w-40 h-40 rounded-full border-2 border-amber-300/80"><div className="absolute left-1/2 top-0 bottom-0 w-px bg-amber-300/70" /><div className="absolute top-1/2 left-0 right-0 h-px bg-amber-300/70" /><div className="absolute inset-12 rounded-full border border-red-400/80" /></div>
        ) : hud.crosshair === 'aim' ? (
          <div className="relative w-14 h-14 rounded-full border border-white/70" style={{ boxShadow: `0 0 10px ${hero.color}` }}><div className="absolute left-1/2 top-1/2 w-1.5 h-1.5 -ml-[3px] -mt-[3px] bg-red-500 rounded-full" /></div>
        ) : (
          <div className="relative w-8 h-8 opacity-80">
            {[[-14, 0], [8, 0], [0, -14], [0, 8]].map(([x, y], i) => <div key={i} className="absolute bg-white" style={{ left: 16 + x - (x ? 0 : 1), top: 16 + y - (y ? 0 : 1), width: x ? 6 : 2, height: y ? 6 : 2, boxShadow: '0 0 4px #000' }} />)}
            <div className="absolute left-1/2 top-1/2 w-1 h-1 -ml-0.5 -mt-0.5 rounded-full" style={{ background: hero.accent }} />
          </div>
        )}
      </div>
      {/* top-left: mission */}
      <div className="absolute left-5 top-5 w-80 anim-left">
        {hud.mission ? (
          <div className="panel cut p-3 border-l-4" style={{ borderLeftColor: '#facc15' }}>
            <div className="flex justify-between items-baseline"><div className="title-font text-xl text-amber-300 leading-none">{hud.mission}</div>{mm && <div className={`title-font text-2xl ${hud.timer! < 15 ? 'text-red-400 animate-pulse' : 'text-white'}`}>{mm}</div>}</div>
            <div className="mt-1 space-y-0.5">{hud.objectives.map((o, i) => <div key={i} className={`text-[15px] font-semibold flex gap-2 ${o.done ? 'text-emerald-400 line-through opacity-70' : 'text-slate-100'}`}><span>{o.done ? '✔' : '◆'}</span>{o.text}</div>)}</div>
          </div>
        ) : <div className="text-[13px] text-sky-200/70 font-semibold tracking-wide drop-shadow">Free Roam — press <span className="kbd">{keyLabel(keys.missions)}</span> for missions, <span className="kbd">{keyLabel(keys.map)}</span> for the map</div>}
        {hud.combo > 1 && <div className="title-font text-4xl text-amber-300 mt-2 drop-shadow-[0_2px_0_#000]" style={{ transform: 'skewX(-8deg)' }}>{hud.combo} HIT COMBO</div>}
        {hud.mode && <div className="title-font text-2xl mt-2 tracking-widest drop-shadow-[0_2px_0_#000]" style={{ color: hero.accent === '#f8fafc' ? '#9fd8ff' : hero.accent }}>{hud.mode}</div>}
      </div>
      {/* top-center boss bar */}
      {hud.boss && (
        <div className="absolute left-1/2 -translate-x-1/2 top-5 w-[min(640px,60vw)] anim-rise">
          <div className="flex justify-between items-end"><div className="title-font text-3xl text-red-400" style={{ textShadow: '0 2px 0 #000, 0 0 16px rgba(239,45,58,.6)' }}>{hud.boss.name}</div><div className="title-font text-lg text-amber-300">PHASE {hud.boss.phase}/{hud.boss.maxPhase}</div></div>
          <div className="h-4 bg-black/70 border-2 border-red-300/50 skew-x-[-20deg] overflow-hidden rounded">
            <div className="h-full skew-x-[20deg] rounded" style={{ width: `${Math.max(0, hud.boss.hp * 100)}%`, background: 'linear-gradient(90deg,#7a0e18,#ff3b3b,#ffb347)', transition: 'width .2s', boxShadow: '0 0 14px rgba(239,45,58,.6)' }} />
          </div>
        </div>
      )}
      {/* top-right minimap + info */}
      <div className="absolute right-5 top-5 flex flex-col items-end gap-1">
        <MiniMap />
        <div className="title-font text-xl text-white drop-shadow-[0_2px_0_#000] tracking-wider">{hud.district}</div>
        <div className="text-sm text-sky-200 font-semibold">{hud.clock} · {hud.weather}{showFps ? ` · ${hud.fps} FPS` : ''}</div>
        <div className="title-font text-xl text-amber-300">$ {hud.cash}</div>
        {hud.alert > 0.05 && <div className="w-40"><div className="text-xs text-amber-200 font-bold tracking-widest text-right">DETECTION</div><div className="bar"><div style={{ width: `${Math.min(100, hud.alert * 100)}%`, background: hud.alert > 0.7 ? '#ff4a3a' : '#ffd23a' }} /></div></div>}
      </div>
      {/* bottom-left hero card */}
      <div className="absolute left-5 bottom-5 flex items-end gap-3 anim-left">
        <div className="relative w-28 h-28 cut panel overflow-hidden" style={{ borderColor: hero.color }}>
          {portraits[hud.hero] && <img src={portraits[hud.hero]} className="w-full h-full object-cover" />}
          <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-center title-font text-sm" style={{ color: hero.accent === '#f8fafc' ? '#fff' : hero.accent }}>LV {hud.level}</div>
          <div className="absolute top-0 left-0 right-0 h-1 bg-black/50"><div className="h-full bg-amber-300" style={{ width: `${hud.xpFrac * 100}%` }} /></div>
        </div>
        <div className="w-72 max-[1150px]:w-40 pb-1">
          <div className="title-font text-3xl leading-none drop-shadow-[0_2px_0_#000]" style={{ color: hero.color }}>{hero.name}</div>
          <div className={`mt-1 flex items-center gap-2 ${lowHp ? 'anim-pulse' : ''}`}><span className="text-xs font-bold text-red-300 w-6">HP</span><div className="bar flex-1 h-3 border-2 border-black/60"><div className="rounded" style={{ width: `${(hud.hp / hud.hpMax) * 100}%`, background: lowHp ? '#ff3b3b' : 'linear-gradient(90deg,#2ecc71,#a3e635)', boxShadow: lowHp ? '0 0 14px #ff3b3b, 0 0 4px #ff8a3a' : '0 0 8px rgba(46,204,113,.35)' }} /></div><span className="text-sm font-bold w-14 text-right" style={{ textShadow: '0 0 4px rgba(255,255,255,.6)' }}>{Math.ceil(hud.hp)}</span></div>
          <div className="mt-1 flex items-center gap-2"><span className="text-xs font-bold text-sky-300 w-6">EN</span><div className="bar flex-1 h-3 border-2 border-black/60"><div className="rounded" style={{ width: `${(hud.en / hud.enMax) * 100}%`, background: 'linear-gradient(90deg,#0ea5e9,#67e8f9)', boxShadow: '0 0 8px rgba(14,165,233,.3)' }} /></div><span className="text-sm font-bold w-14 text-right" style={{ textShadow: '0 0 4px rgba(255,255,255,.5)' }}>{Math.ceil(hud.en)}</span></div>
          {hud.extra && <div className="text-xs text-slate-300 mt-1 font-semibold">{hud.extra}</div>}
        </div>
      </div>
      {/* bottom-center abilities */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-4 flex items-end gap-2 max-[1150px]:scale-75 origin-bottom">
        {hero.abilities.map((a, i) => {
          const ult = a.slot === 'G'; const cd = hud.cds[i]; const ready = ult ? hud.ult >= 100 : cd === 0 && hud.en >= a.cost;
          return (
            <div key={a.slot} title={`${a.name} — ${a.desc}`} className="ability-slot group relative">
              <div className={`${ult ? 'w-[82px] h-[82px] ml-3' : 'w-16 h-16'} card !rounded-lg flex items-center justify-center transition-all`} style={{ border: `1px solid ${hud.active[i] ? hero.accent : ready ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.12)'}`, boxShadow: ult && ready ? `0 0 28px ${hero.color}66, 0 0 14px ${hero.color}88` : ready ? `0 0 14px rgba(255,255,255,.25)` : hud.active[i] ? `0 0 18px ${hero.accent}` : undefined, background: ult ? `linear-gradient(0deg, ${hero.color}66 ${hud.ult}%, rgba(8,12,24,.9) ${hud.ult}%)` : undefined }}>
                <div className={`${ready ? 'text-white' : 'text-slate-500'} ${ready ? 'anim-pulse' : ''}`} style={{ filter: hud.active[i] ? `drop-shadow(0 0 8px ${hero.accent})` : undefined }}><AbilityIcon name={a.icon} size={ult ? 40 : 30} /></div>
                {cd > 0 && <div className="absolute inset-0 bg-black/70 rounded-lg" style={{ clipPath: `inset(${(1 - cd) * 100}% 0 0 0)`, top: 0 }} />}
                <div className="absolute -top-2 left-1/2 -translate-x-1/2 kbd text-[11px] !min-w-[22px] !py-0">{slotKey(a.slot, keys)}</div>
                {cd > 0 && <div className="absolute inset-0 grid place-items-center title-font text-xl text-white/90">{cd.toFixed(1)}</div>}
              </div>
              {ult && <div className="absolute -bottom-5 left-0 right-0 text-center text-xs font-bold tracking-wider" style={{ color: ready ? hero.accent : '#94a3b8', marginLeft: 12 }}>{ready ? 'READY' : `${Math.floor(hud.ult)}%`}</div>}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 rounded bg-black/90 border border-white/20 text-xs font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">{a.name}</div>
            </div>
          );
        })}
      </div>
      {/* bottom-right party */}
      <div className="absolute right-5 bottom-5 flex gap-1.5 max-[1150px]:scale-75 origin-bottom-right">
        {HERO_IDS.map((id, i) => { const p = hud.party[i]; const h = HEROES[id]; const act = id === hud.hero; return (
          <div key={id} className={`relative w-[52px] cut-sm panel overflow-hidden transition-transform ${act ? '-translate-y-2' : 'opacity-80'}`} style={{ borderColor: act ? h.color : undefined }}>
            <div className="h-12 relative">{portraits[id] && <img src={portraits[id]} className={`w-full h-full object-cover ${p?.dead ? 'grayscale brightness-50' : ''}`} />}<div className="absolute top-0 left-0 kbd !min-w-[16px] !px-1 !py-0 text-[11px]">{i + 1}</div></div>
            <div className="h-1.5 bg-black/70"><div className="h-full" style={{ width: `${p ? (p.hp / p.max) * 100 : 100}%`, background: h.color }} /></div>
          </div>); })}
      </div>
      {/* prompt */}
      {hud.prompt && <div className="absolute left-1/2 top-[62%] -translate-x-1/2 panel cut-sm px-4 py-1.5 flex items-center gap-2 anim-rise"><span className="kbd">{keyLabel(keys.interact)}</span><span className="font-bold text-lg">{hud.prompt}</span></div>}
      {/* toasts */}
      <div className="absolute right-5 top-[300px] flex flex-col items-end gap-1.5 w-96">
        {toasts.map((t) => <div key={t.id} className="card rounded-lg px-4 py-2 text-[15px] font-bold border-l-2 shadow-xl anim-bottom" style={{ borderLeftColor: t.color ?? '#38bdf8', color: t.color ?? '#e8eefc' }}>{t.text}</div>)}
      </div>
      {/* banner */}
      {banner && <div key={banner.id} className="absolute left-0 right-0 top-[22%] text-center" style={{ animation: 'banner 3.6s both' }}><div className="title-font text-7xl drop-shadow-[0_4px_0_#000]" style={{ color: banner.color, textShadow: '0 4px 0 #000, 0 0 30px ' + banner.color }}>{banner.title}</div><div className="title-font text-2xl text-white tracking-widest drop-shadow-[0_2px_0_#000]">{banner.sub}</div></div>}
      {intro && <div key={intro.id} className="absolute left-0 right-0 bottom-[22%] text-center px-10" style={{ animation: 'introtitle 3.4s both' }}><div className="title-font text-6xl text-white drop-shadow-[0_4px_0_#000] tracking-widest">{intro.title}</div><div className="text-xl text-amber-200 font-semibold drop-shadow-[0_2px_0_#000]">{intro.sub}</div></div>}
      {switching && <div key={switching.id} className="absolute inset-0 overflow-hidden"><div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 55%, ${HEROES[switching.hero].color}, transparent 65%)`, animation: 'switchflash .65s both' }} /><div className="absolute left-0 right-0 top-[40%] text-center title-font text-8xl italic" style={{ color: '#fff', textShadow: `0 0 40px ${HEROES[switching.hero].color}, 0 6px 0 ${HEROES[switching.hero].color}`, animation: 'switchname .65s both' }}>{HEROES[switching.hero].name.toUpperCase()}</div></div>}
    </div>
  );
}

function FlashOverlay() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { let raf = 0; const loop = () => { raf = requestAnimationFrame(loop); const e = getEngine(); if (!e || !ref.current) return; const a = e.fx.screenFlash; ref.current.style.opacity = String(Math.min(1, a)); ref.current.style.background = e.fx.screenFlashColor; }; loop(); return () => cancelAnimationFrame(raf); }, []);
  return <div ref={ref} className="absolute inset-0" style={{ opacity: 0 }} />;
}
void SLOTS;
