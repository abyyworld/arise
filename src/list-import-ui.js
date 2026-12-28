// Your list, out of a file: pick one and see what was found before any of it is added
// (lib/list-import.ts), or a file of yours on GitHub that Arise looks at every day, whose new things
// wait here to be kept or dropped (list-watch.ts). All on the device, with no AI.

import * as S from './store';
import { readList } from './lib/list-import';
import { AREAS, AREA_IDS } from './lib/tracked';
import * as W from './list-watch';
import { closeSheet, esc, openSheet, toast } from './ui.js';

const $ = (sel, root = globalThis.document) => root?.querySelector(sel) ?? null;
const $$ = (sel) => [...document.querySelectorAll(sel)];
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const fmt = (d, opts) => new Date(d).toLocaleDateString(undefined, opts);
const MAX_BYTES = 5_000_000;
const SHOWN = 300;

let shown = []; // what the sheet lists now
let daily = false; // from a file Arise looks at every day: what's not kept is dropped
let after = () => {};
export const onAdded = (fn) => (after = fn);

const dayText = (f) => (f.day ? `${fmt(`${f.day}T12:00`, { weekday: 'short', day: 'numeric', month: 'short', ...(f.day.slice(0, 4) === S.todayKey().slice(0, 4) ? {} : { year: 'numeric' }) })}${f.time ? `, ${f.time}` : ''}` : 'No date');

const rowHTML = (f, i, on) => `<li class="li-row">
  <label class="li-pick"><input type="checkbox" data-li="${i}"${on ? ' checked' : ''}><span><b>${esc(f.title)}</b><small>${esc(dayText(f))}${f.file ? `, from ${esc(f.file)}` : ''}</small>${f.notes ? `<small class="li-notes">${esc(f.notes.replace(/\s+/g, ' ').slice(0, 160))}</small>` : ''}</span></label>
  <select class="ls-stage" data-li-area="${i}" aria-label="Where ${esc(f.title)} goes"><option value="">Where does it go?</option>${AREA_IDS.map((a) => `<option value="${a}"${a === f.area ? ' selected' : ''}>${esc(AREAS[a].name)}</option>`).join('')}</select>
</li>`;

const ticked = () => $$('[data-li]:checked').map((el) => Number(el.dataset.li));
const goText = (n) => (daily ? (n ? `Keep ${n}, drop the rest` : 'Drop them all') : n ? `Add ${n}` : 'Add');
function count() {
  const n = ticked().length;
  const b = $('#liGo');
  if (!b) return;
  b.textContent = n === shown.length && daily ? `Keep all ${n}` : goText(n);
  b.disabled = !n && !daily;
  const all = $('#liAll');
  if (all) all.textContent = n === shown.length ? 'Tick none' : 'Tick all';
}

function pickSheet(title, list, said) {
  shown = list.slice(0, SHOWN);
  openSheet(`<div class="li-sheet"><h2 class="display sheet-title">${esc(title)}</h2>
    ${said ? `<p>${esc(said)}</p>` : ''}
    ${shown.length ? `<button class="link" type="button" id="liAll" data-act="li-all"></button>
      <ul class="li-rows">${shown.map((f, i) => rowHTML(f, i, !daily && !!f.area)).join('')}</ul>
      <div class="li-foot"><button class="btn primary" type="button" id="liGo" data-act="li-go"></button></div>` : ''}
  </div>`);
  count();
}

// ---------- a file picked here

export async function readFiles(files) {
  const all = { found: [], past: 0, known: 0, kept: 0 };
  const names = [];
  let bad = '';
  for (const file of [...files].slice(0, 20)) {
    if (!/\.(md|markdown|txt|csv|tsv|json)$/i.test(file.name)) {
      bad = `${file.name} isn't a kind Arise can read for this. Notes (.md, .txt), spreadsheets saved as .csv, and .json work.`;
      continue;
    }
    if (file.size > MAX_BYTES) {
      bad = `${file.name} is too big.`;
      continue;
    }
    names.push(file.name);
    const r = readList(await file.text(), file.name, S.state.todos, { dismissed: S.state.dismissed });
    const ids = new Set(all.found.map((f) => f.id));
    all.found.push(...r.found.filter((f) => !ids.has(f.id)));
    for (const k of ['past', 'known', 'kept']) all[k] += r[k];
  }
  if (!names.length) return void toast(bad || 'Pick a file first.');
  daily = false;
  const out = [all.past && `${all.past} already past`, all.known && `${all.known} you already have or dropped`, all.kept && `${all.kept} that looked private (health, passwords, bookings or cards)`].filter(Boolean);
  const left = out.length ? ` Left out: ${out.join(', ')}.` : '';
  const from = names.length === 1 ? names[0] : `${names.length} files`;
  all.found.sort((a, b) => (a.day || '9999').localeCompare(b.day || '9999'));
  if (!all.found.length) return void pickSheet('Nothing new found', [], `${from} has nothing new for your list. Arise looks for tables, and for lines of a list with a date or a link.${left}`);
  pickSheet(`${plural(all.found.length, 'thing')} found`, all.found, `In ${from}. Nothing is added until you say so.${left}${bad ? ` ${bad}` : ''}`);
}

// ---------- files looked at every day

export function openFinds() {
  daily = true;
  const list = W.finds();
  pickSheet(list.length ? `${plural(list.length, 'new find')}` : 'No new finds', list, list.length ? "Tick what you want on your list. The rest won't be shown again." : '');
}

export function openSources(error = '') {
  const files = W.watched();
  openSheet(`<div class="li-sheet"><h2 class="display sheet-title">Add from a file</h2>
    <p>Notes, a spreadsheet saved as .csv, or .json. Arise reads it on this device and shows you what it found first.</p>
    <div class="row"><button class="btn primary" type="button" data-act="li-file">Pick a file</button></div>
    <h3>Look at a file every day</h3>
    <p>For a file on your GitHub that keeps getting new things. What's new waits on your list for you to keep or drop. GitHub can see the file, so don't keep private replies in it.</p>
    ${files.length ? `<ul class="li-files">${files.map((w, i) => `<li><span><b>${esc(W.nameOf(w))}</b><small>${esc(w.error || `${w.repo}${w.at ? `, looked at ${fmt(w.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}`)}</small></span><button class="btn ghost small" type="button" data-act="li-forget" data-v="${i}" aria-label="Stop looking at ${esc(W.nameOf(w))}">Stop</button></li>`).join('')}</ul>
      <button class="link" type="button" data-act="li-check">Look now</button>` : ''}
    <form data-form="li-watch">
      <label class="field"><span class="k">The file's address on GitHub</span><input id="liUrl" type="text" autocomplete="off" spellcheck="false" placeholder="https://github.com/you/notes/blob/main/finds.md"></label>
      <p class="error" role="alert" id="liErr">${esc(error)}</p>
      <button class="btn small" type="submit">Look at it every day</button>
    </form>
  </div>`);
}

// The line on Your list and on Today while something new waits.
export function findsLine() {
  const n = W.finds().length;
  return n ? `<button class="link ls-finds" data-act="li-finds">${plural(n, 'new find')} to look at</button>` : '';
}

// ---------- taps

function go() {
  const on = ticked();
  const missing = on.find((i) => !$(`[data-li-area="${i}"]`)?.value);
  if (missing !== undefined) {
    toast('Pick where each ticked one goes.');
    $(`[data-li-area="${missing}"]`)?.focus();
    return;
  }
  const ids = [];
  for (const i of on) {
    const { file: _f, area: _a, ...f } = shown[i];
    if (S.addItem({ ...f, area: $(`[data-li-area="${i}"]`).value })) ids.push(f.id);
  }
  const drop = daily ? shown.filter((_, i) => !on.includes(i)).map((f) => `find:${f.id}`) : [];
  if (drop.length) S.dismissAll(drop);
  closeSheet();
  after();
  toast([ids.length && `Added ${ids.length} to your list`, drop.length && `${ids.length ? 'dropped' : 'Dropped'} ${drop.length}`].filter(Boolean).join(', ') + '.', () => {
    ids.forEach((id) => S.removeTodo(id));
    S.undismiss(drop);
    after();
  });
}

export function handleAction(act, el) {
  switch (act) {
    case 'li-open':
      openSources();
      return true;
    case 'li-file': {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      input.accept = '.md,.markdown,.txt,.csv,.tsv,.json';
      input.onchange = () => void readFiles(input.files);
      input.click();
      return true;
    }
    case 'li-finds':
      openFinds();
      return true;
    case 'li-all': {
      const all = ticked().length < shown.length;
      for (const x of $$('[data-li]')) x.checked = all;
      count();
      return true;
    }
    case 'li-go':
      go();
      return true;
    case 'li-forget':
      W.remove(Number(el.dataset.v));
      openSources();
      return true;
    case 'li-check':
      el.disabled = true;
      el.textContent = 'Looking…';
      void W.check(true).then(() => (W.finds().length ? openFinds() : (openSources(), toast('Nothing new.'))));
      return true;
    default:
      return false;
  }
}

globalThis.document?.addEventListener('change', (e) => {
  const el = e.target;
  if (el?.dataset?.liArea !== undefined) {
    const box = $(`[data-li="${el.dataset.liArea}"]`);
    if (box && el.value) box.checked = true;
  }
  if (el?.dataset?.li !== undefined || el?.dataset?.liArea !== undefined) count();
});
globalThis.document?.addEventListener('submit', async (e) => {
  if (e.target?.dataset?.form !== 'li-watch') return;
  e.preventDefault();
  const input = $('#liUrl');
  const b = $('button[type=submit]', e.target);
  b.disabled = true;
  const err = await W.add(input.value);
  b.disabled = false;
  if (err) return void ($('#liErr').textContent = err);
  if (W.finds().length) openFinds();
  else {
    openSources();
    toast('Arise looks at it every day from now on. Nothing new in it yet.');
  }
});
