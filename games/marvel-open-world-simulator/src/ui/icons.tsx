import { Zap, Crosshair, Sun, Shield, Rocket, Flame, Swords, Disc, Hand, Magnet, Star, Hammer, Waves, Car, CloudLightning, Target, Layers, Eye, Repeat, CloudRain, EyeOff, Scan, Ghost, Grab } from 'lucide-react';
import type { ComponentType } from 'react';

type Ic = ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
const MAP: Record<string, Ic> = { Zap, Crosshair, Sun, Shield, Rocket, Flame, Swords, Disc, Hand, Magnet, Star, Hammer, Waves, Car, CloudLightning, Target, Layers, Eye, Repeat, CloudRain, EyeOff, Scan, Ghost, Grab: Grab ?? Hand };
export function AbilityIcon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
  const C = MAP[name] ?? Zap; return <C size={size} className={className} strokeWidth={2.2} />;
}
