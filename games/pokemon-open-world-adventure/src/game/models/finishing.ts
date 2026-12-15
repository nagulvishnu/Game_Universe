// Applied after the dedicated builders: retain gameplay heights, attachment names and IDs.
import { Rig, registry, glow, type Style } from './builder.ts';
import { WILD, GMAX_SPECIES } from '../data/species.ts';

const evolved: Record<string, Style['locomotion']> = {
  charmeleon: 'lizard', charizard: 'lizard', 'charizard-mega-x': 'lizard', 'charizard-mega-y': 'lizard',
  combusken: 'strider', blaziken: 'strider', 'blaziken-mega': 'strider',
  grovyle: 'gecko', sceptile: 'gecko', 'sceptile-mega': 'gecko', frogadier: 'frog', greninja: 'strider', 'greninja-bond': 'strider',
};
for (const [id, locomotion] of Object.entries(evolved)) {
  const build = registry[id];
  registry[id] = () => {
    const result = build(), r = result.rig;
    r.root.userData.partner = id;
    result.style = { ...result.style, locomotion };
    // Individual character accents, rather than another scaled starter.
    if (id === 'charmeleon') {
      for (const s of [-1, 1]) r.m('head', 'sphere', '#c93824', [s * 0.12, 0.1, 0.15], [0.09, 0.025, 0.065], [0, 0, -s * 0.25]);
    }
    if (id === 'combusken') {
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) r.m(s < 0 ? 'armL' : 'armR', 'cone', '#fff2da', [s * 0.02 + (k - 1) * 0.035, -0.28, 0.07], [0.013, 0.06, 0.013], [0.7, 0, 0]);
    }
    if (id === 'grovyle') {
      // Swept single head leaf with a visible midrib.
      r.limb('head', '#d0ed92', [0, 0.12, -0.05], [0, 0.2, -0.45], 0.015, 0.006);
    }
    if (id === 'frogadier') {
      r.j('ruff', 'body', 0, 0.2, 0.04);
      for (let k = 0; k < 7; k++) r.m('ruff', 'sphere', '#e8f7ff', [(k - 3) * 0.065, Math.abs(k - 3) * 0.014, 0.12], [0.065, 0.06, 0.05]);
    }
    if (id.startsWith('charizard')) {
      // Visible lower jaw and teeth on the developed dragon muzzle.
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) r.m('head', 'cone', '#fff4d9', [s * 0.115, -0.07, 0.26 + k * 0.055], [0.014, 0.035, 0.014], [Math.PI, 0, 0]);
      if (id.endsWith('-x')) for (const s of [-1, 1]) r.fire('head', s < 0 ? 'flameCheekL' : 'flameCheekR', s * 0.19, -0.02, 0.25, 0.11, '#279dff', '#b9f4ff');
    }
    if (id.startsWith('blaziken')) for (const s of [-1, 1]) {
      const joint = s < 0 ? 'armL' : 'armR';
      r.fire(joint, s < 0 ? 'flameWristL' : 'flameWristR', 0, -0.23, 0.035, id.endsWith('mega') ? 0.15 : 0.08, '#ff742b', '#ffe9a0');
    }
    if (id.startsWith('sceptile')) for (const s of [-1, 1]) r.m('head', 'sphere', '#d93d31', [s * 0.09, -0.065, 0.24], [0.08, 0.018, 0.018]);
    return result;
  };
}

// Pikachu needs a mouse silhouette, not the default four-legged mammal.
registry.pikachu = () => {
  const r = new Rig(), c = '#ffda35'; r.h = 1;
  r.j('body', 'root', 0, 0.4, 0); r.m('body', 'sphere', c, [0, 0, 0], [0.23, 0.29, 0.19]);
  r.j('head', 'body', 0, 0.32, 0.035); r.m('head', 'sphere', c, [0, 0, 0], [0.27, 0.24, 0.21]);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    r.eye('head', s * 0.105, 0.04, 0.19, 0.045);
    r.m('head', 'sphere', '#ec4939', [s * 0.205, -0.055, 0.15], [0.055, 0.05, 0.028]);
    r.j('ear' + side, 'head', s * 0.16, 0.16, -0.02, [0, 0, -s * 0.3]);
    r.m('ear' + side, 'sphere', c, [0, 0.15, 0], [0.06, 0.23, 0.045]);
    r.m('ear' + side, 'sphere', '#242532', [0, 0.3, 0], [0.052, 0.085, 0.04]);
    r.j('arm' + side, 'body', s * 0.19, 0.06, 0.06, [0, 0, s * 0.2]);
    r.m('arm' + side, 'sphere', c, [0, -0.09, 0.035], [0.065, 0.14, 0.07]);
    r.j('leg' + side, 'body', s * 0.14, -0.23, 0);
    r.m('leg' + side, 'sphere', c, [0, -0.08, 0.055], [0.085, 0.07, 0.14]);
    r.m('body', 'box', '#9a632d', [0, s * 0.075, -0.179], [0.16, 0.026, 0.014]);
  }
  r.m('head', 'sphere', '#252332', [0, -0.02, 0.227], [0.018, 0.012, 0.012]);
  r.m('head', 'torus', '#7b4326', [0, -0.075, 0.202], [0.045, 0.02, 0.02]);
  r.j('tail', 'body', 0, -0.09, -0.17);
  r.limb('tail', '#9a632d', [0, 0, 0], [0, 0.08, -0.16], 0.035);
  r.m('tail', 'box', c, [0.04, 0.16, -0.18], [0.1, 0.05, 0.025], [0.5, 0, -0.6]);
  r.m('tail', 'box', c, [0.09, 0.28, -0.22], [0.06, 0.12, 0.025], [0.5, 0, -0.55]);
  r.m('tail', 'box', c, [0.17, 0.43, -0.28], [0.16, 0.09, 0.025], [0.5, 0, -0.3]);
  r.root.userData.wildDetail = 'pikachu';
  return { rig: r, style: { locomotion: 'strider', bounce: 1.5, speed: 1.4, tail: 1.5 } };
};

// Species-level proportions and surface identity on the shared wild skeletons.
for (const sp of WILD) {
  if (sp.id === 'pikachu') continue;
  const build = registry[sp.id];
  registry[sp.id] = () => {
    const result = build(), r = result.rig; r.root.userData.wildDetail = sp.id;
    if (sp.id === 'eevee') {
      r.joints.head.scale.set(1.2, 1.08, 1.05);
      r.joints.tail.clear();
      r.m('tail', 'sphere', '#ad773f', [0, 0.12, -0.18], [0.17, 0.17, 0.27], [0.6, 0, 0]);
      r.m('tail', 'cone', '#f8e7be', [0, 0.27, -0.36], [0.14, 0.18, 0.14], [-0.6, 0, 0]);
    }
    if (sp.id === 'bulbasaur') {
      r.joints.head.scale.set(1.25, 0.95, 1.15);
      r.joints.body.position.y -= 0.1; r.joints.body.scale.set(1.12, 1, 1.08);
      for (const leg of ['legFL', 'legFR', 'legBL', 'legBR']) r.joints[leg].scale.y = 0.65;
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) r.m('body', 'sphere', '#247e73', [s * 0.22, 0.05, -0.18 + k * 0.17], [0.018, 0.045, 0.04], [0, 0, s * 0.3]);
    }
    if (sp.id === 'rattata') { r.joints.body.scale.set(0.85, 0.9, 1.13); result.style = { ...result.style, speed: 1.6, bounce: 0.5 }; }
    if (sp.id === 'snorlax' || sp.id === 'ursaring') {
      // Stand on hind legs; forelegs become arms instead of four identical feet.
      r.joints.body.rotation.x = -0.65; r.joints.head.rotation.x = 0.65;
      r.joints.body.position.y += 0.17;
      if (sp.id === 'ursaring') r.m('body', 'torus', '#e8c890', [0, -0.03, 0.43], [0.17, 0.17, 0.05]);
    }
    return result;
  };
}

// These IDs previously fell through to the generic grey fallback. Each now uses
// its actual species rig plus an identifying crown/canopy, not a palette swap.
for (const sp of GMAX_SPECIES) {
  const base = sp.baseOf!, build = registry[base];
  registry[sp.id] = () => {
    const result = build(), r = result.rig;
    r.root.userData.partner = sp.id; r.root.userData.specialForm = base;
    const y = r.h / r.root.scale.y;
    for (let k = 0; k < 3; k++) {
      const cloud = r.j('surgeCloud' + k, 'root', (k - 1) * 0.28, y + 0.12 + (k % 2) * 0.1, -0.05);
      r.m(cloud, 'torus', '#ef5c91', [0, 0, 0], [0.19, 0.07, 0.12], [Math.PI / 2, 0, 0], glow('#ef5c91', 0.7));
    }
    if (base === 'sceptile' || base === 'snorlax') for (let k = 0; k < 5; k++) r.m('body', 'cone', '#398950', [(k - 2) * 0.12, 0.65, -0.16], [0.23, 0.42 - Math.abs(k - 2) * 0.06, 0.25]);
    if (base === 'charizard' || base === 'blaziken') r.fire('body', 'flameSurge', 0, 0.35, -0.2, 0.32, '#ff7932', '#fff3bb');
    if (base === 'greninja' || base === 'lapras') r.m('body', 'torus', '#9befff', [0, 0.1, -0.2], [0.62, 0.62, 0.06], undefined, glow('#9befff', 0.7));
    // Transformation code owns giant scale and hitbox; never bake it in here.
    return result;
  };
}
