# Eternal Frontier: New Story Design (draft for review)

Status: APPROVED DIRECTION (answers recorded in section 12). Phase A IN PROGRESS (section 14). Not committed.

## 1. Premise

Seven continents, separated by sea and ocean, have been overrun by **AI-beasts**: machines and creatures built from alien tissue and corrupted AI. They are commanded by the **AI-Beastking**, whose lair is the Beastking's lab on the seventh continent, Veyra (see section 5).

The Beastking was made by the hero's father, **Dr. Voss**, a leading AI scientist. A crashed alien craft landed in his lab garden. He experimented on the alien creature and on AI systems. The result escaped his control and became the Beastking.

The hero is Dr. Voss's child. The father hid him in the lab basement to protect him. The Beastking captured the father. The basement collapsed during the attack on the lab, causing a head injury that took the hero's memory.

The hero wakes in a ruined city, is attacked by AI-beasts, and is saved by **Zephyr**, a robot the father built to protect the hero. They become partners. The hero's goal: find the father and free the world.

**The twist (late game):** the father built the Beastking. The hero learns this only after freeing several continents. The father's own notes and recordings explain his reasons, and the Beastking's origin is his mistake. This changes the final choice.

## 2. Tone and setting

- Near-future Earth-like world. Developed cities, highways, ports, forests, farmland, industrial zones, and ruins.
- Grounded but sci-fi: AI, robotics, alien tech, bio-enhancement. No magic.
- Replaces the fantasy setting entirely. Old names (Hearthvale, Elderreach, etc.) are retired.

## 3. Replacing magic: bio-enhancement and tech

Magic is removed. The hero's powers come from three sources:

| Source | What it gives | Example |
|---|---|---|
| Bio-enhancements | Body and senses, earned from the scientists' serums and implants | Reflex booster, nano-clotting, thermal vision |
| Weapons and gear | Guns, blades, energy tools, armour, drones | Pulse rifle, plasma blade, exo-armour |
| Zephyr's systems | Companion abilities, upgraded by the father's research | Gale Dash becomes "Thruster Dash", Prism Veil becomes "Shield Matrix" |

Skills are replaced by **enhancement trees** (strength, reflexes, senses, shields, hacking). Each tree is unlocked by a rescued scientist.

Current specials are re-themed: Gale Dash → Thruster Dash, Skyfall Talon → Orbital Strike, Tailwind Gust → Pulse Shockwave, Prism Veil → Shield Matrix.

## 4. Characters

- **Hero:** default name **Raido**, editable by the player. Amnesiac, skilled at nothing at the start, learns through enhancements and combat.
- **Zephyr:** winged robot companion, the father's protector. Keeps its name. Level and specials as now, re-themed. Zephyr knows things the hero forgot and can recover memory fragments.
- **Dr. Voss:** the father. Age 45, black hair, lab coat, handsome, with a cold, evil look in his eyes. Hidden, then revealed as the creator of the Beastking.
- **The AI-Beastking:** the final enemy. Fought on the 7th continent's capital.
- **The 7 commanders:** scientists the Beastking captured and turned into beasts. Each rules one continent from its capital state. Each is unique: name, backstory as a scientist, look, and boss fight.
- **Captured scientists:** held in city prisons. Freeing one unlocks an enhancement tree or a gear line.

## 5. World structure

- **7 continents**, each a separate landmass, joined by sea and ocean. Travel by ship, hovercraft, or Zephyr flight.
- Each continent has **10 states**: 1 capital and 9 other states. Every state boss is unique (see section 12).
- Each continent has a commander who rules from the capital state.
- Each continent is a **mixed environment** (for example: a coast with a forest, a city district with an industrial zone, and a ruined highland).

### Hierarchy (per continent)

```
AI-Beastking (final)
 └─ Commander (scientist, rules the continent from the capital)
     └─ State boss (one per state, 9 + capital)
         └─ Area boss (several per state)
             └─ Low-level AI-beasts (patrols, cities, ruins)
```

Clearing order: area bosses → state boss → (capital: commander) → continent freed. All 7 continents freed → the Beastking can be found and fought.

## 6. Cities, prisons and liberation

- Each **city** is hand-designed with real street layouts, districts, and landmarks.
- Each city has a **prison** where the AI-beasts hold civilians and sometimes a captured scientist.
- **Clearing the city's state boss** frees the prisoners. The city returns to normal: shops reopen, NPCs return, guards remain as allies.
- Cities can be **occupied** (taken by beasts) or **free**. Occupied cities are empty of normal NPCs until freed.

## 7. Enemies

- **AI-beasts** are the enemy family. Built from machines, animals, and alien tissue.
- Low-level types: drones, scouts, crawlers, swarms.
- Mid-level: walkers, hunters, shielded beasts.
- Bosses: each commander and state boss has a unique design and a unique weapon drop.
- Existing species (117) are re-skinned into AI-beasts and retheme their drops (e.g. "Bramble Wolf" becomes "Thorn Wolf-Unit").

## 8. Progression

1. Wake in the ruin city. Tutorial fight with AI-beasts. Zephyr joins.
2. Continent 1: learn basics. First enhancement tree. Memory fragment 1.
3. Continents 2–6: each adds a new environment, a new scientist to rescue, and a new memory fragment.
4. Continent 7 and the Beastking: the father's notes, the twist, and the final choice.

**Memory fragments** are collectibles and story beats. Zephyr helps recover them.

## 9. Endings

- **Ending (approved):** the hero defeats the Beastking and saves the world, but cannot save Dr. Voss. The father is lost. The world is at peace; the hero is left with the consequences of what the father did.
- Post-game (optional): rebuild the cities.

## 10. What is reused and what changes

| Area | Keep | Replace |
|---|---|---|
| Engine, 3D rendering, controls | Yes | No |
| Zephyr companion system | Yes (re-themed) | Names, specials, look |
| Saves, menus, HUD | Yes | Fantasy labels |
| World generation | Terrain tools, streaming | Biomes, fantasy flora, fantasy landmarks |
| Cities | Layout code | All 12 cities, styles, names |
| Species | Rendering, AI logic | All 117 species, names, drops |
| Items and weapons | Item system | All weapons and armour, names |
| Magic and skills | Skill/level framework | All spells and abilities |
| Quests and dialogue | Quest system | All quests, NPCs, text |
| Dungeons | Dungeon system | Themes (ruins, labs, ships) |
| Sea | Sea and ocean terrain | Shape and islands |

## 11. Phases

- **Phase A (content and rules):** design doc sign-off, new item list, enhancement trees, AI-beast species list, Zephyr re-theme.
- **Phase B (world):** 7 continent layouts, sea routes, state boundaries. One continent first as a playable slice.
- **Phase C (cities):** hand-designed cities for continent 1, then the rest.
- **Phase D (story and bosses):** quests, commanders, captured scientists, memory fragments, final act.
- **Phase E (polish and balance):** audio, testing, balance, save compatibility notes.

Each phase ends with a playtest and a short review before the next.

## 12. Decisions (answers received)

1. **Father, Dr. Voss:** age 45, black hair, lab coat, good-looking with an evil eye.
2. **Hero:** default name Raido, editable by the player.
3. **Uniqueness:** all 7 commanders are unique, and all 70 state bosses are unique.
4. **Continents:** mixed environments.
5. **Saves:** new save format for the new game.
6. **Ending:** the hero saves the world but cannot save Dr. Voss.

## 13. Open items

- **Content cost:** 70 unique state bosses plus 7 unique commanders is about 77 boss designs. This is the largest content task in the plan. Phase B and C need a boss production schedule, and each boss needs a unique look, move set, and drop. We should agree on how many are finished before the first playtest.
- **Alternate endings:** the approved ending has only one outcome. Confirm there is no second ending.

## 14. Phase A: progress

Done in code (not committed):
- **Zephyr re-theme:** specials renamed, IDs unchanged: Gale Dash to Thruster Dash, Skyfall Talon to Orbital Strike, Tailwind Gust to Pulse Shockwave, Prism Veil to Shield Matrix. Logic and tests are unchanged.
- **Enhancement trees:** `src/game/data/enhancements.ts`. Five trees (Muscle Synthesis, Neural Reflex, Sensor Overlay, Nano Shield, Neural Link), four tiers each.
- **AI-beast roster and continents:** `src/game/data/aiBeasts.ts`. Seven beast families (threat 1 to 4), seven continents with mixed environments, ten states each (70 total), and one commander per continent. Continent and commander names are DRAFT.
- **Tests:** `tests/phaseA.test.ts` (8 tests).

- **Sniper rifle:** `sniper_rifle` (rare, level 12, sold at the smith from level 12). Scoped with Z: the camera zooms to 24 degrees, movement slows to a crawl, sprinting is off, and each shot does 1.5x damage. A scope overlay shows on screen.
- **Bio-enhancements in stats:** `src/game/systems/enhance.ts`. Each level-up gives 1 enhancement point. Installing tier N costs N points. Trees unlock through a quest `enhancement` reward. The scientist rescues are Phase D. Installed tiers add to attack (strength), speed (reflexes), crit (senses), defense (shields), and luck (hacking). Installed through the character panel.

Still to do in Phase A:
- **Tech item list** (section 15) to be approved before it is coded.
- **Scientist rescues** (Phase D, per section 11). Quests can already unlock a tree through the `enhancement` reward, and the rescue quests will use it.
- **Zephyr visuals** still reflect the old look, to be re-themed in a later phase.

## 15. Tech item list (draft for approval)

| Slot | Items (tier 1 to 4) |
|---|---|
| Pulse rifle | Pulse Carbine, Arc Rifle, Plasma Lance, Singularity Rail |
| Blade | Monofilament Knife, Plasma Blade, Shock Cleaver, Void Edge |
| Sidearm | Compact Pistol, Recoil Pistol, Ion Revolver, Null Caster |
| Exo-armour | Field Vest, Reactive Plate, Exo-frame, Aegis Suit |
| Gadgets | Med-injector, Shock Grenade, Drone Beacon, EMP Charge |
| Bio-serum | Stim, Adrenal Serum, Neural Booster, Nanite Core |

Tiers 1 to 4 map to the four enhancement tiers. Names approved.

## 16. Progress after approvals

- **Approvals:** all continent, commander, and scientist names approved. The draft tags are removed. The tech item list (section 15) is approved and coded.
- **Tech items coded:** tier 1 names are the existing items renamed (Pulse Carbine, Compact Pistol, Monofilament Knife). Added Recoil Pistol, Ion Revolver, Null Caster, Plasma Blade, Shock Cleaver, Void Edge, Plasma Lance, Singularity Rail, Field Vest, Reactive Plate, Exo-frame, Aegis Suit, Med-injector, Shock Grenade, EMP Charge, Stim, Adrenal Serum, Neural Booster, Nanite Core. Laser Sword and Laser Katana are kept under the names you asked for.
- **Area gadgets:** Shock Grenade and EMP Charge deal damage to every beast within their radius (new `blast` item effect).
- **Drone Beacon:** not coded yet. It needs an ally system, which is not built.
- **Phase B (geography):** `src/game/world/continents.ts` has seven continents (coastlines and centres), ten states each (Voronoi from state seats), and a sea-route chain ending at Veyra. Tested.
- **Phase B (playable slice, first pass):** `src/game/world/halvar.ts`. The existing landmass is Halvar (continent 1). Its ten states split the map by distance to seats, and the capital is at the start point. The HUD shows "Halvar · State N" with the sub-region. **Not yet done for the slice:** sci-fi species and AI-beasts on the map, the Halvar capital city, prisons, state bosses, and the sci-fi quests and dialogue. The start and locations are still fantasy.
- **Phase B (other continents):** not started. Continents 2 to 7 need a larger map or a sea-route layout. The current world is the fantasy map, with the start and locations laid out for it. Continent 1 as a playable slice needs the terrain and locations rebuilt around the new geography. That is the next big decision.
- **State names:** states are numbered only (State 1 is the capital). The 70 state boss names are not written yet.


## 17. Halvar: monster layer (first pass)

- **Species:** the 117 fantasy species are replaced by 11 AI-beast species in seven families (drone, scout, crawler, swarm, walker, hunter, shield bearer). They roam all eight biomes, which now carry Halvar environment names (ids unchanged).
- **State bosses:** the ten Halvar state bosses replace the old bosses, one per state, with their own names, titles, lore and attack phases. Boss sites on the map use the new ids and names.
- **Dungeons and quests:** dungeon monster lists, the starter spawns and the quest kill and boss targets use the new ids. Quest text for those objectives is updated.
- **Drops:** new materials for every new species and boss drop. Recipes that used fantasy ingredients were remapped to sci-fi equivalents, so no recipe was lost.
- **Tests:** `tests/roster.test.ts` checks that every biome has a species, every drop exists, every dungeon species exists, every boss site has a boss, and every quest target exists.

**Still fantasy (next passes):**
- The 8 area bosses in `wildBosses.ts` (Thornmaw, Whiteout and others) and their unique weapons and ornaments.
- NPC names and dialogue (Elder Maren, Pip, Bram and others), the Hearthvale start village, and the main quest story text.
- Fantasy weapon, armour and item names and descriptions. Their stats still work.
- The old boss accessories (Crest of the Elderhorn, Heart of the Warden and others) are kept but no longer dropped.
- The Halvar capital city, the prisons, and the scientist rescues.

## 18. Area bosses (first pass)

- The fantasy area bosses are renamed to AI-beast identities. Wire Warden, Gale Interceptor, Prism Stalker, Sky Interceptor, Overgrowth Giant and Storm Engine keep their sub-regions, levels and attack phases.
- Their drops are sci-fi items (Warden Maul, Gale Lance, Prism Bow and others). Sandreaver and Slagheart keep their names.
- Tests check that every area boss has real drops and a real sub-region.
- **Still fantasy:** NPC names and dialogue, the Hearthvale start village, the main quest story, and most fantasy weapon and armour names.

## 19. Story names (first pass)

- Start village: Hearthvale becomes **Halvar Station**.
- Elderreach becomes **Relay Haven**. Its id is now `city-relay-haven`.
- NPCs: Elder Maren becomes **Dispatcher Maren**, Pip the Herbalist becomes **Pip the Medic**, Bram the Smith becomes **Bram the Fabricator**, Old Teague becomes **Dockmaster Teague**.
- Landmark: Grandmother Elderwood becomes **The Old Relay Mast** (id unchanged).
- Quest text and item descriptions updated to match. Internal ids are unchanged except the city id above.

**Still fantasy:** other city names (Qasr Solene, Port Cerulea, Cinderhold, Prismfall, Aetherrest, Larkspire, Hrimgard, Vael Ostra, Mirage Gate), most flora and fantasy weapon and armour names, the main story text, the Halvar capital, and the prisons.

## 20. City names and story text (first pass)

- The 11 fantasy city names are replaced: Greenmoor Depot, Icerail Station, Northwatch Array, Solene Dome, Mirage Checkpoint, Port Helix, Tidewatch, Cinder Foundry, Prism Works, Skyrest Platform, Last Beacon. Their ids and NPC keys follow the names.
- Landmarks: Mossroot Bunker, Silverveil Dam, Dawn Monoliths.
- Dungeon labels (Maze Tunnels, Bunker, Hive, Shafts, Core Lab, Signal Vault, Flooded Vault) and village name parts are now sci-fi.
- All 20 quests use new names and text. Ids, targets and rewards are unchanged.
- The 12 named residents have new lines.
- **Still fantasy:** flora names (sunleaf, hardwood) and some item names.

## 21. Hoverboard mount and Zephyr companion

- **Hoverboard is the only mount.** It is available from the start, so no unlock is needed. The horse, griffin and boat are removed, together with their quest unlocks and stable and harbour purchases.
- Controls: V rides and steps off (land first if you are high). Space lifts off and hovers up to 7 metres. C descends and lands. Sprint boosts without using stamina. The hoverboard lifts off by itself over deep water.
- **Zephyr is the companion, not the mount.** It joins at the end of the opening story and stays with you. It follows on foot, through dungeons, over water and when you hover. Zephyr fights on its own: every 2.4 seconds it strikes the rider's target, or the nearest hostile foe within 9 metres. It never attacks passive creatures.
- The summon key (P) and the Zephyr mount key (V, which now rides the hoverboard) are removed. Zephyr is no longer summoned or dismissed.
- Flight specials (Skyfall Talon) need the hoverboard lifted off.
- Save format is unchanged. Old saves with a finished story get Zephyr back with the rider.
