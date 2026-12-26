import * as THREE from "three";

const MAX = 2400;

interface Ring {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  from: number;
  to: number;
}
interface Temp {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  update?: (k: number, dt: number) => void;
  dispose?: () => void;
}
interface Label {
  sprite: THREE.Sprite;
  t: number;
  vx: number;
}

/** Pooled particles, rings, trails, arcs, telegraphs and damage numbers. */
export class Effects {
  group = new THREE.Group();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private baseSize = new Float32Array(MAX);
  private cursor = 0;
  private points: THREE.Points;
  private rings: Ring[] = [];
  private temps: Temp[] = [];
  private labels: Label[] = [];
  private labelCache = new Map<string, THREE.SpriteMaterial>();
  private ringGeo = new THREE.RingGeometry(0.86, 1, 48);
  private discGeo = new THREE.CircleGeometry(1, 40);
  private planeGeo = new THREE.PlaneGeometry(1, 1);
  private cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
  particleScale = 1;
  shake = 0;
  // weapon trail
  private trailGeo = new THREE.BufferGeometry();
  private trailPts: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = [];
  private trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  private trailColor = new THREE.Color("#4ff2ff");

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("size", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      vertexShader: `attribute float size; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*(320.0/-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vC*1.25, smoothstep(0.5,0.0,d)); }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    const trail = new THREE.Mesh(this.trailGeo, this.trailMat);
    trail.frustumCulled = false;
    this.group.add(trail);
  }

  private c = new THREE.Color();
  burst(p: THREE.Vector3, color: string, count: number, speed = 6, life = 0.5, size = 0.14, gravity = 9, up = 1) {
    this.c.set(color);
    const n = Math.ceil(count * this.particleScale);
    for (let i = 0; i < n; i++) {
      const k = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const r = Math.sqrt(1 - u * u);
      const sp = speed * (0.3 + Math.random() * 0.7);
      this.pos.set([p.x, p.y, p.z], k * 3);
      this.vel.set([Math.cos(a) * r * sp, u * sp + up * speed * 0.2, Math.sin(a) * r * sp], k * 3);
      this.col.set([this.c.r, this.c.g, this.c.b], k * 3);
      this.life[k] = this.maxLife[k] = life * (0.5 + Math.random() * 0.7);
      this.baseSize[k] = size * (0.6 + Math.random() * 0.8);
      this.grav[k] = gravity;
    }
  }

  ring(p: THREE.Vector3, color: string, from: number, to: number, dur = 0.4, vertical = false) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.position.copy(p);
    if (!vertical) m.rotation.x = -Math.PI / 2;
    m.scale.setScalar(from);
    this.group.add(m);
    this.rings.push({ mesh: m, t: 0, dur, from, to });
  }

  private add(obj: THREE.Object3D, dur: number, update?: (k: number, dt: number) => void) {
    this.group.add(obj);
    const t: Temp = {
      obj, t: 0, dur, update,
      dispose: () => {
        obj.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.Material | undefined;
          m?.dispose();
          if (o instanceof THREE.Line) o.geometry.dispose();
        });
      },
    };
    this.temps.push(t);
    return t;
  }

  private mat(color: string, opacity: number, intensity = 1.6) {
    return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  }

  /** Ground warning that fills up over `dur` seconds. */
  telegraphCircle(x: number, y: number, z: number, radius: number, dur: number, color = "#ff2b4a") {
    const g = new THREE.Group();
    g.position.set(x, y + 0.08, z);
    const outer = new THREE.Mesh(this.ringGeo, this.mat(color, 0.9));
    const fill = new THREE.Mesh(this.discGeo, this.mat(color, 0.25, 1));
    outer.rotation.x = fill.rotation.x = -Math.PI / 2;
    outer.scale.setScalar(radius);
    g.add(outer, fill);
    return this.add(g, dur, (k) => fill.scale.setScalar(Math.max(0.01, radius * k)));
  }

  telegraphLine(x: number, y: number, z: number, angle: number, length: number, width: number, dur: number, color = "#ff2b4a") {
    const g = new THREE.Group();
    g.position.set(x, y + 0.09, z);
    g.rotation.y = angle;
    const mk = (op: number) => {
      const m = new THREE.Mesh(this.planeGeo, this.mat(color, op, 1));
      m.rotation.x = -Math.PI / 2;
      m.position.z = length / 2;
      m.scale.set(width, length, 1);
      g.add(m);
      return m;
    };
    mk(0.18);
    const fill = mk(0.35);
    return this.add(g, dur, (k) => {
      fill.scale.y = length * k;
      fill.position.z = (length * k) / 2;
    });
  }

  beam(a: THREE.Vector3, b: THREE.Vector3, color: string, width: number, dur = 0.2) {
    const m = new THREE.Mesh(this.cylGeo, this.mat(color, 0.9, 3));
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const d = b.clone().sub(a);
    const len = d.length() || 0.01;
    m.position.copy(mid);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.scale.set(width, len, width);
    this.add(m, dur, (k) => {
      m.scale.x = m.scale.z = width * (1 - k);
    });
  }

  lightning(a: THREE.Vector3, b: THREE.Vector3, color = "#8ff6ff") {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const p = a.clone().lerp(b, i / 8);
      if (i > 0 && i < 8) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8));
      pts.push(p);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), toneMapped: false }));
    this.add(line, 0.14);
  }

  /** Translucent sphere used for barriers, time fields and singularities. */
  dome(p: THREE.Vector3, color: string, radius: number, dur: number, follow?: () => THREE.Vector3, opacity = 0.14) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), this.mat(color, opacity, 1.4));
    const wire = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5), wireframe: true, transparent: true, opacity: opacity * 1.6, toneMapped: false }));
    m.add(wire);
    m.position.copy(p);
    const t = this.add(m, dur, (k, dt) => {
      m.rotation.y += dt;
      m.scale.setScalar(radius * Math.min(1, k * dur * 6));
      if (follow) m.position.copy(follow());
    });
    const d = t.dispose!;
    t.dispose = () => {
      d();
      m.geometry.dispose();
    };
    return t;
  }

  /** Fading copy of a character for dash afterimages. */
  afterimage(src: THREE.Object3D, color: string) {
    src.updateMatrixWorld(true);
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.4), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m.material as THREE.Material).side === THREE.BackSide) return;
      const c = new THREE.Mesh(m.geometry, mat);
      c.matrixAutoUpdate = false;
      c.matrix.copy(m.matrixWorld);
      g.add(c);
    });
    this.add(g, 0.35, (k) => (mat.opacity = 0.45 * (1 - k)));
  }

  remove(t: { t: number; dur: number }) {
    t.t = t.dur;
  }

  text(p: THREE.Vector3, str: string, color = "#ffffff", scale = 1) {
    const key = `${str}|${color}`;
    let m = this.labelCache.get(key);
    if (!m) {
      if (this.labelCache.size > 250) {
        this.labelCache.forEach((v) => {
          v.map?.dispose();
          v.dispose();
        });
        this.labelCache.clear();
      }
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 64;
      const g = c.getContext("2d")!;
      g.font = "900 italic 42px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineWidth = 7;
      g.strokeStyle = "rgba(8,4,20,0.9)";
      g.strokeText(str, 128, 34);
      g.fillStyle = color;
      g.fillText(str, 128, 34);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      m = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
      this.labelCache.set(key, m);
    }
    if (this.labels.length > 40) this.group.remove(this.labels.shift()!.sprite);
    const s = new THREE.Sprite(m);
    s.position.copy(p);
    s.position.x += (Math.random() - 0.5) * 0.6;
    s.scale.set(2.4 * scale, 0.6 * scale, 1);
    s.renderOrder = 10;
    this.group.add(s);
    this.labels.push({ sprite: s, t: 0, vx: (Math.random() - 0.5) * 0.8 });
  }

  trail(base: THREE.Vector3, tip: THREE.Vector3, color: string) {
    this.trailColor.set(color);
    this.trailPts.push({ a: base.clone(), b: tip.clone(), t: 0 });
    if (this.trailPts.length > 28) this.trailPts.shift();
  }

  addShake(v: number) {
    this.shake = Math.min(1.2, this.shake + v);
  }

  update(dt: number) {
    for (let k = 0; k < MAX; k++) {
      if (this.life[k] <= 0) {
        this.size[k] = 0;
        continue;
      }
      this.life[k] -= dt;
      const i = k * 3;
      this.vel[i + 1] -= this.grav[k] * dt;
      this.pos[i] += this.vel[i] * dt;
      this.pos[i + 1] += this.vel[i + 1] * dt;
      this.pos[i + 2] += this.vel[i + 2] * dt;
      this.size[k] = this.baseSize[k] * Math.max(0, this.life[k] / this.maxLife[k]);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.size.needsUpdate = true;

    this.rings = this.rings.filter((r) => {
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * (1 - Math.pow(1 - k, 3)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      if (k >= 1) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        return false;
      }
      return true;
    });
    this.temps = this.temps.filter((t) => {
      t.t += dt;
      t.update?.(Math.min(1, t.t / t.dur), dt);
      if (t.t >= t.dur) {
        this.group.remove(t.obj);
        t.dispose?.();
        return false;
      }
      return true;
    });
    this.labels = this.labels.filter((l) => {
      l.t += dt;
      l.sprite.position.y += dt * (2.2 - l.t * 2);
      l.sprite.position.x += l.vx * dt;
      if (l.t > 0.8) {
        this.group.remove(l.sprite);
        return false;
      }
      return true;
    });

    this.trailPts.forEach((p) => (p.t += dt));
    this.trailPts = this.trailPts.filter((p) => p.t < 0.16);
    const verts: number[] = [];
    const cols: number[] = [];
    for (let i = 1; i < this.trailPts.length; i++) {
      const p = this.trailPts[i - 1];
      const q = this.trailPts[i];
      const fp = Math.max(0, 1 - p.t / 0.16) * 1.6;
      const fq = Math.max(0, 1 - q.t / 0.16) * 1.6;
      const c = this.trailColor;
      const push = (v: THREE.Vector3, f: number) => {
        verts.push(v.x, v.y, v.z);
        cols.push(c.r * f, c.g * f, c.b * f);
      };
      push(p.a, fp * 0.2); push(p.b, fp); push(q.b, fq);
      push(p.a, fp * 0.2); push(q.b, fq); push(q.a, fq * 0.2);
    }
    this.trailGeo.dispose();
    this.trailGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    this.trailGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    this.shake = Math.max(0, this.shake - dt * 2.8);
  }

  dispose() {
    this.temps.forEach((t) => t.dispose?.());
    this.labelCache.forEach((v) => {
      v.map?.dispose();
      v.dispose();
    });
    this.points.geometry.dispose();
    this.trailGeo.dispose();
    [this.ringGeo, this.discGeo, this.planeGeo, this.cylGeo].forEach((g) => g.dispose());
  }
}
