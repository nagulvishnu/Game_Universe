import * as THREE from "three";
import type { Appearance, WeaponId } from "../types";
import { applyPose, createHumanoid, equipWeapon, idlePose, playerStyle, type Humanoid } from "./models";
import { World } from "./world";

/** Animated backdrop for the title screen and character creator. */
export class MenuScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1200);
  private world: World;
  private hero!: Humanoid;
  private raf = 0;
  private t = 0;
  private obs: ResizeObserver;
  creator = false;
  spin = 0;

  constructor(private host: HTMLElement, appearance: Appearance, armor = "jacket", weapon: WeaponId = "katana") {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.domElement.style.display = "block";
    host.appendChild(this.renderer.domElement);
    this.world = new World(this.renderer, this.scene);
    this.setAppearance(appearance, armor, weapon);
    const key = new THREE.PointLight("#ff77d0", 7, 14);
    key.position.set(2, 3, 278);
    const rim = new THREE.PointLight("#4ff2ff", 9, 14);
    rim.position.set(-2.5, 2.5, 283);
    this.scene.add(key, rim);
    this.obs = new ResizeObserver(() => this.resize());
    this.obs.observe(host);
    this.resize();
    let last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  setAppearance(a: Appearance, armor = "jacket", weapon: WeaponId = "katana") {
    if (this.hero) this.scene.remove(this.hero.root);
    this.hero = createHumanoid(playerStyle(a, armor));
    equipWeapon(this.hero, weapon, a.weaponSkin, a.energyColor);
    this.hero.root.position.set(0, 0, 280);
    this.scene.add(this.hero.root);
  }

  private resize() {
    const w = this.host.clientWidth || 800;
    const h = this.host.clientHeight || 600;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(dt: number) {
    this.t += dt;
    const pose = idlePose(this.t);
    pose.armR = [-0.15, 0, -0.25];
    pose.neck = [Math.sin(this.t * 0.4) * 0.05, Math.sin(this.t * 0.3) * 0.25, 0];
    applyPose(this.hero, pose, dt, 6);
    const narrow = this.camera.aspect < 1;
    if (this.creator) {
      this.hero.root.rotation.y = Math.PI + this.spin;
      this.camera.position.set(0.0, 1.45, 276.6);
      this.camera.lookAt(narrow ? 0 : -0.8, 1.05, 280);
    } else {
      this.hero.root.rotation.y = Math.PI - 0.35;
      const a = Math.sin(this.t * 0.12) * 0.35;
      this.camera.position.set(Math.sin(a) * 4.6, 1.35 + Math.sin(this.t * 0.2) * 0.12, 280 - Math.cos(a) * 4.6);
      this.camera.lookAt(narrow ? 0 : -1.05, 1.25, 280);
    }
    this.world.update(dt, this.t, 0.8, this.hero.root.position, this.camera.position, 260);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.obs.disconnect();
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
