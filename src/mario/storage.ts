import type { Difficulty, Topic } from './questions.ts';
import type { GameMode, PairVariant } from './rounds.ts';
import { syncLifetime, reportProgressStorageProblem } from './lifetimeProgress.ts';

const PROFILE_KEY = 'mariotrivia_profile_v1';
const RESULTS_KEY = 'mariotrivia_results_v1';
const CHAMPIONSHIPS_KEY = 'mariotrivia_championships_v1';
const pendingResults = new Map<string, QuizResult>();
const pendingChampionships = new Map<string, ChampionshipResult>();
export const pendingScoreStorageProblem = () => pendingResults.size > 0 || pendingChampionships.size > 0;

export type ChampionshipResult = {
  championshipRules?: import('./championship.ts').ChampionshipRules;
  scoringVersion?: string;
  scoreConfiguration?: string;
  id: string;
  player: string;
  topic: Topic | 'mixed';
  difficulty: Difficulty;
  size: 'super-quick' | 'quick' | 'standard' | 'epic';
  games: { mode: GameMode; variant?: PairVariant; correct: number; total: number; points: number }[];
  points: number;
  format?: 'solo' | 'two-player' | 'computer';
  opponent?: string;
  opponentGames?: { mode: GameMode; variant?: PairVariant; correct: number; total: number; points: number }[];
  opponentPoints?: number;
  completedAt: string;
};

export type QuizResult = {
  scoringVersion?: string;
  scoreConfiguration?: string;
  championshipLeg?: boolean;
  id: string;
  mode?: GameMode;
  variant?: PairVariant;
  player: string;
  topic: Topic | 'mixed';
  difficulty: Difficulty;
  correct: number;
  total: number;
  points?: number;
  bestStreak?: number;
  opponent?: string;
  opponentCorrect?: number;
  opponentPoints?: number;
  opponentBestStreak?: number;
  opponentElapsedMs?: number;
  format?: 'solo' | 'two-player' | 'computer';
  elapsedMs: number;
  completedAt: string;
};

export function getPlayer(): string {
  try { return localStorage.getItem(PROFILE_KEY) || ''; } catch { return ''; }
}

export function savePlayer(name: string): void {
  try { localStorage.setItem(PROFILE_KEY, name.trim().slice(0, 24)); }
  catch { reportProgressStorageProblem(); }
}

export function getResults(): QuizResult[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RESULTS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value): value is QuizResult => Boolean(value && typeof value === 'object' && 'id' in value && 'correct' in value)) : [];
  } catch { return []; }
}

export function saveResult(result: QuizResult): void {
  const existing = getResults();
  const lifetime = syncLifetime(existing);
  if (lifetime.some(item => item.id === result.id) && !pendingResults.has(result.id)) return;
  syncLifetime([...existing, result]);
  if (!pendingResults.has(result.id)) pendingResults.set(result.id, result);
  retryPendingResults();
}

function readForWrite<T>(key: string, read: () => T[]): T[] {
  const raw = localStorage.getItem(key);
  const parsed: unknown = raw === null ? [] : JSON.parse(raw);
  const existing = read();
  if (!Array.isArray(parsed) || parsed.length !== existing.length) throw new Error('Stored scores need recovery');
  return existing;
}

export function retryPendingResults(): boolean {
  let saved = false;
  if (pendingResults.size) {
    try {
      const existing = readForWrite(RESULTS_KEY, getResults);
      const updated = [...pendingResults.values()].filter(result => !existing.some(item => item.id === result.id)).reverse().concat(existing);
      localStorage.setItem(RESULTS_KEY, JSON.stringify(updated));
      pendingResults.clear();
      saved = true;
    } catch { /* The pending queue keeps the storage warning active. */ }
  }
  if (pendingChampionships.size) {
    try {
      const existing = readForWrite(CHAMPIONSHIPS_KEY, getChampionshipResults);
      const updated = [...pendingChampionships.values()].filter(result => !existing.some(item => item.id === result.id)).reverse().concat(existing);
      localStorage.setItem(CHAMPIONSHIPS_KEY, JSON.stringify(updated));
      pendingChampionships.clear();
      saved = true;
    } catch { /* The pending queue keeps the storage warning active. */ }
  }
  return saved;
}

export function getChampionshipResults(): ChampionshipResult[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CHAMPIONSHIPS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value): value is ChampionshipResult => Boolean(value && typeof value === 'object' && 'id' in value && 'points' in value && 'games' in value)) : [];
  } catch { return []; }
}

export function saveChampionshipResult(result: ChampionshipResult): void {
  const existing = getChampionshipResults();
  if (existing.some(item => item.id === result.id)) return;
  if (!pendingChampionships.has(result.id)) pendingChampionships.set(result.id, result);
  retryPendingResults();
}
