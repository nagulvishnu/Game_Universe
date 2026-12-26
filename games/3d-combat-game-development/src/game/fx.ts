import * as THREE from "three";

interface Particle {
  alive: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  gravity: number;
  drag: number;
  rot: number;
  spin: number;
  color: THREE.Color;
}

class Pool {
  mesh: THREE.InstancedMesh;
  private items: Particle[] = [];
  private cursor = 0;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, count: number, mat: THREE.Material, private bounce: boolean) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), mat, count);
    this.mesh.frustumCulled = false;
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    const c = new THREE.Color(1, 1, 1);
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, c);
      this.items.push({
        alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1,
        size: 0.1, gravity: 0, drag: 0, rot: 0, spin: 0, color: new THREE.Color(),
      });
    }
    scene.add(this.mesh);
  }

  spawn(): Particle {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.items.length;
    const p = this.items[i];
    p.alive = true;
    return p;
  }

  commitColor(p: Particle) {
    this.mesh.setColorAt(this.items.indexOf(p), p.color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.alive) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.v.y -= p.gravity * dt;
      p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.p.addScaledVector(p.v, dt);
      if (this.bounce && p.p.y < p.size) {
        p.p.y = p.size;
        p.v.y *= -0.4;
        p.v.x *= 0.7;
        p.v.z *= 0.7;
        p.spin *= 0.6;
      }
      p.rot += p.spin * dt;
      const k = p.life / p.max;
      this.dummy.position.copy(p.p);
      this.dummy.rotation.set(p.rot, p.rot * 0.7, 0);
      this.dummy.scale.setScalar(p.size * Math.min(1, k * 1.8));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Effect {
  obj: THREE.Object3D;
  t: number;
  dur: number;
  update: (k: number, dt: number) => void;
}

export interface BurstOpts {
  count?: number;
  speed?: number;
  size?: number;
  life?: number;
  gravity?: number;
  up?: number;
  drag?: number;
}

const slashVert = `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
`;
const slashFrag = `
varying vec2 vP;
uniform float uProgress, uArc, uInner, uOuter, uDir;
uniform vec3 uColor;
void main(){
  float r = (length(vP) - uInner) / (uOuter - uInner);
  float a = atan(vP.y, vP.x);
  float u = (a + uArc * 0.5) / uArc;
  if (uDir < 0.0) u = 1.0 - u;
  float head = min(1.0, uProgress * 2.2);
  if (u > head) discard;
  float trail = smoothstep(head - 0.9, head, u);
  float fade = 1.0 - smoothstep(0.45, 1.0, uProgress);
  float edge = smoothstep(0.0, 0.9, r);
  float rim = smoothstep(0.78, 0.96, r) * (1.0 - smoothstep(0.96, 1.0, r));
  float alpha = trail * fade * (edge * 0.75 + rim * 1.2);
  vec3 col = mix(uColor, vec3(1.0), rim * 0.8 + pow(trail, 6.0) * 0.3);
  gl_FragColor = vec4(col * (0.9 + rim * 0.5), alpha);
}
`;

export class FX {
  private glow: Pool;
  private debris: Pool;
  private effects: Effect[] = [];
  private lights: { light: THREE.PointLight; t: number; dur: number; power: number }[] = [];
  private lightCursor = 0;
  private numbers: { el: HTMLDivElement; pos: THREE.Vector3; t: number; dur: number; vx: number }[] = [];
  trauma = 0;
  aberration = 0;
  flash = 0;
  flashColor = new THREE.Color(1, 1, 1);

  constructor(private scene: THREE.Scene, private overlay: HTMLElement) {
    this.glow = new Pool(
      scene,
      1800,
      new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      false,
    );
    this.debris = new Pool(scene, 600, new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true }), true);
    for (let i = 0; i < 5; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 16, 1.6);
      scene.add(light);
      this.lights.push({ light, t: 1, dur: 1, power: 0 });
    }
  }

  shake(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  screenFlash(color: number, amount: number) {
    this.flashColor.set(color);
    this.flash = Math.max(this.flash, amount * 0.55);
  }

  light(pos: THREE.Vector3, color: number, power = 40, dur = 0.3) {
    const l = this.lights[this.lightCursor];
    this.lightCursor = (this.lightCursor + 1) % this.lights.length;
    l.light.position.set(pos.x, Math.max(1.5, pos.y + 1), pos.z);
    l.light.color.set(color);
    l.power = power;
    l.t = 0;
    l.dur = dur;
  }

  burst(pos: THREE.Vector3, color: number, o: BurstOpts = {}) {
    const { count = 12, speed = 8, size = 0.12, life = 0.45, gravity = 12, up = 2, drag = 2.5 } = o;
    for (let i = 0; i < count; i++) {
      const p = this.glow.spawn();
      p.p.copy(pos);
      p.v.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
      p.v.y = Math.abs(p.v.y) * 0.7 + up * Math.random();
      p.life = p.max = life * (0.6 + Math.random() * 0.7);
      p.size = size * (0.5 + Math.random());
      p.gravity = gravity;
      p.drag = drag;
      p.spin = Math.random() * 10;
      p.color.set(color).multiplyScalar(1.6);
      this.glow.commitColor(p);
    }
  }

  /** single steady particle, for trails and ambient embers */
  mote(pos: THREE.Vector3, color: number, size = 0.12, life = 0.3, vy = 0, jitter = 0.2) {
    const p = this.glow.spawn();
    p.p.copy(pos);
    p.p.x += (Math.random() - 0.5) * jitter;
    p.p.y += (Math.random() - 0.5) * jitter;
    p.p.z += (Math.random() - 0.5) * jitter;
    p.v.set((Math.random() - 0.5) * 0.6, vy, (Math.random() - 0.5) * 0.6);
    p.life = p.max = life;
    p.size = size;
    p.gravity = 0;
    p.drag = 0.5;
    p.spin = 4;
    p.color.set(color).multiplyScalar(1.5);
    this.glow.commitColor(p);
  }

  chunks(pos: THREE.Vector3, color: number, count = 12, size = 0.18, speed = 8) {
    for (let i = 0; i < count; i++) {
      const p = this.debris.spawn();
      p.p.copy(pos);
      p.p.x += (Math.random() - 0.5) * 0.6;
      p.p.y += Math.random() * 0.8;
      p.p.z += (Math.random() - 0.5) * 0.6;
      p.v.set((Math.random() - 0.5) * speed, 2 + Math.random() * speed * 0.8, (Math.random() - 0.5) * speed);
      p.life = p.max = 0.9 + Math.random() * 0.9;
      p.size = size * (0.5 + Math.random());
      p.gravity = 25;
      p.drag = 0.4;
      p.spin = (Math.random() - 0.5) * 18;
      p.color.set(color);
      this.debris.commitColor(p);
    }
  }

  add(obj: THREE.Object3D, dur: number, update: (k: number, dt: number) => void) {
    this.scene.add(obj);
    this.effects.push({ obj, t: 0, dur, update });
    update(0, 0);
  }

  private basic(color: number, opacity = 1) {
    return new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
  }

  ring(pos: THREE.Vector3, radius: number, color: number, dur = 0.45) {
    const mat = this.basic(color);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.12, pos.z);
    this.add(m, dur, (k) => {
      const e = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(0.2 + e * radius);
      mat.opacity = 1 - k;
    });
  }

  /** dark cracked scorch decal that lingers */
  scorch(pos: THREE.Vector3, radius: number, color = 0x000000) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 9), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * 6;
    m.position.set(pos.x, 0.03 + Math.random() * 0.01, pos.z);
    this.add(m, 3, (k) => {
      mat.opacity = 0.5 * (1 - Math.max(0, k - 0.5) * 2);
    });
  }

  pillar(pos: THREE.Vector3, radius: number, color: number, dur = 0.4, height = 8) {
    const mat = this.basic(color);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 16, 1, true), mat);
    m.position.set(pos.x, height / 2, pos.z);
    this.add(m, dur, (k) => {
      m.scale.set(1 - k * 0.8, 1, 1 - k * 0.8);
      mat.opacity = (1 - k) * 0.4;
    });
  }

  sphere(pos: THREE.Vector3, radius: number, color: number, dur = 0.3) {
    const mat = this.basic(color);
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), mat);
    m.position.copy(pos);
    this.add(m, dur, (k) => {
      m.scale.setScalar(radius * (0.3 + 0.7 * (1 - Math.pow(1 - k, 3))));
      mat.opacity = (1 - k) * (1 - k) * 0.45;
    });
  }

  /** sweeping crescent. facing is yaw where 0 = +z. */
  slash(pos: THREE.Vector3, facing: number, arc: number, radius: number, color: number, dir = 1, dur = 0.28, tilt = 0) {
    const inner = radius * 0.35;
    const geo = new THREE.RingGeometry(inner, radius, 40, 1, -arc / 2, arc);
    const mat = new THREE.ShaderMaterial({
      vertexShader: slashVert,
      fragmentShader: slashFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uProgress: { value: 0 }, uArc: { value: arc }, uInner: { value: inner }, uOuter: { value: radius },
        uColor: { value: new THREE.Color(color) }, uDir: { value: dir },
      },
    });
    const m = new THREE.Mesh(geo, mat);
    // lay flat, local +x points towards facing
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -Math.PI / 2;
    const g = new THREE.Group();
    const inside = new THREE.Group();
    inside.rotation.z = tilt;
    inside.add(m);
    g.add(inside);
    g.position.copy(pos);
    g.rotation.y = facing;
    this.add(g, dur, (k) => {
      mat.uniforms.uProgress.value = k;
    });
  }

  lightning(a: THREE.Vector3, b: THREE.Vector3, color = 0x88ccff) {
    const group = new THREE.Group();
    const mat = this.basic(color);
    const segs = 8;
    let prev = a.clone();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 1; i <= segs; i++) {
      const next = a.clone().lerp(b, i / segs);
      if (i < segs) {
        next.x += (Math.random() - 0.5) * 0.9;
        next.y += (Math.random() - 0.5) * 0.9;
        next.z += (Math.random() - 0.5) * 0.9;
      }
      const s = new THREE.Mesh(geo, mat);
      s.position.copy(prev).lerp(next, 0.5);
      s.scale.set(0.09, 0.09, prev.distanceTo(next));
      s.lookAt(next);
      group.add(s);
      prev = next;
    }
    this.add(group, 0.22, (k) => {
      mat.opacity = (1 - k) * (Math.random() > 0.3 ? 1 : 0.4);
    });
  }

  number(pos: THREE.Vector3, text: string, color: string, scale = 1) {
    if (this.numbers.length > 60) {
      this.numbers.shift()!.el.remove();
    }
    const el = document.createElement("div");
    el.textContent = text;
    el.className = "dmg-number";
    el.style.color = color;
    el.style.fontSize = `${20 * scale}px`;
    this.overlay.appendChild(el);
    const p = pos.clone();
    p.y += 2;
    p.x += (Math.random() - 0.5) * 0.7;
    this.numbers.push({ el, pos: p, t: 0, dur: 0.8, vx: (Math.random() - 0.5) * 40 });
  }

  update(dt: number, realDt: number) {
    this.glow.update(dt);
    this.debris.update(dt);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t += dt;
      const k = Math.min(1, e.t / e.dur);
      e.update(k, dt);
      if (k >= 1) {
        this.scene.remove(e.obj);
        disposeObject(e.obj);
        this.effects.splice(i, 1);
      }
    }
    for (const l of this.lights) {
      l.t += dt;
      l.light.intensity = l.power * Math.max(0, 1 - l.t / l.dur);
    }
    this.trauma = Math.max(0, this.trauma - realDt * 1.8);
    this.aberration = Math.max(0, this.aberration - realDt * 3);
    this.flash = Math.max(0, this.flash - realDt * 2.5);
  }

  updateNumbers(dt: number, camera: THREE.Camera, w: number, h: number) {
    const v = new THREE.Vector3();
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.t += dt;
      if (n.t >= n.dur) {
        n.el.remove();
        this.numbers.splice(i, 1);
        continue;
      }
      v.copy(n.pos).project(camera);
      const k = n.t / n.dur;
      const x = ((v.x + 1) / 2) * w + n.vx * k;
      const y = ((1 - v.y) / 2) * h - 50 * (1 - Math.pow(1 - k, 3));
      const pop = k < 0.15 ? 1.9 - k * 6 : 1;
      n.el.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${pop})`;
      n.el.style.opacity = String(k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1);
    }
  }

  dispose() {
    this.numbers.forEach((n) => n.el.remove());
    this.numbers = [];
  }
}

export function disposeObject(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
    else mat?.dispose();
  });
}
