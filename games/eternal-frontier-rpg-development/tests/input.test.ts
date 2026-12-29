import { describe, expect, it } from "vitest";
import { cameraDelta, joystickVector, movementInput, touchControlsEnabled, zoomDistance } from "../src/game/input";

describe("touch input", () => {
  it("uses automatic detection unless explicitly enabled or disabled", () => {
    expect(touchControlsEnabled("auto", false)).toBe(false);
    expect(touchControlsEnabled("auto", true)).toBe(true);
    expect(touchControlsEnabled("on", false)).toBe(true);
    expect(touchControlsEnabled("off", true)).toBe(false);
  });

  it("dead-zones and normalizes the joystick without changing the direction", () => {
    expect(joystickVector(2, -2, 40)).toEqual({ x: 0, y: 0 });
    expect(joystickVector(20, 0, 40)).toEqual({ x: 0.5, y: 0 });
    expect(joystickVector(80, 0, 40)).toEqual({ x: 1, y: 0 });
    const diagonal = joystickVector(40, -40, 40);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(diagonal.x).toBe(-diagonal.y);
    expect(joystickVector(NaN, 1, 40)).toEqual({ x: 0, y: 0 });
    expect(joystickVector(10, 10, 0)).toEqual({ x: 0, y: 0 });
  });

  it("mixes digital and analog input without speeding up diagonals", () => {
    const diagonal = movementInput(1, 1, { x: 0, y: 0 });
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2);
    expect(diagonal.y).toBeCloseTo(Math.SQRT1_2);
    expect(movementInput(0, 0, { x: 0.3, y: -0.4 })).toEqual({ x: 0.3, y: -0.4 });
    const mixed = movementInput(-1, 0, { x: 0.8, y: 0.2 });
    expect(Math.hypot(mixed.x, mixed.y)).toBeCloseTo(1);
    expect(mixed.x / mixed.y).toBeCloseTo(-5);
  });

  it("scales and clamps camera movement and pinch zoom", () => {
    expect(cameraDelta(20, -10, 1)).toEqual({ yaw: -0.09, pitch: -0.045 });
    expect(cameraDelta(20, -10, 10).yaw).toBeCloseTo(-0.225);
    expect(cameraDelta(Infinity, NaN).yaw).toBe(0);
    expect(zoomDistance(7, 100, 200)).toBe(3.5);
    expect(zoomDistance(7, 200, 100)).toBe(14);
    expect(zoomDistance(7, 1, 1000)).toBe(3);
    expect(zoomDistance(7, 1000, 1)).toBe(16);
    expect(zoomDistance(7, 0, 100)).toBe(7);
  });
});
