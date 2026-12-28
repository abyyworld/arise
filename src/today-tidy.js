// Today under its list (first-ui.js), in the Arise look. One rule: what has something in it today
// and isn't said in the list already is on the page, the rest waits under More (more.js) by its name.
//   On the page: the day and how they feel, the workout, trackers they pinned, and at most one
//   message from Arise.
//   Under More: everything else (the to-dos and quests, all of them, to change), and the things to
//   start (a tracker, a goal).
// The cards are the same ones, only moved, so what they do still works. A card that fills in later
// (a pinned tracker, yesterday once it's read) comes onto the page by itself.

import { moreBox, morePart } from './more.js';
import { saidItems } from './first-ui.js';

const has = (el, sel) => !!el?.querySelector(sel);
const n = (el, sel) => el.querySelectorAll(sel).length;
// Something in it, and not only a card that asks to start something.
const worth = (c) => filled(c) && !c.matches('.invite') && !(c.children.length && [...c.children].every((x) => x.matches('.invite')));
const filled = (el) => !!el && !el.hidden && (el.matches('.panel, .quote, p') || has(el, '.panel, .banner'));

// id, name, the cards, and: `front` the first card stands on the page when it has something for
// today, in column `col` (0 the day, 1 what's to do); `count` a number beside the name; `many` for a
// few cards under one name, each keeping its own title.
const PARTS = [
  { id: 'needs', name: 'Needs you', cards: ['#needsCard'], count: (el) => n(el, '.needs-list > *') },
  { id: 'plan', name: 'Your plan', cards: ['#aheadCards'], count: (el) => n(el, '.ahead-row') },
  { id: 'due', name: 'Your workout', cards: ['#todo'], col: 1, front: (el) => has(el, '.panel:not(.invite), .banner') },
  // What's to do today is the list on the page already (first-ui.js): these have all of it, to change.
  { id: 'todos', name: 'To do', cards: ['#todoCard'], count: (el) => n(el, '.qrow:not(.done)') },
  { id: 'quests', name: 'Goals for today', cards: ['#questsCard'], col: 1, front: (el) => has(el, '.panel:not(.invite, .quests)'), count: (el) => n(el, '.qrow:not(.done)') },
  { id: 'list', name: 'Your list', cards: ['#listCard'], col: 1, front: (el) => has(el, '.ls-row:not(.said)') },
  { id: 'money', name: 'Money and groceries', cards: ['#everydayCard'], count: (el) => n(el, '.money-row, .qrow:not(.done)') },
  { id: 'track', name: 'Trackers and meals', many: true, cards: ['#trackersCard', '#mealsCard'], col: 0, front: (el) => has(el, '.tk-today') },
  { id: 'arise', name: 'From Arise', many: true, cards: ['#reviewCard', '#briefCard', '#peopleToday', '#lifeRecap', '.st-today', '#sysmsg', '#askCard'] },
  { id: 'lately', name: 'You lately', cards: ['#youLately', '#topSites', '.game-line', '.matters', '.quote'] },
  { id: 'bell', name: 'Set up this device', many: true, cards: ['.notify-card', '.banner.install'] },
];
// What Arise may say on the page, one at a time, the one that matters most first: the week, the
// brief, someone to call, yesterday, study.
const SAYS = ['#reviewCard', '#briefCard', '#peopleToday', '#lifeRecap', '.st-today'];

let watcher = null;

export function tidyToday(app) {
  watcher?.disconnect();
  const cols = app.querySelector(':scope > .cols.has-hero');
  const [left, right] = cols?.querySelectorAll(':scope > .col') || [];
  if (!right) return;
  const invites = [...cols.querySelectorAll('.invite[data-invite]')];
  cols.insertAdjacentHTML(
    'afterend',
    moreBox(
      'today',
      PARTS.map((p) => morePart('today', p.id, p.name)).join('') + '<div class="more-start"></div>',
    ),
  );
  const box = cols.nextElementSibling;
  const rowOf = (p) => box.querySelector(`[data-part="${p.id}"]`);
  const cardsOf = (p) => p.cards.map((sel) => app.querySelector(sel)).filter(Boolean);

  // Things to start, as buttons that do what the card's own button does.
  const start = box.querySelector('.more-start');
  for (const card of invites) {
    const go = card.querySelector('[data-act]:not([data-act$="-off"])');
    if (!go) continue;
    const b = go.cloneNode(false);
    b.removeAttribute('id');
    b.className = 'more-link';
    b.textContent = card.dataset.invite;
    start.append(b);
  }

  for (const p of PARTS) {
    const into = rowOf(p).querySelector('.more-in');
    into.classList.toggle('many', !!p.many);
    into.append(...cardsOf(p));
  }

  const settle = (first = false) => {
    const said = saidItems();
    for (const r of app.querySelectorAll('#listCard [data-ls]')) r.classList.toggle('said', said.has(r.dataset.ls));
    for (const p of PARTS) {
      const row = rowOf(p);
      const cards = cardsOf(p);
      const inside = cards.filter((c) => row.contains(c));
      // Something for today: onto the page (not while it's open or being written in under More).
      const lead = p.front && inside[0]?.matches(p.cards[0]) ? inside[0] : null;
      if (lead && (first || !row.open) && p.front(lead) && !lead.contains(document.activeElement)) (p.col ? right : left).append(inside.shift());
      const show = inside.some(worth);
      if (row.hidden === show) row.hidden = !show;
      const count = show && p.count ? String(p.count(inside[0]) || '') : '';
      const at = row.querySelector('.more-n');
      if (at.textContent !== count) at.textContent = count;
    }
    // One message from Arise at a time, the one that matters most first.
    if (!left.querySelector('[data-says]')) {
      const row = box.querySelector('[data-part="arise"]');
      const card = row.open ? null : SAYS.map((sel) => row.querySelector(sel)).find((c) => c && worth(c));
      if (card) {
        card.dataset.says = '';
        (left.querySelector(':scope > #dayCard') || left.lastElementChild).after(card);
        row.hidden = ![...row.querySelector('.more-in').children].some(worth);
      }
    }
    cols.classList.toggle('one', ![...right.children].some((c) => filled(c)));
  };
  settle(true);
  watcher = new MutationObserver(() => settle());
  for (const el of [cols, box]) watcher.observe(el, { childList: true, subtree: true });
}
