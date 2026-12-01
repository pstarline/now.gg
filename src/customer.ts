// Customers: warm, outlined upper-body characters drawn as SVG, plus what they say.
// Everything comes from a seed, so a save's customers stay the same across reloads.

import type { OrderItem } from './order';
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
    if (c.hairStyle === 'bob') return `<path d="M56 158 C44 70 88 40 130 40 C172 40 216 70 204 158 Z" ${f}/>`;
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
      const bumps = Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (1.05 + (0.9 * i) / 8);
        return `<circle cx="${(130 + 62 * Math.cos(a)).toFixed(1)}" cy="${(116 + 62 * Math.sin(a)).toFixed(1)}" r="20" ${f}/>`;
      }).join('');
      return `${bumps}<path d="M74 110 C80 70 180 70 186 110 C160 96 100 96 74 110Z" fill="${c.hair}"/>`;
    }
    case 'bob':
      return `<path d="M64 120 C60 60 100 44 132 46 C170 48 200 72 196 120 C180 96 160 86 140 88 C118 92 96 88 84 84 C74 96 68 108 64 120Z" ${f}/>`;
    case 'cap':
      // a baseball cap facing forward: the crown covers the whole top of the head,
      // the visor curves over the forehead and stops above the eyebrows
      return `<path d="M58 96 C54 20 206 20 202 96 Z" fill="${c.hat}" ${line}/>
        <path d="M130 30 L130 94 M92 40 Q104 66 104 94 M168 40 Q156 66 156 94" fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>
        <path d="M150 34 C178 42 196 64 200 92 L184 92 C182 70 170 50 150 40 Z" fill="#FFFFFF" opacity=".18"/>
        <path d="M36 100 Q130 74 224 100 Q232 112 214 116 Q130 100 46 116 Q28 112 36 100 Z" fill="${c.hat}" ${line}/>
        <path d="M46 113 Q130 98 214 113" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="6" stroke-linecap="round"/>
        <path d="M70 92 Q130 80 190 92" fill="none" stroke="#FFFFFF" stroke-opacity=".3" stroke-width="4" stroke-linecap="round"/>
        <circle cx="130" cy="28" r="7" fill="${c.hat}" ${line}/>`;
    case 'beanie':
      return `<path d="M58 96 C54 16 206 16 202 96 Z" fill="${c.hat}" ${line}/>
        <path d="M100 36 L100 84 M130 28 L130 84 M160 36 L160 84" fill="none" stroke="${INK}" stroke-opacity=".25" stroke-width="3" stroke-linecap="round"/>
        <rect x="54" y="80" width="152" height="22" rx="10" fill="${c.hat}" ${line}/>
        <path d="M60 91 L200 91" stroke="#000" stroke-opacity=".15" stroke-width="6"/>
        <circle cx="130" cy="22" r="14" fill="#F4ECDD" ${line}/>`;
    case 'bald':
      return `<path d="M66 128 C62 108 70 94 80 88 C78 104 78 116 82 130Z" ${f}/><path d="M194 128 C198 108 190 94 180 88 C182 104 182 116 178 130Z" ${f}/>`;
  }
}

function eyes(mood: Mood): string {
  const brows =
    mood === 'unhappy'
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
    <circle cx="64" cy="126" r="13" fill="${c.skin}" ${line}/>
    <circle cx="196" cy="126" r="13" fill="${c.skin}" ${line}/>
    <circle cx="130" cy="118" r="66" fill="${c.skin}" ${line}/>
    <g clip-path="url(#${id})"><ellipse cx="190" cy="136" rx="42" ry="80" fill="#6E3214" opacity=".12"/></g>
    ${blush}
    ${facialHair(c)}
    ${eyes(mood)}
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

const itemPhrase = (item: OrderItem) =>
  item.isHalf ? `half a ${item.def.name.toLowerCase()}` : `${item.target}g of ${item.def.name.toLowerCase()}`;

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export type Temper = 'furious' | 'grumpy' | 'soso' | 'cheerful' | 'delighted';

export function temperFor(happiness: number): Temper {
  if (happiness < 15) return 'furious';
  if (happiness < 35) return 'grumpy';
  if (happiness < 60) return 'soso';
  if (happiness < 80) return 'cheerful';
  return 'delighted';
}

export const TEMPER_LABEL: Record<Temper, string> = { furious: 'Furious', grumpy: 'Grumpy', soso: 'So-so', cheerful: 'Cheerful', delighted: 'Delighted' };
export const TEMPER_FACE: Record<Temper, string> = { furious: '😡', grumpy: '😠', soso: '😐', cheerful: '🙂', delighted: '😄' };

/** The face they wear walking in. */
export function arrivalMood(happiness: number): Mood {
  // furious and grumpy both frown; the gauge shows how bad it is
  if (happiness < 35) return 'unhappy';
  if (happiness < 65) return 'neutral';
  return 'happy';
}

const shortPhrase = (item: OrderItem) =>
  item.isHalf ? `half ${item.def.name.toLowerCase()}` : `${item.target}g ${item.def.name.toLowerCase()}`;

/** What they say when ordering. Grumpy customers are curt; happy ones chat. */
export function orderLine(items: OrderItem[], seed: string, index: number, happiness = 60, critic = false): string {
  const rng = createRng(`${seed}:line:${index}`);
  const temper = temperFor(happiness);
  if (critic) {
    const list = joinList(items.map(itemPhrase));
    return rng.pick([`I'm writing a review today. ${list[0].toUpperCase()}${list.slice(1)}. Precisely.`, `Food critic. I'll have ${list}, and I will be weighing it.`]);
  }
  if (temper === 'furious') {
    const list = joinList(items.map(shortPhrase));
    const cap = `${list[0].toUpperCase()}${list.slice(1)}`;
    return rng.pick([`${cap}. NOW.`, `${cap}! Hurry up!`, `I've waited ages. ${cap}.`]);
  }
  if (temper === 'grumpy') {
    const list = joinList(items.map(shortPhrase));
    const cap = `${list[0].toUpperCase()}${list.slice(1)}`;
    return rng.pick([`${cap}. Quick.`, `${cap}. Don't mess it up.`, `${cap}. Now.`, `Ugh. ${cap}.`]);
  }
  if (temper === 'delighted') {
    const list = joinList(items.map(itemPhrase));
    return rng.pick([`Hi there! Could I please get ${list}? Take your time!`, `What a lovely shop! I'd love ${list}, please.`, `Good day! ${list[0].toUpperCase()}${list.slice(1)}, if it's no trouble!`]);
  }
  if (items.length > 1) {
    const list = joinList(items.map(itemPhrase));
    return rng.pick([`Can I get ${list}?`, `I'd like ${list}, please.`, `${list[0].toUpperCase()}${list.slice(1)}, thanks!`]);
  }
  const item = items[0];
  const name = item.def.name.toLowerCase();
  if (item.isHalf) {
    return rng.pick([`Could you cut this ${name} in half?`, `Half a ${name}, please.`, `Just half of a ${name}, thanks!`]);
  }
  const t = item.target;
  return rng.pick([`A ${t}g piece of ${name}, please!`, `Can I get ${t}g of ${name}?`, `I need exactly ${t}g of ${name}.`, `${t}g of ${name}, if you can.`]);
}

/** How a customer feels about the whole order (0..100 satisfaction). */
export function moodForSatisfaction(satisfaction: number): Mood {
  if (satisfaction >= 95) return 'delighted';
  if (satisfaction >= 80) return 'happy';
  if (satisfaction >= 50) return 'neutral';
  return 'unhappy';
}

const REACTIONS: Record<Grade, string[]> = {
  perfect: ['Perfect! Exactly what I asked for.', 'Wow, spot on!', 'You have a great eye!'],
  great: ['Great, thank you!', 'Nice, that looks right.', 'Thanks, chef!'],
  ok: ['Close enough, I guess.', 'Hmm, a little off.', 'Not quite, but okay.'],
  miss: ["That's not what I ordered...", 'Are you sure about that?', 'Way off, chef!'],
};

const GRUMPY_REACTIONS: Record<Grade, string[]> = {
  perfect: ['Hmph. Fine. Good.', "...Okay. That's right.", "Huh. Didn't expect that."],
  great: ['Acceptable.', 'Could be worse.', 'Hm. Fine.'],
  ok: ['Sloppy.', 'Seriously?', 'Not good enough.'],
  miss: ['Unbelievable.', 'Useless.', "I'm never coming back."],
};

const FURIOUS_REACTIONS: Record<Grade, string[]> = {
  perfect: ['...Fine.', 'Hmph.', 'Took you long enough.'],
  great: ['Barely acceptable.', 'Ugh. Whatever.', "That's it?"],
  ok: ['Terrible!', 'Are you kidding me?!', "I'm telling everyone about this."],
  miss: ["This is a disgrace!", "I want to speak to the manager!", 'Worst shop in town!'],
};

const CRITIC_REACTIONS: Record<Grade, string[]> = {
  perfect: ['Impeccable. Five stars in my notes.', 'Remarkable precision.'],
  great: ['Competent. Noted.', 'Solid work. I will mention it.'],
  ok: ['Disappointing.', 'Hm. Not up to standard.'],
  miss: ['A sloppy experience. My readers will hear of this.', 'Unacceptable.'],
};

const SWEET_REACTIONS: Record<Grade, string[]> = {
  perfect: ['Oh, it\'s perfect! You\'re amazing!', 'Wonderful, thank you so much!', 'Exactly right! What a talent!'],
  great: ['Lovely, thank you!', 'That looks great!', 'Thanks so much, chef!'],
  ok: ["Oh, that's alright!", "Close enough, don't worry!", "It's fine, really!"],
  miss: ["Oh... that's okay, I guess.", 'Hmm, not quite, but thanks for trying!', "Oops! Well, it happens."],
};

/** What they say after being served, in their own temper. */
export function reactionLine(grade: Grade, wrongName: string | null, seed: string, index: number, start = 60, critic = false): string {
  const rng = createRng(`${seed}:reaction:${index}`);
  const temper = temperFor(start);
  if (critic && !wrongName) return rng.pick(CRITIC_REACTIONS[grade]);
  if (wrongName) {
    const name = wrongName.toLowerCase();
    if (temper === 'grumpy' || temper === 'furious') return rng.pick([`That's not ${name}. Wow.`, `I said ${name}!`]);
    return rng.pick([`That's not ${name}!`, `Um, I asked for ${name}...`]);
  }
  const table =
    temper === 'furious' ? FURIOUS_REACTIONS : temper === 'grumpy' ? GRUMPY_REACTIONS : temper === 'delighted' ? SWEET_REACTIONS : REACTIONS;
  return rng.pick(table[grade]);
}

export function walkOutLine(seed: string, index: number, happiness: number): string {
  const rng = createRng(`${seed}:walkout:${index}`);
  if (happiness < 35) return rng.pick(["Forget it! I'm leaving!", 'Too slow! Never again!', 'Unbelievable. I\'m out.']);
  return rng.pick(["Sorry, I can't wait any longer.", "I'll come back another time...", 'I have to go, sorry!']);
}
