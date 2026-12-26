import { useState } from "react";
import { useStore, availableChars } from "../game/store";
import type { Mode } from "../game/store";
import { ARENAS } from "../game/arenas";
import { BOSSES, CHALLENGES, TRIALS } from "../game/modes";
import { CHARACTERS } from "../game/progression";
import { FUSION_IDS } from "../game/fusions";
import { Background, Btn, Panel, ScreenFrame } from "./ui";
import { LoadoutPicker } from "./pickers";
import { audio } from "../game/audio";
import { ELEMENTS } from "../game/elements";

export function MainMenu() {
  const setScreen = useStore((s) => s.setScreen);
  const p = useStore((s) => s.profile);
  const items: { label: string; sub: string; icon: string; to: any; v?: any }[] = [
    { label: "Play PvE", sub: "Survival • Bosses • Trials • Dungeons", icon: "⚔️", to: "pve", v: "gold" },
    { label: "Local PvP", sub: "Two mages, one keyboard", icon: "🤺", to: "pvp", v: "red" },
    { label: "Elemental Codex", sub: `${p.discovered.length} / ${FUSION_IDS.length} fusions found`, icon: "📖", to: "codex", v: "blue" },
    { label: "Player Profile", sub: `Level ${p.level} • ${p.title}`, icon: "👤", to: "profile", v: "dark" },
    { label: "Spell Loadout", sub: "Choose & fuse your elements", icon: "🔮", to: "loadout", v: "dark" },
    { label: "Settings", sub: "Graphics • Audio • Key bindings", icon: "⚙️", to: "settings", v: "dark" },
  ];
  return (
    <div className="relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden text-slate-100">
      <Background />
      <div className="relative z-10 flex flex-col items-center">
        <div className="mb-1 text-sm tracking-[0.6em] text-amber-300/80">THE ARENA AWAITS</div>
        <h1 className="mb-2 bg-gradient-to-r from-orange-400 via-fuchsia-400 to-sky-400 bg-clip-text text-center text-7xl font-black tracking-widest text-transparent drop-shadow-[0_0_30px_rgba(232,121,249,0.5)] md:text-8xl" style={{ fontFamily: "Cinzel, Georgia, serif", animation: "titleShimmer 6s ease-in-out infinite", backgroundSize: "200% 100%" }}>
          ELEMENTAL CHAOS
        </h1>
        <p className="mb-8 text-slate-300">Sixteen elements. Infinite fusions. Master the magic.</p>
        <div className="grid w-[780px] max-w-[95vw] grid-cols-2 gap-3">
          {items.map((it) => (
            <button key={it.label} onMouseEnter={() => audio.ui("hover")} onClick={() => { audio.init(); audio.ui("ok"); setScreen(it.to); }}
              className="group flex items-center gap-4 rounded-xl border border-amber-200/25 bg-slate-950/70 p-4 text-left backdrop-blur transition hover:-translate-y-0.5 hover:border-amber-200/70 hover:bg-slate-900/80 hover:shadow-[0_0_28px_#f59e0b33]">
              <span className="text-4xl transition group-hover:scale-125">{it.icon}</span>
              <span><span className="block text-xl font-bold tracking-wider text-amber-100" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{it.label}</span><span className="text-xs text-slate-400">{it.sub}</span></span>
            </button>
          ))}
        </div>
        <div className="mt-6 flex items-center gap-4 text-xs text-slate-400">
          <span>✦ {Math.round(p.essence)} Essence</span><span>•</span><span>{p.points} attribute points</span><span>•</span><span>P1: WASD+FRGQET • P2: Arrows+KLOIPU</span>
        </div>
      </div>
    </div>
  );
}

function ArenaPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {ARENAS.map((a) => (
        <button key={a.id} onClick={() => { audio.ui("click"); onChange(a.id); }}
          className={`rounded-lg border p-2 text-left transition hover:scale-[1.03] ${value === a.id ? "border-amber-300 shadow-[0_0_16px_#fbbf2466]" : "border-slate-700"}`}
          style={{ background: `linear-gradient(135deg, ${a.skyTop}, ${a.skyBottom})` }}>
          <div className="text-2xl">{a.icon}</div>
          <div className="text-xs font-bold text-white drop-shadow">{a.name}</div>
        </button>
      ))}
    </div>
  );
}

export function PvESelect() {
  const profile = useStore((s) => s.profile);
  const start = useStore((s) => s.start);
  const setScreen = useStore((s) => s.setScreen);
  const patch = useStore((s) => s.patch);
  const [sel, setSel] = useState<Mode>("survival");
  const [arena, setArena] = useState("ember");
  const modes: { id: Mode; name: string; icon: string; desc: string }[] = [
    { id: "survival", name: "Survival", icon: "🌊", desc: "Endless waves of ever-stronger foes. How long can you last?" },
    { id: "boss", name: "Boss Challenge", icon: "👑", desc: "Six elemental overlords with multi-phase attacks." },
    { id: "trial", name: "Elemental Trials", icon: "🎖️", desc: "Special objectives with locked elements. Learn to fuse!" },
    { id: "dungeon", name: "Dungeon Rooms", icon: "🗝️", desc: "Five connected encounters. Pick a reward after each room." },
    { id: "challenge", name: "Challenge Arena", icon: "⏱️", desc: "Timed combat challenges. Chase the high score." },
  ];
  const go = (extra: Record<string, any> = {}) => start({ mode: sel, arena, bestOf: 1, ...extra });
  return (
    <ScreenFrame title="PLAY PvE" subtitle="Fight alone — P1 controls (WASD + F G R Q E T)">
      <div className="mx-auto grid max-w-6xl grid-cols-[320px_1fr] gap-5">
        <div className="space-y-2">
          {modes.map((m) => (
            <button key={m.id} onClick={() => { audio.ui("click"); setSel(m.id); }} className={`w-full rounded-xl border p-3 text-left transition hover:bg-slate-800/60 ${sel === m.id ? "border-amber-300 bg-amber-300/10" : "border-slate-700 bg-slate-950/60"}`}>
              <div className="flex items-center gap-3"><span className="text-3xl">{m.icon}</span><div><div className="font-bold text-amber-100" style={{ fontFamily: "Cinzel, Georgia, serif" }}>{m.name}</div><div className="text-xs text-slate-400">{m.desc}</div></div></div>
            </button>
          ))}
          <Panel title="Your Elements">
            {sel === "trial" && <p className="mb-2 text-xs text-amber-300">Trials lock your elements to the trial's pair.</p>}
            <LoadoutPicker compact label="PvE Loadout" value={profile.loadouts.pve} onChange={(v) => patch((p) => { p.loadouts.pve = v; })} />
          </Panel>
        </div>
        <div className="space-y-4">
          {sel === "survival" && (
            <Panel title="Survival">
              <p className="mb-3 text-sm text-slate-300">Waves escalate with melee brutes, casters, defenders, fast skirmishers, elementals and elites. You heal a little between waves. Best wave: <b className="text-amber-200">{profile.counters.survivalBest}</b></p>
              <h4 className="mb-2 text-sm font-bold text-slate-300">Arena</h4>
              <ArenaPicker value={arena} onChange={setArena} />
              <div className="mt-4"><Btn onClick={() => go()}>Begin Survival</Btn></div>
            </Panel>
          )}
          {sel === "boss" && (
            <Panel title="Boss Challenge">
              <div className="grid grid-cols-2 gap-3">
                {BOSSES.map((b) => {
                  const unlocked = profile.unlockedBosses.includes(b.id);
                  const e = ELEMENTS[b.elem];
                  return (
                    <div key={b.id} className={`rounded-xl border p-3 ${unlocked ? "border-rose-300/40 bg-rose-950/20" : "border-slate-700 bg-slate-900/50 opacity-60"}`}>
                      <div className="flex items-center gap-3"><span className="text-4xl">{unlocked ? e.icon : "🔒"}</span><div><div className="font-bold text-rose-100">{b.name}</div><div className="text-xs text-slate-400">{b.desc}</div></div></div>
                      <div className="mt-2"><Btn small variant="red" disabled={!unlocked} onClick={() => go({ bossId: b.id, arena: b.arena })}>Challenge</Btn></div>
                    </div>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-slate-400">Defeat each boss to unlock the next. Bosses gain phases at 66% and 33% health.</p>
            </Panel>
          )}
          {sel === "trial" && (
            <Panel title="Elemental Trials">
              <div className="grid grid-cols-2 gap-3">
                {TRIALS.map((t) => (
                  <div key={t.id} className="rounded-xl border border-sky-300/30 bg-sky-950/20 p-3">
                    <div className="flex items-center justify-between"><div className="font-bold text-sky-100">{t.name}</div>{profile.trialsDone.includes(t.id) && <span className="text-xs text-emerald-300">✔ Cleared</span>}</div>
                    <div className="my-1 flex gap-1">{t.lock.map((e, i) => <span key={i} className="rounded bg-black/40 px-2 py-0.5 text-xs">{ELEMENTS[e].icon} {ELEMENTS[e].name}</span>)}</div>
                    <div className="text-xs text-slate-300">{t.desc}</div>
                    <div className="mt-2"><Btn small variant="blue" onClick={() => go({ trialId: t.id, arena: t.arena })}>Start Trial</Btn></div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          {sel === "dungeon" && (
            <Panel title="Dungeon Rooms">
              <p className="mb-3 text-sm text-slate-300">Fight through five connected rooms across different arenas. After each room, choose a boon. The final chamber holds a guardian boss. Health and boons carry over.</p>
              <div className="mb-4 flex gap-2 text-3xl">{["🌋", "❄️", "🌿", "🌑", "👑"].map((x, i) => <span key={i} className="rounded-lg bg-black/40 p-3">{x}</span>)}</div>
              <Btn onClick={() => go({ arena: "ember" })}>Enter the Dungeon</Btn>
            </Panel>
          )}
          {sel === "challenge" && (
            <Panel title="Challenge Arena">
              <div className="grid grid-cols-2 gap-3">
                {CHALLENGES.map((c) => (
                  <div key={c.id} className="rounded-xl border border-amber-300/30 bg-amber-950/20 p-3">
                    <div className="font-bold text-amber-100">{c.name}</div>
                    <div className="text-xs text-slate-300">{c.desc}</div>
                    <div className="mt-2"><Btn small onClick={() => go({ challengeId: c.id, arena: c.arena })}>Start</Btn></div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-400">Best score: {profile.counters.challengeBest}</p>
            </Panel>
          )}
          <Btn variant="dark" small onClick={() => setScreen("menu")}>Back to menu</Btn>
        </div>
      </div>
    </ScreenFrame>
  );
}

export function PvPSetup() {
  const profile = useStore((s) => s.profile);
  const patch = useStore((s) => s.patch);
  const start = useStore((s) => s.start);
  const [arena, setArena] = useState("arcane");
  const [bestOf, setBestOf] = useState(3);
  const chars = availableChars(profile);
  const cycle = (slot: number, dir: number) => {
    const idx = chars.findIndex((c) => c.id === profile.chars[slot]);
    const n = chars[(idx + dir + chars.length) % chars.length];
    patch((p) => { p.chars[slot] = n.id; });
  };
  const CharCard = ({ slot }: { slot: 0 | 1 }) => {
    const c = CHARACTERS.find((x) => x.id === profile.chars[slot]) ?? CHARACTERS[slot];
    const col = slot === 0 ? "#4ab8ff" : "#ff6a5a";
    return (
      <div className="flex items-center gap-3 rounded-xl border bg-slate-950/60 p-3" style={{ borderColor: col + "88" }}>
        <Btn small variant="dark" onClick={() => cycle(slot, -1)}>◀</Btn>
        <div className="flex flex-1 items-center gap-3">
          <div className="h-14 w-10 rounded-t-full" style={{ background: `linear-gradient(${c.robe}, ${c.hat})`, boxShadow: `0 0 16px ${c.accent}88`, borderTop: `6px solid ${c.accent}` }} />
          <div><div className="text-xs font-bold tracking-widest" style={{ color: col }}>PLAYER {slot + 1}</div><div className="font-bold text-amber-100">{c.name}</div></div>
        </div>
        <Btn small variant="dark" onClick={() => cycle(slot, 1)}>▶</Btn>
      </div>
    );
  };
  return (
    <ScreenFrame title="LOCAL PvP" subtitle="Two players, one keyboard • Normalized competitive stats">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-5">
        <div className="space-y-3">
          <CharCard slot={0} />
          <LoadoutPicker label="Player 1 Elements (WASD • F G R Q E T)" value={profile.loadouts.p1} onChange={(v) => patch((p) => { p.loadouts.p1 = v; })} />
        </div>
        <div className="space-y-3">
          <CharCard slot={1} />
          <LoadoutPicker label="Player 2 Elements (Arrows • K L O I P U)" value={profile.loadouts.p2} onChange={(v) => patch((p) => { p.loadouts.p2 = v; })} />
        </div>
        <Panel title="Arena" className="col-span-2"><ArenaPicker value={arena} onChange={setArena} /></Panel>
        <Panel title="Match Format" className="col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            {[1, 3, 5].map((n) => <Btn key={n} variant={bestOf === n ? "gold" : "dark"} onClick={() => setBestOf(n)}>Best of {n}</Btn>)}
            <div className="flex-1" />
            <Btn variant="green" onClick={() => start({ mode: "practice", arena, bestOf: 1 })}>🎯 Practice (Dummy)</Btn>
            <Btn variant="red" onClick={() => start({ mode: "pvp", arena, bestOf })}>⚔️ Start Duel</Btn>
          </div>
          <p className="mt-2 text-xs text-slate-400">Both mages fight with identical stats. Tip: cast both of your elements in quick succession to PRIME a stronger, cheaper fusion.</p>
        </Panel>
      </div>
    </ScreenFrame>
  );
}
