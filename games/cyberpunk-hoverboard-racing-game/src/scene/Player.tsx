/** Player rig: hoverboard physics animation, rider, shield, magnet field and energy trails. */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { boardById, hillAt } from "../game/config";
import { has, world } from "../game/runtime";
import { useProfile } from "../store/profile";
import Hoverboard, { radialTexture } from "./Hoverboard";
import Rider from "./Rider";

const shieldMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: { value: 0 }, uAlpha: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uTime; uniform float uAlpha; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
      float hex = smoothstep(0.86, 1.0, sin(vP.x*14.0)*sin(vP.y*14.0 - uTime*5.0)*sin(vP.z*14.0)*0.5+0.5 + f*0.35);
      float band = smoothstep(0.9, 1.0, sin(vP.y*7.0 - uTime*6.0));
      gl_FragColor = vec4(vec3(0.2,0.85,1.0)*(f*2.0 + hex*0.6 + band*0.35), (f + hex*0.3 + band*0.15)*uAlpha*0.6); }`,
});

const SEG = 26;

/** Camera-independent ribbon that records where the thrusters have been. */
function Trails() {
  const equipped = useProfile((s) => s.equipped);
  const def = boardById(equipped);
  const ribbons = useMemo(() => {
    return [-1, 1].map((side) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SEG * 2 * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(SEG * 2 * 3), 3));
      const idx: number[] = [];
      for (let i = 0; i < SEG - 1; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      mesh.frustumCulled = false;
      return { mesh, side };
    });
  }, []);
  const history = useRef<{ d: number; x: number; y: number }[]>([]);
  const c1 = useMemo(() => new THREE.Color(), []);
  const c2 = useMemo(() => new THREE.Color(), []);
  const c = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const p = world.player;
    const h = history.current;
    if (h.length && world.dist < h[0].d) h.length = 0;
    if (world.dt > 0) {
      h.unshift({ d: world.dist, x: p.x, y: p.y + 0.3 });
      if (h.length > SEG) h.pop();
    }
    const boost = has("boost");
    c1.set(def.trail);
    c2.set(def.trail2);
    const visible = world.mode === "run" || world.mode === "attract";
    const stretch = boost ? 2 : 1;
    for (const { mesh, side } of ribbons) {
      mesh.visible = visible;
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const col = mesh.geometry.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < SEG; i++) {
        const s = h[Math.min(i, h.length - 1)] ?? { d: world.dist, x: p.x, y: p.y + 0.3 };
        const k = i / (SEG - 1);
        const z = 1.15 + Math.min((world.dist - s.d) * 0.14 * stretch, boost ? 3.6 : 2);
        const w = 0.065 * (1 - k) * (boost ? 1.7 : 1);
        const x = s.x + side * 0.19;
        pos.setXYZ(i * 2, x - w, s.y, z);
        pos.setXYZ(i * 2 + 1, x + w, s.y, z);
        c.copy(c1).lerp(c2, k).multiplyScalar((1 - k) * (boost ? 2.2 : 1.3));
        col.setXYZ(i * 2, c.r, c.g, c.b);
        col.setXYZ(i * 2 + 1, c.r, c.g, c.b);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
    }
  });

  return (
    <>
      {ribbons.map((r, i) => (
        <primitive key={i} object={r.mesh} />
      ))}
    </>
  );
}

export default function Player() {
  const equipped = useProfile((s) => s.equipped);
  const def = boardById(equipped);
  const root = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const shield = useRef<THREE.Mesh>(null);
  const magnet = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const spring = useRef({ y: 0, v: 0 });
  const wasGrounded = useRef(true);

  useFrame((_, delta) => {
    const p = world.player;
    const g = root.current!;
    const b = tilt.current!;
    const dt = world.paused ? 0 : Math.min(delta, 0.05);
    const t = world.time;

    // suspension: a damped spring kicked by landings
    const s = spring.current;
    if (p.grounded && !wasGrounded.current) s.v = -2.6;
    wasGrounded.current = p.grounded;
    s.v += (-s.y * 140 - s.v * 11) * dt;
    s.y += s.v * dt;

    const bob = Math.sin(t * def.hover.freq * 2) * def.hover.amp * 0.7 + Math.sin(t * 11) * 0.008;
    const y = 0.32 + p.y + (p.grounded ? bob + s.y : 0) - (p.sliding > 0 ? 0.12 : 0);
    g.position.set(p.x, y, 0);

    const slope = Math.atan((hillAt(world.dist + 1.2) - hillAt(world.dist - 1.2)) / 2.4);
    const roll = Math.max(-0.5, Math.min(0.5, -p.vx * 0.04));
    const pitch = slope + (p.grounded ? Math.sin(t * def.hover.freq) * 0.012 : Math.max(-0.25, Math.min(0.3, p.vy * 0.028))) + (world.timers.boost ? 0.04 : 0);
    const k = 1 - Math.exp(-14 * dt);
    if (world.mode === "crash" || world.mode === "over") {
      if (dt > 0 && world.crashTime < 1.2) {
        const spin = (1.2 - world.crashTime) * dt * 9;
        b.rotation.x += spin;
        b.rotation.z += spin * 0.6;
        g.position.y += Math.sin(Math.min(1, world.crashTime) * Math.PI) * 1.1;
      }
    } else {
      b.rotation.x += (pitch - b.rotation.x) * k;
      b.rotation.z += (roll - b.rotation.z) * k;
      b.rotation.y += (-p.vx * 0.022 - b.rotation.y) * k;
    }
    // blink while invulnerable after a hit
    b.visible = !(world.mode === "run" && p.invuln > 0 && !has("boost") && Math.floor(t * 16) % 2 === 0);

    const sh = shield.current!;
    const left = world.timers.shield?.left ?? 0;
    sh.visible = left > 0 || (has("boost") && world.mode === "run");
    sh.scale.setScalar(1 + Math.sin(t * 8) * 0.025);
    if (p.sliding > 0) sh.scale.y *= 0.65;
    sh.position.y = p.sliding > 0 ? 0.35 : 0.9;
    shieldMat.uniforms.uTime.value = t;
    shieldMat.uniforms.uAlpha.value = left > 0 ? (left < 2 ? 0.5 + Math.sin(t * 20) * 0.4 : 1) : 0.45;

    const m = magnet.current!;
    m.visible = has("magnet");
    m.children.forEach((ring, i) => {
      const u = 1 - ((t * 1.4 + i / 3) % 1);
      ring.scale.setScalar(0.4 + u * 2.6);
      ((ring as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.9;
    });

    const sd = shadow.current!;
    sd.position.set(p.x, 0.03, 0);
    sd.visible = !p.falling;
    const sc = 1 / (1 + p.y * 0.35);
    sd.scale.set(sc, sc, sc);
    light.current!.position.set(p.x, y - 0.05, 0);
    light.current!.intensity = 14 + (has("boost") ? 30 : 0) + Math.sin(t * 9) * 2;
  });

  return (
    <>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.2, 3.6]} />
        <meshBasicMaterial map={radialTexture()} color={def.glow} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={light} color={def.glow} distance={9} decay={2} />
      <group ref={root}>
        <group ref={tilt}>
          <Hoverboard id={equipped} />
          <group position={[0, 0.12, 0]}>
            <Rider />
          </group>
        </group>
        <mesh ref={shield} material={shieldMat}>
          <sphereGeometry args={[1.35, 32, 24]} />
        </mesh>
        <group ref={magnet} position={[0, 0.8, 0]}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation={[0, 0, 0]}>
              <torusGeometry args={[1, 0.025, 6, 40]} />
              <meshBasicMaterial color="#ff3d7f" transparent blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>
      <Trails />
    </>
  );
}
