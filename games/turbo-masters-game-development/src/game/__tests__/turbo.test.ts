import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CARS, TRACKS, carById, derive, upgradeCost } from '../data';
import { Track, newProj } from '../track';
import { pitService } from '../support';

test('all seven circuits are finite closed drivable tracks with stable projection', () => {
  assert.equal(TRACKS.length, 7);
  assert.equal(new Set(TRACKS.map(t => t.id)).size, 7);
  for (const def of TRACKS) {
    const track = new Track(def);
    assert.ok(track.length > 500);
    assert.ok(track.N > 100);
    assert.ok(Number.isFinite(track.py[0]));
    const out = newProj();
    track.project(track.px[10], track.pz[10], 10, out);
    assert.ok(Math.abs(out.d) < 1);
  }
});

test('Ryusei equipment progression is finite and pit service stays bounded', () => {
  assert.equal(CARS.length, 13);
  const car = carById('ryusei'); assert.equal(car.engine, 'hybrid');
  const base = derive(car, [0,0,0,0,0,0,0]);
  const upgraded = derive(car, [5,5,5,5,5,5,5]);
  assert.ok(upgraded.topSpeed > base.topSpeed);
  assert.ok(upgraded.nitroCap > base.nitroCap);
  assert.ok(upgradeCost(4) > upgradeCost(0));
  assert.deepEqual(pitService(0.2, 95, 100), { damage: 0, nitro: 100 });
  assert.deepEqual(pitService(0.9, 10, 100), { damage: 0.4, nitro: 50 });
});
