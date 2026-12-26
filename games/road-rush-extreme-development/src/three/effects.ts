import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ENVS, type EnvId } from "../game/world-data";
import { waterTexture } from "./textures";

/** Pooled smoke / dust particles rendered in a single draw call. */
export class Particles {
  points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private data: Float32Array; // size, alpha
  private vel: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private next = 0;
  private mat: THREE.ShaderMaterial;

  constructor(private count: number) {
    this.pos = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.data = new Float32Array(count * 2);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.max = new Float32Array(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("tint", new THREE.BufferAttribute(this.col, 3));
    g.setAttribute("data", new THREE.BufferAttribute(this.data, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute vec3 tint; attribute vec2 data; uniform float scale; varying vec3 vC; varying float vA;
        void main(){ vC=tint; vA=data.y; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(220.0,data.x*scale/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.2,d)*vA; if(a<0.01) discard; gl_FragColor=vec4(vC,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
  }

  emit(p: THREE.Vector3, color: THREE.Color, size: number, life: number, spread = 1) {
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    this.pos.set([p.x + (Math.random() - 0.5) * 0.3, p.y + 0.1, p.z + (Math.random() - 0.5) * 0.3], i * 3);
    this.vel.set([(Math.random() - 0.5) * spread, 0.4 + Math.random() * spread, (Math.random() - 0.5) * spread], i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.data[i * 2] = size;
    this.life[i] = this.max[i] = life;
  }

  update(dt: number) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) {
        this.data[i * 2 + 1] = 0;
        continue;
      }
      this.life[i] -= dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      this.data[i * 2] += dt * 1.6;
      this.data[i * 2 + 1] = Math.max(0, this.life[i] / this.max[i]) * 0.55;
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = a.tint.needsUpdate = a.data.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

/** Sky dome, distant horizon, ocean and ground backdrop. All follow the camera. */
export class Backdrop {
  group = new THREE.Group();
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private mountains: THREE.InstancedMesh;
  private skyline: THREE.InstancedMesh;
  private ocean: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private stars: THREE.Points;

  constructor() {
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1100, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
        vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunColor; uniform vec3 sunDir; varying vec3 vP;
          float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.0),f.x), f.y); }
          void main(){ vec3 d=normalize(vP); vec3 c=mix(bottom, top, pow(clamp(d.y*1.6,0.0,1.0),0.65));
            float s=max(dot(d,normalize(sunDir)),0.0); c+=sunColor*(pow(s,900.0)*3.0+pow(s,24.0)*0.28);
            if(d.y>0.03){ vec2 uv=d.xz/(d.y+0.12)*1.7; float k=n(uv)*0.6+n(uv*2.7)*0.3+n(uv*7.0)*0.1; c=mix(c, mix(bottom,vec3(1.0),0.55), smoothstep(0.55,0.82,k)*0.6*smoothstep(0.03,0.2,d.y)); }
            gl_FragColor=vec4(c,1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -2;
    this.sky.frustumCulled = false;
    this.group.add(this.sky);

    const dummy = new THREE.Object3D();
    const ring = (geo: THREE.BufferGeometry, count: number, fn: (i: number) => void) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ fog: false }), count);
      for (let i = 0; i < count; i++) {
        fn(i);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.frustumCulled = false;
      m.renderOrder = -1;
      this.group.add(m);
      return m;
    };
    this.mountains = ring(new THREE.ConeGeometry(1, 1, 7), 60, (i) => {
      const a = (i / 60) * Math.PI * 2;
      const r = 820 + Math.sin(i * 7.3) * 80;
      const h = 60 + Math.abs(Math.sin(i * 2.17) * 90) + (i % 7 === 0 ? 60 : 0);
      dummy.position.set(Math.sin(a) * r, h / 2 - 20, Math.cos(a) * r);
      dummy.scale.set(80 + Math.abs(Math.cos(i * 3.1)) * 60, h, 90);
      dummy.rotation.y = i;
    });
    this.skyline = ring(new THREE.BoxGeometry(1, 1, 1), 150, (i) => {
      const a = (i / 150) * Math.PI * 2;
      const r = 720 + Math.sin(i * 12.9) * 70;
      const cluster = Math.pow(Math.max(0, Math.sin(a * 3 + 1)), 2);
      const h = 18 + Math.abs(Math.sin(i * 4.7)) * 40 + cluster * 90;
      dummy.position.set(Math.sin(a) * r, h / 2 - 20, Math.cos(a) * r);
      dummy.scale.set(16 + (i % 4) * 5, h, 16);
      dummy.rotation.y = a;
    });

    const water = waterTexture();
    water.repeat.set(160, 160);
    this.ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshStandardMaterial({ map: water, roughness: 0.18, metalness: 0.35 }));
    this.ocean.rotation.x = -Math.PI / 2;
    this.group.add(this.ocean);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshBasicMaterial());
    this.ground.rotation.x = -Math.PI / 2;
    this.group.add(this.ground);

    const sp: number[] = [];
    for (let i = 0; i < 350; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = 0.2 + Math.random() * 1.3;
      sp.push(Math.cos(e) * Math.sin(a) * 1000, Math.sin(e) * 1000, Math.cos(e) * Math.cos(a) * 1000);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.6 }));
    this.stars.frustumCulled = false;
    this.group.add(this.stars);
  }

  /** Smoothly blend the palette toward the current region. */
  apply(env: EnvId, k: number, camera: THREE.Vector3, roadY: number, groundY: number, time: number) {
    const t = ENVS[env];
    const u = this.sky.material.uniforms;
    u.top.value.lerp(tmp.set(t.skyTop), k);
    u.bottom.value.lerp(tmp.set(t.skyBottom), k);
    u.sunColor.value.lerp(tmp.set(t.sun), k);
    u.sunDir.value.lerp(tmpV.set(...t.sunDir), k);
    this.sky.position.copy(camera);
    this.stars.position.copy(camera);
    this.stars.visible = env === "city";

    const fog = tmp.set(t.fog);
    const city = env === "city" || env === "highway";
    this.mountains.visible = env !== "city";
    this.skyline.visible = city;
    (this.mountains.material as THREE.MeshBasicMaterial).color.lerp(tmp2.set(env === "desert" ? "#8a3f2c" : env === "mountain" ? "#3d5068" : "#4a6a72").lerp(fog, 0.5), k);
    (this.skyline.material as THREE.MeshBasicMaterial).color.lerp(tmp2.set("#2b3552").lerp(fog, 0.5), k);
    const base = roadY - 6;
    this.mountains.position.set(camera.x, base, camera.z);
    this.skyline.position.set(camera.x, base, camera.z);
    this.ocean.visible = env === "coast";
    this.ocean.position.set(camera.x, roadY - 10, camera.z);
    const m = this.ocean.material.map!;
    m.offset.set((camera.x / 15 + time * 0.012) % 1, (-camera.z / 15 + time * 0.02) % 1);
    this.ground.visible = env !== "coast";
    this.ground.material.color.lerp(tmp2.set(t.ground).multiplyScalar(0.8), k);
    this.ground.position.set(camera.x, groundY, camera.z);
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.MeshStandardMaterial | undefined;
      mat?.map?.dispose();
      mat?.dispose();
    });
  }
}

const tmp = new THREE.Color();
const tmp2 = new THREE.Color();
const tmpV = new THREE.Vector3();

/** Radial speed blur used at high speed / nitro. */
export class MotionBlur {
  private composer: EffectComposer;
  private pass: ShaderPass;

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = gl.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(gl, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.pass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, strength: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
        void main(){ vec2 d=vUv-vec2(0.5,0.52); float r=smoothstep(0.16,0.75,length(d)); vec4 c=vec4(0.0);
          for(int i=0;i<8;i++){ c+=texture2D(tDiffuse, vUv-d*strength*r*(float(i)/8.0)); } gl_FragColor=c/8.0; }`,
    });
    this.composer.addPass(this.pass);
    this.composer.addPass(new OutputPass());
  }

  setSize(w: number, h: number, dpr: number) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  render(strength: number) {
    this.pass.uniforms.strength.value = strength;
    this.composer.render();
  }

  dispose() {
    this.composer.renderTarget1.dispose();
    this.composer.renderTarget2.dispose();
    this.composer.dispose();
  }
}
