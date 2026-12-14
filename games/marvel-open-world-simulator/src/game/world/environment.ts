// Sky, day/night cycle, lighting, fog and weather (rain, thunderstorms)
import * as THREE from 'three';
import type { FX } from '../core/fx';
import type { AudioSys } from '../core/audio';

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm';
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = (h: number) => new THREE.Color(h);

export class Environment {
  scene: THREE.Scene;
  sky: THREE.Mesh; stars: THREE.Points; sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  rain: THREE.LineSegments; rainU: { uTime: { value: number }; uCam: { value: THREE.Vector3 }; uAlpha: { value: number } };
  skyU: Record<string, { value: any }>;
  time = 10; weather: Weather = 'clear'; wTimer = 80;
  rainAmt = 0; cloud = 0; target = { rain: 0, cloud: 0 };
  flash = 0; strikeTimer = 6; underground = false;
  night = 0; enabledWeather = true; dayCycle = true;
  fx: FX; audio: AudioSys;
  sunDir = new THREE.Vector3(); shadowSize = 60; stormForce = 0;
  private cDay = { top: C(0x2f78d8), hor: C(0xbfe2ff), fog: C(0xb9d6f0), sun: C(0xfff0d8), hemiS: C(0xcfe6ff), hemiG: C(0x6a7a58) };
  private cDusk = { top: C(0x3a3c86), hor: C(0xff9060), fog: C(0xd8987a), sun: C(0xff9a58), hemiS: C(0xffb48a), hemiG: C(0x5a4a4a) };
  private cNight = { top: C(0x0a1230), hor: C(0x2b3b72), fog: C(0x1a2a52), sun: C(0x9ab4e8), hemiS: C(0x718fc8), hemiG: C(0x2a3350) };
  private tmp = { top: new THREE.Color(), hor: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), hemiS: new THREE.Color(), hemiG: new THREE.Color() };
  private gray = C(0x66707c);

  constructor(scene: THREE.Scene, fx: FX, audio: AudioSys, shadowSize: number) {
    this.scene = scene; this.fx = fx; this.audio = audio;
    scene.fog = new THREE.Fog(0xb9d6f0, 60, 700);
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night;
        void main(){ float y = max(vD.y, 0.0); vec3 c = mix(hor, top, pow(y, 0.55));
          float s = max(dot(normalize(vD), normalize(sunDir)), 0.0);
          c += sunCol * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.25);
          if (vD.y < 0.0) c = mix(hor, hor*0.7, min(1.0,-vD.y*4.0));
          gl_FragColor = vec4(c, 1.0); }`,
    }));
    this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI * 2, e = Math.acos(Math.random() * 0.98 + 0.02); sp[i * 3] = Math.sin(e) * Math.cos(a) * 1300; sp[i * 3 + 1] = Math.cos(e) * 1300; sp[i * 3 + 2] = Math.sin(e) * Math.sin(a) * 1300; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false; scene.add(this.stars);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.sun.castShadow = shadowSize > 0;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6a7a58, 1); scene.add(this.hemi);
    // rain
    const N = 2200; const seed = new Float32Array(N * 6), end = new Float32Array(N * 2), pos = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const a = Math.random(), b = Math.random(), c = Math.random(); for (let k = 0; k < 2; k++) { seed.set([a, b, c], i * 6 + k * 3); end[i * 2 + k] = k; } }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3)); rg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    rg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.rainU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAlpha: { value: 0 } };
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime; uniform vec3 uCam; attribute vec3 aSeed; attribute float aEnd;
        void main(){ vec3 box = vec3(70.0, 45.0, 70.0); vec3 p = aSeed * box; p.y -= uTime * (30.0 + aSeed.x * 12.0);
          vec3 q = mod(p - uCam, box) - box * 0.5; vec3 w = uCam + q; w.y += aEnd * 1.1; w.x += aEnd * 0.18;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: 'uniform float uAlpha; void main(){ gl_FragColor = vec4(0.78, 0.86, 1.0, uAlpha * 0.42); }',
    }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
  }

  setWeather(w: Weather, dur = 90) {
    this.weather = w; this.wTimer = dur;
    this.target.rain = w === 'storm' ? 1 : w === 'rain' ? 0.65 : 0;
    this.target.cloud = w === 'storm' ? 1 : w === 'rain' ? 0.8 : w === 'cloudy' ? 0.5 : 0;
  }
  forceStorm(sec: number) { this.stormForce = sec; this.setWeather('storm', sec + 8); }
  get clock() { const h = Math.floor(this.time) % 24, m = Math.floor((this.time % 1) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  get weatherLabel() { return this.weather === 'storm' ? 'Thunderstorm' : this.weather === 'rain' ? 'Rain' : this.weather === 'cloudy' ? 'Overcast' : 'Clear'; }

  update(dt: number, cam: THREE.Camera, focus: THREE.Vector3, playerPos: THREE.Vector3) {
    if (this.dayCycle) this.time = (this.time + dt / 30) % 24;
    // weather state
    if (this.stormForce > 0) this.stormForce -= dt;
    this.wTimer -= dt;
    if (this.wTimer <= 0) {
      if (!this.enabledWeather) this.setWeather('clear', 120);
      else { const r = Math.random(); this.setWeather(r < 0.5 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.9 ? 'rain' : 'storm', 70 + Math.random() * 70); }
    }
    const k = Math.min(1, dt * 0.4);
    this.rainAmt += (this.target.rain - this.rainAmt) * k; this.cloud += (this.target.cloud - this.cloud) * k;
    // time of day palette
    const e = Math.sin(((this.time - 6) / 12) * Math.PI);
    const day = smooth(0.08, 0.5, e), night = 1 - smooth(-0.3, 0.08, e); const dusk = Math.max(0, 1 - day - night);
    this.night = Math.min(1, night + dusk * 0.35 + this.cloud * 0.25 * (1 - night));
    const T = this.tmp;
    for (const key of ['top', 'hor', 'fog', 'sun', 'hemiS', 'hemiG'] as const) {
      T[key].copy(this.cDay[key]).multiplyScalar(day).add(this.cDusk[key].clone().multiplyScalar(dusk)).add(this.cNight[key].clone().multiplyScalar(night));
    }
    const dark = 1 - this.cloud * 0.45;
    for (const key of ['top', 'hor', 'fog'] as const) { T[key].lerp(this.gray.clone().multiplyScalar(0.2 + day * 0.7 + dusk * 0.4), this.cloud * 0.65); }
    // flash from lightning
    this.flash = Math.max(0, this.flash - dt * 3.5);
    const fl = this.flash;
    if (this.rainAmt > 0.6 && this.enabledWeather || this.stormForce > 0) {
      this.strikeTimer -= dt;
      if (this.strikeTimer <= 0) {
        this.strikeTimer = 3.5 + Math.random() * 7;
        this.flash = 1;
        const a = Math.random() * 6.28, d = 60 + Math.random() * 220;
        const p = new THREE.Vector3(playerPos.x + Math.cos(a) * d, 0, playerPos.z + Math.sin(a) * d);
        if (!this.underground) { this.fx.strike(p, 0xc8e0ff, 120); this.audio.play('lightning', p, 0.9); setTimeout(() => this.audio.play('thunder', null, 0.9), 200 + d * 3); }
      }
    }
    const sunI = (day * 2.6 + dusk * 1.3 + night * 0.95) * dark;
    this.sunDir.set(Math.cos(((this.time - 6) / 12) * Math.PI) * 0.85, Math.max(0.15, Math.abs(e)) * 1, 0.4).normalize();
    if (e < 0) this.sunDir.x *= -1;
    const dirToSky = this.sunDir.clone();
    (this.skyU.sunDir.value as THREE.Vector3).set(this.sunDir.x, e >= 0 ? e : -e * 0 + 0.0, this.sunDir.z); // sun disc only visible when above horizon
    if (e < 0) (this.skyU.sunDir.value as THREE.Vector3).set(0, -1, 0);
    else (this.skyU.sunDir.value as THREE.Vector3).set(Math.cos(((this.time - 6) / 12) * Math.PI), e, 0.35).normalize();
    this.skyU.sunCol.value.copy(T.sun); this.skyU.night.value = night;
    this.skyU.top.value.copy(T.top).addScalar(fl * 0.35); this.skyU.hor.value.copy(T.hor).addScalar(fl * 0.4);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.min(1, night * (1 - this.cloud * 0.8));
    this.sky.position.copy(cam.position); this.stars.position.copy(cam.position);
    // lights
    this.sun.color.copy(T.sun); this.sun.intensity = sunI * (this.underground ? 0 : 1);
    this.hemi.color.copy(T.hemiS); this.hemi.groundColor.copy(T.hemiG);
    this.hemi.intensity = (day * 1.0 + dusk * 0.8 + night * 0.8) * dark + fl * 2.5;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(T.fog).addScalar(fl * 0.2); fog.far = (this.farBase) * (1 - this.rainAmt * 0.55); fog.near = 40 - this.rainAmt * 25;
    if (this.underground) {
      fog.color.setHex(0x0a1018); fog.near = 10; fog.far = 140; this.hemi.color.setHex(0x8aa8c8); this.hemi.groundColor.setHex(0x303a48); this.hemi.intensity = 1.5; this.sun.intensity = 0;
      this.skyU.top.value.setHex(0x0a1018); this.skyU.hor.value.setHex(0x0a1018); (this.stars.material as THREE.PointsMaterial).opacity = 0; this.night = 0.6;
    }
    this.scene.background = null;
    // shadow follows focus
    const snap = 4;
    const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
    const sd = this.underground ? new THREE.Vector3(0.2, 1, 0.1).normalize() : dirToSky;
    this.sun.position.set(fx + sd.x * 160, Math.max(focus.y, 0) + sd.y * 160, fz + sd.z * 160);
    this.sun.target.position.set(fx, Math.max(focus.y, 0), fz); this.sun.target.updateMatrixWorld();
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera; const s = this.shadowSize;
    if (sc.right !== s) { sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 1; sc.far = 420; sc.updateProjectionMatrix(); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.6; }
    // rain
    this.rain.visible = this.rainAmt > 0.04 && !this.underground;
    this.rainU.uTime.value += dt; this.rainU.uCam.value.copy(cam.position); this.rainU.uAlpha.value = this.rainAmt;
    this.audio.setRain(this.underground ? 0 : this.rainAmt, this.cloud);
  }
  farBase = 700;
  dispose() { this.rain.geometry.dispose(); this.sky.geometry.dispose(); this.stars.geometry.dispose(); }
}
