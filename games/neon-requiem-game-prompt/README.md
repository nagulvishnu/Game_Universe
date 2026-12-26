# NEON REQUIEM

A browser-based anime cyberpunk action RPG built with Next.js, React, Three.js and Tailwind CSS.
All models, textures, effects, music and sound effects are generated in code.

## Controls
WASD move · Shift sprint / wall run · Space jump · Ctrl or C dodge / slide · V walk
Left click attack · Right click heavy / aim (hold for launcher or charged strike) · F parry / finisher
Q ability (hold for wheel) · R weapon skill · 1-6 or wheel: weapons · T or middle click: lock on
G grapple (hold to swing) · E interact · X motorcycle · H / J consumables
Tab menu · M map · L journal · K skills · Esc pause

## Layout
- `src/game/core`  pure RPG rules and the IndexedDB save system (unit tested)
- `src/game/data`  story, quests, items, skills, world layout
- `src/game/engine` renderer, world, player, combat, abilities, enemy and boss AI, audio, input
- `src/components/game` React menus and HUD
- `src/app/api/records` trial and completion leaderboard (PostgreSQL)

## Tests
    npx vitest run
    node tests/e2e/smoke.mjs http://127.0.0.1:3000
