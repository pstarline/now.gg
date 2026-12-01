// Shop flow: home -> customer orders at the counter -> kitchen (pick, cut, weigh) -> serve -> ... -> closing summary -> upgrades.

import { customerAvatar, customerGroup, moodFor, orderLine, reactionLine, type Mood } from './customer';
import { Cutter, GRADE_COLOR } from './cutter';
import {
  buy,
  customersToday,
  dayDone,
  earnedToday,
  newGame,
  nextDay,
  owns,
  pulledItem,
  rating,
  serve,
  todaysVisits,
  unlockedIngredients,
  UPGRADES,
  type GameState,
  type Visit,
} from './game';
import type { IngredientDef } from './ingredients';
import { ticketLabel, type OrderItem } from './order';
import { ingredientThumb } from './render';
import { sceneSvg } from './scene';
import { GRADE_EMOJI, GRADE_LABEL, type Grade } from './scoring';
import { isMuted, play, setMuted, unlockAudio, type Sfx } from './sound';
import { hasSeenHelp, loadGame, markHelpSeen, saveGame } from './storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const screens = {
  counter: $('screen-counter'),
  kitchen: $('screen-kitchen'),
  shop: $('screen-shop'),
};

const cutter = new Cutter($<HTMLCanvasElement>('board'));

let state: GameState = loadGame();
let visits: Visit[] = todaysVisits(state);
let onBoard: { def: IngredientDef; item: OrderItem } | null = null;
let weighed: number | null = null;
let shopReturn: () => void = showHome;

const money = (n: number) => `$${n}`;
const visitIndex = () => state.served.length;
const currentVisit = () => visits[visitIndex()];

function show(name: keyof typeof screens): void {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle('is-active', key === name);
}

function persist(): void {
  saveGame(state);
}

// ---------- HUD ----------

function updateHud(bumpMoney = false): void {
  $('hud-day').textContent = `Day ${state.day}`;
  $('hud-served').textContent = `👤 ${state.served.length}/${customersToday(state)}`;
  const r = rating(state);
  $('hud-rating').textContent = `${r === null ? '😊' : r >= 80 ? '😄' : r >= 55 ? '🙂' : '😟'} ${r === null ? '–' : `${r}%`}`;
  const m = $('hud-money');
  m.textContent = money(state.money);
  if (bumpMoney) {
    m.classList.remove('bump');
    void m.offsetWidth;
    m.classList.add('bump');
  }
}

// ---------- counter ----------

function renderScene(mood?: Mood, arriving = false): void {
  const visit = currentVisit();
  $('scene').innerHTML = sceneSvg({
    customer: mood && visit ? customerGroup(visit.customer, mood) : undefined,
    arriving,
    plants: owns(state, 'plants'),
    tipjar: owns(state, 'tipjar'),
    neon: owns(state, 'neon'),
  });
}

function hideCounterUi(): void {
  for (const id of ['bubble', 'pay', 'to-kitchen', 'next-customer', 'home-card', 'summary-card']) $(id).hidden = true;
}

function showHome(): void {
  show('counter');
  hideCounterUi();
  renderScene();
  const midDay = state.served.length > 0;
  $('home-day').textContent = `Day ${state.day}`;
  $('home-text').textContent = midDay
    ? `${customersToday(state) - state.served.length} customers are still waiting.`
    : state.day === 1
      ? 'Customers want their food cut to the gram. Trust your eye.'
      : `${customersToday(state)} customers are coming today.`;
  $('open-btn').textContent = midDay ? 'Keep serving' : 'Open the shop';
  $('home-shop-btn').hidden = midDay; // upgrades change who comes in, so only between days
  $('home-card').hidden = false;
  updateHud();
}

function arrive(): void {
  const visit = currentVisit();
  show('counter');
  hideCounterUi();
  renderScene('neutral', true);
  play('doorbell');
  $('bubble-name').textContent = visit.customer.name;
  $('bubble-text').textContent = orderLine(visit.item, state.seed + state.day, visitIndex());
  $('bubble-sub').textContent = `${visit.item.def.emoji} ${ticketLabel(visit.item)}`;
  window.setTimeout(() => {
    $('bubble').hidden = false;
    $('to-kitchen').hidden = false;
  }, 450);
  updateHud();
}

$('open-btn').addEventListener('click', () => {
  state.started = true;
  persist();
  arrive();
});

$('to-kitchen').addEventListener('click', showKitchen);

// ---------- kitchen ----------

function renderTicket(): void {
  const visit = currentVisit();
  $('ticket').innerHTML = `
    <div class="avatar">${customerAvatar(visit.customer, 'neutral')}</div>
    <div class="ticket-text">
      <div class="ticket-what">${visit.item.def.emoji} ${visit.item.isHalf ? `Half a ${visit.item.def.name.toLowerCase()}` : `${visit.item.target}g ${visit.item.def.name.toLowerCase()}`}</div>
      <div class="ticket-who" id="ticket-who">for ${visit.customer.name}</div>
    </div>`;
}

function renderBins(): void {
  const locked = cutter.isCut;
  $('bins').innerHTML = unlockedIngredients(state)
    .map(
      (d) => `<button class="bin${onBoard?.def.id === d.id ? ' on-board' : ''}" data-id="${d.id}" ${locked ? 'disabled' : ''}>
        <img src="${ingredientThumb(d)}" alt="" /><span>${d.name}</span></button>`,
    )
    .join('');
}

function showKitchen(): void {
  onBoard = null;
  weighed = null;
  $('serve-btn').hidden = true;
  renderTicket();
  show('kitchen');
  cutter.hint = null;
  cutter.load(null);
  renderBins();
}

$('bins').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.bin');
  if (!btn || cutter.isCut) return;
  const def = unlockedIngredients(state).find((d) => d.id === btn.dataset.id);
  if (!def) return;
  onBoard = { def, item: pulledItem(state, visitIndex(), def, currentVisit().item) };
  cutter.hint = state.day === 1 && visitIndex() === 0 ? 'Drag all the way across to slice' : null;
  cutter.load(onBoard.item);
  play('pick');
  $('ticket-who').textContent = `for ${currentVisit().customer.name} · on board: whole ${def.name.toLowerCase()} ${onBoard.item.total}g`;
  renderBins();
});

cutter.onCut = () => {
  play('slice');
  renderBins();
};
cutter.onMiss = () => play('miss');
cutter.onLand = () => play('land');

cutter.onWeighed = (grams) => {
  play('beep');
  weighed = grams;
  $('serve-btn').hidden = false;
};

$('serve-btn').addEventListener('click', () => {
  if (!onBoard || weighed === null) return;
  const visit = currentVisit();
  const index = visitIndex();
  const r = serve(state, visit, onBoard.def, onBoard.item.total, weighed);
  persist();
  if (r.paid + r.tip > 0) play('coin');
  window.setTimeout(() => play(r.wrongItem ? 'bad' : REACTION_SFX[r.grade]), r.paid + r.tip > 0 ? 380 : 0);

  show('counter');
  hideCounterUi();
  // the customer who was just served is at index - the scene shows them reacting
  $('scene').innerHTML = sceneSvg({
    customer: customerGroup(visit.customer, moodFor(r.grade, r.wrongItem)),
    plants: owns(state, 'plants'),
    tipjar: owns(state, 'tipjar'),
    neon: owns(state, 'neon'),
  });
  $('bubble-name').textContent = visit.customer.name;
  $('bubble-text').textContent = reactionLine(r.grade, r.wrongItem, visit.item.def.name, state.seed + state.day, index);
  const off = Math.round(r.errorGrams);
  const sub = $('bubble-sub');
  sub.innerHTML = r.wrongItem
    ? `<b style="color:${GRADE_COLOR.miss}">🟥 Wrong ingredient</b> · they wanted ${visit.item.def.name.toLowerCase()}`
    : `<b style="color:${GRADE_COLOR[r.grade]}">${GRADE_EMOJI[r.grade]} ${GRADE_LABEL[r.grade]}</b> · scale ${Math.round(r.grams)}g, ordered ${r.target}g${off ? ` (${off}g ${r.grams > r.target ? 'over' : 'under'})` : ''}`;
  $('bubble').hidden = false;

  const pay = $('pay');
  pay.innerHTML =
    r.paid + r.tip > 0
      ? `${r.paid ? `<span>+${money(r.paid)}</span>` : ''}${r.tip ? `<span class="tip">+${money(r.tip)} tip</span>` : ''}`
      : `<span class="none">No charge</span>`;
  pay.hidden = false;

  const next = $('next-customer');
  next.textContent = dayDone(state) ? 'Close the shop' : 'Next customer';
  next.hidden = false;
  updateHud(r.paid + r.tip > 0);
});

$('next-customer').addEventListener('click', () => {
  if (dayDone(state)) {
    play('closing');
    showSummary();
  } else arrive();
});

const REACTION_SFX: Record<Grade, Sfx> = { perfect: 'perfect', great: 'great', ok: 'ok', miss: 'bad' };

// ---------- closing time ----------

function showSummary(): void {
  show('counter');
  hideCounterUi();
  renderScene();
  const served = state.served;
  const tips = served.reduce((s, r) => s + r.tip, 0);
  const avg = served.length ? Math.round(served.reduce((s, r) => s + r.satisfaction, 0) / served.length) : 0;
  $('sum-day').textContent = `Day ${state.day} complete`;
  $('sum-earned').textContent = money(earnedToday(state));
  $('sum-tips').textContent = money(tips);
  $('sum-rating').textContent = `${avg}%`;
  $('sum-list').innerHTML = served
    .map(
      (r, i) => `<li><div class="avatar">${customerAvatar(visits[i].customer, moodFor(r.grade, r.wrongItem))}</div>
        <span>${r.wrongItem ? '❌' : GRADE_EMOJI[r.grade]} ${r.emoji}</span></li>`,
    )
    .join('');
  $('summary-card').hidden = false;
  updateHud();
}

$('next-day-btn').addEventListener('click', () => {
  nextDay(state);
  visits = todaysVisits(state);
  persist();
  showHome();
});

// ---------- upgrades ----------

function renderShop(): void {
  $('shop-money').textContent = money(state.money);
  $('shop-list').innerHTML = UPGRADES.map((u) => {
    const have = owns(state, u.id);
    const afford = state.money >= u.price;
    return `<div class="card upgrade${have ? ' owned' : ''}">
      <div class="icon" aria-hidden="true">${u.icon}</div>
      <h3>${u.name}</h3>
      <p>${u.description}</p>
      <button class="btn ${have ? 'ghost' : 'primary'} small" data-buy="${u.id}" ${have || !afford ? 'disabled' : ''}>
        ${have ? 'Owned' : afford ? `Buy for ${money(u.price)}` : `${money(u.price)} needed`}
      </button>
    </div>`;
  }).join('');
}

function openShop(back: () => void): void {
  shopReturn = back;
  renderShop();
  show('shop');
}

$('home-shop-btn').addEventListener('click', () => openShop(showHome));
$('sum-shop-btn').addEventListener('click', () => openShop(showSummary));
$('shop-back').addEventListener('click', () => shopReturn());
$('shop-list').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-buy]');
  if (!btn || !buy(state, btn.dataset.buy!)) return;
  play('buy');
  if (state.served.length === 0) visits = todaysVisits(state); // new stock changes today's orders
  persist();
  renderShop();
  updateHud(true);
});

// ---------- help + reset ----------

const help = $<HTMLDialogElement>('help');
$('help-btn').addEventListener('click', () => {
  $('reset-confirm').hidden = true;
  help.showModal();
});
$('help-close').addEventListener('click', () => {
  help.close();
  markHelpSeen();
});
$('reset-btn').addEventListener('click', () => {
  $('reset-confirm').hidden = false;
});
$('reset-yes').addEventListener('click', () => {
  state = newGame();
  visits = todaysVisits(state);
  persist();
  help.close();
  showHome();
});

// ---------- sound ----------

// browsers only allow audio after a touch, so wake it on the first one
document.addEventListener('pointerdown', unlockAudio, { capture: true });
// a soft tick for every button that has no sound of its own
const OWN_SOUND = new Set(['serve-btn', 'next-customer', 'sound-btn']);
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.btn, .icon-btn');
  if (btn && !btn.disabled && !OWN_SOUND.has(btn.id) && !btn.dataset.buy) play('click');
});

function renderSoundBtn(): void {
  const btn = $('sound-btn');
  btn.textContent = isMuted() ? '🔇' : '🔊';
  btn.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off');
}
$('sound-btn').addEventListener('click', () => {
  setMuted(!isMuted());
  renderSoundBtn();
  play('click');
});
renderSoundBtn();

// ---------- start ----------

if (dayDone(state)) showSummary();
else showHome();
if (!hasSeenHelp()) help.showModal();
