# Ride to Riches — Chennai Journey completion pass

Scope: **Ride to Riches only**. Other 32 game directories are unchanged by this pass. This is a finite single-player browser-game release, not a claim of exhaustive bug-free or AAA-scale completion.

## Play

Open **Journey** beside the minimap. Start with **Getting started**, customize your rider in **Wardrobe**, then start **Story → Chapter 1**. Jobs use the normal driving loop: blue GPS to pickup, stop and wait, Interact to board, orange GPS to destination, Interact to collect payment. Completed chapters unlock the next chapter. After the eighth chapter, read the ending/credits and continue free roaming or building the company.

Settings are in **Pause → Settings** or the phone. Escape always closes a panel, including when a normal form control is focused. Keyboard-rebinding fields consume Escape to cancel rebinding. Save before clearing browser data; saves belong to the browser and origin, not a cloud account.

## Ten-area checklist

| Area | Implemented | Deliberate boundary |
| --- | --- | --- |
| Rider customization | Six outfits; shirt/skin/hair/trouser/accent/helmet colors; four hairstyles; glasses/moustache; height/build; company-uniform override; color preview; saved 3D appearance on foot and bike. | Procedural stylized characters, not scanned faces or a facial-sculpting editor. Helmet remains mandatory while riding. |
| Dialogue and relationships | Four world contacts: Meena, Arun, Kavya and Ibrahim. Face-to-face choices, once-per-day conversation trust, ride-earned trust, friend milestone and recurring story passengers with consistent visual identities. | Short authored conversations, not generative NPC chat or an exhaustive social simulation. |
| Neighborhood streets | Residential terracotta/chalk kolam edges, tech-corridor walking strips, commercial paving, airport guides, industrial curb markings and a curved sandy coastal walking lane. Static decorations are merged by material. | Save-compatible road/GPS topology remains a compact fictional grid. The curved coastal lane is pedestrian scenery, not a replacement vehicle-routing network. |
| Landmark activities | Eight daily ride contracts spanning airport, gardens, temple market, harbor, beach and mall. Ten-place discovery journal, GPS shortcuts and explorer milestone. | Contracts are authored passenger journeys, not separate airport/harbor-management games. |
| Story and milestones | Eight sequential, playable chapters with recurring characters, a finale/credits, free roam afterward and eight milestone badges. Separate community-grant ledger entries and daily contract limits. | A short complete story arc; existing long-term company/economy progression continues independently. |
| Animation | Mount/dismount steps, passenger seat transition, payment gesture, eating and repair gestures, existing articulated gait/riding/collision animations. Reduced-motion switch disables new player action transitions and impact shake/dynamic FOV. | Short procedural gestures; transactions are not delayed by cinematic animations. NPC walking, traffic and environmental motion still exist. |
| Interiors | Existing unique functional layouts plus counter cooking vessels/banana-leaf plate, garage display bike/tyre rack, clinic cross, transit panels, home mat, plants, clerestory panes and rotating ceiling fans. Actual venue names on interior signs. | Stylized geometry; only the current interior is built. Open-air temples, parks and harbor stay outdoors. |
| Soundscape | Local sea/garden/bell/transit/street cues, separate ambiance level, text captions and optional device speech for contact replies; existing engine/horn/weather/UI audio retained. | Procedural audio, not field recordings or actor performances. Speech depends on installed browser/device voices; dialogue remains readable without it. No network speech service. |
| Controls/accessibility | Touch movement/action buttons with pointer capture and release, rebindable gameplay keys, arrow alternatives, standard gamepad mapping/dead zone, keyboard-focus-contained dialogs, high contrast, panel text scaling, sound captions and reduced motion. | Standard mapping is implemented; physical controllers, iOS Safari and Android hardware have not been certified. Not a screen-reader-complete alternative to the 3D driving game. |
| Reliability/performance | Version-4 save migration; old balances/bikes and active personal rides preserved; checksummed saves/backups retained; once-only story grants; capped finished ride history; merged pavement meshes; nearby contact visibility; production browser/save tests. | No hardware FPS/battery benchmark, exhaustive manual playthrough or guarantee that every device/browser is bug-free. Low/medium/high graphics remain available. |

## Verification performed

- `npm run check` in this game: **92 passing tests / 11 files**, plus TypeScript. Includes the existing fare/company suite, all eight chapters through real settlement, all eight contracts, cancellation/retry, daily limits, grant idempotence, long-session history bounds, old-save migration, active-story save round-trip, contact reachability/trust limits, discoveries, custom character colors/proportions, eating/repair joints, keyboard/gamepad mapping and bounded street draw calls.
- Two consecutive production single-file builds were byte-identical. Updated artifact SHA-256 and byte count are recorded in `../../docs/v2-build-verification.json`.
- Hub: discovery finds 33 games; lint, TypeScript, **91 tests**, and the production Next.js build pass.
- Development Chromium/software-WebGL checks exercised all Journey tabs, applying an outfit, one actual runtime chapter arrival/boarding/drop-off sequence (deterministic positioning rather than a full manual drive), contact interaction/reply, keyboard rebinding and touch press/release. An Escape-from-focused-select issue found in browser testing was fixed.
- Final **production artifact** browser smoke: ending/credits displayed from a save created by settling all eight chapters; all Journey tabs opened; look applied/saved; controls/settings saved; Escape closed the focused-select panel; a post-story contract started; active job/look survived save/reload. Desktop 1000×750 and responsive 390×844 layouts rendered. **Zero page/console errors and zero external requests** in that successful final run.
- These are software-rendered desktop Chromium checks and responsive viewport simulations, **not physical phone/controller tests or performance certification**. Early development harness runs were affected by Vite module timestamps and asynchronous UI timing; their partial results were not treated as successful end-to-end runs.

## Maintainer entry points

- `src/game/experienceData.ts`: authored chapters/contracts/people, appearance/accessibility defaults.
- `src/game/logic/experience.ts`: job gates, grants, trust, discoveries, milestones and migration normalization.
- `src/ui/Journey.tsx`, `PlayOptions.tsx`, `ExperienceOverlay.tsx`: player-facing journal/wardrobe/dialogue/settings and non-keyboard input.
- `src/game/controls.ts`, `gestures.ts`, `localAmbience.ts`: input mapping, short runtime gestures and geographic audio selection.
- `src/scene/NeighborhoodLife.tsx`, `neighborhoodGeometry.ts`, `InteriorDetails.tsx`: world contacts, merged neighborhood paving and interior detail.
- `src/game/__tests__/experience.test.ts`: deterministic progression, migration, controls and world-detail regression coverage.
