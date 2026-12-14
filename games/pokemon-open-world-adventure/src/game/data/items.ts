export interface Item { id: string; name: string; desc: string; kind: 'ball' | 'heal' | 'food' | 'stone' | 'key' | 'misc'; icon: string; color: string; mult?: number; heal?: number; price?: number }

export const ITEMS: Record<string, Item> = Object.fromEntries(([
  { id: 'pokeBall', name: 'Poké Ball', desc: 'Throw at a weakened wild Pokémon (B).', kind: 'ball', icon: '●', color: '#ff4a4a', mult: 1, price: 20 },
  { id: 'greatBall', name: 'Great Ball', desc: 'Better capture rate (1.6x).', kind: 'ball', icon: '●', color: '#4a8aff', mult: 1.6, price: 60 },
  { id: 'ultraBall', name: 'Ultra Ball', desc: 'High capture rate (2.4x).', kind: 'ball', icon: '●', color: '#ffd84a', mult: 2.4, price: 120 },
  { id: 'berry', name: 'Oran Berry', desc: 'Feed to wild Pokémon to build trust (Z). Heals you 25 HP.', kind: 'food', icon: '◍', color: '#6a8aff', heal: 25, price: 10 },
  { id: 'potion', name: 'Potion', desc: 'Restores 60 HP to the active Pokémon.', kind: 'heal', icon: '✚', color: '#c86aff', heal: 60, price: 30 },
  { id: 'superPotion', name: 'Super Potion', desc: 'Restores 150 HP.', kind: 'heal', icon: '✚', color: '#ff6a9a', heal: 150, price: 80 },
  { id: 'rareCandy', name: 'Rare Candy', desc: 'Raises a Pokémon by one level.', kind: 'misc', icon: '◆', color: '#6affd8' },
  { id: 'starShard', name: 'Star Shard', desc: 'A shimmering fragment. Move tutors trade for these.', kind: 'misc', icon: '★', color: '#ffe04a' },
  { id: 'charizarditeX', name: 'Charizardite X', desc: 'Mega Stone. Enables Mega Charizard X.', kind: 'stone', icon: '◈', color: '#4a6aff' },
  { id: 'charizarditeY', name: 'Charizardite Y', desc: 'Mega Stone. Enables Mega Charizard Y.', kind: 'stone', icon: '◈', color: '#ff9a3a' },
  { id: 'blazikenite', name: 'Blazikenite', desc: 'Mega Stone. Enables Mega Blaziken.', kind: 'stone', icon: '◈', color: '#ff5a3a' },
  { id: 'sceptilite', name: 'Sceptilite', desc: 'Mega Stone. Enables Mega Sceptile.', kind: 'stone', icon: '◈', color: '#5aff6a' },
  { id: 'bondPendant', name: 'Bond Pendant', desc: 'Awakens Greninja\'s Battle Bond.', kind: 'stone', icon: '◈', color: '#6ad8ff' },
  ...(['Fireium Z|zCrystalFire|#ff6a2a|fire', 'Hydro Z|zCrystalWater|#3fa8ff|water', 'Verdantium Z|zCrystalGrass|#5fcf4a|grass', 'Electrium Z|zCrystalElectric|#ffd84a|electric', 'Icium Z|zCrystalIce|#7fe3f0|ice', 'Fightinium Z|zCrystalFighting|#d0402f|fighting', 'Groundium Z|zCrystalGround|#d8b45a|ground', 'Flyinium Z|zCrystalFlying|#9db6ff|flying', 'Draconium Z|zCrystalDragon|#6f4cff|dragon', 'Darkinium Z|zCrystalDark|#6b5648|dark'] as string[]).map((s) => { const [name, id, color, type] = s.split('|'); return { id, name, desc: `A ${type}-type Z-Crystal. Unleash a Z-Move with a compatible Pokémon.`, kind: 'key' as const, icon: '*', color }; }),
] as Item[]).map((i) => [i.id, i]));

export const SHOP = ['pokeBall', 'greatBall', 'ultraBall', 'berry', 'potion', 'superPotion'];
export const NEW_GAME_ITEMS: Record<string, number> = { pokeBall: 5, berry: 5, potion: 2 };
