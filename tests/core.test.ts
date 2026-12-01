import { describe, expect, it } from 'vitest';
import { makeOrder } from '../src/daily';
import { orderNumber, previousDayKey } from '../src/dates';
import { area, splitByLine, type Pt } from '../src/geometry';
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

  it('splits a square in half', () => {
    const s = splitByLine(square, { x: 5, y: -1 }, { x: 5, y: 11 })!;
    expect(s.areas[0]).toBeCloseTo(50);
    expect(s.areas[1]).toBeCloseTo(50);
  });

  it('returns null when the line misses', () => {
    expect(splitByLine(square, { x: 20, y: 0 }, { x: 20, y: 10 })).toBeNull();
  });

  it('keeps total area when cutting concave shapes', () => {
    // U shape: a cut across both arms produces 3 pieces, area must still add up
    const u: Pt[] = [
      { x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 7 }, { x: 7, y: 7 },
      { x: 7, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    ];
    const s = splitByLine(u, { x: -1, y: 4 }, { x: 11, y: 4 })!;
    expect(s.areas[0] + s.areas[1]).toBeCloseTo(area(u));
    expect(Math.min(...s.areas)).toBeCloseTo(24); // two 3x4 arms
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
    expect(gradeFor(2)).toBe('great');
    expect(gradeFor(5)).toBe('ok');
    expect(gradeFor(10)).toBe('miss');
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
