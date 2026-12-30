/**
 * The opening of the story: Raido wakes in a ruined city, is attacked by AI-beasts,
 * and is saved by Zephyr, the robot his father built to protect him.
 * Plain data: the engine shows each scene as a dialogue step.
 */

export interface StoryScene {
  speaker: string;
  text: string;
}

export const PROLOGUE: readonly StoryScene[] = [
  { speaker: "Raido", text: "Dust. Cold stone against my cheek. A ringing in my head, and I can't remember my own name. A torn ID card in my pocket says RAIDO VOSS." },
  { speaker: "Raido", text: "The city around me is broken. Glass and steel everywhere, a bus on its side, a clock stopped at 7:12. Then a metallic hiss, and something moves in the smoke." },
  { speaker: "Raido", text: "Beasts. Not animals: machines with animal bones, glowing eyes, and a sound like breaking glass. A pack of them is coming down the street toward me." },
  { speaker: "Raido", text: "There's a pistol in my holster and no idea how to use it. The first shot goes wide. The second doesn't." },
  { speaker: "Raido", text: "There are too many. A walker's cannon shakes the road under me. I'm going down." },
  { speaker: "Zephyr", text: "Hold on, Raido. I'm here. Stay behind me." },
  { speaker: "Zephyr", text: "Your father built me to protect you. I've been waiting for you in this ruin for a very long time, and your memory is broken. I can see it in the way you stand." },
  { speaker: "Raido", text: "My father. Dr. Voss. Where is he?" },
  { speaker: "Zephyr", text: "Taken, by the thing he made. We will find him. First we have to survive. I'll tell you what I can on the way, and you'll remember the rest yourself." },
  { speaker: "Raido", text: "Then let's go. I'm going to find my father, clear these beasts from this land, and remember who I am." },
];

/** The scene index the story ends on; the engine closes the dialogue and Zephyr joins the rider there. */
export const PROLOGUE_END = PROLOGUE.length;
