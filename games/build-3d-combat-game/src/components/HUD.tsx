import { memo } from 'react';
import { cn } from '../utils/cn';
import { useApp, useHud } from '../store';
import { SKILLS, WEAPONS, xpForLevel } from '../game/data';
import { gameRef } from '../game/ref';

function Bar({ value, max, from, to, label, h = 'h-3.5', lag = false }: { value: number; max: number; from: string; to: string; label: string; h?: string; lag?: boolean }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 text-[10px] font-bold tracking-wider text-white/70">{label}</span>
      <div className={cn('relative flex-1 -skew-x-12 overflow-hidden rounded-sm border border-white/25 bg-black/55', h)}>
        {lag && <div className="absolute inset-y-0 left-0 bg-white/60 transition-[width] delay-200 duration-500" style={{ width: `${pct}%` }} />}
        <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${from}, ${to})` }} />
        <span className="absolute inset-0 flex skew-x-12 items-center justify-end pr-2 text-[10px] font-bold text-white drop-shadow">{Math.ceil(value)}</span>
      </div>
    </div>
  );
}

function Vitals() {
  const { hp, maxHp, st, maxSt, mp, maxMp } = useHud();
  const save = useApp((s) => s.save);
  return (
    <div className="absolute left-4 top-4 w-[min(340px,28vw)]">
      <div className="mb-1.5 flex items-center gap-3">
        <div className="flex h-12 w-12 rotate-45 items-center justify-center rounded-md border-2 border-cyan-300/80 bg-indigo-950/80 shadow-[0_0_18px_rgba(80,200,255,0.5)]">
          <span className="-rotate-45 font-display text-xl font-black text-white">{save.level}</span>
        </div>
        <div className="flex-1">
          <div className="font-display text-sm font-bold tracking-[0.2em] text-white drop-shadow">AETHERBLADE</div>
          <div className="mt-1 h-1.5 overflow-hidden rounded bg-black/60">
            <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-200" style={{ width: `${(save.xp / xpForLevel(save.level)) * 100}%` }} />
          </div>
          <div className="text-[10px] text-white/60">XP {save.xp} / {xpForLevel(save.level)}</div>
        </div>
      </div>
      <div className="space-y-1">
        <Bar label="HP" value={hp} max={maxHp} from="#b31b45" to="#ff5a6e" h="h-4" lag />
        <Bar label="ST" value={st} max={maxSt} from="#1c8f5a" to="#8dffb0" />
        <Bar label="MP" value={mp} max={maxMp} from="#2440c0" to="#58c8ff" />
      </div>
    </div>
  );
}

function TopCenter() {
  const { wave, totalWaves, enemiesLeft, boss, zone, intermission } = useHud();
  const mode = useApp((s) => s.mode);
  return (
    <div className="absolute left-1/2 top-3 flex w-[min(560px,40vw)] -translate-x-1/2 flex-col items-center">
      <div className="rounded-full border border-white/15 bg-black/40 px-5 py-1 text-center">
        <span className="font-display text-sm font-bold tracking-[0.25em] text-white">
          {mode === 'training' ? 'TRAINING' : wave >= totalWaves ? 'FINAL BATTLE' : `WAVE ${wave} / ${totalWaves - 1}`}
        </span>
        <span className="ml-3 text-xs text-white/60">{intermission > 0 ? `next in ${Math.ceil(intermission)}s` : `${enemiesLeft} foes`}</span>
      </div>
      {zone && <div className="mt-0.5 text-[11px] tracking-[0.3em] text-cyan-200/80">{zone.toUpperCase()}</div>}
      {boss && (
        <div className="mt-14 w-full xl:mt-2">
          <div className="text-center font-display text-base font-black tracking-[0.3em] text-rose-200 drop-shadow-[0_0_10px_rgba(255,30,100,0.9)]">THE ABYSSAL OVERLORD</div>
          <div className="relative h-4 overflow-hidden rounded-sm border border-rose-300/50 bg-black/70">
            <div className="absolute inset-y-0 left-0 bg-white/70 transition-[width] delay-200 duration-700" style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
            <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-fuchsia-800 via-rose-600 to-orange-400" style={{ width: `${(boss.hp / boss.max) * 100}%` }} />
            <div className="absolute inset-y-0 left-[33%] w-0.5 bg-black/80" />
            <div className="absolute inset-y-0 left-[66%] w-0.5 bg-black/80" />
          </div>
          <div className="text-center text-[10px] tracking-widest text-rose-200/80">PHASE {boss.phase} / 3</div>
        </div>
      )}
    </div>
  );
}

function TopRight() {
  const { score, gold, feed, locked } = useHud();
  return (
    <div className="absolute right-4 top-4 flex flex-col items-end gap-1">
      <div className="flex items-center gap-3">
        <div className="text-right">
          <div className="font-display text-2xl font-black leading-none text-white drop-shadow">{score.toLocaleString()}</div>
          <div className="text-xs font-bold text-amber-300">◆ {gold} gold</div>
        </div>
        <button className="pointer-events-auto rounded-md border border-white/20 bg-black/40 px-3 py-2 text-sm text-white hover:bg-white/15" onClick={() => gameRef.current?.togglePause()} aria-label="Pause">
          ❚❚
        </button>
      </div>
      {locked && <div className="rounded bg-rose-600/70 px-2 py-0.5 text-[10px] font-bold tracking-widest text-white">LOCK-ON</div>}
      <div className="mt-2 flex flex-col items-end gap-1">
        {feed.map((f) => (
          <div key={f.id} className="slide-in rounded-l border-r-2 bg-black/45 px-3 py-0.5 text-xs font-semibold text-white" style={{ borderColor: f.color }}>
            {f.text}
          </div>
        ))}
      </div>
    </div>
  );
}

function Combo() {
  const { combo, comboFrac } = useHud();
  if (combo < 2) return null;
  const rank = combo >= 60 ? 'SSS' : combo >= 40 ? 'SS' : combo >= 25 ? 'S' : combo >= 15 ? 'A' : combo >= 8 ? 'B' : 'C';
  return (
    <div className="absolute right-[5%] top-[38%] -rotate-6 text-right">
      <div className="font-display text-xl font-black text-amber-300 drop-shadow">{rank}</div>
      <div key={combo} className="combo-pop font-display text-6xl font-black italic leading-none text-white [text-shadow:0_0_20px_rgba(90,190,255,0.9),3px_3px_0_#1b1040]">{combo}</div>
      <div className="text-xs font-bold tracking-[0.35em] text-cyan-200">COMBO</div>
      <div className="ml-auto mt-1 h-1 w-24 overflow-hidden rounded bg-black/50">
        <div className="h-full bg-cyan-300" style={{ width: `${comboFrac * 100}%` }} />
      </div>
    </div>
  );
}

const Key = ({ children }: { children: React.ReactNode }) => (
  <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded border border-white/30 bg-slate-900 px-1.5 text-[10px] font-bold leading-4 text-white">{children}</span>
);

function Slot({ keyName, icon, color, cd, frac, label, disabled, big }: { keyName: string; icon: string; color: string; cd: number; frac: number; label: string; disabled?: boolean; big?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={cn('relative rounded-xl border-2 bg-black/55', big ? 'h-16 w-16' : 'h-14 w-14')} style={{ borderColor: disabled ? '#555' : color, boxShadow: cd <= 0 && !disabled ? `0 0 14px ${color}88` : 'none' }}>
        <div className={cn('flex h-full w-full items-center justify-center', big ? 'text-3xl' : 'text-2xl', disabled && 'opacity-40 grayscale')}>{icon}</div>
        {cd > 0 && (
          <div className="absolute inset-0 overflow-hidden rounded-[10px]">
            <div className="absolute inset-0" style={{ background: `conic-gradient(rgba(5,2,20,0.82) ${frac * 360}deg, transparent 0deg)` }} />
            <div className="absolute inset-0 flex items-center justify-center text-lg font-black text-white">{cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)}</div>
          </div>
        )}
        <Key>{keyName}</Key>
      </div>
      <div className="max-w-[76px] truncate text-[10px] font-semibold text-white/80 drop-shadow">{label}</div>
    </div>
  );
}

const WeaponBar = memo(function WeaponBar({ active }: { active: number }) {
  return (
    <div className="flex gap-1.5">
      {WEAPONS.map((w, i) => (
        <button
          key={w.short}
          onClick={() => gameRef.current?.player.equip(i)}
          className={cn('pointer-events-auto relative flex h-14 w-14 flex-col items-center justify-center rounded-lg border bg-black/50 transition-all', i === active ? '-translate-y-2 border-2' : 'border-white/15 opacity-75')}
          style={i === active ? { borderColor: w.color, boxShadow: `0 0 18px ${w.color}99`, background: `${w.color}30` } : undefined}
        >
          <span className="text-xl leading-none">{w.icon}</span>
          <span className="mt-0.5 text-[9px] font-semibold text-white/85">{w.short}</span>
          <Key>{i + 1}</Key>
        </button>
      ))}
    </div>
  );
});

function Bottom() {
  const { weapon, skills, specialCd, specialFrac, mp, ult, charge } = useHud();
  const w = WEAPONS[weapon];
  const ready = ult >= 100;
  return (
    <>
      {charge > 0 && (
        <div className="absolute bottom-40 left-1/2 w-52 -translate-x-1/2">
          <div className="h-2.5 overflow-hidden rounded-full border border-white/40 bg-black/60">
            <div className="h-full bg-gradient-to-r from-violet-500 to-white" style={{ width: `${charge * 100}%` }} />
          </div>
          <div className="text-center text-[10px] font-bold tracking-widest text-violet-200">{charge >= 1 ? 'MAX — RELEASE!' : 'CHARGING'}</div>
        </div>
      )}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 xl:bottom-4">
        <div className="hidden text-[11px] font-semibold tracking-wider drop-shadow sm:block" style={{ color: w.color }}>
          {w.name.toUpperCase()} <span className="text-white/60">· {w.style}</span>
        </div>
        <div className="flex items-end gap-6">
          <WeaponBar active={weapon} />
          <div className="flex items-end gap-2.5">
            <Slot keyName="Q" icon="✦" color={w.color} cd={specialCd} frac={specialFrac} label={w.special.name} disabled={mp < w.special.cost} />
            {skills.slice(0, 2).map((s, i) => (
              <Slot key={i} keyName={i ? 'R' : 'E'} icon={SKILLS[s.id].icon} color={SKILLS[s.id].color} cd={s.cd} frac={s.frac} label={SKILLS[s.id].name} disabled={mp < s.cost} />
            ))}
            <div className={cn('rounded-2xl p-[3px]', ready && 'ult-ready')} style={{ background: `conic-gradient(#ffb13d ${ult * 3.6}deg, rgba(255,255,255,0.12) 0deg)` }}>
              <div className="rounded-xl bg-slate-950/90">
                <Slot keyName="F" icon="🐉" color="#ffb13d" cd={0} frac={0} label={ready ? 'READY!' : `${Math.floor(ult)}%`} disabled={!ready} big />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Banner() {
  const banner = useHud((s) => s.banner);
  if (!banner) return null;
  return (
    <div key={banner.id} className="banner absolute left-0 right-0 top-[20%] text-center">
      <div className={cn('mx-auto w-full py-2', banner.danger ? 'bg-gradient-to-r from-transparent via-rose-950/80 to-transparent' : 'bg-gradient-to-r from-transparent via-indigo-950/70 to-transparent')}>
        <div className={cn('font-display text-3xl font-black tracking-[0.2em] md:text-4xl', banner.danger ? 'text-rose-200 [text-shadow:0_0_22px_#ff2a6d]' : 'text-white [text-shadow:0_0_22px_#48b8ff]')}>{banner.title}</div>
        {banner.sub && <div className="mt-1 text-sm tracking-wider text-white/85">{banner.sub}</div>}
      </div>
    </div>
  );
}

function Hints() {
  const { pointer, weapon } = useHud();
  const ranged = weapon >= 4;
  return (
    <>
      {ranged && <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow-[0_0_6px_#fff]" />}
      {!pointer && (
        <div className="absolute bottom-36 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-4 py-1 text-xs text-white/85">
          Click the arena to capture the mouse · arrow keys also turn the camera
        </div>
      )}
      <div className="absolute bottom-4 left-4 hidden space-y-0.5 text-[11px] leading-4 text-white/55 min-[1500px]:block">
        <div>LMB combo · RMB heavy · Q special</div>
        <div>Ctrl / C dodge · Space jump · Shift sprint</div>
        <div>Tab lock-on · Z/X swap skills · B forge · Esc pause</div>
      </div>
    </>
  );
}

export default function HUD() {
  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      <Vitals />
      <TopCenter />
      <TopRight />
      <Combo />
      <Banner />
      <Bottom />
      <Hints />
    </div>
  );
}
