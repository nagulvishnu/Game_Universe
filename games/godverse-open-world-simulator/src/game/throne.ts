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
  ring: THREE.Group | null;
  label: THREE.Sprite | null;
  /** null = the "ignite" ghost hologram (opens the creator) */
  universeId: string | null;
  /** azimuth used to swing the camera in front of this hologram on select */
  azimuth: number;
  phase: number;
  baseY: number;
  color: number;
}

export interface HoloUniverse {
  id: string;
  name: string;
  color: number;
  /** one entry per planet — its environment color, for the orbiting dots */
  planets: number[];
}

export class ThroneScene {
  scene = new THREE.Scene();
  stars: THREE.Points;
  orbs: HoloOrb[] = [];
  god: Humanoid;
  /** camera yaw target — when set, the view eases in front of that hologram */
  focus: number | null = null;
  /** auto-orbit enabled (paused while a hologram is selected) */
  orbit = true;
  private sig = '';
  private ray = new THREE.Raycaster();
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

    // holograms mirror the real universes — the ghost invites the first creation
    this.syncUniverses([]);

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
    if (this.focus !== null) {
      // ease the view in front of the selected hologram
      let d = (this.focus - yaw - this.autoYaw) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      this.autoYaw += d * (1 - Math.exp(-dt * 3));
    } else if (this.orbit) this.autoYaw += dt * 0.1;
    const t = this.time;
    // stars drift, holograms pulse & bob, god sits and breathes
    this.stars.rotation.y = t * 0.004;
    for (const o of this.orbs) {
      o.group.position.y = o.baseY + Math.sin(t * 1.1 + o.phase) * 0.5;
      o.group.rotation.y += dt * 0.6;
      if (o.ring) o.ring.rotation.y += dt * 0.55;
      const p = 1 + Math.sin(t * 2.2 + o.phase) * 0.07;
      o.core.scale.setScalar(p);
      o.shell.scale.setScalar(p * 1.05);
      o.shell.rotation.x += dt * 0.35;
      (o.core.material as THREE.MeshBasicMaterial).opacity = (o.universeId ? 0.75 : 0.3) + Math.sin(t * 2.2 + o.phase) * 0.2;
    }
    this.god.pose('sit', dt, 0, t);
    // camera
    const a = this.autoYaw + yaw;
    const r = 26;
    const h = clamp(7 + pitch * 9, 3, 20) + Math.sin(t * 0.5) * 0.4;
    camera.position.set(Math.sin(a) * r, THRONE_Y + h, Math.cos(a) * r);
    camera.lookAt(0, THRONE_Y + 4, -2);
  }

  // ---------------- universe holograms ----------------
  /** Rebuild the floating holograms so they mirror the universes that exist (ghost when none). */
  syncUniverses(list: HoloUniverse[]) {
    const sig = list.map((u) => `${u.id}|${u.name}|${u.color}|${u.planets.join(',')}`).join(';') || 'ghost';
    if (sig === this.sig) return;
    this.sig = sig;
    for (const o of this.orbs) this.killOrb(o);
    this.orbs = [];
    const n = list.length;
    const angles = n <= 1 ? [0] : n === 2 ? [-30, 30] : n === 3 ? [-45, 0, 45] : [-58, -20, 20, 58];
    if (n === 0) {
      this.orbs.push(this.buildOrb({ universeId: null, name: 'IGNITE A UNIVERSE', color: 0x9fb4d8, planets: [], angle: 0, ghost: true, idx: 0 }));
      return;
    }
    list.forEach((u, i) => {
      this.orbs.push(this.buildOrb({ universeId: u.id, name: u.name, color: u.color, planets: u.planets, angle: angles[i] ?? 0, ghost: false, idx: i }));
    });
  }

  private buildOrb(o: { universeId: string | null; name: string; color: number; planets: number[]; angle: number; ghost: boolean; idx: number }): HoloOrb {
    const color = o.ghost ? 0x9fb4d8 : o.color;
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(o.ghost ? 0.95 : 1.3, 1),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o.ghost ? 0.3 : 0.9 }),
    );
    const shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(o.ghost ? 1.5 : 2.0, 1),
      new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: o.ghost ? 0.3 : 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    g.add(core, shell);
    // orbiting planet dots — one per world in the universe
    let ring: THREE.Group | null = null;
    if (o.planets.length > 0) {
      ring = new THREE.Group();
      ring.rotation.x = 0.55;
      for (let i = 0; i < o.planets.length; i++) {
        const a = (i / o.planets.length) * Math.PI * 2;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: o.planets[i] }));
        dot.position.set(Math.cos(a) * 2.9, 0, Math.sin(a) * 2.9);
        ring.add(dot);
      }
      g.add(ring);
    }
    const label = makeLabel(o.name, o.ghost ? 'CLICK TO CREATE' : `${o.planets.length} WORLD${o.planets.length === 1 ? '' : 'S'}`, o.ghost ? '#9fb4d8' : `#${o.color.toString(16).padStart(6, '0')}`);
    if (label) { label.position.y = o.ghost ? 2.5 : 3.1; g.add(label); }
    const a = (o.angle * Math.PI) / 180, R = 14;
    const baseY = THRONE_Y + 5 + (o.idx % 2) * 1.6;
    g.position.set(Math.sin(a) * R, baseY, Math.cos(a) * R * 0.75 + 3);
    g.userData.orb = true;
    const orb: HoloOrb = { group: g, core, shell, ring, label, universeId: o.universeId, azimuth: Math.atan2(g.position.x, g.position.z), phase: o.idx * 1.7, baseY, color };
    g.userData.orbRef = orb;
    this.scene.add(g);
    return orb;
  }

  private killOrb(o: HoloOrb) {
    this.scene.remove(o.group);
    o.group.traverse((c) => {
      const m = c as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
  }

  /** Raycast the holograms; returns the picked orb or null (empty space). */
  pick(ndc: THREE.Vector2, camera: THREE.Camera): HoloOrb | null {
    camera.updateMatrixWorld();
    // no renderer has necessarily run this frame (or at all, headless) — refresh world matrices
    for (const o of this.orbs) o.group.updateMatrixWorld(true);
    this.ray.setFromCamera(ndc, camera);
    const hits = this.ray.intersectObjects(this.orbs.map((o) => o.group), true);
    for (const h of hits) {
      let obj: THREE.Object3D | null = h.object;
      while (obj) {
        const ref = obj.userData.orbRef as HoloOrb | undefined;
        if (ref) return ref;
        obj = obj.parent;
      }
    }
    return null;
  }
}

/** Canvas label sprite; returns null in headless (test) environments. */
function makeLabel(title: string, sub: string, color: string): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, 512, 128);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4,8,20,0.55)';
    ctx.beginPath(); ctx.roundRect(16, 12, 480, 104, 24); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText(title.length > 18 ? `${title.slice(0, 17)}…` : title, 256, 62, 452);
    ctx.fillStyle = color;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(sub, 256, 100, 452);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    spr.scale.set(7.4, 1.85, 1);
    return spr;
  } catch {
    return null;
  }
}
