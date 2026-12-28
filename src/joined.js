// Screens that belong together, joined by a line of names under their title (the Arise look): people,
// the world they make and the map are one place, and so are goals and trackers. Each keeps its own
// address, so links to them still work.

import { isSystem } from './words';

const JOINED = [
  { name: 'People and places', views: [['people', 'People'], ['world', 'Your world'], ['places', 'Map']] },
  { name: 'Goals and trackers', views: [['goals', 'Goals'], ['trackers', 'Trackers']] },
];

export function join(app, view) {
  const set = !isSystem() && JOINED.find((j) => j.views.some(([v]) => v === view));
  // One tracker's own page has its way back to them all.
  if (!set || app.querySelector(':scope > .joined, .tk-page')) return;
  app
    .querySelector(':scope > .page-head')
    ?.insertAdjacentHTML(
      'afterend',
      `<nav class="seg joined" aria-label="${set.name}">${set.views.map(([v, name]) => `<button data-act="nav" data-v="${v}"${v === view ? ' class="on" aria-current="page"' : ''}>${name}</button>`).join('')}</nav>`,
    );
}
