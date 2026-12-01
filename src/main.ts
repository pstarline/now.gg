// Shop flow: home -> customer orders at the counter -> kitchen (pick, cut, weigh) -> serve -> ... -> closing summary -> upgrades.

import {
  arrivalMood,
  customerAvatar,
  customerGroup,
  moodForSatisfaction,
  orderLine,
  reactionLine,
  TEMPER_FACE,
  TEMPER_LABEL,
  temperFor,
  type Mood,
} from './customer';
import { Cutter, GRADE_COLOR } from './cutter';
import {
  buy,
  customersToday,
  dayDone,
  earnedToday,
  overallGrade,
  newGame,
  nextDay,
  owns,
  pulledItem,
  rating,
  scoreItem,
  serve,
  todaysVisits,
  unlockedIngredients,
  UPGRADES,
  type GameState,
  type ServedItem,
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
// the ingredient on the board, and which of the customer's items it is for
let onBoard: { def: IngredientDef; item: OrderItem; itemIndex: number } | null = null;
// weighed results for each item of the current customer's order (null = not done yet)
let prepared: (ServedItem | null)[] = [];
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

function renderScene(mood?: Mood, arriving = false, visit: Visit | undefined = currentVisit()): void {
  $('scene').innerHTML = sceneSvg({
    customer: mood && visit ? customerGroup(visit.customer, mood) : undefined,
    arriving,
    plants: owns(state, 'plants'),
    tipjar: owns(state, 'tipjar'),
    neon: owns(state, 'neon'),
    dog: owns(state, 'dog'),
    art: owns(state, 'art'),
    records: owns(state, 'records'),
  });
}

// ---------- happiness gauge ----------

const GRADING_HINT = { grumpy: 'strict grading · big tips', soso: 'normal grading', cheerful: 'easygoing', delighted: 'very easygoing' };

function gaugeHtml(happiness: number, hint = false): string {
  const t = temperFor(happiness);
  return `<span class="gauge-face">${TEMPER_FACE[t]}</span>
    <span class="gauge-track"><span class="gauge-fill" style="width:${happiness}%;background:${gaugeColor(happiness)}"></span></span>
    <span class="gauge-label">${TEMPER_LABEL[t]}${hint ? ` · ${GRADING_HINT[t]}` : ''}</span>`;
}

const gaugeColor = (h: number) => `hsl(${Math.round(h * 1.15)}, 72%, 48%)`;

/** Slide the gauge to a new value (the CSS transition does the animation). */
function moveGauge(el: HTMLElement, happiness: number): void {
  const t = temperFor(happiness);
  const fill = el.querySelector<HTMLElement>('.gauge-fill');
  if (fill) {
    fill.style.width = `${happiness}%`;
    fill.style.background = gaugeColor(happiness);
  }
  const face = el.querySelector('.gauge-face');
  if (face) face.textContent = TEMPER_FACE[t];
  const label = el.querySelector('.gauge-label');
  if (label) label.textContent = TEMPER_LABEL[t];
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
  renderScene(arrivalMood(visit.happiness), true);
  play('doorbell');
  $('bubble-name').textContent = visit.customer.name;
  $('bubble-gauge').innerHTML = gaugeHtml(visit.happiness, true);
  $('bubble-text').textContent = orderLine(visit.items, state.seed + state.day, visitIndex(), visit.happiness);
  $('bubble-sub').textContent = visit.items.map((it) => `${it.def.emoji} ${ticketLabel(it)}`).join('  ·  ');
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

const itemName = (it: OrderItem) =>
  it.isHalf ? `Half a ${it.def.name.toLowerCase()}` : `${it.target}g ${it.def.name.toLowerCase()}`;

function renderTicket(): void {
  const visit = currentVisit();
  const rows = visit.items
    .map((it, i) => {
      const done = prepared[i];
      const active = !done && onBoard?.itemIndex === i;
      const mark = done ? `✓ ${Math.round(done.grams)}g` : active ? 'on board' : '';
      return `<li class="${done ? 'done' : active ? 'active' : ''}"><span>${it.def.emoji} ${itemName(it)}</span><em>${mark}</em></li>`;
    })
    .join('');
  const board = onBoard && !prepared[onBoard.itemIndex] ? `<div class="ticket-board">On board: whole ${onBoard.def.name.toLowerCase()}, ${onBoard.item.total}g</div>` : '';
  $('ticket').innerHTML = `
    <div class="avatar">${customerAvatar(visit.customer, arrivalMood(visit.happiness))}</div>
    <div class="ticket-text">
      <div class="ticket-who">${visit.customer.name}'s order</div>
      <div class="gauge small">${gaugeHtml(visit.happiness, true)}</div>
      <ul class="ticket-items">${rows}</ul>
      ${board}
    </div>`;
}

const nextUnfinished = () => prepared.findIndex((p) => p === null);

function renderBins(): void {
  const locked = cutter.isCut;
  $('bins').innerHTML = unlockedIngredients(state)
    .map(
      (d) => `<button class="bin${onBoard?.def.id === d.id ? ' on-board' : ''}" data-id="${d.id}" ${locked ? 'disabled' : ''}>
        <img src="${ingredientThumb(d)}" alt="" /><span>${d.name}</span></button>`,
    )
    .join('');
}

function clearBoard(): void {
  onBoard = null;
  $('serve-btn').hidden = true;
  cutter.hint = null;
  cutter.load(null);
  renderTicket();
  renderBins();
}

function showKitchen(): void {
  prepared = currentVisit().items.map(() => null);
  show('kitchen');
  clearBoard();
}

$('bins').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.bin');
  if (!btn || cutter.isCut) return;
  const def = unlockedIngredients(state).find((d) => d.id === btn.dataset.id);
  if (!def) return;
  const visit = currentVisit();
  // the board serves whichever unfinished item matches; a wrong pick counts against the next one
  const match = visit.items.findIndex((it, i) => !prepared[i] && it.def.id === def.id);
  const itemIndex = match >= 0 ? match : nextUnfinished();
  if (itemIndex < 0) return;
  onBoard = { def, itemIndex, item: pulledItem(state, visitIndex(), itemIndex, def, visit.items[itemIndex]) };
  cutter.hint = state.day === 1 && visitIndex() === 0 && itemIndex === 0 ? 'Drag all the way across to slice' : null;
  cutter.load(onBoard.item);
  play('pick');
  renderTicket();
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
  if (!onBoard) return;
  const visit = currentVisit();
  prepared[onBoard.itemIndex] = scoreItem(state, visit.items[onBoard.itemIndex], onBoard.def, onBoard.item.total, grams, visit.happiness);
  const btn = $('serve-btn');
  btn.textContent = nextUnfinished() >= 0 ? 'Next item →' : 'Serve →';
  btn.hidden = false;
  renderTicket();
};

const REACTION_SFX: Record<Grade, Sfx> = { perfect: 'perfect', great: 'great', ok: 'ok', miss: 'bad' };

$('serve-btn').addEventListener('click', () => {
  if (!onBoard || !prepared[onBoard.itemIndex]) return;
  if (nextUnfinished() >= 0) {
    // bag this piece and clear the board for the next item on the ticket
    play('click');
    clearBoard();
    return;
  }
  const visit = currentVisit();
  const index = visitIndex();
  const r = serve(state, prepared as ServedItem[], visit.happiness);
  persist();
  if (r.paid + r.tip > 0) play('coin');
  const grade = overallGrade(r.items);
  const wrongPick = r.items.some((it) => it.wrongItem);
  window.setTimeout(() => play(wrongPick ? 'bad' : REACTION_SFX[grade]), r.paid + r.tip > 0 ? 380 : 0);

  show('counter');
  hideCounterUi();
  // the customer who was just served stays at the counter to react
  renderScene(moodForSatisfaction(r.satisfaction), false, visit);
  const wrong = r.items.find((it) => it.wrongItem);
  $('bubble-name').textContent = visit.customer.name;
  const gauge = $('bubble-gauge');
  gauge.innerHTML = gaugeHtml(r.start);
  window.setTimeout(() => moveGauge(gauge, r.satisfaction), 350);
  $('bubble-text').textContent = reactionLine(grade, wrong ? wrong.ingredient : null, state.seed + state.day, index, r.start);
  $('bubble-sub').innerHTML = r.items.length === 1 ? singleResult(r.items[0]) : r.items.map(itemResult).join('');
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

function singleResult(it: ServedItem): string {
  if (it.wrongItem) return `<b style="color:${GRADE_COLOR.miss}">🟥 Wrong ingredient</b> · they wanted ${it.ingredient.toLowerCase()}`;
  const off = Math.round(it.errorGrams);
  return `<b style="color:${GRADE_COLOR[it.grade]}">${GRADE_EMOJI[it.grade]} ${GRADE_LABEL[it.grade]}</b> · scale ${Math.round(it.grams)}g, ordered ${it.target}g${off ? ` (${off}g ${it.grams > it.target ? 'over' : 'under'})` : ''}`;
}

function itemResult(it: ServedItem): string {
  const detail = it.wrongItem ? 'wrong item' : `${Math.round(it.grams)}g / ${it.target}g`;
  return `<span class="result-row">${it.wrongItem ? '❌' : GRADE_EMOJI[it.grade]} ${it.emoji} ${detail}</span>`;
}

$('next-customer').addEventListener('click', () => {
  if (dayDone(state)) {
    play('closing');
    showSummary();
  } else arrive();
});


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
      (r, i) => `<li><div class="avatar">${customerAvatar(visits[i].customer, moodForSatisfaction(r.satisfaction))}</div>
        <span>${r.items.map((it) => (it.wrongItem ? '❌' : GRADE_EMOJI[it.grade])).join('')}</span></li>`,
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
function showHelpPanel(reset: boolean): void {
  $('help-body').hidden = reset;
  $('reset-panel').hidden = !reset;
}
$('help-btn').addEventListener('click', () => {
  showHelpPanel(false);
  help.showModal();
});
$('help-close').addEventListener('click', () => {
  help.close();
  markHelpSeen();
});
$('reset-btn').addEventListener('click', () => showHelpPanel(true));
$('reset-cancel').addEventListener('click', () => showHelpPanel(false));
$('reset-yes').addEventListener('click', () => {
  state = newGame();
  visits = todaysVisits(state);
  persist();
  markHelpSeen();
  help.close();
  showHome();
});

// ---------- sound ----------

// browsers only allow audio to start at the end of a tap or on a key press
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(type, unlockAudio, { capture: true, passive: true });
}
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
