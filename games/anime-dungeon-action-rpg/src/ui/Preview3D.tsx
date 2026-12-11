import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildPlayer, type Look, type PlayerRig } from '../game/models';
import { WEAPONS } from '../game/data';

interface Preview3DProps {
  look: Look;
  height?: number;
}

export function Preview3D({ look, height = 300 }: Preview3DProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<PlayerRig | null>(null);
  const stageRef = useRef<THREE.Group | null>(null);
  const rimRef = useRef<THREE.PointLight | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 1.48, 3.85);
    camera.lookAt(0, 1.05, 0);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x24183c, 1.25));
    const key = new THREE.DirectionalLight(0xfff0d0, 2.2);
    key.position.set(2.8, 4.4, 3.6);
    scene.add(key);

    const rim = new THREE.PointLight(0xffd860, 2.6, 9);
    rim.position.set(-2.2, 2.3, -2.0);
    scene.add(rim);
    rimRef.current = rim;

    const fill = new THREE.PointLight(0x66ddff, 1.1, 8);
    fill.position.set(2.2, 1.2, 1.8);
    scene.add(fill);

    const stage = new THREE.Group();
    scene.add(stage);
    stageRef.current = stage;

    // Sculpted Tower Pedestal + Rotating Rune Ring
    const dais = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.2, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: 0x16122c, metalness: 0.72, roughness: 0.34 }),
    );
    dais.position.y = -0.07;
    stage.add(dais);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd860,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    ringMatRef.current = ringMat;
    const runeRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.96, 40), ringMat);
    runeRing.rotation.x = -Math.PI / 2;
    runeRing.position.y = 0.008;
    stage.add(runeRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.012, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0x66ddff, transparent: true, opacity: 0.45 }),
    );
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.012;
    stage.add(innerRing);

    const syncSize = () => {
      const w = Math.max(180, host.clientWidth || 260);
      const h = Math.max(180, host.clientHeight || height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(host);

    let dragging = false;
    let lastX = 0;
    let yaw = 0.34;
    let autoSpin = true;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      autoSpin = false;
      lastX = e.clientX;
      host.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.013;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };
    host.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = (performance.now() - t0) * 0.001;
      if (autoSpin && !dragging) yaw += 0.0065;
      stage.rotation.y = yaw;
      runeRing.rotation.z = t * 0.35;

      const rig = rigRef.current;
      if (rig) {
        const breathe = Math.sin(t * 2.3);
        const sway = Math.sin(t * 1.15);
        rig.body.position.y = 0.94 + breathe * 0.018;
        rig.body.rotation.z = -sway * 0.025;
        rig.torso.rotation.y = -sway * 0.05;
        rig.armR.rotation.set(-0.3 + breathe * 0.04, 0, -0.14);
        rig.armL.rotation.set(-0.18 + breathe * 0.03, 0, 0.14);
        rig.foreR.rotation.x = -0.32 + breathe * 0.03;
        rig.foreL.rotation.x = -0.26 - breathe * 0.02;
        rig.legR.rotation.x = -0.06;
        rig.legL.rotation.x = 0.06;
        rig.shinR.rotation.x = 0.08;
        rig.shinL.rotation.x = 0.06;
        rig.head.rotation.y = Math.sin(t * 1.1) * 0.08;
        rig.cape.forEach((c, idx) => {
          c.rotation.x = 0.12 + Math.sin(t * 3.1 - idx * 0.7) * (0.06 + idx * 0.025);
          c.rotation.z = Math.cos(t * 2.3 - idx * 0.5) * 0.035;
        });
        if (rig.wings) {
          rig.wings.children.forEach((f) => {
            const u = f.userData;
            const beat = Math.sin(t * 3.8 - u.i * 0.45) * 0.15;
            f.rotation.z = u.bz + u.sx * beat;
            f.rotation.y = u.by + u.sx * beat * 0.4;
          });
        }
        if (rig.weapon?.userData.runeRing) rig.weapon.userData.runeRing.rotation.z = t * 1.8;
        if (rig.halo) rig.halo.rotation.z = t * 0.9;
      }

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      host.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, [height]);

  const lookKey = JSON.stringify([
    look.weapon?.id,
    look.weapon?.family,
    look.weapon?.rarity,
    look.weapon2?.id,
    look.weapon2?.family,
    look.weapon2?.rarity,
    look.helmet?.id,
    look.armor?.id,
    look.gloves?.id,
    look.boots?.id,
    look.ring?.id,
    look.artifact?.id,
    look.awakened,
    look.custom,
  ]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (rigRef.current) {
      stage.remove(rigRef.current.root);
      rigRef.current = null;
    }
    const rig = buildPlayer(look);
    stage.add(rig.root);
    rigRef.current = rig;

    const fam = look.weapon?.family || 'katana';
    const accent = look.awakened ? 0xffd860 : WEAPONS[fam].glow;
    if (rimRef.current) rimRef.current.color.setHex(accent);
    if (ringMatRef.current) ringMatRef.current.color.setHex(accent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookKey]);

  return (
    <div
      ref={hostRef}
      title="Drag horizontally to rotate 360°"
      style={{
        position: 'relative',
        width: '100%',
        height,
        borderRadius: 6,
        border: '1px solid rgba(255, 216, 96, 0.3)',
        background: 'radial-gradient(circle at 50% 35%, rgba(92, 68, 175, 0.36), rgba(8, 6, 20, 0.94))',
        cursor: 'grab',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 8,
          bottom: 6,
          fontSize: 11,
          letterSpacing: '0.12em',
          color: 'rgba(239, 233, 255, 0.65)',
          pointerEvents: 'none',
        }}
      >
        DRAG TO ORBIT 360°
      </div>
    </div>
  );
}
