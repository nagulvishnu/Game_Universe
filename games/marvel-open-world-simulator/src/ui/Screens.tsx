import { useEffect, useRef, useState } from 'react';
import { useGame, useUI } from '../game/store';
import { GENERIC_STATS, HEROES, HERO_IDS, MAX_LEVEL, upgradeSummary, xpForLevel, maxHpOf, maxEnergyOf, type HeroId } from '../game/heroData';
import { DISTRICTS, keyLabel, UG } from '../game/config';
import { ScreenFrame } from './Menu';
import { AbilityIcon } from './icons';
import { HeroPreviewRenderer, getEngine } from './portraits';
import { back, resume, inGame } from './nav';
import { roadCenter } from '../game/world/city';

function Pips({ n, max, color }: { n: number; max: number; color: string }) {
  return <div className="flex gap-1">{Array.from({ length: max }).map((_, i) => <div key={i} className="w-3 h-3 skew-x-[-20deg] border border-white/30" style={{ background: i < n ? color : 'rgba(0,0,0,.4)' }} />)}</div>;
}
function Stars({ n, max = 5 }: { n: number; max?: number }) {
  return <div className="flex gap-0.5">{Array.from({ length: max }).map((_, i) => <span key={i} className="text-sm leading-none text-amber-300">★</span>)}<span className="text-sm text-slate-400">{n}</span></div>;
}
function HeroTabs({ value, onChange }: { value: HeroId; onChange: (h: HeroId) => void }) {
  const portraits = useUI((s) => s.portraits);
  return <div className="flex gap-2 mb-4 flex-wrap">{HERO_IDS.map((id) => <button key={id} onClick={() => onChange(id)} className="flex items-center gap-2 pr-4 cut-sm panel transition-all" style={{ borderColor: value === id ? HEROES[id].color : undefined, background: value === id ? HEROES[id].color + '33' : undefined }}><img src={portraits[id]} className="w-10 h-10 object-cover" /><span className="title-font text-lg">{HEROES[id].name}</span></button>)}</div>;
}

export function HeroSelect() {
  const heroes = useGame((s) => s.heroes); const selected = useGame((s) => s.selected); const portraits = useUI((s) => s.portraits); const go = useUI((s) => s.go);
  const [sel, setSel] = useState<HeroId>(selected); const holder = useRef<HTMLDivElement>(null); const prev = useRef<HeroPreviewRenderer | null>(null);
  const e = getEngine(); const live = inGame();
  useEffect(() => { const p = new HeroPreviewRenderer(holder.current!); prev.current = p; p.set(sel); return () => { p.dispose(); prev.current = null; }; }, []);
  useEffect(() => { prev.current?.set(sel); }, [sel]);
  useEffect(() => { const k = (ev: KeyboardEvent) => { const m = /^Digit([1-7])$/.exec(ev.code); if (m) setSel(HERO_IDS[+m[1] - 1] ?? sel); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const h = HEROES[sel]; const hs = heroes[sel]; const rt = e?.rt[sel];
  const choose = () => { if (live && e) { e.switchHero(sel); resume(); } else { useGame.getState().select(sel); useUI.getState().toast(`${h.name} will be your starting hero`, h.color); back(); } };
  return (
    <ScreenFrame title="HERO SELECT" sub={live ? 'Press 1–7 to preview • Switching never resets the world' : 'Choose your starting hero'} wide>
      <div className="grid grid-cols-[230px_1fr_380px] gap-5 min-h-[520px]">
        <div className="flex flex-col gap-2">
          {HERO_IDS.map((id, i) => { const r = e?.rt[id]; const hp = r ? r.hp / r.maxHp : 1; const h = HEROES[id]; return (
            <button key={id} onClick={() => setSel(id)} className="relative w-full flex items-center gap-3 card px-3 py-2.5 text-left anim-pop" style={{ border: `1px solid ${sel === id ? h.color : 'rgba(255,255,255,.08)'}`, boxShadow: sel === id ? `0 0 20px ${h.color}44` : undefined, animationDelay: `${0.1 + i * 0.06}s` }}>
              <img src={portraits[id]} className={`w-12 h-12 object-cover rounded-sm ${r?.dead ? 'grayscale brightness-60' : ''}`} style={{ filter: sel === id ? `drop-shadow(0 0 10px ${h.color}aa)` : undefined }} />
              <div className="flex-1 min-w-0">
                <div className="title-font text-lg leading-none flex items-center gap-2"><span className="kbd !min-w-[16px] !px-1 !py-0 text-[11px] !leading-none">{i + 1}</span>{h.name}</div>
                <div className="text-[11px] text-slate-300 mt-0.5">LV {heroes[id].level} · {upgradeSummary(id, heroes[id])} upg</div>
                <div className="mt-1"><Stars n={heroes[id].level} /></div>
                <div className="h-1.5 bg-black/60 mt-1"><div className="h-full" style={{ width: `${hp * 100}%`, background: r?.dead ? '#555' : '#4ade80' }} /></div>
              </div>
              {selected === id && <span className="text-[10px] text-amber-300 font-bold">ACTIVE</span>}
            </button>); })}
        </div>
        <div className="relative rounded overflow-hidden" style={{ background: `radial-gradient(circle at 50% 60%, ${h.color}44, transparent 70%)` }}>
          <div ref={holder} className="absolute inset-0" />
          <div className="absolute left-3 top-2 title-font text-5xl text-white/90" style={{ textShadow: `0 0 20px ${h.color}` }}>{h.name.toUpperCase()}</div>
          <div className="absolute left-3 top-[58px] text-sky-200 tracking-widest text-sm font-bold uppercase">{h.alias} · {h.role}</div>
          <div className="absolute left-3 bottom-2 text-slate-300 italic">“{h.tagline}”</div>
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="stat-card anim-pop"><div className="stat-label">HEALTH</div><div className="stat-value text-emerald-400">{rt ? Math.ceil(rt.hp) : maxHpOf(sel, hs)} / {maxHpOf(sel, hs)}</div></div>
            <div className="stat-card anim-pop"><div className="stat-label">ENERGY</div><div className="stat-value text-sky-300">{rt ? Math.ceil(rt.energy) : maxEnergyOf(sel, hs)} / {maxEnergyOf(sel, hs)}</div></div>
            <div className="stat-card anim-pop"><div className="stat-label">LEVEL</div><div className="stat-value text-amber-300">{hs.level}{hs.level >= MAX_LEVEL ? ' MAX' : ''}</div><div className="h-1.5 bg-black/60 mt-1"><div className="h-full bg-amber-300" style={{ width: `${hs.level >= MAX_LEVEL ? 100 : (hs.xp / xpForLevel(hs.level)) * 100}%` }} /></div></div>
            <div className="stat-card anim-pop"><div className="stat-label">UPGRADES · SKILL PTS</div><div className="stat-value text-fuchsia-300">{upgradeSummary(sel, hs)} · {hs.sp}</div></div>
          </div>
          <div className="card mt-3 p-3 overflow-auto pr-1" style={{ maxHeight: 300 }}>
            {h.abilities.map((a) => <div key={a.slot} className="card flex gap-2.5 items-start py-2.5 border-b border-white/5 last:border-b-0 first:pt-0"><div className="w-9 h-9 shrink-0 flex items-center justify-center rounded-lg" style={{ background: h.color + '44', border: `1px solid ${h.color}88` }}><AbilityIcon name={a.icon} size={20} /></div><div className="leading-tight"><div className="font-bold text-[15px] flex items-center gap-2"><span className="kbd">{a.slot === 'G' ? 'G' : a.slot}</span>{a.name}</div><div className="text-[12.5px] text-slate-300 mt-0.5">{a.desc}</div></div></div>)}
          </div>
          <div className="flex gap-2 mt-4">
            <button className="btn gold flex-1 anim-pop" style={{ animationDelay: '0.15s' }} onClick={choose} disabled={!!rt?.dead && live}>{live ? (sel === selected ? 'RESUME AS ' : 'SWITCH TO ') + h.name.toUpperCase() : 'SELECT ' + h.name.toUpperCase()}</button>
            <button className="btn anim-pop" style={{ animationDelay: '0.2s' }} onClick={() => go('skills')}>SKILLS</button>
          </div>
        </div>
      </div>
    </ScreenFrame>
  );
}

export function SkillTree() {
  const heroes = useGame((s) => s.heroes); const selected = useGame((s) => s.selected); const [hid, setHid] = useState<HeroId>(selected); const spend = useGame((s) => s.spendNode);
  const h = HEROES[hid]; const hs = heroes[hid]; const branches = Array.from(new Set(h.tree.map((n) => n.branch)));
  return (
    <ScreenFrame title="SKILL TREES" sub="Level up to earn skill points — each hero progresses independently" wide right={<div className="title-font text-3xl text-fuchsia-300">{hs.sp} SP</div>}>
      <HeroTabs value={hid} onChange={setHid} />
      <div className="flex items-center gap-4 mb-3"><div className="title-font text-3xl" style={{ color: h.color }}>{h.name}</div><div className="text-slate-300">Level <b className="text-amber-300">{hs.level}</b> · XP {hs.xp}/{hs.level >= MAX_LEVEL ? '—' : xpForLevel(hs.level)}</div></div>
      <div className="grid md:grid-cols-2 gap-5">
        {branches.map((b) => (
          <div key={b} className="card p-4" style={{ border: `1px solid ${h.color}22`, boxShadow: '0 6px 24px rgba(0,0,0,.35)' }}><div className="title-font text-2xl tracking-widest mb-3 flex items-center gap-3" style={{ color: h.color }}><span className="w-1 h-6 rounded-full" style={{ background: h.color }} /><span>{b.toUpperCase()}</span></div>
            <div className="space-y-2">{h.tree.filter((n) => n.branch === b).map((n) => { const r = hs.tree[n.id] || 0; const can = r < n.max && hs.sp >= n.cost; return (
              <div key={n.id} className="card flex items-center gap-3 px-4 py-3" style={{ boxShadow: r > 0 ? `0 0 18px ${h.color}44` : undefined }}>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-lg flex items-center gap-2"><span style={{ color: h.color }} className="w-2 h-2 shrink-0 rounded-full" />{n.name}{n.perk && <span className="chip golden">NEW ABILITY</span>}</div>
                  <div className="text-[13px] text-slate-300 mt-0.5">{n.desc}</div>
                  <div className="mt-2"><Pips n={r} max={n.max} color={h.color} /></div>
                </div>
                <button className="btn gold !text-base anim-pop" disabled={!can} onClick={() => { if (spend(hid, n.id)) { getEngine()?.syncStats(hid); getEngine()?.audio.play('pickup', null, 0.6); } }}>{r >= n.max ? 'MAX' : `${n.cost} SP`}</button>
              </div>); })}</div>
          </div>))}
      </div>
    </ScreenFrame>
  );
}

export function Shop() {
  const heroes = useGame((s) => s.heroes); const cash = useGame((s) => s.currency); const selected = useGame((s) => s.selected); const buy = useGame((s) => s.buyStat);
  const [hid, setHid] = useState<HeroId>(selected); const h = HEROES[hid]; const hs = heroes[hid]; const e = getEngine();
  const service = (cost: number, fn: () => void, msg: string) => { if (useGame.getState().currency < cost) { useUI.getState().toast('Not enough cash', '#ff6b4a'); return; } useGame.getState().addCash(-cost); fn(); useUI.getState().toast(msg, '#7ee06a'); e?.audio.play('pickup', null, 0.7); };
  return (
    <ScreenFrame title="UPGRADE SHOP" sub="Spend cash on permanent hero upgrades" wide right={<div className="title-font text-4xl text-amber-300">$ {cash}</div>}>
      <HeroTabs value={hid} onChange={setHid} />
      <div className="grid md:grid-cols-2 gap-3">
        {GENERIC_STATS.map((s) => { const r = hs.stats[s.key] || 0; const cost = s.base * (r + 1); return (
          <div key={s.key} className="card flex items-center gap-3 px-4 py-3 anim-pop" style={{ animationDelay: '0.1s' }}><div className="flex-1 min-w-0"><div className="font-bold text-lg">{s.name}</div><div className="text-[13px] text-slate-300 mt-0.5">{s.desc}</div><div className="mt-1.5"><Pips n={r} max={s.max} color={h.color} /></div></div>
            <button className="btn gold !text-base anim-pop" style={{ animationDelay: '0.15s' }} disabled={r >= s.max || cash < cost} onClick={() => { if (buy(hid, s.key)) { e?.syncStats(hid); e?.audio.play('pickup', null, 0.6); } }}>{r >= s.max ? 'MAX' : `$${cost}`}</button></div>); })}
      </div>
      <div className="title-font text-2xl text-sky-300 mt-5 mb-2 flex items-center gap-3">FIELD SERVICES</div>
      <div className="grid md:grid-cols-3 gap-3">
        <div className="card flex flex-col px-4 py-3 gap-2 anim-pop" style={{ animationDelay: '0.3s' }}><div className="title-font text-lg">Repair &amp; Recharge</div><div className="text-[13px] text-slate-300">Fully restore health and energy of all active heroes.</div><button className="btn !mt-auto" onClick={() => service(150, () => { if (e) for (const id of HERO_IDS) if (!e.rt[id].dead) { e.rt[id].hp = e.rt[id].maxHp; e.rt[id].energy = e.rt[id].maxEnergy; } }, 'All heroes restored')}>$150</button></div>
        <div className="card flex flex-col px-4 py-3 gap-2 anim-pop" style={{ animationDelay: '0.35s' }}><div className="title-font text-lg">Emergency Revive</div><div className="text-[13px] text-slate-300">Instantly revive every downed hero at 60% health.</div><button className="btn !mt-auto" onClick={() => service(300, () => { if (e) for (const id of HERO_IDS) if (e.rt[id].dead) { e.rt[id].dead = false; e.rt[id].hp = e.rt[id].maxHp * 0.6; } }, 'Heroes revived')}>$300</button></div>
        <div className="card flex flex-col px-4 py-3 gap-2 anim-pop" style={{ animationDelay: '0.4s' }}><div className="title-font text-lg">Ultimate Charge</div><div className="text-[13px] text-slate-300">Fill the ultimate meter of the active hero.</div><button className="btn !mt-auto" onClick={() => service(250, () => { if (e) e.rt[e.heroId].ult = 100; }, 'Ultimate charged')}>$250</button></div>
      </div>
    </ScreenFrame>
  );
}

const TYPE_GROUPS: Record<string, (t: string) => boolean> = {
  All: () => true, Story: (t) => !t.includes('Trial') && !t.includes('Boss') && !t.includes('Challenge'), Bosses: (t) => t.includes('Boss'), 'Hero Trials': (t) => t.includes('Trial'), Challenges: (t) => t.includes('Challenge'),
};
export function snapRoad(x: number, z: number): [number, number] { const gz = Math.max(0, Math.min(13, Math.round((z + 720 - 9) / 90))); return [x, roadCenter(gz) + 2]; }
export function Missions() {
  const completed = useGame((s) => s.completed); const [tab, setTab] = useState('All'); const e = getEngine(); const sys = e?.missions; const active = sys?.active;
  useGame((s) => s.completed.length);
  if (!sys) return null;
  const travel = (d: typeof sys.defs[number]) => { if (d.district === 'underground') { const h = e!.city.hatches[0]; e!.fastTravel(h.pos.x, h.pos.z + 4); } else { const [x, z] = snapRoad(d.pos.x, d.pos.z); e!.fastTravel(x + 6, z); } resume(); };
  return (
    <ScreenFrame title="MISSIONS" sub={`${completed.length}/${sys.defs.length} completed • All heroes can attempt any mission`} wide right={active ? <button className="btn red" onClick={() => { sys.abort(); useUI.getState().go('missions'); }}>ABANDON ACTIVE</button> : null}>
      <div className="tabs mb-3">{Object.keys(TYPE_GROUPS).map((k) => <button key={k} className="tab" aria-pressed={tab === k} onClick={() => setTab(k)}>{k}</button>)}</div>
      <div className="grid md:grid-cols-2 gap-3">
        {sys.defs.filter((d) => TYPE_GROUPS[tab](d.type)).map((d) => { const st = sys.status(d); const on = active?.def.id === d.id; const isBoss = d.type.includes('Boss'); return (
          <div key={d.id} className="card flex flex-col gap-1.5 px-4 py-3 anim-pop" style={{ border: `1px solid ${on ? '#facc15' : st === 'completed' ? '#4ade8044' : isBoss ? '#ff4a4a55' : 'rgba(255,255,255,.08)'}`, boxShadow: on ? '0 0 22px rgba(250,204,21,.45)' : isBoss ? '0 0 14px rgba(239,45,58,.35)' : undefined, opacity: st === 'locked' ? 0.55 : 1, animationDelay: '0.1s' }}>
            <div className="flex items-center gap-2">
              <div className="title-font text-2xl leading-none" style={{ color: on ? '#facc15' : '#fff', textShadow: on ? '0 0 12px #facc15' : undefined }}>{d.name}</div>
              <span className="chip" style={{ background: DISTRICTS[d.district].color + '33', color: DISTRICTS[d.district].color }}>{DISTRICTS[d.district].name}</span>
              {d.hero && <span className="chip" style={{ background: HEROES[d.hero].color + '33', color: HEROES[d.hero].color }}>{HEROES[d.hero].name}</span>}
              <span className="ml-auto chip" style={{ background: st === 'completed' ? 'rgba(74,222,128,.15)' : st === 'locked' ? 'rgba(248,113,113,.12)' : isBoss ? 'rgba(239,45,58,.15)' : undefined, color: st === 'completed' ? '#4ade80' : st === 'locked' ? '#f87171' : isBoss ? '#ff4a4a' : '#facc15' }}>{st === 'locked' ? `LOCKED (${d.requires})` : st.toUpperCase()}</span>
            </div>
            <div className="text-[11px] text-sky-300 font-bold tracking-widest uppercase">{d.type}{d.time ? ` · ${d.time}s time limit` : ''}</div>
            <div className="text-[14px] text-slate-200 leading-snug">{d.desc}</div>
            <div className="flex items-center gap-3 text-sm mt-2">
              <span className="text-emerald-300 font-bold">+{d.reward.xp} XP</span>
              <span className="text-amber-300 font-bold">${d.reward.cash}</span>
              {d.reward.sp ? <span className="text-fuchsia-300 font-bold">+{d.reward.sp} SP</span> : null}
              {d.reward.item ? <span className="text-fuchsia-200 font-bold">★ {d.reward.item}</span> : null}
              <div className="ml-auto flex gap-2">
                <button className="btn ghost !text-sm" onClick={() => travel(d)}>TRAVEL</button>
                <button className="btn gold !text-sm anim-pop" style={{ animationDelay: '0.05s' }} disabled={st === 'locked'} onClick={() => { if (on) resume(); else if (sys.start(d.id)) resume(); }}>{on ? 'ACTIVE' : st === 'completed' ? 'REPLAY' : 'START'}</button>
              </div>
            </div>
          </div>); })}
      </div>
    </ScreenFrame>
  );
}
void keyLabel; void UG;
