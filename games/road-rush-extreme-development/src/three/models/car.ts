import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { optionOf, paintColor, type Custom, type VehicleSpec } from "../../game/vehicles";
import { box, disposeTree, glowPlane, headlightColor, makeFlame, makeWheel, mergeStatic, mesh, paintMaterial, std, type AnimState, type VehicleModel } from "./common";

interface Shape {
  L: number; W: number; r: number; fz: number; rz: number; clear: number;
  belt: number; roof: number; nose: number; deck: number;
  cf: number; ws: number; rr: number; cr: number; // greenhouse stations
  taper: number;
}

const SHAPES: Record<string, Shape> = {
  coupe: { L: 4.4, W: 1.92, r: 0.34, fz: 1.38, rz: -1.32, clear: 0.2, belt: 0.86, roof: 1.3, nose: 0.62, deck: 0.92, cf: 0.72, ws: -0.02, rr: -0.8, cr: -1.6, taper: 0.14 },
  hatch: { L: 4.05, W: 1.86, r: 0.33, fz: 1.3, rz: -1.28, clear: 0.2, belt: 0.92, roof: 1.48, nose: 0.7, deck: 0.98, cf: 0.82, ws: 0.14, rr: -1.45, cr: -1.95, taper: 0.1 },
  classic: { L: 4.55, W: 1.84, r: 0.34, fz: 1.42, rz: -1.32, clear: 0.24, belt: 0.88, roof: 1.33, nose: 0.74, deck: 0.82, cf: 0.45, ws: -0.02, rr: -0.82, cr: -1.45, taper: 0.17 },
  sedan: { L: 5.0, W: 1.96, r: 0.36, fz: 1.6, rz: -1.52, clear: 0.22, belt: 0.95, roof: 1.47, nose: 0.74, deck: 1.0, cf: 0.92, ws: 0.2, rr: -0.95, cr: -1.6, taper: 0.1 },
  suv: { L: 4.65, W: 2.05, r: 0.43, fz: 1.48, rz: -1.45, clear: 0.38, belt: 1.18, roof: 1.84, nose: 0.98, deck: 1.22, cf: 0.92, ws: 0.4, rr: -1.95, cr: -2.25, taper: 0.07 },
  muscle: { L: 4.85, W: 1.98, r: 0.37, fz: 1.55, rz: -1.45, clear: 0.22, belt: 0.93, roof: 1.34, nose: 0.82, deck: 0.98, cf: 0.3, ws: -0.25, rr: -1.0, cr: -1.7, taper: 0.07 },
  supercar: { L: 4.5, W: 2.04, r: 0.35, fz: 1.42, rz: -1.35, clear: 0.15, belt: 0.8, roof: 1.17, nose: 0.46, deck: 0.92, cf: 0.98, ws: 0.12, rr: -0.55, cr: -1.45, taper: 0.17 },
  electric: { L: 4.6, W: 2.0, r: 0.36, fz: 1.5, rz: -1.42, clear: 0.16, belt: 0.84, roof: 1.24, nose: 0.52, deck: 0.9, cf: 1.1, ws: 0.18, rr: -0.62, cr: -1.75, taper: 0.16 },
  track: { L: 4.45, W: 2.02, r: 0.35, fz: 1.45, rz: -1.35, clear: 0.11, belt: 0.74, roof: 1.12, nose: 0.42, deck: 0.82, cf: 0.85, ws: 0.14, rr: -0.5, cr: -1.3, taper: 0.15 },
  hypercar: { L: 4.7, W: 2.08, r: 0.37, fz: 1.52, rz: -1.45, clear: 0.13, belt: 0.79, roof: 1.16, nose: 0.44, deck: 0.93, cf: 1.02, ws: 0.2, rr: -0.5, cr: -1.6, taper: 0.2 },
};

export function buildCar(spec: VehicleSpec, custom: Custom = {}): VehicleModel {
  const S = SHAPES[spec.id] ?? SHAPES.coupe;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = paintMaterial(paintColor(spec, custom), custom.finish ?? "gloss");
  const dark = std("#111317", 0.55, 0.35);
  const carbon = std("#1c1f24", 0.38, 0.6);
  const glass = new THREE.MeshPhysicalMaterial({ color: "#0b1a26", roughness: 0.05, metalness: 0.85, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const chrome = std("#d7dbe0", 0.12, 1);
  const kit = custom.kit ?? "stock";
  const h = S.L / 2;
  const wide = kit === "wide" ? 0.1 : 0;

  // width factor: nose/tail taper plus tumblehome toward the top
  const shapeX = (y: number, z: number) => {
    const e = Math.max(0, (Math.abs(z) / h - 0.55) / 0.45);
    let f = 1 - S.taper * e * e;
    f *= 1 - Math.max(0, y - S.belt * 0.7) * 0.2;
    if (kit === "wide" && (Math.abs(z - S.fz) < S.r + 0.3 || Math.abs(z - S.rz) < S.r + 0.3) && y < S.belt * 0.9) f *= 1.05;
    return f;
  };

  const extrude = (shape: THREE.Shape, width: number, bevel: number, deform: (y: number, z: number) => number) => {
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3, curveSegments: 12 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * deform(pos.getY(i), pos.getZ(i)));
    g = toCreasedNormals(g, 0.7);
    return g;
  };

  // ---- lower body ----
  const V = (z: number, y: number) => new THREE.Vector2(z, y);
  const topCurve = new THREE.SplineCurve([
    V(-h, S.deck * 0.72), V(-h + 0.06, S.deck * 0.96), V(-h + 0.3, S.deck), V(S.cr, (S.deck + S.belt) / 2), V((S.cr + S.cf) / 2, S.belt * 0.97),
    V(S.cf, S.belt), V((S.cf + h) / 2, (S.belt + S.nose) / 2 + 0.07), V(h - 0.25, S.nose + 0.03), V(h - 0.02, S.nose - 0.1),
  ]);
  const top = topCurve.getPoints(40);
  const shape = new THREE.Shape();
  shape.moveTo(-h, S.clear + 0.1);
  top.forEach((p) => shape.lineTo(p.x, p.y));
  shape.lineTo(h, S.clear + 0.18);
  shape.lineTo(h - 0.12, S.clear);
  const arch = S.r + 0.08;
  for (const z of [S.fz, S.rz]) {
    shape.lineTo(z + arch, S.clear);
    shape.lineTo(z + arch, S.r);
    shape.absarc(z, S.r, arch, 0, Math.PI, false);
    shape.lineTo(z - arch, S.clear);
  }
  shape.lineTo(-h + 0.12, S.clear);
  shape.closePath();
  mesh(extrude(shape, S.W, 0.11, shapeX), paint, body);

  // dark inner tub hides the see-through wheel wells
  mesh(box(S.W - 0.62, S.belt - S.clear - 0.14, S.L - 0.5), dark, body, 0, (S.belt + S.clear) / 2 - 0.06, 0);

  // ---- greenhouse ----
  const green = new THREE.Group();
  body.add(green);
  const gShape = new THREE.Shape();
  gShape.moveTo(S.cf, S.belt - 0.06);
  gShape.quadraticCurveTo((S.cf + S.ws) / 2 + 0.06, (S.belt + S.roof) / 2 + 0.07, S.ws, S.roof - 0.02);
  gShape.quadraticCurveTo((S.ws + S.rr) / 2, S.roof + 0.05, S.rr, S.roof - 0.03);
  gShape.quadraticCurveTo((S.rr + S.cr) / 2 - 0.05, (S.belt + S.roof) / 2 + 0.06, S.cr, S.belt - 0.06);
  gShape.closePath();
  const tumble = (y: number) => 1 - Math.max(0, (y - S.belt) / (S.roof - S.belt)) * 0.24;
  mesh(extrude(gShape, S.W * 0.84, 0.07, tumble), glass, green);
  const roof = new THREE.Shape();
  roof.moveTo(S.ws + 0.02, S.roof - 0.04);
  roof.quadraticCurveTo((S.ws + S.rr) / 2, S.roof + 0.06, S.rr - 0.04, S.roof - 0.05);
  roof.lineTo(S.rr, S.roof - 0.1);
  roof.quadraticCurveTo((S.ws + S.rr) / 2, S.roof, S.ws, S.roof - 0.09);
  roof.closePath();
  mesh(extrude(roof, S.W * 0.66, 0.035, () => 1), paint, green);
  // pillars
  const pillar = (a: THREE.Vector3, b: THREE.Vector3) => {
    const d = b.clone().sub(a);
    const m = mesh(box(0.07, d.length(), 0.09), paint, green);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  const bx = S.W * 0.42;
  const tx = S.W * 0.42 * 0.77;
  for (const side of [-1, 1]) {
    pillar(new THREE.Vector3(side * bx, S.belt, S.cf - 0.05), new THREE.Vector3(side * tx, S.roof - 0.07, S.ws));
    pillar(new THREE.Vector3(side * bx, S.belt, S.cr + 0.1), new THREE.Vector3(side * tx, S.roof - 0.08, S.rr));
    pillar(new THREE.Vector3(side * bx, S.belt, (S.ws + S.rr) / 2), new THREE.Vector3(side * (tx + 0.02), S.roof - 0.05, (S.ws + S.rr) / 2));
    // mirrors
    const mx = side * (S.W / 2 + 0.05) * 0.98;
    mesh(box(0.2, 0.04, 0.08), dark, body, mx - side * 0.08, S.belt + 0.04, S.cf - 0.2);
    mesh(box(0.13, 0.12, 0.2), paint, body, mx + side * 0.03, S.belt + 0.09, S.cf - 0.2);
  }

  // ---- interior (cockpit view) ----
  const interior = new THREE.Group();
  interior.visible = false;
  body.add(interior);
  const eyeZ = S.cf - 0.85;
  const eyeY = Math.max(S.belt + 0.34, S.roof - 0.11);
  // cabin deck so the driver never looks into the body shell
  mesh(box(S.W * 0.8, 0.02, S.cf - S.cr + 0.1), std("#101114", 0.95, 0), interior, 0, S.belt + 0.035, (S.cf + S.cr) / 2 - 0.05, false);
  mesh(box(S.W * 0.82, 0.16, 0.42), std("#15161a", 0.9, 0), interior, 0, S.belt - 0.03, S.cf - 0.12, false);
  mesh(box(0.44, 0.07, 0.18), std("#15161a", 0.9, 0), interior, 0.4, S.belt + 0.07, S.cf - 0.22, false);
  mesh(box(0.34, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: "#38bdf8" }), interior, 0.4, S.belt + 0.07, S.cf - 0.32, false);
  mesh(box(0.3, 0.18, 0.03), new THREE.MeshBasicMaterial({ color: "#0e3a52" }), interior, -0.05, S.belt + 0.03, S.cf - 0.34, false);
  const wheelHolder = new THREE.Group();
  wheelHolder.position.set(0.4, S.belt - 0.03, S.cf - 0.42);
  wheelHolder.rotation.x = -0.25;
  interior.add(wheelHolder);
  const steering = new THREE.Group();
  wheelHolder.add(steering);
  mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 28), std("#222327", 0.7, 0.1), steering);
  mesh(box(0.33, 0.035, 0.025), carbon, steering);
  mesh(box(0.035, 0.16, 0.025), carbon, steering, 0, -0.08, 0);
  mesh(box(0.05, 0.02, 0.03), new THREE.MeshBasicMaterial({ color: "#ef4444" }), steering, 0, 0.17, -0.02);
  for (const x of [0.3, 0.5]) mesh(new THREE.SphereGeometry(0.055, 10, 8), std("#2a2d33", 0.6, 0), interior, x, S.belt, S.cf - 0.44);
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(side * bx * 0.98, S.belt, S.cf - 0.05);
    const b = new THREE.Vector3(side * tx, S.roof + 0.02, S.ws);
    const d = b.clone().sub(a);
    const m = mesh(box(0.07, d.length(), 0.08), dark, interior);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }
  mesh(box(S.W * 0.66, 0.05, 0.12), dark, interior, 0, S.roof + 0.03, S.ws - 0.02, false);

  // ---- front & rear details ----
  const lampColor = headlightColor(custom);
  const headMat = std("#ffffff", 0.2, 0.3, { emissive: new THREE.Color(lampColor), emissiveIntensity: 1.6 });
  const tailMat = std("#5a0508", 0.3, 0.2, { emissive: new THREE.Color("#ff1020"), emissiveIntensity: 0.7 });
  const lx = (S.W / 2) * shapeX(S.nose - 0.1, h) - 0.27;
  for (const s of [-1, 1]) {
    if (spec.id === "classic") {
      const g = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16);
      g.rotateX(Math.PI / 2);
      mesh(g, headMat, body, s * lx, S.nose - 0.17, h + 0.07);
    } else mesh(box(0.36, 0.085, 0.08), headMat, body, s * lx, S.nose - 0.13, h + 0.03).rotation.y = s * 0.08;
    mesh(box(0.42, 0.09, 0.07), tailMat, body, s * (lx - 0.01), S.deck * 0.76, -h - 0.08);
  }
  if (spec.id === "electric" || spec.id === "hypercar") mesh(box(lx * 2, 0.035, 0.05), tailMat, body, 0, S.deck * 0.76, -h - 0.085);
  mesh(box(S.W * 0.55 * (1 - S.taper), spec.id === "electric" ? 0.05 : 0.18, 0.08), dark, body, 0, S.clear + 0.22, h + 0.04);
  if (spec.id === "classic" || spec.id === "sedan" || spec.id === "muscle") {
    mesh(box(S.W * 0.8, 0.09, 0.12), chrome, body, 0, S.clear + 0.1, h + 0.02);
    mesh(box(S.W * 0.8, 0.09, 0.12), chrome, body, 0, S.clear + 0.14, -h - 0.02);
  }
  mesh(box(S.W * 0.74, 0.22, 0.2), dark, body, 0, S.clear + 0.11, -h + 0.02);
  mesh(box(0.52, 0.13, 0.02), std("#f4f4f4", 0.5, 0), body, 0, S.clear + 0.32, -h - 0.085, false);
  if (spec.id === "muscle") {
    mesh(box(0.55, 0.13, 0.8), dark, body, 0, S.belt + 0.04, 1.0);
    mesh(box(0.42, 0.06, 0.05), chrome, body, 0, S.belt + 0.08, 1.41);
  }
  if (spec.id === "suv") {
    for (const s of [-1, 1]) mesh(box(0.06, 0.06, 2.1), dark, body, s * S.W * 0.28, S.roof + 0.09, (S.ws + S.rr) / 2);
    const spare = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 20);
    spare.rotateX(Math.PI / 2);
    mesh(spare, std("#141416", 0.9, 0), body, 0, 0.95, -h - 0.16);
    for (const x of [-0.45, -0.15, 0.15, 0.45]) mesh(box(0.2, 0.1, 0.08), headMat, body, x, S.roof + 0.08, S.ws);
  }
  if (spec.id === "track" || spec.id === "hypercar") {
    mesh(box(S.W * 0.95, 0.04, 0.42), carbon, body, 0, S.clear + 0.02, h - 0.08);
    mesh(box(0.05, 0.3, 0.9), carbon, body, 0, S.deck + 0.12, -h + 0.95);
  }
  if (spec.id === "supercar" || spec.id === "hypercar" || spec.id === "electric")
    for (const s of [-1, 1]) mesh(box(0.07, 0.24, 0.55), dark, body, s * (S.W / 2 - 0.02), S.belt * 0.62, -0.55);

  // ---- body kit ----
  if (kit !== "stock" || spec.id === "track") {
    mesh(box(S.W * 0.93, 0.05, 0.32), carbon, body, 0, S.clear + 0.01, h - 0.1);
    for (const s of [-1, 1]) mesh(box(0.1, 0.13, S.fz - S.rz - arch * 2), carbon, body, s * (S.W / 2 - 0.01), S.clear + 0.05, (S.fz + S.rz) / 2);
    for (const x of [-0.45, -0.15, 0.15, 0.45]) mesh(box(0.03, 0.16, 0.3), carbon, body, x, S.clear + 0.05, -h + 0.08);
  }
  if (kit === "wide")
    for (const s of [-1, 1])
      for (const z of [S.fz, S.rz]) {
        const flare = new THREE.TorusGeometry(arch + 0.01, 0.07, 6, 18, Math.PI);
        flare.rotateY(Math.PI / 2);
        mesh(flare, carbon, body, s * (S.W / 2) * shapeX(S.r, z) * 0.99, S.r, z);
      }

  // ---- spoiler ----
  let spoiler = custom.spoiler ?? "stock";
  if (spoiler === "stock" && spec.id === "track") spoiler = "wing";
  const deckAt = (z: number) => {
    let best = top[0];
    for (const p of top) if (Math.abs(p.x - z) < Math.abs(best.x - z)) best = p;
    return best.y;
  };
  const tailZ = -h + 0.22;
  const tailY = Math.max(deckAt(tailZ), S.cr < -h + 0.4 ? S.belt : 0);
  const onRoof = S.cr < -h + 0.4; // hatch / SUV mount at roof line
  const wz = onRoof ? S.rr - 0.15 : tailZ;
  const wy = onRoof ? S.roof : tailY;
  if (spoiler === "lip") mesh(box(S.W * 0.78 * (1 - S.taper * 0.6), 0.07, 0.2), paint, body, 0, wy + 0.06, wz - 0.06).rotation.x = -0.18;
  else if (spoiler === "wing" || spoiler === "bigwing") {
    const big = spoiler === "bigwing";
    const hy = wy + (big ? 0.42 : 0.27);
    const span = S.W * (big ? 1.02 : 0.88);
    mesh(box(span, 0.045, big ? 0.42 : 0.3), carbon, body, 0, hy, wz - 0.1).rotation.x = -0.12;
    for (const s of [-1, 1]) {
      mesh(box(0.05, hy - wy + 0.1, 0.1), dark, body, s * S.W * 0.28, (hy + wy - 0.1) / 2, wz);
      mesh(box(0.04, big ? 0.26 : 0.16, big ? 0.46 : 0.32), paint, body, (s * span) / 2, hy, wz - 0.1);
    }
  }

  // ---- decals (ribbons hugging the body surface) ----
  const decal = custom.decal ?? "none";
  const light = new THREE.Color(paintColor(spec, custom)).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6;
  const decalMat = std(decal === "champion" ? "#d4af37" : light ? "#15171c" : "#f5f5f5", 0.35, decal === "champion" ? 0.9 : 0.1, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const ribbon = (pts: THREE.Vector2[], x: number, w: number, lift: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    pts.forEach((p, i) => {
      pos.push((x - w / 2) * shapeX(p.y, p.x), p.y + lift, p.x, (x + w / 2) * shapeX(p.y, p.x), p.y + lift, p.x);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    mesh(g, decalMat, body, 0, 0, 0, false);
  };
  const hoodPts = top.filter((p) => p.x >= S.cf - 0.02);
  const tailPts = top.filter((p) => p.x <= S.cr + 0.05 && p.x > -h + 0.05);
  const roofPts = new THREE.QuadraticBezierCurve(V(S.ws, S.roof - 0.02), V((S.ws + S.rr) / 2, S.roof + 0.07), V(S.rr, S.roof - 0.03)).getPoints(10);
  const stripes = (xs: number[], w: number) => xs.forEach((x) => [hoodPts, tailPts, roofPts].forEach((pts, i) => pts.length > 1 && ribbon(pts, x, w, i === 2 ? 0.025 : 0.09)));
  if (decal === "stripes" || decal === "champion") stripes([-0.2, 0.2], 0.17);
  if (decal === "center") stripes([0], 0.46);
  if (decal === "side" || decal === "champion")
    for (const s of [-1, 1]) {
      const x = s * ((S.W / 2) * shapeX(S.belt * 0.55, 0) + 0.012);
      mesh(box(0.012, 0.09, S.fz - S.rz - arch * 2), decalMat, body, x, S.belt * 0.58, (S.fz + S.rz) / 2, false);
      mesh(box(0.012, 0.035, S.fz - S.rz - arch * 2), decalMat, body, x, S.belt * 0.48, (S.fz + S.rz) / 2 - 0.1, false);
    }
  if (decal === "number" || decal === "champion") {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#111";
    g.font = "900 70px Arial";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(decal === "champion" ? "1" : "27", 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    for (const s of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(0.46, 0.46), mat, body, s * ((S.W / 2) * shapeX(S.belt * 0.65, 0) + 0.02), S.belt * 0.66, 0.05, false);
      p.rotation.y = (s * Math.PI) / 2;
    }
  }

  // ---- exhausts & flames ----
  const exhaust = custom.exhaust ?? "stock";
  const pipes = exhaust === "quad" ? [-0.66, -0.48, 0.48, 0.66] : [-0.55, 0.55];
  const flames: THREE.Group[] = [];
  const pipeR = exhaust === "dual" ? 0.095 : 0.065;
  for (const x of pipes) {
    if (spec.id !== "electric") {
      const g = new THREE.CylinderGeometry(pipeR, pipeR, 0.22, 14, 1, true);
      g.rotateX(Math.PI / 2);
      mesh(g, exhaust === "quad" ? std("#7c6f9e", 0.2, 1, { side: THREE.DoubleSide }) : std("#c8ccd2", 0.15, 1, { side: THREE.DoubleSide }), body, x, S.clear + 0.13, -h - 0.02);
    }
    flames.push(makeFlame(body, new THREE.Vector3(x, S.clear + 0.13, -h - 0.12), exhaust === "stock" ? 1 : 1.25));
  }

  // ---- wheels ----
  const wheels = [] as { pivot: THREE.Group; spinner: THREE.Group; front: boolean }[];
  const rearWheels: THREE.Vector3[] = [];
  const width = 0.3 + wide * 0.8;
  for (const z of [S.fz, S.rz])
    for (const s of [-1, 1]) {
      const w = makeWheel(S.r, width, custom.wheels ?? "five");
      const x = s * (S.W / 2 - width / 2 - 0.02 + wide * 0.5);
      w.pivot.position.set(x, S.r, z);
      root.add(w.pivot);
      wheels.push({ ...w, front: z > 0 });
      if (z < 0) rearWheels.push(new THREE.Vector3(x, 0.05, z));
    }

  glowPlane("#000000", S.W * 1.45, S.L * 1.25, 0.55, root, 0.03, true);
  const neon = optionOf("neon", custom).color;
  if (neon) glowPlane(neon, S.W * 1.9, S.L * 1.35, 0.95, root, 0.05);
  const beam = glowPlane(lampColor, 5, 9, 0.22, root, 0.07);
  beam.position.z = h + 5;

  mergeStatic(root);

  return {
    root,
    hood: new THREE.Vector3(0, S.belt + 0.33, S.cf - 0.25),
    cockpit: new THREE.Vector3(0.34, eyeY, eyeZ - 0.08),
    rearWheels,
    update(a: AnimState) {
      for (const w of wheels) {
        w.spinner.rotation.x = a.spin / S.r;
        if (w.front) w.pivot.rotation.y = -a.steer * 0.42 + a.drift * 0.7;
      }
      body.rotation.set(a.pitch, 0, a.roll);
      body.position.y = a.heave;
      tailMat.emissiveIntensity = a.braking ? 3.2 : 0.7;
      headMat.emissiveIntensity = a.lightsOn ? 2.6 : 1.2;
      beam.visible = a.lightsOn && a.view === "external";
      flames.forEach((f, i) => {
        f.visible = a.nitro;
        f.scale.setScalar(0.85 + Math.sin(a.time * 60 + i * 2) * 0.2);
      });
      const cockpit = a.view === "cockpit";
      interior.visible = cockpit;
      green.visible = !cockpit;
      steering.rotation.z = a.steer * 1.6;
    },
    dispose() {
      disposeTree(root);
    },
  };
}


