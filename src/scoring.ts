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

/**
 * `leniency` widens (>1) or tightens (<1) every limit; it comes from the customer's mood.
 * `perfectBonus` (percentage points) widens only the perfect window: a sharper knife.
 */
export function gradeFor(errorPct: number, leniency = 1, perfectBonus = 0): Grade {
  if (errorPct <= GRADE_LIMITS.perfect * leniency + perfectBonus) return 'perfect';
  if (errorPct <= GRADE_LIMITS.great * leniency) return 'great';
  if (errorPct <= GRADE_LIMITS.ok * leniency) return 'ok';
  return 'miss';
}
