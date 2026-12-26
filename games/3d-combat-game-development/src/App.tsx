import { useEffect, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent } from "react";
import { sfx } from "./game/audio";
import { SKILLS, WEAPONS } from "./game/data";
import type { HudState } from "./game/data";
import { Game } from "./game/engine";

export default function App() {
  const mount = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [muted, setMuted] = useState(false);
  const [isTouch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const [error, setError] = useState(false);

  useEffect(() => {
    try {
      game.current = new Game(mount.current!, overlay.current!, setHud);
    } catch (e) {
      console.error(e);
      setError(true);
    }
    return () => {
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  const g = () => game.current!;
  const playing = hud && (hud.phase === "playing" || hud.phase === "paused" || hud.phase === "upgrade");

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#090714] font-sans text-white touch-none">
      <div ref={mount} className="absolute inset-0 cursor-crosshair" />
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />

      {error && <Center><p className="text-xl">WebGL is required to play this game.</p></Center>}

      {hud && playing && <Hud hud={hud} game={g} isTouch={isTouch} />}
      {hud && isTouch && hud.phase === "playing" && <TouchControls hud={hud} game={g} />}

      {hud?.banner && playing && (
        <div key={hud.banner.id} className="banner pointer-events-none absolute inset-x-0 top-[20%] text-center">
          <div className="title-text text-4xl font-black italic tracking-widest sm:text-6xl">{hud.banner.text}</div>
          {hud.banner.sub && <div className="mt-1 text-sm uppercase tracking-[0.4em] text-indigo-200">{hud.banner.sub}</div>}
        </div>
      )}

      {hud?.phase === "menu" && (
        <div className="absolute inset-0 overflow-y-auto bg-gradient-to-b from-[#090714]/90 via-[#090714]/45 to-[#090714]/95">
          <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-5 p-5 text-center">
            <div>
              <h1 className="title-text text-5xl font-black italic tracking-tight sm:text-8xl">RIFTBREAKER</h1>
              <p className="text-xs uppercase tracking-[0.5em] text-indigo-300 sm:text-sm">3D Arena Combat</p>
            </div>
            <button onClick={() => g().start()} className="rounded-xl bg-gradient-to-b from-amber-300 to-orange-600 px-12 py-4 text-2xl font-black uppercase tracking-widest text-slate-900 shadow-[0_0_40px_rgba(251,146,60,0.6)] transition hover:scale-105 active:scale-95">
              Fight
            </button>
            <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-5">
              {WEAPONS.map((w, i) => (
                <div key={w.id} className="rounded-lg border bg-black/55 p-3" style={{ borderColor: w.css + "77" }}>
                  <div className="text-3xl">{w.icon}</div>
                  <div className="font-bold" style={{ color: w.css }}>{i + 1}. {w.name}</div>
                  <div className="mt-1 text-xs text-slate-300">{w.primary}</div>
                  <div className="text-xs text-slate-400">Special: {w.secondary}</div>
                </div>
              ))}
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
              {SKILLS.map((s) => (
                <div key={s.id} className="rounded-lg border border-white/10 bg-black/55 p-2 text-sm">
                  <span className="mr-1">{s.icon}</span><b>[{s.key}] {s.name}</b>
                  <div className="text-xs text-slate-400">{s.desc}</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-slate-300">
              <span><Key>WASD</Key> Move</span>
              <span><Key>Mouse</Key> Aim</span>
              <span><Key>Left click</Key> Attack (hold)</span>
              <span><Key>Right click / Shift</Key> Special</span>
              <span><Key>Space</Key> Dodge</span>
              <span><Key>1–5 / Wheel</Key> Weapon</span>
              <span><Key>Esc</Key> Pause</span>
              <span><Key>M</Key> Mute</span>
            </div>
            <p className="text-xs text-amber-200/80">Tip: dodge through an attack at the last moment for a PERFECT slow-motion window. Frozen enemies take +30% damage.</p>
          </div>
        </div>
      )}

      {hud?.phase === "upgrade" && (
        <Center>
          <h2 className="title-text text-4xl font-black italic sm:text-5xl">WAVE {hud.wave} CLEARED</h2>
          <p className="mb-5 mt-1 uppercase tracking-widest text-indigo-200">Choose a blessing</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {hud.choices.map((c) => (
              <button key={c.id} onClick={() => g().chooseUpgrade(c.id)} className="card-in w-64 rounded-xl border-2 border-indigo-400/50 bg-gradient-to-b from-indigo-950 to-black p-4 transition hover:-translate-y-2 hover:border-amber-300 hover:shadow-[0_0_35px_rgba(252,211,77,0.45)] sm:w-52 sm:p-6">
                <div className="text-4xl sm:text-5xl">{c.icon}</div>
                <div className="mt-2 text-lg font-extrabold">{c.name}</div>
                <div className="text-sm text-slate-300">{c.desc}</div>
              </button>
            ))}
          </div>
        </Center>
      )}

      {hud?.phase === "paused" && (
        <Center>
          <h2 className="title-text mb-5 text-5xl font-black italic">PAUSED</h2>
          <div className="flex gap-3">
            <Btn onClick={() => g().togglePause()}>Resume</Btn>
            <Btn onClick={() => g().start()}>Restart</Btn>
            <Btn onClick={() => g().toMenu()}>Menu</Btn>
          </div>
        </Center>
      )}

      {hud?.phase === "dead" && (
        <Center>
          <h2 className="text-6xl font-black italic text-red-500 drop-shadow-[0_0_25px_rgba(239,68,68,0.8)]">YOU FELL</h2>
          <div className="my-6 grid grid-cols-4 gap-5 text-center">
            {[["Score", hud.score], ["Wave", hud.wave], ["Kills", hud.kills], ["Best combo", hud.bestCombo]].map(([l, v]) => (
              <div key={l}>
                <div className="text-3xl font-black text-amber-300">{v}</div>
                <div className="text-xs uppercase tracking-widest text-slate-400">{l}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <Btn onClick={() => g().start()}>Fight again</Btn>
            <Btn onClick={() => g().toMenu()}>Menu</Btn>
          </div>
        </Center>
      )}

      <button
        onClick={(e) => {
          sfx.unlock();
          sfx.setMuted(!sfx.muted);
          setMuted(sfx.muted);
          e.currentTarget.blur();
        }}
        onPointerEnter={() => setMuted(sfx.muted)}
        aria-label={muted ? "Unmute" : "Mute"}
        className="absolute right-3 top-3 z-20 rounded-lg bg-black/50 px-3 py-2 text-lg hover:bg-black/80"
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
}

function Hud({ hud, game, isTouch }: { hud: HudState; game: () => Game; isTouch: boolean }) {
  const w = WEAPONS[hud.weapon];
  const hpPct = (hud.hp / hud.maxHp) * 100;
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute left-3 top-3 w-52 sm:w-80">
        <div className="relative h-6 overflow-hidden rounded-md border border-white/20 bg-black/60">
          <div className="absolute inset-y-0 left-0 bg-white/60 transition-all delay-200 duration-500" style={{ width: `${hpPct}%` }} />
          <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-rose-700 to-red-500" style={{ width: `${hpPct}%` }} />
          <div className="relative text-center text-sm font-bold leading-6 drop-shadow">{Math.ceil(hud.hp)} / {hud.maxHp}</div>
        </div>
        <div className="mt-1 h-3 overflow-hidden rounded border border-white/10 bg-black/60">
          <div className={`h-full bg-gradient-to-r from-amber-500 to-yellow-200 ${hud.rage >= 100 ? "animate-pulse" : ""}`} style={{ width: `${hud.rage}%` }} />
        </div>
        <div className="mt-2 flex gap-1">
          {Array.from({ length: hud.maxDashes }, (_, i) => (
            <div key={i} className={`h-2 w-8 -skew-x-12 ${i < hud.dashes ? "bg-cyan-300 shadow-[0_0_8px_#67e8f9]" : "bg-white/15"}`} />
          ))}
        </div>
      </div>

      <div className="absolute right-16 top-3 text-right">
        <div className="text-xl font-black sm:text-2xl">{hud.score.toLocaleString()}</div>
        <div className="text-xs uppercase tracking-widest text-indigo-200">Wave {hud.wave} · {hud.enemies} foes</div>
      </div>

      {hud.boss && (
        <div className="absolute left-1/2 top-24 w-[min(34rem,85vw)] -translate-x-1/2 sm:top-14">
          <div className="text-center text-sm font-black uppercase tracking-[0.3em] text-red-300">Crimson Warlord</div>
          <div className="h-3 overflow-hidden rounded border border-red-300/40 bg-black/70">
            <div className="h-full bg-gradient-to-r from-red-800 to-pink-500" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
          </div>
        </div>
      )}

      {hud.combo > 1 && (
        <div className="absolute right-4 top-[30%] text-right">
          <div key={hud.combo} className="combo-pop text-5xl font-black italic sm:text-6xl" style={{ color: hud.combo > 40 ? "#ff4d6d" : hud.combo > 15 ? "#ffd23f" : "#ffffff" }}>
            {hud.combo}
          </div>
          <div className="text-xs font-bold uppercase tracking-[0.3em]">
            {hud.combo > 60 ? "Godlike!" : hud.combo > 40 ? "Savage!" : hud.combo > 20 ? "Brutal!" : "Combo"}
          </div>
          <div className="ml-auto mt-1 h-1 w-20 bg-white/20">
            <div className="ml-auto h-full bg-white" style={{ width: `${Math.max(0, hud.comboTimer) * 100}%` }} />
          </div>
        </div>
      )}

      <div className={`absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 ${isTouch ? "top-16 sm:top-auto sm:bottom-3" : "bottom-3"}`}>
        {!isTouch && (
          <div className="flex items-end gap-2">
            {SKILLS.map((s, i) => {
              const ult = s.id === "ult";
              const frac = ult ? 1 - hud.rage / 100 : hud.skillMax[i] ? hud.skillCd[i] / hud.skillMax[i] : 0;
              return (
                <Slot key={s.id} icon={s.icon} label={s.key} frac={frac} title={`${s.name}: ${s.desc}`}
                  text={ult ? (hud.rage < 100 ? `${Math.floor(hud.rage)}%` : "") : hud.skillCd[i] > 0 ? Math.ceil(hud.skillCd[i]).toString() : ""}
                  glow={ult && hud.rage >= 100 ? "#ffd23f" : undefined}
                />
              );
            })}
            <div className="mx-1 h-12 w-px bg-white/20" />
            <Slot icon="✴️" label="RMB" frac={hud.secondaryCd / hud.secondaryMax} title={w.secondary}
              text={hud.secondaryCd > 0 ? hud.secondaryCd.toFixed(1) : ""} glow={hud.secondaryCd <= 0 ? w.css : undefined} />
          </div>
        )}
        <div className="pointer-events-auto flex gap-1 rounded-xl bg-black/55 p-1">
          {WEAPONS.map((x, i) => (
            <button key={x.id} tabIndex={-1} onPointerDown={() => game().selectWeapon(i)}
              className={`relative h-10 w-11 rounded-lg border-2 text-xl transition sm:w-14 ${i === hud.weapon ? "scale-110 bg-white/15" : "border-transparent opacity-60 hover:opacity-100"}`}
              style={{ borderColor: i === hud.weapon ? x.css : "transparent" }}>
              {x.icon}
              <span className="absolute bottom-0 right-1 text-[10px] font-bold">{i + 1}</span>
            </button>
          ))}
        </div>
        <div className="whitespace-nowrap text-xs font-bold" style={{ color: w.css }}>
          {w.name} <span className="font-normal text-slate-300">· {w.secondary}</span>
        </div>
      </div>
    </div>
  );
}

function Slot({ icon, label, frac, text, title, glow }: { icon: string; label: string; frac: number; text: string; title: string; glow?: string }) {
  return (
    <div title={title} className="relative h-14 w-14 overflow-hidden rounded-xl border-2 bg-black/65" style={{ borderColor: glow ?? "rgba(255,255,255,0.2)", boxShadow: glow ? `0 0 14px ${glow}` : undefined }}>
      <div className="flex h-full items-center justify-center text-2xl">{icon}</div>
      <div className="absolute inset-x-0 bottom-0 bg-black/70" style={{ height: `${Math.max(0, Math.min(1, frac)) * 100}%` }} />
      <div className="absolute inset-0 flex items-center justify-center text-base font-black drop-shadow-[0_0_3px_black]">{text}</div>
      <div className="absolute left-1 top-0 text-[10px] font-bold text-slate-200">{label}</div>
    </div>
  );
}

function TouchControls({ hud, game }: { hud: HudState; game: () => Game }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 3);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 3);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    setKnob({ x, y });
    game().setTouchMove(x, y);
  };
  const end = () => {
    setKnob({ x: 0, y: 0 });
    game().setTouchMove(0, 0);
  };
  useEffect(() => () => {
    game()?.setTouchMove(0, 0);
    game()?.press("attackUp");
  }, [game]);

  const btn = (cmd: Parameters<Game["press"]>[0], label: string, cls: string, dim = false) => (
    <button
      className={`pointer-events-auto absolute flex items-center justify-center rounded-full border-2 border-white/30 bg-black/55 active:scale-90 ${cls} ${dim ? "opacity-35" : ""}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        game().press(cmd);
      }}
      onPointerUp={() => cmd === "attackDown" && game().press("attackUp")}
      onPointerCancel={() => cmd === "attackDown" && game().press("attackUp")}
    >
      {label}
    </button>
  );

  return (
    <div className="pointer-events-none absolute inset-0">
      <div
        className="pointer-events-auto absolute bottom-6 left-4 h-32 w-32 rounded-full border-2 border-white/20 bg-white/5"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-white/40" style={{ transform: `translate(calc(-50% + ${knob.x * 40}px), calc(-50% + ${knob.y * 40}px))` }} />
      </div>
      <div className="absolute bottom-4 right-4">
        {btn("attackDown", "⚔️", "bottom-0 right-0 h-20 w-20 text-3xl")}
        {btn("secondary", "✴️", "bottom-1 right-24 h-14 w-14 text-xl", hud.secondaryCd > 0)}
        {btn("dodge", "💨", "bottom-20 right-20 h-14 w-14 text-xl", hud.dashes < 1)}
        {btn("cycle", "🔁", "bottom-24 right-2 h-12 w-12 text-lg")}
        {btn("whirl", "🌪️", "bottom-40 right-0 h-12 w-12 text-lg", hud.skillCd[0] > 0)}
        {btn("frost", "❄️", "bottom-40 right-14 h-12 w-12 text-lg", hud.skillCd[1] > 0)}
        {btn("meteor", "☄️", "bottom-36 right-28 h-12 w-12 text-lg", hud.skillCd[2] > 0)}
        {btn("ult", "🌟", "bottom-20 right-36 h-12 w-12 text-lg", hud.rage < 100)}
      </div>
    </div>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-y-auto bg-black/65 p-4 text-center backdrop-blur-sm">{children}</div>
);

const Btn = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => (
  <button onClick={onClick} className="rounded-lg border border-white/30 bg-white/10 px-5 py-3 font-bold uppercase tracking-wider transition hover:bg-white/25">{children}</button>
);

const Key = ({ children }: { children: React.ReactNode }) => (
  <kbd className="rounded border border-white/25 bg-white/10 px-1.5 py-0.5 text-xs font-bold text-white">{children}</kbd>
);
