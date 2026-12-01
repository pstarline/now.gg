// Saves today's progress and lifetime stats on the device.
// Every read/write is guarded: storage can be unavailable (private mode, blocked).

import { previousDayKey } from './dates';
import type { CutResult, Grade } from './scoring';

const PREFIX = 'eyeball-chef:';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: the game still works, it just won't remember */
  }
}

export interface Stats {
  played: number;
  streak: number;
  maxStreak: number;
  lastDay: string | null;
  grades: Record<Grade, number>;
}

const emptyStats = (): Stats => ({
  played: 0,
  streak: 0,
  maxStreak: 0,
  lastDay: null,
  grades: { perfect: 0, great: 0, ok: 0, miss: 0 },
});

export const loadDay = (day: string): CutResult[] => read<CutResult[]>(`day:${day}`) ?? [];
export const saveDay = (day: string, results: CutResult[]): void => write(`day:${day}`, results);

export function loadStats(): Stats {
  return { ...emptyStats(), ...(read<Stats>('stats') ?? {}) };
}

/** Call once when the day's order is finished. Safe to call twice. */
export function recordFinishedDay(day: string, results: CutResult[]): Stats {
  const stats = loadStats();
  if (stats.lastDay === day) return stats;
  stats.played += 1;
  stats.streak = stats.lastDay === previousDayKey(day) ? stats.streak + 1 : 1;
  stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
  stats.lastDay = day;
  for (const r of results) stats.grades[r.grade] += 1;
  write('stats', stats);
  return stats;
}

export const hasSeenHelp = (): boolean => read<boolean>('help-seen') === true;
export const markHelpSeen = (): void => write('help-seen', true);
