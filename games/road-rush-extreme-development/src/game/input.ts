import type { Controls } from "./physics";

const keys = new Set<string>();
export const touch = { left: false, right: false, gas: false, brake: false, nitro: false, hand: false };
let pressed: string[] = [];
let padPrev: boolean[] = [];

const GAME_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"];

export function attachInput() {
  const down = (e: KeyboardEvent) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (e.code === "KeyC") pressed.push("camera");
      if (e.code === "Escape" || e.code === "KeyP") pressed.push("pause");
    }
    keys.add(e.code);
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const blur = () => {
    keys.clear();
    pressed.push("blur");
    Object.keys(touch).forEach((k) => (touch[k as keyof typeof touch] = false));
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
    keys.clear();
    pressed = [];
  };
}

const any = (...c: string[]) => c.some((k) => keys.has(k));
const dead = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);

export function readInput(): { controls: Controls; events: string[] } {
  let steer = (any("KeyD", "ArrowRight") || touch.right ? 1 : 0) - (any("KeyA", "ArrowLeft") || touch.left ? 1 : 0);
  let throttle = any("KeyW", "ArrowUp") || touch.gas ? 1 : 0;
  let brake = any("KeyS", "ArrowDown") || touch.brake ? 1 : 0;
  let handbrake = any("Space") || touch.hand;
  let nitro = any("ShiftLeft", "ShiftRight") || touch.nitro;

  const pad = typeof navigator !== "undefined" && navigator.getGamepads ? Array.from(navigator.getGamepads()).find(Boolean) : null;
  if (pad) {
    const b = pad.buttons.map((x) => x.pressed);
    const ax = dead(pad.axes[0] ?? 0);
    if (ax) steer = Math.sign(ax) * Math.pow(Math.abs(ax), 1.4);
    if (b[14]) steer = -1;
    if (b[15]) steer = 1;
    throttle = Math.max(throttle, pad.buttons[7]?.value ?? 0);
    brake = Math.max(brake, pad.buttons[6]?.value ?? 0);
    handbrake = handbrake || !!b[0];
    nitro = nitro || !!b[2] || !!b[5];
    if (b[3] && !padPrev[3]) pressed.push("camera");
    if (b[9] && !padPrev[9]) pressed.push("pause");
    padPrev = b;
  }
  const events = pressed;
  pressed = [];
  return { controls: { steer, throttle, brake, handbrake, nitro }, events };
}

export const pushInputEvent = (e: "camera" | "pause") => pressed.push(e);
