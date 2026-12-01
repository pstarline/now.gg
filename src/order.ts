// One customer's order: which ingredient, how heavy the whole piece is, and how much they want.

import type { IngredientDef, Shape } from './ingredients';
import { t } from './i18n';
import { createRng, type Rng } from './rng';

export interface OrderItem {
  def: IngredientDef;
  shape: Shape;
  angle: number; // radians the ingredient is rotated on the board
  total: number; // grams
  target: number; // grams
  isHalf: boolean;
}

/** Build an order for `def`. `ratio` is the wanted share of the whole (0.5 = cut in half). */
export function makeItem(def: IngredientDef, seed: string, ratio: number, rng: Rng): OrderItem {
  const shape = def.make(createRng(`${seed}:shape:${def.id}`));
  const isHalf = ratio === 0.5;
  const angle = isHalf ? rng.range(-0.25, 0.25) : rng.range(0, Math.PI * 2);
  const total = Math.round(rng.range(def.weight[0], def.weight[1]) / 10) * 10;
  const step = total >= 200 ? 10 : 5;
  const target = isHalf ? total / 2 : Math.max(step, Math.round((total * ratio) / step) * step);
  return { def, shape, angle, total, target, isHalf };
}

/** Short form for the order ticket. */
export const ticketLabel = (item: OrderItem): string => (item.isHalf ? t('order.half') : t('order.piece', { t: item.target }));
