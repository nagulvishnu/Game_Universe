# RIDE TO RICHES — THE BIKE TAXI LIFE

Browser-based 3D open-world bike-taxi life sim & transportation tycoon (React + TypeScript + Vite + Three.js / React Three Fiber + Zustand + Tailwind).

## Run (Windows 11 / any OS, Node 20+)
```
npm install
npm run dev        # http://localhost:5173
npm run build      # production build -> dist/index.html (single file)
npx vitest run     # automated tests (fare engine, finance, recruitment, simulation, persistence, UI smoke)
```
No database server is required: saves go to browser localStorage (versioned envelope + checksum + rotating backup) behind a
`SaveRepository` interface in `src/game/persistence.ts` (drop-in point for a Node/PostgreSQL backend).

## Structure
- `src/game/fare/` — FareEngine (formula, waiting, cancellation, route estimator, weather/night pricing), DemandAnalyzer, DynamicPricingController, RidePaymentService, frozen `FARE_RULES`.
- `src/game/logic/` — rides, dispatch (employee AI), company (registration, loans/EMI, fleet, hiring, branches), sim (time, weather, needs, autonomous company, offline), life, people (licence rules).
- `src/game/world/` — city grid/districts/POIs/road graph/routing/signals, traffic & pedestrian simulation.
- `src/scene/` — R3F scene (city, atmosphere, rider physics/cameras, interiors, actors).
- `src/ui/` — main menu, HUD/minimap, phone, panels, company setup, Admin / Employee / Customer portals.


## Chennai city & character update

Only Ride to Riches is changed by this update. The map remains a compressed, fictionalized Chennai rather than a scale reconstruction.

- **Characters:** rounded articulated limbs, ears/nose/eyes/brows, blinking, varied hair (crop, swept, bun, braid), glasses and moustaches; shirt/office/kurta/salwar/sari/worker silhouettes; driver ID details and reflective strips. Waiting passengers retain their identity after boarding.
- **Crowds:** independently animated pedestrians, skin/clothing/hair variation, layered garments and bags. Distant crowds are instanced; medium/high quality promotes at most 4/8 nearby walkers to full detail. Low quality keeps the instanced crowd.
- **Landmarks:** Mylapore and Thiruvanmiyur temple courtyards, Semmozhi Poonga, Nageswara Rao Park, Adyar Green Park, Chennai International Airport, Royapettah Avenue Mall, Chennai Harbor, Marina promenade/lighthouse and a heritage-inspired Chennai Central frontage. Temples are architectural interpretations without deity imagery.
- **Explore:** press **M**, expand **Explore Chennai**, and select a landmark for GPS. Temples and the new parks are open-air spaces: dismount with **E**, then walk in. Mall, station, beach pavilion and airport retain their existing interiors. Harbor cranes, ship and restricted dock machinery are scenic; the harbor gate is a ride destination.
- **Local identity:** Tamil/English landmark boards, Chennai neighborhood labels, palms, flower stalls, fishing boats, coastal promenade seating and moving shore foam. Tamil lettering uses locally bundled **Noto Sans Tamil** (SIL Open Font License 1.1; full notice included in the single-file HTML). No font CDN or external image/model requests are required.
- **Save compatibility:** existing named destinations and retained procedural destination coordinates remain stable. Ten generic lots were replaced by the new landmark blocks; saved interiors for removed places safely return the player outdoors without resetting money or progression.

### Verification

`npm run check` runs TypeScript plus the game test suite, including landmark routing/collision/geometry, character joint/animation tests and old-interior recovery. The character tests use a mocked Three renderer; browser smoke testing is separate from the unit suite.

Use `npm run dev -- --port 5173` for a standalone preview. The Vite server binds to `0.0.0.0` and permits Arena preview hosts.

Verified for this update: **74 game tests** and TypeScript pass; hub lint/typecheck/**91 tests** and production build pass. Two consecutive single-file builds matched SHA-256 `7d95ea74e0b4db20f6a5a0693e19e2602e654cd9236c2022c84b12bde98f7394`. A headless Chromium/SwiftShader production smoke test booted a saved game, selected all ten landmark GPS shortcuts, confirmed the bundled Tamil font loaded, and observed no page errors or external asset requests. Browser smoke used low quality with shadows disabled; it is not a hardware FPS benchmark or exhaustive playthrough. A development scene tour also inspected the temple, Marina, harbor, airport, mall and park scenes.

## Chennai Journey completion update

Open **Journey** in-game for the eight-chapter story, eight daily landmark contracts, recurring neighbors, discovery journal, milestones, rider wardrobe and onboarding checklist. **Pause → Settings** adds touch controls, keyboard rebinding, standard-controller mapping, reduced motion, contrast, panel text sizing, sound captions and optional device speech.

Existing saves migrate to version 4 without resetting balances, bikes or valid active rides. Community grants are labeled separately from ordinary fares in the ledger. Story completion leaves company management and free roam available.

See [COMPLETION_CHECKLIST.md](COMPLETION_CHECKLIST.md) for all ten requested areas, exact feature boundaries, controls/testing details and remaining real-device verification limits. Latest game gate: **92 tests plus TypeScript**; hub gate: **91 tests, lint, TypeScript and production build**. The final production browser run covered the ending, all Journey tabs, saved customization/settings, post-story contract acceptance and save/reload, with no page/console errors or external requests. Responsive viewport checks are not physical-device/FPS certification.
