import { Rig, registry, mat, glow } from './builder.ts';

interface Hm { skin: string; shirt: string; pants: string; hair: string; hat?: string; coat?: string; visor?: boolean; emblem?: boolean; k: number; bulk?: number; cape?: string; pack?: boolean; weapon?: 'baton' | 'launcher' | 'none'; helmet?: string; shield?: boolean; gold?: string; long?: boolean; mask?: string }
function human(o: Hm): Rig {
  const r = new Rig(); r.h = 1.75 * o.k; r.root.scale.setScalar(o.k);
  const b = o.bulk ?? 1;
  r.j('body', 'root', 0, 1.17, 0);
  r.m('body', 'box', o.shirt, [0, 0, 0], [0.2 * b, 0.27, 0.11 * b]);
  r.m('body', 'box', o.pants, [0, -0.28, 0], [0.19 * b, 0.07, 0.11 * b]);
  if (o.emblem) { r.m('body', 'torus', o.gold ?? '#ffd84a', [0, 0.1, 0.115 * b], [0.07, 0.07, 0.04], [0, 0, 0], mat(o.gold ?? '#ffd84a', { emissive: '#aa8a20', ei: 0.6 })); }
  if (o.coat) { r.m('body', 'cone', o.coat, [0, -0.5, 0], [0.34 * b, 0.45, 0.22 * b], [Math.PI, 0, 0]); }
  if (o.cape) r.m('body', 'box', o.cape, [0, -0.1, -0.14 * b], [0.22 * b, 0.45, 0.015], [0.1, 0, 0]);
  if (o.pack) r.m('body', 'box', '#3a3a44', [0, 0.02, -0.17 * b], [0.14, 0.2, 0.06]);
  r.j('head', 'body', 0, 0.4, 0);
  r.m('head', 'sphere', o.skin, [0, 0, 0], [0.12, 0.13, 0.12]);
  r.m('head', 'sphere', o.hair, [0, 0.04, -0.015], [0.125, 0.12, 0.125]);
  r.eye('head', 0.045, 0.01, 0.1, 0.022); r.eye('head', -0.045, 0.01, 0.1, 0.022);
  if (o.visor) r.m('head', 'box', '#0a0a14', [0, 0.015, 0.1], [0.115, 0.032, 0.025], undefined, mat('#0a0a14', { emissive: '#ff3a5a', ei: 0.7 }));
  if (o.mask) r.m('head', 'sphere', o.mask, [0, -0.02, 0.05], [0.115, 0.1, 0.09]);
  if (o.helmet) { r.m('head', 'sphere', o.helmet, [0, 0.05, 0], [0.135, 0.12, 0.135]); r.m('head', 'cyl', o.helmet, [0, 0.0, 0], [0.138, 0.02, 0.138]); }
  if (o.hat) { r.m('head', 'cyl', o.hat, [0, 0.13, 0], [0.12, 0.05, 0.12]); r.m('head', 'cyl', o.hat, [0, 0.08, 0.04], [0.14, 0.01, 0.15]); }
  for (const s of [-1, 1]) {
    const an = s < 0 ? 'armL' : 'armR'; r.j(an, 'body', s * 0.25 * b, 0.22, 0);
    r.limb(an, o.shirt, [0, 0, 0], [0, -0.3, 0.02], 0.045 * b, 0.04); r.limb(an, o.skin, [0, -0.3, 0.02], [0, -0.55, 0.08], 0.038, 0.034);
    r.m(an, 'sphere', o.skin, [0, -0.57, 0.09], [0.04, 0.04, 0.04]);
    if (s > 0 && o.weapon === 'launcher') { r.m(an, 'cyl', '#2a2a34', [0, -0.58, 0.28], [0.045, 0.2, 0.045], [Math.PI / 2, 0, 0]); r.m(an, 'torus', '#ff4a6a', [0, -0.58, 0.48], [0.05, 0.05, 0.1], undefined, glow('#ff4a6a')); }
    if (s > 0 && o.weapon === 'baton') r.m(an, 'cyl', '#d8d8e8', [0, -0.6, 0.22], [0.02, 0.22, 0.02], [Math.PI / 2, 0, 0], mat('#ffe84a', { emissive: '#ffe84a', ei: 1 }));
    if (s < 0 && o.shield) r.m(an, 'box', '#4a4a5a', [-0.05, -0.45, 0.15], [0.02, 0.28, 0.2]);
    const ln = s < 0 ? 'legL' : 'legR'; r.j(ln, 'body', s * 0.09 * b, -0.3, 0);
    r.limb(ln, o.pants, [0, 0, 0], [0, -0.42, 0], 0.06 * b, 0.05); r.limb(ln, o.pants, [0, -0.42, 0], [0, -0.82, 0.01], 0.05, 0.045);
    r.m(ln, 'box', '#2a2a30', [0, -0.86, 0.05], [0.05, 0.035, 0.09]);
  }
  return r;
}
const UN = '#2e2a3e';
const grunt = (k = 1): Hm => ({ skin: '#e8c8a8', shirt: UN, pants: '#1e1c2a', hair: '#222', visor: true, emblem: true, k, helmet: '#3a3550', weapon: 'launcher' });
registry.grunt = () => ({ rig: human(grunt()), style: { speed: 1.2 } });
registry.hunter = () => ({ rig: human({ ...grunt(1.08), shirt: '#4a2a3a', bulk: 1.2, weapon: 'baton', shield: true, pack: true, helmet: '#5a2a4a' }), style: { speed: 1.4 } });
const cmd = (shirt: string, coat: string, gold: string, mask: string): Hm => ({ skin: '#e0c0a0', shirt, pants: '#1a1a24', hair: '#ddd', k: 1.15, coat, cape: coat, emblem: true, gold, mask, visor: true, weapon: 'launcher', bulk: 1.15 });
registry.vex = () => ({ rig: human(cmd('#2a4a2a', '#3a6a3a', '#ffd84a', '#1a2a1a')), style: { speed: 1.3 } });
registry.ignis = () => ({ rig: human(cmd('#5a2a1a', '#8a3a1a', '#ff9a3a', '#2a1410')), style: { speed: 1.3 } });
registry.marlin = () => ({ rig: human(cmd('#1a3a5a', '#2a5a8a', '#6ad8ff', '#10202a')), style: { speed: 1.3 } });
registry.silva = () => ({ rig: human(cmd('#3a2a5a', '#5a3a8a', '#e0a0ff', '#1a1028')), style: { speed: 1.3 } });
registry.voss = () => ({ rig: human({ ...cmd('#2a2a30', '#18181e', '#ff4a4a', '#101014'), k: 1.25 }), style: { speed: 1.3 } });
registry.kade = () => ({ rig: human({ ...cmd('#ececf4', '#16161e', '#ff3a5a', '#d8d8e0'), k: 1.35, bulk: 1.25, long: true }), style: { speed: 1.2 } });
const npc = (shirt: string, pants: string, hair: string, o: Partial<Hm> = {}): Hm => ({ skin: '#e8c0a0', shirt, pants, hair, k: 1, ...o });
registry.npc_farmer = () => ({ rig: human(npc('#c8a050', '#4a6a8a', '#6a4a2a', { hat: '#e8d090' })) });
registry.npc_child = () => ({ rig: human(npc('#ff8a6a', '#4a8ab8', '#3a2a1a', { k: 0.62 })) });
registry.npc_ranger = () => ({ rig: human(npc('#6a8a4a', '#4a4a3a', '#2a2a2a', { hat: '#4a6a3a' })) });
registry.npc_fisher = () => ({ rig: human(npc('#3a6a9a', '#2a3a4a', '#d8d8d8', { hat: '#e8c850' })) });
registry.npc_sage = () => ({ rig: human(npc('#e8e0c8', '#c8b890', '#f0f0f0', { coat: '#c8c0e0', k: 1.05 })) });
registry.npc_mayor = () => ({ rig: human(npc('#5a3a6a', '#2a2a3a', '#8a8a8a', { hat: '#2a2a3a', coat: '#7a5a8a' })) });
registry.npc_scientist = () => ({ rig: human(npc('#f4f4f8', '#4a5a6a', '#4a3a2a', { coat: '#f4f4f8' })) });
registry.npc_nurse = () => ({ rig: human(npc('#ffd8e0', '#ff9ab0', '#ff9ab0', { hat: '#ffffff' })) });
registry.npc_clerk = () => ({ rig: human(npc('#4a8ae8', '#2a3a5a', '#4a2a1a', { hat: '#4a8ae8' })) });
registry.npc_tutor = () => ({ rig: human(npc('#e87a3a', '#3a3a4a', '#2a2a2a', { hat: '#e8d040', coat: '#e87a3a' })) });
registry.npc_v1 = () => ({ rig: human(npc('#8ad88a', '#4a6a5a', '#8a5a2a')) });
registry.npc_v2 = () => ({ rig: human(npc('#e8a0c0', '#5a4a6a', '#2a2a2a', { hat: '#f0d0e0' })) });
registry.npc_v3 = () => ({ rig: human(npc('#a0c8f0', '#3a4a5a', '#c8a050')) });
registry.npc_pip = () => ({ rig: human(npc('#f0e050', '#4a8a4a', '#8a3a2a', { k: 0.7 })) });
registry.npc_dara = () => ({ rig: human(npc('#e85a8a', '#3a3a5a', '#2a1a3a', { coat: '#e85a8a' })) });
registry.npc_moss = () => ({ rig: human(npc('#7a8a5a', '#4a4a3a', '#dddddd', { hat: '#6a7a4a', k: 0.95 })) });

registry.mech = () => {
  const r = new Rig(); r.h = 3.2;
  r.j('body', 'root', 0, 2.1, 0);
  r.m('body', 'box', '#5a5a6a', [0, 0, 0], [0.8, 0.55, 0.6]);
  r.m('body', 'box', '#3a3a48', [0, -0.45, 0], [0.7, 0.15, 0.5]);
  r.m('body', 'sphere', '#2a2a38', [0, 0.65, 0.1], [0.45, 0.35, 0.4]);
  r.m('body', 'box', '#ff3a5a', [0, 0.68, 0.45], [0.3, 0.07, 0.03], undefined, glow('#ff3a5a'));
  r.m('body', 'torus', '#ffd84a', [0, 0.1, 0.62], [0.2, 0.2, 0.1], undefined, glow('#ffd84a'));
  for (const s of [-1, 1]) {
    const an = s < 0 ? 'armL' : 'armR'; r.j(an, 'body', s * 0.95, 0.15, 0);
    r.limb(an, '#4a4a5a', [0, 0, 0], [s * 0.1, -0.6, 0.2], 0.17, 0.14); r.m(an, 'cyl', '#2a2a34', [s * 0.1, -0.7, 0.55], [0.14, 0.5, 0.14], [Math.PI / 2, 0, 0]);
    r.m(an, 'sphere', '#ff3a5a', [s * 0.1, -0.7, 1.05], [0.1, 0.1, 0.1], undefined, glow('#ff3a5a'));
    const ln = s < 0 ? 'legL' : 'legR'; r.j(ln, 'body', s * 0.5, -0.5, 0);
    r.limb(ln, '#4a4a5a', [0, 0, 0], [s * 0.1, -0.8, 0.15], 0.2, 0.16); r.limb(ln, '#3a3a48', [s * 0.1, -0.8, 0.15], [s * 0.1, -1.55, -0.05], 0.16, 0.14);
    r.m(ln, 'box', '#2a2a34', [s * 0.1, -1.6, 0.1], [0.28, 0.07, 0.4]);
  }
  return { rig: r, style: { speed: 0.8, bounce: 0.4 } };
};
