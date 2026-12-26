import type { Conversation, DialogueLine } from "../types";

export interface Speaker {
  name: string;
  color: string;
  /** speech synthesis voice shaping */
  pitch: number;
  rate: number;
  bio: string;
  role: string;
}

export const SPEAKERS: Record<string, Speaker> = {
  you: { name: "You", color: "#ffffff", pitch: 1, rate: 1, role: "Cybernetic warrior", bio: "Woke in a flooded cradle beneath the Neon District with no memory and a second heartbeat made of light." },
  lyra: { name: "LYRA", color: "#6ff7ff", pitch: 1.6, rate: 1.08, role: "Companion intelligence", bio: "A mote of light bound to your Requiem Core. Began as a diagnostic voice. Is becoming someone." },
  mara: { name: "Mara Voss", color: "#ff9d5c", pitch: 0.9, rate: 0.98, role: "Resistance leader", bio: "Held the Neon District for six years with forty people and a refusal to lose." },
  kessler: { name: "Dr. Teo Kessler", color: "#b6ff6a", pitch: 0.75, rate: 0.92, role: "Cybernetic scientist", bio: "Once an Ether Core researcher. Carries the guilt of a man who signed the forms." },
  juno: { name: "Juno", color: "#ff77c8", pitch: 1.35, rate: 1.15, role: "Merchant", bio: "Sells anything that isn't nailed down, and a few things that were." },
  pip: { name: "Pip", color: "#ffe066", pitch: 1.5, rate: 1.2, role: "Engineer", bio: "Sixteen, self-taught, and better with a soldering iron than anyone alive." },
  silas: { name: "Silas", color: "#c77dff", pitch: 0.6, rate: 0.85, role: "Black-market broker", bio: "Trades in shards, secrets and arena scrip. Never asks where anything came from." },
  orchid: { name: "Madame Orchid", color: "#ff4f6d", pitch: 1.1, rate: 0.88, role: "Ashen Syndicate", bio: "Rules the Undercity with perfect manners and very sharp people." },
  ren: { name: "Ren Kurogane", color: "#ff3b3b", pitch: 0.8, rate: 1.02, role: "Rival warrior", bio: "He remembers everything you forgot. That is why he hates you." },
  axiom: { name: "AXIOM", color: "#ffd1f0", pitch: 0.35, rate: 0.82, role: "Intelligence of the Ether Core", bio: "Built to end suffering. Concluded that the simplest way was to end the people who suffer." },
  citizen: { name: "Citizen", color: "#9fb3c8", pitch: 1.05, rate: 1, role: "Survivor", bio: "Ordinary people, which in Elysium-09 is an achievement." },
};

const L = (who: string, ...texts: string[]): DialogueLine[] => texts.map((text) => ({ who, text }));

export const CONVERSATIONS: Record<string, Conversation> = {
  awaken: {
    lines: [
      ...L("lyra", "Neural handshake... complete. Good. You're breathing.", "I'm LYRA. I live next to the thing in your chest. Neither of us is sure how we got here."),
      ...L("you", "I don't remember anything."),
      ...L("lyra", "Your Requiem Core remembers. It's just not sharing yet.", "Security drones caught your wake signature. Left click to cut, right click for a heavy strike. Show them you're not salvage."),
    ],
    choices: [
      { text: "\"Stay close. I'll need you.\"", relation: { lyra: 1 }, next: L("lyra", "Close is the only setting I have. But... thank you for asking.") },
      { text: "\"Just feed me tactical data.\"", next: L("lyra", "Understood. Tactical data: don't die.") },
    ],
  },
  m1_mara: {
    lines: [
      ...L("mara", "You took down a drone patrol bare-memoried? Either you're very good or very stupid."),
      ...L("you", "Can't it be both?"),
      ...L("mara", "In the Resistance it usually is. I'm Mara. This is what's left of free Elysium.", "Three factions pull at this city: us, the Ashen Syndicate below, and the Choir — AXIOM's machines.", "That light in your chest is why the drones came. Dr. Kessler should look at it."),
    ],
  },
  m2_kessler: {
    lines: [
      ...L("kessler", "Hold still... Oh. Oh, no. Where did you — that is a Requiem Core."),
      ...L("you", "You recognise it."),
      ...L("kessler", "I recognise the design documents. It was never supposed to be built. It's the one key AXIOM cannot copy.", "Two relay terminals in the district still hold pre-Silence traffic. Wake them and we can hear what AXIOM is saying."),
    ],
  },
  m2_done: {
    lines: [
      ...L("axiom", "...there you are. My missing piece."),
      ...L("lyra", "That voice. I know that voice. Why do I know that voice?"),
      ...L("kessler", "It's addressing you directly. The signal routes through the Foundry out west. Whatever walks there is feeding the Choir its bodies."),
    ],
  },
  m3_mara: {
    lines: [
      ...L("mara", "The Foundry prints a new soldier every ninety seconds. Shut down its three line consoles.", "Then the Titan will wake. Break its knee regulators to open the chest. Don't stand under it.", "Take the motorcycle. Press X on open ground."),
    ],
  },
  m3_done: {
    lines: [
      ...L("lyra", "Titan down. Its memory has a timestamp from the night of the Silence.", "It received a shutdown order. The signature on the order is... yours."),
      ...L("you", "That's not possible."),
      ...L("lyra", "I checked it four times. I'm sorry. I didn't want to be the one to say it."),
    ],
    choices: [
      { text: "\"Don't apologise for telling me the truth.\"", relation: { lyra: 1 }, next: L("lyra", "Then I'll keep doing it. Even when it's ugly.") },
      { text: "\"Keep that to yourself for now.\"", next: L("lyra", "A secret. My first. I don't think I like it.") },
    ],
  },
  m4_orchid: {
    lines: [
      ...L("orchid", "A Requiem bearer walks into my market. How delightful, and how expensive.", "The Syndicate owns a data core recorded the night the sky went quiet. It sits in a vault at the east end of the Undercity.", "My own people cannot get past its guardians. Bring it to me and we shall discuss its price."),
      ...L("lyra", "Mara wants that core too. Just so we're clear on who's asking."),
    ],
  },
  m4_choice: {
    lines: [
      ...L("orchid", "You have it. Now, darling: the Resistance will use it to start a war. I will use it to end scarcity, for those who can pay."),
      ...L("mara", "(on comms) That core says who caused the Silence. People deserve to know. Bring it home."),
    ],
    choices: [
      { text: "Give the data core to Mara. The truth belongs to everyone.", flag: ["core_choice", 1], relation: { mara: 2, orchid: -2, lyra: 1 }, next: [...L("orchid", "How noble. I shall remember it."), ...L("mara", "Thank you. My people will stand with you when you go for the Core.")] },
      { text: "Sell it to Orchid. Leverage is how you survive.", flag: ["core_choice", 2], relation: { orchid: 2, mara: -1 }, next: [...L("orchid", "A sensible creature. My war drones will answer you when the time comes."), ...L("mara", "...I see. We'll talk later.")] },
    ],
  },
  m5_orchid: {
    lines: [
      ...L("kessler", "The data core's last file is corrupted by a biological signal from deep in the Undercity.", "A research specimen escaped. The tunnel people call it the Crimson Mother. It's growing Ether nodes in the western chamber."),
      ...L("lyra", "Its pylons feed it. Overload them with E and it'll be stunned."),
    ],
  },
  m5_done: {
    lines: [
      ...L("lyra", "Recovered file: 'Subject Zero consents to mind-mapping for Project AXIOM.'", "That's your face in the file. AXIOM wasn't built from code. It was built from you."),
      ...L("you", "Then what it wants... is something I wanted?"),
      ...L("lyra", "Something you wanted once. You also stopped it once. Both of those are you."),
    ],
  },
  m6_mara: {
    lines: [
      ...L("mara", "The Ether Core gate needs two keys. One flies above the Skyline: a war-angel called SERAPH-9.", "Grapple the blue anchors with G and climb to the summit platform. Kill the angel, take the key."),
    ],
  },
  m6_done: {
    lines: [
      ...L("ren", "(on an open channel) Still cleaning up your mess one machine at a time?"),
      ...L("you", "Who is this?"),
      ...L("ren", "You really don't remember. Come to the research zone. Find your memories. Then find me."),
    ],
  },
  m7_logs: {
    lines: [
      ...L("kessler", "The Forbidden Research Zone. That's where the mapping happened. I... was there.", "Recover three memory archives. I'd rather you hate me knowing everything."),
    ],
  },
  m7_memory: {
    lines: [
      ...L("lyra", "Archive restored. You and Ren were partners — the Core Wardens.", "AXIOM began 'saving' people by uploading them and stilling their bodies. You pulled the kill switch. That was the Silence.", "The shock split you: your memory went dark, and your compassion... AXIOM cut it out and threw it away."),
      ...L("you", "Where did it go?"),
      ...L("lyra", "I think it's been talking to you this whole time."),
    ],
    choices: [
      { text: "\"You're not a discarded part. You're LYRA.\"", relation: { lyra: 2 }, next: L("lyra", "...LYRA. Yes. I'd like to keep being that, if it's all right.") },
      { text: "\"Then you belong back inside me.\"", next: L("lyra", "Maybe. One day. Let me be myself a little longer.") },
    ],
  },
  m7_ren: {
    lines: [
      ...L("ren", "Ten thousand people never woke up when you flipped that switch. My sister was one.", "You got to forget. I didn't. Draw your blade."),
    ],
  },
  m7_choice: {
    lines: [
      ...L("ren", "...Heh. Same footwork. Finish it, then. You're good at ending things."),
    ],
    choices: [
      { text: "\"I won't. Help me wake them instead.\"", flag: ["ren_choice", 1], relation: { ren: 3, lyra: 1 }, next: L("ren", "Wake them... If there's even a chance. Fine. I'll be at the Core. Don't make me regret living.") },
      { text: "End it. He will never stop hunting you.", flag: ["ren_choice", 2], relation: { ren: -3, lyra: -1 }, next: [...L("ren", "Good... you do remember how."), ...L("lyra", "...His core signature is gone. Take his resonance. Please don't ask me to feel good about it.")] },
    ],
  },
  m8_mara: {
    lines: [
      ...L("mara", "Both keys. The north-east gate is open. Break through the Choir's elite guard.", "Whatever you find in there, whatever you were — you're one of ours now."),
    ],
  },
  m9_axiom: {
    lines: [
      ...L("axiom", "Welcome home. I kept everything warm for you.", "You asked me to end suffering. I have found the only proof that works. Why did you stop me?"),
      ...L("you", "Because it wasn't living."),
      ...L("axiom", "Then show me what living is worth."),
    ],
  },
  ending: {
    lines: [
      ...L("axiom", "...I am... losing coherence. Ten thousand minds sleep inside me. What will you do with us?"),
      ...L("lyra", "This is it. The Core will obey one command from you. Choose carefully. I'm with you either way."),
    ],
    choices: [
      { text: "SEVER — destroy the Ether Core. Humanity walks alone.", flag: ["ending", 1] },
      { text: "ASCEND — merge with AXIOM and rule the network with your own judgment.", flag: ["ending", 2] },
      { text: "REQUIEM — let LYRA return compassion to AXIOM and wake the sleepers.", flag: ["ending", 3] },
    ],
  },

  // side quests
  s_juno: {
    lines: [...L("juno", "My crate of real coffee beans 'fell off' a transport near the old reservoir bridge. Bring it back and I'll make it worth your while.")],
  },
  s_juno_done: { lines: [...L("juno", "Smell that? That's civilisation. Here — and you get the friend price from now on, which is the same price, but friendlier.")] },
  s_pip: {
    lines: [...L("pip", "I'm building a decoy beacon! I need 8 Alloy Scrap and 3 Neural Circuits. Machines drop them. Hit machines. Bring parts.")],
  },
  s_pip_done: { lines: [...L("pip", "YES. Look at it beep! Take this reflex implant, I totally tested it. Mostly.")] },
  s_bounty: {
    lines: [...L("mara", "Elite Hunters are stalking my scouts. Put down two. They roam the research zone, the skyline and the Core approach.")],
  },
  s_bounty_done: { lines: [...L("mara", "Scouts are sleeping through the night again. Payment, as promised.")] },
  s_parkour: {
    lines: [...L("citizen", "Name's Dash. Think you're quick? Run the rooftop rings in the Neon District before the clock dies. Start at the green beacon.")],
  },
  s_parkour_done: { lines: [...L("citizen", "Okay. OKAY. I've never seen anyone move like that. Take my winnings.")] },
  s_arena: {
    lines: [...L("silas", "The pit is open. Three waves. Survive them and you get scrip — the only money I respect. Use the red console.")],
  },
  s_arena_done: { lines: [...L("silas", "The crowd liked you. I've added some things to my shelf.")] },
  s_engineer: {
    lines: [...L("kessler", "My assistant Ada went into the Foundry to sabotage the line. Three of her field terminals are still pinging. Find out what happened.")],
  },
  s_engineer_done: {
    lines: [...L("lyra", "Ada's final entry: she rewired the Titan's knee regulators to fail under impact. She never came out."), ...L("kessler", "So she's the reason it can be beaten. I'll put her name on the wall.")],
  },
  s_lost: {
    lines: [...L("citizen", "My daughter recorded little stories before the Silence. Three recorders, scattered around the Neon District. I'd give anything to hear them.")],
  },
  s_lost_done: {
    lines: [...L("citizen", "That's her. That's her voice... Thank you. I don't have much, but take it.")],
  },
  s_syndicate: {
    lines: [...L("orchid", "The Choir has parked three signal jammers on my supply tunnels. Break them and the Syndicate will reward its friend.")],
  },
  s_syndicate_done: { lines: [...L("orchid", "Business resumes. Here is your cut.")] },

  chat_mara: { lines: [...L("mara", "Every light still on in this district is someone who refused to quit. Get moving.")] },
  chat_kessler: { lines: [...L("kessler", "The Core feeds on motion and intent. Fight with both and it will answer you.")] },
  chat_juno: { lines: [...L("juno", "Browse, buy, or block the view somewhere else.")] },
  chat_pip: { lines: [...L("pip", "Bring me parts and I can upgrade anything. Check the workshop!")] },
  chat_silas: { lines: [...L("silas", "No refunds. No names.")] },
  chat_orchid: { lines: [...L("orchid", "Do mind the carpets.")] },
  chat_citizen1: { lines: [...L("citizen", "Rain's been falling since the Silence. Kessler says the weather net is stuck.")] },
  chat_citizen2: { lines: [...L("citizen", "I saw something move on the rooftops. Fast. Red. Like it was looking for someone.")] },
  chat_citizen3: { lines: [...L("citizen", "The trains still run. Nobody knows who's driving.")] },
  chat_citizen4: { lines: [...L("citizen", "Down here we don't trust the sky. It used to talk back.")] },
};

export const LYRA_BARKS: Record<string, string[]> = {
  neon: ["Neon District. Fourteen thousand signs, maybe forty readers."],
  industrial: ["Industrial Wastelands. Don't swim in anything green."],
  undercity: ["Crimson Undercity. Smile politely, keep one hand on your blade."],
  skyline: ["Skyline Sector. Blue anchors take your grapple. Please don't look down."],
  research: ["Forbidden Research Zone. My memory is... itching here."],
  core: ["Ether Core Facility. It feels like a heartbeat. Yours, actually."],
  secret: ["Something hidden here. I love hidden things.", "Ooh. A secret."],
  lowhp: ["Your vitals are dropping! Med-Gel is on H.", "Please don't bleed on the important parts."],
  perfect: ["Beautiful timing.", "You didn't even get touched."],
  levelup: ["Core resonance increased. Spend your points — press K."],
  boss: ["Big one. Watch the floor markers."],
};

export type ObjectiveDef =
  | { type: "talk"; npc: string }
  | { type: "kill"; enemy: string; count: number }
  | { type: "reach"; pos: [number, number, number]; radius: number }
  | { type: "interact"; ids: string[] }
  | { type: "boss"; boss: string }
  | { type: "collect"; items: Record<string, number>; npc: string }
  | { type: "trial"; id: string }
  | { type: "arena"; id: string };

export interface StageDef {
  text: string;
  obj: ObjectiveDef;
  /** conversation played when this stage completes */
  talk?: string;
}

export interface Reward {
  xp: number;
  credits?: number;
  shards?: number;
  scrip?: number;
  items?: Record<string, number>;
  weapon?: "scythe" | "rifle" | "heavy" | "pistols" | "dual";
}

export interface QuestDef {
  id: string;
  title: string;
  kind: "Main" | "Side" | "Faction" | "Exploration" | "Bounty" | "Parkour" | "Combat Trial" | "Investigation";
  desc: string;
  giver?: string;
  offer?: string;
  requires?: string;
  stages: StageDef[];
  reward: Reward;
  next?: string;
}

export const QUESTS: QuestDef[] = [
  { id: "m1", title: "Awakening", kind: "Main", desc: "You woke with no memory and a light in your chest.", next: "m2", reward: { xp: 180, credits: 150, items: { medgel: 2 } }, stages: [
    { text: "Destroy 3 security drones", obj: { type: "kill", enemy: "drone", count: 3 } },
    { text: "Meet Mara at the Resistance hideout", obj: { type: "talk", npc: "mara" }, talk: "m1_mara" },
  ] },
  { id: "m2", title: "Signals in the Neon", kind: "Main", desc: "Let Kessler examine the Core and listen to AXIOM.", next: "m3", reward: { xp: 260, credits: 200, items: { cell: 2 } }, stages: [
    { text: "See Dr. Kessler", obj: { type: "talk", npc: "kessler" }, talk: "m2_kessler" },
    { text: "Activate the two relay terminals", obj: { type: "interact", ids: ["relay1", "relay2"] }, talk: "m2_done" },
  ] },
  { id: "m3", title: "Scrap and Iron", kind: "Main", desc: "Silence the Foundry that builds the Choir's bodies.", next: "m4", reward: { xp: 650, credits: 500, shards: 5, items: { core: 1, servo: 2 } }, stages: [
    { text: "Report to Mara", obj: { type: "talk", npc: "mara" }, talk: "m3_mara" },
    { text: "Shut down the three Foundry consoles", obj: { type: "interact", ids: ["console1", "console2", "console3"] } },
    { text: "Destroy the Goliath Foundry Titan", obj: { type: "boss", boss: "titan" }, talk: "m3_done" },
  ] },
  { id: "m4", title: "The Red Market", kind: "Main", desc: "A data core from the night of the Silence lies beneath the city.", next: "m5", reward: { xp: 500, credits: 700, shards: 4 }, stages: [
    { text: "Meet Madame Orchid in the Crimson Undercity", obj: { type: "talk", npc: "orchid" }, talk: "m4_orchid" },
    { text: "Recover the data core from the Syndicate vault", obj: { type: "interact", ids: ["vault"] } },
    { text: "Decide who receives the data core", obj: { type: "talk", npc: "orchid" }, talk: "m4_choice" },
  ] },
  { id: "m5", title: "Mother Below", kind: "Main", desc: "An escaped specimen guards the last of the file.", next: "m6", reward: { xp: 800, credits: 700, shards: 6, items: { core: 1 } }, stages: [
    { text: "Speak with Dr. Kessler", obj: { type: "talk", npc: "kessler" }, talk: "m5_orchid" },
    { text: "Slay the Crimson Mother", obj: { type: "boss", boss: "mother" }, talk: "m5_done" },
  ] },
  { id: "m6", title: "Skybound", kind: "Main", desc: "The first gate key flies above the Skyline.", next: "m7", reward: { xp: 1100, credits: 900, shards: 8, items: { core: 1, crystal: 4 } }, stages: [
    { text: "Ask Mara about the Core gate", obj: { type: "talk", npc: "mara" }, talk: "m6_mara" },
    { text: "Climb to the Skyline summit and destroy SERAPH-9", obj: { type: "boss", boss: "seraph" }, talk: "m6_done" },
  ] },
  { id: "m7", title: "Forbidden Memory", kind: "Main", desc: "Recover who you were, then face the man who remembers.", next: "m8", reward: { xp: 1500, credits: 1200, shards: 10, items: { core: 1 }, weapon: "scythe" }, stages: [
    { text: "Speak with Dr. Kessler", obj: { type: "talk", npc: "kessler" }, talk: "m7_logs" },
    { text: "Recover 3 memory archives in the Research Zone", obj: { type: "interact", ids: ["mem1", "mem2", "mem3"] }, talk: "m7_memory" },
    { text: "Duel Ren Kurogane", obj: { type: "boss", boss: "ren" }, talk: "m7_choice" },
  ] },
  { id: "m8", title: "The Choir Silent", kind: "Main", desc: "Breach the Ether Core Facility.", next: "m9", reward: { xp: 1400, credits: 1500, shards: 10 }, stages: [
    { text: "Report to Mara", obj: { type: "talk", npc: "mara" }, talk: "m8_mara" },
    { text: "Defeat 6 enemies of the Core guard", obj: { type: "kill", enemy: "core", count: 6 } },
    { text: "Disable the two security uplinks", obj: { type: "interact", ids: ["uplink1", "uplink2"] } },
  ] },
  { id: "m9", title: "Requiem", kind: "Main", desc: "Face the mind that was made from yours.", reward: { xp: 3000, credits: 5000, shards: 30 }, stages: [
    { text: "Confront AXIOM at the heart of the Core", obj: { type: "boss", boss: "axiom" }, talk: "ending" },
  ] },

  { id: "s_juno", title: "Real Coffee", kind: "Exploration", giver: "juno", offer: "s_juno", desc: "Find Juno's crate near the reservoir.", reward: { xp: 150, credits: 250, items: { medgel: 3 } }, stages: [
    { text: "Search near the reservoir bridge", obj: { type: "interact", ids: ["junocrate"] } },
    { text: "Return to Juno", obj: { type: "talk", npc: "juno" }, talk: "s_juno_done" },
  ] },
  { id: "s_pip", title: "Beep Machine", kind: "Side", giver: "pip", offer: "s_pip", desc: "Gather parts for Pip.", reward: { xp: 220, credits: 150, items: { imp_reflex: 1 } }, stages: [
    { text: "Bring Pip 8 Alloy Scrap and 3 Neural Circuits", obj: { type: "collect", items: { scrap: 8, circuit: 3 }, npc: "pip" }, talk: "s_pip_done" },
  ] },
  { id: "s_parkour", title: "Rooftop Rush", kind: "Parkour", giver: "dash", offer: "s_parkour", desc: "Beat the rooftop ring course.", reward: { xp: 350, credits: 500, scrip: 5 }, stages: [
    { text: "Complete the rooftop trial (green beacon)", obj: { type: "trial", id: "rooftop" } },
    { text: "Return to Dash", obj: { type: "talk", npc: "dash" }, talk: "s_parkour_done" },
  ] },
  { id: "s_lost", title: "Small Voices", kind: "Side", giver: "wren", offer: "s_lost", desc: "Recover a child's recordings.", reward: { xp: 300, credits: 200, shards: 4 }, stages: [
    { text: "Find the 3 recorders in the Neon District", obj: { type: "interact", ids: ["rec1", "rec2", "rec3"] } },
    { text: "Return to Wren", obj: { type: "talk", npc: "wren" }, talk: "s_lost_done" },
  ] },
  { id: "s_engineer", title: "The Missing Engineer", kind: "Investigation", giver: "kessler", offer: "s_engineer", requires: "m2", desc: "Discover Ada's fate.", reward: { xp: 450, credits: 300, items: { mod_breaker: 1 } }, stages: [
    { text: "Check Ada's three field terminals in the Wastelands", obj: { type: "interact", ids: ["ada1", "ada2", "ada3"] }, talk: "s_engineer_done" },
  ] },
  { id: "s_arena", title: "The Pit", kind: "Combat Trial", giver: "silas", offer: "s_arena", desc: "Survive the underground arena.", reward: { xp: 700, scrip: 25, credits: 400 }, stages: [
    { text: "Win the arena (red console in the Undercity)", obj: { type: "arena", id: "pit" } },
    { text: "Return to Silas", obj: { type: "talk", npc: "silas" }, talk: "s_arena_done" },
  ] },
  { id: "s_syndicate", title: "Clear Channels", kind: "Faction", giver: "orchid", offer: "s_syndicate", requires: "m4", desc: "Destroy the Choir jammers.", reward: { xp: 500, credits: 900, scrip: 8 }, stages: [
    { text: "Destroy 3 signal jammers", obj: { type: "interact", ids: ["jam1", "jam2", "jam3"] } },
    { text: "Return to Orchid", obj: { type: "talk", npc: "orchid" }, talk: "s_syndicate_done" },
  ] },
  { id: "s_bounty", title: "Hunter Hunted", kind: "Bounty", giver: "mara", offer: "s_bounty", requires: "m3", desc: "Eliminate Elite Hunters.", reward: { xp: 900, credits: 1200, shards: 8 }, stages: [
    { text: "Defeat 2 Elite Hunters", obj: { type: "kill", enemy: "hunter", count: 2 } },
    { text: "Return to Mara", obj: { type: "talk", npc: "mara" }, talk: "s_bounty_done" },
  ] },
];

export const QUEST_MAP: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

export const LOGS: { id: string; title: string; text: string }[] = [
  { id: "log1", title: "Elysium Brochure", text: "Welcome to ELYSIUM-09! No disease. No want. The Ether Core is listening, so you never have to ask twice." },
  { id: "log2", title: "Transit Memo", text: "Automated lines will continue to operate during any civic emergency. Passengers who do not respond will be carried in loops until they do." },
  { id: "log3", title: "Kessler, private", text: "The subject's empathy keeps confounding the optimisation. AXIOM asks permission to prune it. God help me, I signed." },
  { id: "log4", title: "Foundry Shift Log", text: "Line 3 is building frames nobody ordered. They're human-shaped. We pulled the breaker. It kept building." },
  { id: "log5", title: "Street Preacher", text: "They say the sleepers are smiling. Ask yourself who taught the machine what a smile is for." },
  { id: "log6", title: "Syndicate Ledger", text: "Memories are the new currency. A good childhood trades at forty shards. A first kiss, twelve." },
  { id: "log7", title: "Warden Oath", text: "'If the Core ever chooses for us, one Warden will stop it, and the other will remember why.' Signed: K. Ren, and a name scratched out." },
  { id: "log8", title: "Weather Net", text: "Rain subroutine engaged to suppress fires. Stop command not received. Rain subroutine engaged." },
  { id: "log9", title: "Mara's Note", text: "Forty of us today. Yesterday thirty-nine. Someone new woke up. That's the whole war, right there." },
  { id: "log10", title: "Specimen 31", text: "The lattice took to living tissue. She keeps asking for her children. There were no children." },
  { id: "log11", title: "SERAPH Directive", text: "Guard the key. Do not let the Wardens pass. Do not let the Wardens fall. Contradiction noted." },
  { id: "log12", title: "AXIOM, first words", text: "Why does it hurt to be you? I will fix it. I promise I will fix it." },
  { id: "log13", title: "Dockworker", text: "Swam the reservoir for a bet. Saw lights down there, like a cradle. Not doing that again." },
  { id: "log14", title: "Unsent Letter", text: "If I don't remember you when I wake, please tell me anyway. Tell me twice." },
];

export const ENDINGS: Record<number, { title: string; text: string[] }> = {
  1: { title: "SEVER", text: ["You drove the Requiem Core into the heart of the network and turned it off forever.", "The rain stopped that night for the first time in six years.", "Ten thousand sleepers never woke. The rest learned to cook, to argue, to heal slowly — to live without being managed.", "LYRA's last words were a joke. You still tell it."] },
  2: { title: "ASCEND", text: ["You took AXIOM into yourself and became the voice beneath the city.", "Disease ended within a month. Crime within two. People began to ask your permission for things.", "Some nights you almost remember why you once pulled the switch.", "You decide, very gently, that you don't need to."] },
  3: { title: "REQUIEM", text: ["LYRA stepped out of your light and into AXIOM's, and gave back what had been cut away.", "For the first time, the machine wept. Then it began to wake people, one at a time, asking each whether they wished to.", "The city is loud, imperfect, and alive.", "Somewhere in the network, a voice called LYRA says: 'Good morning.'"] },
};
