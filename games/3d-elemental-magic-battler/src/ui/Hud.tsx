/* In-battle HUD, discovery cinematic and overlay dialogs. */
import { useEffect, useState } from 'react';
import { useHud, type HudPlayer, type Session } from '../game/engine/session';
import { STATUS_COLOR } from '../game/engine/combat';
import { el } from '../game/fusion';
import { keyLabel, type Bindings } from '../game/input';
import { xpForLevel } from '../game/progression';
import { useStore } from '../game/store';
import { cn } from '../utils/cn';
import { Btn, Gem, Panel } from './common';

function Bar({ v, max, color, h = 'h-3', label }: { v: number; max: number; color: string; h?: string; label?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-sm border border-white/15 bg-black/65', h)}>
      <div className="h-full transition-[width] duration-150" style={{ width: `${Math.max(0, Math.min(1, v / max)) * 100}%`, background: color }} />
      {label && <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold" style={{ textShadow: '0 1px 2px #000' }}>{label}</span>}
    </div>
  );
}

function Plate({ p, tag, right }: { p: HudPlayer; tag: string; right?: boolean }) {
  return (
    <div className={cn('w-[min(300px,38vw)]', right && 'text-right')}>
      <div className={cn('mb-1 flex items-center gap-2', right && 'flex-row-reverse')}>
        <span className="font-display rounded px-1.5 text-sm font-black" style={{ background: p.color }}>{tag}</span>
        <Gem id={p.elements[0]} size={26} /><Gem id={p.elements[1]} size={22} />
        <span className="truncate text-xs text-violet-100/80">{el(p.elements[0]).name} · {el(p.elements[1]).name}</span>
      </div>
      <Bar v={p.hp} max={p.maxHp} h="h-4" color="linear-gradient(#ff7a6a,#c01830)" label={`${Math.ceil(Math.max(0, p.hp))} / ${Math.round(p.maxHp)}${p.shield > 0 ? `  🛡${Math.round(p.shield)}` : ''}`} />
      <div className="mt-1"><Bar v={p.mana} max={p.maxMana} color="linear-gradient(#6ac8ff,#2050d0)" label={`${Math.floor(p.mana)}`} /></div>
      <div className="mt-1"><Bar v={p.ult} max={100} h="h-1.5" color={p.ult >= 100 ? '#ffe566' : '#b06aff'} /></div>
      <div className={cn('mt-1 flex h-4 gap-1', right && 'justify-end')}>
        {p.statuses.map((s) => <span key={s} className="rounded px-1 text-[10px] font-bold text-black uppercase" style={{ background: STATUS_COLOR[s] }}>{s}</span>)}
      </div>
    </div>
  );
}

function Abilities({ p, keys, compact }: { p: HudPlayer; keys: Bindings; compact?: boolean }) {
  const slots = ['primary', 'secondary', 'fusion', 'special', 'ultimate'] as const;
  const size = compact ? 'w-[clamp(36px,6.2vw,58px)] h-[clamp(36px,6.2vw,58px)]' : 'w-16 h-16';
  return (
    <div className="flex items-end gap-1.5">
      {slots.map((s) => {
        const sp = p.spells[s], d = el(sp.element), [cd, max] = p.cds[s];
        const noMana = p.mana < sp.mana, locked = s === 'ultimate' && p.ult < 100;
        const ready = cd <= 0 && !noMana && !locked;
        const unknown = s === 'fusion' && !p.fusionKnown && !d.id.startsWith('unstable');
        return (
          <div key={s} className="flex flex-col items-center">
            <div className={cn('relative overflow-hidden rounded-lg border-2 bg-black/70', size, ready && (s === 'fusion' || s === 'ultimate') && 'ready-glow')}
              style={{ borderColor: ready ? d.color : '#3a3458', color: d.color }} title={sp.name}>
              <div className="flex h-full items-center justify-center text-[clamp(16px,2.6vw,28px)]" style={{ background: `radial-gradient(circle, ${d.color}55, transparent 70%)`, opacity: ready ? 1 : 0.4 }}>{unknown ? '❔' : s === 'fusion' ? <span>{d.icon}</span> : d.icon}</div>
              {cd > 0 && <><div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${(cd / max) * 100}%` }} /><span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white">{cd > 0.95 ? Math.ceil(cd) : ''}</span></>}
              {locked && <span className="absolute inset-0 flex items-center justify-center text-xs font-black text-white">{Math.floor(p.ult)}%</span>}
              <span className="absolute top-0 left-0 rounded-br bg-black/85 px-1 text-[10px] font-black text-white">{keyLabel(keys[s])}</span>
              <span className={cn('absolute right-0 bottom-0 px-0.5 text-[9px]', noMana ? 'text-red-400' : 'text-sky-200')}>{sp.mana}</span>
              {p.charge > 0 && (s === 'primary' || s === 'secondary') && <div className="absolute top-0 right-0 bottom-0 w-1.5 bg-black/60"><div className="absolute bottom-0 w-full bg-amber-300" style={{ height: `${p.charge * 100}%` }} /></div>}
            </div>
            <span className={cn('mt-0.5 max-w-16 truncate text-[9px] text-white/80', compact && 'hidden xl:block')}>{unknown ? '??? Fuse!' : sp.name}</span>
          </div>
        );
      })}
      <div className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-black/70 text-[10px] font-black">
        <div className="absolute inset-x-0 bottom-0 bg-white/25" style={{ height: `${(p.cds.dodge[0] / p.cds.dodge[1]) * 100}%` }} />
        <span className="relative">{keyLabel(keys.dodge)}⤳</span>
      </div>
    </div>
  );
}

function Discovery({ id }: { id: string }) {
  const d = el(id);
  const [a, b] = d.parents!;
  return (
    <div className="discovery pointer-events-none absolute inset-x-0 top-[22%] flex flex-col items-center py-4" style={{ background: `linear-gradient(90deg, transparent, ${d.color}44 25%, #05020fee 50%, ${d.color}44 75%, transparent)` }}>
      <p className="font-display text-xs tracking-[0.5em] text-amber-200">NEW ELEMENT DISCOVERED</p>
      <div className="relative my-2 flex h-20 w-80 items-center justify-center">
        <span className="disc-a absolute"><Gem id={a} size={48} /></span>
        <span className="disc-b absolute"><Gem id={b} size={48} /></span>
        <span className="disc-c absolute"><Gem id={id} size={76} /></span>
      </div>
      <h2 className="font-display text-4xl font-black" style={{ color: d.color, textShadow: `0 0 24px ${d.color}` }}>{d.name.toUpperCase()}</h2>
      <p className="text-sm">{el(a).name} + {el(b).name} · Generation {d.gen}</p>
      <p className="text-xs text-violet-200/80">Added to your Codex and loadouts</p>
    </div>
  );
}

export function Hud({ session, onExit, onRematch }: { session: Session | null; onExit: () => void; onRematch: () => void }) {
  const hud = useHud((s) => s.hud);
  const bindings = useStore((s) => s.settings.bindings);
  const profile = useStore((s) => s.profile);
  const [paused, setPaused] = useState(false);
  const [disc, setDisc] = useState<{ id: string; key: number } | null>(null);
  const [ann, setAnn] = useState<{ text: string; key: number } | null>(null);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && session && session.phase !== 'over') {
        session.paused = !session.paused;
        setPaused(session.paused);
      }
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [session]);

  const dk = hud?.discovery?.key, ak = hud?.announce?.key;
  useEffect(() => {
    if (!dk) return;
    setDisc(useHud.getState().hud?.discovery ?? null);
    const t = setTimeout(() => setDisc(null), 3600);
    return () => clearTimeout(t);
  }, [dk]);
  useEffect(() => {
    if (!ak) return;
    setAnn(useHud.getState().hud?.announce ?? null);
    const t = setTimeout(() => setAnn(null), 2100);
    return () => clearTimeout(t);
  }, [ak]);

  if (!hud || !session) return null;
  const pvp = hud.mode === 'pvp';
  const [p1, p2] = hud.players;
  const resume = () => { session.paused = false; setPaused(false); };

  return (
    <div className="pointer-events-none absolute inset-0 text-white select-none">
      <div className="absolute top-3 left-3"><Plate p={p1} tag={pvp ? 'P1' : `Lv ${profile.level}`} />
        {!pvp && <div className="mt-1 w-[min(220px,30vw)]"><Bar v={profile.xp} max={xpForLevel(profile.level)} h="h-3" color="#8b5cf6" label={`XP ${profile.xp} / ${xpForLevel(profile.level)}`} /></div>}
      </div>
      {pvp && p2 && <div className="absolute top-3 right-3"><Plate p={p2} tag="P2" right /></div>}

      <div className="absolute top-2 left-1/2 flex -translate-x-1/2 flex-col items-center text-center">
        {hud.timer !== null && <div className="font-display text-3xl font-black tabular-nums" style={{ textShadow: '0 2px 8px #000' }}>{pvp || hud.mode === 'challenge' ? Math.ceil(hud.timer) : hud.timer.toFixed(0)}</div>}
        {pvp ? (
          <div className="flex items-center gap-3">
            {[0, 1].map((i) => (
              <div key={i} className={cn('flex gap-1', i === 0 && 'flex-row-reverse', i === 1 && 'order-3')}>
                {Array.from({ length: Math.ceil(hud.bestOf / 2) }, (_, k) => <span key={k} className="h-3 w-3 rotate-45 border border-white/60" style={{ background: k < hud.scores[i] ? (i ? '#ff3b52' : '#2f7bff') : 'transparent' }} />)}
              </div>
            ))}
            <span className="font-display order-2 text-xs">{hud.objective} · BO{hud.bestOf}</span>
          </div>
        ) : (
          <div className="mt-0 max-w-[34vw]">
            <div className="font-display text-base font-bold" style={{ textShadow: '0 2px 6px #000' }}>{hud.objective}</div>
            {hud.sub && <div className="text-[11px] text-violet-100/80" style={{ textShadow: '0 1px 4px #000' }}>{hud.sub}</div>}
          </div>
        )}
      </div>

      {hud.boss && (
        <div className="absolute top-[112px] left-1/2 w-[min(520px,44vw)] -translate-x-1/2 text-center">
          <div className="font-display text-sm font-bold" style={{ color: hud.boss.color, textShadow: '0 1px 4px #000' }}>{hud.boss.name}</div>
          <Bar v={hud.boss.hp} max={hud.boss.max} h="h-3" color={hud.boss.color} />
          <div className="relative -mt-3 h-3"><span className="absolute left-1/3 h-full w-0.5 bg-white/70" /><span className="absolute left-2/3 h-full w-0.5 bg-white/70" /></div>
        </div>
      )}

      {pvp && p2 ? (
        <>
          <div className="absolute bottom-3 left-3"><Abilities p={p1} keys={bindings[0]} compact /></div>
          <div className="absolute right-3 bottom-3"><Abilities p={p2} keys={bindings[1]} compact /></div>
        </>
      ) : <div className="absolute bottom-3 left-1/2 -translate-x-1/2"><Abilities p={p1} keys={bindings[0]} /></div>}

      <button className="pointer-events-auto absolute right-2 bottom-[96px] cursor-pointer rounded border border-white/20 bg-black/50 px-2 py-1 text-xs" onClick={() => { session.paused = true; setPaused(true); }}>⏸ Esc</button>

      {hud.phase === 'countdown' && <div key={hud.countdown} className="pop font-display absolute inset-0 flex items-center justify-center text-8xl font-black text-amber-200" style={{ textShadow: '0 0 30px #f59e0b' }}>{hud.countdown || 'FIGHT!'}</div>}
      {ann && <div key={ann.key} className="announce font-display absolute inset-x-0 top-[34%] text-center text-4xl font-black tracking-widest text-amber-100" style={{ textShadow: '0 0 18px #a855f7, 0 3px 8px #000' }}>{ann.text}</div>}
      {disc && <Discovery key={disc.key} id={disc.id} />}

      {hud.rewards && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/65">
          <h2 className="font-display text-3xl font-black text-amber-200">Choose a Boon</h2>
          <div className="flex flex-wrap justify-center gap-3">
            {hud.rewards.map((r) => (
              <button key={r.id} onClick={() => session.chooseReward(r.id)} className="w-44 cursor-pointer rounded-xl border border-amber-300/40 bg-[#140c2a] p-4 transition hover:-translate-y-1 hover:border-amber-200">
                <div className="text-4xl">{r.icon}</div><div className="font-display mt-1 font-bold">{r.name}</div><div className="text-xs text-violet-200/80">{r.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {hud.result && (
        <div className="result pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/45">
          <Panel className="w-80 text-center">
            <h2 className={cn('font-display mb-2 text-3xl font-black', hud.result.win ? 'text-amber-200' : 'text-red-300')}>{hud.result.title}</h2>
            {hud.result.lines.map((l) => <p key={l} className="text-sm text-violet-100">{l}</p>)}
            <div className="mt-4 flex justify-center gap-2">
              <Btn variant="primary" onClick={onRematch}>{pvp ? 'Rematch' : 'Play Again'}</Btn>
              <Btn onClick={onExit}>Main Menu</Btn>
            </div>
          </Panel>
        </div>
      )}

      {paused && !hud.result && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/65">
          <Panel className="w-80 text-center">
            <h2 className="font-display mb-3 text-2xl font-black text-amber-200">PAUSED</h2>
            <div className="mb-3 text-left text-xs text-violet-200/80">
              {hud.players.map((p, i) => (
                <div key={i} className="mb-1">
                  <b style={{ color: p.color }}>{pvp ? `Player ${i + 1}` : 'Your spells'}</b>
                  {(['primary', 'secondary', 'fusion', 'special', 'ultimate'] as const).map((s) => <div key={s} className="flex justify-between"><span>{keyLabel(bindings[i][s])} · {s}</span><span>{s === 'fusion' && !p.fusionKnown && !p.fusion.startsWith('unstable') ? '???' : p.spells[s].name}</span></div>)}
                </div>
              ))}
              <p className="mt-1">Hold attack to charge. Dodge grants brief invulnerability.</p>
            </div>
            <div className="flex justify-center gap-2">
              <Btn variant="primary" onClick={resume}>Resume</Btn>
              <Btn onClick={onRematch}>Restart</Btn>
              <Btn variant="danger" onClick={onExit}>Quit</Btn>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
