// Expansion species keep their established gameplay scale and shared skeletons,
// but get family-specific silhouettes and animation accents instead of recolors.
import { registry, glow } from './builder.ts';
import { WILD } from '../data/species.ts';

export const EXPANSION_DETAILS = ['glimmer', 'radiance', 'emberling', 'blazeforce', 'frostrill', 'glacia', 'crystalix', 'prismara', 'depthfin', 'abyssfins', 'sproutle', 'bloomtail', 'canopyon', 'sparkit', 'voltcub', 'thundermane', 'glimmerfin', 'luminara'] as const;
for (const id of EXPANSION_DETAILS) {
  const base = registry[id];
  const sp = WILD.find((s) => s.id === id)!;
  registry[id] = () => {
    const result = base(), r = result.rig;
    const detail = r.j('speciesDetail', 'body');
    r.root.userData.expansionIdentity = id;
    const c = sp.model.c, accent = sp.model.c2 ?? '#ffffff';
    const head = r.joints.head ? 'head' : 'body';
    const tail = r.joints.tail ? 'tail' : 'body';
    if (id === 'glimmer' || id === 'radiance') {
      const adult = id === 'radiance';
      for (const s of [-1, 1]) {
        const wing = r.j('wing' + (s < 0 ? 'L' : 'R'), 'body', s * 0.2, 0.12, -0.05);
        for (let k = 0; k < (adult ? 3 : 2); k++) {
          r.m(wing, 'sphere', k % 2 ? c : accent, [s * (0.2 + k * 0.09), 0.1 - k * 0.14, -0.12], [adult ? 0.34 : 0.23, 0.13, 0.025]);
          r.m(wing, 'sphere', '#fff5bd', [s * (0.34 + k * 0.09), 0.1 - k * 0.14, -0.08], [0.035, 0.035, 0.015], undefined, glow('#fff5bd'));
        }
        r.limb(detail, accent, [s * 0.1, 0.2, 0.05], [s * 0.18, adult ? 0.65 : 0.43, 0.08], 0.016);
      }
      result.style = { ...result.style, bounce: adult ? 0.6 : 1.2, wing: adult ? 0.65 : 1.4, speed: adult ? 0.85 : 1.5 };
    } else if (id === 'emberling' || id === 'blazeforce') {
      const adult = id === 'blazeforce';
      r.fire(tail, 'flameTailTip', 0, 0.05, -0.4, adult ? 0.25 : 0.14, '#ff6629', '#ffeaae');
      for (let k = 0; k < (adult ? 5 : 3); k++) {
        r.m(detail, 'cone', '#45333c', [0, 0.25, 0.22 - k * 0.13], [adult ? 0.13 : 0.07, adult ? 0.27 : 0.13, 0.08]);
        r.m(detail, 'box', '#ffc24a', [0.01, 0.27, 0.22 - k * 0.13], [0.012, 0.13, 0.085], undefined, glow('#ff9b30'));
      }
      result.style = { ...result.style, bounce: adult ? 0.45 : 1.3, speed: adult ? 0.8 : 1.3, tail: 1.5 };
    } else if (id === 'frostrill' || id === 'glacia') {
      for (let k = 0; k < (id === 'glacia' ? 5 : 3); k++) r.m(detail, 'cone', '#ecfdff', [(k - (id === 'glacia' ? 2 : 1)) * 0.12, 0.24 + (k % 2) * 0.06, -0.06], [0.055, 0.22 + k * 0.015, 0.055], [0, 0, (k - 2) * -0.18]);
      if (id === 'frostrill') {
        r.j('tail', 'body', 0, -0.05, -0.23);
        r.m('tail', 'cone', accent, [0, 0, -0.2], [0.1, 0.3, 0.07], [-Math.PI / 2, 0, 0]);
      }
      result.style = { ...result.style, bounce: 0.5, wing: 0.5, tail: 1.6 };
    } else if (id === 'crystalix' || id === 'prismara') {
      const adult = id === 'prismara';
      const orbit = r.j('spinFacets', 'body');
      for (let k = 0; k < (adult ? 8 : 3); k++) {
        const a = k * Math.PI * 2 / (adult ? 8 : 3);
        r.m(orbit, 'cone', k % 2 ? accent : c, [Math.cos(a) * (adult ? 0.63 : 0.48), Math.sin(a) * 0.42, 0], [0.07, adult ? 0.25 : 0.14, 0.07], [0, 0, a - Math.PI / 2]);
      }
      // A visible face separates these living prisms from an inanimate star.
      for (const s of [-1, 1]) r.eye('body', s * 0.07, 0.035, 0.18, 0.03, '#302050');
      result.style = { ...result.style, bounce: 0.4, speed: adult ? 0.7 : 1.1 };
    } else if (['sproutle', 'bloomtail', 'canopyon'].includes(id)) {
      const stage = id === 'sproutle' ? 0 : id === 'bloomtail' ? 1 : 2;
      r.j('tail', 'body', 0, -0.05, -0.24);
      r.limb('tail', '#578338', [0, 0, 0], [0, 0.18, -0.38 - stage * 0.1], 0.06, 0.025);
      for (let k = 0; k < 3 + stage * 2; k++) {
        const a = k * Math.PI * 2 / (3 + stage * 2);
        r.m('tail', 'sphere', stage ? accent : '#b4ee73', [Math.cos(a) * 0.15, 0.2 + Math.sin(a) * 0.14, -0.42 - stage * 0.1], [0.13, 0.08, 0.035], [0, 0, a]);
      }
      if (stage === 2) for (const s of [-1, 1]) r.limb(detail, '#856342', [s * 0.1, 0.14, 0], [s * 0.42, 0.52, -0.1], 0.045, 0.015);
      result.style = { ...result.style, bounce: 1.4 - stage * 0.4, tail: 1.4, speed: 1.25 - stage * 0.2 };
    } else if (['sparkit', 'voltcub', 'thundermane'].includes(id)) {
      const stage = id === 'sparkit' ? 0 : id === 'voltcub' ? 1 : 2;
      for (const s of [-1, 1]) {
        r.m(head, 'box', '#fff4a0', [s * 0.17, -0.01, 0.16], [0.05, 0.025, 0.02], [0, 0, s * 0.5], glow('#ffe056'));
        for (let k = 0; k <= stage; k++) r.m(detail, 'cone', '#fff1a0', [s * (0.19 + k * 0.06), 0.22 + k * 0.07, -0.08], [0.045, 0.19 + stage * 0.04, 0.04], [0, 0, -s * 0.8]);
        if (stage === 2) {
          const wing = r.j('wing' + (s < 0 ? 'L' : 'R'), 'body', s * 0.25, 0.15, 0);
          for (let k = 0; k < 4; k++) r.m(wing, 'cone', k % 2 ? accent : c, [s * (0.18 + k * 0.12), 0.04 + k * 0.04, -k * 0.09], [0.065, 0.34 - k * 0.025, 0.08], [0, 0, -s * 1.1]);
        }
      }
      result.style = { ...result.style, bounce: stage === 0 ? 1.5 : 0.7, speed: 1.4, wing: 0.8 };
    } else {
      const predator = id === 'depthfin' || id === 'abyssfins';
      const adult = id === 'abyssfins' || id === 'luminara';
      for (const s of [-1, 1]) {
        for (let k = 0; k < (adult ? 4 : 2); k++) r.m(detail, 'sphere', predator ? '#67ffda' : '#fff2cb', [s * 0.2, 0.06, 0.18 - k * 0.13], [0.025, 0.018, 0.025], undefined, glow(predator ? '#67ffda' : '#fff2cb'));
        if (predator && adult) for (let k = 0; k < 3; k++) r.m(head, 'cone', '#fff5dc', [s * 0.08, -0.065, 0.03 + k * 0.055], [0.015, 0.055, 0.015], [Math.PI, 0, 0]);
        if (!predator) r.limb(tail, accent, [s * 0.04, 0, -0.2], [s * (adult ? 0.5 : 0.25), 0.1, adult ? -1 : -0.65], 0.018, 0.006);
      }
      result.style = { ...result.style, tail: predator ? 1.8 : 1.2, wing: adult ? 0.6 : 1.2, speed: predator ? 1.4 : 0.9 };
    }
    return result;
  };
}
