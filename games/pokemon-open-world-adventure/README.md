# Pokémon World: The Living Realms

A connected 3D open-world Pokémon action-adventure built with React, Vite, TypeScript, Three.js, React Three Fiber, Drei and Zustand.
You play an independent Charmander (no trainer) who frees Torchic, Treecko and Froakie, builds a Sanctuary, and stops the Obsidian Order.

## Run
`npm install && npm run dev` (or `npm run build` → single-file `dist/index.html`).

## Where things are
- `src/game/data` – type chart, moves, species, items, quests, world layout (all data-driven)
- `src/game/world` – terrain/noise/height, biomes, collision, chunk content, static layout
- `src/game/scene` – chunk streaming (LOD terrain, instanced vegetation, structures), sky/day-night/weather/ocean
- `src/game/models` – rig builder, AnimationMixer clips, playable/wild/human model builders
- `src/game/systems` – player controller (ground/flight/swim/climb), combat, AI, bosses, story/siege, fx, audio
- `src/ui` – menus, HUD, panels (team/sanctuary, dex, map, journal, inventory, shop, tutor), ending + Project X scene
- Save system: IndexedDB with LocalStorage mirror, versioned + checksummed (`src/game/persist.ts`)

## Documented limitations / design decisions
- **Models**: no external GLB assets are bundled (the build is a single self-contained HTML file). All Pokémon, humans and
  structures are procedurally constructed rigs (named joints) animated with generated `THREE.AnimationClip`s through
  `AnimationMixer`. The `instantiate()` pipeline is the single entry point, so GLB models can be swapped in per species later.
- **Physics**: Rapier is not used; a custom kinematic controller (terrain heightfield + circle/box colliders + platforms)
  keeps the bundle small and deterministic. Glass dome shells are intentionally walk-through.
- **Ecosystem**: wild Pokémon are spawned deterministically per streamed chunk with distance-based AI LOD
  (full / reduced / minimal simulation). Predator-prey, families, schools, migration, sleep cycles and weather shelter are simulated
  while chunks are loaded; distant chunks are not simulated.
- **Audio**: all sound is synthesized with WebAudio (no audio files).
- Graphics quality changes apply fully on the next load.

## Visual, exploration and device upgrade pass

### 1. Partners, evolutions and special forms
- Dedicated base-partner rigs are retained. Every partner evolution and Mega/Bond form now has animated eye anchors and family-appropriate gait tuning, with additional crest, foam, claw, leaf, jaw and flame accents.
- All six Gigantamax IDs now resolve to their species rigs with surge-cloud and species accents, instead of the grey fallback. Transformation gameplay still owns giant scale/HP; gallery scale is normalized. These are stylized interpretations, not exact official assets.
- Main menu → **Partner Gallery** now includes partner/evolution, Gigantamax and wild selectors; idle, walk, run, attack, cast, hurt, sleep, swim and fly previews; pause, orbit and view controls. It does not start a game or write a save.

### 2. Wild variety
- Dedicated biped Pikachu, fox-shaped Eevee tail, squat spotted Bulbasaur, six curved Vulpix tails, Ponyta mane flames, bear postures, fuller mammal limbs and paced predator/heavy/worm locomotion.
- Shared eye-builder improvements add blinking/sleeping eyes to rigs that use eyes. Existing bird, fish, worm, squid, crab, star, ray and serpent archetypes remain; this is **not** a bespoke replacement of every wild model.

### 3. Battle readability
- Separate physical arc/impact, rising ember, water ripple/splash and orbiting grass-particle cues. Existing hit flash, knockback and reactions are preserved.
- Uses bounded existing effect pools; no damage, cooldown, energy, status chance or hit timing changes.

### 4. Atmosphere
- Regional haze tint, forest pollen/night fireflies, smoother shore/forest terrain palette transitions, town doorsteps/shutters/chimneys/planters, deterministic cave formations and an upright cave exit marker.
- No additional external textures, model downloads or asset requests. Ambient particles reuse the quality-scaled buffer.

### 5. Exploration and camera
- Camera-volume sweep checks walls, roofs, trunks, terrain and cave boundaries; snaps inward and eases outward. Exact-center circular collisions no longer leave the player trapped.
- Lost focus/hidden-tab cleanup clears held/pressed keys, wheel selection and mouse deltas.
- Browser simulation regression covers double-jump takeoff, boosted flight, landing, underwater diving and hillside motion. This is targeted coverage, not proof that every route is obstruction-free.

### 6. Phone controls and resource reliability
- Coarse-pointer devices receive a movement stick, simultaneous drag-to-look, held movement/actions, named moves/cooldowns, jump/fly, dive, switch, targeting and capture controls, Skills actions and menu access. Compact HUD replaces desktop cards/hints; controls release on cancel, blur, pause and unmount.
- Resume no longer requests mouse pointer lock on touch devices. Portrait and landscape layouts and non-overlapping phone action groups are regression-tested.
- Model replacement/restart releases cloned materials and mixer bindings without disposing cached geometry. Reef scenery no longer rebuilds at 10 Hz on HUD ticks. Transient cave/reef cleanup releases instance buffers and deduplicates resource disposal. Effects reset clears GPU matrices immediately; initial particle quality is applied at session startup.

## Campaign, battle and resilience upgrade pass

- **Campaign:** objectives reconcile durable actions performed before their quest unlocks; old completed quests restore missing next links; nested item/XP reward events cannot pay the same completion twice. Journal objectives now show a destination, coordinates, compass bearing and distance. The Sanctuary assault now follows the regional commanders, Sky Poachers rescue and all four final evolutions. Previously completed flags/quests are preserved.
- **Battle AI:** melee squads flank from alternating sides, separate crowded positions and allow at most two nearby enemy windups before a new attack commits. Existing projectile dodging/kiting remains. No enemy damage inflation was added.
- **Bosses:** delayed attacks are scoped to the current encounter and player. Despawn, retreat, death/reset and phase changes invalidate old callbacks; retreat/reset also removes encounter projectiles and restores shields, armor, charge, adds and phase state. Circular impacts stay at the displayed telegraph location. Phase/mechanic hints appear on the boss bar. Exact-center whirlpool attraction stays finite.
- **Siege/recovery:** inactive/dead distant bosses no longer block the assault. Retry removes stale foes/commander and restores runtime ally HP; between-wave healing now survives entity-to-mon synchronization. Kade cannot spawn before the Sanctuary defense. Cave encounters no longer leak their bosses into the overworld when leaving.
- **Exploration:** one-time landmark milestones at 4, 10 and 20 discoveries grant coins and supplies, with the next reward displayed in Journal. Furnace/Grove clues match their actual sequence. Any nearby unlit switch can be attempted, with clear reset/clue feedback for mistakes. Treasure/challenge rewards retain coins granted by nested quest completions.
- **Roster:** all 18 expansion creatures gain family-specific model accents/silhouettes and pacing: moth wings/antennae, volcanic back plates/flames, ice crowns/tails, orbiting crystal facets/faces, flowering tails, electric crests/wings and aquatic lights/streamers/teeth. Original species IDs, gameplay heights and progression remain. These are stylized procedural refinements on shared skeletons, not bespoke official assets for the entire roster.
- **Mobile/lifecycle:** sustained low throughput reduces coarse-pointer-device pixel resolution in bounded steps; recovery is slower to avoid oscillation and never changes the selected quality setting. Hidden tabs stop the Canvas frame loop, request a save and pause gameplay; returning does not silently resume combat. Existing touch controls remain intact. This is not a physical-phone FPS/temperature/battery measurement.
- **Persistence:** schema version 5 and the existing database/local-storage keys remain readable. Serialized snapshot writes and wipes prevent mutation/ordering races. Independent database/local mirrors retain a previous generation; reads validate checksums and game structure, then choose the newest valid generation and notify when recovery was needed. Blocked database operations time out instead of hanging. New cave/interior saves use the surface entrance; legacy isolated underground floor coordinates migrate to their entrance on load. Siege saves use a safe overworld fallback rather than persisting a half-finished wave. A browser/process can still terminate before its newest write completes; backups reduce loss rather than guaranteeing a final save.

## Verification

- `npm run check`: TypeScript + **72 Node tests**, including save versions/checksums, mirrored fallback, corrupt/structurally invalid generations, storage denial/previous-slot quota, database timeout, snapshot/write/wipe ordering, durable campaign evidence, safe/legacy checkpoints, squad tactics, resolution budgets, navigation, all expansion identities and prior regressions.
- Browser: **19/19 passed together in 7.4 minutes**, then **5/5 final reliability tests passed** after the legacy-checkpoint/Journal refinements and lifecycle test were added. There are now 20 browser tests in the suite. A final isolated previous-slot quota fallback was then covered by Node regression; TypeScript, all 72 Node checks, identical builds and the production browser smoke were rerun afterward. The final five cover accelerated out-of-order main progression, duplicate-reward prevention, actual siege retry/waves/ally-healing and Kade defeat-to-ending transition; boss cancellation/reset/whirlpool; corrupt-save recovery/cave snapshot/Journal; puzzle wrong-order/reward behavior; exploration milestones and hidden-tab checkpoint/render pause. Earlier full-suite coverage includes all six regions, movement, services, six-slot team switching, touch controls, transformations/gallery and save/reload.
- Campaign tests accelerate state transitions and use test-controlled victories; they are **not** a full player-paced start-to-finish campaign or a difficulty certification.
- Hub: **91 tests**, lint, TypeScript and production build pass. Ride to Riches and other game sources are unchanged.
- Production single-file smoke: **38** evolved/special/wild/expansion gallery choices; new game and save/reload; emulated-phone jump, pause/resume and map. No page/console errors or external requests. Built, copied and HTTP-served bytes match.
- Two consecutive game builds are byte-identical. Current hash, size and explicit limits: `docs/partner-visual-verification.json`.
- `npm audit` reports no known vulnerabilities after updating the transitive cross-spawn patch dependency; fake-indexeddb is development-only for persistence regressions.

### Reproduce browser checks

Use `npm ci`, `npm run check`, `npm run build`, then `npm run test:e2e` with a locally installed Playwright Chromium (`npx playwright install chromium` in an unrestricted environment). Optional `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` selects an installed browser, and `PW_PORT` selects the Vite test port (default 5174). Tests run serially with software-WebGL-compatible launch arguments.

**Limits:** checks ran in sandbox Chromium with software WebGL and phone emulation, not a physical Android/iPhone or hardware FPS certification. The exploration circuit is approximately 100 seconds of wall time, not an overnight soak or exhaustive player-paced campaign playthrough. Existing save schema/version 5 and progression IDs are unchanged; targeted roundtrips verify team, species ownership, coins, flags and several rewards. Full device-matrix, long-campaign balance and every terrain/camera edge case still need real playtesting.
