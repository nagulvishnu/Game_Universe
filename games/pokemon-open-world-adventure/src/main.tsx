import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { useGame } from "./game/store";
import { rt } from "./game/rt";
import { teleportPlayer } from "./game/systems/player";
import { makeWildMon } from "./game/store";
import { setCaveFloor } from "./game/world/terrain";
import { kill } from "./game/systems/combat";

createRoot(document.getElementById("root")!).render(<App />);

if ((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) {
  (window as unknown as { __TEST__: unknown }).__TEST__ = {
    store: useGame,
    get game() { return useGame.getState(); },
    get rt() { return rt; },
    teleport: (x: number, z: number, y?: number) => teleportPlayer(x, z, y),
    setHp: (uid: string, hp: number) => { const s = useGame.getState(); const m = s.mons[uid]; if (m) { m.hp = hp; if (rt.player?.mon === m) rt.player.hp = hp; useGame.setState({ mons: { ...s.mons } }); } },
    spawn: (sp: string, level: number) => { const m = makeWildMon(sp, level, "test"); useGame.getState().addMon(m); return m.uid; },
    floor: setCaveFloor,
    dive: (x: number, z: number, y: number) => teleportPlayer(x, z, y),
    activatePuzzle: (id: string, index: number) => import('./game/data/puzzles.ts').then((m) => import('./game/systems/puzzles.ts').then((p) => p.activateSwitch(m.PUZZLE_BY_ID[id], index))),
    startChallenge: (id: string) => import('./game/data/challenges.ts').then((m) => import('./game/systems/challenges.ts').then((c) => c.startChallenge(m.CHALLENGE_BY_ID[id]))),
    encounter: (id: string) => import('./game/data/legendaries.ts').then((m) => import('./game/systems/legendaries.ts').then((l) => l.tryLegendary(m.LEGENDARY_BY_ID[id]))),
    flag: (k: string) => useGame.getState().flags[k],
    kill: (e: any) => kill(e, rt.player),
  };
}
