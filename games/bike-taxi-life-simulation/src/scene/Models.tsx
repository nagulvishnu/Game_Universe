import type { GestureKind } from '../game/gestures';
import type { RiderLook } from '../game/experienceData';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { rt } from '../game/runtime';
import { modelOf } from '../game/data';
import { characterStyle, type ClothingStyle } from './characterStyle';

const M = {
  dark: new THREE.MeshStandardMaterial({ color: '#1f2227', roughness: 0.6, metalness: 0.4 }),
  tyre: new THREE.MeshStandardMaterial({ color: '#111317', roughness: 0.92 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#d4d8de', roughness: 0.2, metalness: 0.88 }),
  goldFork: new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.26, metalness: 0.85 }),
  titanium: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.84 }),
  caliperRed: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.55 }),
  seat: new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.88 }),
  brownSeat: new THREE.MeshStandardMaterial({ color: '#4a2c18', roughness: 0.78 }),
  glass: new THREE.MeshStandardMaterial({ color: '#8fb8d8', roughness: 0.1, metalness: 0.6 }),
  screenSmoke: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.12, metalness: 0.45, transparent: true, opacity: 0.68 }),
  visor: new THREE.MeshStandardMaterial({ color: '#93c5fd', roughness: 0.18, metalness: 0.4, transparent: true, opacity: 0.75 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#17191d', roughness: 0.88 }),
  engine: new THREE.MeshStandardMaterial({ color: '#626970', roughness: 0.4, metalness: 0.8 }),
  darkChrome: new THREE.MeshStandardMaterial({ color: '#343a40', roughness: 0.32, metalness: 0.82 }),
  pannier: new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.38, metalness: 0.72 }),
  leather: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.72 }),
  faceDetail: new THREE.MeshStandardMaterial({ color: '#2b1e19', roughness: 0.7 }),
  autoRoof: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55, metalness: 0.15 }),
  cargoBox: new THREE.MeshStandardMaterial({ color: '#d1d5db', roughness: 0.62, metalness: 0.25 }),
  taxiSign: new THREE.MeshStandardMaterial({ color: '#facc15', emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0.65 }),
  policeStripe: new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4, metalness: 0.3 }),
  head: new THREE.MeshStandardMaterial({ color: '#fff6c9', emissive: new THREE.Color('#fff2b0'), emissiveIntensity: 0.4 }),
  drl: new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: new THREE.Color('#38bdf8'), emissiveIntensity: 1.2 }),
  tail: new THREE.MeshStandardMaterial({ color: '#7f1010', emissive: new THREE.Color('#ff1010'), emissiveIntensity: 0.4 }),
  amber: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0 }),
};

export function updateLightMaterials() {
  M.head.emissiveIntensity = 0.55 + rt.night * 3.5;
  M.tail.emissiveIntensity = 0.55 + rt.night * 1.5;
  M.drl.emissiveIntensity = 0.9 + rt.night * 1.8;
}

const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
const box = new THREE.BoxGeometry(1, 1, 1);
const sph = new THREE.SphereGeometry(1, 12, 10);
const wheelRim = new THREE.TorusGeometry(0.245, 0.022, 8, 20);
const brakeDisc = new THREE.TorusGeometry(0.19, 0.012, 6, 18);
const wheelFender = new THREE.TorusGeometry(0.39, 0.035, 6, 20, Math.PI);

export interface BikeVis {
  lean: number;
  steer: number;
  speed: number;
  pitch: number;
  indicator?: number;
  fallen?: number;
  braking?: boolean;
}

const limb = new THREE.CapsuleGeometry(0.5, 1, 3, 8);

export function Person({
  shirt,
  skin,
  pose = 'stand',
  pants,
  helmet = false,
  phase = 0,
  wave = false,
  role = 'rider',
  getBikeVis,
  variant = 0,
  clothing,
  getMotion,
  look,
  getGesture,
}: {
  getGesture?: () => { kind: GestureKind; progress: number } | null;
  look?: RiderLook;
  shirt: string;
  skin?: string;
  pose?: 'stand' | 'sit' | 'walk';
  pants?: string;
  helmet?: boolean;
  phase?: number;
  wave?: boolean;
  role?: 'rider' | 'passenger';
  getBikeVis?: () => BikeVis;
  variant?: number;
  clothing?: ClothingStyle;
  getMotion?: () => { speed: number; stride: number };
}) {
  const style = look ?? characterStyle(variant);
  const outfit = clothing ?? style.clothing;
  const driver = helmet && role === 'rider' && !!getBikeVis;
  const skinColor = skin ?? style.skin, pantColor = pants ?? style.trousers;
  const hips = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const headG = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Mesh>(null);
  const eyeR = useRef<THREE.Mesh>(null);
  const al = useRef<THREE.Group>(null);
  const ar = useRef<THREE.Group>(null);
  const fl = useRef<THREE.Group>(null);
  const fr = useRef<THREE.Group>(null);
  const l = useRef<THREE.Group>(null);
  const r = useRef<THREE.Group>(null);
  const sl = useRef<THREE.Group>(null);
  const sr = useRef<THREE.Group>(null);

  const shirtMat = useMemo(() => new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.78 }), [shirt]);
  const skinMat = useMemo(() => new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.86 }), [skinColor]);
  const pantMat = useMemo(() => new THREE.MeshStandardMaterial({ color: pantColor, roughness: 0.92 }), [pantColor]);
  const hairMat = useMemo(() => new THREE.MeshStandardMaterial({ color: style.hair, roughness: 0.92 }), [style.hair]);
  const helmetMat = useMemo(() => new THREE.MeshStandardMaterial({ color: look?.helmet ?? '#1f2227', roughness: 0.6, metalness: 0.4 }), [look?.helmet]);
  useEffect(() => () => helmetMat.dispose(), [helmetMat]);
  const trimMat = useMemo(() => new THREE.MeshStandardMaterial({ color: style.accent, roughness: 0.82 }), [style.accent]);
  useEffect(() => () => hairMat.dispose(), [hairMat]);
  useEffect(() => () => trimMat.dispose(), [trimMat]);
  useEffect(() => () => { shirtMat.dispose(); }, [shirtMat]);
  useEffect(() => () => { skinMat.dispose(); }, [skinMat]);
  useEffect(() => () => { pantMat.dispose(); }, [pantMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime() + phase;
    const gesture = getGesture?.();
    if (gesture) {
      const p = gesture.progress, pulse = Math.sin(p * Math.PI);
      if (torso.current) { torso.current.rotation.x = gesture.kind === 'repair' ? 0.65 * pulse : 0.12 * pulse; torso.current.rotation.z = gesture.kind === 'mount' || gesture.kind === 'dismount' ? 0.2 * pulse : 0; }
      if (ar.current) { ar.current.rotation.x = gesture.kind === 'eat' ? -0.9 * Math.abs(Math.sin(p * Math.PI * 3)) : -0.75 * pulse; ar.current.rotation.z = 0.2 * pulse; }
      if (fr.current) fr.current.rotation.x = gesture.kind === 'eat' ? -1.5 * Math.abs(Math.sin(p * Math.PI * 3)) : -0.7 * pulse;
      if (l.current) l.current.rotation.x = gesture.kind === 'mount' || gesture.kind === 'dismount' ? -0.8 * pulse : 0;
      return;
    }
    // Periodic natural eye blink
    if (!helmet && eyeL.current && eyeR.current) {
      const bc = (t * 0.29 + phase * 0.37) % 1;
      const blink = bc > 0.962 ? 0.12 : 1;
      eyeL.current.scale.y = 0.014 * blink;
      eyeR.current.scale.y = 0.014 * blink;
    }

    if (pose === 'walk') {
      const motion = getMotion?.() ?? { speed: rt.walk.speed, stride: rt.walk.stride };
      const amp = Math.min(1, motion.speed / 2.2);
      const ph = motion.stride + phase;
      const s = Math.sin(ph) * amp;
      const c = Math.cos(ph) * amp;
      const bounce = Math.abs(Math.sin(ph)) * 0.042 * amp;

      if (hips.current) {
        hips.current.position.y = bounce;
        hips.current.rotation.y = -s * 0.11;
        hips.current.rotation.z = c * 0.035;
      }
      if (torso.current) {
        torso.current.position.y = 1.11 + Math.sin(t * 2.2) * 0.008 * (1 - amp);
        torso.current.rotation.x = amp * 0.09;
        torso.current.rotation.y = s * 0.16;
        torso.current.rotation.z = -c * 0.03 + Math.sin(t * 1.4) * 0.015 * (1 - amp);
      }
      if (headG.current) {
        headG.current.rotation.y = -s * 0.08 + Math.sin(t * 0.85) * 0.08 * (1 - amp);
        headG.current.rotation.x = -amp * 0.04;
      }
      // Articulated thigh + knee flexion on swing phase
      const kneeL = Math.max(0, -Math.cos(ph)) * 0.72 * amp + 0.05 * amp;
      const kneeR = Math.max(0, Math.cos(ph)) * 0.72 * amp + 0.05 * amp;
      if (l.current) l.current.rotation.x = s * 0.78 - kneeL * 0.24;
      if (r.current) r.current.rotation.x = -s * 0.78 - kneeR * 0.24;
      if (sl.current) sl.current.rotation.x = kneeL;
      if (sr.current) sr.current.rotation.x = kneeR;

      // Opposite arm swing + natural elbow bend
      if (al.current) {
        al.current.rotation.x = -s * 0.68;
        al.current.rotation.z = -0.08;
      }
      if (ar.current) {
        ar.current.rotation.x = s * 0.68;
        ar.current.rotation.z = 0.08;
      }
      if (fl.current) fl.current.rotation.x = -(0.18 + Math.max(0, s) * 0.42);
      if (fr.current) fr.current.rotation.x = -(0.18 + Math.max(0, -s) * 0.42);
      return;
    }

    if (pose === 'stand') {
      const breath = Math.sin(t * 2.1) * 0.012;
      if (hips.current) {
        hips.current.position.y = breath * 0.5;
        hips.current.rotation.z = Math.sin(t * 1.05) * 0.02;
      }
      if (torso.current) {
        torso.current.position.y = 1.12 + breath;
        torso.current.rotation.z = Math.sin(t * 1.05 + 0.6) * 0.025;
        torso.current.rotation.y = Math.sin(t * 0.7) * 0.06;
      }
      if (headG.current) {
        headG.current.rotation.y = Math.sin(t * 0.9) * 0.16;
        headG.current.rotation.x = Math.sin(t * 1.3) * 0.04;
      }
      if (al.current) {
        al.current.rotation.x = Math.sin(t * 1.5) * 0.04;
        al.current.rotation.z = -0.09;
      }
      if (fl.current) fl.current.rotation.x = -0.14;
      if (wave) {
        // Enthusiastic passenger hail wave at pickup spot
        if (ar.current) {
          ar.current.rotation.x = -0.35;
          ar.current.rotation.z = 2.45 + Math.sin(t * 7.2) * 0.26;
        }
        if (fr.current) {
          fr.current.rotation.x = -0.25;
          fr.current.rotation.z = Math.sin(t * 7.2 - 0.55) * 0.32;
        }
      } else {
        if (ar.current) {
          ar.current.rotation.x = -Math.sin(t * 1.5) * 0.04;
          ar.current.rotation.z = 0.09;
        }
        if (fr.current) {
          fr.current.rotation.x = -0.14;
          fr.current.rotation.z = 0;
        }
      }
      if (l.current) l.current.rotation.x = 0;
      if (r.current) r.current.rotation.x = 0;
      if (sl.current) sl.current.rotation.x = 0.03;
      if (sr.current) sr.current.rotation.x = 0.03;
      return;
    }

    // pose === 'sit' (Motorcycle Rider, Pillion Passenger, or Restaurant Diner)
    const bv = getBikeVis ? getBikeVis() : null;
    if (bv) {
      const isRider = role === 'rider';
      const tuck = isRider ? 0.44 + Math.min(0.18, Math.abs(bv.speed) * 0.004) : 0.18;
      if (torso.current) {
        torso.current.position.y = isRider ? 0.95 : 0.99;
        torso.current.rotation.x = tuck + bv.pitch * (isRider ? 1.4 : 0.9);
        torso.current.rotation.z = isRider ? bv.lean * 0.28 : -bv.lean * 0.16;
        torso.current.rotation.y = isRider ? -bv.steer * 0.18 : bv.lean * 0.08;
      }
      if (headG.current) {
        // Rider keeps eyes level with horizon & looks into the corner
        headG.current.rotation.x = -(tuck * 0.65);
        headG.current.rotation.z = isRider ? -bv.lean * 0.52 : -bv.lean * 0.25;
        headG.current.rotation.y = isRider ? -bv.steer * 0.28 : Math.sin(t * 0.9) * 0.12;
      }
      if (al.current && ar.current && fl.current && fr.current) {
        if (isRider) {
          al.current.rotation.set(-1.02 + bv.steer * 0.12, 0, -0.12);
          ar.current.rotation.set(-1.02 - bv.steer * 0.12, 0, 0.12);
          fl.current.rotation.set(-0.34, 0, 0.08);
          fr.current.rotation.set(-0.34, 0, -0.08);
        } else {
          // Passenger holds waist / pillion grab rails
          al.current.rotation.set(-0.62, 0, -0.14);
          ar.current.rotation.set(-0.62, 0, 0.14);
          fl.current.rotation.set(-0.55, 0, 0.18);
          fr.current.rotation.set(-0.55, 0, -0.18);
        }
      }
      if (l.current && r.current && sl.current && sr.current) {
        const hipBend = isRider ? -1.12 : -1.02;
        const kneeBend = isRider ? 1.18 : 1.08;
        l.current.rotation.set(hipBend, 0, -0.16);
        r.current.rotation.set(hipBend, 0, 0.16);
        sl.current.rotation.set(kneeBend, 0, 0);
        sr.current.rotation.set(kneeBend, 0, 0);
      }
    } else {
      // Indoor seated pose (e.g., dining at Chennai restaurant)
      if (torso.current) {
        torso.current.position.y = 0.95;
        torso.current.rotation.set(0.18, 0, 0);
      }
      if (headG.current) headG.current.rotation.set(0.06, Math.sin(t * 0.8) * 0.1, 0);
      if (al.current) al.current.rotation.set(-0.75, 0, -0.08);
      if (ar.current) ar.current.rotation.set(-0.75, 0, 0.08);
      if (fl.current) fl.current.rotation.set(-0.55, 0, 0);
      if (fr.current) fr.current.rotation.set(-0.55, 0, 0);
      if (l.current) l.current.rotation.set(-1.35, 0, -0.06);
      if (r.current) r.current.rotation.set(-1.35, 0, 0.06);
      if (sl.current) sl.current.rotation.set(1.35, 0, 0);
      if (sr.current) sr.current.rotation.set(1.35, 0, 0);
    }
  });

  const sit = pose === 'sit';
  return (
    <group ref={hips} name="articulated-citizen" dispose={null} scale={[style.build, style.height, 1]}>
      <group name="torso" ref={torso} position={[0, sit ? 0.95 : 1.12, 0]} rotation={[sit ? 0.42 : 0, 0, 0]}>
        {/* Sculpted torso, chest & collar */}
        <mesh geometry={sph} material={shirtMat} scale={[0.24, 0.31, 0.16]} castShadow />
        <mesh geometry={box} material={shirtMat} scale={[0.35, 0.14, 0.25]} position={[0, 0.21, 0]} castShadow />
        <mesh geometry={box} material={M.leather} scale={[0.31, 0.055, 0.21]} position={[0, -0.24, 0]} />
        <mesh geometry={cyl} material={skinMat} scale={[0.068, 0.13, 0.068]} position={[0, 0.38, 0]} />

        {/* Tailored cloth layers: collar, placket, cuffs and distinct streetwear silhouettes. */}
        {[-1, 1].map(side => <mesh key={side} geometry={box} material={trimMat} scale={[0.11, 0.075, 0.045]} position={[side * 0.065, 0.245, 0.12]} rotation={[0, 0, side * 0.4]} />)}
        <mesh geometry={box} material={trimMat} scale={[0.015, 0.36, 0.02]} position={[0, -0.005, 0.159]} />
        {[0, 1, 2].map(i => <mesh key={i} geometry={sph} material={M.chrome} scale={0.009} position={[0, 0.13 - i * 0.1, 0.175]} />)}
        {(outfit === 'office' || driver) && <>
          <mesh geometry={box} material={trimMat} scale={[0.085, 0.09, 0.02]} position={[-0.12, 0.1, 0.154]} />
          <mesh geometry={box} material={M.head} scale={[0.058, 0.043, 0.01]} position={[-0.12, 0.1, 0.17]} />
        </>}
        {driver && <>
          {[-1, 1].map(side => <mesh key={side} geometry={box} material={M.head} scale={[0.026, 0.33, 0.025]} position={[side * 0.16, 0.02, 0.147]} />)}
          <mesh geometry={box} material={M.chrome} scale={[0.29, 0.025, 0.02]} position={[0, -0.13, -0.16]} />
        </>}
        {!sit && (outfit === 'kurta' || outfit === 'salwar' || outfit === 'sari') && <>
          <mesh geometry={cyl} material={shirtMat} scale={[0.24, 0.43, 0.18]} position={[0, -0.34, 0]} />
          <mesh geometry={cyl} material={trimMat} scale={[0.245, 0.035, 0.185]} position={[0, -0.53, 0]} />
        </>}
        {(outfit === 'sari' || outfit === 'salwar') && <mesh geometry={box} material={trimMat} scale={[0.105, 0.58, 0.045]} position={[0.06, -0.02, 0.16]} rotation={[0, 0, -0.36]} />}
        {outfit === 'worker' && <mesh geometry={box} material={trimMat} scale={[0.34, 0.045, 0.02]} position={[0, 0.03, 0.16]} />}

        {/* Head & Helmet */}
        <group name="head" ref={headG} position={[0, 0.52, 0]} rotation={[sit ? -0.18 : 0, 0, 0]}>
          <mesh geometry={sph} material={skinMat} scale={[0.14, 0.17, 0.135]} castShadow />
          {/* Ears, nose bridge, lips, sclera and brows give readable faces up close. */}
          {[-1, 1].map(side => <mesh key={side} geometry={sph} material={skinMat} scale={[0.032, 0.047, 0.028]} position={[side * 0.137, -0.005, 0]} />)}
          <mesh geometry={sph} material={skinMat} scale={[0.029, 0.042, 0.045]} position={[0, -0.012, 0.126]} />
          <mesh geometry={sph} material={M.faceDetail} scale={[0.039, 0.008, 0.012]} position={[0, -0.075, 0.115]} />
          {!helmet && (
            <>
              {[-1, 1].map(side => <group key={side}>
                <mesh geometry={sph} material={M.head} scale={[0.027, 0.017, 0.012]} position={[side * 0.047, 0.018, 0.119]} />
                <mesh geometry={box} material={hairMat} scale={[0.052, 0.009, 0.012]} position={[side * 0.047, 0.053, 0.119]} rotation={[0, 0, side * -0.09]} />
              </group>)}
              {style.moustache && <mesh geometry={sph} material={hairMat} scale={[0.047, 0.014, 0.013]} position={[0, -0.052, 0.126]} />}
              {style.glasses && [-1, 1].map(side => <group key={side}>
                <mesh geometry={box} material={M.glass} scale={[0.071, 0.041, 0.012]} position={[side * 0.049, 0.017, 0.137]} />
                <mesh geometry={box} material={M.dark} scale={[0.076, 0.006, 0.012]} position={[side * 0.049, 0.042, 0.14]} />
              </group>)}
              {style.hairstyle === 'bun' && <mesh geometry={sph} material={hairMat} scale={[0.085, 0.08, 0.07]} position={[0, 0.04, -0.14]} />}
              {style.hairstyle === 'braid' && [0, 1, 2, 3].map(i => <mesh key={i} geometry={sph} material={hairMat} scale={[0.04 - i * 0.004, 0.055, 0.04]} position={[0, -0.04 - i * 0.07, -0.12]} />)}
            </>
          )}
          {!helmet && (
            <>
              <mesh geometry={sph} material={hairMat} scale={[0.148, 0.095, 0.142]} position={[0, 0.09, -0.01]} />
              <mesh geometry={box} material={hairMat} scale={[0.24, style.hairstyle === 'swept' ? 0.095 : 0.05, 0.18]} position={[0, 0.13, 0.02]} rotation={[0, 0, style.hairstyle === 'swept' ? -0.16 : 0]} />
              <mesh ref={eyeL} geometry={sph} material={M.faceDetail} scale={[0.013, 0.014, 0.012]} position={[-0.047, 0.015, 0.132]} />
              <mesh ref={eyeR} geometry={sph} material={M.faceDetail} scale={[0.013, 0.014, 0.012]} position={[0.047, 0.015, 0.132]} />
            </>
          )}
          {helmet && (
            <>
              <mesh geometry={sph} material={helmetMat} scale={[0.185, 0.17, 0.185]} position={[0, 0.045, 0]} castShadow />
              <mesh geometry={box} material={helmetMat} scale={[0.24, 0.075, 0.16]} position={[0, -0.06, 0.07]} />
              <mesh geometry={sph} material={M.visor} scale={[0.155, 0.078, 0.05]} position={[0, 0.012, 0.135]} />
              <mesh geometry={box} material={M.chrome} scale={[0.05, 0.016, 0.16]} position={[0, 0.185, -0.01]} />
            </>
          )}
        </group>

        {/* Articulated Left Arm (Upper Arm + Elbow Forearm + Glove) */}
        <group name="left-shoulder" ref={al} position={[-0.26, 0.21, 0]} rotation={[sit ? -1.02 : 0, 0, -0.08]}>
          <mesh geometry={limb} material={shirtMat} scale={[0.125, 0.14, 0.13]} position={[0, -0.13, 0]} castShadow />
          <group name="left-elbow" ref={fl} position={[0, -0.27, 0]} rotation={[sit ? -0.34 : -0.14, 0, 0]}>
            <mesh geometry={limb} material={skinMat} scale={[0.092, 0.13, 0.092]} position={[0, -0.13, 0.01]} castShadow />
            <mesh geometry={sph} material={helmet ? M.leather : skinMat} scale={[0.065, 0.055, 0.078]} position={[0, -0.28, 0.02]} />
          </group>
        </group>

        {/* Articulated Right Arm (Upper Arm + Elbow Forearm + Glove) */}
        <group name="right-shoulder" ref={ar} position={[0.26, 0.21, 0]} rotation={[sit ? -1.02 : 0, 0, 0.08]}>
          <mesh geometry={limb} material={shirtMat} scale={[0.125, 0.14, 0.13]} position={[0, -0.13, 0]} castShadow />
          <group name="right-elbow" ref={fr} position={[0, -0.27, 0]} rotation={[sit ? -0.34 : -0.14, 0, 0]}>
            <mesh geometry={limb} material={skinMat} scale={[0.092, 0.13, 0.092]} position={[0, -0.13, 0.01]} castShadow />
            <mesh geometry={sph} material={helmet ? M.leather : skinMat} scale={[0.065, 0.055, 0.078]} position={[0, -0.28, 0.02]} />
          </group>
        </group>
      </group>

      {/* Articulated Left Leg (Thigh + Knee Shin + Shoe) */}
      <group name="left-thigh" ref={l} position={[-0.12, sit ? 0.72 : 0.82, 0]} rotation={[sit ? -1.12 : 0, 0, sit ? -0.14 : 0]}>
        <mesh geometry={limb} material={pantMat} scale={[0.165, 0.18, 0.175]} position={[0, -0.17, 0]} castShadow />
        <group name="left-knee" ref={sl} position={[0, -0.35, 0]} rotation={[sit ? 1.18 : 0.03, 0, 0]}>
          <mesh geometry={limb} material={pantMat} scale={[0.145, 0.175, 0.155]} position={[0, -0.17, 0]} castShadow />
          <mesh geometry={box} material={M.leather} scale={[0.165, 0.11, 0.28]} position={[0, -0.37, 0.055]} castShadow />
        </group>
      </group>

      {/* Articulated Right Leg (Thigh + Knee Shin + Shoe) */}
      <group name="right-thigh" ref={r} position={[0.12, sit ? 0.72 : 0.82, 0]} rotation={[sit ? -1.12 : 0, 0, sit ? 0.14 : 0]}>
        <mesh geometry={limb} material={pantMat} scale={[0.165, 0.18, 0.175]} position={[0, -0.17, 0]} castShadow />
        <group name="right-knee" ref={sr} position={[0, -0.35, 0]} rotation={[sit ? 1.18 : 0.03, 0, 0]}>
          <mesh geometry={limb} material={pantMat} scale={[0.145, 0.175, 0.155]} position={[0, -0.17, 0]} castShadow />
          <mesh geometry={box} material={M.leather} scale={[0.165, 0.11, 0.28]} position={[0, -0.37, 0.055]} castShadow />
        </group>
      </group>
    </group>
  );
}

function WheelDetails({ spokeCount = 8 }: { spokeCount?: number }) {
  return (
    <>
      <mesh geometry={wheelRim} material={M.chrome} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={brakeDisc} material={M.engine} rotation={[0, Math.PI / 2, 0]} position={[0.075, 0, 0]} />
      <mesh geometry={cyl} material={M.chrome} scale={[0.072, 0.18, 0.072]} rotation={[0, 0, Math.PI / 2]} />
      {Array.from({ length: spokeCount }, (_, i) => {
        const angle = (i * Math.PI) / (spokeCount / 2);
        return <mesh key={i} geometry={box} material={M.engine} scale={[0.018, 0.23, 0.016]} rotation={[angle, 0, 0]} />;
      })}
    </>
  );
}

export function Bike({
  color,
  decal = 0,
  modelId = 'kaveri100',
  getVis,
  headlight = false,
  rider,
  passenger,
  hideRider = false,
  brakeLight = false,
  getRiderGesture,
  getPassengerGesture,
}: {
  getRiderGesture?: () => { kind: GestureKind; progress: number } | null;
  getPassengerGesture?: () => { kind: GestureKind; progress: number } | null;
  color: string;
  decal?: number;
  modelId?: string;
  getVis?: () => BikeVis;
  headlight?: boolean;
  rider?: { look?: RiderLook; shirt: string; skin?: string; variant?: number } | null;
  passenger?: { shirt: string; skin?: string; variant?: number } | null;
  hideRider?: boolean;
  brakeLight?: boolean;
}) {
  const category = modelOf(modelId).category;
  const isSports = category === 'sports';
  const isCruiser = category === 'cruiser';
  const isAdv = category === 'adventure';
  const isPremium = category === 'premium';
  const isStreet = category === 'street';
  const isCommuter = category === 'commuter';

  const tgt = useRef<THREE.Object3D>(null);
  const root = useRef<THREE.Group>(null);
  const riderSeat = useRef<THREE.Group>(null), pillionSeat = useRef<THREE.Group>(null);
  const fork = useRef<THREE.Group>(null);
  const forkSusp = useRef<THREE.Group>(null);
  const engG = useRef<THREE.Group>(null);
  const fw = useRef<THREE.Group>(null);
  const rw = useRef<THREE.Group>(null);
  const ind = useRef<THREE.Mesh>(null);
  const tailMesh = useRef<THREE.Mesh>(null);
  const spot = useRef<THREE.SpotLight>(null);

  const body = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: isCruiser ? 0.26 : 0.34, metalness: isPremium || isCruiser ? 0.62 : 0.48 }), [color, isCruiser, isPremium]);
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color: ['#ffffff', '#facc15', '#111827', '#f8fafc', '#22d3ee'][decal % 5], roughness: 0.32 }), [decal]);
  const tailMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7f1010', emissive: new THREE.Color('#ff1818'), emissiveIntensity: 0.6 }), []);

  useEffect(() => () => { body.dispose(); }, [body]);
  useEffect(() => () => { stripe.dispose(); }, [stripe]);
  useEffect(() => () => { tailMat.dispose(); }, [tailMat]);
  useEffect(() => { if (spot.current && tgt.current) spot.current.target = tgt.current; });

  useFrame(({ clock }, dt) => {
    const riderAction = getRiderGesture?.(), passengerAction = getPassengerGesture?.();
    if (riderSeat.current) riderSeat.current.position.x = riderAction?.kind === 'mount' ? -(1 - riderAction.progress) * 0.85 : 0;
    if (pillionSeat.current) { pillionSeat.current.position.x = passengerAction?.kind === 'board' ? -(1 - passengerAction.progress) * 0.9 : 0; pillionSeat.current.position.y = 0.03 + (passengerAction?.kind === 'board' ? Math.sin(passengerAction.progress * Math.PI) * 0.15 : 0); }
    const v = getVis ? getVis() : null;
    const t = clock.getElapsedTime();
    if (!v) {
      tailMat.emissiveIntensity = brakeLight ? 3.8 : 0.55 + rt.night * 1.5;
      return;
    }
    const spd = Math.abs(v.speed);
    const chatter = Math.sin(t * 36) * Math.min(0.012, spd * 0.00055);
    const forkDive = Math.max(-0.02, Math.min(0.065, v.pitch * 0.55));

    if (root.current) {
      root.current.rotation.z = v.lean + (v.fallen ? v.fallen * 1.45 : 0);
      root.current.rotation.x = v.pitch;
      root.current.position.y = (v.fallen ? 0.25 * v.fallen : 0) + chatter * 0.5;
    }
    if (fork.current) fork.current.rotation.y = -v.steer * 0.36;
    if (forkSusp.current) forkSusp.current.position.y = -forkDive + chatter;
    if (engG.current) {
      const rpmVib = Math.sin(t * (30 + spd * 2.5)) * (0.002 + Math.min(0.004, spd * 0.00018));
      engG.current.position.x = rpmVib;
    }

    const spin = (v.speed / 0.33) * dt;
    if (fw.current) fw.current.rotation.x += spin;
    if (rw.current) rw.current.rotation.x += spin;

    const brakingNow = brakeLight || !!v.braking || v.pitch > 0.014;
    tailMat.emissiveIntensity = brakingNow ? 4.4 : 0.6 + rt.night * 1.6;

    if (ind.current) {
      const on = v.indicator && Math.floor(performance.now() / 340) % 2 === 0;
      (ind.current.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 3.2 : 0;
      ind.current.position.x = v.indicator === 1 ? -0.32 : 0.32;
      ind.current.visible = !!v.indicator;
    }
    if (spot.current) {
      spot.current.visible = headlight && rt.headlights && rt.night > 0.2;
    }
  });

  const forkMat = isSports || isPremium ? M.goldFork : M.chrome;
  const seatMat = isCruiser || isAdv ? M.brownSeat : M.leather;

  return (
    <group ref={root}>
      {/* Rear Wheel + Fixed Brake Caliper & Swingarm */}
      <group position={[0, 0.33, -0.68]}>
        <group ref={rw}>
          <mesh geometry={cyl} material={M.tyre} scale={[0.33, isSports || isPremium ? 0.17 : 0.14, 0.33]} rotation={[0, 0, Math.PI / 2]} castShadow />
          <WheelDetails spokeCount={isCruiser ? 10 : 8} />
        </group>
        <mesh geometry={box} material={M.caliperRed} scale={[0.045, 0.085, 0.075]} position={[0.082, 0.16, 0.08]} />
      </group>
      <mesh geometry={wheelFender} material={isCruiser ? M.chrome : body} position={[0, 0.33, -0.68]} rotation={[0, Math.PI / 2, 0]} />

      {/* Steerable Front Fork + Active Telescopic Suspension */}
      <group ref={fork} position={[0, 0.9, 0.62]}>
        <group ref={forkSusp}>
          <group position={[0, -0.57, 0.05]}>
            <group ref={fw}>
              <mesh geometry={cyl} material={M.tyre} scale={[0.33, isSports || isPremium ? 0.15 : 0.135, 0.33]} rotation={[0, 0, Math.PI / 2]} castShadow />
              <WheelDetails spokeCount={isCruiser ? 10 : 8} />
            </group>
            <mesh geometry={box} material={M.caliperRed} scale={[0.045, 0.09, 0.08]} position={[0.082, 0.11, -0.13]} />
          </group>
          {/* Low fender (or high rally beak for Adventure) */}
          {!isAdv && <mesh geometry={wheelFender} material={isCruiser ? M.chrome : body} position={[0, -0.57, 0.05]} rotation={[0, Math.PI / 2, 0]} />}
        </group>

        {/* Dual Fork Stanchions */}
        <mesh geometry={cyl} material={forkMat} scale={[0.038, 0.64, 0.038]} position={[-0.105, -0.28, 0.02]} rotation={[0.2, 0, 0]} />
        <mesh geometry={cyl} material={forkMat} scale={[0.038, 0.64, 0.038]} position={[0.105, -0.28, 0.02]} rotation={[0.2, 0, 0]} />

        {/* Handlebars (Clip-ons for Sports, Wide Swept for Cruiser/Adv, Upright for Commuter/Street) */}
        <mesh geometry={box} material={isCruiser ? M.chrome : M.rubber} scale={[isSports ? 0.68 : isAdv || isCruiser ? 0.92 : 0.82, 0.042, 0.05]} position={[0, isSports ? 0.04 : isCruiser ? 0.18 : 0.12, -0.05]} />
        <mesh geometry={box} material={M.darkChrome} scale={[0.16, 0.065, 0.09]} position={[isSports ? -0.34 : -0.43, isSports ? 0.04 : isCruiser ? 0.18 : 0.12, -0.05]} />
        <mesh geometry={box} material={M.darkChrome} scale={[0.16, 0.065, 0.09]} position={[isSports ? 0.34 : 0.43, isSports ? 0.04 : isCruiser ? 0.18 : 0.12, -0.05]} />

        {/* Adventure Knuckle Handguards */}
        {isAdv && (
          <>
            <mesh geometry={box} material={body} scale={[0.18, 0.09, 0.04]} position={[-0.44, 0.13, 0.02]} />
            <mesh geometry={box} material={body} scale={[0.18, 0.09, 0.04]} position={[0.44, 0.13, 0.02]} />
            <mesh geometry={box} material={body} scale={[0.24, 0.055, 0.42]} position={[0, -0.1, 0.26]} rotation={[0.22, 0, 0]} />
          </>
        )}

        {/* Mirrors */}
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.016, 0.28, 0.016]} position={[-0.42, 0.26, -0.05]} rotation={[0, 0, -0.3]} />
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.016, 0.28, 0.016]} position={[0.42, 0.26, -0.05]} rotation={[0, 0, 0.3]} />
        <mesh geometry={sph} material={isCruiser ? M.chrome : M.darkChrome} scale={[0.085, 0.055, 0.11]} position={[-0.47, 0.41, -0.06]} />
        <mesh geometry={sph} material={isCruiser ? M.chrome : M.darkChrome} scale={[0.085, 0.055, 0.11]} position={[0.47, 0.41, -0.06]} />

        {/* Digital / Twin-Pod Instrument Cluster */}
        <mesh geometry={box} material={M.dark} scale={[0.22, 0.08, 0.1]} position={[0, 0.11, 0.08]} rotation={[-0.35, 0, 0]} />
        <mesh geometry={box} material={M.drl} scale={[0.16, 0.045, 0.02]} position={[0, 0.12, 0.035]} rotation={[-0.35, 0, 0]} />

        {/* Category-Specific Front Headlamp & Windscreen */}
        {isSports ? (
          <>
            {/* Aerodynamic Supersport Front Nose Fairing + Smoked Bubble Screen */}
            <mesh geometry={sph} material={body} scale={[0.27, 0.22, 0.32]} position={[0, -0.04, 0.16]} castShadow />
            <mesh geometry={sph} material={M.screenSmoke} scale={[0.21, 0.18, 0.24]} position={[0, 0.13, 0.1]} rotation={[-0.42, 0, 0]} />
            <mesh geometry={sph} material={M.head} scale={[0.08, 0.065, 0.07]} position={[-0.11, -0.07, 0.32]} />
            <mesh geometry={sph} material={M.head} scale={[0.08, 0.065, 0.07]} position={[0.11, -0.07, 0.32]} />
            <mesh geometry={box} material={M.drl} scale={[0.26, 0.022, 0.03]} position={[0, -0.02, 0.33]} />
          </>
        ) : isCruiser || isPremium ? (
          <>
            {/* Classic Round Chrome Nacelle + Halo LED Headlamp */}
            <mesh geometry={cyl} material={M.chrome} scale={[0.15, 0.14, 0.15]} position={[0, -0.02, 0.16]} rotation={[Math.PI / 2, 0, 0]} />
            <mesh geometry={sph} material={M.head} scale={[0.135, 0.135, 0.07]} position={[0, -0.02, 0.22]} />
            {isPremium && <mesh geometry={wheelRim} material={M.drl} scale={0.52} position={[0, -0.02, 0.235]} />}
          </>
        ) : isAdv ? (
          <>
            {/* Tall Rally Touring Windscreen + Twin Adventure Lamp */}
            <mesh geometry={box} material={M.dark} scale={[0.26, 0.22, 0.14]} position={[0, -0.01, 0.14]} />
            <mesh geometry={box} material={M.screenSmoke} scale={[0.28, 0.36, 0.03]} position={[0, 0.24, 0.16]} rotation={[-0.24, 0, 0]} />
            <mesh geometry={sph} material={M.head} scale={[0.13, 0.1, 0.08]} position={[0, -0.02, 0.22]} />
          </>
        ) : (
          <>
            {/* Commuter / Street Fighter Angular Cowl */}
            <mesh geometry={box} material={isStreet ? body : M.dark} scale={[0.25, 0.22, 0.12]} position={[0, 0.03, 0.13]} />
            <mesh geometry={sph} material={M.head} scale={[0.13, 0.12, 0.09]} position={[0, -0.03, 0.2]} />
            {isStreet && <mesh geometry={box} material={M.drl} scale={[0.22, 0.024, 0.03]} position={[0, 0.06, 0.2]} />}
          </>
        )}

        <mesh geometry={sph} material={M.amber} scale={0.042} position={[-0.32, -0.05, 0.12]} />
        <mesh ref={ind} geometry={sph} material={M.amber} scale={0.048} position={[0.32, -0.05, 0.12]} visible={false} />
        {headlight && <spotLight ref={spot} position={[0, 0, 0.32]} angle={0.52} penumbra={0.6} intensity={64} distance={58} color="#fff3c4" visible={false} />}
        {headlight && <object3D ref={tgt} position={[0, -0.4, 10]} />}
      </group>

      {/* Vibrating Engine Block + Cooling Fins + Headers */}
      <group ref={engG}>
        <mesh geometry={box} material={M.darkChrome} scale={[isPremium ? 0.42 : 0.34, 0.3, 0.52]} position={[0, 0.49, 0.03]} castShadow />
        <mesh geometry={cyl} material={M.engine} scale={[0.24, isPremium ? 0.4 : 0.34, 0.24]} position={[0, 0.47, 0.02]} />
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} geometry={box} material={M.darkChrome} scale={[0.39, 0.024, 0.038]} position={[0, 0.34 + i * 0.065, 0.02]} />
        ))}
      </group>

      {/* Fuel Tank + Category Bodywork */}
      <mesh geometry={sph} material={body} scale={[isCruiser ? 0.25 : 0.23, isAdv ? 0.33 : 0.29, 0.44]} position={[0, 0.83, 0.21]} castShadow />
      <mesh geometry={sph} material={stripe} scale={[0.12, 0.02, 0.32]} position={[0, 1.09, 0.18]} />
      <mesh geometry={cyl} material={M.chrome} scale={[0.048, 0.025, 0.048]} position={[0, 1.1, 0.24]} />

      {isSports && (
        <>
          {/* Full Side Fairings + Belly Pan */}
          <mesh geometry={box} material={body} scale={[0.07, 0.44, 0.62]} position={[-0.22, 0.62, 0.28]} rotation={[0.14, 0, -0.08]} castShadow />
          <mesh geometry={box} material={body} scale={[0.07, 0.44, 0.62]} position={[0.22, 0.62, 0.28]} rotation={[0.14, 0, 0.08]} castShadow />
          <mesh geometry={box} material={stripe} scale={[0.075, 0.08, 0.54]} position={[-0.225, 0.66, 0.28]} rotation={[0.14, 0, -0.08]} />
          <mesh geometry={box} material={stripe} scale={[0.075, 0.08, 0.54]} position={[0.225, 0.66, 0.28]} rotation={[0.14, 0, 0.08]} />
        </>
      )}

      {(isStreet || isAdv) && (
        <>
          {/* Muscular Tank Shrouds */}
          <mesh geometry={box} material={body} scale={[0.08, 0.28, 0.42]} position={[-0.21, 0.8, 0.32]} rotation={[0.2, 0, 0]} castShadow />
          <mesh geometry={box} material={body} scale={[0.08, 0.28, 0.42]} position={[0.21, 0.8, 0.32]} rotation={[0.2, 0, 0]} castShadow />
        </>
      )}

      {isAdv && (
        <>
          {/* Crash Bars + Dual Aluminium Touring Panniers */}
          <mesh geometry={cyl} material={M.darkChrome} scale={[0.022, 0.58, 0.022]} position={[0, 0.54, 0.32]} rotation={[0, 0, Math.PI / 2]} />
          <mesh geometry={box} material={M.pannier} scale={[0.16, 0.28, 0.42]} position={[-0.28, 0.68, -0.66]} castShadow />
          <mesh geometry={box} material={M.pannier} scale={[0.16, 0.28, 0.42]} position={[0.28, 0.68, -0.66]} castShadow />
        </>
      )}

      {isCruiser && (
        <>
          {/* Rubber Knee Pads + Pillion Backrest Sissy Bar */}
          <mesh geometry={box} material={M.rubber} scale={[0.03, 0.12, 0.22]} position={[-0.22, 0.82, 0.16]} />
          <mesh geometry={box} material={M.rubber} scale={[0.03, 0.12, 0.22]} position={[0.22, 0.82, 0.16]} />
          <mesh geometry={box} material={M.chrome} scale={[0.26, 0.24, 0.04]} position={[0, 0.96, -0.88]} />
          <mesh geometry={box} material={seatMat} scale={[0.22, 0.14, 0.06]} position={[0, 1.02, -0.85]} />
        </>
      )}

      {isCommuter && (
        <>
          {/* Chennai Commuter Rear Luggage Rack & Left Saree Guard */}
          <mesh geometry={box} material={M.chrome} scale={[0.3, 0.03, 0.26]} position={[0, 0.83, -0.92]} />
          <mesh geometry={box} material={M.darkChrome} scale={[0.025, 0.24, 0.34]} position={[-0.21, 0.56, -0.64]} />
        </>
      )}

      {/* Side Panels & Stepped Seat */}
      <mesh geometry={box} material={body} scale={[0.16, 0.24, 0.36]} position={[-0.18, 0.72, -0.06]} castShadow />
      <mesh geometry={box} material={body} scale={[0.16, 0.24, 0.36]} position={[0.18, 0.72, -0.06]} castShadow />
      <mesh geometry={sph} material={seatMat} scale={[0.195, 0.08, 0.46]} position={[0, 0.81, -0.4]} castShadow />
      <mesh geometry={box} material={body} scale={[0.25, 0.08, 0.48]} position={[0, isSports ? 0.66 : 0.58, -0.76]} rotation={[isSports ? 0.14 : 0, 0, 0]} />

      {/* Swingarm, Footpegs & Category Exhaust System */}
      <mesh geometry={cyl} material={M.darkChrome} scale={[0.05, 0.44, 0.05]} position={[0.19, 0.38, -0.4]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={cyl} material={M.darkChrome} scale={[0.05, 0.44, 0.05]} position={[-0.19, 0.38, -0.4]} rotation={[Math.PI / 2, 0, 0]} />

      {/* Right Exhaust Muffler */}
      <mesh
        geometry={cyl}
        material={isCruiser ? M.chrome : isPremium || isSports ? M.titanium : M.engine}
        scale={[0.068, isCruiser ? 0.76 : 0.56, 0.068]}
        position={[0.28, isSports || isPremium ? 0.49 : 0.41, -0.46]}
        rotation={[Math.PI / 2 - (isSports || isPremium ? 0.18 : 0), 0, 0]}
      />
      <mesh
        geometry={cyl}
        material={M.chrome}
        scale={[0.075, 0.14, 0.075]}
        position={[0.28, isSports || isPremium ? 0.55 : 0.41, isCruiser ? -0.84 : -0.74]}
        rotation={[Math.PI / 2 - (isSports || isPremium ? 0.18 : 0), 0, 0]}
      />

      {/* Left Twin Exhaust for Thunder 650 Prime */}
      {isPremium && (
        <>
          <mesh geometry={cyl} material={M.titanium} scale={[0.068, 0.56, 0.068]} position={[-0.28, 0.49, -0.46]} rotation={[Math.PI / 2 - 0.18, 0, 0]} />
          <mesh geometry={cyl} material={M.chrome} scale={[0.075, 0.14, 0.075]} position={[-0.28, 0.55, -0.74]} rotation={[Math.PI / 2 - 0.18, 0, 0]} />
        </>
      )}

      {/* Rider & Pillion Footpegs */}
      <mesh geometry={box} material={M.rubber} scale={[0.16, 0.04, 0.08]} position={[-0.26, 0.38, 0.02]} />
      <mesh geometry={box} material={M.rubber} scale={[0.16, 0.04, 0.08]} position={[0.26, 0.38, 0.02]} />
      <mesh geometry={box} material={M.rubber} scale={[0.14, 0.035, 0.07]} position={[-0.25, 0.46, -0.46]} />
      <mesh geometry={box} material={M.rubber} scale={[0.14, 0.035, 0.07]} position={[0.25, 0.46, -0.46]} />

      {/* Brake Tail Light + Rear Blinkers + Number Plate */}
      <mesh ref={tailMesh} geometry={box} material={tailMat} scale={[0.16, 0.08, 0.065]} position={[0, isSports ? 0.82 : 0.76, -0.92]} />
      <mesh geometry={box} material={M.amber} scale={[0.055, 0.042, 0.042]} position={[-0.18, 0.71, -0.88]} />
      <mesh geometry={box} material={M.amber} scale={[0.055, 0.042, 0.042]} position={[0.18, 0.71, -0.88]} />
      <mesh geometry={box} material={M.chrome} scale={[0.2, 0.11, 0.02]} position={[0, 0.62, -0.94]} rotation={[0.25, 0, 0]} />

      {rider && !hideRider && (
        <group ref={riderSeat} position={[0, 0, -0.36]}>
          <Person getGesture={getRiderGesture} shirt={rider.shirt} look={rider.look} skin={rider.skin} variant={rider.variant ?? 12} clothing={rider.look?.clothing ?? "office"} pose="sit" helmet role="rider" getBikeVis={getVis} />
        </group>
      )}
      {passenger && (
        <group ref={pillionSeat} position={[0, 0.03, -0.76]}>
          <Person getGesture={getPassengerGesture} shirt={passenger.shirt} skin={passenger.skin} variant={passenger.variant ?? 1} pose="sit" helmet pants="#3b4252" role="passenger" getBikeVis={getVis} />
        </group>
      )}
    </group>
  );
}

export function VehicleMesh({
  kind,
  color,
  len,
  police,
  getSpeed,
}: {
  kind: string;
  color: string;
  len: number;
  police?: boolean;
  getSpeed?: () => number;
}) {
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.36 }), [color]);
  const policeBarMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: new THREE.Color('#3b82f6'), emissiveIntensity: 2.2 }),
    [],
  );
  useEffect(() => () => { body.dispose(); }, [body]);
  useEffect(() => () => { policeBarMat.dispose(); }, [policeBarMat]);

  const wheelRefs = useRef<(THREE.Group | null)[]>([]);
  const bar = useRef<THREE.Mesh>(null);

  useFrame((_, dt) => {
    const sp = getSpeed ? getSpeed() : 7;
    const dRot = (sp / 0.38) * Math.min(dt, 0.05);
    for (const w of wheelRefs.current) {
      if (w) w.rotation.x += dRot;
    }
    if (police && bar.current) {
      const f = Math.floor(performance.now() / 220) % 2;
      policeBarMat.color.set(f ? '#ef4444' : '#3b82f6');
      policeBarMat.emissive.set(f ? '#ef4444' : '#3b82f6');
    }
  });

  const wheels = (w: number, l: number, r = 0.36) =>
    [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ].map(([sx, sz], i) => (
      <group key={i} ref={(el) => { wheelRefs.current[i] = el; }} position={[sx * w, r, sz * l]}>
        <mesh geometry={cyl} material={M.tyre} scale={[r, 0.14, r]} rotation={[0, 0, Math.PI / 2]} />
        <mesh geometry={cyl} material={M.chrome} scale={[r * 0.55, 0.03, r * 0.55]} rotation={[0, 0, Math.PI / 2]} position={[sx * 0.075, 0, 0]} />
        <mesh geometry={box} material={M.darkChrome} scale={[0.16, r * 0.9, 0.04]} />
      </group>
    ));

  const busWindowCount = Math.max(2, Math.floor((len - 2) / 3.2));
  if (kind === 'bike') {
    return (
      <group scale={0.95}>
        <Bike
          color={color}
          modelId="street150"
          rider={{ shirt: '#64748b' }}
          getVis={() => ({ lean: 0, steer: 0, speed: getSpeed ? getSpeed() : 6, pitch: 0 })}
          headlight={false}
        />
      </group>
    );
  }
  if (kind === 'bus') {
    return (
      <group>
        <mesh geometry={box} material={body} scale={[2.5, 2.7, len]} position={[0, 1.8, 0]} castShadow />
        <mesh geometry={box} material={M.glass} scale={[2.55, 0.9, len - 1]} position={[0, 2.35, 0]} />
        <mesh geometry={box} material={M.chrome} scale={[2.52, 0.14, len]} position={[0, 0.72, 0]} />
        <mesh geometry={box} material={M.cargoBox} scale={[1.6, 0.16, len * 0.55]} position={[0, 3.22, 0]} />
        <mesh geometry={box} material={M.taxiSign} scale={[1.5, 0.24, 0.08]} position={[0, 2.95, len / 2 + 0.02]} />
        {wheels(1.2, len / 2 - 1.8, 0.5)}
        {Array.from({ length: busWindowCount }, (_, i) => {
          const z = -len / 2 + 1.8 + (i + 0.5) * ((len - 3.6) / busWindowCount);
          return (
            <group key={i}>
              <mesh geometry={box} material={M.darkChrome} scale={[0.06, 0.62, 0.08]} position={[-1.28, 2.35, z]} />
              <mesh geometry={box} material={M.darkChrome} scale={[0.06, 0.62, 0.08]} position={[1.28, 2.35, z]} />
            </group>
          );
        })}
        <mesh geometry={box} material={M.head} scale={[1.8, 0.2, 0.1]} position={[0, 0.9, len / 2]} />
        <mesh geometry={box} material={M.tail} scale={[1.8, 0.2, 0.1]} position={[0, 0.9, -len / 2]} />
      </group>
    );
  }
  if (kind === 'truck') {
    return (
      <group>
        <mesh geometry={box} material={body} scale={[2.2, 2.2, 2.2]} position={[0, 1.5, len / 2 - 1.2]} castShadow />
        <mesh geometry={box} material={M.glass} scale={[2.0, 0.8, 0.1]} position={[0, 2.0, len / 2 - 0.1]} />
        <mesh geometry={box} material={M.cargoBox} scale={[2.4, 2.6, len - 3]} position={[0, 1.7, -1.4]} castShadow />
        <mesh geometry={box} material={M.darkChrome} scale={[1.9, 0.32, 0.12]} position={[0, 0.68, len / 2 + 0.02]} />
        {wheels(1.1, len / 2 - 1.2, 0.5)}
        <mesh geometry={box} material={M.head} scale={[1.5, 0.2, 0.1]} position={[0, 0.9, len / 2 + 0.05]} />
        <mesh geometry={box} material={M.tail} scale={[1.8, 0.2, 0.1]} position={[0, 0.85, -len / 2 + 0.15]} />
      </group>
    );
  }
  if (kind === 'auto') {
    return (
      <group>
        {/* Classic Chennai 3-Wheeler Auto-Rickshaw */}
        <mesh geometry={box} material={body} scale={[1.32, 0.72, 2.4]} position={[0, 0.65, 0]} castShadow />
        <mesh geometry={box} material={M.autoRoof} scale={[1.36, 0.14, 1.98]} position={[0, 1.68, -0.18]} castShadow />
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.025, 0.72, 0.025]} position={[-0.62, 1.32, 0.72]} />
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.025, 0.72, 0.025]} position={[0.62, 1.32, 0.72]} />
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.025, 0.72, 0.025]} position={[-0.62, 1.32, -1.08]} />
        <mesh geometry={cyl} material={M.darkChrome} scale={[0.025, 0.72, 0.025]} position={[0.62, 1.32, -1.08]} />
        <mesh geometry={box} material={M.glass} scale={[1.22, 0.68, 0.05]} position={[0, 1.24, 0.8]} />
        <mesh geometry={box} material={M.seat} scale={[1.12, 0.28, 0.55]} position={[0, 0.88, -0.62]} />
        {[
          [-0.62, -0.8],
          [0.62, -0.8],
          [0, 1.0],
        ].map(([x, z], i) => (
          <group key={i} ref={(el) => { wheelRefs.current[i] = el; }} position={[x, 0.28, z]}>
            <mesh geometry={cyl} material={M.tyre} scale={[0.28, 0.1, 0.28]} rotation={[0, 0, Math.PI / 2]} />
            <mesh geometry={cyl} material={M.chrome} scale={[0.14, 0.11, 0.14]} rotation={[0, 0, Math.PI / 2]} />
          </group>
        ))}
        <mesh geometry={sph} material={M.head} scale={0.11} position={[0, 0.72, 1.25]} />
        <mesh geometry={box} material={M.tail} scale={[0.22, 0.1, 0.06]} position={[-0.45, 0.68, -1.21]} />
        <mesh geometry={box} material={M.tail} scale={[0.22, 0.1, 0.06]} position={[0.45, 0.68, -1.21]} />
      </group>
    );
  }
  return (
    <group>
      <mesh geometry={box} material={body} scale={[1.82, 0.66, 4.24]} position={[0, 0.65, 0]} castShadow />
      <mesh geometry={box} material={M.glass} scale={[1.6, 0.55, 2.2]} position={[0, 1.22, -0.2]} castShadow />
      <mesh geometry={box} material={body} scale={[1.62, 0.09, 2.12]} position={[0, 1.52, -0.2]} />
      {wheels(0.9, 1.3)}
      <mesh geometry={box} material={M.head} scale={[0.42, 0.15, 0.08]} position={[-0.6, 0.72, 2.12]} />
      <mesh geometry={box} material={M.head} scale={[0.42, 0.15, 0.08]} position={[0.6, 0.72, 2.12]} />
      <mesh geometry={box} material={M.tail} scale={[0.42, 0.15, 0.08]} position={[-0.6, 0.72, -2.12]} />
      <mesh geometry={box} material={M.tail} scale={[0.42, 0.15, 0.08]} position={[0.6, 0.72, -2.12]} />
      <mesh geometry={box} material={M.darkChrome} scale={[1.18, 0.22, 0.08]} position={[0, 0.53, 2.13]} />
      <mesh geometry={box} material={M.chrome} scale={[0.7, 0.2, 0.04]} position={[0, 0.53, -2.13]} />
      <mesh geometry={box} material={M.darkChrome} scale={[0.14, 0.09, 0.12]} position={[-0.95, 1.06, 0.55]} />
      <mesh geometry={box} material={M.darkChrome} scale={[0.14, 0.09, 0.12]} position={[0.95, 1.06, 0.55]} />
      {kind === 'taxi' && (
        <mesh geometry={box} material={M.taxiSign} scale={[0.72, 0.16, 0.28]} position={[0, 1.63, -0.15]} />
      )}
      {police && (
        <>
          <mesh geometry={box} material={M.policeStripe} scale={[1.84, 0.2, 4.0]} position={[0, 0.72, 0]} />
          <mesh ref={bar} geometry={box} material={policeBarMat} scale={[1.04, 0.14, 0.35]} position={[0, 1.65, -0.2]} />
        </>
      )}
    </group>
  );
}
