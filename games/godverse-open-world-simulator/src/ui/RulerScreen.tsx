import { useHud, hud, ref } from '../game/store';

/** Supreme Ruler ending: shown once the full arc is achieved (and on demand). */
export function RulerScreen() {
  const open = useHud((s) => s.rulerOpen);
  useHud((s) => s.cosmosRev);
  if (!open) return null;
  const g = ref.game;
  const st = g?.cosmos;
  const faithful = st ? st.planets.filter((p) => (st.dev[p.id]?.faith ?? 0) >= 60).length : 0;
  const universes = st ? new Set(st.planets.map((p) => p.universeId)).size : 0;
  const contacts = st?.relations.length ?? 0;

  return (
    <div className="pointer-events-auto absolute inset-0 z-[80] grid place-items-center p-4"
      style={{ background: 'radial-gradient(ellipse at 50% 35%, rgba(60,45,10,0.55), rgba(2,3,10,0.94) 72%)', backdropFilter: 'blur(7px)' }}
      role="dialog" aria-modal="true" aria-label="Supreme Ruler ending">
      <div className="anim-up w-[min(560px,95vw)] rounded-3xl border p-7 text-center"
        style={{ borderColor: 'rgba(255,210,77,0.5)', background: 'linear-gradient(180deg, rgba(255,210,77,0.10), rgba(255,154,58,0.05))', boxShadow: '0 0 70px rgba(255,200,80,0.28)' }}>
        <div className="tiny-label" style={{ letterSpacing: '0.5em', color: '#ffd24d' }}>THE COSMOS KNEELS</div>
        <h1 className="display mt-2 text-[34px] font-black leading-none text-white" style={{ textShadow: '0 0 34px rgba(255,210,77,0.65)' }}>
          SUPREME RULER<br />OF ALL WORLDS
        </h1>
        <p className="mx-auto mt-3 max-w-[430px] text-[13px] leading-relaxed text-white/75">
          Across {universes} universes, {st?.planets.length ?? 0} living worlds turned their eyes upward.
          {contacts > 0 ? ' Civilations met beyond the stars' : ' Worlds rose to the final age'},
          {faithful} placed their faith in you — and so <b style={{ color: '#ffd24d' }}>OMNIPOTENCE</b> is yours:
          every power rests at zero, forever.
        </p>
        <div className="mx-auto mt-4 grid max-w-[380px] grid-cols-3 gap-2 text-[11px]">
          <div className="rounded-xl bg-black/30 py-2"><div className="text-[19px] font-black text-white">{st?.planets.length ?? 0}</div><div className="text-white/50">worlds</div></div>
          <div className="rounded-xl bg-black/30 py-2"><div className="text-[19px] font-black text-white">{contacts}</div><div className="text-white/50">contacts</div></div>
          <div className="rounded-xl bg-black/30 py-2"><div className="text-[19px] font-black" style={{ color: '#ffd24d' }}>{faithful}</div><div className="text-white/50">faithful worlds</div></div>
        </div>
        <button onClick={() => hud.set({ rulerOpen: false })}
          className="display mt-5 rounded-full px-9 py-3 text-[14px] font-black tracking-[0.22em] text-black transition hover:scale-105"
          style={{ background: 'linear-gradient(90deg,#ffe27a,#ff9a3a)', boxShadow: '0 0 40px rgba(255,170,60,0.45)' }}>
          RULE IN SILENCE
        </button>
        <div className="mt-3 text-[10px] tracking-[0.3em] text-white/40">OMNIPOTENCE PERSISTS FOR THIS SESSION</div>
      </div>
    </div>
  );
}
