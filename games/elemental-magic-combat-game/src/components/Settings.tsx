import { useEffect, useState } from "react";
import { ACTIONS, ACTION_LABEL, DEFAULT_BINDINGS, useStore } from "../game/store";
import type { Action, Quality } from "../game/store";
import { input, niceKey } from "../game/input";
import { audio } from "../game/audio";
import { Btn, Panel, ScreenFrame } from "./ui";

export function SettingsScreen() {
  const s = useStore((st) => st.profile.settings);
  const patch = useStore((st) => st.patch);
  const [binding, setBinding] = useState<{ p: number; a: Action } | null>(null);
  const [held, setHeld] = useState<string[]>([]);
  const [warn, setWarn] = useState("");
  useEffect(() => {
    input.attach();
    const id = setInterval(() => setHeld(input.held()), 60);
    return () => { clearInterval(id); input.detach(); input.capture = null; };
  }, []);
  const rebind = (p: number, a: Action) => {
    setBinding({ p, a }); setWarn("");
    input.capture = (code) => {
      if (code === "Escape") { setBinding(null); return; }
      const b = useStore.getState().profile.settings.bindings;
      const clash = [0, 1].flatMap((pp) => ACTIONS.filter((aa) => b[pp][aa] === code && !(pp === p && aa === a)).map((aa) => `P${pp + 1} ${ACTION_LABEL[aa]}`));
      patch((q) => {
        // swap if clashing within same player to avoid dead controls
        const bb = q.settings.bindings[p];
        const other = ACTIONS.find((aa) => bb[aa] === code && aa !== a);
        if (other) bb[other] = bb[a];
        bb[a] = code;
      });
      setWarn(clash.length ? `Note: ${niceKey(code)} was also bound to ${clash.join(", ")}.` : "");
      setBinding(null);
    };
  };
  return (
    <ScreenFrame title="SETTINGS" subtitle="Graphics, audio and fully configurable controls">
      <div className="mx-auto grid max-w-6xl grid-cols-[360px_1fr] gap-5">
        <div className="space-y-4">
          <Panel title="Graphics Quality">
            <div className="flex gap-2">{(["low", "medium", "high"] as Quality[]).map((q) => <Btn key={q} variant={s.quality === q ? "gold" : "dark"} onClick={() => patch((x) => { x.settings.quality = q; })}>{q.toUpperCase()}</Btn>)}</div>
            <p className="mt-2 text-xs text-slate-400">Low: no bloom/shadows, fewer particles. Medium: bloom, shadows, 70% particles. High: full particles, MSAA, high-res shadows.</p>
          </Panel>
          <Panel title="Audio & Camera">
            {([["Master volume", "volume", 0, 1], ["Ambience", "ambient", 0, 1], ["Camera shake", "shake", 0, 1.5]] as const).map(([l, k, mn, mx]) => (
              <label key={k} className="mb-3 block text-sm"><div className="flex justify-between text-slate-300"><span>{l}</span><span>{Math.round(s[k] * 100)}%</span></div>
                <input type="range" min={mn} max={mx} step={0.05} value={s[k]} className="w-full accent-amber-400" onChange={(e) => { patch((x) => { x.settings[k] = parseFloat(e.target.value); }); setTimeout(() => audio.applyVolume(), 0); }} onMouseUp={() => audio.ui("ok")} />
              </label>
            ))}
            <Btn small onClick={() => { audio.init(); audio.cast("fire", "water", 1.2); audio.impact("lightning", undefined, 1.4); }}>🔊 Test sound</Btn>
          </Panel>
          <Panel title="Keyboard Tester">
            <p className="mb-2 text-xs text-slate-400">Hold keys to check whether your keyboard registers combinations (ghosting). Try both players' keys at once!</p>
            <div className="flex min-h-[40px] flex-wrap gap-1.5 rounded-lg bg-black/40 p-2">{held.length ? held.map((k) => <span key={k} className="rounded bg-amber-300/20 px-2 py-0.5 text-sm font-bold text-amber-100">{niceKey(k)}</span>) : <span className="text-xs text-slate-500">Press keys…</span>}</div>
            <div className="mt-1 text-xs text-slate-400">Keys down: {held.length}</div>
          </Panel>
        </div>
        <Panel title="Key Bindings">
          {warn && <div className="mb-2 rounded bg-amber-500/20 p-2 text-xs text-amber-200">{warn}</div>}
          <div className="grid grid-cols-2 gap-4">
            {[0, 1].map((p) => (
              <div key={p}>
                <div className={`mb-2 text-lg font-black ${p ? "text-rose-300" : "text-sky-300"}`} style={{ fontFamily: "Cinzel, Georgia, serif" }}>PLAYER {p + 1}</div>
                <div className="space-y-1.5">
                  {ACTIONS.map((a) => (
                    <div key={a} className="flex items-center justify-between rounded bg-black/30 px-3 py-1.5">
                      <span className="text-sm text-slate-300">{ACTION_LABEL[a]}</span>
                      <button onClick={() => rebind(p, a)} className={`min-w-[84px] rounded border px-3 py-1 text-sm font-bold ${binding?.p === p && binding.a === a ? "animate-pulse border-amber-300 bg-amber-300/20 text-amber-100" : "border-slate-600 bg-slate-900 text-amber-200 hover:border-amber-300"}`}>
                        {binding?.p === p && binding.a === a ? "Press key…" : niceKey(s.bindings[p][a])}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4"><Btn small variant="dark" onClick={() => patch((x) => { x.settings.bindings = JSON.parse(JSON.stringify(DEFAULT_BINDINGS)); })}>Reset to defaults</Btn></div>
        </Panel>
      </div>
    </ScreenFrame>
  );
}
