export type ClothingStyle = 'shirt' | 'office' | 'kurta' | 'salwar' | 'sari' | 'worker';
export interface CharacterStyle {
  clothing: ClothingStyle; skin: string; hair: string; trousers: string; accent: string;
  hairstyle: 'crop' | 'swept' | 'bun' | 'braid'; moustache: boolean; glasses: boolean;
  height: number; build: number;
}
const STYLES: ClothingStyle[] = ['shirt', 'salwar', 'office', 'kurta', 'sari', 'worker'];
const SKINS = ['#925d3e', '#ba8058', '#754d37', '#c18c66', '#a46f4b', '#654532'];
const ACCENTS = ['#d8af66', '#e5c3ad', '#779cba', '#c8a6ba', '#9bb5a0', '#e1b25c'];
/** Stable identity: no per-render randomness and compatible with passengers in old saves. */
export function characterStyle(seed: number): CharacterStyle {
  const n = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 0));
  const clothing = STYLES[n % STYLES.length];
  const longHair = clothing === 'sari' || clothing === 'salwar';
  return {
    clothing, skin: SKINS[(Math.floor(n / 6) + n) % SKINS.length], hair: n % 11 === 8 ? '#8f8c86' : n % 3 === 0 ? '#33251f' : '#211d1b',
    trousers: ['#273548', '#4d443b', '#ddd4bf', '#394b48'][n % 4], accent: ACCENTS[n % ACCENTS.length],
    hairstyle: longHair ? Math.floor(n / 6) % 2 ? 'braid' : 'bun' : n % 3 ? 'crop' : 'swept',
    moustache: !longHair && n % 3 === 0, glasses: n % 5 === 2, height: 0.96 + (n % 5) * 0.018, build: 0.94 + (n % 4) * 0.04,
  };
}
export function characterSeed(name: string): number {
  let hash = 0;
  for (const c of name) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  return hash;
}
