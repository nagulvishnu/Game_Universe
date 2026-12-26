"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ARENAS } from "@/game/data/arenas";
import { BOSSES, CHALLENGES, DUNGEON_ROOMS, TRIALS } from "@/game/data/enemies";
import { startMatch } from "@/game/runtime";
import { MatchConfig, ModeId, useGame } from "@/game/store";
import { BackBar, Btn, Panel } from "./common";

function ArenaPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {ARENAS.map((a) => (
        <button key={a.id} onClick={() => onChange(a.id)} className={`rounded-lg border p-2 text-left text-xs transition ${value === a.id ? "border-white bg-white/15" : "border-white/10 bg-black/30 hover:bg-white/10"}`}>
          <div className="mb-1 h-6 rounded" style={{ background: `linear-gradient(90deg, ${a.ground}, ${a.accent})` }} />
          <div className="font-bold">{a.name}</div>
          <div className="text-white/55">{a.interaction}</div>
        </button>
      ))}
    </div>
  );
}

const PVE = [
  { id: "survival", name: "Survival", icon: "🌊", desc: "Endless escalating waves: new enemy types, elite variants and a guardian boss every 5th wave." },
  { id: "bossrush", name: "Boss Rush", icon: "👹", desc: "Six elemental bosses with phases, telegraphed attacks and unique patterns." },
  { id: "trials", name: "Elemental Trials", icon: "⚗", desc: "Objective challenges with elemental restrictions: only fire, fusion-only, capped mana…" },
  { id: "dungeon", name: "Dungeon Rooms", icon: "🗝", desc: "Five interconnected combat rooms in different arenas, chests and a boss at the end." },
  { id: "challenge", name: "Challenge Rooms", icon: "⏱", desc: "Timed challenges with modifiers: glass cannon, frenzy, mana drought, elite hunts." },
] as const;

export function PveScreen() {
  const go = useGame((s) => s.go);
  const save = useGame((s) => s.save);
  const [mode, setMode] = useState<(typeof PVE)[number]["id"]>("survival");
  const [arena, setArena] = useState("ember");
  const [trial, setTrial] = useState(TRIALS[0].id);
  const [chal, setChal] = useState(CHALLENGES[0].id);
  const hasFusion = save.recipes.length > 0;
  const start = () => {
    const cfg: MatchConfig = { mode, arena, trialId: trial, challengeId: chal, label: PVE.find((p) => p.id === mode)!.name };
    startMatch(cfg);
  };
  const trialDef = TRIALS.find((t) => t.id === trial)!;
  const blocked = mode === "trials" && trialDef.needsFusion && !hasFusion;
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="PvE — Room Modes" onBack={() => go("menu")}><span className="chip">Best wave {save.progress.bestWave}</span><span className="chip">Bosses {save.progress.bosses.length}/{BOSSES.length}</span></BackBar>
      <div className="grid grid-cols-[320px_1fr_360px] gap-4">
        <div className="flex flex-col gap-2">
          {PVE.map((p) => (
            <button key={p.id} onClick={() => setMode(p.id)} className={`glass p-3 text-left transition ${mode === p.id ? "ring-2 ring-amber-300" : "hover:bg-white/5"}`}>
              <div className="flex items-center gap-2"><span className="text-2xl">{p.icon}</span><b className="title-font uppercase">{p.name}</b></div><div className="mt-1 text-xs text-white/65">{p.desc}</div>
            </button>
          ))}
        </div>
        <Panel title={PVE.find((p) => p.id === mode)!.name}>
          {mode === "survival" && <><p className="mb-3 text-sm text-white/70">Choose your arena. Enemies: imps, archers, wisps, knights, mages, assassins, brutes and shamans. Elites carry affixes (swift, shielded, explosive).</p><ArenaPicker value={arena} onChange={setArena} /></>}
          {mode === "bossrush" && <div className="grid grid-cols-2 gap-2">{BOSSES.map((b, i) => (<div key={b.id} className="rounded-lg border border-white/10 bg-black/30 p-2 text-xs"><div className="font-bold" style={{ color: b.color }}>{i + 1}. {b.name} — {b.title}</div><div className="text-white/60">{b.desc}</div><div className="mt-1 text-white/40">{b.phases.length} phases · {save.progress.bosses.includes(b.id) ? "✔ defeated" : "undefeated"}</div></div>))}</div>}
          {mode === "trials" && <div className="flex flex-col gap-2">{TRIALS.map((t) => (<button key={t.id} onClick={() => setTrial(t.id)} className={`rounded-lg border p-2 text-left text-sm ${trial === t.id ? "border-amber-300 bg-white/10" : "border-white/10 bg-black/30"}`}><b>{save.progress.trials.includes(t.id) ? "✔ " : ""}{t.name}</b><div className="text-xs text-white/60">{t.desc}</div><div className="text-[11px] text-amber-200">Reward: {t.reward.xp} XP · {t.reward.gold} gold{t.needsFusion && !hasFusion ? " · requires a discovered fusion" : ""}</div></button>))}</div>}
          {mode === "dungeon" && <div className="flex flex-col gap-2">{DUNGEON_ROOMS.map((r, i) => (<div key={i} className="rounded-lg border border-white/10 bg-black/30 p-2 text-sm"><b>Room {i + 1}: {r.name}</b><div className="text-xs text-white/60">Arena: {ARENAS.find((a) => a.id === r.arena)?.name} · {r.boss ? `Boss: ${BOSSES.find((b) => b.id === r.boss)?.name} + guards` : `${r.count} enemies`}</div></div>))}<div className="text-xs text-white/60">Clearing a room heals you 35%, opens a chest (gold + XP) and moves you on. Dying ends the run.</div></div>}
          {mode === "challenge" && <div className="flex flex-col gap-2">{CHALLENGES.map((c) => (<button key={c.id} onClick={() => setChal(c.id)} className={`rounded-lg border p-2 text-left text-sm ${chal === c.id ? "border-amber-300 bg-white/10" : "border-white/10 bg-black/30"}`}><b>{c.name}</b> <span className="text-xs text-white/50">· {ARENAS.find((a) => a.id === c.arena)?.name} · {c.timeLimit}s</span><div className="text-xs text-white/60">{c.desc}</div><div className="text-[11px] text-amber-200">Reward: {c.reward.xp} XP · {c.reward.gold} gold</div></button>))}</div>}
        </Panel>
        <Panel title="Briefing">
          <div className="mb-3 text-sm text-white/75">Your loadout, passives and equipment apply. Progress here earns XP, gold, mastery and discoveries.</div>
          <div className="mb-3 text-xs text-white/60">Level {save.level} · Slots: {save.slots.filter(Boolean).length} elements · Secondary: {save.secondary}</div>
          <Btn className="mb-2 w-full" onClick={() => go("loadout")}>Edit loadout</Btn>
          <Btn variant="primary" className="w-full" disabled={blocked} onClick={start}>{blocked ? "Discover a fusion first" : "Enter the arena"}</Btn>
        </Panel>
      </div>
    </div>
  );
}

const PVP: { id: ModeId; name: string; desc: string; icon: string }[] = [
  { id: "duel", name: "1v1 Duel", desc: "First to 5 kills. Normalized stats.", icon: "⚔" },
  { id: "2v2", name: "2v2 Team Battle", desc: "You and an ally vs two foes. First team to 15.", icon: "🤝" },
  { id: "4v4", name: "4v4 Team Battle", desc: "Large skirmish. First team to 30.", icon: "🛡" },
  { id: "ffa", name: "Free-for-all", desc: "8 combatants. First to 12.", icon: "☄" },
  { id: "ranked", name: "Ranked Arena", desc: "Rating-based duel (bot opponents).", icon: "🏆" },
  { id: "custom", name: "Custom Room", desc: "Pick bots, teams, score and time limits.", icon: "🛠" },
];

export function PvpScreen() {
  const go = useGame((s) => s.go);
  const save = useGame((s) => s.save);
  const setConfig = useGame((s) => s.setConfig);
  const [tab, setTab] = useState<"practice" | "online">("practice");
  const [mode, setMode] = useState<ModeId>("duel");
  const [arena, setArena] = useState("celestial");
  const [bots, setBots] = useState(3); const [team, setTeam] = useState(true); const [score, setScore] = useState(10); const [time, setTime] = useState(300);
  const start = () => {
    const cfg: MatchConfig = { mode, arena, bots, teamMode: team, scoreLimit: score, timeLimit: time, label: PVP.find((p) => p.id === mode)!.name + " (practice)" };
    if (mode === "ranked") { setConfig(cfg); go("matchmaking"); } else startMatch(cfg);
  };
  return (
    <div className="h-full overflow-auto p-6">
      <BackBar title="PvP — Competitive" onBack={() => go("menu")}><span className="chip">Rating {save.rating}</span></BackBar>
      <div className="mb-3 flex gap-2">
        <button className={`btn ${tab === "practice" ? "primary" : ""}`} onClick={() => setTab("practice")}>Practice vs Bots (offline)</button>
        <button className={`btn ${tab === "online" ? "primary" : ""}`} onClick={() => setTab("online")}>Online Rooms</button>
      </div>
      <div className="mb-3 rounded-lg border border-sky-400/30 bg-sky-500/10 p-2 text-xs text-sky-100">⚖ Competitive balance: in every PvP mode all combatants use the same normalized base stats (HP, attack, defense…). Your level, equipment and skill points do not apply — only your element choices, fusions and skill matter.</div>
      {tab === "practice" ? (
        <div className="grid grid-cols-[1fr_380px] gap-4">
          <Panel title="Local practice matches">
            <div className="mb-3 rounded bg-amber-500/10 p-2 text-xs text-amber-200">These matches run locally against AI bots using the same spell engine. They are <b>not</b> online multiplayer.</div>
            <div className="grid grid-cols-2 gap-2">{PVP.map((p) => (<button key={p.id} onClick={() => setMode(p.id)} className={`glass p-3 text-left ${mode === p.id ? "ring-2 ring-amber-300" : ""}`}><div className="flex items-center gap-2"><span className="text-2xl">{p.icon}</span><b>{p.name}</b></div><div className="text-xs text-white/60">{p.desc}</div></button>))}</div>
            {mode === "custom" && (
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <label>Bots: {bots}<input type="range" min={1} max={7} value={bots} onChange={(e) => setBots(Number(e.target.value))} className="w-full" /></label>
                <label>Score limit: {score}<input type="range" min={3} max={30} value={score} onChange={(e) => setScore(Number(e.target.value))} className="w-full" /></label>
                <label>Time limit: {time}s<input type="range" min={60} max={600} step={30} value={time} onChange={(e) => setTime(Number(e.target.value))} className="w-full" /></label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={team} onChange={(e) => setTeam(e.target.checked)} /> Team mode</label>
              </div>
            )}
          </Panel>
          <Panel title="Arena">
            <ArenaPicker value={arena} onChange={setArena} />
            <Btn variant="primary" className="mt-3 w-full" onClick={start}>{mode === "ranked" ? "Find ranked practice match" : "Start match"}</Btn>
          </Panel>
        </div>
      ) : <OnlineRooms />}
    </div>
  );
}

export function MatchmakingScreen() {
  const go = useGame((s) => s.go);
  const cfg = useGame((s) => s.config);
  const rating = useGame((s) => s.save.rating);
  const [phase, setPhase] = useState<"search" | "found">("search");
  const [opp] = useState(() => ({ name: ["Kaito", "Mizuki", "Ryuga", "Sakura"][Math.floor(Math.random() * 4)], rating: rating + Math.round((Math.random() - 0.5) * 200) }));
  useEffect(() => { const t = setTimeout(() => setPhase("found"), 2600); return () => clearTimeout(t); }, []);
  return (
    <div className="grid h-full place-items-center">
      <Panel title="Ranked Arena — Matchmaking" className="w-[520px] text-center">
        <div className="mb-2 text-xs text-amber-200">Offline bot pool: matches you with an AI opponent near your rating. This is not an online opponent.</div>
        {phase === "search" ? (<><div className="mx-auto my-6 h-20 w-20 rounded-full border-4 border-amber-300 border-t-transparent" style={{ animation: "spin-slow 1s linear infinite" }} /><div>Searching for a bot near rating {rating}…</div><Btn variant="ghost" className="mt-4" onClick={() => go("pvp")}>Cancel</Btn></>) : (
          <><div className="my-4 flex items-center justify-around"><div><div className="text-3xl">🧙</div><b>You</b><div className="text-sm">Rating {rating}</div></div><div className="text-3xl font-black text-rose-300">VS</div><div><div className="text-3xl">🤖</div><b>{opp.name} (bot)</b><div className="text-sm">Rating ~{opp.rating}</div></div></div>
            <div className="text-xs text-white/60">Win: about +{Math.round(24 * (1 - 1 / (1 + Math.pow(10, (opp.rating - rating) / 400))))} · Lose: about −{Math.round(24 / (1 + Math.pow(10, (opp.rating - rating) / 400)))}</div>
            <Btn variant="primary" className="mt-4 w-full" onClick={() => startMatch({ ...cfg, mode: "ranked" })}>Ready — fight!</Btn></>
        )}
      </Panel>
    </div>
  );
}

// ───────────── Online rooms (real server-backed lobbies) ─────────────
interface RoomRow { code: string; name: string; mode: string; arena: string; maxPlayers: number; players: number }
interface RoomDetail { room: { code: string; name: string; mode: string; arena: string; hostId: string; maxPlayers: number; scoreLimit: number; timeLimit: number; teamMode: boolean; status: string }; players: { clientId: string; name: string; level: number; team: number; ready: boolean }[] }

function clientId() {
  let id = localStorage.getItem("ec-client-id");
  if (!id) { id = "c" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem("ec-client-id", id); }
  return id;
}

async function api(body?: Record<string, unknown>, query = ""): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(`/api/rooms${query}`, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
    const data = await res.json();
    return { ok: res.ok, data };
  } catch { return { ok: false, data: { error: "Network error — server unreachable" } }; }
}

function OnlineRooms() {
  const save = useGame((s) => s.save);
  const [cid, setCid] = useState("");
  const [list, setList] = useState<RoomRow[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ModeId>("2v2"); const [arena, setArena] = useState("storm"); const [joinCode, setJoinCode] = useState("");
  useEffect(() => setCid(clientId()), []);
  const refresh = useCallback(async () => { const r = await api(undefined, ""); if (r.ok) setList((r.data.rooms as RoomRow[]) ?? []); }, []);
  useEffect(() => { if (code) return; void refresh(); const id = setInterval(refresh, 3000); return () => clearInterval(id); }, [code, refresh]);
  const me = { clientId: cid, name: save.name, level: save.level };
  const create = async () => { const r = await api({ action: "create", ...me, mode, arena, roomName: `${save.name}'s ${mode} room`, scoreLimit: 10, timeLimit: 300 }); if (r.ok) { setCode((r.data as unknown as RoomDetail).room.code); setError(""); } else setError(String(r.data.error)); };
  const join = async (c: string) => { const r = await api({ action: "join", code: c, ...me }); if (r.ok) { setCode(c.toUpperCase()); setError(""); } else setError(String(r.data.error)); };
  if (code) return <RoomLobby code={code} cid={cid} onLeave={() => setCode(null)} />;
  return (
    <div className="grid grid-cols-[1fr_380px] gap-4">
      <Panel title="Open rooms" right={<Btn onClick={refresh}>Refresh</Btn>}>
        <div className="mb-2 text-xs text-white/60">Rooms are stored on the server (PostgreSQL). Lobby, teams, ready-checks and host controls are validated server-side.</div>
        {error && <div className="mb-2 rounded bg-rose-500/20 p-2 text-sm text-rose-200">{error}</div>}
        {list.length === 0 && <div className="p-6 text-center text-white/50">No open rooms. Create one!</div>}
        {list.map((r) => (<div key={r.code} className="mb-2 flex items-center gap-3 rounded-lg bg-white/5 p-2"><div className="flex-1"><b>{r.name}</b><div className="text-xs text-white/60">{r.mode} · {ARENAS.find((a) => a.id === r.arena)?.name} · {r.players}/{r.maxPlayers}</div></div><span className="chip">{r.code}</span><Btn onClick={() => join(r.code)} disabled={r.players >= r.maxPlayers}>Join</Btn></div>))}
        <div className="mt-3 flex gap-2"><input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} maxLength={5} placeholder="CODE" className="w-28 rounded-lg border border-white/20 bg-black/40 px-3 py-2 text-center tracking-widest outline-none" /><Btn onClick={() => join(joinCode)} disabled={joinCode.length < 4}>Join by code</Btn></div>
      </Panel>
      <Panel title="Create room">
        <label className="mb-2 block text-sm">Mode<select value={mode} onChange={(e) => setMode(e.target.value as ModeId)} className="mt-1 w-full rounded-lg border border-white/20 bg-black/40 px-2 py-2">{PVP.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="mb-3 max-h-60 overflow-auto"><ArenaPicker value={arena} onChange={setArena} /></div>
        <Btn variant="primary" className="w-full" onClick={create} disabled={!cid}>Create room</Btn>
      </Panel>
    </div>
  );
}

function RoomLobby({ code, cid, onLeave }: { code: string; cid: string; onLeave: () => void }) {
  const save = useGame((s) => s.save);
  const [d, setD] = useState<RoomDetail | null>(null);
  const [error, setError] = useState("");
  const launched = useRef(false);
  const load = useCallback(async () => {
    const r = await api(undefined, `?code=${code}&client=${cid}`);
    if (!r.ok) { setError(String(r.data.error)); if (r.data.error === "Room not found") onLeave(); return; }
    setD(r.data as unknown as RoomDetail);
  }, [code, cid, onLeave]);
  useEffect(() => { void load(); const id = setInterval(load, 1200); return () => clearInterval(id); }, [load]);
  const act = async (body: Record<string, unknown>) => { const r = await api({ ...body, code, clientId: cid, name: save.name, level: save.level }); if (!r.ok) setError(String(r.data.error)); else { setError(""); setD(r.data as unknown as RoomDetail); } };
  useEffect(() => {
    if (!d || d.room.status !== "started" || launched.current) return;
    launched.current = true;
    const r = d.room;
    const cfg: MatchConfig = { mode: r.mode as ModeId, arena: r.arena, bots: Math.max(1, r.maxPlayers - 1), teamMode: r.teamMode, scoreLimit: r.scoreLimit, timeLimit: r.timeLimit, roomCode: r.code, label: `Room ${r.code} (bot stand-ins)` };
    startMatch(cfg);
  }, [d]);
  if (!d) return <Panel>Loading room…</Panel>;
  const { room, players } = d; const isHost = room.hostId === cid; const mine = players.find((p) => p.clientId === cid);
  const leave = async () => { await api({ action: "leave", code, clientId: cid }); onLeave(); };
  return (
    <div className="grid grid-cols-[1fr_360px] gap-4">
      <Panel title={`Room ${room.code} — ${room.name}`} right={<Btn variant="ghost" onClick={leave}>Leave</Btn>}>
        {error && <div className="mb-2 rounded bg-rose-500/20 p-2 text-sm text-rose-200">{error}</div>}
        <div className="mb-3 rounded bg-amber-500/10 p-2 text-xs text-amber-200">Lobby state is real and server-validated. <b>Live match netcode is not implemented in this build:</b> pressing Start launches a local practice match in which other slots are filled by bots.</div>
        <div className="mb-2 text-sm text-white/70">{room.mode} · {ARENAS.find((a) => a.id === room.arena)?.name} · first to {room.scoreLimit} · {room.timeLimit}s · {players.length}/{room.maxPlayers} players</div>
        <div className={`grid gap-3 ${room.teamMode ? "grid-cols-2" : "grid-cols-1"}`}>
          {(room.teamMode ? [0, 1] : [-1]).map((t) => (
            <div key={t} className="rounded-lg bg-black/30 p-2">
              {room.teamMode && <div className={`mb-1 text-sm font-bold ${t === 0 ? "text-sky-300" : "text-rose-300"}`}>Team {t === 0 ? "Blue" : "Red"}</div>}
              {players.filter((p) => t === -1 || p.team === t).map((p) => (<div key={p.clientId} className="mb-1 flex items-center gap-2 rounded bg-white/5 p-2 text-sm"><span>{p.clientId === room.hostId ? "👑" : "🧙"}</span><b className="flex-1">{p.name}{p.clientId === cid ? " (you)" : ""}</b><span className="text-xs text-white/50">Lv {p.level}</span><span className={p.ready ? "text-emerald-300" : "text-white/40"}>{p.ready ? "READY" : "…"}</span></div>))}
              {room.teamMode && mine?.team !== t && <Btn className="mt-1 w-full" onClick={() => act({ action: "team", team: t })}>Join this team</Btn>}
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Match settings">
        {isHost ? (<>
          <div className="mb-2 max-h-56 overflow-auto"><ArenaPicker value={room.arena} onChange={(a) => act({ action: "settings", arena: a })} /></div>
          <label className="mb-2 block text-sm">Score limit: {room.scoreLimit}<input type="range" min={3} max={30} value={room.scoreLimit} onChange={(e) => act({ action: "settings", scoreLimit: Number(e.target.value) })} className="w-full" /></label>
          <Btn variant="primary" className="w-full" onClick={() => act({ action: "start" })}>Start match</Btn>
        </>) : (<>
          <div className="mb-3 text-sm text-white/70">Waiting for the host to start. Settings are controlled by the host.</div>
          <Btn variant={mine?.ready ? "ghost" : "primary"} className="w-full" onClick={() => act({ action: "ready", ready: !mine?.ready })}>{mine?.ready ? "Cancel ready" : "I'm ready"}</Btn>
        </>)}
      </Panel>
    </div>
  );
}
