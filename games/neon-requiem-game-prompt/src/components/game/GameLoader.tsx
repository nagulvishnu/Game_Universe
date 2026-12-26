"use client";

import dynamic from "next/dynamic";

const GameApp = dynamic(() => import("./GameApp"), {
  ssr: false,
  loading: () => <div className="nr-root grid h-full place-items-center text-xl tracking-widest">LOADING ELYSIUM-09…</div>,
});

export default function GameLoader() {
  return <GameApp />;
}
