export type GestureKind = 'mount' | 'dismount' | 'board' | 'payment' | 'eat' | 'repair';
let gesture: { kind: GestureKind; at: number; duration: number } | null = null;
export function beginGesture(kind: GestureKind) { gesture = { kind, at: performance.now(), duration: kind === 'repair' ? 3000 : kind === 'eat' ? 2800 : 1200 }; }
export function currentGesture(): { kind: GestureKind; progress: number } | null {
  if (!gesture) return null;
  const progress = (performance.now() - gesture.at) / gesture.duration;
  if (progress >= 1) { gesture = null; return null; }
  return { kind: gesture.kind, progress: Math.max(0, progress) };
}
