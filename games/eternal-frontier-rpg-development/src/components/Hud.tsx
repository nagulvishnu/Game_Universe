"use client";
import { useGame } from "@/game/store";
import type { PanelId } from "@/game/store";
import { keyLabel } from "@/game/input";
import { TouchControls, useAutomaticTouch, useTouchControls } from "./TouchControls";
import { UiIcon, type IconName } from "./UiIcons";

const ICONS: Record<string, string> = { city: "🏰", village: "🏠", dungeon: "🕳️", landmark: "✦", boss: "💀", quest: "❗", marker: "📍" };
const WEATHER: Record<string, string> = { sunny: "Clear", cloudy: "Cloudy", rain: "Rain", storm: "Storm", fog: "Fog", snow: "Snow", windy: "Windy" };
const WEATHER_ICONS: Record<string, string> = { sunny: "☀", cloudy: "☁", rain: "☂", storm: "ϟ", fog: "≋", snow: "❄", windy: "≈" };
const NAV: { panel: PanelId; icon: IconName; label: string; key: string }[] = [
  { panel: "inventory", icon: "inventory", label: "Bag", key: "I" }, { panel: "character", icon: "character", label: "Hero", key: "C" },
  { panel: "map", icon: "map", label: "Map", key: "M" }, { panel: "journal", icon: "journal", label: "Quests", key: "J" },
  { panel: "craft", icon: "craft", label: "Craft", key: "K" }, { panel: "bestiary", icon: "bestiary", label: "Bestiary", key: "L" },
  { panel: "pause", icon: "pause", label: "Pause", key: "Esc" },
];

function Bar({ value, max, kind, label }: { value: number; max: number; kind: "hp" | "mp" | "sp"; label: string }) {
  const percent = max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`ef-bar ef-bar--${kind}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className="ef-bar-fill" style={{ width: `${percent}%` }} />
      <span><b>{label}</b><span>{value}<i> / {max}</i></span></span>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  return (
    <div className="ef-toasts" role="status" aria-live="polite" aria-relevant="additions">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ef-toast ef-toast--${t.tone}`}>
          <span className="ef-toast-mark" aria-hidden="true">{t.tone === "warn" ? "!" : t.tone === "level" ? "✦" : t.tone === "discover" ? "◇" : t.tone === "good" ? "✓" : "•"}</span>
          <div><div className="ef-toast-title">{t.title}</div>{t.text && <div className="ef-toast-text">{t.text}</div>}</div>
        </div>
      ))}
    </div>
  );
}

export function Hud() {
  const hud = useGame((s) => s.hud);
  const dialogue = useGame((s) => s.dialogue);
  const panel = useGame((s) => s.panel);
  const engine = useGame((s) => s.engine);
  const keys = useGame((s) => s.settings.keys);
  const setPanel = useGame((s) => s.setPanel);
  const touch = useTouchControls();
  const automatic = useAutomaticTouch();
  if (!hud) return null;
  const rel = (b: number) => ((b - hud.heading + 540) % 360) - 180;
  const marks = [...hud.compass.filter((m) => m.kind === "quest"), ...hud.compass.filter((m) => m.kind !== "quest")];
  const petStatus = hud.underground ? "Unavailable underground" : hud.petMode === "flying" ? "Zephyr · Flying" : hud.petMode === "landing" ? "Zephyr · Landing" : hud.petMode === "ground" ? "Zephyr · Ground" : "Zephyr · Pet ready";
  return (
    <div className={`ef-hud ${touch || automatic ? "ef-hud--touch" : ""} ${dialogue ? "ef-hud--dialogue" : ""}`} data-testid="hud">
      {hud.underwater && <div className="ef-underwater" />}
      {hud.hp < hud.maxHp * 0.25 && <div className="ef-danger" />}

      <section className="ef-vitals" aria-label="Player status">
        <div className="ef-vitals-heading">
          <span className="ef-level"><small>LV</small><b>{hud.level}</b></span>
          <div><div className="ef-weapon" title={hud.weapon}>{hud.weapon}</div><div className="ef-gold"><UiIcon name="coin" size={13} />{hud.gold.toLocaleString()}</div></div>
        </div>
        <Bar label="HP" kind="hp" value={hud.hp} max={hud.maxHp} />
        <Bar label="MP" kind="mp" value={hud.mp} max={hud.maxMp} />
        <Bar label="SP" kind="sp" value={hud.sp} max={hud.maxSp} />
        <div className="ef-xp" role="progressbar" aria-label="Experience" aria-valuemin={0} aria-valuemax={hud.xpNext} aria-valuenow={hud.xp} title={`XP ${hud.xp}/${hud.xpNext}`}><i style={{ width: `${Math.min(100, hud.xp / hud.xpNext * 100)}%` }} /></div>
      </section>

      <div className="ef-compass chip" aria-label="Compass">
        <div className="ef-compass-directions">
          {["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map((d, i) => {
            const r = rel(i * 45);
            return Math.abs(r) < 90 ? <span key={d} className={d === "N" ? "ef-north" : ""} style={{ left: `${50 + r / 1.8}%` }}>{d}</span> : null;
          })}
        </div>
        <div className="ef-compass-marks">
          {marks.map((m, i) => {
            const r = rel(m.bearing), clamped = Math.max(-86, Math.min(86, r));
            if (Math.abs(r) > 90 && m.kind !== "quest") return null;
            return <span key={`${m.label}-${i}`} title={m.label} aria-label={`${m.label}, ${m.distance} metres`} className={m.kind === "quest" ? "ef-compass-quest" : ""} style={{ left: `${50 + clamped / 1.8}%` }}><b>{ICONS[m.kind] ?? "•"}</b><small>{m.distance > 999 ? `${(m.distance / 1000).toFixed(1)}km` : `${m.distance}m`}</small></span>;
          })}
        </div>
        <i className="ef-compass-center" />
      </div>

      <aside className="ef-location" aria-label="Location and quest">
        <div className="ef-location-card chip">
          <div className="ef-location-title"><UiIcon name="compass" size={19} /><b>{hud.place}</b></div>
          <div className="ef-location-region">{hud.region}</div>
          <div className="ef-location-weather"><span>{hud.time}</span><span><i>{WEATHER_ICONS[hud.weather] ?? "•"}</i> {WEATHER[hud.weather] ?? hud.weather}</span></div>
        </div>
        {hud.quest && <button type="button" className="ef-quest chip" aria-label="Open quest journal" title="Open quest journal" onClick={() => setPanel("journal")}><div><span>❗</span><b>{hud.quest.name}</b><UiIcon name="chevron" size={15} /></div><div className="ef-quest-objectives">{hud.quest.objectives.map((o) => <p key={o.text} className={o.done ? "ef-objective-done" : ""}>{o.done ? "✓" : "◆"} {o.text}</p>)}</div></button>}
      </aside>

      <section className={`ef-travel ${hud.petBoosting ? "ef-travel--boost" : ""}`} aria-label="Travel companion" data-testid="pet-hud">
        <div className="ef-travel-status" aria-live="polite"><UiIcon name="pet" size={17} /><span>{petStatus}</span>{hud.petBoosting && <b data-testid="pet-boost">Boosting!</b>}</div>
        <div className="ef-travel-actions">
          <button type="button" className="chip" aria-label={hud.petMode ? "Dismount Pet" : "Summon Pet"} title={hud.underground ? "Unavailable underground" : `${hud.petMode ? "Dismount" : "Summon"} your pet (${keyLabel(keys.pet)})`} disabled={hud.underground || hud.dead} onClick={() => engine?.touchAction("pet")} data-testid="pet-summon"><UiIcon name="pet" size={16} /><span>{hud.petMode ? "Dismount" : "Summon Pet"}</span><kbd>{keyLabel(keys.pet)}</kbd></button>
          <button type="button" className={`chip ${hud.petMode === "flying" ? "ef-travel-active" : ""}`} aria-label={hud.petMode === "flying" ? "Land Pet" : "Fly with Pet"} title={hud.underground ? "Unavailable underground" : `Fly or land with your pet (${keyLabel(keys.petFlight)})`} disabled={hud.underground || hud.dead} onClick={() => engine?.touchAction("petFlight")} data-testid="pet-flight"><UiIcon name="griffin" size={16} /><span>{hud.petMode === "flying" ? "Land" : "Fly"}</span><kbd>{keyLabel(keys.petFlight)}</kbd></button>
        </div>
        <div className="ef-travel-hint">{hud.petMode === "flying" || hud.petMode === "landing" ? <><kbd>{keyLabel(keys.jump)}</kbd> rise · <kbd>{keyLabel(keys.dive)}</kbd> descend · <kbd>{keyLabel(keys.sprint)}</kbd> boost</> : <><kbd>{keyLabel(keys.sprint)}</kbd> boost on ground or in flight</>}</div>
      </section>

      <div className="ef-skills" aria-label="Skills">
        {hud.skills.map((s, i) => <button key={s.id} type="button" className={`ef-skill chip ${s.unlocked ? "" : "ef-skill--locked"}`} title={s.unlocked ? s.name : `${s.name} (level ${s.level})`} aria-label={s.unlocked ? s.name : `${s.name}, unlocks at level ${s.level}`} disabled={!s.unlocked || s.ready < 1} onClick={() => engine?.player.useSkill(i)} data-testid={`skill-${i + 1}`}><span className="ef-skill-icon">{s.icon}</span>{s.unlocked && s.ready < 1 && <i className="ef-skill-cooldown" style={{ height: `${(1 - s.ready) * 100}%` }} />}<small>{i + 1}</small>{!s.unlocked && <b><UiIcon name="lock" size={10} /> {s.level}</b>}</button>)}
      </div>

      <nav className="ef-nav" aria-label="Game menu">
        {NAV.map(({ panel: id, icon, label, key }) => <button key={id} type="button" className={`ef-nav-button chip ${panel === id ? "ef-nav-button--active" : ""}`} title={`${id} (${key})`} aria-label={id} onClick={() => setPanel(id)}><UiIcon name={icon} size={21} /><span>{label}</span><small>{key}</small></button>)}
        <div className="ef-performance">{hud.fps} fps <i>·</i> {hud.mode}</div>
      </nav>

      {hud.boss ? <div className="ef-target ef-target--boss"><div><b>{hud.boss.name}</b><span>{hud.boss.title} · Phase {hud.boss.phase}</span></div><div className="ef-target-bar"><i style={{ width: `${Math.max(0, Math.min(100, hud.boss.hp / hud.boss.max * 100))}%` }} /></div></div> : hud.target ? <div className="ef-target"><div><b>Lv {hud.target.level} {hud.target.name}</b></div><div className="ef-target-bar"><i style={{ width: `${Math.max(0, Math.min(100, hud.target.hp / hud.target.max * 100))}%` }} /></div></div> : null}

      {hud.prompt && !dialogue && <button type="button" className="ef-interact chip" data-testid="interact" onClick={() => engine?.interact()}><kbd>{touch ? <UiIcon name="interact" size={19} /> : "E"}</kbd><span>{hud.prompt}</span><UiIcon name="chevron" size={17} /></button>}

      {touch && !dialogue && !panel && <TouchControls engine={engine} hud={hud} />}

      {dialogue && <section className="frame ef-dialogue" data-testid="dialogue" aria-label={dialogue.name}><div className="ef-dialogue-title"><UiIcon name="journal" size={21} /><h2>{dialogue.name}</h2><button type="button" className="ef-dialogue-close" aria-label="Close dialogue" onClick={() => engine?.closeDialogue()}><UiIcon name="close" size={20} /></button></div><p>{dialogue.text}</p><div className="ef-dialogue-options">{dialogue.options.map((o) => <button key={o.label} type="button" className="btn" onClick={() => engine?.choose(o.action)}><span>▸</span>{o.label}</button>)}</div></section>}

      {hud.dead && <div className="ef-death"><div><strong>You have fallen</strong><span>Returning to a waystone…</span></div></div>}
    </div>
  );
}
