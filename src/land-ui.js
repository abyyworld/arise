// The land on a page: its words, the line of the day it stands before, and the hand on it (a drag
// or the arrow keys walk through the days, a tap on a ridge goes there). Used by Today
// (first-ui.js) and Days (days-ui.js), one at a time: the screen that is open is the `place`.

import * as S from './store';
import { logEvents } from './ahead';
import { marksFor } from './lib/next';
import { showLand, hourOf, flyTo, isLive, lean, pushIn, still, wake, dayAt } from './land/land';
import { currentLook, schemeOf } from './look';
import { esc } from './ui.js';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
export const hhmm = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
export const dayName = (k) => {
  const n = Math.round((S.parseKey(S.todayKey()) - S.parseKey(k)) / 864e5);
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : S.parseKey(k).toLocaleDateString(undefined, n < 7 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' });
};

// {
//   root, slot, marks: selectors; end(): the last day of its two weeks; at(): the day the view is at, days back from it;
//   far(): the farthest it goes; pass(n): the view goes past that day, so say it; land(n): it stops there;
//   ahead(): what's still to come, when the day is today; seen(scene): the land is there
// }
let place = null;
export const usePlace = (p) => (place = p);
const here = () => (place && $(place.root) ? place : null);

export function fill() {
  const p = here();
  const slot = p && $(p.slot);
  if (!slot) return Promise.resolve();
  return showLand(slot, {
    dark: schemeOf(currentLook()) === 'dark',
    end: p.end(),
    horizon: p.horizon?.(),
    onScene: (s) => p === place && standOn(p, s),
    onMove: (t) => {
      const el = p === place && $(p.marks);
      if (el) el.style.transform = t;
    },
  }).catch(() => {});
}

// Goes to a day of these two weeks. The screen says it first, so the words are there on the way.
export function walkTo(n) {
  const p = here();
  if (!p) return;
  const to = Math.max(0, Math.min(p.far(), n));
  if (isLive()) $(p.marks)?.classList.add('away');
  flyTo(to);
  p.land(to);
}
export const away = () => $(here()?.marks)?.classList.add('away');

// ---------- on the ridge

const EASE = 'cubic-bezier(.6,.02,.2,1)'; // the one big movement: a soft start and a soft stop

// The timed things of a stretch of time, in order: your own events and the calendars you connected.
export function timed(from, to) {
  const out = [];
  const add = (hour, title) => out.some((m) => m.hour === hour && m.title === title) || out.push({ hour, title });
  for (const e of S.eventsBetween(from, to)) if (e.status !== 'no' && !e.allDay && e.start >= from && e.start < to) add(hourOf(e.start), e.title);
  for (const b of logEvents(from, to)) add(hourOf(b.start), b.title);
  return out.sort((a, b) => a.hour - b.hour);
}

// Today's, still ahead.
export function marksOf(now = Date.now()) {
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

function standOn(p, s) {
  const el = $(p.marks);
  if (!el) return;
  if (s.day && !s.live) return el.classList.add('away'); // a still picture only has the nearest ridge right
  el.style.transformOrigin = `50% ${s.horizon * 100}%`;
  const now = hourOf(Date.now());
  const k = S.addDays(s.end, -s.day);
  const past = k !== S.todayKey();
  const until = past ? s.to : now;
  const per = s.width / (s.to - s.from); // page pixels an hour
  const x = (h) => (h - s.from) * per;
  const top = (h) => s.crest(h, s.day);
  const points = [];
  for (let h = s.from; h < until; h += 0.04) points.push([x(h), top(h)]);
  points.push([x(until), top(until)]);
  const words = s.width < 700 ? 132 : 176;
  const start = S.parseKey(k).getTime();
  const marks = marksFor(past ? timed(start, start + 864e5) : p.ahead(), { now: past ? s.from : now, from: s.from, to: s.to, room: words / per, tight: 58 / per }).filter((m) => !past || m.words);
  // Its words stand clear of the land they're over, however it rises beside them.
  const over = (m) => Math.min(...[0, 0.25, 0.5, 0.75, 1].map((q) => top(Math.min(s.to, m.hour + (m.words ? (q * words) / per : 0))))) - 62;
  el.innerHTML = `<svg aria-hidden="true" width="${s.width}" height="${s.height}"><path pathLength="1" d="M${points.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('L')}"/></svg>
    ${past ? '' : `<i class="now-dot" style="transform:translate(${x(now).toFixed(1)}px,${top(now).toFixed(1)}px)"><i></i></i>
    <p class="mark now" style="transform:translate(${Math.max(28, Math.min(s.width - 28, x(now))).toFixed(1)}px,${(top(now) + 16).toFixed(1)}px)"><span>Now</span></p>`}
    ${(past ? [8, 13, 18, 22] : []).map((h) => `<p class="mark now" aria-hidden="true" style="transform:translate(${x(h).toFixed(1)}px,${s.height - (p.foot ?? 64)}px)"><span>${hhmm(h)}</span></p>`).join('')}
    <ul aria-label="${past ? 'That day' : 'Still to come today'}">${marks.map((m, i) => `<li class="mark" style="--i:${i};--h:${(top(m.hour) - over(m)).toFixed(0)}px;transform:translate(${x(m.hour).toFixed(1)}px,${over(m).toFixed(1)}px)"><b>${hhmm(m.hour)}</b>${m.words ? `<span style="width:max-content;max-width:${Math.min(220, (marks[i + 1] ? x(marks[i + 1].hour) : s.width) - x(m.hour) - 18).toFixed(0)}px">${esc(m.title)}</span>` : `<span class="sr-only">${esc(m.title)}</span>`}</li>`).join('')}</ul>`;
  el.classList.remove('away');
  el.classList.toggle('arrive', s.fresh && !still());
  if (s.fresh) p.seen?.(s);
  if (s.fresh && !still()) run(el, points, past ? 700 : 1100);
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
    points.map((q, i) => ({ transform: `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`, offset: far[i] / all })),
    { duration, easing: EASE, fill: 'backwards' },
  );
}

// Something was finished: one ring of light from Now.
export function ring() {
  if (!still()) $('.now-dot > i')?.animate?.([{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(9)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
}

// ---------- the words

// Puts new words in `el`. Only new words move; a small change under the same words doesn't.
export function sayIn(el, html) {
  if (el.dataset.was === html) return;
  const had = el.contains(document.activeElement) && (document.activeElement.dataset.act || '');
  const act = had && `${document.activeElement.dataset.act}|${document.activeElement.textContent}`;
  const was = el.dataset.was && !still() && el.animate ? el.cloneNode(true) : null;
  const same = was && $('.first-title', was)?.textContent;
  el.innerHTML = html;
  el.dataset.was = html;
  if (was && same !== $('.first-title', el)?.textContent) swap(el, was);
  if (had !== false) ([...el.querySelectorAll('button:not(:disabled)')].find((b) => `${b.dataset.act}|${b.textContent}` === act) || $('.first-go', el))?.focus({ preventScroll: true });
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
  was.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).onfinish = () => was.remove();
  [...el.children].forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 140 + i * 50, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
}

// ---------- the hand

let resizing = 0;
let started = false;
export function start() {
  if (started) return;
  started = true;
  window.addEventListener('resize', () => {
    clearTimeout(resizing);
    resizing = setTimeout(fill, 250);
  });
  try {
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', fill);
  } catch {}
  document.addEventListener('visibilitychange', () => document.hidden || wake());
  window.addEventListener(
    'scroll',
    () => {
      document.body.classList.toggle('moved', window.scrollY > 24);
      if (here()) pushIn(Math.min(1, window.scrollY / window.innerHeight)); // the page moves on, and so do you
    },
    { passive: true },
  );
  hand();
}

// It leans with a mouse, a drag walks through the days, and a tap goes to the ridge under it.
function hand() {
  let drag = null;
  const on = (t) => here() && t?.closest?.(place.root);
  const busy = (t) => !on(t) || !!t.closest('button, a, input, textarea, select, .capture');
  const under = (e) => {
    const box = $(place.slot).getBoundingClientRect();
    const n = dayAt(e.clientX - box.left, e.clientY - box.top);
    return n === null || n > place.far() ? null : n;
  };
  document.addEventListener('pointermove', (e) => {
    if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x;
      if (!drag.on && Math.abs(dx) > 10) {
        drag.on = true;
        away();
        document.body.classList.add('dragging');
      }
      if (drag.on && here()) {
        const t = performance.now();
        drag.v = 0.6 * drag.v + 0.4 * ((e.clientX - drag.last) / Math.max(1, t - drag.t));
        [drag.last, drag.t] = [e.clientX, t];
        const at = Math.max(0, Math.min(place.far(), drag.from + dx / drag.per));
        flyTo(at);
        if (Math.round(at) !== place.at()) place.pass(Math.round(at));
      }
    } else if (e.pointerType === 'mouse' && on(e.target)) {
      lean((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      name(isLive() && !busy(e.target) ? under(e) : null, e);
    } else name(null);
  });
  document.addEventListener('pointerdown', (e) => {
    name(null);
    if (!isLive() || e.button || busy(e.target) || !place.far()) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, t: performance.now(), v: 0, from: place.at(), per: Math.max(90, window.innerWidth / 7), on: false };
  });
  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    document.body.classList.remove('dragging');
    if (!here()) return;
    // A flick goes on a little further.
    if (d.on) walkTo(Math.round(d.from + (d.last - d.x + d.v * 160) / d.per));
    else if (e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) {
      const n = under(e);
      if (n !== null && n !== place.at()) walkTo(n);
    }
  };
  document.addEventListener('pointerup', drop);
  document.addEventListener('pointercancel', drop);
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !isLive() || !here() || window.scrollY > window.innerHeight / 2) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable], dialog, [role="dialog"], [role="tablist"], .seg, .cal-grid') || $('dialog[open]')) return;
    const at = place.at();
    const to = e.key === 'ArrowLeft' ? at + 1 : e.key === 'ArrowRight' ? at - 1 : e.key === 'Escape' && at ? 0 : null;
    if (to === null) return;
    if (to < 0 || to > place.far()) {
      if (place.beyond?.(to)) e.preventDefault();
      return;
    }
    e.preventDefault();
    walkTo(to);
  });
}

// With a mouse: the name of the day whose ridge is under it.
function name(n, e) {
  const p = here();
  let el = $('#ridgeName');
  if (n === null || !p || n === p.at()) {
    if (el) el.classList.remove('on');
    return;
  }
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'ridgeName' });
    el.setAttribute('aria-hidden', 'true');
    document.body.append(el);
  }
  el.textContent = dayName(S.addDays(p.end(), -n));
  el.style.transform = `translate(${Math.min(e.clientX + 14, window.innerWidth - 190)}px,${e.clientY - 34}px)`;
  el.classList.add('on');
}
