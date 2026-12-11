export interface AiLevel {
  id: number; name: string; elo: string; desc: string;
  depth: number; timeMs: number;
  /** softmax temperature over root-move scores (centipawns); 0 = always best */
  temp: number;
  /** chance of replacing the move with a random legal move */
  random: number;
  /** if true score all root moves at a fixed depth (needed for temperature selection) */
  multi: boolean;
}

export const AI_LEVELS: AiLevel[] = [
  { id: 1, name: "Beginner", elo: "~500", desc: "Looks one move ahead and often blunders.", depth: 1, timeMs: 400, temp: 220, random: 0.3, multi: true },
  { id: 2, name: "Easy", elo: "~900", desc: "Sees simple threats, misses deeper tactics.", depth: 2, timeMs: 800, temp: 110, random: 0.1, multi: true },
  { id: 3, name: "Medium", elo: "~1300", desc: "Solid tactics up to three plies with small errors.", depth: 3, timeMs: 1500, temp: 35, random: 0, multi: true },
  { id: 4, name: "Hard", elo: "~1700", desc: "Full alpha-beta search with quiescence — rarely errs.", depth: 6, timeMs: 1600, temp: 0, random: 0, multi: false },
  { id: 5, name: "Expert", elo: "~2050", desc: "Deep iterative search with pruning and move ordering.", depth: 12, timeMs: 4000, temp: 0, random: 0, multi: false },
  { id: 6, name: "Grandmaster", elo: "~2350", desc: "Maximum-depth tournament search with relentless endgame conversion.", depth: 14, timeMs: 4800, temp: 0, random: 0, multi: false },
];

export interface GmRival {
  id: string;
  name: string;
  title: string;
  era: string;
  avatar: string;
  aiLevel: number;
  elo: string;
  style: string;
  signatureOpening: string;
  bio: string;
  quotes: {
    greeting: string;
    onCheck: string;
    onCapture: string;
    onCastle: string;
    onWin: string;
    onLose: string;
  };
}

export const GM_RIVALS: GmRival[] = [
  {
    id: "morphy",
    name: "Paul Morphy",
    title: "The Opera Prodigy",
    era: "New Orleans · 1858",
    avatar: "🎩",
    aiLevel: 2,
    elo: "~1150 Club",
    style: "Rapid Open Development",
    signatureOpening: "Italian Game & Evans Gambit",
    bio: "Master of open files, rapid piece mobilisation, and dazzling king hunts before modern theory existed.",
    quotes: {
      greeting: "Help your pieces so they may help you! Shall we open the lines?",
      onCheck: "Your monarch lacks defenders — time is of the essence!",
      onCapture: "Material yields to initiative on open diagonals.",
      onCastle: "Safety first, and now the rooks enter the opera!",
      onWin: "A clean combination! Rapid development decides again.",
      onLose: "Bravo! Even at the Paris Opera, I saw few defences so resourceful.",
    },
  },
  {
    id: "capablanca",
    name: "José Raúl Capablanca",
    title: "The Human Chess Machine",
    era: "Havana · 1921",
    avatar: "👑",
    aiLevel: 3,
    elo: "~1500 Classical",
    style: "Crystal-Clear Positional Mastery",
    signatureOpening: "Queen's Gambit & Ruy Lopez",
    bio: "Third World Champion famed for effortless harmony, prophylactic precision, and surgical rook endgames.",
    quotes: {
      greeting: "To improve at chess, one must study the endgame before everything else.",
      onCheck: "A precise check simplifies the geometry of the board.",
      onCapture: "Every exchange brings us closer to a crystal-clear endgame.",
      onCastle: "A harmonious shelter for the king.",
      onWin: "Simple positions hold the deepest truths. Well played.",
      onLose: "Impressive accuracy — you found cracks where I saw granite.",
    },
  },
  {
    id: "tal",
    name: "Mikhail Tal",
    title: "The Magician from Riga",
    era: "Riga · 1960",
    avatar: "🔥",
    aiLevel: 4,
    elo: "~1800 Tactical",
    style: "Speculative Sacrifices & Chaos",
    signatureOpening: "Sicilian Najdorf & King's Indian",
    bio: "Eighth World Champion who dragged opponents into dark forests where 2+2=5 and the path out holds room for one.",
    quotes: {
      greeting: "There are two types of sacrifices: sound ones, and mine! Let us dance.",
      onCheck: "Into the dark forest! Where will your king step now?",
      onCapture: "One less piece on the board, ten more complications!",
      onCastle: "Tucking the king away? Don't worry, my pieces know the address.",
      onWin: "Magic lives in the complications! Thank you for a thrilling battle.",
      onLose: "You walked out of the forest unscathed! Truly fearless calculation.",
    },
  },
  {
    id: "polgar",
    name: "Judit Polgár",
    title: "Queen of Attack",
    era: "Budapest · 2005",
    avatar: "⚡",
    aiLevel: 5,
    elo: "~2050 Master",
    style: "Fearless Dynamic Initiative",
    signatureOpening: "Sicilian & Vienna Attack",
    bio: "Strongest female player in history, renowned for dismantling elite World Champions with uncompromising tactical energy.",
    quotes: {
      greeting: "Initiative is everything. Show me your sharpest ideas!",
      onCheck: "Direct pressure! Every tempo counts now.",
      onCapture: "Opening lines toward the target — stay alert!",
      onCastle: "Castled and ready for a pawn storm.",
      onWin: "Dynamic energy carries the day! Ready for a rematch?",
      onLose: "Superb counterattack! Your tactical vision was razor-sharp.",
    },
  },
  {
    id: "kasparov",
    name: "Garry Kasparov",
    title: "The Beast of Baku",
    era: "Wijk aan Zee · 1999",
    avatar: "🦁",
    aiLevel: 6,
    elo: "~2300 Legend",
    style: "Deep Preparation & Total Domination",
    signatureOpening: "Grünfeld & Sicilian Scheveningen",
    bio: "Dominated world chess for twenty years through volcanic energy, deep calculation, and immortal attacking masterpieces.",
    quotes: {
      greeting: "Chess is mental torture — show me your deepest preparation!",
      onCheck: "Check! The coordination of my pieces reaches maximum power.",
      onCapture: "A concrete calculation — every square in the centre matters.",
      onCastle: "King secured. Now the middlegame storm begins.",
      onWin: "Calculation and willpower! Study the engine analysis and strike back.",
      onLose: "Magnificent! You outcalculated me at maximum depth.",
    },
  },
  {
    id: "oracle",
    name: "Oracle Infinity",
    title: "Apex Neural Arbiter",
    era: "Infinity Sanctum · 2026",
    avatar: "🌌",
    aiLevel: 6,
    elo: "~2350 Apex",
    style: "Cold Alpha-Beta Perfection",
    signatureOpening: "Universal Repertoire",
    bio: "The sovereign guardian of Chess Infinity — evaluates millions of nodes with zero emotion and relentless endgame precision.",
    quotes: {
      greeting: "Every move creates a new branch of infinity. Make yours count.",
      onCheck: "King exposure detected. Horizon narrowing.",
      onCapture: "Equilibrium shifted. Material assimilated.",
      onCastle: "King safety parameter updated.",
      onWin: "Convergence complete. Every line led here.",
      onLose: "Anomaly logged: human brilliance exceeded search horizon.",
    },
  },
];

export const rivalById = (id?: string) => GM_RIVALS.find((r) => r.id === id) ?? null;
