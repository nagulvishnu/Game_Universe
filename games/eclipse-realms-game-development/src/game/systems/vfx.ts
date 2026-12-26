import * as THREE from 'three';

const MAX_P = 2600;

interface Ring { mesh: THREE.Mesh; t: number; dur: number; from: number; to: number }
interface Num { el: HTMLDivElement; pos: THREE.Vector3; t: number; life: number }

/** Pooled particles, shockwaves, slash arcs, weapon trails, pillars and floating damage numbers. */
export class VFX {
  group = new THREE.Group();
  private pos = new Float32Array(MAX_P * 3);
  private col = new Float32Array(MAX_P * 3);
  private size = new Float32Array(MAX_P);
  private vel = new Float32Array(MAX_P * 3);
  private life = new Float32Array(MAX_P);
  private max = new Float32Array(MAX_P);
  private base = new Float32Array(MAX_P);
  private grav = new Float32Array(MAX_P);
  private next = 0;
  private points: THREE.Points;
  private rings: Ring[] = [];
  private arcs: Ring[] = [];
  private pillars: Ring[] = [];
  private nums: Num[] = [];
  private numNext = 0;
  private trail: THREE.Mesh;
  private trailPts: [THREE.Vector3, THREE.Vector3][] = [];
  density = 1;
  showNumbers = true;

  constructor(overlay: HTMLElement) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float size; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*320.0/max(1.0,-mv.z), 90.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vC, smoothstep(0.5,0.05,d)); }',
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.group.add(this.points);

    const mkMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const ringGeo = new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) this.rings.push(this.pooled(ringGeo, mkMat()));
    const arcGeo = new THREE.RingGeometry(0.62, 1, 32, 1, -Math.PI / 2 - 1.2, 2.4).rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) this.arcs.push(this.pooled(arcGeo, mkMat()));
    const pilGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, 0.5, 0);
    for (let i = 0; i < 20; i++) this.pillars.push(this.pooled(pilGeo, mkMat()));

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.trail = new THREE.Mesh(tg, mkMat());
    (this.trail.material as THREE.MeshBasicMaterial).opacity = 0.5;
    this.trail.frustumCulled = false;
    this.group.add(this.trail);

    for (let i = 0; i < 48; i++) {
      const el = document.createElement('div');
      el.className = 'dmg-num';
      el.style.display = 'none';
      overlay.appendChild(el);
      this.nums.push({ el, pos: new THREE.Vector3(), t: 1, life: 1 });
    }
  }

  private pooled(geo: THREE.BufferGeometry, mat: THREE.Material): Ring {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, t: 0, dur: 0, from: 0, to: 0 };
  }

  private take(pool: Ring[]) {
    return pool.find((r) => !r.mesh.visible) ?? pool.reduce((a, b) => (a.t / a.dur > b.t / b.dur ? a : b));
  }

  burst(p: THREE.Vector3, color: number, count: number, speed = 6, size = 0.35, life = 0.6, gravity = -9, spread = 0.3) {
    const c = new THREE.Color(color);
    const n = Math.ceil(count * this.density);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_P;
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.7), r = Math.sqrt(1 - u * u);
      this.pos.set([p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * spread, p.z + (Math.random() - 0.5) * spread], i * 3);
      this.vel.set([Math.cos(a) * r * s, u * s * 0.7 + speed * 0.2, Math.sin(a) * r * s], i * 3);
      const white = Math.random() * 0.35;
      this.col.set([c.r + white, c.g + white, c.b + white], i * 3);
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.6);
      this.base[i] = size * (0.5 + Math.random());
      this.grav[i] = gravity;
    }
  }

  ring(p: THREE.Vector3, color: number, from: number, to: number, dur = 0.45) {
    const r = this.take(this.rings);
    r.mesh.visible = true;
    r.mesh.position.set(p.x, p.y + 0.15, p.z);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0; r.dur = dur; r.from = from; r.to = to;
    r.mesh.scale.setScalar(from);
  }

  arc(p: THREE.Vector3, yaw: number, color: number, radius: number, tilt = 0, dur = 0.22) {
    const r = this.take(this.arcs);
    r.mesh.visible = true;
    r.mesh.position.set(p.x, p.y + 1.1, p.z);
    r.mesh.rotation.set(0, yaw, tilt, 'YXZ');
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0; r.dur = dur; r.from = radius * 0.7; r.to = radius;
    r.mesh.scale.setScalar(r.from);
  }

  pillar(p: THREE.Vector3, color: number, radius: number, height: number, dur = 0.5) {
    const r = this.take(this.pillars);
    r.mesh.visible = true;
    r.mesh.position.copy(p);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0; r.dur = dur; r.from = radius; r.to = height;
    r.mesh.scale.set(radius, height, radius);
  }

  lightningLine(a: THREE.Vector3, b: THREE.Vector3, color = 0xd5b8ff) {
    const p = new THREE.Vector3();
    const n = Math.max(6, Math.floor(a.distanceTo(b) * 2.5));
    for (let i = 0; i <= n; i++) {
      p.copy(a).lerp(b, i / n);
      p.x += (Math.random() - 0.5) * 0.5; p.y += (Math.random() - 0.5) * 0.5; p.z += (Math.random() - 0.5) * 0.5;
      this.burst(p, color, 1, 0.4, 0.45, 0.22, 0, 0.05);
    }
  }

  trailPoint(base: THREE.Vector3 | null, tip?: THREE.Vector3, color?: number) {
    if (!base || !tip) { this.trailPts.shift(); this.trailPts.shift(); }
    else {
      this.trailPts.push([base.clone(), tip.clone()]);
      if (this.trailPts.length > 12) this.trailPts.shift();
      (this.trail.material as THREE.MeshBasicMaterial).color.set(color!);
    }
    const attr = this.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    let k = 0;
    for (let i = 0; i < this.trailPts.length - 1; i++) {
      const [a, b] = this.trailPts[i], [c, d] = this.trailPts[i + 1];
      for (const v of [a, b, c, b, d, c]) { arr[k++] = v.x; arr[k++] = v.y; arr[k++] = v.z; }
    }
    this.trail.geometry.setDrawRange(0, k / 3);
    attr.needsUpdate = true;
  }

  number(p: THREE.Vector3, text: string, color: string, scale = 1) {
    if (!this.showNumbers) return;
    const n = this.nums[this.numNext];
    this.numNext = (this.numNext + 1) % this.nums.length;
    n.pos.set(p.x + (Math.random() - 0.5) * 0.8, p.y + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.8);
    n.t = 0;
    n.life = scale > 1.2 ? 1.1 : 0.8;
    n.el.textContent = text;
    n.el.style.color = color;
    n.el.style.fontSize = `${Math.round(18 * scale)}px`;
  }

  update(dt: number, camera: THREE.Camera, w: number, h: number) {
    for (let i = 0; i < MAX_P; i++) {
      if (this.life[i] <= 0) { this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k + 1] += this.grav[i] * dt;
      const drag = 1 - dt * 2;
      this.vel[k] *= drag; this.vel[k + 2] *= drag;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] = this.base[i] * Math.max(0, this.life[i] / this.max[i]);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true;
    for (const [pool, kind] of [[this.rings, 0], [this.arcs, 1], [this.pillars, 2]] as const) {
      for (const r of pool) {
        if (!r.mesh.visible) continue;
        r.t += dt;
        const q = r.t / r.dur;
        if (q >= 1) { r.mesh.visible = false; continue; }
        const m = r.mesh.material as THREE.MeshBasicMaterial;
        m.opacity = (1 - q) * (kind === 2 ? 0.26 : 0.7);
        if (kind === 2) r.mesh.scale.set(r.from * (1 - q * 0.6), r.to, r.from * (1 - q * 0.6));
        else r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - (1 - q) * (1 - q)));
      }
    }
    const v = new THREE.Vector3();
    for (const n of this.nums) {
      if (n.t >= n.life) { if (n.el.style.display !== 'none') n.el.style.display = 'none'; continue; }
      n.t += dt;
      n.pos.y += dt * 1.3;
      v.copy(n.pos).project(camera);
      if (v.z > 1) { n.el.style.display = 'none'; continue; }
      n.el.style.display = 'block';
      n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.15 - n.t) * 4})`;
      n.el.style.opacity = String(Math.min(1, (n.life - n.t) * 3));
    }
  }

  clearNumbers() { this.nums.forEach((n) => { n.t = n.life; n.el.style.display = 'none'; }); }

  dispose() {
    this.nums.forEach((n) => n.el.remove());
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    this.group.removeFromParent();
  }
}
