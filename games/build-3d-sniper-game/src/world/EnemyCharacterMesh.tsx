import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EnemyEntity } from '../ai/enemyAI';

interface EnemyCharacterMeshProps {
  enemy: EnemyEntity;
  thermalActive: boolean;
}

export const EnemyCharacterMesh: React.FC<EnemyCharacterMeshProps> = ({
  enemy,
  thermalActive,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const hipsRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const torsoGroupRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const weaponGroupRef = useRef<THREE.Group>(null);
  const glintRef = useRef<THREE.Mesh>(null);
  const diamondRef = useRef<THREE.Mesh>(null);
  const radarRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!rootRef.current) return;
    const t = clock.getElapsedTime();
    rootRef.current.position.set(enemy.x, enemy.y, enemy.z);

    if (radarRef.current && enemy.state !== 'dead') {
      radarRef.current.rotation.y = t * 2.4;
    }
    if (diamondRef.current) {
      diamondRef.current.rotation.y = t * 2.6;
      diamondRef.current.position.y =
        (enemy.enemyClass === 'hostage' ? 1.64 : 1.2) + Math.sin(t * 3.8) * 0.05;
    }

    if (enemy.state === 'dead') {
      // Multi-joint crumple + collapse onto ground
      const k = Math.min(1, enemy.deathProgress);
      const easeK = 1 - Math.pow(1 - k, 2.2);
      rootRef.current.rotation.set(-easeK * (Math.PI / 2.08), enemy.rotY, easeK * 0.14);
      rootRef.current.position.y = enemy.y + easeK * 0.14;
      if (leftHipRef.current) leftHipRef.current.rotation.x = -easeK * 0.35;
      if (rightHipRef.current) rightHipRef.current.rotation.x = easeK * 0.18;
      if (leftShinRef.current) leftShinRef.current.rotation.x = easeK * 0.65;
      if (rightShinRef.current) rightShinRef.current.rotation.x = easeK * 0.42;
      if (torsoGroupRef.current) torsoGroupRef.current.rotation.x = easeK * 0.22;
      if (glintRef.current) glintRef.current.visible = false;
      return;
    }

    rootRef.current.rotation.set(0, enemy.rotY, 0);

    // Articulated hip + knee stride when patrolling / repositioning
    const ph = enemy.animTime * 1.65;
    const amp = enemy.isMoving ? 1 : 0;
    const swing = Math.sin(ph) * 0.62 * amp;
    const kneeL = Math.max(0, -Math.cos(ph)) * 0.72 * amp + (enemy.state === 'engaging' ? 0.24 : 0.04);
    const kneeR = Math.max(0, Math.cos(ph)) * 0.72 * amp + (enemy.state === 'engaging' ? 0.24 : 0.04);
    const bounce = enemy.isMoving ? Math.abs(Math.sin(ph)) * 0.04 : Math.sin(t * 2.1) * 0.01;
    const crouchDrop = enemy.state === 'engaging' ? -0.07 : 0;

    if (hipsRef.current) {
      hipsRef.current.position.y = bounce + crouchDrop;
      hipsRef.current.rotation.y = -swing * 0.14;
    }
    if (leftHipRef.current) leftHipRef.current.rotation.x = swing - kneeL * 0.35;
    if (rightHipRef.current) rightHipRef.current.rotation.x = -swing - kneeR * 0.35;
    if (leftShinRef.current) leftShinRef.current.rotation.x = kneeL;
    if (rightShinRef.current) rightShinRef.current.rotation.x = kneeR;

    if (torsoGroupRef.current) {
      const flinch = enemy.hitFlashTimer > 0 ? -0.28 : 0;
      const crouchLean = enemy.state === 'engaging' ? 0.18 : enemy.isMoving ? 0.08 : 0.02;
      torsoGroupRef.current.rotation.x = crouchLean + flinch;
      torsoGroupRef.current.rotation.y = swing * 0.18;
    }

    if (headGroupRef.current) {
      // Patrol lookout scan vs locked sightline when engaging
      const scanYaw =
        enemy.state === 'engaging'
          ? 0
          : Math.sin(t * 1.15 + enemy.x * 0.2) * (enemy.state === 'suspicious' ? 0.42 : 0.24);
      headGroupRef.current.rotation.y = scanYaw;
      headGroupRef.current.rotation.x = enemy.state === 'engaging' ? -0.12 : 0;
    }

    if (weaponGroupRef.current) {
      const aimKick = enemy.state === 'engaging' ? Math.max(0, Math.sin(t * 9)) * 0.03 : 0;
      weaponGroupRef.current.position.z = 0.42 - aimKick;
    }

    if (glintRef.current) {
      const showGlint = enemy.enemyClass === 'counter_sniper' && enemy.sniperGlintCharge > 0.08;
      glintRef.current.visible = showGlint;
      if (showGlint) {
        const s = 0.22 + enemy.sniperGlintCharge * 0.55;
        glintRef.current.scale.setScalar(s);
        glintRef.current.rotation.z = t * 3.2;
      }
    }
  });

  // Sabotage Electronic Node / Generator Array
  if (enemy.enemyClass === 'sabotage_node') {
    const destroyed = enemy.state === 'dead';
    return (
      <group ref={rootRef}>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[1.25, 1.44, 1.05]} />
          <meshStandardMaterial
            color={destroyed ? '#1f2937' : '#334155'}
            metalness={0.7}
            roughness={0.4}
          />
        </mesh>
        {/* Glowing Top Core Weakpoint */}
        <mesh position={[0, 1.78, 0]}>
          <cylinderGeometry args={[0.38, 0.44, 0.68, 12]} />
          <meshStandardMaterial
            color={destroyed ? '#27272a' : thermalActive ? '#fef08a' : '#ef4444'}
            emissive={destroyed ? '#000000' : thermalActive ? '#f97316' : '#dc2626'}
            emissiveIntensity={destroyed ? 0 : 1.85}
          />
        </mesh>
        {!destroyed && (
          <group position={[0, 2.38, 0]}>
            <mesh>
              <cylinderGeometry args={[0.04, 0.04, 0.75, 6]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.9} />
            </mesh>
            <mesh ref={radarRef} position={[0, 0.34, 0]}>
              <boxGeometry args={[0.72, 0.12, 0.08]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
            </mesh>
          </group>
        )}
      </group>
    );
  }

  // Steel Range Target Dummy
  if (enemy.enemyClass === 'target_dummy') {
    const down = enemy.state === 'dead';
    return (
      <group ref={rootRef}>
        <mesh position={[0, 0.14, 0]}>
          <boxGeometry args={[0.9, 0.28, 0.5]} />
          <meshStandardMaterial color="#27272a" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow>
          <boxGeometry args={[0.78, 1.12, 0.09]} />
          <meshStandardMaterial
            color={down ? '#3f3f46' : thermalActive ? '#fde047' : '#e2e8f0'}
            emissive={thermalActive && !down ? '#f59e0b' : '#000000'}
            emissiveIntensity={thermalActive && !down ? 1.2 : 0}
            metalness={0.6}
            roughness={0.3}
          />
        </mesh>
        <mesh position={[0, 1.62, 0.02]}>
          <cylinderGeometry args={[0.25, 0.25, 0.1, 16]} />
          <meshStandardMaterial
            color={down ? '#52525b' : '#ef4444'}
            emissive={!down ? '#dc2626' : '#000000'}
            emissiveIntensity={!down ? 0.55 : 0}
          />
        </mesh>
      </group>
    );
  }

  // Friendly Hostage (Kneeling high-visibility silhouette)
  if (enemy.enemyClass === 'hostage') {
    return (
      <group ref={rootRef}>
        <mesh position={[0, 0.45, 0]} castShadow>
          <boxGeometry args={[0.5, 0.78, 0.36]} />
          <meshStandardMaterial
            color="#0284c7"
            emissive={thermalActive ? '#38bdf8' : '#0369a1'}
            emissiveIntensity={thermalActive ? 1.3 : 0.3}
          />
        </mesh>
        <mesh position={[0, 1.04, 0]} castShadow>
          <sphereGeometry args={[0.21, 12, 12]} />
          <meshStandardMaterial
            color="#fed7aa"
            emissive={thermalActive ? '#bae6fd' : '#000000'}
            emissiveIntensity={thermalActive ? 1.1 : 0}
          />
        </mesh>
        {/* Bound wrists behind back */}
        <mesh position={[-0.22, 0.5, -0.12]} rotation={[0.4, 0, -0.3]}>
          <boxGeometry args={[0.12, 0.42, 0.12]} />
          <meshStandardMaterial color="#0284c7" />
        </mesh>
        <mesh position={[0.22, 0.5, -0.12]} rotation={[0.4, 0, 0.3]}>
          <boxGeometry args={[0.12, 0.42, 0.12]} />
          <meshStandardMaterial color="#0284c7" />
        </mesh>
        {/* Overhead Friendly Diamond Marker */}
        <mesh ref={diamondRef} position={[0, 1.65, 0]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshBasicMaterial color="#38bdf8" />
        </mesh>
      </group>
    );
  }

  // Humanoid Combatant Silhouette Colors per Role
  const isDead = enemy.state === 'dead';
  const uniformColor =
    enemy.enemyClass === 'commander'
      ? '#7f1d1d'
      : enemy.enemyClass === 'armored'
      ? '#334155'
      : enemy.enemyClass === 'counter_sniper'
      ? '#364935'
      : enemy.enemyClass === 'scout'
      ? '#3f3f46'
      : '#44403c';

  const vestColor =
    enemy.enemyClass === 'commander'
      ? '#b91c1c'
      : enemy.enemyClass === 'armored'
      ? '#0f172a'
      : '#1c1917';

  const thermalEmissive = !isDead && thermalActive ? '#fb923c' : '#000000';
  const thermalHead = !isDead && thermalActive ? '#fef08a' : '#000000';
  const thermalAmt = !isDead && thermalActive ? 1.65 : 0;

  return (
    <group ref={rootRef}>
      <group ref={hipsRef}>
        {/* Articulated Left Leg (Hip -> Thigh -> Knee Shin -> Boot) */}
        <group ref={leftHipRef} position={[-0.14, 0.88, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <boxGeometry args={[0.19, 0.44, 0.21]} />
            <meshStandardMaterial
              color={uniformColor}
              emissive={thermalEmissive}
              emissiveIntensity={thermalAmt * 0.8}
              roughness={0.75}
            />
          </mesh>
          <group ref={leftShinRef} position={[0, -0.44, 0]}>
            <mesh position={[0, -0.19, 0]} castShadow>
              <boxGeometry args={[0.165, 0.38, 0.185]} />
              <meshStandardMaterial
                color={uniformColor}
                emissive={thermalEmissive}
                emissiveIntensity={thermalAmt * 0.75}
                roughness={0.78}
              />
            </mesh>
            <mesh position={[0, -0.4, 0.04]} castShadow>
              <boxGeometry args={[0.18, 0.1, 0.27]} />
              <meshStandardMaterial color="#18181b" roughness={0.85} />
            </mesh>
          </group>
        </group>

        {/* Articulated Right Leg (Hip -> Thigh -> Knee Shin -> Boot) */}
        <group ref={rightHipRef} position={[0.14, 0.88, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow>
            <boxGeometry args={[0.19, 0.44, 0.21]} />
            <meshStandardMaterial
              color={uniformColor}
              emissive={thermalEmissive}
              emissiveIntensity={thermalAmt * 0.8}
              roughness={0.75}
            />
          </mesh>
          <group ref={rightShinRef} position={[0, -0.44, 0]}>
            <mesh position={[0, -0.19, 0]} castShadow>
              <boxGeometry args={[0.165, 0.38, 0.185]} />
              <meshStandardMaterial
                color={uniformColor}
                emissive={thermalEmissive}
                emissiveIntensity={thermalAmt * 0.75}
                roughness={0.78}
              />
            </mesh>
            <mesh position={[0, -0.4, 0.04]} castShadow>
              <boxGeometry args={[0.18, 0.1, 0.27]} />
              <meshStandardMaterial color="#18181b" roughness={0.85} />
            </mesh>
          </group>
        </group>

        {/* Upper Articulated Torso, Armor, Arms, Rifle & Head */}
        <group ref={torsoGroupRef} position={[0, 0.88, 0]}>
          {/* Torso + Tactical Plate Carrier */}
          <mesh position={[0, 0.28, 0]} castShadow>
            <boxGeometry
              args={[
                enemy.enemyClass === 'armored' ? 0.62 : 0.5,
                0.56,
                enemy.enemyClass === 'armored' ? 0.36 : 0.28,
              ]}
            />
            <meshStandardMaterial
              color={vestColor}
              emissive={thermalEmissive}
              emissiveIntensity={thermalAmt}
              roughness={0.55}
              metalness={enemy.enemyClass === 'armored' ? 0.55 : 0.2}
            />
          </mesh>

          {/* Counter-Sniper Ghillie Woodland Cloak */}
          {enemy.enemyClass === 'counter_sniper' && (
            <mesh position={[0, 0.26, -0.16]} rotation={[0.14, 0, 0]} castShadow>
              <boxGeometry args={[0.58, 0.62, 0.07]} />
              <meshStandardMaterial color="#2f422b" roughness={0.95} />
            </mesh>
          )}

          {/* Commander Comms Backpack & Whip Antenna */}
          {enemy.enemyClass === 'commander' && (
            <group position={[0, 0.32, -0.19]}>
              <mesh castShadow>
                <boxGeometry args={[0.32, 0.38, 0.12]} />
                <meshStandardMaterial color="#27272a" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[0.11, 0.44, 0]}>
                <cylinderGeometry args={[0.01, 0.014, 0.62, 6]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.9} />
              </mesh>
            </group>
          )}

          {/* Shoulder Pauldrons on Armored / Commander */}
          {(enemy.enemyClass === 'armored' || enemy.enemyClass === 'commander') && (
            <>
              <mesh position={[-0.36, 0.46, 0]}>
                <boxGeometry args={[0.16, 0.2, 0.28]} />
                <meshStandardMaterial
                  color={enemy.enemyClass === 'commander' ? '#eab308' : '#475569'}
                  metalness={0.75}
                  roughness={0.3}
                />
              </mesh>
              <mesh position={[0.36, 0.46, 0]}>
                <boxGeometry args={[0.16, 0.2, 0.28]} />
                <meshStandardMaterial
                  color={enemy.enemyClass === 'commander' ? '#eab308' : '#475569'}
                  metalness={0.75}
                  roughness={0.3}
                />
              </mesh>
            </>
          )}

          {/* Arms Aiming Weapon Forward (+Z local) */}
          <mesh position={[-0.26, 0.38, 0.18]} rotation={[0.95, 0.2, 0]}>
            <boxGeometry args={[0.13, 0.48, 0.13]} />
            <meshStandardMaterial
              color={uniformColor}
              emissive={thermalEmissive}
              emissiveIntensity={thermalAmt * 0.75}
            />
          </mesh>
          <mesh position={[0.24, 0.38, 0.18]} rotation={[1.05, -0.2, 0]}>
            <boxGeometry args={[0.13, 0.48, 0.13]} />
            <meshStandardMaterial
              color={uniformColor}
              emissive={thermalEmissive}
              emissiveIntensity={thermalAmt * 0.75}
            />
          </mesh>

          {/* Enemy Weapon Model + Barrel */}
          <group ref={weaponGroupRef} position={[0.04, 0.38, 0.42]}>
            <mesh>
              <boxGeometry
                args={[
                  0.07,
                  0.1,
                  enemy.enemyClass === 'counter_sniper' ? 0.72 : 0.56,
                ]}
              />
              <meshStandardMaterial color="#18181b" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh
              position={[0, 0.02, enemy.enemyClass === 'counter_sniper' ? 0.52 : 0.38]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry
                args={[0.016, 0.018, enemy.enemyClass === 'counter_sniper' ? 0.48 : 0.28, 8]}
              />
              <meshStandardMaterial color="#27272a" metalness={0.88} roughness={0.25} />
            </mesh>
          </group>

          {/* Counter-Sniper Scope Glint Flare */}
          <mesh ref={glintRef} position={[0.04, 0.48, 0.82]} visible={false}>
            <octahedronGeometry args={[0.35, 0]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>

          {/* Head & Role-Specific Headgear */}
          <group ref={headGroupRef} position={[0, 0.73, 0]}>
            <mesh castShadow>
              <sphereGeometry args={[0.21, 14, 14]} />
              <meshStandardMaterial
                color="#d6b499"
                emissive={thermalHead}
                emissiveIntensity={thermalAmt * 1.25}
                roughness={0.65}
              />
            </mesh>
            {/* Tactical Helmet / Beret / Ghillie Cowl */}
            <mesh position={[0, 0.07, -0.01]}>
              <sphereGeometry
                args={[
                  enemy.enemyClass === 'armored' ? 0.245 : 0.228,
                  12,
                  10,
                  0,
                  Math.PI * 2,
                  0,
                  Math.PI * 0.6,
                ]}
              />
              <meshStandardMaterial
                color={
                  enemy.enemyClass === 'commander'
                    ? '#991b1b'
                    : enemy.enemyClass === 'armored'
                    ? '#1e293b'
                    : enemy.enemyClass === 'counter_sniper'
                    ? '#2f422b'
                    : '#292524'
                }
                metalness={0.45}
                roughness={0.45}
              />
            </mesh>
            {/* Armored Ballistic Face Shield Visor */}
            {enemy.enemyClass === 'armored' && (
              <mesh position={[0, 0.01, 0.2]}>
                <boxGeometry args={[0.32, 0.14, 0.06]} />
                <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.2} />
              </mesh>
            )}
            {/* Scout Dual-Tube Night Vision Goggles */}
            {enemy.enemyClass === 'scout' && (
              <group position={[0, 0.05, 0.22]}>
                <mesh position={[-0.055, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.08, 8]} />
                  <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.1} />
                </mesh>
                <mesh position={[0.055, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.032, 0.032, 0.08, 8]} />
                  <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.1} />
                </mesh>
              </group>
            )}
          </group>

          {/* Overhead Tactical Recon Diamond if Tagged or Priority Target */}
          {!isDead && (enemy.tagged || enemy.isPriorityTarget) && (
            <mesh ref={diamondRef} position={[0, 1.18, 0]}>
              <octahedronGeometry args={[enemy.isPriorityTarget ? 0.17 : 0.12, 0]} />
              <meshBasicMaterial
                color={
                  enemy.isPriorityTarget
                    ? '#f59e0b'
                    : enemy.state === 'engaging'
                    ? '#ef4444'
                    : '#10b981'
                }
              />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
};
