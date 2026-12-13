// Do it for me, on Coach (web only): the card, the sheet where a task starts and runs, Stop, and
// the log of past tasks on this device. The work is in do-it.ts; the rules in lib/do-it.ts and
// extension/src/lib/doit.ts.

import * as AI from './ai.js';
import * as DO from './do-it';
import { esc, icon, openSheet, toast } from './ui.js';

const $ = (sel) => globalThis.document?.querySelector(sel);

// Only the card and the sheet's body are drawn again, so nothing half-typed elsewhere is touched.
export function initDoItUI() {
  DO.initDoIt({ render: repaint });
}
function repaint() {
  const card = $('#doitCard');
  if (card) card.outerHTML = doitCard();
  const body = $('#doitBody');
  if (body) body.innerHTML = runBody();
}

const RUNNING = { allow: 'Starting', reading: 'Reading the page', planning: 'Working out the steps', step: 'Doing a step', confirm: 'Waiting for you', you: 'Your turn' };

export function doitCard() {
  const s = DO.status;
  const on = DO.busy();
  return `<section class="panel doit" id="doitCard">
    <div class="panel-title">${icon('check')}<span>Do it for me</span>${on ? ` <span class="tag status on">${esc(RUNNING[s.state] || 'Working')}</span>` : ''}</div>
    <p class="small">Arise does a task on a website in this browser, one step at a time, and asks you before anything that sends, pays or agrees to something.</p>
    <div class="row">${on ? '<button class="btn small" data-act="doit-open">See it</button><button class="btn small danger" data-act="doit-stop">Stop</button>' : '<button class="btn small primary" data-act="doit-open">Start a task</button>'}</div>
  </section>`;
}

function privacyLine() {
  const label = esc(AI.engineLabel());
  return DO.lessPrivate()
    ? `<p class="small"><span class="tag">Less private</span> The steps are planned by ${label}, which reads the task and the text of each page it works on, and can see them.</p>`
    : `<p class="small muted">The steps are planned by ${label}. It reads the task and the text of each page it works on. Nobody else does.</p>`;
}

const OUTCOME = {
  done: 'Done',
  'asked-yes': 'You said yes',
  'asked-no': 'You said no',
  refused: 'Not allowed',
  you: 'You did it',
  failed: "Didn't work",
};

function linesHtml(lines) {
  if (!lines.length) return '';
  return `<ol class="doit-lines small">${lines.map((l) => `<li><span>${esc(l.what)}</span> <span class="muted">· ${esc(OUTCOME[l.outcome] || '')}${l.note ? `: ${esc(l.note)}` : ''}</span></li>`).join('')}</ol>`;
}

function runBody() {
  const s = DO.status;
  if (DO.busy()) {
    return `<p class="kicker">${esc(s.site)}</p><p><b>${esc(s.task)}</b></p>
      ${s.now ? `<p class="small" aria-live="polite">${esc(s.now)}</p>` : ''}
      ${
        s.state === 'you'
          ? `<div class="doit-box"><p><b>Your turn.</b> ${esc(s.youSay)}</p><p class="muted small">Arise never fills passwords, card numbers, codes or bank details. Do it in the task's tab.</p><button class="btn primary" data-act="doit-continue">Continue</button></div>`
          : ''
      }
      ${s.state === 'confirm' ? '<p class="small muted">Look for the Arise window: it shows exactly what will happen. Nothing happens until you say yes there.</p>' : ''}
      ${linesHtml(s.lines)}
      <button class="btn danger block" data-act="doit-stop">Stop now</button>`;
  }
  const ended =
    s.state === 'done' || s.state === 'stopped' || s.state === 'failed'
      ? `<div class="doit-box"><p><b>${s.state === 'done' ? 'Done' : s.state === 'stopped' ? 'Stopped' : "Couldn't finish"}</b>${s.note ? `: ${esc(s.note)}` : ''}</p>${linesHtml(s.lines)}</div>`
      : '';
  const why = DO.blocker();
  return `${ended}
    <form data-form="doit-go">
      <label class="field"><span class="k">What should Arise do?</span><textarea id="doitTask" class="log-text" rows="3" maxlength="${600}" placeholder="Book a table for 2 on Friday at 7 pm">${s.state === 'failed' ? esc(s.task) : ''}</textarea></label>
      <label class="field"><span class="k">On which website?</span><input id="doitUrl" type="url" inputmode="url" maxlength="300" placeholder="https://www.example.com" autocomplete="off"></label>
      ${why ? `<p class="small error">${esc(why)}</p>` : privacyLine()}
      <p class="small muted">It works in a tab of this browser, signed in as you. Card numbers, passwords, codes and bank details never go to Arise or the AI: you type those yourself. Nothing runs while this page is closed.</p>
      <button class="btn primary block" type="submit" ${why ? 'disabled' : ''}>Start</button>
    </form>
    ${logHtml()}`;
}

function logHtml() {
  const log = DO.readLog().slice(0, 10);
  if (!log.length) return '';
  const day = (t) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const end = { done: 'Done', stopped: 'Stopped', failed: "Couldn't finish", running: 'Stopped' };
  return `<details class="doit-log"><summary>Past tasks, on this device</summary>
    ${log.map((e) => `<div class="doit-entry"><p class="small"><b>${esc(e.task)}</b><br><span class="muted">${esc(e.site)} · ${esc(day(e.at))} · ${esc(end[e.end] || '')}${e.note ? `: ${esc(e.note)}` : ''}</span></p>${linesHtml(e.lines)}</div>`).join('')}
    <button class="btn small ghost danger" data-act="doit-forget">Delete this list</button>
  </details>`;
}

function sheet() {
  openSheet(`<div class="doit-sheet">
    <p class="kicker">Do it for me</p><h2 class="display sheet-title">A task on a website</h2>
    <div id="doitBody">${runBody()}</div>
  </div>`);
  $('#doitTask')?.focus();
}

// True when it was one of these.
export function handleAction(act) {
  switch (act) {
    case 'doit-open':
      sheet();
      return true;
    case 'doit-stop':
      DO.stop();
      toast('Stopped.');
      repaint();
      return true;
    case 'doit-continue':
      DO.carryOn();
      return true;
    case 'doit-forget':
      DO.forgetDoItLog();
      repaint();
      toast('The list of past tasks is gone.');
      return true;
    default:
      return false;
  }
}

globalThis.document?.addEventListener('submit', (e) => {
  if (e.target?.dataset?.form !== 'doit-go') return;
  e.preventDefault();
  const task = ($('#doitTask')?.value || '').trim();
  const url = ($('#doitUrl')?.value || '').trim();
  void DO.start(task, url);
  repaint();
});
