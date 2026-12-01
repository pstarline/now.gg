// Shop flow: home -> customer orders at the counter -> kitchen (pick, cut, weigh, against the clock)
// -> serve -> ... -> closing summary -> weekly review every 7 days -> next week, or the shop closes.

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
  walkOutLine,
  type Mood,
} from './customer';
import { Cutter, GRADE_COLOR } from './cutter';
import {
  buy,
  customersToday,
  dayDone,
  earnedToday,
  isWeekEnd,
  newGame,
  nextDay,
  overallGrade,
  owns,
  PASSING_STARS,
  pulledItem,
  reviewWeek,
  scoreItem,
  serve,
  starLimits,
  todaysVisits,
  unlockedIngredients,
  UPGRADES,
  walkOut,
  weekChallenges,
  weekOf,
  weekStarsSoFar,
  type GameState,
  type Served,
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
const help = $<HTMLDialogElement>('help');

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
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

function show(name: keyof typeof screens): void {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle('is-active', key === name);
}

function persist(): void {
  saveGame(state);
}

// ---------- HUD ----------

function updateHud(bumpMoney = false): void {
  $('hud-day').textContent = `Week ${weekOf(state.day)} · Day ${state.day}`;
  $('hud-served').textContent = `👤 ${state.served.length}/${customersToday(state)}`;
  const est = weekStarsSoFar(state);
  const chip = $('hud-rating');
  chip.textContent = est === null ? '⭐ –' : `⭐ ${est}`;
  chip.title = est === null ? 'This week’s rating' : `This week so far: ${stars(est)} (need ${PASSING_STARS} to stay open)`;
  chip.classList.toggle('warn', est !== null && est < PASSING_STARS);
  const m = $('hud-money');
  m.textContent = money(state.money);
  if (bumpMoney) {
    m.classList.remove('bump');
    void m.offsetWidth;
    m.classList.add('bump');
  }
}

// ---------- counter ----------

function decor() {
  return {
    plants: owns(state, 'plants'),
    tipjar: owns(state, 'tipjar'),
    neon: owns(state, 'neon'),
    cat: owns(state, 'cat'),
    art: owns(state, 'art'),
    records: owns(state, 'records'),
  };
}

function renderScene(mood?: Mood, arriving = false, visit: Visit | undefined = currentVisit()): void {
  $('scene').innerHTML = sceneSvg({
    customer: mood && visit ? customerGroup(visit.customer, mood) : undefined,
    arriving,
    ...decor(),
  });
}

// ---------- happiness gauge ----------

const GRADING_HINT = {
  furious: 'strictest grading · huge tips',
  grumpy: 'strict grading · big tips',
  soso: 'normal grading',
  cheerful: 'easygoing',
  delighted: 'very easygoing',
};

function gaugeHtml(happiness: number, hint = false, critic = false): string {
  const t = temperFor(happiness);
  const note = critic ? 'food critic · very strict · counts double' : GRADING_HINT[t];
  return `<span class="gauge-face">${critic ? '🧐' : TEMPER_FACE[t]}</span>
    <span class="gauge-track"><span class="gauge-fill" style="width:${happiness}%;background:${gaugeColor(happiness)}"></span></span>
    <span class="gauge-label">${critic ? 'Critic' : TEMPER_LABEL[t]}${hint ? ` · ${note}` : ''}</span>`;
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

const COUNTER_UI = ['bubble', 'pay', 'to-kitchen', 'next-customer', 'home-card', 'summary-card', 'review-card', 'ending-card'];

function hideCounterUi(): void {
  for (const id of COUNTER_UI) $(id).hidden = true;
}

function showHome(): void {
  show('counter');
  hideCounterUi();
  renderScene();
  const midDay = state.served.length > 0;
  const week = weekOf(state.day);
  $('home-day').textContent = `Week ${week} · Day ${state.day}`;
  $('home-text').textContent = midDay
    ? `${customersToday(state) - state.served.length} customers are still waiting.`
    : state.day === 1
      ? 'Customers want their food cut to the gram. Keep them happy: every 7 days the shop gets a star review.'
      : `${customersToday(state)} customers are coming today. Weekly review in ${7 - ((state.day - 1) % 7)} day${(state.day - 1) % 7 === 6 ? '' : 's'}.`;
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
  $('bubble-name').textContent = visit.critic ? `🧐 Food critic · ${visit.customer.name}` : visit.customer.name;
  $('bubble-gauge').innerHTML = gaugeHtml(visit.happiness, true, visit.critic);
  $('bubble-text').textContent = orderLine(visit.items, state.seed + state.day, visitIndex(), visit.happiness, visit.critic);
  $('bubble-sub').textContent = `${visit.items.map((it) => `${it.def.emoji} ${ticketLabel(it)}`).join('  ·  ')}   ⏳ ${visit.patience}s`;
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

// ---------- patience ----------

const patience = { left: 0, total: 0, warned: false, timer: 0, last: 0 };

function startPatience(seconds: number): void {
  stopPatience();
  patience.left = seconds;
  patience.total = seconds;
  patience.warned = false;
  patience.last = performance.now();
  patience.timer = window.setInterval(tickPatience, 100);
  renderPatience();
}

function stopPatience(): void {
  window.clearInterval(patience.timer);
  patience.timer = 0;
}

function tickPatience(): void {
  const now = performance.now();
  const dt = (now - patience.last) / 1000;
  patience.last = now;
  // the clock stops while the game is hidden or the help is open
  if (document.hidden || help.open) return;
  patience.left = Math.max(0, patience.left - dt);
  if (!patience.warned && patience.left / patience.total < 0.25) {
    patience.warned = true;
    play('hurry');
  }
  renderPatience();
  if (patience.left <= 0) {
    stopPatience();
    customerWalksOut();
  }
}

function renderPatience(): void {
  const fill = document.getElementById('patience-fill');
  if (!fill) return;
  const share = patience.total ? patience.left / patience.total : 1;
  fill.style.width = `${share * 100}%`;
  $('ticket').classList.toggle('urgent', share < 0.25);
  const secs = document.getElementById('patience-secs');
  if (secs) secs.textContent = `${Math.ceil(patience.left)}s`;
}

// ---------- kitchen ----------

const itemName = (it: OrderItem) =>
  it.isHalf ? `Half a ${it.def.name.toLowerCase()}` : `${it.target}g ${it.def.name.toLowerCase()}`;

function renderTicket(): void {
  const visit = currentVisit();
  const rows = visit.items
    .map((it, i) => {
      const done = prepared[i];
      const active = !done && onBoard?.itemIndex === i;
      const mark = done ? `✓ ${Math.round(done.grams)}g` : active && onBoard ? `on board · whole ${onBoard.item.total}g` : '';
      return `<li class="${done ? 'done' : active ? 'active' : ''}"><span>${it.def.emoji} ${itemName(it)}</span><em>${mark}</em></li>`;
    })
    .join('');
  // a wrong pick is not any item's match, so say what is actually on the board
  const wrongPick = onBoard && !prepared[onBoard.itemIndex] && onBoard.def.id !== visit.items[onBoard.itemIndex].def.id;
  const board = wrongPick ? `<div class="ticket-board">On board: whole ${onBoard!.def.name.toLowerCase()}, ${onBoard!.item.total}g</div>` : '';
  $('ticket').innerHTML = `
    <div class="ticket-head">
      <div class="avatar">${customerAvatar(visit.customer, arrivalMood(visit.happiness))}</div>
      <div class="ticket-who">${visit.critic ? '🧐 Critic ' : ''}${visit.customer.name}'s order</div>
      <div class="gauge small">${gaugeHtml(visit.happiness, true, visit.critic)}</div>
      <div class="patience"><span aria-hidden="true">⏳</span><span class="patience-track"><span id="patience-fill" class="patience-fill"></span></span><span id="patience-secs" class="patience-secs"></span></div>
    </div>
    <ul class="ticket-items">${rows}</ul>
    ${board}`;
  renderPatience();
}

const nextUnfinished = () => prepared.findIndex((p) => p === null);

// keep the cutting board below the ticket, however tall the order makes it
new ResizeObserver(() => {
  const t = $('ticket');
  cutter.setTopInset(t.offsetTop + t.offsetHeight + 10);
}).observe($('ticket'));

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
  const visit = currentVisit();
  prepared = visit.items.map(() => null);
  show('kitchen');
  $('ticket').classList.remove('urgent');
  clearBoard();
  startPatience(visit.patience);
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
  prepared[onBoard.itemIndex] = scoreItem(state, visit.items[onBoard.itemIndex], onBoard.def, onBoard.item.total, grams, visit.happiness, visit.critic);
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
  stopPatience();
  const visit = currentVisit();
  const index = visitIndex();
  const r = serve(state, prepared as ServedItem[], visit);
  persist();
  const grade = overallGrade(r.items);
  const wrong = r.items.find((it) => it.wrongItem);
  const earned = r.paid + r.tip + r.bonus > 0;
  if (earned) play('coin');
  if (r.bonus > 0) window.setTimeout(() => play('combo'), 200);
  window.setTimeout(() => play(wrong ? 'bad' : REACTION_SFX[grade]), earned ? 380 : 0);

  showReaction(visit, r, reactionLine(grade, wrong ? wrong.ingredient : null, state.seed + state.day, index, r.start, visit.critic));
  $('bubble-sub').innerHTML = r.items.length === 1 ? singleResult(r.items[0]) : r.items.map(itemResult).join('');
});

/** The customer gave up waiting: they leave without paying, and much grumpier. */
function customerWalksOut(): void {
  const visit = currentVisit();
  const index = visitIndex();
  const r = walkOut(state, prepared.filter((p): p is ServedItem => p !== null), visit);
  persist();
  play('walkout');
  showReaction(visit, r, walkOutLine(state.seed + state.day, index, visit.happiness));
  $('bubble-sub').innerHTML = `<b style="color:${GRADE_COLOR.miss}">⏳ Ran out of patience</b> · they left without paying`;
}

function showReaction(visit: Visit, r: Served, line: string): void {
  show('counter');
  hideCounterUi();
  // the customer stays at the counter to react
  renderScene(moodForSatisfaction(r.satisfaction), false, visit);
  $('bubble-name').textContent = visit.critic ? `🧐 Food critic · ${visit.customer.name}` : visit.customer.name;
  const gauge = $('bubble-gauge');
  gauge.innerHTML = gaugeHtml(r.start);
  window.setTimeout(() => moveGauge(gauge, r.satisfaction), 350);
  $('bubble-text').textContent = line;
  $('bubble').hidden = false;

  const parts: string[] = [];
  if (r.paid) parts.push(`<span>+${money(r.paid)}</span>`);
  if (r.tip) parts.push(`<span class="tip">+${money(r.tip)} tip</span>`);
  if (r.bonus) parts.push(`<span class="combo">🔥 Combo x${r.combo} +${money(r.bonus)}</span>`);
  $('pay').innerHTML = parts.length ? parts.join('') : `<span class="none">No charge</span>`;
  $('pay').hidden = false;

  const next = $('next-customer');
  next.textContent = dayDone(state) ? 'Close the shop' : 'Next customer';
  next.hidden = false;
  updateHud(r.paid + r.tip + r.bonus > 0);
}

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
  const tips = served.reduce((s, r) => s + r.tip + r.bonus, 0);
  const avg = served.length ? Math.round(served.reduce((s, r) => s + r.satisfaction, 0) / served.length) : 0;
  $('sum-day').textContent = `Week ${weekOf(state.day)} · Day ${state.day} complete`;
  $('sum-earned').textContent = money(earnedToday(state));
  $('sum-tips').textContent = money(tips);
  $('sum-rating').textContent = `${avg}`;
  $('sum-list').innerHTML = served
    .map((r, i) => {
      const marks = r.walkedOut ? '⏳' : r.items.map((it) => (it.wrongItem ? '❌' : GRADE_EMOJI[it.grade])).join('');
      const who = visits[i] ? customerAvatar(visits[i].customer, moodForSatisfaction(r.satisfaction)) : '';
      return `<li><div class="avatar">${who}</div><span>${marks}</span></li>`;
    })
    .join('');
  $('next-day-btn').textContent = isWeekEnd(state.day) ? 'Weekly review →' : 'Next day →';
  $('summary-card').hidden = false;
  updateHud();
}

$('next-day-btn').addEventListener('click', () => {
  if (isWeekEnd(state.day)) {
    showReview();
    return;
  }
  nextDay(state);
  visits = todaysVisits(state);
  persist();
  showHome();
});

// ---------- weekly review and endings ----------

function showReview(): void {
  const review = reviewWeek(state);
  if (review.passed) {
    // move on right away, so a reload can never review the same week twice
    nextDay(state);
    visits = todaysVisits(state);
  }
  persist();
  if (!review.passed) {
    showEnding();
    return;
  }
  show('counter');
  hideCounterUi();
  renderScene();
  play('fanfare');
  const need = starLimits(review.week)[PASSING_STARS - 1];
  $('review-week').textContent = `Week ${review.week} review`;
  $('review-stars').textContent = stars(review.stars);
  $('review-text').textContent = `Average customer mood ${Math.round(review.average)} (★${PASSING_STARS} needs ${need}). The shop stays open!`;
  const next = weekChallenges(weekOf(state.day));
  $('review-next').innerHTML = next.length ? `<b>Week ${weekOf(state.day)} gets harder:</b><ul>${next.map((c) => `<li>${c}</li>`).join('')}</ul>` : '';
  $('review-card').hidden = false;
  updateHud();
}

function showEnding(): void {
  const over = state.over!;
  show('counter');
  hideCounterUi();
  const crowd = visits.slice(0, 5).map((v) => customerGroup(v.customer, 'unhappy'));
  $('scene').innerHTML = sceneSvg({ ...decor(), protest: crowd });
  play('protest');
  const weeksOpen = over.week - 1;
  $('ending-stars').textContent = stars(over.stars);
  $('ending-text').textContent = `After a ${over.stars}-star week, angry customers marched on the counter with picket signs. The landlord changed the locks.`;
  $('ending-stats').innerHTML = `
    <div><b>${weeksOpen}</b><span>Weeks survived</span></div>
    <div><b>${state.day}</b><span>Days open</span></div>
    <div><b>${state.weekStars.length ? Math.max(...state.weekStars) : 0}★</b><span>Best week</span></div>`;
  $('ending-card').hidden = false;
  updateHud();
}

$('review-go').addEventListener('click', showHome);
$('new-shop-btn').addEventListener('click', () => {
  state = newGame();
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
  stopPatience();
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
const OWN_SOUND = new Set(['serve-btn', 'next-customer', 'sound-btn', 'next-day-btn']);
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

if (state.over) showEnding();
else if (dayDone(state)) showSummary();
else showHome();
if (!hasSeenHelp()) help.showModal();
