/* Pooled GPU point particles: one draw call per blend mode. */
import * as THREE from 'three';

export const SHAPE = { glow: 0, smoke: 1, shard: 2, bubble: 3, star: 4 } as const;

const vert = /* glsl */ `
attribute float size; attribute float alpha; attribute float shape; attribute float spin;
attribute vec3 tint;
uniform float scale;
varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vSpin;
void main(){
  vColor = tint; vAlpha = alpha; vShape = shape; vSpin = spin;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_PointSize = min(300.0, size * scale / max(0.1,-mv.z));
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vSpin;
void main(){
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vSpin), s = sin(vSpin);
  p = mat2(c,-s,s,c) * p;
  float d = length(p) * 2.0;
  float a = 0.0; vec3 col = vColor;
  if (vShape < 0.5) { a = pow(max(0.0, 1.0 - d), 1.8); col += vec3(pow(max(0.0,1.0-d*2.2),2.0)) * 0.7; }
  else if (vShape < 1.5) {
    float n = sin(p.x*17.0)*sin(p.y*19.0)*0.18 + sin((p.x+p.y)*31.0)*0.08;
    a = smoothstep(1.0, 0.15, d + n) * 0.75;
  }
  else if (vShape < 2.5) { float m = abs(p.x)*4.5 + abs(p.y)*2.0; a = smoothstep(1.0, 0.75, m); col += step(p.x, 0.0)*0.35; }
  else if (vShape < 3.5) { a = smoothstep(1.0,0.85,d) * (smoothstep(0.55,0.85,d)*0.9 + 0.15); }
  else { float m = sqrt(abs(p.x)) + sqrt(abs(p.y)); a = smoothstep(0.8, 0.35, m) + pow(max(0.0,1.0-d*2.5),2.0); }
  a *= vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;

export interface P {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  color: THREE.Color;
  life: number;
  size: number;
  end?: number;
  gravity?: number;
  drag?: number;
  shape?: number;
  alpha?: number;
  solid?: boolean;
}

class Layer {
  readonly points: THREE.Points;
  private n = 0;
  private pos: Float32Array; private col: Float32Array; private size: Float32Array; private alpha: Float32Array;
  private shape: Float32Array; private spin: Float32Array;
  private d: Float32Array; // vx vy vz life max s0 s1 gravity drag a0 spinV
  private static S = 11;
  readonly mat: THREE.ShaderMaterial;

  constructor(private cap: number, blending: THREE.Blending) {
    const g = new THREE.BufferGeometry();
    const attr = (name: string, itemSize: number) => {
      const a = new Float32Array(cap * itemSize);
      g.setAttribute(name, new THREE.BufferAttribute(a, itemSize).setUsage(THREE.DynamicDrawUsage));
      return a;
    };
    this.pos = attr('position', 3); this.col = attr('tint', 3); this.size = attr('size', 1);
    this.alpha = attr('alpha', 1); this.shape = attr('shape', 1); this.spin = attr('spin', 1);
    this.d = new Float32Array(cap * Layer.S);
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { scale: { value: 600 } }, transparent: true, depthWrite: false, blending });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = blending === THREE.AdditiveBlending ? 11 : 10;
  }

  emit(p: P) {
    let i = this.n;
    if (i >= this.cap) i = (Math.random() * this.cap) | 0;
    else this.n++;
    const i3 = i * 3, k = i * Layer.S;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    this.col[i3] = p.color.r; this.col[i3 + 1] = p.color.g; this.col[i3 + 2] = p.color.b;
    this.shape[i] = p.shape ?? 0;
    this.spin[i] = Math.random() * 6.28;
    this.size[i] = p.size;
    this.alpha[i] = 0;
    const d = this.d;
    d[k] = p.vx ?? 0; d[k + 1] = p.vy ?? 0; d[k + 2] = p.vz ?? 0;
    d[k + 3] = 0; d[k + 4] = p.life; d[k + 5] = p.size; d[k + 6] = p.end ?? p.size * 0.2;
    d[k + 7] = p.gravity ?? 0; d[k + 8] = p.drag ?? 0; d[k + 9] = p.alpha ?? 1;
    d[k + 10] = p.shape === SHAPE.shard ? (Math.random() - 0.5) * 9 : p.shape === SHAPE.smoke ? (Math.random() - 0.5) * 1.5 : 0;
  }

  private copy(from: number, to: number) {
    for (let k = 0; k < 3; k++) { this.pos[to * 3 + k] = this.pos[from * 3 + k]; this.col[to * 3 + k] = this.col[from * 3 + k]; }
    this.size[to] = this.size[from]; this.alpha[to] = this.alpha[from]; this.shape[to] = this.shape[from]; this.spin[to] = this.spin[from];
    this.d.copyWithin(to * Layer.S, from * Layer.S, (from + 1) * Layer.S);
  }

  update(dt: number) {
    const d = this.d, pos = this.pos;
    for (let i = 0; i < this.n; i++) {
      const k = i * Layer.S;
      d[k + 3] += dt;
      const t = d[k + 3] / d[k + 4];
      if (t >= 1) { this.n--; if (i !== this.n) { this.copy(this.n, i); i--; } continue; }
      const drag = d[k + 8] ? Math.exp(-d[k + 8] * dt) : 1;
      d[k] *= drag; d[k + 1] = d[k + 1] * drag - d[k + 7] * dt; d[k + 2] *= drag;
      const i3 = i * 3;
      pos[i3] += d[k] * dt; pos[i3 + 1] += d[k + 1] * dt; pos[i3 + 2] += d[k + 2] * dt;
      if (pos[i3 + 1] < 0.03 && d[k + 7] > 0) { pos[i3 + 1] = 0.03; d[k + 1] *= -0.35; d[k] *= 0.7; d[k + 2] *= 0.7; }
      this.size[i] = d[k + 5] + (d[k + 6] - d[k + 5]) * t;
      this.alpha[i] = d[k + 9] * Math.min(1, t * 12 + 0.2) * (1 - t * t);
      this.spin[i] += d[k + 10] * dt;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, this.n);
    for (const name of ['position', 'tint', 'size', 'alpha', 'shape', 'spin']) {
      const a = g.getAttribute(name) as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  clear() { this.n = 0; }
  dispose() { this.points.geometry.dispose(); this.mat.dispose(); }
}

export class Particles {
  readonly add: Layer;
  readonly solid: Layer;
  density: number;
  constructor(cap: number) {
    this.add = new Layer(cap, THREE.AdditiveBlending);
    this.solid = new Layer(Math.floor(cap / 2), THREE.NormalBlending);
    this.density = cap >= 5000 ? 1 : cap >= 3000 ? 0.75 : 0.45;
  }
  emit(p: P) { (p.solid ? this.solid : this.add).emit(p); }
  /** number of particles for a requested count, scaled by quality (stochastic for rates). */
  count(n: number) { const v = n * this.density; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  setScale(s: number) { this.add.mat.uniforms.scale.value = s; this.solid.mat.uniforms.scale.value = s; }
  update(dt: number) { this.add.update(dt); this.solid.update(dt); }
  dispose() { this.add.dispose(); this.solid.dispose(); }
}
