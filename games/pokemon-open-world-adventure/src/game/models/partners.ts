import * as THREE from 'three';
import { Rig, registry, mat, glow } from './builder.ts';

type V3 = [number, number, number];
const SIDES = [-1, 1] as const;
const side = (prefix: string, sign: number) => prefix + (sign < 0 ? 'L' : 'R');

/** Dedicated starter silhouettes. Existing species IDs, gameplay height and animation joints are retained. */
function eye(r: Rig, sign: number, p: V3, size: number, iris: string, slit = false) {
  const j = r.j(side('eye', sign), 'head', ...p, [0, sign * 0.24, sign * -0.06]);
  r.m(j, 'sphere', '#fff9e9', [0, 0, 0], [size, size * 1.24, size * 0.46]);
  r.m(j, 'sphere', iris, [0, -size * 0.04, size * 0.4], [size * 0.73, size * 1.02, size * 0.25]);
  r.m(j, 'sphere', '#17232b', [0, -size * 0.05, size * 0.6], [size * (slit ? 0.17 : 0.43), size * 0.79, size * 0.14]);
  r.m(j, 'sphere', '#ffffff', [-size * 0.22, size * 0.38, size * 0.73], [size * 0.2, size * 0.23, size * 0.09]);
}
function curve(r: Rig, parent: string, name: string, color: string, points: V3[], radius: number) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(path, 12, radius, 5, false), mat(color));
  m.name = name; r.joints[parent].add(m);
}
function foot(r: Rig, sign: number, color: string, pad: string, width: number, length: number, toes = false) {
  const ln = side('leg', sign), knee = side('knee', sign);
  r.j(ln, 'body', sign * width, -0.19, 0);
  r.m(ln, 'sphere', color, [0, -0.07, -0.01], [width * 0.8, 0.14, 0.105]);
  r.j(knee, ln, 0, -0.18, 0.005);
  r.m(knee, 'sphere', color, [0, -0.08, 0.015], [width * 0.56, 0.11, 0.065]);
  r.m(knee, 'sphere', color, [0, -0.17, 0.075], [width * 0.73, 0.055, length]);
  if (toes) for (let i = -1; i <= 1; i++) r.m(knee, 'sphere', pad, [i * width * 0.5, -0.17, 0.075 + length * 0.82], [0.018, 0.021, 0.033]);
}
function hand(r: Rig, sign: number, color: string, pad: string, x: number, fingers = false) {
  const an = side('arm', sign), elbow = side('elbow', sign);
  r.j(an, 'body', sign * x, 0.13, 0.015, [0, 0, sign * 0.12]);
  r.m(an, 'sphere', color, [sign * 0.015, -0.07, 0.01], [0.059, 0.105, 0.06]);
  r.j(elbow, an, sign * 0.02, -0.15, 0.02);
  r.m(elbow, 'sphere', color, [0, -0.045, 0.025], [0.046, 0.075, 0.047]);
  r.m(elbow, 'sphere', color, [0, -0.1, 0.055], [0.065, 0.05, 0.065]);
  if (fingers) for (let i = -1; i <= 1; i++) r.m(elbow, 'sphere', pad, [i * 0.033, -0.12, 0.105], [0.019, 0.021, 0.025]);
}

function charmander() {
  const r = new Rig(); r.h = 0.88; r.root.scale.setScalar(0.82); r.root.userData.partner = 'charmander';
  const orange = '#ee893f', cream = '#ffe2a2';
  r.j('body', 'root', 0, 0.57, 0);
  r.m('body', 'sphere', orange, [0, -0.015, -0.015], [0.235, 0.31, 0.21]);
  r.m('body', 'sphere', cream, [0, -0.045, 0.16], [0.175, 0.245, 0.085]);
  r.j('head', 'body', 0, 0.34, 0.055);
  r.m('head', 'sphere', orange, [0, 0.035, 0], [0.24, 0.225, 0.225]);
  r.m('head', 'sphere', orange, [0, -0.055, 0.16], [0.19, 0.105, 0.155]);
  r.m('head', 'sphere', cream, [0, -0.132, 0.16], [0.15, 0.03, 0.115]);
  SIDES.forEach((s) => {
    eye(r, s, [s * 0.13, 0.075, 0.175], 0.058, '#268caa');
    r.m('head', 'sphere', '#a94f2d', [s * 0.064, -0.018, 0.305], [0.012, 0.009, 0.007]);
    hand(r, s, orange, '#fff2d6', 0.225, true); foot(r, s, orange, '#fff2d6', 0.135, 0.115, true);
  });
  curve(r, 'head', 'gentle-smile', '#7d432b', [[-0.125, -0.09, 0.274], [0, -0.107, 0.302], [0.125, -0.09, 0.274]], 0.006);
  r.j('tail', 'body', 0, -0.16, -0.15);
  r.m('tail', 'sphere', orange, [0, 0, -0.11], [0.115, 0.105, 0.2]);
  r.j('tail2', 'tail', 0, 0.01, -0.26);
  r.m('tail2', 'sphere', orange, [0, 0.035, -0.13], [0.078, 0.08, 0.19], [-0.25, 0, 0]);
  r.j('tail3', 'tail2', 0, 0.11, -0.28);
  r.m('tail3', 'sphere', orange, [0, 0.07, -0.045], [0.05, 0.125, 0.065], [-0.3, 0, 0]);
  const flame = r.j('flame', 'tail3', 0, 0.16, -0.07);
  // Rounded, bent teardrop shell instead of a stack of rigid cones.
  const profile = [[0.08, 0], [0.48, 0.3], [0.56, 0.75], [0.36, 1.3], [0.2, 1.7], [0, 2.45]];
  for (const [scale, color] of [[1, '#ff7438'], [0.58, '#fff0a0']] as const) {
    const geo = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x * 0.15 * scale, y * 0.15 * scale)), 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + Math.pow(pos.getY(i) / 0.37, 2) * 0.065);
    geo.computeVertexNormals(); const mesh = new THREE.Mesh(geo, glow(color));
    if (scale < 1) mesh.position.z = 0.035;
    flame.add(mesh);
  }
  return { rig: r, style: { tail: 1.25, bounce: 0.75, locomotion: 'lizard' as const } };
}
function torchic() {
  const r = new Rig(); r.h = 0.72; r.root.scale.setScalar(0.72); r.root.userData.partner = 'torchic';
  const orange = '#f28b36', yellow = '#ffe092';
  r.j('body', 'root', 0, 0.45, 0);
  r.m('body', 'sphere', orange, [0, 0, 0], [0.27, 0.3, 0.245]);
  r.m('body', 'sphere', yellow, [0, -0.05, 0.19], [0.195, 0.22, 0.09]);
  r.j('head', 'body', 0, 0.3, 0.025);
  r.m('head', 'sphere', orange, [0, 0.025, 0], [0.235, 0.225, 0.22]);
  for (let i = -1; i <= 1; i++) r.m('head', 'sphere', '#f9ba50', [i * 0.065, 0.245 + (i === 0 ? 0.055 : 0), -0.025], [0.047, i === 0 ? 0.14 : 0.11, 0.055], [-0.3, 0, -i * 0.25]);
  r.m('head', 'sphere', '#f6cd5d', [0, -0.025, 0.228], [0.082, 0.044, 0.09]);
  r.m('head', 'sphere', '#d28a30', [0, -0.058, 0.225], [0.066, 0.022, 0.065]);
  for (const s of SIDES) {
    eye(r, s, [s * 0.121, 0.065, 0.18], 0.052, '#594331');
    r.j(side('arm', s), 'body', s * 0.235, 0.06, 0);
    for (let i = 0; i < 3; i++) r.m(side('arm', s), 'sphere', yellow, [s * (0.025 + i * 0.014), -0.045 - i * 0.045, -i * 0.014], [0.075 - i * 0.009, 0.1, 0.07], [0, 0, s * 0.28]);
    r.j(side('leg', s), 'body', s * 0.09, -0.25, 0);
    r.limb(side('leg', s), '#e2b050', [0, 0, 0], [0, -0.13, 0], 0.026);
    for (let i = -1; i <= 1; i++) r.m(side('leg', s), 'sphere', '#f5ce71', [i * 0.036, -0.14, 0.055], [0.022, 0.023, 0.078], [0, i * 0.23, 0]);
  }
  r.j('tail', 'body', 0, -0.02, -0.2);
  for (let i = -1; i <= 1; i++) r.m('tail', 'sphere', '#f6b74c', [i * 0.05, 0.02, -0.065], [0.04, 0.085, 0.09], [-0.5, 0, i * 0.3]);
  return { rig: r, style: { bounce: 0.95, speed: 1.25, locomotion: 'chick' as const } };
}
function treecko() {
  const r = new Rig(); r.h = 0.86; r.root.scale.setScalar(0.82); r.root.userData.partner = 'treecko';
  const green = '#71bb57', dark = '#438e4b';
  r.j('body', 'root', 0, 0.58, 0);
  r.m('body', 'sphere', green, [0, 0, 0], [0.16, 0.28, 0.15]);
  r.m('body', 'sphere', '#e39a8c', [0, -0.01, 0.12], [0.112, 0.205, 0.045]);
  r.j('head', 'body', 0, 0.31, 0.045);
  r.m('head', 'sphere', green, [0, 0.02, 0], [0.255, 0.155, 0.22]);
  r.m('head', 'sphere', green, [0, -0.045, 0.16], [0.19, 0.075, 0.105]);
  for (const s of SIDES) {
    eye(r, s, [s * 0.145, 0.055, 0.16], 0.062, '#efcf61', true);
    r.m('head', 'sphere', dark, [s * 0.158, 0.125, 0.148], [0.075, 0.024, 0.06], [0, 0, -s * 0.12]);
    hand(r, s, green, '#c3d982', 0.16, true); foot(r, s, green, '#c3d982', 0.105, 0.13, true);
  }
  curve(r, 'head', 'gecko-mouth', '#3b6c3c', [[-0.14, -0.061, 0.23], [0, -0.078, 0.265], [0.14, -0.061, 0.23]], 0.005);
  r.j('tail', 'body', 0, -0.16, -0.14, [-0.3, 0, 0]);
  r.m('tail', 'sphere', dark, [0, 0.045, -0.17], [0.16, 0.13, 0.235]);
  r.j('tail2', 'tail', 0, 0.03, -0.33);
  r.m('tail2', 'sphere', green, [0, 0.055, -0.15], [0.17, 0.11, 0.23], [-0.15, 0, 0]);
  curve(r, 'tail2', 'tail-seam', dark, [[0, 0.163, 0], [0, 0.17, -0.16], [0, 0.13, -0.31]], 0.009);
  return { rig: r, style: { speed: 1.35, lean: 0.35, tail: 0.8, bounce: 0.55, locomotion: 'gecko' as const } };
}
function froakie() {
  const r = new Rig(); r.h = 0.78; r.root.scale.setScalar(0.78); r.root.userData.partner = 'froakie';
  const blue = '#68bce1', white = '#f3f6e9';
  r.j('body', 'root', 0, 0.53, 0);
  r.m('body', 'sphere', blue, [0, -0.02, 0], [0.19, 0.235, 0.18]);
  r.m('body', 'sphere', white, [0, -0.045, 0.145], [0.135, 0.18, 0.075]);
  r.j('head', 'body', 0, 0.245, 0.03);
  r.m('head', 'sphere', blue, [0, 0, 0], [0.265, 0.165, 0.21]);
  r.m('head', 'sphere', blue, [0, -0.055, 0.15], [0.19, 0.07, 0.1]);
  r.m('head', 'sphere', white, [0, -0.09, 0.12], [0.16, 0.036, 0.1]);
  for (const s of SIDES) {
    r.m('head', 'sphere', blue, [s * 0.145, 0.13, 0.04], [0.09, 0.115, 0.09]);
    eye(r, s, [s * 0.145, 0.14, 0.105], 0.07, '#eed065', true);
    hand(r, s, blue, white, 0.195, true); foot(r, s, blue, white, 0.14, 0.15, true);
  }
  curve(r, 'head', 'frog-smile', '#3a778c', [[-0.125, -0.06, 0.217], [0, -0.077, 0.245], [0.125, -0.06, 0.217]], 0.005);
  r.j('ruff', 'body', 0, 0.18, -0.015);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2;
    r.m('ruff', 'sphere', white, [Math.cos(a) * 0.185, Math.sin(a * 2) * 0.018, Math.sin(a) * 0.14], [0.075, 0.07, 0.078]);
  }
  for (let i = 0; i < 3; i++) r.m('ruff', 'sphere', '#dcecef', [(i - 1) * 0.06, -0.04, -0.15], [0.068, 0.06, 0.065]);
  return { rig: r, style: { speed: 1.1, bounce: 0.85, locomotion: 'frog' as const } };
}
registry.charmander = charmander;
registry.torchic = torchic;
registry.treecko = treecko;
registry.froakie = froakie;
