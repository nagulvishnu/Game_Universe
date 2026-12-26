import RAPIER from "@dimforge/rapier3d-compat";

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

export type ColliderHandle = RAPIER.Collider;

/** Static world geometry + one kinematic capsule for the hero. */
export class Physics {
  world: RAPIER.World;
  private controller: RAPIER.KinematicCharacterController;
  private body: RAPIER.RigidBody;
  private capsule: RAPIER.Collider;
  grounded = false;
  static HALF = 0.85; // capsule centre height above the feet

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.controller = this.world.createCharacterController(0.03);
    this.controller.enableAutostep(0.55, 0.15, false);
    this.controller.enableSnapToGround(0.45);
    this.controller.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    this.body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.capsule = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.45, 0.4), this.body);
  }

  trimesh(vertices: Float32Array, indices: Uint32Array) {
    return this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }
  box(x: number, y: number, z: number, hx: number, hy: number, hz: number, rot = 0) {
    const q = { x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) };
    return this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q));
  }
  cylinder(x: number, y: number, z: number, halfH: number, r: number) {
    return this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfH, r).setTranslation(x, y, z));
  }
  remove(c: ColliderHandle) {
    this.world.removeCollider(c, false);
  }

  teleport(x: number, feetY: number, z: number) {
    const p = { x, y: feetY + Physics.HALF, z };
    this.body.setTranslation(p, false);
    this.body.setNextKinematicTranslation(p);
    this.capsule.setTranslation(p);
  }

  /** Moves the hero by the desired delta, resolving collisions; returns the new feet position. */
  move(dx: number, dy: number, dz: number, snap: boolean) {
    if (snap) this.controller.enableSnapToGround(0.45);
    else this.controller.disableSnapToGround();
    this.controller.computeColliderMovement(this.capsule, { x: dx, y: dy, z: dz });
    const m = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();
    const t = this.body.translation();
    const p = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    this.body.setTranslation(p, false);
    this.capsule.setTranslation(p);
    return { x: p.x, y: p.y - Physics.HALF, z: p.z, moved: m };
  }

  /** Distance to the first solid wall or building along a ray (used to keep the camera outside them). */
  wallDistance(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    const hit = this.world.castRay(new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }), max, true, undefined, undefined, this.capsule, undefined, (c) => c.shape.type === RAPIER.ShapeType.Cuboid);
    return hit ? hit.timeOfImpact : max;
  }

  step() {
    this.world.step();
  }
  dispose() {
    this.world.free();
  }
}
