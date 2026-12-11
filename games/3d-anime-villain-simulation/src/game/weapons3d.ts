import * as THREE from 'three';

const geoCache = new Map<string, THREE.BufferGeometry>();
function gCache(key: string, fn: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = fn();
    geoCache.set(key, g);
  }
  return g;
}

const matCache = new Map<string, THREE.Material>();
function mStd(color: string, metalness = 0.72, roughness = 0.28, emissive = '#000000', ei = 0): THREE.Material {
  const k = `s|${color}|${metalness}|${roughness}|${emissive}|${ei}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      emissive,
      emissiveIntensity: ei,
    });
    matCache.set(k, m);
  }
  return m;
}

function mGlow(color: string, opacity = 1): THREE.Material {
  const k = `g|${color}|${opacity}`;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    matCache.set(k, m);
  }
  return m;
}

const box = (x: number, y: number, z: number) => gCache(`wb_${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
const cyl = (r0: number, r1: number, h: number, s = 12) => gCache(`wc_${r0}_${r1}_${h}_${s}`, () => new THREE.CylinderGeometry(r0, r1, h, s));
const cone = (r: number, len: number, s = 6) => gCache(`wcn_${r}_${len}_${s}`, () => new THREE.ConeGeometry(r, len, s).translate(0, len / 2, 0));
const sph = (r: number, w = 12, h = 10) => gCache(`ws_${r}_${w}_${h}`, () => new THREE.SphereGeometry(r, w, h));
const torus = (r: number, t: number, arc = Math.PI * 2, seg = 24) => gCache(`wt_${r}_${t}_${arc}_${seg}`, () => new THREE.TorusGeometry(r, t, 8, seg, arc));

function mk(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  parent.add(mesh);
  return mesh;
}

export interface WeaponBuildOptions {
  weaponId?: string;
  wtype: string;
  color: string;
  big?: boolean;
  upgradeLevel?: number;
  castShadow?: boolean;
}

/**
 * Resolves a weapon item id or generic archetype to a bespoke 3D weapon assembly.
 * Grip origin is (0, 0, 0) with the blade/barrel extending along +Z to match character hand sockets.
 */
export function buildWeaponMesh(opts: WeaponBuildOptions): { right: THREE.Group; left?: THREE.Group } {
  const { weaponId = '', wtype, color, big = false, upgradeLevel = 0, castShadow = true } = opts;
  const boost = 1 + Math.min(10, upgradeLevel) * 0.08;

  const steel = mStd('#dfe6f2', 0.86, 0.2);
  const darkSteel = mStd('#262936', 0.78, 0.34);
  const obsidian = mStd('#13111c', 0.65, 0.38);
  const gripDark = mStd('#1b1924', 0.25, 0.78);
  const gold = mStd('#eab308', 0.88, 0.22, '#b45309', 0.22);
  const edgeMat = mStd(color, 0.75, 0.2, color, 0.85 * boost);
  const coreGlow = mGlow(color);
  const whiteGlow = mGlow('#ffffff', 0.9);

  const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) =>
    mk(p, g, m, x, y, z, castShadow);

  const id = weaponId || (
    wtype === 'dagger' ? 'knife'
    : wtype === 'sword' ? 'katana'
    : wtype === 'dual' ? 'fangs'
    : wtype === 'greatsword' ? 'ironbreaker'
    : wtype === 'spear' ? 'venom_spear'
    : wtype === 'scythe' ? 'reaper'
    : wtype === 'energy' ? (big ? 'photon_cannon' : 'plasma_pistol')
    : 'soulrender'
  );

  const buildSingle = (kind: string, mirror = 1): THREE.Group => {
    const g = new THREE.Group();

    switch (kind) {
      case 'knife': {
        // Tactical street tanto knife: ribbed grip, pommel ring, knuckle guard, fuller & serrated spine
        const h = add(g, cyl(0.016, 0.018, 0.15, 10), gripDark, 0, 0, -0.025);
        h.rotation.x = Math.PI / 2;
        for (let i = 0; i < 4; i++) {
          const rib = add(g, torus(0.0175, 0.003, Math.PI * 2, 12), darkSteel, 0, 0, -0.075 + i * 0.032);
          rib.rotation.y = 0;
        }
        const ring = add(g, torus(0.022, 0.005, Math.PI * 2, 14), darkSteel, 0, 0, -0.115);
        ring.rotation.y = Math.PI / 2;
        // Guard
        add(g, box(0.024, 0.075, 0.022), darkSteel, 0, 0, 0.055);
        add(g, box(0.028, 0.018, 0.028), gold, 0, 0, 0.055);
        // Tanto blade (vertical profile along Y, extending +Z)
        add(g, box(0.01, 0.042, 0.29), steel, 0, 0.002, 0.205);
        add(g, box(0.012, 0.012, 0.25), darkSteel, 0, 0.014, 0.19); // dark spine
        add(g, box(0.006, 0.012, 0.29), edgeMat, 0, -0.017, 0.205); // keen lower edge
        add(g, box(0.013, 0.005, 0.19), coreGlow, 0, 0.003, 0.18); // fuller groove
        // Serrated spine teeth
        for (let i = 0; i < 4; i++) {
          const tooth = add(g, cone(0.007, 0.016, 4), steel, 0, 0.021, 0.1 + i * 0.028);
          tooth.rotation.x = -0.35;
        }
        // Sharp tanto point
        const tip = add(g, cone(0.022, 0.085, 4), steel, 0, 0.0, 0.35);
        tip.rotation.x = Math.PI / 2;
        tip.scale.set(0.32, 1, 1);
        break;
      }

      case 'katana': {
        // Folded-steel uchigatana: wrapped tsuka, ornate gold tsuba, brass habaki, curved blade & glowing hamon
        const tsuka = add(g, cyl(0.016, 0.018, 0.26, 10), gripDark, 0, 0, -0.05);
        tsuka.rotation.x = Math.PI / 2;
        tsuka.scale.set(0.78, 1, 1.12);
        // Tsuka-ito diamond wrap bands
        for (let i = 0; i < 7; i++) {
          const band = add(g, box(0.028, 0.038, 0.014), mStd('#991b1b', 0.2, 0.7), 0, 0, -0.155 + i * 0.036);
          band.rotation.z = (i % 2 ? 1 : -1) * 0.28;
        }
        // Kashira pommel cap
        const kashira = add(g, cyl(0.018, 0.016, 0.022, 10), gold, 0, 0, -0.185);
        kashira.rotation.x = Math.PI / 2;
        // Ornate circular Tsuba guard + rim
        const tsuba = add(g, cyl(0.058, 0.058, 0.012, 20), darkSteel, 0, 0, 0.082);
        tsuba.rotation.x = Math.PI / 2;
        add(g, torus(0.058, 0.005, Math.PI * 2, 20), gold, 0, 0, 0.082);
        // Habaki blade collar
        add(g, box(0.016, 0.04, 0.036), gold, 0, 0.002, 0.105);
        // Segmented subtly-curved blade (3 segments for authentic katana sori curvature)
        const segs = [
          { z: 0.27, len: 0.31, y: 0.004, pitch: -0.025 },
          { z: 0.57, len: 0.31, y: 0.015, pitch: -0.055 },
          { z: 0.86, len: 0.29, y: 0.036, pitch: -0.085 },
        ];
        for (const sg of segs) {
          const part = new THREE.Group();
          part.position.set(0, sg.y, sg.z);
          part.rotation.x = sg.pitch;
          g.add(part);
          add(part, box(0.009, 0.034, sg.len), steel, 0, 0.004, 0);
          add(part, box(0.011, 0.01, sg.len), mStd('#94a3b8', 0.9, 0.25), 0, 0.017, 0); // mune spine
          add(part, box(0.005, 0.011, sg.len), edgeMat, 0, -0.014, 0); // glowing hamon edge
        }
        // Kissaki tip
        const tip = add(g, cone(0.019, 0.095, 4), steel, 0, 0.049, 1.0);
        tip.rotation.x = Math.PI / 2 - 0.09;
        tip.scale.set(0.28, 1, 1);
        break;
      }

      case 'fangs': {
        // Crimson Twin Fang Assassin Blade (wielded in dual pair)
        const grip = add(g, cyl(0.016, 0.017, 0.17, 10), gripDark, 0, 0, -0.02);
        grip.rotation.x = Math.PI / 2;
        // Talon ring pommel
        add(g, torus(0.025, 0.006, Math.PI * 2, 16), edgeMat, 0, 0, -0.12).rotation.y = Math.PI / 2;
        const claw = add(g, cone(0.01, 0.045, 4), edgeMat, 0, -0.02, -0.145);
        claw.rotation.x = -Math.PI * 0.7;
        // Swept V-fang crossguard
        for (const sy of [-1, 1]) {
          const wing = add(g, cone(0.016, 0.085, 4), obsidian, 0, sy * 0.018, 0.068);
          wing.rotation.x = sy > 0 ? 0.55 : Math.PI - 0.55;
        }
        add(g, sph(0.018, 10, 8), coreGlow, 0, 0, 0.068);
        // Main curved crimson-veined fang blade
        const b1 = add(g, box(0.01, 0.048, 0.48), obsidian, 0, -0.004, 0.31);
        b1.rotation.x = 0.03 * mirror;
        add(g, box(0.006, 0.016, 0.49), edgeMat, 0, -0.026, 0.315);
        add(g, box(0.013, 0.007, 0.4), coreGlow, 0, 0.002, 0.29);
        // Three wicked bleed barbs along upper spine
        for (let i = 0; i < 3; i++) {
          const barb = add(g, cone(0.011, 0.048, 4), edgeMat, 0, 0.022, 0.19 + i * 0.11);
          barb.rotation.x = -0.65;
        }
        const tip = add(g, cone(0.026, 0.13, 4), edgeMat, 0, -0.008, 0.55);
        tip.rotation.x = Math.PI / 2;
        tip.scale.set(0.28, 1, 1);
        break;
      }

      case 'ironbreaker': {
        // Brutalist Dragonslayer-class slab greatsword
        const grip = add(g, cyl(0.021, 0.023, 0.34, 10), gripDark, 0, 0, -0.09);
        grip.rotation.x = Math.PI / 2;
        for (let i = 0; i < 6; i++) {
          add(g, torus(0.023, 0.004, Math.PI * 2, 12), mStd('#4b3621', 0.15, 0.85), 0, 0, -0.22 + i * 0.048);
        }
        const pommel = add(g, cyl(0.036, 0.026, 0.055, 8), darkSteel, 0, 0, -0.28);
        pommel.rotation.x = Math.PI / 2;
        // Heavy riveted cross-block guard
        add(g, box(0.055, 0.28, 0.055), darkSteel, 0, 0, 0.095);
        add(g, box(0.062, 0.11, 0.068), gold, 0, 0, 0.095);
        // Massive dark-core iron slab + bright cleaved bevels
        add(g, box(0.026, 0.11, 1.24), darkSteel, 0, 0, 0.74);
        add(g, box(0.014, 0.165, 1.24), steel, 0, 0, 0.74);
        // Glowing kinetic impact rune fuller + cutouts
        add(g, box(0.03, 0.022, 1.05), edgeMat, 0, 0, 0.7);
        for (let i = 0; i < 3; i++) {
          const ring = add(g, torus(0.028, 0.007, Math.PI * 2, 14), gold, 0, 0, 0.24 + i * 0.16);
          ring.rotation.y = Math.PI / 2;
        }
        // Heavy chisel greatsword point
        const tip = add(g, cone(0.084, 0.22, 4), steel, 0, 0, 1.36);
        tip.rotation.x = Math.PI / 2;
        tip.rotation.z = Math.PI / 4;
        tip.scale.set(0.18, 1, 1);
        break;
      }

      case 'dragonfang': {
        // Volcanic Dragonfang Greatsword: horned guard, magma core fissure, wyvern teeth & blazing edge
        const grip = add(g, cyl(0.022, 0.025, 0.36, 10), mStd('#2a1210', 0.35, 0.7), 0, 0, -0.1);
        grip.rotation.x = Math.PI / 2;
        const pom = add(g, sph(0.038, 10, 8), coreGlow, 0, 0, -0.29);
        pom.scale.set(0.8, 1, 1.2);
        // Horned dragon-skull crossguard
        add(g, box(0.065, 0.14, 0.075), obsidian, 0, 0, 0.1);
        add(g, sph(0.036, 12, 10), coreGlow, 0, 0, 0.105);
        for (const sy of [-1, 1]) {
          const horn = add(g, cone(0.032, 0.22, 6), gold, 0, sy * 0.05, 0.09);
          horn.rotation.x = sy > 0 ? 0.65 : Math.PI - 0.65;
        }
        // Split obsidian dragon-plates + incandescent magma channel
        add(g, box(0.028, 0.055, 1.28), obsidian, 0, 0.048, 0.76);
        add(g, box(0.028, 0.055, 1.28), obsidian, 0, -0.048, 0.76);
        add(g, box(0.018, 0.042, 1.26), coreGlow, 0, 0, 0.75);
        add(g, box(0.01, 0.165, 1.28), edgeMat, 0, 0, 0.76);
        // Jagged wyvern dorsal fangs along upper spine
        for (let i = 0; i < 5; i++) {
          const fang = add(g, cone(0.022, 0.09, 4), edgeMat, 0, 0.082, 0.28 + i * 0.21);
          fang.rotation.x = -0.55;
        }
        const tip = add(g, cone(0.092, 0.28, 4), edgeMat, 0, 0, 1.4);
        tip.rotation.x = Math.PI / 2;
        tip.scale.set(0.24, 1, 1);
        break;
      }

      case 'void_edge': {
        // Mythic dimensional-rift katana with singularity guard & hovering spatial blade shards
        const hilt = add(g, cyl(0.017, 0.019, 0.28, 10), obsidian, 0, 0, -0.06);
        hilt.rotation.x = Math.PI / 2;
        for (let i = 0; i < 5; i++) {
          add(g, torus(0.019, 0.0035, Math.PI * 2, 12), edgeMat, 0, 0, -0.16 + i * 0.045);
        }
        // Swept abyssal wing-guard + singularity core
        for (const sy of [-1, 1]) {
          const w = add(g, cone(0.022, 0.13, 4), obsidian, 0, sy * 0.02, 0.085);
          w.rotation.x = sy > 0 ? 0.5 : Math.PI - 0.5;
        }
        add(g, sph(0.026, 12, 10), coreGlow, 0, 0, 0.09);
        add(g, torus(0.046, 0.005, Math.PI * 2, 20), edgeMat, 0, 0, 0.09).rotation.y = Math.PI / 2;
        // Obsidian void core blade + blazing neon crimson rift edge
        add(g, box(0.011, 0.036, 1.02), obsidian, 0, 0.004, 0.61);
        add(g, box(0.006, 0.014, 1.04), coreGlow, 0, -0.016, 0.62);
        add(g, box(0.014, 0.005, 0.96), whiteGlow, 0, -0.006, 0.59);
        // Floating spatial rift shards hovering above spine
        for (let i = 0; i < 4; i++) {
          const shard = add(g, box(0.008, 0.018, 0.11), coreGlow, 0, 0.038 + (i % 2) * 0.006, 0.28 + i * 0.2);
          shard.rotation.x = -0.18;
        }
        const tip = add(g, cone(0.024, 0.14, 4), coreGlow, 0, 0, 1.13);
        tip.rotation.x = Math.PI / 2;
        tip.scale.set(0.28, 1, 1);
        break;
      }

      case 'venom_spear': {
        // Epic twin-pronged jade serpent spear with pressurized venom core & crimson tassel
        const shaft = add(g, cyl(0.019, 0.021, 2.25, 10), obsidian, 0, 0, 0.58);
        shaft.rotation.x = Math.PI / 2;
        for (const z of [-0.2, 0.15, 0.95, 1.38]) {
          add(g, cyl(0.024, 0.024, 0.045, 10), gold, 0, 0, z).rotation.x = Math.PI / 2;
        }
        // Butt spike
        const butt = add(g, cone(0.024, 0.12, 6), steel, 0, 0, -0.55);
        butt.rotation.x = -Math.PI / 2;
        // Crimson tassel ring + venom reservoir chamber
        add(g, torus(0.042, 0.011, Math.PI * 2, 16), mStd('#dc2626', 0.2, 0.6), 0, 0, 1.48);
        const vial = add(g, cyl(0.028, 0.028, 0.16, 12), coreGlow, 0, 0, 1.58);
        vial.rotation.x = Math.PI / 2;
        // Central jade crystal spearhead + twin viper side-prongs
        const mainTip = add(g, cone(0.048, 0.44, 6), edgeMat, 0, 0, 1.66);
        mainTip.rotation.x = Math.PI / 2;
        mainTip.scale.set(0.45, 1, 1);
        for (const sy of [-1, 1]) {
          const prong = add(g, cone(0.024, 0.26, 5), edgeMat, 0, sy * 0.042, 1.63);
          prong.rotation.x = Math.PI / 2 + sy * -0.18;
        }
        break;
      }

      case 'godslayer': {
        // Divine Godslayer Halberd: ivory-gold pole, seraph wings, crescent axe blade, spearhead & spinning halo
        const shaft = add(g, cyl(0.021, 0.023, 2.4, 12), mStd('#f8fafc', 0.55, 0.3), 0, 0, 0.65);
        shaft.rotation.x = Math.PI / 2;
        for (let i = 0; i < 5; i++) {
          add(g, cyl(0.026, 0.026, 0.05, 12), gold, 0, 0, -0.25 + i * 0.42).rotation.x = Math.PI / 2;
        }
        const pom = add(g, cone(0.03, 0.16, 6), gold, 0, 0, -0.55);
        pom.rotation.x = -Math.PI / 2;
        // Spinning divine halo behind the halberd head
        const halo = add(g, torus(0.19, 0.01, Math.PI * 2, 28), coreGlow, 0, 0, 1.68);
        halo.userData.spinRing = 2.4;
        // Crescent celestial axe blade (lower -Y) + opposing war-fluke (+Y)
        const axe = add(g, torus(0.22, 0.028, Math.PI * 0.72, 18), edgeMat, 0, -0.06, 1.68);
        axe.rotation.set(0, Math.PI / 2, -Math.PI * 0.86);
        axe.scale.set(1, 1, 0.35);
        const fluke = add(g, cone(0.032, 0.24, 4), gold, 0, 0.04, 1.68);
        fluke.rotation.x = 0.35;
        // Twin swept golden seraphic wings
        for (const sx of [-1, 1]) {
          const w = add(g, cone(0.026, 0.22, 4), gold, sx * 0.03, 0, 1.62);
          w.rotation.z = -sx * 0.85;
          w.rotation.x = 0.4;
        }
        // Central diamond divine lance point
        add(g, sph(0.042, 12, 10), whiteGlow, 0, 0, 1.72);
        const spear = add(g, cone(0.055, 0.52, 4), coreGlow, 0, 0, 1.76);
        spear.rotation.x = Math.PI / 2;
        spear.scale.set(0.45, 1, 1);
        break;
      }

      case 'reaper': {
        // Reaper's Scythe: obsidian war-shaft, horned skull-collar, huge curved plasma-edged reaper blade & counterspike
        const shaft = add(g, cyl(0.021, 0.024, 2.05, 10), obsidian, 0, 0, 0.55);
        shaft.rotation.x = Math.PI / 2;
        for (const z of [-0.15, 0.35, 0.95, 1.38]) {
          add(g, torus(0.026, 0.006, Math.PI * 2, 12), darkSteel, 0, 0, z);
        }
        const butt = add(g, cone(0.028, 0.14, 5), edgeMat, 0, 0, -0.48);
        butt.rotation.x = -Math.PI / 2;
        // Gothic collar + soul-orb socket at head
        add(g, box(0.065, 0.09, 0.12), darkSteel, 0, 0, 1.52);
        add(g, sph(0.046, 12, 10), coreGlow, 0, 0, 1.54);
        // Rear raven counterspike
        const rear = add(g, cone(0.028, 0.2, 5), steel, 0, -0.04, 1.54);
        rear.rotation.x = Math.PI - 0.25;
        // Sweeping main crescent scythe blade (+Y sweep) with dark spine + glowing inner plasma edge
        const spineArc = add(g, torus(0.56, 0.032, Math.PI * 0.76, 22), darkSteel, 0, 0.54, 1.5);
        spineArc.rotation.order = 'YXZ';
        spineArc.rotation.set(0, Math.PI / 2, -Math.PI * 0.92);
        spineArc.scale.set(1, 1, 0.42);

        const edgeArc = add(g, torus(0.52, 0.024, Math.PI * 0.78, 22), edgeMat, 0, 0.52, 1.49);
        edgeArc.rotation.order = 'YXZ';
        edgeArc.rotation.set(0, Math.PI / 2, -Math.PI * 0.92);
        edgeArc.scale.set(1, 1, 0.28);

        const glowArc = add(g, torus(0.49, 0.011, Math.PI * 0.76, 22), coreGlow, 0, 0.5, 1.485);
        glowArc.rotation.order = 'YXZ';
        glowArc.rotation.set(0, Math.PI / 2, -Math.PI * 0.92);
        break;
      }

      case 'plasma_pistol': {
        // Sleek sci-fi Plasma Sidearm: angled grip, trigger guard, ribbed plasma coil, holo sight & split rail barrel
        const grip = add(g, box(0.036, 0.13, 0.052), gripDark, 0, -0.055, -0.01);
        grip.rotation.x = 0.24;
        add(g, box(0.014, 0.035, 0.06), darkSteel, 0, -0.025, 0.045); // trigger guard
        // Upper receiver + plasma chamber
        add(g, box(0.056, 0.082, 0.28), darkSteel, 0, 0.032, 0.11);
        const coil = add(g, cyl(0.024, 0.024, 0.13, 12), coreGlow, 0, 0.038, 0.1);
        coil.rotation.x = Math.PI / 2;
        for (let i = 0; i < 4; i++) {
          add(g, torus(0.027, 0.004, Math.PI * 2, 12), steel, 0, 0.038, 0.055 + i * 0.03);
        }
        // Top reflex sight
        add(g, box(0.032, 0.026, 0.048), obsidian, 0, 0.085, 0.05);
        add(g, sph(0.008, 8, 6), coreGlow, 0, 0.09, 0.05);
        // Twin magnetic accelerator rails + muzzle emitter
        add(g, box(0.044, 0.022, 0.18), steel, 0, 0.055, 0.31);
        add(g, box(0.044, 0.022, 0.18), steel, 0, 0.015, 0.31);
        add(g, box(0.018, 0.016, 0.19), coreGlow, 0, 0.035, 0.31);
        break;
      }

      case 'photon_cannon': {
        // Legendary Experimental Photon Rail-Cannon: forearm housing, spinning core ring, quad rails & hex crown
        add(g, box(0.11, 0.14, 0.38), darkSteel, 0, 0.02, 0.1);
        add(g, box(0.05, 0.14, 0.065), gripDark, 0, -0.07, 0.0);
        // Rear power cell drum
        const drum = add(g, cyl(0.058, 0.058, 0.12, 14), obsidian, 0, 0.02, -0.11);
        drum.rotation.x = Math.PI / 2;
        add(g, cyl(0.042, 0.042, 0.13, 14), coreGlow, 0, 0.02, -0.11).rotation.x = Math.PI / 2;
        // Spinning golden photon containment ring
        const ring = add(g, torus(0.085, 0.01, Math.PI * 2, 20), edgeMat, 0, 0.03, 0.24);
        ring.userData.spinRing = 3.5;
        add(g, sph(0.052, 12, 10), whiteGlow, 0, 0.03, 0.24);
        // Quad accelerator rails extending forward
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            add(g, box(0.022, 0.022, 0.44), steel, sx * 0.042, 0.03 + sy * 0.042, 0.48);
          }
        }
        const beamCore = add(g, cyl(0.026, 0.034, 0.42, 12), coreGlow, 0, 0.03, 0.48);
        beamCore.rotation.x = Math.PI / 2;
        // Flared muzzle crown
        const muz = add(g, cyl(0.078, 0.062, 0.09, 6), gold, 0, 0.03, 0.71);
        muz.rotation.x = Math.PI / 2;
        break;
      }

      default: {
        // Mythic Soulrender: arcane gauntlet focus + levitating Soul Core + dual tilted rune rings + 4 orbiting wisps
        const focus = add(g, cyl(0.045, 0.038, 0.14, 8), obsidian, 0, 0, 0.04);
        focus.rotation.x = Math.PI / 2;
        add(g, torus(0.05, 0.007, Math.PI * 2, 16), gold, 0, 0, 0.1);
        // Energy tether
        add(g, cyl(0.008, 0.012, 0.42, 8), edgeMat, 0, 0, 0.33).rotation.x = Math.PI / 2;
        // Central abyssal Soul Core + inner star
        const orb = add(g, sph(0.115, 16, 12), coreGlow, 0, 0, 0.62);
        orb.userData.orb = true;
        add(g, sph(0.065, 12, 10), whiteGlow, 0, 0, 0.62);
        // Dual counter-rotating rune rings
        const r1 = add(g, torus(0.185, 0.01, Math.PI * 2, 24), edgeMat, 0, 0, 0.62);
        r1.rotation.x = 0.55;
        r1.userData.spinRing = 2.6;
        const r2 = add(g, torus(0.22, 0.008, Math.PI * 2, 24), gold, 0, 0, 0.62);
        r2.rotation.y = 0.65;
        r2.userData.spinRing = -2.0;
        // 4 orbiting Soul Wisps (animated in updateRig via userData.spin)
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          const wisp = add(g, sph(0.036, 10, 8), coreGlow, Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.62);
          wisp.userData.spin = i * (Math.PI * 0.5);
        }
        break;
      }
    }

    return g;
  };

  if (wtype === 'dual' || id === 'fangs') {
    return {
      right: buildSingle('fangs', 1),
      left: buildSingle('fangs', -1),
    };
  }

  return { right: buildSingle(id, 1) };
}
