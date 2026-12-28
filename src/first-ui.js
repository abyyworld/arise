// The top of Today in the Arise look: one thing to do next in big words, the land of the last two
// weeks behind it (land/), the hours still to come standing on today's ridge, and the line to
// write anything. Where the land is live, it moves: the ridges come up, the sun's yellow dot runs
// along today's to Now, and the view goes back from day to day (land-ui.js), each day saying what
// it was. Everything on it is worked out on this device.

import * as S from './store';
import * as NEEDS from './needs';
import { nextList, headline, sizeOf } from './lib/next';
import { hourOf, hoursNow, landWords, flyTo, isLive } from './land/land';
import { DAYS } from './land/hours';
import { usePlace, fill, walkTo, sayIn, marksOf, ring, hhmm, dayName, start as startLand } from './land-ui.js';
import { isSystem } from './words';
import { esc, openSheet } from './ui.js';
import './styles/first.css';
import './styles/pages.css';
import './styles/settings.css';
import './styles/motion.css';
import './styles/calm.css';
import './styles/more.css';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const LATE = 22; // from here the day is done: what's left can wait

let app = { workout: () => ({}), capture: () => '' }; // app.js: the workout still to do today, and the box to write in
export const initFirst = (a) => (app = { ...app, ...a });

// What they put off on this screen today (kept while Arise is open).
let later = new Set();
let laterDay = '';

function list(now = Date.now()) {
  const k = S.todayKey();
  if (laterDay !== k) [later, laterDay] = [new Set(), k];
  let needs = [];
  try {
    needs = NEEDS.list(now);
  } catch {}
  return nextList({
    now: hhmm(hourOf(now)),
    needs,
    ...app.workout(k),
    quests: S.questsFor(k).filter((x) => !x.done).map(({ goal, quest }) => ({ id: quest.id, title: quest.title, why: quest.how || `For ${goal.title}` })),
    todos: S.todosFor(k).open,
    later,
  });
}

// The button for each kind of thing, and the taps it makes (the same ones its card has).
function button(n) {
  const d = n.need;
  const id = esc(n.ref);
  switch (n.kind) {
    case 'resume':
      return ['Carry on', 'data-act="nav" data-v="workout"'];
    case 'workout':
      return ['See the workout', 'data-act="to-todo"'];
    case 'quest':
      return ['Done', `data-act="q-tick" data-q="${id}"`];
    case 'todo':
      return ['Done', `data-act="todo-tick" data-id="${id}"`];
    case 'reply':
      return d?.mail ? ['Draft a reply', `data-act="need-draft" data-id="${id}"`] : ['Open', `data-act="need-open" data-id="${id}"`];
    case 'money':
      return ['Open', `data-act="money-person" data-v="${esc(d?.who || '')}" data-cur="${esc(d?.cur || '')}"`];
    case 'decision':
      return ['Say how it went', `data-act="decision-open" data-id="${id}"`];
    case 'clash':
      return ['Sort it out', `data-act="need-open" data-id="${id}"`];
    case 'deadline':
      if (d?.due?.src === 'item') return ['Open', `data-act="ls-open" data-id="${esc(d.due.id)}"`];
    // falls through
    default:
      return ['Open', `data-act="need-open" data-id="${id}"`];
  }
}

// ---------- looking back

let back = 0; // how many days back the view stands
const daySaid = new Map(); // day: what it was, in the words of its journal

// As far back as there is anything to see.
function farthest() {
  const hours = hoursNow();
  for (let d = 0; d < DAYS; d++) if (hours.slice(d * 24, d * 24 + 24).some((v) => v > 0)) return DAYS - 1 - d;
  return 0;
}

// What that day was. Asked for a day early, so the words are there when the view arrives.
function readDay(n) {
  const k = S.addDays(S.todayKey(), -n);
  if (n > farthest() || daySaid.has(k)) return k;
  daySaid.set(k, '');
  import('./life/memory')
    .then((M) => M.builtJournal(k))
    .then(
      (j) => {
        daySaid.set(k, j.intro.trim() || 'Nothing is written down for this day.');
        if (back === n) repaint();
      },
      () => daySaid.delete(k),
    );
  return k;
}

function sayDay() {
  const k = readDay(back);
  return `<h2 class="first-title big" id="firstTitle">${esc(dayName(k))}</h2>
    <p class="first-why">${esc(daySaid.get(k))}</p>
    <div class="first-do">
      <button class="first-go" data-act="life-open-day" data-day="${k}" aria-label="Open this day">Open</button>
      <button data-act="first-day" data-n="${back + 1}" ${back >= farthest() ? 'disabled' : ''}>Day before</button>
      <button data-act="first-day" data-n="${back - 1}">Day after</button>
      <button data-act="first-day" data-n="0" aria-label="Back to now">Now</button>
    </div>`;
}

// The words of the ridge the view is at, or passing.
function passing(n) {
  back = n;
  $('#first')?.classList.toggle('back', back > 0);
  repaint();
}

const PLACE = {
  root: '#first',
  slot: '#landSlot',
  marks: '#firstMarks',
  end: () => S.todayKey(),
  at: () => back,
  far: farthest,
  pass: passing,
  land: passing,
  ahead: marksOf,
  seen: (s) => {
    repaint(); // Look back, now there's somewhere to look
    setTimeout(() => readDay(s.day + 1), 1500);
  },
};

function say(now = Date.now()) {
  const all = list(now);
  const h = hourOf(now);
  const k = S.todayKey();
  const first = all[0];
  const next = marksOf(now)[0];
  // Someone new, with nothing written or connected yet: what to do here, in one line, at any hour.
  const used = [S.state.todos, S.state.events, S.state.logs].some((x) => Object.keys(x || {}).length) || S.state.goals.length;
  if (!first && !next && !used && !hoursNow(now).some((v) => v > 0))
    return { title: "What's on your mind?", why: 'Say it or write it: a to-do, a date, a thought. Arise puts it in the right place.', go: ['Write', 'data-act="first-write"'], more: 0 };
  if ((h >= LATE || h < 4) && first?.kind !== 'resume') {
    const done = S.todosFor(k).done.length + S.questsFor(k).filter((x) => x.done).length;
    const n = all.length;
    const did = done ? `You finished ${done === 1 ? 'one thing' : `${done} things`}. ` : '';
    const left = n ? `${n === 1 ? 'One thing' : `${n} things`} can wait until tomorrow.` : 'Nothing is left over.';
    return { title: 'That was the day.', why: did + left, go: ['Say how it was', 'data-act="feel-write"'], more: n, moreText: 'See them' };
  }
  if (first) return { title: headline(first.title), why: first.why, go: button(first), key: first.key, more: all.length - 1 };
  return {
    title: next ? `Free until ${hhmm(next.hour)}.` : 'Nothing needs you.',
    why: next ? next.title : 'The rest of the day is yours.',
    go: ['Add something', 'data-act="first-write"'],
    more: 0,
  };
}

function sayHTML() {
  if (back) return sayDay();
  const { title, why, go, key, more, moreText } = say();
  return `<h2 class="first-title ${sizeOf(title)}" id="firstTitle">${esc(title)}</h2>
    ${why ? `<p class="first-why">${esc(why)}</p>` : ''}
    <div class="first-do">
      <button class="first-go" ${go[1]}>${esc(go[0])}</button>
      ${key && more ? `<button data-act="first-later" data-id="${esc(key)}">Later</button>` : ''}
      ${more ? `<button data-act="first-more">${moreText || `${more} more`}</button>` : ''}
      ${isLive() && farthest() ? '<button data-act="first-day" data-n="1">Look back</button>' : ''}
    </div>`;
}

export const firstHTML = () => {
  back = 0; // Today always opens on now
  usePlace(PLACE);
  flyTo(0);
  return `<section class="first" id="first" aria-labelledby="firstTitle">
    <div class="land-slot" id="landSlot" role="img" aria-label="${esc(landWords(hoursNow()))}"></div>
    <div class="first-say" id="firstSay">${sayHTML()}</div>
    <div class="first-marks" id="firstMarks"></div>
    ${app.capture()}
  </section>`;
};

// After each time Today is drawn: the land goes back in its place, and is drawn again if the day
// has moved on.
export function fillFirst() {
  const slot = $('#landSlot');
  if (slot) void fill().then(() => slot.setAttribute('aria-label', landWords(hoursNow())));
}

// Something was saved, or what needs them changed: only the words, so nothing they're writing goes.
export function repaint() {
  const el = $('#firstSay');
  if (!el || isSystem()) return;
  const open = $('#firstLeft');
  if (open) open.innerHTML = leftHTML() || '<li>Nothing left. The rest of the day is yours.</li>';
  sayIn(el, sayHTML());
}

let started = false;
export function start() {
  if (started) return;
  started = true;
  startLand();
  // The day moves on while Arise is open.
  setInterval(() => {
    if (document.hidden || !$('#first')) return;
    repaint();
    fillFirst();
  }, 5 * 60_000);
  document.addEventListener('click', (e) => e.target?.closest?.('#first :is([data-act="todo-tick"], [data-act="q-tick"])') && ring(), true);
  // The box to write in opens when it's used, and stays open.
  for (const type of ['focusin', 'input'])
    document.addEventListener(type, (e) => {
      if (e.target?.id === 'captureIn') $('#first #captureCard')?.classList.add('open');
    });
}

// ---------- taps

function leftHTML() {
  return list()
    .map((n) => {
      const [label, taps] = button(n);
      return `<li><span><b>${esc(n.title)}</b>${n.why ? `<small>${esc(n.why)}</small>` : ''}</span><button class="btn small" ${taps} aria-label="${esc(`${label}: ${n.title}`)}">${esc(label)}</button></li>`;
    })
    .join('');
}
const moreSheet = () => openSheet(`<div class="first-sheet"><h2 class="display sheet-title">What's left</h2><ul id="firstLeft">${leftHTML()}</ul></div>`);

export function handleAction(act, el) {
  switch (act) {
    case 'first-later':
      later.delete(el.dataset.id);
      later.add(el.dataset.id);
      repaint();
      return true;
    case 'first-day':
      walkTo(Number(el.dataset.n) || 0);
      return true;
    case 'first-more':
      moreSheet();
      return true;
    case 'first-write':
      $('#captureIn')?.focus();
      return true;
  }
  return false;
}
