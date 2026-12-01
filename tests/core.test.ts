import { describe, expect, it } from 'vitest';
import { buy, customersToday, migrate, newGame, nextDay, scoreItem, serve, todaysVisits, unlockedIngredients, STARTER_INGREDIENTS, type GameState } from '../src/game';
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
    const sig = (st: GameState) => todaysVisits(st).map((v) => [v.customer.name, v.items.map((it) => [it.def.id, it.target])]);
    expect(sig(fresh())).toEqual(sig(fresh()));
  });

  it('only orders unlocked ingredients, never the same one twice in an order', () => {
    const s = fresh();
    for (let d = 0; d < 15; d++) {
      const ids = new Set(unlockedIngredients(s).map((x) => x.id));
      for (const v of todaysVisits(s)) {
        expect(v.items.length).toBeGreaterThanOrEqual(1);
        expect(v.items.length).toBeLessThanOrEqual(3);
        expect(new Set(v.items.map((it) => it.def.id)).size).toBe(v.items.length);
        for (const it of v.items) {
          expect(ids.has(it.def.id)).toBe(true);
          expect(it.target).toBeGreaterThan(0);
          expect(it.target).toBeLessThan(it.total);
        }
      }
      nextDay(s);
    }
  });

  it('often has customers ordering more than one thing', () => {
    let multi = 0;
    let total = 0;
    for (let k = 0; k < 20; k++) {
      const s = newGame(`seed-${k}`);
      for (let d = 0; d < 5; d++) {
        for (const v of todaysVisits(s)) {
          total++;
          if (v.items.length > 1) multi++;
        }
        nextDay(s);
      }
    }
    expect(multi / total).toBeGreaterThan(0.4);
  });

  it('has at least one multi-item customer every day, and an easy first customer', () => {
    for (let k = 0; k < 30; k++) {
      const s = newGame(`seed-${k}`);
      expect(todaysVisits(s)[0].items).toHaveLength(1);
      for (let d = 0; d < 6; d++) {
        expect(todaysVisits(s).some((v) => v.items.length > 1)).toBe(true);
        nextDay(s);
      }
    }
  });

  it('pays and tips per item and averages satisfaction', () => {
    const s = fresh();
    const visit = todaysVisits(s)[0];
    const items = visit.items.map((it) => scoreItem(s, it, it.def, it.total, it.target));
    const r = serve(s, items);
    expect(items.every((it) => it.grade === 'perfect')).toBe(true);
    expect(r.paid).toBe(items.reduce((sum, it) => sum + it.paid, 0));
    expect(r.tip).toBeGreaterThan(0);
    expect(s.money).toBe(r.paid + r.tip);
    expect(s.ratings).toEqual([100]);
  });

  it('pays nothing for the wrong ingredient', () => {
    const s = fresh();
    const item = todaysVisits(s)[0].items[0];
    const other = unlockedIngredients(s).find((d) => d.id !== item.def.id)!;
    const r = scoreItem(s, item, other, 300, item.target);
    expect(r.wrongItem).toBe(true);
    expect(r.paid + r.tip).toBe(0);
    expect(r.satisfaction).toBe(0);
  });

  it('upgrades an old one-item-per-customer save', () => {
    const old = { v: 1, seed: 'x', day: 3, money: 42, owned: ['fruit'], ratings: [100], started: true,
      served: [{ ingredient: 'Steak', emoji: '🥩', paid: 6, tip: 3, satisfaction: 100, grade: 'perfect' }] };
    const s = migrate(old)!;
    expect(s.v).toBe(2);
    expect(s.money).toBe(42);
    expect(s.served[0].items).toHaveLength(1);
    expect(s.served[0].paid).toBe(6);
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
