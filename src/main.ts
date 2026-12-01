// Screen flow: shop front -> serve 5 customers (cut, weigh) -> end of service.

import { customerFor, customerSvg, moodFor, orderLine, reactionLine, type Customer } from './customer';
import { Cutter, GRADE_COLOR } from './cutter';
import { makeOrder, type Order } from './daily';
import { dayKey, formatCountdown, msUntilNextDay, orderNumber, parseDayKey } from './dates';
import { GRADE_EMOJI, GRADE_LABEL, scoreWeighed, totalOff, type CutResult } from './scoring';
import { hasSeenHelp, loadDay, loadStats, markHelpSeen, recordFinishedDay, saveDay } from './storage';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const screens = {
  order: $('screen-order'),
  cut: $('screen-cut'),
  done: $('screen-done'),
};

const cutter = new Cutter($<HTMLCanvasElement>('board'));

let day = dayKey();
let order: Order = makeOrder(day, orderNumber(day));
let customers: Customer[] = [];
let results: CutResult[] = [];
let index = 0;
let countdownTimer = 0;

const fmt = (g: number) => `${Math.round(g)}g`;

function show(name: keyof typeof screens): void {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle('is-active', key === name);
}

function setOrder(next: Order, saved: CutResult[]): void {
  order = next;
  customers = order.items.map((_, i) => customerFor(order.seed, i));
  results = saved.slice(0, order.items.length);
  index = results.length;
}

// ---------- shop front ----------

function showOrder(): void {
  $('ticket-title').textContent = order.practice ? 'PRACTICE' : 'TODAY';
  $('order-no').textContent = order.practice ? '' : `#${order.number}`;
  $('order-date').textContent = order.practice
    ? 'Unlimited customers, no stats'
    : parseDayKey(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  $('queue').innerHTML = customers
    .map((c, i) => {
      const r = results[i];
      const mood = r ? moodFor(r.grade) : 'neutral';
      const cls = r ? 'served' : i === index ? 'next' : '';
      return `<div class="queue-item ${cls}">
        <div class="avatar">${customerSvg(c, mood)}</div>
        <div class="queue-name">${c.name}</div>
        <div class="queue-mark">${r ? GRADE_EMOJI[r.grade] : ''}</div>
      </div>`;
    })
    .join('');
  const left = order.items.length - results.length;
  $('queue-note').textContent = results.length
    ? `${left} more ${left === 1 ? 'customer is' : 'customers are'} waiting.`
    : `${order.items.length} customers are waiting. Cut what they ask for and weigh it.`;
  $('start-btn').textContent = results.length ? 'Serve next customer' : 'Open the kitchen';
  show('order');
}

// ---------- serving ----------

function renderProgress(): void {
  $('cut-progress').innerHTML = order.items
    .map((_, i) => `<span class="${results[i]?.grade ?? (i === index ? 'current' : '')}"></span>`)
    .join('');
}

function showCustomer(mood: Parameters<typeof customerSvg>[1]): void {
  $('customer').innerHTML = customerSvg(customers[index], mood);
}

function showCut(): void {
  const item = order.items[index];
  const c = customers[index];
  showCustomer('neutral');
  const avatar = $('customer');
  avatar.classList.remove('arrive');
  void avatar.offsetWidth; // restart the walk-in animation
  avatar.classList.add('arrive');
  $('bubble-name').textContent = c.name;
  $('bubble-text').textContent = orderLine(item);
  $('bubble-sub').textContent = `${item.def.emoji} Whole ${item.def.name.toLowerCase()}: ${item.total}g`;
  $('cut-result').classList.add('is-hidden');
  renderProgress();
  show('cut');
  cutter.hint = index === 0 ? 'Drag all the way across to slice' : null;
  cutter.load(item);
}

cutter.onCut = () => {
  $('bubble-sub').textContent = 'Which piece is mine?';
};

cutter.onWeighed = (grams) => {
  const item = order.items[index];
  const r = scoreWeighed(grams, item.total, item.target, item.def.name, item.def.emoji);
  results.push(r);
  if (!order.practice) saveDay(day, results);

  showCustomer(moodFor(r.grade));
  $('bubble-text').textContent = reactionLine(r.grade, order.seed, index);
  $('bubble-sub').textContent = `${item.def.emoji} Ordered ${fmt(item.target)}`;

  const grade = $('grade');
  grade.textContent = `${GRADE_EMOJI[r.grade]} ${GRADE_LABEL[r.grade]}`;
  grade.style.color = GRADE_COLOR[r.grade];
  const off = Math.round(r.errorGrams);
  $('grade-detail').textContent =
    off === 0
      ? `Scale ${fmt(r.grams)} · ordered ${fmt(r.target)}`
      : `Scale ${fmt(r.grams)} · ordered ${fmt(r.target)} (${off}g ${r.grams > r.target ? 'over' : 'under'})`;
  $('next-btn').textContent = index === order.items.length - 1 ? 'Close the kitchen' : 'Next customer';
  $('cut-result').classList.remove('is-hidden');
  renderProgress();
};

$('next-btn').addEventListener('click', () => {
  if (results.length <= index) return;
  index += 1;
  if (index >= order.items.length) finish();
  else showCut();
});

// ---------- end of service ----------

function finish(): void {
  if (!order.practice) recordFinishedDay(day, results);
  showDone();
}

function showDone(): void {
  $('done-title').textContent = order.practice ? 'Practice done!' : 'Kitchen closed!';
  $('done-row').textContent = results.map((r) => GRADE_EMOJI[r.grade]).join('');
  $('done-total').innerHTML = `Off by <strong>${totalOff(results)}g</strong> in total`;
  $('done-list').innerHTML = results
    .map(
      (r, i) => `<li>
        <span class="avatar small">${customerSvg(customers[i], moodFor(r.grade))}</span>
        <span>${r.emoji} ${r.ingredient}<br><small>ordered ${fmt(r.target)}</small></span>
        <span class="cut">${fmt(r.grams)}</span>
        <span>${GRADE_EMOJI[r.grade]}</span>
      </li>`,
    )
    .join('');

  const stats = loadStats();
  $('stats').innerHTML = order.practice
    ? ''
    : `<div><b>${stats.played}</b><span>Days</span></div>
       <div><b>${stats.streak}</b><span>Streak</span></div>
       <div><b>${stats.maxStreak}</b><span>Best streak</span></div>`;
  $('stats').hidden = order.practice;
  $('countdown').hidden = order.practice;
  $('today-btn').hidden = !order.practice;
  $('practice-btn').textContent = order.practice ? 'More practice' : 'Practice kitchen';

  window.clearInterval(countdownTimer);
  const tick = () => {
    $('countdown').innerHTML = `New customers in <b>${formatCountdown(msUntilNextDay())}</b>`;
    if (dayKey() !== day && !order.practice) loadToday();
  };
  if (!order.practice) {
    tick();
    countdownTimer = window.setInterval(tick, 1000);
  }
  show('done');
}

// ---------- practice + day handling ----------

function startPractice(): void {
  setOrder(makeOrder(`practice:${Date.now()}:${Math.random()}`, 0, true), []);
  showOrder();
}

function loadToday(): void {
  day = dayKey();
  setOrder(makeOrder(day, orderNumber(day)), loadDay(day));
  if (results.length >= order.items.length) showDone();
  else showOrder();
}

$('start-btn').addEventListener('click', showCut);
$('practice-btn').addEventListener('click', startPractice);
$('today-btn').addEventListener('click', loadToday);

// ---------- help ----------

const help = $<HTMLDialogElement>('help');
$('help-btn').addEventListener('click', () => help.showModal());
$('help-close').addEventListener('click', () => {
  help.close();
  markHelpSeen();
});

loadToday();
if (!hasSeenHelp()) help.showModal();
