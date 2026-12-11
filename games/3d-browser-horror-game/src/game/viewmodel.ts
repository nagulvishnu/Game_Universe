import * as THREE from 'three';
import { makeBottle, makeCrossbow, makeHammer, makeTorch, type ActiveTool } from './props';

export interface VmState {
  yaw: number;
  pitch: number;
  bob: number;
  speed: number;
  sprinting: boolean;
  crouch: boolean;
  hidden: boolean;
  flashOn: boolean;
  fear: number;
  trapped: boolean;
  shake: number;
  throwing: boolean;
  swinging?: boolean;
  tool?: ActiveTool;
  dartLoaded?: boolean;
  time: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrapPI = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/**
 * Dual-hand first-person survival rig rendered in its own depth-cleared pass:
 * - Left hand: Tactical Anodized Torch + Tritium Survival Wristwatch
 * - Right hand: Dynamically equips Glass Lure Bottle, Tranquilizer Crossbow (+ Dart), or Claw Hammer
 */
export class Viewmodel {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private leftRig = new THREE.Group();
  private rightRig = new THREE.Group();
  private leftBase = new THREE.Vector3(-0.24, -0.27, -0.46);
  private leftRot = new THREE.Vector3(0.05, -0.26, 0.06);
  private rightBase = new THREE.Vector3(0.24, -0.28, -0.45);
  private rightRot = new THREE.Vector3(0.06, 0.24, -0.05);

  private bottleGroup: THREE.Group;
  private crossbowGroup: THREE.Group;
  private hammerGroup: THREE.Group;
  private dartMesh: THREE.Object3D | null = null;

  private swayX = 0;
  private swayY = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private seeded = false;
  private actionT = -1;
  private hideAmt = 0;
  private crouchAmt = 0;
  private equipAmt = 0;
  private lastTool: ActiveTool = 'none';
  private lensMat: THREE.MeshStandardMaterial;
  private torchLight: THREE.PointLight;
  private materials: THREE.Material[] = [];
  private geometries: THREE.BufferGeometry[] = [];

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.01, 12);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.scene.add(new THREE.AmbientLight(0x9db2dd, 1.75));
    const key = new THREE.DirectionalLight(0xfff0d8, 3.1);
    key.position.set(0.4, 0.85, 0.6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x5f74ad, 1.45);
    rim.position.set(-0.7, -0.2, -0.3);
    this.scene.add(rim);

    const skin = this.mat({ color: 0xc38f68, roughness: 0.8 });
    const sleeve = this.mat({ color: 0x2a2f38, roughness: 0.94 });
    const strap = this.mat({ color: 0x17191e, roughness: 0.7 });
    const dial = this.mat({ color: 0x10281c, emissive: 0x34d399, emissiveIntensity: 1.4, roughness: 0.25 });

    // ---------- LEFT HAND: Torch + Tritium Wristwatch + Articulated Fingers
    const { group: torch, lensMat } = makeTorch();
    this.lensMat = lensMat;
    this.leftRig.add(torch);

    this.torchLight = new THREE.PointLight(0xffe9b0, 0.55, 1.5, 2);
    this.torchLight.position.set(0, 0, -0.21);
    this.leftRig.add(this.torchLight);

    this.buildArmAndHand(this.leftRig, -1, skin, sleeve, strap, dial);
    this.camera.add(this.leftRig);

    // ---------- RIGHT HAND: Bottle / Tranquilizer Crossbow / Claw Hammer
    this.buildArmAndHand(this.rightRig, 1, skin, sleeve, null, null);

    this.bottleGroup = makeBottle();
    this.bottleGroup.position.set(0.0, -0.05, -0.02);
    this.bottleGroup.rotation.set(0.25, 0, -0.08);
    this.rightRig.add(this.bottleGroup);

    this.crossbowGroup = makeCrossbow(true);
    this.crossbowGroup.position.set(-0.02, 0.045, 0.01);
    this.crossbowGroup.rotation.set(0.02, 0.05, 0);
    this.dartMesh = this.crossbowGroup.getObjectByName('loaded_dart') ?? null;
    this.rightRig.add(this.crossbowGroup);

    this.hammerGroup = makeHammer();
    this.hammerGroup.position.set(0, -0.01, 0.01);
    this.hammerGroup.rotation.set(-0.35, 0.15, 0.06);
    this.rightRig.add(this.hammerGroup);

    this.camera.add(this.rightRig);
    this.syncToolMeshes('none', true);
  }

  private buildArmAndHand(
    parent: THREE.Group,
    side: -1 | 1,
    skin: THREE.Material,
    sleeve: THREE.Material,
    strap: THREE.Material | null,
    dial: THREE.Material | null,
  ) {
    const hand = new THREE.Group();
    hand.add(this.mesh(new THREE.BoxGeometry(0.068, 0.078, 0.088), skin, [side * 0.016, -0.012, 0.042]));
    for (let i = 0; i < 4; i++) {
      hand.add(
        this.mesh(
          new THREE.CapsuleGeometry(0.0095, 0.036, 4, 6),
          skin,
          [side * -0.004, 0.024, 0.012 + i * 0.02],
          [0, 0, Math.PI / 2],
        ),
      );
    }
    hand.add(
      this.mesh(new THREE.CapsuleGeometry(0.011, 0.034, 4, 6), skin, [side * 0.038, 0.016, 0.02], [0.2, side * -0.3, side * 0.35]),
    );
    parent.add(hand);

    const wrist = new THREE.Vector3(side * 0.032, -0.048, 0.095);
    const shoulder = new THREE.Vector3(side * 0.155, -0.37, 0.31);
    const dir = shoulder.clone().sub(wrist);
    const len = dir.length();
    dir.normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    const arm = this.mesh(new THREE.CapsuleGeometry(0.042, Math.max(0.05, len - 0.1), 4, 10), skin);
    arm.position.copy(wrist.clone().addScaledVector(dir, len * 0.44));
    arm.quaternion.copy(quat);
    parent.add(arm);

    if (strap && dial) {
      const watchPos = wrist.clone().addScaledVector(dir, 0.055);
      const band = this.mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.024, 14), strap);
      band.position.copy(watchPos);
      band.quaternion.copy(quat);
      const face = this.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.008, 14), dial);
      face.position.copy(watchPos).add(new THREE.Vector3(0.022, 0.032, -0.01));
      face.rotation.set(0.4, 0, -0.45);
      parent.add(band, face);
    }

    const cuff = this.mesh(new THREE.CylinderGeometry(0.059, 0.054, 0.14, 12), sleeve);
    cuff.position.copy(wrist.clone().addScaledVector(dir, len * 0.78));
    cuff.quaternion.copy(quat);
    parent.add(cuff);
  }

  private syncToolMeshes(tool: ActiveTool, dartLoaded: boolean) {
    this.bottleGroup.visible = tool === 'bottle';
    this.crossbowGroup.visible = tool === 'crossbow';
    this.hammerGroup.visible = tool === 'hammer';
    if (this.dartMesh) this.dartMesh.visible = dartLoaded;
  }

  private mat(p: THREE.MeshStandardMaterialParameters) {
    const m = new THREE.MeshStandardMaterial(p);
    this.materials.push(m);
    return m;
  }

  private mesh(geo: THREE.BufferGeometry, material: THREE.Material, pos?: [number, number, number], rot?: [number, number, number]) {
    this.geometries.push(geo);
    const m = new THREE.Mesh(geo, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    return m;
  }

  update(dt: number, s: VmState) {
    if (!this.seeded) {
      this.seeded = true;
      this.lastYaw = s.yaw;
      this.lastPitch = s.pitch;
    }
    const dy = wrapPI(s.yaw - this.lastYaw);
    const dp = s.pitch - this.lastPitch;
    this.lastYaw = s.yaw;
    this.lastPitch = s.pitch;
    const decay = Math.exp(-dt * 7);
    this.swayY = clamp(this.swayY * decay - dy, -0.3, 0.3);
    this.swayX = clamp(this.swayX * decay - dp, -0.25, 0.25);

    const tool: ActiveTool = s.tool ?? 'none';
    if (tool !== this.lastTool) {
      this.lastTool = tool;
      this.equipAmt = 0;
    }
    this.equipAmt += ((tool === 'none' ? 0 : 1) - this.equipAmt) * Math.min(1, dt * 10);
    this.syncToolMeshes(tool, s.dartLoaded ?? false);

    if ((s.throwing || s.swinging) && this.actionT < 0) this.actionT = 0;
    if (this.actionT >= 0) {
      this.actionT += dt * (tool === 'crossbow' ? 3.2 : 3.6);
      if (this.actionT > 1) this.actionT = -1;
    }
    this.hideAmt += ((s.hidden ? 1 : 0) - this.hideAmt) * Math.min(1, dt * 9);
    this.crouchAmt += ((s.crouch ? 1 : 0) - this.crouchAmt) * Math.min(1, dt * 10);

    const speedK = clamp(s.speed / 2.75, 0, 1.55);
    const stride = s.crouch ? 0.68 : s.sprinting ? 1.25 : 1;
    const breathe = Math.sin(s.time * (1.55 + s.fear * 1.8)) * (0.0038 + s.fear * 0.0025);
    const tremble = s.fear > 0.3 ? Math.sin(s.time * 24) * 0.0045 * s.fear : 0;
    const jitter = s.shake > 0.05 ? (Math.random() - 0.5) * 0.02 * s.shake : 0;

    // Lissajous figure-8 footstep curve + sprint pump
    const lissX = Math.sin(s.bob * 0.5) * 0.011 * speedK * stride;
    const lissY = -Math.abs(Math.cos(s.bob * 0.5)) * 0.016 * speedK * stride;

    // Left Torch Rig (with crouch tactical cant & sprint tilt)
    this.leftRig.position.set(
      this.leftBase.x + lissX + this.crouchAmt * 0.025 + tremble + jitter,
      this.leftBase.y + lissY + breathe - this.hideAmt * 0.5 - this.crouchAmt * 0.02,
      this.leftBase.z + (s.sprinting ? 0.02 * speedK : 0),
    );
    this.leftRig.rotation.set(
      this.leftRot.x + this.swayX - (s.sprinting ? 0.08 * speedK : 0) + (s.trapped ? Math.sin(s.time * 30) * 0.035 : 0),
      this.leftRot.y + this.swayY + lissX * 0.8,
      this.leftRot.z + this.swayX * 0.35 + this.crouchAmt * 0.14,
    );

    // 3-phase action curve: anticipation coil -> snappy strike/shot -> recovery
    let actRotX = 0, actRotZ = 0, actPosY = 0, actPosZ = 0;
    const isBow = tool === 'crossbow';
    if (this.actionT >= 0) {
      const t = this.actionT;
      if (isBow) {
        // Crisp trigger recoil kick + smooth bolt settle
        const kick = t < 0.18 ? t / 0.18 : Math.max(0, 1 - (t - 0.18) / 0.82);
        const e = kick * kick * (3 - 2 * kick);
        actRotX = e * 0.24;
        actPosZ = e * 0.095;
        actPosY = e * 0.022;
      } else {
        // Claw hammer / bottle: windup back (0..0.32) -> snap smash/hurl (0.32..0.62) -> follow-through (0.62..1)
        if (t < 0.32) {
          const u = t / 0.32;
          actRotX = 0.48 * u;
          actRotZ = -0.22 * u;
          actPosY = 0.065 * u;
          actPosZ = 0.04 * u;
        } else if (t < 0.65) {
          const u = (t - 0.32) / 0.33;
          const snap = 1 - Math.pow(1 - u, 3);
          actRotX = 0.48 - 1.48 * snap;
          actRotZ = -0.22 + 0.42 * snap;
          actPosY = 0.065 - 0.09 * snap;
          actPosZ = 0.04 - 0.16 * snap;
        } else {
          const u = (t - 0.65) / 0.35;
          actRotX = -1.0 * (1 - u);
          actRotZ = 0.2 * (1 - u);
          actPosY = -0.025 * (1 - u);
          actPosZ = -0.12 * (1 - u);
        }
      }
    }

    // Spring-overshoot equip curve
    const eq = this.equipAmt;
    const equipOvershoot = eq > 0.01 && eq < 0.99 ? Math.sin(eq * Math.PI) * 0.035 : 0;
    const dropY = (1 - eq) * 0.42 - equipOvershoot + this.hideAmt * 0.5;
    this.rightRig.visible = eq > 0.02;
    this.rightRig.position.set(
      this.rightBase.x - (isBow ? 0.04 : 0) - lissX - this.crouchAmt * 0.02 + tremble + jitter,
      this.rightBase.y + (isBow ? 0.04 : 0) + lissY + breathe - dropY + actPosY,
      this.rightBase.z + actPosZ,
    );
    this.rightRig.rotation.set(
      this.rightRot.x + this.swayX + actRotX - (1 - eq) * 0.35,
      this.rightRot.y + this.swayY,
      this.rightRot.z - this.swayX * 0.4 - this.crouchAmt * 0.12 + actRotZ,
    );

    const on = s.flashOn ? 1 : 0;
    const flicker = s.flashOn && s.fear > 0.45 ? 0.75 + Math.random() * 0.25 : 1;
    this.lensMat.emissiveIntensity = on * 2.6 * flicker;
    this.torchLight.intensity = on * 0.55 * flicker;
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.geometries = [];
    this.materials = [];
  }
}
