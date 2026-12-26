import * as THREE from "three";
import { computeStats, type Stats } from "../core/progression";
import { airPose, applyPose, createHumanoid, equipWeapon, idlePose, playerStyle, runPose, STATIC_POSES, swingPose, type Humanoid, type Pose } from "./models";
import { moveBody, probeWall, turnToward } from "./physics";
import { waterAt, type Box } from "./world";
import type { Game } from "./game";
import type { MoveDef } from "./combat";

export type PlayerState = "move" | "attack" | "charge" | "dodge" | "slide" | "wallrun" | "climb" | "grapple" | "hurt" | "dead" | "finisher" | "cast" | "parry" | "ride" | "victory";

const R = 0.42;
const H = 1.75;

export class Player {
  model!: Humanoid;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = Math.PI;
  state: PlayerState = "move";
  stateTime = 0;
  stateDur = 0;
  grounded = true;
  swimming = false;
  hp = 200;
  energy = 100;
  stamina = 100;
  stats!: Stats;
  iframes = 0;
  private jumps = 0;
  private airDashed = false;
  private coyote = 0;
  private staminaDelay = 0;
  private phase = 0;
  private landTimer = 0;
  private wallTime = 0;
  private wallNormal = { x: 0, z: 0 };
  private climbFrom = new THREE.Vector3();
  private climbTo = new THREE.Vector3();
  private grappleAnchor = new THREE.Vector3();
  private grappleMode: "pending" | "pull" | "swing" = "pending";
  private ropeLen = 10;
  private rope: THREE.Line;
  private aura: THREE.PointLight;
  dodgeDir = new THREE.Vector3();
  move: MoveDef | null = null;
  hitsDone = 0;
  deathless = 0;
  private stepAcc = 0;

  constructor(private g: Game) {
    this.rope = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: new THREE.Color("#4ff2ff").multiplyScalar(3), toneMapped: false }),
    );
    this.rope.visible = false;
    this.rope.frustumCulled = false;
    this.aura = new THREE.PointLight("#4ff2ff", 1, 7, 1.6);
    g.scene.add(this.rope, this.aura);
    this.pos.set(...g.data.position);
    this.rebuild();
    this.refreshStats();
    this.hp = this.stats.maxHealth;
    this.energy = this.stats.maxEnergy;
    this.stamina = this.stats.maxStamina;
  }

  rebuild() {
    if (this.model) this.g.scene.remove(this.model.root);
    const a = this.g.data.appearance;
    this.model = createHumanoid(playerStyle(a, this.g.data.equippedArmor));
    this.model.root.position.copy(this.pos);
    this.aura.color.set(a.energyColor);
    this.refreshWeapon();
    this.g.scene.add(this.model.root);
  }

  refreshWeapon() {
    equipWeapon(this.model, this.g.data.equippedWeapon, this.g.data.appearance.weaponSkin, this.g.data.appearance.energyColor);
  }

  refreshStats() {
    const before = this.stats?.maxHealth;
    this.stats = computeStats(this.g.data);
    if (before) this.hp = Math.min(this.stats.maxHealth, this.hp + Math.max(0, this.stats.maxHealth - before));
  }

  has(skill: string) {
    return this.g.data.skills.includes(skill);
  }

  setState(s: PlayerState, dur = 0) {
    if (this.state === "grapple" && s !== "grapple") this.rope.visible = false;
    this.state = s;
    this.stateTime = 0;
    this.stateDur = dur;
    if (s !== "attack" && s !== "charge") this.move = null;
  }

  get center() {
    return this.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
  }
  get forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  inputDir(): THREE.Vector3 {
    const m = this.g.input.move();
    const y = this.g.camYaw;
    return new THREE.Vector3(Math.sin(y) * m.y - Math.cos(y) * m.x, 0, Math.cos(y) * m.y + Math.sin(y) * m.x);
  }

  teleport(p: THREE.Vector3 | [number, number, number]) {
    if (Array.isArray(p)) this.pos.set(...p);
    else this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.setState("move");
    this.model.root.position.copy(this.pos);
  }

  useStamina(v: number): boolean {
    if (this.stamina < v * 0.5) return false;
    this.stamina = Math.max(0, this.stamina - v);
    this.staminaDelay = 0.6;
    return true;
  }

  private jump(v: number) {
    this.vel.y = v;
    this.grounded = false;
    this.coyote = 0;
    this.g.audio.sfx("jump");
  }

  tryDodge() {
    const g = this.g;
    const dir = this.inputDir();
    const airborne = !this.grounded && !this.swimming;
    if (airborne && (!this.has("mo_dash") || this.airDashed)) return;
    const sprinting = g.input.held("sprint") && this.grounded && dir.lengthSq() > 0.2 && Math.hypot(this.vel.x, this.vel.z) > 9;
    const cost = (sprinting ? 12 : 18) * (this.has("mo_stamina") ? 0.7 : 1);
    if (!this.useStamina(cost)) return;
    if (sprinting && this.state !== "slide") {
      this.dodgeDir.copy(dir).normalize();
      this.yaw = Math.atan2(dir.x, dir.z);
      this.setState("slide", 0.75);
      g.audio.sfx("slide");
      return;
    }
    if (dir.lengthSq() < 0.1) dir.copy(this.forward).multiplyScalar(-1);
    this.dodgeDir.copy(dir).normalize();
    if (airborne) this.airDashed = true;
    if (!g.lockTarget) this.yaw = Math.atan2(dir.x, dir.z);
    this.setState("dodge", 0.36);
    this.iframes = Math.max(this.iframes, 0.3);
    g.combat.dodgeStarted();
    g.fx.afterimage(this.model.root, g.data.appearance.energyColor);
    g.audio.sfx("dodge");
  }

  private tryGrapple() {
    const g = this.g;
    const range = this.has("mo_grapple") ? 66 : 46;
    const eye = g.camera.position;
    const fwd = new THREE.Vector3();
    g.camera.getWorldDirection(fwd);
    let best: THREE.Vector3 | null = null;
    let score = Infinity;
    const head = this.pos.clone().add(new THREE.Vector3(0, 1.6, 0));
    for (const a of g.world.anchors) {
      const d = a.pos.distanceTo(head);
      if (d > range || d < 3) continue;
      const to = a.pos.clone().sub(eye).normalize();
      const ang = fwd.angleTo(to);
      if (ang > 0.75) continue;
      const s = ang * 40 + d * 0.15 - (a.pos.y > this.pos.y + 1 ? 6 : 0);
      if (s < score) {
        const dir = a.pos.clone().sub(head).normalize();
        if (g.world.colliders.raycast(head, dir, d) < d - 9) continue;
        score = s;
        best = a.pos;
      }
    }
    if (!best) {
      g.toast("No grapple anchor in view");
      return;
    }
    this.grappleAnchor.copy(best);
    this.grappleMode = "pending";
    this.ropeLen = best.distanceTo(head);
    this.setState("grapple");
    this.rope.visible = true;
    g.audio.sfx("grapple");
    g.flagTutorial("grapple");
  }

  private tryClimb(box: Box, nx: number, nz: number): boolean {
    const rise = box.y2 - this.pos.y;
    const vault = this.grounded && rise > 0.45 && rise <= 1.35;
    const ledge = !this.grounded && rise > 0.1 && rise <= 2.1 && this.vel.y < 7;
    if (!vault && !ledge) return false;
    const to = new THREE.Vector3(this.pos.x - nx * (R * 2 + 0.3), box.y2 + 0.02, this.pos.z - nz * (R * 2 + 0.3));
    for (const b of this.g.world.colliders.query(to.x, to.z, R)) {
      if (b !== box && to.x + R > b.x1 && to.x - R < b.x2 && to.z + R > b.z1 && to.z - R < b.z2 && b.y1 < to.y + H && b.y2 > to.y + 0.1) return false;
    }
    this.climbFrom.copy(this.pos);
    this.climbTo.copy(to);
    this.yaw = Math.atan2(-nx, -nz);
    this.setState("climb", vault ? 0.25 : 0.42);
    this.vel.set(0, 0, 0);
    this.g.audio.sfx("jump");
    return true;
  }

  update(dt: number) {
    const g = this.g;
    const input = g.input;
    const st = this.stats;
    this.stateTime += dt;
    this.iframes = Math.max(0, this.iframes - dt);
    this.deathless = Math.max(0, this.deathless - dt);

    // regeneration
    this.staminaDelay -= dt;
    if (this.staminaDelay <= 0) this.stamina = Math.min(st.maxStamina, this.stamina + (18 + st.recovery) * dt);
    this.energy = Math.min(st.maxEnergy, this.energy + st.recovery * 0.55 * (this.has("rq_flow") ? 1.4 : 1) * dt);
    if (this.has("df_regen") && this.state !== "dead") this.hp = Math.min(st.maxHealth, this.hp + (1 + st.recovery * 0.15) * dt);

    if (this.state === "dead") {
      this.pose(dt);
      return;
    }
    if (this.state === "ride") return;

    const overdrive = g.abilities.overdrive > 0 ? 1.25 : 1;
    const spd = (st.speed / 100) * overdrive;
    const dir = this.inputDir();
    const moving = dir.lengthSq() > 0.02;
    const water = waterAt(this.pos.x, this.pos.y + 0.6, this.pos.z);
    if (water && !this.swimming) {
      g.audio.sfx("splash");
      g.fx.burst(new THREE.Vector3(this.pos.x, water.water!, this.pos.z), water.toxic ? "#8dff6a" : "#8fd8ff", 30, 6);
    }
    this.swimming = !!water;
    if (water?.toxic) g.combat.damagePlayer(9 * dt, null, { env: true });

    const canAct = this.state === "move" || this.state === "slide" || this.state === "wallrun";
    if (input.pressed("dodge") && (canAct || this.state === "attack" || this.state === "charge" || this.state === "grapple")) this.tryDodge();
    if (input.pressed("grapple") && this.state !== "grapple" && this.state !== "hurt" && this.state !== "finisher") this.tryGrapple();

    let gravity = 30;
    switch (this.state) {
      case "move":
      case "attack":
      case "charge":
      case "cast":
      case "parry": {
        const sprint = input.held("sprint") && moving && this.stamina > 1 && this.state === "move";
        const walk = input.held("walk");
        let max = (walk ? 3 : sprint ? 13 : 7.6) * spd;
        if (this.swimming) max = 4.5 * spd;
        if (this.state !== "move") max *= this.grounded ? 0.12 : 0.35;
        if (sprint && !(this.has("mo_stamina") && !g.inCombat)) {
          this.stamina = Math.max(0, this.stamina - 9 * dt);
          this.staminaDelay = 0.4;
        }
        const accel = this.grounded || this.swimming ? 14 : 4.5;
        const k = 1 - Math.exp(-accel * dt);
        // preserve momentum in the air when not steering
        if (this.grounded || moving || this.state !== "move") {
          this.vel.x += (dir.x * max - this.vel.x) * k;
          this.vel.z += (dir.z * max - this.vel.z) * k;
        }
        if (this.state === "move") {
          if (g.lockTarget && !sprint) this.yaw = turnToward(this.yaw, Math.atan2(g.lockTarget.pos.x - this.pos.x, g.lockTarget.pos.z - this.pos.z), 14, dt);
          else if (moving) this.yaw = turnToward(this.yaw, Math.atan2(dir.x, dir.z), 14, dt);
          if (g.aiming) this.yaw = turnToward(this.yaw, g.camYaw, 25, dt);
        }
        if (input.pressed("jump") && this.state !== "attack") {
          const maxJumps = this.has("mo_final") ? 3 : this.has("mo_double") ? 2 : 1;
          if (this.swimming) this.jump(9);
          else if (this.grounded || this.coyote > 0) {
            this.jump(12.6);
            this.jumps = 1;
          } else if (this.jumps < maxJumps) {
            this.jump(12);
            this.jumps++;
            g.fx.ring(this.pos.clone(), g.data.appearance.energyColor, 0.3, 1.6, 0.3);
          }
        }
        if (this.state === "parry" && this.stateTime > this.stateDur) this.setState("move");
        if (this.state === "cast" && this.stateTime > this.stateDur) this.setState("move");
        break;
      }
      case "dodge": {
        const sp = 19 * (1 - this.stateTime / this.stateDur) + 7;
        this.vel.x = this.dodgeDir.x * sp;
        this.vel.z = this.dodgeDir.z * sp;
        if (!this.grounded) {
          this.vel.y = 0;
          gravity = 0;
        }
        if (this.stateTime > this.stateDur) this.setState("move");
        break;
      }
      case "slide": {
        const sp = 17 - this.stateTime * 9;
        this.vel.x = this.dodgeDir.x * sp * spd;
        this.vel.z = this.dodgeDir.z * sp * spd;
        if (Math.random() < 0.6) g.fx.burst(this.pos, "#8fd8ff", 2, 3, 0.3, 0.1);
        if (input.pressed("jump")) {
          this.jump(12);
          this.jumps = 1;
          this.setState("move");
        } else if (this.stateTime > this.stateDur) this.setState("move");
        break;
      }
      case "wallrun": {
        gravity = 4 + this.wallTime * 3;
        const max = this.has("mo_wall") ? 2.6 : 1.3;
        this.wallTime += dt;
        const tx = -this.wallNormal.z;
        const tz = this.wallNormal.x;
        const sign = dir.x * tx + dir.z * tz >= 0 ? 1 : -1;
        this.vel.x = tx * sign * 12 * spd - this.wallNormal.x * 1.5;
        this.vel.z = tz * sign * 12 * spd - this.wallNormal.z * 1.5;
        this.yaw = Math.atan2(tx * sign, tz * sign);
        this.stamina = Math.max(0, this.stamina - 11 * dt);
        this.staminaDelay = 0.5;
        if (Math.random() < 0.5) g.fx.burst(this.pos.clone().addScaledVector(new THREE.Vector3(this.wallNormal.x, 0, this.wallNormal.z), -R), "#ff8ad8", 2, 3, 0.3, 0.1);
        const wall = probeWall(g.world.colliders, this.pos, R, 0.45);
        if (input.pressed("jump")) {
          this.vel.x = this.wallNormal.x * 10 + dir.x * 4;
          this.vel.z = this.wallNormal.z * 10 + dir.z * 4;
          this.jump(12.5);
          this.yaw = Math.atan2(this.vel.x, this.vel.z);
          this.jumps = 1;
          this.setState("move");
          this.stateTime = -0.2;
        } else if (!wall || this.wallTime > max || !input.held("sprint") || this.stamina <= 0 || this.grounded) this.setState("move");
        break;
      }
      case "climb": {
        const k = Math.min(1, this.stateTime / this.stateDur);
        this.pos.y = this.climbFrom.y + (this.climbTo.y - this.climbFrom.y) * Math.min(1, k * 1.5);
        const f = Math.max(0, (k - 0.35) / 0.65);
        this.pos.x = this.climbFrom.x + (this.climbTo.x - this.climbFrom.x) * f;
        this.pos.z = this.climbFrom.z + (this.climbTo.z - this.climbFrom.z) * f;
        if (k >= 1) {
          this.setState("move");
          this.grounded = true;
          this.jumps = 0;
        }
        this.pose(dt);
        return;
      }
      case "grapple": {
        const head = this.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
        const to = this.grappleAnchor.clone().sub(head);
        const dist = to.length();
        to.normalize();
        if (this.grappleMode === "pending") {
          if (!input.held("grapple")) this.grappleMode = "pull";
          else if (this.stateTime > 0.24) {
            this.grappleMode = "swing";
            this.ropeLen = dist;
          }
        }
        this.yaw = turnToward(this.yaw, Math.atan2(to.x, to.z), 10, dt);
        if (this.grappleMode === "swing") {
          this.vel.y -= 22 * dt;
          this.vel.addScaledVector(dir, 14 * dt);
          const radial = this.vel.dot(to);
          if (dist > this.ropeLen) {
            if (radial < 0) this.vel.addScaledVector(to, -radial);
            this.vel.addScaledVector(to, (dist - this.ropeLen) * 6 * dt * 10);
          }
          this.vel.multiplyScalar(1 - 0.12 * dt);
          this.ropeLen = Math.max(4, this.ropeLen - 1.5 * dt);
          const r = moveBody(g.world.colliders, this.pos, this.vel, dt, R, H, false);
          this.grounded = r.grounded;
          if (!input.held("grapple") || input.pressed("jump")) {
            this.vel.y += 6;
            this.jumps = 1;
            this.setState("move");
            this.stateTime = -0.3;
          }
        } else {
          const speed = Math.min(this.has("mo_grapple") ? 46 : 34, 12 + this.stateTime * 80);
          if (this.grappleMode === "pull") {
            this.vel.copy(to).multiplyScalar(speed);
            this.pos.addScaledVector(this.vel, Math.min(dt, dist / speed));
          }
          this.grounded = false;
          if (dist < 1.8 || this.stateTime > 3.5 || input.pressed("jump")) {
            this.vel.multiplyScalar(0.28);
            this.vel.y = Math.max(this.vel.y, 9);
            this.jumps = 1;
            this.airDashed = false;
            this.setState("move");
          }
        }
        if (this.state === "grapple") {
          this.pose(dt);
          const hand = new THREE.Vector3();
          this.model.joints.handL.getWorldPosition(hand);
          this.rope.geometry.setFromPoints([hand, this.grappleAnchor]);
          return;
        }
        break;
      }
      case "hurt": {
        this.vel.x *= 1 - 6 * dt;
        this.vel.z *= 1 - 6 * dt;
        if (this.stateTime > this.stateDur) this.setState("move");
        break;
      }
      case "finisher":
      case "victory": {
        this.vel.x = this.vel.z = 0;
        this.vel.y = 0;
        gravity = 0;
        if (this.stateTime > this.stateDur) this.setState("move");
        break;
      }
    }

    g.combat.playerTick(dt);

    // gravity and water buoyancy
    if (this.swimming && water) {
      const target = water.water! - 1.15;
      this.vel.y += ((target - this.pos.y) * 9 - this.vel.y * 4) * dt;
      this.jumps = 0;
      this.airDashed = false;
    } else {
      const air = this.state === "attack" && !this.grounded && this.move?.air && !this.move.plunge;
      if (air) this.vel.y = Math.max(this.vel.y - 6 * dt, -1.5);
      else this.vel.y = Math.max(-45, this.vel.y - gravity * dt);
    }

    const wasGrounded = this.grounded && this.vel.y <= 0;
    const fallSpeed = -this.vel.y;
    const r = moveBody(g.world.colliders, this.pos, this.vel, dt, R, H, wasGrounded);
    this.grounded = r.grounded;
    if (this.grounded) {
      if (!wasGrounded && fallSpeed > 12 && this.state === "move") {
        this.landTimer = Math.min(0.28, fallSpeed * 0.008);
        g.audio.sfx("land");
        g.fx.ring(this.pos.clone(), "#8fd8ff", 0.4, 1.4 + fallSpeed * 0.05, 0.3);
        if (fallSpeed > 30) g.fx.addShake(0.3);
      }
      this.coyote = 0.12;
      this.jumps = 0;
      this.airDashed = false;
      this.wallTime = 0;
    } else {
      this.coyote -= dt;
      if (this.jumps === 0 && this.coyote <= 0) this.jumps = 1;
    }

    if (r.wall && this.state === "move" && moving) {
      const into = -(dir.x * r.wall.nx + dir.z * r.wall.nz);
      if (into > 0.5 && r.wall.box && this.tryClimb(r.wall.box, r.wall.nx, r.wall.nz)) return;
    }
    if (this.state === "move" && !this.grounded && !this.swimming && input.held("sprint") && moving && this.stateTime >= 0 && this.wallTime < 0.05 && this.stamina > 10 && this.vel.y < 6) {
      const w = probeWall(g.world.colliders, this.pos, R, 0.3);
      if (w) {
        this.wallNormal = { x: w.nx, z: w.nz };
        this.vel.y = Math.max(this.vel.y, 3);
        this.setState("wallrun");
        this.jumps = 1;
        g.flagTutorial("wallrun");
      }
    }
    if (this.pos.y < -40) this.teleport([this.pos.x, 2, this.pos.z]);

    if (this.grounded && this.state === "move") {
      this.stepAcc += Math.hypot(this.vel.x, this.vel.z) * dt;
      if (this.stepAcc > 2.4) {
        this.stepAcc = 0;
        g.audio.sfx("step");
        if (Math.random() < 0.5) g.fx.burst(this.pos, "#8fb8ff", 3, 2, 0.3, 0.07);
      }
    }
    this.landTimer = Math.max(0, this.landTimer - dt);
    this.pose(dt);
  }

  pose(dt: number) {
    const h = this.model;
    const t = this.g.time;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    let pose: Pose = idlePose(t);
    let sharp = 16;
    let spin = 0;
    const melee = !this.g.combat.isRanged();
    if (speed > 0.5 && this.grounded) {
      this.phase += dt * (3.2 + speed * 0.85);
      pose = runPose(this.phase, Math.min(1, speed / 7), speed > 9.5);
    }
    if (!this.grounded) pose = airPose(this.vel.y);
    if (this.landTimer > 0 && speed < 4) pose = STATIC_POSES.land;
    if (this.swimming) {
      this.phase += dt * 6;
      pose = { ...STATIC_POSES.swim, armL: [-2.4 + Math.sin(this.phase) * 1.3, 0, 0.4], armR: [-2.4 - Math.sin(this.phase) * 1.3, 0, -0.4], legL: [Math.sin(this.phase * 2) * 0.4, 0, 0], legR: [-Math.sin(this.phase * 2) * 0.4, 0, 0] };
    }
    if (this.g.aiming) pose = { ...pose, ...{ armR: [-1.6, 0.1, 0], handR: [1.55, 0, 0], armL: [-1.4, -0.35, 0], handL: [1.2, 0, 0] } };
    switch (this.state) {
      case "attack":
        if (this.move) {
          const k = Math.min(1, this.stateTime / this.stateDur);
          const s = swingPose(this.move.anim, k, this.move.hit);
          pose = this.grounded ? s.pose : { ...s.pose, legL: [-0.8, 0, 0], shinL: [1.3, 0, 0], legR: [0.2, 0, 0], shinR: [0.7, 0, 0], y: 0 };
          spin = s.spin;
          sharp = 30;
        }
        break;
      case "charge":
        pose = melee ? { ...STATIC_POSES.guard, spine: [0.2, -0.6, 0], armR: [-0.6, -0.9, -0.4], handR: [1.2, 0, 0], legL: [-0.5, 0, 0.1], legR: [0.4, 0, -0.1], shinL: [0.6, 0, 0], y: -0.18 } : swingPose("rifle", 0, 0.5).pose;
        break;
      case "slide": pose = STATIC_POSES.slide; break;
      case "dodge": pose = STATIC_POSES.dodge; sharp = 30; break;
      case "wallrun": {
        this.phase += dt * 14;
        const run = runPose(this.phase, 1, true);
        // lean away from the wall
        const side = Math.sin(this.yaw) * this.wallNormal.z - Math.cos(this.yaw) * this.wallNormal.x;
        pose = { ...run, ...(side > 0 ? STATIC_POSES.wallR : STATIC_POSES.wallL), legL: run.legL, legR: run.legR, shinL: run.shinL, shinR: run.shinR };
        break;
      }
      case "climb": pose = STATIC_POSES.climb; break;
      case "grapple": pose = STATIC_POSES.grapple; break;
      case "hurt": pose = STATIC_POSES.hurt; sharp = 24; break;
      case "dead": pose = STATIC_POSES.dead; sharp = 6; break;
      case "parry": pose = STATIC_POSES.parry; sharp = 34; break;
      case "cast": pose = this.g.abilities.castPose; sharp = 24; break;
      case "victory": pose = STATIC_POSES.victory; sharp = 8; break;
      case "ride": pose = STATIC_POSES.ride; break;
      case "finisher": {
        const k = Math.min(1, this.stateTime / this.stateDur);
        const s = swingPose("finisher", k, 0.55);
        pose = s.pose;
        spin = s.spin;
        sharp = 22;
        break;
      }
    }
    applyPose(h, pose, dt, sharp);
    h.root.position.copy(this.pos);
    h.root.rotation.y = this.yaw + spin;
    this.aura.position.set(this.pos.x - Math.sin(this.yaw) * 0.9, this.pos.y + 2.1, this.pos.z - Math.cos(this.yaw) * 0.9);
    this.aura.intensity = this.g.abilities.overdrive > 0 ? 7 + Math.sin(t * 20) * 2 : 1.2;
  }

  dispose() {
    this.rope.geometry.dispose();
    (this.rope.material as THREE.Material).dispose();
    this.g.scene.remove(this.rope, this.aura, this.model.root);
  }
}
