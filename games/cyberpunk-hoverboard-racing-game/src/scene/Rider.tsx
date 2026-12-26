/**
 * Jointed futuristic rider. Feet are planted on the deck; hips, torso and hands are
 * driven by a blended pose and the knees/elbows are solved with two-bone IK.
 */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { boardById, type BoardDef } from "../game/config";
import { world } from "../game/runtime";
import { useProfile } from "../store/profile";

type V = [number, number, number];
interface Pose {
  hip: V;
  lean: number; // torso pitch toward travel direction
  side: number; // torso roll
  handF: V; // hand near the nose, relative to chest
  handB: V;
}

const POSES: Record<string, Pose> = {
  stand: { hip: [0.02, 0.86, 0], lean: 0.18, side: 0, handF: [0.28, -0.3, -0.55], handB: [-0.12, -0.32, 0.55] },
  accel: { hip: [0.02, 0.72, -0.06], lean: 0.55, side: 0, handF: [0.35, -0.35, -0.45], handB: [-0.35, -0.12, 0.6] },
  jump: { hip: [0.06, 0.56, 0], lean: 0.35, side: 0, handF: [0.3, 0.3, -0.55], handB: [-0.3, 0.3, 0.55] },
  air: { hip: [0.03, 0.66, 0], lean: 0.12, side: 0, handF: [0.4, 0.08, -0.65], handB: [-0.4, 0.12, 0.65] },
  land: { hip: [0.08, 0.46, 0], lean: 0.6, side: 0, handF: [0.55, -0.3, -0.45], handB: [-0.4, -0.25, 0.5] },
  slide: { hip: [-0.06, 0.3, 0.22], lean: -0.95, side: 0.1, handF: [0.3, -0.05, -0.65], handB: [-0.45, -0.45, 0.35] },
  activate: { hip: [0.02, 0.8, 0], lean: 0.1, side: 0, handF: [0.15, 0.72, -0.1], handB: [-0.3, -0.2, 0.45] },
  crash: { hip: [0.1, 0.8, 0.2], lean: -0.7, side: 0.5, handF: [0.5, 0.55, -0.4], handB: [-0.6, 0.5, 0.4] },
};

const UP = new THREE.Vector3(0, 1, 0);
const dir = new THREE.Vector3();
const mid = new THREE.Vector3();
const bend = new THREE.Vector3();

function segment(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  dir.subVectors(b, a);
  const len = dir.length();
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.scale.set(1, len, 1);
}

/** two-bone IK: returns the middle joint into `out` */
function solve(a: THREE.Vector3, b: THREE.Vector3, len: number, pole: V, out: THREE.Vector3) {
  dir.subVectors(b, a);
  const d = Math.min(dir.length(), len * 2 - 0.001);
  dir.normalize();
  mid.copy(a).addScaledVector(dir, d / 2);
  bend.set(...pole).addScaledVector(dir, -bend.dot(dir)).normalize();
  out.copy(mid).addScaledVector(bend, Math.sqrt(Math.max(0, len * len - (d / 2) ** 2)));
}

function build(def: BoardDef) {
  const suit = new THREE.MeshStandardMaterial({ color: "#2b3150", metalness: 0.5, roughness: 0.45, emissive: "#111633", emissiveIntensity: 0.7 });
  const armor = new THREE.MeshStandardMaterial({ color: "#aab6d8", metalness: 0.8, roughness: 0.28 });
  const neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.glow).multiplyScalar(2), toneMapped: false });
  const group = new THREE.Group();
  const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = group, pos: V = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    parent.add(m);
    return m;
  };
  const limb = (r1: number, r2: number) => new THREE.CylinderGeometry(r2, r1, 1, 10);
  const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);

  const legs = [0, 1].map(() => {
    const thigh = mk(limb(0.105, 0.078), suit);
    const shin = mk(limb(0.08, 0.062), suit);
    const knee = mk(ball(0.088), armor);
    const boot = mk(box(0.34, 0.13, 0.17), armor);
    mk(box(0.34, 0.025, 0.19), neon, boot, [0, -0.06, 0]);
    return { thigh, shin, knee, boot };
  });
  const arms = [0, 1].map(() => {
    const upper = mk(limb(0.072, 0.058), suit);
    const fore = mk(limb(0.06, 0.048), armor);
    const elbow = mk(ball(0.062), suit);
    const hand = mk(ball(0.062), neon);
    const pad = mk(ball(0.11), armor);
    return { upper, fore, elbow, hand, pad };
  });

  const pelvis = mk(box(0.27, 0.18, 0.36), suit);
  mk(box(0.29, 0.04, 0.38), neon, pelvis, [0, 0.07, 0]);

  const torso = new THREE.Group();
  group.add(torso);
  const chest = mk(new THREE.CylinderGeometry(0.21, 0.14, 0.52, 8), suit, torso, [0, 0.3, 0]);
  chest.scale.set(0.8, 1, 1.15);
  mk(box(0.08, 0.3, 0.3), armor, torso, [0.13, 0.34, 0]);
  mk(box(0.02, 0.2, 0.05), neon, torso, [0.175, 0.34, 0]);
  // backpack reactor
  mk(box(0.16, 0.34, 0.28), armor, torso, [-0.2, 0.34, 0]);
  mk(box(0.03, 0.26, 0.06), neon, torso, [-0.29, 0.34, 0.07]);
  mk(box(0.03, 0.26, 0.06), neon, torso, [-0.29, 0.34, -0.07]);

  const head = new THREE.Group();
  torso.add(head);
  head.position.set(0.02, 0.73, 0);
  mk(ball(0.165), armor, head);
  mk(box(0.24, 0.085, 0.2), neon, head, [0, 0.015, -0.085]);
  mk(box(0.06, 0.05, 0.26), neon, head, [0, 0.165, 0.03]);

  return { group, legs, arms, pelvis, torso, head };
}

export default function Rider() {
  const equipped = useProfile((s) => s.equipped);
  const rig = useMemo(() => build(boardById(equipped)), [equipped]);
  const st = useMemo(
    () => ({
      hip: new THREE.Vector3(0, 0.86, 0), lean: 0.18, side: 0,
      handF: new THREE.Vector3(...POSES.stand.handF), handB: new THREE.Vector3(...POSES.stand.handB),
      a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((_, delta) => {
    const p = world.player;
    const dt = world.paused ? 0 : Math.min(delta, 0.05);
    let key = "stand";
    if (world.mode === "crash" || world.mode === "over") key = "crash";
    else if (p.sliding > 0) key = "slide";
    else if (!p.grounded) key = p.vy > 3 ? "jump" : "air";
    else if (p.landing > 0.05) key = "land";
    else if (p.activate > 0) key = "activate";
    else if (world.mode === "run") key = "accel";
    const pose = POSES[key];
    const k = 1 - Math.exp(-(key === "slide" || key === "land" ? 22 : 12) * dt);
    const t = world.time;
    const turn = Math.max(-1, Math.min(1, p.vx / 9));
    st.hip.x += (pose.hip[0] + turn * 0.14 - st.hip.x) * k;
    st.hip.y += (pose.hip[1] + Math.sin(t * 5) * 0.015 - st.hip.y) * k;
    st.hip.z += (pose.hip[2] - st.hip.z) * k;
    const boostLean = world.timers.boost ? 0.3 : 0;
    st.lean += (pose.lean + boostLean - st.lean) * k;
    st.side += (pose.side + turn * 0.34 - st.side) * k;
    st.handF.lerp(st.a.set(...pose.handF), k);
    st.handB.lerp(st.a.set(...pose.handB), k);

    const { pelvis, torso, head, legs, arms } = rig;
    pelvis.position.copy(st.hip);
    torso.position.copy(st.hip);
    // travel direction is -Z, so pitching forward is a negative rotation about X
    torso.rotation.set(-st.lean, 0.35, -st.side);
    head.rotation.set(st.lean * 0.6, 0.1, st.side * 0.5);
    torso.updateMatrix();

    legs.forEach((leg, i) => {
      const front = i === 0;
      const sideSign = front ? -1 : 1;
      const foot = st.a.set(front ? 0.02 : -0.02, 0.09, sideSign * 0.47);
      const hip = st.b.set(st.hip.x, st.hip.y - 0.04, st.hip.z + sideSign * 0.13);
      solve(hip, foot, 0.47, [1, 0, -0.55], st.c);
      segment(leg.thigh, hip, st.c);
      segment(leg.shin, st.c, foot);
      leg.knee.position.copy(st.c);
      leg.boot.position.copy(foot);
      leg.boot.rotation.y = front ? 0.3 : 0.08;
    });

    arms.forEach((arm, i) => {
      const front = i === 0;
      const shoulder = st.a.set(0, 0.5, front ? -0.27 : 0.27).applyMatrix4(torso.matrix);
      const wave = Math.sin(t * 4 + i * 2) * (key === "air" ? 0.08 : 0.025);
      const h = front ? st.handF : st.handB;
      const hand = st.b.set(st.hip.x + h.x, st.hip.y + 0.42 + h.y + wave, st.hip.z + h.z);
      // keep the hand within reach
      if (hand.distanceTo(shoulder) > 0.66) hand.sub(shoulder).setLength(0.66).add(shoulder);
      solve(shoulder, hand, 0.34, [-0.4, -0.7, front ? -0.3 : 0.3], st.c);
      segment(arm.upper, shoulder, st.c);
      segment(arm.fore, st.c, hand);
      arm.elbow.position.copy(st.c);
      arm.hand.position.copy(hand);
      arm.pad.position.copy(shoulder);
    });
  });

  return <primitive object={rig.group} />;
}
