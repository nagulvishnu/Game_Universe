# Game Universe v2.0.0 — release verification

## Scope

All 33 registered games have `2.0.0` in both `game.json` and `package.json`, with an automated game-specific `check` gate. Package-lock root metadata is synchronized with each package manifest. The `_template` directory is not a registered game and is excluded.

The final batch adds Sovereign Oath content and allied healing to Solo Leveling, Aurora Rescue content and support drones to Starfall, and Dawn Harbor, the Ryusei prototype, pit crews and launch boosts to Turbo Masters. The final first-batch audit also adds LAST DROP's Dawnwarden gear, Oracle field-medic interaction and unit-test gate, plus Stickverse's Eclipse Covenant gear, skill, lore and allied Medic regeneration.

## Completed checks

| Check | Result |
| --- | --- |
| `npm run check:games` | All 33 game gates passed |
| `npm run verify:game-builds` | All 33 games built twice; every consecutive SHA-256 pair matched |
| `npm run discover-games` | 33 games registered |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm run test` | 5 test files, 91 tests passed |
| `npm run build` | Next.js production build passed; 44 static pages generated |
| `git diff --check` | Passed |

[`v2-build-verification.json`](./v2-build-verification.json) records each game's final HTML SHA-256, byte count, version and two-build verification. The repeatable `verify:game-builds` script also rejects external JavaScript or CSS chunk references in the generated HTML.

## Production preview smoke test

The production Next.js server was started using:

```sh
npm run start -- --hostname 0.0.0.0 --port 3000
```

- `/`, `/api/health`, `/explore` and `/universe` returned HTTP 200, including a preview-style Host header.
- All 33 `/game/[id]` detail pages returned HTTP 200.
- All 33 published game launch URLs returned HTTP 200 and their response bytes matched the corresponding freshly built `games/<folder>/dist/index.html` exactly.
- All 33 recorded artifact hashes were rechecked against the files after discovery and the production build.

These are automated type, unit, build and HTTP delivery checks; they do not substitute for exhaustive manual playthroughs or a cross-device WebGL compatibility pass.
