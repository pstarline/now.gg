// Ingredient shapes in a flat, minimal style.
// Each ingredient builds an outline (what gets weighed) plus decorative details
// (drawn clipped inside the outline, so they never change the weight).

import { type Pt, add, mul, norm, sub, centroid } from './geometry';
import type { Rng } from './rng';

const TAU = Math.PI * 2;

export type Detail =
  | { kind: 'line'; pts: Pt[]; color: string; width: number }
  | { kind: 'fill'; pts: Pt[]; color: string }
  | { kind: 'circle'; c: Pt; r: number; color: string }
  | { kind: 'rim'; color: string; width: number };

export interface Shape {
  outline: Pt[];
  fill: string;
  stroke: string;
  details: Detail[];
}

export type Tier = 1 | 2 | 3;

export interface IngredientDef {
  id: string;
  name: string;
  emoji: string;
  tier: Tier; // 1 = simple convex, 3 = curved/concave and tricky
  weight: [number, number]; // grams
  make(rng: Rng): Shape;
}

// ---------- shape helpers ----------

/** Smooth periodic noise in [-1, 1]. */
function smoothNoise(rng: Rng, terms = 3): (t: number) => number {
  const comps = Array.from({ length: terms }, (_, i) => ({
    f: i + 2,
    a: rng.range(0.4, 1) / (i + 1),
    p: rng.range(0, TAU),
  }));
  const total = comps.reduce((s, c) => s + c.a, 0);
  return (t) => comps.reduce((s, c) => s + c.a * Math.sin(c.f * t + c.p), 0) / total;
}

function blob(rng: Rng, rx: number, ry: number, amp: number, n = 96): Pt[] {
  const nz = smoothNoise(rng);
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * TAU;
    const r = 1 + amp * nz(t);
    return { x: Math.cos(t) * rx * r, y: Math.sin(t) * ry * r };
  });
}

/** Polyline along a gentle curve, centred on the origin. */
function bentLine(length: number, bend: number, n = 48): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return { x: (t - 0.5) * length, y: -bend * 4 * t * (1 - t) };
  });
}

/** Polyline along a circular arc of radius r spanning `span` radians. */
function arcLine(r: number, span: number, n = 56): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = -span / 2 + (span * i) / (n - 1);
    return { x: r * Math.sin(a), y: r * (1 - Math.cos(a)) };
  });
}

interface Frame {
  p: Pt;
  tan: Pt;
  nor: Pt;
}

function frameAt(center: Pt[], t: number): Frame {
  const i = Math.min(center.length - 1, Math.max(0, Math.round(t * (center.length - 1))));
  const a = center[Math.max(0, i - 1)];
  const b = center[Math.min(center.length - 1, i + 1)];
  const tan = norm(sub(b, a));
  return { p: center[i], tan, nor: { x: -tan.y, y: tan.x } };
}

/** Thick stroke around a centre line, with optional round caps. */
function tube(center: Pt[], halfW: (t: number) => number, capStart: boolean, capEnd: boolean): Pt[] {
  const n = center.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const { p, nor } = frameAt(center, i / (n - 1));
    const w = halfW(i / (n - 1));
    left.push(add(p, mul(nor, w)));
    right.push(sub(p, mul(nor, w)));
  }
  const cap = (f: Frame, w: number, from: number): Pt[] => {
    const base = Math.atan2(f.nor.y, f.nor.x) + from;
    const m = 12;
    return Array.from({ length: m - 1 }, (_, k) => {
      const a = base - (Math.PI * (k + 1)) / m;
      return { x: f.p.x + w * Math.cos(a), y: f.p.y + w * Math.sin(a) };
    });
  };
  const out = [...left];
  if (capEnd) out.push(...cap(frameAt(center, 1), halfW(1), 0));
  out.push(...right.reverse());
  if (capStart) out.push(...cap(frameAt(center, 0), halfW(0), Math.PI));
  return out;
}

function roundedRect(w: number, h: number, r: number): Pt[] {
  const pts: Pt[] = [];
  const corners = [
    { x: w / 2 - r, y: h / 2 - r, a: 0 },
    { x: -w / 2 + r, y: h / 2 - r, a: Math.PI / 2 },
    { x: -w / 2 + r, y: -h / 2 + r, a: Math.PI },
    { x: w / 2 - r, y: -h / 2 + r, a: (3 * Math.PI) / 2 },
  ];
  for (const c of corners) {
    for (let k = 0; k <= 8; k++) {
      const a = c.a + (Math.PI / 2) * (k / 8);
      pts.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    }
  }
  return pts;
}

/** Wobble every vertex slightly so no two days look identical. */
function jitter(rng: Rng, pts: Pt[], amount: number): Pt[] {
  const nz = smoothNoise(rng);
  return pts.map((p, i) => {
    const k = 1 + amount * nz((i / pts.length) * TAU);
    return { x: p.x * k, y: p.y * k };
  });
}

/** Translate outline + details so the outline's centre of mass is at the origin. */
function centred(shape: Shape): Shape {
  const c = centroid(shape.outline);
  const mv = (p: Pt) => sub(p, c);
  return {
    ...shape,
    outline: shape.outline.map(mv),
    details: shape.details.map((d) => {
      if (d.kind === 'line' || d.kind === 'fill') return { ...d, pts: d.pts.map(mv) };
      if (d.kind === 'circle') return { ...d, c: mv(d.c) };
      return d;
    }),
  };
}

const crossLine = (f: Frame, w: number, along = 0): Pt[] => [
  add(add(f.p, mul(f.nor, -w)), mul(f.tan, -along)),
  add(add(f.p, mul(f.nor, w)), mul(f.tan, along)),
];

// ---------- ingredients ----------

const butter: IngredientDef = {
  id: 'butter',
  name: 'Butter',
  emoji: '🧈',
  tier: 1,
  weight: [200, 260],
  make(rng) {
    const w = rng.range(1.7, 2.2);
    const h = rng.range(0.9, 1.1);
    const outline = jitter(rng, roundedRect(w, h, 0.12), 0.02);
    return centred({
      outline,
      fill: '#F9E08B',
      stroke: '#E2BE52',
      details: [
        { kind: 'line', pts: [{ x: -w / 2 + 0.2, y: -h / 2 + 0.18 }, { x: w / 2 - 0.5, y: -h / 2 + 0.18 }], color: '#FFF3C4', width: 0.08 },
      ],
    });
  },
};

const carrot: IngredientDef = {
  id: 'carrot',
  name: 'Carrot',
  emoji: '🥕',
  tier: 1,
  weight: [120, 220],
  make(rng) {
    const length = rng.range(2.3, 2.7);
    const center = bentLine(length, rng.range(-0.15, 0.15));
    const thick = rng.range(0.36, 0.44);
    const outline = tube(center, (t) => 0.04 + (thick - 0.04) * Math.pow(1 - t, 0.85), true, false);
    const details: Detail[] = [];
    for (let k = 0; k < 6; k++) {
      const t = 0.1 + k * 0.13 + rng.range(-0.03, 0.03);
      const f = frameAt(center, t);
      const w = 0.04 + (thick - 0.04) * Math.pow(1 - t, 0.85);
      const side = k % 2 === 0 ? 1 : -1;
      details.push({ kind: 'line', pts: [add(f.p, mul(f.nor, side * w * 0.9)), add(f.p, mul(f.nor, side * w * 0.35))], color: '#DB6F12', width: 0.035 });
    }
    return centred({ outline, fill: '#F38A26', stroke: '#D06A10', details });
  },
};

const baguette: IngredientDef = {
  id: 'baguette',
  name: 'Baguette',
  emoji: '🥖',
  tier: 1,
  weight: [250, 350],
  make(rng) {
    const center = bentLine(rng.range(2.7, 3.1), rng.range(-0.2, 0.2));
    const w = rng.range(0.27, 0.32);
    const outline = tube(center, (t) => w * (1 - 0.3 * Math.pow(2 * t - 1, 8)), true, true);
    const details: Detail[] = [];
    const slashes = 5;
    for (let k = 0; k < slashes; k++) {
      const f = frameAt(center, 0.14 + (0.72 * k) / (slashes - 1));
      details.push({ kind: 'line', pts: crossLine(f, w * 0.45, 0.16), color: '#F3D7A4', width: 0.07 });
    }
    return centred({ outline, fill: '#D9A256', stroke: '#B57F35', details });
  },
};

const cucumber: IngredientDef = {
  id: 'cucumber',
  name: 'Cucumber',
  emoji: '🥒',
  tier: 1,
  weight: [200, 320],
  make(rng) {
    const center = bentLine(rng.range(2.4, 2.8), rng.range(-0.25, 0.25));
    const w = rng.range(0.3, 0.36);
    const outline = tube(center, (t) => w * (0.82 + 0.18 * Math.sin(Math.PI * t)), true, true);
    const details: Detail[] = [];
    for (let k = 0; k < 14; k++) {
      const f = frameAt(center, rng.range(0.08, 0.92));
      details.push({ kind: 'circle', c: add(f.p, mul(f.nor, rng.range(-w * 0.7, w * 0.7))), r: 0.03, color: '#8CC97E' });
    }
    return centred({ outline, fill: '#4F9A49', stroke: '#3A7A35', details });
  },
};

const steak: IngredientDef = {
  id: 'steak',
  name: 'Steak',
  emoji: '🥩',
  tier: 2,
  weight: [350, 650],
  make(rng) {
    const outline = blob(rng, rng.range(1.15, 1.35), rng.range(0.75, 0.9), rng.range(0.1, 0.16));
    const details: Detail[] = [{ kind: 'rim', color: '#F2D8C9', width: 0.24 }];
    for (let k = 0; k < 3; k++) {
      const y0 = rng.range(-0.45, 0.45);
      const x0 = rng.range(-0.8, -0.2);
      const pts = Array.from({ length: 8 }, (_, i) => ({ x: x0 + i * 0.14, y: y0 + Math.sin(i * 1.3 + k) * 0.06 }));
      details.push({ kind: 'line', pts, color: '#E58A80', width: 0.035 });
    }
    return centred({ outline, fill: '#C23B30', stroke: '#9E2B22', details });
  },
};

const cheese: IngredientDef = {
  id: 'cheese',
  name: 'Cheese',
  emoji: '🧀',
  tier: 2,
  weight: [200, 450],
  make(rng) {
    const w = rng.range(2.2, 2.6);
    const h = rng.range(1.1, 1.4);
    const tipLift = rng.range(0, 0.25);
    const raw: Pt[] = [
      { x: -w / 2, y: h / 2 },
      { x: w / 2, y: h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: -w / 2, y: h / 2 - tipLift },
    ];
    // densify so jitter bends edges gently
    const outline: Pt[] = [];
    for (let i = 0; i < raw.length; i++) {
      const a = raw[i];
      const b = raw[(i + 1) % raw.length];
      for (let k = 0; k < 16; k++) outline.push({ x: a.x + ((b.x - a.x) * k) / 16, y: a.y + ((b.y - a.y) * k) / 16 });
    }
    return centred({
      outline: jitter(rng, outline, 0.015),
      fill: '#F7D04E',
      stroke: '#D9A72A',
      details: [{ kind: 'fill', pts: [{ x: w / 2 - 0.16, y: h }, { x: w, y: h }, { x: w, y: -h }, { x: w / 2 - 0.16, y: -h }], color: '#E3A92B' }],
    });
  },
};

const pizza: IngredientDef = {
  id: 'pizza',
  name: 'Pizza slice',
  emoji: '🍕',
  tier: 2,
  weight: [150, 250],
  make(rng) {
    const r = rng.range(2.4, 2.7);
    const half = rng.range(0.32, 0.42);
    const arc = Array.from({ length: 24 }, (_, i) => {
      const a = -half + (2 * half * i) / 23;
      return { x: r * Math.cos(a), y: r * Math.sin(a) };
    });
    const outline = [{ x: 0, y: 0 }, ...arc];
    const crust = Array.from({ length: 24 }, (_, i) => {
      const a = -half - 0.05 + ((2 * half + 0.1) * i) / 23;
      return { x: (r - 0.14) * Math.cos(a), y: (r - 0.14) * Math.sin(a) };
    });
    const details: Detail[] = [{ kind: 'line', pts: crust, color: '#D88B3A', width: 0.34 }];
    for (let k = 0; k < 4; k++) {
      const rr = rng.range(0.8, r - 0.5);
      const a = rng.range(-half * 0.6, half * 0.6);
      details.push({ kind: 'circle', c: { x: rr * Math.cos(a), y: rr * Math.sin(a) }, r: 0.15, color: '#C2392E' });
    }
    return centred({ outline, fill: '#F5C54A', stroke: '#C98A2F', details });
  },
};

const watermelon: IngredientDef = {
  id: 'watermelon',
  name: 'Watermelon',
  emoji: '🍉',
  tier: 2,
  weight: [400, 800],
  make(rng) {
    const r = rng.range(1.3, 1.45);
    const flat = rng.range(0, 0.25); // how much of the circle is cut off
    const a0 = Math.asin(flat);
    const arc = Array.from({ length: 48 }, (_, i) => {
      const a = a0 + ((Math.PI - 2 * a0) * i) / 47;
      return { x: r * Math.cos(a), y: r * Math.sin(a) };
    });
    const ring = (rr: number) =>
      Array.from({ length: 48 }, (_, i) => {
        const a = a0 - 0.1 + ((Math.PI - 2 * a0 + 0.2) * i) / 47;
        return { x: rr * Math.cos(a), y: rr * Math.sin(a) };
      });
    const details: Detail[] = [
      { kind: 'line', pts: ring(r), color: '#3E9B4F', width: 0.28 },
      { kind: 'line', pts: ring(r - 0.2), color: '#D7F0B8', width: 0.12 },
    ];
    for (let k = 0; k < 9; k++) {
      const rr = rng.range(0.35, r - 0.45);
      const a = rng.range(a0 + 0.3, Math.PI - a0 - 0.3);
      details.push({ kind: 'circle', c: { x: rr * Math.cos(a), y: rr * Math.sin(a) }, r: 0.045, color: '#2A2A2A' });
    }
    return centred({ outline: arc, fill: '#EF4C5D', stroke: '#2F7E3E', details });
  },
};

const eggplant: IngredientDef = {
  id: 'eggplant',
  name: 'Eggplant',
  emoji: '🍆',
  tier: 2,
  weight: [250, 400],
  make(rng) {
    const center = bentLine(rng.range(2.0, 2.3), rng.range(0.1, 0.3));
    const thick = rng.range(0.5, 0.6);
    const outline = tube(center, (t) => 0.2 + (thick - 0.2) * Math.pow(Math.sin((Math.PI / 2) * t), 1.4), true, true);
    const start = frameAt(center, 0);
    return centred({
      outline,
      fill: '#6A3E9E',
      stroke: '#4E2A7A',
      details: [
        { kind: 'circle', c: add(start.p, mul(start.tan, 0.12)), r: 0.34, color: '#4E8B3A' },
        { kind: 'line', pts: bentLine(1.2, 0.08).map((p) => ({ x: p.x + 0.3, y: p.y - thick * 0.45 })), color: '#9A72C8', width: 0.06 },
      ],
    });
  },
};

const salmon: IngredientDef = {
  id: 'salmon',
  name: 'Salmon fillet',
  emoji: '🐟',
  tier: 3,
  weight: [500, 900],
  make(rng) {
    const center = bentLine(rng.range(2.8, 3.2), rng.range(-0.3, 0.3));
    const head = rng.range(0.55, 0.65);
    const tail = rng.range(0.14, 0.2);
    const halfW = (t: number) => (head + (tail - head) * t) * (0.86 + 0.14 * Math.sin(Math.PI * t));
    const outline = jitter(rng, tube(center, halfW, true, true), 0.02);
    const details: Detail[] = [];
    for (let k = 1; k <= 7; k++) {
      const t = k / 8.5;
      const f = frameAt(center, t);
      const w = halfW(t);
      details.push({ kind: 'line', pts: [add(f.p, mul(f.nor, -w)), add(add(f.p, mul(f.tan, 0.12)), mul(f.nor, 0)), add(f.p, mul(f.nor, w))], color: '#FFE3D4', width: 0.05 });
    }
    return centred({ outline, fill: '#F7885B', stroke: '#D9663A', details });
  },
};

const sausage: IngredientDef = {
  id: 'sausage',
  name: 'Sausage',
  emoji: '🌭',
  tier: 3,
  weight: [80, 160],
  make(rng) {
    const center = arcLine(rng.range(0.95, 1.15), rng.range(1.6, 2.3));
    const w = rng.range(0.24, 0.29);
    const outline = tube(center, () => w, true, true);
    const highlight = center.slice(8, -8).map((p, i, arr) => {
      const f = frameAt(arr, i / (arr.length - 1));
      return add(p, mul(f.nor, -w * 0.45));
    });
    return centred({
      outline,
      fill: '#B4523A',
      stroke: '#8C3B27',
      details: [{ kind: 'line', pts: highlight, color: '#D9846D', width: 0.06 }],
    });
  },
};

const banana: IngredientDef = {
  id: 'banana',
  name: 'Banana',
  emoji: '🍌',
  tier: 3,
  weight: [110, 170],
  make(rng) {
    const center = arcLine(rng.range(1.1, 1.3), rng.range(1.8, 2.3));
    const thick = rng.range(0.28, 0.34);
    const outline = tube(center, (t) => 0.03 + thick * Math.pow(Math.sin(Math.PI * t), 0.55), true, true);
    const end = center[center.length - 1];
    const start = center[0];
    return centred({
      outline,
      fill: '#F7D548',
      stroke: '#D4AE22',
      details: [
        { kind: 'circle', c: end, r: 0.09, color: '#6B4A1F' },
        { kind: 'circle', c: start, r: 0.07, color: '#4A3A1A' },
        { kind: 'line', pts: center.slice(10, -10), color: '#E9C53A', width: 0.05 },
      ],
    });
  },
};

const croissant: IngredientDef = {
  id: 'croissant',
  name: 'Croissant',
  emoji: '🥐',
  tier: 3,
  weight: [50, 90],
  make(rng) {
    const center = arcLine(rng.range(1.0, 1.1), rng.range(2.1, 2.5));
    const thick = rng.range(0.34, 0.4);
    const bumps = 5;
    const halfW = (t: number) =>
      (0.08 + thick * Math.pow(Math.sin(Math.PI * t), 1.2)) * (1 + 0.06 * Math.cos(TAU * t * bumps));
    const outline = tube(center, halfW, true, true);
    const details: Detail[] = [];
    for (let k = 1; k < bumps; k++) {
      const t = k / bumps;
      details.push({ kind: 'line', pts: crossLine(frameAt(center, t), halfW(t), 0.04), color: '#C47A2C', width: 0.04 });
    }
    return centred({ outline, fill: '#E5A24C', stroke: '#B97528', details });
  },
};

export const INGREDIENTS: readonly IngredientDef[] = [
  butter, carrot, baguette, cucumber,
  steak, cheese, pizza, watermelon, eggplant,
  salmon, sausage, banana, croissant,
];

export const byTier = (tier: Tier) => INGREDIENTS.filter((i) => i.tier === tier);
