export type ObjectiveType = "talk" | "kill" | "collect" | "discover" | "dungeon" | "boss" | "deliver" | "craft";

export interface Objective { type: ObjectiveType; target: string; count: number; text: string }

export interface Quest {
  id: string;
  name: string;
  category: "Main Story" | "Side Quest" | "Exploration" | "Monster Hunt" | "Gathering" | "Crafting" | "Dungeon" | "Discovery" | "Request" | "Investigation";
  /** who offers it: a named Halvar Station NPC or "guild" */
  giver: string;
  summary: string;
  objectives: Objective[];
  requires?: string;
  /** enhancement: unlocks a bio-enhancement tree (used by scientist rescues). */
  rewards: { xp: number; gold: number; items?: [string, number][]; unlock?: "horse" | "boat" | "griffin"; enhancement?: "strength" | "reflexes" | "senses" | "shields" | "hacking" };
}

const o = (type: ObjectiveType, target: string, count: number, text: string): Objective => ({ type, target, count, text });

export const QUESTS: Quest[] = [
  { id: "m1", name: "A Morning at Halvar Station", category: "Main Story", giver: "elder", summary: "Dispatcher Maren wants to know whether you can survive beyond the station walls.",
    objectives: [o("kill", "any", 3, "Defeat rogue units outside the station"), o("talk", "elder", 1, "Report to Dispatcher Maren")], rewards: { xp: 140, gold: 60, items: [["minor_potion", 4]] } },
  { id: "m2", name: "Signal in the Ruins", category: "Main Story", giver: "elder", requires: "m1", summary: "An old relay bunker north-east of the station has started to signal again.",
    objectives: [o("discover", "mossroot", 1, "Find Mossroot Bunker"), o("dungeon", "mossroot", 1, "Defeat the guardian of Mossroot Bunker")], rewards: { xp: 420, gold: 180, items: [["lucky_charm", 1]], unlock: "horse" } },
  { id: "m3", name: "Word to Relay Haven", category: "Main Story", giver: "elder", requires: "m2", summary: "The Relay Haven guild must hear what you found. It lies far to the east-south-east.",
    objectives: [o("deliver", "city-relay-haven:guild", 1, "Deliver the sealed letter to the Relay Haven guild hall")], rewards: { xp: 600, gold: 300, items: [["iron_mail", 1]] } },
  { id: "m4", name: "The Antlered Engine", category: "Main Story", giver: "elder", requires: "m3", summary: "Something vast moves through the fields south-west of the station.",
    objectives: [o("boss", "stagbreaker", 1, "Defeat Stagbreaker, the Antlered Engine")], rewards: { xp: 1400, gold: 600, items: [["potion", 5]] } },
  { id: "m5", name: "Legends Stir", category: "Main Story", giver: "elder", requires: "m4", summary: "If Stagbreaker woke, the other state bosses will too. Four more must fall.",
    objectives: [o("boss", "any", 4, "Defeat four state bosses in total")], rewards: { xp: 9000, gold: 3000, unlock: "griffin" } },
  { id: "m6", name: "The Gate of Halvar", category: "Main Story", giver: "elder", requires: "m5", summary: "Beyond the north-western wilds stands the last gate on the road to the Beastking.",
    objectives: [o("boss", "oru_teth", 1, "Defeat Oru-Teth, Warden of the Gate")], rewards: { xp: 40000, gold: 20000 } },
  { id: "s1", name: "Med Supplies", category: "Gathering", giver: "herbalist", summary: "Pip the Medic needs sunleaf before the fever spreads.",
    objectives: [o("collect", "sunleaf", 5, "Gather Sunleaf"), o("talk", "herbalist", 1, "Bring the herbs to Pip the Medic")], rewards: { xp: 180, gold: 70, items: [["minor_potion", 5]] } },
  { id: "s2", name: "Howls at Dusk", category: "Monster Hunt", giver: "guard", summary: "Ridge Hunters have been circling the power pens at dusk.",
    objectives: [o("kill", "ridge_hunter", 4, "Hunt Ridge Hunters")], rewards: { xp: 260, gold: 120, items: [["fang_necklace", 1]] } },
  { id: "s3", name: "The Fabricator's Apprentice", category: "Crafting", giver: "smith", summary: "Bram says you learn a blade by making one. Craft something at any forge or kit.",
    objectives: [o("craft", "any", 2, "Craft items")], rewards: { xp: 160, gold: 80, items: [["iron_ore", 6]] } },
  { id: "s4", name: "Thunder of Silverveil", category: "Exploration", giver: "herbalist", summary: "Pip hopes you will see the dam north-west of here, and the old monoliths to the south-west.",
    objectives: [o("discover", "silverveil", 1, "Visit Silverveil Dam"), o("discover", "dawnstones", 1, "Visit the Dawn Monoliths"), o("discover", "old-elder", 1, "Stand beneath The Old Relay Mast")], rewards: { xp: 300, gold: 100, items: [["leather_boots", 1]] } },
  { id: "s5", name: "Harbour Dreams", category: "Request", giver: "fisher", requires: "m1", summary: "Dockmaster Teague will lend you his boat in exchange for timber to build a new one.",
    objectives: [o("collect", "hardwood", 6, "Gather Hardwood"), o("talk", "fisher", 1, "Deliver timber to Teague")], rewards: { xp: 240, gold: 50, unlock: "boat" } },
  { id: "s6", name: "Wire and Shadows", category: "Investigation", giver: "guard", requires: "s2", summary: "Travellers vanish on the north-eastern road. Look for cut cables and webs of wire.",
    objectives: [o("kill", "tunnel_stinger", 3, "Cull Tunnel Stingers (they hunt at night)"), o("boss", "weavermother", 1, "Confront the Weavermother")], rewards: { xp: 2200, gold: 900, items: [["potion", 3]] } },
  { id: "s7", name: "Deep Survey", category: "Dungeon", giver: "smith", requires: "m2", summary: "The deep places hold good ore and better data.",
    objectives: [o("dungeon", "any", 3, "Clear dungeons")], rewards: { xp: 2000, gold: 800, items: [["silver_ore", 6]] } },
  { id: "s8", name: "Far Horizons", category: "Discovery", giver: "elder", requires: "m1", summary: "A cartographer's commission: see the world and name it.",
    objectives: [o("discover", "any", 20, "Discover locations")], rewards: { xp: 2500, gold: 1000, items: [["sky_boots", 1]] } },
];

export const QUEST_BY_ID = new Map(QUESTS.map((q) => [q.id, q]));
