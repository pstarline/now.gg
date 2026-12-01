// Customers: a simple flat character drawn as SVG, plus what they say.
// Each order item gets a customer built from the day's seed, so everyone meets the same people.

import type { OrderItem } from './daily';
import { createRng } from './rng';
import type { Grade } from './scoring';

export type Mood = 'neutral' | 'happy' | 'delighted' | 'unhappy';

export interface Customer {
  name: string;
  skin: string;
  hair: string;
  hairStyle: 'short' | 'bob' | 'bun' | 'cap' | 'bald';
  shirt: string;
}

const NAMES = ['Mina', 'Leo', 'Ava', 'Omar', 'Yuna', 'Theo', 'Sofia', 'Kai', 'Nora', 'Ravi', 'Ellie', 'Jun', 'Maya', 'Felix', 'Iris', 'Hugo'];
const SKINS = ['#F6D3B3', '#E9B98F', '#C98E62', '#9C6644', '#6F4430'];
const HAIRS = ['#2B1E16', '#5A3A22', '#A0612F', '#D8B26A', '#7A7A7A', '#B5452F'];
const SHIRTS = ['#3D7DD8', '#2E9E5B', '#8E5BD6', '#E0A21B', '#D9534F', '#1F9AA8', '#E8743B'];
const STYLES: Customer['hairStyle'][] = ['short', 'bob', 'bun', 'cap', 'bald'];

export function customerFor(seed: string, index: number): Customer {
  const rng = createRng(`${seed}:customer:${index}`);
  // shuffle once per day so no two customers on the same day share a name
  const names = createRng(`${seed}:names`).shuffle(NAMES);
  return {
    name: names[index % names.length],
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIRS),
    hairStyle: rng.pick(STYLES),
    shirt: rng.pick(SHIRTS),
  };
}

export function moodFor(grade: Grade): Mood {
  if (grade === 'perfect') return 'delighted';
  if (grade === 'great') return 'happy';
  if (grade === 'ok') return 'neutral';
  return 'unhappy';
}

function hairSvg(c: Customer): string {
  switch (c.hairStyle) {
    case 'short':
      return `<path d="M26 44 C26 22 74 22 74 44 C70 34 60 30 50 30 C40 30 30 34 26 44Z" fill="${c.hair}"/>`;
    case 'bob':
      return `<path d="M24 58 C18 24 82 24 76 58 L70 58 C72 40 62 32 50 32 C38 32 28 40 30 58Z" fill="${c.hair}"/>`;
    case 'bun':
      return `<circle cx="50" cy="20" r="9" fill="${c.hair}"/><path d="M26 44 C26 22 74 22 74 44 C68 33 32 33 26 44Z" fill="${c.hair}"/>`;
    case 'cap':
      return `<path d="M26 40 C26 20 74 20 74 40Z" fill="${c.shirt}"/><rect x="60" y="36" width="24" height="6" rx="3" fill="${c.shirt}"/>`;
    case 'bald':
      return '';
  }
}

function mouthSvg(mood: Mood): string {
  switch (mood) {
    case 'delighted':
      return '<path d="M40 56 Q50 68 60 56Z" fill="#7A2E22"/>';
    case 'happy':
      return '<path d="M41 57 Q50 64 59 57" stroke="#3A2A20" stroke-width="3" fill="none" stroke-linecap="round"/>';
    case 'neutral':
      return '<path d="M42 59 L58 59" stroke="#3A2A20" stroke-width="3" stroke-linecap="round"/>';
    case 'unhappy':
      return '<path d="M41 62 Q50 55 59 62" stroke="#3A2A20" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }
}

function eyesSvg(mood: Mood): string {
  if (mood === 'delighted') {
    return '<path d="M36 46 Q40 41 44 46 M56 46 Q60 41 64 46" stroke="#3A2A20" stroke-width="3" fill="none" stroke-linecap="round"/>';
  }
  const brow =
    mood === 'unhappy'
      ? '<path d="M34 38 L44 41 M66 38 L56 41" stroke="#3A2A20" stroke-width="2.5" stroke-linecap="round"/>'
      : '';
  return `${brow}<circle cx="40" cy="46" r="3.2" fill="#3A2A20"/><circle cx="60" cy="46" r="3.2" fill="#3A2A20"/>`;
}

export function customerSvg(c: Customer, mood: Mood): string {
  const blush = mood === 'delighted' || mood === 'happy' ? '<circle cx="33" cy="54" r="4" fill="#F28B82" opacity=".45"/><circle cx="67" cy="54" r="4" fill="#F28B82" opacity=".45"/>' : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M14 100 C14 76 30 68 50 68 C70 68 86 76 86 100Z" fill="${c.shirt}"/>
    <rect x="43" y="60" width="14" height="12" rx="4" fill="${c.skin}"/>
    <circle cx="50" cy="46" r="24" fill="${c.skin}"/>
    ${hairSvg(c)}
    ${eyesSvg(mood)}
    ${blush}
    ${mouthSvg(mood)}
  </svg>`;
}

export function orderLine(item: OrderItem): string {
  const name = item.def.name.toLowerCase();
  if (item.isHalf) return `Could you cut this ${name} in half?`;
  return `A ${item.target}g piece of ${name}, please!`;
}

const REACTIONS: Record<Grade, string[]> = {
  perfect: ['Perfect! Exactly what I asked for.', 'Wow, spot on!', 'You have a great eye!'],
  great: ['Great, thank you!', 'Nice, that looks right.', 'Thanks, chef!'],
  ok: ['Close enough, I guess.', 'Hmm, a little off.', 'Not quite, but okay.'],
  miss: ["That's not what I ordered...", 'Are you sure about that?', 'Way off, chef!'],
};

export function reactionLine(grade: Grade, seed: string, index: number): string {
  return createRng(`${seed}:reaction:${index}`).pick(REACTIONS[grade]);
}
