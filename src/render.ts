// Drawing ingredients on a canvas, and moving shapes between coordinate spaces.

import type { Pt } from './geometry';
import type { Detail, Shape } from './ingredients';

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

export function drawShape(ctx: CanvasRenderingContext2D, shape: Shape): void {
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
        ctx.arc(d.c.x, d.c.y, d.r, 0, Math.PI * 2);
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

  ctx.beginPath();
  tracePoly(ctx, shape.outline);
  ctx.strokeStyle = shape.stroke;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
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
