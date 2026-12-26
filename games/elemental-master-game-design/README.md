# Elemental Master — The Eight Seals of Eternity

A single-player, third-person fantasy action RPG that runs entirely in the browser.
No backend, paid services or downloaded assets: models, animation, effects, music and sound are generated in code.

## Run locally (Windows 11 / macOS / Linux, Node 20+)

```bash
npm install
npm run dev       # development server
npm run build     # produces a self-contained dist/index.html
npm run preview   # serve the production build
```

Use a current Chrome or Edge with hardware acceleration. On laptops with two GPUs, set the browser to
"High performance" in Windows Graphics settings so it uses the RTX GPU.

## Controls

| Input | Action |
|---|---|
| WASD / Shift / B | Move / sprint / walk |
| Space | Jump (double jump once learned) |
| Ctrl or Alt | Dodge |
| C | Guard and parry; dive while swimming |
| Left / Right mouse | Light (hold to charge) / heavy attack |
| Q | Weapon skill or technique |
| E R Z X / F | Abilities / ultimate |
| 1–7 | Switch weapon |
| Tab / G / V / H | Lock-on / interact / potion / mount |
| I K J M / Esc | Inventory, skills, journal, map / menu |

Keys can be rebound in Settings. Browsers reserve Ctrl+W: use Alt to dodge, rebind, or choose
**Play fullscreen** in the pause menu.

## Layout

```
src/game/data     abilities, fusions, items, creatures, bosses, world, story
src/game/state    progression formulas, UI store, settings, IndexedDB saves
src/game/engine   terrain, streaming, combat, spells, AI, player, quests, modes, audio
src/ui            title screen, HUD, menus
```

## Technical notes and limits

- Rendering is plain Three.js (not React Three Fiber / Drei), and movement and collision use a custom
  heightfield controller rather than Rapier. There are no rigid-body physics or destructible terrain meshes.
- Characters and creatures are stylised procedural models with procedural animation, not hand-sculpted assets.
- There are no textures, so no texture compression; vertex colours are used instead.
- Saves live in this browser's IndexedDB; clearing site data removes them.
