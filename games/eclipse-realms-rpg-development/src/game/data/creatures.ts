import type { ElementId } from "./combat";

export type Temperament = "passive" | "neutral" | "hostile" | "elite" | "legendary";
export type Body = "quadruped" | "spider" | "humanoid" | "bird" | "fish" | "golem" | "spirit" | "serpent" | "drake" | "crab";

export interface CreatureDef {
  id: string;
  name: string;
  body: Body;
  temper: Temperament;
  hp: number;
  atk: number;
  speed: number;
  size: number;
  colors: [number, number, number]; // main, accent, glow
  xp: number;
  drops: [string, number][];
  weak?: ElementId;
  resist?: ElementId;
  predator?: boolean;
  pack?: boolean;
  nocturnal?: boolean;
  ranged?: boolean;
  features?: ("antlers" | "horns" | "spikes" | "mane" | "wings" | "glow" | "tail")[];
  info: string;
}

const c = (id: string, name: string, body: Body, temper: Temperament, hp: number, atk: number, speed: number, size: number, colors: CreatureDef["colors"], xp: number, drops: CreatureDef["drops"], info: string, extra: Partial<CreatureDef> = {}): CreatureDef => ({ id, name, body, temper, hp, atk, speed, size, colors, xp, drops, info, ...extra });

export const CREATURES: Record<string, CreatureDef> = Object.fromEntries(
  [
    c("hollowling", "Hollowling", "spirit", "hostile", 34, 6, 3.6, 0.65, [0xd8e0d0, 0x8a9a80, 0x9dff6a], 14, [["herb", 0.5]], "A pale husk animated by a weeping seal.", { weak: "fire" }),
    c("deer", "Glade Deer", "quadruped", "passive", 40, 0, 8, 1, [0xb98457, 0xf1dcc0, 0], 6, [["meat", 1], ["hide", 0.7]], "Grazes at dawn, flees at the slightest sound.", { features: ["antlers"] }),
    c("glimmer", "Glimmerkit", "quadruped", "passive", 25, 0, 7, 0.5, [0x9be7ff, 0xffffff, 0x66ddff], 15, [["crystal", 0.5], ["herb", 0.6]], "A rare luminous creature.", { features: ["glow", "tail"] }),
    c("bird", "Skylark", "bird", "passive", 8, 0, 9, 0.6, [0x4a6fd0, 0xffd36a, 0], 3, [["meat", 0.4]], "Takes wing when startled."),
    c("fish", "Reef Fish", "fish", "passive", 8, 0, 3, 0.7, [0xff9a4a, 0x4ad0ff, 0], 3, [["fish_sea", 0.8]], "Schools near the shore."),
    c("boar", "Ironback Boar", "quadruped", "neutral", 130, 14, 6.5, 1.1, [0x5a4034, 0x2e211c, 0], 20, [["meat", 1], ["hide", 0.8]], "Charges only if provoked or crowded.", { features: ["horns", "spikes"] }),
    c("thornbeast", "Thorn Beast", "quadruped", "neutral", 200, 18, 5, 1.45, [0x4c6b32, 0x8a5a2b, 0], 35, [["wood", 1], ["hide", 0.6]], "Fiercely territorial herbivore.", { weak: "fire", resist: "wind", features: ["spikes", "horns"] }),
    c("wolf", "Forest Wolf", "quadruped", "hostile", 75, 11, 8.5, 0.95, [0x6b6f7d, 0xc9ccd4, 0], 18, [["fang", 0.6], ["hide", 0.5]], "Hunts deer in packs. Bolder at night.", { predator: true, pack: true, weak: "fire", features: ["tail", "mane"] }),
    c("spider", "Giant Spider", "spider", "hostile", 65, 10, 6, 1, [0x2f2438, 0x8d2f4a, 0xff3355], 17, [["silk", 0.8]], "Ambushes near caves and dark groves.", { weak: "fire", nocturnal: true }),
    c("goblin", "Moss Goblin", "humanoid", "hostile", 60, 9, 6, 0.75, [0x6e9a45, 0x6b4a2f, 0], 15, [["ore", 0.4], ["herb", 0.3]], "Travels in quarrelsome bands.", { pack: true }),
    c("guardian", "Ancient Guardian", "golem", "elite", 420, 24, 3.2, 1.6, [0x8a8f7a, 0x4f7a42, 0x7affb0], 110, [["crystal", 1], ["ore", 1]], "Sleeps until the ruins are disturbed.", { weak: "lightning", resist: "shadow" }),
    c("crab", "Tidecrab", "crab", "neutral", 90, 12, 3.5, 0.9, [0xd9653b, 0xffc19a, 0], 16, [["meat", 1], ["pearl", 0.15]], "Hard shell, soft temper.", { weak: "lightning", resist: "ice" }),
    c("raider", "Coast Raider", "humanoid", "hostile", 140, 15, 6.5, 1, [0x8a2f2f, 0x2c3448, 0], 30, [["ore", 0.7], ["hp_potion", 0.2]], "Pirates preying on fishing villages.", { pack: true }),
    c("serpent", "Sea Serpent", "serpent", "hostile", 220, 20, 6, 1.3, [0x1f8a8a, 0xb6f0d8, 0], 55, [["pearl", 0.7], ["fang", 0.7]], "Coils in the shallows.", { predator: true, weak: "lightning", resist: "ice" }),
    c("coralbeast", "Coral Beast", "golem", "elite", 380, 22, 3.5, 1.35, [0xff7a8a, 0x2fb5a8, 0x88ffee], 90, [["pearl", 1], ["crystal", 0.4]], "A living reef.", { weak: "lightning", resist: "fire" }),
    c("firewolf", "Cinder Wolf", "quadruped", "hostile", 170, 22, 9, 1.05, [0x3b1d18, 0xff6a2a, 0xff5500], 42, [["ember", 0.6], ["fang", 0.5]], "Packs that run through lava.", { predator: true, pack: true, weak: "ice", resist: "fire", features: ["mane", "tail", "glow"] }),
    c("golem", "Magma Golem", "golem", "hostile", 420, 30, 3, 1.5, [0x35282a, 0xff5a1a, 0xff6600], 85, [["ember", 1], ["ore", 1]], "Cooled rock around a molten heart.", { weak: "ice", resist: "fire" }),
    c("wyvern", "Flame Wyvern", "drake", "elite", 340, 28, 7.5, 1.3, [0xa8341f, 0xffb050, 0xff8800], 110, [["ember", 1], ["hide", 1]], "Swoops from the ash clouds.", { predator: true, weak: "ice", resist: "fire", ranged: true }),
    c("giant", "Volcanic Giant", "humanoid", "elite", 700, 36, 3.6, 2.3, [0x4a3330, 0xff7a2a, 0xff5500], 170, [["ember", 1], ["crystal", 0.7]], "Territorial and slow to anger.", { weak: "wind", resist: "fire" }),
    c("assassin", "Shadow Assassin", "humanoid", "hostile", 190, 28, 9.5, 1, [0x221a33, 0x7a3cff, 0x9955ff], 60, [["void_essence", 0.6]], "Strikes from the fog.", { weak: "light", resist: "shadow", nocturnal: true }),
    c("cursed", "Cursed Knight", "humanoid", "hostile", 340, 30, 4.5, 1.2, [0x3a3f52, 0x55e0c0, 0x33ffcc], 75, [["ore", 1], ["void_essence", 0.4]], "Oaths that outlived their swearers.", { weak: "light", resist: "ice" }),
    c("voidling", "Voidling", "spirit", "hostile", 130, 22, 6, 0.8, [0x1a0f30, 0xb45cff, 0xaa44ff], 40, [["void_essence", 0.7]], "A splinter of the Devourer's hunger.", { weak: "light", resist: "shadow", ranged: true, pack: true }),
    c("phantom", "Phantom Beast", "quadruped", "elite", 380, 34, 9, 1.4, [0x3d3a66, 0xbfb6ff, 0x8877ff], 120, [["void_essence", 1], ["crystal", 0.5]], "Half here, half elsewhere.", { predator: true, weak: "light", features: ["glow", "mane", "tail"] }),
    c("skyguard", "Sky Guardian", "drake", "hostile", 290, 30, 8, 1.1, [0xf4f0e0, 0xe8c25a, 0xffdd88], 80, [["celestite", 0.7]], "Sworn protector of the isles.", { weak: "shadow", resist: "light", ranged: true }),
    c("celknight", "Celestial Knight", "humanoid", "hostile", 440, 36, 5.5, 1.25, [0xe8e4d8, 0xd8a83a, 0xffe9a0], 100, [["celestite", 0.9]], "Judges intruders without a word.", { weak: "shadow", resist: "light" }),
    c("windspirit", "Wind Spirit", "spirit", "neutral", 200, 26, 7, 1, [0xb8ffe0, 0xffffff, 0x88ffcc], 60, [["crystal", 0.8]], "Playful until threatened.", { weak: "ice", resist: "wind", ranged: true }),
    c("sentinel", "Ancient Sentinel", "golem", "elite", 800, 42, 3.4, 1.75, [0xd9d2c0, 0xc99b3a, 0xffdd66], 190, [["celestite", 1], ["crystal", 1]], "Built to outlast civilizations.", { weak: "lightning", resist: "light" }),
    c("frostwolf", "Frost Wolf", "quadruped", "hostile", 320, 34, 9, 1.1, [0xcfe4f5, 0x6fa8dc, 0x88ddff], 75, [["frost_shard", 0.5], ["hide", 0.7]], "White hunters of the drifts.", { predator: true, pack: true, weak: "fire", resist: "ice", features: ["mane", "tail"] }),
    c("troll", "Ice Troll", "humanoid", "elite", 900, 46, 4.2, 2, [0x8fb6c9, 0x47657a, 0], 210, [["frost_shard", 1], ["hide", 1]], "Regenerates unless burned.", { weak: "fire", resist: "ice" }),
    c("wraith", "Frozen Spirit", "spirit", "hostile", 260, 34, 5, 1, [0xbfe8ff, 0x5a9ad0, 0x99ddff], 70, [["frost_shard", 0.8]], "Echoes of the frozen civilization.", { weak: "fire", resist: "ice", ranged: true, nocturnal: true }),
    c("frostdrake", "Frost Dragon", "drake", "elite", 850, 46, 8, 1.8, [0x9ac8e8, 0xffffff, 0x88ccff], 240, [["frost_shard", 1], ["crystal", 1]], "Rules the high passes.", { predator: true, weak: "fire", resist: "ice", ranged: true }),
    c("abyssal", "Abyssal Stalker", "spider", "hostile", 480, 46, 7, 1.4, [0x120a20, 0xff3c8c, 0xff2288], 110, [["void_essence", 0.8], ["silk", 0.5]], "Born where no light reaches.", { weak: "light", resist: "shadow", predator: true }),
    c("corrupted", "Corrupted Guardian", "golem", "elite", 1100, 52, 3.8, 1.8, [0x2a2038, 0xb040ff, 0xcc44ff], 260, [["void_essence", 1], ["crystal", 1]], "A protector turned by the Eclipse.", { weak: "light", resist: "shadow" }),
    c("horror", "Ancient Horror", "serpent", "elite", 900, 50, 6.5, 1.7, [0x30103a, 0xff5070, 0xff3355], 230, [["void_essence", 1], ["fang", 1]], "Older than the seals.", { weak: "light", resist: "shadow", predator: true }),
    c("moonstag", "Moonlit Stag", "quadruped", "legendary", 600, 20, 11, 1.6, [0xe8ecff, 0x8fa8ff, 0x99bbff], 300, [["crystal", 1], ["core_hunt", 1]], "Appears only at night under clear skies.", { features: ["antlers", "glow"] }),
    c("dreadmaw", "Dreadmaw, the Old Hunger", "quadruped", "legendary", 1500, 40, 8, 2.4, [0x401818, 0xffcc33, 0xff8800], 500, [["core_hunt", 1], ["fang", 1], ["crystal", 1]], "A roaming terror that hunts across the Reach at dusk.", { features: ["horns", "spikes", "mane", "tail"], predator: true, weak: "ice" }),
  ].map((d) => [d.id, d]),
);
