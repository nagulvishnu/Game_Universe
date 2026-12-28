import { useEffect, useState } from "react";
import type { CSSProperties, PointerEvent as RPointerEvent } from "react";
import { WEAPONS, characterFor, getSkills } from "../game/data";
import type { Contract, EnemyIndicator, HudState, SurgeMarker, SurgeState } from "../game/data";
import type { Game } from "../game/engine";
import { SURGE } from "../game/surge";
import { CharacterArt } from "./CharacterArt";
import { Icon, skillIcon } from "./Icons";

export function Hud({ hud, game, isTouch }: { hud: HudState; game: () => Game; isTouch: boolean }) {
  const c = characterFor(hud.character);
  const w = WEAPONS[hud.weapon];
  const skills = getSkills(c.id);
  const hpPct = (hud.hp / hud.maxHp) * 100;
  return <div className="rift-hud" style={{ "--accent": c.css } as CSSProperties}>
    <div className="rift-hud__player">
      <div className="rift-hud__portrait"><CharacterArt character={c} /></div>
      <div className="rift-hud__vitals">
        <div className="rift-hud__identity"><b>{c.name}</b><span>{c.role}</span></div>
        <div className="rift-meter rift-meter--health" role="progressbar" aria-label="Health" aria-valuenow={Math.ceil(hud.hp)} aria-valuemin={0} aria-valuemax={hud.maxHp}><i style={{ width: `${hpPct}%` }} /><span>{Math.ceil(hud.hp)} <small>/ {hud.maxHp}</small></span></div>
        <div className="rift-meter rift-meter--rage" role="progressbar" aria-label="Rage" aria-valuenow={Math.floor(hud.rage)} aria-valuemin={0} aria-valuemax={100}><i className={hud.rage >= 100 ? "is-ready" : ""} style={{ width: `${hud.rage}%` }} /><span>RAGE <b>{Math.floor(hud.rage)}%</b></span></div>
        <div className="rift-hud__dashes" aria-label={`${hud.dashes} of ${hud.maxDashes} dodge charges`}><Icon name="dodge" />{Array.from({ length: hud.maxDashes }, (_, i) => <i key={i} className={i < hud.dashes ? "is-ready" : ""} />)}{hud.shield > 0 && <b><Icon name="shield" /> {Math.ceil(hud.shield)} <small>{Math.ceil(hud.shieldTime)}s</small></b>}</div>
      </div>
    </div>

    <div className="rift-hud__score"><span>SCORE</span><b>{hud.score.toLocaleString()}</b><small>Wave {hud.wave} <i>·</i> {hud.enemies} foes</small></div>
    {hud.phase === "playing" && <button className="rift-pause" onClick={() => game().togglePause()} aria-label="Pause game" title="Pause (Esc / P)"><Icon name="pause" /></button>}
    {hud.contract && <ContractHud contract={hud.contract} />}
    {(hud.surge || hud.surgeBuff > 0) && <SurgeHud surge={hud.surge} buff={hud.surgeBuff} />}
    {hud.phase === "playing" && <Indicators indicators={hud.indicators} surge={hud.surgeMarker} />}

    {hud.boss && <div className="rift-boss"><div><span>CRIMSON WARLORD</span><b>{Math.ceil(hud.boss.hp)} / {hud.boss.max}</b></div><div><i style={{ width: `${hud.boss.hp / hud.boss.max * 100}%` }} /></div></div>}
    {hud.combo > 1 && <div className="rift-combo"><b key={hud.combo} className="combo-pop" style={{ color: hud.combo > 40 ? "#ff657f" : hud.combo > 15 ? "#ffce70" : "#fff" }}>{hud.combo}<small>×</small></b><span>{hud.combo > 60 ? "Godlike!" : hud.combo > 40 ? "Savage!" : hud.combo > 20 ? "Brutal!" : "Combo"}</span><i><i style={{ width: `${Math.max(0, hud.comboTimer) * 100}%` }} /></i></div>}

    <div className={`rift-hotbar ${isTouch ? "is-touch" : ""}`}>
      <div className="rift-hotbar__skills" aria-label="Abilities">
        {[0, 1, 2, 4, 5, 6, 3].map((i) => {
          const s = skills[i];
          const ult = s.id === "ult";
          const frac = ult ? 1 - hud.rage / 100 : hud.skillMax[i] ? hud.skillCd[i] / hud.skillMax[i] : 0;
          const ready = ult ? hud.rage >= 100 : hud.skillCd[i] <= 0;
          return <button key={s.id} type="button" onClick={() => game().cast(i)} disabled={hud.phase !== "playing" || !ready} aria-label={ult ? "Ultimate" : s.name} title={`${s.name}: ${s.desc} (${s.key})`} data-skill={s.id} className={`rift-slot ${s.id === "signature" ? "is-signature" : ""} ${ult ? "is-ultimate" : ""} ${ready ? "is-ready" : ""} ${i === 4 || i === 3 ? "is-group" : ""}`} style={{ "--slot-color": ult ? "#ffd46f" : s.id === "signature" ? c.css : "#8ca6ff" } as CSSProperties}>
            <Icon name={skillIcon(s, c.id)} /><i style={{ height: `${Math.max(0, Math.min(1, frac)) * 100}%` }} /><kbd>{s.key}</kbd><b>{ult ? (hud.rage < 100 ? `${Math.floor(hud.rage)}%` : "") : hud.skillCd[i] > 0 ? Math.ceil(hud.skillCd[i]) : ""}</b>
          </button>;
        })}
        {!isTouch && <button type="button" onClick={() => game().castSecondary()} disabled={hud.phase !== "playing" || hud.secondaryCd > 0} aria-label="Weapon special" title={w.secondary} className={`rift-slot rift-slot--secondary ${hud.secondaryCd <= 0 ? "is-ready" : ""}`} style={{ "--slot-color": w.css } as CSSProperties}><Icon name="special" /><i style={{ height: `${hud.secondaryMax ? Math.max(0, Math.min(1, hud.secondaryCd / hud.secondaryMax)) * 100 : 0}%` }} /><kbd>RMB</kbd><b>{hud.secondaryCd > 0 ? hud.secondaryCd.toFixed(1) : ""}</b></button>}
      </div>
      <div className="rift-hotbar__weapons" aria-label="Weapons">
        {WEAPONS.map((x, i) => <button key={x.id} type="button" tabIndex={-1} aria-label={`${i + 1}: ${x.name}`} title={`${i + 1}: ${x.name}`} onClick={() => game().selectWeapon(i)} className={i === hud.weapon ? "is-selected" : ""} style={{ "--weapon-accent": x.css } as CSSProperties}><Icon name={x.id} /><kbd>{i + 1}</kbd></button>)}
      </div>
      <div className="rift-hotbar__weapon"><b style={{ color: w.css }}>{w.name}</b><span>· {w.secondary}</span></div>
    </div>
  </div>;
}

function ContractHud({ contract }: { contract: Contract }) {
  const color = contract.status === "complete" ? "#ffd46f" : contract.status === "failed" ? "#fb7185" : "#8ff2fa";
  return <div aria-live="polite" data-hud="contract" className="rift-objective rift-objective--contract" style={{ "--objective-accent": color } as CSSProperties}>
    <div><span><Icon name="target" /> {contract.status === "complete" ? "Contract complete" : contract.status === "failed" ? "Contract missed" : "Rift contract"}</span><b>{contract.id === "flawless" && contract.status === "active" ? "No damage yet" : `${contract.progress}/${contract.goal}`}</b></div>
    <strong>{contract.name}</strong><p>{contract.description}</p><i><i style={{ width: `${Math.min(1, contract.progress / contract.goal) * 100}%` }} /></i><small>+{contract.reward} score <b>·</b> +{contract.rage} rage</small>
  </div>;
}

function SurgeHud({ surge, buff }: { surge: SurgeState | null; buff: number }) {
  const active = surge?.phase === "active";
  const waiting = surge?.phase === "waiting";
  const sealed = surge?.phase === "sealed";
  const erupted = surge?.phase === "erupted";
  const color = erupted ? "#fb7185" : sealed || buff > 0 ? "#8ff5ff" : "#d8a8ff";
  const title = waiting ? "Rift Surge" : active ? "Seal the rift" : sealed ? "Rift sealed!" : erupted ? "Rift erupted!" : "Rift Overdrive";
  const detail = waiting ? `Opens in ${Math.ceil(surge!.opensIn)}s` : active ? `${Math.ceil(surge!.remaining)}s left · stand in the ring` : sealed ? `+${SURGE.reward} score · +${SURGE.rage} rage` : erupted ? "Reinforcements incoming" : "+30% damage · +15% speed";
  const progress = active ? surge!.charge / SURGE.charge : buff > 0 ? buff / SURGE.buff : 0;
  return <div aria-live="polite" data-hud="surge" className="rift-objective rift-objective--surge" style={{ "--objective-accent": color } as CSSProperties}>
    <div><span><Icon name="pulse" /> {title}</span>{buff > 0 && <b>{Math.ceil(buff)}s</b>}</div><strong>{detail}</strong>{active && <p>{surge!.charge.toFixed(1)} / {SURGE.charge}s sealed</p>}{sealed && <p>Overdrive · +30% damage / +15% speed</p>}<i><i style={{ width: `${Math.min(1, progress) * 100}%` }} /></i>
  </div>;
}

const indicatorColors: Record<EnemyIndicator["kind"], string> = { grunt: "#9de66b", runner: "#facc15", brute: "#fb923c", mage: "#d580ff", boss: "#fb526f" };

function Indicators({ indicators, surge }: { indicators: EnemyIndicator[]; surge: SurgeMarker | null }) {
  return <div aria-hidden="true" className="rift-indicators">
    {indicators.map((i, n) => <svg key={n} viewBox="0 0 24 24" className="rift-indicator" style={{ left: `${i.x}%`, top: `${i.y}%`, transform: `translate(-50%, -50%) rotate(${i.angle}deg)`, color: indicatorColors[i.kind] }}><path d="M5 4 19 12 5 20 8 12Z" fill="currentColor" /></svg>)}
    {surge && <svg viewBox="0 0 28 28" className="rift-indicator rift-indicator--surge" style={{ left: `${surge.x}%`, top: `${surge.y}%`, transform: `translate(-50%, -50%) rotate(${surge.angle}deg)` }}><path d="M3 14 13 4l12 10-12 10z" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m10 9 7 5-7 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </div>;
}

export function TouchControls({ hud, game }: { hud: HudState; game: () => Game }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 3);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 3);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setKnob({ x, y });
    game().setTouchMove(x, y);
  };
  const end = () => { setKnob({ x: 0, y: 0 }); game().setTouchMove(0, 0); };
  useEffect(() => () => { game()?.setTouchMove(0, 0); game()?.press("attackUp"); }, [game]);
  const btn = (cmd: "attackDown" | "secondary" | "dodge" | "cycle", icon: string, name: string, label: string, dim = false) => <button type="button" aria-label={name} className={`rift-touch-button rift-touch-button--${cmd} ${dim ? "is-dim" : ""}`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game().press(cmd); }} onPointerUp={() => cmd === "attackDown" && game().press("attackUp")} onPointerCancel={() => cmd === "attackDown" && game().press("attackUp")} onLostPointerCapture={() => cmd === "attackDown" && game().press("attackUp")}><Icon name={icon} /><span>{label}</span></button>;
  return <div className="rift-touch">
    <div className="pointer-events-auto absolute bottom-6 left-4 rift-joystick" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}><i /><i style={{ transform: `translate(calc(-50% + ${knob.x * 34}px), calc(-50% + ${knob.y * 34}px))` }} /></div>
    <div className="rift-touch__actions">
      {btn("attackDown", "sword", "Attack", "ATK")}
      {btn("secondary", "special", "Weapon special", "SP", hud.secondaryCd > 0)}
      {btn("dodge", "dodge", "Dodge", "DODGE", hud.dashes < 1)}
      {btn("cycle", "cycle", "Cycle weapon", "SWAP")}
    </div>
  </div>;
}
