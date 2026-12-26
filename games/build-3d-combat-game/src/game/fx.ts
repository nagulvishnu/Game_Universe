import * as THREE from 'three';

/* ------------------------------------------------------------------ particles */

const P_VERT = /* glsl */ `
attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iColor; attribute vec2 iSize;
varying vec2 vUv; varying vec4 vColor;
void main(){
  vUv = position.xy * 2.0; vColor = iColor;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 p = position.xy * iSize.x;
  if (iSize.y > 0.0) {
    vec3 v = mat3(modelViewMatrix) * iVel;
    float sp = length(v.xy);
    vec2 d = sp > 0.001 ? v.xy / sp : vec2(1.0, 0.0);
    float len = iSize.x + sp * iSize.y;
    p = d * position.x * len + vec2(-d.y, d.x) * position.y * iSize.x * 0.45;
  }
  mv.xy += p;
  gl_Position = projectionMatrix * mv;
}`;
const P_FRAG = /* glsl */ `
uniform float uBoost;
varying vec2 vUv; varying vec4 vColor;
void main(){
  float d = length(vUv);
  float a = smoothstep(1.0, 0.15, d);
  if (a <= 0.003) discard;
  float core = smoothstep(0.55, 0.0, d);
  gl_FragColor = vec4(vColor.rgb * uBoost + core * 0.25 * (uBoost - 1.0), a * vColor.a);
}`;

export interface Emit {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  color: THREE.Color;
  size: number;
  life: number;
  gravity?: number;
  drag?: number;
  stretch?: number;
  grow?: number;
  alpha?: number;
}

class ParticlePool {
  mesh: THREE.Mesh;
  private geo: THREE.InstancedBufferGeometry;
  private n = 0;
  private cap: number;
  private pos: THREE.InstancedBufferAttribute;
  private vel: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  private siz: THREE.InstancedBufferAttribute;
  private data: Float32Array; // life, max, gravity, drag, size, stretch, grow, alpha

  constructor(cap: number, additive: boolean) {
    this.cap = cap;
    const plane = new THREE.PlaneGeometry(1, 1);
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.index = plane.index;
    this.geo.setAttribute('position', plane.getAttribute('position'));
    const mk = (size: number) => {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size);
      at.setUsage(THREE.DynamicDrawUsage);
      return at;
    };
    this.pos = mk(3); this.vel = mk(3); this.col = mk(4); this.siz = mk(2);
    this.geo.setAttribute('iPos', this.pos);
    this.geo.setAttribute('iVel', this.vel);
    this.geo.setAttribute('iColor', this.col);
    this.geo.setAttribute('iSize', this.siz);
    this.geo.instanceCount = 0;
    this.data = new Float32Array(cap * 8);
    const mat = new THREE.ShaderMaterial({
      vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false,
      uniforms: { uBoost: { value: additive ? 1.35 : 1 } },
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 11 : 9;
  }

  emit(e: Emit) {
    const i = this.n < this.cap ? this.n++ : (Math.random() * this.cap) | 0;
    this.pos.setXYZ(i, e.x, e.y, e.z);
    this.vel.setXYZ(i, e.vx ?? 0, e.vy ?? 0, e.vz ?? 0);
    this.col.setXYZW(i, e.color.r, e.color.g, e.color.b, e.alpha ?? 1);
    this.siz.setXY(i, e.size, e.stretch ?? 0);
    this.data.set([e.life, e.life, e.gravity ?? 0, e.drag ?? 0, e.size, e.stretch ?? 0, e.grow ?? 0, e.alpha ?? 1], i * 8);
  }

  private move(from: number, to: number) {
    const a = [this.pos, this.vel, this.col, this.siz];
    for (const at of a) {
      const s = at.itemSize;
      const arr = at.array as Float32Array;
      for (let k = 0; k < s; k++) arr[to * s + k] = arr[from * s + k];
    }
    this.data.copyWithin(to * 8, from * 8, from * 8 + 8);
  }

  update(dt: number) {
    const p = this.pos.array as Float32Array;
    const v = this.vel.array as Float32Array;
    const c = this.col.array as Float32Array;
    const s = this.siz.array as Float32Array;
    const d = this.data;
    for (let i = 0; i < this.n; i++) {
      const o = i * 8;
      d[o] -= dt;
      if (d[o] <= 0) {
        this.n--;
        if (i < this.n) {
          this.move(this.n, i);
          i--;
        }
        continue;
      }
      const k = Math.max(0, 1 - d[o + 3] * dt);
      v[i * 3] *= k;
      v[i * 3 + 1] = v[i * 3 + 1] * k - d[o + 2] * dt;
      v[i * 3 + 2] *= k;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
      if (p[i * 3 + 1] < 0.03 && d[o + 2] > 0) {
        p[i * 3 + 1] = 0.03;
        v[i * 3 + 1] *= -0.35;
      }
      const t = d[o] / d[o + 1];
      c[i * 4 + 3] = d[o + 7] * Math.min(1, t * 1.8);
      s[i * 2] = d[o + 4] * (d[o + 6] ? 1 + d[o + 6] * (1 - t) : 0.35 + 0.65 * t);
    }
    this.geo.instanceCount = this.n;
    for (const at of [this.pos, this.vel, this.col, this.siz]) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, this.n * at.itemSize);
      at.needsUpdate = true;
    }
  }

  clear() {
    this.n = 0;
    this.geo.instanceCount = 0;
  }
}

/* ------------------------------------------------------------------ shaders */

const UV_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main(){
  vUv = uv;
  vN = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const NOISE = /* glsl */ `
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
`;

const ARC_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uT; uniform float uDir;
varying vec2 vUv;
${NOISE}
void main(){
  float x = uDir > 0.0 ? vUv.x : 1.0 - vUv.x;
  float head = min(1.0, uT * 2.6);
  float behind = head - x;
  if (behind < 0.0) discard;
  float trail = smoothstep(0.75, 0.0, behind);
  float edge = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.93, vUv.y);
  float tip = smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.9, x);
  float streak = 0.7 + 0.3 * vn(vec2(vUv.y * 26.0, x * 3.0 - uT * 4.0));
  float fade = 1.0 - smoothstep(0.45, 1.0, uT);
  float a = trail * edge * tip * streak * fade;
  vec3 col = mix(uColor, vec3(1.0), smoothstep(0.78, 0.96, vUv.y) * trail);
  gl_FragColor = vec4(col * 1.6, a);
}`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uT;
varying vec2 vUv;
${NOISE}
void main(){
  float a = smoothstep(0.0, 0.75, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
  a *= (1.0 - uT) * (0.65 + 0.35*vn(vec2(vUv.x*60.0, uT*8.0)));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), pow(vUv.y,6.0)*0.4) * 1.3, a * 0.85);
}`;

const DOME_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uT;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
${NOISE}
void main(){
  float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 1.6);
  float n = vn(vUv * vec2(26.0, 14.0) + vec2(uT * 6.0, -uT * 3.0));
  float a = (fr * fr * 0.85 + n * n * n * 0.08) * (1.0 - uT) * (1.0 - uT);
  gl_FragColor = vec4(uColor * 1.15, a * 0.8);
}`;

const PILLAR_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uT; uniform float uTime;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
${NOISE}
void main(){
  float n = vn(vec2(vUv.x * 22.0, vUv.y * 5.0 - uTime * 9.0));
  float n2 = vn(vec2(vUv.x * 44.0, vUv.y * 11.0 - uTime * 15.0));
  float tongues = smoothstep(vUv.y * 0.9, vUv.y * 0.9 + 0.45, n * 0.7 + n2 * 0.45);
  float soft = pow(abs(dot(normalize(vN), normalize(vView))), 0.8);
  float a = (1.0 - vUv.y) * tongues * soft * smoothstep(0.0, 0.08, uT) * (1.0 - smoothstep(0.5, 1.0, uT));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), (1.0-vUv.y)*0.2) * 1.5, a);
}`;

const TELE_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uT; uniform float uShape; uniform float uArc; uniform float uTime;
varying vec2 vUv;
void main(){
  float a = 0.0;
  if (uShape < 1.5) {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;
    if (uShape > 0.5) { float ang = abs(atan(p.x, -p.y)); if (ang > uArc * 0.5) discard; }
    a = 0.14 + smoothstep(0.91, 0.97, d) * 0.75;
    a += (1.0 - step(uT, d)) * 0.28;
    a += smoothstep(0.05, 0.0, abs(d - uT)) * 0.6;
  } else {
    float ex = abs(vUv.x - 0.5) * 2.0;
    a = 0.16 + smoothstep(0.82, 0.95, ex) * 0.6 + step(vUv.y, uT) * 0.28;
  }
  a *= 0.82 + 0.18 * sin(uTime * 14.0);
  gl_FragColor = vec4(uColor * 1.5, a);
}`;

function fxMat(frag: string, color: THREE.ColorRepresentation, extra: Record<string, THREE.IUniform> = {}, additive = true) {
  return new THREE.ShaderMaterial({
    vertexShader: UV_VERT, fragmentShader: frag,
    uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 }, ...extra },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/** Flat annular sector in the XZ plane, centred on +Z. uv.x = angle, uv.y = radius */
function sectorGeo(inner: number, arc: number, segs = 48) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = -arc / 2 + arc * u;
    for (let j = 0; j < 2; j++) {
      const r = j ? 1 : inner;
      pos.push(Math.sin(ang) * r, 0, Math.cos(ang) * r);
      uv.push(u, j);
    }
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

function crackTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(128, 128, 4, 128, 128, 100);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(8,4,12,0.95)';
  g.lineCap = 'round';
  const branch = (x: number, y: number, ang: number, len: number, w: number) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    for (let i = 0; i < 5; i++) {
      ang += (Math.random() - 0.5) * 0.9;
      x += Math.cos(ang) * len / 5;
      y += Math.sin(ang) * len / 5;
      g.lineTo(x, y);
      if (w > 2 && Math.random() < 0.3) {
        g.stroke();
        branch(x, y, ang + (Math.random() - 0.5) * 2, len * 0.4, w * 0.5);
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
      }
    }
    g.stroke();
  };
  for (let i = 0; i < 9; i++) branch(128, 128, (i / 9) * Math.PI * 2 + Math.random() * 0.4, 75 + Math.random() * 45, 6);
  return new THREE.CanvasTexture(c);
}

interface Fx {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  tick: (k: number, t: number, dt: number) => void;
  dispose?: () => void;
}

export interface Telegraph {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  dead: boolean;
}

/* ------------------------------------------------------------------ weapon trail */

const TRAIL_N = 22;
export class Trail {
  mesh: THREE.Mesh;
  private pts: { a: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  private posAttr: THREE.BufferAttribute;
  private alpha: THREE.BufferAttribute;
  life = 0.16;

  constructor() {
    this.posAttr = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 4 * 2 * 3), 3);
    this.alpha = new THREE.BufferAttribute(new Float32Array(TRAIL_N * 4 * 2 * 2), 2);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.alpha.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posAttr);
    this.geo.setAttribute('aUv', this.alpha);
    const idx: number[] = [];
    for (let i = 0; i < TRAIL_N * 4 - 1; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0x48b8ff) } },
      vertexShader: `attribute vec2 aUv; varying vec2 vUv; void main(){ vUv=aUv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uColor; varying vec2 vUv; void main(){ float a = vUv.x * smoothstep(0.0,0.9,vUv.y); gl_FragColor = vec4(mix(uColor, vec3(1.0), pow(vUv.y,4.0)*vUv.x)*2.0, a*0.85); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.geo.setDrawRange(0, 0);
  }

  setColor(c: number) {
    (this.mat.uniforms.uColor.value as THREE.Color).setHex(c);
  }

  update(dt: number, active: boolean, base: THREE.Vector3, tip: THREE.Vector3) {
    for (const p of this.pts) p.age += dt;
    if (active) {
      this.pts.unshift({ a: base.clone(), b: tip.clone(), age: 0 });
      if (this.pts.length > TRAIL_N) this.pts.pop();
    }
    while (this.pts.length && this.pts[this.pts.length - 1].age > this.life) this.pts.pop();
    const n = this.pts.length;
    if (n < 2) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    const pa = this.posAttr.array as Float32Array;
    const ua = this.alpha.array as Float32Array;
    let v = 0;
    const SUB = 4;
    const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
      0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    for (let i = 0; i < n - 1; i++) {
      const p0 = this.pts[Math.max(0, i - 1)], p1 = this.pts[i], p2 = this.pts[i + 1], p3 = this.pts[Math.min(n - 1, i + 2)];
      for (let s = 0; s < SUB; s++) {
        const t = s / SUB;
        const age = p1.age + (p2.age - p1.age) * t;
        const al = Math.max(0, 1 - age / this.life);
        for (const [key, side] of [['a', 0], ['b', 1]] as const) {
          pa[v * 3] = cr(p0[key].x, p1[key].x, p2[key].x, p3[key].x, t);
          pa[v * 3 + 1] = cr(p0[key].y, p1[key].y, p2[key].y, p3[key].y, t);
          pa[v * 3 + 2] = cr(p0[key].z, p1[key].z, p2[key].z, p3[key].z, t);
          ua[v * 2] = al;
          ua[v * 2 + 1] = side;
          v++;
        }
      }
    }
    this.geo.setDrawRange(0, Math.max(0, (v / 2 - 1) * 6));
    this.posAttr.needsUpdate = true;
    this.alpha.needsUpdate = true;
  }

  clear() {
    this.pts.length = 0;
    this.geo.setDrawRange(0, 0);
  }
}

/* ------------------------------------------------------------------ manager */

export class FX {
  group = new THREE.Group();
  private add: ParticlePool;
  private norm: ParticlePool;
  private list: Fx[] = [];
  private teles: Telegraph[] = [];
  private lights: { l: THREE.PointLight; t: number; dur: number; i: number }[] = [];
  private ringGeo = sectorGeo(0.72, Math.PI * 2, 72);
  private arcGeos = new Map<string, THREE.BufferGeometry>();
  private domeGeo = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  private orbGeo = new THREE.SphereGeometry(1, 24, 16);
  private pillarGeo = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
  private planeGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private crackTex = crackTexture();
  private time = 0;
  /** particle count multiplier from quality settings */
  density = 1;

  constructor() {
    this.add = new ParticlePool(5000, true);
    this.norm = new ParticlePool(1200, false);
    this.group.add(this.add.mesh, this.norm.mesh);
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 18, 1.6);
      l.position.set(0, -10, 0);
      this.lights.push({ l, t: 0, dur: 1, i: 0 });
      this.group.add(l);
    }
  }

  emit(e: Emit) { this.add.emit(e); }
  smoke(e: Emit) { this.norm.emit(e); }

  private tmp = new THREE.Color();

  burst(p: THREE.Vector3, color: number, count: number, speed: number, opts: { size?: number; life?: number; gravity?: number; stretch?: number; up?: number; spread?: number; drag?: number } = {}) {
    const n = Math.max(1, Math.round(count * this.density));
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const s = speed * (0.35 + Math.random() * 0.75);
      const sp = opts.spread ?? 0.1;
      this.add.emit({
        x: p.x + (Math.random() - 0.5) * sp, y: p.y + (Math.random() - 0.5) * sp, z: p.z + (Math.random() - 0.5) * sp,
        vx: r * Math.cos(th) * s, vy: u * s + (opts.up ?? 0), vz: r * Math.sin(th) * s,
        color: c, size: (opts.size ?? 0.2) * (0.6 + Math.random() * 0.8),
        life: (opts.life ?? 0.4) * (0.6 + Math.random() * 0.8),
        gravity: opts.gravity ?? 0, stretch: opts.stretch ?? 0, drag: opts.drag ?? 3,
      });
    }
  }

  sparks(p: THREE.Vector3, color: number, count: number, power = 1) {
    this.burst(p, color, count, 14 * power, { size: 0.09, life: 0.32, gravity: 18, stretch: 0.045, drag: 2.5 });
    this.burst(p, 0xffffff, count * 0.35, 9 * power, { size: 0.07, life: 0.22, stretch: 0.05 });
    this.flash(p, color, 0.9 * power, 0.12);
  }

  dust(p: THREE.Vector3, count: number, radius: number, color = 0x8a7a92) {
    const n = Math.round(count * this.density);
    this.tmp.setHex(color);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * radius * 0.6;
      const s = 1 + Math.random() * radius * 1.4;
      this.norm.emit({
        x: p.x + Math.cos(a) * r, y: 0.15 + Math.random() * 0.2, z: p.z + Math.sin(a) * r,
        vx: Math.cos(a) * s, vy: 0.4 + Math.random() * 1.4, vz: Math.sin(a) * s,
        color: this.tmp.clone(), size: 0.35 + Math.random() * 0.45, life: 0.5 + Math.random() * 0.5, drag: 3.5, grow: 2, alpha: 0.4,
      });
    }
  }

  /** central "impact star" */
  flash(p: THREE.Vector3, color: number, size: number, life: number) {
    this.tmp.setHex(color);
    this.add.emit({ x: p.x, y: p.y, z: p.z, color: this.tmp, size: size * 1.2, life, alpha: 0.8 });
  }

  light(p: THREE.Vector3, color: number, intensity: number, dur: number) {
    let best = this.lights[0];
    for (const l of this.lights) if (l.dur - l.t < best.dur - best.t) best = l;
    best.l.position.set(p.x, p.y + 1, p.z);
    best.l.color.setHex(color);
    best.t = 0;
    best.dur = dur;
    best.i = intensity;
  }

  private push(obj: THREE.Object3D, dur: number, tick: Fx['tick'], dispose?: () => void) {
    this.group.add(obj);
    obj.renderOrder = 10;
    const fx: Fx = { obj, dur, t: 0, tick, dispose };
    tick(0, 0, 0);
    this.list.push(fx);
    return fx;
  }

  private shaderMesh(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial, dur: number, tick: (m: THREE.Mesh, k: number, t: number, dt: number) => void) {
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    this.push(m, dur, (k, t, dt) => {
      mat.uniforms.uT.value = k;
      if (mat.uniforms.uTime) mat.uniforms.uTime.value = this.time;
      tick(m, k, t, dt);
    }, () => mat.dispose());
    return m;
  }

  ring(p: THREE.Vector3, radius: number, color: number, dur = 0.45, y = 0.12) {
    this.shaderMesh(this.ringGeo, fxMat(RING_FRAG, color), dur, (m, k) => {
      const s = radius * (0.15 + 0.85 * (1 - Math.pow(1 - k, 3)));
      m.scale.set(s, 1, s);
      m.position.set(p.x, y, p.z);
    });
  }

  arc(p: THREE.Vector3, yaw: number, radius: number, color: number, opts: { arc?: number; tilt?: number; dir?: number; dur?: number; pitch?: number; inner?: number } = {}) {
    const arc = opts.arc ?? 2.8;
    const inner = opts.inner ?? 0.45;
    const key = `${arc.toFixed(2)}_${inner}`;
    let geo = this.arcGeos.get(key);
    if (!geo) this.arcGeos.set(key, (geo = sectorGeo(inner, arc)));
    const mat = fxMat(ARC_FRAG, color, { uDir: { value: opts.dir ?? 1 } });
    const m = this.shaderMesh(geo, mat, opts.dur ?? 0.24, () => {});
    m.position.copy(p);
    m.scale.set(radius, radius, radius);
    m.rotation.order = 'YXZ';
    m.rotation.set(opts.pitch ?? 0, yaw, opts.tilt ?? 0);
  }

  dome(p: THREE.Vector3, radius: number, color: number, dur = 0.5, full = false) {
    this.shaderMesh(full ? this.orbGeo : this.domeGeo, fxMat(DOME_FRAG, color), dur, (m, k) => {
      m.scale.setScalar(radius * (0.2 + 0.8 * (1 - Math.pow(1 - k, 3))));
      m.position.copy(p);
    });
  }

  pillar(p: THREE.Vector3, radius: number, height: number, color: number, dur = 0.7) {
    const x = p.x, z = p.z;
    this.shaderMesh(this.pillarGeo, fxMat(PILLAR_FRAG, color, { uTime: { value: 0 } }), dur, (m, k) => {
      const s = radius * (1 + k * 0.35);
      m.scale.set(s, height, s);
      m.position.set(x, 0, z);
    });
  }

  bolt(from: THREE.Vector3, to: THREE.Vector3, color: number, dur = 0.3, width = 0.16) {
    const SEG = 16;
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 4 * 3), 3);
    geo.setAttribute('position', attr);
    const idx: number[] = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < SEG; i++) {
      const k = s * (SEG + 1) * 2 + i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const dir = to.clone().sub(from);
    let jt = 0;
    const jag = () => {
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG;
        const amp = Math.sin(u * Math.PI) * Math.min(1.1, dir.length() * 0.09);
        const x = from.x + dir.x * u + (Math.random() - 0.5) * amp * 2;
        const y = from.y + dir.y * u + (Math.random() - 0.5) * amp;
        const z = from.z + dir.z * u + (Math.random() - 0.5) * amp * 2;
        const w = width * (1 - u * 0.4);
        attr.setXYZ(i * 2, x - w, y, z);
        attr.setXYZ(i * 2 + 1, x + w, y, z);
        const o = (SEG + 1) * 2;
        attr.setXYZ(o + i * 2, x, y, z - w);
        attr.setXYZ(o + i * 2 + 1, x, y, z + w);
      }
      attr.needsUpdate = true;
    };
    jag();
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    this.push(m, dur, (k, _t, dt) => {
      jt += dt;
      if (jt > 0.045) { jt = 0; jag(); }
      mat.opacity = 1 - k;
    }, () => { geo.dispose(); mat.dispose(); });
  }

  crack(p: THREE.Vector3, size: number, glow = 0) {
    const mat = new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(this.planeGeo, mat);
    m.position.set(p.x, 0.035 + Math.random() * 0.01, p.z);
    m.rotation.y = Math.random() * 7;
    m.scale.setScalar(size);
    this.push(m, 6, (k) => { mat.opacity = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; }, () => mat.dispose());
    if (glow) this.ring(p, size * 0.55, glow, 0.6, 0.08);
  }

  /** Add an arbitrary animated object to the effect list */
  custom(obj: THREE.Object3D, dur: number, tick: Fx['tick'], dispose?: () => void) {
    this.push(obj, dur, tick, dispose);
  }

  telegraph(shape: 'circle' | 'sector' | 'line', x: number, z: number, size: number, dur: number, opts: { yaw?: number; arc?: number; width?: number; color?: number } = {}): Telegraph {
    const mat = fxMat(TELE_FRAG, opts.color ?? 0xff2233, {
      uShape: { value: shape === 'circle' ? 0 : shape === 'sector' ? 1 : 2 },
      uArc: { value: opts.arc ?? Math.PI * 2 },
      uTime: { value: 0 },
    }, false);
    const geo = shape === 'line' ? this.planeGeo.clone().translate(0, 0, 0.5) : this.planeGeo;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.07, z);
    m.rotation.y = opts.yaw ?? 0;
    if (shape === 'line') {
      m.scale.set(opts.width ?? 2, 1, size);
      // uv.y runs from far to near after the rotateX, flip so fill moves outward
      const uv = (geo.getAttribute('uv') as THREE.BufferAttribute).clone();
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      geo.setAttribute('uv', uv);
    } else {
      m.scale.set(size * 2, 1, size * 2);
    }
    m.renderOrder = 5;
    this.group.add(m);
    const t: Telegraph = { mesh: m, t: 0, dur, dead: false };
    this.teles.push(t);
    return t;
  }

  update(dt: number) {
    this.time += dt;
    this.add.update(dt);
    this.norm.update(dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.t += dt;
      if (f.t >= f.dur) {
        this.group.remove(f.obj);
        f.dispose?.();
        this.list.splice(i, 1);
        continue;
      }
      f.tick(f.t / f.dur, f.t, dt);
    }
    for (let i = this.teles.length - 1; i >= 0; i--) {
      const t = this.teles[i];
      t.t += dt;
      const mat = t.mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uT.value = Math.min(1, t.t / t.dur);
      mat.uniforms.uTime.value = this.time;
      if (t.t >= t.dur || t.dead) this.removeTele(i);
    }
    for (const l of this.lights) {
      l.t += dt;
      const k = Math.max(0, 1 - l.t / l.dur);
      l.l.intensity = l.i * k * k * 5;
    }
  }

  private removeTele(i: number) {
    const t = this.teles[i];
    this.group.remove(t.mesh);
    if (t.mesh.geometry !== this.planeGeo) t.mesh.geometry.dispose();
    (t.mesh.material as THREE.Material).dispose();
    this.teles.splice(i, 1);
  }

  clear() {
    this.add.clear();
    this.norm.clear();
    for (const f of this.list) {
      this.group.remove(f.obj);
      f.dispose?.();
    }
    this.list.length = 0;
    for (let i = this.teles.length - 1; i >= 0; i--) this.removeTele(i);
    for (const l of this.lights) l.i = 0;
  }
}

/* ------------------------------------------------------------------ DOM overlay */

interface Num { el: HTMLDivElement; pos: THREE.Vector3; t: number; dur: number; vx: number; active: boolean }
export interface BarInfo { pos: THREE.Vector3; frac: number; elite: boolean; frozen: boolean; name: string; locked: boolean }

export class Overlay {
  root: HTMLDivElement;
  private nums: Num[] = [];
  private bars: { el: HTMLDivElement; fill: HTMLDivElement; lag: HTMLDivElement; name: HTMLDivElement; shown: boolean }[] = [];
  private arrows: HTMLDivElement[] = [];
  private reticle: HTMLDivElement;
  private ni = 0;
  private v = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'fx-overlay';
    parent.appendChild(this.root);
    const mk = (cls: string, p: HTMLElement = this.root) => {
      const d = document.createElement('div');
      d.className = cls;
      p.appendChild(d);
      return d;
    };
    for (let i = 0; i < 20; i++) {
      const el = mk('ebar');
      const name = mk('ebar-name', el);
      const track = mk('ebar-track', el);
      const lag = mk('ebar-lag', track);
      const fill = mk('ebar-fill', track);
      this.bars.push({ el, fill, lag, name, shown: false });
    }
    for (let i = 0; i < 8; i++) this.arrows.push(mk('off-arrow'));
    this.reticle = mk('lock-reticle');
    for (let i = 0; i < 70; i++) {
      const el = mk('dmg');
      el.style.display = 'none';
      this.nums.push({ el, pos: new THREE.Vector3(), t: 0, dur: 1, vx: 0, active: false });
    }
  }

  text(pos: THREE.Vector3, text: string, cls = '') {
    const n = this.nums[this.ni++ % this.nums.length];
    n.pos.copy(pos);
    n.pos.x += (Math.random() - 0.5) * 0.7;
    n.pos.y += Math.random() * 0.4;
    n.t = 0;
    n.dur = cls.includes('crit') ? 1.05 : 0.8;
    n.vx = (Math.random() - 0.5) * 50;
    n.active = true;
    n.el.textContent = text;
    n.el.className = `dmg ${cls}`;
    n.el.style.display = 'block';
  }

  private project(p: THREE.Vector3, cam: THREE.Camera, w: number, h: number) {
    this.v.copy(p).project(cam);
    return { x: (this.v.x * 0.5 + 0.5) * w, y: (-this.v.y * 0.5 + 0.5) * h, behind: this.v.z > 1 };
  }

  update(dt: number, cam: THREE.Camera, bars: BarInfo[], lockPos: THREE.Vector3 | null, offscreen: THREE.Vector3[]) {
    const w = this.root.clientWidth, h = this.root.clientHeight;
    for (const n of this.nums) {
      if (!n.active) continue;
      n.t += dt;
      if (n.t >= n.dur) {
        n.active = false;
        n.el.style.display = 'none';
        continue;
      }
      const s = this.project(n.pos, cam, w, h);
      const k = n.t / n.dur;
      const pop = k < 0.12 ? 1.9 - (k / 0.12) * 0.9 : 1;
      n.el.style.transform = `translate3d(${s.x + n.vx * k}px, ${s.y - 70 * (1 - Math.pow(1 - k, 3))}px, 0) translate(-50%,-50%) scale(${pop})`;
      n.el.style.opacity = s.behind ? '0' : String(k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1);
    }
    for (let i = 0; i < this.bars.length; i++) {
      const b = this.bars[i];
      const info = bars[i];
      let vis = false;
      if (info) {
        const s = this.project(info.pos, cam, w, h);
        if (!s.behind && s.x > -50 && s.x < w + 50 && s.y > 0 && s.y < h) {
          vis = true;
          b.el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) translate(-50%,-100%)`;
          b.el.className = `ebar ${info.elite ? 'elite' : ''} ${info.frozen ? 'frozen' : ''} ${info.locked ? 'locked' : ''}`;
          b.fill.style.width = b.lag.style.width = `${info.frac * 100}%`;
          if (b.name.textContent !== info.name) b.name.textContent = info.name;
        }
      }
      if (vis !== b.shown) {
        b.shown = vis;
        b.el.style.display = vis ? 'block' : 'none';
      }
    }
    let ai = 0;
    for (const p of offscreen) {
      if (ai >= this.arrows.length) break;
      this.v.copy(p).applyMatrix4(cam.matrixWorldInverse);
      const behind = this.v.z > 0;
      const s = this.project(p, cam, w, h);
      if (!behind && s.x > 0 && s.x < w && s.y > 0 && s.y < h) continue;
      const ang = Math.atan2(-this.v.y, this.v.x);
      const el = this.arrows[ai++];
      el.style.display = 'block';
      el.style.transform = `translate3d(${w / 2 + Math.cos(ang) * w * 0.46}px, ${h / 2 + Math.sin(ang) * h * 0.34}px, 0) translate(-50%,-50%) rotate(${ang}rad)`;
    }
    for (; ai < this.arrows.length; ai++) this.arrows[ai].style.display = 'none';
    if (lockPos) {
      const s = this.project(lockPos, cam, w, h);
      this.reticle.style.display = s.behind ? 'none' : 'block';
      this.reticle.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) translate(-50%,-50%)`;
    } else this.reticle.style.display = 'none';
  }

  clear() {
    for (const n of this.nums) {
      n.active = false;
      n.el.style.display = 'none';
    }
    this.update(0, new THREE.PerspectiveCamera(), [], null, []);
  }

  dispose() {
    this.root.remove();
  }
}
