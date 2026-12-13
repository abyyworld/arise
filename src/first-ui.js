// The top of Today in the Arise look: one thing to do next in big words, the land of the last two
// weeks behind it (land/), the hours still to come standing on today's ridge, and the line to
// write anything. Everything on it is worked out on this device.

import * as S from './store';
import * as NEEDS from './needs';
import { logEvents } from './ahead';
import { nextList, headline, sizeOf, marksFor } from './lib/next';
import { showLand, hourOf, hoursNow, landWords } from './land/land';
import { currentLook, schemeOf } from './look';
import { isSystem } from './words';
import { esc, openSheet } from './ui.js';
import './styles/first.css';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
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
    default:
      return ['Open', `data-act="need-open" data-id="${id}"`];
  }
}

// Today's timed things still ahead: your own events, the calendars you connected, timed to-dos.
function ahead(now = Date.now()) {
  const k = S.todayKey();
  const end = S.parseKey(S.addDays(k, 1)).getTime();
  const out = [];
  const add = (hour, title) => out.some((m) => m.hour === hour && m.title === title) || out.push({ hour, title });
  for (const e of S.eventsBetween(now, end)) if (!e.allDay && e.start > now && e.start < end) add(hourOf(e.start), e.title);
  for (const b of logEvents(now, end)) add(hourOf(b.start), b.title);
  for (const t of S.todosFor(k).open)
    if (t.time && (!t.day || t.day === k)) {
      const [h, m] = t.time.split(':').map(Number);
      add(h + m / 60, t.title);
    }
  return out.filter((m) => m.hour > hourOf(now)).sort((a, b) => a.hour - b.hour);
}

function say(now = Date.now()) {
  const all = list(now);
  const h = hourOf(now);
  const k = S.todayKey();
  const first = all[0];
  if ((h >= LATE || h < 4) && first?.kind !== 'resume') {
    const done = S.todosFor(k).done.length + S.questsFor(k).filter((x) => x.done).length;
    const n = all.length;
    const did = done ? `You finished ${done === 1 ? 'one thing' : `${done} things`}. ` : '';
    const left = n ? `${n === 1 ? 'One thing' : `${n} things`} can wait until tomorrow.` : 'Nothing is left over.';
    return { title: 'That was the day.', why: did + left, go: ['Say how it was', 'data-act="feel-write"'], more: n, moreText: 'See them' };
  }
  if (first) return { title: headline(first.title), why: first.why, go: button(first), key: first.key, more: all.length - 1 };
  const next = ahead(now)[0];
  const empty = !hoursNow(now).some((v) => v > 0);
  return {
    title: next ? `Free until ${hhmm(next.hour)}.` : 'Nothing needs you.',
    why: next ? next.title : empty ? 'Write anything below. Your days build up here as you go.' : 'The rest of the day is yours.',
    go: ['Add something', 'data-act="first-write"'],
    more: 0,
  };
}

function sayHTML() {
  const { title, why, go, key, more, moreText } = say();
  return `<h2 class="first-title ${sizeOf(title)}" id="firstTitle">${esc(title)}</h2>
    ${why ? `<p class="first-why">${esc(why)}</p>` : ''}
    <div class="first-do">
      <button class="first-go" ${go[1]}>${esc(go[0])}</button>
      ${key && more ? `<button data-act="first-later" data-id="${esc(key)}">Later</button>` : ''}
      ${more ? `<button data-act="first-more">${moreText || `${more} more`}</button>` : ''}
    </div>`;
}

export const firstHTML = () => `<section class="first" id="first" aria-labelledby="firstTitle">
    <div class="land-slot" id="landSlot" role="img" aria-label="${esc(landWords(hoursNow()))}"></div>
    <div class="first-say" id="firstSay">${sayHTML()}</div>
    <div class="first-marks" id="firstMarks"></div>
    ${app.capture()}
  </section>`;

// ---------- on the ridge

function standOn(s) {
  const el = $('#firstMarks');
  if (!el) return;
  const now = hourOf(Date.now());
  const per = s.width / (s.to - s.from); // page pixels an hour
  const x = (h) => (h - s.from) * per;
  const top = (h) => s.crest(h);
  let line = '';
  for (let h = s.from; h <= now; h += 0.04) line += `${line ? 'L' : 'M'}${x(h).toFixed(1)} ${top(h).toFixed(1)}`;
  const words = s.width < 700 ? 132 : 176;
  const marks = marksFor(ahead(), { now, from: s.from, to: s.to, room: words / per, tight: 58 / per });
  el.innerHTML = `<svg aria-hidden="true" width="${s.width}" height="${s.height}"><path d="${line}"/><circle cx="${x(now).toFixed(1)}" cy="${top(now).toFixed(1)}" r="9"/></svg>
    <p class="mark now" style="transform:translate(${Math.max(28, Math.min(s.width - 28, x(now))).toFixed(1)}px,${(top(now) + 16).toFixed(1)}px)"><span>Now</span></p>
    <ul aria-label="Still to come today">${marks.map((m, i) => `<li class="mark" style="transform:translate(${x(m.hour).toFixed(1)}px,${(top(m.hour) - 62).toFixed(1)}px)"><b>${hhmm(m.hour)}</b>${m.words ? `<span style="width:max-content;max-width:${Math.min(220, (marks[i + 1] ? x(marks[i + 1].hour) : s.width) - x(m.hour) - 18).toFixed(0)}px">${esc(m.title)}</span>` : `<span class="sr-only">${esc(m.title)}</span>`}</li>`).join('')}</ul>`;
}

// After each time Today is drawn: the land goes back in its place, and is drawn again if the day
// has moved on.
export function fillFirst() {
  const slot = $('#landSlot');
  if (!slot) return;
  void showLand(slot, { dark: schemeOf(currentLook()) === 'dark', onScene: standOn }).then(
    () => slot.setAttribute('aria-label', landWords(hoursNow())),
    () => {},
  );
}

// Something was saved, or what needs them changed: only the words, so nothing they're writing goes.
export function repaint() {
  const el = $('#firstSay');
  if (!el || isSystem()) return;
  const open = $('#firstLeft');
  if (open) open.innerHTML = leftHTML() || '<li>Nothing left. The rest of the day is yours.</li>';
  const html = sayHTML();
  if (el.dataset.was !== html) {
    const had = el.contains(document.activeElement);
    el.innerHTML = html;
    el.dataset.was = html;
    if (had) $('.first-go', el)?.focus({ preventScroll: true });
  }
}

let resizing = 0;
let started = false;
export function start() {
  if (started) return;
  started = true;
  window.addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(fillFirst, 250);
  });
  try {
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', fillFirst);
  } catch {}
  // The day moves on while Arise is open.
  setInterval(() => {
    if (document.hidden || !$('#first')) return;
    repaint();
    fillFirst();
  }, 5 * 60_000);
  const moved = () => document.body.classList.toggle('moved', window.scrollY > 24);
  window.addEventListener('scroll', moved, { passive: true });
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
    case 'first-more':
      moreSheet();
      return true;
    case 'first-write':
      $('#captureIn')?.focus();
      return true;
  }
  return false;
}
