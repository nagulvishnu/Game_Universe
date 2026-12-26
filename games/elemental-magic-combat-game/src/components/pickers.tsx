import { useState } from "react";
import { ELEMENTS, elemSpell } from "../game/elements";
import { findRecipe } from "../game/fusions";
import { unlockedElements, useStore } from "../game/store";
import { masteryLevel, masteryProgress, MASTERY_PERKS } from "../game/progression";
import { Bar, ElementBadge } from "./ui";

export function fusionPreview(a: string, b: string, discovered: string[]) {
  const r = findRecipe(a, b);
  if (!r) return { text: "Unstable blend (no recipe)", known: false, id: "" };
  if (discovered.includes(r.result)) return { text: ELEMENTS[r.result].name, known: true, id: r.result };
  return { text: "??? — undiscovered recipe!", known: false, id: r.result };
}

export function LoadoutPicker({ value, onChange, label, compact }: { value: [string, string]; onChange: (v: [string, string]) => void; label: string; compact?: boolean }) {
  const profile = useStore((s) => s.profile);
  const [slot, setSlot] = useState<0 | 1>(0);
  const list = unlockedElements(profile);
  const prev = fusionPreview(value[0], value[1], profile.discovered);
  return (
    <div className="rounded-xl border border-amber-200/20 bg-slate-950/60 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold tracking-wider text-amber-200" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{label}</span>
        <span className={`text-xs ${prev.known ? "text-emerald-300" : "text-fuchsia-300"}`}>⚗ {prev.text}</span>
      </div>
      <div className="mb-2 flex gap-2">
        {[0, 1].map((i) => (
          <button key={i} onClick={() => setSlot(i as 0 | 1)} className={`flex flex-1 items-center gap-2 rounded-lg border p-2 transition ${slot === i ? "border-amber-300 bg-amber-300/10" : "border-slate-600 bg-slate-900/60"}`}>
            <ElementBadge id={value[i]} size={34} />
            <div className="text-left"><div className="text-[10px] uppercase text-slate-400">{i === 0 ? "Primary" : "Secondary"}</div><div className="text-sm font-bold">{ELEMENTS[value[i]].name}</div></div>
          </button>
        ))}
      </div>
      <div className={`grid gap-1.5 overflow-y-auto pr-1 ${compact ? "max-h-40 grid-cols-6" : "max-h-56 grid-cols-6 xl:grid-cols-8"}`}>
        {list.map((id) => (
          <button key={id} title={`${ELEMENTS[id].name}${ELEMENTS[id].gen ? ` (Gen ${ELEMENTS[id].gen})` : ""}`}
            onClick={() => { const v: [string, string] = [...value] as [string, string]; v[slot] = id; onChange(v); if (slot === 0) setSlot(1); }}
            className={`flex flex-col items-center rounded-md border p-1 text-[9px] leading-tight transition hover:bg-white/10 ${value[slot] === id ? "border-amber-300 bg-amber-300/10" : "border-slate-700/70"}`}>
            <ElementBadge id={id} size={28} glow={false} />
            <span className="mt-0.5 line-clamp-1 w-full text-center">{ELEMENTS[id].name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SpellList({ elemId }: { elemId: string }) {
  const p = useStore((s) => s.profile);
  const e = ELEMENTS[elemId];
  const xp = p.mastery[elemId] ?? 0;
  const lvl = masteryLevel(xp);
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <div className="mb-2 flex items-center gap-3">
        <ElementBadge id={elemId} size={40} />
        <div className="flex-1">
          <div className="font-bold text-amber-100">{e.name} <span className="text-xs font-normal text-slate-400">• {e.dtype} • Mastery {lvl}</span></div>
          <Bar value={masteryProgress(xp)} max={1} h={6} color="linear-gradient(90deg,#f59e0b,#fde047)" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-xs">
        {(["primary", "secondary", "special", "ultimate"] as const).map((sl) => {
          const s = elemSpell(elemId, sl);
          return (
            <div key={sl} className="rounded-lg bg-slate-900/70 p-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{sl}{sl === "secondary" ? " (hold)" : ""}</div>
              <div className="font-bold text-slate-100">{s.name}</div>
              <div className="text-[10px] text-slate-400">{s.kind} • {Math.round(s.cost)}✦ • {s.cd}s • {Math.round(s.dmg)} dmg</div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 space-y-0.5 text-[11px]">
        {MASTERY_PERKS.map((m) => <div key={m.level} className={lvl >= m.level ? "text-emerald-300" : "text-slate-500"}>{lvl >= m.level ? "✔" : "🔒"} Lv{m.level}: {m.text}</div>)}
      </div>
    </div>
  );
}
