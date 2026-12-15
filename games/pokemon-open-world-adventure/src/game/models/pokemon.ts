import * as THREE from 'three';
import { Rig, registry, mat, wingGeo, starGeo } from './builder.ts';

const side = (n: string, s: number) => n + (s < 0 ? 'L' : 'R');

// ============================================================ LIZARD (Charmander line)
interface Lz { k: number; col: string; belly: string; eye: string; snout: number; neck: number; horns: number; wing?: { span: number; chord: number; col: string; bone: string }; flame: { c1: string; c2: string; s: number }; spikes?: string; bulk: number; tail: number; claws?: boolean; h: number; shoulder?: number }
function lizard(o: Lz): Rig {
  const r = new Rig(); r.h = o.h; r.root.scale.setScalar(o.k);
  const b = o.bulk;
  r.j('body', 'root', 0, 0.52, 0);
  r.m('body', 'sphere', o.col, [0, 0, 0], [0.26 * b, 0.31, 0.23 * b]);
  r.m('body', 'sphere', o.belly, [0, -0.03, 0.11 * b + 0.04], [0.18 * b, 0.26, 0.14 * b]);
  r.m('body', 'sphere', o.col, [0, 0.18, 0.02], [0.2 * b, 0.14, 0.18 * b]);
  const hy = 0.31 + o.neck;
  if (o.neck > 0) r.limb('body', o.col, [0, 0.22, 0.03], [0, hy, 0.08 + o.neck * 0.4], 0.12 * b, 0.09 * b);
  r.j('head', 'body', 0, hy, 0.07 + o.neck * 0.4);
  r.m('head', 'sphere', o.col, [0, 0.02, 0], [0.21, 0.18, 0.2]);
  r.m('head', 'sphere', o.col, [0, -0.03, 0.17 * o.snout], [0.11, 0.085, 0.12 * o.snout]);
  r.m('head', 'sphere', o.belly, [0, -0.1, 0.14 * o.snout], [0.095, 0.035, 0.1 * o.snout]);
  r.m('head', 'sphere', '#1a1418', [0.045, -0.02, 0.16 + 0.13 * o.snout], [0.012, 0.012, 0.012]);
  r.m('head', 'sphere', '#1a1418', [-0.045, -0.02, 0.16 + 0.13 * o.snout], [0.012, 0.012, 0.012]);
  r.m('head', 'box', '#1a1418', [0, -0.045, 0.16 + 0.12 * o.snout], [0.055, 0.006, 0.01]);
  r.eye('head', 0.105, 0.07, 0.145, 0.06, o.eye); r.eye('head', -0.105, 0.07, 0.145, 0.06, o.eye);
  for (const s of [-1, 1]) r.m('head', 'sphere', '#ffffff', [s * 0.09, 0.085, 0.175], [0.016, 0.016, 0.012]);
  const hornC = o.horns >= 3 ? '#e8f0ff' : '#f2e6c8';
  if (o.horns === 1) r.m('head', 'cone', hornC, [0, 0.16, -0.12], [0.045, 0.16, 0.045], [-1.05, 0, 0]);
  if (o.horns === 2) for (const s of [-1, 1]) r.m('head', 'cone', hornC, [s * 0.08, 0.14, -0.14], [0.04, 0.18, 0.04], [-1.05, 0, s * 0.22]);
  if (o.horns === 3) for (const s of [-1, 1]) r.m('head', 'cone', hornC, [s * 0.1, 0.12, -0.05], [0.045, 0.24, 0.045], [-0.5, 0, s * 0.35]);
  if (o.horns === 4) for (const s of [-1, 1]) { r.m('head', 'cone', hornC, [s * 0.07, 0.16, -0.13], [0.045, 0.22, 0.045], [-1.0, 0, s * 0.15]); r.m('head', 'cone', hornC, [s * 0.13, 0.09, -0.02], [0.035, 0.16, 0.035], [0.2, 0, s * 1.1]); }
  for (const s of [-1, 1]) {
    const an = side('arm', s);
    r.j(an, 'body', s * 0.26 * b, 0.12, 0.07);
    r.m(an, 'sphere', o.col, [0, -0.02, 0], [0.055 * (o.shoulder ?? 1), 0.06, 0.055]);
    r.limb(an, o.col, [0, 0, 0], [s * 0.03, -0.2, 0.09], 0.06 * (o.shoulder ?? 1), 0.045);
    r.m(an, 'sphere', o.col, [s * 0.03, -0.22, 0.1], [0.07, 0.065, 0.07]);
    if (o.claws !== false) for (let i = -1; i <= 1; i++) r.m(an, 'cone', '#f6f0dc', [s * 0.03 + i * 0.03, -0.28, 0.14], [0.013, 0.05, 0.013], [0.45, 0, 0]);
    if (o.spikes) r.m(an, 'cone', o.spikes, [s * 0.07, -0.14, 0.02], [0.03, 0.12, 0.03], [0, 0, -s * 1.3]);
    const ln = side('leg', s);
    r.j(ln, 'body', s * 0.14 * b, -0.12, 0);
    r.m(ln, 'sphere', o.col, [0, -0.04, 0], [0.125 * b, 0.16, 0.135 * b]);
    r.limb(ln, o.col, [0, -0.1, 0.01], [0, -0.33, 0.03], 0.075 * b, 0.06);
    r.m(ln, 'sphere', o.col, [0, -0.33, 0.03], [0.065, 0.055, 0.07]);
    r.m(ln, 'box', o.belly, [0, -0.39, 0.09], [0.09, 0.03, 0.13]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'cone', '#f6f0dc', [i * 0.04, -0.38, 0.21], [0.013, 0.04, 0.013], [1.5, 0, 0]);
    if (o.wing) {
      const wn = side('wing', s);
      r.j(wn, 'body', s * 0.15, 0.24, -0.1);
      r.limb(wn, o.wing.bone, [0, 0, 0], [s * o.wing.span, 0, -0.03], 0.03, 0.02);
      r.limb(wn, o.wing.bone, [s * o.wing.span * 0.5, 0, -0.01], [s * o.wing.span * 0.82, 0, -o.wing.chord * 0.85], 0.02, 0.012);
      const m = new THREE.Mesh(wingGeo(o.wing.span, o.wing.chord, s as 1 | -1), mat(o.wing.col, { side: THREE.DoubleSide }));
      r.joints[wn].add(m);
    }
  }
  if (o.spikes) for (let i = 0; i < 3; i++) r.m('body', 'cone', o.spikes, [0, 0.24 - i * 0.14, -0.2 - i * 0.02], [0.04, 0.12, 0.04], [-1.2, 0, 0]);
  if (o.spikes) for (const s of [-1, 1]) r.m('body', 'cone', o.spikes, [s * 0.27, 0.22, 0], [0.04, 0.14, 0.04], [0, 0, -s * 0.9]);
  r.j('tail', 'body', 0, -0.16, -0.2 * b);
  r.m('tail', 'sphere', o.col, [0, 0, -0.1 * o.tail], [0.11 * b, 0.11 * b, 0.16 * o.tail]);
  r.j('tail2', 'tail', 0, 0, -0.22 * o.tail);
  r.m('tail2', 'sphere', o.col, [0, 0.01, -0.09 * o.tail], [0.08 * b, 0.08 * b, 0.15 * o.tail]);
  r.j('tail3', 'tail2', 0, 0.01, -0.2 * o.tail);
  r.m('tail3', 'sphere', o.col, [0, 0.02, -0.08 * o.tail], [0.055 * b, 0.055 * b, 0.13 * o.tail]);
  r.fire('tail3', 'flame', 0, 0.04, -0.2 * o.tail, o.flame.s, o.flame.c1, o.flame.c2);
  return r;
}
const orange = '#ff8a3a', cream = '#ffe8b0';
const FLAME = { c1: '#ff7a1a', c2: '#ffe45a' };
registry['charmander'] = () => ({ rig: lizard({ k: 0.82, h: 0.88, col: orange, belly: cream, eye: '#2f9ac0', snout: 0.85, neck: 0, horns: 0, flame: { c1: '#ff6a1a', c2: '#ffe45a', s: 0.14 }, bulk: 1.05, tail: 1.05, claws: true }), style: { tail: 1.5, bounce: 1.15 } });
registry['charmeleon'] = () => ({ rig: lizard({ k: 1.18, h: 1.28, col: '#e84a2c', belly: '#f6d89a', eye: '#4cc0ff', snout: 1.2, neck: 0.05, horns: 1, flame: { c1: '#ff5a12', c2: '#ffe45a', s: 0.18 }, bulk: 1.08, tail: 1.15, claws: true }), style: { tail: 1.25, lean: 0.15 } });
registry['charizard'] = () => ({ rig: lizard({ k: 1.7, h: 2.0, col: orange, belly: '#f6d89a', eye: '#2a7a8a', snout: 1.15, neck: 0.1, horns: 2, wing: { span: 0.95, chord: 0.55, col: '#3aa8b0', bone: '#ff8a3a' }, flame: { ...FLAME, s: 0.18 }, bulk: 1.1, tail: 1.15 }), style: { wing: 1, tail: 0.9, speed: 1 } });
registry['charizard-mega-x'] = () => ({ rig: lizard({ k: 1.75, h: 2.1, col: '#2b2e3b', belly: '#4a6ea8', eye: '#e03a3a', snout: 1.2, neck: 0.1, horns: 3, spikes: '#9fd4ff', wing: { span: 0.7, chord: 0.45, col: '#2a5a8a', bone: '#2b2e3b' }, flame: { c1: '#3a8aff', c2: '#d8f0ff', s: 0.24 }, bulk: 1.3, tail: 1.15, shoulder: 1.5 }), style: { wing: 0.8 } });
registry['charizard-mega-y'] = () => ({ rig: lizard({ k: 1.75, h: 2.3, col: '#ff8a3a', belly: '#f6d89a', eye: '#d02a2a', snout: 1.2, neck: 0.12, horns: 4, wing: { span: 1.5, chord: 0.8, col: '#ffb04a', bone: '#e85a2a' }, flame: { c1: '#ff4a1a', c2: '#fff06a', s: 0.26 }, bulk: 1.12, tail: 1.2 }), style: { wing: 1.1 } });

// ============================================================ FOWL (Torchic line)
interface Fw { k: number; col: string; dark: string; belly: string; beak: string; crest: number; legH: number; neck: number; arms: number; flames: number; mane?: string; legFeather?: boolean; h: number; bw: number; spikes?: boolean }
function fowl(o: Fw): Rig {
  const r = new Rig(); r.h = o.h; r.root.scale.setScalar(o.k);
  const lh = o.legH;
  r.j('body', 'root', 0, lh + 0.22, 0);
  r.m('body', 'sphere', o.col, [0, 0, 0], [0.25 * o.bw, 0.28, 0.24 * o.bw]);
  r.m('body', 'sphere', o.belly, [0, -0.03, 0.11], [0.17 * o.bw, 0.23, 0.16]);
  if (o.dark !== o.col) r.m('body', 'sphere', o.dark, [0, -0.1, -0.02], [0.25 * o.bw, 0.17, 0.24 * o.bw]);
  const hy = 0.28 + o.neck;
  if (o.neck > 0) r.limb('body', o.col, [0, 0.18, 0], [0, hy, 0.03], 0.095, 0.082);
  r.j('head', 'body', 0, hy, 0.04);
  r.m('head', 'sphere', o.col, [0, 0.03, 0], [0.175, 0.165, 0.165]);
  r.m('head', 'cone', o.beak, [0, -0.005, 0.21], [0.055, 0.11, 0.04], [Math.PI / 2, 0, 0]);
  r.m('head', 'cone', '#f4b02a', [0, -0.045, 0.19], [0.048, 0.08, 0.032], [Math.PI / 2, 0, 0]);
  r.eye('head', 0.09, 0.075, 0.115, 0.05, '#1a1a1a'); r.eye('head', -0.09, 0.075, 0.115, 0.05, '#1a1a1a');
  for (const s of [-1, 1]) r.m('head', 'sphere', '#ffffff', [s * 0.075, 0.09, 0.14], [0.014, 0.014, 0.01]);
  for (let i = -1; i <= 1; i++) r.m('head', 'cone', o.crest ? '#ffd24a' : '#ffd24a', [i * 0.045, 0.2, -0.03 - Math.abs(i) * 0.02], [0.03, 0.11 + o.crest * 0.08, 0.03], [-0.55 - o.crest * 0.25, 0, -i * 0.35]);
  if (o.mane) for (let i = 0; i < 5; i++) r.m('head', 'sphere', o.mane, [(i - 2) * 0.07, -0.08, -0.02 + Math.abs(i - 2) * 0.03], [0.07, 0.09, 0.06]);
  if (o.mane) for (const s of [-1, 1]) r.m('head', 'cone', o.mane, [s * 0.17, 0.04, -0.05], [0.04, 0.14, 0.04], [-0.9, 0, s * 1.2]);
  for (const s of [-1, 1]) {
    const an = side('arm', s);
    r.j(an, 'body', s * 0.24 * o.bw, 0.1, 0.02);
    if (o.arms) {
      r.limb(an, o.col, [0, 0, 0], [s * 0.04, -0.2, 0.06], 0.055, 0.042);
      r.m(an, 'sphere', o.belly, [s * 0.04, -0.21, 0.07], [0.07, 0.08, 0.07]);
      r.m(an, 'cone', o.col, [s * 0.05, -0.25, 0.1], [0.045, 0.09, 0.045], [Math.PI / 2, 0, s * 0.15]);
      if (o.flames) r.fire(an, side('flame', s), s * 0.04, -0.15, 0.07, o.flames, '#ff6a1a', '#ffe45a');
      if (o.legFeather) r.m(an, 'sphere', '#fff2d0', [s * 0.02, -0.1, 0.02], [0.08, 0.085, 0.08]);
    } else {
      r.m(an, 'sphere', o.col, [s * 0.02, -0.03, -0.02], [0.045, 0.1, 0.09], [0, 0, s * 0.2]);
      r.m(an, 'sphere', o.col, [s * 0.03, -0.08, -0.05], [0.04, 0.08, 0.07], [0.2, 0, s * 0.25]);
    }
    const ln = side('leg', s);
    r.j(ln, 'body', s * 0.1, -0.12, 0);
    if (o.legFeather) r.m(ln, 'sphere', '#fff2d0', [0, -0.05, 0], [0.11, 0.13, 0.11]);
    r.limb(ln, '#ffc83a', [0, -0.06, 0], [0, -lh - 0.2, 0.01], 0.034, 0.027);
    r.m(ln, 'box', '#ffc83a', [0, -lh - 0.22, 0.05], [0.055, 0.018, 0.09]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'cone', '#ffc83a', [i * 0.04, -lh - 0.225, 0.11], [0.016, 0.075, 0.016], [Math.PI / 2 - 0.1, 0, -i * 0.25]);
  }
  r.j('tail', 'body', 0, -0.05, -0.2);
  for (let i = -1; i <= 1; i++) r.m('tail', 'cone', i ? o.col : o.dark, [i * 0.06, 0.04, -0.1], [0.045, 0.17, 0.03], [-1.85, 0, -i * 0.5]);
  if (o.spikes) r.fire('body', 'flameBack', 0, 0.2, -0.15, 0.2, '#ff5a1a', '#ffd84a');
  return r;
}
registry['torchic'] = () => ({ rig: fowl({ k: 0.72, h: 0.72, col: '#ffad3f', dark: '#ffad3f', belly: '#ffe7a8', beak: '#ffd24a', crest: 0, legH: 0.09, neck: 0, arms: 0, flames: 0, bw: 1.18 }), style: { bounce: 2.5, speed: 1.2 } });
registry['combusken'] = () => ({ rig: fowl({ k: 1.12, h: 1.38, col: '#ff8e2a', dark: '#e85a2f', belly: '#ffe4a8', beak: '#ffd24a', crest: 1, legH: 0.32, neck: 0.12, arms: 1, flames: 0, legFeather: true, bw: 0.96 }), style: { bounce: 1.45, speed: 1.15, lean: 0.15 } });
registry['blaziken'] = () => ({ rig: fowl({ k: 1.55, h: 1.9, col: '#e8402a', dark: '#2a2a32', belly: '#ffd89a', beak: '#ffc83a', crest: 2, legH: 0.42, neck: 0.12, arms: 1, flames: 0.1, mane: '#fff2d8', bw: 0.9 }), style: { bounce: 0.9, speed: 1.3, lean: 0.4 } });
registry['blaziken-mega'] = () => ({ rig: fowl({ k: 1.6, h: 2.0, col: '#c8301a', dark: '#17171e', belly: '#ffc87a', beak: '#ffc83a', crest: 2, legH: 0.44, neck: 0.12, arms: 1, flames: 0.2, mane: '#ffe8b0', bw: 0.95, spikes: true }), style: { bounce: 0.9, speed: 1.5, lean: 0.5 } });

// ============================================================ GECKO (Treecko line)
interface Gk { k: number; col: string; dark: string; belly: string; stripe: string; eye: string; tail: number; leaves: number; blades: number; seeds: number; bulk: number; neck: number; h: number; tuft: string; mega?: boolean }
function gecko(o: Gk): Rig {
  const r = new Rig(); r.h = o.h; r.root.scale.setScalar(o.k);
  const b = o.bulk;
  r.j('body', 'root', 0, 0.55, 0);
  r.m('body', 'sphere', o.col, [0, 0, 0], [0.175 * b, 0.3, 0.155 * b]);
  r.m('body', 'sphere', o.belly, [0, -0.03, 0.075], [0.125 * b, 0.25, 0.105]);
  r.m('body', 'box', o.stripe, [0, 0.04, 0.155 * b], [0.12 * b, 0.022, 0.02]);
  r.m('body', 'box', o.stripe, [0, -0.06, 0.145 * b], [0.115 * b, 0.022, 0.02]);
  const hy = 0.3 + o.neck;
  if (o.neck > 0) r.limb('body', o.col, [0, 0.2, 0.02], [0, hy, 0.06 + o.neck * 0.5], 0.082, 0.068);
  r.j('head', 'body', 0, hy, 0.07 + o.neck * 0.5);
  r.m('head', 'sphere', o.col, [0, 0.02, 0.02], [0.145, 0.125, 0.165]);
  r.m('head', 'cone', o.col, [0, -0.015, 0.23], [0.09, 0.15, 0.075], [Math.PI / 2, 0, 0]);
  r.m('head', 'sphere', o.belly, [0, -0.06, 0.13], [0.09, 0.035, 0.115]);
  r.m('head', 'box', '#1a2418', [0, -0.03, 0.29], [0.045, 0.006, 0.01]);
  for (const s of [-1, 1]) {
    const eye = r.j(side('eye', s), 'head', s * 0.095, 0.065, 0.11);
    r.m(eye, 'sphere', o.eye, [0, 0, 0], [0.05, 0.055, 0.045]);
    r.m(eye, 'box', '#101018', [s * 0.003, 0, 0.035], [0.013, 0.05, 0.01]);
    r.m(eye, 'sphere', '#ffffff', [-s * 0.015, 0.017, 0.025], [0.012, 0.012, 0.008]);
  }
  for (let i = 0; i < o.leaves; i++) r.m('head', 'cone', o.tuft, [i === 0 ? 0 : (i % 2 ? 0.03 : -0.03), 0.125 + i * 0.012, -0.04 - i * 0.06], [0.02, 0.12 + 0.03 * i, 0.065], [-1.25 + i * 0.05, 0, i === 0 ? 0 : (i % 2 ? 0.2 : -0.2)]);
  for (const s of [-1, 1]) {
    const an = side('arm', s);
    r.j(an, 'body', s * 0.18 * b, 0.12, 0.05);
    r.limb(an, o.col, [0, 0, 0], [s * 0.04, -0.17, 0.07], 0.038, 0.03);
    r.limb(an, o.col, [s * 0.04, -0.17, 0.07], [s * 0.05, -0.26, 0.13], 0.032, 0.026);
    for (let i = -1; i <= 1; i++) r.m(an, 'sphere', '#ffe84a', [s * 0.05 + i * 0.025, -0.285, 0.145], [0.018, 0.018, 0.018]);
    for (let i = 0; i < o.blades; i++) r.m(an, 'cone', o.tuft, [s * (0.06 + i * 0.015), -0.18 - i * 0.04, 0.08 + i * 0.05], [0.022, 0.22 + i * 0.06, 0.055], [0.95, 0, s * 0.12]);
    const ln = side('leg', s);
    r.j(ln, 'body', s * 0.1 * b, -0.14, 0);
    r.m(ln, 'sphere', o.col, [0, -0.04, 0], [0.095, 0.145, 0.115]);
    r.limb(ln, o.col, [0, -0.1, 0], [0, -0.22, 0.05], 0.052, 0.042);
    r.limb(ln, o.col, [0, -0.22, 0.05], [0, -0.38, 0.0], 0.042, 0.036);
    r.m(ln, 'box', o.col, [0, -0.395, 0.07], [0.062, 0.02, 0.125]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'sphere', '#ffe84a', [i * 0.035, -0.395, 0.195], [0.016, 0.016, 0.016]);
  }
  for (let i = 0; i < o.seeds; i++) { const a = (i / o.seeds) * Math.PI * 2; r.m('body', 'sphere', '#c84a3a', [Math.cos(a) * 0.1, 0.1 + Math.sin(a) * 0.12, -0.15], [0.035, 0.035, 0.035]); }
  r.j('tail', 'body', 0, -0.14, -0.16);
  const names = ['tail', 'tail2', 'tail3', 'tail4', 'tail5'];
  names.forEach((n, i) => {
    if (i) r.j(n, names[i - 1], 0, 0, -0.2 * o.tail);
    const w = 0.092 * b * (1 - i * 0.15);
    r.m(n, 'sphere', o.col, [0, 0, -0.1 * o.tail], [w, w, 0.145 * o.tail]);
    if (o.leaves > 2 && i % 2 === 0) r.m(n, 'cone', o.tuft, [0, w * 0.9, -0.08], [0.02, 0.1 + (o.mega ? 0.12 : 0), 0.07], [-0.9, 0, 0]);
  });
  const tailLeaf = o.mega ? 0.5 : 0.3;
  for (let i = -2; i <= 2; i++) r.m('tail5', 'cone', o.tuft, [i * 0.04, 0.02, -0.2 * o.tail - 0.04], [0.026, tailLeaf - Math.abs(i) * 0.04, 0.095], [-1.4, 0, i * 0.32]);
  return r;
}
registry['treecko'] = () => ({ rig: gecko({ k: 0.82, h: 0.86, col: '#6fd44f', dark: '#4aa83a', belly: '#eae4a6', stripe: '#d84c3f', eye: '#ffe84a', tail: 1.05, leaves: 1, blades: 0, seeds: 0, bulk: 1, neck: 0, tuft: '#5cc240' }), style: { speed: 1.45, lean: 0.55, tail: 1.35 } });
registry['grovyle'] = () => ({ rig: gecko({ k: 1.22, h: 1.38, col: '#4fca3f', dark: '#3a9a2a', belly: '#f2eaaa', stripe: '#d84a3a', eye: '#ffe84a', tail: 1.35, leaves: 3, blades: 2, seeds: 0, bulk: 1.02, neck: 0.06, tuft: '#3fb232' }), style: { speed: 1.65, lean: 0.65, tail: 1.25 } });
registry['sceptile'] = () => ({ rig: gecko({ k: 1.55, h: 1.9, col: '#3fb83a', dark: '#2a8a2a', belly: '#f2e8a8', stripe: '#d8402a', eye: '#ffe84a', tail: 1.5, leaves: 4, blades: 2, seeds: 6, bulk: 1.05, neck: 0.08, tuft: '#2f9a2a' }), style: { speed: 1.8, lean: 0.6, tail: 1.0 } });
registry['sceptile-mega'] = () => ({ rig: gecko({ k: 1.65, h: 2.1, col: '#2d8a4a', dark: '#1a5a2a', belly: '#f8e8a0', stripe: '#e8b030', eye: '#ff4a3a', tail: 1.7, leaves: 5, blades: 3, seeds: 8, bulk: 1.15, neck: 0.1, tuft: '#e8c030', mega: true }), style: { speed: 2, lean: 0.7, tail: 1.0 } });

// ============================================================ FROG (Froakie line)
interface Fg { k: number; col: string; belly: string; foam: number; scarf: boolean; bond?: boolean; eye: string; bulk: number; h: number; ears: boolean; tall: number }
function frog(o: Fg): Rig {
  const r = new Rig(); r.h = o.h; r.root.scale.setScalar(o.k);
  const b = o.bulk, t = o.tall;
  r.j('body', 'root', 0, 0.42 + t * 0.1, 0);
  r.m('body', 'sphere', o.col, [0, 0, 0], [0.25 * b, 0.26 + t * 0.07, 0.23 * b]);
  r.m('body', 'sphere', o.belly, [0, -0.04, 0.1], [0.17 * b, 0.21 + t * 0.05, 0.15]);
  r.j('head', 'body', 0, 0.26 + t * 0.08, 0.05);
  r.m('head', 'sphere', o.col, [0, 0.02, 0.02], [0.23 * b, 0.165, 0.21]);
  r.m('head', 'sphere', o.belly, [0, -0.07, 0.15], [0.13 * b, 0.055, 0.1]);
  r.m('head', 'box', '#18202a', [0, -0.06, 0.22], [0.095, 0.006, 0.02]);
  for (const s of [-1, 1]) {
    r.m('head', 'sphere', o.col, [s * 0.135, 0.135, 0.06], [0.075, 0.07, 0.075]);
    if (o.bond) { r.m('head', 'sphere', '#ffffff', [s * 0.13, 0.14, 0.1], [0.055, 0.055, 0.04]); r.m('head', 'sphere', '#e03a3a', [s * 0.13, 0.14, 0.13], [0.03, 0.04, 0.02]); }
    else if (o.scarf) { r.m('head', 'sphere', '#ffe84a', [s * 0.13, 0.14, 0.1], [0.05, 0.045, 0.035]); r.m('head', 'box', '#101018', [s * 0.13, 0.14, 0.13], [0.006, 0.04, 0.01]); }
    else { r.eye('head', s * 0.135, 0.145, 0.105, 0.055, '#101018'); r.m('head', 'sphere', '#ffffff', [s * 0.12, 0.16, 0.135], [0.014, 0.014, 0.01]); }
  }
  if (o.ears) for (const s of [-1, 1]) r.m('head', 'cone', o.col, [s * 0.1, 0.13, -0.11], [0.045, 0.22, 0.055], [-1.25, 0, s * 0.28]);
  if (o.bond) for (let i = -2; i <= 2; i++) r.m('head', 'cone', '#f4f4ff', [i * 0.06, 0.16, -0.08 - Math.abs(i) * 0.04], [0.025, 0.14 - Math.abs(i) * 0.02, 0.025], [-0.9 - Math.abs(i) * 0.1, 0, -i * 0.3]);
  for (let i = 0; i < o.foam; i++) { const a = (i / o.foam) * Math.PI * 2; const r0 = o.tall > 0.2 ? 0.14 : 0.17; r.m('body', 'sphere', '#f2fbff', [Math.cos(a) * r0, 0.22 + t * 0.07 + Math.sin(a * 2) * 0.02, Math.sin(a) * r0 * 0.85 + 0.03], [0.072, 0.068, 0.072]); }
  if (o.scarf) {
    r.m('body', 'torus', o.bond ? '#ff4a5a' : '#ff6a8a', [0, 0.24 + t * 0.06, 0.02], [0.2 * b, 0.2 * b, 0.2], [Math.PI / 2, 0, 0]);
    r.j('scarf', 'body', 0, 0.24 + t * 0.06, -0.12);
    r.limb('scarf', o.bond ? '#ff4a5a' : '#ff6a8a', [0, 0, 0], [0, -0.04, -0.4], 0.05, 0.03);
    r.limb('scarf', o.bond ? '#ff4a5a' : '#ff6a8a', [0.03, 0, 0], [0.06, -0.12, -0.34], 0.04, 0.025);
  }
  for (const s of [-1, 1]) {
    const an = side('arm', s);
    r.j(an, 'body', s * 0.22 * b, 0.1, 0.06);
    r.limb(an, o.col, [0, 0, 0], [s * 0.05, -0.17, 0.08], 0.042, 0.034);
    r.m(an, 'sphere', o.col, [s * 0.05, -0.19, 0.09], [0.055, 0.055, 0.055]);
    for (let i = -1; i <= 1; i++) r.m(an, 'sphere', '#f2fbff', [s * 0.05 + i * 0.03, -0.235, 0.125], [0.02, 0.02, 0.02]);
    const ln = side('leg', s);
    r.j(ln, 'body', s * 0.15 * b, -0.14, -0.02);
    r.m(ln, 'sphere', o.col, [0, -0.04, 0], [0.125, 0.145, 0.145]);
    r.limb(ln, o.col, [0, -0.1, 0.02], [s * 0.02, -0.28 - t * 0.04, -0.06], 0.068, 0.048);
    r.m(ln, 'box', o.belly, [s * 0.03, -0.34 - t * 0.05, 0.06], [0.075, 0.022, 0.16]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'sphere', '#f2fbff', [s * 0.03 + i * 0.04, -0.34 - t * 0.05, 0.205], [0.02, 0.02, 0.02]);
  }
  if (o.scarf) {
    const j = r.j('spinStar', 'body', 0, 0.05, -0.28, [0, 0, 0]);
    const sg = new THREE.Mesh(starGeo(o.bond ? 0.36 : 0.18, 0.025, 4), mat(o.bond ? '#2a6ad8' : '#4a8ae8', { emissive: o.bond ? '#4aa8ff' : '#2a5ac8', ei: 0.8 }));
    sg.rotation.y = 0; j.add(sg);
    if (o.bond) { const inner = new THREE.Mesh(starGeo(0.22, 0.035, 4), mat('#e8f4ff', { emissive: '#bfe8ff', ei: 1 })); j.add(inner); }
  }
  return r;
}
registry['froakie'] = () => ({ rig: frog({ k: 0.78, h: 0.78, col: '#4a8cff', belly: '#eef8ff', foam: 6, scarf: false, eye: '#101018', bulk: 1.08, ears: false, tall: 0 }), style: { bounce: 2.3, speed: 1.25 } });
registry['frogadier'] = () => ({ rig: frog({ k: 1.18, h: 1.22, col: '#3a78ea', belly: '#eef8ff', foam: 6, scarf: false, eye: '#101018', bulk: 1.0, ears: true, tall: 0.45 }), style: { bounce: 1.55, speed: 1.45, lean: 0.2 } });
registry['greninja'] = () => ({ rig: frog({ k: 1.55, h: 1.8, col: '#2a56c8', belly: '#f0e8d0', foam: 0, scarf: true, eye: '#ffe84a', bulk: 0.88, ears: true, tall: 1 }), style: { bounce: 0.8, speed: 1.6, lean: 0.5 } });
registry['greninja-bond'] = () => ({ rig: frog({ k: 1.6, h: 1.9, col: '#1a2a5a', belly: '#e8e0f0', foam: 0, scarf: true, bond: true, eye: '#ff4a4a', bulk: 0.9, ears: true, tall: 1 }), style: { bounce: 0.8, speed: 1.9, lean: 0.6 } });

// ============================================================ MEWTWO
registry['mewtwo'] = () => {
  const r = new Rig(); r.h = 2.2; r.root.scale.setScalar(1.3);
  r.j('body', 'root', 0, 0.85, 0);
  const c = '#e0d2ea', d = '#9a7ac0';
  r.m('body', 'sphere', c, [0, 0, 0], [0.22, 0.34, 0.18]); r.m('body', 'sphere', d, [0, -0.12, 0.05], [0.2, 0.2, 0.15]);
  r.j('head', 'body', 0, 0.4, 0.02);
  r.m('head', 'sphere', c, [0, 0.03, 0.02], [0.17, 0.2, 0.17]); r.m('head', 'sphere', c, [0, -0.03, 0.15], [0.08, 0.08, 0.08]);
  for (const s of [-1, 1]) {
    r.m('head', 'cone', c, [s * 0.1, 0.22, -0.03], [0.04, 0.12, 0.04], [0, 0, -s * 0.2]);
    r.m('head', 'sphere', '#6a3ab0', [s * 0.08, 0.06, 0.14], [0.045, 0.025, 0.02]);
    const an = side('arm', s); r.j(an, 'body', s * 0.22, 0.2, 0.02);
    r.limb(an, c, [0, 0, 0], [s * 0.06, -0.3, 0.1], 0.045, 0.035);
    const ln = side('leg', s); r.j(ln, 'body', s * 0.1, -0.3, 0);
    r.limb(ln, c, [0, 0, 0], [0, -0.55, 0.04], 0.07, 0.05); r.m(ln, 'box', d, [0, -0.57, 0.1], [0.06, 0.02, 0.1]);
  }
  r.j('tail', 'body', 0, -0.3, -0.15);
  r.limb('tail', d, [0, 0, 0], [0, -0.1, -0.5], 0.09, 0.05);
  r.m('tail', 'sphere', d, [0, -0.1, -0.5], [0.1, 0.1, 0.1]);
  return { rig: r, style: { bounce: 0.5, speed: 1 } };
};
