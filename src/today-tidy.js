// Today under the land, in the Arise look. One rule: what has something in it today is on the page,
// the rest waits under More (more.js) by its name.
//   On the page: the day and how they feel, what's due (the workout, quests, to-dos), trackers they
//   pinned, and at most one message from Arise.
//   Under More: everything else, and the things to start (a tracker, a goal).
// The cards are the same ones, only moved, so what they do still works. A card that fills in later
// (a first to-do, yesterday once it's read) comes onto the page by itself.

import { moreBox, morePart } from './more.js';

const has = (el, sel) => !!el?.querySelector(sel);
const n = (el, sel) => el.querySelectorAll(sel).length;
const filled = (el) => !!el && !el.hidden && (el.matches('.panel, .quote, p') || has(el, '.panel, .banner'));

// id, name, the cards, and: `front` the column it stands in when it has something for today (0 the
// day, 1 what's to do), `count` a number beside its name.
const PARTS = [
  ['Today'],
  { id: 'needs', name: 'Needs you', cards: ['#needsCard'], count: (el) => n(el, '.needs-list > *') },
  { id: 'plan', name: 'Your plan', cards: ['#aheadCards'], count: (el) => n(el, '.ahead-row') },
  { id: 'due', name: 'Goals for today', cards: ['#todo'], col: 1, front: (el) => has(el, '.panel:not(.invite), .banner') },
  { id: 'todos', name: 'To do', cards: ['#todoCard'], col: 1, front: (el) => has(el, '.qrow') },
  { id: 'yesterday', name: 'Yesterday', cards: ['#lifeRecap'], says: 4 },
  { id: 'coach', name: 'From your coach', cards: ['#sysmsg'] },
  { id: 'ask', name: 'A quick question', cards: ['#askCard'] },
  ['Keep track'],
  { id: 'money', name: 'Money and groceries', cards: ['#everydayCard'], count: (el) => n(el, '.money-row, .qrow:not(.done)') },
  { id: 'meals', name: 'Meals', cards: ['#mealsCard'] },
  { id: 'trackers', name: 'Trackers', cards: ['#trackersCard'], col: 0, front: (el) => has(el, '.tk-today') },
  { id: 'lately', name: 'You lately', cards: ['#youLately', '#topSites', '.game-line', '.matters', '.quote'] },
  ['From Arise'],
  { id: 'week', name: 'Your week', cards: ['#reviewCard'], says: 1 },
  { id: 'brief', name: 'Your morning brief', cards: ['#briefCard'], says: 2 },
  { id: 'people', name: 'Keep in touch', cards: ['#peopleToday'], says: 3 },
  { id: 'study', name: 'Study', cards: ['.st-today'], says: 5 },
  { id: 'bell', name: 'Notifications', cards: ['.notify-card'] },
  { id: 'install', name: 'Put it on your home screen', cards: ['.banner.install'] },
];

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
      PARTS.map((p) => (Array.isArray(p) ? `<h2 class="more-h">${p[0]}</h2>` : morePart('today', p.id, p.name))).join('') + '<div class="more-start"></div>',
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

  for (const p of PARTS) if (p.id) rowOf(p).querySelector('.more-in').append(...cardsOf(p));

  const settle = (first = false) => {
    for (const p of PARTS) {
      if (!p.id) continue;
      const row = rowOf(p);
      const cards = cardsOf(p);
      const inside = cards.filter((c) => row.contains(c));
      // Something for today: onto the page (not while it's open or being written in under More).
      if (p.front && inside.length && (first || !row.open) && p.front(inside[0]) && !inside[0].contains(document.activeElement)) (p.col ? right : left).append(inside.shift());
      const show = inside.some((c) => filled(c) && !c.matches('.invite') && !(c.children.length && [...c.children].every((x) => x.matches('.invite'))));
      if (row.hidden === show) row.hidden = !show;
      const count = show && p.count ? String(p.count(inside[0]) || '') : '';
      const at = row.querySelector('.more-n');
      if (at.textContent !== count) at.textContent = count;
    }
    // One message from Arise at a time, the one that matters most first.
    if (!left.querySelector('[data-says]')) {
      const says = PARTS.filter((p) => p.says && !rowOf(p).hidden && !rowOf(p).open).sort((a, b) => a.says - b.says)[0];
      if (says) {
        const card = cardsOf(says)[0];
        card.dataset.says = says.id;
        (left.querySelector(':scope > #dayCard') || left.lastElementChild).after(card);
        rowOf(says).hidden = true;
      }
    }
    for (const h of box.querySelectorAll('.more-h')) {
      let any = false;
      for (let el = h.nextElementSibling; el && !el.matches('.more-h, .more-start'); el = el.nextElementSibling) any ||= !el.hidden;
      if (h.hidden === any) h.hidden = !any;
    }
    cols.classList.toggle('one', ![...right.children].some((c) => filled(c)));
  };
  settle(true);
  watcher = new MutationObserver(() => settle());
  for (const el of [cols, box]) watcher.observe(el, { childList: true, subtree: true });
}
