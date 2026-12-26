import { useMemo, useState } from "react";
import { ELEMENTS } from "../game/elements";
import { MAX_GEN, RECIPES, recipeOf } from "../game/fusions";
import { unlockedElements, useStore } from "../game/store";
import { ElementBadge, Panel, ScreenFrame } from "./ui";
import { SpellList } from "./pickers";
import { audio } from "../game/audio";

const GEN_NAMES = ["Base Elements", "Generation 1 — Primary", "Generation 2 — Advanced", "Generation 3 — Rare", "Generation 4 — Legendary", "Generation 5 — Secret"];
const NW = 104, NH = 112, PER_ROW = 12;

export function Codex() {
  const profile = useStore((s) => s.profile);
  const last = useStore((s) => s.lastDiscovered);
  const [sel, setSel] = useState<string | null>(last);
  const [filter, setFilter] = useState<"all" | "found" | "locked">("all");
  const unlocked = unlockedElements(profile);
  const has = (id: string) => unlocked.includes(id);

  const layout = useMemo(() => {
    const pos: Record<string, { x: number; y: number }> = {};
    const bands: { gen: number; y: number }[] = [];
    let y = 10;
    for (let g = 0; g <= MAX_GEN; g++) {
      const ids = Object.keys(ELEMENTS).filter((id) => ELEMENTS[id].gen === g && !id.startsWith("mix_"));
      if (!ids.length) continue;
      bands.push({ gen: g, y });
      const rows = Math.ceil(ids.length / PER_ROW);
      ids.forEach((id, i) => {
        const row = Math.floor(i / PER_ROW), col = i % PER_ROW;
        const inRow = Math.min(PER_ROW, ids.length - row * PER_ROW);
        const off = ((PER_ROW - inRow) * NW) / 2;
        pos[id] = { x: 30 + off + col * NW + NW / 2, y: y + 38 + row * NH + NH / 2 - 10 };
      });
      y += 38 + rows * NH + 26;
    }
    return { pos, bands, height: y + 10, width: PER_ROW * NW + 60 };
  }, []);

  const selRecipe = sel ? recipeOf(sel) : undefined;
  const found = profile.discovered.length;
  const total = RECIPES.length;
  const nodeState = (id: string): "known" | "hint" | "hidden" => {
    const e = ELEMENTS[id];
    if (e.gen === 0 || profile.discovered.includes(id)) return "known";
    const r = recipeOf(id)!;
    return has(r.a) && has(r.b) && !r.secret ? "hint" : "hidden";
  };
  const edges = RECIPES.filter((r) => {
    if (profile.discovered.includes(r.result)) return true;
    return sel === r.result;
  });
  const path = (a: string, b: string) => {
    const A = layout.pos[a], B = layout.pos[b];
    if (!A || !B) return "";
    const my = (A.y + B.y) / 2;
    return `M ${A.x} ${A.y} C ${A.x} ${my}, ${B.x} ${my}, ${B.x} ${B.y}`;
  };

  return (
    <ScreenFrame title="ELEMENTAL CODEX" subtitle={`Discovered ${found} / ${total} fusion elements • ${16} base elements`}
      right={<div className="flex gap-2">{(["all", "found", "locked"] as const).map((f) => <button key={f} onClick={() => { audio.ui("click"); setFilter(f); }} className={`rounded-lg border px-3 py-1 text-xs font-bold uppercase tracking-wider ${filter === f ? "border-amber-300 bg-amber-300/20 text-amber-100" : "border-slate-600 text-slate-300"}`}>{f}</button>)}</div>}>
      <div className="mx-auto grid h-full max-w-[1700px] grid-cols-[1fr_360px] gap-4">
        <div className="relative min-h-0 overflow-auto rounded-xl border border-amber-200/15 bg-slate-950/50">
          <div className="relative" style={{ width: layout.width, height: layout.height }}>
            <svg className="absolute inset-0" width={layout.width} height={layout.height}>
              <defs><filter id="glowf"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
              {edges.map((r) => {
                const isSel = sel === r.result || sel === r.a || sel === r.b;
                const isNew = r.result === last;
                const known = profile.discovered.includes(r.result);
                const col = ELEMENTS[r.result].color;
                return [r.a, r.b].map((src) => (
                  <path key={r.result + src} d={path(src, r.result)} fill="none" stroke={isNew ? "#fde047" : col} strokeWidth={isSel || isNew ? 3 : 1.2}
                    strokeOpacity={isSel || isNew ? 0.95 : 0.16} strokeDasharray={known ? undefined : "6 6"} filter={isSel || isNew ? "url(#glowf)" : undefined}
                    style={isNew ? { strokeDasharray: "10 6", animation: "dashMove 1s linear infinite" } : undefined} />
                ));
              })}
            </svg>
            {layout.bands.map((b) => (
              <div key={b.gen} className="absolute left-4 text-xs font-bold uppercase tracking-[0.3em] text-amber-300/70" style={{ top: b.y + 4, fontFamily: "Cinzel, Georgia, serif" }}>{GEN_NAMES[b.gen]}</div>
            ))}
            {Object.keys(layout.pos).map((id) => {
              const e = ELEMENTS[id]; const s = nodeState(id); const p = layout.pos[id];
              const isSel = sel === id; const isNew = last === id;
              const dim = (filter === "found" && s !== "known") || (filter === "locked" && s === "known");
              const r = recipeOf(id);
              return (
                <button key={id} onClick={() => { audio.ui("click"); setSel(id); }} className={`absolute flex flex-col items-center rounded-xl p-1 transition ${dim ? "opacity-20" : ""} ${isSel ? "bg-amber-300/15 ring-2 ring-amber-300" : "hover:bg-white/5"}`}
                  style={{ left: p.x - NW / 2 + 6, top: p.y - 46, width: NW - 12, animation: isNew ? "nodeAppear 1.2s ease-out" : undefined }}>
                  {s === "known" ? <ElementBadge id={id} size={52} /> : <ElementBadge id={id} size={52} locked />}
                  <span className={`mt-1 line-clamp-2 text-center text-[10px] font-bold leading-tight ${s === "known" ? "text-slate-100" : "text-slate-500"}`}>{s === "known" ? e.name : s === "hint" ? "???" : "· · ·"}</span>
                  {s === "hint" && r && <span className="text-[9px] text-slate-500">{ELEMENTS[r.a].icon}+{ELEMENTS[r.b].icon}</span>}
                  {isNew && <span className="absolute -right-1 -top-1 rounded bg-amber-400 px-1 text-[9px] font-black text-black">NEW</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="min-h-0 space-y-3 overflow-y-auto">
          {!sel && <Panel title="Select an element"><p className="text-sm text-slate-400">Click a node to see its recipe, spells and mastery. Locked silhouettes can be discovered by fusing two equipped elements in combat (press the Fusion key). Fusion elements can be equipped for deeper fusions!</p></Panel>}
          {sel && <Detail id={sel} state={nodeState(sel)} />}
          {selRecipe && selRecipe.gen >= 0 && null}
        </div>
      </div>
    </ScreenFrame>
  );
}

function Detail({ id, state }: { id: string; state: "known" | "hint" | "hidden" }) {
  const e = ELEMENTS[id];
  const r = recipeOf(id);
  const discovered = useStore((s) => s.profile.discovered);
  return (
    <>
      <Panel>
        <div className="flex items-center gap-3">
          <ElementBadge id={id} size={64} locked={state !== "known"} />
          <div>
            <div className="text-2xl font-black text-amber-100" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{state === "known" ? e.name : state === "hint" ? "Unknown Fusion" : "Hidden Recipe"}</div>
            <div className="text-xs uppercase tracking-widest text-slate-400">{e.gen === 0 ? "Base element" : `Generation ${e.gen}${r?.secret ? " • Secret" : e.gen >= 4 ? " • Legendary" : e.gen === 3 ? " • Rare" : ""}`}</div>
          </div>
        </div>
        {state === "known" && <p className="mt-3 text-sm text-slate-300">{e.desc}</p>}
        {state === "known" && <div className="mt-2 flex gap-2 text-xs"><span className="rounded bg-black/40 px-2 py-1">Damage type: {e.dtype}</span>{e.status && <span className="rounded bg-black/40 px-2 py-1">Status: {e.status}</span>}</div>}
        {r && (
          <div className="mt-4 rounded-lg bg-black/40 p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Recipe</div>
            {state === "hidden" ? (
              <p className="text-sm text-slate-500">{r.secret ? "A secret of the deepest magic. Master the legendary fusions to reveal it." : "Discover the ingredient elements to reveal this recipe."}</p>
            ) : (
              <div className="flex items-center justify-center gap-3">
                <div className="text-center"><ElementBadge id={r.a} size={46} /><div className="mt-1 text-[10px]">{ELEMENTS[r.a].name}</div></div>
                <span className="text-2xl text-amber-300">+</span>
                <div className="text-center"><ElementBadge id={r.b} size={46} /><div className="mt-1 text-[10px]">{ELEMENTS[r.b].name}</div></div>
                <span className="text-2xl text-amber-300">=</span>
                <div className="text-center"><ElementBadge id={id} size={46} locked={state !== "known"} /><div className="mt-1 text-[10px]">{state === "known" ? e.name : "???"}</div></div>
              </div>
            )}
            {state === "hint" && <p className="mt-2 text-center text-xs text-fuchsia-300">Equip both and press Fusion in battle to discover it!</p>}
          </div>
        )}
        {e.gen === 0 && (
          <div className="mt-3 text-xs text-slate-400">
            Used in: {RECIPES.filter((x) => (x.a === id || x.b === id) && discovered.includes(x.result)).slice(0, 8).map((x) => ELEMENTS[x.result]).map((x, i) => <span key={x.id}>{i ? ", " : ""}{x.name}</span>)}{RECIPES.filter((x) => (x.a === id || x.b === id) && !discovered.includes(x.result)).length} more recipes undiscovered…
          </div>
        )}
      </Panel>
      {state === "known" && <SpellList elemId={id} />}
    </>
  );
}
