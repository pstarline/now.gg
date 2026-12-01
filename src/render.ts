// Drawing ingredients on a canvas, and moving shapes between coordinate spaces.

import { bbox, type Pt } from './geometry';
import type { Detail, IngredientDef, Shape } from './ingredients';
import { createRng } from './rng';

/** Warm dark brown used for every outline, so food and characters read as one illustration. */
export const OUTLINE = '#3B2A20';

export type Transform = (p: Pt) => Pt;

/** Apply a similarity transform (rotate/scale/translate) to a shape. `k` scales widths and radii. */
export function transformShape(shape: Shape, f: Transform, k: number): Shape {
  return {
    ...shape,
    outline: shape.outline.map(f),
    details: shape.details.map((d): Detail => {
      switch (d.kind) {
        case 'line':
          return { ...d, pts: d.pts.map(f), width: d.width * k };
        case 'fill':
          return { ...d, pts: d.pts.map(f) };
        case 'circle':
          return { ...d, c: f(d.c), r: d.r * k };
        case 'rim':
          return { ...d, width: d.width * k };
      }
    }),
  };
}

export const rotation = (angle: number): Transform => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
};

export function tracePoly(ctx: CanvasRenderingContext2D, pts: readonly Pt[], close = true): void {
  if (!pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (close) ctx.closePath();
}

export interface DrawStyle {
  outline: number; // px
  shade: boolean;
}

export function drawShape(ctx: CanvasRenderingContext2D, shape: Shape, style: Partial<DrawStyle> = {}): void {
  const outline = style.outline ?? 3;
  ctx.beginPath();
  tracePoly(ctx, shape.outline);
  ctx.fillStyle = shape.fill;
  ctx.fill();

  ctx.save();
  ctx.clip();
  for (const d of shape.details) {
    ctx.beginPath();
    switch (d.kind) {
      case 'line':
        tracePoly(ctx, d.pts, false);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = d.width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        break;
      case 'fill':
        tracePoly(ctx, d.pts);
        ctx.fillStyle = d.color;
        ctx.fill();
        break;
      case 'circle':
        ctx.arc(d.c.x, d.c.y, Math.max(0, d.r), 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
        break;
      case 'rim':
        tracePoly(ctx, shape.outline);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = d.width;
        ctx.lineJoin = 'round';
        ctx.stroke();
        break;
    }
  }
  ctx.restore();

  if (style.shade ?? true) innerShade(ctx, shape.outline);

  ctx.beginPath();
  tracePoly(ctx, shape.outline);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = outline;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/**
 * Soft illustrated shading: a darker band along the lower-right inside edge and a
 * light rim along the upper-left. Done with canvas shadows cast from outside the shape.
 */
function innerShade(ctx: CanvasRenderingContext2D, outline: readonly Pt[]): void {
  const b = bbox(outline);
  const size = Math.max(b.w, b.h);
  const off = Math.min(14, Math.max(2.5, size * 0.05));
  const m = ctx.getTransform();
  const k = Math.hypot(m.a, m.b); // shadows ignore the transform, so scale them by hand
  const hole = new Path2D();
  hole.rect(b.minX - size, b.minY - size, b.w + 2 * size, b.h + 2 * size);
  hole.moveTo(outline[0].x, outline[0].y);
  for (let i = 1; i < outline.length; i++) hole.lineTo(outline[i].x, outline[i].y);
  hole.closePath();

  ctx.save();
  ctx.beginPath();
  tracePoly(ctx, outline);
  ctx.clip();
  ctx.fillStyle = '#000';
  ctx.shadowColor = 'rgba(70, 30, 8, 0.32)';
  ctx.shadowBlur = off * 1.6 * k;
  ctx.shadowOffsetX = -off * 0.9 * k;
  ctx.shadowOffsetY = -off * 1.1 * k;
  ctx.fill(hole, 'evenodd');
  ctx.shadowColor = 'rgba(255, 250, 235, 0.45)';
  ctx.shadowBlur = off * 1.1 * k;
  ctx.shadowOffsetX = off * 0.7 * k;
  ctx.shadowOffsetY = off * 0.7 * k;
  ctx.fill(hole, 'evenodd');
  ctx.restore();
}

/** Stroke just the cut edges of a piece (drawn while clipped to that piece). */
export function strokePiece(ctx: CanvasRenderingContext2D, piece: readonly Pt[], width = 3): void {
  ctx.beginPath();
  tracePoly(ctx, piece);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width * 2; // half of it is clipped away
  ctx.lineJoin = 'round';
  ctx.stroke();
}

const thumbCache = new Map<string, string>();

/** A small picture of an ingredient for the pantry bins (cached data URL). */
export function ingredientThumb(def: IngredientDef, w = 120, h = 84): string {
  const cached = thumbCache.get(def.id);
  if (cached) return cached;
  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(dpr, dpr);
  const shape = def.make(createRng(`thumb:${def.id}`));
  const b = bbox(shape.outline);
  const k = Math.min((w - 12) / b.w, (h - 12) / b.h);
  const cx = w / 2 - (b.minX + b.w / 2) * k;
  const cy = h / 2 - (b.minY + b.h / 2) * k;
  drawShape(ctx, transformShape(shape, (p) => ({ x: p.x * k + cx, y: p.y * k + cy }), k), { outline: 2 });
  const url = canvas.toDataURL('image/png');
  thumbCache.set(def.id, url);
  return url;
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
