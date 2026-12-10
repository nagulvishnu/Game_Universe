import { describe, expect, it } from 'vitest';
import { Character } from '../character';
import { attractConfig } from '../modes';
import { Sim } from '../sim';
import { OUTFITS, RACKETS } from '../storage';

describe('3D Badminton Athlete & Isometric Racket Rig', () => {
  it('constructs articulated joints, woven racket strings, and animates lunge / jump-smash / win / lose', () => {
    const sim = new Sim(attractConfig('neon'));
    const ch = new Character();
    expect(ch.legL.children.length).toBeGreaterThan(0);
    expect(ch.shinL.children.length).toBeGreaterThan(0);
    expect(ch.foreR.children.length).toBeGreaterThan(0);
    expect(ch.racket.children.length).toBeGreaterThanOrEqual(6);

    for (let o = 0; o < OUTFITS.length; o++) {
      for (let r = 0; r < RACKETS.length; r++) {
        ch.setLook({ name: 'Pro', color: (o + r) % 8, outfit: o, racket: r, trail: 0 }, o);
      }
    }

    const p = sim.players[0];
    // Sprint stride
    p.vx = 2.4;
    p.vz = -3.8;
    ch.update(p, sim.shuttle, 1 / 60, 1.0);
    expect(Number.isFinite(ch.hips.position.y)).toBe(true);

    // Deep lunge
    p.lunge = true;
    ch.update(p, sim.shuttle, 1 / 60, 1.2);
    expect(ch.legR.rotation.x).toBeGreaterThan(0.8);
    p.lunge = false;

    // Airborne jump-smash scissor-kick
    p.grounded = false;
    p.y = 0.75;
    p.swing = {
      t: 0.14,
      dur: 0.34,
      contactT: 0.18,
      winStart: 0.08,
      winEnd: 0.24,
      anim: 'jump',
      key: 1,
      aimX: 0,
      superArmed: true,
      prevEval: null,
      done: false,
      lunge: false,
      shot: 'jumpSmash',
    };
    ch.update(p, sim.shuttle, 1 / 60, 1.5);
    expect(Number.isFinite(ch.wristR.rotation.x)).toBe(true);

    // Landing squash & celebrations
    p.grounded = true;
    p.y = 0;
    p.swing = null;
    p.mood = 'win';
    ch.update(p, sim.shuttle, 1 / 60, 2.0);
    p.mood = 'lose';
    ch.update(p, sim.shuttle, 1 / 60, 2.5);
    expect(Number.isFinite(ch.spine.rotation.x)).toBe(true);
  });
});
