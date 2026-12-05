// The counter: a cutting board on top and a kitchen scale below.
// Phases: cut (drag a knife stroke) -> choose (tap a piece) -> weigh (piece flies onto the scale).

import type { OrderItem } from './order';
import { type Pt, add, area, bbox, centroid, cutBySegment, dot, len, mul, norm, pointInPolygon, sub } from './geometry';
import { t } from './i18n';
import type { Shape } from './ingredients';
import { drawShape, OUTLINE, rotation, roundRectPath, strokePiece, tracePoly, transformShape } from './render';
import type { Grade } from './scoring';

export const GRADE_COLOR: Record<Grade, string> = {
  perfect: '#2E9E5B',
  great: '#D9A514',
  ok: '#EB8226',
  miss: '#D6433A',
};

const MIN_DRAG_PX = 24;
const TAP_SLOP_PX = 48; // in the choose phase a stroke shorter than this that cuts nothing still counts as a tap
const SPLIT_MS = 380;
const FLY_MS = 520;
const SETTLE_MS = 1000;
const SLOWMO = 1.8; // a perfect cut settles this much slower, for the drama
const SPARKLE_MS = 900;
const MAX_PIECES = 6; // trimming stops here, so the board stays readable
const BOARD_SHARE = 0.62; // portrait: top part is the board; landscape: left part

type Phase = 'cut' | 'choose' | 'weigh' | 'done';

interface Pieces {
  shapes: Pt[][]; // local (rotated, unscaled) coordinates
  grams: number[];
  base: Pt[]; // where each piece already sits (screen px), from earlier cuts
  push: Pt[]; // unit direction each piece slides apart after its latest cut
  cutAt: number[];
}

/** What the game thinks of a piece before it lands, so the scale can celebrate a perfect cut. */
export interface Verdict {
  grade: Grade;
  accuracy: number;
  label: string;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export class Cutter {
  private readonly ctx: CanvasRenderingContext2D;
  private item: OrderItem | null = null;
  private local: Shape | null = null; // rotated ingredient, unscaled
  private placed: Shape | null = null; // in screen pixels
  private w = 0;
  private h = 0;
  private scale = 1;
  private center: Pt = { x: 0, y: 0 };
  private phase: Phase = 'cut';
  private drag: { a: Pt; b: Pt } | null = null;
  private pieces: Pieces | null = null;
  private selected = -1;
  private weighStart = 0;
  private reported = false;
  private landed = false;
  private missAt = -Infinity;
  private missText = '';
  private raf = 0;
  hint: string | null = null;
  private topInset = 0; // room kept free at the top for the order ticket
  private press: { p: Pt; hit: number } | null = null; // a tap (weigh) or the start of a trim
  private verdict: Verdict | null = null;
  private sparkleAt = -Infinity;

  /** Fired once the knife stroke has split the food. */
  onCut: () => void = () => {};
  /** Fired when a piece already cut is trimmed again. */
  onTrim: () => void = () => {};
  /** Asked when a piece is picked: how the customer will judge that many grams. */
  judge: (grams: number) => Verdict | null = () => null;
  /** Fired when a perfect cut finishes settling (after the slow-motion). */
  onPerfect: () => void = () => {};
  /** Fired when a knife stroke misses or stops inside the food. */
  onMiss: () => void = () => {};
  /** Fired when the chosen piece touches down on the scale. */
  onLand: () => void = () => {};
  /** Fired when the scale settles, with the exact weight of the piece on it. */
  onWeighed: (grams: number) => void = () => {};

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', () => {
      this.drag = null;
      this.press = null;
      this.requestDraw();
    });
    new ResizeObserver(() => this.layout()).observe(canvas);
  }

  /** Put an ingredient on the board, or clear it (null) while waiting for one. */
  load(item: OrderItem | null): void {
    this.item = item;
    this.local = item ? transformShape(item.shape, rotation(item.angle), 1) : null;
    this.placed = null;
    this.phase = 'cut';
    this.pieces = null;
    this.selected = -1;
    this.reported = false;
    this.drag = null;
    this.press = null;
    this.verdict = null;
    this.sparkleAt = -Infinity;
    this.missAt = -Infinity;
    this.layout();
  }

  // ---------- layout ----------

  private get landscape(): boolean {
    return this.w > this.h * 1.15;
  }

  /** Where the cutting board sits in the canvas. */
  private get boardRect() {
    return this.landscape
      ? { x: 0, y: this.topInset, w: this.w * BOARD_SHARE, h: this.h - this.topInset }
      : { x: 0, y: this.topInset, w: this.w, h: this.h * BOARD_SHARE - this.topInset };
  }

  /** Keep the top `px` of the canvas clear (the order ticket sits there) and re-fit the board. */
  setTopInset(px: number): void {
    const next = Math.max(0, Math.round(px));
    if (next === this.topInset) return;
    this.topInset = next;
    this.layout();
  }

  /** Repaint (e.g. after the language changed). */
  refresh(): void {
    this.requestDraw();
  }

  /** True once the knife has gone through (the ingredient can no longer be swapped). */
  get isCut(): boolean {
    return this.pieces !== null;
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
      const br = this.boardRect;
      // never zero or negative: right after a screen change the board can briefly have no room
      this.scale = Math.max(0.05, Math.min((br.w * 0.8) / b.w, (br.h * 0.7) / b.h));
      const mid = { x: b.minX + b.w / 2, y: b.minY + b.h / 2 };
      this.center = sub({ x: br.x + br.w / 2, y: br.y + br.h / 2 + 6 }, mul(mid, this.scale));
      this.placed = transformShape(this.local, this.toScreen, this.scale);
    }
    this.requestDraw();
  }

  private toScreen = (p: Pt): Pt => add(mul(p, this.scale), this.center);
  private toLocal = (p: Pt): Pt => mul(sub(p, this.center), 1 / this.scale);

  private scaleGeom() {
    if (this.landscape) {
      const regionX = this.w * BOARD_SHARE;
      const regionW = this.w - regionX;
      const width = Math.min(regionW * 0.8, 230);
      const baseH = Math.min(this.h * 0.3, 110);
      const baseTop = this.h * 0.52;
      return { cx: regionX + regionW / 2, width, baseTop, baseH, plateY: baseTop - 18 };
    }
    const regionTop = this.h * BOARD_SHARE;
    const regionH = this.h - regionTop;
    const width = Math.min(this.w * 0.64, 260);
    const baseTop = regionTop + regionH * 0.4;
    const baseH = Math.max(40, this.h - 10 - baseTop);
    const plateY = baseTop - 18;
    return { cx: this.w / 2, width, baseTop, baseH, plateY };
  }

  // ---------- input ----------

  private pointer(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private pieceOffset(i: number): Pt {
    const p = this.pieces!;
    const t = Math.min(1, (performance.now() - p.cutAt[i]) / SPLIT_MS);
    return add(p.base[i], mul(p.push[i], (p.base[i].x || p.base[i].y ? 10 : 14) * easeOut(t)));
  }

  private down = (e: PointerEvent) => {
    if (!this.local) return;
    const p = this.pointer(e);
    if (this.phase === 'choose' && this.pieces) {
      // a tap weighs the piece; a drag across one trims it (decided when the finger lifts)
      this.canvas.setPointerCapture(e.pointerId);
      this.press = { p, hit: this.pieceAt(p) };
      this.drag = { a: p, b: p };
      this.requestDraw();
      return;
    }
    if (this.phase !== 'cut') return;
    this.canvas.setPointerCapture(e.pointerId);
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
    const press = this.press;
    this.press = null;
    if (this.phase === 'choose' && press) {
      const moved = len(sub(b, a));
      // a short stroke that cuts nothing was a sloppy tap: weigh the piece it started on
      if (moved < MIN_DRAG_PX || (!this.trim(a, b, moved < TAP_SLOP_PX && press.hit >= 0) && moved < TAP_SLOP_PX && press.hit >= 0)) {
        if (press.hit >= 0) this.weigh(press.hit);
        else this.requestDraw();
      }
      return;
    }
    if (len(sub(b, a)) < MIN_DRAG_PX) {
      this.requestDraw();
      return;
    }
    const la = this.toLocal(a);
    const lb = this.toLocal(b);
    const outcome = cutBySegment(this.local.outline, la, lb);
    if (!outcome.ok) {
      this.missAt = performance.now();
      this.onMiss();
      this.missText = outcome.reason === 'miss' ? t('cut.miss') : t('cut.partial');
      navigator.vibrate?.([10, 40, 10]);
      this.requestDraw();
      return;
    }
    const totalArea = area(this.local.outline);
    const dir = norm(sub(lb, la));
    const normal = { x: -dir.y, y: dir.x };
    const now = performance.now();
    this.pieces = {
      shapes: outcome.pieces,
      grams: outcome.areas.map((x) => (x / totalArea) * this.item!.total),
      base: outcome.pieces.map(() => ({ x: 0, y: 0 })),
      push: outcome.pieces.map((pc) => mul(normal, dot(sub(centroid(pc), la), normal) >= 0 ? 1 : -1)),
      cutAt: outcome.pieces.map(() => now),
    };
    this.phase = 'choose';
    navigator.vibrate?.(18);
    this.onCut();
    this.requestDraw();
  };

  /** A knife stroke in the choose phase: every piece it goes all the way through splits again. */
  private trim(a: Pt, b: Pt, quiet = false): boolean {
    const p = this.pieces!;
    const totalArea = area(this.local!.outline);
    const now = performance.now();
    let cut = false;
    let partial = false;
    for (let i = p.shapes.length - 1; i >= 0; i--) {
      if (p.shapes.length >= MAX_PIECES) break;
      const off = this.pieceOffset(i);
      const la = this.toLocal(sub(a, off));
      const lb = this.toLocal(sub(b, off));
      const outcome = cutBySegment(p.shapes[i], la, lb);
      if (!outcome.ok) {
        if (outcome.reason !== 'miss') partial = true;
        continue;
      }
      const dir = norm(sub(lb, la));
      const normal = { x: -dir.y, y: dir.x };
      p.shapes.splice(i, 1, ...outcome.pieces);
      p.grams.splice(i, 1, ...outcome.areas.map((x) => (x / totalArea) * this.item!.total));
      p.base.splice(i, 1, ...outcome.pieces.map(() => off));
      p.push.splice(i, 1, ...outcome.pieces.map((pc) => mul(normal, dot(sub(centroid(pc), la), normal) >= 0 ? 1 : -1)));
      p.cutAt.splice(i, 1, ...outcome.pieces.map(() => now));
      cut = true;
    }
    if (cut) {
      navigator.vibrate?.(14);
      this.onTrim();
    } else if (!quiet && (partial || p.shapes.length < MAX_PIECES)) {
      this.missAt = now;
      this.missText = partial ? t('cut.partial') : t('cut.miss');
      this.onMiss();
    }
    this.requestDraw();
    return cut;
  }

  /** The piece under the finger, or the nearest one within a fingertip's reach (thin slices are hard to hit). */
  private pieceAt(p: Pt): number {
    const TOUCH_SLOP = 28;
    let best = -1;
    let bestDist = TOUCH_SLOP;
    this.pieces!.shapes.forEach((pc, i) => {
      const q = sub(p, this.pieceOffset(i));
      const screen = pc.map(this.toScreen);
      if (pointInPolygon(q, screen)) {
        best = i;
        bestDist = -1;
        return;
      }
      if (bestDist < 0) return;
      for (let k = 0; k < screen.length; k++) {
        const d = distToSegment(q, screen[k], screen[(k + 1) % screen.length]);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
    });
    return best;
  }

  private weigh(i: number): void {
    this.verdict = this.judge(this.pieces!.grams[i]);
    this.selected = i;
    this.phase = 'weigh';
    this.landed = false;
    this.weighStart = performance.now();
    navigator.vibrate?.(10);
    this.requestDraw();
  }

  // ---------- drawing ----------

  private requestDraw(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }

  private ink(): string {
    return getComputedStyle(this.canvas).getPropertyValue('--ink').trim() || '#28201A';
  }

  private draw(): void {
    const { ctx } = this;
    const now = performance.now();
    ctx.clearRect(0, 0, this.w, this.h);
    if (!this.placed || !this.local) {
      this.drawEmptyBoard();
      this.drawScale(0, 0);
      return;
    }

    let animating = false;
    this.drawBoard();

    // weighing: where the chosen piece is and what the scale reads
    let reading = 0;
    let dip = 0;
    let fly: ReturnType<Cutter['flyPath']> | null = null;
    if (this.phase === 'weigh' || this.phase === 'done') {
      const e = now - this.weighStart;
      const t = Math.min(1, e / FLY_MS);
      fly = this.flyPath(1 - Math.pow(1 - t, 3));
      const slow = this.verdict?.grade === 'perfect' ? SLOWMO : 1;
      const settle = (e - FLY_MS) / slow; // scale time: a perfect cut wobbles in slow motion
      if (settle > 0 && !this.landed) {
        this.landed = true;
        this.onLand();
      }
      if (settle > 0) {
        const grams = this.pieces!.grams[this.selected];
        const s = Math.min(1, settle / SETTLE_MS);
        // a real scale overshoots and wobbles before it settles
        const wobble = Math.exp(-settle / 160) * Math.cos(settle / 55);
        reading = s >= 1 ? grams : Math.max(0, grams * (1 - wobble));
        dip = 3 * (1 - Math.exp(-settle / 60)) + 2 * Math.exp(-settle / 120) * Math.sin(settle / 40);
        if (s >= 1 && !this.reported) {
          this.reported = true;
          this.phase = 'done';
          if (this.verdict?.grade === 'perfect') {
            this.sparkleAt = now;
            navigator.vibrate?.([20, 40, 60]);
            this.onPerfect();
          } else navigator.vibrate?.(12);
          this.onWeighed(grams);
        }
      }
      animating = e < FLY_MS + SETTLE_MS * slow + 50;
    }

    if (!this.pieces) {
      drawShape(ctx, this.placed);
      if (this.drag) this.drawKnife(this.drag.a, this.drag.b);
    } else {
      this.pieces.shapes.forEach((pc, i) => {
        if (i === this.selected) return;
        this.drawPiece(pc, this.pieceOffset(i), this.phase === 'choose' ? 1 : 0.45);
      });
      if (now - Math.max(...this.pieces.cutAt) < SPLIT_MS) animating = true;
      if (this.drag && this.phase === 'choose' && len(sub(this.drag.b, this.drag.a)) >= MIN_DRAG_PX) this.drawKnife(this.drag.a, this.drag.b);
    }

    this.drawScale(reading, dip);

    if (fly && this.selected >= 0) {
      const pc = this.pieces!.shapes[this.selected];
      const pos = add(fly.from, mul(sub(fly.to, fly.from), fly.t));
      const k = 1 + (fly.k - 1) * fly.t;
      const c = this.pieceCenter(pc);
      ctx.save();
      ctx.translate(pos.x, pos.y + (fly.t >= 1 ? dip : 0));
      ctx.scale(k, k);
      ctx.translate(-c.x, -c.y);
      const screen = pc.map(this.toScreen);
      ctx.beginPath();
      tracePoly(ctx, screen);
      ctx.clip();
      drawShape(ctx, this.placed);
      strokePiece(ctx, screen);
      ctx.restore();
    }

    const sparkleAge = now - this.sparkleAt;
    if (sparkleAge < SPARKLE_MS) {
      this.drawSparkles(sparkleAge / SPARKLE_MS);
      animating = true;
    }

    if (this.phase === 'cut' && !this.drag && this.hint) this.drawHint(this.hint);
    if (this.phase === 'choose') this.drawHint(t('cut.choose'));
    if (this.phase === 'done' && this.verdict) this.drawBanner(this.verdict.label, GRADE_COLOR[this.verdict.grade], 1);

    const missAge = now - this.missAt;
    if (missAge < 1400) {
      this.drawBanner(this.missText, GRADE_COLOR.miss, 1 - Math.max(0, missAge - 1000) / 400);
      animating = true;
    }
    if (animating) this.requestDraw();
  }

  /** A burst of stars from the scale plate, with a gold ring on the display. */
  private drawSparkles(t: number): void {
    const { ctx } = this;
    const g = this.scaleGeom();
    const cx = g.cx;
    const cy = g.plateY - 10;
    const fade = 1 - t;
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + (i % 2) * 0.2;
      const dist = (i % 2 ? 46 : 70) * easeOut(t) + 10;
      const x = cx + Math.cos(ang) * dist * 1.3;
      const y = cy + Math.sin(ang) * dist * 0.8 - 20 * t;
      const r = (i % 3 === 0 ? 7 : 5) * (0.6 + 0.6 * fade);
      ctx.globalAlpha = fade;
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : '#FFD54A';
      star(ctx, x, y, r);
      ctx.fill();
    }
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#FFD54A';
    ctx.lineWidth = 4;
    const dw = g.width * 0.6;
    const dh = Math.min(44, g.baseH * 0.55);
    roundRectPath(ctx, cx - dw / 2 - 4, g.baseTop + (g.baseH - dh) / 2 - 4, dw + 8, dh + 8, 10);
    ctx.stroke();
    ctx.restore();
  }

  private pieceCenter(pc: Pt[]): Pt {
    const b = bbox(pc.map(this.toScreen));
    return { x: b.minX + b.w / 2, y: b.minY + b.h / 2 };
  }

  /** From the piece's spot on the board to the middle of the scale plate, shrinking to fit. */
  private flyPath(t: number) {
    const pc = this.pieces!.shapes[this.selected];
    const b = bbox(pc.map(this.toScreen));
    const g = this.scaleGeom();
    const room = this.landscape ? Math.max(30, g.plateY - this.topInset - 10) : Math.max(30, g.plateY - this.h * BOARD_SHARE);
    const k = Math.min(1, (g.width * 0.85) / b.w, 100 / b.h, room / b.h);
    const from = add(this.pieceCenter(pc), this.pieceOffset(this.selected));
    const to = { x: g.cx, y: g.plateY - 6 - (b.h * k) / 2 };
    return { from, to, k, t };
  }

  private drawPiece(pc: Pt[], offset: Pt, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(offset.x, offset.y);
    const screen = pc.map(this.toScreen);
    ctx.beginPath();
    tracePoly(ctx, screen);
    ctx.clip();
    ctx.globalAlpha = alpha;
    drawShape(ctx, this.placed!);
    strokePiece(ctx, screen);
    ctx.restore();
  }

  private boardFrame(x: number, y: number, w: number, h: number): void {
    const { ctx } = this;
    roundRectPath(ctx, x, y + 7, w, h, 22);
    ctx.fillStyle = 'rgba(90, 50, 20, 0.22)';
    ctx.fill();
    roundRectPath(ctx, x, y, w, h, 22);
    ctx.fillStyle = '#E9CFA3';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.stroke();
    // wood grain
    ctx.save();
    roundRectPath(ctx, x, y, w, h, 22);
    ctx.clip();
    ctx.strokeStyle = 'rgba(150, 95, 45, 0.25)';
    ctx.lineWidth = 2;
    for (let gy = y + 18; gy < y + h; gy += 26) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.bezierCurveTo(x + w * 0.3, gy - 6, x + w * 0.6, gy + 6, x + w, gy - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEmptyBoard(): void {
    const br = this.boardRect;
    const w = br.w * 0.82;
    const h = br.h * 0.68;
    this.boardFrame(br.x + (br.w - w) / 2, br.y + (br.h - h) / 2, w, h);
    const { ctx } = this;
    ctx.save();
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = OUTLINE;
    ctx.globalAlpha = 0.55;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.landscape ? t('cut.empty') : t('cut.empty').replace(' →', ''), br.x + br.w / 2, br.y + br.h / 2);
    ctx.restore();
  }

  private drawBoard(): void {
    const b = bbox(this.placed!.outline);
    const br = this.boardRect;
    const pad = 26;
    const x = Math.max(br.x + 6, b.minX - pad);
    const y = Math.max(br.y + 4, b.minY - pad);
    const w = Math.min(br.x + br.w - 6, b.maxX + pad) - x;
    const h = Math.min(br.y + br.h - 10, b.maxY + pad) - y;
    this.boardFrame(x, y, w, h);
  }

  private drawScale(reading: number, dip: number): void {
    const { ctx } = this;
    const g = this.scaleGeom();
    const left = g.cx - g.width / 2;
    // stem + plate
    ctx.fillStyle = '#AEB6BE';
    ctx.fillRect(g.cx - 10, g.plateY + dip, 20, g.baseTop - g.plateY);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.strokeRect(g.cx - 10, g.plateY + dip, 20, g.baseTop - g.plateY);
    roundRectPath(ctx, left - g.width * 0.06, g.plateY - 6 + dip, g.width * 1.12, 10, 5);
    ctx.fillStyle = '#C9D0D6';
    ctx.fill();
    ctx.stroke();
    // body
    roundRectPath(ctx, left, g.baseTop + 5, g.width, g.baseH, 18);
    ctx.fillStyle = 'rgba(40, 50, 60, 0.18)';
    ctx.fill();
    roundRectPath(ctx, left, g.baseTop, g.width, g.baseH, 18);
    ctx.fillStyle = '#E3B864';
    ctx.fill();
    ctx.stroke();
    // display
    const dw = g.width * 0.6;
    const dh = Math.min(44, g.baseH * 0.55);
    const dx = g.cx - dw / 2;
    const dy = g.baseTop + (g.baseH - dh) / 2;
    roundRectPath(ctx, dx, dy, dw, dh, 8);
    ctx.fillStyle = '#1F2A25';
    ctx.fill();
    ctx.stroke();
    ctx.font = `700 ${Math.round(dh * 0.58)}px ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7CF29A';
    ctx.fillText(`${Math.round(reading)} g`, dx + dw - 12, dy + dh / 2 + 1);
  }

  private drawKnife(a: Pt, b: Pt): void {
    const { ctx } = this;
    if (len(sub(b, a)) < 2) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#FFFFFF';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 7;
    ctx.beginPath();
    tracePoly(ctx, [a, b], false);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = this.ink();
    ctx.lineWidth = 3;
    ctx.beginPath();
    tracePoly(ctx, [a, b], false);
    ctx.stroke();
    ctx.fillStyle = this.ink();
    ctx.beginPath();
    ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawHint(text: string): void {
    const { ctx } = this;
    const br = this.boardRect;
    ctx.save();
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    const w = ctx.measureText(text).width + 24;
    const cx = br.x + br.w / 2;
    const y = this.landscape ? br.y + br.h - 34 : br.y + br.h + 4;
    roundRectPath(ctx, cx - w / 2, y, w, 28, 14);
    ctx.fillStyle = 'rgba(255, 248, 236, 0.92)';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = OUTLINE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, y + 15);
    ctx.restore();
  }

  private drawBanner(text: string, color: string, alpha: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    const w = ctx.measureText(text).width + 28;
    const cx = this.boardRect.x + this.boardRect.w / 2;
    roundRectPath(ctx, cx - w / 2, this.boardRect.y + 8, w, 34, 17);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, this.boardRect.y + 25);
    ctx.restore();
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 ? r * 0.38 : r;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  return len(sub(p, add(a, mul(ab, t))));
}
