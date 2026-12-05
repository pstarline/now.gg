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
  fraction: 0 | 2 | 3 | 4; // cut into equal parts (2 = half, 3 = a third, 4 = a quarter); 0 = by weight
}


/**
 * Build an order for `def`. `ratio` is the wanted share of the whole (0.5 = cut in half).
 * `fraction` asks for equal parts instead (3 = a third); a ratio of 0.5 always means a half.
 */
export function makeItem(def: IngredientDef, seed: string, ratio: number, rng: Rng, fraction: 0 | 2 | 3 | 4 = ratio === 0.5 ? 2 : 0): OrderItem {
  const shape = def.make(createRng(`${seed}:shape:${def.id}`));
  const isHalf = fraction === 2;
  const angle = fraction ? rng.range(-0.25, 0.25) : rng.range(0, Math.PI * 2);
  const total = Math.round(rng.range(def.weight[0], def.weight[1]) / 10) * 10;
  const step = total >= 200 ? 10 : 5;
  const target = fraction ? Math.round(total / fraction) : Math.max(step, Math.round((total * ratio) / step) * step);
  return { def, shape, angle, total, target, isHalf, fraction };
}

/** Short form for the order ticket. */
export const ticketLabel = (item: OrderItem): string =>
  item.fraction === 2 ? t('order.half') : item.fraction === 3 ? t('order.third') : item.fraction === 4 ? t('order.quarter') : t('order.piece', { t: item.target });
