import { describe, expect, it } from 'vitest';
import { makeOrder } from '../src/daily';
import { orderNumber, previousDayKey } from '../src/dates';
import { area, cutBySegment, isSimplePolygon, labelPoint, pointInPolygon, type Pt } from '../src/geometry';
import { INGREDIENTS } from '../src/ingredients';
import { createRng } from '../src/rng';
import { gradeFor, scoreCut, shareText } from '../src/scoring';

const square: Pt[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe('geometry', () => {
  it('measures area', () => {
    expect(area(square)).toBeCloseTo(100);
  });

  it('cuts a square in half along the dragged stroke', () => {
    const c = cutBySegment(square, { x: 5, y: -1 }, { x: 5, y: 11 });
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    expect(c.pieces).toHaveLength(2);
    expect(c.areas[0]).toBeCloseTo(50);
    expect(c.areas[1]).toBeCloseTo(50);
  });

  it('reports a miss when the stroke never touches the food', () => {
    expect(cutBySegment(square, { x: 20, y: 0 }, { x: 20, y: 10 })).toEqual({ ok: false, reason: 'miss' });
  });

  it('does not cut when the stroke stops inside the food', () => {
    expect(cutBySegment(square, { x: 5, y: -1 }, { x: 5, y: 6 })).toEqual({ ok: false, reason: 'partial' });
    expect(cutBySegment(square, { x: 3, y: 3 }, { x: 6, y: 6 })).toEqual({ ok: false, reason: 'partial' });
  });

  it('does not extend the stroke beyond where the player dragged', () => {
    // U shape: dragging across only the left arm must leave the right arm whole
    const u: Pt[] = [
      { x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 7 }, { x: 7, y: 7 },
      { x: 7, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    ];
    const left = cutBySegment(u, { x: -1, y: 4 }, { x: 4, y: 4 });
    expect(left.ok).toBe(true);
    if (!left.ok) return;
    expect(left.pieces).toHaveLength(2);
    expect(Math.min(...left.areas)).toBeCloseTo(12); // just the 3x4 tip of the left arm

    const both = cutBySegment(u, { x: -1, y: 4 }, { x: 11, y: 4 });
    expect(both.ok).toBe(true);
    if (!both.ok) return;
    expect(both.pieces).toHaveLength(3);
    expect(both.areas.reduce((x, y) => x + y, 0)).toBeCloseTo(area(u));
  });

  it('places labels inside curved pieces', () => {
    const c: Pt[] = [
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 2 }, { x: 2, y: 2 },
      { x: 2, y: 8 }, { x: 10, y: 8 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    ];
    expect(pointInPolygon(labelPoint(c), c)).toBe(true);
  });
});

describe('ingredients', () => {
  it('every ingredient produces a valid, non-degenerate outline', () => {
    for (const def of INGREDIENTS) {
      for (let seed = 0; seed < 20; seed++) {
        const shape = def.make(createRng(seed));
        expect(shape.outline.length).toBeGreaterThan(8);
        expect(area(shape.outline)).toBeGreaterThan(0.3);
        for (const p of shape.outline) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        expect(isSimplePolygon(shape.outline), `${def.id} seed ${seed} crosses itself`).toBe(true);
      }
    }
  });
});

describe('daily order', () => {
  it('is the same for everyone on the same day', () => {
    const a = makeOrder('2026-12-01', 1);
    const b = makeOrder('2026-12-01', 1);
    expect(a.items.map((i) => [i.def.id, i.total, i.target])).toEqual(b.items.map((i) => [i.def.id, i.total, i.target]));
    expect(a.items[0].shape.outline).toEqual(b.items[0].shape.outline);
  });

  it('changes from day to day', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
    const sigs = days.map((d) => JSON.stringify(makeOrder(d, 0).items.map((i) => [i.def.id, i.target])));
    expect(new Set(sigs).size).toBeGreaterThan(1);
  });

  it('has 5 distinct ingredients with sensible targets', () => {
    for (let d = 1; d <= 60; d++) {
      const order = makeOrder(`2027-01-${d}`, d);
      expect(order.items).toHaveLength(5);
      expect(new Set(order.items.map((i) => i.def.id)).size).toBe(5);
      expect(order.items[0].isHalf).toBe(true);
      for (const item of order.items) {
        expect(item.target).toBeGreaterThan(0);
        expect(item.target).toBeLessThan(item.total);
      }
    }
  });
});

describe('dates', () => {
  it('numbers orders from launch day', () => {
    expect(orderNumber('2026-12-01')).toBe(1);
    expect(orderNumber('2026-12-31')).toBe(31);
    expect(orderNumber('2027-03-01')).toBe(91);
  });
  it('finds the previous day across months', () => {
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31');
  });
});

describe('scoring', () => {
  it('grades by percentage of total weight', () => {
    expect(gradeFor(0.5)).toBe('perfect');
    expect(gradeFor(4.5)).toBe('great');
    expect(gradeFor(9)).toBe('ok');
    expect(gradeFor(11)).toBe('miss');
  });

  it('gives Perfect for an exactly even split of a half order', () => {
    const c = cutBySegment(square, { x: 5, y: -1 }, { x: 5, y: 11 });
    if (!c.ok) throw new Error('cut failed');
    const grams = c.areas.map((a) => (a / 100) * 270);
    expect(scoreCut(grams, 270, 135, 'Baguette', '🥖').grade).toBe('perfect');
  });

  it('scores the piece closest to the target', () => {
    const r = scoreCut([302, 198], 500, 200, 'Steak', '🥩');
    expect(r.grams).toBe(198);
    expect(r.errorGrams).toBe(2);
    expect(r.grade).toBe('perfect');
  });

  it('builds spoiler-free share text', () => {
    const r = scoreCut([302, 198], 500, 200, 'Steak', '🥩');
    expect(shareText('#3', [r])).toBe('Eyeball Chef #3 🔪\n🥩🟩\nOff by 2g total');
  });
});
