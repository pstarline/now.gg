// The shop's progress: days, money, upgrades, and what each day's customers order.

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
  { id: 'fruit', name: 'Fruit stand', icon: '🍉', price: 25, description: 'Watermelon and bananas.', ingredients: ['watermelon', 'banana'] },
  { id: 'bakery', name: 'Bakery shelf', icon: '🥐', price: 35, description: 'Croissants and pizza slices.', ingredients: ['croissant', 'pizza'] },
  {
    id: 'garden',
    name: 'Garden crate',
    icon: '🥦',
    price: 50,
    description: 'Nine more vegetables, from onions to bok choy.',
    ingredients: ['onion', 'corn', 'sweet-potato', 'eggplant', 'bell-pepper', 'broccoli', 'mushroom', 'bok-choy', 'chili'],
  },
  {
    id: 'butcher',
    name: "Butcher's block",
    icon: '🍖',
    price: 70,
    description: 'Chicken, pork belly, ham, drumsticks, sausage and bacon. Meat pays more.',
    ingredients: ['chicken-breast', 'pork-belly', 'ham', 'drumstick', 'sausage', 'bacon'],
  },
  { id: 'fish', name: 'Fishmonger', icon: '🐟', price: 90, description: 'Salmon, tuna and shrimp. The best-paying orders.', ingredients: ['salmon', 'tuna', 'shrimp'] },
  { id: 'plants', name: 'Potted plants', icon: '🪴', price: 20, description: 'A cosier counter. Customers are 5% happier.' },
  { id: 'tipjar', name: 'Tip jar', icon: '🫙', price: 40, description: 'Customers tip 25% more.' },
  { id: 'neon', name: 'Neon OPEN sign', icon: '💡', price: 80, description: 'One more customer every day.' },
];

const PREMIUM = new Set(['butcher', 'fish']);

// ---------- state ----------

export interface Served {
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
  satisfaction: number; // 0..100
}

export interface GameState {
  v: 1;
  seed: string; // makes every save's customers different but stable across reloads
  day: number;
  money: number;
  owned: string[];
  served: Served[]; // today's customers so far
  ratings: number[]; // satisfaction of recent customers, newest last
  started: boolean; // today's shop is open
}

export const newGame = (seed = `${Date.now()}-${Math.random()}`): GameState => ({
  v: 1,
  seed,
  day: 1,
  money: 0,
  owned: [],
  served: [],
  ratings: [],
  started: false,
});

export const owns = (s: GameState, id: string) => s.owned.includes(id);

export function unlockedIngredients(s: GameState): IngredientDef[] {
  const ids = new Set(STARTER_INGREDIENTS);
  for (const u of UPGRADES) if (owns(s, u.id)) u.ingredients?.forEach((i) => ids.add(i));
  return INGREDIENTS.filter((d) => ids.has(d.id));
}

export function customersToday(s: GameState): number {
  return Math.min(8, 3 + Math.floor((s.day - 1) / 2)) + (owns(s, 'neon') ? 1 : 0);
}

export function buy(s: GameState, id: string): boolean {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || owns(s, id) || s.money < u.price) return false;
  s.money -= u.price;
  s.owned.push(id);
  return true;
}

// ---------- today's customers ----------

export interface Visit {
  customer: Customer;
  item: OrderItem;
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

/** Today's visits. The same save and day always produce the same customers. */
export function todaysVisits(s: GameState): Visit[] {
  const seed = daySeed(s);
  const rng = createRng(seed);
  const pool = unlockedIngredients(s);
  const weights = tierWeights(s.day);
  const { half, ratios } = ratiosFor(s.day);
  const visits: Visit[] = [];
  let last = '';
  for (let i = 0; i < customersToday(s); i++) {
    const options = pool.filter((d) => d.id !== last && weights[d.tier] > 0);
    const candidates = options.length ? options : pool;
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
    last = def.id;
    const ratio = rng.next() < half ? 0.5 : rng.pick(ratios);
    visits.push({ customer: customerFor(seed, i), item: makeItem(def, `${seed}:${i}`, ratio, rng) });
  }
  return visits;
}

/** The ingredient the player actually pulled from the pantry (may differ from the order). */
export function pulledItem(s: GameState, visitIndex: number, def: IngredientDef, order: OrderItem): OrderItem {
  if (def.id === order.def.id) return order;
  return makeItem(def, `${daySeed(s)}:${visitIndex}:wrong`, 0.5, createRng(`${daySeed(s)}:${visitIndex}:${def.id}`));
}

// ---------- money ----------

export function priceFor(def: IngredientDef): number {
  const base = { 1: 4, 2: 6, 3: 8 }[def.tier];
  const premium = UPGRADES.some((u) => PREMIUM.has(u.id) && u.ingredients?.includes(def.id));
  return base + (premium ? 4 : 0);
}

const TIP_SHARE: Record<Grade, number> = { perfect: 0.5, great: 0.25, ok: 0, miss: 0 };
const SATISFACTION: Record<Grade, number> = { perfect: 100, great: 85, ok: 60, miss: 20 };

/** Settle one customer: score the weighed piece, pay, tip, and how happy they are. */
export function serve(s: GameState, visit: Visit, givenDef: IngredientDef, givenTotal: number, grams: number): Served {
  const { item } = visit;
  const wrongItem = givenDef.id !== item.def.id;
  const errorGrams = Math.abs(grams - item.target);
  const grade: Grade = wrongItem ? 'miss' : gradeFor((errorGrams / item.total) * 100);
  const price = priceFor(item.def);
  const paid = wrongItem || grade === 'miss' ? 0 : price;
  const tip = Math.round(price * TIP_SHARE[grade] * (owns(s, 'tipjar') ? 1.25 : 1));
  const bonus = owns(s, 'plants') ? 5 : 0;
  const satisfaction = wrongItem ? 0 : Math.min(100, SATISFACTION[grade] + bonus);
  const result: Served = {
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
    satisfaction,
  };
  s.served.push(result);
  s.money += paid + tip;
  s.ratings = [...s.ratings, satisfaction].slice(-30);
  return result;
}

export const rating = (s: GameState): number | null =>
  s.ratings.length ? Math.round(s.ratings.reduce((a, b) => a + b, 0) / s.ratings.length) : null;

export const dayDone = (s: GameState): boolean => s.served.length >= customersToday(s);

export const earnedToday = (s: GameState): number => s.served.reduce((sum, r) => sum + r.paid + r.tip, 0);

export function nextDay(s: GameState): void {
  s.day += 1;
  s.served = [];
  s.started = false;
}
