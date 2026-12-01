// 2D geometry for slicing: polygon area and cutting a polygon with a straight line.

export interface Pt {
  x: number;
  y: number;
}

export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Pt, b: Pt): number => a.x * b.x + a.y * b.y;
export const len = (a: Pt): number => Math.hypot(a.x, a.y);
export const norm = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};

export function signedArea(poly: readonly Pt[]): number {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  }
  return s / 2;
}

export const area = (poly: readonly Pt[]): number => Math.abs(signedArea(poly));

export function centroid(poly: readonly Pt[]): Pt {
  const a = signedArea(poly);
  if (Math.abs(a) < 1e-9) {
    const s = poly.reduce((acc, p) => add(acc, p), { x: 0, y: 0 });
    return mul(s, 1 / Math.max(1, poly.length));
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j].x * poly[i].y - poly[i].x * poly[j].y;
    cx += (poly[j].x + poly[i].x) * f;
    cy += (poly[j].y + poly[i].y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

export function bbox(poly: readonly Pt[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/**
 * Keep the part of `poly` on the side of the line (through `origin`, normal `n`)
 * where dot(p - origin, n) * side >= 0. Works for concave polygons too: the result
 * may contain zero-width bridges between pieces, which do not change the area.
 */
export function clipHalfPlane(poly: readonly Pt[], origin: Pt, n: Pt, side: 1 | -1): Pt[] {
  const out: Pt[] = [];
  const dist = (p: Pt) => dot(sub(p, origin), n) * side;
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const dc = dist(cur);
    const dp = dist(prev);
    if (dc >= 0) {
      if (dp < 0) out.push(lerpPt(prev, cur, dp / (dp - dc)));
      out.push(cur);
    } else if (dp >= 0) {
      out.push(lerpPt(prev, cur, dp / (dp - dc)));
    }
  }
  return out;
}

const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export interface Split {
  origin: Pt;
  normal: Pt;
  pieces: [Pt[], Pt[]]; // [positive side, negative side]
  areas: [number, number];
}

/** Cut `poly` with the infinite line through a and b. Returns null if the line misses. */
export function splitByLine(poly: readonly Pt[], a: Pt, b: Pt): Split | null {
  const d = sub(b, a);
  if (len(d) < 1e-9) return null;
  const dir = norm(d);
  const normal = { x: -dir.y, y: dir.x };
  const pos = clipHalfPlane(poly, a, normal, 1);
  const neg = clipHalfPlane(poly, a, normal, -1);
  const areas: [number, number] = [pos.length >= 3 ? area(pos) : 0, neg.length >= 3 ? area(neg) : 0];
  const total = area(poly);
  const minPiece = total * 1e-4;
  if (areas[0] <= minPiece || areas[1] <= minPiece) return null;
  return { origin: a, normal, pieces: [pos, neg], areas };
}
