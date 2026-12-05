import {
  buy,
  isWeekEnd,
  newGame,
  nextDay,
  reviewWeek,
  sharpen,
  scoreItem,
  serve,
  todaysVisits,
  unlockedIngredients,
  UPGRADES,
  walkOut,
  weekAverage,
} from '../src/game';
import { createRng } from '../src/rng';

// Simulated players: cut error (std dev, % of the whole), wrong picks, and how often a customer
// runs out of patience on them (real-time patience can't be simulated, so it is estimated).
const PLAYERS = [
  { name: 'Beginner', sigma: 7, wrongPick: 0.04, walkout: 0.06 },
  { name: 'Average', sigma: 3.5, wrongPick: 0.015, walkout: 0.025 },
  { name: 'Good', sigma: 2.2, wrongPick: 0.005, walkout: 0.01 },
  { name: 'Expert', sigma: 1.3, wrongPick: 0, walkout: 0 },
];
const MAX_WEEKS = 5;
const RUNS = 60;

function gauss(r: () => number) {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

for (const pl of PLAYERS) {
  const survived = Array(MAX_WEEKS + 1).fill(0); // survived[w] = runs that passed week w
  const weekAvgs: number[][] = Array.from({ length: MAX_WEEKS }, () => []);
  const allBought: number[] = [];
  let money15 = 0;
  for (let run = 0; run < RUNS; run++) {
    const s = newGame(`sim-${pl.name}-${run}`);
    const r = createRng(`noise-${pl.name}-${run}`).next;
    while (!s.over && s.day <= MAX_WEEKS * 7) {
      for (const v of todaysVisits(s)) {
        if (r() < pl.walkout) {
          walkOut(s, [], v);
          continue;
        }
        const items = v.items.map((it) => {
          const wrong = r() < pl.wrongPick;
          const def = wrong ? unlockedIngredients(s).find((x) => x.id !== it.def.id)! : it.def;
          const grams = Math.max(1, it.target + (gauss(r) * pl.sigma * it.total) / 100);
          return scoreItem(s, it, def, it.total, grams, v.happiness, v.critic);
        });
        serve(s, items, v);
      }
      for (const u of [...UPGRADES].sort((a, b) => a.price - b.price)) buy(s, u.id);
      if (s.owned.length === UPGRADES.length) while (sharpen(s)); // late game: sharpen the knife
      if (s.owned.length === UPGRADES.length && !allBought[run]) allBought[run] = s.day;
      if (s.day === 15) money15 += s.money;
      if (isWeekEnd(s.day)) {
        const week = Math.round(s.day / 7);
        weekAvgs[week - 1].push(weekAverage(s) ?? 0);
        const review = reviewWeek(s);
        if (review.passed) survived[week]++;
      }
      nextDay(s);
    }
  }
  const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : NaN);
  console.log(`\n=== ${pl.name} (cut error ~${pl.sigma}%) ===`);
  console.log(`  weekly avg leaving mood (median): ${weekAvgs.map((w) => (w.length ? Math.round(median(w)) : '-')).join(' | ')}`);
  console.log(`  still open after week:            ${survived.slice(1).map((n) => `${Math.round((n / RUNS) * 100)}%`).join(' | ')}`);
  const bought = allBought.filter(Boolean);
  console.log(`  bought everything by day: ${bought.length ? median(bought) : 'never'} (${bought.length}/${RUNS} runs)`);
}
