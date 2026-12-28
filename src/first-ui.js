// Today in the Arise look (docs/DESIGN.md, The table): one thing to do next in big words over a
// painting of a table by a window, and under it, on plain paper, what comes after it, what's done
// today, and the rest of Today's cards (today-tidy.js). This file has the words, the list and the
// buttons, worked out on this device; the painting and the way into it are table/table.ts, loaded
// once these are on the page. Everything here works without it.

import * as S from './store';
import * as NEEDS from './needs';
import { logEvents } from './ahead';
import { linkedEvents, openDeadlines } from './deadlines';
import { nextList, headline } from './lib/next';
import { hourOf } from './land/land';
import { fitTitle, needsAir } from './table/fit';
import { hueOf, looksLike, OBJECT, tableWords } from './table/objects';
import { sayIn, hhmm, start as startLand } from './land-ui.js';
import { glide } from './motion.js';
import { isSystem } from './words';
import { esc } from './ui.js';
import './styles/first.css';
import './styles/pages.css';
import './styles/settings.css';
import './styles/motion.css';
import './styles/calm.css';
import './styles/more.css';
import './styles/table.css';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const LATE = 22; // from here the day is done: what's left can wait
const SHOWN = 6; // rows of what's still to come, before Show the rest
const UNDO = 6000; // how long Undo stands beside the button, ms

let app = { workout: () => ({}), capture: () => '' }; // app.js: the workout still to do today, and the box to write in
export const initFirst = (a) => (app = { ...app, ...a });

let table = null; // table/table.ts, once it's here

// What they put off on this screen today (kept while Arise is open).
let later = new Set();
let laterDay = '';
let all = false; // every row, not only the first few
let undo = null; // the taps that take the last Done back

function list(now = Date.now()) {
  const k = S.todayKey();
  if (laterDay !== k) [later, laterDay, all, undo] = [new Set(), k, false, null];
  let needs = [];
  try {
    needs = NEEDS.list(now);
  } catch {}
  return nextList({
    now: hhmm(hourOf(now)),
    needs,
    ...app.workout(k),
    quests: S.questsFor(k).filter((x) => !x.done).map(({ goal, quest }) => ({ id: quest.id, title: quest.title, why: [quest.amount && `${quest.amount.target} ${quest.amount.unit}`.trim(), quest.how || `For ${goal.title}`].filter(Boolean).join('. ') })),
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

// ---------- the day as rows: {id, title, why, at (its time today or its day, on the right), time (to sort by), tick or open (taps), done}

const idOf = (n) => (n.kind === 'todo' ? `todo:${n.ref}` : n.key);

function rowOf(n) {
  const todo = n.kind === 'todo' ? S.state.todos[n.ref] : null;
  const row = { id: idOf(n), kind: n.kind, title: n.title, why: n.why, at: '' };
  if (todo) {
    const today = !todo.day || todo.day === S.todayKey();
    const time = (today && todo.time) || '';
    return { ...row, why: todo.from ? `From ${todo.from}` : today ? '' : n.why, at: time || (today ? '' : shortDay(todo.day)), time, tick: button(n)[1], open: `data-act="todo-edit" data-id="${esc(n.ref)}"` };
  }
  return n.kind === 'quest' ? { ...row, tick: button(n)[1] } : { ...row, at: dueDay(n.need), open: button(n)[1] };
}
// The day something that needs them is due.
function dueDay(need) {
  const day = need?.due ? openDeadlines().find((d) => d.key === need.due.key)?.day : need?.kind === 'money' ? S.state.debts[need.ref]?.due : '';
  return day ? shortDay(day) : '';
}

// The rest of today's events, your own and the calendars you connected.
function events(now = Date.now()) {
  const end = S.parseKey(S.addDays(S.todayKey(), 1)).getTime();
  const out = [];
  const add = (start, title, why, taps) => {
    const at = hhmm(hourOf(start));
    if (!out.some((e) => e.at === at && e.title === title)) out.push({ id: `event:${at}:${title}`, kind: 'event', title, why: why || '', at, time: at, open: taps });
  };
  for (const e of S.eventsBetween(now, end)) if (e.status !== 'no' && !e.allDay && e.start > now) add(e.start, e.title, e.location, `data-act="cal-ev" data-id="${esc(e.id)}" data-key="${esc(e.key)}"`);
  for (const e of linkedEvents()) if (e.status !== 'no' && !e.allDay && e.start > now && e.start < end) add(e.start, e.title, e.location, `data-act="cal-linked" data-id="${esc(e.id)}"`);
  for (const e of logEvents(now + 1, end)) add(e.start, e.title, '', 'data-act="nav" data-v="calendar"');
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

// "Late", "Today", "Thu" this week, "12 Jan" after that.
function shortDay(k) {
  const d = S.parseKey(k);
  const n = Math.round((d - S.parseKey(S.todayKey())) / 864e5);
  if (n < 1) return n ? 'Late' : 'Today';
  return d.toLocaleDateString(undefined, n < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}

function doneRows(k = S.todayKey()) {
  return [
    ...S.todosFor(k).done.map((t) => ({ id: `todo:${t.id}`, kind: 'todo', title: t.title, tick: `data-act="todo-tick" data-id="${esc(t.id)}"`, open: `data-act="todo-edit" data-id="${esc(t.id)}"` })),
    ...S.questsFor(k).filter((x) => x.done).map(({ quest }) => ({ id: `quest:${quest.id}`, kind: 'quest', title: quest.title, tick: `data-act="q-tick" data-q="${esc(quest.id)}"` })),
    ...S.sessionsOn(k).map((s) => ({ id: `workout:${s.workout}`, kind: 'workout', title: S.workoutName(s.workout, s), open: 'data-act="to-todo"' })),
  ].map((r) => ({ why: '', at: '', ...r, done: true }));
}

// Everything the screen says now: the words at the top, the rows under them, and what's drawn.
function look(now = Date.now()) {
  const k = S.todayKey();
  const h = hourOf(now);
  const left = list(now);
  const first = left[0];
  const coming = events(now);
  const done = doneRows(k);
  const used = [S.state.todos, S.state.events, S.state.logs].some((x) => Object.keys(x || {}).length) || S.state.goals.length;
  const rows = left.map(rowOf);
  const timed = [...rows.filter((r) => r.time), ...coming].sort((a, b) => a.at.localeCompare(b.at));
  const open = [...rows.filter((r) => !r.time), ...timed];
  const away = S.todosFor(k).later.slice(0, 3).map((t) => ({ id: `todo:${t.id}`, kind: 'todo', title: t.title, why: t.from ? `From ${t.from}` : t.time ? `At ${t.time}` : '', at: shortDay(t.day), later: true, tick: `data-act="todo-tick" data-id="${esc(t.id)}"`, open: `data-act="todo-edit" data-id="${esc(t.id)}"` }));
  const after = (id) => [...open.filter((r) => r.id !== id), ...away];

  // Someone new, with nothing written or connected yet: what to do here, in one line, at any hour.
  if (!first && !coming.length && !used && !done.length)
    return { say: { title: "What's on your mind?", why: 'A to-do, a date, a thought. Arise sorts it.', go: ['Write', 'data-act="first-write"'], more: 0 }, name: '', open: [], done, next: 'blank', blank: true };
  if ((h >= LATE || h < 4) && first?.kind !== 'resume') {
    const n = left.length;
    const did = done.length ? `You finished ${done.length === 1 ? 'one thing' : `${done.length} things`}. ` : '';
    const rest = n ? `${n === 1 ? 'One thing' : `${n} things`} can wait until tomorrow.` : 'Nothing is left over.';
    return { say: { title: 'That was the day.', why: did + rest, go: ['Say how it was', 'data-act="feel-write"'], more: n, moreText: 'See them' }, name: left.length ? 'Can wait until tomorrow' : 'Coming up', open: after(''), done, next: null };
  }
  if (first) return { say: { title: headline(first.title), why: first.why, go: button(first), key: first.key, more: left.length - 1 }, name: 'After this', open: after(idOf(first)), done, next: idOf(first) };
  const next = coming[0];
  return {
    say: { title: next ? `Free until ${next.at}.` : 'Nothing needs you.', why: next ? next.title : 'The rest of the day is yours.', go: ['Add something', 'data-act="first-write"'], extra: next && ['Open it', next.open], more: 0 },
    name: next ? 'After this' : 'Coming up',
    open: after(next?.id),
    done,
    next: next?.id ?? null,
  };
}

// What's drawn for them: `lead` is the one in the big words.
function drawn(v) {
  const things = [];
  const add = (r, today) => things.some((x) => x.id === r.id) || things.push({ id: r.id, title: r.title, object: looksLike(r.title, r.kind), hue: hueOf(r.title), done: !!r.done, today });
  if (v.blank) add({ id: 'blank', title: '' }, true);
  else if (v.next) add(v.lead, true);
  for (const r of v.open) add(r, !r.later);
  for (const r of v.done) add(r, true);
  return { things, next: v.next };
}
function now() {
  const v = look();
  if (v.next && !v.blank) v.lead = [...list().map(rowOf), ...events()].find((r) => r.id === v.next) || { id: v.next, title: '' };
  return v;
}

// ---------- the words

// A dot between two things stays at the end of a line, never at the start of the next, and a number
// stays with its word.
const dots = (s) => esc(s).replaceAll(' · ', '&nbsp;· ').replace(/(\d) (?=\p{L})/gu, '$1&nbsp;');

function sayHTML({ title, why, go, key, more, moreText, extra }) {
  return `<div class="table-now"><h2 class="first-title${needsAir(title) ? ' air' : ''}" id="firstTitle" dir="auto">${esc(title)}</h2>${why ? `<p class="first-why" dir="auto">${dots(why)}</p>` : ''}</div>
    <div class="first-do">
      <button class="first-go${go[0].length > 9 ? ' long' : ''}" ${go[1]}>${esc(go[0])}</button>
      ${extra ? `<button ${extra[1]}>${esc(extra[0])}</button>` : ''}
      ${undo ? `<button ${undo} data-undo>Undo</button>` : `${key && more ? `<button class="first-late" data-act="first-later" data-id="${esc(key)}">Later</button>` : ''}${more ? `<button class="first-more" data-act="first-more">${moreText || `${more} more`}</button>` : ''}`}
    </div>`;
}

const clock = () => hhmm(hourOf(Date.now()));
const whenHTML = () => `<span class="day-date">${esc(S.parseKey(S.todayKey()).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))}</span>, <span id="tableClock">${clock()}</span>`;

// Drawn by hand, like the rest: the box, its tick (twice: paper under it, so it stands out on the
// paint), a clock for what has a time and no box, an arrow for what opens.
const TICK = 'M15 29.500c4.200 3.600 7.400 7.400 10.300 12.200C31 28 40 15 54 3.500';
const BOX = `<svg viewBox="0 0 54 54" aria-hidden="true"><path d="M2.500 3C18 1.600 36 1.900 51.600 2.700c.7 16 .5 33-.3 48.600C36 52.400 18 52.100 3 51.300 1.800 36 2 18 2.700 1.700"/><path class="v" d="${TICK}"/><path class="v" d="${TICK}"/></svg>`;
const CLOCK = '<svg viewBox="0 0 54 54" aria-hidden="true"><path d="M29 12.300c-9-1.200-16.300 5.300-16.600 14.200-.3 8.700 6.300 15.300 14.800 15.400 8.600.1 14.900-6.500 14.800-15-.1-8.200-5.700-13.900-13.700-14.500M27.300 18.500l.2 9.200 6.500 4"/></svg>';
const ARROW = '<svg viewBox="0 0 54 54" aria-hidden="true"><path d="M13 27.600c9-.6 18.500-.7 28.300-.3M32.500 17.800c2.800 3.700 5.700 6.800 9 9.500-3.500 2.600-6.500 5.700-9.200 9.300"/></svg>';

function row(r) {
  const object = looksLike(r.title, r.kind);
  const mark = r.tick ? `<canvas data-thing="${esc(r.id)}"></canvas>${BOX}` : object === OBJECT.card ? (r.time ? CLOCK : ARROW) : `<canvas data-thing="${esc(r.id)}"></canvas>`;
  const words = `<strong dir="auto">${esc(r.title)}</strong>${r.why ? `<small dir="auto">${dots(r.why)}</small>` : ''}`;
  const box = r.tick && `role="checkbox" aria-checked="${!!r.done}" ${r.tick}`;
  const at = r.at ? `<em>${esc(r.at)}</em>` : '';
  const inside =
    r.tick && r.open
      ? `<button class="t-box" ${box} aria-label="${esc(r.title)}">${mark}</button><button class="t-words" ${r.open}>${words}</button>${at}`
      : `<button class="t-all" ${box || r.open}><span class="t-box">${mark}</span><span class="t-words">${words}</span>${at}</button>`;
  return `<li class="t-row${r.done ? ' done' : ''}" data-row="${esc(r.id)}">${inside}</li>`;
}
function listHTML({ name, open, done, blank }) {
  const shown = all || open.length <= SHOWN + 1 ? open : open.slice(0, SHOWN);
  const part = (title, rows, more = '') => (rows.length ? `<h2 tabindex="-1">${title}</h2><ul>${rows.map(row).join('')}</ul>${more}` : '');
  if (!open.length && !done.length) return `<h2 tabindex="-1">${blank ? 'Your list' : name}</h2><p class="t-none">${blank ? 'Nothing is on it yet. What you write goes here, with its day and time.' : 'Nothing else for now.'}</p>`;
  return part(name, shown, shown.length < open.length ? `<button class="t-more" data-act="first-all">Show the rest</button>` : '') + part('Done today', done);
}

const pictureWords = (m) => tableWords(m.things.filter((x) => x.today && x.done).length, m.things.filter((x) => x.today && !x.done && x.id !== 'blank').length);

export function firstHTML() {
  const v = now();
  return `<section class="table" id="first" aria-labelledby="firstTitle">
    <div class="table-top" id="tableTop">
      <p class="table-when">${whenHTML()}</p>
      <div class="first-say" id="firstSay" aria-live="polite">${sayHTML(v.say)}</div>
      <canvas class="table-big" id="tableBig" aria-hidden="true"></canvas>
    </div>
    <section class="table-list" id="tableList" aria-label="Today's list">${listHTML(v)}</section>
    <div class="table-stage" id="tableStage" role="img" aria-label="${esc(pictureWords(drawn(v)))}"></div>
    ${app.capture()}
  </section>`;
}

// The title as big as it can be, on two or three lines, over the button and never past the date.
let ruler = null;
function fitHead() {
  const el = $('#firstTitle');
  const box = el?.parentElement;
  if (!box?.clientWidth) return;
  el.style.fontSize = '';
  const css = getComputedStyle(el);
  const big = parseFloat(css.fontSize);
  ruler ||= document.createElement('canvas').getContext('2d');
  if (!ruler || !big) return;
  const room = Math.min(parseFloat(getComputedStyle(box).getPropertyValue('--room')) || 1, 1) * box.clientWidth;
  const why = $('.first-why', box);
  const line = why ? parseFloat(getComputedStyle(why).lineHeight) || 28 : 0;
  const tall = big * 1.92 - Math.max(0, (why?.offsetHeight || 0) - line);
  el.style.fontSize = `${fitTitle(el.textContent, { big, room: room - 2, tall, leading: needsAir(el.textContent) ? 1.12 : 0.92 }, (s, size) => {
    ruler.font = `${css.fontWeight} ${size}px ${css.fontFamily}`;
    return ruler.measureText(s).width - s.length * size * 0.05;
  })}px`;
}
// New words come up into their place; the button under them stays where it is.
const turn = (el) => $('.table-now', el)?.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.16,1,.3,1)' });

// After each time Today is drawn: the painting goes back in its place.
export function fillFirst() {
  fitHead();
  const rows = $('#tableList');
  if (rows) rows.was = listHTML(now());
  if (table) return table.mount(drawn(now()));
  if (!$('#tableStage')?.clientWidth) return; // nothing to draw on
  import('./table/table').then(
    (t) => {
      table = t;
      if ($('#first')) t.mount(drawn(now()));
    },
    () => {}, // the words and the list are there without it
  );
}
// Another screen is open: what the painting used goes back to the device.
export const leaveFirst = () => table?.leave();

// Something was saved, or what needs them changed: only the words and the list, so nothing they're
// writing goes.
export function repaint() {
  const el = $('#firstSay');
  if (!el || isSystem()) return;
  const v = now();
  sayIn(el, sayHTML(v.say), turn);
  fitHead();
  const rows = $('#tableList');
  const html = listHTML(v);
  if (rows && rows.was !== html) {
    const at = rows.contains(document.activeElement) ? document.activeElement : null;
    const same = at && [at.closest('[data-row]')?.dataset.row, at.className];
    rows.was = html;
    glide('#tableList', 'data-row', () => (rows.innerHTML = html));
    if (same) ([...rows.querySelectorAll('[data-row]')].find((r) => r.dataset.row === same[0])?.getElementsByClassName(same[1])[0] || $('h2', rows))?.focus({ preventScroll: true });
  }
  const model = drawn(v);
  $('#tableStage')?.setAttribute('aria-label', pictureWords(model));
  table?.update(model);
}

// What the list says already (today-tidy.js): the same thing isn't on the page twice.
export const saidItems = () => new Set(list().map((n) => n.need?.due).filter((d) => d?.src === 'item').map((d) => d.id));

let started = false;
let tapped = 0;
let undoing;
export function start() {
  if (started) return;
  started = true;
  startLand();
  // The day moves on while Arise is open: the clock, then what's next.
  let minute = '';
  setInterval(() => {
    const at = $('#tableClock');
    if (document.hidden || !at || at.textContent === clock()) return;
    $('.table-when').innerHTML = whenHTML();
    if (minute === (minute = clock().slice(0, 4))) return;
    repaint();
    table?.tick();
  }, 5000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !$('#tableClock')) return;
    $('.table-when').innerHTML = whenHTML();
    repaint();
  });
  window.addEventListener('resize', () => $('#first') && fitHead());
  document.fonts?.ready?.then?.(() => $('#first') && fitHead());
  document.addEventListener(
    'click',
    (e) => {
      const b = e.target?.closest?.('#firstSay :is([data-act="todo-tick"], [data-act="q-tick"])');
      if (!b) return;
      // The next thing's button is where this one's was: a second quick tap isn't for it.
      if (document.body.dataset.table === 'live' && e.isTrusted && performance.now() - tapped < 500) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      tapped = performance.now();
      clearTimeout(undoing);
      const back = b.dataset.undo !== undefined;
      undo = back ? null : b.dataset.act === 'q-tick' ? `data-act="q-tick" data-q="${esc(b.dataset.q)}"` : `data-act="todo-tick" data-id="${esc(b.dataset.id)}"`;
      if (!back)
        undoing = setTimeout(() => {
          undo = null;
          repaint();
        }, UNDO);
    },
    true,
  );
  // The box to write in opens when it's used, and shuts again once it's empty and left.
  for (const type of ['focusin', 'input'])
    document.addEventListener(type, (e) => {
      if (e.target?.id === 'captureIn') $('#first #captureCard')?.classList.add('open');
    });
  document.addEventListener('pointerdown', (e) => {
    const box = $('#first #captureCard.open');
    if (box && !box.contains(e.target) && !$('#captureIn')?.value && !$('#captureFile')?.files?.length && !$('.recording, [aria-pressed="true"]', box)) box.classList.remove('open');
  });
  // On a phone the keyboard doesn't cover it.
  const vv = window.visualViewport;
  const lift = () => document.documentElement.style.setProperty('--keys', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
  vv?.addEventListener('resize', lift);
  vv?.addEventListener('scroll', lift);
}

// ---------- taps

export function handleAction(act, el) {
  switch (act) {
    case 'first-later':
      later.delete(el.dataset.id);
      later.add(el.dataset.id);
      repaint();
      return true;
    case 'first-more':
      if (table) table.goTo('list');
      else $('#tableList')?.scrollIntoView?.({ block: 'start' });
      return true;
    case 'first-all':
      all = true;
      repaint();
      return true;
    case 'first-write':
      $('#captureIn')?.focus();
      return true;
  }
  return false;
}
