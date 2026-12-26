/* Compact polygonal arena with themed scenery and ambient motion. */
import * as THREE from 'three';
import { ARENA_RADIUS } from '../engine/world';
import type { Particles } from './particles';
import { C, GEO, glowSprite } from './styles';
import { floorTexture, runeTexture } from './textures';
import type { Theme } from './themes';

export class Arena {
  group = new THREE.Group();
  private floaters: { o: THREE.Object3D; y: number; a: number; s: number }[] = [];
  private spinners: THREE.Object3D[] = [];
  private runes: THREE.MeshBasicMaterial[] = [];
  private owned: (THREE.Material | THREE.BufferGeometry)[] = [];
  private flashT = 3;
  private flashV = 0;
  private hemi: THREE.HemisphereLight;

  constructor(private T: Theme, shadows: boolean) {
    const g = this.group;
    const own = <M extends THREE.Material | THREE.BufferGeometry>(m: M) => { this.owned.push(m); return m; };
    const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o }));
    const stone = std(T.floor), dark = std(T.line, { roughness: 1 });
    const glow = std(T.accent, { emissive: T.accent, emissiveIntensity: 1.4 });
    const glow2 = std(T.accent2, { emissive: T.accent2, emissiveIntensity: 0.9 });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m;
    };

    this.hemi = new THREE.HemisphereLight(T.hemi[0], T.hemi[1], T.hemi[2] * 1.4);
    const sun = new THREE.DirectionalLight(T.sun, T.sunI);
    sun.position.set(9, 18, 8);
    if (shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      const cam = sun.shadow.camera;
      cam.left = cam.bottom = -20; cam.right = cam.top = 20; cam.far = 50;
    }
    g.add(this.hemi, sun);

    /* floor & plinth */
    const floorMat = own(new THREE.MeshStandardMaterial({ map: floorTexture(T.floor, T.line, T.accent), roughness: 0.8, metalness: 0.15 }));
    const floor = add(own(new THREE.CircleGeometry(ARENA_RADIUS + 1.2, 48).rotateX(-Math.PI / 2)), floorMat, 0, 0, 0);
    floor.receiveShadow = shadows;
    add(own(new THREE.CylinderGeometry(ARENA_RADIUS + 1.2, ARENA_RADIUS - 2, 3, 12, 1, true)), dark, 0, -1.5, 0);
    add(own(new THREE.ConeGeometry(ARENA_RADIUS - 2, 9, 12)), dark, 0, -7.5, 0).rotation.x = Math.PI;

    /* glowing elemental symbols */
    const runeMat = (color: string, opacity: number) => {
      const m = own(new THREE.MeshBasicMaterial({ map: runeTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.runes.push(m); m.userData.o = opacity; return m;
    };
    const center = add(GEO.groundPlane, runeMat(T.accent, 0.15), 0, 0.015, 0, 6.5);
    this.spinners.push(center);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.spinners.push(add(GEO.groundPlane, runeMat(i % 2 ? T.accent2 : T.accent, 0.2), Math.cos(a) * 11.5, 0.02, Math.sin(a) * 11.5, 1.5));
    }

    /* boundary */
    add(own(new THREE.TorusGeometry(ARENA_RADIUS + 0.2, 0.09, 6, 96)), glow, 0, 0.08, 0).rotation.x = Math.PI / 2;
    const barrier = own(new THREE.MeshBasicMaterial({ color: T.accent, transparent: true, opacity: 0.05, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    add(own(new THREE.CylinderGeometry(ARENA_RADIUS + 0.2, ARENA_RADIUS + 0.2, 0.8, 64, 1, true)), barrier, 0, 0.4, 0);

    /* pillars — the near side stays low so it never blocks the camera */
    const pillarGeo = own(new THREE.CylinderGeometry(0.45, 0.6, 1, 8));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12, r = ARENA_RADIUS + 1.1;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = z > 6 ? 0.8 : 4.2 - (i % 3) * 0.5;
      add(GEO.box, dark, x, 0.3, z, 1.6, 0.6, 1.6).rotation.y = -a;
      add(pillarGeo, stone, x, h / 2 + 0.5, z, 1, h, 1);
      add(GEO.box, dark, x, h + 0.65, z, 1.3, 0.3, 1.3).rotation.y = -a;
      const gem = add(GEO.octa, i % 2 ? glow2 : glow, x, h + 1.55, z, 0.32, 0.55, 0.32);
      this.floaters.push({ o: gem, y: h + 1.55, a: i, s: 1 });
      const halo = glowSprite(C(i % 2 ? T.accent2 : T.accent), 2.6, 0.45);
      gem.add(halo); halo.scale.set(7, 4.5, 1);
    }

    /* sky */
    const sky = own(new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: C(T.skyTop) }, b: { value: C(T.skyBottom) } },
      vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 v; void main(){ float h = normalize(v).y; vec3 c = mix(b, a, smoothstep(-0.25,0.45,h)); c *= 0.75 + 0.25*smoothstep(-1.0,-0.2,h); gl_FragColor = vec4(c,1.0); }',
    }));
    add(own(new THREE.SphereGeometry(150, 24, 16)), sky, 0, 0, 0).renderOrder = -10;
    const starN = 500, sp = new Float32Array(starN * 3);
    for (let i = 0; i < starN; i++) {
      const a = Math.random() * 6.28, y = Math.random() * 1.4 - 0.5, r = Math.sqrt(Math.max(0.05, 1 - y * y)) * 120;
      sp.set([Math.cos(a) * r, y * 120, Math.sin(a) * r], i * 3);
    }
    const sg = own(new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    g.add(new THREE.Points(sg, own(new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: T.id === 'nature' || T.id === 'frozen' ? 0.25 : 0.75, fog: false }))));

    /* distant floating rocks + themed scenery */
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + Math.random() * 0.2, r = 27 + Math.random() * 20, y = -9 + Math.random() * 11;
      const rock = new THREE.Group();
      rock.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const s = 1.2 + Math.random() * 2.6;
      const piece = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, yy: number, z: number, sx: number, sy = sx, sz = sx) => {
        const m = new THREE.Mesh(geo, mat); m.position.set(x, yy, z); m.scale.set(sx, sy, sz); rock.add(m); return m;
      };
      piece(GEO.dodeca, stone, 0, 0, 0, s, s * 0.6, s);
      piece(GEO.cone, dark, 0, -s * 0.8, 0, s * 0.7, s * 1.3, s * 0.7).rotation.x = Math.PI;
      if (i % 2 === 0) {
        if (T.id === 'nature') { piece(GEO.cone, std('#2f7a3a'), 0, s * 1.3, 0, s * 0.6, s * 1.9, s * 0.6); piece(GEO.cone, std('#48a048'), s * 0.5, s, 0.3, s * 0.35, s * 1.1, s * 0.35); }
        else if (T.id === 'ember') piece(GEO.lowSphere, glow, 0, s * 0.5, 0, s * 0.5, s * 0.14, s * 0.5);
        else if (T.id === 'celestial') { const t = piece(GEO.thinTorus, glow, 0, s * 1.5, 0, s); this.spinners.push(t); piece(GEO.lowSphere, glow2, 0, s * 1.5, 0, s * 0.35); }
        else if (T.id === 'shadow') piece(GEO.cone, dark, 0, s * 1.4, 0, s * 0.18, s * 2.6, s * 0.18);
        else for (let k = 0; k < 3; k++) piece(GEO.octa, k ? glow2 : glow, (k - 1) * s * 0.45, s * (k ? 0.8 : 1.2), 0, s * 0.18, s * (k ? 0.6 : 1), s * 0.18).rotation.z = (k - 1) * -0.3;
      }
      g.add(rock);
      this.floaters.push({ o: rock, y, a: i * 1.7, s: 3 });
    }
  }

  update(dt: number, time: number, P: Particles) {
    for (const f of this.floaters) f.o.position.y = f.y + Math.sin(time * 0.6 + f.a) * 0.14 * f.s;
    this.spinners.forEach((s, i) => { s.rotation.y = time * (i % 2 ? 0.12 : -0.09); });
    for (const m of this.runes) m.opacity = m.userData.o * (0.8 + Math.sin(time * 1.6) * 0.3);

    const kind = this.T.ambient;
    for (let i = 0; i < P.count(dt * (kind === 'rain' ? 150 : kind === 'snow' ? 50 : 16)); i++) {
      const x = (Math.random() - 0.5) * 40, z = (Math.random() - 0.5) * 40, c = C(Math.random() < 0.6 ? this.T.accent : this.T.accent2);
      if (kind === 'ember') P.emit({ x, y: 0.1, z, vy: 1 + Math.random() * 1.6, vx: Math.random() - 0.5, color: c, life: 3, size: 0.18, end: 0.02 });
      else if (kind === 'snow') P.emit({ x, y: 9, z, vy: -2.4, vx: 0.7, color: C('#ffffff'), life: 3.6, size: 0.15, end: 0.15, alpha: 0.8 });
      else if (kind === 'rain') P.emit({ x, y: 11, z, vy: -22, vx: 2, color: C('#8fa8e0'), life: 0.48, size: 0.18, end: 0.18, alpha: 0.55 });
      else if (kind === 'leaf') P.emit({ x, y: 6, z, vy: -1, vx: 1 + Math.random(), color: c, life: 5, size: 0.24, end: 0.24, shape: 2, solid: true });
      else if (kind === 'wisp') P.emit({ x, y: 0.2 + Math.random() * 2, z, vy: 0.4, vx: Math.random() - 0.5, color: c, life: 3, size: 0.45, end: 0.05, alpha: 0.5 });
      else P.emit({ x, y: 0.2 + Math.random() * 4, z, vy: 0.3, color: c, life: 2.4, size: kind === 'glint' ? 0.34 : 0.24, end: 0.02, shape: 4, alpha: 0.8 });
    }
    if (kind === 'rain') {
      this.flashT -= dt;
      if (this.flashT <= 0) { this.flashT = 3 + Math.random() * 6; this.flashV = 1; }
      this.flashV *= Math.exp(-dt * 6);
      this.hemi.intensity = this.T.hemi[2] * 1.4 + this.flashV * 3 * (Math.sin(time * 50) > 0 ? 1 : 0.4);
    }
  }

  dispose() { this.owned.forEach((o) => o.dispose()); }
}
