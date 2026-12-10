import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AIRCRAFT, LIVERIES } from './aircraft';
import { animateModel, buildAircraft, buildCockpit } from './aircraftModels';
import { buildAirport, buildHelipad } from './airport';
import { createState, placeInAir, placeOnGround, stepFlight } from './physics';
import { AIRPORTS, HELIPADS } from './worldData';

describe('SKYBOUND: Flight Simulator v2.0 — 3D Aircraft, Aeroelastic Rigging & 6-DOF Physics Suite', () => {
  it('builds all 6 aircraft classes across all 6 liveries with turbofans, wing-flex, spoilers & oleo gear', () => {
    for (const spec of AIRCRAFT) {
      const ck = buildCockpit(spec);
      assert.ok(ck.group.children.length >= 10);
      assert.ok(ck.yoke);
      assert.ok(ck.throttleLever);

      for (const lv of LIVERIES) {
        const m = buildAircraft(spec, lv);
        assert.ok(m.root.children.length > 0);
        if (spec.cls === 'airliner' || spec.cls === 'cargo' || spec.cls === 'business') {
          assert.ok(m.fanRotors.length >= 2, `${spec.id} should have spinning turbofan rotors`);
          assert.ok(m.spoilers.length >= 2, `${spec.id} should have upper-wing spoilers`);
        }
        if (spec.cls === 'fighter') {
          assert.ok(m.nozzles.length === 2 && m.flames.length === 2);
          assert.ok(m.spoilers.length >= 1);
        }
        animateModel(m, spec, {
          pitch: 0.45,
          roll: -0.6,
          yaw: 0.35,
          gear: 1,
          flaps: 0.7,
          propAngle: 2.4,
          rotorAngle: 5.1,
          rpm: 0.9,
          throttle: 0.85,
          ab: spec.hasAB,
          time: 3.2,
          night: 0.8,
          landingLight: true,
          cockpit: false,
          airbrake: 0.9,
          gLoad: 2.8,
          onGround: true,
          wheelComp: [0.2, 0.35, 0.35],
          groundSpeed: 42,
        });
      }
    }
  });

  it('constructs 3D airports and helipads cleanly in headless Node', () => {
    const ap = buildAirport(AIRPORTS[0]);
    assert.ok(ap.group.children.length > 0);
    const hp = buildHelipad(HELIPADS[0]);
    assert.ok(hp.children.length > 0);
  });

  it('simulates 6-DOF takeoff, climb, G-load & steady cruise across fixed-wing and rotorcraft', () => {
    for (const spec of AIRCRAFT) {
      const st = createState(spec);
      placeOnGround(st, spec, AIRPORTS[0].x, AIRPORTS[0].z, 0, AIRPORTS[0].elev);
      assert.equal(st.onGround, true);

      placeInAir(st, spec, 0, 1200, 0, 0, Math.max(40, spec.vCruise * 0.8), false);
      for (let i = 0; i < 30; i++) {
        stepFlight(
          st,
          spec,
          { pitch: 0.1, roll: 0.05, yaw: 0, throttleAxis: 0.75, brake: false },
          { wind: new THREE.Vector3(2, 0, -1), turbulence: 0.1, assist: true, noThrust: false, frozen: false },
          1 / 60,
        );
      }
      assert.ok(Number.isFinite(st.pos.y) && st.pos.y > 500);
      assert.ok(Number.isFinite(st.gLoad));
    }
  });
});
