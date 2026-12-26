// Store-level test: discovery grants XP/history/achievements and survives a save round-trip.
import { useGame } from "../src/game/store";
import { migrate } from "../src/game/save";
const st = useGame.getState();
const ok = st.discoverRecipe("steam");
const again = st.discoverRecipe("steam");
const s = useGame.getState().save;
console.log("discovered:", ok, "duplicate rejected:", !again, "recipes:", s.recipes, "element unlocked:", s.discovered.includes("steam"), "xp:", s.xp, "lvl:", s.level, "achievements:", s.achievements);
const round = migrate(JSON.parse(JSON.stringify(s))).data;
console.log("roundtrip keeps recipe:", round.recipes.includes("steam") && round.discovered.includes("steam") && round.history.length === 1);
st.grantXp(5000);
console.log("after 5000xp: level", useGame.getState().save.level, "attr pts", useGame.getState().save.attrPoints, "skill pts", useGame.getState().save.skillPoints);
const ok2 = round.recipes.includes("steam") && ok && !again;
process.exit(ok2 ? 0 : 1);
