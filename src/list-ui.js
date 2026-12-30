// Your list (lib/tracked.ts): applications, posts, events, research, places to live and trials, in
// one place, the soonest first. Written in a sentence and put in the right area on the device, with
// no AI. Each has where it stands (changed right in the row), a next step, a date that reminds
// (src/deadlines.ts), a link and notes. The same rows show on Today and in the Calendar.

import * as S from './store';
import { wordsFor } from './lib/deadlines';
import { cleanUrl } from './lib/events';
import { AREAS, AREA_IDS, STAGES, grouped, items, parseItem, stageName, stageOf, step, verbOf } from './lib/tracked';
import * as IMP from './list-import-ui.js';
import { onFinds } from './list-watch';
import { saidItems } from './first-ui.js';
import { moreBox } from './more.js';
import { painted, showScene } from './scene-ui.js';
import { hueOf, looksLike, shelved, shelfWords } from './table/objects';
import { glide } from './motion.js';
import { closeSheet, esc, icon, openSheet, toast } from './ui.js';
import { isSystem } from './words';
import './styles/list.css';

export const VIEW = 'list';
const SOON = 14; // days ahead that Today shows
const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;

let area = null; // the one shown (none: all)
let picked = null; // the area picked for what's being written, over the one worked out

// ---------- a row

const lower = (s) => s.replace(/^./, (x) => x.toLowerCase());
const daysTo = (t) => S.daysBetween(S.todayKey(), t.day);
const dateWords = (t, today) => (t.day ? wordsFor({ what: 'other', day: t.day, time: t.time, verb: verbOf(t) }, today) : '');

function whenHTML(t) {
  if (!t.day || t.done) return '<span class="ls-when"></span>';
  const n = daysTo(t);
  if (n < 0) return `<span class="ls-when${verbOf(t) ? ' late' : ''}"><b class="word">${verbOf(t) ? 'Late' : 'Past'}</b></span>`;
  return n === 0 ? '<span class="ls-when"><b class="word">Today</b></span>' : `<span class="ls-when"><b>${n}</b> <small>${n === 1 ? 'day' : 'days'}</small></span>`;
}

const stageSelect = (t) => `<select class="ls-stage" data-ls-stage="${esc(t.id)}" aria-label="Where ${esc(t.title)} stands">${STAGES.map((s) => `<option value="${s}"${s === stageOf(t) ? ' selected' : ''}>${esc(stageName(t, s))}</option>`).join('')}</select>`;

export function row(t, today = S.todayKey(), { showArea = true, next = false } = {}) {
  const said = t.done ? '' : dateWords(t, today);
  const line = [showArea ? AREAS[t.area].name : '', showArea ? lower(said) : said].filter(Boolean).join(', ');
  return `<li class="ls-row${t.done ? ' done' : ''}${next ? ' next' : ''}" data-ls="${esc(t.id)}">
    ${whenHTML(t)}
    <button class="ls-open" data-act="ls-open" data-id="${esc(t.id)}"><b>${esc(t.title)}</b>${line ? `<span>${esc(line)}</span>` : ''}${t.next && !t.done ? `<span class="ls-next">Next: ${esc(t.next)}</span>` : ''}</button>
    ${stageSelect(t)}
  </li>`;
}

// ---------- the screen

// `next`: the id of the next one to do, its days in blue.
const group = (name, list, next = '') => (list.length ? `<section class="ls-group"><h2>${name}</h2><ul class="ls-rows">${list.map((t) => row(t, undefined, { showArea: !area, next: t.id === next })).join('')}</ul></section>` : '');

// The same one Today puts first, or the soonest.
const nextOf = (dated) => [...saidItems()].find((id) => dated.some((t) => t.id === id)) ?? dated[0]?.id;

function bodyHTML() {
  const all = items(S.state.todos);
  if (!all.length) {
    return `<div class="ls-empty"><p>Write one thing you're keeping track of, and Arise works out where it goes and when to remind you.</p>
      <ul>${AREA_IDS.map((a) => `<li><button data-act="ls-example" data-v="${a}"><b>${esc(AREAS[a].name)}</b><span>${esc(AREAS[a].example)}</span></button></li>`).join('')}</ul></div>`;
  }
  const g = grouped(S.state.todos, area);
  const used = AREA_IDS.filter((a) => all.some((t) => t.area === a && !t.done) || a === area);
  const chips = used.length > 1 ? `<nav class="seg ls-areas" aria-label="Area"><button data-act="ls-area" data-v=""${area ? '' : ' class="on" aria-current="true"'}>All</button>${used.map((a) => `<button data-act="ls-area" data-v="${a}"${a === area ? ' class="on" aria-current="true"' : ''}>${esc(AREAS[a].name)}</button>`).join('')}</nav>` : '';
  const open = g.dated.length + g.open.length + g.waiting.length;
  return `${chips}
    ${open ? group('With a date', g.dated, nextOf(g.dated)) + group('No date yet', g.open) + group('Waiting to hear', g.waiting) : '<p class="muted">Nothing open here.</p>'}
    ${g.finished.length ? moreBox('list', `<ul class="ls-rows">${g.finished.slice(0, 50).map((t) => row(t, undefined, { showArea: !area })).join('')}</ul>`, `Finished (${g.finished.length})`) : ''}`;
}

// The shelf behind the name of the page: the next few things on the list. What waits to hear is
// painted, since your part of it is done.
function shelf() {
  const g = grouped(S.state.todos), next = nextOf(g.dated) ?? null, open = [...g.dated, ...g.open], sent = (t) => stageOf(t) === 'waiting' || stageOf(t) === 'yes';
  const things = shelved(open.filter((t) => t.id === next || !sent(t)), [...open.filter((t) => t.id !== next && sent(t)), ...g.waiting], next);
  return { model: { things: things.map((t) => ({ id: t.id, title: t.title, object: looksLike(t.title), hue: hueOf(t.title), done: t.id !== next && sent(t) })), next }, label: shelfWords(things.map((t) => t.title)) };
}
const paintShelf = () => {
  if (isSystem()) return;
  const { model, label } = shelf();
  showScene('list', model, label);
};

export function renderList(app) {
  picked = null;
  if (area && !items(S.state.todos).some((t) => t.area === area)) area = null;
  const from = (inner) => `<div class="ls-from">${inner}</div>`;
  const finds = `<span id="lsFinds">${IMP.findsLine()}</span>`;
  const file = '<button class="link" type="button" data-act="li-open">Add from a file</button>'; // after the list in the Arise look
  app.innerHTML = `${isSystem() ? '<header class="page-head"><div><h1 class="display">Your list</h1></div></header>' : painted('list', '<h1 class="display" data-title>Your list<i class="base"></i></h1>', shelf().label)}
    <form class="ls-add" data-form="ls-add">
      <label class="sr-only" for="lsIn">Add something to your list</label>
      <input id="lsIn" type="text" maxlength="500" autocomplete="off" enterkeyhint="done" placeholder="Grant by 12 January">
      <button class="btn primary" type="submit">Add</button>
      <p class="muted small" id="lsWhat" aria-live="polite"></p>
      <div class="chips" id="lsPick" role="group" aria-label="Area" hidden></div>
    </form>
    ${isSystem() ? from(finds + file) : from(finds)}
    <div id="lsBody">${bodyHTML()}</div>
    ${isSystem() ? '' : from(file)}`;
  paintShelf();
}

// ---------- on Today: what's due in the next two weeks

function cardHTML() {
  const today = S.todayKey();
  const g = grouped(S.state.todos);
  const soon = g.dated.filter((t) => daysTo(t) <= SOON && (daysTo(t) >= 0 || verbOf(t)));
  const open = g.dated.length + g.open.length + g.waiting.length;
  const finds = IMP.findsLine();
  if (!soon.length && !finds) return '<div id="listCard" hidden></div>';
  return `<section class="panel ls-card" id="listCard">
    <div class="panel-title">${icon('list')}<span>Your list</span></div>
    ${soon.length ? `<ul class="ls-rows">${soon.slice(0, 4).map((t) => row(t, today)).join('')}</ul>` : ''}
    ${finds}
    <button class="link" data-act="nav" data-v="${VIEW}">${open > 4 || open > soon.length ? `All ${open} on your list` : 'Open your list'}</button>
  </section>`;
}
export const todayCard = () => cardHTML();
export function repaintCard() {
  const el = $('#listCard');
  if (el) el.outerHTML = cardHTML();
}

// ---------- after a change

const listeners = [];
export const onListChange = (fn) => listeners.push(fn);
function repaint() {
  const body = $('#lsBody');
  if (body) glide('#lsBody', 'data-ls', () => (body.innerHTML = bodyHTML()));
  if (body) paintShelf();
  paintFinds();
  repaintCard();
  listeners.forEach((fn) => fn());
}
function paintFinds() {
  const el = $('#lsFinds');
  if (el) el.innerHTML = IMP.findsLine();
}
IMP.onAdded(repaint);
onFinds(() => {
  paintFinds();
  repaintCard();
});

// ---------- adding one, here and in the box on Today

const whenText = (c) => (c.day ? wordsFor({ what: 'other', day: c.day, time: c.time, verb: verbOf(c) }, S.todayKey()) : '');
export function whatText(c) {
  if (!c.area) return 'Which area is it? Pick one below.';
  const bits = [`${AREAS[c.area].name}: "${c.title}"`, stageOf(c) === 'idea' ? '' : lower(stageName(c)), lower(whenText(c)), c.next ? `next: ${lower(c.next)}` : ''].filter(Boolean);
  return `${bits.join(', ')}.`;
}

// Saves what lib/tracked.ts read. Without an area it asks which one, in a sheet. Null until then.
export function addParsed(c) {
  if (!c.area) {
    openSheet(`<div class="ls-sheet"><h2 class="display sheet-title">${esc(c.title)}</h2><p>Where does it go?</p>
      <div class="chips">${AREA_IDS.map((a) => `<button class="chip" type="button" data-act="ls-put" data-v="${a}">${esc(AREAS[a].name)}</button>`).join('')}</div></div>`);
    waiting = c;
    return null;
  }
  const t = S.addItem({ title: c.title, area: c.area, stage: c.stage, day: c.day, time: c.time, next: c.next, url: c.url });
  if (t) repaint();
  return t;
}
let waiting = null;
export const addedText = (t) => `Added to ${AREAS[t.area].name}.${t.day ? ` ${wordsFor({ what: 'other', day: t.day, time: t.time, verb: verbOf(t) }, S.todayKey())}.` : ''}`;
const added = (t) =>
  toast(addedText(t), () => {
    S.removeTodo(t.id);
    repaint();
  });

const written = () => {
  const text = ($('#lsIn')?.value || '').trim();
  if (!text) return null;
  const c = parseItem(text, new Date(), picked);
  return c.area ? c : { ...c, area };
};

function preview() {
  const c = written();
  const what = $('#lsWhat');
  if (what) what.textContent = c ? whatText(c) : '';
  const pick = $('#lsPick');
  if (!pick) return;
  pick.hidden = !c;
  pick.innerHTML = c ? AREA_IDS.map((a) => `<button type="button" class="chip${a === c.area ? ' on' : ''}" data-act="ls-pick" data-v="${a}" aria-pressed="${a === c.area}">${esc(AREAS[a].name)}</button>`).join('') : '';
}

function add() {
  const input = $('#lsIn');
  const c = written();
  if (!c) {
    toast('Write something first.');
    input?.focus();
    return;
  }
  if (!c.area) {
    toast('Pick which area it goes in.');
    $('#lsPick button')?.focus();
    return;
  }
  const t = addParsed(c);
  if (!t) return void toast("That couldn't be added.");
  input.value = '';
  picked = null;
  if (area && area !== t.area) {
    area = null;
    repaint();
  }
  preview();
  input.focus();
  added(t);
}

// ---------- one, opened

const hint = (t) => {
  const v = verbOf(t);
  return v === 'Due' ? 'Due on' : v ? `${v} by` : 'On';
};

export function openItem(id) {
  const t = S.state.todos[id];
  if (!t || t.gone || !t.area) return;
  const s = step(t);
  openSheet(`<div class="ls-sheet" data-id="${esc(id)}">
    <h2 class="display sheet-title">${esc(t.title)}</h2>
    ${t.done || !t.day ? '' : `<p>${esc(dateWords(t, S.todayKey()))}.</p>`}
    <div class="row wrap">${t.url ? `<a class="btn small" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Open the link</a>` : ''}${!t.done && (t.day || stageOf(t) !== 'waiting') ? `<button class="btn small" type="button" data-act="ls-step" data-id="${esc(id)}">${esc(s.label)}</button>` : ''}</div>
    <form data-form="ls-save">
      <label class="field"><span class="k">What</span><input id="lsTitle" type="text" maxlength="200" value="${esc(t.title)}" autocomplete="off"></label>
      <div class="ls-two">
        <label class="field"><span class="k">Area</span><select id="lsArea">${AREA_IDS.map((a) => `<option value="${a}"${a === t.area ? ' selected' : ''}>${esc(AREAS[a].name)}</option>`).join('')}</select></label>
        <label class="field"><span class="k">Where it stands</span><select id="lsStage">${STAGES.map((x) => `<option value="${x}"${x === stageOf(t) ? ' selected' : ''}>${esc(stageName(t, x))}</option>`).join('')}</select></label>
        <label class="field"><span class="k" id="lsDayName">${esc(hint(t))}</span><input id="lsDay" type="date" value="${esc(t.day || '')}"></label>
        <label class="field"><span class="k">Time</span><input id="lsTime" type="time" value="${esc(t.time || '')}"></label>
      </div>
      <label class="field"><span class="k">Next step</span><input id="lsNext" type="text" maxlength="200" value="${esc(t.next || '')}" autocomplete="off"></label>
      <label class="field"><span class="k">Link</span><input id="lsUrl" type="url" maxlength="1500" value="${esc(t.url || '')}" autocomplete="off" placeholder="https://"></label>
      <label class="field"><span class="k">Notes</span><textarea id="lsNotes" class="log-text" rows="4" maxlength="4000">${esc(t.notes || '')}</textarea></label>
      <label class="check"><input id="lsBig" type="checkbox" ${t.big ? 'checked' : ''}> Matters a lot</label>
      <p class="muted small">With a date, Arise reminds you 7, 3 and 1 days before and on the day, once reminders are on.${t.area === 'trial' ? ' The free AI and your own AI service never see your trials, unless you let less private AIs read your life log.' : ''}</p>
      <div class="row"><button class="btn primary small" type="submit">Save</button><button class="btn ghost small danger" type="button" data-act="ls-del" data-id="${esc(id)}">Delete</button></div>
    </form>
  </div>`);
}

function save() {
  const id = $('.ls-sheet')?.dataset.id;
  const v = (x) => ($(`#${x}`)?.value || '').trim();
  if (!id || !S.state.todos[id]) return;
  if (!v('lsTitle')) return void toast('Write what it is first.');
  if (v('lsTime') && !v('lsDay')) return void toast('Pick a day for the time too.');
  if (v('lsUrl') && !cleanUrl(v('lsUrl'))) return void toast("That link doesn't look right. It starts with https://.");
  S.editItem(id, { title: v('lsTitle'), area: v('lsArea'), stage: v('lsStage'), day: v('lsDay') || null, time: v('lsTime') || null, next: v('lsNext') || null, url: v('lsUrl') || null, notes: v('lsNotes') || null, big: !!$('#lsBig')?.checked });
  closeSheet();
  repaint();
  toast('Saved.');
}

// A new place it stands uses up the date it had ("Apply by 12 Jan", and they applied), except
// where the date is the day itself (an event they're going to).
const usesUp = (t, stage) => {
  const now = stageOf(t);
  return !!t.day && (now === 'idea' || now === 'doing') && (stage === 'waiting' || (stage === 'yes' && t.area !== 'event'));
};

function setStage(id, stage) {
  const t = S.state.todos[id];
  if (!t || t.gone) return;
  const was = { ...t };
  const used = usesUp(t, stage);
  S.editItem(id, { stage, ...(used ? { day: null, time: null, next: null } : {}) });
  repaint();
  const now = S.state.todos[id];
  toast(`${stageName(now)}: ${t.title}.${used && stage === 'waiting' ? ' Open it to pick a day to check back.' : ''}`, () => {
    S.putBack(was);
    repaint();
  });
}

// ---------- taps

export function handleAction(act, el) {
  if (IMP.handleAction(act, el)) return true;
  const { id, v } = el?.dataset || {};
  switch (act) {
    case 'ls-open':
      openItem(id);
      return true;
    case 'ls-area':
      area = v || null;
      repaint();
      $(`.ls-areas [data-v="${v || ''}"]`)?.focus({ preventScroll: true });
      return true;
    case 'ls-pick':
      picked = v;
      preview();
      return true;
    case 'ls-example': {
      const input = $('#lsIn');
      if (input) {
        input.value = AREAS[v].example;
        picked = null;
        preview();
        input.focus();
      }
      return true;
    }
    case 'ls-put': {
      const c = waiting;
      waiting = null;
      closeSheet();
      const t = c && addParsed({ ...c, area: v });
      if (t) {
        const box = $('#captureIn');
        if (box) box.value = '';
        added(t);
      }
      return true;
    }
    case 'ls-step': {
      const t = S.state.todos[id];
      const did = S.stepItem(id);
      closeSheet();
      repaint();
      if (did)
        toast(`${did.label}: ${t.title}.`, () => {
          did.undo();
          repaint();
        });
      return true;
    }
    case 'ls-del': {
      const t = S.state.todos[id];
      if (!t) return true;
      const was = { ...t };
      S.removeTodo(id);
      S.dismissWarning(`find:${id}`); // one from a file isn't found again
      closeSheet();
      repaint();
      toast(`Deleted "${t.title}".`, () => {
        S.putBack(was);
        S.undismiss([`find:${id}`]);
        repaint();
      });
      return true;
    }
    default:
      return false;
  }
}

globalThis.document?.addEventListener('submit', (e) => {
  const form = e.target?.dataset?.form;
  if (form !== 'ls-add' && form !== 'ls-save') return;
  e.preventDefault();
  if (form === 'ls-add') add();
  else save();
});
globalThis.document?.addEventListener('input', (e) => {
  if (e.target?.id === 'lsIn') preview();
});
globalThis.document?.addEventListener('change', (e) => {
  const el = e.target;
  if (el?.dataset?.lsStage) setStage(el.dataset.lsStage, el.value);
  if (el?.id === 'lsStage' || el?.id === 'lsArea') {
    const t = S.state.todos[$('.ls-sheet')?.dataset.id];
    const now = { area: $('#lsArea').value, stage: $('#lsStage').value };
    if (el.id === 'lsArea') $('#lsStage').innerHTML = STAGES.map((x) => `<option value="${x}"${x === now.stage ? ' selected' : ''}>${esc(stageName(now, x))}</option>`).join('');
    $('#lsDayName').textContent = hint(now);
    const day = $('#lsDay');
    if (t && usesUp(t, now.stage) && day.value === t.day) [day.value, $('#lsTime').value] = ['', ''];
  }
});
