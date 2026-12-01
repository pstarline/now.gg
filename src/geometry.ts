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

export function pointInPolygon(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

interface Hit {
  t: number; // position along the knife segment, 0..1
  edge: number; // polygon edge index (edge i runs from vertex i to i+1)
  p: Pt;
}

/** Where segment a->b crosses the polygon's edges, sorted along the segment. */
function segmentHits(poly: readonly Pt[], a: Pt, b: Pt): Hit[] {
  const hits: Hit[] = [];
  const d = sub(b, a);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const e = sub(q, p);
    const den = d.x * e.y - d.y * e.x;
    if (Math.abs(den) < 1e-12) continue;
    const w = sub(p, a);
    const t = (w.x * e.y - w.y * e.x) / den;
    const u = (w.x * d.y - w.y * d.x) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u < 1) hits.push({ t, edge: i, p: add(a, mul(d, t)) });
  }
  hits.sort((h1, h2) => h1.t - h2.t);
  // a knife passing exactly through a vertex reports it twice
  return hits.filter((h, i) => i === 0 || h.t - hits[i - 1].t > 1e-9);
}

/** Split a simple polygon along a chord whose ends lie on edges i and j. */
function splitAtChord(poly: readonly Pt[], h1: Hit, h2: Hit): [Pt[], Pt[]] | null {
  let [p, q] = h1.edge <= h2.edge ? [h1, h2] : [h2, h1];
  if (p.edge === q.edge) return null;
  const n = poly.length;
  const first: Pt[] = [p.p];
  for (let k = p.edge + 1; k <= q.edge; k++) first.push(poly[k]);
  first.push(q.p);
  const second: Pt[] = [q.p];
  for (let k = q.edge + 1; k <= p.edge + n; k++) second.push(poly[k % n]);
  second.push(p.p);
  return [first, second];
}

export type CutOutcome =
  | { ok: true; pieces: Pt[][]; areas: number[] }
  | { ok: false; reason: 'miss' | 'partial' };

/**
 * Cut exactly along the dragged segment a->b (it is not extended).
 * Only stretches of the segment that enter and leave the shape actually cut;
 * a knife stroke that stops inside the food leaves that part attached.
 * Curved foods can fall into more than two pieces.
 */
export function cutBySegment(poly: readonly Pt[], a: Pt, b: Pt): CutOutcome {
  if (len(sub(b, a)) < 1e-9) return { ok: false, reason: 'miss' };
  const hits = segmentHits(poly, a, b);
  if (!hits.length) return { ok: false, reason: pointInPolygon(a, poly) ? 'partial' : 'miss' };

  // collect chords: consecutive crossings with the inside of the shape between them
  const chords: [Pt, Pt][] = [];
  let inside = pointInPolygon(a, poly);
  let prev: Hit | null = null;
  for (const h of hits) {
    if (inside && prev) chords.push([prev.p, h.p]);
    inside = !inside;
    prev = h;
  }
  if (!chords.length) return { ok: false, reason: 'partial' };

  let pieces: Pt[][] = [poly.slice()];
  for (const [c1, c2] of chords) {
    const mid = mul(add(c1, c2), 0.5);
    const idx = pieces.findIndex((pc) => pointInPolygon(mid, pc));
    if (idx < 0) continue;
    const piece = pieces[idx];
    // re-find the chord ends on this piece's edges, with a little slack at each end
    const dir = norm(sub(c2, c1));
    const slack = len(sub(c2, c1)) * 1e-3 + 1e-9;
    const local = segmentHits(piece, sub(c1, mul(dir, slack)), add(c2, mul(dir, slack)));
    if (local.length < 2) continue;
    const split = splitAtChord(piece, local[0], local[local.length - 1]);
    if (!split) continue;
    pieces.splice(idx, 1, ...split);
  }
  const total = area(poly);
  pieces = pieces.filter((pc) => area(pc) > total * 1e-4);
  if (pieces.length < 2) return { ok: false, reason: 'partial' };
  return { ok: true, pieces, areas: pieces.map(area) };
}

/** A point inside the polygon, good for placing a label (centroid can fall outside curved shapes). */
export function labelPoint(poly: readonly Pt[]): Pt {
  const c = centroid(poly);
  if (pointInPolygon(c, poly)) return c;
  const xs: number[] = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > c.y !== b.y > c.y) xs.push(a.x + ((c.y - a.y) * (b.x - a.x)) / (b.y - a.y));
  }
  xs.sort((x1, x2) => x1 - x2);
  let best = c;
  let width = -1;
  for (let i = 0; i + 1 < xs.length; i += 2) {
    if (xs[i + 1] - xs[i] > width) {
      width = xs[i + 1] - xs[i];
      best = { x: (xs[i] + xs[i + 1]) / 2, y: c.y };
    }
  }
  return best;
}

/** True when no two non-adjacent edges cross (used by tests to vet ingredient outlines). */
export function isSimplePolygon(poly: readonly Pt[]): boolean {
  const n = poly.length;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  for (let i = 0; i < n; i++) {
    const a1 = poly[i];
    const a2 = poly[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const b1 = poly[j];
      const b2 = poly[(j + 1) % n];
      const d1 = cross(b1, b2, a1);
      const d2 = cross(b1, b2, a2);
      const d3 = cross(a1, a2, b1);
      const d4 = cross(a1, a2, b2);
      if (d1 * d2 < 0 && d3 * d4 < 0) return false;
    }
  }
  return true;
}
