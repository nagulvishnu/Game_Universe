import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS, ZONES } from './data';
import { toonMat } from './rig';
import type { Quality } from '../store';

const G_STATIC = 0x0001ffff;
const G_CHAR = 0x00020001;
const G_DEBRIS = 0x00040001;

/* deterministic random for a stable arena layout */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const rr = (a: number, b: number) => a + rnd() * (b - a);

export interface Breakable {
  x: number; z: number; r: number; h: number; color: number; alive: boolean;
  mesh: THREE.Mesh; collider: RAPIER.Collider; reward: number;
}

interface Debris { body: RAPIER.RigidBody; life: number; active: boolean; size: number }

const MAX_DEBRIS = 56;

export class World {
  group = new THREE.Group();
  phys: RAPIER.World;
  controller: RAPIER.KinematicCharacterController;
  breakables: Breakable[] = [];
  fires: THREE.Vector3[] = [];
  sun!: THREE.DirectionalLight;
  private debris: Debris[] = [];
  private debrisMesh!: THREE.InstancedMesh;
  private di = 0;
  private solid: THREE.BufferGeometry[] = [];
  private glow: THREE.BufferGeometry[] = [];
  private uTime = { value: 0 };
  private floaters: { o: THREE.Object3D; y: number; p: number }[] = [];
  private rune!: THREE.Mesh;
  private grass!: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

  constructor() {
    seed = 7;
    this.phys = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.controller = this.phys.createCharacterController(0.03);
    this.controller.enableAutostep(0.35, 0.1, false);
    this.controller.setApplyImpulsesToDynamicBodies(false);
    this.staticCollider(RAPIER.ColliderDesc.cuboid(80, 0.5, 80), 0, -0.5, 0);
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const d = RAPIER.ColliderDesc.cuboid(3.4, 8, 0.8).setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
      this.staticCollider(d, Math.sin(a) * (ARENA_RADIUS + 1.2), 8, Math.cos(a) * (ARENA_RADIUS + 1.2));
    }
    this.buildSky();
    this.buildGround();
    this.buildStructures();
    this.buildMountains();
    this.buildGrass();
    this.buildAmbient();
    this.buildLights();
    this.flushMerged();
    this.buildDebris();
    this.phys.step();
  }

  private staticCollider(d: RAPIER.ColliderDesc, x: number, y: number, z: number) {
    return this.phys.createCollider(d.setTranslation(x, y, z).setCollisionGroups(G_STATIC));
  }

  private column(x: number, z: number, r: number, h: number) {
    this.staticCollider(RAPIER.ColliderDesc.cylinder(h / 2, r), x, h / 2, z);
  }

  /* ------------------------------------------------ characters & queries */

  makeCharacter(radius: number, height: number) {
    const half = Math.max(0.05, height / 2 - radius);
    const c = this.phys.createCollider(RAPIER.ColliderDesc.capsule(half, radius).setCollisionGroups(G_CHAR).setTranslation(0, -20, 0));
    return { collider: c, offset: half + radius };
  }

  /** Collide-and-slide movement. `feet` is updated in place. */
  moveCharacter(ch: { collider: RAPIER.Collider; offset: number }, feet: THREE.Vector3, dx: number, dy: number, dz: number) {
    ch.collider.setTranslation({ x: feet.x, y: feet.y + ch.offset + 0.04, z: feet.z });
    this.controller.computeColliderMovement(ch.collider, { x: dx, y: dy, z: dz }, undefined, G_CHAR);
    const m = this.controller.computedMovement();
    feet.x += m.x;
    feet.y += m.y;
    feet.z += m.z;
    const r = Math.hypot(feet.x, feet.z);
    if (r > ARENA_RADIUS) {
      feet.x *= ARENA_RADIUS / r;
      feet.z *= ARENA_RADIUS / r;
    }
    return this.controller.computedGrounded();
  }

  removeCharacter(ch: { collider: RAPIER.Collider }) {
    this.phys.removeCollider(ch.collider, false);
  }

  /** Returns true if the segment hits static level geometry. */
  blocked(from: THREE.Vector3, to: THREE.Vector3) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return false;
    this.ray.origin = { x: from.x, y: from.y, z: from.z };
    this.ray.dir = { x: dx / len, y: dy / len, z: dz / len };
    return this.phys.castRay(this.ray, len, true, undefined, G_CHAR) !== null;
  }

  /* ------------------------------------------------ geometry helpers */

  private addGeo(g: THREE.BufferGeometry, color: number, x: number, y: number, z: number, opts: { ry?: number; rx?: number; rz?: number; s?: [number, number, number]; glow?: number; jitter?: number } = {}) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, 'YXZ')),
      new THREE.Vector3(...(opts.s ?? [1, 1, 1])),
    );
    geo.applyMatrix4(m);
    const c = new THREE.Color(color);
    if (opts.glow) c.multiplyScalar(opts.glow);
    else c.offsetHSL(0, 0, (rnd() - 0.5) * (opts.jitter ?? 0.07));
    const n = geo.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    (opts.glow ? this.glow : this.solid).push(geo);
  }

  private flushMerged() {
    const solid = new THREE.Mesh(mergeGeometries(this.solid)!, toonMat(0x2a1f55));
    solid.castShadow = solid.receiveShadow = true;
    const glow = new THREE.Mesh(mergeGeometries(this.glow)!, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.group.add(solid, glow);
    this.solid.forEach((g) => g.dispose());
    this.glow.forEach((g) => g.dispose());
    this.solid = [];
    this.glow = [];
  }

  private buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: this.uTime },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          float a=h(vec3(i,0.)), b=h(vec3(i+vec2(1,0),0.)), c=h(vec3(i+vec2(0,1),0.)), d=h(vec3(i+vec2(1,1),0.));
          return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
        void main(){
          vec3 d = normalize(vP);
          float y = d.y;
          vec3 top = vec3(0.025,0.02,0.11), mid = vec3(0.17,0.08,0.32), hor = vec3(0.72,0.28,0.36);
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.2, y));
          c = mix(c, top, smoothstep(0.18, 0.7, y));
          float az = atan(d.z, d.x);
          float band = n(vec2(az*3.0 + uTime*0.02, y*9.0)) * n(vec2(az*9.0 - uTime*0.03, y*22.0));
          c += vec3(0.1,0.75,0.7) * band * smoothstep(0.12,0.35,y) * smoothstep(0.75,0.4,y) * 0.55;
          float cl = n(vec2(az*5.0 + uTime*0.01, y*30.0));
          c = mix(c, vec3(1.0,0.55,0.45), smoothstep(0.55,0.9,cl) * smoothstep(0.2,0.04,y) * smoothstep(-0.02,0.05,y) * 0.5);
          vec3 cell = floor(d*170.0);
          float st = step(0.9965, h(cell));
          c += st * smoothstep(0.1,0.4,y) * (0.5+0.5*sin(uTime*2.0+h(cell+1.0)*30.0));
          vec3 md = normalize(vec3(-0.45,0.42,-0.8));
          float m = dot(d, md);
          c += vec3(0.95,0.92,1.0) * smoothstep(0.9981,0.9986,m) * (0.85+0.15*n(d.xy*90.0));
          c += vec3(0.45,0.35,0.8) * pow(max(m,0.0), 60.0) * 0.55;
          if (y < 0.0) c = mix(hor, vec3(0.1,0.05,0.16), smoothstep(0.0,-0.2,y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), mat);
    sky.frustumCulled = false;
    sky.renderOrder = -1;
    this.group.add(sky);
  }

  private buildGround() {
    const S = 2048, R = 62;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    const px = (x: number) => (x / R) * (S / 2) + S / 2;
    const sc = S / (2 * R);
    g.fillStyle = '#3b3452';
    g.fillRect(0, 0, S, S);
    const blob = (x: number, y: number, r: number, color: string, alpha: number) => {
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, color);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha;
      g.fillStyle = grd;
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 1;
    };
    const cols = ['#2f5a52', '#44356a', '#2a2540', '#5a4468', '#30615a'];
    for (let i = 0; i < 700; i++) blob(rnd() * S, rnd() * S, rr(30, 150), cols[(rnd() * cols.length) | 0], 0.55);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(160,150,210,0.13)' : 'rgba(10,6,24,0.2)';
      g.fillRect(rnd() * S, rnd() * S, rr(2, 6), rr(2, 6));
    }
    const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
    const stone = (x: number, z: number, w: number, h: number, a: number, shade: number) => {
      g.save();
      g.translate(px(x), px(z));
      g.rotate(a);
      g.fillStyle = `rgb(${shade - 6},${shade - 4},${shade + 12})`;
      g.strokeStyle = 'rgba(14,8,28,0.7)';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect((-w / 2) * sc, (-h / 2) * sc, w * sc, h * sc, 7);
      g.fill();
      g.stroke();
      g.restore();
    };
    // paths from the altar to each zone
    for (const z of ZONES) {
      if (z.id === 'boss') continue;
      const len = Math.hypot(z.x, z.z), a = Math.atan2(z.z, z.x);
      for (let d = 12; d < len - 6; d += 1.25) for (let w = -1; w <= 1; w++) {
        if (rnd() < 0.15) continue;
        const x = Math.cos(a) * d - Math.sin(a) * w * 1.25, y = Math.sin(a) * d + Math.cos(a) * w * 1.25;
        stone(x, y, rr(0.95, 1.2), rr(0.95, 1.2), a + rr(-0.12, 0.12), rr(78, 104) | 0);
      }
    }
    // central altar paving
    for (let ring = 0; ring < 9; ring++) {
      const r = 1 + ring * 1.35, n = Math.floor((Math.PI * 2 * r) / 1.6);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.37;
        stone(Math.cos(a) * r, Math.sin(a) * r, 1.22, rr(1.35, 1.55), a, (rr(74, 100) + (ring % 4 === 3 ? 22 : 0)) | 0);
      }
    }
    for (const z of ZONES) {
      if (z.id === 'boss') continue;
      blob(px(z.x), px(z.z), 16 * sc, hex(z.color), 0.33);
      g.strokeStyle = hex(z.color);
      g.globalAlpha = 0.45;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(px(z.x), px(z.z), 9 * sc, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([14, 22]);
      g.beginPath();
      g.arc(px(z.x), px(z.z), 10 * sc, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(R, 80).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ map: tex }));
    ground.receiveShadow = true;
    this.group.add(ground);
    const outer = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, 260, 64).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: 0x221c3a }));
    outer.position.y = -0.05;
    this.group.add(outer);

    // glowing rune circle
    const rc = document.createElement('canvas');
    rc.width = rc.height = 1024;
    const r = rc.getContext('2d')!;
    r.translate(512, 512);
    r.strokeStyle = '#fff';
    const circle = (rad: number, w: number) => { r.lineWidth = w; r.beginPath(); r.arc(0, 0, rad, 0, Math.PI * 2); r.stroke(); };
    circle(490, 8); circle(466, 3); circle(360, 4); circle(180, 6); circle(160, 2);
    for (let k = 0; k < 2; k++) {
      r.lineWidth = 3;
      r.beginPath();
      for (let i = 0; i <= 3; i++) {
        const a = (i / 3) * Math.PI * 2 + k * Math.PI / 3;
        r.lineTo(Math.cos(a) * 360, Math.sin(a) * 360);
      }
      r.stroke();
    }
    for (let i = 0; i < 36; i++) {
      r.save();
      r.rotate((i / 36) * Math.PI * 2);
      r.translate(0, -413);
      r.lineWidth = 5;
      r.beginPath();
      for (let s = 0; s < 4; s++) { r.moveTo(rr(-18, 18), rr(-26, 26)); r.lineTo(rr(-18, 18), rr(-26, 26)); }
      r.stroke();
      r.restore();
    }
    const rt = new THREE.CanvasTexture(rc);
    this.rune = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: rt, color: new THREE.Color(0x9a5cff).multiplyScalar(1.5), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.rune.position.y = 0.025;
    this.group.add(this.rune);
  }

  private pillar(x: number, z: number, h: number, color = 0x8a7fa8, broken = false) {
    this.addGeo(new THREE.BoxGeometry(2, 0.5, 2), color, x, 0.25, z);
    this.addGeo(new THREE.CylinderGeometry(0.65, 0.75, h, 9), color, x, h / 2 + 0.4, z);
    if (broken) this.addGeo(new THREE.DodecahedronGeometry(0.75), color, x, h + 0.45, z, { s: [1, 0.55, 1], rx: rr(-0.3, 0.3), rz: rr(-0.3, 0.3) });
    else this.addGeo(new THREE.BoxGeometry(1.8, 0.5, 1.8), color, x, h + 0.65, z);
    this.addGeo(new THREE.CylinderGeometry(0.69, 0.69, 0.12, 9), 0x66ddff, x, h * 0.6, z, { glow: 1.5 });
    this.column(x, z, 0.85, h + 1);
  }

  private rock(x: number, z: number, s: number, color = 0x5a5078, collide = true) {
    this.addGeo(new THREE.DodecahedronGeometry(1, 0), color, x, s * 0.45, z, { s: [s, s * rr(0.7, 1.15), s * rr(0.8, 1.1)], ry: rr(0, 6), rx: rr(-0.3, 0.3) });
    if (s > 1.2) this.addGeo(new THREE.DodecahedronGeometry(1, 0), color, x + s * 0.7, s * 0.2, z + s * 0.4, { s: [s * 0.45, s * 0.4, s * 0.45], ry: rr(0, 6) });
    if (collide && s > 0.6) this.column(x, z, s * 0.82, s * 1.2);
  }

  private crystal(x: number, y: number, z: number, s: number, color: number, lean = 0.35) {
    for (let i = 0; i < 4; i++) {
      const sc = s * (i === 0 ? 1 : rr(0.35, 0.65));
      this.addGeo(new THREE.OctahedronGeometry(0.5, 0), color, x + (i ? rr(-0.7, 0.7) * s : 0), y + sc * 0.8, z + (i ? rr(-0.7, 0.7) * s : 0),
        { s: [sc * 0.8, sc * 2.4, sc * 0.8], rx: rr(-lean, lean), rz: rr(-lean, lean), ry: rr(0, 3), glow: i % 2 ? 1 : 1.5 });
    }
  }

  private wall(x: number, z: number, yaw: number, len: number, color = 0x6e6590) {
    const n = Math.round(len / 1.3);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * 1.3;
      const rows = 1 + Math.floor(rnd() * 3) + (i === 0 || i === n - 1 ? 1 : 0);
      for (let j = 0; j < rows; j++) this.addGeo(new THREE.BoxGeometry(1.24, 0.66, 0.9), color, x + cs * off, 0.34 + j * 0.68, z - sn * off, { ry: yaw + rr(-0.05, 0.05), jitter: 0.12 });
    }
    this.staticCollider(RAPIER.ColliderDesc.cuboid(len / 2, 1, 0.45).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }), x, 1, z);
  }

  private tree(x: number, z: number) {
    const col = 0x3a2a48;
    this.addGeo(new THREE.CylinderGeometry(0.2, 0.55, 3.6, 6), col, x, 1.8, z, { rz: rr(-0.15, 0.15) });
    for (let i = 0; i < 5; i++) {
      const a = rr(0, 6.28), h = rr(2.2, 3.6);
      this.addGeo(new THREE.CylinderGeometry(0.03, 0.14, 1.8, 5), col, x + Math.cos(a) * 0.6, h + 0.4, z + Math.sin(a) * 0.6, { ry: -a, rz: -0.85 });
    }
    for (let i = 0; i < 3; i++) this.addGeo(new THREE.IcosahedronGeometry(rr(0.7, 1.15), 0), i % 2 ? 0x57308a : 0x7a3f9e, x + rr(-1.1, 1.1), rr(3.6, 4.6), z + rr(-1.1, 1.1), { s: [1, 0.65, 1] });
    this.column(x, z, 0.5, 4);
  }

  private addBreakable(x: number, z: number, type: 'crate' | 'pot' | 'crystal') {
    let geo: THREE.BufferGeometry, color: number, r = 0.55, h = 1;
    let mat: THREE.Material;
    if (type === 'crate') {
      geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      color = 0x9a6438;
      mat = new THREE.MeshToonMaterial({ color });
    } else if (type === 'pot') {
      geo = new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.48, 0.4], [0.4, 0.75], [0.22, 0.88], [0.3, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 10);
      color = 0xb5706a;
      mat = new THREE.MeshToonMaterial({ color, side: THREE.DoubleSide });
      r = 0.45;
    } else {
      geo = new THREE.OctahedronGeometry(0.5, 0).scale(0.9, 2, 0.9).translate(0, 0.95, 0);
      color = 0x5fe8ff;
      mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.3), transparent: true, opacity: 0.9 });
      h = 2;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rr(0, 6);
    mesh.castShadow = type !== 'crystal';
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: type === 'crystal' ? 0xffffff : 0x1a0d18 }));
    mesh.add(edges);
    this.group.add(mesh);
    const collider = this.staticCollider(RAPIER.ColliderDesc.cylinder(h / 2, r * 0.9), x, h / 2, z);
    this.breakables.push({ x, z, r, h, color, alive: true, mesh, collider, reward: type === 'crystal' ? 2 : 1 });
  }

  private buildStructures() {
    // altar ring of pillars
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      this.pillar(Math.cos(a) * 15, Math.sin(a) * 15, i % 3 === 0 ? 2.2 : rr(3.4, 5), 0x8a7fa8, i % 2 === 0);
      if (i % 2) this.crystal(Math.cos(a) * 15, rr(6.8, 7.6), Math.sin(a) * 15, 0.35, 0x66ddff, 0.05);
    }
    const [gob, kni, sha, emb, tit] = ZONES;
    // goblin warcamp
    for (const [dx, dz, s] of [[8, -4, 2.4], [7, 7, 2], [0, 10, 1.7]]) {
      const x = gob.x + dx, z = gob.z + dz;
      this.addGeo(new THREE.ConeGeometry(s, s * 1.5, 7), 0x8a5a3a, x, s * 0.75, z, { ry: rr(0, 6) });
      this.addGeo(new THREE.ConeGeometry(s * 0.35, s * 0.8, 4), 0x1a0f14, x - s * 0.72, s * 0.35, z, {});
      this.addGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 4), 0x5a3a24, x, s * 1.7, z);
      this.addGeo(new THREE.BoxGeometry(0.05, 0.45, 0.8), 0xb03a3a, x, s * 1.9, z + 0.4);
      this.column(x, z, s * 0.8, s);
    }
    for (let i = 0; i < 14; i++) {
      const a = rr(-1.2, 1.2), x = gob.x + Math.cos(a) * 12.5, z = gob.z + Math.sin(a) * 12.5;
      this.addGeo(new THREE.ConeGeometry(0.22, rr(1.6, 2.4), 5), 0x6a4428, x, 0.9, z, { rz: rr(-0.3, 0.3), rx: rr(-0.3, 0.3) });
    }
    this.campfire(gob.x + 3, gob.z + 3);
    for (const [dx, dz] of [[2, -7], [3.2, -7.3], [2.5, -8.4], [-4, 7], [6, 2]]) this.addBreakable(gob.x + dx, gob.z + dz, 'crate');
    // fallen bastion
    this.wall(kni.x - 7, kni.z - 6, 0.35, 7.8);
    this.wall(kni.x + 7, kni.z - 6, -0.35, 7.8);
    this.wall(kni.x - 10, kni.z + 3, Math.PI / 2 - 0.2, 5.2);
    for (const s of [-1, 1]) this.pillar(kni.x + s * 2.8, kni.z - 8, 5.5, 0x7f7aa8);
    this.addGeo(new THREE.TorusGeometry(2.8, 0.45, 6, 14, Math.PI), 0x7f7aa8, kni.x, 6.3, kni.z - 8);
    for (const s of [-1, 1]) {
      this.addGeo(new THREE.CylinderGeometry(0.08, 0.08, 5, 5), 0x3a2a55, kni.x + s * 8, 2.5, kni.z + 2);
      this.addGeo(new THREE.BoxGeometry(1.2, 2.2, 0.06), 0x2a3f9f, kni.x + s * 8 + 0.65, 3.8, kni.z + 2);
      this.addGeo(new THREE.OctahedronGeometry(0.28), 0xffc14d, kni.x + s * 8 + 0.65, 3.9, kni.z + 2.08, { s: [1, 1.5, 0.2], glow: 1.3 });
      this.column(kni.x + s * 8, kni.z + 2, 0.2, 5);
    }
    for (const [dx, dz] of [[-5, -2], [6, -3], [6.8, -1.8], [-6.5, 4]]) this.addBreakable(kni.x + dx, kni.z + dz, 'pot');
    // shadow grove
    for (const [dx, dz] of [[-9, -6], [-11, 3], [-6, 10], [-3, -11], [5, 9], [-9, 8], [3, -12]]) this.tree(sha.x + dx, sha.z + dz);
    for (let i = 0; i < 9; i++) {
      const x = sha.x + rr(-8, 2), z = sha.z + rr(-8, 8);
      this.addGeo(new THREE.BoxGeometry(0.75, rr(0.8, 1.3), 0.22), 0x55506e, x, 0.45, z, { ry: rr(-0.4, 0.4) + 1.57, rz: rr(-0.2, 0.2) });
    }
    for (let i = 0; i < 26; i++) {
      const x = sha.x + rr(-12, 8), z = sha.z + rr(-12, 12), s = rr(0.12, 0.3);
      this.addGeo(new THREE.CylinderGeometry(s * 0.25, s * 0.3, s * 1.6, 5), 0xd8c8e8, x, s * 0.8, z);
      this.addGeo(new THREE.SphereGeometry(s, 7, 4, 0, 6.3, 0, 1.6), 0xc05cff, x, s * 1.5, z, { glow: 1.3 });
    }
    this.crystal(sha.x - 6, 0, sha.z - 3, 1.1, 0xb05cff);
    this.column(sha.x - 6, sha.z - 3, 0.9, 3);
    // ember shrine
    const ex = emb.x, ez = emb.z;
    for (const s of [-1, 1]) {
      this.addGeo(new THREE.CylinderGeometry(0.38, 0.45, 6, 8), 0xa02a38, ex + s * 3.4, 3, ez + 7);
      this.column(ex + s * 3.4, ez + 7, 0.45, 6);
    }
    this.addGeo(new THREE.BoxGeometry(9.6, 0.55, 0.9), 0xb8323f, ex, 6.2, ez + 7);
    this.addGeo(new THREE.BoxGeometry(8, 0.35, 0.6), 0x8a2030, ex, 5.1, ez + 7);
    this.addGeo(new THREE.BoxGeometry(10.4, 0.2, 1.2), 0x2a1826, ex, 6.6, ez + 7);
    for (const [dx, dz] of [[-6, 2], [6, 2], [-4, -6], [5, -5]]) {
      this.addGeo(new THREE.CylinderGeometry(0.35, 0.5, 1.2, 8), 0x4a3848, ex + dx, 0.6, ez + dz);
      this.addGeo(new THREE.CylinderGeometry(0.65, 0.4, 0.4, 8), 0x6a4a50, ex + dx, 1.35, ez + dz);
      this.addGeo(new THREE.IcosahedronGeometry(0.35, 0), 0xff7a20, ex + dx, 1.6, ez + dz, { glow: 2 });
      this.fires.push(new THREE.Vector3(ex + dx, 1.7, ez + dz));
      this.column(ex + dx, ez + dz, 0.55, 1.5);
    }
    for (let i = 0; i < 26; i++) {
      this.addGeo(new THREE.BoxGeometry(rr(0.8, 2.2), 0.03, 0.09), 0xff5520, ex + rr(-9, 9), 0.02, ez + rr(-7, 7), { ry: rr(0, 3.1), glow: 1.6 });
    }
    for (const [dx, dz] of [[-7.5, -2], [7.5, 5], [8.2, 4]]) this.addBreakable(ex + dx, ez + dz, 'pot');
    // titan quarry
    for (const [dx, dz, s] of [[9, -6, 3], [3, -11, 2.4], [-7, -8, 1.8], [11, 4, 2], [-9, -2, 1.1], [6, 9, 1]]) this.rock(tit.x + dx, tit.z + dz, s, 0x5f6478);
    for (const [dx, dz, s] of [[8, -2, 1.3], [-2, -10, 1.6], [10, -9, 1]]) {
      this.crystal(tit.x + dx, 0, tit.z + dz, s, 0x40e8c0);
      this.column(tit.x + dx, tit.z + dz, s * 0.6, 3);
    }
    for (const [x, z] of [[11, 11], [-11, 10], [-10, -12], [9, -10], [20, 22], [-24, 20], [-22, -24], [33, 20]]) this.addBreakable(x, z, 'crystal');
    // perimeter rocks and ruins
    for (let i = 0; i < 74; i++) {
      const a = (i / 74) * Math.PI * 2 + rr(-0.03, 0.03), d = ARENA_RADIUS + rr(1.5, 4);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (i % 9 === 4) this.pillar(x, z, rr(3, 7), 0x6e6590, rnd() > 0.4);
      else this.rock(x, z, rr(1.4, 3.6), rnd() > 0.5 ? 0x4a3f6c : 0x574a78, false);
    }
    for (let i = 0; i < 90; i++) {
      const a = rr(0, 6.28), d = rr(17, 44);
      this.addGeo(new THREE.DodecahedronGeometry(rr(0.1, 0.3), 0), 0x6a608a, Math.cos(a) * d, 0.08, Math.sin(a) * d, { ry: rr(0, 6) });
    }
  }

  private campfire(x: number, z: number) {
    for (let i = 0; i < 5; i++) this.addGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.3, 5), 0x5a3420, x, 0.22, z, { ry: (i / 5) * 6.28, rz: 1.35 });
    for (let i = 0; i < 9; i++) this.addGeo(new THREE.DodecahedronGeometry(0.22), 0x55506a, x + Math.cos(i * 0.7) * 0.85, 0.1, z + Math.sin(i * 0.7) * 0.85);
    this.addGeo(new THREE.ConeGeometry(0.3, 0.7, 5), 0xffa030, x, 0.55, z, { glow: 2 });
    this.fires.push(new THREE.Vector3(x, 0.8, z));
    this.column(x, z, 0.9, 0.6);
  }

  private buildMountains() {
    const geos: THREE.BufferGeometry[] = [];
    const layer = (count: number, dist: number, hMin: number, hMax: number, base: number, snow: number) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rr(-0.1, 0.1);
        const h = rr(hMin, hMax), r = h * rr(0.7, 1.1);
        const g = new THREE.ConeGeometry(r, h, 9, 5, true).toNonIndexed();
        const p = g.getAttribute('position') as THREE.BufferAttribute;
        const col = new Float32Array(p.count * 3);
        const c = new THREE.Color();
        for (let v = 0; v < p.count; v++) {
          const x = p.getX(v), y = p.getY(v), z = p.getZ(v);
          const t = y / h + 0.5;
          const n = Math.sin(x * 0.7 + i) * Math.cos(z * 0.9) + Math.sin(y * 0.8 + x * 0.3);
          const k = 1 + n * 0.14 * (1 - t);
          p.setXYZ(v, x * k, y + (t < 0.98 ? n * 1.4 : 0), z * k);
          c.setHex(t > 0.68 + n * 0.05 ? snow : base).offsetHSL(0, 0, n * 0.02);
          c.toArray(col, v * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.deleteAttribute('uv');
        g.computeVertexNormals();
        g.translate(Math.cos(a) * dist, h / 2 - 3, Math.sin(a) * dist);
        geos.push(g);
      }
    };
    layer(18, 120, 24, 48, 0x3a2a62, 0xc9a6e8);
    layer(14, 175, 45, 82, 0x55386e, 0xf0b4c8);
    const m = new THREE.Mesh(mergeGeometries(geos)!, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    geos.forEach((g) => g.dispose());
    this.group.add(m);
    // floating islands
    const mat = toonMat(0x6a3aaa);
    const paint = (g: THREE.BufferGeometry, color: number) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.deleteAttribute('uv');
      const c = new THREE.Color(color);
      const arr = new Float32Array(n.getAttribute('position').count * 3);
      for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i);
      n.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return n;
    };
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const s = rr(2.5, 6);
      const parts = [
        paint(new THREE.ConeGeometry(s, s * 1.6, 7).rotateX(Math.PI).translate(0, -s * 0.8, 0), 0x4a3a66),
        paint(new THREE.CylinderGeometry(s * 1.05, s, s * 0.3, 7), 0x3f7a68),
        paint(new THREE.CylinderGeometry(s * 0.12, s * 0.15, s * 0.9, 6).translate(s * 0.3, s * 0.5, 0), 0x8a7fa8),
      ];
      g.add(new THREE.Mesh(mergeGeometries(parts)!, mat));
      parts.forEach((p) => p.dispose());
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(s * 0.22), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 2 ? 0x66ddff : 0xc05cff).multiplyScalar(1.6) }));
      cr.scale.y = 2;
      cr.position.set(-s * 0.2, s * 0.8, 0);
      g.add(cr);
      const a = (i / 9) * 6.28 + rr(0, 0.4), d = rr(62, 90);
      g.position.set(Math.cos(a) * d, rr(10, 32), Math.sin(a) * d);
      this.group.add(g);
      this.floaters.push({ o: g, y: g.position.y, p: rr(0, 6) });
    }
    // altar crystal hovering high above the centre
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9a5cff).multiplyScalar(1.7) }));
    core.scale.y = 1.9;
    core.position.set(0, 17, 0);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.09, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x66ddff).multiplyScalar(1.6) }));
    halo.rotation.x = 1.3;
    core.add(halo);
    this.group.add(core);
    this.floaters.push({ o: core, y: 17, p: 0 });
  }

  private buildGrass() {
    const blade = new THREE.BufferGeometry();
    const pos: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3, ox = Math.cos(a) * 0.14, oz = Math.sin(a) * 0.14, h = 0.28 + (i % 3) * 0.12;
      pos.push(ox - 0.045, 0, oz, ox + 0.045, 0, oz, ox + ox * 0.8, h, oz + oz * 0.8);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
      vertexShader: `
        uniform float uTime; varying float vH; varying vec3 vC;
        #include <fog_pars_vertex>
        void main(){
          vec3 p = position;
          vec4 w = instanceMatrix * vec4(p,1.0);
          float s = sin(uTime*1.8 + w.x*0.4 + w.z*0.3) + 0.5*sin(uTime*3.7 + w.x);
          w.x += s * p.y * p.y * 0.35;
          vH = p.y * 2.2; vC = instanceColor;
          vec4 mvPosition = modelViewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        varying float vH; varying vec3 vC;
        #include <fog_pars_fragment>
        void main(){ gl_FragColor = vec4(vC * (0.35 + vH*0.9), 1.0); #include <fog_fragment> }`.replace('#include <fog_fragment> }', '\n#include <fog_fragment>\n }'),
    });
    mat.uniforms.uTime = this.uTime;
    const N = 2600;
    this.grass = new THREE.InstancedMesh(blade, mat, N);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      let x = 0, z = 0;
      for (let t = 0; t < 8; t++) {
        const a = rr(0, 6.28), d = Math.sqrt(rr(0.09, 1)) * 52;
        x = Math.cos(a) * d;
        z = Math.sin(a) * d;
        const za = Math.atan2(z, x);
        const onPath = ZONES.some((q) => q.id !== 'boss' && d < Math.hypot(q.x, q.z) && Math.abs(Math.atan2(Math.sin(za - Math.atan2(q.z, q.x)), Math.cos(za - Math.atan2(q.z, q.x)))) * d < 2.4);
        if (!onPath) break;
      }
      this.dummy.position.set(x, 0, z);
      this.dummy.rotation.set(0, rr(0, 6), 0);
      this.dummy.scale.setScalar(rr(0.6, 1.35));
      this.dummy.updateMatrix();
      this.grass.setMatrixAt(i, this.dummy.matrix);
      c.setHex(rnd() > 0.82 ? 0x9a5cc8 : rnd() > 0.5 ? 0x3f9a84 : 0x3a6f86);
      this.grass.setColorAt(i, c);
    }
    this.grass.frustumCulled = false;
    this.group.add(this.grass);
  }

  private buildAmbient() {
    const N = 700;
    const pos = new Float32Array(N * 3), seedA = new Float32Array(N), col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = rr(0, 6.28), d = Math.sqrt(rnd()) * 50;
      pos.set([Math.cos(a) * d, rr(0, 12), Math.sin(a) * d], i * 3);
      seedA[i] = rnd();
      c.setHex([0x66ddff, 0xb070ff, 0xffb070, 0x70ffc0][i % 4]).toArray(col, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; attribute float aSeed; attribute vec3 aColor; varying vec3 vC; varying float vA;
        void main(){ vec3 p = position;
          p.y = mod(p.y + uTime*(0.2+aSeed*0.6), 12.0);
          p.x += sin(uTime*0.5 + aSeed*30.0)*1.2; p.z += cos(uTime*0.4 + aSeed*50.0)*1.2;
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          gl_PointSize = min(14.0, (26.0 + aSeed*40.0) / -mv.z);
          vC = aColor; vA = smoothstep(0.0,1.0,p.y)*smoothstep(12.0,8.0,p.y)*(0.5+0.5*sin(uTime*3.0+aSeed*60.0)); }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord-0.5)*2.0; gl_FragColor = vec4(vC*1.8, smoothstep(1.0,0.0,d)*vA); }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    this.group.add(pts);
  }

  private buildLights() {
    this.group.add(new THREE.HemisphereLight(0xa8b8ff, 0x50305a, 1.3));
    const sun = new THREE.DirectionalLight(0xffd2b8, 2.3);
    sun.position.set(18, 28, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -24;
    sc.right = sc.top = 24;
    sc.near = 1;
    sc.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.sun = sun;
    this.group.add(sun, sun.target);
    const rim = new THREE.DirectionalLight(0x6a7cff, 1.1);
    rim.position.set(-20, 14, -18);
    this.group.add(rim);
    for (const [x, y, z, c] of [[0, 8, 0, 0x8a4cff], [-12, 3, 28, 0xff6a2a]]) {
      const l = new THREE.PointLight(c, 60, 26, 1.8);
      l.position.set(x, y, z);
      this.group.add(l);
    }
  }

  private buildDebris() {
    this.debrisMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshToonMaterial({ color: 0xffffff }), MAX_DEBRIS);
    this.debrisMesh.castShadow = true;
    this.debrisMesh.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const body = this.phys.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -30, 0));
      this.phys.createCollider(RAPIER.ColliderDesc.ball(0.14).setCollisionGroups(G_DEBRIS).setRestitution(0.35).setFriction(0.9).setDensity(1), body);
      body.setEnabled(false);
      this.debris.push({ body, life: 0, active: false, size: 0 });
      this.debrisMesh.setMatrixAt(i, zero);
      this.debrisMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.group.add(this.debrisMesh);
  }

  spawnDebris(pos: THREE.Vector3, count: number, color: number, speed: number, size = 0.32) {
    const c = new THREE.Color(color);
    for (let n = 0; n < count; n++) {
      const i = this.di++ % MAX_DEBRIS;
      const d = this.debris[i];
      d.active = true;
      d.life = 2.2 + Math.random();
      d.size = size * (0.5 + Math.random() * 0.9);
      d.body.setEnabled(true);
      d.body.setTranslation({ x: pos.x + (Math.random() - 0.5) * 0.6, y: pos.y + Math.random() * 0.6, z: pos.z + (Math.random() - 0.5) * 0.6 }, true);
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      d.body.setLinvel({ x: Math.cos(a) * s, y: 3 + Math.random() * speed, z: Math.sin(a) * s }, true);
      d.body.setAngvel({ x: Math.random() * 10, y: Math.random() * 10, z: Math.random() * 10 }, true);
      this.debrisMesh.setColorAt(i, c);
    }
    this.debrisMesh.instanceColor!.needsUpdate = true;
  }

  breakProp(b: Breakable) {
    b.alive = false;
    b.mesh.visible = false;
    b.collider.setEnabled(false);
    this.spawnDebris(new THREE.Vector3(b.x, 0.5, b.z), 9, b.color, 6);
  }

  resetProps() {
    for (const b of this.breakables) {
      b.alive = true;
      b.mesh.visible = true;
      b.collider.setEnabled(true);
    }
    for (const d of this.debris) d.life = 0;
  }

  setQuality(q: Quality) {
    this.grass.count = q === 'high' ? 2600 : q === 'medium' ? 1600 : 600;
    const size = q === 'high' ? 2048 : 1024;
    this.sun.castShadow = q !== 'low';
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  update(dt: number, focus: THREE.Vector3) {
    this.uTime.value += dt;
    const t = this.uTime.value;
    for (const f of this.floaters) {
      f.o.position.y = f.y + Math.sin(t * 0.5 + f.p) * 0.8;
      f.o.rotation.y += dt * 0.08;
    }
    this.rune.rotation.y += dt * 0.05;
    (this.rune.material as THREE.MeshBasicMaterial).opacity = 0.32 + Math.sin(t * 1.3) * 0.09;
    this.sun.position.set(focus.x + 18, 28, focus.z + 14);
    this.sun.target.position.set(focus.x, 0, focus.z);
    if (dt <= 0) return;
    this.phys.timestep = Math.min(dt, 1 / 30);
    this.phys.step();
    let dirty = false;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      const d = this.debris[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        d.body.setEnabled(false);
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -30, 0);
      } else {
        const p = d.body.translation(), q = d.body.rotation();
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.quaternion.set(q.x, q.y, q.z, q.w);
        this.dummy.scale.setScalar(d.size * Math.min(1, d.life * 2));
      }
      this.dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.dummy.matrix);
      dirty = true;
    }
    if (dirty) this.debrisMesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.phys.removeCharacterController(this.controller);
    this.phys.free();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
