import { useEffect } from "react";
import { useStore } from "../game/store";
import type { Notice } from "../game/store";
import { ELEMENTS } from "../game/elements";
import { audio } from "../game/audio";
import { ElementBadge } from "./ui";

function NoticeItem({ n }: { n: Notice }) {
  const dismiss = useStore((s) => s.dismiss);
  useEffect(() => {
    if (n.kind === "level") audio.levelUp();
    if (n.kind === "achievement") audio.win();
    const t = setTimeout(() => dismiss(n.id), n.ttl);
    return () => clearTimeout(t);
  }, [n.id]);
  if (n.kind === "discovery" && n.a && n.b && n.r) {
    const e = ELEMENTS[n.r];
    return (
      <div className="pointer-events-none fixed inset-x-0 top-[14%] z-50 flex justify-center" style={{ animation: "discoveryIn 5.2s ease-out forwards" }}>
        <div className="relative overflow-hidden rounded-3xl border-2 px-10 py-5 text-center backdrop-blur-md" style={{ borderColor: e.color, background: `radial-gradient(ellipse at center, ${e.color}55, rgba(5,2,15,0.92) 70%)`, boxShadow: `0 0 80px ${e.color}aa, inset 0 0 40px ${e.color}44` }}>
          <div className="absolute inset-0 opacity-40" style={{ background: `conic-gradient(from 0deg, transparent, ${e.color2}66, transparent 30%, ${e.color}66, transparent 60%)`, animation: "spin 4s linear infinite" }} />
          <div className="relative">
            <div className="text-sm font-bold tracking-[0.5em] text-amber-200" style={{ fontFamily: "Cinzel, Georgia, serif" }}>NEW ELEMENT DISCOVERED</div>
            <div className="my-3 flex items-center justify-center gap-4">
              <div style={{ animation: "slideInL 1s ease-out" }}><ElementBadge id={n.a} size={64} /></div>
              <span className="text-4xl font-black text-white">+</span>
              <div style={{ animation: "slideInR 1s ease-out" }}><ElementBadge id={n.b} size={64} /></div>
              <span className="text-4xl font-black text-white">=</span>
              <div style={{ animation: "popIn 1.4s ease-out 0.7s both" }}><ElementBadge id={n.r} size={92} /></div>
            </div>
            <div className="text-4xl font-black tracking-widest text-white" style={{ fontFamily: "Cinzel, Georgia, serif", textShadow: `0 0 24px ${e.color}`, animation: "popIn 1s ease-out 1s both" }}>{e.name.toUpperCase()}</div>
            <div className="mt-1 text-xs text-slate-300">{ELEMENTS[n.a].name} + {ELEMENTS[n.b].name} • {n.sub}</div>
            <div className="mt-1 text-xs text-emerald-300">Saved to your Codex — now equippable in loadouts!</div>
          </div>
        </div>
      </div>
    );
  }
  const col = n.kind === "achievement" ? "#fbbf24" : n.kind === "level" ? "#e879f9" : "#7dd3fc";
  return (
    <div className="pointer-events-none rounded-xl border bg-slate-950/90 px-4 py-2 shadow-xl backdrop-blur" style={{ borderColor: col, animation: "toastIn 3.2s ease-out forwards", boxShadow: `0 0 18px ${col}55` }}>
      <div className="text-sm font-bold" style={{ color: col, fontFamily: "Cinzel, Georgia, serif" }}>{n.kind === "achievement" ? "🏆 " : n.kind === "level" ? "⭐ " : "✨ "}{n.title}</div>
      {n.sub && <div className="text-xs text-slate-300">{n.sub}</div>}
    </div>
  );
}

export function NoticeCenter() {
  const notices = useStore((s) => s.notices);
  return (
    <>
      {notices.filter((n) => n.kind === "discovery").map((n) => <NoticeItem key={n.id} n={n} />)}
      <div className="pointer-events-none fixed bottom-16 right-4 z-50 flex flex-col items-end gap-2">
        {notices.filter((n) => n.kind !== "discovery").map((n) => <NoticeItem key={n.id} n={n} />)}
      </div>
    </>
  );
}
