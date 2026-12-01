// How close a cut was, and the spoiler-free share text.

export type Grade = 'perfect' | 'great' | 'ok' | 'miss';

// Error is measured as a percentage of the ingredient's total weight,
// so a 60g croissant and a 900g salmon are judged fairly.
export const GRADE_LIMITS: Record<Exclude<Grade, 'miss'>, number> = {
  perfect: 1,
  great: 5,
  ok: 10,
};

export const GRADE_EMOJI: Record<Grade, string> = {
  perfect: '🟩',
  great: '🟨',
  ok: '🟧',
  miss: '🟥',
};

export const GRADE_LABEL: Record<Grade, string> = {
  perfect: 'Perfect!',
  great: 'Great',
  ok: 'Not bad',
  miss: 'Way off',
};

export function gradeFor(errorPct: number): Grade {
  if (errorPct <= GRADE_LIMITS.perfect) return 'perfect';
  if (errorPct <= GRADE_LIMITS.great) return 'great';
  if (errorPct <= GRADE_LIMITS.ok) return 'ok';
  return 'miss';
}

export interface CutResult {
  ingredient: string;
  emoji: string;
  total: number;
  target: number;
  grams: number; // weight of the piece closest to the target
  errorGrams: number;
  errorPct: number;
  grade: Grade;
}

/** Index of the piece whose weight is closest to the target. */
export const closestPiece = (pieces: readonly number[], target: number): number =>
  pieces.reduce((best, g, i) => (Math.abs(g - target) < Math.abs(pieces[best] - target) ? i : best), 0);

/** Score a cut given every piece's weight (in grams, unrounded). */
export function scoreCut(
  pieces: readonly number[],
  total: number,
  target: number,
  ingredient: string,
  emoji: string,
): CutResult {
  const grams = pieces[closestPiece(pieces, target)];
  const errorGrams = Math.abs(grams - target);
  const errorPct = (errorGrams / total) * 100;
  return {
    ingredient,
    emoji,
    total,
    target,
    grams,
    errorGrams,
    errorPct,
    grade: gradeFor(errorPct),
  };
}

export const totalOff = (results: readonly CutResult[]): number =>
  Math.round(results.reduce((s, r) => s + r.errorGrams, 0));

/** `label` is e.g. "#12" for a daily order or "Practice". */
export function shareText(label: string, results: readonly CutResult[]): string {
  const row = results.map((r) => `${r.emoji}${GRADE_EMOJI[r.grade]}`).join(' ');
  return `Eyeball Chef ${label} 🔪\n${row}\nOff by ${totalOff(results)}g total`;
}
