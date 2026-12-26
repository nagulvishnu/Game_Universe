import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { audio } from "../game/audio";
import { attachInput, readInput } from "../game/input";
import { clamp, damp } from "../game/physics";
import type { GameSession } from "../game/session";
import { useStore, type Graphics } from "../game/store";
import type { RoadPoint } from "../game/track";
import { getVehicle } from "../game/vehicles";
import { ENVS } from "../game/world-data";
import { Backdrop, MotionBlur, Particles } from "./effects";
import { buildBike } from "./models/bike";
import { buildCar } from "./models/car";
import { disposeTree, type AnimState, type VehicleModel } from "./models/common";
import { trafficGeometry } from "./models/trafficModels";
import { World } from "./world";

export const cameraNames = (bike: boolean) => (bike ? ["Rider Follow", "Close Follow", "Handlebar"] : ["Chase", "Close", "Hood", "Cockpit"]);

interface Rig {
  update(dt: number): void;
  dispose(): void;
  blur: MotionBlur | null;
  strength: number;
}

const UP = new THREE.Vector3(0, 1, 0);

function createRig(session: GameSession, scene: THREE.Scene, camera: THREE.PerspectiveCamera, gl: THREE.WebGLRenderer, quality: Graphics): Rig {
  const profile = useStore.getState();
  const track = session.track;
  const world = new World(track, quality, session.config.mode === "circuit", session.title);
  scene.add(world.group);
  world.update(session.player.s, true);

  const backdrop = new Backdrop();
  scene.add(backdrop.group);
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const envMap = pmrem.fromScene(room, 0.04);
  scene.environment = envMap.texture;
  scene.environmentIntensity = 0.42;
  const startTheme = ENVS[track.at(session.player.s).env];
  const fog = new THREE.Fog(startTheme.fog, startTheme.fogNear, startTheme.fogFar);
  scene.fog = fog;

  const hemi = new THREE.HemisphereLight(startTheme.hemiSky, startTheme.hemiGround, startTheme.hemiIntensity);
  const sun = new THREE.DirectionalLight(startTheme.sun, startTheme.sunIntensity);
  if (quality !== "low") {
    sun.castShadow = true;
    const size = quality === "high" ? 2048 : 1024;
    sun.shadow.mapSize.set(size, size);
    const c = sun.shadow.camera;
    c.left = c.bottom = -24;
    c.right = c.top = 24;
    c.near = 1;
    c.far = 140;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  const spot = new THREE.SpotLight("#fff1d6", 0, 75, 0.55, 0.7, 1.1);
  scene.add(hemi, sun, sun.target, spot, spot.target);

  // ---- vehicles ----
  const custom = profile.custom[session.spec.id] ?? {};
  const player: VehicleModel = session.isBike ? buildBike(session.spec, custom) : buildCar(session.spec, custom);
  player.root.rotation.order = "YXZ";
  scene.add(player.root);
  const racers = session.racers.map((r) => {
    const spec = { ...getVehicle(r.vehicleId), color: r.color };
    const look = { decal: "stripes", suit: ["red", "blue", "black", "white", "hivis"][Math.floor(Math.random() * 5)] };
    const m = spec.cat === "bike" ? buildBike(spec, look) : buildCar(spec, look);
    m.root.rotation.order = "YXZ";
    scene.add(m.root);
    return m;
  });

  // ---- traffic pool ----
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide });
  const headMat = new THREE.MeshBasicMaterial({ color: "#fff4d0" });
  const tailOff = new THREE.MeshBasicMaterial({ color: "#7a0b10" });
  const tailOn = new THREE.MeshBasicMaterial({ color: "#ff2b30" });
  const amber = new THREE.MeshBasicMaterial({ color: "#ffa000" });
  const traffic = session.traffic.cars.map(() => {
    const g = new THREE.Group();
    g.rotation.order = "YXZ";
    const parts = [bodyMat, tailOff, headMat, amber, amber].map((m) => {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
      g.add(mesh);
      return mesh;
    });
    parts[0].castShadow = quality === "high";
    g.visible = false;
    scene.add(g);
    return { g, parts, id: -1, geo: null as ReturnType<typeof trafficGeometry> | null };
  });
  const wheelGeo = new THREE.CylinderGeometry(1, 1, 0.26, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, new THREE.MeshStandardMaterial({ color: "#17181b", roughness: 0.8, flatShading: true }), Math.max(1, session.traffic.count * 6));
  wheelMesh.frustumCulled = false;
  scene.add(wheelMesh);

  // ---- pickups ----
  const coinGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.12, 18);
  coinGeo.rotateX(Math.PI / 2);
  const coins = new THREE.InstancedMesh(coinGeo, new THREE.MeshStandardMaterial({ color: "#ffd23a", metalness: 0.85, roughness: 0.22, emissive: "#8a5a00", emissiveIntensity: 0.7 }), 90);
  const bottles = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.32, 0.6, 4, 10), new THREE.MeshStandardMaterial({ color: "#19d3ff", emissive: "#0891b2", emissiveIntensity: 1.6, roughness: 0.2 }), 30);
  coins.frustumCulled = bottles.frustumCulled = false;
  scene.add(coins, bottles);

  const markers: THREE.Group[] = [];
  if (session.config.mode === "timetrial" || session.config.mode === "traffic") {
    track.ensure(session.finishS + 500);
    markers.push(world.marker(session.finishS, true));
    for (const c of session.checkpoints.slice(0, -1)) markers.push(world.marker(c.s, false));
    scene.add(...markers);
  }

  const particles = new Particles(quality === "low" ? 120 : 420);
  scene.add(particles.points);
  const blur = quality === "low" ? null : new MotionBlur(gl, scene, camera);

  let minY = Infinity;
  if (track.closed) for (const s of track.samples) minY = Math.min(minY, s.y);

  const detach = attachInput();
  audio.unlock();
  audio.startVehicle(session.spec);

  const names = cameraNames(session.isBike);
  const road = {} as RoadPoint;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const look = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const smoke = new THREE.Color("#c9ccd1");
  const dust = new THREE.Color("#b08a5a");
  let time = 0;
  let camYaw = track.at(session.player.s).heading;
  let camY = session.player.y + 3;
  let camDist = 7;
  let sunK = 1;
  let first = true;

  const anim: AnimState = { steer: 0, spin: 0, roll: 0, pitch: 0, heave: 0, lean: 0, wheelie: 0, braking: false, nitro: false, drift: 0, time: 0, view: "external", lightsOn: false };

  const rig: Rig = {
    blur,
    strength: 0,
    update(dt) {
      const { controls, events } = readInput();
      for (const e of events) {
        if (e === "pause" && session.phase !== "finished") session.paused = !session.paused;
        if (e === "blur" && session.phase !== "finished") session.paused = true;
        if (e === "camera") {
          const s = useStore.getState().settings;
          useStore.getState().setSettings({ camera: (s.camera + 1) % names.length });
          if (!session.paused) session.popup(`Camera: ${names[(s.camera + 1) % names.length]}`, "info", 1.2);
        }
      }
      session.update(dt, controls);
      const st = session.player;
      const sim = session.paused ? 0 : dt;
      time += sim;
      world.update(st.s);

      // ---- player transform ----
      const p = track.at(st.s, road);
      const env = p.env;
      const theme = ENVS[env];
      track.place(st.s, st.d, player.root.position);
      player.root.position.y = st.y + 0.015;
      const yaw = p.heading - st.psi - st.drift;
      const cosP = Math.cos(st.psi);
      player.root.rotation.set(-Math.atan(p.slope) * cosP, yaw, p.bank * cosP);

      const camMode = useStore.getState().settings.camera % names.length;
      const view = session.isBike ? (camMode === 2 ? "cockpit" : "external") : camMode === 2 ? "hood" : camMode === 3 ? "cockpit" : "external";
      const dark = theme.night > 0.5 || p.tunnel;
      Object.assign(anim, {
        steer: st.steer, spin: st.spin, roll: st.roll, pitch: st.pitch, heave: st.heave, lean: st.lean, wheelie: st.wheelie,
        braking: st.braking, nitro: st.nitroOn, drift: st.drift, time, view, lightsOn: dark,
      });
      player.update(anim);
      player.root.updateMatrixWorld(true);

      // ---- rivals ----
      session.racers.forEach((r, i) => {
        const m = racers[i];
        const rp = track.at(r.s);
        track.place(r.s, r.d, m.root.position, 0.015);
        m.root.rotation.set(-Math.atan(rp.slope), rp.heading - r.psi, rp.bank);
        const bike = getVehicle(r.vehicleId).cat === "bike";
        m.update({ ...anim, steer: r.steer, spin: r.spin, roll: -r.lean * 0.05, pitch: r.braking ? 0.025 : -0.008, heave: 0, lean: bike ? r.lean : 0, wheelie: 0, braking: r.braking, nitro: false, drift: 0, view: "external", lightsOn: false });
      });

      // ---- traffic ----
      let wheel = 0;
      let proximity = 0;
      session.traffic.cars.forEach((c, i) => {
        const v = traffic[i];
        v.g.visible = c.active;
        if (!c.active) return;
        if (v.id !== c.id) {
          v.id = c.id;
          v.geo = trafficGeometry(c.kind, c.color);
          [v.geo.body, v.geo.tail, v.geo.head, v.geo.blinkL, v.geo.blinkR].forEach((g, k) => (v.parts[k].geometry = g));
        }
        const rp = track.place(c.s, c.d, v.g.position, 0.01);
        const signalSide = c.signal > 0 ? Math.sign(LANE_X(c.target) - c.d) : 0;
        const turning = c.signal > 1.1 ? (LANE_X(c.target) - c.d) * 0.03 : 0;
        v.g.rotation.set(-Math.atan(rp.slope) * c.dir, rp.heading + (c.dir < 0 ? Math.PI : 0) - turning + c.spin, rp.bank * c.dir);
        v.parts[1].material = c.braking ? tailOn : tailOff;
        const blink = c.signal > 0 && Math.floor(time * 3.5) % 2 === 0;
        v.parts[3].visible = blink && signalSide < 0;
        v.parts[4].visible = blink && signalSide > 0;
        v.g.updateMatrix();
        const rel = c.s - st.s;
        const dist = Math.hypot(rel, c.d - st.d);
        if (dist < 30) proximity = Math.max(proximity, (1 - dist / 30) * 0.35);
        if (Math.abs(rel) < 220) {
          const spin = (c.s * c.dir) / v.geo!.radius;
          for (const [x, y, z] of v.geo!.wheels) {
            if (wheel >= wheelMesh.instanceMatrix.count) break;
            dummy.position.set(x, y, z).applyMatrix4(v.g.matrix);
            dummy.quaternion.copy(v.g.quaternion).multiply(qSpin.setFromAxisAngle(X, spin));
            dummy.scale.set(c.kind === "moto" ? 0.6 : 1, v.geo!.radius, v.geo!.radius);
            dummy.updateMatrix();
            wheelMesh.setMatrixAt(wheel++, dummy.matrix);
          }
        }
      });
      for (const r of session.racers) {
        const dist = Math.hypot(r.s - st.s, r.d - st.d);
        if (dist < 25) proximity = Math.max(proximity, (1 - dist / 25) * 0.25);
      }
      wheelMesh.count = wheel;
      wheelMesh.instanceMatrix.needsUpdate = true;

      // ---- pickups ----
      let nc = 0;
      let nb = 0;
      for (const item of session.pickups) {
        if (item.taken > 0) continue;
        let rel = item.s - st.s;
        if (track.closed) rel = ((((rel + track.length / 2) % track.length) + track.length) % track.length) - track.length / 2;
        if (rel < -30 || rel > 320) continue;
        track.place(item.s, item.d, dummy.position, 0.9 + Math.sin(time * 3 + item.s) * 0.12);
        dummy.rotation.set(0, time * 3 + item.s, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        if (item.kind === "coin" && nc < 90) coins.setMatrixAt(nc++, dummy.matrix);
        else if (item.kind === "nitro" && nb < 30) bottles.setMatrixAt(nb++, dummy.matrix);
      }
      coins.count = nc;
      bottles.count = nb;
      coins.instanceMatrix.needsUpdate = bottles.instanceMatrix.needsUpdate = true;

      // ---- particles ----
      const speed = Math.abs(st.v);
      const burnout = controls.throttle > 0 && speed < 9 && speed > 0.5 && session.perf.accel > 11 && session.phase === "running";
      const skidding = st.drifting || (controls.handbrake && speed > 8) || (controls.brake > 0 && st.v > 30) || burnout;
      if (sim > 0 && !st.airborne) {
        for (const w of player.rearWheels) {
          tmp.copy(w).applyMatrix4(player.root.matrixWorld);
          if (skidding && !st.offroad && (st.drifting || burnout || Math.random() < 0.4)) particles.emit(tmp, smoke, 0.8, 0.9, 1.4);
          if (st.offroad && speed > 6 && Math.random() < 0.7) particles.emit(tmp, dust, 1, 1, 2.4);
          if (env === "desert" && speed > 40 && Math.random() < 0.08) particles.emit(tmp, dust, 0.8, 0.8, 1.5);
        }
      }
      particles.update(sim);

      // ---- camera ----
      const bike = session.isBike;
      const speedK = clamp(speed / 95, 0, 1);
      const reversing = st.v < -2;
      // continuous for any relative heading, including driving the loop backwards
      const heading = p.heading - st.psi + Math.sin(st.psi) * 0.25 - st.drift * 0.35;
      let dy = heading - camYaw;
      dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      camYaw += dy * (first ? 1 : damp(6, dt));
      const shake = session.paused ? 0 : session.shake * 0.35 + (st.nitroOn ? 0.035 : 0) + Math.max(0, speedK - 0.55) * 0.035 + (st.offroad ? speed * 0.0012 : 0);
      const sx = (Math.random() - 0.5) * shake;
      const sy = (Math.random() - 0.5) * shake;
      let fov = 60 + speedK * 16 + (st.nitroOn ? 9 : 0);
      if (view === "external") {
        const close = camMode === 1;
        const wantDist = (close ? (bike ? 3.3 : 4.8) : bike ? 5.1 : 7.1) + clamp(st.accel * 0.045, -0.7, 0.6) + (st.nitroOn ? 0.5 : 0);
        camDist += (wantDist - camDist) * (first ? 1 : damp(4, dt));
        const height = close ? (bike ? 1.75 : 1.85) : bike ? 2.25 : 2.7;
        const fx = Math.sin(camYaw);
        const fz = Math.cos(camYaw);
        const pos = player.root.position;
        const ty = pos.y + height + p.slope * -camDist * cosP;
        camY += (ty - camY) * (first ? 1 : damp(9, dt));
        if (session.phase === "countdown") {
          // sweeping intro shot
          const k = clamp((session.countdown - 0.6) / 3, 0, 1);
          const a = camYaw + k * 2.4;
          camera.position.set(pos.x - Math.sin(a) * (camDist + k * 2), camY + k * 0.6, pos.z - Math.cos(a) * (camDist + k * 2));
          look.set(pos.x, pos.y + 0.8, pos.z);
        } else if (session.phase === "finishing" || session.phase === "finished") {
          const a = camYaw + 2.2 + time * 0.35;
          camera.position.set(pos.x - Math.sin(a) * 7, pos.y + 2, pos.z - Math.cos(a) * 7);
          look.set(pos.x, pos.y + 0.8, pos.z);
        } else {
          const back = reversing ? -0.7 : 1;
          camera.position.set(pos.x - fx * camDist * back + sx, camY + sy, pos.z - fz * camDist * back);
          look.set(pos.x + fx * 6 * back, pos.y + (close ? 0.9 : 1.05) + p.slope * 6 * cosP, pos.z + fz * 6 * back);
        }
        camera.up.copy(UP);
        if (bike) camera.up.applyAxisAngle(tmp2.set(fx, 0, fz), st.lean * 0.18);
        camera.lookAt(look);
      } else {
        const anchor = view === "hood" ? player.hood : player.cockpit;
        tmp.copy(anchor);
        if (bike) {
          // head follows the lean, pivoting about the contact patch
          tmp.applyAxisAngle(tmp2.set(0, 0, 1), st.lean * 0.75);
          tmp.y += st.wheelie * 1.1;
        } else tmp.y += st.heave;
        camera.position.copy(player.root.localToWorld(tmp));
        camera.position.x += sx * 0.35;
        camera.position.y += sy * 0.35;
        const vy = yaw - st.steer * 0.05;
        look.set(camera.position.x + Math.sin(vy) * 20, camera.position.y + p.slope * 20 * cosP - 1.6 + st.wheelie * 8 - st.pitch * 10, camera.position.z + Math.cos(vy) * 20);
        camera.up.copy(UP).applyAxisAngle(tmp2.set(Math.sin(yaw), 0, Math.cos(yaw)), bike ? st.lean * 0.6 : st.roll * 0.8 + p.bank);
        camera.lookAt(look);
        fov += 6;
      }
      if (camera.aspect < 0.9) fov += 14;
      camera.fov += (fov - camera.fov) * (first ? 1 : damp(5, dt));
      camera.near = view === "external" ? 0.3 : 0.08;
      camera.updateProjectionMatrix();

      // ---- atmosphere ----
      const k = first ? 1 : damp(0.8, dt);
      backdrop.apply(env, k, camera.position, p.y, track.closed ? minY - 20 : p.y - 26, time);
      fog.color.lerp(colorTmp.set(p.tunnel ? "#1a1410" : theme.fog), damp(1.5, dt));
      fog.near += (theme.fogNear - fog.near) * k;
      fog.far += ((quality === "low" ? theme.fogFar * 0.7 : theme.fogFar) - fog.far) * k;
      sunK += ((p.tunnel ? 0.12 : 1) - sunK) * damp(4, dt);
      hemi.color.lerp(colorTmp.set(theme.hemiSky), k);
      hemi.groundColor.lerp(colorTmp.set(theme.hemiGround), k);
      hemi.intensity = theme.hemiIntensity * (0.55 + 0.45 * sunK);
      sun.color.lerp(colorTmp.set(theme.sun), k);
      sun.intensity = theme.sunIntensity * sunK;
      tmp.set(...theme.sunDir).normalize().multiplyScalar(60);
      sun.position.copy(player.root.position).add(tmp);
      sun.target.position.copy(player.root.position);
      spot.intensity = dark ? 90 : 0;
      tmp.set(0, 1.1, 1.6).applyAxisAngle(UP, yaw);
      spot.position.copy(player.root.position).add(tmp);
      tmp.set(0, 0, 22).applyAxisAngle(UP, yaw);
      spot.target.position.copy(player.root.position).add(tmp);

      rig.strength = session.paused || !blur ? 0 : clamp((speedK - 0.5) * 0.09, 0, 0.04) + (st.nitroOn ? 0.065 : 0);

      audio.drive({
        rpm: st.rpm, throttle: controls.throttle, speed, nitro: st.nitroOn, braking: st.braking, offroad: st.offroad && speed > 3, env,
        skid: skidding ? 0.07 + Math.abs(st.drift) * 0.3 : 0, traffic: proximity, paused: session.paused || session.phase === "finished",
      });
      first = false;
    },
    dispose() {
      detach();
      audio.stopVehicle();
      world.dispose();
      backdrop.dispose();
      particles.dispose();
      blur?.dispose();
      player.dispose();
      racers.forEach((m) => m.dispose());
      markers.forEach((m) => m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()));
      disposeTree(coins);
      disposeTree(bottles);
      disposeTree(wheelMesh);
      [bodyMat, headMat, tailOff, tailOn, amber].forEach((m) => m.dispose());
      envMap.dispose();
      room.dispose();
      pmrem.dispose();
      scene.clear();
      scene.environment = null;
      scene.fog = null;
    },
  };
  return rig;
}

const X = new THREE.Vector3(1, 0, 0);
const qSpin = new THREE.Quaternion();
const colorTmp = new THREE.Color();
const LANE_X = (l: number) => [-5.4, -1.8, 1.8, 5.4][l];

function Runner({ session, quality }: { session: GameSession; quality: Graphics }) {
  const { scene, camera, gl, size, viewport } = useThree();
  const rig = useRef<Rig | null>(null);
  useEffect(() => {
    const r = createRig(session, scene, camera as THREE.PerspectiveCamera, gl, quality);
    rig.current = r;
    return () => {
      rig.current = null;
      r.dispose();
    };
  }, [session, scene, camera, gl, quality]);
  useEffect(() => {
    rig.current?.blur?.setSize(size.width, size.height, viewport.dpr);
  }, [size, viewport.dpr, session]);
  useFrame((_, dt) => {
    const r = rig.current;
    if (!r) return;
    r.update(Math.min(dt, 0.05));
    if (r.blur && r.strength > 0.004) r.blur.render(r.strength);
    else gl.render(scene, camera);
  }, 1);
  return null;
}

function GameScene({ session }: { session: GameSession }) {
  const quality = useStore((s) => s.settings.graphics);
  return (
    <Canvas
      key={quality}
      shadows={quality !== "low"}
      dpr={quality === "low" ? 0.85 : quality === "medium" ? [1, 1.35] : [1, 2]}
      camera={{ fov: 62, near: 0.3, far: 1600 }}
      gl={{ antialias: quality !== "low", powerPreference: "high-performance" }}
    >
      <Runner session={session} quality={quality} />
    </Canvas>
  );
}

export default memo(GameScene);
