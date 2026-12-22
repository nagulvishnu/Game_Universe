import { useState } from 'react';
import { useHud, ref, hud } from '../game/store';
import { eraName, maxEra, eraIndex, rulerAchieved, envOf, PLANETS_PER_UNIVERSE, MAX_UNIVERSES, MAX_PLANETS } from '../game/cosmos';
import { loadSpecies } from '../game/species';
import { Icon } from './icons';

export function FaithBar({ v }: { v: number }) {
  const col = v >= 60 ? '#ffd24d' : v >= 30 ? '#9fe8a0' : '#7de8ff';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, v)}%`, background: col, boxShadow: `0 0 8px ${col}88` }} />
    </div>
  );
}

export function PopSpark({ data }: { data: number[] }) {
  if (data.length < 2) return <span className="text-[10px] text-white/40">history forming…</span>;
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${20 - (v / max) * 18}`).join(' ');
  return (
    <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="h-5 w-full" aria-label="population history">
      <polyline points={pts} fill="none" stroke="#7dffd0" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** God Panel → Cosmos: watch, enter, manifest, annihilate — and the ruler arc. */
export function CosmosTab() {
  useHud((s) => s.cosmosRev);
  const realm = useHud((s) => s.realm);
  const omnipotence = useHud((s) => s.omnipotence);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [newU, setNewU] = useState('');
  const g = ref.game;
  if (!g) return null;
  const st = g.cosmos;
  const species = loadSpecies();

  const nameOf = (id: string) => st.planets.find((p) => p.id === id)?.name ?? '???';
  const specName = (id: string) => species.find((s) => s.id === id)?.name ?? 'unknown';

  const ruler = rulerAchieved(st);
  const faithful = st.planets.filter((p) => (st.dev[p.id]?.faith ?? 0) >= 60).length;
  const spaceAge = st.planets.some((p) => eraIndex(st.dev[p.id]?.age ?? 0, p.spark) >= maxEra(p.spark));
  const universesUsed = new Set(st.planets.map((p) => p.universeId)).size;

  const row = 'rounded-xl border border-white/12 bg-white/[0.05] p-3';
  const btn = 'rounded-full px-3.5 py-1.5 text-[11px] font-black tracking-wider transition disabled:opacity-35';

  return (
    <div className="space-y-4">
      {/* ruler arc */}
      <div className="rounded-2xl border p-3.5" style={{ borderColor: ruler ? 'rgba(255,210,77,0.55)' : 'rgba(255,255,255,0.12)', background: ruler ? 'rgba(255,210,77,0.07)' : 'rgba(255,255,255,0.03)' }}>
        <div className="flex items-center justify-between">
          <div className="tiny-label" style={{ letterSpacing: '0.3em', color: ruler ? '#ffd24d' : undefined }}>SUPREME RULER ARC</div>
          {ruler && <span className="rounded-full bg-[#ffd24d] px-2.5 py-0.5 text-[10px] font-black text-black">ACHIEVED</span>}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11.5px]">
          <span style={{ color: st.planets.length >= 3 ? '#9fe8a0' : 'rgba(255,255,255,0.5)' }}>{st.planets.length >= 3 ? '✓' : '○'} 3 living planets</span>
          <span style={{ color: universesUsed >= 2 ? '#9fe8a0' : 'rgba(255,255,255,0.5)' }}>{universesUsed >= 2 ? '✓' : '○'} 2+ universes</span>
          <span style={{ color: spaceAge ? '#9fe8a0' : 'rgba(255,255,255,0.5)' }}>{spaceAge ? '✓' : '○'} one Space/Ascendant age</span>
          <span style={{ color: faithful >= 2 ? '#9fe8a0' : 'rgba(255,255,255,0.5)' }}>{faithful >= 2 ? '✓' : '○'} Faith ≥60 on 2 worlds</span>
        </div>
        {ruler && (
          <button onClick={() => hud.set({ rulerOpen: true })} className={`${btn} mt-2.5 w-full`} style={{ background: 'linear-gradient(90deg,#ffe27a,#ff9a3a)', color: '#07080f' }}>
            CLAIM OMNIPOTENCE
          </button>
        )}
        {omnipotence && <div className="mt-2 text-center text-[11px] font-black tracking-widest" style={{ color: '#ffd24d' }}>OMNIPOTENCE ACTIVE · ALL POWERS UNRESTRICTED</div>}
      </div>

      {/* universes */}
      {st.universes.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-6 text-center">
          <Icon name="Orbit" size={26} />
          <div className="display mt-2 text-[18px] font-black text-white">NOTHING EXISTS YET</div>
          <p className="mx-auto mt-1 max-w-[340px] text-[12.5px] text-white/60">Ignite a universe from the Throne, then forge planets inside it — choosing environment, resources and your created species.</p>
          <button onClick={() => hud.set({ cosmosWizard: true })} className={`${btn} mt-3`} style={{ background: 'linear-gradient(90deg,#a8ffd2,#43d69b)', color: '#07080f' }}>OPEN CREATOR</button>
        </div>
      ) : (
        <div className="space-y-3">
          {st.universes.map((u) => {
            const planets = st.planets.filter((p) => p.universeId === u.id);
            return (
              <div key={u.id} className="rounded-2xl border p-3" style={{ borderColor: `${u.color}55`, background: `${u.color}0d` }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[15px] font-black text-white">
                    <span className="h-3 w-3 rounded-full" style={{ background: u.color, boxShadow: `0 0 10px ${u.color}` }} />{u.name}
                  </span>
                  <span className="text-[11px] font-bold text-white/50">{planets.length}/{PLANETS_PER_UNIVERSE} worlds</span>
                </div>

                {planets.map((p) => {
                  const dev = st.dev[p.id];
                  const e = envOf(p);
                  const era = dev ? eraName(dev.age, p.spark) : '—';
                  const isActive = st.activeId === p.id;
                  const finalEra = dev ? dev.era >= maxEra(p.spark) : false;
                  return (
                    <div key={p.id} className={`${row} mt-2`} style={isActive ? { borderColor: '#7dffd0', background: 'rgba(125,255,208,0.06)' } : undefined}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[14.5px] font-black text-white">
                          {p.name}
                          {isActive && <span className="rounded-full bg-[#7dffd0] px-2 py-0.5 text-[9.5px] font-black text-black">ACTIVE</span>}
                          <span className="rounded-full px-2 py-0.5 text-[9.5px] font-black" style={{ background: `${e.color}22`, color: e.color }}>{e.name.toUpperCase()}</span>
                          <span className="rounded-full px-2 py-0.5 text-[9.5px] font-black" style={{ background: p.spark === 'arcane' ? 'rgba(192,139,255,0.18)' : 'rgba(125,232,255,0.15)', color: p.spark === 'arcane' ? '#c08bff' : '#7de8ff' }}>
                            {p.spark === 'arcane' ? 'ARCANE' : 'INTELLECT'}
                          </span>
                        </span>
                        <span className="text-[11px] font-bold" style={{ color: finalEra ? '#ffd24d' : 'rgba(255,255,255,0.6)' }}>{era}</span>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-3 text-[11px] text-white/70">
                        <div>
                          <div className="mb-0.5 flex justify-between"><span>Pop</span><b className="text-white">{dev ? Math.round(dev.population) : 0}</b></div>
                          <PopSpark data={dev?.pop ?? []} />
                        </div>
                        <div>
                          <div className="mb-0.5 flex justify-between"><span>Faith</span><b style={{ color: '#ffd24d' }}>{dev ? Math.round(dev.faith) : 0}</b></div>
                          <FaithBar v={dev?.faith ?? 0} />
                        </div>
                        <div>
                          <div className="mb-0.5 flex justify-between"><span>Food</span><b>{dev ? Math.round(dev.food * 100) : 0}%</b></div>
                          <FaithBar v={(dev?.food ?? 0) * 100} />
                        </div>
                      </div>

                      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] text-white/55">
                        <span className="rounded bg-white/10 px-1.5 py-0.5">{Math.floor((dev?.age ?? 0) / 60)}m {Math.floor((dev?.age ?? 0) % 60)}s old</span>
                        {p.speciesIds.map((sid) => <span key={sid} className="rounded bg-white/10 px-1.5 py-0.5">{specName(sid)}</span>)}
                        {p.resources.map((r) => <span key={r} className="rounded bg-white/10 px-1.5 py-0.5">{r}</span>)}
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <button onClick={() => g.enterPlanet(p.id)} disabled={realm !== 'throne'} title={realm !== 'throne' ? 'Return to the Throne first' : undefined}
                          className={btn} style={{ background: 'linear-gradient(90deg,#a8ffd2,#43d69b)', color: '#07080f' }}>ENTER</button>
                        <button onClick={() => { if (isActive && realm === 'world') g.manifest(); }} disabled={!isActive || realm !== 'world'}
                          className={btn} style={{ background: 'rgba(255,226,77,0.16)', color: '#ffe24d', border: '1px solid rgba(255,226,77,0.4)' }}>MANIFEST</button>
                        {confirmId === p.id ? (
                          <>
                            <button onClick={() => { g.annihilatePlanet(p.id); setConfirmId(null); }} className={btn} style={{ background: '#ff5c5c', color: '#fff' }}>CONFIRM END</button>
                            <button onClick={() => setConfirmId(null)} className={btn} style={{ background: 'rgba(255,255,255,0.1)', color: '#dfe6ff' }}>keep it</button>
                          </>
                        ) : (
                          <button onClick={() => setConfirmId(p.id)} className={btn} style={{ background: 'rgba(255,92,92,0.14)', color: '#ff8a8a', border: '1px solid rgba(255,92,92,0.4)' }}>ANNIHILATE</button>
                        )}
                      </div>

                      {/* latest events */}
                      {dev && dev.events.length > 0 && (
                        <div className="mt-2 border-t border-white/10 pt-1.5 text-[10.5px] text-white/55">
                          {dev.events.slice(-2).map((ev, i) => (
                            <div key={i} className="truncate">· {ev.text}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {planets.length === 0 && (
                  <button onClick={() => hud.set({ cosmosWizard: true })} className={`${btn} mt-2 w-full border border-dashed`} style={{ borderColor: `${u.color}66`, color: u.color, background: 'transparent' }}>
                    + FORGE A PLANET IN {u.name.toUpperCase()}
                  </button>
                )}
                <div className="mt-2 flex justify-end">
                  <button onClick={() => { if (confirmId === `u:${u.id}`) { g.cosmosDeleteUniverse(u.id); setConfirmId(null); } else setConfirmId(`u:${u.id}`); }}
                    className="text-[10px] font-bold tracking-wider text-white/40 hover:text-[#ff8a8a]">
                    {confirmId === `u:${u.id}` ? 'CLICK AGAIN TO COLLAPSE THIS UNIVERSE' : 'COLLAPSE UNIVERSE'}
                  </button>
                </div>
              </div>
            );
          })}

          {/* new universe row */}
          {st.universes.length < MAX_UNIVERSES && st.planets.length < MAX_PLANETS && (
            <div className="flex gap-2">
              <input value={newU} onChange={(e) => setNewU(e.target.value)} maxLength={24} placeholder={`Universe ${st.universes.length + 1}`} aria-label="New universe name"
                className="flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-[13px] text-white placeholder:text-white/35 outline-none focus:border-[#4fd8ff]/60" />
              <button onClick={() => { g.cosmosCreateUniverse(newU); setNewU(''); }} className={btn} style={{ background: 'linear-gradient(90deg,#c08bff,#7d5cff)', color: '#fff' }}>IGNITE</button>
            </div>
          )}
        </div>
      )}

      {/* relations web */}
      <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5">
        <div className="tiny-label" style={{ letterSpacing: '0.3em' }}>RELATIONS WEB</div>
        {st.relations.length === 0 ? (
          <div className="mt-2 text-[12px] text-white/55">No world has met another yet. When two planets reach their final era, first contact is inevitable — friendship, trade… or war.</div>
        ) : (
          <div className="mt-2 flex flex-col gap-1.5">
            {st.relations.map((r, i) => {
              const ally = r.state === 'ally';
              return (
                <div key={i} className="rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">{nameOf(r.a)} <span className="text-white/40">↔</span> {nameOf(r.b)}</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-black" style={{ background: ally ? 'rgba(125,255,208,0.15)' : 'rgba(255,92,92,0.15)', color: ally ? '#7dffd0' : '#ff8a8a' }}>
                      {ally ? 'ALLY · TRADE' : 'ENEMY · WAR'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex gap-1.5">
                    <button onClick={() => g.cosmosDecree(r.a, r.b, 'peace')} className="rounded-full border border-[#7dffd0]/40 px-2.5 py-1 text-[10px] font-black text-[#7dffd0] hover:bg-[#7dffd0]/10">DECREE PEACE</button>
                    <button onClick={() => g.cosmosDecree(r.a, r.b, 'war')} className="rounded-full border border-[#ff8a8a]/40 px-2.5 py-1 text-[10px] font-black text-[#ff8a8a] hover:bg-[#ff8a8a]/10">DECREE WAR</button>
                    <button onClick={() => g.cosmosDecree(r.a, r.b, 'tribute')} className="rounded-full border border-[#ffd24d]/40 px-2.5 py-1 text-[10px] font-black text-[#ffd24d] hover:bg-[#ffd24d]/10">TRIBUTE +10 FAITH</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="text-center text-[10px] tracking-[0.25em] text-white/35">PLANETS {st.planets.length}/{MAX_PLANETS} · UNIVERSES {st.universes.length}/{MAX_UNIVERSES}</div>
    </div>
  );
}
