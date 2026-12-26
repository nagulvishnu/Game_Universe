import * as THREE from "three";
import { settings } from "../state/settings";

const MAX = 3500;
interface Temp { obj: THREE.Object3D; t: number; life: number; update?: (k: number, dt: number) => void; own: boolean }

export class Fx {
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private max = new Float32Array(MAX);
  private base = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private head = 0;
  private points: THREE.Points;
  private temps: Temp[] = [];
  private numbers: { el: HTMLDivElement; pos: THREE.Vector3; t: number; vx: number }[] = [];
  private pool: HTMLDivElement[] = [];
  private color = new THREE.Color();
  private ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
  private discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  private sphereGeo = new THREE.SphereGeometry(1, 16, 12);
  shake = 0;

  constructor(private scene: THREE.Scene, private layer: HTMLDivElement) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, vertexColors: true,
      vertexShader: "attribute float size; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*420./max(1.,-mv.z); gl_Position=projectionMatrix*mv; }",
      fragmentShader: "varying vec3 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard; float a=1.-d*d; gl_FragColor=vec4(vC*(1.+a*.6), a); }",
    }));
    this.points.frustumCulled = false; scene.add(this.points);
  }

  particle(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number, size: number, grav = 0) {
    const i = this.head; this.head = (this.head + 1) % MAX;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.color.setHex(color); this.col.set([this.color.r, this.color.g, this.color.b], i * 3);
    this.life[i] = this.max[i] = life; this.base[i] = size; this.grav[i] = grav;
  }
  burst(p: THREE.Vector3, color: number, n = 12, speed = 5, life = 0.5, size = 0.3, grav = 6) {
    n = Math.ceil(n * settings.effects);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, b = Math.random() * Math.PI - Math.PI / 2, s = speed * (0.35 + Math.random() * 0.65);
      this.particle(p.x, p.y, p.z, Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s + speed * 0.25, Math.sin(a) * Math.cos(b) * s, color, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), grav);
    }
  }
  /** continuous emission inside a disc */
  field(p: THREE.Vector3, r: number, color: number, n: number, rise: number, life = 0.8, size = 0.3) {
    const count = n * settings.effects;
    for (let i = 0; i < Math.floor(count) + (Math.random() < count % 1 ? 1 : 0); i++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
      this.particle(p.x + Math.cos(a) * d, p.y + 0.2, p.z + Math.sin(a) * d, 0, rise * (0.5 + Math.random()), 0, color, life, size * (0.6 + Math.random() * 0.8), 0);
    }
  }
  private add(obj: THREE.Object3D, life: number, update?: Temp["update"], own = true) {
    this.scene.add(obj); this.temps.push({ obj, t: 0, life, update, own });
    return obj;
  }
  private basic(color: number, opacity = 0.8) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }); }

  ring(p: THREE.Vector3, radius: number, color: number, life = 0.5) {
    const m = new THREE.Mesh(this.ringGeo, this.basic(color, 0.95)); m.position.copy(p); m.position.y += 0.25;
    this.add(m, life, (k) => { m.scale.setScalar(Math.max(0.01, radius * (1 - (1 - k) * (1 - k)))); (m.material as THREE.MeshBasicMaterial).opacity = 1 - k; });
  }
  flashSphere(p: THREE.Vector3, radius: number, color: number, life = 0.35) {
    const peak = radius > 5 ? 0.22 : 0.45; // large flashes stay see-through so telegraphs remain readable
    const m = new THREE.Mesh(this.sphereGeo, this.basic(color, peak)); m.position.copy(p);
    this.add(m, life, (k) => { m.scale.setScalar(Math.max(0.01, radius * (0.35 + k * 0.65))); (m.material as THREE.MeshBasicMaterial).opacity = peak * (1 - k); });
  }
  /** ground warning: circle that fills as the attack charges */
  telegraphCircle(p: THREE.Vector3, radius: number, time: number, color = 0xff3030) {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(this.ringGeo, this.basic(color, 0.9)), fill = new THREE.Mesh(this.discGeo, this.basic(color, 0.25)), base = new THREE.Mesh(this.discGeo, this.basic(color, 0.12));
    outer.scale.setScalar(radius); base.scale.setScalar(radius); g.add(outer, fill, base); g.position.copy(p); g.position.y += 0.3;
    this.add(g, time, (k) => fill.scale.setScalar(Math.max(0.01, radius * k)));
    return g;
  }
  telegraphLine(p: THREE.Vector3, yaw: number, length: number, width: number, time: number, color = 0xff3030) {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(0, 0, length / 2);
    const base = new THREE.Mesh(geo, this.basic(color, 0.18)), fill = new THREE.Mesh(geo.clone(), this.basic(color, 0.35));
    g.add(base, fill); g.position.copy(p); g.position.y += 0.3; g.rotation.y = yaw;
    this.add(g, time, (k) => fill.scale.set(1, 1, Math.max(0.01, k)));
    return g;
  }
  slash(p: THREE.Vector3, yaw: number, arc: number, range: number, color: number, tilt = 0, life = 0.22) {
    const geo = new THREE.RingGeometry(range * 0.45, range, 28, 1, -Math.PI / 2 - arc / 2, arc).rotateX(-Math.PI / 2);
    const col: number[] = [];
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getZ(i)); const f = (r - range * 0.45) / (range * 0.55); col.push(1, 1, 1, f * f); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    const mat = this.basic(color, 0.85); mat.vertexColors = true;
    const m = new THREE.Mesh(geo, mat);
    const g = new THREE.Group(); g.add(m); g.position.copy(p); g.rotation.y = yaw + Math.PI; m.rotation.z = tilt;
    g.rotation.y = yaw; m.scale.z = -1;
    this.add(g, life, (k) => { mat.opacity = 0.85 * (1 - k); m.scale.set(1 + k * 0.15, 1, -(1 + k * 0.15)); });
  }
  lightning(a: THREE.Vector3, b: THREE.Vector3, color = 0xd8c0ff, life = 0.18) {
    const g = new THREE.Group();
    for (let j = 0; j < 2; j++) {
      const pts: THREE.Vector3[] = [];
      const n = 8;
      for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); if (i && i < n) p.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.4)); pts.push(p); }
      const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, j ? 0.04 : 0.11, 4), this.basic(j ? 0xffffff : color, 0.9)));
    }
    this.add(g, life, (k) => g.children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k)));
  }
  beam(a: THREE.Vector3, yaw: number, length: number, width: number, color: number, life = 0.45) {
    const g = new THREE.Group(); g.position.copy(a); g.rotation.y = yaw;
    for (const [r, c, o] of [[width, color, 0.55], [width * 0.45, 0xffffff, 0.9]] as const) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, length / 2), this.basic(c, o)); g.add(m);
    }
    this.add(g, life, (k) => { g.scale.set(1 - k * 0.8, 1 - k * 0.8, 1); g.children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9)); });
  }
  /** generic timed object (dragons, spikes, falling meteors) */
  custom(obj: THREE.Object3D, life: number, update: (k: number, dt: number) => void, own = true) { return this.add(obj, life, update, own); }

  number(pos: THREE.Vector3, text: string, color: string, big = false) {
    if (this.numbers.length > 45) return;
    const el = this.pool.pop() || document.createElement("div");
    el.textContent = text;
    el.style.cssText = `position:absolute;left:0;top:0;font-weight:900;pointer-events:none;white-space:nowrap;color:${color};font-size:${big ? 28 : 17}px;text-shadow:0 2px 3px #000,0 0 2px #000;font-family:Georgia,serif;will-change:transform,opacity`;
    this.layer.appendChild(el);
    this.numbers.push({ el, pos: pos.clone(), t: 0, vx: (Math.random() - 0.5) * 60 });
  }

  update(dt: number, camera: THREE.Camera, w: number, h: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      this.size[i] = this.base[i] * Math.max(0, this.life[i] / this.max[i]);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true;
    for (let i = this.temps.length - 1; i >= 0; i--) {
      const t = this.temps[i]; t.t += dt;
      if (t.t >= t.life) { this.remove(t); this.temps.splice(i, 1); }
      else t.update?.(t.t / t.life, dt);
    }
    const v = new THREE.Vector3();
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i]; n.t += dt;
      if (n.t > 0.9) { n.el.remove(); this.pool.push(n.el); this.numbers.splice(i, 1); continue; }
      v.copy(n.pos); v.y += n.t * 1.6; v.project(camera);
      const vis = v.z < 1;
      n.el.style.opacity = vis ? String(Math.min(1, (0.9 - n.t) * 3)) : "0";
      n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w + n.vx * n.t}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.15 - n.t) * 4})`;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }
  private remove(t: Temp) {
    this.scene.remove(t.obj);
    if (t.own) t.obj.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        if (o.geometry !== this.ringGeo && o.geometry !== this.discGeo && o.geometry !== this.sphereGeo && !o.userData.shared) o.geometry.dispose();
        if (!o.userData.shared) (o.material as THREE.Material).dispose();
      }
    });
  }
  clear() {
    this.temps.forEach((t) => this.remove(t)); this.temps = [];
    this.life.fill(0);
    this.numbers.forEach((n) => n.el.remove()); this.numbers = [];
  }
}
