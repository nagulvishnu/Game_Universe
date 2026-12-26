import { OrbitControls, Sparkles, Stars } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useState } from "react";
import { BOARDS, BOARD_MAX_LEVEL, boardById, boardStats, boardUpgradeCost, type StatKey } from "../game/config";
import { sfx } from "../game/audio";
import { boardLock, useProfile } from "../store/profile";
import { useUI } from "../store/ui";
import { ACHIEVEMENTS } from "../game/progression";
import Hoverboard from "../scene/Hoverboard";
import { Bar, Button, CoinIcon, Page } from "./common";

const LABELS: [StatKey, string][] = [["speed", "Max speed"], ["accel", "Acceleration"], ["handling", "Handling"], ["jump", "Jump"], ["power", "Power-up duration"]];

function Preview({ id }: { id: string }) {
  const def = boardById(id);
  return (
    <Canvas flat dpr={[1, 1.6]} camera={{ position: [2.6, 1.8, 2.6], fov: 42 }}>
      <color attach="background" args={["#07041a"]} />
      <hemisphereLight args={["#bcd2ff", "#240d3a", 1.8]} />
      <directionalLight position={[3, 5, 2]} intensity={2.2} />
      <directionalLight position={[-4, 2, -3]} intensity={1.8} color="#ff4fd8" />
      <group position={[0, 0.25, 0]} key={id}>
        <Hoverboard id={id} />
      </group>
      {/* holographic display plinth */}
      {[1.5, 1.75].map((r, i) => (
        <mesh key={r} position={[0, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[r, r + (i ? 0.012 : 0.05), 64]} />
          <meshBasicMaterial color={i ? "#ff2bd6" : def.glow} toneMapped={false} />
        </mesh>
      ))}
      <gridHelper args={[20, 30, "#3b2a8a", "#1a1248"]} position={[0, -0.5, 0]} />
      <Sparkles count={60} scale={[3, 2, 3]} size={3} speed={0.6} color={def.trail} />
      <Stars radius={30} depth={20} count={500} factor={2} />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={2.4} minPolarAngle={0.5} maxPolarAngle={1.5} />
      <EffectComposer>
        <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.65} />
      </EffectComposer>
    </Canvas>
  );
}

export default function Garage() {
  const profile = useProfile();
  const [sel, setSel] = useState(profile.equipped);
  const def = boardById(sel);
  const owned = profile.owned.includes(sel);
  const lock = boardLock(profile, sel);
  const level = profile.boardLevels[sel] ?? 0;
  const stats = boardStats(def, level);
  const cost = boardUpgradeCost(level);
  const toast = useUI((s) => s.toast);
  const buy = (id: string) => {
    const before = useProfile.getState().achievements;
    if (!profile.buyBoard(id)) return;
    sfx.reward();
    toast(`${boardById(id).name} unlocked`, boardById(id).glow);
    useProfile.getState().achievements.filter((a) => !before.includes(a)).forEach((a) => toast(`🏆 ${ACHIEVEMENTS.find((x) => x.id === a)!.name} unlocked`, "#ffc93d"));
  };

  return (
    <Page title="GARAGE" wide>
      <div className="grid gap-4 md:grid-cols-[1.5fr_1fr]">
        <div className="panel relative h-72 overflow-hidden sm:h-96 md:h-auto md:min-h-[400px]">
          <div className="absolute inset-0"><Preview id={sel} /></div>
          <div className="pointer-events-none absolute left-4 top-3">
            <div className="font-display text-2xl text-white" style={{ textShadow: `0 0 16px ${def.glow}` }}>{def.name}</div>
            <div className="text-xs uppercase tracking-widest text-cyan-100/70">{def.tagline}</div>
          </div>
          <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] uppercase tracking-widest text-cyan-100/40">Drag to rotate</div>
        </div>

        <div className="panel flex flex-col gap-3 p-4">
          {LABELS.map(([k, label]) => (
            <div key={k}>
              <div className="flex justify-between text-xs text-cyan-100">
                <span className="uppercase tracking-wider">{label}</span>
                <span>{stats[k].toFixed(1)}</span>
              </div>
              <Bar value={stats[k] / 12} color={def.glow} className="mt-1" />
            </div>
          ))}
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-violet-200">
            <span>Tuning level</span>
            <span>{level} / {BOARD_MAX_LEVEL}</span>
          </div>

          <div className="mt-auto flex flex-col gap-2">
            {owned ? (
              <>
                <Button variant="primary" disabled={profile.equipped === sel} onClick={() => profile.equip(sel)}>
                  {profile.equipped === sel ? "✔ Equipped" : "Equip board"}
                </Button>
                <Button disabled={level >= BOARD_MAX_LEVEL || profile.wallet < cost} onClick={() => profile.upgradeBoard(sel) && sfx.reward()}>
                  {level >= BOARD_MAX_LEVEL ? "Fully tuned" : <span className="inline-flex items-center gap-2">Upgrade all stats <CoinIcon /> {cost.toLocaleString()}</span>}
                </Button>
              </>
            ) : lock ? (
              <div className="rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/10 p-3 text-center text-sm text-fuchsia-100">
                🔒 {lock}
                {def.price > 0 && <div className="text-xs text-amber-300">Then {def.price.toLocaleString()} coins</div>}
              </div>
            ) : (
              <Button variant="primary" disabled={profile.wallet < def.price} onClick={() => buy(sel)}>
                <span className="inline-flex items-center gap-2">Unlock <CoinIcon /> {def.price.toLocaleString()}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {BOARDS.map((b) => {
          const has = profile.owned.includes(b.id);
          const locked = boardLock(profile, b.id);
          return (
            <button key={b.id} type="button" onClick={() => { sfx.click(); setSel(b.id); }} className={`panel p-2 text-left transition hover:-translate-y-0.5 ${sel === b.id ? "!border-cyan-300 shadow-[0_0_18px_#2ee6ff66]" : ""}`}>
              <div className="mx-auto my-1 h-3 w-4/5 rounded-full" style={{ background: `linear-gradient(90deg, ${b.deck}, ${b.accent}, ${b.deck})`, boxShadow: `0 6px 14px ${b.glow}` }} />
              <div className="mt-2 truncate font-display text-[11px] text-white">{b.name}</div>
              <div className="text-[10px] uppercase text-cyan-100/60">
                {profile.equipped === b.id ? "Equipped" : has ? "Owned" : locked ? "🔒 Locked" : `${b.price.toLocaleString()} coins`}
              </div>
            </button>
          );
        })}
      </div>
    </Page>
  );
}
