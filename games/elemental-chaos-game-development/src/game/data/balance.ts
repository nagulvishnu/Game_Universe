// Balance configuration kept independent from the combat engine and fusion definitions.
export const BALANCE = {
  fusionManaByGen: [0, 28, 38, 52, 70, 90, 110],
  fusionCdByGen: [0, 6, 8, 11, 15, 20, 26],
  fusionDamageScale: 1,
  baseHp: 120,
  baseMana: 100,
  hpPerLevel: 7,
  manaPerLevel: 3,
  baseAttack: 5,
  baseDefense: 5,
  baseCrit: 5,
  baseCritDamage: 150,
  baseMove: 8.5,
  manaRegen: 7,
  ultimateMax: 100,
  ultimatePerDamage: 0.35,
  ultimatePerSecond: 0.9,
  defenseConstant: 60,
  masteryDamagePerLevel: 0.03,
  masteryMaxLevel: 10,
  maxLevel: 50,
  cdrCap: 40,
  // PvP normalisation: every combatant fights with the same baseline stats.
  pvp: { hp: 260, mana: 130, attack: 20, defense: 18, spellPower: 20, critChance: 8, critDamage: 160, moveSpeed: 9, cdr: 8, mastery: 0 },
  // How much of your skill/equipment still matters in ranked (spell kit & choices, not raw stats)
  pvpStatInfluence: 0,
};

export const xpForLevel = (lvl: number) => Math.floor(80 * Math.pow(lvl, 1.55));
export const masteryXpForLevel = (lvl: number) => Math.floor(60 * Math.pow(lvl + 1, 1.5));
