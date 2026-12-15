import * as THREE from 'three';
import { Rig, registry, mat, wingGeo, starGeo } from './builder.ts';

type V3 = [number, number, number];
const sn = (n: string, s: number) => n + (s < 0 ? 'L' : 'R');

function coneFan(r: Rig, parent: string, color: string, p: V3, n: number, spread: number, len: number, tilt: number) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    r.m(parent, 'cone', color, [p[0] + t * spread, p[1] - Math.abs(t) * 0.04, p[2]], [0.035, len * (1 - Math.abs(t) * 0.25), 0.055], [tilt, 0, -t * 1.1]);
  }
}
function flameAt(r: Rig, parent: string, name: string, p: V3, size: number, c1: string, c2: string) {
  r.fire(parent, name, p[0], p[1], p[2], size, c1, c2);
}
function membrane(r: Rig, joint: string, sign: number, span: number, chord: number, color: string, bone: string) {
  r.limb(joint, bone, [0, 0, 0], [sign * span, 0.04, -0.02], 0.04, 0.018);
  const mesh = new THREE.Mesh(wingGeo(span, chord, sign as 1 | -1), mat(color, { side: THREE.DoubleSide }));
  r.joints[joint].add(mesh);
  for (let i = 1; i <= 3; i++) {
    const x = sign * span * (i / 4);
    r.limb(joint, bone, [x, 0.01, -chord * 0.06], [x, 0.01, -chord * (0.78 - i * 0.12)], 0.012, 0.01);
  }
  r.m(joint, 'cone', bone, [sign * span, 0.04, -0.02], [0.025, 0.1, 0.025], [0, 0, sign * 1.1]);
}

// ============================================================ GRENINJA / BATTLE BOND
function ninjaFrog(bond: boolean): Rig {
  const r = new Rig();
  r.h = bond ? 2.0 : 1.9;
  r.root.scale.setScalar(bond ? 1.62 : 1.55);
  const body = bond ? '#132344' : '#233c78';
  const shade = bond ? '#0a1429' : '#152450';
  const pale = bond ? '#e3ecf8' : '#eceadf';
  const scarf = bond ? '#e8506a' : '#e8536a';
  const ice = '#9fe4ff';

  r.j('body', 'root', 0, 0.62, 0);
  r.m('body', 'sphere', body, [0, 0, 0], [0.3, 0.35, 0.25]);
  r.m('body', 'sphere', pale, [0, -0.04, 0.16], [0.2, 0.27, 0.13]);
  for (const s of [-1, 1]) {
    r.m('body', 'sphere', pale, [s * 0.28, 0.14, 0], [0.085, 0.085, 0.085]);
    r.m('body', 'sphere', pale, [s * 0.17, -0.2, 0.02], [0.075, 0.075, 0.075]);
  }

  r.j('head', 'body', 0, 0.4, 0.08);
  r.m('head', 'sphere', body, [0, 0.03, 0.02], [0.27, 0.22, 0.24]);
  r.m('head', 'sphere', pale, [0, -0.08, 0.2], [0.16, 0.075, 0.11]);
  r.m('head', 'box', '#101018', [0, -0.06, 0.29], [0.055, 0.008, 0.012]);
  for (const s of [-1, 1]) {
    const eye = r.j(sn('eye', s), 'head', s * 0.13, 0.1, 0.2);
    r.m(eye, 'sphere', pale, [0, 0, 0], [0.085, 0.075, 0.05]);
    r.m(eye, 'box', '#101018', [0, 0, 0.045], [0.018, 0.06, 0.012]);
    r.m('head', 'cone', shade, [s * 0.14, 0.22, -0.04], [0.06, 0.36, 0.07], [-0.45, 0, s * 0.32]);
    r.m('head', 'box', scarf, [s * 0.16, 0.04, 0.16], [0.022, 0.11, 0.015], [0, 0, s * 0.2]);
  }
  if (bond) coneFan(r, 'head', ice, [0, 0.16, -0.12], 5, 0.26, 0.26, -0.7);

  r.m('body', 'torus', scarf, [0, 0.27, 0.05], [0.27, 0.27, 0.22], [Math.PI / 2, 0, 0]);
  r.j('scarf', 'body', 0, 0.27, -0.1);
  for (const s of [-1, 1]) {
    r.limb('scarf', scarf, [0, 0, 0], [s * 0.2, -0.14, -0.58], 0.075, 0.025);
    r.limb('scarf', bond ? ice : scarf, [s * 0.05, 0, -0.05], [s * 0.32, -0.05, -0.5], 0.045, 0.015);
  }

  for (const s of [-1, 1]) {
    const an = sn('arm', s);
    r.j(an, 'body', s * 0.29, 0.15, 0.05);
    r.limb(an, body, [0, 0, 0], [s * 0.07, -0.26, 0.11], 0.08, 0.05);
    r.m(an, 'sphere', pale, [s * 0.07, -0.29, 0.13], [0.08, 0.085, 0.075]);
    for (let i = -1; i <= 1; i++) r.m(an, 'cone', pale, [s * 0.07 + i * 0.048, -0.38, 0.17], [0.015, 0.11, 0.015], [Math.PI - 0.35, 0, 0]);
    if (bond) r.m(an, 'cone', ice, [s * 0.1, -0.2, 0.02], [0.06, 0.34, 0.04], [0.85, 0, s * 0.35]);

    const ln = sn('leg', s);
    r.j(ln, 'body', s * 0.17, -0.19, 0);
    r.m(ln, 'sphere', body, [0, -0.05, 0], [0.13, 0.17, 0.14]);
    r.limb(ln, body, [0, -0.12, 0.01], [s * 0.02, -0.36, -0.03], 0.085, 0.055);
    r.m(ln, 'box', pale, [s * 0.02, -0.4, 0.09], [0.085, 0.025, 0.16]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'cone', pale, [s * 0.02 + i * 0.045, -0.41, 0.18], [0.015, 0.07, 0.015], [Math.PI / 2, 0, 0]);
  }

  r.j('spinStar', 'body', 0, 0.08, -0.3);
  const star = new THREE.Mesh(starGeo(bond ? 0.52 : 0.2, 0.03, 4), mat(bond ? '#bff0ff' : '#4a8ae8', { emissive: bond ? '#6ad8ff' : '#2a5ac8', ei: bond ? 1.2 : 0.6 }));
  r.joints.spinStar.add(star);
  if (bond) {
    const inner = new THREE.Mesh(starGeo(0.3, 0.04, 4), mat('#f2fbff', { emissive: '#bfe8ff', ei: 1.2 }));
    inner.rotation.z = Math.PI / 4; r.joints.spinStar.add(inner);
  }
  return r;
}

// ============================================================ CHARIZARD / MEGA X / MEGA Y
type ZMode = 'normal' | 'x' | 'y';
interface Palette { body: string; belly: string; wing: string; bone: string; f1: string; f2: string; eye: string; horn: string; spikes?: string }
function dragon(mode: ZMode): Rig {
  const p: Palette = mode === 'x'
    ? { body: '#2b2e3b', belly: '#4a7ec8', wing: '#2a5a9a', bone: '#2b2e3b', f1: '#3a8aff', f2: '#d8f0ff', eye: '#ff4a3a', horn: '#c8d8f0', spikes: '#8fd4ff' }
    : mode === 'y'
      ? { body: '#ff8a3a', belly: '#ffe2a0', wing: '#ffb04a', bone: '#e85a2a', f1: '#ff4a1a', f2: '#fff06a', eye: '#d02a2a', horn: '#f2e6c8' }
      : { body: '#ff8a3a', belly: '#ffe2a0', wing: '#3a9ec8', bone: '#ff8a3a', f1: '#ff7a1a', f2: '#ffe45a', eye: '#2a8a9a', horn: '#f2e6c8' };
  const r = new Rig();
  const k = mode === 'y' ? 1.85 : 1.75;
  r.h = mode === 'y' ? 2.4 : 2.2;
  r.root.scale.setScalar(k);
  const span = mode === 'y' ? 1.55 : mode === 'x' ? 0.95 : 1.15;
  const chord = mode === 'y' ? 0.85 : mode === 'x' ? 0.55 : 0.65;

  r.j('body', 'root', 0, 0.66, 0);
  r.m('body', 'sphere', p.body, [0, 0, 0], [0.33, 0.37, 0.29]);
  r.m('body', 'sphere', p.belly, [0, -0.05, 0.2], [0.23, 0.31, 0.14]);
  r.limb('body', p.body, [0, 0.24, 0.05], [0, 0.52, 0.12], 0.15, 0.11);
  r.j('head', 'body', 0, 0.54, 0.12);
  r.m('head', 'sphere', p.body, [0, 0.03, 0], [0.23, 0.21, 0.22]);
  r.m('head', 'sphere', p.body, [0, -0.05, 0.21], [0.12, 0.09, 0.14]);
  r.m('head', 'box', p.belly, [0, -0.11, 0.2], [0.09, 0.02, 0.11]);
  r.m('head', 'sphere', '#201014', [0, -0.02, 0.33], [0.016, 0.016, 0.016]);
  r.eye('head', 0.11, 0.08, 0.17, 0.06, p.eye); r.eye('head', -0.11, 0.08, 0.17, 0.06, p.eye);
  for (const s of [-1, 1]) {
    r.m('head', 'cone', p.horn, [s * 0.11, 0.17, -0.13], [0.05, mode === 'x' ? 0.32 : 0.24, 0.05], [-1.05, 0, s * 0.25]);
    if (mode === 'x') r.m('head', 'cone', p.spikes!, [s * 0.18, 0.02, -0.04], [0.035, 0.16, 0.035], [0.2, 0, s * 1.0]);
  }

  for (const s of [-1, 1]) {
    const an = sn('arm', s);
    r.j(an, 'body', s * 0.31, 0.17, 0.06);
    r.limb(an, p.body, [0, 0, 0], [s * 0.06, -0.25, 0.11], 0.07, 0.05);
    r.m(an, 'sphere', p.body, [s * 0.06, -0.27, 0.13], [0.075, 0.075, 0.07]);
    for (let i = -1; i <= 1; i++) r.m(an, 'cone', '#f6f0dc', [s * 0.06 + i * 0.04, -0.32, 0.18], [0.014, 0.06, 0.014], [Math.PI / 2, 0, 0]);
    const ln = sn('leg', s);
    r.j(ln, 'body', s * 0.17, -0.19, 0);
    r.m(ln, 'sphere', p.body, [0, -0.06, 0], [0.15, 0.19, 0.16]);
    r.limb(ln, p.body, [0, -0.13, 0.01], [0, -0.4, 0.03], 0.1, 0.075);
    r.m(ln, 'box', p.belly, [0, -0.44, 0.1], [0.1, 0.03, 0.16]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'cone', '#f6f0dc', [i * 0.045, -0.45, 0.19], [0.015, 0.075, 0.015], [Math.PI / 2, 0, 0]);
    const wn = sn('wing', s);
    r.j(wn, 'body', s * 0.22, 0.3, -0.14);
    membrane(r, wn, s, span, chord, p.wing, p.bone);
    if (mode === 'x') flameAt(r, wn, sn('flameWing', s), [s * span * 0.6, 0.02, -chord * 0.4], 0.2, p.f1, p.f2);
    if (mode === 'x') r.m(wn, 'cone', p.spikes!, [s * span * 0.45, 0.02, -chord * 0.3], [0.04, 0.2, 0.04], [0, 0, s * 0.8]);
  }
  if (mode === 'x') for (const s of [-1, 1]) flameAt(r, sn('arm', s), sn('flameShoulder', s), [s * 0.3, 0.02, 0], 0.16, p.f1, p.f2);

  r.j('tail', 'body', 0, -0.18, -0.25);
  r.limb('tail', p.body, [0, 0, 0], [0, 0.06, -0.44], 0.12, 0.08);
  r.j('tail2', 'tail', 0, 0.06, -0.44);
  r.limb('tail2', p.body, [0, 0, 0], [0, 0.1, -0.38], 0.08, 0.05);
  r.j('tail3', 'tail2', 0, 0.1, -0.38);
  flameAt(r, 'tail3', 'flameTail', [0, 0.02, -0.12], mode === 'x' ? 0.32 : 0.24, p.f1, p.f2);
  return r;
}

// ============================================================ SCEPTILE / MEGA
function lizardBlade(mega: boolean): Rig {
  const r = new Rig();
  r.h = mega ? 2.3 : 2.0;
  r.root.scale.setScalar(mega ? 1.68 : 1.55);
  const body = mega ? '#2f9a48' : '#3fb83a';
  const pale = mega ? '#f2e9a4' : '#f0e8a8';
  const stripe = mega ? '#e0a83a' : '#d8402a';
  const leaf = mega ? '#5fd85a' : '#4ac040';
  const berry = '#e8663a';

  r.j('body', 'root', 0, 0.6, 0);
  r.m('body', 'sphere', body, [0, 0, 0], [0.19, 0.33, 0.16]);
  r.m('body', 'sphere', pale, [0, -0.03, 0.1], [0.13, 0.27, 0.09]);
  r.m('body', 'box', stripe, [0, 0.06, 0.13], [0.12, 0.025, 0.02]);
  r.m('body', 'box', stripe, [0, -0.07, 0.12], [0.115, 0.025, 0.02]);
  for (const s of [-1, 1]) r.m('body', 'sphere', '#e8b84a', [s * 0.11, 0.13, -0.1], [0.045, 0.045, 0.04]);
  r.limb('body', body, [0, 0.22, 0.02], [0, 0.42, 0.06], 0.09, 0.07);

  r.j('head', 'body', 0, 0.44, 0.07);
  r.m('head', 'sphere', body, [0, 0.03, 0.02], [0.16, 0.14, 0.18]);
  r.m('head', 'cone', body, [0, -0.03, 0.24], [0.09, 0.16, 0.075], [Math.PI / 2, 0, 0]);
  r.m('head', 'sphere', pale, [0, -0.08, 0.14], [0.09, 0.035, 0.11]);
  for (const s of [-1, 1]) {
    const eye = r.j(sn('eye', s), 'head', s * 0.1, 0.07, 0.14);
    r.m(eye, 'sphere', '#ffe84a', [0, 0, 0], [0.048, 0.052, 0.04]);
    r.m(eye, 'box', '#101018', [0, 0, 0.035], [0.012, 0.045, 0.01]);
    r.m('head', 'box', stripe, [s * 0.1, -0.02, 0.14], [0.035, 0.02, 0.02]);
    r.m('head', 'cone', leaf, [s * 0.07, 0.18, -0.04], [0.035, 0.22, 0.05], [-0.35, 0, s * 0.4]);
  }
  coneFan(r, 'head', leaf, [0, 0.16, -0.08], 3, 0.14, mega ? 0.3 : 0.22, -0.9);

  for (const s of [-1, 1]) {
    const an = sn('arm', s);
    r.j(an, 'body', s * 0.19, 0.13, 0.05);
    r.limb(an, body, [0, 0, 0], [s * 0.05, -0.18, 0.08], 0.045, 0.035);
    r.limb(an, body, [s * 0.05, -0.18, 0.08], [s * 0.06, -0.28, 0.14], 0.035, 0.028);
    for (let i = -1; i <= 1; i++) r.m(an, 'sphere', '#ffe84a', [s * 0.06 + i * 0.026, -0.3, 0.15], [0.018, 0.018, 0.018]);
    coneFan(r, an, leaf, [s * 0.06, -0.14, 0.05], mega ? 4 : 3, 0.14, mega ? 0.34 : 0.26, 1.0);
    const ln = sn('leg', s);
    r.j(ln, 'body', s * 0.11, -0.16, 0);
    r.m(ln, 'sphere', body, [0, -0.05, 0], [0.1, 0.15, 0.11]);
    r.limb(ln, body, [0, -0.11, 0], [0, -0.24, 0.05], 0.055, 0.045);
    r.limb(ln, body, [0, -0.24, 0.05], [0, -0.4, 0], 0.045, 0.035);
    r.m(ln, 'box', body, [0, -0.42, 0.07], [0.065, 0.02, 0.12]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'sphere', '#ffe84a', [i * 0.035, -0.42, 0.17], [0.016, 0.016, 0.016]);
    r.m(ln, 'cone', leaf, [s * 0.09, -0.12, -0.02], [0.05, 0.22, 0.05], [0, 0, -s * 0.8]);
  }

  r.j('tail', 'body', 0, -0.16, -0.16);
  const names = ['tail', 'tail2', 'tail3', 'tail4', 'tail5'];
  names.forEach((n, i) => {
    if (i) r.j(n, names[i - 1], 0, 0, -0.22);
    const w = 0.09 * (1 - i * 0.13);
    r.m(n, 'sphere', body, [0, 0, -0.09], [w, w, 0.14]);
    if (mega && i >= 2) for (const s of [-1, 1]) r.m(n, 'sphere', berry, [s * 0.05, 0.03, -0.08], [0.05, 0.05, 0.05]);
  });
  coneFan(r, 'tail5', leaf, [0, 0.02, -0.24], 5, 0.2, mega ? 0.5 : 0.32, -1.4);
  if (mega) coneFan(r, 'tail5', '#e8d44a', [0, 0.06, -0.3], 3, 0.24, 0.28, -1.5);
  return r;
}

// ============================================================ BLAZIKEN / MEGA
function blaze(mega: boolean): Rig {
  const r = new Rig();
  r.h = mega ? 2.2 : 2.0;
  r.root.scale.setScalar(mega ? 1.68 : 1.55);
  const body = mega ? '#b62a18' : '#e8402a';
  const dark = mega ? '#17171e' : '#2a2a32';
  const pale = mega ? '#ffd08a' : '#ffd89a';
  const gold = '#ffc83a';
  const flame = mega ? '#ff5a1a' : '#ff7a1a';
  const core = mega ? '#ffe45a' : '#ffe45a';

  r.j('body', 'root', 0, 0.55, 0);
  r.m('body', 'sphere', body, [0, 0, 0], [0.26, 0.31, 0.24]);
  r.m('body', 'sphere', pale, [0, -0.02, 0.13], [0.18, 0.25, 0.13]);
  r.m('body', 'sphere', dark, [0, -0.16, -0.03], [0.25, 0.15, 0.22]);
  r.limb('body', body, [0, 0.2, 0], [0, 0.38, 0.03], 0.1, 0.08);

  r.j('head', 'body', 0, 0.4, 0.04);
  r.m('head', 'sphere', body, [0, 0.03, 0], [0.18, 0.17, 0.17]);
  r.m('head', 'cone', gold, [0, -0.02, 0.22], [0.055, 0.12, 0.04], [Math.PI / 2, 0, 0]);
  r.m('head', 'sphere', dark, [0, 0.02, 0.11], [0.13, 0.06, 0.1]);
  r.eye('head', 0.09, 0.08, 0.13, 0.05, '#101018'); r.eye('head', -0.09, 0.08, 0.13, 0.05, '#101018');
  coneFan(r, 'head', body, [0, 0.17, -0.03], mega ? 5 : 3, 0.16, mega ? 0.4 : 0.28, -0.5);
  if (mega) coneFan(r, 'head', flame, [0, 0.2, -0.12], 3, 0.2, 0.34, -0.7);
  for (const s of [-1, 1]) r.m('head', 'cone', dark, [s * 0.16, 0.04, -0.03], [0.04, 0.18, 0.04], [-0.9, 0, s * 1.1]);

  for (const s of [-1, 1]) {
    const an = sn('arm', s);
    r.j(an, 'body', s * 0.25, 0.12, 0.03);
    r.limb(an, body, [0, 0, 0], [s * 0.05, -0.22, 0.08], 0.06, 0.045);
    r.m(an, 'sphere', pale, [s * 0.05, -0.23, 0.09], [0.075, 0.08, 0.07]);
    r.m(an, 'torus', gold, [s * 0.05, -0.18, 0.08], [0.075, 0.075, 0.075], [Math.PI / 2, 0, 0]);
    flameAt(r, an, sn('flameArm', s), [s * 0.05, -0.16, 0.12], mega ? 0.26 : 0.18, flame, core);
    for (let i = -1; i <= 1; i++) r.m(an, 'cone', gold, [s * 0.05 + i * 0.04, -0.29, 0.14], [0.014, 0.07, 0.014], [Math.PI / 2, 0, 0]);
    const ln = sn('leg', s);
    r.j(ln, 'body', s * 0.12, -0.16, 0);
    r.m(ln, 'sphere', body, [0, -0.06, 0], [0.12, 0.17, 0.13]);
    r.m(ln, 'torus', gold, [0, -0.08, 0], [0.1, 0.1, 0.1], [Math.PI / 2, 0, 0]);
    r.limb(ln, body, [0, -0.12, 0.01], [s * 0.02, -0.42, 0.04], 0.08, 0.055);
    r.m(ln, 'box', gold, [s * 0.02, -0.46, 0.1], [0.09, 0.03, 0.16]);
    for (let i = -1; i <= 1; i++) r.m(ln, 'cone', gold, [s * 0.02 + i * 0.045, -0.47, 0.19], [0.016, 0.085, 0.016], [Math.PI / 2, 0, 0]);
    flameAt(r, ln, sn('flameLeg', s), [0, -0.02, -0.08], mega ? 0.2 : 0.14, flame, core);
  }

  r.j('tail', 'body', 0, -0.14, -0.16);
  coneFan(r, 'tail', body, [0, 0, -0.12], mega ? 5 : 3, 0.14, mega ? 0.36 : 0.24, -1.7);
  return r;
}

registry['greninja'] = () => ({ rig: ninjaFrog(false), style: { bounce: 0.7, speed: 1.7, lean: 0.5 } });
registry['greninja-bond'] = () => ({ rig: ninjaFrog(true), style: { bounce: 0.7, speed: 2, lean: 0.6 } });
registry['charizard'] = () => ({ rig: dragon('normal'), style: { wing: 1, tail: 0.9, speed: 1 } });
registry['charizard-mega-x'] = () => ({ rig: dragon('x'), style: { wing: 0.85, tail: 0.9, speed: 1.1 } });
registry['charizard-mega-y'] = () => ({ rig: dragon('y'), style: { wing: 1.15, tail: 0.9, speed: 1 } });
registry['sceptile'] = () => ({ rig: lizardBlade(false), style: { speed: 1.9, lean: 0.6, tail: 1 } });
registry['sceptile-mega'] = () => ({ rig: lizardBlade(true), style: { speed: 2.1, lean: 0.7, tail: 1 } });
registry['blaziken'] = () => ({ rig: blaze(false), style: { bounce: 0.8, speed: 1.4, lean: 0.4 } });
registry['blaziken-mega'] = () => ({ rig: blaze(true), style: { bounce: 0.8, speed: 1.6, lean: 0.5 } });
