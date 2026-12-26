import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useStore } from "../game/store";
import { getVehicle } from "../game/vehicles";
import { buildBike } from "./models/bike";
import { buildCar } from "./models/car";
import { disposeTree, type AnimState } from "./models/common";

const idle: AnimState = { steer: 0, spin: 0, roll: 0, pitch: 0, heave: 0, lean: 0, wheelie: 0, braking: false, nitro: false, drift: 0, time: 0, view: "external", lightsOn: true };

function Stage({ centered }: { centered: boolean }) {
  const selected = useStore((s) => s.selected);
  const custom = useStore((s) => s.custom[s.selected]);
  const { scene, gl, camera, size } = useThree();
  const turntable = useRef<THREE.Group>(null!);
  const drag = useRef({ active: false, x: 0, vel: 0.25 });

  const model = useMemo(() => {
    const spec = getVehicle(selected);
    const m = spec.cat === "bike" ? buildBike(spec, custom ?? {}) : buildCar(spec, custom ?? {});
    m.update(idle);
    return m;
  }, [selected, custom]);
  useEffect(() => () => disposeTree(model.root), [model]);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.03);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.75;
    return () => {
      scene.environment = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => {
      drag.current.active = true;
      drag.current.x = e.clientX;
    };
    const move = (e: PointerEvent) => {
      if (!drag.current.active) return;
      const dx = e.clientX - drag.current.x;
      drag.current.x = e.clientX;
      turntable.current.rotation.y += dx * 0.008;
      drag.current.vel = Math.sign(dx || 1) * 0.25;
    };
    const up = () => (drag.current.active = false);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl]);

  useFrame((_, dt) => {
    if (!drag.current.active) turntable.current.rotation.y += drag.current.vel * dt;
    const cam = camera as THREE.PerspectiveCamera;
    const bike = getVehicle(selected).cat === "bike";
    const portrait = size.width / size.height < 0.9;
    const dist = (bike ? 4.3 : 7.2) * (portrait ? 1.55 : 1);
    cam.position.lerp(tmp.set(dist * 0.55, bike ? 1.55 : 2.1, dist * 0.82), 1 - Math.exp(-4 * dt));
    cam.lookAt(0, bike ? 0.7 : 0.55, 0);
    // slide the vehicle out from under the menu panel
    const wide = size.width > 900 && !centered;
    cam.setViewOffset(size.width, size.height, wide ? -size.width * 0.19 : 0, size.width <= 900 ? size.height * 0.2 : 0, size.width, size.height);
  });

  return (
    <>
      <color attach="background" args={["#07090f"]} />
      <fog attach="fog" args={["#07090f", 14, 34]} />
      <hemisphereLight args={["#bcd0ff", "#1a1210", 0.7]} />
      <directionalLight position={[4, 7, 3]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={5} shadow-camera-bottom={-5} />
      <pointLight position={[-5, 2, -3]} intensity={45} color="#ff3b30" />
      <pointLight position={[5, 1.5, -5]} intensity={40} color="#2f7bff" />
      <group ref={turntable} rotation={[0, -0.3, 0]}>
        <primitive object={model.root} />
        <mesh position={[0, -0.09, 0]} receiveShadow>
          <cylinderGeometry args={[3.4, 3.55, 0.17, 72]} />
          <meshStandardMaterial color="#171a22" roughness={0.32} metalness={0.7} />
        </mesh>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry args={[3.22, 3.3, 96]} />
        <meshBasicMaterial color="#ff4438" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]} receiveShadow>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#0c0e14" roughness={0.45} metalness={0.5} />
      </mesh>
      {Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.sin(a) * 13, 2.6, Math.cos(a) * 13]} rotation={[0, a, 0]}>
            <boxGeometry args={[0.08, 5.5, 0.08]} />
            <meshBasicMaterial color={i % 3 === 0 ? "#ff4438" : "#3b4a70"} />
          </mesh>
        );
      })}
    </>
  );
}

const tmp = new THREE.Vector3();

export default function Showroom({ centered }: { centered: boolean }) {
  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 36, position: [5, 2.2, 6] }}>
      <Stage centered={centered} />
    </Canvas>
  );
}
