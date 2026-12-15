export interface CameraPoint { x: number; y: number; z: number }
/** Sweep a camera-sized volume rather than eight distant point samples.
 * Callback reads already-loaded world obstacles; it must not generate chunks.
 */
export function safeCameraDistance(focus: CameraPoint, dir: CameraPoint, desired: number, blocked: (x: number, y: number, z: number) => boolean): number {
  const step = 0.2;
  for (let d = 0.3; d <= desired + step; d += step) {
    const at = Math.min(d, desired);
    if (blocked(focus.x + dir.x * at, focus.y + dir.y * at, focus.z + dir.z * at)) return Math.max(0.3, at - 0.3);
    if (at === desired) break;
  }
  return desired;
}
