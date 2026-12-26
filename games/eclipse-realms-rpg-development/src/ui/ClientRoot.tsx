"use client";
import dynamic from "next/dynamic";

// The game needs WebGL, WebAudio and IndexedDB, so it only ever renders in the browser.
const GameApp = dynamic(() => import("./GameApp"), {
  ssr: false,
  loading: () => <div className="title-font grid h-screen place-items-center text-2xl tracking-[0.3em] text-amber-200">ECLIPSE REALMS</div>,
});

export default function ClientRoot() {
  return <GameApp />;
}
