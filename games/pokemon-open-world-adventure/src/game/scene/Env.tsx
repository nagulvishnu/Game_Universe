import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rt } from '../rt';
import { useGame } from '../store';
import { waveAt, smooth, heightAt, regionAt, biomeAt } from '../world/terrain';
import { CAVE_BY_ID, CAVE_COLORS } from '../data/caves';
import { QUAL, terrainUniforms } from './chunks';
import { night } from './structures';

const C = (s: string) => new THREE.Color(s);
const DAY_TOP = C('#3f8cf5'), DAY_HOR = C('#bde6ff'), SET_HOR = C('#ff9455'), SET_TOP = C('#5a5aa8'), NIGHT_TOP = C('#04061a'), NIGHT_HOR = C('#121a3c');
const lerpC = (o: THREE.Color, a: THREE.Color, b: THREE.Color, t: number) => o.copy(a).lerp(b, t);
const REGION_HAZE: Record<string, THREE.Color> = { verdant: C('#b7d7ac'), azure: C('#9cdeec'), flame: C('#c58c78'), skylands: C('#c9c3eb'), sanctuary: C('#b4e7cd'), metropolis: C('#c6cbdc') };
const blendedHaze = C('#b7d7ac');
const COL_GREY = C('#8a94a0'), COL_ASH = C('#7a3a2a'), COL_ASH_TOP = C('#3a2a30'), COL_WHITE = C('#ffffff');

export function sunElev(h: number) { return Math.sin(((h - 6) / 12) * Math.PI); }

const skyVert = `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`;
const skyFrag = `uniform vec3 uTop; uniform vec3 uHor; varying vec3 vP; void main(){ float h = clamp(vP.y,-0.2,1.0); float t = pow(max(h,0.0),0.55); vec3 c = mix(uHor,uTop,t); if(vP.y<0.0) c = mix(uHor, uHor*0.7, -vP.y*3.0); gl_FragColor = vec4(c,1.0);} `;

const waterVert = `
uniform float uTime; varying vec3 vW; varying vec3 vN;
float wave(vec2 p){ return sin(p.x*0.11+uTime*1.3)*0.22 + sin(p.y*0.15-uTime*1.7)*0.16 + sin((p.x+p.y)*0.23+uTime*2.1)*0.08; }
void main(){ vec4 w = modelMatrix * vec4(position,1.0); float h = wave(w.xz); w.y += h; vW = w.xyz;
 float dx = cos(w.x*0.11+uTime*1.3)*0.11*0.22 + cos((w.x+w.z)*0.23+uTime*2.1)*0.23*0.08; float dz = -cos(w.z*0.15-uTime*1.7)*0.15*0.16 + cos((w.x+w.z)*0.23+uTime*2.1)*0.23*0.08;
 vN = normalize(vec3(-dx*6.0,1.0,-dz*6.0)); gl_Position = projectionMatrix * viewMatrix * w; }`;
const waterFrag = `
uniform vec3 uFog; uniform float uFogN; uniform float uFogF; uniform vec3 uSun; uniform vec3 uDeep; uniform vec3 uShallow; uniform float uTime; uniform vec3 uCam; uniform float uLight;
varying vec3 vW; varying vec3 vN;
void main(){ vec3 V = normalize(uCam - vW); vec3 n = normalize(vN); float f = pow(1.0 - max(dot(n,V),0.0), 3.0);
 float sp = pow(max(dot(reflect(-uSun,n),V),0.0), 80.0);
 float ripple = sin(vW.x*0.7+uTime*2.0)*sin(vW.z*0.6-uTime*1.6)*0.5+0.5;
 vec3 base = mix(uDeep, uShallow, ripple*0.35 + f*0.5);
 vec3 col = base*uLight + vec3(sp)*1.2*uLight + f*0.25*uFog;
 float d = length(uCam - vW); float fg = smoothstep(uFogN,uFogF,d);
 col = mix(col, uFog, fg);
 float a = mix(0.7, 0.92, f); if (uCam.y < 0.0) a = 0.55;
 gl_FragColor = vec4(col, a*(1.0-fg*0.6)); }`;

export default function Env() {
  const { scene, gl } = useThree();
  const quality = useGame((s) => s.settings.quality);
  const sky = useRef<THREE.Mesh>(null!);
  const sun = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const water = useRef<THREE.Mesh>(null!);
  const sunMesh = useRef<THREE.Mesh>(null!), moonMesh = useRef<THREE.Mesh>(null!);
  const stars = useRef<THREE.Points>(null!);
  const clouds = useRef<THREE.InstancedMesh>(null!);
  const rain = useRef<THREE.LineSegments>(null!);
  const motes = useRef<THREE.Points>(null!);
  const lightning = useRef<THREE.AmbientLight>(null!);

  const skyMat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: { uTop: { value: DAY_TOP.clone() }, uHor: { value: DAY_HOR.clone() } }, side: THREE.BackSide, depthWrite: false, fog: false }), []);
  const waterMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: waterVert, fragmentShader: waterFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uFog: { value: new THREE.Color() }, uFogN: { value: 60 }, uFogF: { value: 400 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uDeep: { value: C('#0d5a9a') }, uShallow: { value: C('#3fd0d8') }, uCam: { value: new THREE.Vector3() }, uLight: { value: 1 } },
  }), []);
  const starGeo = useMemo(() => {
    const p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.28, r = Math.sqrt(1 - u * u); p[i * 3] = Math.cos(a) * r * 900; p[i * 3 + 1] = Math.abs(u) * 900 + 40; p[i * 3 + 2] = Math.sin(a) * r * 900; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return g;
  }, []);
  const rainGeo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(1400 * 6), 3)); return g; }, []);
  const moteGeo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(500 * 3), 3)); return g; }, []);
  const cloudData = useMemo(() => Array.from({ length: 34 }, () => ({ x: (Math.random() - 0.5) * 2600, y: 330 + Math.random() * 120, z: (Math.random() - 0.5) * 2600, s: 60 + Math.random() * 90 })), []);
  const tmp = useMemo(() => ({ top: new THREE.Color(), hor: new THREE.Color(), fog: new THREE.Color(), grey: new THREE.Color(), ash: new THREE.Color(), sunTmp: new THREE.Vector3(), m: new THREE.Matrix4(), sunDir: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), s: new THREE.Vector3(), ls: 0, lt: 0 }), []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const cam = state.camera;
    const q = QUAL[quality];
    const rainN = Math.floor(1400 * q.particles), moteN = Math.floor(500 * q.particles);
    rainGeo.setDrawRange(0, rainN * 2); moteGeo.setDrawRange(0, moteN);
    const uiPaused = !!(useGame.getState().panel || useGame.getState().dialogue);
    const player = rt.player;
    const t = state.clock.elapsedTime;
    rt.time2 = t;
    // ---------------- time & weather
    if (rt.playing && !useGame.getState().panel) rt.time = (rt.time + dt * 0.05 * rt.timeScale) % 24;
    const W = rt.weather;
    const reg = player ? regionAt(player.pos.x, player.pos.z) : null;
    if (rt.playing && !useGame.getState().panel) {
      W.t += dt;
      if (W.t > W.next) {
        W.t = 0; W.next = 80 + Math.random() * 140;
        const r = Math.random();
        W.kind = r < 0.5 ? 'clear' : r < 0.7 ? 'rain' : r < 0.85 ? 'fog' : 'storm';
        if (reg?.id === 'flame' && W.kind === 'rain') W.kind = 'fog';
        if (rt.mega.active && rt.mega.form === 'charizard-mega-y') W.kind = 'clear';
      }
    }
    const target = W.kind === 'clear' ? 0 : W.kind === 'fog' ? 0.5 : W.kind === 'rain' ? 0.7 : 1;
    W.k += (target - W.k) * Math.min(1, dt * 0.4);
    const raining = W.kind === 'rain' || W.kind === 'storm';
    const flameK = player ? smooth(420, 230, Math.hypot(player.pos.x - 500, player.pos.z + 80)) : 0;
    W.ash += (flameK - W.ash) * Math.min(1, dt);
    // ---------------- sky colors
    const elev = sunElev(rt.time);
    const dayK = smooth(-0.12, 0.28, elev);
    const setK = (1 - Math.abs(elev) / 0.35) * (elev > -0.2 && elev < 0.35 ? 1 : 0);
    lerpC(tmp.top, NIGHT_TOP, DAY_TOP, dayK); lerpC(tmp.hor, NIGHT_HOR, DAY_HOR, dayK);
    if (setK > 0) { tmp.hor.lerp(SET_HOR, Math.max(0, setK) * 0.8); tmp.top.lerp(SET_TOP, Math.max(0, setK) * 0.4); }
    tmp.grey.copy(COL_GREY).multiplyScalar(0.3 + dayK * 0.7);
    tmp.hor.lerp(tmp.grey, W.k * 0.6); tmp.top.lerp(tmp.grey, W.k * 0.55);
    if (W.ash > 0.01) { tmp.ash.copy(COL_ASH).multiplyScalar(0.4 + dayK * 0.6); tmp.hor.lerp(tmp.ash, W.ash * 0.55); tmp.top.lerp(COL_ASH_TOP, W.ash * 0.4); }
    const under = cam.position.y < waveAt(cam.position.x, cam.position.z, t) - 0.1 && heightAt(cam.position.x, cam.position.z) < 0;
    rt.cam.under = under;
    tmp.fog.copy(tmp.hor);
    if (reg) { blendedHaze.lerp(REGION_HAZE[reg.id], Math.min(1, dt * 0.5)); tmp.fog.lerp(blendedHaze, 0.12 * dayK); }
    let fogN = q.fog * 0.35, fogF = q.fog * (1 - W.k * 0.55 - W.ash * 0.25);
    if (under) { tmp.fog.set('#0b5d86').multiplyScalar(0.35 + dayK * 0.65); fogN = 2; fogF = 70; tmp.top.copy(tmp.fog); tmp.hor.copy(tmp.fog); }
    const inCave = !!rt.cave && !!CAVE_BY_ID[rt.cave];
    const inInterior = !!rt.interior;
    if (inCave) { const cc = CAVE_COLORS[CAVE_BY_ID[rt.cave!].theme]; tmp.fog.setHex(cc.fog); fogN = 2; fogF = CAVE_BY_ID[rt.cave!].radius * 1.6; tmp.top.copy(tmp.fog); tmp.hor.copy(tmp.fog); }
    if (inInterior) { tmp.fog.set('#15131c'); fogN = 2; fogF = 48; tmp.top.copy(tmp.fog); tmp.hor.copy(tmp.fog); }
    skyMat.uniforms.uTop.value.copy(tmp.top); skyMat.uniforms.uHor.value.copy(tmp.hor);
    if (!scene.fog) scene.fog = new THREE.Fog(tmp.fog, fogN, fogF);
    const fog = scene.fog as THREE.Fog; fog.color.copy(tmp.fog); fog.near = fogN; fog.far = fogF;
    scene.background = tmp.fog;
    // ---------------- lights
    const ang = ((rt.time - 6) / 12) * Math.PI;
    tmp.sunDir.set(Math.cos(ang) * 0.6, Math.sin(ang), 0.5 + Math.cos(ang) * 0.3).normalize();
    const moon = elev < 0;
    const l = sun.current;
    const center = player ? player.pos : cam.position;
    if (moon) tmp.sunDir.multiplyScalar(-1);
    l.position.copy(center).addScaledVector(tmp.sunDir, 140); l.target.position.copy(center); l.target.updateMatrixWorld();
    l.intensity = moon ? 0.35 : (0.15 + 1.15 * Math.max(0, elev)) * (1 - W.k * 0.5);
    l.color.set(moon ? '#9ab0ff' : setK > 0.2 ? '#ffc890' : '#fff4e0');
    l.castShadow = q.shadow && !under;
    hemi.current.intensity = 0.35 + 0.55 * dayK + 0.15;
    hemi.current.color.copy(tmp.top).lerp(COL_WHITE, 0.4); hemi.current.groundColor.set('#4a5a3a');
    if (under) { l.intensity *= 0.5; }
    if (inCave || inInterior) { l.intensity *= 0.06; hemi.current.intensity *= 0.25; l.castShadow = false; }
    // lightning
    if (W.kind === 'storm' && Math.random() < dt * 0.15) { tmp.ls = 1; rt.cam.shake = Math.max(rt.cam.shake, 0.1); }
    tmp.ls = Math.max(0, tmp.ls - dt * 4);
    lightning.current.intensity = tmp.ls * 2.5;
    // ---------------- sky objects follow camera
    sky.current.position.copy(cam.position);
    const so = sunMesh.current, mo = moonMesh.current;
    so.position.copy(cam.position).addScaledVector(tmp.sunTmp.copy(tmp.sunDir).multiplyScalar(moon ? -1 : 1), 700); so.visible = !moon && elev > -0.05 && !under;
    mo.position.copy(cam.position).addScaledVector(tmp.sunDir, 700); mo.visible = moon && !under;
    stars.current.position.copy(cam.position);
    (stars.current.material as THREE.PointsMaterial).opacity = (1 - dayK) * (1 - W.k) * (under ? 0 : 1);
    // ---------------- ocean
    water.current.position.set(Math.round(cam.position.x / 10) * 10, 0, Math.round(cam.position.z / 10) * 10);
    const U = waterMat.uniforms;
    U.uTime.value = t; U.uFog.value.copy(tmp.fog); U.uFogN.value = fogN; U.uFogF.value = fogF; U.uSun.value.copy(tmp.sunDir); U.uCam.value.copy(cam.position);
    U.uLight.value = 0.35 + dayK * 0.65;
    terrainUniforms.uTime.value = t;
    // windows glow at night
    const nm = (1 - dayK) * 1.0;
    if (Math.abs(nm - tmp.lt) > 0.02) { tmp.lt = nm; for (const m of night.mats) m.emissiveIntensity = nm * 0.8; }
    // ---------------- clouds
    const cl = clouds.current;
    if (cl) {
      for (let i = 0; i < cloudData.length; i++) {
        const c = cloudData[i]; c.x += dt * 3; if (c.x > 1400) c.x = -1400;
        tmp.v.set(c.x, c.y, c.z); tmp.s.set(c.s, c.s * 0.22, c.s * 0.6); tmp.m.compose(tmp.v, tmp.q.identity(), tmp.s); cl.setMatrixAt(i, tmp.m);
      }
      cl.instanceMatrix.needsUpdate = true;
      (cl.material as THREE.MeshBasicMaterial).color.copy(tmp.hor).lerp(COL_WHITE, 0.5 + dayK * 0.3).multiplyScalar(0.4 + dayK * 0.6);
      cl.visible = !under;
    }
    // ---------------- rain + motes
    const rl = rain.current;
    rl.visible = raining && W.k > 0.3 && !under;
    if (rl.visible && !uiPaused) {
      const a = rainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < rainN; i++) {
        let y = a.array[i * 6 + 1] as number;
        if (a.array[i * 6] === 0 && y === 0) { a.array[i * 6] = cam.position.x + (Math.random() - 0.5) * 70; a.array[i * 6 + 2] = cam.position.z + (Math.random() - 0.5) * 70; y = cam.position.y + Math.random() * 40; }
        y -= dt * 45;
        if (y < cam.position.y - 15) { a.array[i * 6] = cam.position.x + (Math.random() - 0.5) * 70; a.array[i * 6 + 2] = cam.position.z + (Math.random() - 0.5) * 70; y = cam.position.y + 25; }
        a.array[i * 6 + 1] = y; a.array[i * 6 + 3] = a.array[i * 6] as number; a.array[i * 6 + 4] = y - 1.2; a.array[i * 6 + 5] = a.array[i * 6 + 2] as number;
      }
      a.needsUpdate = true; rain.current.frustumCulled = false;
      (rl.material as THREE.LineBasicMaterial).opacity = 0.35 * W.k;
    }
    const mp = motes.current;
    const biome = player ? biomeAt(player.pos.x, player.pos.z) : null;
    const leafy = (biome === 'forest' || biome === 'sanct') && !inCave && !inInterior && !raining;
    const mode = under ? 'bubbles' : W.ash > 0.2 && !inCave && !inInterior ? 'ash' : leafy ? dayK < 0.3 ? 'fireflies' : 'pollen' : null;
    const localMotes = mode === 'fireflies' || mode === 'pollen' ? Math.floor(moteN * 0.18) : moteN;
    moteGeo.setDrawRange(0, localMotes);
    mp.visible = !!mode;
    if (mode && !uiPaused) {
      const a = moteGeo.attributes.position as THREE.BufferAttribute;
      const mm = mp.material as THREE.PointsMaterial;
      mm.color.set(mode === 'ash' ? '#ffb070' : mode === 'fireflies' ? '#d7ff8c' : mode === 'pollen' ? '#f3e8b5' : '#bfefff'); mm.size = mode === 'fireflies' ? 0.1 : mode === 'pollen' ? 0.055 : mode === 'ash' ? 0.25 : 0.18;
      for (let i = 0; i < localMotes; i++) {
        let x = a.array[i * 3] as number, y = a.array[i * 3 + 1] as number, z = a.array[i * 3 + 2] as number;
        if (x === 0 && z === 0) { x = cam.position.x + (Math.random() - 0.5) * 50; z = cam.position.z + (Math.random() - 0.5) * 50; y = cam.position.y + (Math.random() - 0.3) * 25; }
        y += (mode === 'ash' ? -dt * 1.2 : mode === 'bubbles' ? dt * 1.5 : Math.sin(t * 0.5 + i) * dt * 0.2); x += Math.sin(t + i) * dt * 0.6;
        if (Math.abs(x - cam.position.x) > 28 || Math.abs(z - cam.position.z) > 28 || Math.abs(y - cam.position.y) > 16) { x = cam.position.x + (Math.random() - 0.5) * 50; z = cam.position.z + (Math.random() - 0.5) * 50; y = cam.position.y + (Math.random() - 0.5) * 20; }
        a.array[i * 3] = x; a.array[i * 3 + 1] = y; a.array[i * 3 + 2] = z;
      }
      a.needsUpdate = true; mp.frustumCulled = false;
    }
    // HUD flags (only when changed)
    const gs = useGame.getState();
    if (gs.underwater !== under) useGame.setState({ underwater: under });
    gl.toneMappingExposure = 1;
  });

  return (
    <>
      <mesh ref={sky} material={skyMat} renderOrder={-10} frustumCulled={false}><sphereGeometry args={[1400, 24, 16]} /></mesh>
      <points ref={stars} geometry={starGeo} frustumCulled={false}><pointsMaterial color="#ffffff" size={2.2} sizeAttenuation={false} transparent opacity={0} depthWrite={false} fog={false} /></points>
      <mesh ref={sunMesh} frustumCulled={false}><sphereGeometry args={[40, 16, 12]} /><meshBasicMaterial color="#fff2c0" fog={false} /></mesh>
      <mesh ref={moonMesh} frustumCulled={false}><sphereGeometry args={[28, 16, 12]} /><meshBasicMaterial color="#e8efff" fog={false} /></mesh>
      <directionalLight ref={sun} intensity={1} castShadow shadow-mapSize={[quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024]} shadow-camera-left={-55} shadow-camera-right={55} shadow-camera-top={55} shadow-camera-bottom={-55} shadow-camera-near={10} shadow-camera-far={320} shadow-bias={-0.0005} />
      <hemisphereLight ref={hemi} intensity={0.8} />
      <ambientLight ref={lightning} intensity={0} color="#cfd8ff" />
      <mesh ref={water} material={waterMat} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2} frustumCulled={false}><planeGeometry args={[1500, 1500, 150, 150]} /></mesh>
      <instancedMesh ref={clouds} args={[undefined, undefined, 34]} frustumCulled={false}><sphereGeometry args={[1, 10, 8]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.82} fog={false} depthWrite={false} /></instancedMesh>
      <lineSegments ref={rain} geometry={rainGeo} frustumCulled={false}><lineBasicMaterial color="#b8d0ff" transparent opacity={0.3} fog={false} /></lineSegments>
      <points ref={motes} geometry={moteGeo} frustumCulled={false}><pointsMaterial color="#ffb070" size={0.2} transparent opacity={0.8} depthWrite={false} /></points>
    </>
  );
}
