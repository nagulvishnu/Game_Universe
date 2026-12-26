import { ALL_QUESTS, MAIN_QUESTS, SIDE_QUESTS, QUEST_BY_ID, type QuestDef, type Step } from '../data/story';
import { NPCS, OBJECTS } from '../data/world';
import { BOSSES } from '../data/bosses';
import type { DialogueLine, Profile } from '../types';
import { addItem, addXp, grant } from './progression';
import { ITEMS } from '../data/items';

export interface QuestHooks {
  toast(text: string, tone?: 'info' | 'good' | 'bad'): void;
  banner(title: string, sub: string): void;
  talk(lines: DialogueLine[], done?: () => void): void;
  levelUp(n: number): void;
  changed(): void;
}

export class Quests {
  private p: Profile;
  private h: QuestHooks;
  constructor(p: Profile, h: QuestHooks) { this.p = p; this.h = h; }

  state(id: string) { return this.p.quests[id]; }
  active(id: string) { const s = this.state(id); return !!s && !s.done; }
  step(id: string): Step | null {
    const s = this.state(id);
    return s && !s.done ? QUEST_BY_ID[id].steps[s.step] : null;
  }
  activeList() { return ALL_QUESTS.filter((q) => this.active(q.id)); }
  mainActive() { return MAIN_QUESTS.find((q) => this.active(q.id)) ?? null; }

  available(q: QuestDef) {
    if (this.state(q.id)) return false;
    if (q.requires && !this.state(q.requires)?.done && !(q.requires === 'prologue' && this.state('prologue'))) return false;
    return true;
  }

  start(id: string) {
    if (this.state(id)) return;
    this.p.quests[id] = { step: 0, count: 0, done: false };
    if (!this.p.tracked || this.p.quests[this.p.tracked]?.done || QUEST_BY_ID[id].main) this.p.tracked = id;
    this.h.toast(`New quest: ${QUEST_BY_ID[id].name}`, 'good');
    this.autoComplete(id);
    this.h.changed();
  }

  /** Steps already satisfied (boss dead, record read) complete immediately. */
  private autoComplete(id: string) {
    const st = this.step(id);
    if (!st) return;
    if (st.type === 'boss' && this.p.bosses.includes(st.boss)) this.advance(id);
    else if (st.type === 'interact' && (this.p.records.includes(st.obj) || (st.obj.startsWith('chest') && this.p.opened.includes(st.obj)))) this.advance(id);
  }

  advance(id: string) {
    const s = this.state(id);
    if (!s || s.done) return;
    const q = QUEST_BY_ID[id];
    s.step++;
    s.count = 0;
    if (s.step >= q.steps.length) this.complete(q);
    else {
      this.h.toast(`Objective: ${q.steps[s.step].text}`);
      this.autoComplete(id);
    }
    this.h.changed();
  }

  private complete(q: QuestDef) {
    const s = this.p.quests[q.id];
    s.done = true;
    const r = q.reward;
    const lines = [`+${r.xp} XP`, `+${r.gold} gold`];
    this.p.gold += r.gold;
    r.items?.forEach(([i, n]) => lines.push(grant(this.p, i, n)));
    if (r.weapon && !this.p.weapons[r.weapon].owned) { this.p.weapons[r.weapon].owned = true; lines.push(`Weapon unlocked: ${r.weapon}`); }
    if (r.element && !this.p.elements.includes(r.element)) { this.p.elements.push(r.element); lines.push(`Element awakened: ${r.element}`); }
    if (r.flag) this.p.flags[r.flag] = true;
    const lv = addXp(this.p, r.xp);
    this.h.banner(`Quest Complete`, q.name);
    this.h.toast(lines.join(' · '), 'good');
    if (lv) this.h.levelUp(lv);
    if (q.main) {
      const next = MAIN_QUESTS[MAIN_QUESTS.findIndex((m) => m.id === q.id) + 1];
      if (next) this.start(next.id);
    }
    if (this.p.tracked === q.id) this.p.tracked = this.mainActive()?.id ?? this.activeList()[0]?.id ?? '';
  }

  private each(fn: (q: QuestDef, st: Step) => void) {
    for (const q of this.activeList()) {
      const st = this.step(q.id);
      if (st) fn(q, st);
    }
  }

  onKill(creature: string) {
    this.each((q, st) => {
      if (st.type !== 'kill' || st.target !== creature) return;
      const s = this.p.quests[q.id];
      s.count++;
      if (s.count >= st.count) this.advance(q.id);
      else this.h.changed();
    });
  }

  onBoss(boss: string) {
    this.each((q, st) => { if (st.type === 'boss' && st.boss === boss) this.advance(q.id); });
  }

  /** Returns true when a quest consumed the interaction. */
  onInteract(obj: string): boolean {
    let used = false;
    this.each((q, st) => {
      if (used || st.type !== 'interact' || st.obj !== obj) return;
      used = true;
      if (st.dialogue) this.h.talk(st.dialogue, () => this.advance(q.id));
      else this.advance(q.id);
    });
    return used;
  }

  onReach(x: number, z: number) {
    this.each((q, st) => { if (st.type === 'reach' && Math.hypot(x - st.x, z - st.z) < 10) this.advance(q.id); });
  }

  npcMarker(npc: string): '!' | '?' | null {
    for (const q of this.activeList()) {
      const st = this.step(q.id)!;
      if (st.type === 'talk' && st.npc === npc) return '?';
      if (st.type === 'collect' && st.npc === npc && (this.p.inv[st.item] ?? 0) >= st.count) return '?';
    }
    return SIDE_QUESTS.some((q) => q.giver === npc && this.available(q)) ? '!' : null;
  }

  /** Talk to an NPC. Returns true if a quest dialogue played. */
  onTalk(npc: string, after: () => void): boolean {
    for (const q of this.activeList()) {
      const st = this.step(q.id)!;
      if (st.type === 'talk' && st.npc === npc) {
        this.h.talk(st.dialogue, () => {
          if (q.id === 'ch5' && !this.p.skills.includes('a2')) {
            this.p.skills.push('a2');
            this.h.toast('Aurel teaches you Double Jump.', 'good');
          }
          this.advance(q.id);
          after();
        });
        return true;
      }
      if (st.type === 'collect' && st.npc === npc) {
        const have = this.p.inv[st.item] ?? 0;
        if (have >= st.count) {
          addItem(this.p, st.item, -st.count);
          this.h.talk(st.dialogue, () => { this.advance(q.id); after(); });
        } else this.h.talk([{ who: NPCS.find((n) => n.id === npc)!.name, text: `Still waiting on ${ITEMS[st.item].name}: ${have}/${st.count}.` }], after);
        return true;
      }
    }
    const offer = SIDE_QUESTS.find((q) => q.giver === npc && this.available(q));
    if (offer) {
      const n = NPCS.find((x) => x.id === npc)!;
      this.h.talk([{ who: n.name, text: offer.summary, choices: [
        { text: `Accept "${offer.name}"`, reply: 'Thank you. I will be here.', flag: `accept:${offer.id}` },
        { text: 'Not now.', reply: 'When you can, then.' },
      ] }], () => {
        if (this.p.flags[`accept:${offer.id}`]) this.start(offer.id);
        after();
      });
      return true;
    }
    return false;
  }

  /** Where the tracked objective is, for compass / map markers. */
  target(id = this.p.tracked): { x: number; z: number } | null {
    const st = this.step(id);
    if (!st) return null;
    if (st.type === 'talk' || st.type === 'collect') { const n = NPCS.find((x) => x.id === st.npc); return n ? { x: n.x, z: n.z } : null; }
    if (st.type === 'interact') { const o = OBJECTS.find((x) => x.id === st.obj); return o ? { x: o.x, z: o.z } : null; }
    if (st.type === 'boss') return { x: BOSSES[st.boss].arena[0], z: BOSSES[st.boss].arena[1] };
    if (st.type === 'reach') return { x: st.x, z: st.z };
    return null;
  }

  progress(id: string) {
    const st = this.step(id);
    if (!st) return '';
    if (st.type === 'kill') return `${this.p.quests[id].count}/${st.count}`;
    if (st.type === 'collect') return `${Math.min(st.count, this.p.inv[st.item] ?? 0)}/${st.count}`;
    return '';
  }
}
