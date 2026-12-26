/* Arena theme data (shared by renderer and menus). */
export interface Theme {
  id: string; name: string;
  floor: string; line: string; accent: string; accent2: string;
  skyTop: string; skyBottom: string; fog: string;
  hemi: [string, string, number]; sun: string; sunI: number;
  ambient: 'ember' | 'snow' | 'rain' | 'leaf' | 'wisp' | 'rune' | 'glint' | 'star';
  drone: number; wind: number;
}

export const THEMES: Theme[] = [
  { id: 'ember', name: 'Ember Arena', floor: '#3a2420', line: '#140a08', accent: '#ff6a20', accent2: '#ffc040', skyTop: '#16060a', skyBottom: '#7a2410', fog: '#2a0e0a', hemi: ['#ffb090', '#301008', 0.9], sun: '#ffb070', sunI: 1.5, ambient: 'ember', drone: 55, wind: 320 },
  { id: 'frozen', name: 'Frozen Arena', floor: '#6a86a0', line: '#2a4058', accent: '#8fe0ff', accent2: '#ffffff', skyTop: '#0a1a34', skyBottom: '#86b4d8', fog: '#3a5878', hemi: ['#d8f0ff', '#304868', 1], sun: '#e8f4ff', sunI: 1.2, ambient: 'snow', drone: 82, wind: 1100 },
  { id: 'storm', name: 'Storm Arena', floor: '#343a4c', line: '#10121c', accent: '#ffe040', accent2: '#8090ff', skyTop: '#05060c', skyBottom: '#353e5c', fog: '#161a2a', hemi: ['#a0b0e0', '#141828', 0.95], sun: '#b8c8ff', sunI: 1.2, ambient: 'rain', drone: 49, wind: 700 },
  { id: 'nature', name: 'Nature Arena', floor: '#4a5a38', line: '#1c2810', accent: '#7dff5a', accent2: '#e8ff90', skyTop: '#0a2030', skyBottom: '#6aa878', fog: '#264838', hemi: ['#d8ffd0', '#203018', 1], sun: '#fff0c0', sunI: 1.5, ambient: 'leaf', drone: 73, wind: 900 },
  { id: 'shadow', name: 'Shadow Arena', floor: '#2a2236', line: '#0a0610', accent: '#a040ff', accent2: '#ff4090', skyTop: '#020104', skyBottom: '#26103c', fog: '#0e0618', hemi: ['#a890d8', '#100818', 0.85], sun: '#a888ff', sunI: 1, ambient: 'wisp', drone: 41, wind: 250 },
  { id: 'arcane', name: 'Arcane Arena', floor: '#342c5a', line: '#120e26', accent: '#c060ff', accent2: '#50d0ff', skyTop: '#06041a', skyBottom: '#34246a', fog: '#150f34', hemi: ['#c8b8ff', '#181038', 0.95], sun: '#d0c0ff', sunI: 1.2, ambient: 'rune', drone: 65, wind: 600 },
  { id: 'crystal', name: 'Crystal Arena', floor: '#2a4858', line: '#0c1c28', accent: '#50f0ff', accent2: '#ff80e0', skyTop: '#040c18', skyBottom: '#1c5468', fog: '#0c2434', hemi: ['#b0f8ff', '#102838', 0.95], sun: '#e0ffff', sunI: 1.2, ambient: 'glint', drone: 98, wind: 1600 },
  { id: 'celestial', name: 'Celestial Arena', floor: '#8a7c68', line: '#3c3428', accent: '#ffe080', accent2: '#90b0ff', skyTop: '#04061c', skyBottom: '#3c4890', fog: '#1c2050', hemi: ['#fff0d0', '#282858', 1], sun: '#fff4d8', sunI: 1.3, ambient: 'star', drone: 87, wind: 1300 },
];

export const theme = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[5];
