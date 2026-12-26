import { useEffect, useRef } from 'react';
import { useUI } from '../state/store';
import type { Engine } from '../game/engine';
import { keyLabel } from '../game/core/input';

function Bar({ value, max, color, label, h = 'h-3' }: { value: number; max: number; color: string; label?: string; h?: string }) {
  return (
    <div className={`relative ${h} overflow-hidden rounded-full border border-black/60 bg-black/55`}>
      <div className="h-full rounded-full transition-[width] duration-200" style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`, background: color }} />
      {label && <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold drop-shadow-[0_1px_1px_black]">{label}</span>}
    </div>
  );
}

function Compass({ heading }: { heading: number }) {
  const bearing = (((Math.PI - heading) * 180) / Math.PI + 3600) % 360;
  const marks = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]] as const;
  return (
    <div className="hud-chip relative h-7 w-72 overflow-hidden">
      {marks.map(([m, a]) => {
        const d = ((a - bearing + 540) % 360) - 180;
        if (Math.abs(d) > 80) return null;
        return <span key={m} className={`absolute top-1 -translate-x-1/2 text-xs font-bold ${m === 'N' ? 'text-rose-300' : 'text-amber-100/90'}`} style={{ left: `${50 + d / 1.7}%` }}>{m}</span>;
      })}
      <div className="absolute bottom-0 left-1/2 h-1.5 w-0.5 -translate-x-1/2 bg-amber-300" />
    </div>
  );
}

export default function HUD({ engine }: { engine: Engine }) {
  const hud = useUI((s) => s.hud);
  const prompt = useUI((s) => s.prompt);
  const mini = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    engine.minimap = mini.current;
    return () => { engine.minimap = null; };
  }, [engine, hud === null]);
  if (!hud) return null;
  const b = engine.settings.bindings;
  const hh = Math.floor(hud.hour), mm = Math.floor((hud.hour % 1) * 60);
  const night = hud.hour < 6 || hud.hour > 19.5;
  return (
    <div className="pointer-events-none absolute inset-0 text-sm">
      {/* vitals */}
      <div className="absolute left-4 top-4 w-72 space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="title-font flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300/70 bg-indigo-950/80 text-lg font-bold">{hud.level}</div>
          <div className="flex-1 space-y-1">
            <Bar value={hud.hp} max={hud.maxHp} color="linear-gradient(90deg,#b91c3c,#fb7185)" label={`${Math.ceil(hud.hp)} / ${hud.maxHp}`} h="h-4" />
            <Bar value={hud.mana} max={hud.maxMana} color="linear-gradient(90deg,#1d4ed8,#60a5fa)" h="h-2.5" />
            <Bar value={hud.stamina} max={hud.maxStamina} color="linear-gradient(90deg,#15803d,#a3e635)" h="h-2" />
          </div>
        </div>
        <Bar value={hud.xp} max={hud.xpNext} color="#c4a3ff" h="h-1" />
        <div className="flex gap-3 text-xs text-amber-100/90 drop-shadow"><span>🪙 {hud.gold}</span><span>🧪 {hud.potions} [{keyLabel(b.potion)}]</span><span className="opacity-60">{hud.fps} fps</span></div>
        {hud.buffs.map((x) => <div key={x.split(' ')[0] + x.slice(0, 8)} className="hud-chip inline-block mr-1 px-2 py-0.5 text-xs">{x}</div>)}
      </div>

      {/* compass + boss bar */}
      <div className="absolute left-1/2 top-3 flex -translate-x-1/2 flex-col items-center gap-2">
        <Compass heading={hud.heading} />
        {hud.boss && (
          <div className="w-[min(560px,52vw)] text-center">
            <div className="title-font text-lg font-bold text-rose-100 drop-shadow-[0_2px_2px_black]">{hud.boss.name} <span className="text-xs text-amber-200/80">· {hud.boss.title}</span></div>
            <Bar value={hud.boss.hp} max={hud.boss.max} color={hud.boss.enraged ? 'linear-gradient(90deg,#7f1d1d,#ff3b1f)' : 'linear-gradient(90deg,#6d28d9,#f43f5e)'} h="h-4" />
            <div className="mt-0.5"><Bar value={hud.boss.poise} max={1} color="#fde047" h="h-1.5" /></div>
            <div className="mt-1 flex justify-center gap-2 text-xs font-semibold drop-shadow">
              <span>{hud.boss.phase}</span>
              {hud.boss.armored && <span className="text-emerald-300">ARMOURED — destroy the root pillars</span>}
              {hud.boss.exposed && <span className="animate-pulse text-yellow-300">WEAK POINT EXPOSED</span>}
              {hud.boss.enraged && <span className="text-red-400">ENRAGED</span>}
            </div>
          </div>
        )}
        {hud.target && (
          <div className="w-60 text-center text-xs">
            <div className="drop-shadow">◈ {hud.target.name} · Lv {hud.target.level}</div>
            <Bar value={hud.target.hp} max={hud.target.max} color="#f87171" h="h-2" />
          </div>
        )}
      </div>

      {/* minimap + tracker */}
      <div className="absolute right-4 top-4 flex w-56 flex-col items-end gap-2">
        <canvas ref={mini} width={170} height={170} className="h-[170px] w-[170px] rounded-full border-2 border-amber-300/60 shadow-xl" />
        <div className="hud-chip px-2 py-0.5 text-xs">{hud.region} · {night ? '🌙' : '☀️'} {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')} · {hud.weather}</div>
        {hud.quest && (
          <div className="hud-chip w-full p-2 text-right">
            <div className="title-font text-xs font-bold text-amber-300">{hud.quest.name}</div>
            <div className="text-xs leading-snug">{hud.quest.text} {hud.quest.progress && <b>({hud.quest.progress})</b>}</div>
            {hud.quest.dist !== null && <div className="text-[11px] text-amber-100/70">◆ {hud.quest.dist} m</div>}
          </div>
        )}
        {hud.mode && (
          <div className="hud-chip w-full p-2 text-right">
            <div className="title-font text-xs font-bold text-cyan-300">{hud.mode.title}</div>
            {hud.mode.lines.map((l, i) => <div key={i} className="text-xs">{l}</div>)}
          </div>
        )}
      </div>

      {/* combo */}
      {hud.combo > 1 && (
        <div key={hud.combo} className="combo-pop absolute right-64 top-[34%] text-right">
          <div className="title-font text-5xl font-black italic text-amber-300 drop-shadow-[0_3px_0_black]">{hud.combo}</div>
          <div className="text-xs font-bold tracking-widest">HIT COMBO</div>
        </div>
      )}

      {hud.locked && <div className="absolute left-1/2 top-[42%] -translate-x-1/2 text-2xl text-rose-300/80">⌖</div>}
      {hud.charge > 0 && <div className="absolute bottom-36 left-1/2 w-44 -translate-x-1/2"><Bar value={hud.charge} max={1} color={hud.charge >= 1 ? '#fff' : '#fbbf24'} label={hud.charge >= 1 ? 'RELEASE!' : 'Charging'} /></div>}

      {prompt && (
        <div className="hud-chip absolute bottom-32 left-1/2 -translate-x-1/2 px-4 py-2">
          <kbd className="mr-2 rounded bg-amber-300 px-1.5 font-bold text-black">{keyLabel(b.interact)}</kbd>{prompt}
        </div>
      )}

      {/* action bar */}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex gap-1">
          {hud.weapons.map((w, i) => (
            <div key={i} className={`hud-chip flex h-9 w-9 items-center justify-center text-base ${w.active ? '!border-amber-300 bg-indigo-700/70' : ''} ${w.owned ? '' : 'opacity-25'}`}>
              <span>{w.owned ? w.icon : '🔒'}</span><sup className="text-[9px] opacity-70">{i + 1}</sup>
            </div>
          ))}
        </div>
        <div className="flex items-end gap-2">
          {hud.skills.map((s, i) => (
            <div key={i} className={`hud-chip relative flex h-14 w-20 flex-col items-center justify-center overflow-hidden ${s.ready ? '' : 'opacity-55'} ${i === 3 && s.ready ? 'animate-pulse !border-yellow-300' : ''}`}>
              {i < 3 && s.cd > 0 && <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${(s.cd / s.max) * 100}%` }} />}
              {i === 3 && <div className="absolute inset-x-0 bottom-0 bg-amber-500/40" style={{ height: `${hud.ult}%` }} />}
              <span className="relative text-lg leading-none">{s.cd > 0 && i < 3 ? s.cd.toFixed(0) : s.icon}</span>
              <span className="relative w-full truncate px-1 text-center text-[9px]">{s.name}</span>
              <span className="absolute left-1 top-0 text-[9px] text-amber-200">{s.key}</span>
            </div>
          ))}
        </div>
        <div className="text-[11px] drop-shadow">{hud.weaponIcon} {hud.weapon} · <span style={{ color: hud.elementCss }}>{hud.element}</span> [{keyLabel(b.elementPrev)}/{keyLabel(b.elementNext)}]</div>
      </div>

      <div className="absolute bottom-3 left-4 max-w-56 text-[11px] leading-relaxed text-white/70 drop-shadow max-lg:hidden">
        LMB/RMB attack · {keyLabel(b.dodge)}/{keyLabel(b.dive)} dodge · {keyLabel(b.guard)} guard/parry · {keyLabel(b.lock)} lock-on · {keyLabel(b.mount)} mount<br />
        M map · I inventory · J journal · K skills · B bestiary · Esc pause
        {!hud.pointerLocked && <div className="text-amber-200">Click to capture the mouse (or drag / arrow keys to look).</div>}
      </div>
    </div>
  );
}
