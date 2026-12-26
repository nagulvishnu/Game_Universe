import { QUESTS, NPCS, LORE, ENDINGS, type Npc, type Step, type EndingId } from "../data/story";
import { ITEMS } from "../data/items";
import { POIS, poi, REGIONS, REGION_IDS } from "../data/world";
import { addItem, countItem, respecAttrs, respecSkills, respecCost } from "../state/character";
import { useStore, toast, banner, type Dialog } from "../state/store";
import { audio } from "./audio";
import type { Game } from "./game";

export function say(speaker: string, role: string, text: string, options: Dialog["options"]) {
  useStore.setState({ dialog: { speaker, role, text, options }, panel: null });
}
export const closeDialog = () => useStore.setState({ dialog: null });

export class Quests {
  constructor(private g: Game) {}
  step(id: string): Step | null {
    const st = this.g.char.quests.active[id];
    return st ? QUESTS[id].steps[st.step] || null : null;
  }
  start(id: string) {
    const c = this.g.char;
    if (c.quests.active[id] || c.quests.done.includes(id)) return;
    c.quests.active[id] = { step: 0, count: 0 };
    if (QUESTS[id].kind === "main" || !c.quests.active[c.quests.tracked]) c.quests.tracked = id;
    banner(QUESTS[id].name, QUESTS[id].chapter || "New quest");
    audio.sfx("quest");
    this.autoCheck(id);
  }
  private autoCheck(id: string) {
    const c = this.g.char, st = c.quests.active[id], s = this.step(id);
    if (!st || !s) return;
    if ((s.type === "boss" && c.bosses[s.target]) || (s.type === "temple" && c.temples.includes(s.target))) this.advance(id);
    else if (s.type === "collect") { st.count = Math.min(s.count || 1, countItem(c, s.target)); if (st.count >= (s.count || 1)) this.advance(id); }
  }
  event(type: Step["type"], target: string, amount = 1) {
    for (const id of Object.keys(this.g.char.quests.active)) {
      const st = this.g.char.quests.active[id], s = this.step(id);
      if (!st || !s || s.type !== type || s.target !== target) continue;
      st.count = type === "collect" ? countItem(this.g.char, target) : st.count + amount;
      if (st.count >= (s.count || 1)) this.advance(id);
    }
  }
  advance(id: string) {
    const c = this.g.char, st = c.quests.active[id];
    st.step++; st.count = 0;
    const q = QUESTS[id];
    if (st.step < q.steps.length) {
      toast(`▸ ${q.steps[st.step].text}`, "#ffe9a0"); audio.sfx("pickup");
      this.autoCheck(id);
      return;
    }
    delete c.quests.active[id];
    c.quests.done.push(id);
    c.gold += q.gold; c.skillPts += q.sp || 0;
    for (const [it, n] of q.items || []) { addItem(c, it, n); toast(`Received ${n}× ${ITEMS[it].name}`); }
    this.g.grantXp(q.xp);
    banner("Quest complete", `${q.name} — ${q.xp} EXP · ${q.gold} gold${q.sp ? ` · ${q.sp} SP` : ""}`);
    audio.sfx("quest");
    if (c.quests.tracked === id) c.quests.tracked = q.next || Object.keys(c.quests.active)[0] || "";
    if (q.next) this.start(q.next);
    this.g.autosave();
  }
  /** World position of the tracked objective, for compass, minimap and map markers. */
  marker(): { x: number; z: number } | null {
    const c = this.g.char, id = c.quests.tracked, s = this.step(id);
    if (!s || this.g.char.freeRoam) return null;
    if (s.type === "talk") { const n = NPCS.find((x) => x.id === s.target); if (!n) return null; const v = poi(n.village); return { x: v.x + n.dx, z: v.z + n.dz }; }
    if (s.type === "boss") { const p = POIS.find((x) => x.data === s.target && (x.type === "boss" || x.type === "secret")); return p || null; }
    if (s.type === "kill") {
      const near = this.g.actors.find((a) => a.alive && a.def.id === s.target);
      if (near) return { x: near.pos.x, z: near.pos.z };
      const r = REGION_IDS.map((k) => REGIONS[k]).find((r) => r.creatures.includes(s.target) || (s.target === "blightwolf" && r.id === "verdant"));
      return r ? { x: r.x + 60, z: r.z - 60 } : null;
    }
    if (s.type === "collect" || s.type === "action") return null;
    return poi(s.target) || null;
  }

  progressedTo(main: string) {
    const c = this.g.char;
    return c.quests.done.includes(main) || !!c.quests.active[main];
  }

  talk(npc: Npc) {
    const g = this.g, c = g.char;
    const options: Dialog["options"] = [];
    let text = npc.lines[Math.floor(Math.random() * npc.lines.length)];
    const pending = Object.keys(c.quests.active).find((id) => { const s = this.step(id); return s?.type === "talk" && s.target === npc.id; });
    const collect = Object.keys(c.quests.active).find((id) => QUESTS[id].giver === npc.id && this.step(id)?.type === "collect");
    if (collect) this.event("collect", this.step(collect)!.target, 0);
    if (pending) {
      const q = QUESTS[pending];
      text = npc.lines[0] + `\n\n(${q.name})`;
      options.push({ label: "✦ Continue the story", action: () => { closeDialog(); this.event("talk", npc.id); useStore.getState().bump(); } });
    }
    if (npc.choices && this.progressedTo(npc.choices.minMain) && !npc.choices.options.some((o) => o.flag && c.flags.includes(o.flag))) {
      const ch = npc.choices;
      options.push({ label: "❖ " + ch.prompt, action: () => say(npc.name, npc.role, ch.prompt, ch.options.map((o) => ({ label: o.text, action: () => { if (o.flag) c.flags.push(o.flag); say(npc.name, npc.role, o.reply, [{ label: "Continue", action: () => { closeDialog(); if (pending) this.event("talk", npc.id); g.autosave(); } }]); } }))) });
    }
    for (const qid of npc.quest || []) {
      const q = QUESTS[qid];
      if (!c.quests.active[qid] && !c.quests.done.includes(qid)) options.push({ label: `❗ ${q.name} (Lv ${q.level})`, action: () => say(npc.name, npc.role, q.desc + "\n\nRewards: " + `${q.xp} EXP, ${q.gold} gold`, [{ label: "Accept", action: () => { closeDialog(); this.start(qid); c.quests.tracked = qid; useStore.getState().bump(); } }, { label: "Not now", action: closeDialog }]) });
    }
    if (npc.shop) options.push({ label: "🛒 Trade", action: () => { closeDialog(); g.openPanel("shop", npc.shop!); } });
    if (npc.service === "smith") options.push({ label: "⚒️ Forge, upgrade & enchant", action: () => { closeDialog(); g.openPanel("crafting", "forge"); } });
    if (npc.service === "inn") {
      options.push({ label: "🛏️ Rest until morning (heal, save, set checkpoint)", action: () => { closeDialog(); g.rest(); } });
      options.push({ label: "📦 Storage, loadouts & cooking", action: () => { closeDialog(); g.openPanel("inn"); } });
      const cost = respecCost(c);
      options.push({ label: `♻️ Respec attributes & skills (${cost} gold)`, action: () => { if (c.gold < cost) { toast("Not enough gold.", "#ff9090"); return; } c.gold -= cost; respecAttrs(c); respecSkills(c); g.player.recompute(); toast("Your points have been returned."); closeDialog(); useStore.getState().bump(); } });
    }
    if (npc.service === "board") options.push({ label: "📜 Quest board", action: () => this.board(npc.village) });
    if (npc.service === "guild") options.push({ label: "🏹 Hunter Guild: legendary hunts", action: () => { closeDialog(); g.openPanel("modes", "hunts"); } });
    options.push({ label: "Farewell", action: closeDialog });
    say(npc.name, npc.role, text, options);
  }

  board(village: string) {
    const c = this.g.char;
    const open = Object.values(QUESTS).filter((q) => q.kind !== "main" && !c.quests.active[q.id] && !c.quests.done.includes(q.id));
    say("Quest Board", village.replace("v_", "").toUpperCase(), open.length ? "Notices flutter in the wind." : "No new notices. You've answered them all.", [
      ...open.slice(0, 6).map((q) => ({ label: `${q.name} — Lv ${q.level} · ${q.gold}g`, action: () => { closeDialog(); this.start(q.id); c.quests.tracked = q.id; useStore.getState().bump(); } })),
      { label: "🏹 Legendary hunts", action: () => { closeDialog(); this.g.openPanel("modes", "hunts"); } },
      { label: "Leave", action: closeDialog },
    ]);
  }

  lore(id: string) {
    const c = this.g.char, l = LORE[id];
    if (!l) return;
    const first = !c.lore.includes(id);
    if (first) { c.lore.push(id); this.g.grantXp(120); }
    say(l.title, first ? "Lore discovered (+120 EXP)" : "Lore", l.text, [{ label: "Close", action: closeDialog }]);
  }

  finalChoice() {
    const g = this.g, c = g.char;
    const end = (id: EndingId) => () => {
      closeDialog(); c.ending = id;
      this.event("use", "s_abyss");
      audio.sfx("quest");
      useStore.setState({ result: { win: true, title: "Ending — " + ENDINGS[id].name, lines: [ENDINGS[id].text, "", `Level ${c.level} · ${c.stats.kills} foes felled · ${Object.keys(c.bosses).length} bosses defeated · ${c.temples.length}/7 temples`, "The world remains open. Keep exploring, or try another ending on a new journey."], buttons: [{ label: "Continue exploring", action: () => useStore.setState({ result: null }) }] } });
      g.autosave();
    };
    const canDestroy = c.temples.length >= 5 && (c.flags.includes("vow_protect") || c.flags.includes("vow_truth"));
    const canHarmony = c.flags.includes("vesper_ally") && c.flags.includes("woke_city") && (!!c.bosses.sealkeeper || c.quests.done.includes("q_vesper"));
    say("The Last Seal", "The fate of the eight forces", "The Devourer lies broken but not ended. The eighth seal waits for your hand.", [
      { label: "Renew the seals with your own name (The Long Watch)", action: end("reseal") },
      { label: canDestroy ? "Destroy the hunger with the eight forces (Dawn Unbound)" : "🔒 Dawn Unbound — restore 5 temples and keep a true vow", action: canDestroy ? end("destroy") : () => audio.sfx("error") },
      { label: "Take the hunger into yourself (The New Eclipse)", action: end("consume") },
      { label: canHarmony ? "Share the burden among many (Eight Voices)" : "🔒 Eight Voices — ally with Vesper, wake the city, honour your oaths", action: canHarmony ? end("harmony") : () => audio.sfx("error") },
    ]);
  }
}

