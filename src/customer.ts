// Customers: warm, outlined upper-body characters drawn as SVG, plus what they say.
// Everything comes from a seed, so a save's customers stay the same across reloads.

import type { OrderItem } from './order';
import { fillLine, getLang, ingredientName, joinList, lines } from './i18n';
import { createRng } from './rng';
import type { Grade } from './scoring';

export type Mood = 'neutral' | 'happy' | 'delighted' | 'unhappy';

type HairStyle = 'short' | 'curly' | 'bob' | 'bun' | 'ponytail' | 'cap' | 'beanie' | 'bald';

export interface Customer {
  name: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  shirt: string;
  hat: string;
  glasses: boolean;
  facial: 'none' | 'mustache' | 'beard';
}

export const INK = '#3B2A20';

const NAMES = ['Mina', 'Leo', 'Ava', 'Omar', 'Yuna', 'Theo', 'Sofia', 'Kai', 'Nora', 'Ravi', 'Ellie', 'Jun', 'Maya', 'Felix', 'Iris', 'Hugo', 'Bea', 'Dante', 'Lena', 'Tomas'];
const SKINS = ['#F8D8BC', '#EDBE98', '#D19A6E', '#A9714B', '#7A4E35'];
const HAIRS = ['#2E211A', '#5C3B24', '#9A5A2C', '#D6AE68', '#8C8580', '#B8472E', '#3C3F57'];
const SHIRTS = ['#4C86C6', '#4FA56B', '#9466C9', '#E2A63A', '#D8584E', '#2E9AA6', '#E07A45', '#6C7A89'];
const HATS = ['#D8584E', '#2E9AA6', '#E2A63A', '#4C86C6', '#7A5BA8'];
const STYLES: HairStyle[] = ['short', 'curly', 'bob', 'bun', 'ponytail', 'cap', 'beanie', 'bald'];

export function customerFor(seed: string, index: number): Customer {
  const rng = createRng(`${seed}:customer:${index}`);
  // shuffle once per day so no two customers on the same day share a name
  const names = createRng(`${seed}:names`).shuffle(NAMES);
  const roll = rng.next();
  return {
    name: names[index % names.length],
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIRS),
    hairStyle: rng.pick(STYLES),
    shirt: rng.pick(SHIRTS),
    hat: rng.pick(HATS),
    glasses: rng.next() < 0.28,
    facial: roll < 0.15 ? 'beard' : roll < 0.35 ? 'mustache' : 'none',
  };
}

// ---------- drawing (customer space: 260 x 320, head centre 130,118) ----------

const line = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;

function hair(c: Customer, back: boolean): string {
  const f = `fill="${c.hair}" ${line}`;
  if (back) {
    if (c.hairStyle === 'ponytail') return `<path d="M184 90 C230 96 238 156 214 196 C204 166 198 134 180 112Z" ${f}/>`;
    if (c.hairStyle === 'bun') return `<circle cx="130" cy="44" r="24" ${f}/>`;
    return '';
  }
  switch (c.hairStyle) {
    case 'short':
    case 'ponytail':
    case 'bun':
      return `<path d="M64 116 C56 52 108 38 138 42 C182 46 206 78 196 118 C186 94 168 82 150 86 C124 92 100 80 90 74 C78 86 70 100 64 116Z" ${f}/>`;
    case 'curly': {
      // one silhouette: draw every curl and the crown thick in ink first, then fill them all,
      // so the outline wraps the whole head of hair with no lines inside it
      const curls = Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (1.05 + (0.9 * i) / 8);
        return `<circle cx="${(130 + 62 * Math.cos(a)).toFixed(1)}" cy="${(116 + 62 * Math.sin(a)).toFixed(1)}" r="20"/>`;
      }).join('');
      const crown = '<path d="M66 116 C60 34 200 34 194 116 C176 92 152 80 130 80 C108 80 84 92 66 116Z"/>';
      return `<g fill="${INK}" stroke="${INK}" stroke-width="8" stroke-linejoin="round">${curls}${crown}</g>
        <g fill="${c.hair}">${curls}${crown}</g>`;
    }
    case 'bob':
      // one outlined shape framing the face: crown on top, straight sides down to the jaw,
      // and the inner curve is the hairline
      return `<path d="M54 162 C42 70 86 38 130 38 C174 38 218 70 206 162 L182 162 C184 132 180 114 174 102 C164 86 148 78 130 78 C112 78 96 86 86 102 C80 114 76 132 78 162 Z" ${f}/>`;
    case 'cap':
      // a baseball cap facing forward: the crown covers the whole top of the head,
      // the visor curves over the forehead and stops above the eyebrows
      return `<path d="M58 96 C54 20 206 20 202 96 Z" fill="${c.hat}" ${line}/>
        <path d="M36 100 Q130 74 224 100 Q232 112 214 116 Q130 100 46 116 Q28 112 36 100 Z" fill="${c.hat}" ${line}/>
        <circle cx="130" cy="28" r="7" fill="${c.hat}" ${line}/>`;
    case 'beanie':
      return `<path d="M58 96 C54 16 206 16 202 96 Z" fill="${c.hat}" ${line}/>
        <rect x="54" y="80" width="152" height="22" rx="10" fill="${c.hat}" ${line}/>
        <circle cx="130" cy="22" r="14" fill="#F4ECDD" ${line}/>`;
    case 'bald':
      return `<path d="M66 128 C62 108 70 94 80 88 C78 104 78 116 82 130Z" ${f}/><path d="M194 128 C198 108 190 94 180 88 C182 104 182 116 178 130Z" ${f}/>`;
  }
}

function eyes(mood: Mood, showBrows = true): string {
  const brows = !showBrows
    ? ''
    :     mood === 'unhappy'
      ? `<path d="M90 106 L120 114 M170 106 L140 114" ${line} fill="none"/>`
      : mood === 'delighted'
        ? `<path d="M92 104 Q106 96 120 104 M140 104 Q154 96 168 104" ${line} fill="none"/>`
        : `<path d="M94 110 Q106 104 118 110 M142 110 Q154 104 166 110" ${line} fill="none"/>`;
  if (mood === 'delighted') {
    return `${brows}<path d="M96 132 Q106 120 116 132 M144 132 Q154 120 164 132" ${line} fill="none"/>`;
  }
  const eye = (x: number) => `<circle cx="${x}" cy="130" r="6" fill="${INK}"/><circle cx="${x + 2}" cy="128" r="2" fill="#fff"/>`;
  return `${brows}${eye(106)}${eye(154)}`;
}

function mouth(mood: Mood): string {
  switch (mood) {
    case 'delighted':
      return `<path d="M108 164 Q130 194 152 164 Z" fill="#8E3A2C" ${line}/><path d="M118 176 Q130 186 142 176" fill="#E77B6F"/>`;
    case 'happy':
      return `<path d="M112 166 Q130 182 148 166" ${line} fill="none"/>`;
    case 'neutral':
      return `<path d="M116 172 L144 172" ${line}/>`;
    case 'unhappy':
      return `<path d="M112 178 Q130 164 148 178" ${line} fill="none"/>`;
  }
}

function facialHair(c: Customer): string {
  if (c.facial === 'mustache') {
    return `<path d="M104 160 C114 150 126 152 130 158 C134 152 146 150 156 160 C146 168 136 166 130 162 C124 166 114 168 104 160Z" fill="${c.hair}" ${line}/>`;
  }
  if (c.facial === 'beard') {
    return `<path d="M70 132 C72 198 108 216 130 216 C152 216 188 198 190 132 C182 166 164 184 130 186 C96 184 78 166 70 132Z" fill="${c.hair}" ${line}/>`;
  }
  return '';
}

let uid = 0;

/** The character as an SVG group, in customer space. */
export function customerGroup(c: Customer, mood: Mood): string {
  const id = `hc${uid++}`;
  const blush = mood === 'happy' || mood === 'delighted' ? `<ellipse cx="88" cy="152" rx="11" ry="7" fill="#F08A7E" opacity=".45"/><ellipse cx="172" cy="152" rx="11" ry="7" fill="#F08A7E" opacity=".45"/>` : '';
  return `<g>
    <defs><clipPath id="${id}"><circle cx="130" cy="118" r="66"/></clipPath>
      <clipPath id="${id}b"><path d="M18 320 C22 250 50 214 96 206 L164 206 C210 214 238 250 242 320 Z"/></clipPath></defs>
    ${hair(c, true)}
    <path d="M110 166 L110 214 Q130 226 150 214 L150 166Z" fill="${c.skin}" ${line}/>
    <path d="M18 320 C22 250 50 214 96 206 L164 206 C210 214 238 250 242 320 Z" fill="${c.shirt}" ${line}/>
    <g clip-path="url(#${id}b)"><path d="M196 214 C230 240 244 280 246 324 L190 324 C196 286 200 248 196 214Z" fill="#000" opacity=".12"/></g>
    <path d="M100 208 Q130 240 160 208" fill="none" ${line}/>
    ${c.hairStyle === 'bob' ? '' : `<circle cx="64" cy="126" r="13" fill="${c.skin}" ${line}/>
    <circle cx="196" cy="126" r="13" fill="${c.skin}" ${line}/>`}
    <circle cx="130" cy="118" r="66" fill="${c.skin}" ${line}/>
    <g clip-path="url(#${id})"><ellipse cx="190" cy="136" rx="42" ry="80" fill="#6E3214" opacity=".12"/></g>
    ${blush}
    ${facialHair(c)}
    ${eyes(mood, c.hairStyle !== 'cap')}
    <path d="M128 136 Q120 152 134 154" ${line} fill="none" stroke-width="3.5"/>
    ${mouth(mood)}
    ${c.glasses ? `<g ${line} fill="#FFFFFF" fill-opacity=".25"><circle cx="106" cy="130" r="18"/><circle cx="154" cy="130" r="18"/><path d="M124 128 Q130 122 136 128" fill="none"/></g>` : ''}
    ${hair(c, false)}
  </g>`;
}

/** A round head-and-shoulders portrait for lists and tickets. */
export function customerAvatar(c: Customer, mood: Mood): string {
  return `<svg viewBox="30 20 200 200" aria-hidden="true">${customerGroup(c, mood)}</svg>`;
}

// ---------- what they say ----------

export type Temper = 'furious' | 'grumpy' | 'soso' | 'cheerful' | 'delighted';

export function temperFor(happiness: number): Temper {
  if (happiness < 15) return 'furious';
  if (happiness < 35) return 'grumpy';
  if (happiness < 60) return 'soso';
  if (happiness < 80) return 'cheerful';
  return 'delighted';
}

export const TEMPER_FACE: Record<Temper, string> = { furious: '😡', grumpy: '😠', soso: '😐', cheerful: '🙂', delighted: '😄' };

/** The face they wear walking in (furious and grumpy both frown; the gauge shows how bad). */
export function arrivalMood(happiness: number): Mood {
  if (happiness < 35) return 'unhappy';
  if (happiness < 65) return 'neutral';
  return 'happy';
}

/** How a customer feels about the whole order (0..100 satisfaction). */
export function moodForSatisfaction(satisfaction: number): Mood {
  if (satisfaction >= 95) return 'delighted';
  if (satisfaction >= 80) return 'happy';
  if (satisfaction >= 50) return 'neutral';
  return 'unhappy';
}

// ---------- what they say (in the current language) ----------

const nameOf = (item: OrderItem) => {
  const n = ingredientName(item.def.id, item.def.name);
  return getLang() === 'en' ? n.toLowerCase() : n;
};

const phrase = (item: OrderItem, short = false) => {
  const L = lines();
  const pair: Record<number, [string, string]> = {
    0: [L.piece, L.shortPiece],
    2: [L.half, L.shortHalf],
    3: [L.third, L.shortThird],
    4: [L.quarter, L.shortQuarter],
  };
  const template = pair[item.fraction ?? (item.isHalf ? 2 : 0)][short ? 1 : 0];
  return fillLine(template, { name: nameOf(item), t: item.target });
};

/** What they say when ordering. Grumpy customers are curt; happy ones chat. */
export function orderLine(items: OrderItem[], seed: string, index: number, happiness = 60, critic = false): string {
  const rng = createRng(`${seed}:line:${index}`);
  const L = lines();
  const temper = temperFor(happiness);
  const pick = (options: string[], short = false) => fillLine(rng.pick(options), { list: joinList(items.map((it) => phrase(it, short))) });
  if (critic) return pick(L.critic);
  if (temper === 'furious') return pick(L.furious, true);
  if (temper === 'grumpy') return pick(L.grumpy, true);
  if (temper === 'delighted') return pick(L.delighted);
  if (items.length > 1) return pick(L.multi);
  const item = items[0];
  const single: Record<number, string[]> = { 0: L.singlePiece, 2: L.singleHalf, 3: L.singleThird, 4: L.singleQuarter };
  return fillLine(rng.pick(single[item.fraction ?? (item.isHalf ? 2 : 0)]), { name: nameOf(item), t: item.target });
}

/** What they say after being served, in their own temper. `wrong` is the ingredient they wanted. */
export function reactionLine(
  grade: Grade,
  wrong: { id: string; name: string } | null,
  seed: string,
  index: number,
  start = 60,
  critic = false,
  /** for a way-off cut of the right item: was the piece too big or too small? */
  size: 'big' | 'small' | null = null,
): string {
  const rng = createRng(`${seed}:reaction:${index}`);
  const L = lines();
  const temper = temperFor(start);
  if (wrong) {
    const n = ingredientName(wrong.id, wrong.name);
    const name = getLang() === 'en' ? n.toLowerCase() : n;
    return fillLine(rng.pick(temper === 'grumpy' || temper === 'furious' ? L.wrongAngry : L.wrong), { name });
  }
  const table = critic ? 'critic' : temper === 'furious' ? 'furious' : temper === 'grumpy' ? 'grumpy' : temper === 'delighted' ? 'sweet' : 'normal';
  // an easygoing customer says what was wrong, so a beginner knows which way to fix the next cut
  if (grade === 'miss' && size && table === 'normal') return rng.pick(size === 'big' ? L.missBig : L.missSmall);
  return rng.pick(L.react[table][grade]);
}

export function walkOutLine(seed: string, index: number, happiness: number): string {
  const rng = createRng(`${seed}:walkout:${index}`);
  const L = lines();
  return rng.pick(happiness < 35 ? L.walkoutAngry : L.walkoutPolite);
}
