import { useState } from 'react';
import { useHud, ref, hud } from '../game/store';
import { envOf, eraName, maxEra, type PlanetDev } from '../game/cosmos';
import { loadSpecies } from '../game/species';
import { FaithBar, PopSpark } from './CosmosTab';
import { Icon } from './icons';

function condition(dev: PlanetDev | undefined): { text: string; color: string } {
  if (!dev) return { text: 'UNMEASURED — no data yet', color: '#9fb4d8' };
  if (dev.famine || dev.food < 0.4) return { text: 'FAMINE — the food source fails', color: '#ff6a5c' };
  if (dev.food < 0.6) return { text: 'HUNGER — fields run thin', color: '#ffb84d' };
  if (dev.faith >= 60) return { text: 'DEVOUT — faith burns bright', color: '#ffd24d' };
  const rising = dev.pop.length >= 2 && dev.pop[dev.pop.length - 1] >= dev.pop[dev.pop.length - 2];
  if (rising && dev.food > 0.75) return { text: 'THRIVING — population climbing', color: '#7dffd0' };
  return { text: 'STABLE — the world endures', color: '#7de8ff' };
}

/**
 * Throne-side drill-down: click a universe hologram → its worlds; click a world →
 * its development & condition; GO TO PLANET descends so you can use your powers.
 */
export function ThroneDrawer() {
  const started = useHud((s) => s.started);
  const realm = useHud((s) => s.realm);
  const paused = useHud((s) => s.paused);
  const panelOpen = useHud((s) => s.panelOpen);
  const throneU = useHud((s) => s.throneU);
  const throneP = useHud((s) => s.throneP);
  useHud((s) => s.cosmosRev);
  const [confirmKill, setConfirmKill] = useState(false);

  const g = ref.game;
  if (!started || realm !== 'throne' || paused || panelOpen || throneU === null || !g) return null;
  const st = g.cosmos;
  const u = st.universes.find((x) => x.id === throneU);
  if (!u) return null;
  const species = loadSpecies();
  const planets = st.planets.filter((p) => p.universeId === u.id);
  const planet = throneP ? planets.find((p) => p.id === throneP) ?? null : null;

  const close = () => { setConfirmKill(false); hud.set({ throneU: null, throneP: null }); };
  const shell = 'pointer-events-auto absolute right-4 top-16 bottom-6 z-30 w-[min(390px,94vw)] overflow-y-auto glass anim-up rounded-2xl p-4';
  const chip = 'rounded-full px-2 py-0.5 text-[10px] font-black tracking-wide';

  // ---------- planet detail: development & condition ----------
  if (planet) {
    const dev = st.dev[planet.id];
    const e = envOf(planet);
    const cond = condition(dev);
    const era = dev ? eraName(dev.age, planet.spark) : 'Dawn Age';
    const final = dev ? dev.era >= maxEra(planet.spark) : false;
    const isActive = st.activeId === planet.id;
    const rels = st.relations.filter((r) => r.a === planet.id || r.b === planet.id);
    const other = (id: string) => st.planets.find((p) => p.id === id)?.name ?? '???';
    return (
      <div className={shell} role="dialog" aria-label={`${planet.name} condition`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <button onClick={() => hud.set({ throneP: null, })} className="text-[11px] font-bold tracking-widest text-white/55 hover:text-white">← {u.name}</button>
            <div className="display truncate text-[24px] font-black text-white" style={{ textShadow: '0 0 18px rgba(79,216,255,0.4)' }}>{planet.name}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <span className={chip} style={{ background: `${e.color}26`, color: e.color }}>{e.name.toUpperCase()}</span>
              <span className={chip} style={{ background: planet.spark === 'arcane' ? 'rgba(192,139,255,0.18)' : 'rgba(125,232,255,0.15)', color: planet.spark === 'arcane' ? '#c08bff' : '#7de8ff' }}>{planet.spark.toUpperCase()}</span>
              {isActive && <span className={chip} style={{ background: 'rgba(125,255,208,0.15)', color: '#7dffd0' }}>ACTIVE</span>}
            </div>
          </div>
          <button onClick={close} aria-label="Close" className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70 hover:bg-white/10">✕</button>
        </div>

        {/* condition banner */}
        <div className="mt-3 rounded-xl border px-3 py-2.5" style={{ borderColor: `${cond.color}66`, background: `${cond.color}14` }}>
          <div className="tiny-label" style={{ letterSpacing: '0.3em', color: cond.color }}>CONDITION</div>
          <div className="mt-0.5 text-[13.5px] font-black" style={{ color: cond.color }}>{cond.text}</div>
        </div>

        {/* development */}
        <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.05] p-3">
          <div className="flex items-center justify-between">
            <span className="tiny-label" style={{ letterSpacing: '0.3em' }}>DEVELOPMENT</span>
            <span className="text-[12px] font-black" style={{ color: final ? '#ffd24d' : '#7de8ff' }}>{era}</span>
          </div>
          <div className="mt-2 space-y-2.5 text-[12px]">
            <div>
              <div className="flex justify-between text-white/70"><span>Age</span><b className="text-white">{Math.floor((dev?.age ?? 0) / 60)}m {Math.floor((dev?.age ?? 0) % 60)}s</b></div>
            </div>
            <div>
              <div className="flex justify-between text-white/70"><span>Population</span><b className="text-white">{Math.round(dev?.population ?? 0)}</b></div>
              <PopSpark data={dev?.pop ?? []} />
            </div>
            <div>
              <div className="flex justify-between text-white/70"><span>Food</span><b style={{ color: (dev?.food ?? 0) < 0.6 ? '#ff8a5c' : '#9fe8a0' }}>{Math.round((dev?.food ?? 0) * 100)}%</b></div>
              <FaithBar v={(dev?.food ?? 0) * 100} />
            </div>
            <div>
              <div className="flex justify-between text-white/70"><span>Faith</span><b style={{ color: '#ffd24d' }}>{Math.round(dev?.faith ?? 0)}</b></div>
              <FaithBar v={dev?.faith ?? 0} />
            </div>
          </div>
        </div>

        {/* world composition */}
        <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.05] p-3 text-[12px]">
          <div className="tiny-label" style={{ letterSpacing: '0.3em' }}>WORLD</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={chip} style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.75)' }}>g ×{e.gravity}</span>
            <span className={chip} style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.75)' }}>{e.weather}</span>
            <span className={chip} style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.75)' }}>sea {e.sea}</span>
            {planet.resources.map((r) => <span key={r} className={chip} style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.75)' }}>{r}</span>)}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {planet.speciesIds.map((sid) => {
              const sp = species.find((x) => x.id === sid);
              return <span key={sid} className={chip} style={{ background: 'rgba(159,232,160,0.12)', color: '#9fe8a0' }}>{sp?.name ?? 'unknown'}</span>;
            })}
          </div>
          {rels.length > 0 && (
            <div className="mt-2 text-[11.5px] text-white/60">
              Contacts: {rels.map((r, i) => (
                <span key={i}>{i > 0 ? ' · ' : ''}{other(r.a === planet.id ? r.b : r.a)} <b style={{ color: r.state === 'ally' ? '#7dffd0' : '#ff8a8a' }}>{r.state === 'ally' ? 'ALLY' : 'ENEMY'}</b></span>
              ))}
            </div>
          )}
        </div>

        {/* event feed */}
        {dev && dev.events.length > 0 && (
          <div className="mt-3 rounded-xl border border-white/12 bg-white/[0.05] p-3">
            <div className="tiny-label" style={{ letterSpacing: '0.3em' }}>EVENTS</div>
            <div className="mt-1.5 flex flex-col gap-1 text-[11.5px] text-white/65">
              {dev.events.slice(-6).reverse().map((ev, i) => <div key={i}>· {ev.text}</div>)}
            </div>
          </div>
        )}

        {/* actions */}
        <div className="sticky bottom-0 mt-3 flex gap-2 bg-transparent pt-1">
          <button
            onClick={() => g.enterPlanet(planet.id)}
            className="display flex-1 rounded-xl px-5 py-3 text-[13.5px] font-black tracking-[0.18em] text-black transition hover:scale-[1.02]"
            style={{ background: 'linear-gradient(90deg,#a8ffd2,#43d69b)', boxShadow: '0 0 30px rgba(80,230,160,0.35)' }}
          >GO TO PLANET →</button>
          {confirmKill ? (
            <>
              <button onClick={() => { g.annihilatePlanet(planet.id); setConfirmKill(false); }} className="rounded-xl bg-[#ff5c5c] px-4 py-3 text-[12px] font-black text-white">CONFIRM END</button>
              <button onClick={() => setConfirmKill(false)} className="rounded-xl border border-white/15 bg-white/5 px-3 py-3 text-[12px] font-bold text-white/70">keep</button>
            </>
          ) : (
            <button onClick={() => setConfirmKill(true)} className="rounded-xl border border-[#ff8a8a]/40 px-4 py-3 text-[12px] font-black text-[#ff8a8a] hover:bg-[#ff8a8a]/10">ANNIHILATE</button>
          )}
        </div>
        <div className="mt-2 text-center text-[10px] tracking-[0.25em] text-white/40">DESCEND AND USE EVERY POWER</div>
      </div>
    );
  }

  // ---------- universe view: its planets ----------
  return (
    <div className={shell} role="dialog" aria-label={`${u.name} worlds`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded-full" style={{ background: u.color, boxShadow: `0 0 12px ${u.color}` }} />
            <span className="display truncate text-[22px] font-black text-white">{u.name}</span>
          </div>
          <div className="mt-0.5 text-[11.5px] font-bold tracking-widest text-white/55">{planets.length} WORLD{planets.length === 1 ? '' : 'S'} · CLICK ONE FOR ITS CONDITION</div>
        </div>
        <button onClick={close} aria-label="Close" className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-bold text-white/70 hover:bg-white/10">✕</button>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {planets.map((p) => {
          const dev = st.dev[p.id];
          const e = envOf(p);
          const cond = condition(dev);
          return (
            <button key={p.id} onClick={() => { setConfirmKill(false); hud.set({ throneP: p.id }); }}
              className="rounded-xl border border-white/12 bg-white/[0.05] p-3 text-left transition hover:bg-white/[0.1]"
              style={{ borderColor: `${cond.color}55` }}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[15px] font-black text-white">{p.name}</span>
                <span className="text-[11px] font-black" style={{ color: '#7de8ff' }}>{dev ? eraName(dev.age, p.spark) : 'Dawn'}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px]">
                <span className="rounded-full px-2 py-0.5 font-bold" style={{ background: `${e.color}22`, color: e.color }}>{e.name}</span>
                <span className="truncate font-bold" style={{ color: cond.color }}>{cond.text.split(' — ')[0]}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-2 text-[10.5px] text-white/60">
                <span>POP <b className="text-white">{Math.round(dev?.population ?? 0)}</b></span>
                <span>FOOD <b className="text-white/85">{Math.round((dev?.food ?? 0) * 100)}%</b></span>
                <span>FAITH <b style={{ color: '#ffd24d' }}>{Math.round(dev?.faith ?? 0)}</b></span>
              </div>
            </button>
          );
        })}
      </div>

      {planets.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-white/20 bg-white/[0.03] p-5 text-center">
          <Icon name="Orbit" size={24} />
          <div className="mt-1.5 text-[13.5px] font-black text-white">NO WORLDS YET</div>
          <p className="mt-1 text-[12px] text-white/60">This universe is empty darkness. Forge a planet and fill it with life.</p>
          <button onClick={() => hud.set({ cosmosWizard: true })} className="display mt-3 rounded-full px-5 py-2.5 text-[12.5px] font-black tracking-[0.16em] text-black" style={{ background: 'linear-gradient(90deg,#c9b6ff,#8f6bff)' }}>FORGE A PLANET</button>
        </div>
      )}

      <div className="mt-4 text-center text-[10px] tracking-[0.25em] text-white/40">CLICK EMPTY SPACE TO CLOSE</div>
    </div>
  );
}
