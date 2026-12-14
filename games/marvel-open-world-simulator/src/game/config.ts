// Global constants, districts, graphics presets and settings types
export const CELL = 90;
export const GRID = 16;
export const HALF = (CELL * GRID) / 2; // 720
export const ROAD = 18;
export const COAST_Z = 500; // water begins south of this
export const WORLD_LIMIT = 735;
export const UG = { x: 1000, z: 0, floorY: -60, height: 16 };

export type DistrictId = 'downtown' | 'residential' | 'industrial' | 'military' | 'financial' | 'waterfront' | 'underground';

export const DISTRICTS: Record<DistrictId, { name: string; color: string; desc: string }> = {
  downtown: { name: 'Downtown', color: '#38bdf8', desc: 'Skyscrapers, offices and busy avenues.' },
  residential: { name: 'Residential District', color: '#4ade80', desc: 'Houses, apartments and parks.' },
  industrial: { name: 'Industrial District', color: '#fb923c', desc: 'Factories, warehouses and power stations.' },
  military: { name: 'Military District', color: '#a3a38a', desc: 'Fortified bases and enemy installations.' },
  financial: { name: 'Financial District', color: '#facc15', desc: 'Huge glass towers and business complexes.' },
  waterfront: { name: 'Waterfront', color: '#22d3ee', desc: 'Docks, cranes, piers and the harbor bridge.' },
  underground: { name: 'Underground', color: '#c084fc', desc: 'Tunnels and a hidden enemy facility.' },
};

export function districtAtCell(gx: number, gz: number): DistrictId {
  if (gz >= 13) return 'waterfront';
  if (gz >= 9) return gx < 8 ? 'industrial' : 'military';
  if (gx >= 10 && gz >= 2) return 'financial';
  if (gx >= 6 && gx <= 9 && gz >= 2) return 'downtown';
  return 'residential';
}
export function districtAt(x: number, z: number): DistrictId {
  if (x > 800) return 'underground';
  const gx = Math.floor((x + HALF) / CELL);
  const gz = Math.floor((z + HALF) / CELL);
  return districtAtCell(Math.max(0, Math.min(GRID - 1, gx)), Math.max(0, Math.min(GRID - 1, gz)));
}

export interface Preset {
  pixel: number; shadow: number; particles: number; debris: number; enemies: number;
  traffic: number; civilians: number; far: number; detail: number;
}
export const PRESETS: Record<'low' | 'medium' | 'high', Preset> = {
  low: { pixel: 0.7, shadow: 0, particles: 900, debris: 100, enemies: 14, traffic: 60, civilians: 140, far: 420, detail: 160 },
  medium: { pixel: 1, shadow: 1024, particles: 1800, debris: 200, enemies: 22, traffic: 120, civilians: 280, far: 650, detail: 260 },
  high: { pixel: 1.5, shadow: 2048, particles: 3000, debris: 320, enemies: 30, traffic: 200, civilians: 420, far: 900, detail: 380 },
};

export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'crouch' | 'dodge'
  | 'e' | 'q' | 'r' | 'interact' | 'ult' | 'lock' | 'heroMenu' | 'map' | 'pause' | 'skills' | 'missions';

export const DEFAULT_KEYS: Record<Action, string> = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft',
  crouch: 'KeyC', dodge: 'KeyV', e: 'KeyE', q: 'KeyQ', r: 'KeyR', interact: 'KeyF', ult: 'KeyG',
  lock: 'KeyT', heroMenu: 'Tab', map: 'KeyM', pause: 'Escape', skills: 'KeyK', missions: 'KeyJ',
};
export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Move Forward', back: 'Move Back', left: 'Move Left', right: 'Move Right', jump: 'Jump / Flight Up',
  sprint: 'Sprint / Boost', crouch: 'Crouch / Descend', dodge: 'Dodge / Roll', e: 'Ability 1 (E)', q: 'Ability 2 (Q)',
  r: 'Ability 3 (R)', interact: 'Interact', ult: 'Ultimate', lock: 'Lock-On Target', heroMenu: 'Hero Select',
  map: 'World Map', pause: 'Pause', skills: 'Skill Tree', missions: 'Missions',
};

export interface Settings {
  quality: 'low' | 'medium' | 'high';
  auto: boolean;
  sens: number;
  invertY: boolean;
  fov: number;
  master: number;
  sfx: number;
  music: number;
  shake: number;
  showFps: boolean;
  weather: boolean;
  dayCycle: boolean;
  keys: Record<Action, string>;
}
export const DEFAULT_SETTINGS: Settings = {
  quality: 'medium', auto: true, sens: 1, invertY: false, fov: 70, master: 0.7, sfx: 1, music: 0.45,
  shake: 1, showFps: false, weather: true, dayCycle: true, keys: { ...DEFAULT_KEYS },
};

export function keyLabel(code: string): string {
  return code.replace('Key', '').replace('Digit', '').replace('Left', '').replace('Control', 'Ctrl').replace('Escape', 'Esc').replace('Space', 'Space');
}
