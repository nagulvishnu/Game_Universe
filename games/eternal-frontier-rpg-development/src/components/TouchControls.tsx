"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { Engine } from "@/game/engine";
import { joystickVector, TOUCH_HELD, touchControlsEnabled, type Stick, type TouchAction } from "@/game/input";
import { useGame, type Hud } from "@/game/store";
import { UiIcon, type IconName } from "./UiIcons";

const coarse = "(pointer: coarse)";
const narrow = "(max-width: 760px)";
function subscribe(listener: () => void) {
  const a = window.matchMedia(coarse), b = window.matchMedia(narrow);
  a.addEventListener("change", listener);
  b.addEventListener("change", listener);
  return () => { a.removeEventListener("change", listener); b.removeEventListener("change", listener); };
}
function snapshot() { return window.matchMedia(`${coarse}, ${narrow}`).matches; }
const serverSnapshot = () => false;

export function useAutomaticTouch() { return useSyncExternalStore(subscribe, snapshot, serverSnapshot); }

export function useTouchControls() {
  const preference = useGame((s) => s.settings.touchControls);
  const auto = useAutomaticTouch();
  return touchControlsEnabled(preference, auto);
}

function Action({ engine, action, icon, label, className = "", disabled = false, badge, pressed, ariaLabel, title }: { engine: Engine | null; action: TouchAction; icon: IconName; label: string; className?: string; disabled?: boolean; badge?: number; pressed?: boolean; ariaLabel?: string; title?: string }) {
  const active = useRef(false);
  const held = TOUCH_HELD.has(action);
  const start = () => { if (disabled || active.current) return; active.current = true; engine?.touchAction(action, true); if (!held) active.current = false; };
  const end = useCallback(() => { if (!active.current) return; active.current = false; if (held) engine?.touchAction(action, false); }, [engine, action, held]);
  useEffect(() => {
    const reset = () => end();
    window.addEventListener("blur", reset);
    return () => { window.removeEventListener("blur", reset); reset(); };
  }, [end]);
  return (
    <button
      type="button"
      className={`ef-touch-button ${className} ${pressed ? "ef-touch-tool--on" : ""}`}
      aria-label={ariaLabel ?? label}
      aria-pressed={pressed}
      title={title ?? label}
      data-testid={`touch-${action}`}
      disabled={disabled}
      onPointerDown={(e) => { if (e.button !== 0 && e.pointerType === "mouse") return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } start(); }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onClick={(e) => { if (e.detail === 0) { start(); if (held) end(); } }}
      onKeyDown={(e) => { if (held && (e.key === " " || e.key === "Enter")) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={(e) => { if (held && (e.key === " " || e.key === "Enter")) { e.preventDefault(); end(); } }}
    >
      <UiIcon name={icon} size={23} />
      <span>{label}</span>
      {badge !== undefined && <b className="ef-touch-badge">{badge}</b>}
    </button>
  );
}

function Joystick({ engine }: { engine: Engine | null }) {
  const zone = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const [stick, setStick] = useState<Stick>({ x: 0, y: 0 });
  const reset = useCallback(() => {
    pointer.current = null;
    setStick({ x: 0, y: 0 });
    engine?.setTouchMove(0, 0);
  }, [engine]);
  useEffect(() => {
    window.addEventListener("blur", reset);
    const hidden = () => { if (document.visibilityState === "hidden") reset(); };
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("blur", reset); document.removeEventListener("visibilitychange", hidden); engine?.setTouchMove(0, 0); };
  }, [engine, reset]);
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId || !zone.current) return;
    e.preventDefault();
    const rect = zone.current.getBoundingClientRect();
    const vector = joystickVector(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2, Math.min(rect.width, rect.height) * 0.33);
    setStick(vector);
    engine?.setTouchMove(vector.x, vector.y);
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>) => { if (pointer.current === e.pointerId) reset(); };
  return (
    <div
      ref={zone}
      className="ef-joystick"
      role="group"
      aria-label="Movement joystick"
      data-testid="touch-joystick"
      onPointerDown={(e) => { if (pointer.current !== null || (e.pointerType === "mouse" && e.button !== 0)) return; e.preventDefault(); pointer.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } move(e); }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span className="ef-joystick-cross" aria-hidden="true" />
      <span className="ef-joystick-knob" style={{ "--stick-x": `${stick.x * 28}px`, "--stick-y": `${stick.y * 28}px` } as CSSProperties} aria-hidden="true"><i /></span>
    </div>
  );
}

export function TouchControls({ engine, hud }: { engine: Engine | null; hud: Hud }) {
  const [more, setMore] = useState(false);
  const [sprint, setSprint] = useState(false);
  const [looked, setLooked] = useState(() => { try { return sessionStorage.getItem("eternal-frontier.touch-looked") === "1"; } catch { return false; } });
  useEffect(() => {
    const look = (event: globalThis.PointerEvent) => { if (event.target instanceof HTMLCanvasElement && event.pointerType !== "mouse") { try { sessionStorage.setItem("eternal-frontier.touch-looked", "1"); } catch { /* unavailable */ } setLooked(true); } };
    const reset = () => { setSprint(false); engine?.touchAction("sprint", false); };
    window.addEventListener("pointerdown", look);
    window.addEventListener("blur", reset);
    return () => { window.removeEventListener("pointerdown", look); window.removeEventListener("blur", reset); engine?.touchAction("sprint", false); };
  }, [engine]);
  const toggleSprint = () => { const next = !sprint; setSprint(next); engine?.touchAction("sprint", next); };
  return (
    <div className="ef-touch" data-testid="touch-controls">
      {!looked && !hud.prompt && <div className="ef-look-hint"><UiIcon name="compass" size={15} /> Drag anywhere to look · pinch to zoom</div>}
      <Joystick engine={engine} />
      <div className="ef-touch-actions">
        <Action engine={engine} action="dodge" icon="dodge" label="Dodge" className="ef-touch-dodge" />
        <Action engine={engine} action="attack" icon="attack" label="Attack" className="ef-touch-attack" />
        <Action engine={engine} action="heavy" icon="heavy" label="Heavy" className="ef-touch-heavy" />
        <Action engine={engine} action="jump" icon="jump" label={hud.petMode === "ground" ? "Take off" : hud.petMode || hud.mode === "griffin" || hud.mode === "swim" ? "Rise" : "Jump"} className="ef-touch-jump" disabled={hud.mode === "horse" || hud.mode === "boat"} />
        <Action engine={engine} action="block" icon="block" label="Block" className="ef-touch-block" />
      </div>
      <div className="ef-touch-tools">
        <button type="button" className={`ef-touch-tool ${sprint ? "ef-touch-tool--on" : ""}`} aria-label="Sprint" aria-pressed={sprint} title={hud.petMode ? "Tap to toggle Zephyr boost (Shift)" : "Tap to toggle sprint"} data-testid="touch-sprint" onClick={toggleSprint}><UiIcon name="sprint" size={19} /><span>Sprint</span></button>
        <Action engine={engine} action="potion" icon="potion" label="Potion" className="ef-touch-tool" badge={hud.potions} />
        <Action engine={engine} action="zephyrSummon" icon="pet" label={hud.zephyr.present ? "Dismiss" : "Summon"} className="ef-touch-tool" disabled={hud.underground || hud.dead || hud.zephyr.mounted} pressed={hud.zephyr.present} ariaLabel={hud.zephyr.present ? "Send Zephyr away" : "Summon Zephyr"} title={hud.underground ? "Unavailable underground" : hud.zephyr.mounted ? "Dismount Zephyr first" : hud.zephyr.present ? "Send Zephyr away" : "Summon Zephyr to follow you"} />
        <Action engine={engine} action="zephyrMount" icon="griffin" label={hud.zephyr.mounted ? "Dismount" : "Mount"} className="ef-touch-tool" disabled={hud.underground || hud.dead} pressed={hud.zephyr.mounted} ariaLabel={hud.zephyr.mounted ? "Dismount Zephyr" : "Mount Zephyr"} title={hud.underground ? "Unavailable underground" : hud.zephyr.mounted ? "Dismount Zephyr (land first)" : "Mount Zephyr"} />
        <button type="button" className={`ef-touch-tool ${more ? "ef-touch-tool--on" : ""}`} aria-label="More actions" aria-expanded={more} title="More actions" data-testid="touch-more" onClick={() => setMore((v) => !v)}><UiIcon name={more ? "close" : "more"} size={19} /><span>{more ? "Close" : "More"}</span></button>
      </div>
      {more && (
        <div className="ef-touch-more frame" data-testid="touch-more-menu">
          <p>Travel &amp; movement</p>
          <div>
            <Action engine={engine} action="crouch" icon="crouch" label="Crouch" />
            <Action engine={engine} action="dive" icon="dive" label="Dive" />
            <Action engine={engine} action="horse" icon="horse" label="Horse" />
            <Action engine={engine} action="griffin" icon="griffin" label="Griffin" />
            <Action engine={engine} action="boat" icon="boat" label="Boat" />
          </div>
          <p>Zephyr specials</p>
          <div>
            {hud.zephyr.specials.slice(0, 3).map((sp, i) => {
              const ready = sp.unlocked && hud.zephyr.present && sp.ready >= 1 && hud.zephyr.energy >= sp.energy && (!sp.flight || hud.zephyr.mounted && hud.petMode === "flying");
              return <button key={sp.id} type="button" className="ef-touch-special" disabled={!ready} aria-label={sp.name} title={sp.unlocked ? sp.name : `${sp.name} (Zephyr level ${sp.level})`} data-testid={`touch-zephyr-${i + 1}`} onClick={() => engine?.touchAction(`zephyr${i + 1}` as TouchAction)}><span>{sp.icon}</span>{sp.name}</button>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
