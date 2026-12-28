import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { sfx } from "./game/audio";
import type { HudState } from "./game/data";
import { Game } from "./game/engine";
import { Hud, TouchControls } from "./ui/CombatHud";
import { Icon } from "./ui/Icons";
import { Menu } from "./ui/Menu";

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
    return () => { game.current?.dispose(); game.current = null; };
  }, []);

  useEffect(() => { if (hud) setMuted(sfx.muted); }, [hud]);
  const g = useCallback(() => game.current!, []);
  const playing = hud && (hud.phase === "playing" || hud.phase === "paused" || hud.phase === "upgrade");
  const surgeBanner = hud?.banner?.text === "RIFT SURGE" || hud?.banner?.text === "RIFT SEALED" || hud?.banner?.text === "RIFT ERUPTED";

  return <div className="rift-shell fixed inset-0 select-none overflow-hidden bg-[#090714] font-sans text-white touch-none">
    <div ref={mount} className="absolute inset-0 cursor-crosshair" />
    <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" />
    {error && <Center><p className="rift-error">WebGL is required to play this game.</p></Center>}
    {hud && playing && <Hud hud={hud} game={g} isTouch={isTouch} />}
    {hud && isTouch && hud.phase === "playing" && <TouchControls hud={hud} game={g} />}

    {hud?.banner && playing && (!isTouch || !surgeBanner) && <div key={hud.banner.id} className={`rift-banner banner ${surgeBanner ? "rift-banner--surge" : ""}`}><b>{hud.banner.text}</b>{hud.banner.sub && <span>{hud.banner.sub}</span>}</div>}

    {hud?.phase === "menu" && <Menu hud={hud} game={g} />}

    {hud?.phase === "upgrade" && <Center scroll>
      <div className="rift-overlay__panel rift-overlay__panel--upgrade">
        <div className="rift-overlay__eyebrow"><i /> THE RIFT GROWS STRONGER</div>
        <h2 className="rift-overlay__title">WAVE {hud.wave} CLEARED</h2><p className="rift-overlay__sub">Choose a blessing</p>
        {hud.contract?.status === "complete" && <p className="rift-overlay__reward"><Icon name="target" /> Contract complete! +{hud.contract.reward} score · +{hud.contract.rage} rage</p>}
        {hud.choices.length ? <div className="rift-upgrades">{hud.choices.map((c, i) => {
          const count = hud.blessings.find((b) => b.id === c.id)?.count ?? 0;
          return <button key={c.id} onClick={() => g().chooseUpgrade(c.id)} aria-label={`${i + 1}: ${c.name} — ${c.desc}`} className="rift-upgrade card-in"><kbd>{i + 1}</kbd><span>{c.icon}</span><b>{c.name}</b><p>{c.desc}</p><small>{count ? `Stack ${count + 1} / ${c.maxStacks}` : c.maxStacks === 1 ? "One-time blessing" : `Stack 1 / ${c.maxStacks}`}</small></button>;
        })}</div> : <p className="rift-overlay__empty">All blessings mastered. The rift is yours to conquer.</p>}
        <div className="rift-overlay__actions"><button className="rift-button rift-button--secondary" onClick={() => g().rerollUpgrades()} disabled={!hud.rerolls}><kbd>R</kbd> {hud.rerolls ? "Reroll (1)" : "No reroll"}</button><button className="rift-button rift-button--quiet" onClick={() => g().skipUpgrade()}>{hud.choices.length ? "Skip blessing" : "Continue"}</button></div>
      </div>
    </Center>}

    {hud?.phase === "paused" && <Center scroll>
      <div className="rift-overlay__panel">
        <div className="rift-overlay__eyebrow"><i /> TAKE A BREATH</div><h2 className="rift-overlay__title">PAUSED</h2><p className="rift-overlay__sub">The rift can wait.</p>
        <Blessings hud={hud} />
        <div className="rift-overlay__actions"><button className="rift-button rift-button--primary" onClick={() => g().togglePause()}>Resume</button><button className="rift-button rift-button--secondary" onClick={() => g().start()}>Restart</button><button className="rift-button rift-button--quiet" onClick={() => g().toMenu()}>Menu</button></div>
      </div>
    </Center>}

    {hud?.phase === "dead" && <Center scroll>
      <div className="rift-overlay__panel">
        <div className="rift-overlay__eyebrow"><i /> THE RIFT CLAIMS ANOTHER</div><h2 className="rift-overlay__title rift-overlay__title--dead">YOU FELL</h2>
        {hud.newBest && <p className="rift-overlay__reward"><Icon name="ult" /> New personal best!</p>}
        <div className="rift-death-stats">{[["Score", hud.score], ["Wave", hud.wave], ["Kills", hud.kills], ["Best combo", hud.bestCombo]].map(([label, value]) => <div key={label}><b>{value}</b><span>{label}</span></div>)}</div>
        <div className="rift-overlay__actions"><button className="rift-button rift-button--primary" onClick={() => g().start()}>Fight again</button><button className="rift-button rift-button--quiet" onClick={() => g().toMenu()}>Menu</button></div>
      </div>
    </Center>}

    <button className={`rift-sound ${hud?.phase === "menu" ? "rift-sound--menu" : ""}`} onClick={(e) => { sfx.unlock(); sfx.setMuted(!sfx.muted); setMuted(sfx.muted); e.currentTarget.blur(); }} onPointerEnter={() => setMuted(sfx.muted)} aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute (M)" : "Mute (M)"}><Icon name={muted ? "muted" : "sound"} /></button>
  </div>;
}

function Blessings({ hud }: { hud: HudState }) {
  return <div className="rift-blessings"><p>Your blessings</p>{hud.blessings.length ? <div>{hud.blessings.map((b) => <span key={b.id} title={b.name}>{b.icon} {b.name} <b>×{b.count}</b></span>)}</div> : <small>No blessings yet. Clear a wave to choose one.</small>}</div>;
}

function Center({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  return <div className={`rift-overlay ${scroll ? "is-scroll" : ""}`}>{children}</div>;
}
