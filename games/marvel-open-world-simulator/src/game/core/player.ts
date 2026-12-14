// Shared player state (position persists across hero switches)
import * as THREE from 'three';

export class Player {
  pos = new THREE.Vector3(9, 0, 9);
  vel = new THREE.Vector3();
  yaw = 0;
  height = 1.85; radius = 0.42; bodyScale = 1;
  onGround = true; flying = false; aiming = false; blocking = false; crouching = false; sprinting = false;
  inCover = false; stealth = 0; invuln = 0; speed = 0;
  private c = new THREE.Vector3();
  center() { return this.c.set(this.pos.x, this.pos.y + this.height * this.bodyScale * 0.55, this.pos.z); }
}
