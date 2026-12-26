"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { SlotId, SlotInfo } from "@/game/core/save";
import { DISTRICTS } from "@/game/data/world";
import { districtAt } from "@/game/engine/world";
import { DEFAULT_KEYS, type Appearance, type Settings } from "@/game/types";

const HAIR = ["Spiked", "Flowing", "Ponytail", "Bob", "Mohawk"];
const OUTFITS = ["Drifter", "Sleeveless", "Ronin Coat", "Voidrunner"];
const ARMOR = ["Bare", "Plated", "Heavy"];
const ACCESSORY = ["None", "Comm implant", "Visor", "Broken Halo"];
const SKINS = ["Lattice", "Crimson", "Ivory"];

function Cycle({ label, value, names, allowed, onChange }: { label: string; value: number; names: string[]; allowed?: number[]; onChange: (v: number) => void }) {
  const list = allowed ?? names.map((_, i) => i);
  const step = (d: number) => onChange(list[(Math.max(0, list.indexOf(value)) + d + list.length) % list.length]);
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="opacity-70">{label}</span>
      <span className="flex items-center gap-1">
        <button className="nr-btn" aria-label={`Previous ${label}`} onClick={() => step(-1)}>‹</button>
        <span className="w-28 text-center">{names[value]}</span>
        <button className="nr-btn" aria-label={`Next ${label}`} onClick={() => step(1)}>›</button>
      </span>
    </div>
  );
}

function Swatches({ label, value, colors, onChange }: { label: string; value: string; colors: string[]; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="opacity-70">{label}</span>
      <span className="flex gap-1.5">
        {colors.map((c) => (
          <button key={c} aria-label={`${label} ${c}`} onClick={() => onChange(c)} className={`h-6 w-6 cursor-pointer rounded-sm border-2 ${value === c ? "border-white" : "border-white/10"}`} style={{ background: c }} />
        ))}
      </span>
    </div>
  );
}

/** `unlocked` limits cosmetic options to what the save owns; omitted = starting set. */
export function AppearanceEditor({ value, onChange, unlocked }: { value: Appearance; onChange: (a: Appearance) => void; unlocked?: Record<string, number> }) {
  const has = (id: string) => (unlocked?.[id] ?? 0) > 0;
  const outfits = [0, 1, ...(has("out_ronin") ? [2] : []), ...(has("out_void") ? [3] : [])];
  const acc = [0, 1, 2, ...(has("acc_halo") ? [3] : [])];
  const skins = [0, ...(has("sk_crimson") ? [1] : []), ...(has("sk_ivory") ? [2] : [])];
  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-2">
      <Cycle label="Hairstyle" value={value.hair} names={HAIR} onChange={(v) => set("hair", v)} />
      <Swatches label="Hair colour" value={value.hairColor} colors={["#e8ecff", "#1c1a2e", "#ff4f8b", "#4fc3ff", "#ffd166", "#c8102e"]} onChange={(v) => set("hairColor", v)} />
      <Swatches label="Eyes" value={value.eyeColor} colors={["#4ff2ff", "#ff3864", "#8dff6a", "#c77dff", "#ffb000"]} onChange={(v) => set("eyeColor", v)} />
      <Cycle label="Outfit" value={value.outfit} names={OUTFITS} allowed={outfits} onChange={(v) => set("outfit", v)} />
      <Cycle label="Armor pieces" value={value.armorStyle} names={ARMOR} onChange={(v) => set("armorStyle", v)} />
      <Cycle label="Cyberware" value={value.accessory} names={ACCESSORY} allowed={acc} onChange={(v) => set("accessory", v)} />
      <Cycle label="Weapon look" value={value.weaponSkin} names={SKINS} allowed={skins} onChange={(v) => set("weaponSkin", v)} />
      <Swatches label="Energy" value={value.energyColor} colors={["#4ff2ff", "#ff4fd8", "#9d7bff", "#5cf2a2", "#ffb347"]} onChange={(v) => set("energyColor", v)} />
    </div>
  );
}

export function SaveSlotList({ slots, saves, actions }: { slots: readonly SlotId[]; saves: (SlotInfo | null)[]; actions: (info: SlotInfo | null, slot: SlotId) => ReactNode }) {
  return (
    <div className="space-y-2">
      {slots.map((slot, i) => {
        const s = saves[i] ?? null;
        const place = s && DISTRICTS.find((d) => d.id === districtAt(s.data.position[0], s.data.position[2]).id)?.name;
        return (
          <div key={slot} className="nr-card flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <div className="font-bold uppercase">{slot === "auto" ? "Autosave" : `Slot ${slot.slice(4)}`}</div>
              {s ? (
                <div className="opacity-75">
                  {s.data.name} · Lv {s.data.level} · {place} · {Math.floor(s.data.playtime / 60)} min
                  <div className="text-xs opacity-70">{new Date(s.savedAt).toLocaleString()}</div>
                  {s.recovered && <div className="text-xs text-amber-300">Save was damaged — recovered from backup.</div>}
                </div>
              ) : (
                <div className="opacity-50">Empty</div>
              )}
            </div>
            <div className="flex gap-2">{actions(s, slot)}</div>
          </div>
        );
      })}
    </div>
  );
}

const KEY_LABELS: Record<string, string> = {
  forward: "Move forward", back: "Move back", left: "Move left", right: "Move right", jump: "Jump", sprint: "Sprint / wall run", walk: "Walk (hold)", dodge: "Dodge / slide", dodgeAlt: "Dodge (alternate)", interact: "Interact", ability: "Ability (hold: wheel)", skill: "Weapon skill", finisher: "Parry / finisher", grapple: "Grapple", lock: "Lock on", vehicle: "Motorcycle", heal: "Med-Gel", restore: "Ether Cell", inventory: "Menu", map: "Map", journal: "Journal", skills: "Skills",
};

export const keyName = (code: string) => code.replace(/^Key|^Digit/, "").replace("ControlLeft", "L-Ctrl").replace("ShiftLeft", "L-Shift");

export function SettingsForm({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [binding, setBinding] = useState<string | null>(null);
  useEffect(() => {
    if (!binding) return;
    const f = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== "Escape") {
        const keys = { ...settings.keys };
        // swap when the key is already in use
        const clash = Object.keys(keys).find((k) => k !== binding && keys[k] === e.code);
        if (clash) keys[clash] = keys[binding];
        keys[binding] = e.code;
        onChange({ ...settings, keys });
      }
      setBinding(null);
    };
    window.addEventListener("keydown", f, true);
    return () => window.removeEventListener("keydown", f, true);
  }, [binding, settings, onChange]);

  const slider = (label: string, k: "music" | "sfx" | "ambient" | "dialogue" | "sensitivity" | "shake", max = 1) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="opacity-75">{label}</span>
      <input type="range" min={k === "sensitivity" ? 0.2 : 0} max={max} step={0.05} value={settings[k]} onChange={(e) => onChange({ ...settings, [k]: Number(e.target.value) })} className="w-40 accent-fuchsia-400" />
    </label>
  );
  const toggle = (label: string, k: "adaptive" | "invertY" | "vibration" | "showFps" | "touch") => (
    <label className="flex items-center justify-between text-sm">
      <span className="opacity-75">{label}</span>
      <input type="checkbox" checked={settings[k]} onChange={(e) => onChange({ ...settings, [k]: e.target.checked })} className="h-4 w-4 accent-fuchsia-400" />
    </label>
  );
  const h = "mt-3 mb-1 text-xs font-bold tracking-[0.3em] text-cyan-200";
  return (
    <div>
      <h3 className={h}>GRAPHICS</h3>
      <div className="flex gap-1">
        {(["low", "medium", "high", "ultra"] as const).map((q) => (
          <button key={q} className={`nr-btn ${settings.quality === q ? "active" : ""}`} onClick={() => onChange({ ...settings, quality: q })}>{q}</button>
        ))}
      </div>
      <div className="mt-2 space-y-1">{toggle("Adaptive resolution", "adaptive")}{toggle("Show FPS", "showFps")}{slider("Screen shake", "shake")}</div>
      <h3 className={h}>AUDIO</h3>
      <div className="space-y-1">{slider("Music", "music")}{slider("Effects", "sfx")}{slider("Ambient", "ambient")}{slider("Dialogue voices", "dialogue")}</div>
      <h3 className={h}>GAMEPLAY &amp; CONTROLS</h3>
      <div className="space-y-1">
        <label className="flex items-center justify-between text-sm">
          <span className="opacity-75">Difficulty</span>
          <select value={settings.difficulty} onChange={(e) => onChange({ ...settings, difficulty: e.target.value as Settings["difficulty"] })} className="bg-[#140c2c] p-1">
            <option value="story">Story</option>
            <option value="normal">Normal</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        {slider("Camera sensitivity", "sensitivity", 3)}
        {toggle("Invert camera Y", "invertY")}
        {toggle("Controller vibration", "vibration")}
        {toggle("Touch controls", "touch")}
      </div>
      <p className="mt-2 text-xs opacity-60">Left click: attack · Right click: heavy / aim · Mouse wheel: weapon or lock target · 1–6: weapons. Click a key to rebind. Note: browsers reserve Ctrl+W, so use C to dodge while moving forward.</p>
      <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {Object.entries(KEY_LABELS).map(([k, label]) => (
          <div key={k} className="flex items-center justify-between gap-2 text-xs">
            <span className="opacity-75">{label}</span>
            <button className={`nr-btn min-w-20 ${binding === k ? "active" : ""}`} onClick={() => setBinding(k)}>{binding === k ? "Press…" : keyName(settings.keys[k])}</button>
          </div>
        ))}
      </div>
      <button className="nr-btn mt-2" onClick={() => onChange({ ...settings, keys: { ...DEFAULT_KEYS } })}>Reset controls</button>
      <p className="mt-2 text-xs opacity-60">Controller: left stick move · right stick camera · A jump · B dodge · X light · Y heavy · LB ability · RB weapon skill · LT grapple · RT parry/finisher · L3 sprint · R3 lock · D-pad heal/restore/bike/interact · Start pause.</p>
    </div>
  );
}
