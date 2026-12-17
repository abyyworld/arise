// Make a tracker (lib/trackers.ts): the Trackers screen, opened from Today and from Me. Write what
// to track ("water I drink", "books this year", "trip to Rome") and Arise builds a small page from
// blocks: a ready layout for words it knows (lib/tracker-templates.ts, no AI), or else one from the
// AI the Player picked (ai.js trackerLayout, only the words go), or else a plain count. Each
// tracker has its own page to add to it, change its blocks, rename, export as CSV and delete (with
// Undo). Pinned ones show on Today with a one-tap +1 or tick. Blocks filled from Arise's data are
// worked out on this device (life/trackers.ts).

import './styles/trackers.css';
import * as S from './store';
import * as TK from './lib/trackers';
import * as TT from './lib/tracker-templates';
import * as TR from './life/trackers';
import * as AI from './ai.js';
import { CATS } from './lib/money';
import { hasLifeStore } from './life/store-port';
import { closeSheet, esc, icon, openSheet, toast } from './ui.js';

export const VIEW = 'trackers';
const HINT = 'arise-trackers-hint'; // 'off': the card on Today for someone with no trackers is closed
const MAX_PINNED_NEW = 3; // a new tracker goes on Today while fewer than this are there
const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const ui = { open: null, busy: false };
let go = () => {};
let saveFile = async () => {};

export function initTrackersUI(opts = {}) {
  if (opts.go) go = opts.go;
  if (opts.saveFile) saveFile = opts.saveFile;
}

const lsGet = (k) => {
  try {
    return globalThis.localStorage?.getItem(k) || '';
  } catch {
    return '';
  }
};
const lsSet = (k, v) => {
  try {
    globalThis.localStorage?.setItem(k, v);
  } catch {}
};

// Open a tracker's page (or the list, with no id).
export function openTracker(id = null) {
  ui.open = id;
  go(VIEW);
}

const filled = (b) => TR.filledFor(b);
const unitOf = (b) => b.unit || (b.from ? TK.SOURCES[b.from].unit : '');
const stepText = (b) => `${b.step === 1 ? '1' : TK.numText(b.step)}`;

// The line under a tracker's name: its first count or log now, or its list.
function headText(t, today = S.todayKey()) {
  const b = TK.headBlock(t);
  if (!b) return '';
  if (b.kind === 'count' || b.kind === 'log') return TK.nowText(b, TK.current(t, b, today, filled(b)));
  return `${b.title}: ${TK.listText(t, b)}`;
}

// ---------- on Today

function quick(t) {
  const b = TK.headBlock(t);
  if (!b) return '';
  if (b.kind === 'count' && b.step) return `<button class="btn small tk-plus" data-act="tracker-plus" data-id="${esc(t.id)}" data-b="${esc(b.id)}" aria-label="Add ${esc(stepText(b))} to ${esc(t.title)}">+${esc(stepText(b))}</button>`;
  if (b.kind === 'log' && !b.from) return `<button class="btn small ghost" data-act="tracker-open" data-id="${esc(t.id)}">Add</button>`;
  if (b.kind === 'check') {
    const next = TK.liveItems(t, b.id).find((i) => !i.done);
    if (next) return `<button class="btn small ghost tk-tick" data-act="tracker-tick" data-id="${esc(t.id)}" data-i="${esc(next.id)}" data-done="1" aria-label="Tick ${esc(next.text)}">${icon('check')} ${esc(next.text)}</button>`;
  }
  return '';
}

function todayRow(t, today) {
  const b = TK.headBlock(t);
  const n = b && (b.kind === 'count' || b.kind === 'log') ? TK.current(t, b, today, filled(b)) : null;
  return `<li class="tk-today-row">
    <button class="tk-open" data-act="tracker-open" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><span class="muted small">${esc(headText(t, today))}</span>${n?.goal ? bar(n) : ''}</button>
    ${quick(t)}
  </li>`;
}

export function todayCard(today = S.todayKey()) {
  const list = S.trackersList();
  if (!list.length) {
    if (lsGet(HINT) === 'off') return '<div id="trackersCard" hidden></div>';
    return `<section class="panel tk-card invite" id="trackersCard" data-invite="Make a tracker">
      <div class="panel-head"><p class="kicker">${icon('target')} Trackers</p><button class="icon-btn small" data-act="tracker-hint-off" aria-label="Hide">${icon('close')}</button></div>
      <p class="small">Track anything you like. Write what, and Arise builds a small page for it.</p>
      <div class="row"><button class="btn small" data-act="nav" data-v="${VIEW}">Make a tracker</button></div>
    </section>`;
  }
  const pinned = list.filter((t) => t.pinned);
  return `<section class="panel tk-card" id="trackersCard">
    <div class="panel-title">${icon('target')}<span>Trackers</span></div>
    ${pinned.length ? `<ul class="tk-today">${pinned.map((t) => todayRow(t, today)).join('')}</ul>` : '<p class="muted small">Pin a tracker to see it here.</p>'}
    <button class="link small" data-act="nav" data-v="${VIEW}">All trackers (${list.length})</button>
  </section>`;
}

// ---------- the way in, on Me

export function entryCard() {
  const n = S.trackersList().length;
  return `<section class="panel tk-entry">
    <h2 class="panel-title">${icon('target')}<span>Trackers</span></h2>
    <p class="muted small">Water, books, a trip, calls with someone: write what to track and Arise builds a page for it.</p>
    <div class="row"><button class="btn small" data-act="nav" data-v="${VIEW}">${n ? `See your trackers (${n})` : 'Make a tracker'}</button></div>
  </section>`;
}

// ---------- pieces

function bar(n) {
  return `<span class="tk-bar${n.cap ? ' cap' : ''}${n.cap && !n.met ? ' over' : ''}" aria-hidden="true"><span style="width:${Math.round(n.share * 100)}%"></span></span>`;
}

const shortDay = (k, p) => {
  const d = new Date(`${k}T12:00:00`);
  if (p === 'month' || p === 'all') return d.toLocaleDateString(undefined, { month: 'short' });
  if (p === 'year') return String(d.getFullYear());
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

// Bars for the last few periods, in plain SVG, with the goal as a line when it's for the same period.
export function chartSVG(t, chart, today = S.todayKey()) {
  const target = TK.chartTarget(t, chart);
  if (!target) return '<p class="muted small">Add a count or a log, and its numbers show here over time.</p>';
  const period = chart.period || target.period || 'day';
  const p = period === 'all' ? 'month' : period;
  const s = TK.series(t, target, today, p, filled(target));
  if (!s.some((x) => x.value != null)) return '<p class="muted small">Nothing to draw yet.</p>';
  const W = 320;
  const H = 120;
  const top = 10;
  const base = H - 18;
  const goal = target.goal && (target.period || 'day') === p && TK.aggOf(target) === 'sum' ? target.goal : target.goal && TK.aggOf(target) !== 'sum' ? target.goal : 0;
  const max = Math.max(goal || 0, ...s.map((x) => x.value || 0)) || 1;
  const w = W / s.length;
  const y = (v) => base - ((base - top) * Math.max(0, v)) / max;
  const bars = s
    .map((x, i) => (x.value ? `<rect class="tk-bar-r${goal && (target.cap ? x.value > goal : x.value >= goal) ? (target.cap ? ' over' : ' met') : ''}" x="${(i * w + w * 0.15).toFixed(1)}" y="${y(x.value).toFixed(1)}" width="${(w * 0.7).toFixed(1)}" height="${(base - y(x.value)).toFixed(1)}"><title>${esc(`${shortDay(x.start, p)}: ${TK.numText(x.value)}`)}</title></rect>` : ''))
    .join('');
  const line = goal ? `<line class="tk-goal" x1="0" x2="${W}" y1="${y(goal).toFixed(1)}" y2="${y(goal).toFixed(1)}"/>` : '';
  const label = `${target.title} over the last ${s.length} ${p === 'day' ? 'days' : `${p}s`}: ${s.map((x) => (x.value == null ? 'none' : TK.numText(x.value))).join(', ')}`;
  return `<svg class="tk-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    <line class="tk-axis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>${line}${bars}
    <text class="tk-lab" x="2" y="${H - 4}">${esc(shortDay(s[0].start, p))}</text>
    <text class="tk-lab" x="${W - 2}" y="${H - 4}" text-anchor="end">${esc(shortDay(s[s.length - 1].start, p))}</text>
  </svg>`;
}

function sourceNote(b) {
  if (!b.from) return '';
  const what = b.from === 'calls' ? `your calls and messages with ${b.who}` : b.from === 'spend' && b.cat ? `your bank payments for ${(CATS[b.cat] || b.cat).toLowerCase()}` : TK.SOURCES[b.from].name;
  if (b.from !== 'mood' && !hasLifeStore()) return `<p class="muted small">Filled in from ${esc(what)}, once this version of Arise has the life log.</p>`;
  if (b.from !== 'mood' && !TR.ready()) return `<p class="muted small">Looking at ${esc(what)}…</p>`;
  return `<p class="muted small">Filled in from ${esc(what)} on this device.${b.kind === 'log' || b.step ? ' What you add counts too.' : ''}</p>`;
}

const editBtn = (t, b) => `<button class="icon-btn small" data-act="tracker-block" data-id="${esc(t.id)}" data-b="${esc(b.id)}" aria-label="Change ${esc(b.title)}">${icon('settings')}</button>`;

function numberBlock(t, b, today) {
  const n = TK.current(t, b, today, filled(b));
  const unit = unitOf(b);
  const entries = TK.liveEntries(t, b.id).slice(-8).reverse();
  return `<div class="tk-big"><b>${esc(TK.numText(n.value || 0))}</b> <span class="muted">${esc(TK.nowText(b, n).replace(/^[\d.,]+\s*/, ''))}</span></div>
    ${n.goal ? bar(n) : ''}
    ${n.goal && n.met && !n.cap ? '<p class="small tk-met">Goal reached.</p>' : ''}${n.goal && n.cap && !n.met ? '<p class="small tk-over">Over the most you set.</p>' : ''}
    ${
      b.kind === 'count' && b.step
        ? `<div class="row tk-steps"><button class="btn small ghost" data-act="tracker-minus" data-id="${esc(t.id)}" data-b="${esc(b.id)}" aria-label="Take ${esc(stepText(b))} off">−${esc(stepText(b))}</button><button class="btn small primary" data-act="tracker-plus" data-id="${esc(t.id)}" data-b="${esc(b.id)}" aria-label="Add ${esc(stepText(b))}">+${esc(stepText(b))}</button></div>`
        : ''
    }
    ${
      b.kind === 'log'
        ? `<form class="tk-form" data-form="tracker-entry" data-id="${esc(t.id)}" data-b="${esc(b.id)}">
      <label class="field"><span class="k">${esc(unit ? `How much (${unit})` : 'How much')}</span><input name="n" type="number" step="any" inputmode="decimal" required></label>
      <label class="field"><span class="k">Note</span><input name="note" type="text" maxlength="${TK.NOTE_MAX}" autocomplete="off"></label>
      <label class="field"><span class="k">Day</span><input name="day" type="date" value="${esc(today)}" max="${esc(today)}"></label>
      <button class="btn small primary" type="submit">Add</button>
    </form>`
        : ''
    }
    ${
      b.kind === 'log' && entries.length
        ? `<ul class="tk-entries">${entries.map((e) => `<li><span><b>${esc(TK.numText(e.n))}${unit ? ` ${esc(unit)}` : ''}</b> <span class="muted small">${esc(shortDay(e.day, 'day'))}${e.note ? `, ${esc(e.note)}` : ''}</span></span><button class="icon-btn small" data-act="tracker-entry-del" data-id="${esc(t.id)}" data-e="${esc(e.id)}" aria-label="Take it off">${icon('close')}</button></li>`).join('')}</ul>`
        : ''
    }
    ${sourceNote(b)}`;
}

function listBlock(t, b) {
  const items = TK.liveItems(t, b.id);
  const check = b.kind === 'check';
  return `${items.length ? `<p class="muted small">${esc(TK.listText(t, b))}</p>` : ''}
    <ul class="tk-items">${items
      .map(
        (i) => `<li class="${i.done ? 'done' : ''}">${check ? `<button class="tk-check" data-act="tracker-tick" data-id="${esc(t.id)}" data-i="${esc(i.id)}" data-done="${i.done ? '' : '1'}" aria-pressed="${!!i.done}" aria-label="${esc(i.done ? `Untick ${i.text}` : `Tick ${i.text}`)}">${icon('check')}</button>` : ''}<span class="tk-item-text">${esc(i.text)}</span><button class="icon-btn small" data-act="tracker-item-del" data-id="${esc(t.id)}" data-i="${esc(i.id)}" aria-label="Take ${esc(i.text)} off">${icon('close')}</button></li>`,
      )
      .join('')}</ul>
    <form class="tk-form tk-inline" data-form="tracker-item" data-id="${esc(t.id)}" data-b="${esc(b.id)}">
      <input name="text" type="text" maxlength="${TK.ITEM_MAX}" autocomplete="off" placeholder="Add to the list" aria-label="Add to ${esc(b.title)}">
      <button class="btn small" type="submit">Add</button>
    </form>`;
}

function blockHTML(t, b, today) {
  const body = b.kind === 'chart' ? chartSVG(t, b, today) : b.kind === 'count' || b.kind === 'log' ? numberBlock(t, b, today) : listBlock(t, b);
  return `<section class="panel tk-block" data-b="${esc(b.id)}">
    <div class="panel-head"><h2 class="panel-title"><span>${esc(b.title)}</span></h2>${editBtn(t, b)}</div>
    ${body}
  </section>`;
}

// ---------- the screen

function listHTML() {
  const list = S.trackersList();
  const today = S.todayKey();
  return `<section class="panel">
      <div class="panel-title">${icon('target')}<span>Make a tracker</span></div>
      <form class="tk-form" data-form="tracker-make">
        <label class="field"><span class="k">What do you want to track?</span><input id="trackerDesc" type="text" maxlength="300" autocomplete="off" placeholder="Water I drink" ${ui.busy ? 'disabled' : ''}></label>
        <button class="btn small primary" type="submit" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Making it…' : 'Make it'}</button>
      </form>
      <div class="tk-examples">${TT.EXAMPLES.map((x) => `<button class="chip" data-act="tracker-example" data-text="${esc(x)}" ${ui.busy ? 'disabled' : ''}>${esc(x)}</button>`).join('')}</div>
      <p class="muted small">Arise knows many trackers by their words and builds them on this device. For anything else it asks the AI you picked, and only your words go.</p>
    </section>
    <section class="panel">
      <div class="panel-title"><span>Your trackers</span>${list.length ? `<span class="qcount">${list.length}</span>` : ''}</div>
      ${
        list.length
          ? `<ul class="tk-list">${list
              .map(
                (t) => `<li><button class="tk-open" data-act="tracker-open" data-id="${esc(t.id)}"><b>${esc(t.title)}</b><span class="muted small">${esc(headText(t, today))}</span></button>
          <button class="icon-btn small tk-pin${t.pinned ? ' on' : ''}" data-act="tracker-pin" data-id="${esc(t.id)}" aria-pressed="${!!t.pinned}" aria-label="${t.pinned ? `Take ${esc(t.title)} off Today` : `Show ${esc(t.title)} on Today`}">${icon('pin')}</button></li>`,
              )
              .join('')}</ul>`
          : '<p class="muted small">None yet.</p>'
      }
    </section>`;
}

const ADD_KINDS = ['count', 'log', 'list', 'check', 'chart'];

function pageHTML(t) {
  const today = S.todayKey();
  return `${t.blocks.map((b) => blockHTML(t, b, today)).join('') || '<section class="panel"><p class="muted">No blocks yet. Add one below.</p></section>'}
    <section class="panel tk-change">
      <div class="panel-title">${icon('settings')}<span>Change this tracker</span></div>
      <form class="tk-form tk-inline" data-form="tracker-rename" data-id="${esc(t.id)}">
        <input name="title" type="text" maxlength="${TK.TITLE_MAX}" value="${esc(t.title)}" aria-label="Its name" required>
        <button class="btn small" type="submit">Rename</button>
      </form>
      ${
        t.blocks.length < TK.MAX_BLOCKS
          ? `<p class="label">Add a block</p><div class="tk-examples">${ADD_KINDS.map((k) => `<button class="chip" data-act="tracker-add-block" data-id="${esc(t.id)}" data-kind="${k}">${esc(TK.KIND_NAMES[k])}</button>`).join('')}</div>`
          : ''
      }
      <div class="row tk-end">
        <button class="btn small ghost" data-act="tracker-pin" data-id="${esc(t.id)}" aria-pressed="${!!t.pinned}">${t.pinned ? 'Take off Today' : 'Show on Today'}</button>
        <button class="btn small ghost" data-act="tracker-csv" data-id="${esc(t.id)}">Export as CSV</button>
        <button class="btn small ghost danger" data-act="tracker-delete" data-id="${esc(t.id)}">Delete</button>
      </div>
    </section>`;
}

export function renderTrackers(root) {
  const t = ui.open ? S.tracker(ui.open) : null;
  if (!t) ui.open = null;
  root.innerHTML = t
    ? `<header class="page-head">
      <div><p class="kicker">Tracker</p><h1 class="display">${esc(t.title)}</h1></div>
      <button class="btn small ghost" data-act="tracker-list">${icon('back')} All trackers</button>
    </header>
    <div id="trackersScreen" class="tk-page">${pageHTML(t)}</div>`
    : `<header class="page-head">
      <div><p class="kicker">Today</p><h1 class="display">Trackers</h1></div>
      <button class="btn small ghost" data-act="nav" data-v="today">${icon('back')} Today</button>
    </header>
    <div id="trackersScreen">${listHTML()}</div>`;
  if (S.trackersList().some((x) => x.blocks.some((b) => b.from && b.from !== 'mood')) && !TR.ready()) void TR.refreshTrackers();
}

// Paints what's on screen again: the screen and the card on Today.
export function repaint() {
  const scr = $('#trackersScreen');
  if (scr) {
    const t = ui.open ? S.tracker(ui.open) : null;
    if (ui.open && !t) {
      ui.open = null;
      go(VIEW);
      return;
    }
    scr.innerHTML = t ? pageHTML(t) : listHTML();
  }
  const card = $('#trackersCard');
  if (card) card.outerHTML = todayCard();
}
TR.onTrackers(() => repaint());

// ---------- making one

export async function make(description) {
  const desc = TK.line(description, 300);
  if (!desc) {
    toast('Write what you want to track first.');
    $('#trackerDesc')?.focus();
    return null;
  }
  if (ui.busy) return null;
  let layout = TT.matchTemplate(desc);
  let how = 'template';
  if (!layout) {
    ui.busy = true;
    repaint();
    try {
      const r = await AI.trackerLayout(desc);
      layout = r.layout;
      how = r.ok ? 'ai' : 'plain';
    } catch (err) {
      layout = TK.plainCount(desc, TT.periodIn(desc) || 'day');
      how = err?.code === 'no-ai' ? 'no-ai' : 'plain';
    } finally {
      ui.busy = false;
    }
  }
  const pinned = S.trackersList().filter((x) => x.pinned).length < MAX_PINNED_NEW;
  const t = S.addTracker(layout, { pinned });
  if (!t) {
    repaint();
    toast(`That couldn't be made. You can have up to ${TK.MAX_TRACKERS} trackers.`);
    return null;
  }
  if (t.blocks.some((b) => b.from && b.from !== 'mood')) void TR.refreshTrackers();
  openTracker(t.id);
  toast(
    how === 'ai'
      ? `Made "${t.title}" with your AI. Only your words were sent.`
      : how === 'no-ai'
        ? 'Made a simple count. Turn on the AI coach in Settings, and Arise can build more from your words.'
        : how === 'plain'
          ? "Your AI's answer couldn't be used, so this is a simple count. You can add blocks below."
          : `Made "${t.title}". You can change it at the bottom.`,
  );
  return t;
}

// ---------- a block's sheet

function blockSheet(t, b) {
  const opt = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
  const numbers = b.kind === 'count' || b.kind === 'log';
  const sources = Object.entries(TK.SOURCES);
  const charts = t.blocks.filter((x) => x.kind === 'count' || x.kind === 'log');
  openSheet(`<div class="tk-sheet" data-id="${esc(t.id)}" data-b="${esc(b.id)}">
    <p class="kicker">${esc(TK.KIND_NAMES[b.kind])}</p><h2 class="display sheet-title">${esc(b.title)}</h2>
    <form class="tk-form" data-form="tracker-block" data-id="${esc(t.id)}" data-b="${esc(b.id)}">
      <label class="field"><span class="k">Name</span><input name="title" type="text" maxlength="${TK.TITLE_MAX}" value="${esc(b.title)}" required></label>
      ${
        numbers || b.kind === 'chart'
          ? `<label class="field"><span class="k">${b.kind === 'chart' ? 'Bars for each' : 'Goal for'}</span><select name="period">${TK.PERIODS.filter((p) => b.kind !== 'chart' || p !== 'all').map((p) => opt(p, TK.PERIOD_NAMES[p], (b.period || 'day') === p)).join('')}</select></label>`
          : ''
      }
      ${b.kind === 'chart' && charts.length > 1 ? `<label class="field"><span class="k">Draws</span><select name="of">${charts.map((x) => opt(x.id, x.title, TK.chartTarget(t, b)?.id === x.id)).join('')}</select></label>` : ''}
      ${
        numbers
          ? `<label class="field"><span class="k">Unit</span><input name="unit" type="text" maxlength="20" value="${esc(b.unit || '')}" placeholder="${esc(b.from ? TK.SOURCES[b.from].unit : 'glasses, km, min')}" autocomplete="off"></label>
      <label class="field"><span class="k">Goal (leave empty for none)</span><input name="goal" type="number" step="any" min="0" value="${b.goal ?? ''}"></label>
      <label class="check-row"><input name="cap" type="checkbox"${b.cap ? ' checked' : ''}> The goal is the most, not the least (like coffee)</label>
      ${b.kind === 'count' ? `<label class="field"><span class="k">One tap adds (leave empty for no button)</span><input name="step" type="number" step="any" min="0" value="${b.step ?? ''}"></label>` : ''}
      <label class="field"><span class="k">Fill in from</span><select name="from">${opt('', 'Only what I add', !b.from)}${sources.map(([k, s]) => opt(k, s.name.replace(/^./, (c) => c.toUpperCase()), b.from === k)).join('')}</select></label>
      <label class="field"><span class="k">Who (for calls and messages)</span><input name="who" type="text" maxlength="60" value="${esc(b.who || '')}" placeholder="Mum" autocomplete="off"></label>
      <label class="field"><span class="k">Kind of spending (for bank payments)</span><select name="cat">${opt('', 'All of it', !b.cat)}${Object.entries(CATS).map(([k, v]) => opt(k, v, b.cat === k)).join('')}</select></label>
      <p class="muted small">Filled in on this device. The coach sees these numbers only if the AI you use may read that kind of thing.</p>`
          : ''
      }
      <div class="row"><button class="btn small primary" type="submit">Save</button><button class="btn small ghost danger" type="button" data-act="tracker-block-del" data-id="${esc(t.id)}" data-b="${esc(b.id)}">Remove this block</button></div>
    </form>
  </div>`);
}

function saveBlock(form) {
  const t = S.tracker(form.dataset.id);
  const b = t?.blocks.find((x) => x.id === form.dataset.b);
  if (!t || !b) return;
  const f = (n) => form.elements.namedItem(n);
  const val = (n) => (f(n) && 'value' in f(n) ? String(f(n).value).trim() : undefined);
  const numOf = (n) => (val(n) ? Number(val(n)) : undefined);
  const next = { id: b.id, kind: b.kind, title: val('title') || b.title };
  if (val('period')) next.period = val('period');
  if (val('of')) next.of = val('of');
  else if (b.of) next.of = b.of;
  if (b.kind === 'count' || b.kind === 'log') {
    if (val('unit')) next.unit = val('unit');
    if (numOf('goal') > 0) next.goal = numOf('goal');
    if (f('cap')?.checked) next.cap = true;
    if (b.kind === 'count' && numOf('step') > 0) next.step = numOf('step');
    if (b.agg) next.agg = b.agg;
    const from = val('from');
    if (from) {
      next.from = from;
      if (from === 'calls') {
        if (!val('who')) {
          toast('Write who the calls and messages are with.');
          f('who')?.focus();
          return;
        }
        next.who = val('who');
      }
      if (from === 'spend' && val('cat')) next.cat = val('cat');
      // How the days add up follows the source when it changes.
      if (from !== b.from) delete next.agg;
    }
  }
  const blocks = t.blocks.map((x) => (x.id === b.id ? next : x));
  if (!S.editTracker(t.id, { blocks })) return toast("That couldn't be saved.");
  closeSheet();
  if (next.from && next.from !== 'mood' && (next.from !== b.from || next.who !== b.who || next.cat !== b.cat)) void TR.refreshTrackers();
  repaint();
  toast('Saved.');
}

function addBlock(t, kind) {
  let n = 1;
  while (t.blocks.some((b) => b.id === `b${n}`)) n++;
  const b = { id: `b${n}`, kind, title: kind === 'chart' ? 'Over time' : TK.KIND_NAMES[kind], ...(kind === 'count' ? { step: 1 } : {}) };
  const saved = S.editTracker(t.id, { blocks: [...t.blocks, b] });
  if (!saved) return toast("That couldn't be added.");
  repaint();
  const made = saved.blocks.find((x) => x.id === b.id);
  if (made) blockSheet(saved, made);
}

// ---------- actions

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'tracker';

// True when it was one of these.
export function handleAction(act, el) {
  if (!act.startsWith('tracker-')) return false;
  const id = el?.dataset?.id;
  const t = id ? S.tracker(id) : null;
  switch (act) {
    case 'tracker-open':
      if (t) openTracker(t.id);
      return true;
    case 'tracker-list':
      openTracker(null);
      return true;
    case 'tracker-hint-off':
      lsSet(HINT, 'off');
      repaint();
      return true;
    case 'tracker-example': {
      const input = $('#trackerDesc');
      if (input) input.value = el.dataset.text || '';
      void make(el.dataset.text || '');
      return true;
    }
    case 'tracker-plus': {
      const b = t?.blocks.find((x) => x.id === el.dataset.b);
      if (!t || !b) return true;
      const e = S.addTrackerEntry(t.id, b.id, b.step || 1);
      repaint();
      if (e && !$('#trackersScreen')) toast(`Added to ${t.title}.`, () => (S.removeTrackerEntry(t.id, e.id), repaint()));
      return true;
    }
    case 'tracker-minus': {
      const b = t?.blocks.find((x) => x.id === el.dataset.b);
      if (!t || !b) return true;
      const today = S.todayKey();
      const last = TK.liveEntries(t, b.id)
        .filter((e) => e.day === today)
        .sort((x, y) => y.at - x.at)[0];
      if (!last) toast('Nothing added today to take off.');
      else S.removeTrackerEntry(t.id, last.id);
      repaint();
      return true;
    }
    case 'tracker-entry-del': {
      const e = t && S.removeTrackerEntry(t.id, el.dataset.e);
      repaint();
      if (e) toast('Taken off.', () => (S.restoreTrackerEntry(t.id, e), repaint()));
      return true;
    }
    case 'tracker-tick':
      if (t) S.tickTrackerItem(t.id, el.dataset.i, !!el.dataset.done);
      repaint();
      return true;
    case 'tracker-item-del': {
      const i = t && S.removeTrackerItem(t.id, el.dataset.i);
      repaint();
      if (i) toast('Taken off.', () => (S.restoreTrackerItem(t.id, i), repaint()));
      return true;
    }
    case 'tracker-pin':
      if (t) {
        S.editTracker(t.id, { pinned: !t.pinned });
        toast(t.pinned ? 'Taken off Today.' : 'On Today now.');
      }
      repaint();
      return true;
    case 'tracker-block': {
      const b = t?.blocks.find((x) => x.id === el.dataset.b);
      if (t && b) blockSheet(t, b);
      return true;
    }
    case 'tracker-block-del': {
      const b = t?.blocks.find((x) => x.id === el.dataset.b);
      if (!t || !b) return true;
      const before = t;
      S.editTracker(t.id, { blocks: t.blocks.filter((x) => x.id !== b.id) });
      closeSheet();
      repaint();
      toast(`Removed ${b.title}.`, () => (S.restoreTracker(before), repaint()));
      return true;
    }
    case 'tracker-add-block':
      if (t && TK.KINDS.includes(el.dataset.kind)) addBlock(t, el.dataset.kind);
      return true;
    case 'tracker-csv':
      if (t) void saveFile(`arise-tracker-${slug(t.title)}-${S.todayKey()}.csv`, 'text/csv', TK.toCSV(t, (b) => filled(b)));
      return true;
    case 'tracker-delete': {
      const old = t && S.removeTracker(t.id);
      if (!old) return true;
      ui.open = null;
      go(VIEW);
      toast(`Deleted "${old.title}".`, () => {
        S.restoreTracker(old);
        openTracker(old.id);
      });
      return true;
    }
    default:
      return false;
  }
}

// Return in a box adds, without the page reloading.
globalThis.document?.addEventListener('submit', (e) => {
  const form = e.target;
  const kind = form?.dataset?.form;
  if (!kind || !kind.startsWith('tracker-')) return;
  e.preventDefault();
  const val = (n) => String(form.elements.namedItem(n)?.value ?? '').trim();
  const id = form.dataset.id;
  if (kind === 'tracker-make') {
    void make($('#trackerDesc')?.value || '');
  } else if (kind === 'tracker-entry') {
    const n = Number(val('n'));
    if (!val('n') || !Number.isFinite(n)) {
      toast('Write a number first.');
      return;
    }
    const day = /^\d{4}-\d{2}-\d{2}$/.test(val('day')) ? val('day') : S.todayKey();
    if (S.addTrackerEntry(id, form.dataset.b, n, { day, note: val('note') })) repaint();
    else toast("That couldn't be added.");
  } else if (kind === 'tracker-item') {
    const text = val('text');
    if (!text) return;
    S.addTrackerItems(id, form.dataset.b, [text]);
    repaint();
    $(`form[data-form="tracker-item"][data-b="${form.dataset.b}"] input`)?.focus();
  } else if (kind === 'tracker-rename') {
    const title = val('title');
    if (title && S.editTracker(id, { title })) {
      const h = $('.page-head h1');
      if (h) h.textContent = S.tracker(id)?.title || title;
      toast('Renamed.');
    }
  } else if (kind === 'tracker-block') {
    saveBlock(form);
  }
});
