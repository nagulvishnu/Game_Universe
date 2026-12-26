/** The living megacity: sky, skyline, district scenery, holograms and air traffic. */
import { Stars } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ENVS, envIndexAt, hash, hillAt } from "../game/config";
import { world } from "../game/runtime";
import { Batch, GEO, MAT, useBatch } from "./batch";

const fogUniforms = { uFog: { value: new THREE.Color(ENVS[0].fog) }, uDensity: { value: ENVS[0].fogDensity }, uTime: { value: 0 } };

const buildingMat = new THREE.ShaderMaterial({
  uniforms: fogUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vLocal; varying vec3 vN; varying vec3 vTint; varying vec3 vScale; varying float vDepth; varying float vSeed;
    void main() {
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vScale = sc; vLocal = position * sc; vN = normal; vTint = instanceColor;
      vSeed = fract(sc.x * 7.13 + sc.y * 3.71 + sc.z * 1.37) * 100.0;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uFog; uniform float uDensity; uniform float uTime;
    varying vec3 vLocal; varying vec3 vN; varying vec3 vTint; varying vec3 vScale; varying float vDepth; varying float vSeed;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      float side = step(0.5, abs(vN.x));
      vec2 uv = vec2(mix(vLocal.x, vLocal.z, side), vLocal.y + vScale.y * 0.5);
      float halfW = 0.5 * mix(vScale.x, vScale.z, side);
      vec3 col = mix(vec3(0.003, 0.004, 0.012), vec3(0.016, 0.014, 0.045), uv.y / max(vScale.y, 1.0));
      col *= 1.0 + side * 0.5;
      if (abs(vN.y) < 0.5) {
        vec2 g = uv / vec2(1.1, 1.5);
        vec2 cell = floor(g); vec2 f = fract(g);
        float lit = step(0.68, h(cell + vSeed));
        float mask = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.72);
        float aa = clamp(max(fwidth(g.x), fwidth(g.y)) * 1.6 - 0.3, 0.0, 1.0);
        float w = mix(mask * lit, 0.09, aa);
        vec3 wc = mix(vTint, vec3(0.75, 0.82, 1.0), step(0.8, h(cell.yx + vSeed)));
        col += wc * w * (0.55 + 0.45 * h(vec2(cell.y, vSeed)));
        float edge = step(halfW - 0.22, abs(uv.x)) * step(0.55, h(vec2(vSeed, 2.0)));
        float band = step(0.965, fract(uv.y / 13.0 + h(vec2(vSeed, 5.0)))) * step(0.4, h(vec2(vSeed, 9.0)));
        float roofline = step(vScale.y - 0.4, uv.y);
        col += vTint * max(edge, max(band, roofline)) * 1.7;
        // travelling light pulse on some towers
        float pulse = step(0.85, h(vec2(vSeed, 3.0))) * smoothstep(0.06, 0.0, abs(fract(uv.y / 40.0 - uTime * 0.18) - 0.5));
        col += vTint * pulse * 0.8;
      }
      float fog = 1.0 - exp(-uDensity * uDensity * vDepth * vDepth * 0.55);
      gl_FragColor = vec4(mix(col, uFog, fog * 0.96), 1.0);
      #include <colorspace_fragment>
    }`,
});

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: { uTop: { value: new THREE.Color(ENVS[0].sky) }, uHorizon: { value: new THREE.Color(ENVS[0].horizon) }, uFog: fogUniforms.uFog },
  vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uFog; varying vec3 vP;
    void main(){
      float y = normalize(vP).y;
      vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.42, y));
      c = mix(c, uFog, smoothstep(0.08, -0.12, y));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

function adTexture(title: string, sub: string, c1: string, c2: string) {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 160;
  const g = cv.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 256, 160);
  grad.addColorStop(0, c1 + "66");
  grad.addColorStop(1, c2 + "22");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = c1;
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 154);
  g.textAlign = "center";
  g.fillStyle = "#ffffff";
  g.shadowColor = c1;
  g.shadowBlur = 16;
  g.font = "900 44px system-ui, sans-serif";
  g.fillText(title, 128, 82, 232);
  g.fillStyle = c2;
  g.font = "700 20px system-ui, sans-serif";
  g.fillText(sub, 128, 122, 232);
  g.shadowBlur = 0;
  g.fillStyle = "rgba(0,0,0,0.28)";
  for (let y = 0; y < 160; y += 5) g.fillRect(0, y, 256, 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ADS: [string, string, string, string][] = [
  ["ネオン", "NEO-TOKYO RAMEN", "#ff2bd6", "#ffd23f"],
  ["VOLT//", "CHARGE THE NIGHT", "#2ee6ff", "#ffffff"],
  ["SYNTHA", "DREAM IN COLOUR", "#8a5bff", "#2ee6ff"],
  ["ORBITAL", "FLY TO MARS 2199", "#ff8a1f", "#ffd9a0"],
  ["KINETIQ", "ANTI-GRAV LABS", "#19f5c1", "#ffffff"],
  ["未来都市", "MIRAI CITY", "#3d7bff", "#ff9de2"],
  ["VELOCITY", "RIDE THE NEON", "#2ee6ff", "#ff2bd6"],
  ["CYBRA", "UPGRADE YOURSELF", "#ff3d7f", "#7df3ff"],
];

function Holograms() {
  const meshes = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 0.625);
    const mats = ADS.map((a) => new THREE.MeshBasicMaterial({ map: adTexture(...a), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    return Array.from({ length: 10 }, () => new THREE.Mesh(geo, mats[0])).map((m, i) => {
      m.userData.mats = mats;
      m.userData.i = i;
      return m;
    });
  }, []);
  useFrame(() => {
    const pd = world.dist;
    const spacing = 30;
    const first = Math.floor((pd - 10) / spacing);
    for (let n = 0; n < meshes.length; n++) {
      const slot = first + n;
      const m = meshes[((slot % meshes.length) + meshes.length) % meshes.length];
      const d = slot * spacing + 12;
      const env = envIndexAt(d);
      const side = slot % 2 === 0 ? -1 : 1;
      m.visible = env !== 4 && slot >= 0;
      if (!m.visible) continue;
      const size = 6 + hash(slot) * 5;
      const flick = hash(slot + Math.floor(world.time * 9)) > 0.96 ? 0.3 : 1;
      m.material = (m.userData.mats as THREE.MeshBasicMaterial[])[Math.floor(hash(slot * 3.3) * ADS.length)];
      m.position.set(side * (10.5 + hash(slot * 7) * 3), 5 + hash(slot * 5) * 7 + Math.sin(world.time + slot) * 0.3 + hillAt(d) - hillAt(pd), pd - d);
      m.rotation.y = -side * (0.45 + Math.sin(world.time * 0.6 + slot) * 0.12);
      m.scale.set(size, size * flick, 1);
    }
  });
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

interface Pens {
  tower: Batch;
  solid: Batch;
  glow: Batch;
  ghost: Batch;
  ring: Batch;
  arch: Batch;
  cyl: Batch;
  gem: Batch;
}

const PERF = { towerRows: 3 };
export const setCityDetail = (rows: number) => (PERF.towerRows = rows);

function drawSkyline(P: Pens, pd: number, base: number) {
  const spacing = 15;
  const first = Math.floor((pd - 30) / spacing);
  const count = Math.ceil((world.drawDist + 100) / spacing);
  for (let i = first; i < first + count; i++) {
    const d = i * spacing;
    const envI = envIndexAt(d);
    if (envI === 4) continue;
    const env = ENVS[envI];
    const z = pd - d;
    for (let side = -1; side <= 1; side += 2) {
      for (let r = 0; r < PERF.towerRows; r++) {
        const k = i * 13 + r * 101 + (side + 1) * 1009;
        if (r === 0 && (envI === 1 || envI === 2) && hash(k + 4) < 0.5) continue;
        const h = (22 + hash(k) * 38 + r * 20) * env.buildingScale;
        const w = 6 + hash(k + 1) * 6 + r * 2;
        const x = side * (16 + r * 17 + hash(k + 2) * 7);
        const bottom = -34 - base * 0.3;
        const color = env.windows[Math.floor(hash(k + 3) * env.windows.length)];
        P.tower.add(x, bottom + h / 2, z + hash(k + 5) * 5, w, h, w * (0.7 + hash(k + 6) * 0.5), color);
        // stepped crowns and antennae
        if (hash(k + 7) > 0.65) P.tower.add(x, bottom + h + 3, z + hash(k + 5) * 5, w * 0.55, 6, w * 0.5, color);
        if (hash(k + 8) > 0.75) P.glow.add(x, bottom + h + 9, z + hash(k + 5) * 5, 0.15, 7, 0.15, color, 1.6);
      }
    }
  }
}

function drawDistrict(P: Pens, pd: number, base: number, t: number) {
  const spacing = 8;
  const first = Math.floor((pd - 16) / spacing);
  const count = Math.ceil((world.drawDist + 20) / spacing);
  for (let i = first; i < first + count; i++) {
    if (i < 0) continue;
    const d = i * spacing;
    const env = envIndexAt(d);
    const E = ENVS[env];
    const y = hillAt(d) - base;
    const z = pd - d;
    const r = hash(i * 17.3);
    const side = hash(i * 3.1) > 0.5 ? 1 : -1;
    // district border gate
    if (envIndexAt(d - spacing) !== env) {
      for (const s of [-1, 1]) {
        P.solid.add(s * 6.2, y + 4, z, 0.8, 8.5, 1.2, "#1a2036");
        P.glow.add(s * 5.75, y + 4, z + 0.62, 0.16, 8, 0.05, E.edge, 2.6);
      }
      P.solid.add(0, y + 8.6, z, 13.2, 1.2, 1.2, "#1a2036");
      P.glow.add(0, y + 8, z + 0.62, 11.5, 0.16, 0.05, E.line, 2.6);
      P.glow.add(0, y + 9.2, z + 0.62, 11.5, 0.08, 0.05, E.edge, 2.2);
    }
    // support pylons under the elevated road
    if (i % 4 === 0 && env !== 4) {
      P.solid.add(0, y - 19, z, 1.8, 36, 1.8, "#121726");
      P.glow.add(0, y - 4, z + 0.92, 0.12, 5, 0.04, E.edge, 1.5);
    }

    switch (env) {
      case 0: // Neon Downtown
        if (i % 2 === 0) {
          const c = E.windows[i % 4 === 0 ? 0 : 1];
          P.solid.add(side * 7, y + 2, z, 0.25, 9, 0.25, "#1b2038");
          P.glow.add(side * 7, y + 4.5, z, 0.8, 3.6, 0.15, c, 1.2);
          for (let n = 0; n < 4; n++) P.glow.add(side * 7, y + 3.3 + n * 0.8, z + 0.09, 0.5, 0.4, 0.02, "#ffffff", 0.6 + 0.5 * hash(i + n + Math.floor(t * 2)));
        }
        if (i % 9 === 0) P.arch.add(0, y - 0.5, z, 15, 17, 6, E.edge, 1.8);
        break;
      case 1: // Cyber Highway
        for (const s of [-1, 1]) {
          P.solid.add(s * 6.4, y + 0.4, z, 0.2, 1.2, 0.2, "#38425c");
          P.glow.add(s * 6.4, y + 1.05, z, 0.1, 0.1, spacing, "#2ee6ff", 1.5);
          // neighbouring elevated lanes with streaking traffic
          P.solid.add(s * 11, y - 5, z, 5.5, 0.5, spacing + 0.1, "#161d30");
          P.glow.add(s * 13.8, y - 4.7, z, 0.12, 0.12, spacing, "#3d7bff", 1.6);
          const u = ((t * 40 * s + i * 17) % 80 + 80) % 80;
          if (u < spacing) P.glow.add(s * 10, y - 4.4, z - u, 1.4, 0.4, 3.2, s > 0 ? "#ff3b6b" : "#fff2c4", 1.8);
        }
        if (i % 8 === 0) {
          for (const s of [-1, 1]) P.solid.add(s * 6.6, y + 3.5, z, 0.3, 7.5, 0.3, "#2a3350");
          P.solid.add(0, y + 7.2, z, 13.5, 0.3, 0.4, "#2a3350");
          for (let l = -1; l <= 1; l++) {
            P.glow.add(l * 3, y + 6.5, z + 0.2, 2.4, 0.9, 0.05, "#0b6b5a", 1.2);
            P.glow.add(l * 3, y + 6.5, z + 0.24, 0.3, 0.3, 0.02, "#ffffff", 1.4, 0, 0, Math.PI / 4);
          }
        }
        break;
      case 2: // Sky District
        if (i % 7 === 0) {
          const h = y + 9 + r * 5;
          P.solid.add(0, h, z, 40, 0.8, 3, "#2b2850");
          P.glow.add(0, h - 0.45, z + 1.52, 40, 0.14, 0.05, "#ff8ad0", 1.8);
          for (let n = -6; n <= 6; n++) P.glow.add(n * 3, h + 0.8, z, 0.08, 1, 0.08, "#9ad8ff", 1.4);
        }
        // rooftops skimming just below the track
        if (i % 4 === 1) {
          for (const s of [-1, 1]) {
            const x = s * (10.5 + hash(i + s * 7) * 2);
            const top = y - 0.6 - hash(i * 2 + s) * 1.6;
            P.tower.add(x, top - 17, z, 8, 34, 14, s > 0 ? "#ff9de2" : "#9ad8ff");
            P.solid.add(x - s, top + 0.5, z - 3, 1.8, 1, 2.4, "#4a4670");
            P.solid.add(x + s * 2, top + 0.35, z + 3, 1.2, 0.7, 1.2, "#5a557f");
            P.ring.add(x, top + 0.08, z + 1, 4, 4, 3, "#ffd27a", 1.6, Math.PI / 2);
            P.glow.add(x - s * 3.9, top + 0.1, z, 0.12, 0.12, 14, "#ff8ad0", 1.8);
          }
        }
        for (const s of [-1, 1]) {
          P.ghost.add(s * (13 + r * 20), y - 14 - hash(i + s) * 9, z, 12 + r * 14, 1.4, 9, "#b06aa8", 0.35);
          if (i % 3 === 0) P.glow.add(s * 8, y + 1.5 + Math.sin(t * 2 + i) * 0.5, z, 0.4, 0.4, 0.4, "#ffd27a", 2, t, t);
        }
        break;
      case 3: // Industrial Sector
        for (const s of [-1, 1]) {
          P.cyl.add(s * 7.2, y + 0.4, z, 0.9, spacing, 0.9, "#4a3426", 1, Math.PI / 2);
          P.cyl.add(s * 7.2, y + 1.6, z, 0.45, spacing, 0.45, "#5c4a3a", 1, Math.PI / 2);
          P.glow.add(s * 7.2, y + 0.9, z, 1, 0.1, 0.3, "#ff8a1f", 1.6);
        }
        if (i % 3 === 0) {
          const x = side * (11 + r * 5);
          P.cyl.add(x, y - 2, z, 2.6, 22, 2.6, "#2f2522");
          P.ring.add(x, y + 9, z, 2.8, 2.8, 6, "#ff4d12", 2, Math.PI / 2);
          for (let n = 0; n < 4; n++) {
            const u = (t * 0.35 + n / 4 + r) % 1;
            P.ghost.add(x + u * 2, y + 10 + u * 9, z, 1.4 + u * 3, 1.4 + u * 2, 1.4 + u * 3, "#7a5a50", 0.7 * (1 - u), u, u * 2);
          }
        }
        if (i % 5 === 0) {
          // giant gear
          const x = -side * 9.5;
          const a = t * 0.6 * side;
          P.ring.add(x, y + 3, z, 5, 5, 6, "#ffb000", 0.9);
          for (let n = 0; n < 4; n++) P.solid.add(x, y + 3, z, 6, 0.5, 0.4, "#6b4a22", 1, 0, 0, a + (n * Math.PI) / 4);
          P.glow.add(x, y + 3, z + 0.25, 0.8, 0.8, 0.1, "#ff6a00", 2, 0, 0, a);
        }
        if (i % 11 === 0) {
          P.solid.add(0, y + 8.5, z, 20, 0.6, 0.8, "#c78a0c");
          const hx = Math.sin(t * 0.8 + i) * 4;
          P.solid.add(hx, y + 7.6, z, 0.12, 1.5, 0.12, "#555555");
          P.glow.add(hx, y + 6.8, z, 1, 0.3, 0.8, "#ffb000", 1.3);
        }
        break;
      case 4: {
        // Underground Metro: a continuous tunnel
        for (const s of [-1, 1]) {
          P.solid.add(s * 9.5, y + 3.5, z, 0.6, 9, spacing + 0.1, "#111827");
          P.glow.add(s * 9.15, y + 2.2, z, 0.05, 0.14, spacing, "#4dffb0", 1.1);
          P.glow.add(s * 9.15, y + 4.6, z, 0.05, 0.6, 2.4, "#2ee6ff", i % 2 === 0 ? 1.3 : 0.3);
          P.solid.add(s * 7.3, y - 0.5, z, 3.6, 0.3, spacing + 0.1, "#0c1019");
        }
        P.solid.add(0, y + 8.3, z, 19, 0.5, spacing + 0.1, "#0a0f19");
        for (const s of [-1, 1]) P.glow.add(s * 3, y + 8, z, 0.3, 0.06, 4, "#dffcff", 1.5);
        P.arch.add(0, y + 1.6, z, 18, 12.6, 14, i % 2 === 0 ? "#2ee6ff" : "#4dffb0", 0.75);
        // passing train on the side track
        const u = ((i * spacing + t * 55) % 160 + 160) % 160;
        if (u < 40) {
          P.solid.add(-7.6, y + 1.5, z, 1.9, 2.8, spacing - 0.4, "#4b5573");
          P.glow.add(-6.63, y + 1.9, z, 0.03, 0.7, spacing - 1.5, "#bffcff", 1.3);
        }
        break;
      }
      case 5: // Energy District
        if (i % 2 === 0) {
          P.ring.add(0, y + 2.4, z, 17, 17, 9, i % 4 === 0 ? "#19f5c1" : "#2ee6ff", 1.3 + Math.sin(t * 5 - i) * 0.6);
        }
        if (i % 3 === 0) {
          for (const s of [-1, 1]) {
            const x = s * (11 + r * 4);
            P.cyl.add(x, y - 4, z, 2.4, 18, 2.4, "#123038");
            const pulse = 1.4 + Math.sin(t * 4 + i) * 0.8;
            P.ghost.add(x, y + 7, z, 1.6, 6, 1.6, "#19f5c1", pulse);
            P.glow.add(x, y + 7, z, 0.6, 6, 0.6, "#c8fff0", pulse);
            for (let n = 0; n < 3; n++) P.ring.add(x, y + 5 + n * 2, z, 3.4, 3.4, 3, "#19f5c1", 1.5, Math.PI / 2 + Math.sin(t + n) * 0.2);
          }
        }
        break;
      case 6: // Digital Skyline
        for (const s of [-1, 1]) {
          const h = 1 + hash(i * 5 + s) * 9;
          P.ghost.add(s * (8 + hash(i + s) * 5), y + h + Math.sin(t * 1.5 + i) * 0.8, z, 1.6, 1.6, 1.6, s > 0 ? "#8a5bff" : "#2ee6ff", 1.6, t * 0.5 + i, t * 0.7);
          const col = 2 + Math.abs(Math.sin(t * 3 + i * 0.7 + s)) * 6;
          P.glow.add(s * 6.8, y + col / 2 - 1, z, 0.22, col, 0.22, s > 0 ? "#ff2bd6" : "#2ee6ff", 1.1);
        }
        if (i % 6 === 0) {
          const x = side * 12;
          P.gem.add(x, y + 8, z, 5, 7, 5, "#8a5bff", 0.55, 0, t * 0.5);
          P.ring.add(x, y + 8, z, 9, 9, 3, "#2ee6ff", 1.6, t * 0.6, t * 0.4);
          P.ring.add(x, y + 8, z, 7, 7, 3, "#ff2bd6", 1.6, -t * 0.5, t * 0.7);
        }
        break;
      case 7: // Nightfall District
        if (i % 3 === 0) {
          for (const s of [-1, 1]) {
            P.solid.add(s * 6.3, y + 2.5, z, 0.16, 6, 0.16, "#141420");
            P.glow.add(s * 5.9, y + 5.5, z, 1, 0.14, 0.3, i % 2 === 0 ? "#ff8a1f" : "#ff2bd6", 2.5);
            P.ghost.add(s * 5.9, y + 2.8, z, 0.9, 5.4, 0.9, "#ff8a1f", 0.18);
          }
        }
        // rain
        for (let n = 0; n < 4; n++) {
          const u = (hash(i * 9 + n) + t * 1.3) % 1;
          P.ghost.add((hash(i * 4 + n) - 0.5) * 22, y + 12 - u * 13, z + hash(n + i) * spacing, 0.025, 1.1, 0.025, "#8fb8ff", 1.4);
        }
        break;
    }
  }
}

function AirTraffic() {
  const body = useBatch(GEO.box, MAT.solid, 48);
  const light = useBatch(GEO.box, MAT.glow, 96);
  useFrame(() => {
    body.begin();
    light.begin();
    const underground = envIndexAt(world.dist) === 4;
    for (let i = 0; i < 46 && !underground; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const v = 12 + hash(i) * 30;
      const u = (((hash(i + 50) * 320 + world.time * v * dir - world.dist) % 320) + 320) % 320;
      const z = 20 - u;
      const x = (hash(i + 9) > 0.5 ? 1 : -1) * (9 + hash(i + 3) * 26) * (i % 7 === 0 ? 0.3 : 1);
      const y = 11 + hash(i + 5) * 24;
      const s = 0.7 + hash(i + 7) * 0.8;
      body.add(x, y, z, 1.5 * s, 0.6 * s, 3.4 * s, "#3a4266");
      light.add(x, y - 0.35 * s, z, 1 * s, 0.1, 2.4 * s, i % 3 === 0 ? "#ff2bd6" : "#2ee6ff", 2);
      light.add(x, y, z + dir * 1.8 * s, 0.9 * s, 0.16, 0.2, dir > 0 ? "#ff3b4e" : "#fff2c4", 3);
    }
    body.end();
    light.end();
  });
  return (
    <>
      <primitive object={body.mesh} />
      <primitive object={light.mesh} />
    </>
  );
}

export default function City({ stars }: { stars: number }) {
  const scene = useThree((s) => s.scene);
  const tower = useBatch(GEO.box, buildingMat, 420);
  const solid = useBatch(GEO.box, MAT.solid, 500);
  const glow = useBatch(GEO.box, MAT.glow, 900);
  const ghost = useBatch(GEO.box, MAT.ghost, 260);
  const ring = useBatch(GEO.torus, MAT.glow, 120);
  const arch = useBatch(GEO.arch, MAT.glow, 50);
  const cyl = useBatch(GEO.cyl, MAT.solid, 120);
  const gem = useBatch(GEO.octa, MAT.ghost, 12);
  const sky = useRef<THREE.Group>(null);
  const starGroup = useRef<THREE.Group>(null);
  const tmp = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    scene.fog = new THREE.FogExp2(ENVS[0].fog, ENVS[0].fogDensity);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame(({ camera }, delta) => {
    const pd = world.dist;
    const base = hillAt(pd);
    const env = ENVS[envIndexAt(pd + 30)];
    const k = 1 - Math.exp(-1.4 * Math.min(delta, 0.05));
    fogUniforms.uFog.value.lerp(tmp.set(env.fog), k);
    fogUniforms.uDensity.value += (env.fogDensity - fogUniforms.uDensity.value) * k;
    fogUniforms.uTime.value = world.time;
    skyMat.uniforms.uTop.value.lerp(tmp.set(env.sky), k);
    skyMat.uniforms.uHorizon.value.lerp(tmp.set(env.horizon), k);
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(fogUniforms.uFog.value);
      fog.density = fogUniforms.uDensity.value;
    }
    sky.current?.position.copy(camera.position);
    if (starGroup.current) starGroup.current.visible = envIndexAt(pd) !== 4;

    const pens: Pens = { tower, solid, glow, ghost, ring, arch, cyl, gem };
    Object.values(pens).forEach((b: Batch) => b.begin());
    drawSkyline(pens, pd, base);
    drawDistrict(pens, pd, base, world.time);
    // the Spire and its halo dominate the horizon
    if (envIndexAt(pd) !== 4) {
      tower.add(34, 40, -330, 16, 190, 16, "#2ee6ff");
      tower.add(-58, 20, -350, 22, 130, 22, "#ff2bd6");
      ring.add(34, 108, -322, 56, 56, 10, "#ff2bd6", 2.2, 1.25, 0.2);
      ring.add(34, 108, -322, 72, 72, 6, "#2ee6ff", 1.6, 1.4, -0.25);
    }
    Object.values(pens).forEach((b: Batch) => b.end());
  });

  return (
    <>
      <group ref={sky}>
        <mesh material={skyMat} renderOrder={-10} frustumCulled={false}>
          <sphereGeometry args={[450, 24, 16]} />
        </mesh>
      </group>
      <group ref={starGroup}>{stars > 0 && <Stars radius={280} depth={60} count={stars} factor={6} fade speed={0.5} />}</group>
      {[tower, solid, glow, ghost, ring, arch, cyl, gem].map((b, i) => (
        <primitive key={i} object={b.mesh} />
      ))}
      <Holograms />
      <AirTraffic />
    </>
  );
}
