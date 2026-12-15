import * as THREE from 'three';
import { Rig, registry, mat, glow, wingGeo, starGeo } from './builder.ts';
import { WILD, GUARDIANS, type ModelSpec } from '../data/species.ts';

type V3 = [number, number, number];
const L = (n: string, s: number) => n + (s < 0 ? 'L' : 'R');

function quad(sp: ModelSpec): Rig {
  const { c, c2 = '#fff', x = [] } = sp;
  const has = (f: string) => x.includes(f);
  const r = new Rig();
  const fat = has('fat'), horse = has('horse') || has('longlegs');
  const lh = horse ? 0.42 : 0.2, bh = fat ? 0.46 : has('tallbody') ? 0.3 : 0.24, bl = fat ? 0.48 : 0.4;
  r.h = lh + bh * 2 + 0.2;
  r.j('body', 'root', 0, lh + bh, 0);
  if (has('wool')) {
    for (let i = 0; i < 9; i++) r.m('body', 'sphere', c, [Math.sin(i * 2.4) * 0.16, Math.cos(i * 1.7) * 0.12 + 0.05, (i / 8 - 0.5) * 0.5], [0.22, 0.22, 0.22]);
    r.m('body', 'sphere', c, [0, 0.05, 0], [0.3, 0.3, 0.36]);
  } else r.m('body', 'sphere', c, [0, 0, 0], [bh * 1.0, bh, bl]);
  if (!has('wool')) r.m('body', 'sphere', c2, [0, -bh * 0.35, bl * 0.2], [bh * 0.8, bh * 0.65, bl * 0.75]);
  if (has('belly')) r.m('body', 'sphere', c2, [0, -0.05, bl * 0.35], [bh * 0.7, bh * 0.8, bl * 0.5]);
  const hx = horse ? 0.2 : 0;
  r.j('head', 'body', 0, bh * 0.55 + hx, bl * 0.85);
  if (horse) r.limb('body', c, [0, bh * 0.3, bl * 0.5], [0, bh * 0.55 + hx, bl * 0.85], 0.12, 0.1);
  const hs = has('bear') || fat ? 1.2 : 1;
  r.m('head', 'sphere', c, [0, 0, 0], [0.2 * hs, 0.18 * hs, 0.2 * hs]);
  const sn = horse || has('longlegs') ? 0.22 : has('bear') ? 0.15 : 0.1;
  r.m('head', 'sphere', has('bear') ? c2 : c, [0, -0.05, 0.17 + sn * 0.5], [0.09 * hs, 0.08 * hs, sn]);
  r.m('head', 'sphere', '#201418', [0, -0.03, 0.2 + sn * 1.3], [0.025, 0.02, 0.02]);
  r.eye('head', 0.09 * hs, 0.05, 0.14 * hs, 0.045 * hs); r.eye('head', -0.09 * hs, 0.05, 0.14 * hs, 0.045 * hs);
  if (has('cheeks')) for (const s of [-1, 1]) r.m('head', 'sphere', '#e8402a', [s * 0.15, -0.04, 0.1], [0.04, 0.04, 0.03]);
  if (has('fangs')) for (const s of [-1, 1]) r.m('head', 'cone', '#fff', [s * 0.03, -0.1, 0.24], [0.012, 0.035, 0.012], [Math.PI, 0, 0]);
  if (has('ears') || has('longears') || has('bear')) {
    const long = has('longears');
    for (const s of [-1, 1]) {
      const en = L('ear', s); r.j(en, 'head', s * 0.12, 0.15, -0.03);
      if (has('bear')) r.m(en, 'sphere', c, [0, 0.02, 0], [0.07, 0.07, 0.04]);
      else r.m(en, 'cone', long ? c : c, [0, long ? 0.16 : 0.08, 0], [0.06, long ? 0.2 : 0.1, 0.03], [0, 0, -s * 0.2]);
      if (long && has('bolttail')) r.m(en, 'cone', '#201418', [0, 0.3, 0], [0.04, 0.06, 0.03], [0, 0, -s * 0.2]);
    }
  }
  if (has('horn')) r.m('head', 'cone', '#f0f0f8', [0, 0.22, 0.08], [0.03, 0.22, 0.03], [0.3, 0, 0]);
  if (has('crest')) for (const s of [-1, 1]) r.m('head', 'cone', c2, [s * 0.05, 0.2, -0.1], [0.035, 0.28, 0.03], [-1, 0, s * 0.15]);
  if (has('horns')) for (const s of [-1, 1]) r.m('head', 'cone', '#e8e0c0', [s * 0.12, 0.17, 0.02], [0.03, 0.12, 0.03], [0, 0, -s * 0.5]);
  if (has('skull')) r.m('head', 'sphere', '#eee8d8', [0, 0.14, 0.05], [0.12, 0.05, 0.1]);
  if (has('mane') || has('ruff')) {
    const big = has('mane') ? 0.28 : 0.2;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; r.m('head', 'sphere', has('ruff') ? c2 : c2 === '#fff' ? c : c2, [Math.cos(a) * big * 0.7, Math.sin(a) * big * 0.7 - 0.02, -0.12], [0.1, 0.12, 0.1]); }
  }
  if (has('star')) r.m('head', 'sphere', '#ffd84a', [0, 0.17, 0.1], [0.04, 0.03, 0.03]);
  if (has('coin')) r.m('head', 'cyl', '#ffd84a', [0, 0.17, 0.16], [0.05, 0.01, 0.05], [Math.PI / 2, 0, 0]);
  const zs = [bl * 0.58, -bl * 0.55];
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
    const n = 'leg' + (k ? 'B' : 'F') + (s < 0 ? 'L' : 'R');
    r.j(n, 'body', s * bh * 0.7, -bh * 0.5, zs[k]);
    r.limb(n, c, [0, 0, 0], [0, -(lh + bh * 0.45), 0.02], 0.065, 0.055);
    r.m(n, 'sphere', c, [0, -lh * 0.4, 0], [horse ? 0.065 : 0.085, lh * 0.65, 0.085]);
    r.m(n, 'sphere', c2 === '#fff' ? c : c2, [0, -(lh + bh * 0.48), 0.05], [0.07, 0.04, 0.09]);
  }
  if (has('hump') || has('volcano')) for (let i = 0; i < 2; i++) r.m('body', 'cone', has('volcano') ? '#ff8a2a' : c2, [0, bh * 0.9, -0.1 + i * 0.2], [0.14, 0.25, 0.14]);
  if (has('shell')) { r.m('body', 'sphere', c2, [0, bh * 0.5, -0.05], [bh * 1.05, bh * 0.8, bl * 0.9]); r.m('body', 'sphere', '#e8402a', [0, bh * 0.75, -0.05], [bh * 0.5, bh * 0.4, bl * 0.4]); }
  if (has('bulb')) { r.m('body', 'sphere', c2, [0, bh * 0.95, -0.12], [0.2, 0.2, 0.2]); r.m('body', 'cone', '#58c848', [0, bh * 1.35, -0.12], [0.12, 0.18, 0.12]); }
  if (has('coral')) for (let i = 0; i < 5; i++) r.m('body', 'cone', '#ff8aa8', [(i - 2) * 0.1, bh * 1.1, 0], [0.04, 0.2, 0.04], [0, 0, (i - 2) * 0.3]);
  if (has('stripes')) for (let i = 0; i < 3; i++) r.m('body', 'box', '#2a2a30', [0, bh * 0.82, -0.18 + i * 0.16], [bh * 0.5, 0.015, 0.03]);
  if (has('smoke')) r.m('body', 'sphere', '#aaaaaa', [0, bh * 1.2, -0.05], [0.07, 0.07, 0.07]);
  // tail
  r.j('tail', 'body', 0, bh * 0.2, -bl * 0.9);
  if (has('bolttail')) { r.m('tail', 'box', c, [0, 0.12, -0.08], [0.02, 0.15, 0.025], [0.5, 0, 0.3]); r.m('tail', 'box', c, [0.05, 0.3, -0.1], [0.02, 0.12, 0.025], [0.5, 0, -0.3]); r.m('tail', 'box', c, [0.0, 0.46, -0.13], [0.1, 0.1, 0.02], [0.5, 0, 0]); }
  else if (has('ninetails')) {
    for (let i = 0; i < 6; i++) {
      const fan = (i - 2.5) * 0.085;
      r.m('tail', 'sphere', c, [fan, 0.12 + (i % 2) * 0.08, -0.18], [0.09, 0.12, 0.23], [0.7, 0, -(i - 2.5) * 0.2]);
      r.m('tail', 'sphere', '#e98a43', [fan * 1.5, 0.29 + (i % 2) * 0.08, -0.31], [0.1, 0.12, 0.1]);
    }
  }
  else if (has('fluff')) r.m('tail', 'sphere', c2, [0, 0.1, -0.15], [0.12, 0.16, 0.2], [0.6, 0, 0]);
  else if (has('fireTail')) r.fire('tail', 'flameT', 0, 0.05, -0.1, 0.2, '#ff7a1a', '#ffe45a');
  else if (has('tail') || has('mane')) r.m('tail', 'cone', has('mane') ? c2 === '#fff' ? c : c2 : c, [0, 0.05, -0.2], [0.07, 0.3, 0.07], [-1.9, 0, 0]);
  if (has('horse') && has('fireTail') === false) r.fire('head', 'flameM', 0, 0.2, -0.1, 0.2, '#ff7a1a', '#ffe45a');
  if (has('horse') && has('fireTail')) for (let i = 0; i < 4; i++) r.fire('body', 'flameMane' + i, 0, bh + 0.1, bl * 0.4 - i * 0.14, 0.12, '#ff7a1a', '#ffe45a');
  return r;
}

function bird(sp: ModelSpec): Rig {
  const { c, c2 = '#fff', c3 = '#f0a030', x = [] } = sp;
  const has = (f: string) => x.includes(f);
  const r = new Rig(); r.h = 0.6;
  r.j('body', 'root', 0, 0.38, 0);
  r.m('body', 'sphere', c, [0, 0, 0], [0.19, 0.19, 0.3]); r.m('body', 'sphere', c2, [0, -0.06, 0.06], [0.15, 0.13, 0.22]);
  r.j('head', 'body', 0, 0.14, 0.27);
  r.m('head', 'sphere', has('gull') || has('cotton') ? c2 : c, [0, 0.02, 0], [0.13, 0.12, 0.13]);
  r.m('head', 'cone', c3, [0, -0.01, 0.17], [0.04, 0.1, 0.035], [Math.PI / 2, 0, 0]);
  r.eye('head', 0.07, 0.05, 0.08, 0.035); r.eye('head', -0.07, 0.05, 0.08, 0.035);
  if (has('crest')) r.m('head', 'cone', c3, [0, 0.14, -0.04], [0.04, 0.2, 0.04], [-0.8, 0, 0]);
  if (has('steel')) for (let i = 0; i < 3; i++) r.m('head', 'cone', '#d0d8e8', [0, 0.1 + i * 0.02, -0.04 - i * 0.05], [0.025, 0.12, 0.025], [-1.2, 0, 0]);
  const span = has('big') ? 0.95 : has('cotton') ? 0.4 : 0.6;
  for (const s of [-1, 1]) {
    const wn = L('wing', s); r.j(wn, 'body', s * 0.15, 0.08, 0.04);
    if (has('cotton')) { for (let i = 0; i < 5; i++) r.m(wn, 'sphere', '#ffffff', [s * (0.14 + i * 0.1), 0.02, -0.04 - Math.abs(i - 2) * 0.01], [0.14, 0.07, 0.14]); }
  }
  // membranes added via real meshes (loop above only for cotton)
  for (const s of [-1, 1]) {
    if (!has('cotton')) {
      const m = new THREE.Mesh(wingGeo(span, 0.32, s as 1 | -1, !has('steel')), mat(has('gull') ? '#dfe6f2' : c, { side: THREE.DoubleSide }));
      r.joints[L('wing', s)].add(m);
      const tip = new THREE.Mesh(wingGeo(span * 0.35, 0.22, s as 1 | -1, false), mat(has('gull') ? '#2a2a38' : c3, { side: THREE.DoubleSide }));
      tip.position.x = s * span * 0.66; r.joints[L('wing', s)].add(tip);
    }
    const ln = L('leg', s); r.j(ln, 'body', s * 0.07, -0.15, 0.02);
    r.limb(ln, c3, [0, 0, 0], [0, -0.16, 0], 0.014, 0.012);
  }
  r.j('tail', 'body', 0, 0, -0.27);
  for (let i = -1; i <= 1; i++) r.m('tail', 'cone', i ? c : c3, [i * 0.05, 0, -0.1], [0.04, 0.2, 0.02], [-1.7, 0, -i * 0.3]);
  return r;
}

function fish(sp: ModelSpec): Rig {
  const { c, c2 = '#fff', x = [] } = sp;
  const has = (f: string) => x.includes(f);
  const r = new Rig(); r.h = 0.6; r.flat = true;
  r.j('body', 'root', 0, 0.3, 0);
  if (has('seahorse')) {
    for (let i = 0; i < 4; i++) r.m('body', 'sphere', i % 2 ? c2 : c, [0, i * 0.12 - 0.1, -i * 0.04], [0.12 - i * 0.012, 0.09, 0.12 - i * 0.012]);
    r.j('head', 'body', 0, 0.38, 0.0); r.m('head', 'sphere', c, [0, 0, 0], [0.12, 0.11, 0.12]); r.m('head', 'cyl', c2, [0, -0.02, 0.2], [0.035, 0.1, 0.035], [Math.PI / 2, 0, 0]);
    r.eye('head', 0.08, 0.04, 0.07, 0.035); r.eye('head', -0.08, 0.04, 0.07, 0.035);
    r.j('tail', 'body', 0, -0.15, -0.1); r.m('tail', 'torus', c, [0, -0.05, -0.05], [0.07, 0.07, 0.2]);
    return r;
  }
  const whale = has('whale');
  r.m('body', 'sphere', c, [0, 0, 0], [whale ? 0.34 : 0.2, whale ? 0.32 : 0.24, whale ? 0.5 : 0.4]);
  r.m('body', 'sphere', c2, [0, -0.08, 0.05], [whale ? 0.3 : 0.17, whale ? 0.24 : 0.17, whale ? 0.45 : 0.34]);
  r.j('head', 'body', 0, 0, 0.35);
  r.eye('head', 0.14, 0.08, 0.0, 0.05); r.eye('head', -0.14, 0.08, 0.0, 0.05);
  if (has('whiskers')) for (const s of [-1, 1]) r.limb('head', '#f0d060', [s * 0.06, -0.06, 0.05], [s * 0.2, -0.14, 0.12], 0.012, 0.008);
  r.j('tail', 'body', 0, 0, -0.36);
  r.m('tail', 'cone', c2, [0, 0, -0.18], [0.03, 0.2, 0.2], [-Math.PI / 2, 0, 0]);
  r.m('body', 'cone', c, [0, 0.24, -0.02], [0.02, 0.15, 0.2], [-0.4, 0, 0]);
  for (const s of [-1, 1]) {
    const wn = L('wing', s); r.j(wn, 'body', s * 0.17, -0.04, 0.1);
    const m = new THREE.Mesh(wingGeo(has('fins') ? 0.4 : 0.22, 0.2, s as 1 | -1, false), mat(has('fins') ? '#f070a0' : c2, { side: THREE.DoubleSide })); r.joints[wn].add(m);
  }
  if (whale) r.m('body', 'cone', '#9ad8ff', [0, 0.45, 0.2], [0.03, 0.12, 0.03]);
  return r;
}

function blob(sp: ModelSpec): Rig {
  const { c, c2 = '#4aa84a', x = [] } = sp;
  const has = (f: string) => x.includes(f);
  const r = new Rig(); r.h = 0.6; r.flat = true;
  const fl = has('float');
  r.j('body', 'root', 0, fl ? 0.8 : 0.34, 0);
  if (has('tall')) {
    r.limb('body', '#e0d060', [0, -0.3, 0], [0, 0.15, 0], 0.04, 0.03);
    r.m('body', 'sphere', c, [0, 0.38, 0], [0.18, 0.2, 0.18]); r.m('body', 'cone', '#4aa84a', [0, 0.6, 0], [0.1, 0.15, 0.1]);
    r.eye('body', 0.07, 0.4, 0.14, 0.04); r.eye('body', -0.07, 0.4, 0.14, 0.04);
    for (const s of [-1, 1]) r.m('body', 'sphere', c2, [s * 0.22, 0.1, 0], [0.12, 0.04, 0.06], [0, 0, s * 0.4]);
    r.j('legL', 'body', -0.05, -0.3, 0); r.j('legR', 'body', 0.05, -0.3, 0);
    return r;
  }
  r.m('body', 'sphere', c, [0, 0, 0], [0.3, 0.28, 0.3]);
  if (has('lava')) { r.m('body', 'sphere', c2, [0, 0.05, 0.1], [0.2, 0.18, 0.2], undefined, glow(c2)); r.m('body', 'sphere', '#ff9a2a', [0, 0.3, 0], [0.12, 0.1, 0.12], undefined, glow('#ff9a2a')); }
  if (has('swirl')) r.m('body', 'torus', '#101830', [0, -0.02, 0.28], [0.1, 0.1, 0.2], [0, 0, 0]);
  r.eye('body', 0.11, 0.08, 0.25, 0.055); r.eye('body', -0.11, 0.08, 0.25, 0.055);
  if (has('leaves')) for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; r.m('body', 'cone', c2, [Math.cos(a) * 0.1, 0.34, Math.sin(a) * 0.1], [0.05, 0.22, 0.09], [Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5]); }
  if (has('lily')) r.m('body', 'cyl', '#4aa84a', [0, 0.3, 0], [0.34, 0.02, 0.34]);
  if (has('tailfin')) { r.j('tail', 'body', 0, 0, -0.28); r.m('tail', 'cone', c, [0, 0, -0.12], [0.02, 0.15, 0.1], [-Math.PI / 2, 0, 0]); }
  if (has('balloon')) { r.m('body', 'sphere', c, [0, 0.12, 0], [0.38, 0.38, 0.38]); for (const s of [-1, 1]) r.limb('body', '#e03a5a', [s * 0.1, -0.3, 0], [s * 0.25, -0.7, 0], 0.02, 0.02); }
  for (const s of [-1, 1]) {
    if (fl) { const wn = L('wing', s); r.j(wn, 'body', s * 0.28, 0.1, 0); r.m(wn, 'sphere', c2, [s * 0.1, 0, 0], [0.14, 0.04, 0.12]); }
    else { const ln = L('leg', s); r.j(ln, 'body', s * 0.12, -0.26, 0.04); r.m(ln, 'sphere', c2 === '#4aa84a' ? c : c2, [0, -0.04, 0.04], [0.07, 0.05, 0.09]); }
  }
  return r;
}

function worm(sp: ModelSpec): Rig {
  const r = new Rig(); r.h = 0.4; r.flat = true;
  r.j('body', 'root', 0, 0.12, 0);
  r.m('body', 'sphere', sp.c, [0, 0.05, 0.22], [0.17, 0.17, 0.17]);
  r.eye('body', 0.08, 0.1, 0.35, 0.05); r.eye('body', -0.08, 0.1, 0.35, 0.05);
  for (const s of [-1, 1]) r.limb('body', sp.c2 ?? '#e04a3a', [s * 0.03, 0.2, 0.25], [s * 0.1, 0.34, 0.28], 0.015, 0.012);
  let prev = 'body';
  for (let i = 1; i <= 5; i++) { const n = 'seg' + i; r.j(n, prev, 0, 0, -0.16); r.m(n, 'sphere', i % 2 ? sp.c : '#f0f0a0', [0, 0.04, 0.0], [0.15 - i * 0.012, 0.15 - i * 0.012, 0.13]); prev = n; }
  return r;
}
function squid(sp: ModelSpec): Rig {
  const r = new Rig(); r.h = 0.8; r.flat = true;
  r.j('body', 'root', 0, 0.55, 0);
  r.m('body', 'sphere', sp.c, [0, 0.12, 0], [0.3, 0.3, 0.3]);
  for (const s of [-1, 1]) { r.m('body', 'sphere', sp.c2 ?? '#e04a5a', [s * 0.12, 0.3, 0.12], [0.07, 0.07, 0.07], undefined, glow(sp.c2 ?? '#e04a5a')); r.eye('body', s * 0.12, 0.1, 0.27, 0.045, '#d02a2a', '#ffe0e0'); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const n = 'tent' + (i + 1); r.j(n, 'body', Math.cos(a) * 0.14, -0.12, Math.sin(a) * 0.14); r.m(n, 'cone', '#6a8ae8', [0, -0.2, 0], [0.035, 0.22, 0.035], [Math.PI, 0, 0]); }
  return r;
}
function crab(sp: ModelSpec): Rig {
  const r = new Rig(); r.h = 0.5;
  r.j('body', 'root', 0, 0.2, 0);
  r.m('body', 'sphere', sp.c, [0, 0, 0], [0.3, 0.15, 0.22]); r.m('body', 'sphere', sp.c2 ?? '#fff', [0, 0.1, 0], [0.18, 0.07, 0.12]);
  for (const s of [-1, 1]) {
    r.limb('body', '#f0f0e0', [s * 0.08, 0.12, 0.15], [s * 0.1, 0.25, 0.16], 0.015, 0.015); r.eye('body', s * 0.1, 0.27, 0.16, 0.04);
    const an = L('arm', s); r.j(an, 'body', s * 0.28, 0.02, 0.15);
    r.limb(an, sp.c, [0, 0, 0], [s * 0.12, 0, 0.12], 0.04, 0.04);
    r.m(an, 'sphere', sp.c, [s * 0.14, 0, 0.2], [0.14, 0.08, 0.1]); r.m(an, 'cone', sp.c2 ?? '#fff', [s * 0.14, 0.02, 0.32], [0.04, 0.1, 0.03], [Math.PI / 2, 0, 0]);
    const ln = L('leg', s); r.j(ln, 'body', s * 0.22, -0.05, -0.05);
    r.limb(ln, sp.c, [0, 0, 0], [s * 0.1, -0.1, -0.05], 0.015, 0.012);
    for (let i = 0; i < 2; i++) r.limb('body', sp.c, [s * 0.2, -0.05, -0.1 + i * 0.1], [s * 0.34, -0.15, -0.1 + i * 0.12], 0.015, 0.012);
  }
  return r;
}
function star(sp: ModelSpec): Rig {
  const r = new Rig(); r.h = 0.7; r.flat = true;
  r.j('body', 'root', 0, 0.45, 0);
  r.j('spinStar', 'body', 0, 0, 0);
  const g = new THREE.Mesh(starGeo(0.45, 0.14, 5), mat(sp.c));
  const g2 = new THREE.Mesh(starGeo(0.45, 0.14, 5), mat(sp.c)); g2.rotation.z = Math.PI / 5;
  r.joints.spinStar.add(g, g2);
  r.m('body', 'sphere', sp.c2 ?? '#e03a4a', [0, 0, 0.1], [0.12, 0.12, 0.08], undefined, glow(sp.c2 ?? '#e03a4a'));
  return r;
}
function ray(sp: ModelSpec): Rig {
  const { c, c2 = '#fff', x = [] } = sp;
  const has = (f: string) => x.includes(f);
  const r = new Rig(); r.h = 0.8; r.flat = true;
  r.j('body', 'root', 0, 0.4, 0);
  r.m('body', 'sphere', c, [0, 0, 0], [0.4, 0.14, 0.4]); r.m('body', 'sphere', c2, [0, -0.08, 0.03], [0.34, 0.09, 0.34]);
  if (has('shell')) { r.m('body', 'sphere', '#c8b898', [0, 0.18, -0.1], [0.35, 0.24, 0.35]); for (let i = 0; i < 5; i++) r.m('body', 'cone', '#d8d0b0', [(i - 2) * 0.12, 0.42, -0.1], [0.04, 0.12, 0.04]); }
  if (has('neck')) { r.limb('body', c, [0, 0.05, 0.3], [0, 0.4, 0.5], 0.1, 0.09); r.j('head', 'body', 0, 0.45, 0.5); r.m('head', 'sphere', c, [0, 0, 0], [0.15, 0.14, 0.16]); r.eye('head', 0.08, 0.04, 0.12, 0.04); r.eye('head', -0.08, 0.04, 0.12, 0.04); }
  else { r.j('head', 'body', 0, 0, 0.4); r.eye('head', 0.18, 0.06, 0, 0.05); r.eye('head', -0.18, 0.06, 0, 0.05); for (const s of [-1, 1]) r.m('head', 'cone', c2, [s * 0.12, 0.02, 0.2], [0.04, 0.2, 0.04], [Math.PI / 2, 0, s * 0.1]); }
  r.j('tail', 'body', 0, 0, -0.38); r.limb('tail', c2, [0, 0, 0], [0, 0, -0.5], 0.05, 0.015);
  for (const s of [-1, 1]) {
    const wn = L('wing', s); r.j(wn, 'body', s * 0.3, 0, 0.05);
    const m = new THREE.Mesh(wingGeo(has('shell') ? 0.5 : 1.1, has('shell') ? 0.35 : 0.8, s as 1 | -1, false), mat(c, { side: THREE.DoubleSide })); r.joints[wn].add(m);
  }
  return r;
}
function serp(sp: ModelSpec): Rig {
  const { c, c2 = '#fff', c3 = '#e0b030', x = [] } = sp;
  const sky = x.includes('sky');
  const r = new Rig(); r.h = 1; r.flat = true;
  r.j('body', 'root', 0, 0.8, 0);
  r.m('body', 'sphere', c, [0, 0, 0], [0.34, 0.3, 0.45]);
  r.m('body', 'sphere', c2, [0, -0.1, 0.1], [0.3, 0.18, 0.4]);
  r.m('body', 'cone', c3, [0, 0.35, -0.1], [0.05, 0.35, 0.05], [-0.7, 0, 0]);
  if (sky) { for (const s of [-1, 1]) r.m('body', 'cone', c2, [s * 0.3, 0.05, 0.08], [0.04, 0.4, 0.03], [-1.3, 0, -s * 0.7]); r.m('body', 'cone', c3, [0, 0.1, 0.46], [0.03, 0.1, 0.03], [Math.PI / 2, 0, 0]); }
  r.m('body', 'cone', '#f4f4f4', [0.12, -0.12, 0.42], [0.025, 0.08, 0.025], [Math.PI, 0, 0]); r.m('body', 'cone', '#f4f4f4', [-0.12, -0.12, 0.42], [0.025, 0.08, 0.025], [Math.PI, 0, 0]);
  for (const s of [-1, 1]) { r.eye('body', s * 0.22, 0.1, 0.32, 0.06, sky ? '#e03a3a' : '#101018', sky ? '#ffe840' : '#fff'); }
  let prev = 'body';
  const n = sky ? 12 : 8;
  for (let i = 1; i <= n; i++) {
    const nm = 'seg' + i; r.j(nm, prev, 0, -0.02 * i * 0.2, -0.38);
    const rad = Math.max(0.1, 0.32 - i * (sky ? 0.02 : 0.025));
    r.m(nm, 'sphere', i % 2 || !sky ? c : c3, [0, 0, 0], [rad, rad, 0.28]);
    if (!sky && i % 2 === 0) r.m(nm, 'sphere', c2, [0, -rad * 0.4, 0.05], [rad * 0.9, rad * 0.6, 0.2]);
    if (!sky && i < 6) r.m(nm, 'cone', '#f0d060', [0, rad, 0], [0.03, 0.18, 0.1]);
    prev = nm;
  }
  r.m(prev, 'cone', sky ? c3 : c, [0, 0, -0.35], [0.1, 0.3, 0.06], [-Math.PI / 2, 0, 0]);
  return r;
}

export function buildWild(sp: ModelSpec): Rig {
  switch (sp.t) {
    case 'quad': return quad(sp);
    case 'bird': return bird(sp);
    case 'fish': return fish(sp);
    case 'blob': return blob(sp);
    case 'worm': return worm(sp);
    case 'squid': return squid(sp);
    case 'crab': return crab(sp);
    case 'star': return star(sp);
    case 'ray': return ray(sp);
    case 'serp': return serp(sp);
    default: return quad(sp);
  }
}
for (const s of [...WILD, ...GUARDIANS]) if (s.model.t !== 'play') registry[s.id] = () => ({ rig: buildWild(s.model), style: { bounce: s.model.t === 'blob' ? 1.7 : s.model.x?.includes('horse') ? 0.5 : 0.85, speed: s.tmp === 'predator' ? 1.4 : s.model.x?.includes('fat') || s.model.x?.includes('shell') ? 0.65 : s.model.t === 'worm' ? 0.75 : 1, tail: s.model.x?.includes('tail') ? 1.4 : 0.7, amp: s.model.x?.includes('fat') ? 0.6 : 1 } });
registry.__fallback = () => ({ rig: quad({ t: 'quad', c: '#cccccc' }) });
export type { V3 };
