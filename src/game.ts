// The shop's progress: days and weeks, money, upgrades, customers, patience and weekly reviews.

import { customerFor, type Customer } from './customer';
import { INGREDIENTS, type IngredientDef, type Tier } from './ingredients';
import { makeItem, type OrderItem } from './order';
import { createRng } from './rng';
import { gradeFor, type Grade } from './scoring';


// ---------- upgrades ----------

export interface Upgrade {
  id: string;
  name: string;
  icon: string;
  price: number;
  description: string;
  ingredients?: string[]; // ingredient packs unlock these
}

export const STARTER_INGREDIENTS = ['butter', 'carrot', 'baguette', 'cucumber', 'potato', 'tomato', 'steak', 'cheese'];

export const UPGRADES: readonly Upgrade[] = [
  { id: 'fruit', name: 'Fruit stand', icon: '🍉', price: 30, description: 'Watermelon and bananas.', ingredients: ['watermelon', 'banana'] },
  { id: 'bakery', name: 'Bakery shelf', icon: '🥐', price: 40, description: 'Croissants and pizza slices.', ingredients: ['croissant', 'pizza'] },
  {
    id: 'garden',
    name: 'Garden crate',
    icon: '🥦',
    price: 55,
    description: 'Nine more vegetables, from onions to bok choy.',
    ingredients: ['onion', 'corn', 'sweet-potato', 'eggplant', 'bell-pepper', 'broccoli', 'mushroom', 'bok-choy', 'chili'],
  },
  {
    id: 'butcher',
    name: "Butcher's block",
    icon: '🍖',
    price: 75,
    description: 'Chicken, pork belly, ham, drumsticks, sausage and bacon. Meat pays more.',
    ingredients: ['chicken-breast', 'pork-belly', 'ham', 'drumstick', 'sausage', 'bacon'],
  },
  { id: 'fish', name: 'Fishmonger', icon: '🐟', price: 95, description: 'Salmon, tuna and shrimp. The best-paying orders.', ingredients: ['salmon', 'tuna', 'shrimp'] },
  { id: 'plants', name: 'Potted plants', icon: '🪴', price: 25, description: 'A cosier counter. Customers arrive a little happier.' },
  { id: 'tipjar', name: 'Tip jar', icon: '🫙', price: 45, description: 'Customers tip 25% more.' },
  { id: 'art', name: 'Framed paintings', icon: '🖼️', price: 50, description: 'A classier shop. Every item sells for $1 more.' },
  { id: 'records', name: 'Record player', icon: '🎶', price: 60, description: 'A new song on vinyl, and music softens mistakes: a bad cut upsets customers half as much.' },
  { id: 'cat', name: 'Shop kitten', icon: '🐱', price: 65, description: 'Customers arrive much happier. Grumpy ones only warm up a little.' },
  { id: 'neon', name: 'Neon OPEN sign', icon: '💡', price: 85, description: 'One more customer every day.' },
];

const PREMIUM = new Set(['butcher', 'fish']);

// ---------- calendar ----------

export const DAYS_PER_WEEK = 7;
export const weekOf = (day: number): number => Math.floor((day - 1) / DAYS_PER_WEEK) + 1;
export const isWeekEnd = (day: number): boolean => day % DAYS_PER_WEEK === 0;

/** What gets harder each week (translation keys), so the review screen can tell the player. */
export function weekChallenges(week: number): ChallengeKey[] {
  const list: ChallengeKey[] = [];
  if (week >= 2) list.push('ch.patience', 'ch.three', 'ch.furious');
  if (week >= 3) list.push('ch.critic', 'ch.ten');
  if (week >= 4) list.push('ch.four', 'ch.picky');
  return list;
}
export type ChallengeKey = 'ch.patience' | 'ch.three' | 'ch.furious' | 'ch.critic' | 'ch.ten' | 'ch.four' | 'ch.picky';

// ---------- state ----------

/** One ingredient of an order, after it was weighed. */
export interface ServedItem {
  ingredient: string;
  emoji: string;
  wanted: string; // ingredient id the customer ordered
  given: string; // ingredient id the player served
  total: number;
  target: number;
  grams: number;
  errorGrams: number;
  grade: Grade;
  wrongItem: boolean;
  paid: number;
  tip: number;
  delta: number; // how much this item moved the customer's happiness
}

/** One customer, after being served (or after walking out). */
export interface Served {
  items: ServedItem[];
  paid: number;
  tip: number;
  bonus: number; // combo bonus for perfect cuts in a row
  combo: number; // combo count reached during this order
  speed?: number; // quick-service bonus (perfect and great cuts served with patience to spare)
  start: number; // happiness when they walked in (0..100)
  satisfaction: number; // happiness when they left (0..100)
  walkedOut: boolean;
  critic: boolean;
}

/** Lifetime records: kept across days and weeks, shown on the records screen. */
export interface Stats {
  cuts: number; // pieces weighed for the right ingredient
  accSum: number; // sum of their accuracy (%), for the average
  perfects: number;
  streak: number; // perfect cuts in a row right now
  bestStreak: number;
  bestAcc: number; // closest single cut (%)
  customers: number;
  walkouts: number;
  earned: number; // all money ever taken in
  bestDay: number; // most money in one day
  days: { day: number; earned: number; acc: number }[]; // recent days, newest last
  dayCuts: number; // today's cuts and accuracy (for the day log)
  dayAcc: number;
}

export const newStats = (): Stats => ({
  cuts: 0,
  accSum: 0,
  perfects: 0,
  streak: 0,
  bestStreak: 0,
  bestAcc: 0,
  customers: 0,
  walkouts: 0,
  earned: 0,
  bestDay: 0,
  days: [],
  dayCuts: 0,
  dayAcc: 0,
});

export interface GameState {
  v: 4;
  seed: string; // makes every save's customers different but stable across reloads
  day: number;
  money: number;
  owned: string[];
  served: Served[]; // today's customers so far
  combo: number; // perfect cuts in a row
  weekMoods: number[]; // leaving moods this week (critics count twice)
  weekStars: number[]; // stars from every past weekly review
  over: { week: number; stars: number } | null; // the shop closed after a bad review
  started: boolean; // today's shop is open
  sharpen: number; // knife sharpening level, 0..SHARPEN_PRICES.length
  stats: Stats;
  /** the customer being cooked for and their patience left, so a reload can't refill it */
  waiting?: { day: number; customer: number; left: number } | null;
}

export const newGame = (seed = `${Date.now()}-${Math.random()}`): GameState => ({
  v: 4,
  seed,
  day: 1,
  money: 0,
  owned: [],
  served: [],
  combo: 0,
  weekMoods: [],
  weekStars: [],
  over: null,
  started: false,
  sharpen: 0,
  stats: newStats(),
});

/** Bring an older save up to date. */
export function migrate(raw: unknown): GameState | null {
  const s = raw as Record<string, unknown> & { v?: number; served?: unknown[] };
  if (!s || typeof s !== 'object') return null;
  // the shop dog became a kitten: keep the purchase
  if (Array.isArray(s.owned)) s.owned = (s.owned as string[]).map((id) => (id === 'dog' ? 'cat' : id));
  if (s.v === 4) return s as unknown as GameState;
  if (s.v === 3) return upgradeV3(s as unknown as Omit<GameState, 'v' | 'sharpen' | 'stats'>);
  if (s.v !== 1 && s.v !== 2) return null;
  const served = (s.served ?? []).map((r): Served => {
    const old = r as Partial<Served> & Partial<ServedItem> & { satisfaction?: number };
    const sat = old.satisfaction ?? 60;
    const items = old.items ?? [{ ...(old as ServedItem), delta: 0 }];
    return {
      items,
      paid: old.paid ?? 0,
      tip: old.tip ?? 0,
      bonus: 0,
      combo: 0,
      start: old.start ?? sat,
      satisfaction: sat,
      walkedOut: false,
      critic: false,
    };
  });
  return upgradeV3({
    seed: String(s.seed ?? 'migrated'),
    day: Number(s.day ?? 1),
    money: Number(s.money ?? 0),
    owned: (s.owned as string[]) ?? [],
    served,
    combo: 0,
    weekMoods: served.map((x) => x.satisfaction),
    weekStars: [],
    over: null,
    started: Boolean(s.started),
  });
}

/** v3 -> v4: knife sharpening and lifetime records (seeded from today's customers). */
function upgradeV3(s: Omit<GameState, 'v' | 'sharpen' | 'stats'>): GameState {
  const stats = newStats();
  for (const r of s.served) {
    stats.customers++;
    if (r.walkedOut) stats.walkouts++;
    stats.earned += r.paid + r.tip + r.bonus;
    for (const it of r.items) countCut(stats, it);
  }
  return { ...s, v: 4, sharpen: 0, stats };
}

export const owns = (s: GameState, id: string) => s.owned.includes(id);

export function unlockedIngredients(s: GameState): IngredientDef[] {
  const ids = new Set(STARTER_INGREDIENTS);
  for (const u of UPGRADES) if (owns(s, u.id)) u.ingredients?.forEach((i) => ids.add(i));
  return INGREDIENTS.filter((d) => ids.has(d.id));
}

export function customersToday(s: GameState): number {
  const cap = weekOf(s.day) >= 3 ? 10 : 8;
  return Math.min(cap, 3 + Math.floor((s.day - 1) / 2)) + (owns(s, 'neon') ? 1 : 0);
}

export function buy(s: GameState, id: string): boolean {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || owns(s, id) || s.money < u.price) return false;
  s.money -= u.price;
  s.owned.push(id);
  return true;
}

// ---------- knife sharpening (repeatable money sink) ----------

export const SHARPEN_PRICES = [40, 70, 110, 160, 220];
/** Each level widens the "perfect" window by this many percentage points of the whole. */
export const SHARPEN_STEP = 0.06;

export const sharpenPrice = (s: GameState): number | null => SHARPEN_PRICES[s.sharpen] ?? null;

export function sharpen(s: GameState): boolean {
  const price = sharpenPrice(s);
  if (price === null || s.money < price) return false;
  s.money -= price;
  s.sharpen += 1;
  return true;
}

// ---------- shop rank (from lifetime earnings) ----------

export const RANKS = [0, 300, 800, 1600, 3000, 5000];

export function rankFor(earned: number): { rank: number; next: number | null } {
  let rank = 0;
  RANKS.forEach((limit, i) => {
    if (earned >= limit) rank = i;
  });
  return { rank, next: RANKS[rank + 1] ?? null };
}

// ---------- today's customers ----------

export interface Visit {
  customer: Customer;
  items: OrderItem[]; // one to four different ingredients
  happiness: number; // mood when they walk in, 0..100
  patience: number; // seconds they will wait once you head to the kitchen
  critic: boolean; // food critic: very strict, tips big, counts double in the weekly review
}

const daySeed = (s: GameState) => `${s.seed}:day:${s.day}`;

function tierWeights(day: number): Record<Tier, number> {
  if (day <= 2) return { 1: 4, 2: 1, 3: 0 };
  if (day <= 4) return { 1: 2, 2: 2, 3: 1 };
  return { 1: 1, 2: 2, 3: 2 };
}

function ratiosFor(day: number): { half: number; ratios: number[] } {
  if (day <= 2) return { half: 0.6, ratios: [0.3, 0.4] };
  if (day <= 5) return { half: 0.35, ratios: [0.2, 0.25, 0.3, 0.35, 0.4] };
  return { half: 0.2, ratios: [0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4] };
}

/** Some "halves" become thirds (from week 2) or quarters (from week 3). Own rng: the rest of the day stays the same. */
function fractionFor(week: number, rng: { next: () => number }): 2 | 3 | 4 {
  const roll = rng.next();
  if (week >= 3 && roll < 0.25) return 4;
  if (week >= 2 && roll < 0.55) return 3;
  return 2;
}

/** How many things a customer asks for: multi-item orders are common, and get bigger each week. */
function itemCount(day: number, roll: number): number {
  const week = weekOf(day);
  if (day <= 1) return roll < 0.5 ? 2 : 1;
  if (week === 1) return day <= 3 ? (roll < 0.15 ? 3 : roll < 0.6 ? 2 : 1) : roll < 0.25 ? 3 : roll < 0.7 ? 2 : 1;
  if (week === 2) return roll < 0.35 ? 3 : roll < 0.8 ? 2 : 1;
  if (week === 3) return roll < 0.4 ? 3 : roll < 0.85 ? 2 : 1;
  return roll < 0.12 ? 4 : roll < 0.45 ? 3 : roll < 0.85 ? 2 : 1;
}

/** Mood when walking in. Furious customers show up from day 7 and more often each week. */
function arrivalHappiness(s: GameState, kind: number, spread: number): number {
  const week = weekOf(s.day);
  const furiousShare = s.day >= 7 ? Math.min(0.3, 0.08 + 0.06 * (week - 1)) : 0;
  const grumpyShare = 0.25;
  let base: number;
  let tough = true; // decor barely reaches the grumpy and furious
  if (kind < furiousShare) base = 4 + spread * 9;
  else if (kind < furiousShare + grumpyShare) base = 16 + spread * 18;
  else {
    tough = false;
    base = kind < 0.72 ? 42 + spread * 28 : 72 + spread * 22;
  }
  const plants = owns(s, 'plants') ? (tough ? 2 : 5) : 0;
  const cat = owns(s, 'cat') ? (tough ? 4 : 15) : 0;
  return Math.round(Math.max(3, Math.min(100, base + plants + cat)));
}

/**
 * Happy customers grade loosely, grumpy ones strictly (0.6x limits at 0, 1.6x at 100).
 * Furious customers (below 15) are strictest of all at 0.45x; critics are 0.5x.
 */
export function leniencyFor(happiness: number, critic = false): number {
  if (critic) return 0.5;
  if (happiness < 15) return 0.45;
  return 0.6 + happiness / 100;
}

/** Grumpy customers are hard to please but tip big when you do: about 2x at 20, 0.9x at 90. */
export const tipMultiplierFor = (happiness: number, critic = false): number =>
  (0.75 + (100 - happiness) / 60) * (critic ? 1.5 : 1);

/** Seconds a customer waits in total: more items buy more time; temper and later weeks cut it. */
export function patienceFor(items: number, happiness: number, week: number, critic: boolean): number {
  const temper = happiness < 15 ? 0.6 : happiness < 35 ? 0.75 : happiness < 60 ? 1 : happiness < 80 ? 1.15 : 1.3;
  const weekly = Math.max(0.6, 1 - 0.12 * (week - 1));
  return Math.round((22 + 14 * items) * temper * weekly * (critic ? 0.85 : 1));
}

/** Today's visits. The same save and day always produce the same customers. */
export function todaysVisits(s: GameState): Visit[] {
  const seed = daySeed(s);
  const rng = createRng(seed);
  const week = weekOf(s.day);
  const pool = unlockedIngredients(s);
  const weights = tierWeights(s.day);
  const { half, ratios } = ratiosFor(s.day);
  const visits: Visit[] = [];
  let lastFirst = '';
  const customers = customersToday(s);
  const criticAt = week >= 3 ? rng.int(1, customers - 1) : -1;
  let multiSoFar = false;
  for (let i = 0; i < customers; i++) {
    let count = itemCount(s.day, rng.next());
    if (s.day === 1 && i === 0) count = 1; // the very first customer keeps it simple
    if (i === customers - 1 && !multiSoFar) count = Math.max(count, 2); // every day has at least one
    count = Math.min(count, pool.length);
    if (count > 1) multiSoFar = true;
    const chosen = new Set<string>();
    const items: OrderItem[] = [];
    for (let k = 0; k < count; k++) {
      const options = pool.filter((d) => !chosen.has(d.id) && !(k === 0 && d.id === lastFirst) && weights[d.tier] > 0);
      const candidates = options.length ? options : pool.filter((d) => !chosen.has(d.id));
      const total = candidates.reduce((sum, d) => sum + (weights[d.tier] || 1), 0);
      let roll = rng.next() * total;
      let def = candidates[0];
      for (const d of candidates) {
        roll -= weights[d.tier] || 1;
        if (roll <= 0) {
          def = d;
          break;
        }
      }
      chosen.add(def.id);
      const ratio = rng.next() < half ? 0.5 : rng.pick(ratios);
      const fraction = ratio === 0.5 ? fractionFor(week, createRng(`${seed}:${i}:${k}:frac`)) : 0;
      items.push(makeItem(def, `${seed}:${i}:${k}`, ratio, rng, fraction));
    }
    lastFirst = items[0].def.id;
    const critic = i === criticAt;
    const happiness = critic ? 40 : arrivalHappiness(s, rng.next(), rng.next());
    visits.push({
      customer: customerFor(seed, i),
      items,
      happiness,
      patience: patienceFor(items.length, happiness, week, critic),
      critic,
    });
  }
  return visits;
}

/** The ingredient the player actually pulled from the pantry (may differ from the order). */
export function pulledItem(s: GameState, visitIndex: number, itemIndex: number, def: IngredientDef, order: OrderItem): OrderItem {
  if (def.id === order.def.id) return order;
  const key = `${daySeed(s)}:${visitIndex}:${itemIndex}:${def.id}`;
  return makeItem(def, `${key}:wrong`, 0.5, createRng(key));
}

// ---------- money and mood ----------

export function priceFor(s: GameState, def: IngredientDef): number {
  const base = { 1: 4, 2: 6, 3: 8 }[def.tier];
  const premium = UPGRADES.some((u) => PREMIUM.has(u.id) && u.ingredients?.includes(def.id));
  return base + (premium ? 4 : 0) + (owns(s, 'art') ? 1 : 0);
}

/** How close a cut was, as a percentage (100 = exact). Measured against the whole, like the grades. */
export function accuracyOf(it: Pick<ServedItem, 'errorGrams' | 'total' | 'wrongItem'>): number {
  if (it.wrongItem) return 0;
  const acc = Math.round((100 - (it.errorGrams / it.total) * 100) * 10) / 10;
  return Number.isFinite(acc) ? Math.max(0, acc) : 0; // very old saves may lack the weights
}

const TIP_SHARE: Record<Grade, number> = { perfect: 0.5, great: 0.25, ok: 0, miss: 0 };
const PAY_SHARE: Record<Grade, number> = { perfect: 1, great: 1, ok: 0.5, miss: 0 };
const HAPPINESS_DELTA: Record<Grade, number> = { perfect: 25, great: 10, ok: -12, miss: -30 };
const WRONG_ITEM_DELTA = -40;

/** Score one weighed piece against the ordered item, judged by this customer. */
export function scoreItem(
  s: GameState,
  item: OrderItem,
  givenDef: IngredientDef,
  givenTotal: number,
  grams: number,
  happiness: number,
  critic = false,
): ServedItem {
  const wrongItem = givenDef.id !== item.def.id;
  const errorGrams = Math.abs(grams - item.target);
  const grade: Grade = wrongItem ? 'miss' : gradeFor((errorGrams / item.total) * 100, leniencyFor(happiness, critic), (s.sharpen ?? 0) * SHARPEN_STEP);
  const price = priceFor(s, item.def);
  const paid = wrongItem ? 0 : Math.ceil(price * PAY_SHARE[grade]);
  const tip = Math.round(price * TIP_SHARE[grade] * tipMultiplierFor(happiness, critic) * (owns(s, 'tipjar') ? 1.25 : 1));
  let delta = wrongItem ? WRONG_ITEM_DELTA : HAPPINESS_DELTA[grade];
  if (delta < 0 && owns(s, 'records')) delta = Math.round(delta / 2);
  return {
    ingredient: item.def.name,
    emoji: item.def.emoji,
    wanted: item.def.id,
    given: givenDef.id,
    total: givenTotal,
    target: item.target,
    grams,
    errorGrams,
    grade,
    wrongItem,
    paid,
    tip,
    delta,
  };
}

/** Combo bonus: from the 2nd perfect cut in a row, +$1 per step, up to +$5 per cut. */
export const comboBonus = (combo: number): number => (combo >= 2 ? Math.min(combo, 5) : 0);

function countCut(st: Stats, it: ServedItem): void {
  if (it.wrongItem) {
    st.streak = 0;
    return;
  }
  const acc = accuracyOf(it);
  st.cuts++;
  st.accSum += acc;
  st.dayCuts++;
  st.dayAcc += acc;
  st.bestAcc = Math.max(st.bestAcc, acc);
  if (it.grade === 'perfect') {
    st.perfects++;
    st.streak++;
    st.bestStreak = Math.max(st.bestStreak, st.streak);
  } else st.streak = 0;
}

export const averageAccuracy = (st: Stats): number | null => (st.cuts ? Math.round((st.accSum / st.cuts) * 10) / 10 : null);

export const takings = (r: Served): number => r.paid + r.tip + r.bonus + (r.speed ?? 0);

/** Patience to start the kitchen with: what was left before a reload, else the customer's full patience. */
export function patienceToResume(s: GameState, full: number): number {
  const w = s.waiting;
  if (!w || w.day !== s.day || w.customer !== s.served.length) return full;
  return Math.min(full, Math.max(0, w.left));
}

/** Remember how much patience the current customer has left. */
export function notePatience(s: GameState, left: number): void {
  s.waiting = { day: s.day, customer: s.served.length, left: Math.round(left * 10) / 10 };
}

function record(s: GameState, result: Served): Served {
  s.waiting = null;
  s.served.push(result);
  s.money += takings(result);
  const st = (s.stats ??= newStats());
  st.customers++;
  st.earned += takings(result);
  if (result.walkedOut) {
    st.walkouts++;
    st.streak = 0;
  } else for (const it of result.items) countCut(st, it);
  const weight = result.critic ? 2 : 1;
  for (let i = 0; i < weight; i++) s.weekMoods.push(result.satisfaction);
  return result;
}

/** Served with at least this share of the customer's patience left: quick-service bonus. */
export const SPEED_SHARE = 0.6;
const SPEED_PAY: Record<Grade, number> = { perfect: 2, great: 1, ok: 0, miss: 0 };

/** Quick-service bonus for an order served with `patienceLeft` (0..1) of the patience still to spare. */
export const speedBonus = (items: ServedItem[], patienceLeft: number): number =>
  patienceLeft >= SPEED_SHARE ? items.reduce((sum, it) => sum + (it.wrongItem ? 0 : SPEED_PAY[it.grade]), 0) : 0;

/** A customer whose whole order was cut perfectly leaves at least this happy. */
export const PERFECT_MOOD_FLOOR = 65;

/** Hand the customer everything: they pay for each item and leave happier or grumpier. */
export function serve(s: GameState, items: ServedItem[], visit: Pick<Visit, 'happiness' | 'critic'>, patienceLeft = 0): Served {
  let bonus = 0;
  let best = 0;
  for (const it of items) {
    s.combo = it.grade === 'perfect' ? s.combo + 1 : 0;
    bonus += comboBonus(s.combo);
    best = Math.max(best, s.combo);
  }
  const paid = items.reduce((sum, r) => sum + r.paid, 0);
  const tip = items.reduce((sum, r) => sum + r.tip, 0);
  const delta = items.reduce((sum, r) => sum + r.delta, 0) / Math.max(1, items.length);
  let satisfaction = Math.round(Math.max(0, Math.min(100, visit.happiness + delta)));
  // an order cut perfectly wins anyone over, however grumpy they walked in
  if (items.length && items.every((it) => it.grade === 'perfect' && !it.wrongItem)) satisfaction = Math.max(satisfaction, PERFECT_MOOD_FLOOR);
  const speed = speedBonus(items, patienceLeft);
  return record(s, { items, paid, tip, bonus, combo: best, speed, start: visit.happiness, satisfaction, walkedOut: false, critic: visit.critic });
}

/** The customer ran out of patience: nothing is paid and they leave fuming. */
export function walkOut(s: GameState, done: ServedItem[], visit: Pick<Visit, 'happiness' | 'critic'>): Served {
  s.combo = 0;
  const satisfaction = Math.max(0, Math.round(visit.happiness - 50));
  return record(s, { items: done, paid: 0, tip: 0, bonus: 0, combo: 0, start: visit.happiness, satisfaction, walkedOut: true, critic: visit.critic });
}

const GRADE_ORDER: Grade[] = ['miss', 'ok', 'great', 'perfect'];

/** One grade for a whole order: the average of its items, rounded down. */
export function overallGrade(items: ServedItem[]): Grade {
  const avg = items.reduce((sum, it) => sum + GRADE_ORDER.indexOf(it.grade), 0) / Math.max(1, items.length);
  return GRADE_ORDER[Math.floor(avg + 1e-9)];
}

// ---------- weekly review ----------

/**
 * Average leaving mood (0..100) needed for each star, by week. The opening week is forgiving;
 * after that the bar stays put and the customers themselves get harder. Calibrated with the
 * balance simulation (tests/balance notes in the README).
 */
export function starLimits(week: number): number[] {
  const four = week === 1 ? 56 : 61;
  return [0, four - 20, four - 10, four, four + 10]; // index = stars - 1
}
export const PASSING_STARS = 4;

export function starsFor(avgMood: number, week = 1): number {
  let stars = 1;
  starLimits(week).forEach((limit, i) => {
    if (avgMood >= limit) stars = i + 1;
  });
  return stars;
}

export const weekAverage = (s: GameState): number | null =>
  s.weekMoods.length ? s.weekMoods.reduce((a, b) => a + b, 0) / s.weekMoods.length : null;

/** Live star estimate for the HUD (null before the first customer of the week). */
export function weekStarsSoFar(s: GameState): number | null {
  const avg = weekAverage(s);
  return avg === null ? null : starsFor(avg, weekOf(s.day));
}

export interface Review {
  week: number;
  stars: number;
  average: number;
  passed: boolean;
}

/** Close the week: score it, and either carry on or close the shop. */
export function reviewWeek(s: GameState): Review {
  const average = weekAverage(s) ?? 0;
  const week = weekOf(s.day);
  const stars = starsFor(average, week);
  const passed = stars >= PASSING_STARS;
  s.weekStars.push(stars);
  s.weekMoods = [];
  if (!passed) s.over = { week, stars };
  return { week, stars, average, passed };
}

export const dayDone = (s: GameState): boolean => s.served.length >= customersToday(s);

export const earnedToday = (s: GameState): number => s.served.reduce((sum, r) => sum + takings(r), 0);

/** Days kept in the records' day log. */
const DAY_LOG = 28;

export function nextDay(s: GameState): void {
  const st = (s.stats ??= newStats());
  const earned = earnedToday(s);
  st.bestDay = Math.max(st.bestDay, earned);
  st.days.push({ day: s.day, earned, acc: st.dayCuts ? Math.round((st.dayAcc / st.dayCuts) * 10) / 10 : 0 });
  if (st.days.length > DAY_LOG) st.days.splice(0, st.days.length - DAY_LOG);
  st.dayCuts = 0;
  st.dayAcc = 0;
  s.day += 1;
  s.served = [];
  s.started = false;
  s.waiting = null;
}
