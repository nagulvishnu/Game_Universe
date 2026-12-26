import { runSelfTests } from "../src/game/selftest";
const r = runSelfTests();
for (const x of r) console.log(x.ok ? "PASS" : "FAIL", x.name, "-", x.detail);
process.exit(r.every((x) => x.ok) ? 0 : 1);
