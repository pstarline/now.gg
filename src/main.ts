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
  temperFor,
  walkOutLine,
  type Mood,
} from './customer';
import { Cutter, GRADE_COLOR } from './cutter';
import {
  accuracyOf,
  averageAccuracy,
  buy,
  rankFor,
  RANKS,
  sharpen,
  sharpenPrice,
  SHARPEN_PRICES,
  takings,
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
  notePatience,
  patienceToResume,
  weekChallenges,
  weekOf,
  weekStarsSoFar,
  type GameState,
  type Served,
  type ServedItem,
  type Visit,
} from './game';
import { getLang, ingredientName, setLang, t, upgradeText, type Key, type Lang } from './i18n';
import type { IngredientDef } from './ingredients';
import { ticketLabel, type OrderItem } from './order';
import { ingredientThumb } from './render';
import { sceneSvg } from './scene';
import { GRADE_EMOJI, type Grade } from './scoring';
import { isMusicOn, setMusicOn, setMusicTrack, setMusicWanted } from './music';
import { isMuted, markAudioStale, play, setMuted, unlockAudio, type Sfx } from './sound';
import { hasSeenHelp, loadGame, markHelpSeen, saveGame } from './storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const screens = {
  counter: $('screen-counter'),
  kitchen: $('screen-kitchen'),
  shop: $('screen-shop'),
};

const cutter = new Cutter($<HTMLCanvasElement>('board'));
// local development only: lets scripted recordings (trailers, tests) aim precise cuts
if (import.meta.env.DEV) (window as unknown as { __cutter: Cutter }).__cutter = cutter;
const help = $<HTMLDialogElement>('help');
const records = $<HTMLDialogElement>('records');

let state: GameState = loadGame();
let visits: Visit[] = todaysVisits(state);
// the ingredient on the board, and which of the customer's items it is for
let onBoard: { def: IngredientDef; item: OrderItem; itemIndex: number } | null = null;
// weighed results for each item of the current customer's order (null = not done yet)
let prepared: (ServedItem | null)[] = [];
let shopReturn: () => void = showHome;
// repaints whatever is on screen in the current language (set by each screen)
let refresh: () => void = () => {};

const money = (n: number) => `$${n}`;
const visitIndex = () => state.served.length;
const currentVisit = () => visits[visitIndex()];
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);
const pct = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

function show(name: keyof typeof screens): void {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle('is-active', key === name);
}

function persist(): void {
  saveGame(state);
  // the record player brings its own records: a different song
  setMusicTrack(owns(state, 'records') ? 'records' : 'radio');
}

// ---------- HUD ----------

/** The records chart waits for this many days: one or two bars say nothing. */
const MIN_CHART_DAYS = 3;

/** While a weekly review is on screen, the day it reviewed (the state has already moved on). */
let hudReviewDay: number | null = null;

function updateHud(bumpMoney = false): void {
  const day = hudReviewDay ?? state.day;
  $('hud-day').textContent = t('hud.day', { w: weekOf(day), d: day });
  $('hud-served').textContent = `👤 ${state.served.length}/${customersToday(state)}`;
  const est = weekStarsSoFar(state);
  const chip = $('hud-rating');
  chip.textContent = est === null ? '⭐ –' : `⭐ ${est}`;
  chip.title = est === null ? t('hud.rating') : t('hud.ratingSoFar', { stars: stars(est), need: PASSING_STARS });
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

function gaugeHtml(happiness: number, hint = false, critic = false): string {
  const tp = temperFor(happiness);
  const label = critic ? t('temper.critic') : t(`temper.${tp}` as Key);
  const note = critic ? t('grading.critic') : t(`grading.${tp}` as Key);
  return `<span class="gauge-face">${critic ? '🧐' : TEMPER_FACE[tp]}</span>
    <span class="gauge-track"><span class="gauge-fill" style="width:${happiness}%;background:${gaugeColor(happiness)}"></span></span>
    <span class="gauge-label">${label}${hint ? ` · ${note}` : ''}</span>`;
}

const gaugeColor = (h: number) => `hsl(${Math.round(h * 1.15)}, 72%, 48%)`;

/** Slide the gauge to a new value (the CSS transition does the animation). */
function moveGauge(el: HTMLElement, happiness: number): void {
  const tp = temperFor(happiness);
  const fill = el.querySelector<HTMLElement>('.gauge-fill');
  if (fill) {
    fill.style.width = `${happiness}%`;
    fill.style.background = gaugeColor(happiness);
  }
  const face = el.querySelector('.gauge-face');
  if (face) face.textContent = TEMPER_FACE[tp];
  const label = el.querySelector('.gauge-label');
  if (label) label.textContent = t(`temper.${tp}` as Key);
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
  $('home-day').textContent = t('hud.day', { w: week, d: state.day });
  const left = 7 - ((state.day - 1) % 7);
  $('home-text').textContent = midDay
    ? t('home.waiting', { n: customersToday(state) - state.served.length })
    : state.day === 1
      ? t('home.first')
      : t(left === 1 ? 'home.todayLast' : 'home.today', { n: customersToday(state), d: left });
  $('open-btn').textContent = midDay ? t('home.keep') : t('home.open');
  const { rank } = rankFor(state.stats.earned);
  $('home-rank').innerHTML = `🏅 <b>${t(`rank.${rank}` as Key)}</b>`;
  refresh = showHome;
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
  fillOrderBubble(visit);
  refresh = () => {
    renderScene(arrivalMood(visit.happiness), false);
    fillOrderBubble(visit);
    $('to-kitchen').textContent = t('counter.toKitchen');
  };
  window.setTimeout(() => {
    $('bubble').hidden = false;
    $('to-kitchen').hidden = false;
  }, 450);
  updateHud();
}

function fillOrderBubble(visit: Visit): void {
  $('bubble-name').textContent = visit.critic ? t('bubble.critic', { name: visit.customer.name }) : visit.customer.name;
  $('bubble-gauge').innerHTML = gaugeHtml(visit.happiness, true, visit.critic);
  $('bubble-text').textContent = orderLine(visit.items, state.seed + state.day, visitIndex(), visit.happiness, visit.critic);
  $('bubble-sub').textContent = `${visit.items.map((it) => `${it.def.emoji} ${ticketLabel(it)}`).join('  ·  ')}   ⏳ ${visit.patience}s`;
}

$('open-btn').addEventListener('click', () => {
  state.started = true;
  persist();
  arrive();
});

$('to-kitchen').addEventListener('click', showKitchen);

// ---------- patience ----------

const patience = { left: 0, total: 0, warned: false, timer: 0, last: 0 };

function startPatience(seconds: number, total = seconds): void {
  stopPatience();
  patience.left = seconds;
  patience.total = total;
  patience.warned = false;
  patience.last = performance.now();
  patience.timer = window.setInterval(tickPatience, 100);
  renderPatience();
}

function stopPatience(): void {
  window.clearInterval(patience.timer);
  patience.timer = 0;
}

function savePatience(): void {
  if (!patience.timer) return;
  notePatience(state, patience.left);
  saveGame(state);
}
window.addEventListener('pagehide', savePatience);

function tickPatience(): void {
  const now = performance.now();
  const dt = (now - patience.last) / 1000;
  patience.last = now;
  // the clock stops while the game is hidden or the help is open
  if (document.hidden || help.open) return;
  const shown = Math.ceil(patience.left);
  patience.left = Math.max(0, patience.left - dt);
  // save once a second, so reloading the page doesn't hand the customer fresh patience
  if (Math.ceil(patience.left) !== shown) savePatience();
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

const ingName = (id: string, english: string) => {
  const n = ingredientName(id, english);
  return getLang() === 'en' ? n.toLowerCase() : n;
};

const FRACTION_KEY: Record<number, Key> = { 2: 'ticket.half', 3: 'ticket.third', 4: 'ticket.quarter' };
const itemName = (it: OrderItem) => {
  const name = ingName(it.def.id, it.def.name);
  const frac = it.fraction || (it.isHalf ? 2 : 0);
  return frac ? t(FRACTION_KEY[frac], { name }) : t('ticket.piece', { t: it.target, name });
};

function renderTicket(): void {
  const visit = currentVisit();
  const rows = visit.items
    .map((it, i) => {
      const done = prepared[i];
      const active = !done && onBoard?.itemIndex === i;
      const mark = done ? `✓ ${Math.round(done.grams)}g` : active && onBoard ? t('ticket.onBoard', { g: onBoard.item.total }) : '';
      return `<li class="${done ? 'done' : active ? 'active' : ''}"><span>${it.def.emoji} ${itemName(it)}</span><em>${mark}</em></li>`;
    })
    .join('');
  // a wrong pick is not any item's match, so say what is actually on the board
  const wrongPick = onBoard && !prepared[onBoard.itemIndex] && onBoard.def.id !== visit.items[onBoard.itemIndex].def.id;
  const board = wrongPick ? `<div class="ticket-board">${t('ticket.wrongBoard', { name: ingName(onBoard!.def.id, onBoard!.def.name), g: onBoard!.item.total })}</div>` : '';
  $('ticket').innerHTML = `
    <div class="ticket-head">
      <div class="avatar">${customerAvatar(visit.customer, arrivalMood(visit.happiness))}</div>
      <div class="ticket-who">${visit.critic ? `${t('ticket.critic')} ` : ''}${t('ticket.order', { name: visit.customer.name })}</div>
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
        <img src="${ingredientThumb(d)}" alt="" /><span>${ingredientName(d.id, d.name)}</span></button>`,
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
  startPatience(patienceToResume(state, visit.patience), visit.patience);
  refresh = () => {
    renderTicket();
    renderBins();
    cutter.refresh();
    if (onBoard && prepared[onBoard.itemIndex]) $('serve-btn').textContent = nextUnfinished() >= 0 ? t('kitchen.nextItem') : t('kitchen.serve');
  };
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
  cutter.hint = state.day === 1 && visitIndex() === 0 && itemIndex === 0 ? t('hint.first') : null;
  cutter.load(onBoard.item);
  play('pick');
  renderTicket();
  renderBins();
});

cutter.onCut = () => {
  play('slice');
  renderBins();
};
cutter.onTrim = () => play('slice');
cutter.onMiss = () => play('miss');
// before the piece lands: how this customer will judge it (a perfect cut gets slow-motion and sparkles)
cutter.judge = (grams) => {
  if (!onBoard) return null;
  const visit = currentVisit();
  const it = scoreItem(state, visit.items[onBoard.itemIndex], onBoard.def, onBoard.item.total, grams, visit.happiness, visit.critic);
  const accuracy = accuracyOf(it);
  return { grade: it.grade, accuracy, label: `${GRADE_EMOJI[it.grade]} ${t('cut.verdict', { grade: t(`grade.${it.grade}` as Key), acc: pct(accuracy) })}` };
};
cutter.onPerfect = () => play('combo');
cutter.onLand = () => play('land');

cutter.onWeighed = (grams) => {
  play('beep');
  if (!onBoard) return;
  const visit = currentVisit();
  prepared[onBoard.itemIndex] = scoreItem(state, visit.items[onBoard.itemIndex], onBoard.def, onBoard.item.total, grams, visit.happiness, visit.critic);
  const btn = $('serve-btn');
  btn.textContent = nextUnfinished() >= 0 ? t('kitchen.nextItem') : t('kitchen.serve');
  btn.hidden = false;
  renderTicket();
};

/** Was the worst-cut piece too big or too small? (For the customer's complaint.) */
function sizeOff(items: ServedItem[]): 'big' | 'small' | null {
  const cut = items.filter((it) => !it.wrongItem);
  if (!cut.length) return null;
  const worst = cut.reduce((a, b) => (b.errorGrams / b.total > a.errorGrams / a.total ? b : a));
  return worst.grams === worst.target ? null : worst.grams > worst.target ? 'big' : 'small';
}

const REACTION_SFX: Record<Grade, Sfx> ={ perfect: 'perfect', great: 'great', ok: 'ok', miss: 'bad' };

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
  const r = serve(state, prepared as ServedItem[], visit, patience.total ? patience.left / patience.total : 0);
  persist();
  const grade = overallGrade(r.items);
  const wrong = r.items.find((it) => it.wrongItem);
  const earned = takings(r) > 0;
  if (earned) play('coin');
  if (r.bonus > 0) window.setTimeout(() => play('combo'), 200);
  window.setTimeout(() => play(wrong ? 'bad' : REACTION_SFX[grade]), earned ? 380 : 0);

  showReaction(
    visit,
    r,
    () => reactionLine(grade, wrong ? { id: wrong.wanted, name: wrong.ingredient } : null, state.seed + state.day, index, r.start, visit.critic, sizeOff(r.items)),
    () => (r.items.length === 1 ? singleResult(r.items[0]) : r.items.map(itemResult).join('')),
  );
});

/** The customer gave up waiting: they leave without paying, and much grumpier. */
function customerWalksOut(): void {
  const visit = currentVisit();
  const index = visitIndex();
  const r = walkOut(state, prepared.filter((p): p is ServedItem => p !== null), visit);
  persist();
  play('walkout');
  showReaction(
    visit,
    r,
    () => walkOutLine(state.seed + state.day, index, visit.happiness),
    () => `<b style="color:${GRADE_COLOR.miss}">${t('result.walkout')}</b> · ${t('result.walkoutSub')}`,
  );
}

function showReaction(visit: Visit, r: Served, line: () => string, sub: () => string): void {
  show('counter');
  hideCounterUi();
  // the customer stays at the counter to react
  renderScene(moodForSatisfaction(r.satisfaction), false, visit);
  const gauge = $('bubble-gauge');
  gauge.innerHTML = gaugeHtml(r.start);
  window.setTimeout(() => moveGauge(gauge, r.satisfaction), 350);
  const fillTexts = () => {
    $('bubble-name').textContent = visit.critic ? t('bubble.critic', { name: visit.customer.name }) : visit.customer.name;
    $('bubble-text').textContent = line();
    $('bubble-sub').innerHTML = sub();
    const parts: string[] = [];
    if (r.paid) parts.push(`<span>+${money(r.paid)}</span>`);
    if (r.tip) parts.push(`<span class="tip">${t('pay.tip', { m: money(r.tip) })}</span>`);
    if (r.bonus) parts.push(`<span class="combo">${t('pay.combo', { n: r.combo, m: money(r.bonus) })}</span>`);
    if (r.speed) parts.push(`<span class="speed">${t('pay.speed', { m: money(r.speed) })}</span>`);
    $('pay').innerHTML = parts.length ? parts.join('') : `<span class="none">${t('pay.none')}</span>`;
    $('next-customer').textContent = dayDone(state) ? t('counter.close') : t('counter.next');
  };
  fillTexts();
  $('bubble').hidden = false;
  $('pay').hidden = false;
  $('next-customer').hidden = false;
  refresh = () => {
    renderScene(moodForSatisfaction(r.satisfaction), false, visit);
    moveGauge(gauge, r.satisfaction);
    fillTexts();
  };
  updateHud(takings(r) > 0);
}

function singleResult(it: ServedItem): string {
  if (it.wrongItem) return `<b style="color:${GRADE_COLOR.miss}">${t('result.wrong')}</b> · ${t('result.wanted', { name: ingName(it.wanted, it.ingredient) })}`;
  const off = Math.round(it.errorGrams);
  const diff = off ? ` ${t(it.grams > it.target ? 'result.over' : 'result.under', { n: off })}` : '';
  return `<b style="color:${GRADE_COLOR[it.grade]}">${GRADE_EMOJI[it.grade]} ${t(`grade.${it.grade}` as Key)}</b> · ${t('result.scale', { g: Math.round(it.grams), t: it.target })}${diff} · <span class="acc">${t('result.acc', { acc: pct(accuracyOf(it)) })}</span>`;
}

function itemResult(it: ServedItem): string {
  const detail = it.wrongItem ? t('result.wrongItem') : `${Math.round(it.grams)}g / ${it.target}g <span class="acc">${pct(accuracyOf(it))}%</span>`;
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
  const tips = served.reduce((s, r) => s + r.tip + r.bonus + (r.speed ?? 0), 0);
  const cuts = served.flatMap((r) => r.items).filter((it) => !it.wrongItem);
  $('sum-acc').textContent = cuts.length ? `${pct(Math.round((cuts.reduce((a, it) => a + accuracyOf(it), 0) / cuts.length) * 10) / 10)}%` : '–';
  const avg = served.length ? Math.round(served.reduce((s, r) => s + r.satisfaction, 0) / served.length) : 0;
  $('sum-day').textContent = t('sum.day', { w: weekOf(state.day), d: state.day });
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
  $('next-day-btn').textContent = isWeekEnd(state.day) ? t('sum.review') : t('sum.nextDay');
  $('summary-card').hidden = false;
  refresh = showSummary;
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
  play('fanfare');
  const paint = () => {
    show('counter');
    hideCounterUi();
    renderScene();
    const need = starLimits(review.week)[PASSING_STARS - 1];
    $('review-week').textContent = t('review.week', { w: review.week });
    $('review-stars').textContent = stars(review.stars);
    $('review-text').textContent = t('review.text', { avg: Math.round(review.average), pass: PASSING_STARS, need });
    const nextWeek = weekOf(state.day);
    const next: string[] = weekChallenges(nextWeek).map((c) => t(c));
    const nextNeed = starLimits(nextWeek)[PASSING_STARS - 1];
    if (nextNeed > need) next.unshift(t('review.bar', { from: need, to: nextNeed }));
    $('review-next').innerHTML = next.length
      ? `<b>${t('review.harder', { w: nextWeek })}</b><ul>${next.map((c) => `<li>${c}</li>`).join('')}</ul>`
      : '';
    $('review-card').hidden = false;
    // the HUD keeps showing the week under review until the player starts the next one
    hudReviewDay = state.day - 1;
    updateHud();
  };
  paint();
  refresh = paint;
}

let endingShown = false;

function showEnding(): void {
  const over = state.over!;
  show('counter');
  hideCounterUi();
  const crowd = visits.slice(0, 5).map((v) => customerGroup(v.customer, 'unhappy'));
  $('scene').innerHTML = sceneSvg({ ...decor(), protest: crowd });
  setMusicWanted(false);
  if (!endingShown) play('protest');
  endingShown = true;
  const weeksOpen = over.week - 1;
  $('ending-stars').textContent = stars(over.stars);
  $('ending-text').textContent = t('ending.text', { s: over.stars });
  $('ending-stats').innerHTML = `
    <div><b>${weeksOpen}</b><span>${t('ending.weeks')}</span></div>
    <div><b>${state.day}</b><span>${t('ending.days')}</span></div>
    <div><b>${state.weekStars.length ? Math.max(...state.weekStars) : 0}★</b><span>${t('ending.best')}</span></div>`;
  $('ending-card').hidden = false;
  refresh = showEnding;
  updateHud();
}

$('review-go').addEventListener('click', () => {
  hudReviewDay = null;
  showHome();
});
$('new-shop-btn').addEventListener('click', () => {
  endingShown = false;
  setMusicWanted(true);
  // a new shop starts from scratch, but the chef's lifetime records carry over
  const keep = state.stats;
  state = newGame();
  state.stats = { ...keep, streak: 0, dayCuts: 0, dayAcc: 0 };
  visits = todaysVisits(state);
  persist();
  showHome();
});

// ---------- upgrades ----------

function sharpenCard(): string {
  const price = sharpenPrice(state);
  const max = SHARPEN_PRICES.length;
  const afford = price !== null && state.money >= price;
  const dots = SHARPEN_PRICES.map((_, i) => `<i class="${i < state.sharpen ? 'on' : ''}"></i>`).join('');
  return `<div class="card upgrade sharpen${price === null ? ' owned' : ''}">
      <div class="icon" aria-hidden="true">🔪</div>
      <h3>${t('sharpen.name')}<span class="level" aria-hidden="true">${dots}</span></h3>
      <p>${t('sharpen.desc', { l: state.sharpen, max })}</p>
      <button class="btn ${price === null ? 'ghost' : 'primary'} small" data-sharpen="1" ${!afford ? 'disabled' : ''}>
        ${price === null ? t('sharpen.max') : afford ? t('shop.buy', { m: money(price) }) : t('shop.need', { m: money(price) })}
      </button>
    </div>`;
}

function renderShop(): void {
  $('shop-money').textContent = money(state.money);
  $('shop-list').innerHTML = sharpenCard() + UPGRADES.map((u) => {
    const have = owns(state, u.id);
    const afford = state.money >= u.price;
    const text = upgradeText(u.id, u.name, u.description);
    return `<div class="card upgrade${have ? ' owned' : ''}">
      <div class="icon" aria-hidden="true">${u.icon}</div>
      <h3>${text.name}</h3>
      <p>${text.description}</p>
      <button class="btn ${have ? 'ghost' : 'primary'} small" data-buy="${u.id}" ${have || !afford ? 'disabled' : ''}>
        ${have ? t('shop.owned') : afford ? t('shop.buy', { m: money(u.price) }) : t('shop.need', { m: money(u.price) })}
      </button>
    </div>`;
  }).join('');
}

function openShop(back: () => void): void {
  shopReturn = back;
  renderShop();
  show('shop');
  refresh = renderShop;
}

$('home-shop-btn').addEventListener('click', () => openShop(showHome));
$('sum-shop-btn').addEventListener('click', () => openShop(showSummary));
$('shop-back').addEventListener('click', () => shopReturn());
$('shop-list').addEventListener('click', (e) => {
  const sharp = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-sharpen]');
  if (sharp) {
    if (!sharpen(state)) return;
    play('buy');
    persist();
    renderShop();
    updateHud(true);
    return;
  }
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-buy]');
  if (!btn || !buy(state, btn.dataset.buy!)) return;
  play('buy');
  if (state.served.length === 0) visits = todaysVisits(state); // new stock changes today's orders
  persist();
  renderShop();
  updateHud(true);
});

// ---------- records ----------

function renderRecords(): void {
  const st = state.stats;
  const { rank, next } = rankFor(st.earned);
  const from = RANKS[rank];
  const share = next === null ? 1 : (st.earned - from) / (next - from);
  const avg = averageAccuracy(st);
  const row = (label: Key, value: string) => `<div><span>${t(label)}</span><b>${value}</b></div>`;
  const days = st.days.slice(-14);
  const top = Math.max(1, ...days.map((d) => d.earned));
  const body = st.customers
    ? `<div class="rec-grid">
        ${row('records.acc', avg === null ? '–' : `${pct(avg)}%`)}
        ${row('records.best', st.cuts ? `${pct(st.bestAcc)}%` : '–')}
        ${row('records.perfects', `${st.perfects}`)}
        ${row('records.streak', `${st.bestStreak}`)}
        ${row('records.customers', `${st.customers}`)}
        ${row('records.walkouts', `${st.walkouts}`)}
        ${row('records.earned', money(st.earned))}
        ${row('records.bestDay', money(Math.max(st.bestDay, earnedToday(state))))}
      </div>
      ${days.length >= MIN_CHART_DAYS ? `<div class="rec-label">${t('records.days', { n: days.length })}</div>
      <div class="rec-days">${days.map((d) => `<i style="height:${Math.round((d.earned / top) * 100)}%" title="${money(d.earned)} · ${pct(d.acc)}%"></i>`).join('')}</div>` : ''}
      ${state.weekStars.length ? `<div class="rec-label">${t('records.weeks')}</div>
      <div class="rec-weeks">${state.weekStars.map((n, i) => `<div>${i + 1} <span>${stars(n)}</span></div>`).join('')}</div>` : ''}`
    : `<p>${t('records.none')}</p>`;
  $('records-body').innerHTML = `
    <div class="rec-rank"><b>🏅 ${t(`rank.${rank}` as Key)}</b>
      <span>${next === null ? t('records.top') : t('records.next', { m: money(next - st.earned), rank: t(`rank.${rank + 1}` as Key) })}</span></div>
    <div class="rec-bar"><i style="width:${Math.round(share * 100)}%"></i></div>
    ${body}`;
}

$('home-records-btn').addEventListener('click', () => {
  renderRecords();
  records.showModal();
});
$('records-close').addEventListener('click', () => records.close());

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
  setMusicWanted(true);
  markHelpSeen();
  help.close();
  showHome();
});

// ---------- sound ----------

// browsers only allow audio to start at the end of a tap or on a key press
for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(type, unlockAudio, { capture: true, passive: true });
}
// rotating the phone or leaving the app can pause audio for good on phones; rebuild it on the next tap
window.addEventListener('orientationchange', markAudioStale);
screen.orientation?.addEventListener?.('change', markAudioStale);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') markAudioStale();
});
window.addEventListener('pageshow', markAudioStale);
// a soft tick for every button that has no sound of its own
const OWN_SOUND = new Set(['serve-btn', 'next-customer', 'sound-btn', 'music-btn', 'next-day-btn']);
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.btn, .icon-btn');
  if (btn && !btn.disabled && !OWN_SOUND.has(btn.id) && !btn.dataset.buy && !btn.dataset.sharpen) play('click');
});

function renderSoundBtn(): void {
  const btn = $('sound-btn');
  btn.textContent = isMuted() ? '🔇' : '🔊';
  btn.setAttribute('aria-label', isMuted() ? t('sound.on') : t('sound.off'));
}
$('sound-btn').addEventListener('click', () => {
  setMuted(!isMuted());
  renderSoundBtn();
  play('click');
});
renderSoundBtn();

function renderMusicBtn(): void {
  const btn = $('music-btn');
  btn.classList.toggle('off', !isMusicOn());
  btn.setAttribute('aria-pressed', String(isMusicOn()));
  btn.setAttribute('aria-label', isMusicOn() ? t('music.off') : t('music.on'));
}
$('music-btn').addEventListener('click', () => {
  setMusicOn(!isMusicOn());
  renderMusicBtn();
  play('click');
});
renderMusicBtn();
// the music starts with the first tap (browsers block sound before that); the protest ending stops it
setMusicTrack(owns(state, 'records') ? 'records' : 'radio');
setMusicWanted(!state.over);

// ---------- language ----------

/** Fill every static label marked with data-i18n (text), data-i18n-aria and data-i18n-title. */
function applyStatic(): void {
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n as Key)));
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria as Key)));
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => (el.title = t(el.dataset.i18nTitle as Key)));
  document.querySelectorAll<HTMLElement>('[data-lang]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.lang === getLang())));
  document.documentElement.lang = getLang();
  renderSoundBtn();
  renderMusicBtn();
}

document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-lang]');
  if (!btn) return;
  const next = btn.dataset.lang as Lang;
  if (next === getLang()) return;
  setLang(next);
  applyStatic();
  refresh();
  if (records.open) renderRecords();
  updateHud();
});

applyStatic();

// ---------- install as an app (PWA) ----------

// Only on the real site (not inside a preview frame); localhost is allowed for testing.
const canInstall = window.self === window.top && (location.protocol === 'https:' || location.hostname === 'localhost');
if ('serviceWorker' in navigator && canInstall && !import.meta.env.DEV) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is a bonus; the game works without it */
    });
  });
}

// ---------- start ----------

if (state.over) showEnding();
else if (dayDone(state)) showSummary();
else showHome();
if (!hasSeenHelp()) help.showModal();
