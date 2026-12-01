// How close the weighed piece was to the customer's order.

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
  grams: number; // what the scale read for the piece the player weighed
  errorGrams: number;
  errorPct: number;
  grade: Grade;
}

/** Score the piece the player put on the scale (grams, unrounded). */
export function scoreWeighed(
  grams: number,
  total: number,
  target: number,
  ingredient: string,
  emoji: string,
): CutResult {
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
