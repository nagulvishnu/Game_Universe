# MARVEL OPEN-WORLD SIMULATOR — COMPLETE TECHNICAL AUDIT

**Date:** 2026-11-30
**Scope:** Static source inspection of `src/` (35 TypeScript/TSX files), `package.json`, `tsconfig.json`, `vite.config.ts`; safe validation with `tsc --noEmit` and `npm run build`. No files were modified during the audit. No stress tests or multi-worker browser tests were run.

---

## 1. Executive Summary

The project is a browser-based, single-file Marvel superhero sandbox built from scratch on Three.js. It contains a genuinely large amount of working gameplay: seven selectable heroes with distinct controllers and procedural models, a 1.4 km procedural city with traffic, pedestrians, destructible buildings, five multi-phase bosses, 18 missions, skill trees, shops, saves, day/night and weather.

**Validation status:** `tsc --noEmit` exits 0; `npm run build` succeeds (1,176.78 kB single `dist/index.html`, 333.76 kB gzip). There is no test suite. Most observed defects are architectural/performance issues rather than compile errors.

**Overall maturity:** the game is feature-rich for a hand-rolled Three.js project, but it is a *systems sandbox*, not yet a polished open-world game. The strongest areas are hero ability variety, boss move sets and the construction of the city. The weakest areas are: collision/raycast cost, redundant civilian damage, time-based effects using `setTimeout` instead of game time, save-delete consistency, missing HUD feedback for the newest abilities, and the absence of interiors/tutorial/difficulty scaling.

**Top five issues to fix first:**
1. `City.raycast()` scans every car at every step — a critical CPU hotspot (§14.1).
2. Civilian damage is applied 2–4× per explosion through stacked calls (§14.2).
3. Gameplay `setTimeout` callbacks ignore pause, slow-motion and hero switching (§14.3).
4. Deleting a save leaves an IndexedDB mirror that resurrects the save on load (§14.4).
5. Adaptive resolution only ever decreases and never recovers (§14.5).

**Status legend used below:** **Complete** = implemented and wired; **Partial** = exists but has gaps; **Placeholder** = cosmetic/structural only; **Broken** = incorrect behaviour; **Unverified** = code present but not runtime-tested in this audit.

---

## 2. Existing Architecture

### 2.1 Folder structure and entry points

```
index.html                 root HTML, mounts #root
src/main.tsx               React root (StrictMode deliberately omitted)
src/App.tsx                screen router, engine lifecycle, HUD/menu switching
src/index.css              design system + Tailwind v4
src/game/
  config.ts                world constants, districts, presets, key bindings, settings
  heroData.ts              HERO_IDS, HEROES, abilities, skill trees, XP math
  store.ts                 Zustand useGame (progression) + useUI (HUD/screens)
  save.ts                  versioned localStorage + IndexedDB save system
  core/
    engine.ts              renderer, loop, camera, hero switching, HUD feed, invasions
    input.ts               keyboard/mouse, pointer lock, edge/held input
    player.ts              tiny shared movement state object
    combat.ts              hitEnemy / area / line damage router
    projectiles.ts         pooled projectile system + segment distance helper
    fx.ts                  particles, debris, rings, beams, lightning, decals, text
    audio.ts               procedural WebAudio SFX, ambience, adaptive music
    overlay.ts             DOM world-space markers (health bars, reticles, waypoints)
  heroes/
    base.ts                Hero abstract class: movement, flight, physics, animation
    model.ts               procedural humanoid builder + pose animator
    flyers.ts              IronMan, Thor
    ground.ts              Cap, Hulk
    archers.ts             Hawkeye, Widow
    spider.ts              Spider-Man
  ai/
    enemies.ts             6 enemy types, perception, states, squads, streaming
    bosses.ts              5 boss definitions, rigs, phase machine, attack executor
  world/
    city.ts                procedural city, destruction, traffic, civilians, props
    environment.ts         sky shader, day/night, fog, weather
  missions/missions.ts     18 mission definitions + runtime objectives
src/ui/
  Menu.tsx, Screens.tsx, Screens2.tsx, Hud.tsx, portraits.ts, icons.tsx, nav.ts, utils/cn.ts
```

### 2.2 Initialization and lifecycle

- `App.tsx:13-28`: delayed, staged construction — `new Engine()` → `mount()` → `init(progress)` → offscreen portrait rendering → ready. Errors are caught and shown as a WebGL error panel.
- `Engine.mount()` (`engine.ts:54-64`) creates the `WebGLRenderer`, applies ACES tone mapping, PCF shadows, attaches input, creates FX and the DOM overlay, registers resize.
- `Engine.init()` (`engine.ts:65-80`) loads settings/preset, builds environment and city, creates combat/mission/AI systems, initializes per-hero runtime stats, subscribes to settings changes, then starts `requestAnimationFrame`.
- `setActive()` (`engine.ts:120-124`) is called by React on screen changes; it enables/disables input and enters/exits pointer lock. `startGame/returnToMenu/resetWorld/switchHero` handle game state transitions.
- `dispose()` (`engine.ts:529-533`) cancels RAF, removes listeners, disposes hero/enemy/FX/environment/city/renderer resources.

**Assessment (Partial):** lifecycle is coherent, but `City.dispose()` only disposes geometries (`city.ts:952`) and the module-level toon gradient texture in `model.ts:5-9` is never disposed. With one engine per page load this is low impact, but it is not leak-free.

### 2.3 Rendering architecture

- One `THREE.Scene`, one perspective camera, one renderer; instanced meshes for buildings (chunked), props, cars, civilians, collectibles and debris; pooled particles in typed arrays (`fx.ts:9-129`).
- City chunks are culled by distance each frame (`city.ts:834-837`); detail meshes have a shorter range than building shells.
- Character models are built from primitives with toon gradients and inverted-hull outlines (`model.ts:11-42`); 23 pose channels are interpolated by `Animator.update()` (`model.ts:387-480`).
- Overlay and floating damage text are DOM elements positioned by projection (`overlay.ts`, `fx.ts:338-345`).

### 2.4 Update loop / timestep

`Engine.loop()` (`engine.ts:317-329`):

```ts
const raw = Math.min(0.05, (now - this.last) / 1000);
...
const dt = raw * (hs ? 0.04 : this.timeScale);
const heroDt = this.heroExempt ? raw * (hs ? 0.1 : 1) : dt;
```

**Important correction to common assumptions:** this is a **variable timestep** loop with a 50 ms clamp and time-scaling, not a fixed-timestep accumulator. Physics sub-steps are used inside `Hero.applyPhysics()` (`base.ts:205-220`) based on velocity, which mitigates tunnelling. AI far away is throttled to ~6.7 Hz (`enemies.ts:484`), HUD to 10 Hz (`engine.ts:382`), autosave every 60 s (`engine.ts:381`), minimap canvas ~16 Hz (`Hud.tsx:40`).

### 2.5 Entity/component model

There is no ECS. The design is class inheritance:
- `Hero` abstract base → seven concrete hero classes; each owns a `Rig` (Three.js group hierarchy), an `Animator`, and mutable runtime state.
- `Enemy` class with a string `state` machine; `EnemyManager` owns lists/groups/streaming.
- Systems (`Combat`, `Projectiles`, `FX`, `AudioSys`, `MissionSystem`, `City`, `Environment`, `Overlay`) are engine-owned singletons with direct references to `Engine`.

**Tight coupling:** almost every system imports `Engine` as a concrete type and reads `e.city`, `e.enemies`, `e.input`, `e.audio`, `e.fx`, `e.player` directly. This is pragmatic for a game of this size but prevents isolated unit testing and makes reuse difficult.

### 2.6 State management and engine↔React communication

- `useGame` (`store.ts:37-102`): persistent progression — selected hero, heroes (level/XP/SP/tree/stats/perks), currency, completed/collected/discovered/rewards, playtime, settings.
- `useUI` (`store.ts:136-161`): transient screen, HUD snapshot, toasts, banners, intros, hero-switch flash, damage flash, portraits.
- Engine → React: `pushHud()` at 10 Hz writes a full `Hud` object; `ui.toast/showBanner/showIntro` are called from gameplay code.
- React → Engine: components call `getEngine()` (module-level singleton in `portraits.ts:7-9`) and invoke methods; settings changes trigger `useGame.subscribe` inside `Engine.init()` (`engine.ts:75`).

**Issue:** `useGame.setState({ playtime: ... })` runs **every frame** (`engine.ts:356`), notifying all `useGame` subscribers at 60 Hz. Selectors limit re-renders in most components, but this is unnecessary store churn.

---

## 3. Hero-by-Hero Assessment

All heroes share: walk/run/sprint/crouch/dodge, coyote time, slide (where enabled), energy regen, per-slot cooldowns (`Hero.use()`, `base.ts:49-57`), six ability slots (LMB/RMB/E/Q/R/G), skill trees and level scaling. All models use the same procedural humanoid builder with hero-specific proportions/colors and idle/action poses (`model.ts:191-345, 373-384`). The animation system is hand-authored pose blending — **Complete** as a stylized low-poly system, but not skeletal animation.

### 3.1 Iron Man — **Complete**
- **Model/animation:** armored humanoid with visor glow, arc reactor, additive shield bubble and Overdrive aura; flight pose with banking/tilt (`flyers.ts:21-23, 40-49`; `model.ts:443`).
- **Movement:** full flight in `flyMove()` (`base.ts:176-197`); double-tap Space toggles flight (`flyers.ts:53-58`), Shift boost drains energy, auto-landing at low speed.
- **Combat:** repulsor bolts (14 dmg, homing on locks), 3+ target multi-lock (RMB), chest unibeam (34 dmg/tick, 1.2 s active), energy shield (absorbs up to 160×nano, parry-style sparks), missile barrage (6+ homing missiles), Overdrive ultimate (12 s +, auto-missiles, damage reduction).
- **Feedback:** trails, smoke puffs, beam glow, screen shake, flash lights, distinct synthesized SFX.
- **Weaknesses:** `overdrive()` contains nonsensical duration arithmetic `12 + 3 * mod / 0.12 * 0.12 * 8 / 8 + mod * 20` (`flyers.ts:208`); missile volley and ultimate use `setTimeout` (see §14.3). HUD `active` array reads `hero.beamT >= 0`, `hero.shieldT > 0`, `hero.odT > 0` correctly (`engine.ts:503`).

### 3.2 Captain America — **Complete**
- **Model/animation:** shield mounted to arm/front/none via `mountShield()` (`ground.ts:27-31`); four-hit combo, bash, throw/catch poses.
- **Movement:** fastest ground acceleration (14), slide enabled (`ground.ts:26`), roll, sprint.
- **Combat:** 4-hit combo ending in launcher, RMB block with directional check and perfect parry window (`ground.ts:34-54`), shield throw with ricochet search through `city.clearFraction` (`ground.ts:123-159`), magnetic recall that damages on the way back, shield bash, Vibranium Storm ultimate that chains through up to 10 targets.
- **Feedback:** shield_hit SFX, sparks, shockwaves, PARRY floating text, hitstop.
- **Weaknesses:** `onHurt` direction expression relies on operator precedence (`ground.ts:38`) and is hard to read; target hash uses `t.id.length` (`ground.ts:150`) which can collide.

### 3.3 Hulk — **Complete (strongest destruction focus)**
- **Model/animation:** 1.9× scale, heavy idle/stride, rage aura mesh.
- **Movement:** leap while sprinting, **double jump**, hold-Space variable jump with separate caps (43 m/s first / 34 m/s second) (`ground.ts:229-248, 284-291`), wall climbing with W+Space (`ground.ts:294-299`), ground pound (C mid-air), fall-height-scaled landing shockwaves with MEGA SLAM banner (`ground.ts:250-265`).
- **Combat:** 3-hit combo, Hulk Smash, grab/throw enemies, lift/throw cars, clap shockwave (4 visual rings + delayed second wave), Rage ultimate with regen and 1.8× damage.
- **Feedback:** dust, ground rings, debris bursts, big shake/hitstop, hulkstep audio.
- **Weaknesses:** `throwGrabbed()` contains dead arithmetic `dir.y * 36 * 0 + 4` then overwritten (`ground.ts:393`); clap rings use `setTimeout` (`ground.ts:379`); `shock()` uses a fixed `struct: 700` multiplier which can delete whole buildings in one hit — balance risk.

### 3.4 Thor — **Complete**
- **Model/animation:** two hammers (one hand + thrown rig), storm aura, flight with lightning trails.
- **Movement:** flight via Space in air (`flyers.ts:236`), boost, hammer throw/recall with hover state.
- **Combat:** 4-hit combo with chain lightning finisher, thrown hammer (62 dmg out / 38 return) with chain, lightning bolt (80 dmg + chain), thunder wave, storm call (random strikes around player), God of Thunder ultimate (8 s of repeated strikes + 240 dmg final impact).
- **Feedback:** strike FX, thunder SFX delay, screen flashes, aura pulses.
- **Weaknesses:** strike/grenade audio uses `setTimeout` (`flyers.ts:295, 400`); `hHit` set mixes numeric enemy IDs with `t.id.length * 7919` target hashes (`flyers.ts:384`) — collision-prone; storm and ultimate choose **random** strike points, so targeting feels imprecise.

### 3.5 Hawkeye — **Complete (with new L-sniper)**
- **Model/animation:** bow in left hand, mask/eye glow, aimBow pose driven by draw amount (`model.ts:497`).
- **Movement:** no flight; standard ground movement with crouch and dodge.
- **Combat:** three arrow types (Precision / Explosive / Electric), RMB draw with spread and power scaling (`archers.ts:86-123`), Q Sniper Focus (5.5 s slow time + marks + guaranteed crits), E multishot with light homing, R arrow cycle, G Arrow Rain ultimate (~70 arrows).
- **New L Sniper Mode** (`archers.ts:38-55, 58-75, 99-111`): toggled by `KeyL`, 1.8× zoom, slowed movement, 220-damage piercing hitscan beam, guaranteed crit, 12 energy, 0.85 s cooldown, `'laser'` SFX and spark burst.
- **Feedback:** draw sound, arrowhit, explosion/electric effects, tracer trails.
- **Weaknesses:** `KeyL` uses `input.rawHit()` which bypasses the `Hero.hit()` cinematic lock (`base.ts:129`) — pressing L during a boss intro still toggles mode. Sniper state is **not** reflected in the HUD (`engine.ts:507, 510, 517` still show only Q "SNIPER FOCUS"). Arrow Rain spawn math (`archers.ts:76-79`) contains a no-op `void spawn` and `R.pt.y = R.pt.y` — harmless dead code.

### 3.6 Black Widow — **Complete (with new laser/detonator kit)**
- **Model/animation:** 0.96 scale, stealth crouch pose, dual gun rigs, ghost-opacity fade via `setOpacity()` (`archers.ts:203-206`).
- **Movement:** high sprint (14.5), roll, crouch-in-cover detection reduction (`engine.ts:181`).
- **Combat:** **twin laser guns** (`archers.ts:228-244`) — 17 dmg, 0.13 s cadence, 150 m range, green beams, stealth ×2 damage; E stealth with energy drain and `ghoststep` perk; Q Widow's Bite chain stun; R tactical scan revealing enemies/collectibles; F silent takedown or timed charge; G Ghost Assault instant chain of eight strikes.
- **New B Detonator** (`archers.ts:195-198, 246-281`): B plants a blinking red charge on the nearest enemy within 20 m (or aim point), B again detonates all planted detonators **and** F-planted charges — 180×(1+gadget) damage, stun 1.2 s, structural 620, civilian casualties, self-damage within 8 m, explosion/rings/shake.
- **Weaknesses:** same `rawHit` cinematic bypass issue as Hawkeye; HUD `extra` only reports `${charges.length} charge armed` and ignores detonators (`engine.ts:517`); no dedicated detonator pose (reuses `takedown` animation for planting).

### 3.7 Spider-Man — **Partial/Complete (strongest mobility, missing wall-crawl)**
- **Model/animation:** red/blue suit, mask eyes, spider emblem, web-shooter accessories, agile idle pose (`model.ts:300-323, 408`).
- **Movement:** web swing is the standout system — RMB+Space attaches to a target above the player, `updateMovement()` replaces base air control with pendulum tangential input (`spider.ts:28-48`), `ropeConstraint()` clamps distance and removes radial velocity (`spider.ts:106-120`), re-attaching alternates hands and redirects momentum (`spider.ts:87-105`), release boosts upward. Web line is a persistent `THREE.Line` with per-frame position updates.
- **Combat:** web shot, melee combo (auto-selected at close range), web trap (area stun), Spider-Sense (35% damage taken, brief invuln), Web Zip, Amazing Spider-Man ultimate.
- **Weaknesses:** **no wall-crawl/climb** despite being Spider-Man (Hulk has climbing, Spider-Man does not); web attachment relies on `e.aim.point` from the camera ray, so it cannot attach to arbitrary overhead geometry outside the crosshair; `webLine.geometry.computeBoundingSphere()` every frame is wasteful for a 2-point line (`spider.ts:119`); no h7 hero trial exists (§8).

### 3.8 Hero completeness summary

| Hero | Model/Anim | Movement | Attacks | Ult | Progression | Verdict |
|---|---|---|---|---|---|---|
| Iron Man | Complete | Complete (flight) | Complete | Complete | Complete | Complete |
| Cap | Complete | Complete | Complete | Complete | Complete | Complete |
| Hulk | Complete | Complete | Complete | Complete | Complete | Complete |
| Thor | Complete | Complete | Complete | Complete | Complete | Complete |
| Hawkeye | Complete | Complete | Complete | Complete | Complete | Complete (HUD gap) |
| Widow | Complete | Complete | Complete | Complete | Complete | Complete (HUD gap) |
| Spider-Man | Complete | Partial (no wall-crawl) | Complete | Complete | Complete | Partial |

---

## 4. Combat System Assessment

**Core:** `Combat.hitEnemy`, `Combat.area`, `Combat.line` (`combat.ts:26-68`); `Projectiles` pool (`projectiles.ts:34-136`); `Engine.hitscan/updateAim` (`engine.ts:240-251, 411-422`).

### 4.1 What works
- Damage types (`physical/energy/electric/explosive/lightning`) feed an armor resistance table (`enemies.ts:21-26, 83`); robots take 2.2× electric, heavies resist physical 0.65.
- Crit roll (8% base, hero-specific via `mod('precision')` or forced `o.crit`), 1.8× multiplier, floating yellow damage text.
- Stagger, stun (robot ×1.3), lift/knockback scaled by enemy mass (`enemies.ts:108-134`).
- Boss shields absorb damage; electric damage is 4× effective against shields (`enemies.ts:115-119`).
- Building damage: every ability can pass `struct`; `City.damageBuilding` removes structural sections and collapses the building over ~1 s (`city.ts:506-529`).
- Target locking: T key locks nearest enemy within 90 m / 0.8 dot; Iron Man multi-lock; line-of-sight validated periodically.
- Projectiles are pooled by kind with shared geometry; swept segment collision (`segDist`) avoids tunnelling.

### 4.2 Problems

| # | Issue | Severity | Evidence | Why it matters | Fix |
|---|---|---|---|---|---|
| 4.1 | `City.raycast()` tests **every car** at every 1 m step | **Critical** | `city.ts:146-166`, especially `163`: `for (const c of this.cars) if (...) return ...` | A 170 m aim ray at high preset = 170 × 200 = ~34,000 distance checks **per frame**, plus one per projectile (~90) and every hitscan shot. This is the single largest CPU hotspot. | Add a spatial hash for cars (same `ck()` grid used for boxes/props); query only cells crossed by the segment. |
| 4.2 | Hitscan uses enemy sphere of `radius + 0.1` around `center()` | **Medium** | `engine.ts:243-245`, `enemies.ts:97` | Enemies are ~1.8–2.4 m tall but `radius` is ~0.55–0.85; head/high-body shots silently miss. `updateAim` compensates with a generous `+ t*0.012`, but `hitscan` does not — aiming and actual hit detection disagree. | Use a capsule test (vertical segment from `pos.y` to `pos.y+height`) for both hitscan and aim. |
| 4.3 | Muzzle → camera-ray parallax | **Low** | `engine.ts:411-422` aims from camera; `bridge-mcp`-style hand muzzles used in `shoot()`/`firePistol()` etc. | At close range the crosshair and projectile origin diverge; shots can hit cover the camera sees past. | Fire from camera ray but lerp to muzzle visually, or reconcile with a two-stage ray. |
| 4.4 | Undocumented stagger/stun overwrite | **Low** | `enemies.ts:128-130` always takes `Math.max`, so multiple stuns never stack — correct, but `stagger` can be reset by `windup = 0` even when `st < o.stagger` | Minor inconsistency between animation and state. | Explicitly document or gate on `st > this.stagger`. |
| 4.5 | `struct` values are enormous relative to building HP in late-game builds | **Medium** | `ground.ts:271` uses `struct: 700 * struct * this.destroy`; `bosses.ts:223` uses `struct: 300`; `city.ts:506-512` loses one section per 20% HP | A single Hulk clap or boss slam can collapse a tower instantly, undermining destruction progression. | Normalize structural damage against `b.maxHp` and cap sections lost per event. |

**Balance observations:** Hero damage ranges from Iron Man 14/repulsor to Hulk 52/punch and Widow 17/laser at 0.13 s. With the level multiplier (`levelDmg`: +3.5%/level) and skill mods, late-game DPS exceeds boss HP (2,400–6,500) by an order of magnitude for sustained fire, so bosses die in seconds unless shields/stuns dominate. Enemy damage scaling is minimal: `1 + (avgLevel-1)*0.02` (`engine.ts:178`) — at level 20 enemies deal only ~38% more. **Verdict: unbalanced toward the player at high levels.**

---

## 5. Open-World Assessment

### 5.1 Generation and layout — **Complete**
- 16×16 grid of 90 m cells with 18 m roads (`config.ts:2-5`); buildings generated per district with deterministic per-cell RNG (`city.ts:175-230`), chunked instanced meshes for boxes/cylinders/details (`city.ts:283-316`), window emissive shader driven by `uNight` (`city.ts:341-364`).
- Districts: downtown, residential, industrial, military, financial, waterfront, underground (`config.ts:12-34`).

### 5.2 Destruction — **Partial**
- Per-building HP, five structural sections, collapse animation, debris, glass decals, chain reactions for cars and explosive barrels (`city.ts:457-529`).
- **Limitation:** destruction is purely visual/structural; the collision box shrinks in height only (`b.box.maxY = nh`), so rubble and partial walls do not exist as geometry or cover. Collapsed buildings leave a shortened box, not a ruin.

### 5.3 Interiors and accessibility — **Placeholder**
- Every building is a solid `Box` used directly as collision (`city.ts:84-96`). There are **no interiors**, doors or enterable shops. The only true interior is the hand-built underground facility (`city.ts:769-813`) reached by three hatches + one elevator; it contains corridors, a barracks and a boss arena.

### 5.4 Roads, bridges, water, landmarks — **Complete (visual)**
- Generated canvas road texture with lane markings (`city.ts:366-385`), animated water plane, coast, harbor area.
- Attractions (`city.ts:542-598`): mall with glowing atrium, concert arena with neon crown, stadium with floodlights, school, park fountain, airport with runway/terminal/hangars/control tower, Silver River with three bridges.
- 18 named surface landmarks + 3 underground landmarks; 49+ ambient enemy spawn points.

### 5.5 Traffic — **Partial**
- 210 cars, 7 kinds (`car/taxi/sports/bus/truck/moto/police`), but **all share one body/cabin/light geometry**; kinds differ only by color, speed and instance scale (`city.ts:632-647, 886-890`). A bus is a scaled sedan.
- Cars follow straight roads and wrap at the map edge; they stop for the player via `blockers` (`city.ts:869`), can tumble, explode and chain-detonate, and respawn when far away.
- **No lane changing, no intersections/turns, no traffic lights, no pedestrians avoiding cars** — traffic is a moving prop system, not traffic simulation.

### 5.6 Civilians — **Partial**
- 440 instanced capsule people walking along fixed sidewalk axes, panic flee, HP/death/respawn after 25 s (`city.ts:691-728, 895-930`).
- Important finding: civilian damage is applied redundantly (see §14.2) and `hurtCivilians()` only checks 2D distance plus `Math.abs(center.y) > 8`, so explosions high above ground still harm crowds below.

### 5.7 Collectibles and exploration — **Partial**
- 44 data cores (26 on rooftops, 18 on streets) with `c{i}` IDs, persisted in `collected`; discovery tracking for 18 landmarks and 7 districts with banners (`engine.ts:445-450`).
- No exploration rewards beyond +$30/+30 XP, no random world events except timed villain invasions and enemy encounters.

### 5.8 Day/night and weather — **Complete**
- Shader sky with sun disc and color ramps for day/dusk/night; stars, fog, moving shadow camera, rain shader with camera-relative tiling, random thunderstorms, lightning flashes and delayed thunder audio (`environment.ts:27-144`).
- Night boosts window emissives, lamp heads and neon glows; underground overrides all lighting.

### 5.9 Boundaries — **Partial**
- Player clamped to ±735 X/Z (surface) and an unbounded X when `x > 800` (underground) (`base.ts:220-223`); water is decorative (ground becomes -0.6 past `COAST_Z = 500`) — the player can walk on water.

**Verdict:** the world reads as a *living backdrop* — animated, populated and destructible — but lacks the systemic depth (interiors, traffic rules, navigation, consequences) of a true open-world city.

---

## 6. Enemy AI Assessment

### 6.1 Spectrum — **Complete for an arcade sandbox**
Six types (`enemies.ts:21-26`): Street Thug (55 HP, melee/ranged), Mercenary (90 HP, burst fire, cover, dodge), Soldier (130 HP, grenades, armor), Robot (200 HP, laser, explodes, electric weakness), Heavy Armor (560 HP, 14-round burst, grenades), Elite Enforcer (400 HP, deflect 0.35, dash, dodge).

**Perception:** distance + vision cone + line-of-sight through `city.clearFraction` at 0.2–0.3 s intervals; awareness ramps to alert, decays when unseen; last-known position drives investigation (`enemies.ts:149-177`). Crouch/stealth/cover/night/flying/sprinting all modify detection (`engine.ts:179-184`).

**States:** patrol → investigate → combat → cover / retreat / grabbed / thrown / dead. Ranged enemies keep a distance band, strafe, seek cover when hurt or blocked, throw telegraphed grenades, and dodge aimed attacks (`enemies.ts:231-305`). Melee enemies wind up attacks, dash, and flank.

**Squads:** groups alert each other within 40 m, `nearbyAlert`/`noise` propagate awareness, reinforcements spawn after 3.5 s (`enemies.ts:100-106, 432-473`).

**Streaming:** spawn points every ~50 m, groups spawn within 130 m / despawn beyond 300–420 m; ambient count bounded by preset; random encounters every 55–95 s (`enemies.ts:478-519`).

### 6.2 Weaknesses

| Issue | Severity | Evidence | Why | Fix |
|---|---|---|---|---|
| No difficulty scaling by player choice | **Medium** | `enemyDmgScale()` only scales by average hero level (`engine.ts:178`) | A level-20 player faces the same AI behaviour as level 1; only HP/damage of bosses is fixed. | Add difficulty presets affecting awareness speed, burst accuracy, HP and reinforcements. |
| Cover is purely positional | **Low** | `seekCover()` picks a point near a box and stands there (`enemies.ts:292-305`) | No crouch pose, no peeking; enemies can be shot while "in cover". | Tie `P.inCover`-equivalent crouch animation and line-of-sight to cover state. |
| Randomised decisions everywhere | **Low** | `Math.random() < dt * ...` in combat/cover/morale | Behaviour is unpredictable but not strategic; repeated fights feel samey. | Replace with decision cooldowns/utility scoring. |
| `root.traverse(o => o.castShadow = o.castShadow)` | **Low** | `enemies.ts:95` | No-op; dead code. | Remove. |
| Boss invulnerability is a `lastHitT` time hack | **Medium** | `bosses.ts:129` sets `lastHitT = time + 2.2`; `enemies.ts:111` checks `time - lastHitT < 0` | Works, but the intent is invisible and brittle if time is ever rewound/saved. | Add an explicit `invulnUntil` field. |

---

## 7. Boss System Assessment

**Complete and surprisingly deep.** Five bosses (`bosses.ts:15-62`): Colossus MK-I (3,600 HP, 3 phases, electricity weakness), Commander Kross (2,800, 3 phases), Dr. Voss (2,400, shield 700, electric shatters it), Nova Wraith (3,200, ranged/aggressive), The Overlord (6,500, 4 phases, non-stunnable).

- **Attack variety:** slam, volley, burst, beam, fan, grenades, dash, blink, pull, EMP, strikes and summon — selected by weight per phase (`bosses.ts:139-168, 182-279`).
- **Telegraphs:** ground circles via `fx.telegraph`, beam aim lines, dash paths, strike markers with staggered delays.
- **Phases:** at HP thresholds, 1.8 s phase state, shockwave/ground ring, banner, shield refresh, short damage immunity, knockback pulse.
- **Cinematic intro:** `Engine.startBossIntro()` (`engine.ts:253-257`) sets boss state, 3.6 s slow orbit camera, title card, boss audio, shake; `cinematicCam()` (`engine.ts:484-495`) orbits around the boss.
- **Arena:** only the underground facility has a purpose-built arena (`city.ts:792`). Roaming villain invasions spawn on a random street with a 5-enemy squad and arrival destruction (`engine.ts:289-313`), then periodic rampage strikes every 3–6 s.

**Gaps:** victory is a toast + cash + delayed explosions (`engine.ts:263-267`, `missions.ts:154`); defeat is the generic hero-down flow. No unique drops beyond `reward.item` strings shown in a toast, no boss-specific HUD mechanics beyond HP/phase, no arenas for the four surface bosses, and no boss music sting beyond `audio.setMode('boss')`.

---

## 8. Mission System Assessment

**Complete framework, 18 missions** (`missions.ts:165-243`):

| Chain | IDs | Content |
|---|---|---|
| Story | m1–m6, m8 | Gang hideout, hostage rescue, timed convoy, rooftop beacon collect, demolition derby, robot waves, generator sabotage |
| Boss | m7, m9–m12 | Colossus, Kross, Voss, Nova Wraith, Overlord (requires 2–5 completed missions) |
| Hero trials | h1–h6 | Iron Man rings, Cap shield drones, Hulk destruction, Thor lightning kills, Hawkeye arrow drones, Widow stealth takedowns |

- Objectives are genuinely connected to gameplay: `onKill` filters by mission ID and damage type, `onDestroy` counts real world destruction, `MTarget.hit()` gates drones by hero `only` (e.g. only Hawkeye arrows count), interactables handle hostages, marker/beacon updates run per frame.
- Timers fail missions; completion awards XP (other heroes get 30%), cash, SP and an item string; `requires` is "any N completed missions", not specific prerequisites.
- **Missing:** no **Spider-Man trial (h7)** despite him being a full hero; no failure restart prompt; no mission select map interaction (missions are started from a list in the Missions screen); no side missions, dynamic events tied to districts, or exploration rewards beyond data cores.

---

## 9. Visual Effects and Cinematics

**Convincing:** pooled typed-array particles with size/color fade (`fx.ts:9-68`), instanced debris with rotation/bounce (`fx.ts:70-129`), instanced lightning segments with jitter regeneration (`fx.ts:285-298, 367-389`), additive beams with core+glow cylinders (`fx.ts:264-282`), shockwave rings/spheres, scorch/crack decals, screen shake with distance attenuation, hitstop, floating damage text, flash lights (3 pooled point lights), full-screen flashes.

**Primitive/repetitive:** all explosions share the same fireball+ring+smoke recipe (`fx.ts:312-323`); all heroes use the same toon material family; buildings are box/cylinder instancing with shader windows; car "kinds" are rescaled boxes; lighting flashes are limited to three point lights, so large battles lose dynamic light variety.

**Cinematics:** hero ultimates get slow-motion (`cinematic()`), camera orbit + title card; boss intros get a dedicated orbit; `Engine.cineMode` distinguishes hero/boss (`engine.ts:252-257, 484-495`). This is a strong, lightweight cinematic system.

---

## 10. Audio Assessment

**Fully procedural WebAudio** (`audio.ts`): 30+ synthesized SFX — repulsors, bow, thwip, shield, hammer, lightning, thunder, explosions, footsteps, takedowns, mission stings, UI blips — with distance-based volume attenuation (`audio.ts:84-93`), global 35 ms voice throttling, compressor bus, wind/rain/city ambience, underground mute, and generative adaptive music (`off/explore/combat/boss`) on a 230 ms interval.

**Verdict: complete for a procedural indie sandbox, but not a full audio experience:**
- No stereo panning or `PannerNode` — "positional" audio is distance attenuation only.
- No voiced dialogue, no ambience variation by district, no real music tracks (the music is a repeating arpeggio generator).
- Hero-specific sounds exist for most abilities (thwip, laser, repulsor, bow, hammer), but the new Hawkeye sniper shares the generic `laser` sound and Widow's detonator shares `alert`/`explosion`.
- `setTimeout` thunder delays (`environment.ts:107`, `flyers.ts:295, 400`) are not tied to game time.

---

## 11. UI/UX Assessment

**Implemented screens** (`App.tsx:62-74`): HUD with minimap, crosshair variants, bars, cooldowns, toasts, boss bar, objective tracker; Main Menu with hero showcase and roster grid; Hero Select with live 3D preview; Skill Tree; Shop; Missions; World Map; Pause; Settings (sliders, rebindable keys, quality preset); Controls; Credits; Saves (4 slots + autosave).

**Strengths:** consistent design system (`index.css` cards/stat tiles/tabs/kbd chips), responsive layouts, pointer-lock hint, dark superhero identity, per-hero color coding.

**Usability gaps:**
- **No tutorial/onboarding.** The only guidance is a one-line "Click the game to capture the mouse" hint (`App.tsx:80`) and a 3.8 s intro banner. Controls are in a passive menu screen.
- HUD does not surface the new **L sniper** or **B detonator** state (`engine.ts:503-517`); Widow's `extra` text only knows about F-charges.
- No key hint on HUD for L/B, no cooldown indicator for the sniper/detonator.
- Rebinding cannot assign L or B (they are not in `Action`/`DEFAULT_KEYS`); they are hardcoded `rawHit` codes — a conscious trade-off but a UX inconsistency.
- Hero preview creates a **second WebGL context** and its own RAF loop (`portraits.ts:40-66`, `Screens.tsx:26`).
- Hook call inside JSX in `Pause` (`Screens2.tsx:107`) works but violates hook conventions and creates a hidden subscription.
- Settings quality labels are not explained (pixel ratio, shadow size, particle caps change silently).

---

## 12. Progression and Save System

**Progression (`store.ts`, `heroData.ts`):**
- Levels 1–20, `xpForLevel(lv) = 90 + lv*70`; each level grants +1 SP and full heal; `levelDmg` +3.5%/level, `levelHp` +4%/level.
- Per-hero trees (5–6 nodes, 1–3 ranks, branch labels) with unlock perks (`quickdraw`, `overload`, `reflect`, `thunderclap`, `overcharge`, `ghoststep`, `backflip`).
- Generic stats (HP/energy/damage/CD/move/ult) bought with cash; shop screen exposes them.
- Currency from kills, destruction, pickups, missions and villain defeats.

**Save (`save.ts`):**
- Versioned `SaveData`, FNV-style checksum wrapper, sanitization with clamps for every field, localStorage main + `.bak` backup mirrored to IndexedDB, 4 slots + autosave slot 0, `newestSlot()`.

**Defects:**
1. **Delete bug (High):** `deleteSlot()` removes only localStorage entries (`save.ts:130-132`), while `readSlotAsync()` falls back to IndexedDB (`save.ts:127-129`) and the Saves UI uses `readSlotAsync()` for LOAD (`Screens2.tsx:194`). A deleted save can be resurrected; slot metadata in the UI uses `readSlot()` and will disagree with what actually loads.
2. `rewards` strings are recorded but never consumed (no inventory/equipment).
3. `HeroSave` sanitization rebuilds perks from tree ranks (`save.ts:50`) — correct, but it silently discards any perk not present in the current tree version; acceptable for version 1.
4. No cloud sync, no corruption recovery UI beyond "Save is missing or corrupt".

---

## 13. Performance Assessment

### 13.1 Measured/derivable facts from code

| System | Cost driver | Setting |
|---|---|---|
| Renderer | `setPixelRatio(min(devicePixelRatio, preset.pixel) * dynScale)` | low 0.7 / medium 1 / high 1.5 (`engine.ts:91-99`) |
| Shadows | Directional light PCF, map 0 / 1024 / 2048, ortho size 45/60/85 | low / medium / high |
| Buildings | Chunked instanced boxes/cylinders/details, distance culled | `detail` 160/260/380, `far` 420/650/900 |
| Particles | 2 typed-array point systems + 1 instanced debris system | 900/1800/3000 particles, 100/200/320 debris |
| Cars | 210 allocated, `preset.traffic` 60/120/200 instanced, all updated every frame | — |
| Civilians | 440 allocated, `preset.civilians` 140/280/420 instanced, all updated every frame | — |
| Enemies | `preset.enemies` 14/22/30, distant ones updated at ~6.7 Hz | — |
| Projectiles | cap 90, swept collision + a raycast per projectile per frame | — |
| HUD / store | HUD written every 0.1 s; `playtime` store update every frame | — |
| Minimap | 190×190 canvas redraw ~16 Hz | — |

### 13.2 Critical hotspots

1. **`City.raycast()` car loop** (§14.1) — up to ~34,000 distance checks for one aim ray at high preset, multiplied by projectiles and hitscan. **This dominates CPU in combat.**
2. **Per-frame allocations:** `Environment.update()` clones 15 `THREE.Color` objects and a `Vector3` every frame (`environment.ts:93-96, 113`); `City.updateCivs()` creates `new THREE.Vector3(0,1,0)` inside the civilian loop (`city.ts:910, 924`); `Projectiles.update()` copies `[...this.list]` every frame (`projectiles.ts:93`); `Overlay.update()` allocates a `Set` and waypoint clones (`overlay.ts:64, 83`); `EnemyManager.incoming()` clones two vectors per projectile (`enemies.ts:429`). At 60 FPS these create steady GC pressure.
3. **Full particle buffer uploads:** `Particles.update()` sets `position/color/size` `needsUpdate = true` for all 3,000 particles every frame (`fx.ts:65-67`) — ~100 kB/frame of buffer traffic at high quality.
4. **All cars/civilians update regardless of distance** (`city.ts:860-930`) — even off-screen ones compose matrices and upload full instance buffers.
5. **Second WebGL context** for hero previews (`portraits.ts:43`) doubles GPU context overhead on the hero-select screen.
6. **Adaptive quality never recovers** (§14.5) — a single transient stall permanently lowers resolution for the session.

### 13.3 Device guidance (code-based, not benchmarked)

- **Low-end / integrated GPU:** use `low`, disable shadows (already), expect 60 FPS only if the city raycast hotspot is fixed; 140 civilians and 60 cars are manageable once allocations are removed.
- **Mid-range:** `medium` is the intended default; 1,024 shadow map + 1,800 particles is reasonable, but combat with many projectiles will degrade without the car spatial index.
- **High-end:** `high` with 2,048 shadows and 3,000 particles should hold 60 FPS on a discrete GPU; draw calls are low thanks to instancing, so GPU is mainly fill-rate/shadow bound.

**Unverified:** actual FPS numbers, memory growth over long sessions, and browser-specific WebGL behaviour were not measured (per instructions: no stress tests).

---

## 14. Bugs and Technical Debt

### 14.1 [Critical] City raycast is O(steps × all cars)
- **Files/systems:** `src/game/world/city.ts:146-166` (`raycast`), called by `engine.ts:247, 414`, `projectiles.ts:126`, `spider.ts:363`, `flyers.ts:172`, `bosses.ts:242`, `ground.ts:152`.
- **Evidence:** `for (const c of this.cars) if (c.mode !== 'held' && c.pos.distanceToSquared(p) < 5.5) return ...` executed at every `step` (default 1 m) up to `maxD` (up to 220 m for the Hawkeye sniper).
- **Why:** at high preset 200 cars × 170 steps ≈ 34k checks per aim ray, per frame, plus per-projectile rays. This is the main reason combat can drop frames.
- **Fix:** add a car grid keyed by the same `CELLG` hashing used for boxes/props; query only cells intersecting the ray segment, and add a far-plane early-out.

### 14.2 [High] Civilian damage applied 2–4 times per blast
- **Files/systems:** `combat.ts:35, 48, 55-56`; `city.ts:502-503`.
- **Evidence:** `Combat.area()` calls `city.damageArea()` (which internally calls `hurtCivilians()` at `city.ts:503`) **and** calls `city.hurtCivilians()` itself at `combat.ts:56` **and** calls `hitEnemy()` for each enemy in radius (which calls `hurtCivilians()` at `combat.ts:35`). Heroes such as Hulk call `combat.area()` plus additional damage paths.
- **Why:** a single Hulk clap or villain rampage can kill hundreds of civilians instantly; the "CIVILIAN DOWN" toast is throttled to 5 s (`engine.ts:72`), hiding the scale of the problem. It also wastes CPU iterating 440 civilians multiple times.
- **Fix:** make `hurtCivilians()` idempotent per damage event (event ID / per-frame set), and remove the redundant call from either `Combat.area` or `City.damageArea`.

### 14.3 [High] Gameplay timing uses wall-clock `setTimeout`
- **Files/systems:** `flyers.ts:110-114, 211-217, 295, 400`; `ground.ts:379`; `bosses.ts:154, 227-228`; `enemies.ts:465-473`; `environment.ts:107`; `store.ts:144, 149, 154, 157`.
- **Evidence:** Iron Man missiles and Overdrive explosions, Hulk clap rings, Thor thunder delays, boss burst/volley fire and victory explosions, reinforcements, environmental thunder and UI toast expiry all use `setTimeout`.
- **Why:** these callbacks ignore pause and `timeScale`. Slow-motion Sniper Focus or cinematics do not slow incoming boss bullets; queued missiles can land after hero switch; some are only partially guarded by `e.disposed` / `e.heroId` checks. It also complicates save/restart determinism.
- **Fix:** route all gameplay delays through the existing `defer(t, fn)` queues (`Hero.later`, `EnemyManager` timers, boss `bs.strikes`) which already tick with scaled `dt`. Keep `setTimeout` only for UI toasts.

### 14.4 [High] Save deletion does not clear the IndexedDB mirror
- **Files/systems:** `save.ts:95-132`, `ui/Screens2.tsx:194, 209`.
- **Evidence:** `writeSlot()` calls `idbPut()` (`save.ts:119`); `readSlotAsync()` falls back to `unwrap(await idbGet(slot))` (`save.ts:128`); `deleteSlot()` only calls `localStorage.removeItem()` (`save.ts:130-132`).
- **Why:** after DELETE, LOAD can restore the old save from IndexedDB. Slot cards (using sync `readSlot`) show an empty slot while the game loads an old hero — confusing and a data-integrity bug.
- **Fix:** make `deleteSlot` async, delete the IndexedDB key and `.bak`, await it in the UI handler; invalidate in-memory `useGame` state if the deleted slot was loaded.

### 14.5 [High] Adaptive quality degrades permanently
- **Files/systems:** `engine.ts:330-337`, `engine.ts:91-99`.
- **Evidence:** `adaptQuality()` decrements `dynScale` and quality but never raises them back; `dynScale` is only initialized once (`engine.ts:48`).
- **Why:** a spike (e.g. during city build or a large explosion) causes a permanent resolution drop for the whole session, even when FPS recovers.
- **Fix:** track sustained high FPS with hysteresis (e.g. 10 s above 55 FPS) and step `dynScale`/quality back up; expose the adaptive state in settings.

### 14.6 [Medium] New abilities are invisible to the HUD
- **Files/systems:** `engine.ts:503-517`, `archers.ts:38-55, 195-198`.
- **Evidence:** `active` array for Hawkeye reads `hero.sniperT > 0` (Q focus) but not `hero.sniperMode`; `extra` for Widow reads only `hero.charges.length`. `mode` has no `SNIPER MODE` / `DETONATOR ARMED` states.
- **Why:** players cannot tell if L toggled on or whether a B-detonator is planted/ready; ability cooldown tiles still show Q/R/etc. only.
- **Fix:** add `sniperMode` and `detonators.length`/`detCd` to the Hud interface and `pushHud()`; add `SNIPER MODE` and `DETONATOR (N)` to `mode`/`extra`.

### 14.7 [Medium] `rawHit` bypasses cinematic/input locks
- **Files/systems:** `input.ts:60`, `base.ts:129`, `archers.ts:41, 195`.
- **Evidence:** `Hero.hit()` returns false when `this.locked`, but Hawkeye's L and Widow's B call `e.input.rawHit('KeyL'/'KeyB')` directly.
- **Why:** pressing L/B during a boss intro or locked cinematic toggles abilities unexpectedly.
- **Fix:** gate raw hits with `if (!e.cineT && !e.inputLocked)`.

### 14.8 [Medium] Per-frame allocation churn
- **Files/systems:** `environment.ts:93-96, 113`; `city.ts:910, 924`; `projectiles.ts:93`; `overlay.ts:64, 83`; `enemies.ts:429`.
- **Evidence:** `.clone()` on colors/vectors inside the frame loop; `[...list]` copies; `new Set` per overlay update.
- **Why:** steady GC pressure → frame-time spikes, especially on low-end devices.
- **Fix:** hoist scratch `THREE.Color`/`Vector3` instances to module scope; iterate with index/reverse loops or reusable arrays; reuse a persistent Set and clear it.

### 14.9 [Medium] No Spider-Man hero trial
- **Files/systems:** `missions.ts:221-242` (h1–h6 only), `heroData.ts:117-137`.
- **Evidence:** six trial missions exist for six heroes; `HERO_IDS` contains seven.
- **Why:** the newest hero has no progression content tied to his unique mechanics (web swing).
- **Fix:** add `h7` (web-swing ring gauntlet or web-trap takedowns) using existing `droneRing`/`wp` helpers.

### 14.10 [Medium] Cars are cosmetic variants of one mesh
- **Files/systems:** `city.ts:632-647, 886-890`.
- **Evidence:** one `bodyGeo`/`cabinGeo`, per-kind `dims` array scales instances.
- **Why:** "bus", "truck" and "moto" read as scaled sedans; reduces world credibility.
- **Fix:** add 3–4 instanced geometry sets (sedan, bus, truck, moto) and route `kind` to a mesh set; keeps draw calls low.

### 14.11 [Medium] Boss invulnerability implemented as a negative-time sentinel
- **Files/systems:** `bosses.ts:129`, `enemies.ts:111`.
- **Evidence:** `en.lastHitT = eng.time + 2.2`; `if (this.boss && eng.time - this.lastHitT < 0) mult = 0;`.
- **Why:** obscure, fragile coupling; no visual feedback that the boss is immune during a phase change.
- **Fix:** `en.invulnUntil = eng.time + 2.2`, check explicitly, and show a "PHASE SHIFT — INVULNERABLE" label.

### 14.12 [Low] Dead/meaningless code and disabled strictness
- **Files/systems:** many — `void X;` statements in ~30 files, `tsconfig.json:26-27` disables `noUnusedLocals`/`noUnusedParameters`.
- **Examples:** `fx.ts:278` self-assigning material; `ground.ts:393` `*0` then overwrite; `flyers.ts:208` redundant arithmetic; `enemies.ts:95` no-op traverse; `archers.ts:77-79` `void spawn` and `R.pt.y = R.pt.y`; `city.ts:931-935` unused `got` parameter; `engine.ts:535` `void HEROES`.
- **Why:** unused variables and stale logic accumulate; static analysis cannot help.
- **Fix:** enable `noUnusedLocals`/`noUnusedParameters` in a branch, remove dead statements, then re-enable strict checks.

### 14.13 [Low] Resource disposal is incomplete
- **Files/systems:** `city.ts:952` (geometry only), `model.ts:5-9` (module-level gradient texture never disposed), `save.ts:119` (fire-and-forget IDB write).
- **Why:** not fatal for a single-engine page, but hot-reload/embedded use would leak GPU resources; IDB writes can be lost on unload.
- **Fix:** dispose materials/textures in `City.dispose()`, dispose `GRAD`, await or queue IDB writes with a `beforeunload` flush.

### 14.14 [Low] Hook call inside JSX
- **Files/systems:** `ui/Screens2.tsx:107`.
- **Evidence:** `useUI((s) => s.portraits)` inside the render JSX of `Pause`.
- **Why:** technically legal (unconditional) but hides a subscription and violates lint conventions.
- **Fix:** hoist `const portraits = useUI(s => s.portraits)` to the top of `Pause`.

### 14.15 [Unverified] Runtime behaviour
No browser session was instrumented; FPS, long-session memory, pointer-lock edge cases, save corruption recovery and actual feel of web swinging were not verified. All "works" claims above mean "implemented and wired in source".

---

## 15. Incomplete and Placeholder Features

| Feature | Status | Evidence |
|---|---|---|
| Building interiors / enterable shops | **Placeholder** | All buildings are solid boxes (`city.ts:84-96`); only the underground base has rooms |
| Vehicle variety | **Placeholder** | 7 kinds, one shared mesh scaled (`city.ts:632-647, 886-890`) |
| Traffic rules / intersections / lights | **Placeholder** | Straight-line wrapped movement (`city.ts:867-872`) |
| Wall-crawl for Spider-Man | **Missing** | `spider.ts` has no wall/climb logic; Hulk has climbing (`ground.ts:294-299`) |
| Spider-Man hero trial | **Missing** | `missions.ts` h1–h6 only |
| Tutorial / guided onboarding | **Missing** | Only a click hint (`App.tsx:80`) and controls screen |
| Inventory from `reward.item` | **Placeholder** | String stored and toasted, never consumed (`missions.ts:126, 129`) |
| Boss victory/defeat sequences | **Partial** | Toast, cash, delayed explosions (`engine.ts:263-267`, `missions.ts:154`); no unique scenes |
| Difficulty settings | **Missing** | Only quality/audio/camera settings (`config.ts:62-76`) |
| True positional audio | **Partial** | Distance attenuation only (`audio.ts:86-89`) |
| Rubble / persistent destruction geometry | **Placeholder** | Collapsed building becomes a shorter collision box (`city.ts:518`) |
| HUD support for L sniper / B detonator | **Missing** | `engine.ts:503-517` |

---

## 16. Missing Gameplay Systems

High-value systems absent from the current build:

1. **Superhero movement depth:** wall-running/crawling, ledge mantle, air dash, web-zipline between arbitrary surfaces, swing-relative camera easing.
2. **Combat depth:** dodge-parry windows for all heroes, enemy posture guard that must be broken, combo cancel into abilities, hit-reaction variety, finishers.
3. **Enemy scaling/director:** dynamic difficulty, spawn budgets by district threat, elite variants with new behaviours (shield bearers, snipers, jetpack troops).
4. **Boss encounters:** dedicated arenas with hazards, phase-intermission cinematics, destructible boss armor pieces, weak-point system.
5. **City events:** bank robberies, fires requiring rescue, car chases, riots, civilian hostage situations that spawn dynamically; district "control" states that change spawns.
6. **Exploration:** interiors (shops, apartments, subway), rooftop traversal reward loops, collectible sets with unlocks, photo-op / landmark rewards.
7. **Progression:** equipment or gadget inventory consuming `rewards`, hero-specific prestige, mission replay with score/grades, difficulty-linked rewards.
8. **Persistence quality:** quick-resume of last position/mission state, cloud/export-import, save version migration.
9. **Accessibility:** remap L/B and mouse buttons, colorblind indicators, reduced motion/shake, subtitle-style objective prompts.
10. **Onboarding:** staged tutorial teaching movement → swing → combat → hero switch → mission start.

---

## 17. Recommended Improvements

For each: **Impact / Complexity / Performance risk / Dependencies / Priority**.

### 17.1 Car spatial index for raycasts
- **Impact:** High — removes the dominant CPU hotspot; combat and aiming become consistently smooth.
- **Complexity:** Low/Medium — reuse `CELLG` grid pattern from `boxes`/`props`.
- **Perf risk:** Very low (reduces work).
- **Dependencies:** `City.raycast`, `Projectiles.update`, hero hitscan paths.
- **Priority:** **P0**

### 17.2 Dedupe civilian damage + event-based damage log
- **Impact:** High — makes destruction readable, prevents mass civilian wipes, saves CPU.
- **Complexity:** Low.
- **Perf risk:** Low.
- **Dependencies:** `Combat`, `City.hurtCivilians/damageArea`, UI toast throttling.
- **Priority:** **P0**

### 17.3 Replace gameplay `setTimeout` with game-time queues
- **Impact:** High — pause/slow-mo/hero switch become correct; deterministic combat.
- **Complexity:** Medium — several call sites already have `defer()` helpers to reuse.
- **Perf risk:** Low.
- **Dependencies:** Hero `later` arrays, boss state machine, `EnemyManager`, `Environment`.
- **Priority:** **P0**

### 17.4 Fix save deletion and adaptive quality recovery
- **Impact:** Medium/High — data integrity and stable visual quality.
- **Complexity:** Low.
- **Perf risk:** None.
- **Dependencies:** `save.ts`, `Screens2.tsx`, `engine.ts:adaptQuality`.
- **Priority:** **P0**

### 17.5 HUD support for L sniper / B detonator + hero trial h7
- **Impact:** Medium — the new abilities become discoverable; Spider-Man gets progression parity.
- **Complexity:** Low.
- **Perf risk:** None.
- **Dependencies:** `Hud` interface, `pushHud()`, `Hud.tsx`, `missions.ts` helpers.
- **Priority:** **P1**

### 17.6 Move scratch allocations out of the loop
- **Impact:** Medium — fewer GC spikes, better low-end performance.
- **Complexity:** Low/Medium.
- **Perf risk:** None.
- **Dependencies:** `environment.ts`, `city.ts`, `projectiles.ts`, `overlay.ts`, `enemies.ts`.
- **Priority:** **P1**

### 17.7 Body/capsule hit detection and aim reconciliation
- **Impact:** Medium — shots land where players aim.
- **Complexity:** Medium.
- **Perf risk:** Low.
- **Dependencies:** `Engine.hitscan/updateAim`, `Combat.line`, enemy capsule data.
- **Priority:** **P1**

### 17.8 Spider-Man wall-crawl + zipline
- **Impact:** High for hero identity — makes Spider-Man feel like Spider-Man.
- **Complexity:** Medium/High — needs surface detection via `city.resolve/boxes`, new pose in `Animator`, input rules.
- **Perf risk:** Low/Medium (extra queries only while climbing).
- **Dependencies:** `spider.ts`, `base.ts`, `model.ts` STYLE/poses, camera collision.
- **Priority:** **P1**

### 17.9 Vehicle geometry variants
- **Impact:** Medium — world credibility.
- **Complexity:** Medium (three extra instanced meshes + routing).
- **Perf risk:** Low (few extra draw calls).
- **Dependencies:** `City.buildTraffic/updateCars`.
- **Priority:** **P2**

### 17.10 Dynamic city events and district threat
- **Impact:** High for replayability.
- **Complexity:** Medium/High.
- **Perf risk:** Medium if unbounded; reuse existing spawn budgets.
- **Dependencies:** `MissionSystem` or a new event director, `City`, `EnemyManager`, UI markers.
- **Priority:** **P2**

### 17.11 Boss arenas and phase cinematics
- **Impact:** High for spectacle.
- **Complexity:** Medium.
- **Perf risk:** Low.
- **Dependencies:** `bosses.ts`, `engine.ts` cinematic camera, `City` geometry for surface arenas.
- **Priority:** **P2**

### 17.12 Tutorial and accessibility settings
- **Impact:** Medium — onboarding and inclusivity.
- **Complexity:** Low/Medium.
- **Perf risk:** None.
- **Dependencies:** UI screens, `Input.binds`, `Settings`.
- **Priority:** **P2**

---

## 18. Critical Issues That Must Be Fixed First

Ordered by risk to stability/player experience:

1. **P0 — `City.raycast()` car loop** (§14.1). Without this, high-quality combat is unplayable on mid-range hardware.
2. **P0 — Stacked civilian damage** (§14.2). Currently undermines the entire civilian system and wastes CPU.
3. **P0 — `setTimeout`-driven gameplay** (§14.3). Causes incorrect behaviour during slow-motion/pause/hero switching.
4. **P0 — Save deletion vs IndexedDB mirror** (§14.4). Data integrity issue visible to players.
5. **P0 — One-way adaptive downscaling** (§14.5). Permanently degrades visuals after a single stall.
6. **P1 — Missing HUD feedback for L/B abilities** (§14.6). Players cannot discover/verify the newest mechanics.
7. **P1 — `rawHit` bypassing locks** (§14.7). Small but easy to fix correctness bug.

None of these require architectural rewrites; all are localized changes.

---

## 19. Development Priority Roadmap

**Phase 0 — Stability & performance (1–2 weeks)**
- Car spatial index; civilian damage dedupe; game-time timers; save deletion fix; adaptive recovery; remove per-frame allocations.
- Add a minimal test harness (even a headless logic test for `validateSave`, `xpForLevel`, `Combat` math) — currently there are no tests.
- Re-enable `noUnusedLocals` gradually and remove `void X` workarounds.

**Phase 1 — Feel & parity (2–3 weeks)**
- HUD for sniper/detonator; capsule hit detection; Spider-Man wall-crawl; h7 trial; remappable L/B; tutorial prompts.
- Boss invulnerability refactor; difficulty presets; balance pass on late-game damage vs boss HP.

**Phase 2 — World depth (3–5 weeks)**
- Vehicle geometry variants; dynamic district events; boss surface arenas; enterable interiors (start with one shop/hideout); persistent rubble proxies.
- Positional audio (PannerNode), richer ambience, boss stingers.

**Phase 3 — Longevity (ongoing)**
- Mission grades/replay, inventory consuming `reward.item`, save export/import, accessibility (reduced shake, colorblind markers), optional physics ragdolls for deaths.

Each phase should end with `tsc --noEmit`, `npm run build`, and one **single-worker** browser smoke test (no stress loops).

---

# NEXT-GENERATION MARVEL OPEN-WORLD VISION

The existing engine already contains the hard parts: a working third-person camera with collision-aware framing, pooled FX, procedural character rigs with a pose animator, destructible instanced city chunks, squad AI with perception, and a flexible boss state machine. The evolution should therefore **extend, not replace**, this architecture.

**Movement as identity.** Make traversal the primary expression of each hero: Iron Man's boost should carve a visible contrail and trigger a speed FOV/audio swell; Hulk's leaps should deform the street on landing with persistent cracked decals; Spider-Man should gain wall-crawl, mantle and web-zip chains that feed momentum into the existing pendulum solver, with the camera easing into the swing arc. All of this can be layered onto `Hero.updateMovement()` and `Animator` poses without touching the renderer design.

**Combat that reads clearly.** Replace sphere hitscan with capsule tests, add guard/posture for heavies and bosses, and make every hit produce a meaningful reaction (stagger, guard spark, armor crack). Keep the existing `Combat.hitEnemy/area/line` as the single damage chokepoint so new mechanics remain cheap to add. Route all timed effects through scaled game time so slow-motion Sniper Focus and cinematics feel coherent.

**A city that reacts.** The procedural grid is a strong foundation: add a lightweight event director that spawns robberies, fires, chases and rescues into the existing `EnemyManager`/`MissionSystem`, and let district "threat" change ambient composition. Traffic should gain real variants and simple intersection behaviour; civilians should route around danger rather than only fleeing radially. Destruction should leave low-poly rubble colliders that become cover, turning the city into a changing battlefield.

**Bosses as set pieces.** Keep the five definitions and weighted attack tables, but stage them in purpose-built arenas with hazards and phase-transition cinematics, giving each boss one signature mechanic the player must learn (Voss's shield, Nova's blink, Overlord's summons). Reward mastery with the already-recorded `reward.item` strings turned into real, lightweight gadgets.

**Performance as a feature.** With the car grid, allocation hoisting, distance-gated updates and reversible adaptive resolution, the same code can scale from a 0.7× pixel-ratio integrated GPU to a 1.5× high-end rig. The instancing/pooling approach should remain the default for all new content: new vehicles, civilians, rubble and FX should be instanced and pooled, never individual `Mesh` allocations in the loop.

**Player experience.** A staged tutorial, remappable L/B keys, clear HUD states for every unique mode, accessibility options, mission grades and exportable saves would convert a systems-heavy sandbox into an approachable game — while preserving the custom Three.js engine, the single-file build, and the zero-external-asset pipeline that make this project distinctive.
