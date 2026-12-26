// Server-renders every UI screen with realistic state to catch render-time exceptions.
import React from "react";
import { renderToString } from "react-dom/server";
async function main() {
  const { useGame } = await import("../src/game/store");
  const S = await import("../src/ui/Screens");
  const M = await import("../src/ui/Modes");
  const C = await import("../src/ui/Codex");
  const H = await import("../src/ui/Hud");
  const { Match } = await import("../src/game/runtime");
  const st = useGame.getState();
  st.patch((s) => { s.level = 12; s.recipes = ["steam", "magma", "plasma"]; s.discovered.push("steam", "magma", "plasma"); s.history = [{ recipeId: "steam", time: Date.now() }]; s.attrPoints = 3; s.skillPoints = 4; s.unlockedPassives = ["glass_cannon"]; s.matches = [{ id: "a", time: Date.now(), mode: "Survival", arena: "ember", result: "victory", kills: 3, deaths: 1, damage: 100, xp: 50, gold: 10, duration: 100, local: true }]; });
  useGame.setState({ loaded: true, result: { config: { mode: "duel", arena: "ember", label: "x" }, outcome: "victory", kills: 3, deaths: 1, damage: 100, duration: 90, bossesDefeated: ["ignis"], discoveries: ["steam"], xp: 100, gold: 20, levelsGained: 1, newAchievements: ["first_blood"], scoreboard: [{ name: "a", team: 0, kills: 3, deaths: 1, you: true }], ratingDelta: 12 }, discoveryQueue: ["steam"] });
  const screens: [string, React.ReactElement][] = [
    ["menu", <S.MenuScreen key="1" />], ["pve", <M.PveScreen key="2" />], ["pvp", <M.PvpScreen key="3" />], ["mm", <M.MatchmakingScreen key="4" />], ["codex", <C.CodexScreen key="5" />], ["loadout", <S.LoadoutScreen key="6" />],
    ["prog", <S.ProgressionScreen key="7" />], ["char", <S.CharacterScreen key="8" />], ["shop", <S.ShopScreen key="9" />], ["profile", <S.ProfileScreen key="10" />], ["settings", <S.SettingsScreen key="11" />],
    ["results", <S.ResultsScreen key="12" />], ["rewards", <S.RewardsScreen key="13" />], ["report", <S.ReportScreen key="14" />], ["discovery", <H.DiscoveryOverlay key="15" />],
  ];
  let fail = 0;
  for (const [n, el] of screens) { try { const h = renderToString(el); console.log("OK", n, h.length); } catch (e) { fail++; console.log("FAIL", n, (e as Error).stack?.slice(0, 500)); } }
  const m = new Match({ mode: "survival", arena: "ember" });
  m.world.spawnEnemy("imp", "fire", 3, 3); m.world.update(0.016);
  try { const snap = m.snapshot(); console.log("OK hud", renderToString(<H.Hud snap={snap} />).length); snap.target = { name: "x", hp: 1, max: 2, elite: true, boss: false, statuses: ["burn"] }; snap.fusion.state = "known"; snap.fusion.name = "Steam"; renderToString(<H.Hud snap={snap} />); } catch (e) { fail++; console.log("FAIL hud", (e as Error).stack?.slice(0, 600)); }
  process.exit(fail ? 1 : 0);
}
main();
