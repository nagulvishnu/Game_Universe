# Eclipse Realms — The Seven Seals of Eternity

A single-player, browser-based 3D action RPG. No backend or paid service is required:
saves live in IndexedDB (checksummed, with a backup slot), settings and records in localStorage.

## Layout
- `src/game/data/` — weapons, abilities, skills, items, recipes, creatures, bosses, world POIs, story
- `src/game/world/` — terrain function, chunk streaming, sky/weather/water, props, structures
- `src/game/models/` — procedural rigged models and animation
- `src/game/` — engine, player, combat, creature AI, boss AI, modes, physics, VFX, audio, save
- `src/ui/` — React HUD, menus and panels

## Known limits
- All models, animation and audio are procedural; there are no authored assets or voice acting.
- The Abyssal Depths is a dark walled basin with hanging rock, not a true roofed cave system.
- Keyboard and mouse only (no gamepad or touch).
- Level balance and 60 FPS on target hardware have not been verified by human play.
