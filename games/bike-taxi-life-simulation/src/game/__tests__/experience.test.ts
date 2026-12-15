import { describe, expect, it } from 'vitest';
import { CHAPTERS, CONTRACTS, PEOPLE } from '../experienceData';
import { newGameState } from '../state';
import { migrate } from '../persistence';
import { BADGES, checkBadges, cleanLook, contactPosition, discover, normalizeExperience, rewardJourney, startJourneyJob, talkTo } from '../logic/experience';
import { arriveAtPickup, boardPassenger, cancelPersonalRide, completePersonalRide } from '../logic/rides';
import { collideLots, computeRoute, poiById } from '../world/city';
import { CHENNAI_LANDMARKS } from '../world/chennai';
import { bindKey, canonicalKey, gamepadKeys } from '../controls';
import { soundscape } from '../localAmbience';
import { buildNeighborhoodStreets } from '../../scene/neighborhoodGeometry';
import * as THREE from 'three';

function finish(s: ReturnType<typeof newGameState>) {
  const r = s.rides.find((r) => r.id === s.activeRideId)!;
  arriveAtPickup(s); s.time += 1; expect(boardPassenger(s)).toBe(true);
  return completePersonalRide(s, { distanceM: r.routeMeters, elapsedSec: r.routeMeters / 12, collisions: 0, hardEvents: 0, speedingSec: 0 })!;
}
describe('Chennai journey progression', () => {
  it('plays all eight chapters through real fare settlement to the ending', () => {
    const s = newGameState(40); let grants = 0, fares = 0;
    const wallet = s.wallet;
    expect(startJourneyJob(s, CHAPTERS[1].id).ok).toBe(false);
    for (const j of CHAPTERS) {
      const r = startJourneyJob(s, j.id); expect(r.ok, j.id).toBe(true); expect(r.ride!.routeMeters).toBeGreaterThan(0);
      expect(startJourneyJob(s, j.id).ok).toBe(false);
      const result = finish(s); fares += result.final!.total; grants += j.bonus;
      const paid = s.wallet; rewardJourney(s, result); expect(s.wallet).toBe(paid);
      expect(startJourneyJob(s, j.id).ok).toBe(false);
    }
    expect(s.wallet).toBe(wallet + fares + grants);
    expect(s.experience.chapters).toEqual(CHAPTERS.map((j) => j.id));
    expect(s.experience.badges).toContain('story'); expect(s.activeRideId).toBeNull();
    expect(s.ledger.filter((l) => l.category === 'journey-bonus')).toHaveLength(8);
    expect(s.company).toBeNull(); // no registration, employee or savings side effects
    expect(s.savings).toBe(0);
  });
  it('completes all landmark contracts, blocks same-day repeats and unlocks tomorrow', () => {
    const s = newGameState(41);
    for (const j of CONTRACTS) {
      expect(startJourneyJob(s, j.id).ok, j.id).toBe(true); finish(s);
      expect(startJourneyJob(s, j.id).ok).toBe(false);
    }
    expect(s.experience.chapters).toHaveLength(0);
    s.time += 1440; expect(startJourneyJob(s, CONTRACTS[0].id).ok).toBe(true);
  });
  it('allows cancelled pickups to retry without paying a grant or skipping chapters', () => {
    const s = newGameState(42), wallet = s.wallet;
    startJourneyJob(s, CHAPTERS[0].id); cancelPersonalRide(s);
    expect(s.wallet).toBe(wallet); expect(s.experience.chapters).toHaveLength(0);
    expect(startJourneyJob(s, CHAPTERS[0].id).ok).toBe(true);
    arriveAtPickup(s); s.time += 1; boardPassenger(s); cancelPersonalRide(s);
    expect(s.activeRideId).not.toBeNull();
  });
  it('validates every authored pickup, destination, NPC and route', () => {
    const jobs = [...CHAPTERS, ...CONTRACTS];
    expect(new Set(jobs.map((j) => j.id)).size).toBe(jobs.length);
    for (const j of jobs) {
      const p = poiById.get(j.pickup)!, d = poiById.get(j.dest)!;
      expect(p, j.pickup).toBeDefined(); expect(d, j.dest).toBeDefined(); expect(p.id).not.toBe(d.id);
      expect(PEOPLE.some((p) => p.id === j.npc)).toBe(true);
      const route = computeRoute(p.x, p.z, d.x, d.z);
      expect(route.meters).toBeGreaterThan(0); expect(route.pts.flat().every(Number.isFinite)).toBe(true);
    }
  });
  it('rejects unknown jobs, no-bike starts and competing customer bookings', () => {
    const s = newGameState(44);
    expect(startJourneyJob(s, 'not-a-job').ok).toBe(false);
    s.myBooking = 'customer'; expect(startJourneyJob(s, CHAPTERS[0].id).ok).toBe(false);
    s.myBooking = null; s.bikes = []; expect(startJourneyJob(s, CHAPTERS[0].id).ok).toBe(false);
  });
  it('caps finished ride history during long contract play', () => {
    const s = newGameState(45);
    for (let i = 0; i < 180; i++) { s.time += 1440; startJourneyJob(s, CONTRACTS[0].id); finish(s); }
    expect(s.rides.length).toBeLessThanOrEqual(160);
  });
});
describe('save migration, discovery and relationships', () => {
  it('migrates a version 3 save without resetting finances, bikes or an active ride', () => {
    const s = newGameState(46); startJourneyJob(s, CHAPTERS[0].id); s.wallet = 12345; s.savings = 8000;
    const raw = JSON.parse(JSON.stringify(s)); raw.version = 3; delete raw.experience;
    const migrated = migrate(raw)!;
    expect(migrated.version).toBe(4); expect(migrated.wallet).toBe(12345); expect(migrated.savings).toBe(8000);
    expect(migrated.bikes).toEqual(s.bikes); expect(migrated.activeRideId).toBe(s.activeRideId);
    expect(migrated.experience.chapters).toEqual([]);
  });
  it('round-trips active story jobs, looks, options and earned chapters', () => {
    const s = newGameState(47); startJourneyJob(s, CHAPTERS[0].id); finish(s); startJourneyJob(s, CHAPTERS[1].id);
    s.experience.look.shirt = '#1f8b7a'; s.experience.options.bindings.KeyE = 'KeyR';
    const m = migrate(JSON.parse(JSON.stringify(s)))!;
    expect(m.experience).toEqual(s.experience); expect(m.rides[0].journeyJob).toBe(CHAPTERS[1].id);
    finish(m); expect(m.experience.chapters).toHaveLength(2);
  });
  it('normalizes invalid cosmetic and accessibility values safely', () => {
    const e = normalizeExperience({ look: null, options: { textScale: Infinity, ambience: -3, bindings: { KeyE: 'Escape', KeyH: 'KeyR' } }, trust: { meena: 500 } });
    expect(e.look).toEqual(cleanLook()); expect(e.options.textScale).toBe(1); expect(e.options.ambience).toBe(0);
    expect(e.options.bindings).toEqual({ KeyH: 'KeyR' }); expect(e.trust.meena).toBe(100);
    expect(normalizeExperience(null).chapters).toEqual([]);
  });
  it('keeps all recurring contacts on reachable sidewalks, outside colliders', () => {
    for (const n of PEOPLE) {
      const p = contactPosition(n.id)!;
      expect(p).toBeTruthy(); expect(collideLots(p.x, p.z, 0.4), n.id).toBeNull();
      const s = newGameState(51); s.player.x = p.x; s.player.z = p.z;
      expect(talkTo(s, n.id, 1).ok, n.id).toBe(true);
    }
  });
  it('counts a landmark discovery only once and unlocks the explorer milestone', () => {
    const s = newGameState(48);
    for (const landmark of CHENNAI_LANDMARKS) { const p = poiById.get(landmark.id)!; discover(s, p.x, p.z); discover(s, p.x, p.z); }
    expect(s.experience.visits).toHaveLength(10); expect(s.experience.badges).toContain('explorer');
    const count = s.notifications.length; checkBadges(s); expect(s.notifications).toHaveLength(count);
  });
  it('requires face-to-face conversation, caps trust and prevents same-day trust farming', () => {
    const s = newGameState(49), n = PEOPLE[0], p = poiById.get(n.poi)!;
    expect(talkTo(s, n.id, 0).ok).toBe(false);
    s.player.x = p.x; s.player.z = p.z + 2.5;
    expect(talkTo(s, n.id, 0).ok).toBe(true); expect(s.experience.trust[n.id]).toBe(5);
    talkTo(s, n.id, 0); expect(s.experience.trust[n.id]).toBe(5);
    s.player.onBike = true; expect(talkTo(s, n.id, 0).ok).toBe(false); s.player.onBike = false;
    for (let i = 0; i < 30; i++) { s.time += 1440; talkTo(s, n.id, 0); }
    expect(s.experience.trust[n.id]).toBe(100); expect(s.experience.badges).toContain('friend');
    expect(BADGES).toHaveLength(8);
  });
});
describe('controls and neighborhood detail', () => {
  it('maps rebound keys, releases the old key and preserves arrow alternatives', () => {
    expect(canonicalKey('KeyR', { KeyE: 'KeyR' })).toBe('KeyE'); expect(canonicalKey('KeyE', { KeyE: 'KeyR' })).toBe('');
    expect(canonicalKey('ArrowUp', { KeyW: 'KeyI' })).toBe('ArrowUp');
    expect(bindKey({}, 'KeyE', 'KeyW')).toMatch(/already/); expect(bindKey({}, 'KeyE', 'KeyF')).toMatch(/reserved/);
    expect(bindKey({}, 'KeyE', 'KeyR')).toBeNull();
  });
  it('uses standard gamepad buttons and a stick dead zone', () => {
    const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
    expect(gamepadKeys({ axes: [0.1, -0.1], buttons })).toEqual([]);
    buttons[0].pressed = true; buttons[7].pressed = true;
    expect(gamepadKeys({ axes: [-0.7, 0], buttons })).toEqual(['KeyA', 'KeyW', 'KeyE']);
    buttons.forEach((b) => { b.pressed = false; }); expect(gamepadKeys({ axes: [], buttons })).toEqual([]);
  });
  it('selects local soundscapes at gardens, temples, sea and transit hubs', () => {
    const s = newGameState(50);
    for (const [id, kind] of [['park-adyar', 'garden'], ['temple-mylapore', 'temple'], ['beach', 'sea'], ['airport', 'transit']]) {
      const p = poiById.get(id)!; expect(soundscape(s, p.x, p.z).kind, id).toBe(kind);
    }
  });
  it('batches neighborhood pavement geometry into a bounded number of draw calls', () => {
    const root = buildNeighborhoodStreets(); expect(root.children.length).toBeLessThan(20); expect(root.children.length).toBeGreaterThan(5);
    root.traverse((obj) => { if (obj instanceof THREE.Mesh) { expect(Array.from(obj.geometry.attributes.position.array).every(Number.isFinite)).toBe(true); obj.geometry.dispose(); (obj.material as THREE.Material).dispose(); } });
  });
});
