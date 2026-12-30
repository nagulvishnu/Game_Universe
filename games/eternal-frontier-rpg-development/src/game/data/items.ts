export type WeaponType = "sword" | "greatsword" | "dagger" | "spear" | "bow" | "staff" | "katana" | "hammer" | "pistol" | "rifle" | "sniper";
export type Slot = "weapon" | "helmet" | "armor" | "gloves" | "boots" | "accessory";
export type Rarity = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type ItemKind = "weapon" | "armor" | "consumable" | "material" | "quest";

export interface Stats { attack?: number; defense?: number; health?: number; mana?: number; stamina?: number; luck?: number; crit?: number; critDamage?: number; speed?: number }

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  value: number;
  description: string;
  slot?: Slot;
  weapon?: WeaponType;
  /** Advanced tech: an energy blade or charged weapon that glows. */
  energy?: boolean;
  stats?: Stats;
  color?: number;
  level?: number;
  durability?: number;
  effect?: { heal?: number; mana?: number; stamina?: number; buff?: "attack" | "defense" | "speed"; seconds?: number; blast?: { damage: number; radius: number } };
}

export const RARITY_COLOR: Record<Rarity, string> = { common: "#d6d3c4", uncommon: "#7ee08a", rare: "#69b7ff", epic: "#c48bff", legendary: "#ffb84d" };

const defs: ItemDef[] = [];
const weapon = (id: string, name: string, type: WeaponType, rarity: Rarity, attack: number, level: number, value: number, color: number, description: string, stats: Stats = {}) =>
  defs.push({ id, name, kind: "weapon", slot: "weapon", weapon: type, rarity, value, level, color, description, stats: { attack, ...stats }, durability: 100 });
const tech = (...args: Parameters<typeof weapon>) => { weapon(...args); defs[defs.length - 1].energy = true; };
const armor = (id: string, name: string, slot: Slot, rarity: Rarity, level: number, value: number, stats: Stats, description: string, color = 0x9aa7b8) =>
  defs.push({ id, name, kind: "armor", slot, rarity, level, value, stats, description, color, durability: slot === "accessory" ? undefined : 100 });
const material = (id: string, name: string, rarity: Rarity, value: number, description: string) => defs.push({ id, name, kind: "material", rarity, value, description });
const consumable = (id: string, name: string, rarity: Rarity, value: number, effect: ItemDef["effect"], description: string) =>
  defs.push({ id, name, kind: "consumable", rarity, value, effect, description });

weapon("traveler_sword", "Traveler's Sword", "sword", "common", 8, 1, 30, 0xd5dde8, "Balanced and honest steel.");
weapon("iron_greatsword", "Iron Greatsword", "greatsword", "common", 15, 2, 90, 0xaeb8c6, "Slow, heavy, and very persuasive.");
weapon("twin_fang", "Fang Dagger", "dagger", "uncommon", 7, 3, 110, 0xf1ead6, "Quick strikes with a keen critical edge.", { crit: 8, speed: 3 });
weapon("ash_spear", "Ashwood Spear", "spear", "common", 11, 2, 80, 0xd8dee6, "Keeps trouble at arm's length.");
weapon("hunter_bow", "Hunter's Bow", "bow", "common", 9, 1, 60, 0xb98a52, "Loose arrows from safety.");
weapon("apprentice_staff", "Apprentice Staff", "staff", "common", 10, 1, 60, 0x6fd8ff, "Channels mana into bolts of light.", { mana: 20 });
weapon("silver_sword", "Moonsilver Blade", "sword", "rare", 26, 12, 620, 0xcfe4ff, "Forged from highland silver.", { crit: 4 });
weapon("frost_greatsword", "Glacier Cleaver", "greatsword", "rare", 44, 16, 950, 0x9fe0ff, "Cold to the touch even in summer.", { health: 30 });
weapon("wyvern_spear", "Wyvern Lance", "spear", "rare", 38, 18, 880, 0x8fb0d8, "Tipped with a wyvern's scale.", { defense: 6 });
weapon("ember_daggers", "Cinder Kris", "dagger", "epic", 34, 24, 1500, 0xff8a4a, "Still warm from the forge of the world.", { crit: 14, critDamage: 20 });
weapon("silk_bow", "Silkstring Longbow", "bow", "epic", 33, 14, 1100, 0xf2c8ff, "Strung with the Silkmother's own thread.", { crit: 10 });
weapon("crystal_staff", "Prismatic Staff", "staff", "epic", 48, 26, 1900, 0xc59bff, "Every colour, all at once.", { mana: 70 });
weapon("star_sword", "Starfall Edge", "sword", "epic", 58, 32, 2600, 0xfff0a8, "Starsilver that hums at night.", { crit: 8, luck: 6 });
weapon("sovereign_blade", "Sovereign's Regret", "greatsword", "legendary", 70, 18, 4000, 0xb08aff, "The Night Sovereign's own blade.", { critDamage: 35, health: 60 });
// near-future weapons: steel and energy versions of the classic arms
weapon("katana_steel", "Katana", "katana", "common", 12, 1, 70, 0xd9dfe8, "A curved blade, folded by hand. Fast and precise.", { crit: 6, speed: 2 });
tech("laser_katana", "Laser Katana", "katana", "rare", 30, 12, 900, 0x7ff2ff, "A blade of stabilised light that cuts through armour plating.", { crit: 10, critDamage: 15 });
tech("laser_sword", "Laser Sword", "sword", "rare", 28, 10, 800, 0x6affd0, "Hums with a cold green light.", { crit: 5 });
weapon("forge_hammer", "Forge Hammer", "hammer", "common", 16, 2, 85, 0x9aa3ad, "A heavy head on a short handle. Slow to swing, hard to stop.");
tech("energy_hammer", "Energy Hammer", "hammer", "epic", 46, 20, 2000, 0xff9a3c, "Charges on each swing and detonates on impact.", { critDamage: 25 });
weapon("combat_spear", "Combat Spear", "spear", "common", 12, 2, 75, 0xc7ced8, "Reinforced alloy shaft with a diamond tip.");
tech("plasma_spear", "Plasma Spear", "spear", "rare", 36, 14, 1000, 0xff7ad9, "A plasma tip that burns through shields.", { crit: 6 });
weapon("pulse_pistol", "Compact Pistol", "pistol", "common", 9, 1, 60, 0xb8c2cf, "A compact sidearm with a fast, accurate pulse.", { crit: 3 });
weapon("pulse_rifle", "Pulse Carbine", "rifle", "uncommon", 18, 6, 320, 0x9fb3c8, "Accurate at range and reliable in the dust.");
tech("arc_rifle", "Arc Rifle", "rifle", "epic", 40, 22, 2400, 0x7fd0ff, "Fires a chain of electric arcs.", { crit: 8 });
weapon("sniper_rifle", "Sniper Rifle", "sniper", "rare", 30, 12, 3200, 0x3a4a5a, "Long-range rifle with a 6x scope. Press Z to aim.", { crit: 12 });
weapon("recoil_pistol", "Recoil Pistol", "pistol", "uncommon", 13, 8, 180, 0xc9a06a, "Hard kick, heavy hit, worth the bruise.", { crit: 5 });
tech("ion_revolver", "Ion Revolver", "pistol", "rare", 24, 16, 1100, 0x6ad8ff, "Six ion rounds that short out armour.", { crit: 7 });
tech("null_caster", "Null Caster", "pistol", "epic", 38, 30, 2600, 0xb07bff, "Fires a field that cancels shields on contact.", { crit: 9 });
tech("plasma_blade", "Plasma Blade", "sword", "rare", 26, 16, 950, 0xff8a5c, "A plasma edge that burns through plating.", { crit: 6 });
tech("shock_cleaver", "Shock Cleaver", "greatsword", "epic", 44, 20, 2200, 0x9fe8ff, "A wide blade that discharges on every hit.", { critDamage: 20 });
tech("void_edge", "Void Edge", "sword", "legendary", 60, 36, 6000, 0x3a1f5c, "A blade of folded dark. Little light escapes it.", { crit: 12, critDamage: 25 });
tech("plasma_lance", "Plasma Lance", "rifle", "epic", 42, 30, 2700, 0xff6ad8, "A focused beam that pierces several targets.", { crit: 8 });
tech("singularity_rail", "Singularity Rail", "rifle", "legendary", 66, 40, 7000, 0x2b2f6e, "A gravity rail that bends its shot toward the target.", { crit: 14, critDamage: 30 });
tech("plasma_greatblade", "Plasma Greatblade", "greatsword", "epic", 56, 24, 2800, 0xff6a3c, "Two metres of superheated edge.");
tech("shock_knife", "Monofilament Knife", "dagger", "uncommon", 12, 5, 220, 0x7fe0ff, "Hums and numbs whatever it touches.");
weapon("dawn_spear", "Plume of First Light", "spear", "legendary", 92, 38, 7000, 0xffd97a, "A spear that remembers sunrise.", { speed: 6, luck: 10 });

armor("leather_cap", "Leather Cap", "helmet", "common", 1, 25, { defense: 2 }, "Better than hair.", 0x8a5c38);
armor("leather_vest", "Leather Vest", "armor", "common", 1, 60, { defense: 5, health: 10 }, "Stitched by village hands.", 0x8a5c38);
armor("leather_gloves", "Leather Gloves", "gloves", "common", 1, 25, { defense: 2, attack: 1 }, "A firmer grip.", 0x8a5c38);
armor("leather_boots", "Trail Boots", "boots", "common", 1, 30, { defense: 2, speed: 4 }, "Broken in and ready.", 0x6b432c);
armor("iron_helm", "Iron Helm", "helmet", "uncommon", 7, 180, { defense: 7, health: 20 }, "A solid city-forged helm.");
armor("iron_mail", "Iron Mail", "armor", "uncommon", 7, 340, { defense: 14, health: 45 }, "Heavy links, light worries.");
armor("field_vest", "Field Vest", "armor", "uncommon", 3, 180, { defense: 8, health: 25 }, "Lightweight exo-weave with a hardened core.", 0x5b7f9a);
armor("reactive_plate", "Reactive Plate", "armor", "rare", 10, 620, { defense: 20, health: 70 }, "Plates that stiffen on impact.", 0x6d7f94);
armor("exo_frame", "Exo-frame", "armor", "epic", 18, 1500, { defense: 30, health: 110, speed: 4 }, "A powered frame that carries the load for you.", 0x7aa8c8);
armor("aegis_suit", "Aegis Suit", "armor", "legendary", 26, 4200, { defense: 46, health: 170, crit: 3 }, "Full-body armour with a recharging shield layer.", 0xe0c25a);
armor("iron_gauntlets", "Iron Gauntlets", "gloves", "uncommon", 7, 160, { defense: 6, attack: 3 }, "For punching problems.");
armor("iron_greaves", "Iron Greaves", "boots", "uncommon", 7, 170, { defense: 6, stamina: 15 }, "Steady footing.");
armor("chitin_plate", "Chitin Plate", "armor", "rare", 14, 800, { defense: 26, health: 70, stamina: 20 }, "Light desert armour.", 0xc88a48);
armor("wyvern_mail", "Wyvern Mail", "armor", "epic", 24, 2200, { defense: 48, health: 160 }, "Scales that turn blade and flame.", 0x5b7fb8);
armor("star_helm", "Starsilver Circlet", "helmet", "epic", 28, 1500, { defense: 20, mana: 60, luck: 5 }, "Cool and weightless.", 0xcfe0ff);
armor("sky_boots", "Cloudstep Boots", "boots", "epic", 28, 1600, { defense: 18, speed: 15, stamina: 30 }, "Lined with nimbus fleece.", 0xbfd8ff);
armor("lucky_charm", "Clover Charm", "accessory", "uncommon", 1, 150, { luck: 6, crit: 3 }, "Grandmother swears by it.");
armor("fang_necklace", "Fang Necklace", "accessory", "uncommon", 4, 220, { attack: 5, critDamage: 12 }, "Proof of a good hunt.");
armor("elderhorn_crest", "Crest of the Elderhorn", "accessory", "legendary", 6, 1500, { health: 80, stamina: 30, defense: 8 }, "The forest's blessing.");
armor("rimefang_heart", "Rimefang Heart", "accessory", "legendary", 22, 3500, { attack: 22, defense: 18, health: 100 }, "Beats once a minute.");
armor("warden_heart", "Heart of the Warden", "accessory", "legendary", 40, 12000, { attack: 40, defense: 40, health: 300, mana: 100, luck: 15 }, "The frontier answers to you now.");

consumable("minor_potion", "Minor Health Potion", "common", 25, { heal: 60 }, "Restores 60 health.");
consumable("potion", "Health Potion", "uncommon", 80, { heal: 220 }, "Restores 220 health.");
consumable("ether", "Mana Draught", "common", 40, { mana: 80 }, "Restores 80 mana.");
consumable("stamina_tonic", "Stamina Tonic", "common", 30, { stamina: 100 }, "Restores all the bounce to your step.");
consumable("cooked_meat", "Hunter's Skewer", "common", 20, { heal: 45, buff: "attack", seconds: 90 }, "Heals and sharpens attack for 90s.");
consumable("warding_brew", "Ironbark Brew", "uncommon", 70, { buff: "defense", seconds: 120 }, "Raises defense for 120s.");
consumable("swift_salad", "Skypetal Salad", "uncommon", 90, { heal: 80, buff: "speed", seconds: 120 }, "Heals and quickens your stride.");
consumable("med_injector", "Med-injector", "uncommon", 90, { heal: 90 }, "Restores 90 health in one shot.");
consumable("shock_grenade", "Shock Grenade", "uncommon", 120, { blast: { damage: 40, radius: 6 } }, "Detonates on use, hurting every beast nearby.");
consumable("emp_charge", "EMP Charge", "rare", 260, { blast: { damage: 60, radius: 9 } }, "A wide pulse that scrambles machines and burns nearby beasts.");
consumable("stim", "Stim", "common", 50, { buff: "attack", seconds: 60 }, "A combat stimulant. Attack up for 60s.");
consumable("adrenal_serum", "Adrenal Serum", "uncommon", 110, { stamina: 60, buff: "speed", seconds: 90 }, "Restores stamina and quickens you for 90s.");
consumable("neural_booster", "Neural Booster", "rare", 200, { mana: 150 }, "Sharpens focus and restores 150 mana.");
consumable("nanite_core", "Nanite Core", "epic", 420, { heal: 400, buff: "defense", seconds: 120 }, "Nanites rebuild tissue and harden the skin for 120s.");

material("soft_pelt", "Soft Pelt", "common", 6, "Supple and warm.");
material("thick_hide", "Thick Hide", "uncommon", 16, "Tough leather stock.");
material("raw_meat", "Raw Meat", "common", 5, "Better cooked.");
material("horn", "Horn", "common", 10, "Carvable horn.");
material("wolf_fang", "Wolf Fang", "common", 8, "Sharp trophy.");
material("frost_fang", "Frost Fang", "uncommon", 22, "Never melts.");
material("spider_silk", "Spider Silk", "common", 9, "Stronger than it looks.");
material("venom_sac", "Venom Sac", "uncommon", 14, "Handle with care.");
material("chitin", "Chitin Plate Shard", "common", 11, "Glossy armour segment.");
material("great_feather", "Great Feather", "uncommon", 18, "Longer than your arm.");
material("wyvern_scale", "Wyvern Scale", "rare", 70, "Iridescent and hard.");
material("wyrm_scale", "Wyrm Scale", "rare", 60, "Sand-polished scale.");
material("sky_fleece", "Sky Fleece", "rare", 55, "Weighs nothing.");
material("ancient_coin", "Ancient Coin", "uncommon", 35, "Currency of a lost realm.");
material("living_seed", "Living Seed", "uncommon", 24, "It twitches.");
material("hardwood", "Hardwood", "common", 7, "Dense timber.");
material("ancient_bark", "Ancient Bark", "rare", 48, "From the eldest trees.");
material("sunleaf", "Sunleaf", "common", 5, "A healing herb of the lowlands.");
material("frostbloom", "Frostbloom", "uncommon", 15, "Blooms through snow.");
material("sandroot", "Sandroot", "common", 9, "Stores water and vigour.");
material("tidepearl", "Tide Pearl", "rare", 50, "Gleams like the sea.");
material("emberbloom", "Emberbloom", "uncommon", 22, "Warm petals.");
material("glowcap", "Glowcap", "uncommon", 18, "A luminous mushroom.");
material("skypetal", "Skypetal", "rare", 36, "Grows only on high ground.");
material("iron_ore", "Iron Ore", "common", 8, "The smith's bread and butter.");
material("silver_ore", "Silver Ore", "uncommon", 24, "Bright veins of silver.");
material("sunstone", "Sunstone", "rare", 45, "Holds the day's heat.");
material("emberite", "Emberite", "rare", 58, "Volcanic metal.");
material("mana_crystal", "Mana Crystal", "uncommon", 30, "Solidified magic.");
material("starsilver", "Starsilver", "epic", 120, "Metal that fell from the sky.");
material("frost_core", "Frost Core", "rare", 52, "The heart of living ice.");
material("ember_core", "Ember Core", "rare", 62, "The heart of living flame.");
material("queen_silk", "Silkmother's Thread", "legendary", 600, "Unbreakable.");
material("dunemaw_tooth", "Dunemaw Tooth", "legendary", 900, "As long as a sword.");
material("leviathan_scale", "Leviathan Scale", "legendary", 900, "A shield's worth of armour in one scale.");
material("prism_core", "Prism Core", "legendary", 1400, "It is still singing.");
material("pyraxis_fang", "Pyraxis Fang", "legendary", 2000, "Never cools.");
material("dawn_plume", "Dawn Plume", "legendary", 2400, "Morning, held in your hand.");
material("scrap_plate", "Scrap Plate", "common", 12, "Salvaged hull plating from the old cities.");
material("power_cell", "Power Cell", "uncommon", 40, "A charged cell that still holds a little light.");
material("circuit_board", "Circuit Board", "common", 18, "Etched boards from a dead patrol unit.");
material("nano_fluid", "Nano Fluid", "uncommon", 36, "Grey liquid full of working machines too small to see.");
material("servo_core", "Servo Core", "uncommon", 55, "The joint motor of a heavy walker.");
material("hunter_hide", "Hunter Hide", "uncommon", 48, "Synthetic hide, stitched from wolf frames.");
material("shield_emitter", "Shield Emitter", "rare", 150, "Projects the field that guards a shield bearer.");
material("ion_core", "Ion Core", "rare", 180, "A small battery that holds a full charge for years.");
material("engine_crest", "Engine Crest", "epic", 800, "The relay badge of Stagbreaker's engine.");
material("weave_core", "Weave Core", "epic", 800, "The spinning core that wires every snare.");
material("protocol_chip", "Protocol Chip", "epic", 900, "A guard chip that runs only after dark.");
material("cryo_core", "Cryo Core", "epic", 900, "Cold-cycle heart of the Cryo Wyrm.");
material("harvester_blade", "Harvester Blade", "epic", 1000, "A cutter from the Devouring Harvester.");
material("tide_plate", "Tide Plate", "epic", 1000, "Armour plate from the Tide Engine.");
material("prism_lens", "Prism Lens", "legendary", 1500, "The lens that split light for the Prism Sentinel.");
material("reactor_shard", "Reactor Shard", "legendary", 1700, "A shard of the Reactor Tyrant's core.");
material("dawn_emitter", "Dawn Emitter", "legendary", 1800, "Emitter from the Dawn Interceptor.");
material("gate_key", "Gate Key", "legendary", 2500, "The key that opens the road to the Beastking.");

weapon("thornmaw_maul", "Thornmaw Maul", "greatsword", "epic", 52, 10, 2400, 0x6fae4a, "Carved from the Bramble King's own crown.", { health: 40 });
weapon("whiteout_lance", "Whiteout Lance", "spear", "legendary", 84, 20, 9000, 0xeaf6ff, "Pierces the storm itself.", { speed: 5, crit: 6 });
weapon("sandreaver_kris", "Sandreaver Kris", "dagger", "epic", 46, 18, 3000, 0xe0b070, "Took the Glass Scorpion's barb.", { crit: 16, critDamage: 25 });
weapon("stormcall_trident", "Stormcall Trident", "spear", "legendary", 80, 22, 9500, 0x9fd8ff, "Thunder rolls down its shaft.", { speed: 4, luck: 6 });
weapon("slagheart_cleaver", "Slagheart Cleaver", "greatsword", "legendary", 88, 26, 11000, 0xff7a2a, "Still hot from the core.", { critDamage: 25 });
weapon("starbow_lumina", "Lumina's Starbow", "bow", "legendary", 78, 22, 9000, 0xffe9a8, "Arrows of crystal light.", { crit: 12 });
weapon("skyrender_blade", "Skyrender", "sword", "legendary", 90, 30, 12000, 0xfff0c0, "Cuts the wind before you move.", { speed: 8, crit: 8 });
weapon("rootbound_staff", "Rootbound Staff", "staff", "legendary", 74, 34, 9800, 0x8fbf6a, "Its roots still reach for the earth.", { mana: 120 });
armor("thornheart_pendant", "Thornheart Pendant", "accessory", "epic", 10, 1800, { health: 90, defense: 12 }, "Still growing a little.", 0x7fd45a);
armor("icewoven_torc", "Icewoven Torc", "accessory", "legendary", 20, 7000, { defense: 20, health: 120, crit: 5 }, "Frost never settles on it.", 0xbfe8ff);
armor("glasstail_brooch", "Glasstail Brooch", "accessory", "epic", 18, 2800, { attack: 10, luck: 8 }, "Glints like sun on dunes.", 0xf0c878);
armor("stormeye_pearl", "Stormeye Pearl", "accessory", "epic", 22, 3200, { mana: 80, luck: 8 }, "A pearl that hums before a storm.", 0xc8f0ff);
armor("slag_core_pendant", "Slag Core Pendant", "accessory", "legendary", 26, 9000, { attack: 14, health: 90, defense: 10 }, "Warm to the touch forever.", 0xff7a2a);
armor("prism_antler_crown", "Prism Antler Crown", "accessory", "epic", 20, 3000, { mana: 90, luck: 7 }, "Each tine splits the light.", 0xc59bff);
armor("dawn_feather_cloak", "Dawn Feather Cloak", "accessory", "legendary", 30, 11000, { speed: 10, health: 110, stamina: 40 }, "Warm as a morning sun.", 0xffd97a);
armor("rootbound_seed", "Rootbound Seed", "accessory", "epic", 34, 4000, { health: 150, defense: 25 }, "It remembers the forest it came from.", 0x6fa85a);

defs.push({ id: "parcel", name: "Sealed Letter", kind: "quest", rarity: "common", value: 0, description: "For the guild in Elderreach." });

export const ITEMS = new Map(defs.map((d) => [d.id, d]));
export const item = (id: string): ItemDef => {
  const d = ITEMS.get(id);
  if (!d) throw new Error(`Unknown item ${id}`);
  return d;
};

export interface Recipe { id: string; out: string; qty: number; needs: [string, number][]; station: "forge" | "kit" ; gold?: number }
const r = (out: string, needs: [string, number][], station: Recipe["station"] = "forge", qty = 1, gold = 0): Recipe => ({ id: `r_${out}`, out, qty, needs, station, gold });

export const RECIPES: Recipe[] = [
  r("minor_potion", [["sunleaf", 2]], "kit", 2),
  r("cooked_meat", [["raw_meat", 1]], "kit"),
  r("potion", [["sunleaf", 3], ["nano_fluid", 1]], "kit"),
  r("ether", [["mana_crystal", 1], ["sunleaf", 1]], "kit", 2),
  r("stamina_tonic", [["sandroot", 2]], "kit", 2),
  r("warding_brew", [["hardwood", 2], ["nano_fluid", 1]], "kit"),
  r("swift_salad", [["skypetal", 2], ["sunleaf", 2]], "kit"),
  r("twin_fang", [["circuit_board", 4], ["iron_ore", 2]]),
  r("iron_greatsword", [["iron_ore", 8], ["hardwood", 2]]),
  r("silver_sword", [["silver_ore", 6], ["iron_ore", 4], ["circuit_board", 2]], "forge", 1, 150),
  r("frost_greatsword", [["cryo_core", 4], ["silver_ore", 6]], "forge", 1, 250),
  r("wyvern_spear", [["tide_plate", 4], ["hardwood", 4], ["silver_ore", 3]], "forge", 1, 250),
  r("silk_bow", [["weave_core", 1], ["hardwood", 6], ["hunter_hide", 8]], "forge", 1, 300),
  r("ember_daggers", [["power_cell", 5], ["emberite", 4]], "forge", 1, 500),
  r("crystal_staff", [["prism_lens", 1], ["mana_crystal", 8]], "forge", 1, 600),
  r("star_sword", [["starsilver", 6], ["harvester_blade", 1]], "forge", 1, 900),
  r("dawn_spear", [["dawn_emitter", 1], ["starsilver", 10], ["reactor_shard", 1]], "forge", 1, 2000),
  r("iron_helm", [["iron_ore", 5], ["hunter_hide", 2]]),
  r("iron_mail", [["iron_ore", 10], ["hunter_hide", 3]]),
  r("iron_gauntlets", [["iron_ore", 4], ["hunter_hide", 2]]),
  r("iron_greaves", [["iron_ore", 4], ["hunter_hide", 1]]),
  r("chitin_plate", [["scrap_plate", 10], ["hunter_hide", 4]], "forge", 1, 200),
  r("wyvern_mail", [["tide_plate", 8], ["tide_plate", 1]], "forge", 1, 800),
  r("star_helm", [["starsilver", 4], ["mana_crystal", 4]], "forge", 1, 400),
  r("sky_boots", [["hunter_hide", 4], ["scrap_plate", 6]], "forge", 1, 400),
  r("fang_necklace", [["circuit_board", 6], ["hunter_hide", 2]]),
];
