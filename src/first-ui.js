// The top of Today in the Arise look: one thing to do next in big words, the land of the last two
// weeks behind it (land/), the hours still to come standing on today's ridge, and the line to
// write anything. Where the land is live, it moves: the ridges come up, the sun's yellow dot runs
// along today's to Now, and the view flies back from day to day (drag it, the arrow keys, or Look
// back), each day saying what it was. Everything on it is worked out on this device.

import * as S from './store';
import * as NEEDS from './needs';
import { logEvents } from './ahead';
import { nextList, headline, sizeOf, marksFor } from './lib/next';
import { showLand, hourOf, hoursNow, landWords, flyTo, isLive, lean, pushIn, still, wake } from './land/land';
import { DAYS } from './land/hours';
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

// ---------- looking back

let back = 0; // how many days back the view stands
const daySaid = new Map(); // day: what it was, in the words of its journal

// As far back as there is anything to see.
function farthest() {
  const hours = hoursNow();
  for (let d = 0; d < DAYS; d++) if (hours.slice(d * 24, d * 24 + 24).some((v) => v > 0)) return DAYS - 1 - d;
  return 0;
}

const dayName = (k, n) => (n === 1 ? 'Yesterday' : S.parseKey(k).toLocaleDateString(undefined, n < 7 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' }));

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
  return `<h2 class="first-title big" id="firstTitle">${esc(dayName(k, back))}</h2>
    <p class="first-why">${esc(daySaid.get(k))}</p>
    <div class="first-do">
      <button class="first-go" data-act="life-open-day" data-day="${k}" aria-label="Open this day">Open</button>
      <button data-act="first-day" data-n="${back + 1}" ${back >= farthest() ? 'disabled' : ''}>Day before</button>
      <button data-act="first-day" data-n="${back - 1}">Day after</button>
      <button data-act="first-day" data-n="0" aria-label="Back to now">Now</button>
    </div>`;
}

// Fly to the ridge of `n` days ago.
function look(n) {
  passing(n);
  flyTo(back);
  $('#firstMarks')?.classList.add('away');
}
// The words of the ridge the view is at, or passing.
function passing(n) {
  back = Math.max(0, Math.min(farthest(), n));
  $('#first')?.classList.toggle('back', back > 0);
  repaint();
}

// The timed things of one day, in order: your own events, the calendars you connected, timed to-dos.
function timed(from, to) {
  const out = [];
  const add = (hour, title) => out.some((m) => m.hour === hour && m.title === title) || out.push({ hour, title });
  for (const e of S.eventsBetween(from, to)) if (!e.allDay && e.start >= from && e.start < to) add(hourOf(e.start), e.title);
  for (const b of logEvents(from, to)) add(hourOf(b.start), b.title);
  return out.sort((a, b) => a.hour - b.hour);
}

// Today's, still ahead.
function ahead(now = Date.now()) {
  const k = S.todayKey();
  const end = S.parseKey(S.addDays(k, 1)).getTime();
  const out = timed(now, end);
  for (const t of S.todosFor(k).open)
    if (t.time && (!t.day || t.day === k)) {
      const [h, m] = t.time.split(':').map(Number);
      out.push({ hour: h + m / 60, title: t.title });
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
  if (back) [back] = [0, flyTo(0)]; // Today always opens on now
  return `<section class="first" id="first" aria-labelledby="firstTitle">
    <div class="land-slot" id="landSlot" role="img" aria-label="${esc(landWords(hoursNow()))}"></div>
    <div class="first-say" id="firstSay">${sayHTML()}</div>
    <div class="first-marks" id="firstMarks"></div>
    ${app.capture()}
  </section>`;
};

// ---------- on the ridge

const EASE = 'cubic-bezier(.6,.02,.2,1)'; // the one big movement: a soft start and a soft stop

function standOn(s) {
  const el = $('#firstMarks');
  if (!el) return;
  el.style.transformOrigin = `50% ${s.width < 700 ? 54 : 50}%`;
  const now = hourOf(Date.now());
  const until = s.day ? s.to : now;
  const per = s.width / (s.to - s.from); // page pixels an hour
  const x = (h) => (h - s.from) * per;
  const top = (h) => s.crest(h, s.day);
  const points = [];
  for (let h = s.from; h < until; h += 0.04) points.push([x(h), top(h)]);
  points.push([x(until), top(until)]);
  const words = s.width < 700 ? 132 : 176;
  const start = S.parseKey(S.addDays(S.todayKey(), -s.day)).getTime();
  const marks = marksFor(s.day ? timed(start, start + 864e5) : ahead(), { now: s.day ? s.from : now, from: s.from, to: s.to, room: words / per, tight: 58 / per }).filter((m) => !s.day || m.words);
  // Its words stand clear of the land they're over, however it rises beside them.
  const over = (m) => Math.min(...[0, 0.25, 0.5, 0.75, 1].map((p) => top(Math.min(s.to, m.hour + (m.words ? (p * words) / per : 0))))) - 62;
  const label = s.day ? 'That day' : 'Still to come today';
  el.innerHTML = `<svg aria-hidden="true" width="${s.width}" height="${s.height}"><path pathLength="1" d="M${points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}"/></svg>
    ${s.day ? '' : `<i class="now-dot" style="transform:translate(${x(now).toFixed(1)}px,${top(now).toFixed(1)}px)"><i></i></i>
    <p class="mark now" style="transform:translate(${Math.max(28, Math.min(s.width - 28, x(now))).toFixed(1)}px,${(top(now) + 16).toFixed(1)}px)"><span>Now</span></p>`}
    ${(s.day ? [8, 13, 18, 22] : []).map((h) => `<p class="mark now" aria-hidden="true" style="transform:translate(${x(h).toFixed(1)}px,${s.height - 64}px)"><span>${hhmm(h)}</span></p>`).join('')}
    <ul aria-label="${label}">${marks.map((m, i) => `<li class="mark" style="--i:${i};--h:${(top(m.hour) - over(m)).toFixed(0)}px;transform:translate(${x(m.hour).toFixed(1)}px,${over(m).toFixed(1)}px)"><b>${hhmm(m.hour)}</b>${m.words ? `<span style="width:max-content;max-width:${Math.min(220, (marks[i + 1] ? x(marks[i + 1].hour) : s.width) - x(m.hour) - 18).toFixed(0)}px">${esc(m.title)}</span>` : `<span class="sr-only">${esc(m.title)}</span>`}</li>`).join('')}</ul>`;
  el.classList.remove('away');
  el.classList.toggle('arrive', s.fresh && !still());
  if (s.fresh && s.live) {
    repaint(); // Look back, now there's somewhere to look
    setTimeout(() => readDay(s.day + 1), 1500);
  }
  if (s.fresh && !still()) run(el, points, s.day ? 700 : 1100);
}

// The line draws itself along the ridge, with the yellow dot at its tip until it stands on Now.
function run(el, points, duration) {
  const line = $('path', el);
  if (!line?.animate) return;
  line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration, easing: EASE, fill: 'backwards' });
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const all = far[far.length - 1] || 1;
  $('.now-dot', el)?.animate(
    points.map((p, i) => ({ transform: `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`, offset: far[i] / all })),
    { duration, easing: EASE, fill: 'backwards' },
  );
}

// Something was finished: one ring of light from Now.
function ring() {
  if (!still()) $('.now-dot > i')?.animate?.([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(9)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
}

// After each time Today is drawn: the land goes back in its place, and is drawn again if the day
// has moved on.
export function fillFirst() {
  const slot = $('#landSlot');
  if (!slot) return;
  void showLand(slot, {
    dark: schemeOf(currentLook()) === 'dark',
    onScene: standOn,
    onMove: (t) => {
      const el = $('#firstMarks');
      if (el) el.style.transform = t;
    },
  }).then(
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
    const was = el.dataset.was && !still() && el.animate ? el.cloneNode(true) : null;
    // Only new words move; a small change under the same words doesn't.
    const same = was && $('.first-title', was)?.textContent;
    el.innerHTML = html;
    el.dataset.was = html;
    if (was && same !== $('.first-title', el)?.textContent) swap(el, was);
    if (had) $('.first-go', el)?.focus({ preventScroll: true });
  }
}

// The old words go up and out, the new ones come up into their place. The new ones are there from
// the start, so a tap in the middle always lands on what's true now.
function swap(el, was) {
  for (const x of el.parentElement.querySelectorAll('.first-gone')) x.remove();
  was.removeAttribute('id');
  was.className = 'first-say first-gone';
  was.setAttribute('aria-hidden', 'true');
  was.inert = true;
  for (const x of was.querySelectorAll('[id]')) x.removeAttribute('id');
  el.after(was);
  const up = 'cubic-bezier(.16,1,.3,1)';
  was.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).onfinish = () => was.remove();
  [...el.children].forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 140 + i * 50, easing: up, fill: 'backwards' }));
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
  const moved = () => {
    document.body.classList.toggle('moved', window.scrollY > 24);
    if ($('#first')) pushIn(Math.min(1, window.scrollY / window.innerHeight)); // the page moves on, and so do you
  };
  document.addEventListener('visibilitychange', () => document.hidden || wake());
  document.addEventListener('click', (e) => e.target?.closest?.('#first :is([data-act="todo-tick"], [data-act="q-tick"])') && ring(), true);
  hand();
  window.addEventListener('scroll', moved, { passive: true });
  // The box to write in opens when it's used, and stays open.
  for (const type of ['focusin', 'input'])
    document.addEventListener(type, (e) => {
      if (e.target?.id === 'captureIn') $('#first #captureCard')?.classList.add('open');
    });
}

// The land under a hand: it leans with a mouse, and a drag walks through the days.
function hand() {
  let drag = null;
  const busy = (t) => !t?.closest?.('#first') || !!t.closest('button, a, input, textarea, select, .capture');
  document.addEventListener('pointermove', (e) => {
    if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x;
      if (!drag.on && Math.abs(dx) > 10) {
        drag.on = true;
        $('#firstMarks')?.classList.add('away');
        document.body.classList.add('dragging');
      }
      if (drag.on) {
        const t = performance.now();
        drag.v = 0.6 * drag.v + 0.4 * ((e.clientX - drag.last) / Math.max(1, t - drag.t));
        [drag.last, drag.t] = [e.clientX, t];
        const at = Math.max(0, Math.min(farthest(), drag.from + dx / drag.per));
        flyTo(at);
        if (Math.round(at) !== back) passing(Math.round(at));
      }
    } else if (e.pointerType === 'mouse' && e.target?.closest?.('#first')) lean((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!isLive() || !farthest() || e.button || busy(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, last: e.clientX, t: performance.now(), v: 0, from: back, per: Math.max(90, window.innerWidth / 7), on: false };
  });
  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    document.body.classList.remove('dragging');
    // A flick goes on a little further.
    if (d.on) look(Math.round(d.from + (d.last - d.x + d.v * 160) / d.per));
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !isLive() || !$('#first') || window.scrollY > window.innerHeight / 2) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable], dialog, [role="dialog"]') || $('dialog[open]')) return;
    const to = e.key === 'ArrowLeft' ? back + 1 : e.key === 'ArrowRight' ? back - 1 : e.key === 'Escape' && back ? 0 : null;
    if (to === null || to < 0 || to > farthest()) return;
    e.preventDefault();
    look(to);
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
      look(Number(el.dataset.n) || 0);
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
