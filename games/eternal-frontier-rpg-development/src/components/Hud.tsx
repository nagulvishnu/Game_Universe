"use client";
import { useGame } from "@/game/store";
import type { PanelId } from "@/game/store";
import { keyLabel, type TouchAction } from "@/game/input";
import { TouchControls, useAutomaticTouch, useTouchControls } from "./TouchControls";
import { UiIcon, type IconName } from "./UiIcons";

const ICONS: Record<string, string> = { city: "🏰", village: "🏠", dungeon: "🕳️", landmark: "✦", boss: "💀", quest: "❗", marker: "📍" };
const WEATHER: Record<string, string> = { sunny: "Clear", cloudy: "Cloudy", rain: "Rain", storm: "Storm", fog: "Fog", snow: "Snow", windy: "Windy" };
const WEATHER_ICONS: Record<string, string> = { sunny: "☀", cloudy: "☁", rain: "☂", storm: "ϟ", fog: "≋", snow: "❄", windy: "≈" };
const NAV: { panel: PanelId; icon: IconName; label: string; key: string }[] = [
  { panel: "inventory", icon: "inventory", label: "Bag", key: "I" }, { panel: "character", icon: "character", label: "Hero", key: "C" },
  { panel: "map", icon: "map", label: "Map", key: "M" }, { panel: "journal", icon: "journal", label: "Quests", key: "J" },
  { panel: "craft", icon: "craft", label: "Craft", key: "K" }, { panel: "bestiary", icon: "bestiary", label: "Bestiary", key: "L" },
  { panel: "zephyr", icon: "pet", label: "Zephyr", key: "N" },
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
  const z = hud.zephyr;
  const pct = (a: number, b: number) => Math.max(0, Math.min(100, b > 0 ? (a / b) * 100 : 0));
  const zephyrStatus = hud.underground ? "Waiting outside" : !z.present ? `Zephyr · Lv ${z.level} · away` : z.mounted ? `Zephyr · Lv ${z.level} · ${hud.petMode === "flying" ? "Flying" : hud.petMode === "landing" ? "Landing" : "Riding"}` : `Zephyr · Lv ${z.level} · Following`;
  return (
    <div className={`ef-hud ${touch || automatic ? "ef-hud--touch" : ""} ${dialogue ? "ef-hud--dialogue" : ""}`} data-testid="hud">
      {hud.underwater && <div className="ef-underwater" />}
      {hud.scoped && <div className="ef-scope" aria-hidden><span className="ef-scope-ring" /></div>}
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

      <section className={`ef-travel ${hud.petBoosting ? "ef-travel--boost" : ""}`} aria-label="Zephyr companion" data-testid="zephyr-hud">
        <div className="ef-travel-status" aria-live="polite"><UiIcon name="pet" size={17} /><span>{zephyrStatus}</span>{z.shield > 0 && <b className="ef-zephyr-veil">Veil {z.shield}</b>}{hud.petBoosting && <b data-testid="pet-boost">Boosting!</b>}</div>
        <div className="ef-zephyr-bars" aria-label={`Zephyr level ${z.level}`}>
          <div title={`Health ${z.hp}/${z.maxHp}`}><small>HP</small><i className="ef-zbar ef-zbar--hp" style={{ width: `${pct(z.hp, z.maxHp)}%` }} /></div>
          <div title={`Breeze energy ${z.energy}/${z.maxEnergy}`}><small>EN</small><i className="ef-zbar ef-zbar--en" style={{ width: `${pct(z.energy, z.maxEnergy)}%` }} /></div>
          <div title={`Zephyr XP ${z.xp}/${z.xpNext}`}><small>XP</small><i className="ef-zbar ef-zbar--xp" style={{ width: `${pct(z.xp, z.xpNext)}%` }} /></div>
        </div>
        <div className="ef-travel-actions">
          <button type="button" className="chip" aria-label={z.present ? "Send Zephyr away" : "Summon Zephyr"} title={hud.underground ? "Unavailable underground" : `${z.present ? "Send Zephyr away" : "Summon Zephyr to follow you"} (${keyLabel(keys.zephyrSummon)})`} disabled={hud.underground || hud.dead || z.mounted} onClick={() => engine?.touchAction("zephyrSummon")} data-testid="zephyr-summon"><UiIcon name="pet" size={16} /><span>{z.present ? "Dismiss" : "Summon"}</span><kbd>{keyLabel(keys.zephyrSummon)}</kbd></button>
          <button type="button" className={`chip ${z.mounted ? "ef-travel-active" : ""}`} aria-label={z.mounted ? "Dismount Zephyr" : "Mount Zephyr"} title={hud.underground ? "Unavailable underground" : `${z.mounted ? "Dismount (land first)" : "Mount Zephyr"} (${keyLabel(keys.zephyrMount)})`} disabled={hud.underground || hud.dead} onClick={() => engine?.touchAction("zephyrMount")} data-testid="zephyr-mount"><UiIcon name="griffin" size={16} /><span>{z.mounted ? "Dismount" : "Mount"}</span><kbd>{keyLabel(keys.zephyrMount)}</kbd></button>
        </div>
        <div className="ef-zephyr-specials" aria-label="Zephyr specials">
          {z.specials.slice(0, 3).map((sp, i) => {
            const usable = sp.unlocked && z.present && !hud.underground;
            return <button key={sp.id} type="button" className={`ef-zspecial ${sp.unlocked ? "" : "ef-zspecial--locked"}`} title={sp.unlocked ? `${sp.name}: ${sp.energy} energy${sp.flight ? ", needs flight" : ""}` : `${sp.name} unlocks at Zephyr level ${sp.level}`} aria-label={sp.name} disabled={!usable} onClick={() => engine?.touchAction(`zephyr${i + 1}` as TouchAction)} data-testid={`zephyr-special-${i + 1}`}><span>{sp.icon}</span><em>{sp.unlocked ? sp.name : `Lv ${sp.level}`}</em><small>{keyLabel(keys[`zephyr${i + 1}`])}</small>{sp.unlocked && sp.ready < 1 && <i className="ef-zspecial-cooldown" style={{ height: `${(1 - sp.ready) * 100}%` }} />}</button>;
          })}
        </div>
        <div className="ef-travel-hint">{z.mounted && hud.petMode !== "ground" ? <><kbd>{keyLabel(keys.jump)}</kbd> rise · <kbd>{keyLabel(keys.dive)}</kbd> land · <kbd>{keyLabel(keys.sprint)}</kbd> boost</> : <><kbd>{keyLabel(keys.sprint)}</kbd> boost · <kbd>{keyLabel(keys.zephyrMount)}</kbd> {z.mounted ? "dismount" : "mount"}</>}</div>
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
