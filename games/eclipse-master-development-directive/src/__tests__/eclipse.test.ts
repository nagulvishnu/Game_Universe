import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ASTRAL_LORE, CHARACTERS, CHAR_MAP } from '../story/characters';
import { ABILITIES } from '../ai/combat';
import { SCENES, estimateFilm, fastForward, missingPrereqs } from '../story/orchestrator';
import { buildRegistry } from '../production/registry';
import { film } from '../film/runtime';

describe('ECLIPSE v2.0.0 — Story Continuity, Characters & Astral Codex', () => {
  it('validates prerequisite continuity across every scene in Acts I–IV including a4_sanctum', () => {
    assert.ok(SCENES.some((s) => s.id === 'a4_sanctum' && s.act === 4));
    for (let i = 0; i < SCENES.length; i++) {
      const world = fastForward(SCENES, i);
      const missing = missingPrereqs(world, SCENES[i]);
      assert.deepEqual(missing, [], `Scene ${SCENES[i].id} has unsatisfied prereqs: ${missing.join(', ')}`);
    }
    const finalWorld = fastForward(SCENES, SCENES.length);
    assert.ok(finalWorld.facts.has('astral_oath_forged'));
    assert.ok(finalWorld.facts.has('sun_restored'));
    assert.ok(estimateFilm() > 600);
  });

  it('registers Astrid Solis, Astral Codex entries, new Bearer abilities, and asset registry', () => {
    assert.ok(CHAR_MAP.astrid);
    assert.equal(CHAR_MAP.astrid.tier, 'principal');
    assert.ok(ABILITIES.astral_lance);
    assert.ok(ABILITIES.veil_aegis);
    assert.ok(ABILITIES.eclipse_judgment);
    assert.equal(ASTRAL_LORE.length, 5);
    assert.ok(CHARACTERS.filter((c) => c.tier === 'principal').length >= 6);
    const reg = buildRegistry();
    assert.ok(reg.some((a) => a.id === 'char:astrid'));
    assert.ok(reg.some((a) => a.id === 'ability:eclipse_judgment'));
  });
});

describe('ECLIPSE v2.0.0 — Headless FilmRuntime, Combat & Bearer Director Powers', () => {
  it('simulates scene playback, Bearer interventions, camera steering, speed, and weather control', () => {
    const sanctumIdx = SCENES.findIndex((s) => s.id === 'a4_sanctum');
    assert.ok(sanctumIdx >= 0);
    film.jump(sanctumIdx, true);
    assert.equal(film.status, 'playing');
    assert.equal(film.agents.get('astrid')?.active, true);

    for (let step = 0; step < 30; step++) film.update(0.05);

    const beforeInterventions = film.interventions;
    film.triggerBearerPower('solar');
    assert.equal(film.interventions, beforeInterventions + 1);
    assert.ok(film.fx.length >= 2);
    assert.ok(film.powerCd > 0);

    film.setSpeed(1.5);
    assert.equal(film.userSpeed, 1.5);

    film.setCameraMode('close');
    assert.equal(film.cameraMode, 'close');
    assert.equal(film.shot.k, 'close');
    film.setCameraMode('auto');

    const prevWeather = film.env.weather;
    film.cycleWeather();
    assert.notEqual(film.env.weather, prevWeather);
    film.pause();
    assert.equal(film.status, 'paused');
  });
});
