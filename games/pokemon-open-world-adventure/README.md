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
opencode -s ses_e0be3ea48ffev2s6mMZ66BWB1K