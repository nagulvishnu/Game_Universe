import type { GameState } from './types';
import { ambientCue } from './audio';
import { poiById } from './world/city';
export function soundscape(g: GameState, x: number, z: number): { kind: 'sea' | 'garden' | 'temple' | 'transit' | 'street'; caption: string } {
  const near = (id: string, radius: number) => { const p = poiById.get(id); return !!p && Math.hypot(x - p.x, z - p.z) < radius; };
  if (near('beach', 180) || near('harbor', 90)) return { kind: 'sea', caption: 'Bay breeze · waves and distant gulls' };
  if (['park-semozhi', 'park-adyar', 'park-nageswara'].some((id) => near(id, 85))) return { kind: 'garden', caption: 'Garden birds · leaves in the breeze' };
  if (['temple-mylapore', 'temple-marundeeswarar'].some((id) => near(id, 80))) return { kind: 'temple', caption: 'Courtyard bell · neighborhood bustle' };
  if (near('railway', 80) || near('airport', 100)) return { kind: 'transit', caption: 'Terminal chime · distant departures' };
  return { kind: 'street', caption: g.player.interior ? 'Indoor fan · street sounds softened' : 'City hum · distant traffic' };
}
export function playSoundscape(g: GameState, x: number, z: number) {
  const scene = soundscape(g, x, z);
  ambientCue(scene.kind, g.experience.options.ambience * (g.player.interior ? 0.15 : 1));
  return scene.caption;
}
export function speak(text: string, g: GameState) {
  if (!g.experience.options.voice || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-IN'; u.rate = 0.93; u.volume = g.settings.volume;
  window.speechSynthesis.speak(u);
}
