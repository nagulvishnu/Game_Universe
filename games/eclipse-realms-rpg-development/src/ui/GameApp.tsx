"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Engine } from "@/game/engine";
import { pendingRewards, type ModeOptions } from "@/game/modes";
import { initPhysics } from "@/game/physics";
import { audio } from "@/game/audio";
import { loadGame, loadSettings, saveGame } from "@/game/save";
import { addXp, game, newProfile, presetProfile, toast, useUI, type ModeId, type Profile } from "@/game/state";
import type { RegionId } from "@/game/data/world";
import Menu from "./Menu";
import Hud from "./Hud";
import Panels from "./Panels";
import Overlays from "./Overlays";

export interface Session {
  key: number;
  mode: ModeId;
  options: ModeOptions;
}

export const engineRef: { current: Engine | null } = { current: null };

function EngineHost({ session, layer }: { session: Session; layer: React.RefObject<HTMLDivElement | null> }) {
  const { scene, camera, gl, setDpr } = useThree();
  const settings = useUI((s) => s.settings);

  useEffect(() => {
    const engine = new Engine(scene, camera as THREE.PerspectiveCamera, gl.domElement, layer.current!, session.mode, session.options);
    engineRef.current = engine;
    (window as unknown as { __eclipse?: Engine }).__eclipse = engine;
    setDpr(Math.min(window.devicePixelRatio, engine.pixelRatio));
    useUI.setState({ screen: "playing" });
    engine.begin();
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [session, scene, camera, gl, layer, setDpr]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.applySettings();
    setDpr(Math.min(window.devicePixelRatio, e.pixelRatio));
  }, [settings, setDpr]);

  useFrame((state, delta) => {
    const e = engineRef.current;
    if (!e) return;
    e.vfx.setPixelScale(state.size.height * state.viewport.dpr * 0.75);
    e.update(delta);
  });
  return null;
}

export default function GameApp() {
  const screen = useUI((s) => s.screen);
  const [session, setSession] = useState<Session | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const saved = useRef<Profile | null>(null);

  useEffect(() => {
    useUI.setState({ settings: loadSettings() });
    return () => audio.dispose();
  }, []);

  const start = useCallback(async (mode: ModeId, options: ModeOptions = {}, fresh?: Profile) => {
    useUI.setState({ screen: "loading", panel: null, result: null, dialogue: null, cinematic: null, boss: null, hud: null, prompt: null, toasts: [], banner: null, fishing: null, upgradeChoices: null, mode });
    audio.init(useUI.getState().settings);
    pendingRewards.gold = pendingRewards.xp = 0;
    pendingRewards.items = {};
    try {
      await initPhysics();
      const stored = await loadGame();
      saved.current = stored?.profile ?? null;
      const open = mode === "story" || mode === "explore";
      if (fresh) {
        game.profile = fresh;
        game.persist = true;
      } else if (open && stored) {
        game.profile = structuredClone(stored.profile);
        game.persist = true;
        if (stored.recovered) toast("Primary save was damaged — restored the backup", "warn");
      } else {
        game.profile = stored && !open ? structuredClone(stored.profile) : presetProfile();
        // challenge runs always get a viable kit and never write to the story save
        if (!open) {
          const kit = presetProfile();
          if (game.profile.level < 10 && !options.ownHero) game.profile = kit;
          else game.profile.inventory = { ...game.profile.inventory, hp_potion: Math.max(5, game.profile.inventory.hp_potion ?? 0), mp_potion: Math.max(3, game.profile.inventory.mp_potion ?? 0) };
        }
        game.persist = false;
      }
      setSession({ key: Date.now(), mode, options });
    } catch (err) {
      console.error(err);
      useUI.setState({ screen: "menu" });
      alert("The game could not start. A browser with WebGL 2 and WebAssembly is required.");
    }
  }, []);

  const quit = useCallback(async () => {
    const e = engineRef.current;
    if (e && game.persist) await e.save("Quit to menu");
    setSession(null);
    useUI.setState({ screen: "menu", panel: null, result: null, dialogue: null, cinematic: null, boss: null, hud: null, upgradeChoices: null });
    const reward = pendingRewards;
    if (saved.current && !game.persist && (reward.gold || reward.xp)) {
      const p = saved.current;
      game.profile = p;
      p.gold += Math.round(reward.gold);
      for (const [id, n] of Object.entries(reward.items)) if (n > 0) p.inventory[id] = (p.inventory[id] ?? 0) + n;
      addXp(reward.xp);
      await saveGame(p, "Challenge rewards");
      toast("Challenge rewards added to your story save", "loot");
    }
    reward.gold = reward.xp = 0;
    reward.items = {};
  }, []);

  const returnToWorld = useCallback(async () => {
    await quit();
    await start("story");
  }, [quit, start]);

  useEffect(() => {
    const onDungeon = async (ev: Event) => {
      const region = (ev as CustomEvent<RegionId>).detail;
      await engineRef.current?.save("Entering dungeon");
      setSession(null);
      await start("dungeon", { region, tier: 1, ownHero: true });
    };
    window.addEventListener("eclipse:dungeon", onDungeon);
    return () => window.removeEventListener("eclipse:dungeon", onDungeon);
  }, [start]);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {session && (
        <Canvas key={session.key} shadows camera={{ fov: 62, near: 0.2, far: 900 }} gl={{ antialias: true, powerPreference: "high-performance" }} onCreated={({ gl }) => (gl.toneMapping = THREE.NoToneMapping)}>
          <EngineHost session={session} layer={layer} />
        </Canvas>
      )}
      <div ref={layer} className="floaters" />
      {screen === "menu" && <Menu start={start} />}
      {screen === "loading" && (
        <div className="absolute inset-0 grid place-items-center bg-[#070910]">
          <div className="text-center">
            <div className="mx-auto mb-4 h-14 w-14 animate-spin rounded-full border-2 border-amber-200/20 border-t-amber-200" />
            <p className="title-font tracking-[0.25em] text-amber-100">WEAVING THE REALMS…</p>
          </div>
        </div>
      )}
      {screen === "playing" && session && (
        <>
          <Hud />
          <Panels quit={quit} />
          <Overlays quit={quit} back={session.options.ownHero ? () => void returnToWorld() : undefined} retry={() => { const s = session; setSession(null); void start(s.mode, s.options); }} />
        </>
      )}
    </main>
  );
}
