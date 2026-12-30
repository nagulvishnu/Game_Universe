import * as THREE from "three";
import { clamp, hash2, lerp, smoothstep } from "../core/random";
import { BIOMES, type BiomeId } from "../world/biomes";
import { seasonState, seasonalWeatherTable, snowCoverFor, type SeasonState } from "../world/seasons";
import { dot, uniforms } from "./geo";
import { windowMaterial } from "./structures";

export type Weather = "sunny" | "cloudy" | "rain" | "storm" | "fog" | "snow" | "windy";

const TABLE: Record<BiomeId, [Weather, number][]> = {
  verdant: [["sunny", 0.5], ["cloudy", 0.18], ["rain", 0.14], ["storm", 0.06], ["fog", 0.06], ["windy", 0.06]],
  frost: [["snow", 0.45], ["cloudy", 0.2], ["sunny", 0.2], ["fog", 0.15]],
  solara: [["sunny", 0.7], ["windy", 0.22], ["cloudy", 0.08]],
  azure: [["sunny", 0.5], ["windy", 0.2], ["cloudy", 0.1], ["rain", 0.12], ["storm", 0.08]],
  ember: [["cloudy", 0.45], ["sunny", 0.25], ["storm", 0.2], ["fog", 0.1]],
  crystal: [["sunny", 0.35], ["fog", 0.3], ["cloudy", 0.2], ["rain", 0.15]],
  celestial: [["sunny", 0.55], ["windy", 0.25], ["cloudy", 0.1], ["fog", 0.1]],
  ancient: [["fog", 0.3], ["cloudy", 0.2], ["rain", 0.2], ["storm", 0.12], ["sunny", 0.18]],
};

/** Each region's own haze colour, how strongly it shows, and how far its fog reaches. */
export const REGION_LOOK: Record<BiomeId, { haze: number; amount: number; fogScale: number }> = {
  verdant: { haze: 0xcfe9d0, amount: 0.12, fogScale: 1 },
  frost: { haze: 0xdfeeff, amount: 0.3, fogScale: 0.75 },
  solara: { haze: 0xf2d9a0, amount: 0.22, fogScale: 1.15 },
  azure: { haze: 0xbfeaf5, amount: 0.1, fogScale: 1.3 },
  ember: { haze: 0x8a5a48, amount: 0.3, fogScale: 0.8 },
  crystal: { haze: 0xb7a2ff, amount: 0.25, fogScale: 0.9 },
  celestial: { haze: 0xf5fff0, amount: 0.15, fogScale: 1.4 },
  ancient: { haze: 0x7f9a6a, amount: 0.25, fogScale: 0.8 },
};

/** Weather changes every four in-game hours, deterministically per region and season. */
export function weatherFor(biome: number, day: number, hour: number): Weather {
  const slot = Math.floor((day * 24 + hour) / 4);
  if (slot < 3) return "sunny";
  const id = BIOMES[biome].id;
  const table = seasonalWeatherTable(TABLE[id], id, seasonState(day, hour).id);
  const total = table.reduce((sum, [, p]) => sum + p, 0);
  let roll = hash2(slot, biome, 911) * total;
  for (const [w, p] of table) {
    roll -= p;
    if (roll <= 0) return w;
  }
  return table[0][0];
}

const KEYS = [
  { h: 0, top: 0x070b24, bottom: 0x1b2450, sun: 0x8fa6ff, i: 0.55, amb: 0.85 },
  { h: 4.5, top: 0x10153a, bottom: 0x3a3465, sun: 0x8fa6ff, i: 0.45, amb: 0.85 },
  { h: 6.2, top: 0x4a6fbe, bottom: 0xffb187, sun: 0xffa66b, i: 1.5, amb: 1.0 },
  { h: 8.5, top: 0x3d8ee8, bottom: 0xbfe6ff, sun: 0xfff0d6, i: 2.2, amb: 1.25 },
  { h: 15.5, top: 0x2f7fe0, bottom: 0xc4e8ff, sun: 0xfff4e0, i: 2.3, amb: 1.25 },
  { h: 18.3, top: 0x4b5cab, bottom: 0xff9a6c, sun: 0xff8a50, i: 1.6, amb: 1.0 },
  { h: 20, top: 0x141c4a, bottom: 0x50407a, sun: 0x8fa6ff, i: 0.5, amb: 0.85 },
  { h: 24, top: 0x070b24, bottom: 0x1b2450, sun: 0x8fa6ff, i: 0.55, amb: 0.85 },
];

export class Environment {
  group = new THREE.Group();
  sun = new THREE.DirectionalLight(0xffffff, 2);
  hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 1);
  fog = new THREE.Fog(0xbfe6ff, 300, 7000);
  weather: Weather = "sunny";
  daylight = 1;
  horizon = new THREE.Color();
  private cloud = 0.3;
  private mist = 0;
  private gloom = 0;
  private flash = 0;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private rain: THREE.LineSegments;
  private snowPoints: THREE.Points;
  private fireflies: THREE.Points;
  onThunder: () => void = () => {};

  constructor() {
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(100, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, night: { value: 0 }, cloud: { value: 0.3 }, uTime: uniforms.time },
        vertexShader: "varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float night; uniform float cloud; uniform float uTime; varying vec3 vDir;
          float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          float fb(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.1+3.7; a*=0.5; } return s; }
          void main(){
            vec3 d = normalize(vDir);
            float y = max(d.y, 0.0);
            vec3 col = mix(bottom, top, pow(y, 0.55));
            float s = max(dot(d, sunDir), 0.0);
            col += vec3(1.0,0.72,0.42) * (pow(s, 7.0)*0.3 + smoothstep(0.9993,0.9996,s)*1.4) * (1.0-night);
            float m = max(dot(d, -sunDir), 0.0);
            col += vec3(0.8,0.87,1.0) * (smoothstep(0.9994,0.9996,m) + pow(m,80.0)*0.25) * night;
            vec2 sp = d.xz/(y+0.25)*170.0;
            col += vec3(step(0.9965, h(floor(sp)))) * night * smoothstep(0.02,0.2,d.y) * (0.6+0.4*sin(uTime*2.0+h(floor(sp))*60.0));
            vec2 cp = d.xz/(y+0.16)*1.5 + vec2(uTime*0.006, uTime*0.002);
            float c = smoothstep(0.72-cloud*0.5, 0.95-cloud*0.35, fb(cp));
            float shade = fb(cp*1.9+1.3);
            vec3 cc = mix(vec3(1.0), bottom, 0.3) * mix(1.05, 0.72, shade) * mix(1.0, 0.2, night) * mix(1.0, 0.65, smoothstep(0.7,1.0,cloud));
            col = mix(col, cc, c * smoothstep(0.0, 0.14, d.y));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -55;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = 55;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 300;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.35;

    const scatter = (count: number, w: number, h: number) => {
      const a = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) a.set([(Math.random() - 0.5) * w, Math.random() * h, (Math.random() - 0.5) * w], i * 3);
      return a;
    };
    const rainPos = new Float32Array(1400 * 6);
    const seeds = scatter(1400, 60, 30);
    for (let i = 0; i < 1400; i++) rainPos.set([seeds[i * 3], seeds[i * 3 + 1], seeds[i * 3 + 2], seeds[i * 3], seeds[i * 3 + 1] + 0.9, seeds[i * 3 + 2]], i * 6);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    this.rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xaecbff, transparent: true, opacity: 0.45 }));
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(scatter(1800, 60, 30), 3));
    this.snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, map: dot(), depthWrite: false, transparent: true, opacity: 0.9 }));
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute("position", new THREE.BufferAttribute(scatter(90, 44, 4), 3));
    this.fireflies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: 0xd9ff6a, size: 0.14, map: dot(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    for (const p of [this.rain, this.snowPoints, this.fireflies]) p.frustumCulled = false;
    this.group.add(this.sky, this.sun, this.sun.target, this.hemi, this.rain, this.snowPoints, this.fireflies);
  }

  update(dt: number, hour: number, weather: Weather, biome: BiomeId, camera: THREE.Vector3, focus: THREE.Vector3, day = 0) {
    this.weather = weather;
    const season: SeasonState = seasonState(day, hour);
    const k0 = 1 - Math.pow(0.2, dt);
    uniforms.seasonTint.value.setRGB(season.tint[0], season.tint[1], season.tint[2]);
    uniforms.snow.value = lerp(uniforms.snow.value, snowCoverFor(biome, season, weather === "snow"), k0 * 0.5);
    let i = 0;
    while (KEYS[i + 1].h < hour) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = clamp((hour - a.h) / (b.h - a.h || 1), 0, 1);
    const k = 1 - Math.pow(0.2, dt);
    this.cloud = lerp(this.cloud, { sunny: 0.3, cloudy: 0.75, rain: 0.9, storm: 1, fog: 0.6, snow: 0.8, windy: 0.45 }[weather], k);
    this.mist = lerp(this.mist, weather === "fog" ? 1 : weather === "storm" ? 0.55 : weather === "snow" ? 0.5 : weather === "rain" ? 0.4 : 0, k);
    this.gloom = lerp(this.gloom, weather === "storm" ? 0.55 : weather === "rain" ? 0.35 : weather === "cloudy" ? 0.15 : 0, k);
    uniforms.wind.value = lerp(uniforms.wind.value, weather === "storm" ? 1.5 : weather === "windy" ? 1.2 : weather === "rain" ? 0.8 : 0.4, k);
    uniforms.wet.value = lerp(uniforms.wet.value, weather === "rain" || weather === "storm" ? 1 : 0, k * 0.5);

    const u = this.sky.material.uniforms;
    u.top.value.setHex(a.top).lerp(new THREE.Color(b.top), t);
    u.bottom.value.setHex(a.bottom).lerp(new THREE.Color(b.bottom), t);
    const night = 1 - smoothstep(4.8, 7, hour) * (1 - smoothstep(18, 20.2, hour));
    this.daylight = 1 - night;
    if (biome === "ember") { u.top.value.lerp(new THREE.Color(0x4a2a35), 0.55); u.bottom.value.lerp(new THREE.Color(0xd9764a), 0.45 * this.daylight); }
    const region = REGION_LOOK[biome];
    u.bottom.value.lerp(new THREE.Color(region.haze), region.amount * (0.35 + 0.65 * this.daylight));
    const grey = new THREE.Color(0x76808f).multiplyScalar(0.25 + 0.75 * this.daylight);
    u.top.value.lerp(grey, this.gloom);
    u.bottom.value.lerp(grey, this.gloom + this.mist * 0.3);
    u.cloud.value = this.cloud;
    u.night.value = night;
    const angle = ((hour - 6) / 12) * Math.PI;
    const dir = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.35).normalize();
    u.sunDir.value.copy(dir);
    const lightDir = dir.y < 0.02 ? dir.clone().negate() : dir.clone();
    lightDir.y = Math.max(lightDir.y, 0.28);
    lightDir.normalize();
    this.sun.position.copy(focus).addScaledVector(lightDir, 120);
    this.sun.target.position.copy(focus);
    this.sun.color.setHex(a.sun).lerp(new THREE.Color(b.sun), t);
    this.sun.intensity = lerp(a.i, b.i, t) * (1 - this.gloom * 0.7);
    this.hemi.color.copy(u.bottom.value).lerp(new THREE.Color(0xffffff), 0.45);
    this.hemi.groundColor.setHex(biome === "ember" ? 0x6a3020 : 0x6f7a62);
    this.hemi.intensity = lerp(a.amb, b.amb, t);

    if (weather === "storm" && Math.random() < dt * 0.12) { this.flash = 1; setTimeout(() => this.onThunder(), 500 + Math.random() * 1500); }
    this.flash = Math.max(0, this.flash - dt * 6);
    this.hemi.intensity += this.flash * 1.4;

    this.horizon.copy(u.bottom.value);
    this.fog.color.copy(u.bottom.value);
    this.fog.near = lerp(350, 25, this.mist);
    this.fog.far = lerp(8500, 320, this.mist) * region.fogScale;
    this.sky.position.copy(camera);
    windowMaterial.color.setHex(0x6c88a8).lerp(new THREE.Color(0xffd27a), night);

    this.rain.visible = weather === "rain" || weather === "storm";
    this.snowPoints.visible = weather === "snow" || (biome === "ember" && weather === "cloudy");
    (this.snowPoints.material as THREE.PointsMaterial).color.setHex(biome === "ember" ? 0xff9a5a : 0xffffff);
    this.fireflies.visible = night > 0.6 && (biome === "verdant" || biome === "ancient" || biome === "crystal") && !this.rain.visible;
    if (this.rain.visible) fall(this.rain, dt * 26, dt * uniforms.wind.value * 3, 2);
    if (this.snowPoints.visible) fall(this.snowPoints, dt * (biome === "ember" ? -1.2 : 2.2), dt * uniforms.wind.value * 2, 1);
    this.rain.position.set(focus.x, focus.y - 8, focus.z);
    this.snowPoints.position.copy(this.rain.position);
    this.fireflies.position.set(focus.x, focus.y, focus.z);
    if (this.fireflies.visible) {
      const p = this.fireflies.geometry.attributes.position as THREE.BufferAttribute;
      const time = uniforms.time.value;
      for (let n = 0; n < p.count; n++) p.setY(n, 0.8 + (n % 7) * 0.45 + Math.sin(time * 1.3 + n) * 0.5);
      p.needsUpdate = true;
    }
  }
}

function fall(obj: THREE.LineSegments | THREE.Points, dy: number, dx: number, stride: number) {
  const p = obj.geometry.attributes.position as THREE.BufferAttribute;
  const a = p.array as Float32Array;
  for (let i = 0; i < p.count; i += stride) {
    let y = a[i * 3 + 1] - dy, x = a[i * 3] + dx;
    if (y < 0) y += 30;
    if (y > 30) y -= 30;
    if (x > 30) x -= 60;
    a[i * 3] = x;
    a[i * 3 + 1] = y;
    if (stride === 2) {
      a[i * 3 + 3] = x;
      a[i * 3 + 4] = y + 0.9;
    }
  }
  p.needsUpdate = true;
}
