# ELEMENTAL CHAOS — Development Report

## Stack (as built)
- **Next.js 16 (App Router) + React 19 + TypeScript**, Tailwind CSS 4, **Three.js via React Three Fiber + drei**, `@react-three/postprocessing` (bloom, high quality only), **Zustand** for state, **IndexedDB (idb-keyval)** for local progression.
- **PostgreSQL + Drizzle ORM** for online room/lobby data (`rooms`, `room_players`) behind `/api/rooms`.
- The game was requested with Vite; the project template is Next.js, so the game is a client-only module (`src/ui/App.tsx`, loaded with `ssr:false`). Gameplay logic (`src/game/**`) has **no React/Three imports** and runs headless (used by the self-tests).

## Architecture
```
src/game/types.ts            spell / status / attribute types
src/game/data/               elements (16 × 5 spells), recipes (53), balance, arenas, enemies/bosses/trials/challenges, progression
src/game/engine/fusion.ts    FusionEngine: registry, validation, duplicate prevention, resolve(), search(), runtime registration
src/game/sim/world.ts        combat simulation: actors, projectiles, zones, beams, statuses, reactions, damage, casting
src/game/sim/ai.ts           enemy / boss / bot / summon AI
src/game/sim/director.ts     game modes (survival, boss rush, trials, dungeon, challenge, PvP rules, rewards)
src/game/sim/fx.ts           pooled particle/ring/arc/number state
src/game/{input,audio,runtime,save,store}.ts   controls (kbd/mouse/gamepad), WebAudio synth, match controller, versioned save, Zustand store
src/render/                  R3F views (arena, characters, instanced projectiles/particles, zones, effects, camera)
src/ui/                      HUD, Codex node graph, menus, progression, settings, results
src/app/api/rooms            server-validated room lobby API
scripts/selftest.ts, smoke.ts   headless tests (npx tsx scripts/...)
```

## Implemented
- Third-person controller (WASD, mouse aim with pointer lock + free-look fallback, jump/air control, sprint, dodge roll with i-frames, block, lock-on, soft-target reticle, gamepad, rebindable keys), shoulder camera with collision, shake and FOV effects.
- 16 base elements; each has primary, alternate, area, utility and ultimate spells with distinct mechanics (ricochet, homing, chain, pierce, walls, traps, beams, summons, rewind, time fields, reflect, leech, pull…). 17 status effects and 10+ elemental reactions (Electrocute, Flash Freeze, Melt, Vaporize, Shatter, Wildfire/Toxic Spread, Purify, Conduct…), each driven from spell *tags*, so fusions inherit interactions from their component elements.
- Data-driven fusion engine with **53 recipes over generations 1–6** (all requested recipes plus extras, secret recipes, level/mastery requirements). Live fusion: choose primary (1–8) and secondary (wheel / X / G+number), press **F**. Unknown pairs give feedback; valid undiscovered recipes trigger a cinematic discovery, are saved permanently, show in the Codex immediately and become equippable elements with an auto-built 5-spell kit.
- Codex: interactive SVG node graph (generations, connections, silhouettes for unknown nodes, hidden recipes counted but not revealed), element/mastery list, discovery history, search/filter, recipe/combat/requirement details.
- PvE: Survival (waves, elites with affixes, guardian bosses), Boss Rush (6 bosses, 3 phases, telegraphed patterns), Trials (elemental restrictions), Dungeon (5 rooms across arenas + chests + boss), Challenge rooms (timed, modifiers). 8 enemy archetypes with distinct behaviours.
- PvP: duel, 2v2, 4v4, FFA, ranked (Elo-style rating vs bot near rating), custom; normalized stats in all PvP modes; respawns, score limits, timer, scoreboard, results.
- Progression: XP/levels, attribute points, skill trees (3 nodes × 16 elements), passives with tradeoffs, mastery (real effects at levels 3/6/9 + per-level damage), equipment with tradeoffs, cosmetics, achievements, titles, match history, rewards screen.
- 8 arenas with distinct palettes, props, hazards (lava, ice, lightning, poison, void, crystal, gravity), destructible props, affinity bonuses.
- Performance: pooled projectiles, ring-buffer particles, instanced rendering for projectiles and particles, shared geometries/materials, quality tiers (low/medium/high), capped shadows, no per-frame allocations in hot loops.
- Persistence: versioned (v3) save with migration from v1/v2 shapes, sanitising/clamping, corrupt-save backup, localStorage fallback.

## Not implemented / limitations
- **Live online PvP netcode is not implemented.** The room lobby (create/join/leave, ready, teams, host-only settings/start, stale-player sweeping) is real and validated server-side in PostgreSQL, but when the host starts a room each client launches a *local practice match* where other slots are filled by bots. Local bot matches are labelled as such everywhere in the UI. The headless simulation (`src/game/sim`) is renderer-independent and is the intended basis for a server-authoritative WebSocket tick loop.
- Rapier was not used; a small custom collision layer (cylinders, arena radius, floor) handles movement/projectile collisions deterministically.
- Characters are procedural primitives with code-driven animation; no skeletal rigs or imported audio/model assets (audio is synthesised with WebAudio).
- Graphics quality is applied when a match starts. No decals.
- Long-term balance of generation 4+ content is unverified.

## Test results
`npx tsx scripts/selftest.ts` (also runnable in-game: Menu → Dev Report & Tests):
- Recipe library validation, unordered lookup, duplicate prevention, dynamic registration, invalid-recipe rejection, resolve states (new/known/locked/invalid, multi-generation), search/filter incl. secret hiding.
- Save migration (v1) and corrupt-save recovery.
- Combat: projectile collision & damage, Electrocute and Shatter reactions, live fusion discovery event, unknown-pair feedback, arena boundary, enemy AI engagement, heavy-combat performance (≈0.2 ms/step with 18 actors).

`npx tsx scripts/smoke.ts` runs all 11 modes (survival, boss rush, trial, dungeon, challenge, duel, 2v2, 4v4, FFA, ranked, custom) headless for up to 150 simulated seconds with an auto-pilot, checking for exceptions/NaNs and verifying that every mode reaches a conclusion.

`npx tsx scripts/render-test.tsx` mounts the full R3F scene (all 8 arenas, every enemy archetype, a boss, all spell kinds) against a stub renderer and fails on any component/console error (this caught and fixed a scene-crashing prop bug); `scripts/ui-test.tsx` server-renders every menu screen and the HUD; `scripts/persist-test.ts` checks discovery → save → reload round-trip, XP and level-ups.

API check (`curl`): room create/join, non-host start rejected, start rejected until all ready, start accepted after ready.

**Not tested in this environment:** rendering in a real browser (no GPU/browser available in the build sandbox), real-time pointer-lock feel, audio output, gamepad hardware. These paths compile and the logic they drive is covered headlessly, but they need manual playtesting.

## Controls
WASD move · mouse aim · LMB primary · RMB alternate (hold to charge on Fireball / Ice Lance / Arcane Orb) · Q area · E utility · R ultimate (meter) · F fusion · Space jump · Shift sprint · C dodge · B block · Tab lock-on · 1–8 element · wheel/X second element · G+number set second element · Esc pause.
