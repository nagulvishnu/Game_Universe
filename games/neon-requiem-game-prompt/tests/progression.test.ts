import { describe, expect, it } from "vitest";
import * as P from "../src/game/core/progression";
import { makeEnvelope, openEnvelope, sanitizeSave } from "../src/game/core/save";
import { ITEMS, RECIPES, SHOPS } from "../src/game/data/items";
import { CONVERSATIONS, LOGS, QUESTS, QUEST_MAP } from "../src/game/data/story";
import { INTERACTS, NPCS, TRIALS } from "../src/game/data/world";

describe("progression", () => {
  it("levels up and grants points", () => {
    const s = P.newSave();
    expect(P.grantXp(s, P.xpForLevel(1) + P.xpForLevel(2))).toBe(2);
    expect(s.level).toBe(3);
    expect(s.attrPoints).toBe(6);
    const before = P.computeStats(s).maxHealth;
    P.spendAttribute(s, "health");
    expect(P.computeStats(s).maxHealth).toBe(before + 20);
  });

  it("enforces skill prerequisites", () => {
    const s = P.newSave();
    s.skillPoints = 5;
    expect(P.learnSkill(s, "mo_dash")).toBe(false);
    expect(P.learnSkill(s, "mo_double")).toBe(true);
    expect(P.learnSkill(s, "mo_dash")).toBe(true);
  });

  it("never spends what you do not have", () => {
    const s = P.newSave();
    s.currency.credits = 0;
    expect(P.buy(s, "juno", 0)).toBe(false);
    s.currency.credits = 1000;
    expect(P.buy(s, "juno", 0)).toBe(true);
    expect(s.inventory.medgel).toBe(4);
    expect(P.upgradeWeapon(s, "katana")).toBe(false);
    s.inventory.scrap = 6;
    expect(P.upgradeWeapon(s, "katana")).toBe(true);
    expect(s.inventory.scrap).toBeUndefined();
  });
});

describe("quests", () => {
  it("can complete the whole main story", () => {
    const s = P.newSave();
    for (let guard = 0; guard < 100 && !s.quests.m9?.done; guard++) {
      const q = QUESTS.find((x) => x.kind === "Main" && s.quests[x.id] && !s.quests[x.id].done)!;
      const o = q.stages[s.quests[q.id].stage].obj;
      if (o.type === "kill") for (let i = 0; i < o.count; i++) P.signalQuests(s, { type: "kill", enemy: o.enemy, district: o.enemy });
      else if (o.type === "talk") P.signalQuests(s, { type: "talk", npc: o.npc });
      else if (o.type === "interact") for (const id of o.ids) P.signalQuests(s, { type: "interact", id });
      else if (o.type === "boss") P.signalQuests(s, { type: "boss", boss: o.boss });
      else throw new Error(`unexpected main objective ${o.type}`);
    }
    expect(s.quests.m9.done).toBe(true);
    expect(s.weapons).toContain("scythe");
  });

  it("credits work done before the objective was active", () => {
    const s = P.newSave();
    s.opened.push("relay1", "relay2");
    s.quests.m2 = { stage: 0, count: 0, done: false, seen: [] };
    P.signalQuests(s, { type: "talk", npc: "kessler" });
    expect(s.quests.m2.done).toBe(true);
  });
});

describe("early pickups", () => {
  it("do not softlock a quest accepted afterwards", () => {
    const s = P.newSave();
    s.opened.push("junocrate");
    P.startQuest(s, "s_juno");
    expect(s.quests.s_juno.stage).toBe(1);
  });
});

describe("content integrity", () => {
  it("references only things that exist", () => {
    const interactIds = new Set(INTERACTS.map((i) => i.id));
    const npcIds = new Set(NPCS.map((n) => n.id));
    for (const q of QUESTS) {
      if (q.giver) expect(npcIds).toContain(q.giver);
      if (q.offer) expect(CONVERSATIONS[q.offer]).toBeDefined();
      if (q.next) expect(QUEST_MAP[q.next]).toBeDefined();
      for (const st of q.stages) {
        if (st.talk) expect(CONVERSATIONS[st.talk]).toBeDefined();
        if (st.obj.type === "interact") st.obj.ids.forEach((id) => expect(interactIds).toContain(id));
        if (st.obj.type === "talk") expect(npcIds).toContain(st.obj.npc);
        if (st.obj.type === "trial") expect(TRIALS[st.obj.id]).toBeDefined();
      }
    }
    for (const r of RECIPES) expect(ITEMS[r.out]).toBeDefined();
    for (const shop of Object.values(SHOPS)) for (const e of shop.stock) if (e.item) expect(ITEMS[e.item]).toBeDefined();
    for (const l of LOGS) expect(INTERACTS.some((i) => i.logId === l.id)).toBe(true);
  });
});

describe("saves", () => {
  it("round-trips through a checksummed envelope", () => {
    const s = P.newSave("Rin");
    s.level = 7;
    expect(openEnvelope(makeEnvelope(s))?.data).toEqual(s);
  });

  it("rejects tampering and garbage", () => {
    const text = makeEnvelope(P.newSave()).replace('"level":1', '"level":30');
    expect(openEnvelope(text)).toBeNull();
    expect(openEnvelope("{nope")).toBeNull();
    expect(sanitizeSave({ hello: 1 })).toBeNull();
  });

  it("repairs invalid fields", () => {
    const s = sanitizeSave({ version: 1, level: 999, weapons: ["laser"], currency: { credits: -5 }, inventory: { bogus: 4, medgel: 2 } })!;
    expect(s.level).toBe(40);
    expect(s.weapons).toEqual(["katana"]);
    expect(s.currency.credits).toBe(0);
    expect(s.inventory).toEqual({ medgel: 2 });
  });
});
