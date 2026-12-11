import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getOperator, RARITY_COLORS, WEAPONS, type WeaponId } from '../game/data';
import { makeHuman, setHumanWeapon, weaponModel } from '../game/models';

interface Props {
  mode: 'operator' | 'weapon';
  operatorId: string;
  weaponId: WeaponId;
  className?: string;
}

export const Preview3D: React.FC<Props> = ({ mode, operatorId, weaponId, className = '' }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rotRef = useRef({ yaw: mode === 'operator' ? 0.38 : 0.92, drag: false, lastX: 0, auto: true });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);

    // 3-point tactical studio lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.05);
    const key = new THREE.DirectionalLight(0xfff4d6, 2.1);
    key.position.set(3.2, 4.8, 3.8);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rim.position.set(-3.5, 2.5, -3.2);
    const fill = new THREE.PointLight(0xf59e0b, 0.9, 10);
    fill.position.set(1.8, 0.8, 2.2);
    scene.add(hemi, key, rim, fill);

    const stage = new THREE.Group();
    scene.add(stage);

    const op = getOperator(operatorId);
    const wDef = WEAPONS[weaponId];
    const accentHex = mode === 'operator' ? op.accent : RARITY_COLORS[wDef.rarity];

    // Illuminated holo-pad ring
    const padGeo = new THREE.CylinderGeometry(0.95, 1.08, 0.07, 6);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 });
    const pad = new THREE.Mesh(padGeo, padMat);
    const ringGeo = new THREE.RingGeometry(0.82, 0.92, 6);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);

    let humanRef: ReturnType<typeof makeHuman> | null = null;
    let weaponGroup: THREE.Group | null = null;

    if (mode === 'operator') {
      camera.position.set(0, 1.28, 3.55);
      camera.lookAt(0, 1.02, 0);
      pad.position.y = -0.035;
      ring.position.y = 0.005;
      stage.add(pad, ring);

      const h = makeHuman(op.shirt, -1, operatorId);
      h.shadow.visible = false;
      setHumanWeapon(h, weaponId);
      // Ready combat stance
      h.body.rotation.y = Math.PI; // face toward +Z camera
      if (wDef.kind === 'gun') {
        h.holder.rotation.x = 1.18;
        h.holder.rotation.z = -0.18;
        h.armL.rotation.x = 1.05;
        h.armL.rotation.z = 0.36;
        if (h.weapon) h.weapon.rotation.x = -1.12;
      } else {
        h.holder.rotation.x = 0.72;
        h.holder.rotation.z = -0.22;
        h.armL.rotation.x = 0.35;
        h.armL.rotation.z = -0.15;
        if (h.weapon) h.weapon.rotation.x = -Math.PI / 2 + 0.35;
      }
      stage.add(h.root);
      humanRef = h;
    } else {
      camera.position.set(0, 0.34, 2.05);
      camera.lookAt(0, 0.02, 0);
      pad.scale.setScalar(0.75);
      pad.position.y = -0.44;
      ring.scale.setScalar(0.75);
      ring.position.y = -0.41;
      stage.add(pad, ring);

      const holder = new THREE.Group();
      const wm = weaponModel(weaponId);
      // Center weapon visually based on barrel length
      const zCenter = weaponId === 'sniper' || weaponId === 'lmg' ? 0.42 : weaponId === 'ar' || weaponId === 'shotgun' || weaponId === 'axe' ? 0.32 : 0.16;
      const sc = weaponId === 'knife' || weaponId === 'pistol' || weaponId === 'revolver' ? 1.85 : weaponId === 'sniper' || weaponId === 'lmg' ? 1.18 : 1.42;
      wm.position.set(0, 0.02, zCenter);
      holder.scale.setScalar(sc);
      holder.rotation.z = 0.08;
      holder.add(wm);
      stage.add(holder);
      weaponGroup = holder;
    }

    const resize = () => {
      const w = Math.max(60, el.clientWidth);
      const h = Math.max(60, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = (performance.now() - t0) * 0.001;
      if (rotRef.current.auto && !rotRef.current.drag) {
        rotRef.current.yaw += mode === 'operator' ? 0.0065 : 0.011;
      }
      stage.rotation.y = rotRef.current.yaw;
      if (humanRef) {
        humanRef.body.position.y = Math.sin(t * 2.1) * 0.018;
        humanRef.head.rotation.y = Math.sin(t * 1.2) * 0.08;
      }
      if (weaponGroup) {
        weaponGroup.position.y = Math.sin(t * 2.2) * 0.03;
      }
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      padGeo.dispose();
      padMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
    };
  }, [mode, operatorId, weaponId]);

  return (
    <div
      ref={mountRef}
      className={`cursor-grab active:cursor-grabbing select-none ${className}`}
      onPointerDown={(e) => {
        rotRef.current.drag = true;
        rotRef.current.auto = false;
        rotRef.current.lastX = e.clientX;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!rotRef.current.drag) return;
        const dx = e.clientX - rotRef.current.lastX;
        rotRef.current.lastX = e.clientX;
        rotRef.current.yaw += dx * 0.012;
      }}
      onPointerUp={() => {
        rotRef.current.drag = false;
      }}
      onDoubleClick={() => {
        rotRef.current.auto = true;
      }}
      title="Drag to rotate 360° · Double-click for auto-spin"
    />
  );
};
