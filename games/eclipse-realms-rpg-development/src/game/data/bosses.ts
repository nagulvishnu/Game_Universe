import type { ElementId } from "./combat";
import type { RegionId } from "./world";

export type Move =
  | "slam" | "targeted" | "cone" | "line" | "ring" | "rain" | "beam" | "summon" | "clones" | "blink" | "dive"
  | "freeze" | "gravity" | "submerge" | "volley" | "roots" | "walls" | "lavapools";

export interface BossPhase {
  at: number; // hp fraction at which the phase begins
  title: string;
  moves: Move[];
  speed: number;
}

export interface BossDef {
  id: string;
  name: string;
  title: string;
  region: RegionId;
  tier: "Normal" | "Elite" | "Legendary" | "World-Ending";
  hp: number;
  atk: number;
  speed: number;
  level: number;
  weak: ElementId;
  resist: ElementId;
  element: ElementId;
  colors: [number, number, number];
  model: "titan" | "leviathan" | "dragon" | "executioner" | "seraph" | "monarch" | "devourer" | "colossus" | "wolf" | "admiral";
  size: number;
  stagger: number;
  enrage: number; // seconds
  phases: BossPhase[];
  xp: number;
  gold: number;
  drops: [string, number][];
  intro: string[];
  death: string;
  lore: string;
  habitat: string;
  optional?: boolean;
  condition?: string;
}

export const BOSSES: Record<string, BossDef> = {
  elderwood: {
    id: "elderwood", name: "Elderwood Titan", title: "Warden of Root and Ruin", region: "verdant", tier: "Normal",
    hp: 1800, atk: 18, speed: 3, level: 4, weak: "fire", resist: "wind", element: "wind", colors: [0x6b4a2a, 0x4f9a3a, 0x9dff6a], model: "titan", size: 1.5, stagger: 140, enrage: 240,
    phases: [
      { at: 1, title: "The Sleeper Wakes", moves: ["slam", "line", "roots"], speed: 1 },
      { at: 0.65, title: "Roots Unbound", moves: ["slam", "roots", "summon", "ring", "line"], speed: 1.15 },
      { at: 0.3, title: "Heartrot Fury", moves: ["roots", "walls", "ring", "slam", "rain"], speed: 1.35 },
    ],
    xp: 450, gold: 200, drops: [["core_elderwood", 1], ["wood", 8], ["crystal", 2]],
    intro: ["The ancient bark groans. Something green-eyed stirs beneath the moss.", "ELDERWOOD TITAN: \"Little spark... you smell of the Makers. Sleep, with the rest of them.\""],
    death: "The Titan kneels, and for a moment its eyes are clear. \"Guard... the seed.\"",
    lore: "Once the gentlest of guardians. Corruption seeped through its roots from the breaking Seal of Life.", habitat: "Elderwood Hollow, Verdant Reach",
  },
  leviathan: {
    id: "leviathan", name: "Abyssal Leviathan", title: "Mother of Drowned Tides", region: "tidemark", tier: "Elite",
    hp: 3600, atk: 26, speed: 5, level: 8, weak: "lightning", resist: "ice", element: "ice", colors: [0x14506a, 0x2fd0c0, 0x6affee], model: "leviathan", size: 1.4, stagger: 180, enrage: 270,
    phases: [
      { at: 1, title: "Breaching", moves: ["line", "cone", "submerge", "targeted"], speed: 1 },
      { at: 0.6, title: "The Deep Rises", moves: ["submerge", "ring", "cone", "rain", "volley"], speed: 1.15 },
      { at: 0.28, title: "Maelstrom", moves: ["gravity", "submerge", "ring", "beam", "cone"], speed: 1.3 },
    ],
    xp: 900, gold: 400, drops: [["core_leviathan", 1], ["pearl", 5]],
    intro: ["The water pulls away from the shore, as if the sea were inhaling.", "A coil of deep-blue scale breaks the surface. The missing boats float in its wake."],
    death: "The Leviathan sighs a last tide, and the drowned lanterns rise like stars.",
    lore: "She guarded the sunken city of Thalassa. The broken Seal of Tides drove her to drag the living down to replace her lost wards.", habitat: "Leviathan's Shallows, Tidemark Coast",
  },
  inferno: {
    id: "inferno", name: "Inferno Sovereign", title: "The Burning Crown", region: "ashen", tier: "Elite",
    hp: 6200, atk: 36, speed: 5.5, level: 12, weak: "ice", resist: "fire", element: "fire", colors: [0x5a1a12, 0xff6a1a, 0xffcc33], model: "dragon", size: 1.6, stagger: 240, enrage: 280,
    phases: [
      { at: 1, title: "Court of Cinders", moves: ["cone", "slam", "line", "targeted"], speed: 1 },
      { at: 0.65, title: "Skies Aflame", moves: ["dive", "rain", "volley", "cone", "dive"], speed: 1.15 },
      { at: 0.3, title: "Crown Unmade", moves: ["lavapools", "dive", "beam", "rain", "cone", "slam"], speed: 1.35 },
    ],
    xp: 1700, gold: 650, drops: [["core_inferno", 1], ["ember", 8]],
    intro: ["Ash stops falling. It begins to rise.", "INFERNO SOVEREIGN: \"A crown is a burning thing. Come — take its weight.\""],
    death: "The crown of flame gutters. \"It was... so heavy,\" the Sovereign whispers.",
    lore: "A drake king who swallowed the Seal of Flame to keep it from the Eclipse, and has burned ever since.", habitat: "The Burning Crown, Ashen Highlands",
  },
  executioner: {
    id: "executioner", name: "Void Executioner", title: "Headsman of the Unmade", region: "shadow", tier: "Legendary",
    hp: 9000, atk: 46, speed: 7, level: 16, weak: "light", resist: "shadow", element: "shadow", colors: [0x14101f, 0x7a2cff, 0xc070ff], model: "executioner", size: 1.35, stagger: 260, enrage: 260,
    phases: [
      { at: 1, title: "The Summons", moves: ["blink", "cone", "line"], speed: 1 },
      { at: 0.7, title: "A Court of Lies", moves: ["clones", "blink", "cone", "volley", "line"], speed: 1.2 },
      { at: 0.35, title: "Final Sentence", moves: ["clones", "blink", "beam", "ring", "blink", "rain"], speed: 1.45 },
    ],
    xp: 2800, gold: 900, drops: [["core_void", 1], ["void_essence", 8]],
    intro: ["The bells of the graveyard toll with no one to pull them.", "VOID EXECUTIONER: \"Your sentence was written ten thousand years ago, child of the Makers.\""],
    death: "The scythe falls first. \"Sentence... commuted.\"",
    lore: "The first of the Makers' wardens to hear the Devourer speak — and to agree.", habitat: "Executioner's Court, Shadowfall",
  },
  seraph: {
    id: "seraph", name: "Seraphic Arbiter", title: "Judge of the High Garden", region: "celestial", tier: "Legendary",
    hp: 12500, atk: 54, speed: 6.5, level: 20, weak: "shadow", resist: "light", element: "light", colors: [0xf4efe0, 0xe0b040, 0xfff2b0], model: "seraph", size: 1.4, stagger: 300, enrage: 290,
    phases: [
      { at: 1, title: "Testimony", moves: ["volley", "beam", "targeted", "blink"], speed: 1 },
      { at: 0.66, title: "The Scales Tip", moves: ["gravity", "rain", "beam", "ring", "volley"], speed: 1.2 },
      { at: 0.33, title: "Verdict", moves: ["gravity", "dive", "beam", "rain", "ring", "clones"], speed: 1.35 },
    ],
    xp: 4200, gold: 1300, drops: [["core_seraph", 1], ["celestite", 8]],
    intro: ["Every flower in the garden turns to face you.", "SERAPHIC ARBITER: \"The seals were a mercy. Show me you are worthy to hold one.\""],
    death: "\"The verdict,\" the Arbiter smiles, folding its wings, \"is hope.\"",
    lore: "Created to test whoever came to remake the seals. It has waited, alone, for centuries.", habitat: "Arbiter's Garden, Celestial Dominion",
  },
  monarch: {
    id: "monarch", name: "Glacial Monarch", title: "Last King of the Frozen City", region: "frost", tier: "Legendary",
    hp: 16000, atk: 62, speed: 4.5, level: 24, weak: "fire", resist: "ice", element: "ice", colors: [0x6a8fc0, 0xbfeaff, 0x88e0ff], model: "monarch", size: 1.7, stagger: 340, enrage: 300,
    phases: [
      { at: 1, title: "Audience", moves: ["slam", "line", "freeze", "targeted"], speed: 1 },
      { at: 0.65, title: "Winter's Law", moves: ["freeze", "summon", "rain", "ring", "cone"], speed: 1.1 },
      { at: 0.3, title: "The Long Night", moves: ["freeze", "walls", "rain", "ring", "beam", "slam", "blink"], speed: 1.3 },
    ],
    xp: 6000, gold: 1800, drops: [["core_monarch", 1], ["frost_shard", 10]],
    intro: ["A throne of ice. A king who has not moved in an age.", "GLACIAL MONARCH: \"I froze my city so it would never have to die. Who are you to thaw it?\""],
    death: "\"Let them wake,\" the Monarch says, as his crown melts to spring water.",
    lore: "Keeper of the Makers' memory. He froze his people rather than let the Devourer take them.", habitat: "Throne of Winter, Frostveil Expanse",
  },
  devourer: {
    id: "devourer", name: "The Eclipse Devourer", title: "Hunger at the End of All", region: "abyss", tier: "World-Ending",
    hp: 26000, atk: 72, speed: 5, level: 30, weak: "light", resist: "shadow", element: "shadow", colors: [0x07030f, 0xff3070, 0xb050ff], model: "devourer", size: 2.1, stagger: 420, enrage: 420,
    phases: [
      { at: 1, title: "The Mouth Opens", moves: ["slam", "cone", "volley", "targeted", "roots"], speed: 1 },
      { at: 0.75, title: "It Remembers Your Victories", moves: ["cone", "rain", "clones", "lavapools", "line", "blink"], speed: 1.15 },
      { at: 0.5, title: "Unmaking", moves: ["gravity", "freeze", "beam", "ring", "dive", "summon"], speed: 1.3 },
      { at: 0.2, title: "Total Eclipse", moves: ["beam", "rain", "ring", "gravity", "blink", "walls", "volley"], speed: 1.5 },
    ],
    xp: 12000, gold: 5000, drops: [["core_devourer", 1], ["void_essence", 15], ["crystal", 10]],
    intro: ["There is no floor to the dark here. Only an eye, opening.", "ECLIPSE DEVOURER: \"Seven locks. Seven keys. And you have carried every key to my door.\""],
    death: "The eye closes. In the silence, a very small voice asks to be remembered.",
    lore: "Not a beast but the Makers' own grief, sealed away until it grew teeth.", habitat: "The Sealed Chamber, Abyssal Depths",
  },
  colossus: {
    id: "colossus", name: "Ember Colossus", title: "The Warden's Last Oath", region: "verdant", tier: "Elite",
    hp: 2800, atk: 26, speed: 3.2, level: 7, weak: "ice", resist: "fire", element: "fire", colors: [0x4a4440, 0xff7a2a, 0xffaa33], model: "colossus", size: 1.45, stagger: 190, enrage: 220, optional: true,
    condition: "Light the three Warden's Braziers with fire magic.",
    phases: [
      { at: 1, title: "Oathbound", moves: ["slam", "targeted", "line"], speed: 1 },
      { at: 0.5, title: "Molten Core", moves: ["slam", "lavapools", "ring", "rain", "line"], speed: 1.25 },
    ],
    xp: 800, gold: 450, drops: [["core_hunt", 1], ["ember", 6], ["crystal", 4]],
    intro: ["Three flames. One oath. The stones stand up."], death: "The braziers dim in respect.",
    lore: "A warden who asked to be made stone so he could never abandon his post.", habitat: "Warden's Circle, Verdant Reach",
  },
  stormfang: {
    id: "stormfang", name: "Stormfang Alpha", title: "Thunder on Four Legs", region: "verdant", tier: "Elite",
    hp: 2400, atk: 24, speed: 9, level: 8, weak: "wind", resist: "lightning", element: "lightning", colors: [0x2c3550, 0x9fd0ff, 0x88bbff], model: "wolf", size: 1.5, stagger: 150, enrage: 200, optional: true,
    condition: "Only hunts during a thunderstorm.",
    phases: [
      { at: 1, title: "First Thunder", moves: ["line", "blink", "cone"], speed: 1 },
      { at: 0.55, title: "Eye of the Storm", moves: ["line", "rain", "summon", "blink", "ring", "line"], speed: 1.35 },
    ],
    xp: 900, gold: 500, drops: [["core_hunt", 1], ["fang", 8], ["crystal", 4]],
    intro: ["Lightning strikes the same place twice. Then it howls."], death: "The storm loses its voice.",
    lore: "An alpha struck by a falling shard of the Seal of Storms.", habitat: "Stormfang Den, Verdant Reach",
  },
  admiral: {
    id: "admiral", name: "The Hollow Admiral", title: "Captain of the Gannet", region: "tidemark", tier: "Legendary",
    hp: 5200, atk: 34, speed: 6, level: 14, weak: "light", resist: "shadow", element: "shadow", colors: [0x1d3a3a, 0x58ffc8, 0x33ffaa], model: "admiral", size: 1.25, stagger: 200, enrage: 240, optional: true,
    condition: "Walks his deck only at night.",
    phases: [
      { at: 1, title: "All Hands", moves: ["cone", "volley", "summon", "line"], speed: 1 },
      { at: 0.5, title: "Going Down", moves: ["blink", "clones", "volley", "ring", "rain", "cone"], speed: 1.3 },
    ],
    xp: 2000, gold: 1500, drops: [["core_hunt", 1], ["pearl", 8]],
    intro: ["A lantern sways on a ship that sank forty years ago."], death: "\"Tell them... I came home.\"",
    lore: "He sailed to find the Leviathan and never forgave himself for surviving his crew — until he didn't.", habitat: "Wreck of the Gannet, Tidemark Coast",
  },
};
export const BOSS_IDS = Object.keys(BOSSES);
export const SEAL_BOSSES = ["elderwood", "leviathan", "inferno", "executioner", "seraph", "monarch"];
