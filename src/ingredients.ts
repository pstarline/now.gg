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

/** Small teardrop pointing along angle `a` (used for seeds). */
function seed(c: Pt, a: number, size = 0.095): Pt[] {
  const dir = { x: Math.cos(a), y: Math.sin(a) };
  const nor = { x: -dir.y, y: dir.x };
  return Array.from({ length: 14 }, (_, i) => {
    const t = (i / 14) * TAU;
    const along = Math.cos(t) * size;
    const across = Math.sin(t) * size * 0.55 * (0.55 + 0.45 * Math.cos(t));
    return add(c, add(mul(dir, along), mul(nor, across)));
  });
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
    // seeds sit in tidy arcs, evenly spaced, pointing toward the centre
    const rows = [
      { rr: r * 0.62, count: 7 },
      { rr: r * 0.36, count: 4 },
    ];
    for (const row of rows) {
      for (let k = 0; k < row.count; k++) {
        const a = a0 + 0.35 + ((Math.PI - 2 * a0 - 0.7) * (k + 0.5)) / row.count;
        details.push({ kind: 'fill', pts: seed({ x: row.rr * Math.cos(a), y: row.rr * Math.sin(a) }, a), color: '#2A2A2A' });
      }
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

// ---------- more vegetables ----------

const potato: IngredientDef = {
  id: 'potato',
  name: 'Potato',
  emoji: '🥔',
  tier: 1,
  weight: [150, 300],
  make(rng) {
    const rx = rng.range(1.05, 1.25);
    const ry = rng.range(0.75, 0.9);
    const outline = blob(rng, rx, ry, rng.range(0.06, 0.1));
    const details: Detail[] = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + rng.range(-0.4, 0.4);
      const c = { x: Math.cos(a) * rx * 0.5, y: Math.sin(a) * ry * 0.5 };
      details.push({ kind: 'line', pts: [{ x: c.x - 0.06, y: c.y }, { x: c.x + 0.06, y: c.y - 0.02 }], color: '#9A7444', width: 0.035 });
    }
    return centred({ outline, fill: '#D2A86E', stroke: '#A98049', details });
  },
};

const sweetPotato: IngredientDef = {
  id: 'sweet-potato',
  name: 'Sweet potato',
  emoji: '🍠',
  tier: 1,
  weight: [200, 350],
  make(rng) {
    const center = bentLine(rng.range(2.3, 2.6), rng.range(-0.25, 0.25));
    const thick = rng.range(0.4, 0.48);
    const halfW = (t: number) => 0.1 + thick * Math.pow(Math.sin(Math.PI * t), 0.75);
    const outline = tube(center, halfW, true, true);
    const details: Detail[] = [];
    for (let k = 1; k <= 4; k++) {
      const t = k / 5 + rng.range(-0.04, 0.04);
      const f = frameAt(center, t);
      details.push({ kind: 'line', pts: [add(f.p, mul(f.nor, halfW(t) * 0.2)), add(add(f.p, mul(f.nor, halfW(t) * 0.75)), mul(f.tan, 0.08))], color: '#C2668A', width: 0.035 });
    }
    return centred({ outline, fill: '#A6416A', stroke: '#7C2D4E', details });
  },
};

const tomato: IngredientDef = {
  id: 'tomato',
  name: 'Tomato',
  emoji: '🍅',
  tier: 1,
  weight: [120, 220],
  make(rng) {
    const r = rng.range(0.95, 1.05);
    const outline = blob(rng, r * rng.range(1.02, 1.1), r * 0.92, 0.035);
    const star: Pt[] = Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i / 10) * TAU;
      const rr = i % 2 === 0 ? 0.36 : 0.12;
      return { x: Math.cos(a) * rr, y: -r * 0.55 + Math.sin(a) * rr * 0.7 };
    });
    return centred({
      outline,
      fill: '#E8432F',
      stroke: '#B8301F',
      details: [
        { kind: 'circle', c: { x: -r * 0.45, y: -r * 0.15 }, r: 0.14, color: '#F27A66' },
        { kind: 'fill', pts: star, color: '#4E8B3A' },
      ],
    });
  },
};

const onion: IngredientDef = {
  id: 'onion',
  name: 'Onion',
  emoji: '🧅',
  tier: 1,
  weight: [150, 250],
  make(rng) {
    const nz = smoothNoise(rng);
    const n = 96;
    const outline: Pt[] = Array.from({ length: n }, (_, i) => {
      const t = (i / n) * TAU;
      const top = Math.exp(-Math.pow(Math.atan2(Math.sin(t + Math.PI / 2), Math.cos(t + Math.PI / 2)), 2) / 0.06);
      const r = (1 + 0.03 * nz(t)) * (1 + 0.35 * top);
      return { x: Math.cos(t) * r * 0.98, y: Math.sin(t) * r };
    });
    const details: Detail[] = [-0.55, -0.2, 0.2, 0.55].map((x) => ({
      kind: 'line' as const,
      pts: Array.from({ length: 12 }, (_, i) => {
        const y = -0.95 + (1.9 * i) / 11;
        return { x: x * Math.sqrt(Math.max(0, 1 - y * y)) * 1.15, y };
      }),
      color: '#EAC08A',
      width: 0.035,
    }));
    return centred({ outline, fill: '#D69D58', stroke: '#A8732F', details });
  },
};

const corn: IngredientDef = {
  id: 'corn',
  name: 'Corn',
  emoji: '🌽',
  tier: 1,
  weight: [200, 320],
  make(rng) {
    const length = rng.range(2.4, 2.8);
    const center = bentLine(length, rng.range(-0.08, 0.08));
    const w = rng.range(0.34, 0.4);
    const halfW = (t: number) => w * (1 - 0.35 * Math.pow(t, 3));
    const outline = tube(center, halfW, true, true);
    const details: Detail[] = [];
    const cols = 15;
    for (let c = 0; c < cols; c++) {
      const t = 0.04 + (0.92 * c) / (cols - 1);
      const f = frameAt(center, t);
      for (let row = -2; row <= 2; row++) {
        const off = (row + (c % 2) * 0.5 - 0.25) * halfW(t) * 0.38;
        details.push({ kind: 'circle', c: add(f.p, mul(f.nor, off)), r: 0.065, color: '#F9DE74' });
      }
    }
    return centred({ outline, fill: '#F1C531', stroke: '#C99A15', details });
  },
};

const bellPepper: IngredientDef = {
  id: 'bell-pepper',
  name: 'Bell pepper',
  emoji: '🫑',
  tier: 2,
  weight: [150, 250],
  make(rng) {
    const red = rng.next() < 0.5;
    const phase = rng.range(0, TAU);
    const nz = smoothNoise(rng);
    const n = 96;
    const outline: Pt[] = Array.from({ length: n }, (_, i) => {
      const t = (i / n) * TAU;
      const lobes = 0.1 * Math.cos(3 * t + phase);
      const r = 1 + lobes + 0.03 * nz(t);
      return { x: Math.cos(t) * r * 0.95, y: Math.sin(t) * r * 1.05 };
    });
    return centred({
      outline,
      fill: red ? '#D93A2B' : '#2F9E45',
      stroke: red ? '#A82619' : '#1F7A31',
      details: [
        { kind: 'line', pts: [{ x: -0.35, y: -0.6 }, { x: -0.42, y: 0.4 }], color: red ? '#EE6B5C' : '#5BBE6C', width: 0.08 },
        { kind: 'circle', c: { x: 0, y: -1.12 }, r: 0.42, color: '#2D6B2A' },
      ],
    });
  },
};

const chili: IngredientDef = {
  id: 'chili',
  name: 'Chili pepper',
  emoji: '🌶️',
  tier: 3,
  weight: [20, 40],
  make(rng) {
    const center = arcLine(rng.range(1.3, 1.6), rng.range(1.2, 1.6));
    const thick = rng.range(0.26, 0.32);
    const outline = tube(center, (t) => 0.025 + thick * Math.pow(1 - t, 0.7), true, false);
    const start = frameAt(center, 0);
    return centred({
      outline,
      fill: '#D6262A',
      stroke: '#A51C1F',
      details: [
        { kind: 'circle', c: add(start.p, mul(start.tan, -0.05)), r: thick * 0.95, color: '#3F8A34' },
        { kind: 'line', pts: center.slice(12, 34).map((p, i, arr) => add(p, mul(frameAt(arr, i / (arr.length - 1)).nor, -0.08))), color: '#EE5A57', width: 0.05 },
      ],
    });
  },
};

const broccoli: IngredientDef = {
  id: 'broccoli',
  name: 'Broccoli',
  emoji: '🥦',
  tier: 3,
  weight: [250, 450],
  make(rng) {
    const R = rng.range(0.82, 0.92);
    const bumps = rng.int(5, 7);
    const phase = rng.range(0, 1);
    const stemW = rng.range(0.2, 0.26);
    const c = { x: 0, y: -0.2 };
    const crown: Pt[] = [];
    const n = 80;
    for (let i = 0; i <= n; i++) {
      const a = 0.75 * Math.PI + (1.5 * Math.PI * i) / n;
      const bump = Math.abs(Math.sin((a - 0.75 * Math.PI) * bumps * 0.66 + phase));
      const r = R * (0.9 + 0.12 * Math.sqrt(bump));
      crown.push({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
    }
    const outline: Pt[] = [
      { x: -stemW, y: 1.2 },
      { x: -stemW * 0.85, y: 0.5 },
      ...crown,
      { x: stemW * 0.85, y: 0.5 },
      { x: stemW, y: 1.2 },
    ];
    const details: Detail[] = [
      { kind: 'fill', pts: [{ x: -1, y: 0.42 }, { x: 1, y: 0.42 }, { x: 1, y: 2 }, { x: -1, y: 2 }], color: '#9CCB6B' },
    ];
    for (let k = 0; k < 7; k++) {
      const a = Math.PI + (Math.PI * (k + 0.5)) / 7;
      details.push({ kind: 'circle', c: { x: c.x + R * 0.55 * Math.cos(a), y: c.y + R * 0.55 * Math.sin(a) }, r: 0.17, color: '#4FA046' });
    }
    return centred({ outline, fill: '#3B8A3B', stroke: '#2A6A2A', details });
  },
};

const mushroom: IngredientDef = {
  id: 'mushroom',
  name: 'Mushroom',
  emoji: '🍄',
  tier: 3,
  weight: [30, 70],
  make(rng) {
    const capW = rng.range(1.0, 1.15);
    const capH = rng.range(0.65, 0.8);
    const stemW = rng.range(0.24, 0.3);
    const stemH = rng.range(0.8, 1.0);
    const dome: Pt[] = Array.from({ length: 40 }, (_, i) => {
      const a = Math.PI + (Math.PI * i) / 39;
      return { x: capW * Math.cos(a), y: capH * Math.sin(a) };
    });
    const outline: Pt[] = [
      { x: -stemW * 1.1, y: stemH },
      { x: -stemW, y: 0.12 },
      { x: -capW * 0.9, y: 0.12 },
      ...dome,
      { x: capW * 0.9, y: 0.12 },
      { x: stemW, y: 0.12 },
      { x: stemW * 1.1, y: stemH },
    ];
    return centred({
      outline,
      fill: '#B98559',
      stroke: '#8E6239',
      details: [
        { kind: 'fill', pts: [{ x: -2, y: 0.02 }, { x: 2, y: 0.02 }, { x: 2, y: 3 }, { x: -2, y: 3 }], color: '#EFE2CD' },
        { kind: 'line', pts: dome.slice(8, 32).map((p) => ({ x: p.x * 0.72, y: p.y * 0.72 })), color: '#CFA37A', width: 0.06 },
      ],
    });
  },
};

const bokChoy: IngredientDef = {
  id: 'bok-choy',
  name: 'Bok choy',
  emoji: '🥬',
  tier: 3,
  weight: [150, 300],
  make(rng) {
    const length = rng.range(2.6, 3.0);
    const center = bentLine(length, rng.range(-0.15, 0.15));
    const leaf = rng.range(0.55, 0.65);
    const halfW = (t: number) =>
      t < 0.45 ? 0.2 + 0.08 * t : 0.236 + (leaf - 0.236) * Math.pow(Math.sin((Math.PI * (t - 0.45)) / 0.62), 0.8) * (1 + 0.05 * Math.sin(40 * t));
    const outline = tube(center, halfW, true, true);
    const split = (0.42 - 0.5) * length;
    return centred({
      outline,
      fill: '#E4F0D0',
      stroke: '#5E9C4E',
      details: [
        { kind: 'fill', pts: [{ x: split, y: -2 }, { x: 3, y: -2 }, { x: 3, y: 2 }, { x: split, y: 2 }], color: '#3F9A4E' },
        { kind: 'line', pts: center.slice(4, -3), color: '#D2E8B8', width: 0.08 },
      ],
    });
  },
};

// ---------- more meat & seafood ----------

const chickenBreast: IngredientDef = {
  id: 'chicken-breast',
  name: 'Chicken breast',
  emoji: '🐔',
  tier: 2,
  weight: [200, 350],
  make(rng) {
    const center = bentLine(rng.range(2.2, 2.5), rng.range(0.15, 0.35));
    const head = rng.range(0.55, 0.65);
    const halfW = (t: number) => (0.14 + (head - 0.14) * Math.pow(1 - t, 0.6)) * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, t + 0.3)));
    const outline = jitter(rng, tube(center, halfW, true, true), 0.02);
    const details: Detail[] = [];
    for (let k = 1; k <= 3; k++) {
      const t = k / 4.5;
      const f = frameAt(center, t);
      details.push({ kind: 'line', pts: crossLine(f, halfW(t) * 0.5, 0.18), color: '#FADCCD', width: 0.05 });
    }
    return centred({ outline, fill: '#F2BFA8', stroke: '#D6957C', details });
  },
};

const porkBelly: IngredientDef = {
  id: 'pork-belly',
  name: 'Pork belly',
  emoji: '🐖',
  tier: 2,
  weight: [300, 600],
  make(rng) {
    const w = rng.range(2.0, 2.4);
    const h = rng.range(1.0, 1.2);
    const outline = jitter(rng, roundedRect(w, h, 0.08), 0.025);
    const band = (y: number, amp: number, phase: number): Pt[] =>
      Array.from({ length: 24 }, (_, i) => {
        const x = -w / 2 - 0.2 + ((w + 0.4) * i) / 23;
        return { x, y: y + amp * Math.sin(x * 2.4 + phase) };
      });
    return centred({
      outline,
      fill: '#D7766A',
      stroke: '#A85246',
      details: [
        { kind: 'line', pts: band(-h * 0.22, 0.04, rng.range(0, TAU)), color: '#F6E4D6', width: 0.16 },
        { kind: 'line', pts: band(h * 0.12, 0.05, rng.range(0, TAU)), color: '#F6E4D6', width: 0.12 },
        { kind: 'line', pts: band(h * 0.36, 0.03, rng.range(0, TAU)), color: '#F6E4D6', width: 0.1 },
        { kind: 'line', pts: band(-h / 2, 0, 0), color: '#C98B5A', width: 0.22 },
      ],
    });
  },
};

const tuna: IngredientDef = {
  id: 'tuna',
  name: 'Tuna block',
  emoji: '🍣',
  tier: 2,
  weight: [200, 400],
  make(rng) {
    const w = rng.range(2.0, 2.4);
    const h = rng.range(0.9, 1.1);
    const skew = rng.range(0.1, 0.3);
    const raw: Pt[] = [
      { x: -w / 2 + skew, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2 - skew, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ];
    const outline: Pt[] = [];
    for (let i = 0; i < 4; i++) {
      const a = raw[i];
      const b = raw[(i + 1) % 4];
      for (let k = 0; k < 12; k++) outline.push({ x: a.x + ((b.x - a.x) * k) / 12, y: a.y + ((b.y - a.y) * k) / 12 });
    }
    const details: Detail[] = [];
    for (let k = 0; k < 4; k++) {
      const x0 = -w / 2 + 0.3 + k * (w / 4.2);
      details.push({ kind: 'line', pts: Array.from({ length: 10 }, (_, i) => ({ x: x0 + Math.sin(i * 0.5) * 0.18, y: -h / 2 + (h * i) / 9 })), color: '#E07484', width: 0.04 });
    }
    return centred({ outline: jitter(rng, outline, 0.015), fill: '#C7384C', stroke: '#9C2437', details });
  },
};

const ham: IngredientDef = {
  id: 'ham',
  name: 'Roast ham',
  emoji: '🍖',
  tier: 2,
  weight: [500, 900],
  make(rng) {
    const outline = blob(rng, rng.range(1.15, 1.3), rng.range(0.85, 0.95), rng.range(0.06, 0.1));
    return centred({
      outline,
      fill: '#EA9C8C',
      stroke: '#8A4A22',
      details: [
        { kind: 'rim', color: '#B7672F', width: 0.32 },
        { kind: 'circle', c: { x: rng.range(-0.3, 0.3), y: rng.range(-0.2, 0.2) }, r: 0.1, color: '#F3EBDD' },
        { kind: 'line', pts: bentLine(1.1, 0.15).map((p) => ({ x: p.x, y: p.y + 0.35 })), color: '#F2B9AC', width: 0.05 },
      ],
    });
  },
};

const shrimp: IngredientDef = {
  id: 'shrimp',
  name: 'Shrimp',
  emoji: '🦐',
  tier: 3,
  weight: [20, 40],
  make(rng) {
    const center = arcLine(rng.range(0.72, 0.8), rng.range(3.3, 3.7));
    const halfW = (t: number) => 0.09 + 0.24 * (1 - t) + (t > 0.88 ? (t - 0.88) * 1.6 : 0);
    const outline = tube(center, halfW, true, false);
    const details: Detail[] = [];
    for (let k = 1; k <= 6; k++) {
      const t = k / 7.5;
      details.push({ kind: 'line', pts: crossLine(frameAt(center, t), halfW(t), 0.03), color: '#FFC2A3', width: 0.035 });
    }
    return centred({ outline, fill: '#F58A5B', stroke: '#D4643A', details });
  },
};

const bacon: IngredientDef = {
  id: 'bacon',
  name: 'Bacon',
  emoji: '🥓',
  tier: 3,
  weight: [30, 60],
  make(rng) {
    const length = rng.range(2.8, 3.2);
    const waves = rng.range(1.2, 1.8);
    const amp = rng.range(0.1, 0.16);
    const center: Pt[] = Array.from({ length: 64 }, (_, i) => {
      const t = i / 63;
      return { x: (t - 0.5) * length, y: amp * Math.sin(TAU * waves * t) };
    });
    const w = rng.range(0.26, 0.3);
    const outline = tube(center, () => w, false, false);
    const offsetLine = (k: number) => center.map((p, i) => add(p, mul(frameAt(center, i / 63).nor, k)));
    return centred({
      outline,
      fill: '#D4544A',
      stroke: '#A63A31',
      details: [
        { kind: 'line', pts: offsetLine(w * 0.35), color: '#F6D6C8', width: 0.09 },
        { kind: 'line', pts: offsetLine(-w * 0.55), color: '#F6D6C8', width: 0.06 },
      ],
    });
  },
};

const drumstick: IngredientDef = {
  id: 'drumstick',
  name: 'Drumstick',
  emoji: '🍗',
  tier: 3,
  weight: [100, 180],
  make(rng) {
    const length = 2.6;
    const center = bentLine(length, rng.range(-0.1, 0.1));
    const meat = rng.range(0.5, 0.58);
    const neck = 0.62;
    const halfW = (t: number) => {
      if (t < neck) return 0.1 + meat * Math.pow(Math.sin((Math.PI * (t + 0.08)) / 0.7), 0.6);
      if (t < 0.9) return 0.1;
      return 0.1 + 0.11 * Math.sin(((t - 0.9) / 0.1) * (Math.PI / 2));
    };
    const outline = tube(center, halfW, true, true);
    const boneX = (neck - 0.5) * length;
    return centred({
      outline,
      fill: '#C97B3E',
      stroke: '#9A5626',
      details: [
        { kind: 'fill', pts: [{ x: boneX, y: -2 }, { x: 3, y: -2 }, { x: 3, y: 2 }, { x: boneX, y: 2 }], color: '#F2E8D5' },
        { kind: 'line', pts: bentLine(0.9, 0.12).map((p) => ({ x: p.x - 0.55, y: p.y - 0.18 })), color: '#E3A066', width: 0.07 },
      ],
    });
  },
};

export const INGREDIENTS: readonly IngredientDef[] = [
  // tier 1: simple shapes
  butter, carrot, baguette, cucumber, potato, sweetPotato, tomato, onion, corn,
  // tier 2: irregular
  steak, cheese, pizza, watermelon, eggplant, bellPepper, chickenBreast, porkBelly, tuna, ham,
  // tier 3: curved or concave
  salmon, sausage, banana, croissant, chili, broccoli, mushroom, bokChoy, shrimp, bacon, drumstick,
];

export const byTier = (tier: Tier) => INGREDIENTS.filter((i) => i.tier === tier);
