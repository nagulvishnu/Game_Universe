/** Procedural hoverboard models. Nose points toward -Z. */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { boardById, type BoardDef } from "../game/config";

type Pt = [number, number]; // [half-width x, position along board (+ = nose)]

// right-hand side outline from tail to nose; mirrored for the left side
const OUTLINES: Record<BoardDef["shape"], Pt[]> = {
  pulse: [[0.22, -1.05], [0.36, -0.85], [0.36, 0.65], [0.26, 0.98], [0, 1.15]],
  phantom: [[0.3, -1.1], [0.24, -0.6], [0.4, 0.15], [0.3, 0.8], [0, 1.3]],
  blade: [[0.46, -1.12], [0.22, -0.8], [0.3, 0.1], [0.14, 0.75], [0, 1.45]],
  thunder: [[0.3, -1.05], [0.46, -0.7], [0.24, -0.25], [0.44, 0.3], [0.22, 0.75], [0, 1.25]],
  plasma: [[0.28, -1.0], [0.46, -0.5], [0.34, 0.1], [0.42, 0.65], [0.18, 1.1], [0, 1.15]],
  quantum: [[0.34, -0.95], [0.4, -0.4], [0.4, 0.4], [0.3, 0.95], [0.12, 1.15]],
  shadow: [[0.2, -1.2], [0.48, -0.9], [0.3, -0.3], [0.36, 0.55], [0, 1.4]],
  inferno: [[0.42, -1.1], [0.34, -0.55], [0.44, 0.0], [0.26, 0.7], [0, 1.35]],
  frost: [[0.18, -1.15], [0.38, -0.8], [0.34, 0.5], [0.4, 0.8], [0, 1.3]],
  galaxy: [[0.3, -1.1], [0.5, -0.55], [0.3, 0.05], [0.36, 0.7], [0, 1.35]],
};

function slab(pts: Pt[], depth: number, scale = 1, bevel = 0.025) {
  const s = new THREE.Shape();
  s.moveTo(0, pts[0][1] * scale);
  pts.forEach(([x, z]) => s.lineTo(x * scale, z * scale));
  [...pts].reverse().forEach(([x, z]) => s.lineTo(-x * scale, z * scale));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2);
  return g;
}

let glowTex: THREE.CanvasTexture | null = null;
export function radialTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.45, "rgba(255,255,255,0.35)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}

function Glow({ color, k = 2 }: { color: string; k?: number }) {
  const c = useMemo(() => new THREE.Color(color).multiplyScalar(k), [color, k]);
  return <meshBasicMaterial color={c} toneMapped={false} />;
}

function Bar({ p, s, color, r = [0, 0, 0], k }: { p: [number, number, number]; s: [number, number, number]; color: string; r?: [number, number, number]; k?: number }) {
  return (
    <mesh position={p} rotation={r}>
      <boxGeometry args={s} />
      <Glow color={color} k={k} />
    </mesh>
  );
}

function Metal({ p, s, color, r = [0, 0, 0] }: { p: [number, number, number]; s: [number, number, number]; color: string; r?: [number, number, number] }) {
  return (
    <mesh position={p} rotation={r}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={color} metalness={0.8} roughness={0.3} />
    </mesh>
  );
}

export default function Hoverboard({ id }: { id: string }) {
  const def = boardById(id);
  const spin = useRef<THREE.Group>(null);
  const float = useRef<THREE.Group>(null);
  const flames = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const pts = OUTLINES[def.shape];
    return { deck: slab(pts, 0.09), rim: slab(pts, 0.03, 1.06, 0.008), top: slab(pts, 0.015, 0.62, 0.005) };
  }, [def.shape]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (spin.current) spin.current.rotation.z = t * (def.shape === "galaxy" ? 1.6 : 3);
    if (float.current) float.current.position.y = Math.sin(t * 3) * 0.035;
    if (flames.current) flames.current.children.forEach((c, i) => c.scale.setY(0.8 + Math.sin(t * 30 + i * 2) * 0.25));
  });

  const { glow, accent, deck } = def;
  const thrusterX = def.shape === "blade" || def.shape === "shadow" ? 0.27 : 0.17;

  return (
    <group>
      <mesh geometry={geo.rim} position={[0, -0.01, 0]}>
        <Glow color={glow} k={1.8} />
      </mesh>
      <mesh geometry={geo.deck} position={[0, 0.02, 0]}>
        <meshStandardMaterial color={deck} metalness={def.shape === "frost" ? 0.3 : 0.75} roughness={0.28} emissive={deck} emissiveIntensity={0.18} />
      </mesh>
      <mesh geometry={geo.top} position={[0, 0.14, 0]}>
        <meshStandardMaterial color={def.shape === "frost" || def.shape === "quantum" ? "#24405a" : "#0a0c14"} metalness={0.4} roughness={0.7} />
      </mesh>
      {/* foot pads */}
      {[-0.48, 0.46].map((z) => (
        <Bar key={z} p={[0, 0.165, z]} s={[0.34, 0.012, 0.06]} color={accent} k={1.5} />
      ))}

      {def.shape === "pulse" && <Bar p={[0, 0.165, 0]} s={[0.07, 0.012, 0.5]} color={glow} />}
      {def.shape === "phantom" &&
        [-1, 1].map((s) => (
          <group key={s}>
            <Bar p={[s * 0.46, 0.05, 0.1]} s={[0.04, 0.04, 1]} color={glow} k={2.6} />
            <Metal p={[s * 0.4, 0.05, 0.1]} s={[0.1, 0.02, 0.12]} color={accent} />
          </group>
        ))}
      {def.shape === "blade" &&
        [-1, 1].map((s) => (
          <group key={s}>
            <Metal p={[s * 0.44, 0.16, 0.9]} s={[0.04, 0.22, 0.55]} color="#c9ccd8" r={[-0.45, 0, s * -0.4]} />
            <Bar p={[s * 0.1, 0.155, -0.9]} s={[0.04, 0.02, 0.45]} color={accent} r={[0, s * 0.35, 0]} />
          </group>
        ))}
      {def.shape === "thunder" &&
        [0.35, 0, -0.3].map((z, i) => <Bar key={z} p={[i % 2 ? 0.09 : -0.09, 0.17, z - 0.02]} s={[0.07, 0.012, 0.42]} color={accent} r={[0, 0.55, 0]} k={2} />)}
      {def.shape === "plasma" && (
        <group ref={float}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.56, 0.04, -0.25]}>
              <sphereGeometry args={[0.11, 14, 10]} />
              <Glow color={glow} k={2.4} />
            </mesh>
          ))}
          <mesh position={[0, -0.09, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.24, 0.045, 8, 24]} />
            <Glow color={glow} k={2.6} />
          </mesh>
        </group>
      )}
      {def.shape === "quantum" && (
        <group ref={float}>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.58, 0.06, 0]}>
              <Metal p={[0, 0, 0]} s={[0.12, 0.07, 1.1]} color={deck} />
              <Bar p={[s * 0.07, 0, 0]} s={[0.025, 0.04, 0.95]} color={glow} k={2.5} />
            </group>
          ))}
          <mesh position={[0, 0.06, 1.38]}>
            <octahedronGeometry args={[0.12]} />
            <Glow color={glow} k={2.5} />
          </mesh>
        </group>
      )}
      {def.shape === "shadow" &&
        [-1, 1].map((s) => (
          <group key={s}>
            <Metal p={[s * 0.45, 0.07, -0.8]} s={[0.26, 0.05, 0.55]} color="#14141c" r={[0, s * -0.3, s * 0.35]} />
            <Bar p={[s * 0.25, 0.155, 0.45]} s={[0.02, 0.012, 0.75]} color={glow} r={[0, s * 0.3, 0]} k={2.4} />
          </group>
        ))}
      {def.shape === "inferno" && (
        <>
          {[-1, 0, 1].map((s) => (
            <Bar key={s} p={[s * 0.13, 0.17, -0.02 - Math.abs(s) * 0.15]} s={[0.05, 0.012, 0.55]} color={s ? accent : "#ffd23f"} k={2} />
          ))}
          {[-1, 1].map((s) => (
            <Metal key={s} p={[s * 0.34, 0.14, -0.85]} s={[0.05, 0.26, 0.35]} color="#5a140a" r={[0.4, 0, s * -0.35]} />
          ))}
        </>
      )}
      {def.shape === "frost" &&
        [-0.7, -0.2, 0.35].map((z, i) =>
          [-1, 1].map((s) => (
            <mesh key={`${z}${s}`} position={[s * 0.43, 0.06, z]} rotation={[0, 0, s * -1.25]}>
              <coneGeometry args={[0.07, 0.3 - i * 0.04, 4]} />
              <Glow color={glow} k={1.4} />
            </mesh>
          )),
        )}
      {def.shape === "galaxy" && (
        <>
          <group ref={spin} position={[0, 0.02, -0.75]}>
            <mesh>
              <torusGeometry args={[0.56, 0.022, 8, 40]} />
              <Glow color="#ff9de2" k={2.4} />
            </mesh>
            {[0, 2.1, 4.2].map((a) => (
              <mesh key={a} position={[Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0]}>
                <sphereGeometry args={[0.055, 10, 8]} />
                <Glow color="#ffffff" k={2.5} />
              </mesh>
            ))}
          </group>
          {Array.from({ length: 14 }, (_, i) => (
            <Bar key={i} p={[Math.sin(i * 7.7) * 0.18, 0.17, -0.8 + i * 0.12]} s={[0.022, 0.008, 0.022]} color={i % 2 ? "#ffffff" : "#ff9de2"} k={2.5} />
          ))}
        </>
      )}

      {/* thrusters */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * thrusterX, 0.02, 1.02]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.085, 0.11, 0.24, 12]} />
            <meshStandardMaterial color="#2a3044" metalness={0.9} roughness={0.25} />
          </mesh>
          <mesh position={[s * thrusterX, 0.02, 1.15]}>
            <circleGeometry args={[0.075, 14]} />
            <Glow color={def.trail} k={2.8} />
          </mesh>
        </group>
      ))}
      <group ref={flames}>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * thrusterX, 0.02, 1.36]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.07, 0.44, 10, 1, true]} />
            <meshBasicMaterial color={def.trail} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      </group>
      {/* anti-gravity pads */}
      {[-0.55, 0.55].map((z) => (
        <mesh key={z} position={[0, -0.045, z]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.17, 0.035, 8, 24]} />
          <Glow color={glow} k={2.2} />
        </mesh>
      ))}
      <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.6, 3]} />
        <meshBasicMaterial map={radialTexture()} color={glow} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}
