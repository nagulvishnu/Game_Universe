export type Difficulty = 'ghost' | 'normal' | 'nightmare';

export interface EscapeStats {
  escapes: number;
  bestTimeSec: number | null;
  bestDays: number | null;
  nightmareCleared: boolean;
  runsPlayed: number;
}

const STORAGE_KEY = 'grannys_house_records_v2';

const DEFAULT_STATS: EscapeStats = {
  escapes: 0,
  bestTimeSec: null,
  bestDays: null,
  nightmareCleared: false,
  runsPlayed: 0,
};

export function loadEscapeStats(): EscapeStats {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_STATS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw) as Partial<EscapeStats>;
    return {
      escapes: typeof parsed.escapes === 'number' ? parsed.escapes : 0,
      bestTimeSec: typeof parsed.bestTimeSec === 'number' ? parsed.bestTimeSec : null,
      bestDays: typeof parsed.bestDays === 'number' ? parsed.bestDays : null,
      nightmareCleared: Boolean(parsed.nightmareCleared),
      runsPlayed: typeof parsed.runsPlayed === 'number' ? parsed.runsPlayed : 0,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveEscapeStats(stats: EscapeStats): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota errors
  }
}

export function recordRunStart(): EscapeStats {
  const cur = loadEscapeStats();
  const next = { ...cur, runsPlayed: cur.runsPlayed + 1 };
  saveEscapeStats(next);
  return next;
}

export function recordEscape(timeSec: number, daysUsed: number, difficulty: Difficulty): EscapeStats {
  const cur = loadEscapeStats();
  const next: EscapeStats = {
    escapes: cur.escapes + 1,
    bestTimeSec: cur.bestTimeSec === null ? timeSec : Math.min(cur.bestTimeSec, timeSec),
    bestDays: cur.bestDays === null ? daysUsed : Math.min(cur.bestDays, daysUsed),
    nightmareCleared: cur.nightmareCleared || difficulty === 'nightmare',
    runsPlayed: Math.max(1, cur.runsPlayed),
  };
  saveEscapeStats(next);
  return next;
}
