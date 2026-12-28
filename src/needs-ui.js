// Needs you, on Today (src/needs.ts, lib/needs.ts): what needs the Player now, at most 6, most
// urgent first, and nothing at all when there's nothing. Each opens with one tap, and can be
// snoozed until tomorrow or dropped. A reply owed by email can be drafted with Write it my way
// (ai.js draftReply), then copied or opened in Gmail: Arise never sends it.

import * as S from './store';
import * as AI from './ai.js';
import { doneDeadline } from './deadlines';
import * as NEEDS from './needs';
import { gmailLink } from './lib/needs';
import { step } from './lib/tracked';
import { esc, icon, openSheet, closeSheet, toast } from './ui.js';
import './styles/needs.css';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const hm = (t) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

let shown = new Map(); // id -> the Need on screen

// The tap that opens it: the to-do, the decision or the person's money where those have their own
// sheet, else a sheet here.
function openAttrs(n) {
  if (n.due?.src === 'item') return `data-act="ls-open" data-id="${esc(n.due.id)}"`;
  if (n.kind === 'todo') return `data-act="todo-edit" data-id="${esc(n.ref)}"`;
  if (n.kind === 'decision') return `data-act="decision-open" data-id="${esc(n.ref)}"`;
  if (n.kind === 'money') return `data-act="money-person" data-v="${esc(n.who || '')}" data-cur="${esc(n.cur || '')}"`;
  return `data-act="need-open" data-id="${esc(n.id)}"`;
}

function row(n) {
  return `<li class="need-row ${esc(n.kind)}">
    <button class="need-open" ${openAttrs(n)}><span class="need-title">${esc(n.title)}</span><span class="need-why">${esc(n.why)}</span></button>
    <span class="need-acts">
      ${n.mail ? `<button class="link small" data-act="need-draft" data-id="${esc(n.id)}">Draft a reply</button>` : ''}
      ${n.due ? `<button class="link small" data-act="need-done" data-id="${esc(n.id)}" aria-label="Done: ${esc(n.title)}">${n.due.src === 'item' && S.state.todos[n.due.id]?.area ? esc(step(S.state.todos[n.due.id]).label) : 'Done'}</button>` : ''}
      <button class="link small" data-act="need-snooze" data-id="${esc(n.id)}" aria-label="Snooze until tomorrow: ${esc(n.title)}">Snooze</button>
      <button class="link small" data-act="need-drop" data-id="${esc(n.id)}" aria-label="Drop: ${esc(n.title)}">Drop</button>
    </span>
  </li>`;
}

function inner(now = Date.now()) {
  let list = [];
  try {
    list = NEEDS.list(now);
  } catch {}
  shown = new Map(list.map((n) => [n.id, n]));
  if (!list.length) return '';
  return `<section class="panel needs" aria-labelledby="needsTitle">
    <div class="panel-title">${icon('bolt')}<span id="needsTitle">Needs you</span><span class="qcount">${list.length}</span></div>
    <ul class="needs-list">${list.map(row).join('')}</ul>
    <p class="muted small">Worked out on this device. Snooze puts one away until tomorrow, Drop for good.</p>
  </section>`;
}

export const todayCard = (now = Date.now()) => `<div id="needsCard">${inner(now)}</div>`;

export function repaint() {
  const el = $('#needsCard');
  if (el) el.innerHTML = inner();
}

// ---------- sheets

function openNeed(n) {
  if (n.kind === 'reply' && n.mail) {
    openSheet(`<div class="need-sheet">
      <p class="kicker">A reply you owe</p><h2 class="display sheet-title">${esc(n.mail.subject)}</h2>
      <p class="small">From ${esc(n.mail.name)}</p>
      ${n.mail.preview ? `<p class="need-preview">${esc(n.mail.preview)}</p>` : ''}
      <div class="row wrap">
        <button class="btn small primary" data-act="need-draft" data-id="${esc(n.id)}">Draft a reply</button>
        <a class="btn small ghost" href="${esc(gmailLink(n.mail.thread))}" target="_blank" rel="noopener noreferrer">Open in Gmail</a>
      </div>
    </div>`);
    return;
  }
  if (n.kind === 'reply') {
    openSheet(`<div class="need-sheet">
      <p class="kicker">A reply you owe</p><h2 class="display sheet-title">${esc(n.title)}</h2>
      <p class="small">${esc(n.why)}. Write back in the app you talk in.</p>
    </div>`);
    return;
  }
  if (n.kind === 'deadline' && n.due) {
    openSheet(`<div class="need-sheet">
      <p class="kicker">A deadline</p><h2 class="display sheet-title">${esc(n.title)}</h2>
      <p>${esc(n.why)}</p>
      <div class="row wrap">
        <button class="btn small primary" data-act="need-done" data-id="${esc(n.id)}">Done</button>
        ${n.due.url ? `<a class="btn small ghost" href="${esc(n.due.url)}" target="_blank" rel="noopener noreferrer">Open the link</a>` : ''}
        ${n.due.src === 'own' ? `<button class="btn small ghost" data-act="cal-ev" data-id="${esc(n.due.id)}">Open the event</button>` : `<button class="btn small ghost" data-act="nav" data-v="calendar">Open the calendar</button>`}
      </div>
    </div>`);
    return;
  }
  if (n.kind === 'clash' && n.clash) {
    const [a, b] = n.clash;
    openSheet(`<div class="need-sheet">
      <p class="kicker">Two things at once</p><h2 class="display sheet-title">${esc(n.why)}</h2>
      <ul class="brief-list"><li>${esc(hm(a.start))} to ${esc(hm(a.end))}: ${esc(a.title)}</li><li>${esc(hm(b.start))} to ${esc(hm(b.end))}: ${esc(b.title)}</li></ul>
      <p class="small">${n.score < 50 ? "Nothing to do yet. Cancel one when you know which you'll go to." : "Move one, or say which one you'll skip."}</p>
      <div class="row"><button class="btn small primary" data-act="nav" data-v="calendar">Open the calendar</button></div>
    </div>`);
    return;
  }
  if (n.kind === 'loose') {
    openSheet(`<div class="need-sheet">
      <p class="kicker">From your notes</p><h2 class="display sheet-title">${esc(n.title)}</h2>
      <p class="small">${esc(n.why)}.</p>
      <div class="row wrap">
        <button class="btn small primary" data-act="need-loose-todo" data-id="${esc(n.id)}">Make it a to-do</button>
        <button class="btn small" data-act="need-loose-done" data-id="${esc(n.id)}">Done already</button>
      </div>
    </div>`);
    return;
  }
  openSheet(`<div class="need-sheet">
    <p class="kicker">Heads up</p><h2 class="display sheet-title">${esc(n.title)}</h2>
    <p>${esc(n.body || n.why)}</p>
  </div>`);
}

let drafting = null; // AbortController while the AI writes

async function draft(n) {
  if (!n?.mail) return;
  if (!AI.ready()) {
    toast('Turn on the AI coach in Settings first.');
    return;
  }
  openSheet(`<div class="need-sheet need-draft">
    <p class="kicker">Draft a reply</p><h2 class="display sheet-title">${esc(n.mail.subject)}</h2>
    <p class="small">To ${esc(n.mail.name)}</p>
    <div id="needDraftOut" aria-live="polite"><p class="muted">Writing it in your words…</p></div>
    <p class="muted small">Only who it's from, the subject and its first lines go to the AI you use. Arise never sends it: you copy it, or open Gmail and send it yourself.</p>
  </div>`);
  drafting?.abort();
  const mine = (drafting = new AbortController());
  try {
    const text = await AI.draftReply(n.mail, { signal: mine.signal });
    const out = $('#needDraftOut');
    if (out && drafting === mine)
      out.innerHTML = `<label class="sr-only" for="needDraftText">The draft, yours to change</label><textarea class="write-out log-text" id="needDraftText" rows="7">${esc(text)}</textarea>
        <div class="row wrap"><button class="btn small primary" type="button" data-act="need-copy">Copy</button><a class="btn small ghost" href="${esc(gmailLink(n.mail.thread))}" target="_blank" rel="noopener noreferrer">Open in Gmail</a><button class="btn small ghost" type="button" data-act="need-draft" data-id="${esc(n.id)}">Write it again</button></div>`;
  } catch (err) {
    const out = $('#needDraftOut');
    if (out && drafting === mine) out.innerHTML = `<p class="muted small">${esc(err?.message || "That didn't work. Try again.")}</p>`;
  } finally {
    if (drafting === mine) drafting = null;
  }
}

// True when it was one of these.
export function handleAction(act, el) {
  const n = shown.get(el?.dataset?.id || '');
  switch (act) {
    case 'need-open':
      if (n) openNeed(n);
      return true;
    case 'need-draft':
      if (n) void draft(n);
      return true;
    case 'need-copy': {
      const text = ($('#needDraftText')?.value || '').trim();
      globalThis.navigator?.clipboard?.writeText(text).then(
        () => toast('Copied. Paste it in Gmail.'),
        () => toast("Couldn't copy. Select the text and copy it."),
      );
      return true;
    }
    case 'need-snooze':
      if (!n) return true;
      NEEDS.snooze(n);
      repaint();
      toast('Back tomorrow.');
      return true;
    case 'need-done':
      if (!n?.due) return true;
      if (n.due.src === 'item') {
        const did = S.stepItem(n.due.id);
        closeSheet();
        repaint();
        toast(did ? `${did.label}: ${n.title}` : 'Done.', did ? () => (did.undo(), repaint()) : undefined);
        return true;
      }
      doneDeadline(n.due.key);
      closeSheet();
      repaint();
      toast('Done.');
      return true;
    case 'need-drop':
      if (!n) return true;
      NEEDS.drop(n);
      repaint();
      toast('Dropped.');
      return true;
    case 'need-loose-todo':
    case 'need-loose-done':
      if (!n) return true;
      if (act === 'need-loose-todo') S.addTodo({ title: n.title });
      NEEDS.drop(n);
      closeSheet();
      repaint();
      toast(act === 'need-loose-todo' ? 'Added to your to-dos.' : 'Nice. Put away.');
      return true;
    default:
      return false;
  }
}
