import { describe, expect, it } from 'vitest';
import { buy, customersToday, newGame, nextDay, serve, todaysVisits, unlockedIngredients, STARTER_INGREDIENTS, type GameState } from '../src/game';
import { area, cutBySegment, isSimplePolygon, labelPoint, pointInPolygon, type Pt } from '../src/geometry';
import { INGREDIENTS } from '../src/ingredients';
import { createRng } from '../src/rng';
import { gradeFor } from '../src/scoring';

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

describe('shop progress', () => {
  const fresh = (): GameState => newGame('test-seed');

  it('starts with the starter pantry and three customers', () => {
    const s = fresh();
    expect(unlockedIngredients(s).map((d) => d.id).sort()).toEqual([...STARTER_INGREDIENTS].sort());
    expect(customersToday(s)).toBe(3);
  });

  it('gives the same customers for the same save and day', () => {
    const a = todaysVisits(fresh()).map((v) => [v.customer.name, v.item.def.id, v.item.target]);
    const b = todaysVisits(fresh()).map((v) => [v.customer.name, v.item.def.id, v.item.target]);
    expect(a).toEqual(b);
  });

  it('only orders ingredients the shop has unlocked', () => {
    const s = fresh();
    for (let d = 0; d < 15; d++) {
      const ids = new Set(unlockedIngredients(s).map((x) => x.id));
      for (const v of todaysVisits(s)) {
        expect(ids.has(v.item.def.id)).toBe(true);
        expect(v.item.target).toBeGreaterThan(0);
        expect(v.item.target).toBeLessThan(v.item.total);
      }
      nextDay(s);
    }
  });

  it('pays, tips and remembers satisfaction', () => {
    const s = fresh();
    const visit = todaysVisits(s)[0];
    const r = serve(s, visit, visit.item.def, visit.item.total, visit.item.target);
    expect(r.grade).toBe('perfect');
    expect(r.paid).toBeGreaterThan(0);
    expect(r.tip).toBeGreaterThan(0);
    expect(s.money).toBe(r.paid + r.tip);
    expect(s.ratings).toEqual([100]);
  });

  it('pays nothing for the wrong ingredient', () => {
    const s = fresh();
    const visit = todaysVisits(s)[0];
    const other = unlockedIngredients(s).find((d) => d.id !== visit.item.def.id)!;
    const r = serve(s, visit, other, 300, visit.item.target);
    expect(r.wrongItem).toBe(true);
    expect(r.paid + r.tip).toBe(0);
    expect(r.satisfaction).toBe(0);
  });

  it('buys upgrades only with enough money, and they unlock ingredients', () => {
    const s = fresh();
    expect(buy(s, 'fruit')).toBe(false);
    s.money = 100;
    expect(buy(s, 'fruit')).toBe(true);
    expect(s.money).toBe(75);
    expect(unlockedIngredients(s).some((d) => d.id === 'watermelon')).toBe(true);
    expect(buy(s, 'fruit')).toBe(false); // already owned
  });

  it('the neon sign brings one more customer', () => {
    const s = fresh();
    s.money = 100;
    buy(s, 'neon');
    expect(customersToday(s)).toBe(4);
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
    const pct = (Math.abs((c.areas[0] / 100) * 270 - 135) / 270) * 100;
    expect(gradeFor(pct)).toBe('perfect');
  });
});
