import * as THREE from "three";
import { ELEMENTS, ELEMENT_IDS, WEAPONS, ABILITIES, type Attack, type AbilityKind, type WeaponId } from "./data/combat";
import { animateHumanoid, makeHumanoid, makeWeapon, type AnimInput, type Humanoid, type WeaponModel } from "./models/humanoid";
import { makeQuadruped, type Rig } from "./models/creature";
import { RARITY } from "./data/items";
import { height, waterLevel, lavaLevel, isInstance } from "./world/terrain";
import { audio } from "./audio";
import { game, ownedWeapons, toast, bump, hasAbility } from "./state";
import type { Engine } from "./engine";

interface Action {
  kind: "attack" | "cast" | "dodge" | "hit";
  t: number;
  dur: number;
  atk?: Attack;
  attackKind?: "light" | "heavy" | "charged" | "special";
  fired?: boolean;
}

export class Player {
  pos = new THREE.Vector3();
  yaw = 0;
  vy = 0;
  private hv = new THREE.Vector3();
  hp = 100;
  mp = 100;
  sta = 100;
  ult = 0;
  breath = 100;
  shield = 0;
  shieldT = 0;
  iframes = 0;
  action: Action | null = null;
  dodgeAge = 9;
  parryAge = 9;
  blocking = false;
  private comboStep = 0;
  private comboReset = 0;
  private buffered: "light" | "heavy" | null = null;
  charge = 0;
  cooldowns: Partial<Record<AbilityKind, number>> = {};
  specialCd = 0;
  swimming = false;
  climbing = false;
  mounted = false;
  private airJumps = 0;
  private coyote = 0;
  private stepTimer = 0;
  private staDelay = 0;
  private lavaTick = 0;
  chilled = 0;
  private clock = 0;
  speed = 0;
  dead = 0;
  victory = 0;

  group = new THREE.Group();
  rig!: Humanoid;
  private weapon: WeaponModel | null = null;
  private weaponKey = "";
  private mount: Rig;
  private shieldMesh: THREE.Mesh;

  constructor(private g: Engine) {
    this.buildBody();
    this.mount = makeQuadruped([0xe8dcc0, 0x8a6a40, 0x66ddff], ["antlers", "glow", "tail"]);
    this.mount.group.scale.setScalar(1.35);
    this.mount.group.visible = false;
    this.group.add(this.mount.group);
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.18, wireframe: true }));
    this.shieldMesh.position.y = 1;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);
    g.scene.add(this.group);
  }

  private buildBody() {
    const p = game.profile;
    this.rig = makeHumanoid({ cloth: new THREE.Color(p.outfit).getHex(), trim: 0xf0c860, armor: 0xd8dce8, hair: new THREE.Color(p.hair).getHex(), cape: 0x9a2a4a, eyes: 0x40d0ff });
    this.group.add(this.rig.root);
    this.weaponKey = "";
  }

  private equipModel() {
    const p = game.profile;
    const gear = p.gear.find((x) => x.uid === p.equipped[`weapon:${p.weapon}`]);
    const el = p.imbue ? p.element : gear?.enchant;
    const key = `${p.weapon}:${el}:${gear?.rarity}:${p.weapon === "staff" ? p.element : ""}`;
    if (key === this.weaponKey) return;
    this.weaponKey = key;
    this.weapon?.right.removeFromParent();
    this.weapon?.left?.removeFromParent();
    const color = el ? ELEMENTS[el].color : p.weapon === "staff" ? ELEMENTS[p.element].color : WEAPONS[p.weapon].color;
    this.weapon = makeWeapon(p.weapon, color, RARITY[gear?.rarity ?? 0].color);
    this.rig.handR.add(this.weapon.right);
    if (this.weapon.left) this.rig.handL.add(this.weapon.left);
  }

  get busy() {
    return !!this.action;
  }

  reset(x: number, z: number) {
    this.pos.set(x, height(x, z), z);
    this.g.physics.teleport(x, this.pos.y + 0.05, z);
    this.vy = 0;
    this.hv.set(0, 0, 0);
    this.action = null;
    this.dead = 0;
    this.victory = 0;
    this.swimming = this.climbing = this.mounted = false;
    this.chilled = 0;
    const s = this.g.stats;
    this.hp = s.maxHp;
    this.mp = s.maxMana;
    this.sta = s.maxStamina;
    this.breath = 100;
    this.shield = 0;
    this.group.position.copy(this.pos);
  }

  interrupt(dur = 0.35) {
    if (this.action?.kind === "dodge") return;
    this.action = { kind: "hit", t: 0, dur };
    this.charge = 0;
    this.mounted = false;
  }

  switchWeapon(dir: number, to?: WeaponId) {
    const p = game.profile;
    const owned = ownedWeapons(p);
    const next = to ?? owned[(owned.indexOf(p.weapon) + dir + owned.length) % owned.length];
    if (!next || next === p.weapon || !owned.includes(next)) return;
    p.weapon = next;
    this.comboStep = 0;
    this.charge = 0;
    if (this.action?.kind === "attack") this.action = null;
    audio.sfx("pickup");
    this.g.vfx.burst(this.pos.clone().setY(this.pos.y + 1.2), WEAPONS[next].color, 14, 4, 0.25, 0.35, 0);
    toast(WEAPONS[next].name);
    bump();
  }

  private startAttack(kind: "light" | "heavy" | "charged" | "special") {
    const p = game.profile;
    const w = WEAPONS[p.weapon];
    if (this.swimming || this.climbing) return;
    this.mounted = false;
    let atk: Attack;
    if (kind === "light") {
      if (this.comboReset <= 0) this.comboStep = 0;
      atk = w.light[this.comboStep % w.light.length];
      this.comboStep++;
    } else if (kind === "heavy") {
      if (this.sta < 12) return;
      this.sta -= 12;
      atk = w.heavy;
    } else if (kind === "charged") {
      if (this.sta < 18) return;
      this.sta -= 18;
      atk = w.charged;
    } else {
      if (this.specialCd > 0 || this.sta < w.special.stamina) return;
      this.sta -= w.special.stamina;
      this.specialCd = w.special.cooldown * (1 - this.g.stats.cdr);
      atk = w.special;
      toast(w.special.name);
    }
    this.staDelay = 0.7;
    this.faceTarget(atk.projectile ? 40 : atk.range + 4);
    this.action = { kind: "attack", t: 0, dur: atk.dur, atk, attackKind: kind };
    this.comboReset = atk.dur + 0.6;
  }

  private faceTarget(range: number) {
    const t = this.g.lockOrNearest(range, true);
    if (t) this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z);
    else this.yaw = this.g.camYaw;
  }

  private castAbility(id: AbilityKind) {
    const def = ABILITIES[id];
    if (!hasAbility(game.profile, id)) return toast("Ability not unlocked — see the Skill Garden [K]", "warn");
    if (this.swimming || this.climbing) return;
    if (def.ultimate) {
      if (this.ult < 100) return toast("Ultimate is still charging", "warn");
    } else {
      if ((this.cooldowns[id] ?? 0) > 0) return;
      if (this.mp < def.mana) return toast("Not enough mana", "warn");
    }
    if (def.ultimate) this.ult = 0;
    else {
      this.mp -= def.mana;
      this.cooldowns[id] = def.cooldown * (1 - this.g.stats.cdr) * (1 - ((game.profile.abilityLv[id] ?? 1) - 1) * 0.05);
    }
    this.mounted = false;
    this.faceTarget(30);
    this.action = { kind: "cast", t: 0, dur: def.ultimate ? 0.8 : 0.5 };
    this.g.combat.cast(id, this.g.aimPoint(this.pos));
    this.g.vfx.shockwave(this.pos.clone().setY(this.pos.y + 0.2), ELEMENTS[def.element].color, 2.5, 0.35);
  }

  private dodge(dir: THREE.Vector3) {
    const cost = this.g.stats.dodgeCost;
    if (this.sta < cost || this.swimming || this.climbing || this.action?.kind === "dodge" || (this.action?.kind === "hit" && this.action.t < 0.15)) return;
    this.sta -= cost;
    this.staDelay = 0.6;
    if (dir.lengthSq() < 0.01) dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.yaw = Math.atan2(dir.x, dir.z);
    this.hv.copy(dir).normalize().multiplyScalar(15);
    this.action = { kind: "dodge", t: 0, dur: 0.48 };
    this.iframes = Math.max(this.iframes, 0.34);
    this.dodgeAge = 0;
    this.mounted = false;
    audio.sfx("dodge");
  }

  update(dt: number) {
    const g = this.g;
    const input = g.input;
    const s = g.stats;
    const p = game.profile;
    this.clock += dt;
    this.dodgeAge += dt;
    this.parryAge += dt;
    this.iframes -= dt;
    this.comboReset -= dt;
    this.specialCd = Math.max(0, this.specialCd - dt);
    this.chilled = Math.max(0, this.chilled - dt);
    for (const k of Object.keys(this.cooldowns) as AbilityKind[]) this.cooldowns[k] = Math.max(0, this.cooldowns[k]! - dt);
    if (this.shieldT > 0) {
      this.shieldT -= dt;
      if (this.shieldT <= 0) this.shield = 0;
    }
    this.equipModel();
    const alive = this.hp > 0;

    // ---- intent ----
    const move = new THREE.Vector3();
    let fwd = 0, side = 0;
    if (alive) {
      if (input.held("KeyW") || input.held("ArrowUp")) fwd += 1;
      if (input.held("KeyS") || input.held("ArrowDown")) fwd -= 1;
      if (input.held("KeyD") || input.held("ArrowRight")) side += 1;
      if (input.held("KeyA") || input.held("ArrowLeft")) side -= 1;
    }
    const cy = g.camYaw;
    move.set(Math.sin(cy) * fwd - Math.cos(cy) * side, 0, Math.cos(cy) * fwd + Math.sin(cy) * side);
    if (move.lengthSq() > 0) move.normalize();

    this.blocking = false;
    let sprint = false;
    if (alive) {
      // tap Shift to dodge, hold to sprint
      if (input.pressed("ShiftLeft") || input.pressed("ShiftRight")) this.dodge(move.clone());
      sprint = (input.held("ShiftLeft") || input.held("ShiftRight")) && move.lengthSq() > 0 && this.sta > 1 && !this.action;
      if (input.pressed("KeyF")) this.dodge(move.clone());
      if (input.pressed("KeyV") && !this.swimming) {
        this.parryAge = 0;
        this.faceTarget(12);
      }
      this.blocking = input.held("KeyV") && !this.action && !this.swimming;

      if (input.pressed("Mouse0") || input.pressed("KeyL")) {
        if (!this.action || this.action.kind === "hit" && this.action.t > 0.2) this.startAttack("light");
        else if (this.action.kind === "attack" || this.action.kind === "dodge") this.buffered = "light";
      }
      if (input.pressed("Mouse2") || input.pressed("KeyO")) {
        if (!this.action) this.startAttack("heavy");
        else if (this.action.kind === "attack") this.buffered = "heavy";
      }
      if (input.held("Mouse0") || input.held("KeyL")) this.charge += dt;
      else {
        if (this.charge > 0.65) this.startAttack("charged");
        this.charge = 0;
      }
      if (input.pressed("KeyQ") && !this.action) this.startAttack("special");
      for (let i = 0; i < 4; i++) {
        if (input.pressed(`Digit${i + 1}`) && !this.action) {
          const id = p.abilitySlots[i];
          if (id) this.castAbility(id);
          else toast("Empty ability slot — assign one in the Skill Garden [K]", "warn");
        }
      }
      if (input.pressed("KeyR") && !this.action) {
        const ult = Object.values(ABILITIES).find((a) => a.ultimate && a.element === p.element)!;
        this.castAbility(ult.id);
      }
      if (input.pressed("KeyZ")) this.switchWeapon(-1);
      if (input.pressed("KeyX") || input.wheel > 0) this.switchWeapon(1);
      else if (input.wheel < 0) this.switchWeapon(-1);
      if (input.pressed("KeyT")) {
        p.element = ELEMENT_IDS[(ELEMENT_IDS.indexOf(p.element) + 1) % ELEMENT_IDS.length];
        toast(`Element: ${ELEMENTS[p.element].name}`);
        audio.sfx("ui");
        bump();
      }
      if (input.pressed("KeyG")) {
        p.imbue = !p.imbue;
        toast(p.imbue ? `Weapon imbued with ${ELEMENTS[p.element].name} — ${ELEMENTS[p.element].imbue}` : "Imbue released");
        bump();
      }
      if (input.pressed("KeyH")) g.useItem("hp_potion");
      if (input.pressed("KeyN")) g.useItem("mp_potion");
      if (input.pressed("KeyY")) {
        if (isInstance(this.pos.x) || this.swimming || g.bosses.some((b) => b.fighting)) toast("You cannot ride here", "warn");
        else {
          this.mounted = !this.mounted;
          audio.sfx("magic");
          g.vfx.burst(this.pos.clone().setY(this.pos.y + 1), 0x88e0ff, 30, 4, 0.3, 0.7, 0);
        }
      }
    }

    // ---- action timeline ----
    const act = this.action;
    if (act) {
      act.t += dt * (act.kind === "attack" && this.chilled > 0 ? 0.75 : 1);
      if (act.kind === "attack" && act.atk && !act.fired && act.t >= act.dur * act.atk.hitAt) {
        act.fired = true;
        g.combat.attack(act.atk, WEAPONS[p.weapon], act.attackKind!, g.aimPoint(this.pos));
      }
      const cancellable = act.kind === "attack" && act.fired && act.t > act.dur * 0.68;
      if (cancellable && this.buffered) {
        const b = this.buffered;
        this.buffered = null;
        this.startAttack(b);
      } else if (act.t >= act.dur) {
        this.action = null;
        if (this.buffered) {
          const b = this.buffered;
          this.buffered = null;
          this.startAttack(b);
        }
      }
    }

    // ---- movement ----
    const wl = waterLevel(this.pos.x, this.pos.z);
    const ground = height(this.pos.x, this.pos.z);
    const wasSwimming = this.swimming;
    this.swimming = ground < wl - 1.3 && this.pos.y < wl - 0.9;
    if (this.swimming && !wasSwimming) {
      audio.sfx("splash");
      g.vfx.burst(new THREE.Vector3(this.pos.x, wl, this.pos.z), 0xcff4ff, 30, 6, 0.35, 0.7, 12);
      this.mounted = false;
    }
    let max = sprint ? 10.5 : 6.4;
    if (this.mounted) max = sprint ? 18 : 13;
    if (this.swimming) max = sprint ? 6.5 : 4.4;
    if (input.held("KeyC") && !this.swimming) max = 2.6;
    max *= s.speed * (this.chilled > 0 ? 0.6 : 1);
    if (this.blocking) max = 2;
    if (sprint && !this.mounted) {
      this.sta -= 9 * dt;
      this.staDelay = 0.4;
    }

    const a = this.action;
    if (a?.kind === "dodge") {
      this.hv.multiplyScalar(Math.max(0, 1 - dt * 2.6));
    } else if (a?.kind === "attack" && a.atk) {
      const f = a.t / a.dur;
      const lunge = a.atk.lunge && f > 0.2 && f < 0.55 && !g.lockOrNearest(a.atk.range * 0.6, true) ? a.atk.lunge : 0;
      this.hv.set(Math.sin(this.yaw) * lunge, 0, Math.cos(this.yaw) * lunge);
      if (a.atk.projectile) this.hv.addScaledVector(move, max * 0.5);
    } else if (a) {
      this.hv.multiplyScalar(Math.max(0, 1 - dt * 12));
    } else {
      const k = 1 - Math.exp(-dt * (this.coyote > 0 || this.swimming ? 14 : 4));
      this.hv.x += (move.x * max - this.hv.x) * k;
      this.hv.z += (move.z * max - this.hv.z) * k;
      if (move.lengthSq() > 0 || this.blocking) {
        const want = this.blocking ? cy : Math.atan2(move.x, move.z);
        let d = want - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 14);
      }
    }
    this.speed = Math.hypot(this.hv.x, this.hv.z);

    // climbing designated vine walls
    let climb = null;
    for (const b of g.world.structures) {
      const c = b.climb;
      if (c && Math.abs(this.pos.x - c.x) < 1.6 && this.pos.z - c.z > -0.2 && this.pos.z - c.z < 1.1 && this.pos.y < c.top + 0.2) climb = c;
    }
    const wasClimbing = this.climbing;
    this.climbing = !!climb && alive && this.sta > 0 && (fwd > 0 ? move.z * climb.nz < -0.3 || wasClimbing : wasClimbing && this.pos.y > climb.bottom + 0.3);
    let dx = this.hv.x * dt, dz = this.hv.z * dt, dy = 0;

    if (this.climbing && climb) {
      this.vy = fwd > 0 ? 3.8 : fwd < 0 ? -3.8 : 0;
      this.sta -= Math.abs(fwd) * 7 * dt;
      this.staDelay = 0.3;
      this.yaw = Math.PI;
      dx = side * -1.5 * dt;
      dz = (climb.z + 0.55 - this.pos.z) * Math.min(1, dt * 10);
      dy = this.vy * dt;
      if (this.pos.y > climb.top - 0.25) {
        this.climbing = false;
        this.pos.set(this.pos.x, climb.top + 0.2, climb.z - 1.2);
        g.physics.teleport(this.pos.x, this.pos.y, this.pos.z);
        this.vy = 0;
        dy = dz = 0;
      }
    } else if (this.swimming) {
      const surface = wl - 1.25;
      let want = (surface - this.pos.y) * 3;
      if (input.held("KeyC")) want = -4;
      else if (input.held("Space")) want = Math.min(4, (surface - this.pos.y) * 4 + 0.3);
      else if (this.pos.y < surface - 0.8) want = 2.2;
      this.vy += (want - this.vy) * Math.min(1, dt * 6);
      dy = this.vy * dt;
    } else {
      this.coyote = g.physics.grounded || this.pos.y - ground < 0.08 ? 0.12 : this.coyote - dt;
      if (this.coyote > 0) this.airJumps = s.doubleJump ? 1 : 0;
      if (alive && input.pressed("Space") && this.action?.kind !== "hit") {
        const canGround = this.coyote > 0;
        if (canGround || this.airJumps > 0) {
          if (!canGround) {
            this.airJumps--;
            g.vfx.shockwave(this.pos.clone(), 0xbfe8ff, 1.8, 0.3);
          }
          this.vy = this.mounted ? 11 : 9.2;
          this.coyote = 0;
          audio.sfx("jump");
          if (this.action?.kind === "attack") this.action = null;
        }
      }
      const grav = 25 * g.gravityScale * (this.action?.kind === "attack" && this.coyote <= 0 ? 0.45 : 1);
      this.vy = Math.max(-35, this.vy - grav * dt);
      for (const b of g.world.structures) {
        if (b.poi.kind === "updraft" && Math.hypot(this.pos.x - b.poi.x, this.pos.z - b.poi.z) < 2.8 && this.pos.y < b.group.position.y + 22) this.vy = Math.min(15, this.vy + 80 * dt);
      }
      dy = this.vy * dt;
      if (this.coyote > 0 && this.vy < 0) dy = -0.12;
    }

    if (g.pull && g.pull.t > 0) {
      g.pull.t -= dt;
      const px = g.pull.x - this.pos.x, pz = g.pull.z - this.pos.z, pd = Math.hypot(px, pz) || 1;
      if (pd > 3) {
        dx += (px / pd) * g.pull.strength * dt;
        dz += (pz / pd) * g.pull.strength * dt;
      }
    }

    const res = g.physics.move(dx, dy, dz, !this.climbing && !this.swimming && this.vy <= 0);
    this.pos.set(res.x, res.y, res.z);
    if (this.vy > 0 && res.moved.y < dy * 0.4 && !this.climbing) this.vy = 0;
    if (g.physics.grounded && this.vy < 0) {
      if (this.vy < -13) {
        g.vfx.ground(this.pos.x, this.pos.z, 1.2, 0xc8b48a, 16, 3);
        audio.sfx("hit");
      }
      this.vy = 0;
    }
    // never fall through the ground, even before colliders stream in
    const floor = height(this.pos.x, this.pos.z);
    if (this.pos.y < floor - 0.05) {
      this.pos.y = floor;
      if (this.vy < 0) this.vy = 0;
      g.physics.teleport(this.pos.x, floor + 0.02, this.pos.z);
    }

    // ---- hazards of the environment ----
    const under = this.swimming && this.pos.y < wl - 2.1;
    this.breath = Math.max(0, Math.min(100, this.breath + (under ? -6 : 35) * dt));
    this.lavaTick -= dt;
    if (alive && this.lavaTick <= 0) {
      if (this.pos.y < lavaLevel(this.pos.x, this.pos.z) - 0.05) {
        this.lavaTick = 0.6;
        g.hurtPlayer(s.maxHp * 0.08, "fire", this.pos, { dot: true });
        this.vy = 7;
      } else if (under && this.breath <= 0) {
        this.lavaTick = 1;
        g.hurtPlayer(s.maxHp * 0.08, "ice", this.pos, { dot: true });
      }
    }

    // ---- resources ----
    this.staDelay -= dt;
    if (this.staDelay <= 0) this.sta = Math.min(s.maxStamina, this.sta + s.staRegen * (this.blocking ? 0.3 : 1) * dt);
    this.sta = Math.max(0, this.sta);
    this.mp = Math.min(s.maxMana, this.mp + (p.imbue ? 1.5 : 3.5) * dt);
    const inCombat = g.clock - g.lastHurt < 6;
    if (alive) this.hp = Math.min(s.maxHp, this.hp + s.hpRegen * (inCombat ? 0.25 : 1.5) * dt);

    // ---- footsteps ----
    if (this.coyote > 0 && this.speed > 2 && !this.action) {
      this.stepTimer -= dt * this.speed;
      if (this.stepTimer <= 0) {
        this.stepTimer = 2.4;
        audio.sfx(this.pos.y < wl + 0.1 ? "splash" : "step");
      }
    }
    this.animate(dt, wl);
  }

  private animate(dt: number, wl: number) {
    const g = this.g;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    const a = this.action;
    const air = !this.swimming && !this.climbing && this.pos.y - height(this.pos.x, this.pos.z) > 0.35 && !g.physics.grounded;
    let anim: AnimInput = { state: "idle", t: this.clock, speed: this.speed, p: 0 };
    if (this.hp <= 0) {
      this.dead += dt;
      anim = { ...anim, state: "death", p: Math.min(1, this.dead * 1.2) };
    } else if (this.victory > 0) {
      this.victory -= dt;
      anim.state = "victory";
    } else if (a?.kind === "dodge") anim = { ...anim, state: "dodge", p: a.t / a.dur };
    else if (a?.kind === "attack") anim = { ...anim, state: "attack", p: a.t / a.dur, swing: a.atk!.swing };
    else if (a?.kind === "cast") anim = { ...anim, state: "cast", p: a.t / a.dur };
    else if (a?.kind === "hit") anim = { ...anim, state: "hit", p: a.t / a.dur };
    else if (this.mounted) anim.state = "ride";
    else if (this.climbing) anim = { ...anim, state: "climb", speed: Math.abs(this.vy) };
    else if (this.swimming) anim.state = "swim";
    else if (this.blocking) anim.state = "block";
    else if (air) anim.state = this.vy > 0 ? "jump" : "fall";
    else if (this.speed > 8) anim.state = "sprint";
    else if (this.speed > 0.6) anim.state = "move";
    else if (this.charge > 0.3) anim = { ...anim, state: "attack", p: 0.3, swing: WEAPONS[game.profile.weapon].charged.swing };
    animateHumanoid(this.rig, anim, dt);
    this.mount.group.visible = this.mounted;
    this.rig.root.position.y = this.mounted ? 0.62 : 0;
    if (this.mounted) this.mount.animate({ state: this.speed > 0.6 ? "move" : "idle", t: this.clock, p: 0, speed: this.speed }, dt);
    this.shieldMesh.visible = this.shield > 0;
    this.shieldMesh.rotation.y += dt;
    if (this.weapon) this.weapon.right.visible = !this.climbing && !this.swimming && !this.mounted;

    if (this.charge > 0.3 && this.hp > 0 && Math.random() < 0.7) {
      const ang = Math.random() * 6.28;
      g.vfx.emit(this.pos.x + Math.cos(ang) * 1.3, this.pos.y + 0.3 + Math.random() * 1.6, this.pos.z + Math.sin(ang) * 1.3, -Math.cos(ang) * 3, 0.5, -Math.sin(ang) * 3, this.charge > 0.65 ? 0xffffff : 0x80c0ff, 0.35, this.charge > 0.65 ? 0.4 : 0.22);
    }
    if (a?.kind === "attack" && a.atk && !a.atk.projectile && this.weapon) {
      const f = a.t / a.dur;
      if (f > 0.3 && f < 0.75) {
        this.group.updateMatrixWorld(true);
        const b = new THREE.Vector3(), t = new THREE.Vector3();
        this.weapon.base.getWorldPosition(b);
        this.weapon.tip.getWorldPosition(t);
        const el = game.profile.imbue ? game.profile.element : null;
        g.vfx.pushTrail(b, t, el ? ELEMENTS[el].color : WEAPONS[game.profile.weapon].color);
      }
    }
    if (this.swimming && Math.random() < dt * 8) g.vfx.emit(this.pos.x, wl, this.pos.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, 0xdff8ff, 0.6, 0.25, 3);
  }

  dispose() {
    this.group.removeFromParent();
    this.shieldMesh.geometry.dispose();
    (this.shieldMesh.material as THREE.Material).dispose();
  }
}
