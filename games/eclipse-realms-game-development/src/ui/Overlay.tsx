import { useUI } from '../state/store';
import type { Engine } from '../game/engine';

export function Toasts() {
  const toasts = useUI((s) => s.toasts);
  return (
    <div className="pointer-events-none absolute bottom-36 right-4 z-40 flex w-80 flex-col gap-1.5">
      {toasts.map((t) => <div key={t.id} className={`toast hud-chip px-3 py-1.5 text-xs ${t.tone === 'good' ? '!border-emerald-300/60' : t.tone === 'bad' ? '!border-rose-400/70' : ''}`}>{t.text}</div>)}
    </div>
  );
}

export function BannerFlash() {
  const banner = useUI((s) => s.banner);
  const flash = useUI((s) => s.flash);
  return (
    <>
      {flash && <div key={flash.id} className="flash pointer-events-none absolute inset-0 z-20" style={{ background: `radial-gradient(circle, transparent 35%, ${flash.color})` }} />}
      {banner && (
        <div key={banner.id} className="banner pointer-events-none absolute inset-x-0 top-[22%] z-20 text-center">
          <div className="title-font text-4xl font-black text-amber-100 drop-shadow-[0_4px_8px_black]">{banner.title}</div>
          <div className="mx-auto mt-1 h-px w-72 bg-gradient-to-r from-transparent via-amber-300 to-transparent" />
          <div className="mt-1 px-6 text-sm text-violet-100 drop-shadow-[0_2px_3px_black]">{banner.sub}</div>
        </div>
      )}
    </>
  );
}

export function Dialogue({ engine }: { engine: Engine }) {
  const d = useUI((s) => s.dialogue);
  if (!d) return null;
  const line = d.lines[d.index];
  const choosing = line.choices && !d.reply;
  return (
    <div className="absolute inset-x-0 bottom-0 z-30 flex justify-center p-4" onClick={() => !choosing && engine.advanceDialogue()}>
      <div className="glass w-full max-w-3xl rounded-2xl p-5">
        <div className="title-font mb-1 font-bold text-amber-300">{d.reply ? line.who : line.who}</div>
        <p className="min-h-12 text-base leading-relaxed">{d.reply ?? line.text}</p>
        {choosing ? (
          <div className="mt-2 flex flex-col gap-1.5">
            {line.choices!.map((c, i) => <button key={i} className="btn text-left" onClick={(e) => { e.stopPropagation(); engine.advanceDialogue(i); }}><b className="mr-2 text-amber-200">{i + 1}</b>{c.text}</button>)}
          </div>
        ) : <div className="mt-2 text-right text-xs opacity-60">G / Space / click to continue ▶</div>}
      </div>
    </div>
  );
}
