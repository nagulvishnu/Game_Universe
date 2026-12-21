import { useState } from 'react';
import { useHud, ref, hud } from '../game/store';
import {
  ENVS, RESOURCES, MAX_UNIVERSES, PLANETS_PER_UNIVERSE, MAX_PLANETS,
  type EnvId, type ResourceId,
} from '../game/cosmos';
import { loadSpecies, type Spark } from '../game/species';
import { Icon } from './icons';

/**
 * Throne-side creation flow: ignite a universe, then shape a planet inside it —
 * environment, resources and 1–3 of your created species.
 */
export function CosmosWizard() {
  const open = useHud((s) => s.cosmosWizard);
  const rev = useHud((s) => s.cosmosRev);
  const [step, setStep] = useState<'universe' | 'planet'>('universe');
  const [uname, setUname] = useState('');
  const [targetU, setTargetU] = useState<string | null>(null);
  const [pname, setPname] = useState('');
  const [env, setEnv] = useState<EnvId>('verdant');
  const [res, setRes] = useState<ResourceId[]>([]);
  const [spids, setSpids] = useState<string[]>([]);

  const g = ref.game;
  if (!open || !g) return null;
  const st = g.cosmos;
  const species = loadSpecies();
  const universes = st.universes;
  const full = st.planets.length >= MAX_PLANETS;

  const close = () => { hud.set({ cosmosWizard: false }); setStep('universe'); setTargetU(null); setSpids([]); setRes([]); setPname(''); setUname(''); };
  const toggleRes = (id: ResourceId) => setRes((r) => (r.includes(id) ? r.filter((x) => x !== id) : r.length >= 4 ? r : [...r, id]));
  const toggleSp = (id: string) => setSpids((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 3 ? s : [...s, id]));

  const selectedSpecies = species.filter((s) => spids.includes(s.id));
  const spark: Spark = selectedSpecies.length && selectedSpecies.filter((s) => s.spark === 'arcane').length * 2 > selectedSpecies.length ? 'arcane' : 'intellect';

  const doCreateUniverse = () => {
    const u = g.cosmosCreateUniverse(uname);
    if (u) { setTargetU(u.id); setStep('planet'); setUname(''); }
  };
  const doCreatePlanet = () => {
    if (!targetU || spids.length < 1) return;
    const def = g.cosmosCreatePlanet(targetU, { name: pname, env, resources: res, speciesIds: spids, spark });
    if (def) close();
  };

  const card = 'rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-left transition hover:bg-white/[0.1]';
  const chipOn = 'rounded-full px-3 py-1.5 text-[11px] font-bold tracking-wider border transition';

  return (
    <div className="pointer-events-auto absolute inset-0 z-[70] grid place-items-center p-4" style={{ background: 'radial-gradient(ellipse at 50% 40%, rgba(24,30,70,0.6), rgba(2,3,10,0.92) 70%)', backdropFilter: 'blur(6px)' }} role="dialog" aria-modal="true" aria-label="Cosmos creator">
      <div className="anim-up glass w-[min(720px,96vw)] max-h-[92vh] overflow-y-auto rounded-3xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="tiny-label" style={{ letterSpacing: '0.4em' }}>FROM THE VOID THRONE</div>
            <h2 className="display mt-0.5 text-[28px] font-black text-white" style={{ textShadow: '0 0 24px rgba(79,216,255,0.5)' }}>
              {step === 'universe' ? 'IGNITE A UNIVERSE' : 'FORGE A PLANET'}
            </h2>
          </div>
          <button onClick={close} aria-label="Close creator" className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[12px] font-bold text-white/70 hover:bg-white/10">✕</button>
        </div>

        {/* progress */}
        <div className="mt-3 flex items-center gap-2 text-[10px] font-black tracking-[0.3em] text-white/50">
          <span style={{ color: step === 'universe' ? '#4fd8ff' : '#7dffd0' }}>1 · UNIVERSE</span>
          <span className="h-px flex-1 bg-white/15" />
          <span style={{ color: step === 'planet' ? '#4fd8ff' : undefined }}>2 · PLANET</span>
        </div>

        {step === 'universe' && (
          <div className="mt-4">
            <p className="text-[12.5px] leading-relaxed text-white/65">
              A universe is a vessel for worlds. Ignite up to {MAX_UNIVERSES} — each holds {PLANETS_PER_UNIVERSE} planets.
              {universes.length > 0 && ` You command ${universes.length}/${MAX_UNIVERSES}.`}
            </p>
            <div className="mt-3 flex gap-2">
              <input
                value={uname} onChange={(e) => setUname(e.target.value)} maxLength={24}
                onKeyDown={(e) => { if (e.key === 'Enter' && universes.length < MAX_UNIVERSES) doCreateUniverse(); }}
                placeholder={`Universe ${universes.length + 1}`} aria-label="Universe name"
                className="flex-1 rounded-xl border border-white/15 bg-black/30 px-4 py-2.5 text-[14px] text-white placeholder:text-white/35 outline-none focus:border-[#4fd8ff]/60"
              />
              <button
                onClick={doCreateUniverse} disabled={universes.length >= MAX_UNIVERSES}
                className="display rounded-xl px-6 py-2.5 text-[13px] font-black tracking-[0.18em] text-black transition hover:scale-[1.03] disabled:opacity-40"
                style={{ background: 'linear-gradient(90deg,#a8ffd2,#43d69b)', boxShadow: '0 0 30px rgba(80,230,160,0.3)' }}
              >IGNITE</button>
            </div>
            {universes.length > 0 && (
              <div className="mt-4">
                <div className="tiny-label mb-2" style={{ letterSpacing: '0.3em' }}>EXISTING UNIVERSES</div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {universes.map((u) => {
                    const count = st.planets.filter((p) => p.universeId === u.id).length;
                    const fullU = count >= PLANETS_PER_UNIVERSE || full;
                    return (
                      <button key={u.id} className={card} onClick={() => { setTargetU(u.id); setStep('planet'); }} style={{ borderColor: `${u.color}55` }}>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-2 text-[14px] font-black text-white"><span className="h-3 w-3 rounded-full" style={{ background: u.color, boxShadow: `0 0 10px ${u.color}` }} />{u.name}</span>
                          <span className="text-[11px] font-bold text-white/50">{count}/{PLANETS_PER_UNIVERSE} worlds</span>
                        </div>
                        <div className="mt-1 text-[11px] text-white/55">{fullU ? 'Full — forge elsewhere' : 'Tap to forge a planet →'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 'planet' && (
          <div className="mt-4 space-y-4">
            {/* universe pick */}
            <div className="flex flex-wrap gap-2">
              {universes.map((u) => (
                <button key={u.id} onClick={() => setTargetU(u.id)} className={chipOn} style={targetU === u.id ? { background: `${u.color}22`, borderColor: u.color, color: u.color } : { borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.6)' }}>
                  {u.name} · {st.planets.filter((p) => p.universeId === u.id).length}/{PLANETS_PER_UNIVERSE}
                </button>
              ))}
              <button onClick={() => setStep('universe')} className={chipOn} style={{ borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.55)' }}>+ NEW UNIVERSE</button>
            </div>

            {/* name */}
            <input
              value={pname} onChange={(e) => setPname(e.target.value)} maxLength={24}
              placeholder={`World ${st.planets.length + 1}`} aria-label="Planet name"
              className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-2.5 text-[14px] text-white placeholder:text-white/35 outline-none focus:border-[#4fd8ff]/60"
            />

            {/* environment */}
            <div>
              <div className="tiny-label mb-2" style={{ letterSpacing: '0.3em' }}>ENVIRONMENT</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {ENVS.map((e) => (
                  <button key={e.id} onClick={() => setEnv(e.id)} title={e.desc}
                    className="rounded-xl border px-2 py-2.5 text-center transition"
                    style={env === e.id ? { borderColor: e.color, background: `${e.color}1f`, boxShadow: `0 0 18px ${e.color}44` } : { borderColor: 'rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.04)' }}>
                    <span className="block h-2.5 w-2.5 rounded-full mx-auto mb-1.5" style={{ background: e.color, boxShadow: `0 0 8px ${e.color}` }} />
                    <span className="block text-[12px] font-black" style={{ color: env === e.id ? e.color : 'rgba(255,255,255,0.85)' }}>{e.name}</span>
                    <span className="block text-[9.5px] text-white/45">g×{e.gravity} · {e.weather}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* resources */}
            <div>
              <div className="tiny-label mb-2" style={{ letterSpacing: '0.3em' }}>DEPOSITED RESOURCES · {res.length}/4</div>
              <div className="flex flex-wrap gap-2">
                {RESOURCES.map((r) => {
                  const on = res.includes(r.id);
                  return (
                    <button key={r.id} onClick={() => toggleRes(r.id)} title={r.desc} className={chipOn}
                      style={on ? { background: `${r.color}22`, borderColor: r.color, color: r.color } : { borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.6)' }}>
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: r.color }} />{r.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* species */}
            <div>
              <div className="tiny-label mb-2" style={{ letterSpacing: '0.3em' }}>INHABITANTS · {spids.length}/3</div>
              {species.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.03] p-4 text-center text-[12.5px] text-white/60">
                  No species yet — close this and design life in the <b className="text-[#9fe8a0]">ARCHIVE</b> tab of the God Panel first.
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {species.map((s) => {
                    const on = spids.includes(s.id);
                    return (
                      <button key={s.id} onClick={() => toggleSp(s.id)} className={card}
                        style={on ? { borderColor: '#9fe8a0', background: 'rgba(159,232,160,0.08)' } : undefined}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-[13.5px] font-black text-white">
                            <span className="h-3.5 w-3.5 rounded-md border" style={{ borderColor: on ? '#9fe8a0' : 'rgba(255,255,255,0.3)', background: on ? '#9fe8a0' : 'transparent' }} />
                            {s.name}
                          </span>
                          <span className="rounded-full px-2 py-0.5 text-[9.5px] font-black tracking-wider" style={{ background: s.spark === 'arcane' ? 'rgba(192,139,255,0.18)' : 'rgba(125,232,255,0.15)', color: s.spark === 'arcane' ? '#c08bff' : '#7de8ff' }}>
                            {s.spark.toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-white/55">
                          <span className="rounded bg-white/10 px-1.5 py-0.5">{s.body}</span>
                          <span className="rounded bg-white/10 px-1.5 py-0.5">{s.food}</span>
                          {s.traits.map((t) => <span key={t} className="rounded bg-white/10 px-1.5 py-0.5">{t}</span>)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {spids.length > 0 && (
                <div className="mt-2 text-[11px] text-white/55">
                  Origin spark: <b style={{ color: spark === 'arcane' ? '#c08bff' : '#7de8ff' }}>{spark.toUpperCase()}</b> (majority of the chosen species)
                </div>
              )}
            </div>

            {/* create */}
            <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
              <button onClick={() => setStep('universe')} className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[12px] font-bold text-white/70 hover:bg-white/10">← BACK</button>
              <button
                onClick={doCreatePlanet} disabled={!targetU || spids.length < 1 || full}
                className="display rounded-xl px-7 py-2.5 text-[13px] font-black tracking-[0.18em] text-black transition hover:scale-[1.03] disabled:opacity-40"
                style={{ background: 'linear-gradient(90deg,#9be8ff,#4fc3f7)', boxShadow: '0 0 30px rgba(79,195,247,0.35)' }}
              >CREATE PLANET</button>
            </div>
            {full && <div className="text-right text-[11px] font-bold text-[#ff8a5c]">The multiverse holds {MAX_PLANETS} worlds — annihilate one first.</div>}
            {!targetU && <div className="text-right text-[11px] text-white/50">Choose a universe above.</div>}
          </div>
        )}
        <div className="mt-4 flex items-center justify-center gap-2 text-[10px] tracking-[0.3em] text-white/40">
          <Icon name="Sparkles" size={12} /> EVERY WORLD STARTS AS NOTHING
        </div>
        <div className="hidden">{rev}</div>
      </div>
    </div>
  );
}
