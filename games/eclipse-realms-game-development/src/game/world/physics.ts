import RAPIER from '@dimforge/rapier3d-compat';

export interface Circle { x: number; z: number; r: number; y: number }
export interface Obstacle { collider: RAPIER.Collider; circle: Circle | null }

let ready: Promise<void> | null = null;
export const initPhysics = () => (ready ??= RAPIER.init());

/** Rapier holds the static world; the player moves through it with a kinematic character controller. */
export class Physics {
  world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private controller = this.world.createCharacterController(0.03);
  private body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  private capsule = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.4), this.body);
  private dirty = true;
  private grid = new Map<string, Set<Circle>>();

  constructor() {
    this.controller.setSlideEnabled(true);
  }

  private cell(x: number, z: number) { return `${Math.floor(x / 16)},${Math.floor(z / 16)}`; }

  cylinder(x: number, y: number, z: number, r: number, h = 6): Obstacle {
    const collider = this.world.createCollider(RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, y + h / 2 - 0.5, z));
    const circle = { x, z, r, y };
    const k = this.cell(x, z);
    let s = this.grid.get(k);
    if (!s) this.grid.set(k, (s = new Set()));
    s.add(circle);
    this.dirty = true;
    return { collider, circle };
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, rotY = 0): Obstacle {
    const desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y + h / 2 - 0.3, z)
      .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    this.dirty = true;
    return { collider: this.world.createCollider(desc), circle: null };
  }

  remove(o: Obstacle) {
    this.world.removeCollider(o.collider, false);
    if (o.circle) this.grid.get(this.cell(o.circle.x, o.circle.z))?.delete(o.circle);
    this.dirty = true;
  }

  movePlayer(x: number, y: number, z: number, dx: number, dz: number): [number, number] {
    if (this.dirty) { this.world.step(); this.dirty = false; }
    const pos = { x, y: y + 0.95, z };
    this.body.setTranslation(pos, true);
    this.capsule.setTranslation(pos);
    this.controller.computeColliderMovement(this.capsule, { x: dx, y: 0, z: dz }, undefined, undefined, (c) => c.handle !== this.capsule.handle);
    const m = this.controller.computedMovement();
    return [x + m.x, z + m.z];
  }

  /** Distance to the first building wall along a ray (used to keep the camera outside). */
  wallDistance(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    if (this.dirty) { this.world.step(); this.dirty = false; }
    const hit = this.world.castRay(new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }), max, true, undefined, undefined, this.capsule, undefined, (c) => c.shapeType() === RAPIER.ShapeType.Cuboid);
    return hit ? hit.timeOfImpact : max;
  }

  /** Cheap push-out used by creatures. */
  resolveCircle(p: { x: number; y: number; z: number }, radius: number) {
    const cx = Math.floor(p.x / 16), cz = Math.floor(p.z / 16);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const s = this.grid.get(`${cx + i},${cz + j}`);
      if (!s) continue;
      for (const c of s) {
        const dx = p.x - c.x, dz = p.z - c.z, min = radius + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 0.0001 && Math.abs(p.y - c.y) < 4) {
          const d = Math.sqrt(d2);
          p.x = c.x + (dx / d) * min;
          p.z = c.z + (dz / d) * min;
        }
      }
    }
  }

  dispose() { this.world.free(); }
}
