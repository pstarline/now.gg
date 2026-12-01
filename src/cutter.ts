// The cutting board: shows one ingredient, lets the player drag a knife line,
// then splits it and animates both pieces apart with their weights.

import type { OrderItem } from './daily';
import { type Pt, add, area, bbox, centroid, len, mul, norm, splitByLine, sub, type Split } from './geometry';
import type { Shape } from './ingredients';
import { drawShape, rotation, roundRectPath, tracePoly, transformShape } from './render';
import type { CutResult, Grade } from './scoring';

export const GRADE_COLOR: Record<Grade, string> = {
  perfect: '#2E9E5B',
  great: '#D9A514',
  ok: '#EB8226',
  miss: '#D6433A',
};

const MIN_DRAG_PX = 24;
const SPLIT_MS = 420;
const COUNT_MS = 700;

interface CutState {
  split: Split; // in local (rotated, unscaled) coordinates
  grams: [number, number];
  chosen: 0 | 1;
  grade: Grade;
  startedAt: number;
}

export class Cutter {
  private readonly ctx: CanvasRenderingContext2D;
  private item: OrderItem | null = null;
  private local: Shape | null = null; // rotated ingredient, unscaled
  private placed: Shape | null = null; // in screen pixels
  private w = 0;
  private h = 0;
  private scale = 1;
  private center: Pt = { x: 0, y: 0 };
  private drag: { a: Pt; b: Pt } | null = null;
  private cut: CutState | null = null;
  private missAt = -Infinity;
  private raf = 0;
  hint: string | null = null;

  /** Called with both piece weights when a valid cut lands. Must return the scored result. */
  onCut: (grams: [number, number]) => CutResult = () => {
    throw new Error('onCut not set');
  };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', () => {
      this.drag = null;
      this.requestDraw();
    });
    new ResizeObserver(() => this.layout()).observe(canvas);
  }

  load(item: OrderItem): void {
    this.item = item;
    this.local = transformShape(item.shape, rotation(item.angle), 1);
    this.cut = null;
    this.drag = null;
    this.missAt = -Infinity;
    this.layout();
  }

  get isCut(): boolean {
    return this.cut !== null;
  }

  private layout(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.local) {
      const b = bbox(this.local.outline);
      this.scale = Math.min((this.w * 0.8) / b.w, (this.h * 0.72) / b.h);
      const mid = { x: b.minX + b.w / 2, y: b.minY + b.h / 2 };
      this.center = sub({ x: this.w / 2, y: this.h / 2 }, mul(mid, this.scale));
      this.placed = transformShape(this.local, this.toScreen, this.scale);
    }
    this.requestDraw();
  }

  private toScreen = (p: Pt): Pt => add(mul(p, this.scale), this.center);
  private toLocal = (p: Pt): Pt => mul(sub(p, this.center), 1 / this.scale);

  private pointer(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down = (e: PointerEvent) => {
    if (this.cut || !this.local) return;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.pointer(e);
    this.drag = { a: p, b: p };
    this.requestDraw();
  };

  private move = (e: PointerEvent) => {
    if (!this.drag) return;
    this.drag.b = this.pointer(e);
    this.requestDraw();
  };

  private up = (e: PointerEvent) => {
    if (!this.drag || !this.local || !this.item) return;
    this.drag.b = this.pointer(e);
    const { a, b } = this.drag;
    this.drag = null;
    if (len(sub(b, a)) < MIN_DRAG_PX) {
      this.requestDraw();
      return;
    }
    const split = splitByLine(this.local.outline, this.toLocal(a), this.toLocal(b));
    if (!split) {
      this.missAt = performance.now();
      navigator.vibrate?.([10, 40, 10]);
      this.requestDraw();
      return;
    }
    const totalArea = area(this.local.outline);
    const grams: [number, number] = [
      (split.areas[0] / totalArea) * this.item.total,
      (split.areas[1] / totalArea) * this.item.total,
    ];
    const result = this.onCut(grams);
    const target = this.item.target;
    const chosen = Math.abs(grams[0] - target) <= Math.abs(grams[1] - target) ? 0 : 1;
    this.cut = { split, grams, chosen, grade: result.grade, startedAt: performance.now() };
    navigator.vibrate?.(18);
    this.requestDraw();
  };

  private requestDraw(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private draw(): void {
    const { ctx } = this;
    const now = performance.now();
    ctx.clearRect(0, 0, this.w, this.h);
    if (!this.placed || !this.local) return;

    this.drawBoard();

    let animating = false;
    if (this.cut) {
      animating = this.drawCut(now);
    } else {
      drawShape(ctx, this.placed);
      if (this.drag) this.drawKnife(this.drag.a, this.drag.b);
      else if (this.hint) this.drawHint(this.hint);
    }

    const missAge = now - this.missAt;
    if (missAge < 1400) {
      this.drawBanner('Missed! Slice across the food.', GRADE_COLOR.miss, 1 - Math.max(0, missAge - 1000) / 400);
      animating = true;
    }
    if (animating) this.requestDraw();
  }

  private drawBoard(): void {
    const b = bbox(this.placed!.outline);
    const pad = 22;
    const x = Math.max(8, b.minX - pad);
    const y = Math.max(8, b.minY - pad);
    const w = Math.min(this.w - 8, b.maxX + pad) - x;
    const h = Math.min(this.h - 8, b.maxY + pad) - y;
    roundRectPath(this.ctx, x, y + 6, w, h, 22);
    this.ctx.fillStyle = 'rgba(120, 80, 40, 0.18)';
    this.ctx.fill();
    roundRectPath(this.ctx, x, y, w, h, 22);
    this.ctx.fillStyle = '#EBD6B3';
    this.ctx.fill();
  }

  private ink(): string {
    return getComputedStyle(this.canvas).getPropertyValue('--ink').trim() || '#28201A';
  }

  private drawKnife(a: Pt, b: Pt): void {
    const { ctx } = this;
    const ink = this.ink();
    const d = sub(b, a);
    if (len(d) < 2) return;
    const dir = norm(d);
    const far = Math.hypot(this.w, this.h);
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.beginPath();
    tracePoly(ctx, [sub(a, mul(dir, far)), add(a, mul(dir, far))], false);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    tracePoly(ctx, [a, b], false);
    ctx.stroke();
    ctx.restore();
  }

  private drawCut(now: number): boolean {
    const { ctx } = this;
    const cut = this.cut!;
    const t = Math.min(1, (now - cut.startedAt) / SPLIT_MS);
    const ease = 1 - Math.pow(1 - t, 3);
    const gap = 14 * ease;
    const origin = this.toScreen(cut.split.origin);
    const n = cut.split.normal; // uniform scale keeps directions
    const dir = { x: n.y, y: -n.x };
    const far = Math.hypot(this.w, this.h) * 2;

    ([1, -1] as const).forEach((side, i) => {
      const offset = mul(n, side * gap);
      ctx.save();
      ctx.translate(offset.x, offset.y);
      ctx.beginPath();
      tracePoly(ctx, [
        sub(origin, mul(dir, far)),
        add(origin, mul(dir, far)),
        add(add(origin, mul(dir, far)), mul(n, side * far)),
        add(sub(origin, mul(dir, far)), mul(n, side * far)),
      ]);
      ctx.clip();
      ctx.globalAlpha = i === cut.chosen ? 1 : 0.55 + 0.45 * (1 - ease);
      drawShape(ctx, this.placed!);
      ctx.restore();
    });

    const tc = Math.min(1, Math.max(0, (now - cut.startedAt - 150) / COUNT_MS));
    const countEase = 1 - Math.pow(1 - tc, 2);
    ([1, -1] as const).forEach((side, i) => {
      const piece = cut.split.pieces[i];
      const c = add(this.toScreen(centroid(piece)), mul(n, side * gap));
      const grams = Math.round(cut.grams[i] * countEase);
      this.drawPill(c, `${grams}g`, i === cut.chosen ? GRADE_COLOR[cut.grade] : null);
    });
    return t < 1 || tc < 1;
  }

  private drawPill(c: Pt, text: string, color: string | null): void {
    const { ctx } = this;
    ctx.font = '700 17px ui-rounded, system-ui, -apple-system, sans-serif';
    const w = ctx.measureText(text).width + 22;
    const h = 30;
    const x = Math.min(this.w - w - 6, Math.max(6, c.x - w / 2));
    const y = Math.min(this.h - h - 6, Math.max(6, c.y - h / 2));
    roundRectPath(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = color ?? 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
    ctx.fillStyle = color ? '#FFFFFF' : '#5B5048';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  }

  private drawHint(text: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.font = '600 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = this.ink();
    ctx.globalAlpha = 0.6;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(text, this.w / 2, this.h - 10);
    ctx.restore();
  }

  private drawBanner(text: string, color: string, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    const w = ctx.measureText(text).width + 28;
    roundRectPath(ctx, (this.w - w) / 2, 12, w, 34, 17);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, this.w / 2, 30);
    ctx.restore();
  }
}
