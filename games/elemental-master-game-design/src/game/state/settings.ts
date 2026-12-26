export type Preset = "performance" | "low" | "medium" | "high";
export interface Settings {
  preset: Preset; resolution: number; renderScale: number; shadows: 0 | 1 | 2; viewDistance: number; effects: number; antialias: boolean; fpsLimit: number;
  master: number; music: number; sfx: number; sensitivity: number; difficulty: "story" | "normal" | "hard"; shake: boolean; showFps: boolean;
  keys: Record<string, string>;
}
export const DEFAULT_KEYS: Record<string, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", sprint: "ShiftLeft", dodge: "ControlLeft", walk: "KeyB", guard: "KeyC",
  skill: "KeyQ", ability1: "KeyE", ability2: "KeyR", ability3: "KeyZ", ability4: "KeyX", ultimate: "KeyF", interact: "KeyG", potion: "KeyV",
  mount: "KeyH", lockon: "Tab", map: "KeyM", inventory: "KeyI", journal: "KeyJ", skills: "KeyK",
};
export const PRESETS: Record<Preset, Pick<Settings, "renderScale" | "shadows" | "viewDistance" | "effects" | "antialias">> = {
  performance: { renderScale: 0.7, shadows: 0, viewDistance: 150, effects: 0.35, antialias: false },
  low: { renderScale: 0.85, shadows: 0, viewDistance: 200, effects: 0.55, antialias: false },
  medium: { renderScale: 1, shadows: 1, viewDistance: 260, effects: 0.8, antialias: true },
  high: { renderScale: 1.25, shadows: 2, viewDistance: 360, effects: 1, antialias: true },
};
const DEFAULTS: Settings = { preset: "medium", ...PRESETS.medium, resolution: 0, fpsLimit: 0, master: 0.7, music: 0.5, sfx: 0.8, sensitivity: 1, difficulty: "normal", shake: true, showFps: false, keys: { ...DEFAULT_KEYS } };
const KEY = "elemental-master-settings";
export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { ...DEFAULTS, ...raw, keys: { ...DEFAULT_KEYS, ...(raw.keys || {}) } };
  } catch { return { ...DEFAULTS, keys: { ...DEFAULT_KEYS } }; }
}
export const settings: Settings = loadSettings();
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ } }
