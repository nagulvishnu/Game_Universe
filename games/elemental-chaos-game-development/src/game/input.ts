import type { PlayerInput } from "./sim/world";
import { DEFAULT_KEYS } from "./save";

export const cam = { yaw: 0, pitch: 0.32, dist: 8 };
const keys = new Set<string>();
const mouse = { left: false, right: false };
const edge = { jump: false, dodge: false, aoe: false, utility: false, ultimate: false, fusion: false, lock: false, select: -1, cycle: 0 };
let binds: Record<string, string> = { ...DEFAULT_KEYS };
let active = false;
let freeLook = false;
let sens = 1;
let invertY = false;
let onPause: () => void = () => {};
let prevPad: boolean[] = [];

export const inputState = {
  get locked() { return typeof document !== "undefined" && !!document.pointerLockElement; },
  get freeLook() { return freeLook; },
};

export function configureInput(o: { keys: Record<string, string>; sensitivity: number; invertY: boolean; onPause: () => void }) {
  binds = { ...DEFAULT_KEYS, ...o.keys }; sens = o.sensitivity; invertY = o.invertY; onPause = o.onPause;
}
export function setInputActive(v: boolean) {
  active = v;
  if (!v) { keys.clear(); mouse.left = mouse.right = false; if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock(); }
}
export function requestLock() {
  if (typeof document === "undefined") return;
  try {
    const p = (document.body as HTMLElement & { requestPointerLock: () => Promise<void> | void }).requestPointerLock();
    if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(() => { freeLook = true; });
  } catch { freeLook = true; }
}

const digit = (code: string) => (/^Digit[1-8]$/.test(code) ? Number(code.slice(5)) - 1 : /^Numpad[1-8]$/.test(code) ? Number(code.slice(6)) - 1 : -1);

function onKeyDown(e: KeyboardEvent) {
  if (!active) return;
  if (e.code === "Escape") { onPause(); return; }
  if (["Tab", "Space"].includes(e.code) || e.code.startsWith("Arrow")) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  const d = digit(e.code); if (d >= 0) edge.select = d;
  if (e.code === binds.jump) edge.jump = true;
  if (e.code === binds.dodge) edge.dodge = true;
  if (e.code === binds.aoe) edge.aoe = true;
  if (e.code === binds.utility) edge.utility = true;
  if (e.code === binds.ultimate) edge.ultimate = true;
  if (e.code === binds.fusion) edge.fusion = true;
  if (e.code === binds.lockon) edge.lock = true;
  if (e.code === binds.cycle) edge.cycle = 1;
}
function onKeyUp(e: KeyboardEvent) { keys.delete(e.code); }
function onMouseDown(e: MouseEvent) {
  if (!active) return;
  if (!inputState.locked && !freeLook) { requestLock(); return; }
  if (e.button === 0) mouse.left = true;
  if (e.button === 2) mouse.right = true;
}
function onMouseUp(e: MouseEvent) { if (e.button === 0) mouse.left = false; if (e.button === 2) mouse.right = false; }
function onMouseMove(e: MouseEvent) {
  if (!active || (!inputState.locked && !freeLook)) return;
  cam.yaw -= e.movementX * 0.0023 * sens;
  cam.pitch += e.movementY * 0.0023 * sens * (invertY ? -1 : 1);
  cam.pitch = Math.max(-0.45, Math.min(1.2, cam.pitch));
}
function onWheel(e: WheelEvent) { if (active) edge.cycle = e.deltaY > 0 ? 1 : -1; }
function onLockChange() { if (!document.pointerLockElement && active && !freeLook) onPause(); }
function onLockError() { freeLook = true; }
const noCtx = (e: Event) => { if (active) e.preventDefault(); };
function onBlur() { keys.clear(); mouse.left = mouse.right = false; }

export function attachInput() {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("mousedown", onMouseDown);
  window.addEventListener("mouseup", onMouseUp);
  window.addEventListener("mousemove", onMouseMove);
  window.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("contextmenu", noCtx);
  window.addEventListener("blur", onBlur);
  document.addEventListener("pointerlockchange", onLockChange);
  document.addEventListener("pointerlockerror", onLockError);
  return () => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mouseup", onMouseUp);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("contextmenu", noCtx);
    window.removeEventListener("blur", onBlur);
    document.removeEventListener("pointerlockchange", onLockChange);
    document.removeEventListener("pointerlockerror", onLockError);
  };
}

/** Copy keyboard/mouse/gamepad state into the world's PlayerInput. Edge-triggered flags are latched until consumed. */
export function pollInput(inp: PlayerInput, dt: number) {
  let ax = (keys.has(binds.right) ? 1 : 0) - (keys.has(binds.left) ? 1 : 0);
  let az = (keys.has(binds.forward) ? 1 : 0) - (keys.has(binds.back) ? 1 : 0);
  let primary = mouse.left, alt = mouse.right, sprint = keys.has(binds.sprint), block = keys.has(binds.block);
  const fuseHold = keys.has(binds.fuseHold);
  // gamepad
  const pad = typeof navigator !== "undefined" && navigator.getGamepads ? navigator.getGamepads()[0] : null;
  if (pad) {
    const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    ax += dz(pad.axes[0] ?? 0); az -= dz(pad.axes[1] ?? 0);
    cam.yaw -= dz(pad.axes[2] ?? 0) * 2.6 * dt * sens;
    cam.pitch = Math.max(-0.45, Math.min(1.2, cam.pitch + dz(pad.axes[3] ?? 0) * 1.8 * dt * sens));
    const b = pad.buttons.map((x) => x.pressed);
    if (b[7]) primary = true; if (b[6]) alt = true; if (b[10]) sprint = true; if (b[4]) block = true;
    const pressed = (i: number) => b[i] && !prevPad[i];
    if (pressed(0)) edge.jump = true; if (pressed(1)) edge.dodge = true; if (pressed(2)) edge.aoe = true; if (pressed(3)) edge.utility = true;
    if (pressed(5)) edge.fusion = true; if (pressed(11)) edge.ultimate = true; if (pressed(15)) edge.cycle = 1; if (pressed(14)) edge.cycle = -1; if (pressed(9)) edge.lock = true;
    prevPad = b;
  }
  inp.ax = Math.max(-1, Math.min(1, ax)); inp.az = Math.max(-1, Math.min(1, az));
  inp.yaw = cam.yaw; inp.pitch = cam.pitch;
  inp.primary = primary; inp.alt = alt; inp.sprint = sprint; inp.block = block; inp.fuseHold = fuseHold;
  if (edge.jump) inp.jump = true; if (edge.dodge) inp.dodge = true; if (edge.aoe) inp.aoe = true; if (edge.utility) inp.utility = true;
  if (edge.ultimate) inp.ultimate = true; if (edge.fusion) inp.fusion = true; if (edge.lock) inp.lock = true;
  if (edge.select >= 0) inp.select = edge.select;
  if (edge.cycle) inp.cycle = edge.cycle;
  edge.jump = edge.dodge = edge.aoe = edge.utility = edge.ultimate = edge.fusion = edge.lock = false; edge.select = -1; edge.cycle = 0;
}
