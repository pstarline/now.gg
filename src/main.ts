// Screen flow: order ticket -> cut 5 ingredients -> results.

import { Cutter, GRADE_COLOR } from './cutter';
import { makeOrder, targetLabel, ticketLabel, type Order } from './daily';
import { dayKey, formatCountdown, msUntilNextDay, orderNumber, parseDayKey } from './dates';
import { GRADE_EMOJI, GRADE_LABEL, scoreCut, shareText, totalOff, type CutResult } from './scoring';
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
let results: CutResult[] = [];
let index = 0;
let countdownTimer = 0;

const fmt = (g: number) => `${Math.round(g)}g`;
const label = () => (order.practice ? 'Practice' : `#${order.number}`);

function show(name: keyof typeof screens): void {
  for (const [key, el] of Object.entries(screens)) el.classList.toggle('is-active', key === name);
}

function toast(text: string): void {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('is-visible');
  window.setTimeout(() => el.classList.remove('is-visible'), 1800);
}

// ---------- order ticket ----------

function showOrder(): void {
  $('ticket-title').textContent = order.practice ? 'PRACTICE' : 'ORDER';
  $('order-no').textContent = order.practice ? '' : `#${order.number}`;
  $('order-date').textContent = order.practice
    ? 'Unlimited orders, no stats'
    : parseDayKey(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  $('order-list').innerHTML = order.items
    .map((item, i) => {
      const r = results[i];
      return `<li>
        <span class="emoji">${item.def.emoji}</span>
        <span class="name">${item.def.name}<small>${item.total}g</small></span>
        <span class="target">${ticketLabel(item)}</span>
        <span class="mark">${r ? GRADE_EMOJI[r.grade] : ''}</span>
      </li>`;
    })
    .join('');
  $('start-btn').textContent = results.length ? 'Continue cutting' : 'Start cutting';
  show('order');
}

// ---------- cutting ----------

function renderProgress(): void {
  $('cut-progress').innerHTML = order.items
    .map((_, i) => `<span class="${results[i]?.grade ?? (i === index ? 'current' : '')}"></span>`)
    .join('');
}

function showCut(): void {
  const item = order.items[index];
  $('cut-target').textContent = targetLabel(item);
  $('cut-sub').textContent = `${item.def.emoji} ${item.def.name} · ${item.total}g total`;
  $('cut-result').classList.add('is-hidden');
  renderProgress();
  show('cut');
  cutter.hint = index === 0 ? 'Drag all the way across to slice' : null;
  cutter.load(item);
}

cutter.onCut = (grams) => {
  const item = order.items[index];
  const result = scoreCut(grams, item.total, item.target, item.def.name, item.def.emoji);
  results.push(result);
  if (!order.practice) saveDay(day, results);
  window.setTimeout(() => showCutResult(result), 750);
  return result;
};

function showCutResult(r: CutResult): void {
  const grade = $('grade');
  grade.textContent = `${GRADE_EMOJI[r.grade]} ${GRADE_LABEL[r.grade]}`;
  grade.style.color = GRADE_COLOR[r.grade];
  const off = Math.round(r.errorGrams);
  $('grade-detail').textContent =
    off === 0
      ? `Target ${fmt(r.target)} · your piece ${fmt(r.grams)}, spot on!`
      : `Target ${fmt(r.target)} · your piece ${fmt(r.grams)} (${off}g ${r.grams > r.target ? 'over' : 'under'})`;
  $('next-btn').textContent = index === order.items.length - 1 ? 'See results' : 'Next ingredient';
  $('cut-result').classList.remove('is-hidden');
  renderProgress();
}

$('next-btn').addEventListener('click', () => {
  if (!cutter.isCut) return;
  index += 1;
  if (index >= order.items.length) finish();
  else showCut();
});

// ---------- results ----------

function finish(): void {
  if (!order.practice) recordFinishedDay(day, results);
  showDone();
}

function showDone(): void {
  $('done-title').textContent = order.practice ? 'Practice done!' : 'Order up!';
  $('done-row').textContent = results.map((r) => GRADE_EMOJI[r.grade]).join('');
  $('done-total').innerHTML = `Off by <strong>${totalOff(results)}g</strong> in total`;
  $('done-list').innerHTML = results
    .map(
      (r) => `<li>
        <span class="emoji">${r.emoji}</span>
        <span>${r.ingredient}<br><small>target ${fmt(r.target)}</small></span>
        <span class="cut">${fmt(r.grams)}</span>
        <span>${GRADE_EMOJI[r.grade]}</span>
      </li>`,
    )
    .join('');

  const stats = loadStats();
  $('stats').innerHTML = order.practice
    ? ''
    : `<div><b>${stats.played}</b><span>Played</span></div>
       <div><b>${stats.streak}</b><span>Streak</span></div>
       <div><b>${stats.maxStreak}</b><span>Best streak</span></div>`;
  $('stats').style.display = order.practice ? 'none' : '';
  $('countdown').style.display = order.practice ? 'none' : '';
  $('today-btn').style.display = order.practice ? '' : 'none';
  $('practice-btn').textContent = order.practice ? 'Another practice order' : 'Practice kitchen';

  window.clearInterval(countdownTimer);
  const tick = () => {
    const ms = msUntilNextDay();
    $('countdown').innerHTML = `Next order in <b>${formatCountdown(ms)}</b>`;
    if (dayKey() !== day && !order.practice) loadToday();
  };
  if (!order.practice) {
    tick();
    countdownTimer = window.setInterval(tick, 1000);
  }
  show('done');
}

$('share-btn').addEventListener('click', async () => {
  const text = shareText(label(), results);
  // Inside an embedded preview frame the share sheet is blocked, so copy instead.
  const embedded = window.self !== window.top;
  try {
    if (navigator.share && !embedded) {
      await navigator.share({ text });
      return;
    }
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to clipboard!');
  } catch {
    toast('Could not share');
  }
});

// ---------- practice + day handling ----------

function startPractice(): void {
  order = makeOrder(`practice:${Date.now()}:${Math.random()}`, 0, true);
  results = [];
  index = 0;
  showOrder();
}

function loadToday(): void {
  day = dayKey();
  order = makeOrder(day, orderNumber(day));
  results = loadDay(day).slice(0, order.items.length);
  index = results.length;
  if (results.length >= order.items.length) showDone();
  else showOrder();
}

$('start-btn').addEventListener('click', () => {
  index = results.length;
  showCut();
});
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
