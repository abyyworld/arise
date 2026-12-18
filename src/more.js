// "More": the one place a screen keeps what isn't needed right now (the Arise look). A closed line at
// the end; opened, it lists names, and a name opens that part right there, one at a time. Plain
// <details>, so it works by key and for screen readers. What was open stays open when the screen
// is drawn again (until Arise is closed).

import { esc } from './ui.js';

const open = new Set();
const keyOf = (d) => d.dataset.more;

// The line and what's in it. `inner` is the list: parts from morePart, or any HTML.
export const moreBox = (where, inner, name = 'More') =>
  `<details class="more-box" data-more="${esc(where)}"${open.has(where) ? ' open' : ''}><summary>${esc(name)}</summary><div class="more-list">${inner}</div></details>`;

// One part by its name; what's in it goes in .more-in.
export const morePart = (where, id, name, inner = '') =>
  `<details class="more-part" name="more-${esc(where)}" data-more="${esc(`${where}:${id}`)}" data-part="${esc(id)}"${open.has(`${where}:${id}`) ? ' open' : ''}><summary><span>${esc(name)}</span><b class="more-n"></b></summary><div class="more-in">${inner}</div></details>`;

// Opens whatever folds an element away, so it can be gone to.
export function reveal(el) {
  for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
  return el;
}

globalThis.document?.addEventListener(
  'toggle',
  (e) => {
    const d = e.target;
    if (!d?.dataset?.more || !d.isConnected) return;
    if (d.open) open.add(keyOf(d));
    else open.delete(keyOf(d));
  },
  true, // toggle doesn't bubble
);
