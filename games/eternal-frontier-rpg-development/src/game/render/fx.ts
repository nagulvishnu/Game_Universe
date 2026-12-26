import * as THREE from "three";
import { dot } from "./geo";

const MAX = 700;
interface Particle { life: number; max: number; v: THREE.Vector3; gravity: number }

export class Effects {
  group = new THREE.Group();
  private points: THREE.Points;
  private particles: Particle[] = [];
  private cursor = 0;
  private texts: { sprite: THREE.Sprite; life: number }[] = [];
  private rings: { mesh: THREE.Mesh; fill: THREE.Mesh | null; life: number; max: number; grow: boolean; onDone?: () => void }[] = [];
  private trailGeo = new THREE.BufferGeometry();
  private trail: [THREE.Vector3, THREE.Vector3, number][] = [];
  private trailMesh: THREE.Mesh;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3).fill(-9999), 3));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.2, map: dot(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.points.frustumCulled = false;
    for (let i = 0; i < MAX; i++) this.particles.push({ life: 0, max: 1, v: new THREE.Vector3(), gravity: 0 });
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(16 * 6 * 3), 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(16 * 6 * 3), 3));
    this.trailMesh = new THREE.Mesh(this.trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.trailMesh.frustumCulled = false;
    this.group.add(this.points, this.trailMesh);
  }

  burst(at: THREE.Vector3, color: number, count = 14, speed = 5, gravity = 9, life = 0.5) {
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.points.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const n = this.cursor++ % MAX;
      const p = this.particles[n];
      p.life = p.max = life * (0.6 + Math.random() * 0.8);
      p.gravity = gravity;
      p.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      pos.setXYZ(n, at.x, at.y, at.z);
      col.setXYZ(n, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  number(at: THREE.Vector3, text: string, color: string, big = false) {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 96;
    const g = canvas.getContext("2d")!;
    g.font = `900 ${big ? 68 : 48}px ui-rounded, system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 9;
    g.strokeStyle = "rgba(20,10,30,0.9)";
    g.strokeText(text, 128, 48);
    g.fillStyle = color;
    g.fillText(text, 128, 48);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthTest: false, transparent: true }));
    sprite.position.copy(at);
    sprite.position.x += (Math.random() - 0.5) * 0.7;
    sprite.scale.set(2.2, 0.82, 1);
    sprite.renderOrder = 20;
    this.group.add(sprite);
    this.texts.push({ sprite, life: 0.9 });
  }

  /** Ground warning that fills up, then calls onDone. */
  telegraph(at: THREE.Vector3, radius: number, delay: number, color = 0xff3b3b, onDone?: () => void) {
    const make = (inner: number, opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(radius * inner, radius, 40),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.copy(at);
      m.position.y += 0.15;
      this.group.add(m);
      return m;
    };
    const mesh = make(0.93, 0.85);
    const fill = make(0, 0.25);
    fill.scale.setScalar(0.05);
    this.rings.push({ mesh, fill, life: delay, max: delay, grow: false, onDone });
  }

  shockwave(at: THREE.Vector3, radius: number, duration: number, color: number) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(at);
    mesh.position.y += 0.4;
    mesh.userData.radius = radius;
    this.group.add(mesh);
    this.rings.push({ mesh, fill: null, life: duration, max: duration, grow: true });
  }

  addTrail(base: THREE.Vector3, tip: THREE.Vector3) {
    this.trail.unshift([base.clone(), tip.clone(), 0.16]);
    if (this.trail.length > 16) this.trail.pop();
  }

  private remove(obj: THREE.Mesh | THREE.Sprite) {
    this.group.remove(obj);
    const material = obj.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.dispose();
    if (obj instanceof THREE.Mesh) obj.geometry.dispose();
  }

  clear() {
    for (const t of this.texts) this.remove(t.sprite);
    for (const r of this.rings) { this.remove(r.mesh); if (r.fill) this.remove(r.fill); }
    this.texts = [];
    this.rings = [];
    this.trail = [];
  }

  update(dt: number) {
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < MAX; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { pos.setXYZ(i, 0, -9999, 0); continue; }
      p.v.y -= p.gravity * dt;
      pos.setXYZ(i, pos.getX(i) + p.v.x * dt, pos.getY(i) + p.v.y * dt, pos.getZ(i) + p.v.z * dt);
    }
    pos.needsUpdate = true;
    this.texts = this.texts.filter((t) => {
      t.life -= dt;
      t.sprite.position.y += dt * 1.3;
      t.sprite.material.opacity = Math.min(1, t.life * 2.5);
      if (t.life > 0) return true;
      this.remove(t.sprite);
      return false;
    });
    const finished: (() => void)[] = [];
    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.max;
      if (r.grow) {
        r.mesh.scale.setScalar(Math.max(0.01, k * r.mesh.userData.radius));
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      } else r.fill!.scale.setScalar(Math.max(0.05, k));
      if (r.life > 0) return true;
      this.remove(r.mesh);
      if (r.fill) this.remove(r.fill);
      if (r.onDone) finished.push(r.onDone);
      return false;
    });
    finished.forEach((f) => f());

    for (const t of this.trail) t[2] -= dt;
    this.trail = this.trail.filter((t) => t[2] > 0);
    const tp = this.trailGeo.attributes.position as THREE.BufferAttribute;
    const tc = this.trailGeo.attributes.color as THREE.BufferAttribute;
    let v = 0;
    for (let i = 0; i + 1 < this.trail.length; i++) {
      const [a, b, la] = this.trail[i], [c, d, lc] = this.trail[i + 1];
      for (const [p, l, edge] of [[a, la, 0.15], [b, la, 1], [c, lc, 0.15], [c, lc, 0.15], [b, la, 1], [d, lc, 1]] as const) {
        const f = (l / 0.16) * edge;
        tp.setXYZ(v, p.x, p.y, p.z);
        tc.setXYZ(v++, f * 0.55, f * 0.85, f);
      }
    }
    this.trailGeo.setDrawRange(0, v);
    tp.needsUpdate = true;
    tc.needsUpdate = true;
  }
}
