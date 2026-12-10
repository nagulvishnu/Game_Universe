import * as THREE from 'three';
import { ATTACHMENTS, WEAPONS, WeaponInst } from '../data/weapons';
import { basic, geo, metal, toon } from './materials';

const box = (w: number, h: number, d: number) =>
  geo(`wb${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylZ = (r: number, l: number, seg = 12) =>
  geo(`wcz${r}|${l}|${seg}`, () => new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2));
const cylZTap = (rt: number, rb: number, l: number, seg = 12) =>
  geo(`wczt${rt}|${rb}|${l}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, l, seg).rotateX(Math.PI / 2));
const cylX = (r: number, l: number, seg = 10) =>
  geo(`wcx${r}|${l}|${seg}`, () => new THREE.CylinderGeometry(r, r, l, seg).rotateZ(Math.PI / 2));
const cylY = (r: number, l: number, seg = 10) =>
  geo(`wcy${r}|${l}|${seg}`, () => new THREE.CylinderGeometry(r, r, l, seg));
const ringZ = (ri: number, ro: number, seg = 16) =>
  geo(`wrz${ri}|${ro}|${seg}`, () => new THREE.RingGeometry(ri, ro, seg));

/**
 * Detailed 3D weapon builder: origin at pistol grip, barrel points along +Z.
 * `g.userData.muzzle` marks the exact muzzle flash / bullet spawn tip.
 */
export function buildWeapon(inst: WeaponInst) {
  const d = WEAPONS[inst.id];
  const g = new THREE.Group();

  const bodyMat = metal(d.color, { roughness: 0.36, metalness: 0.58 });
  const polyDark = toon('#191d26');
  const polyMid = toon('#272d3a');
  const gunSteel = metal('#505868', { roughness: 0.28, metalness: 0.85 });
  const chrome = metal('#b8c4d8', { roughness: 0.18, metalness: 0.92 });
  const brass = metal('#d4a64a', { roughness: 0.26, metalness: 0.88 });
  const wood = toon('#6e472b');
  const accentGlow = basic(d.tracer);

  const add = (
    geom: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const me = new THREE.Mesh(geom, m);
    me.position.set(x, y, z);
    if (rx || ry || rz) me.rotation.set(rx, ry, rz);
    me.castShadow = true;
    g.add(me);
    return me;
  };

  /** Machined Picatinny rail with individual cross-slots */
  const addRail = (y: number, zStart: number, len: number, w = 0.032) => {
    add(box(w, 0.012, len), gunSteel, 0, y, zStart + len * 0.5);
    const teeth = Math.max(3, Math.floor(len / 0.028));
    const step = len / teeth;
    for (let i = 0; i < teeth; i++) {
      add(box(w + 0.004, 0.008, step * 0.48), polyDark, 0, y + 0.008, zStart + (i + 0.5) * step);
    }
  };

  /** Ergonomic pistol grip + trigger guard + curved trigger */
  const addGripAssembly = (zPos = -0.02, gripMat: THREE.Material = polyDark) => {
    add(box(0.044, 0.125, 0.056), gripMat, 0, -0.095, zPos, -0.22);
    // Textured side grip panels
    add(box(0.048, 0.085, 0.038), polyMid, 0, -0.098, zPos - 0.002, -0.22);
    // Grip base cap
    add(box(0.048, 0.014, 0.062), gunSteel, 0, -0.155, zPos - 0.014, -0.22);
    // Trigger guard loop
    add(box(0.016, 0.008, 0.068), polyDark, 0, -0.062, zPos + 0.048);
    add(box(0.016, 0.042, 0.008), polyDark, 0, -0.042, zPos + 0.08);
    // Curved trigger blade
    add(box(0.008, 0.032, 0.012), chrome, 0, -0.036, zPos + 0.046, 0.28);
  };

  /** Folded/raised backup iron sights (auto-folded if an optic is equipped) */
  const hasOptic = Boolean(inst.att.sight);
  const addIronSights = (yBase: number, zRear: number, zFront: number) => {
    if (hasOptic) {
      // Low-profile folded sights
      add(box(0.032, 0.01, 0.032), polyDark, 0, yBase + 0.006, zRear);
      add(box(0.028, 0.01, 0.032), polyDark, 0, yBase + 0.006, zFront);
      return;
    }
    // Rear sight aperture + protective ears
    add(box(0.034, 0.022, 0.022), gunSteel, 0, yBase + 0.012, zRear);
    add(box(0.006, 0.028, 0.014), gunSteel, 0.013, yBase + 0.022, zRear);
    add(box(0.006, 0.028, 0.014), gunSteel, -0.013, yBase + 0.022, zRear);
    // Front sight post + glowing tritium bead
    add(box(0.028, 0.024, 0.02), gunSteel, 0, yBase + 0.012, zFront);
    add(box(0.006, 0.026, 0.008), gunSteel, 0.011, yBase + 0.022, zFront);
    add(box(0.006, 0.026, 0.008), gunSteel, -0.011, yBase + 0.022, zFront);
    add(box(0.005, 0.018, 0.005), chrome, 0, yBase + 0.02, zFront);
    add(box(0.006, 0.006, 0.006), basic('#4ade80'), 0, yBase + 0.03, zFront);
  };

  const L = d.len;
  let barrelEnd = L * 0.5;
  let barrelY = 0.036;
  let railY = 0.082;
  let sightZ = 0.08;
  let magZ = 0.11;

  if (d.id === 'ar01') {
    // Upper & lower machined receivers
    add(box(0.064, 0.068, 0.28), bodyMat, 0, 0.044, 0.06);
    add(box(0.06, 0.056, 0.25), polyMid, 0, -0.008, 0.05);
    // Flared magwell
    add(box(0.066, 0.048, 0.095), polyDark, 0, -0.032, 0.125);
    // Ejection port + chrome bolt carrier + charging handle
    add(box(0.006, 0.024, 0.075), chrome, 0.031, 0.046, 0.075);
    add(box(0.038, 0.014, 0.034), gunSteel, 0, 0.068, -0.075);
    // Fire selector switch
    add(cylX(0.008, 0.068, 8), gunSteel, 0, 0.004, -0.015);
    // Ventilated octagonal M-LOK handguard
    add(box(0.058, 0.068, 0.34), bodyMat, 0, 0.038, 0.37);
    for (let i = 0; i < 4; i++) {
      add(box(0.062, 0.016, 0.048), polyDark, 0, 0.038, 0.24 + i * 0.075);
    }
    // Glowing tactical status strip
    add(box(0.061, 0.006, 0.16), accentGlow, 0, 0.058, 0.34);
    // Heavy barrel + low-profile gas block + gas tube + birdcage flash hider
    add(cylZ(0.015, 0.36), gunSteel, 0, 0.036, 0.56);
    add(box(0.032, 0.042, 0.038), gunSteel, 0, 0.044, 0.56);
    add(cylZ(0.005, 0.28, 8), chrome, 0, 0.062, 0.41);
    add(cylZ(0.02, 0.055, 10), polyDark, 0, 0.036, 0.75);
    // 6-position buffer tube + SOPMOD angled buttstock + rubber pad
    add(cylZ(0.019, 0.26, 10), gunSteel, 0, 0.036, -0.2);
    add(box(0.056, 0.105, 0.19), polyDark, 0, 0.012, -0.26);
    add(box(0.042, 0.048, 0.12), polyMid, 0, -0.032, -0.24, 0.26);
    add(box(0.058, 0.12, 0.024), toon('#0f1117'), 0, 0.006, -0.365);
    // Curved ribbed STANAG magazine
    add(box(0.044, 0.185, 0.072), polyMid, 0, -0.135, 0.13, 0.16);
    for (let i = 0; i < 3; i++) {
      add(box(0.048, 0.012, 0.062), polyDark, 0, -0.09 - i * 0.042, 0.126 + i * 0.006, 0.16);
    }
    addGripAssembly(-0.02);
    addRail(0.082, -0.06, 0.58);
    addIronSights(0.088, -0.03, 0.49);
    barrelEnd = 0.77;
    magZ = 0.13;
  } else if (d.id === 'viper') {
    // Sleek bullpup-inspired precision burst rifle with monolithic emerald shroud
    add(box(0.068, 0.082, 0.52), bodyMat, 0, 0.038, 0.16);
    add(box(0.062, 0.054, 0.34), polyDark, 0, -0.012, 0.08);
    // Diagonal cooling vents + emerald tritium core lines
    for (let i = 0; i < 5; i++) {
      add(box(0.072, 0.018, 0.032), polyDark, 0, 0.042, 0.22 + i * 0.055, 0.35);
    }
    add(box(0.07, 0.007, 0.32), accentGlow, 0, 0.064, 0.24);
    // Brass ejection port + ambidextrous charging handle
    add(box(0.006, 0.022, 0.07), brass, 0.033, 0.044, -0.04);
    add(cylX(0.009, 0.095, 8), chrome, 0, 0.058, 0.18);
    // Fluted precision barrel + 3-prong flash suppressor
    add(cylZ(0.016, 0.36), chrome, 0, 0.036, 0.56);
    add(cylZ(0.019, 0.12), gunSteel, 0, 0.036, 0.46);
    add(cylZ(0.021, 0.065, 6), polyDark, 0, 0.036, 0.76);
    // Skeletonized marksman stock with adjustable cheek riser
    add(box(0.058, 0.095, 0.24), polyDark, 0, 0.018, -0.22);
    add(box(0.062, 0.026, 0.15), bodyMat, 0, 0.068, -0.21);
    add(box(0.06, 0.125, 0.025), toon('#0f1117'), 0, 0.005, -0.345);
    // Straight precision marksman magazine
    add(box(0.044, 0.19, 0.068), polyDark, 0, -0.14, 0.13, 0.08);
    add(box(0.048, 0.022, 0.074), bodyMat, 0, -0.23, 0.138, 0.08);
    addGripAssembly(-0.01);
    addRail(0.084, -0.08, 0.52);
    addIronSights(0.09, -0.05, 0.41);
    barrelEnd = 0.79;
    magZ = 0.13;
  } else if (d.id === 'phantom') {
    // Roller-delayed tactical SMG (MP5/UMP silhouette)
    add(box(0.06, 0.076, 0.36), bodyMat, 0, 0.036, 0.12);
    add(box(0.054, 0.048, 0.22), polyDark, 0, -0.012, 0.05);
    // Upper cocking tube + forward slap charging handle
    add(cylZ(0.016, 0.24, 10), polyDark, 0, 0.068, 0.24);
    add(box(0.036, 0.012, 0.018), chrome, -0.024, 0.072, 0.29);
    // Ribbed polymer handguard + violet accent stripe
    add(box(0.064, 0.056, 0.19), polyMid, 0, 0.026, 0.25);
    add(box(0.066, 0.007, 0.16), accentGlow, 0, 0.048, 0.25);
    // Tri-lug barrel
    add(cylZ(0.015, 0.16), gunSteel, 0, 0.032, 0.39);
    add(cylZ(0.02, 0.035, 6), chrome, 0, 0.032, 0.45);
    // Twin-strut collapsible PDW stock
    add(cylZ(0.007, 0.24, 8), gunSteel, 0.028, 0.028, -0.17);
    add(cylZ(0.007, 0.24, 8), gunSteel, -0.028, 0.028, -0.17);
    add(box(0.052, 0.105, 0.024), polyDark, 0, 0.012, -0.29);
    // Curved 9mm SMG magazine + paddle release
    add(box(0.034, 0.215, 0.046), polyDark, 0, -0.155, 0.145, 0.22);
    add(box(0.038, 0.02, 0.052), bodyMat, 0, -0.255, 0.168, 0.22);
    addGripAssembly(-0.02);
    addRail(0.08, -0.03, 0.26);
    addIronSights(0.086, -0.01, 0.22);
    barrelY = 0.032;
    railY = 0.08;
    barrelEnd = 0.47;
    magZ = 0.145;
  } else if (d.id === 'rapid9') {
    // High-RPM Kriss-Vector inspired super-V recoil submachine gun
    add(box(0.062, 0.068, 0.34), bodyMat, 0, 0.042, 0.1);
    // Signature angled downward Super-V recoil housing ahead of trigger
    add(box(0.058, 0.155, 0.095), polyMid, 0, -0.045, 0.145, -0.18);
    add(box(0.062, 0.008, 0.24), accentGlow, 0, 0.058, 0.12);
    // Short shrouded barrel + flash nozzle
    add(cylZ(0.016, 0.15), gunSteel, 0, 0.028, 0.31);
    add(cylZ(0.022, 0.045, 8), polyDark, 0, 0.028, 0.37);
    // Side-folding skeleton stock
    add(box(0.042, 0.022, 0.22), polyDark, 0, 0.042, -0.17);
    add(box(0.038, 0.018, 0.2), polyDark, 0, -0.005, -0.16, -0.18);
    add(box(0.048, 0.105, 0.022), polyDark, 0, 0.015, -0.28);
    // Extended forward-angled stick magazine
    add(box(0.034, 0.245, 0.044), polyDark, 0, -0.185, 0.165, -0.18);
    add(box(0.04, 0.024, 0.05), bodyMat, 0, -0.3, 0.143, -0.18);
    addGripAssembly(-0.025);
    addRail(0.08, -0.05, 0.31);
    addIronSights(0.086, -0.03, 0.24);
    barrelY = 0.028;
    railY = 0.08;
    barrelEnd = 0.39;
    magZ = 0.165;
  } else if (d.id === 'longshot') {
    // .308 Bolt-action anti-materiel precision sniper chassis
    add(box(0.068, 0.086, 0.44), bodyMat, 0, 0.034, 0.12);
    add(box(0.062, 0.062, 0.36), gunSteel, 0, 0.048, 0.46);
    // Cooling slots along sniper forend
    for (let i = 0; i < 4; i++) {
      add(box(0.066, 0.018, 0.05), polyDark, 0, 0.046, 0.34 + i * 0.075);
    }
    // Bolt handle + oversized tactical bolt knob on right side
    add(cylX(0.007, 0.065, 8), chrome, 0.045, 0.048, -0.02, 0, 0, -0.35);
    add(box(0.022, 0.022, 0.022), polyDark, 0.076, 0.036, -0.02);
    // Long free-floated fluted heavy barrel + 3-chamber arrowhead tank muzzle brake
    add(cylZ(0.019, 0.62), gunSteel, 0, 0.048, 0.88);
    add(cylZ(0.023, 0.18), polyMid, 0, 0.048, 0.7);
    add(box(0.062, 0.038, 0.11), gunSteel, 0, 0.048, 1.21);
    for (let i = 0; i < 3; i++) {
      add(box(0.068, 0.022, 0.016), polyDark, 0, 0.048, 1.175 + i * 0.032);
    }
    // Deployed folding front bipod legs + rubber feet
    for (const sx of [-1, 1]) {
      add(cylY(0.007, 0.19, 8), gunSteel, sx * 0.055, -0.055, 0.62, 0.15, 0, -sx * 0.34);
      add(box(0.024, 0.014, 0.032), polyDark, sx * 0.086, -0.145, 0.635);
    }
    // Precision skeleton sniper stock + cheek riser + rear monopod
    add(box(0.058, 0.115, 0.34), polyDark, 0, 0.016, -0.26);
    add(box(0.064, 0.034, 0.18), bodyMat, 0, 0.078, -0.23);
    add(cylY(0.01, 0.09, 8), gunSteel, 0, -0.065, -0.37);
    add(box(0.062, 0.135, 0.028), toon('#0f1117'), 0, 0.012, -0.44);
    // Heavy .308 steel box magazine
    add(box(0.05, 0.135, 0.105), gunSteel, 0, -0.088, 0.16);
    add(box(0.054, 0.018, 0.112), polyDark, 0, -0.155, 0.16);
    // Built-in default precision optic if no custom sight is attached
    if (!inst.att.sight) {
      add(box(0.036, 0.032, 0.026), gunSteel, 0, 0.102, 0.02);
      add(box(0.036, 0.032, 0.026), gunSteel, 0, 0.102, 0.18);
      add(cylZ(0.028, 0.32, 14), polyDark, 0, 0.126, 0.11);
      add(cylZTap(0.038, 0.028, 0.09, 14), polyDark, 0, 0.126, 0.29);
      add(cylZ(0.034, 0.008, 14), basic('#38bdf8'), 0, 0.126, 0.336);
      add(cylY(0.014, 0.028, 10), gunSteel, 0, 0.16, 0.1);
    }
    addGripAssembly(-0.03);
    addRail(0.084, -0.06, 0.48);
    barrelY = 0.048;
    railY = 0.084;
    sightZ = 0.1;
    barrelEnd = 1.26;
    magZ = 0.16;
  } else if (d.id === 'eagle') {
    // Semi-auto Marksman DMR (M14 EBR / SR-25 hybrid)
    add(box(0.064, 0.078, 0.38), bodyMat, 0, 0.036, 0.1);
    add(box(0.058, 0.062, 0.38), polyMid, 0, 0.038, 0.44);
    for (let i = 0; i < 5; i++) {
      add(box(0.064, 0.014, 0.044), polyDark, 0, 0.038, 0.29 + i * 0.068);
    }
    add(box(0.006, 0.024, 0.085), chrome, 0.031, 0.048, 0.08);
    // Medium match barrel + gas regulator + two-port compensator
    add(cylZ(0.017, 0.46), chrome, 0, 0.04, 0.82);
    add(box(0.034, 0.042, 0.044), gunSteel, 0, 0.044, 0.66);
    add(cylZ(0.022, 0.075, 10), gunSteel, 0, 0.04, 1.06);
    // Marksman fixed stock with wood/bronze cheek rest
    add(box(0.058, 0.11, 0.31), wood, 0, 0.01, -0.24);
    add(box(0.062, 0.03, 0.16), polyDark, 0, 0.068, -0.22);
    add(box(0.06, 0.125, 0.024), polyDark, 0, 0.005, -0.4);
    // Straight 10-round steel box mag
    add(box(0.046, 0.145, 0.088), gunSteel, 0, -0.095, 0.14);
    if (!inst.att.sight) {
      add(cylZ(0.025, 0.24, 12), polyDark, 0, 0.118, 0.09);
      add(cylZ(0.022, 0.008, 12), basic('#fbbf24'), 0, 0.118, 0.212);
    }
    addGripAssembly(-0.025);
    addRail(0.082, -0.06, 0.56);
    barrelY = 0.04;
    railY = 0.082;
    barrelEnd = 1.1;
    magZ = 0.14;
  } else if (d.id === 'thunder12') {
    // Tactical 12-gauge combat pump shotgun
    add(box(0.068, 0.088, 0.34), bodyMat, 0, 0.036, 0.08);
    // Chrome bolt carrier in ejection window
    add(box(0.006, 0.024, 0.085), chrome, 0.033, 0.048, 0.1);
    // Side-saddle shell carrier with 4 visible 12-gauge red/brass shells!
    add(box(0.01, 0.042, 0.13), polyDark, -0.036, 0.036, 0.08);
    for (let i = 0; i < 4; i++) {
      add(cylY(0.009, 0.044, 8), toon('#dc2626'), -0.042, 0.038, 0.032 + i * 0.03);
      add(cylY(0.0095, 0.012, 8), brass, -0.042, 0.014, 0.032 + i * 0.03);
    }
    // Over-under heavy barrel + full-length tubular magazine + barrel clamp
    add(cylZ(0.022, 0.58), gunSteel, 0, 0.056, 0.53);
    add(cylZ(0.02, 0.52), polyDark, 0, 0.014, 0.5);
    add(box(0.048, 0.068, 0.026), gunSteel, 0, 0.035, 0.68);
    // Ventilated top barrel rib + bead sight
    add(box(0.016, 0.008, 0.54), gunSteel, 0, 0.08, 0.52);
    add(box(0.008, 0.01, 0.008), basic('#fbbf24'), 0, 0.088, 0.79);
    // Ribbed pump forend + dual chrome action bars
    add(box(0.072, 0.064, 0.22), wood, 0, 0.004, 0.42);
    for (let i = 0; i < 5; i++) {
      add(box(0.076, 0.056, 0.014), polyDark, 0, 0.004, 0.34 + i * 0.04);
    }
    add(box(0.054, 0.01, 0.16), chrome, 0, 0.016, 0.27);
    // Contoured walnut stock + thick recoil pad
    add(box(0.062, 0.115, 0.3), wood, 0, 0.002, -0.23, 0.08);
    add(box(0.064, 0.125, 0.028), polyDark, 0, -0.008, -0.385);
    addGripAssembly(-0.02, polyDark);
    addRail(0.084, -0.04, 0.26);
    barrelY = 0.056;
    railY = 0.084;
    barrelEnd = 0.82;
  } else if (d.id === 'strike9') {
    // Precision tactical semi-auto sidearm
    // Lower polymer frame + dust cover + under-barrel accessory rail
    add(box(0.04, 0.032, 0.21), polyDark, 0, 0.012, 0.065);
    // Machined slide + front/rear slide serrations + exposed stainless chamber hood
    add(box(0.042, 0.042, 0.215), bodyMat, 0, 0.046, 0.065);
    add(box(0.032, 0.016, 0.052), chrome, 0, 0.058, 0.055);
    for (let i = 0; i < 4; i++) {
      add(box(0.045, 0.028, 0.006), polyDark, 0, 0.045, -0.02 + i * 0.012);
      add(box(0.045, 0.028, 0.006), polyDark, 0, 0.045, 0.12 + i * 0.012);
    }
    // Under-barrel tactical weapon light / laser module with cyan emitter
    add(box(0.036, 0.026, 0.065), polyMid, 0, -0.01, 0.125);
    add(cylZ(0.008, 0.012, 10), basic('#38bdf8'), 0, -0.01, 0.16);
    // Crowned barrel tip
    add(cylZ(0.011, 0.04, 10), chrome, 0, 0.044, 0.18);
    // Glowing 3-dot tritium pistol sights (unless red-dot mounted)
    if (!hasOptic) {
      add(box(0.028, 0.012, 0.016), polyDark, 0, 0.072, -0.028);
      add(box(0.005, 0.005, 0.004), basic('#4ade80'), 0.008, 0.074, -0.036);
      add(box(0.005, 0.005, 0.004), basic('#4ade80'), -0.008, 0.074, -0.036);
      add(box(0.008, 0.012, 0.014), polyDark, 0, 0.072, 0.158);
      add(box(0.005, 0.005, 0.004), basic('#4ade80'), 0, 0.075, 0.152);
    }
    // Angled pistol grip + flared magwell + basepad
    addGripAssembly(-0.005, polyDark);
    barrelY = 0.044;
    railY = 0.07;
    sightZ = 0.02;
    barrelEnd = 0.2;
    magZ = -0.01;
  } else {
    // TITAN LMG — Belt-fed heavy squad automatic weapon
    add(box(0.088, 0.115, 0.46), bodyMat, 0, 0.034, 0.12);
    // Hinged top feed cover + latch
    add(box(0.082, 0.028, 0.28), gunSteel, 0, 0.098, 0.08);
    // Visible linked brass ammunition belt feeding from box mag into receiver!
    for (let i = 0; i < 6; i++) {
      add(
        cylX(0.0075, 0.052, 8),
        brass,
        -0.058 + i * 0.005,
        -0.035 + i * 0.02,
        0.095,
        0,
        0,
        -0.45 + i * 0.08,
      );
    }
    // Perforated barrel heat-shield jacket + heavy quick-change barrel + carry handle
    add(cylZ(0.034, 0.34, 12), polyDark, 0, 0.048, 0.51);
    add(cylZ(0.022, 0.52, 12), gunSteel, 0, 0.048, 0.64);
    add(cylZ(0.028, 0.075, 10), polyDark, 0, 0.048, 0.92);
    add(cylX(0.009, 0.08, 8), polyDark, 0.05, 0.125, 0.32);
    add(box(0.022, 0.045, 0.022), gunSteel, 0.018, 0.105, 0.32);
    // Heavy side-offset 100-round ammo box drum
    add(box(0.145, 0.145, 0.175), toon('#2d3748'), -0.018, -0.115, 0.1);
    add(box(0.15, 0.026, 0.18), bodyMat, -0.018, -0.05, 0.1);
    // Deployed front steel bipod
    for (const sx of [-1, 1]) {
      add(cylY(0.008, 0.19, 8), gunSteel, sx * 0.06, -0.055, 0.68, 0.1, 0, -sx * 0.36);
      add(box(0.026, 0.014, 0.034), polyDark, sx * 0.094, -0.145, 0.69);
    }
    // Heavy hydraulic buffer stock + shoulder rest flip plate
    add(box(0.07, 0.125, 0.32), polyDark, 0, 0.012, -0.26);
    add(box(0.074, 0.14, 0.028), gunSteel, 0, 0.012, -0.43);
    addGripAssembly(-0.04);
    addRail(0.114, -0.04, 0.24);
    barrelY = 0.048;
    railY = 0.114;
    sightZ = 0.06;
    barrelEnd = 0.96;
    magZ = 0.1;
  }

  /* ---------------- Detailed 3D Attachments ---------------- */
  const a = inst.att;
  if (a.sight) {
    const at = ATTACHMENTS[a.sight];
    if (a.sight === 'reddot') {
      // Panoramic reflex housing + protective hood + glowing holographic ruby reticle lens
      add(box(0.038, 0.016, 0.065), gunSteel, 0, railY + 0.01, sightZ);
      add(box(0.04, 0.038, 0.052), polyDark, 0, railY + 0.034, sightZ);
      add(box(0.03, 0.028, 0.004), basic('#38bdf8', { transparent: true, opacity: 0.32 }), 0, railY + 0.035, sightZ + 0.018);
      add(ringZ(0.005, 0.008, 14), basic('#ff2e4c', { side: THREE.DoubleSide }), 0, railY + 0.035, sightZ + 0.021);
    } else if (a.sight === 'scope2') {
      // Compact ACOG 2x prism optic with glowing fiber-optic top collector tube
      add(box(0.036, 0.018, 0.09), gunSteel, 0, railY + 0.01, sightZ);
      add(cylZ(0.023, 0.15, 12), polyDark, 0, railY + 0.036, sightZ);
      add(cylZTap(0.028, 0.023, 0.045, 12), polyDark, 0, railY + 0.036, sightZ + 0.09);
      add(cylZ(0.004, 0.09, 8), basic('#fb7185'), 0, railY + 0.061, sightZ + 0.01);
      add(cylZ(0.024, 0.006, 12), basic('#38bdf8', { transparent: true, opacity: 0.55 }), 0, railY + 0.036, sightZ + 0.114);
    } else {
      // 4x / 8x variable tactical rifle scope with dual rings, windage/elevation turrets & coated lens
      const big = Boolean(at?.zoom && at.zoom > 4);
      const sLen = big ? 0.34 : 0.23;
      const sRad = big ? 0.026 : 0.022;
      add(box(0.036, 0.026, 0.024), gunSteel, 0, railY + 0.016, sightZ - sLen * 0.26);
      add(box(0.036, 0.026, 0.024), gunSteel, 0, railY + 0.016, sightZ + sLen * 0.26);
      add(cylZ(sRad, sLen, 14), polyDark, 0, railY + 0.042, sightZ);
      add(cylZTap(sRad * 1.38, sRad, 0.075, 14), polyDark, 0, railY + 0.042, sightZ + sLen * 0.52);
      add(cylZ(sRad * 1.15, 0.048, 14), polyMid, 0, railY + 0.042, sightZ - sLen * 0.52);
      // Elevation & windage turrets
      add(cylY(0.012, 0.024, 10), gunSteel, 0, railY + 0.042 + sRad + 0.008, sightZ);
      add(cylX(0.011, 0.022, 10), gunSteel, sRad + 0.008, railY + 0.042, sightZ);
      // Coated objective glass
      add(
        cylZ(sRad * 1.28, 0.006, 14),
        basic(big ? '#38bdf8' : '#a78bfa', { transparent: true, opacity: 0.65 }),
        0,
        railY + 0.042,
        sightZ + sLen * 0.52 + 0.039,
      );
    }
  }

  if (a.muzzle === 'suppressor') {
    const supLen = d.cat === 'PISTOL' ? 0.17 : 0.24;
    const supR = d.cat === 'PISTOL' ? 0.021 : 0.029;
    add(cylZ(supR, supLen, 14), toon('#13161f'), 0, barrelY, barrelEnd + supLen * 0.45);
    // Machined knurling bands
    add(cylZ(supR + 0.002, 0.024, 14), gunSteel, 0, barrelY, barrelEnd + 0.025);
    add(cylZ(supR + 0.002, 0.018, 14), gunSteel, 0, barrelY, barrelEnd + supLen * 0.82);
    barrelEnd += supLen * 0.92;
  } else if (a.muzzle === 'compensator') {
    add(box(0.038, 0.034, 0.072), chrome, 0, barrelY, barrelEnd + 0.026);
    add(box(0.042, 0.016, 0.016), polyDark, 0, barrelY, barrelEnd + 0.016);
    add(box(0.042, 0.016, 0.016), polyDark, 0, barrelY, barrelEnd + 0.042);
    barrelEnd += 0.055;
  }

  if (a.grip && d.grip > 0.05) {
    // Rail clamp + ergonomic ribbed vertical foregrip
    add(box(0.042, 0.018, 0.052), gunSteel, 0, -0.004, d.grip);
    add(cylY(0.018, 0.105, 10), polyDark, 0, -0.062, d.grip, -0.08);
    add(cylY(0.021, 0.018, 10), polyMid, 0, -0.112, d.grip - 0.004, -0.08);
  }

  if (a.mag) {
    // Extended magazine base bumper + capacity indicator accent
    const my = d.cat === 'PISTOL' ? -0.18 : d.cat === 'LMG' ? -0.2 : -0.265;
    add(box(0.052, 0.075, 0.076), polyDark, 0, my, magZ, 0.1);
    add(box(0.056, 0.018, 0.082), bodyMat, 0, my - 0.036, magZ + 0.004, 0.1);
  }

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, barrelY, barrelEnd + 0.03);
  g.add(muzzle);
  g.userData.muzzle = muzzle;
  return g;
}
