// The top of Days in the Arise look: the land (land-ui.js), standing before the day that's open.
// Walk it with a drag, the arrow keys, a tap on a ridge or the month below; each day says what it
// was. Any day can be opened: past the last two weeks, it's the two weeks around that day. The
// journal, search and the month under it are drawn by life/screens.js, which tells this what day
// it is (show) and what its journal says (said).

import * as S from './store';
import { flyTo, hoursOf, isLive, landWords } from './land/land';
import { DAYS } from './land/hours';
import { marksOf, usePlace, fill, sayIn, dayName } from './land-ui.js';
import { painted } from './scene-ui.js';
import { esc } from './ui.js';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
let pick = () => {}; // (day): opens it, screens.js
export const initDays = (o) => (pick = o.pick);

let day = ''; // the day the words are about (while walking, the one being passed)
const intros = new Map(); // day -> what the top says of its journal's first sentences

const agoOf = (k) => Math.round((S.parseKey(S.todayKey()) - S.parseKey(k)) / 864e5);
// The two weeks a day is seen in: the last ones, or for an older day the ones around it.
function weeksOf(k) {
  const ago = agoOf(k), page = ago < DAYS ? 0 : Math.floor((ago - 1) / (DAYS - 1));
  return { end: S.addDays(S.todayKey(), -page * (DAYS - 1)), at: ago - page * (DAYS - 1) };
}
let end = '';

// The first sentences of its journal, as many as read well at this size: fewer where the window is
// short, so the hills and the journal both have room.
export function short(text, most = window.innerWidth >= 700 ? (window.innerHeight < 800 ? 170 : 250) : window.innerHeight < 700 ? 100 : 170) {
  if (text.length <= most) return text;
  let end = 0;
  for (const m of text.matchAll(/[.!?]+(?=\s|$)/g)) {
    if (end && m.index + m[0].length > most) break;
    end = m.index + m[0].length;
  }
  return end ? text.slice(0, end) : text;
}

function sayHTML() {
  const today = day === S.todayKey();
  const said = intros.get(day);
  const why = said === undefined ? '' : said ? said : today ? 'It fills in as the day goes.' : 'Nothing is written down for this day.';
  const near = agoOf(day) < 7;
  return `<h2 class="first-title ${near ? 'big' : ''}">${esc(dayName(day))}</h2>
    <p class="first-why">${esc(why)}</p>
    <div class="first-do">
      <button class="first-go" data-act="life-add" aria-label="Add to this day">Add to it</button>
      <button data-act="life-day" data-d="-1">Day before</button>
      ${today ? '' : '<button data-act="life-day" data-d="1">Day after</button><button data-act="life-today">Today</button>'}
    </div>`;
}

const PLACE = {
  root: '#daysTop',
  slot: '#sceneStage',
  marks: '#daysMarks',
  end: () => end,
  at: () => Math.round((S.parseKey(end) - S.parseKey(day)) / 864e5),
  far: () => DAYS - 1,
  ahead: () => marksOf(),
  pass(n) {
    day = S.addDays(end, -n);
    say();
  },
  land(n) {
    this.pass(n);
    pick(day);
  },
  // Past either end: the weeks before, or the ones after.
  beyond(n) {
    const k = S.addDays(end, -n);
    if (k > S.todayKey()) return false;
    pick(k);
    return true;
  },
};

const say = () => {
  const el = $('#daysSay');
  if (el) sayIn(el, sayHTML());
};

export function topHTML(k) {
  day = k;
  const w = weeksOf(k);
  end = w.end;
  usePlace(PLACE);
  flyTo(w.at);
  return `<div class="days-top" id="daysTop" aria-label="${esc(dayName(k))}" role="region">${painted('days', `<div class="first-say" id="daysSay" data-title>${sayHTML()}</div>`, landWords(hoursOf(end)), '<div class="first-marks away" id="daysMarks"></div>')}</div>`;
}
export const fillTop = () => void fill().then(() => $('#daysTop #sceneStage')?.setAttribute('aria-label', landWords(hoursOf(end))));

// Another day, with the page where it is. False when the top isn't on the page.
export function show(k) {
  if (!$('#daysTop')) return false;
  const w = weeksOf(k), other = w.end !== end, moved = day !== k;
  day = k;
  end = w.end;
  say();
  if (isLive() && (moved || other)) $('#daysMarks')?.classList.add('away');
  flyTo(w.at);
  if (other) fillTop();
  return true;
}

// Its journal has been read. Gives back what the top leaves out, for the journal under it: nothing
// is said twice on one screen.
export function said(k, intro) {
  const top = short(intro || '');
  intros.set(k, top);
  if (intros.size > 60) intros.delete(intros.keys().next().value);
  if (k === day) say();
  return (intro || '').slice(top.length).trim();
}
export const forget = () => intros.clear();
