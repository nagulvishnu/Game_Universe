"use client";
import dynamic from "next/dynamic";

const GameRoot = dynamic(() => import("./GameRoot"), {
  ssr: false,
  loading: () => <div className="flex h-screen items-center justify-center text-amber-200">Loading Eternal Frontier…</div>,
});

export function GameClient() {
  return <GameRoot />;
}
