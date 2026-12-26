"use client";
import dynamic from "next/dynamic";

const App = dynamic(() => import("@/ui/App"), { ssr: false, loading: () => <div className="grid h-screen place-items-center text-white/70">Loading Elemental Chaos…</div> });

export default function HomePage() {
  return <App />;
}
