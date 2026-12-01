// Builds the day's order: 5 ingredients, getting harder, each with a target weight.

import { INGREDIENTS, byTier, type IngredientDef, type Shape, type Tier } from './ingredients';
import { createRng } from './rng';

export interface OrderItem {
  def: IngredientDef;
  shape: Shape;
  angle: number; // radians the ingredient is rotated on the board
  total: number; // grams
  target: number; // grams
  isHalf: boolean;
}

export interface Order {
  seed: string;
  number: number; // 0 for practice orders
  practice: boolean;
  items: OrderItem[];
}

// Slot plan: which tier and which target fractions each of the 5 cuts uses.
const SLOTS: { tier: Tier; ratios: number[] }[] = [
  { tier: 1, ratios: [0.5] },
  { tier: 2, ratios: [0.25, 0.3, 0.35, 0.4] },
  { tier: 2, ratios: [0.2, 0.3, 0.4, 0.45] },
  { tier: 3, ratios: [0.2, 0.25, 0.3, 0.4] },
  { tier: 3, ratios: [0.1, 0.15, 0.2, 0.25] },
];

export function makeOrder(seed: string, number: number, practice = false): Order {
  const rng = createRng(`eyeball-chef:${seed}`);
  const used = new Set<string>();
  const items = SLOTS.map((slot, i): OrderItem => {
    const pool = byTier(slot.tier).filter((d) => !used.has(d.id));
    const def = rng.pick(pool.length ? pool : INGREDIENTS);
    used.add(def.id);
    const shape = def.make(createRng(`${seed}:shape:${i}`));
    const angle = i === 0 ? rng.range(-0.2, 0.2) : rng.range(0, Math.PI * 2);
    const total = Math.round(rng.range(def.weight[0], def.weight[1]) / 10) * 10;
    const ratio = rng.pick(slot.ratios);
    const isHalf = ratio === 0.5;
    const step = total >= 200 ? 10 : 5;
    const target = isHalf ? total / 2 : Math.max(step, Math.round((total * ratio) / step) * step);
    return { def, shape, angle, total, target, isHalf };
  });
  return { seed, number, practice, items };
}

/** Big instruction on the cutting board. */
export const targetLabel = (item: OrderItem): string => (item.isHalf ? 'Cut in half' : `Cut a ${item.target}g piece`);

/** Short form for the order ticket. */
export const ticketLabel = (item: OrderItem): string => (item.isHalf ? 'In half' : `${item.target}g piece`);
