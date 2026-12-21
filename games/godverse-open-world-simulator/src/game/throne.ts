import * as THREE from 'three';
import { Humanoid } from './models';
import { clamp } from './noise';

/** The Void Throne floats far above the world; only this scene renders while the god sits here. */
export const THRONE_Y = 3000;
export const ORB_COLORS = [0x4fd8ff, 0x7dff9a, 0xc08bff, 0xffd24d];

export interface HoloOrb {
  group: THREE.Group;
  core: THREE.Mesh;
  shell: THREE.Mesh;
  phase: number;
  baseY: number;
  color: number;
}

export class ThroneScene {
  scene = new THREE.Scene();
  stars: THREE.Points;
  orbs: HoloOrb[] = [];
  god: Humanoid;
  private time = 0;
  private autoYaw = 0;
  private key: THREE.DirectionalLight;

  constructor() {
    const S = this.scene;
    S.background = new THREE.Color(0x03040c);

    // starfield
    const N = 1600;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = 320 + Math.random() * 520;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * r;
      pos[i * 3 + 1] = THRONE_Y + u * r * 0.7;
      pos[i * 3 + 2] = Math.sin(a) * s * r;
      c.setHSL(0.55 + Math.random() * 0.14, 0.5, 0.55 + Math.random() * 0.45);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    this.stars.frustumCulled = false;
    S.add(this.stars);

    // platform
    const dark = new THREE.MeshStandardMaterial({ color: 0x14161f, roughness: 0.55, metalness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a520, roughness: 0.3, metalness: 0.85, emissive: 0x3a2800, emissiveIntensity: 0.4 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(24, 26, 2, 56), dark);
    disc.position.y = THRONE_Y - 1; disc.receiveShadow = true;
    S.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(25, 0.32, 8, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    rim.position.y = THRONE_Y + 0.05;
    S.add(rim);
    const inlay = new THREE.Mesh(new THREE.CircleGeometry(23.4, 56).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a1424, roughness: 0.35, metalness: 0.6, emissive: 0x0a2038, emissiveIntensity: 0.5 }));
    inlay.position.y = THRONE_Y + 0.02; inlay.receiveShadow = true;
    S.add(inlay);

    // throne
    const throne = new THREE.Group();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, rot = 0) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z); b.rotation.y = rot; b.castShadow = true; b.receiveShadow = true;
      throne.add(b); return b;
    };
    box(7, 1.4, 7, 0, 0.7, 0, dark);                 // plinth
    box(5, 0.8, 4.6, 0, 1.8, 0.2, gold);             // seat
    box(5, 6, 0.9, 0, 4.7, -2.1, gold);              // back
    box(0.9, 1.7, 4.4, -2.4, 2.6, 0.2, gold);        // arms
    box(0.9, 1.7, 4.4, 2.4, 2.6, 0.2, gold);
    for (const x of [-1.6, 0, 1.6]) {                // crown spikes
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 4), gold);
      spike.position.set(x, 8.2, -2.1); spike.castShadow = true;
      throne.add(spike);
    }
    throne.position.set(0, THRONE_Y, -4);
    S.add(throne);

    // seated god
    this.god = new Humanoid({ skin: 0xe8c9a0, shirt: 0xfff4d8, pants: 0xf0e0b0, hair: 0xffe9a8, shoes: 0xd9a520, scale: 1.15 });
    this.god.root.position.set(0, THRONE_Y + 2.2, -3.8);
    this.god.root.rotation.y = 0;
    S.add(this.god.root);

    // hologram orbs — placeholders for universes & planets until the creation wizard lands
    const arc = [-52, -18, 18, 52];
    for (let i = 0; i < ORB_COLORS.length; i++) {
      const color = ORB_COLORS[i];
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      const shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(core, shell);
      const a = (arc[i] * Math.PI) / 180, R = 14;
      const baseY = THRONE_Y + 5 + (i % 2) * 1.6;
      g.position.set(Math.sin(a) * R, baseY, Math.cos(a) * R * 0.75 + 3);
      this.orbs.push({ group: g, core, shell, phase: i * 1.7, baseY, color });
      S.add(g);
    }

    // lights
    S.add(new THREE.HemisphereLight(0x8fa8ff, 0x141018, 0.75));
    this.key = new THREE.DirectionalLight(0xffe6c0, 1.7);
    this.key.position.set(12, THRONE_Y + 26, 10);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    const sc = this.key.shadow.camera as THREE.OrthographicCamera;
    sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 80;
    this.key.target.position.set(0, THRONE_Y, 0);
    S.add(this.key, this.key.target);
    const glow = new THREE.PointLight(0xffc860, 40, 40, 1.7);
    glow.position.set(0, THRONE_Y + 7, 1);
    S.add(glow);
  }

  compile(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    renderer.compile(this.scene, camera);
  }

  /** Auto-orbit camera around the throne; mouse yaw/pitch (when locked or right-dragging) offsets it. */
  update(dt: number, camera: THREE.PerspectiveCamera, yaw: number, pitch: number) {
    this.time += dt;
    this.autoYaw += dt * 0.1;
    const t = this.time;
    // stars drift, orbs pulse & bob, god breathes
    this.stars.rotation.y = t * 0.004;
    for (const o of this.orbs) {
      o.group.position.y = o.baseY + Math.sin(t * 1.1 + o.phase) * 0.5;
      o.group.rotation.y += dt * 0.6;
      const p = 1 + Math.sin(t * 2.2 + o.phase) * 0.07;
      o.core.scale.setScalar(p);
      o.shell.scale.setScalar(p * 1.05);
      o.shell.rotation.x += dt * 0.35;
      (o.core.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 2.2 + o.phase) * 0.2;
    }
    this.god.pose('kneel', dt, 0, t);
    // camera
    const a = this.autoYaw + yaw;
    const r = 26;
    const h = clamp(7 + pitch * 9, 3, 20) + Math.sin(t * 0.5) * 0.4;
    camera.position.set(Math.sin(a) * r, THRONE_Y + h, Math.cos(a) * r);
    camera.lookAt(0, THRONE_Y + 4, -2);
  }
}
