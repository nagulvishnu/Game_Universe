/* The simulation talks to the visual layer only through this interface,
 * so the combat engine can run headless. */
export interface FX {
  burst(x: number, y: number, z: number, element: string, size: number): void;
  explosion(x: number, z: number, element: string, radius: number): void;
  ring(x: number, z: number, color: string, radius: number, dur?: number): void;
  lightning(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: string): void;
  beam(x1: number, z1: number, x2: number, z2: number, element: string, width: number): void;
  warn(x: number, z: number, radius: number, color: string, delay: number): void;
  drop(x: number, z: number, element: string, delay: number, size: number): void;
  pillar(x: number, z: number, element: string, radius: number): void;
  slash(x: number, z: number, dir: number, element: string, radius: number, angle: number): void;
  gather(fighter: number, a: string, b: string, dur: number): void;
  castCircle(fighter: number, element: string, dur: number): void;
  muzzle(x: number, y: number, z: number, element: string): void;
  text(x: number, y: number, z: number, str: string, color: string, big?: boolean): void;
  shake(n: number): void;
  flash(color: string, alpha: number): void;
}

export const NullFX: FX = new Proxy({} as FX, { get: () => () => {} });
