import { describe, expect, it } from 'vitest';
import {
  buy,
  comboBonus,
  customersToday,
  leniencyFor,
  migrate,
  newGame,
  nextDay,
  overallGrade,
  patienceFor,
  priceFor,
  reviewWeek,
  scoreItem,
  serve,
  starsFor,
  STARTER_INGREDIENTS,
  tipMultiplierFor,
  todaysVisits,
  unlockedIngredients,
  walkOut,
  type GameState,
} from '../src/game';
import { area, cutBySegment, isSimplePolygon, labelPoint, pointInPolygon, type Pt } from '../src/geometry';
import { INGREDIENTS } from '../src/ingredients';
import { createRng } from '../src/rng';
import { gradeFor } from '../src/scoring';
import { getLang, ingredientName, setLang, t, upgradeText } from '../src/i18n';
import { orderLine, reactionLine, walkOutLine } from '../src/customer';
import { UPGRADES, weekChallenges } from '../src/game';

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

  it('pays and tips per item, and perfect cuts make the customer happier', () => {
    const s = fresh();
    const visit = todaysVisits(s)[0];
    const items = visit.items.map((it) => scoreItem(s, it, it.def, it.total, it.target, visit.happiness));
    const r = serve(s, items, visit);
    expect(items.every((it) => it.grade === 'perfect')).toBe(true);
    expect(r.paid).toBe(items.reduce((sum, it) => sum + it.paid, 0));
    expect(r.tip).toBeGreaterThan(0);
    expect(s.money).toBe(r.paid + r.tip + r.bonus);
    expect(r.satisfaction).toBe(Math.min(100, visit.happiness + 25));
    expect(s.weekMoods).toEqual([r.satisfaction]);
  });

  it('sums up a multi-item order with one grade', () => {
    const s = fresh();
    const item = todaysVisits(s)[0].items[0];
    const perfect = scoreItem(s, item, item.def, item.total, item.target, 60);
    const miss = scoreItem(s, item, item.def, item.total, item.target + item.total * 0.5, 60);
    expect(overallGrade([perfect])).toBe('perfect');
    expect(overallGrade([perfect, miss])).toBe('ok');
    expect(overallGrade([miss])).toBe('miss');
  });

  it('customers arrive in different moods', () => {
    const moods = new Set<string>();
    for (let k = 0; k < 10; k++) {
      for (const v of todaysVisits(newGame(`m-${k}`))) {
        expect(v.happiness).toBeGreaterThanOrEqual(5);
        expect(v.happiness).toBeLessThanOrEqual(100);
        moods.add(v.happiness < 35 ? 'grumpy' : v.happiness < 70 ? 'mid' : 'happy');
      }
    }
    expect(moods).toEqual(new Set(['grumpy', 'mid', 'happy']));
  });

  it('grumpy customers grade strictly but tip more; happy ones are lenient', () => {
    expect(leniencyFor(20)).toBeLessThan(1);
    expect(leniencyFor(90)).toBeGreaterThan(1);
    expect(tipMultiplierFor(20)).toBeGreaterThan(tipMultiplierFor(90));
    const s = fresh();
    const item = todaysVisits(s)[0].items[0];
    // 4% off: great for a happy customer, only ok for a grumpy one
    const grams = item.target + item.total * 0.04;
    expect(scoreItem(s, item, item.def, item.total, grams, 90).grade).toBe('great');
    expect(scoreItem(s, item, item.def, item.total, grams, 15).grade).toBe('ok');
    // 1.3% off: perfect only when the customer is happy
    const close = item.target + item.total * 0.013;
    expect(scoreItem(s, item, item.def, item.total, close, 90).grade).toBe('perfect');
    expect(scoreItem(s, item, item.def, item.total, close, 15).grade).toBe('great');
    // a perfect cut earns a grumpy customer's bigger tip
    const exact = (h: number) => scoreItem(s, item, item.def, item.total, item.target, h).tip;
    expect(exact(15)).toBeGreaterThan(exact(90));
  });

  it('decor: kitten cheers customers up, paintings raise prices, music softens mistakes', () => {
    const plain = fresh();
    const decorated = fresh();
    decorated.money = 500;
    buy(decorated, 'cat');
    buy(decorated, 'art');
    buy(decorated, 'records');
    const a = todaysVisits(plain);
    const b = todaysVisits(decorated);
    a.forEach((v, i) => expect(b[i].happiness).toBeGreaterThanOrEqual(Math.min(100, v.happiness + 10)));
    const item = a[0].items[0];
    expect(priceFor(decorated, item.def)).toBe(priceFor(plain, item.def) + 1);
    const way = item.target + item.total * 0.5;
    expect(scoreItem(plain, item, item.def, item.total, way, 50).delta).toBe(-30);
    expect(scoreItem(decorated, item, item.def, item.total, way, 50).delta).toBe(-15);
  });

  it('pays nothing for the wrong ingredient', () => {
    const s = fresh();
    const item = todaysVisits(s)[0].items[0];
    const other = unlockedIngredients(s).find((d) => d.id !== item.def.id)!;
    const r = scoreItem(s, item, other, 300, item.target, 60);
    expect(r.wrongItem).toBe(true);
    expect(r.paid + r.tip).toBe(0);
    expect(r.delta).toBe(-40);
  });

  it('upgrades an old one-item-per-customer save', () => {
    const old = { v: 1, seed: 'x', day: 3, money: 42, owned: ['fruit'], ratings: [100], started: true,
      served: [{ ingredient: 'Steak', emoji: '🥩', paid: 6, tip: 3, satisfaction: 100, grade: 'perfect' }] };
    const s = migrate(old)!;
    expect(s.v).toBe(4);
    expect(s.money).toBe(42);
    expect(s.served[0].items).toHaveLength(1);
    expect(s.served[0].paid).toBe(6);
  });

  it('buys upgrades only with enough money, and they unlock ingredients', () => {
    const s = fresh();
    expect(buy(s, 'fruit')).toBe(false);
    s.money = 100;
    expect(buy(s, 'fruit')).toBe(true);
    expect(s.money).toBe(70); // fruit stand costs $30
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

describe('weeks, patience and reviews', () => {
  const at = (day: number, seed = 'w'): GameState => ({ ...newGame(seed), day });

  it('half pay for a "not bad" cut', () => {
    const s = newGame('pay');
    const item = todaysVisits(s)[0].items[0];
    const price = priceFor(s, item.def);
    const ok = scoreItem(s, item, item.def, item.total, item.target + item.total * 0.08, 60);
    expect(ok.grade).toBe('ok');
    expect(ok.paid).toBe(Math.ceil(price / 2));
    expect(ok.tip).toBe(0);
  });

  it('pays a growing combo bonus for perfect cuts in a row', () => {
    expect([1, 2, 3, 5, 9].map(comboBonus)).toEqual([0, 2, 3, 5, 5]);
    const s = newGame('combo');
    const v = todaysVisits(s)[0];
    const it = v.items[0];
    const perfect = () => scoreItem(s, it, it.def, it.total, it.target, v.happiness);
    serve(s, [perfect()], v);
    const second = serve(s, [perfect()], v);
    expect(second.bonus).toBe(2);
    expect(second.combo).toBe(2);
    const miss = serve(s, [scoreItem(s, it, it.def, it.total, it.target + it.total * 0.5, v.happiness)], v);
    expect(miss.bonus).toBe(0);
    expect(s.combo).toBe(0);
  });

  it('furious customers only show up from day 7 and grade strictest', () => {
    const furious = (day: number) => {
      let n = 0;
      for (let k = 0; k < 40; k++) n += todaysVisits(at(day, `f${k}`)).filter((v) => v.happiness < 15 && !v.critic).length;
      return n;
    };
    expect(furious(6)).toBe(0);
    expect(furious(7)).toBeGreaterThan(0);
    expect(furious(22)).toBeGreaterThan(furious(7));
    expect(leniencyFor(10)).toBeLessThan(leniencyFor(20));
    expect(leniencyFor(10)).toBe(0.45);
  });

  it('patience: more items buy time, grumpy customers and later weeks cut it', () => {
    expect(patienceFor(2, 50, 1, false)).toBeGreaterThan(patienceFor(1, 50, 1, false));
    expect(patienceFor(1, 20, 1, false)).toBeLessThan(patienceFor(1, 50, 1, false));
    expect(patienceFor(1, 10, 1, false)).toBeLessThan(patienceFor(1, 20, 1, false));
    expect(patienceFor(1, 50, 3, false)).toBeLessThan(patienceFor(1, 50, 1, false));
  });

  it('a walk-out pays nothing and wrecks the mood', () => {
    const s = newGame('walk');
    const v = todaysVisits(s)[0];
    const r = walkOut(s, [], v);
    expect(r.walkedOut).toBe(true);
    expect(r.paid + r.tip + r.bonus).toBe(0);
    expect(r.satisfaction).toBe(Math.max(0, v.happiness - 50));
  });

  it('food critics visit from week 3, count double, and grade hard', () => {
    expect(todaysVisits(at(10)).some((v) => v.critic)).toBe(false);
    for (const day of [15, 16, 22]) expect(todaysVisits(at(day)).filter((v) => v.critic)).toHaveLength(1);
    expect(leniencyFor(40, true)).toBe(0.5);
    expect(tipMultiplierFor(40, true)).toBeGreaterThan(tipMultiplierFor(40));
    const s = at(15);
    const critic = todaysVisits(s).find((v) => v.critic)!;
    walkOut(s, [], critic);
    expect(s.weekMoods).toHaveLength(2);
  });

  it('orders grow to four items from week 4', () => {
    const max = (day: number) => Math.max(...Array.from({ length: 30 }, (_, k) => Math.max(...todaysVisits(at(day, `o${k}`)).map((v) => v.items.length))));
    expect(max(20)).toBeLessThanOrEqual(3);
    expect(max(23)).toBe(4);
  });

  it('weekly review: 4+ stars keep the shop open, 1-3 close it', () => {
    expect(starsFor(80, 1)).toBe(5);
    expect(starsFor(57, 1)).toBe(4);
    expect(starsFor(57, 2)).toBe(3); // the bar rises after the opening week
    const good = at(7);
    good.weekMoods = [70, 75, 66];
    const pass = reviewWeek(good);
    expect(pass.passed).toBe(true);
    expect(good.over).toBeNull();
    expect(good.weekMoods).toEqual([]);
    const bad = at(14);
    bad.weekMoods = [30, 50, 45];
    const fail = reviewWeek(bad);
    expect(fail.passed).toBe(false);
    expect(fail.stars).toBeLessThanOrEqual(3);
    expect(bad.over).toEqual({ week: 2, stars: fail.stars });
  });

  it('upgrades a v2 save to v3 without losing progress', () => {
    const v2 = { v: 2, seed: 'x', day: 5, money: 120, owned: ['dog'], ratings: [80], started: true,
      served: [{ items: [], paid: 4, tip: 2, start: 50, satisfaction: 75 }] };
    const s = migrate(v2)!;
    expect(s.v).toBe(4);
    expect(s.day).toBe(5);
    expect(s.money).toBe(120);
    expect(s.owned).toEqual(['cat']); // the old shop dog is now the kitten
    expect(s.weekMoods).toEqual([75]);
    expect(s.over).toBeNull();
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

describe('languages', () => {
  const hangul = /[\uAC00-\uD7A3]/;

  it('every ingredient and upgrade has a Korean name', () => {
    const before = getLang();
    setLang('ko');
    for (const d of INGREDIENTS) expect(ingredientName(d.id, d.name), d.id).toMatch(hangul);
    for (const u of UPGRADES) {
      const text = upgradeText(u.id, u.name, u.description);
      expect(text.name, u.id).toMatch(hangul);
      expect(text.description, u.id).toMatch(hangul);
    }
    for (const key of weekChallenges(5)) expect(t(key)).toMatch(hangul);
    setLang(before);
  });

  it('customers speak the chosen language, with numbers filled in', () => {
    const before = getLang();
    const s = newGame('lang');
    const v = todaysVisits(s).find((x) => x.items.length > 1)!;
    for (const mood of [10, 25, 50, 90]) {
      setLang('ko');
      const ko = orderLine(v.items, 'x', 1, mood);
      expect(ko).toMatch(hangul);
      expect(ko).not.toMatch(/\{\w+\}/);
      setLang('en');
      const en = orderLine(v.items, 'x', 1, mood);
      expect(en).not.toMatch(hangul);
      expect(en).not.toMatch(/\{\w+\}/);
    }
    setLang('ko');
    expect(reactionLine('perfect', null, 'x', 1, 50)).toMatch(hangul);
    expect(reactionLine('miss', { id: 'steak', name: 'Steak' }, 'x', 1, 50)).toContain('스테이크');
    expect(walkOutLine('x', 1, 20)).toMatch(hangul);
    expect(t('hud.day', { w: 2, d: 9 })).toBe('2주차 · 9일차');
    setLang(before);
  });
});

describe('precision, speed, sharpening, rank and harder orders', () => {
  const firstItem = (s: GameState) => {
    const v = todaysVisits(s)[0];
    return { v, item: v.items[0] };
  };

  it('measures accuracy against the whole piece', async () => {
    const { accuracyOf } = await import('../src/game');
    expect(accuracyOf({ errorGrams: 0, total: 200, wrongItem: false })).toBe(100);
    expect(accuracyOf({ errorGrams: 3, total: 200, wrongItem: false })).toBe(98.5);
    expect(accuracyOf({ errorGrams: 3, total: 200, wrongItem: true })).toBe(0);
  });

  it('keeps lifetime records: cuts, perfects, streaks, earnings and a day log', async () => {
    const { averageAccuracy } = await import('../src/game');
    const s = newGame('stats');
    for (const v of todaysVisits(s)) {
      const items = v.items.map((it) => scoreItem(s, it, it.def, it.total, it.target, v.happiness, v.critic));
      serve(s, items, v);
    }
    const cuts = todaysVisits(s).reduce((n, v) => n + v.items.length, 0);
    expect(s.stats.cuts).toBe(cuts);
    expect(s.stats.perfects).toBe(cuts);
    expect(s.stats.bestStreak).toBe(cuts);
    expect(averageAccuracy(s.stats)).toBe(100);
    expect(s.stats.earned).toBe(s.money);
    const money = s.money;
    nextDay(s);
    expect(s.stats.bestDay).toBe(money);
    expect(s.stats.days).toEqual([{ day: 1, earned: money, acc: 100 }]);
    walkOut(s, [], todaysVisits(s)[0]);
    expect(s.stats.walkouts).toBe(1);
    expect(s.stats.streak).toBe(0);
  });

  it('pays a quick-service bonus only with patience to spare', () => {
    const fast = newGame('speed');
    const slow = newGame('speed');
    const { v, item } = firstItem(fast);
    const it = scoreItem(fast, item, item.def, item.total, item.target, v.happiness);
    expect(serve(fast, [it], v, 0.8).speed).toBe(2);
    expect(serve(slow, [it], v, 0.3).speed).toBe(0);
    expect(fast.money - slow.money).toBe(2);
  });

  it('a perfectly cut order wins over even a furious customer', async () => {
    const { PERFECT_MOOD_FLOOR } = await import('../src/game');
    const s = newGame('floor');
    const { item } = firstItem(s);
    const furious = { happiness: 5, critic: false };
    const perfect = scoreItem(s, item, item.def, item.total, item.target, furious.happiness);
    expect(perfect.grade).toBe('perfect');
    expect(serve(s, [perfect], furious).satisfaction).toBe(PERFECT_MOOD_FLOOR);
    // a happy customer still goes above the floor, and anything less than perfect gets no floor
    expect(serve(s, [perfect], { happiness: 60, critic: false }).satisfaction).toBe(85);
    const off = scoreItem(s, item, item.def, item.total, item.target + item.total * 0.5, furious.happiness);
    expect(serve(s, [perfect, off], furious).satisfaction).toBeLessThan(PERFECT_MOOD_FLOOR);
  });

  it('a reload keeps the patience the customer had left', async () => {
    const { notePatience, patienceToResume } = await import('../src/game');
    const s = newGame('wait');
    expect(patienceToResume(s, 50)).toBe(50); // nothing saved: full patience
    notePatience(s, 12.34);
    const saved = migrate(JSON.parse(JSON.stringify(s)))!; // survives a save and load
    expect(patienceToResume(saved, 50)).toBe(12.3);
    // once that customer is served, the next one starts fresh
    const { v, item } = firstItem(saved);
    serve(saved, [scoreItem(saved, item, item.def, item.total, item.target, v.happiness)], v);
    expect(patienceToResume(saved, 40)).toBe(40);
    // and a note from another day never carries over
    notePatience(saved, 5);
    nextDay(saved);
    expect(patienceToResume(saved, 40)).toBe(40);
  });

  it('a way-off cut gets a complaint about the size, not about the item', () => {
    const before = getLang();
    for (const lang of ['en', 'ko'] as const) {
      setLang(lang);
      const big = reactionLine('miss', null, 'x', 1, 60, false, 'big');
      const small = reactionLine('miss', null, 'x', 1, 60, false, 'small');
      expect(big).toMatch(lang === 'en' ? /much|more/ : /많/);
      expect(small).toMatch(lang === 'en' ? /little|more/ : /적|더/);
      for (let i = 0; i < 12; i++) expect(reactionLine('miss', null, `s${i}`, i, 60)).not.toMatch(/not what I ordered|주문한 게 아닌/);
    }
    setLang(before);
  });

  it('sharpening is repeatable, costs more each time and widens the perfect window', async () => {
    const { sharpen, sharpenPrice, SHARPEN_PRICES } = await import('../src/game');
    const s = newGame('sharp');
    s.money = 10_000;
    for (const price of SHARPEN_PRICES) {
      expect(sharpenPrice(s)).toBe(price);
      expect(sharpen(s)).toBe(true);
    }
    expect(sharpen(s)).toBe(false);
    expect(s.money).toBe(10_000 - SHARPEN_PRICES.reduce((a, b) => a + b, 0));
    expect(gradeFor(1.3, 1)).toBe('great');
    expect(gradeFor(1.3, 1, 0.5)).toBe('perfect');
  });

  it('ranks the shop by lifetime earnings', async () => {
    const { rankFor } = await import('../src/game');
    expect(rankFor(0)).toEqual({ rank: 0, next: 300 });
    expect(rankFor(900).rank).toBe(2);
    expect(rankFor(99_999)).toEqual({ rank: 5, next: null });
  });

  it('asks for thirds and quarters only in later weeks', () => {
    const fractions = (day: number) => {
      const s = newGame('frac');
      s.day = day;
      s.owned = UPGRADES.map((u) => u.id);
      const seen = new Set<number>();
      for (let d = 0; d < 7; d++, s.day++) for (const v of todaysVisits(s)) for (const it of v.items) {
        seen.add(it.fraction);
        if (it.fraction) expect(Math.abs(it.target - it.total / it.fraction)).toBeLessThanOrEqual(0.5);
      }
      return seen;
    };
    const w1 = fractions(1);
    expect(w1.has(3) || w1.has(4)).toBe(false);
    expect(fractions(8).has(3)).toBe(true);
    expect(fractions(15).has(4)).toBe(true);
  });

  it('upgrades a v3 save with records from today', () => {
    const s = newGame('v3');
    const { v, item } = firstItem(s);
    serve(s, [scoreItem(s, item, item.def, item.total, item.target, v.happiness)], v);
    const old = { ...s, v: 3 } as Record<string, unknown>;
    delete old.stats;
    delete old.sharpen;
    const m = migrate(JSON.parse(JSON.stringify(old)))!;
    expect(m.v).toBe(4);
    expect(m.sharpen).toBe(0);
    expect(m.stats.customers).toBe(1);
    expect(m.stats.cuts).toBe(1);
  });
});
