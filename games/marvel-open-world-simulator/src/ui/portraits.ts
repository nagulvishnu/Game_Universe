// Offscreen portrait rendering + shared engine accessor
import * as THREE from 'three';
import { buildHero, Animator, disposeRig } from '../game/heroes/model';
import { HERO_IDS, type HeroId } from '../game/heroData';
import type { Engine } from '../game/core/engine';

let _engine: Engine | null = null;
export const setEngine = (e: Engine | null) => { _engine = e; };
export const getEngine = () => _engine;

function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x554466, 1.6));
  const d = new THREE.DirectionalLight(0xffffff, 2.6); d.position.set(2, 3, 4); scene.add(d);
  const r = new THREE.DirectionalLight(0x66aaff, 1.6); r.position.set(-3, 2, -2); scene.add(r);
}

export function renderPortraits(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1);
    for (const id of HERO_IDS) {
      for (const kind of ['bust', 'full'] as const) {
        const w = kind === 'bust' ? 200 : 300, h = kind === 'bust' ? 200 : 460; r.setSize(w, h, false); r.setClearColor(0x000000, 0);
        const scene = new THREE.Scene(); lights(scene);
        const rig = buildHero(id); new Animator(rig, id).update({ loc: 'idle', speed: 0, act: 'none', actP: 0, dt: 1, t: 0 });
        rig.root.rotation.y = kind === 'bust' ? 0.35 : 0.5; scene.add(rig.root); rig.root.updateMatrixWorld(true);
        const cam = new THREE.PerspectiveCamera(kind === 'bust' ? 24 : 30, w / h, 0.1, 50);
        const hp = new THREE.Vector3(); rig.head.getWorldPosition(hp); const s = rig.scale;
        if (kind === 'bust') { cam.position.set(hp.x + 0.2 * s, hp.y + 0.1 * s, hp.z + 1.9 * s + 0.6); cam.lookAt(hp.x, hp.y - 0.12 * s, hp.z); }
        else { const hgt = hp.y + 0.3 * s; cam.position.set(0, hgt * 0.55, hgt * 2.1 + 1.5); cam.lookAt(0, hgt * 0.5, 0); }
        r.render(scene, cam); out[kind === 'bust' ? id : id + '_full'] = r.domElement.toDataURL('image/png');
        disposeRig(rig);
      }
    }
    r.dispose();
  } catch (e) { console.warn('portrait render failed', e); }
  return out;
}

export class HeroPreviewRenderer {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam: THREE.PerspectiveCamera; rig: ReturnType<typeof buildHero> | null = null; anim: Animator | null = null; raf = 0; t = 0; last = 0; id: HeroId = 'ironman';
  constructor(public el: HTMLElement) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); this.r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    const w = el.clientWidth || 340, h = el.clientHeight || 440; this.r.setSize(w, h, false); el.appendChild(this.r.domElement);
    this.r.domElement.style.width = '100%'; this.r.domElement.style.height = '100%';
    lights(this.scene);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.5, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.scale.setScalar(1.6); this.scene.add(ring);
    this.cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 60);
    this.last = performance.now(); this.loop();
  }
  set(id: HeroId) {
    if (this.rig) { this.scene.remove(this.rig.root); disposeRig(this.rig); }
    this.id = id; this.rig = buildHero(id); this.anim = new Animator(this.rig, id); this.scene.add(this.rig.root);
    const s = this.rig.scale; const h = 1.95 * s; this.cam.position.set(0, h * 0.55, h * 2.2 + 1.2); this.cam.lookAt(0, h * 0.5, 0);
  }
  loop = () => {
    this.raf = requestAnimationFrame(this.loop); const now = performance.now(); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    if (this.rig && this.anim) {
      this.rig.root.rotation.y = 0.5 + Math.sin(this.t * 0.6) * 0.7;
      const act = this.t % 6 > 4.2 ? (this.id === 'hawkeye' ? 'aimBow' : this.id === 'widow' ? 'pistols' : this.id === 'ironman' ? 'beam' : this.id === 'hulk' ? 'slam' : this.id === 'thor' ? 'swingR' : this.id === 'spiderman' ? 'aimGun' : 'block') : 'none';
      this.anim.update({ loc: 'idle', speed: 0, act, actP: ((this.t % 6) - 4.2) / 1.8, dt, t: this.t, draw: 1 });
      this.rig.tick(this.t, 0, 0);
    }
    this.r.render(this.scene, this.cam);
  };
  dispose() { cancelAnimationFrame(this.raf); if (this.rig) disposeRig(this.rig); this.r.dispose(); this.r.domElement.remove(); }
}
