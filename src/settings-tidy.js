// Settings in the Arise look: its many panels sorted into a few groups, one group open at a time,
// each panel folded to its name until it's opened, an index of the groups on a laptop, and a box to
// find a setting by its words. The panels themselves are left as they are (the modules that make them,
// their ids and actions all still work); they're only moved into their group. The System look
// keeps its two columns.

const GROUPS = [
  ['look', 'You and the look', ['lookPanel', 'tabsPanel'], /^(You|Streak|Home screen|Rest timer|Pull-up bar|Easy week)$/],
  ['remind', 'Reminders and your plan', ['remindersPanel', 'aheadPanel', 'pausePanel', 'notifyPanel', 'calendarPanel'], /^(Reminders|Notifications|Your plan)/],
  ['coach', 'Coach and goals', ['aiSettings'], /^(AI coach|Your goals)/],
  ['life', 'What Arise reads', ['accountsPanel', 'lifePanel', 'browserPanel', 'androidLifePanel', 'androidLocationPanel', 'androidMorePanel', 'macPanel'], /^(Your life|Your accounts|Your phone|Your history|Setup and connections)/],
  ['safe', 'Account, privacy and backups', ['accountPanel', 'lockPanel', 'updatesPanel'], /^(Account|App lock|Backup|Automatic copy|Privacy|App updates|Credits|Danger zone)/],
  ['extra', 'Advanced', ['advancedPanel', 'ownDbPanel', 'studyPanel'], /^(Extras|Your own database|Study)/],
];
const OPEN_KEY = 'arise-settings-open';
const GROUP_KEY = 'arise-settings-group';

const titleOf = (p) => (p.querySelector(':scope > .panel-title, :scope > .panel-head, :scope .hub-entry-title, :scope > b') || p).textContent.replace(/\s+/g, ' ').trim();
// A panel's own name, to remember it open across redraws: its id, else its title.
const nameOf = (p) => p.id || `t:${titleOf(p).slice(0, 40)}`;

function groupOf(p) {
  const t = titleOf(p);
  for (const [id, , ids, words] of GROUPS) if (ids.includes(p.id) || words.test(t)) return id;
  return 'look';
}

let open = new Set();
try {
  open = new Set(JSON.parse(sessionStorage.getItem(OPEN_KEY) || '[]'));
} catch {}
const keep = () => {
  try {
    sessionStorage.setItem(OPEN_KEY, JSON.stringify([...open]));
  } catch {}
};

// The one group that's open. On a laptop there's always one, beside the index; on a phone Settings
// starts as the groups' names, and a name opens its group.
let group = '';
try {
  group = sessionStorage.getItem(GROUP_KEY) || '';
} catch {}
const wide = () => !!globalThis.matchMedia?.('(min-width: 900px)').matches;
function openGroup(id) {
  group = id;
  try {
    sessionStorage.setItem(GROUP_KEY, id);
  } catch {}
  showGroup();
}
function showGroup() {
  const all = [...document.querySelectorAll('.set-group')];
  if (wide() && !all.some((g) => g.id === `set-${group}`)) group = all[0]?.id.slice(4) || '';
  for (const g of all) {
    const on = g.id === `set-${group}`;
    g.classList.toggle('on', on);
    g.querySelector('.set-group-title > button').setAttribute('aria-expanded', String(on));
  }
  // One marker for the index, moved to the open group (settings.css slides it).
  for (const a of document.querySelectorAll('[data-act="set-jump"]')) {
    const on = a.dataset.v === group;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'true');
    else a.removeAttribute('aria-current');
    if (!on) continue;
    a.closest('ol').style.setProperty('--on-top', `${a.offsetTop}px`);
    a.closest('ol').style.setProperty('--on-h', `${a.offsetHeight}px`);
  }
}

// One panel ready to fold: its title is the button that opens it.
function fold(p) {
  if (!p.matches('section.panel')) return;
  p.classList.add('set-fold');
  const name = nameOf(p);
  p.dataset.fold = name;
  const head = p.querySelector(':scope > .panel-title, :scope > .panel-head');
  if (head) {
    head.setAttribute('role', 'button');
    head.tabIndex = 0;
    head.setAttribute('aria-expanded', String(open.has(name)));
  }
  p.classList.toggle('open', open.has(name) || !head);
}

let watcher = null;

export function tidySettings(app) {
  const cols = [...app.querySelectorAll(':scope > .cols > .col')];
  if (!cols.length) return;
  const panels = cols.flatMap((c) => [...c.children]);
  const groups = new Map(GROUPS.map(([id]) => [id, []]));
  for (const p of panels) groups.get(groupOf(p)).push(p);
  const layout = document.createElement('div');
  layout.className = 'set-layout';
  layout.innerHTML = `<nav class="set-index" aria-label="Settings">
      <label class="set-find"><span class="sr-only">Find a setting</span><input type="search" id="setFind" placeholder="Find a setting" aria-keyshortcuts="/" autocomplete="off" spellcheck="false"></label>
      <ol>${GROUPS.filter(([id]) => groups.get(id).length)
        .map(([id, name]) => `<li><a href="#settings" data-act="set-jump" data-v="${id}">${name}</a></li>`)
        .join('')}</ol>
    </nav>
    <div class="set-groups">${GROUPS.filter(([id]) => groups.get(id).length)
      .map(([id, name]) => `<section class="set-group" id="set-${id}" aria-labelledby="set-${id}-h"><h2 class="set-group-title" id="set-${id}-h"><button data-act="set-group" data-v="${id}" aria-expanded="false">${name}</button></h2><div class="set-list"></div></section>`)
      .join('')}<p class="muted small set-none" hidden>No setting has those words.</p></div>`;
  for (const [id, list] of groups) {
    const box = layout.querySelector(`#set-${id} .set-list`);
    for (const p of list) {
      fold(p);
      box.append(p);
    }
  }
  app.querySelector(':scope > .cols').replaceWith(layout);
  // A panel drawn again by its own module comes back as it was, open or folded.
  watcher?.disconnect();
  // Also one that redraws only its inside (the Mac panel does): its new title becomes the button again.
  watcher = new MutationObserver((changes) => {
    const again = new Set();
    for (const c of changes) {
      for (const n of c.addedNodes) if (n.nodeType === 1 && n.parentElement?.classList.contains('set-list')) again.add(n);
      const p = c.target.nodeType === 1 ? c.target.closest('.set-list > section.panel') : null;
      if (p && !p.querySelector(':scope > [role="button"]')) again.add(p);
    }
    for (const p of again) fold(p);
  });
  for (const list of layout.querySelectorAll('.set-list')) watcher.observe(list, { childList: true, subtree: true });
  showGroup();
}

// Changes the page with a soft move where the browser can (the View Transitions API), else at once.
function softly(change) {
  const still = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'less';
  if (still || !document.startViewTransition) return change();
  document.startViewTransition(change);
}

function toggle(p, to = !p.classList.contains('open')) {
  const name = p.dataset.fold;
  if (to) open.add(name);
  else open.delete(name);
  keep();
  softly(() => {
    p.classList.toggle('open', to);
    p.querySelector(':scope > [role="button"]')?.setAttribute('aria-expanded', String(to));
  });
}

// Opens a panel (from a button elsewhere that goes to it) and brings it into view.
export function openPanel(id) {
  const p = document.getElementById(id);
  if (!p) return null;
  const g = p.closest('.set-group');
  if (g) openGroup(g.id.slice(4));
  if (p.classList.contains('set-fold') && !p.classList.contains('open')) {
    open.add(p.dataset.fold);
    keep();
    p.classList.add('open');
    p.querySelector(':scope > [role="button"]')?.setAttribute('aria-expanded', 'true');
  }
  return p;
}

// Only the panels with every word typed, opened; nothing typed shows them all as they were.
function find(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = [...document.querySelectorAll('.set-list > *')];
  const hits = new Set(all.filter((p) => !words.length || words.every((w) => p.textContent.toLowerCase().includes(w))));
  // Three or fewer found: open, so the setting itself shows. (Not remembered: clearing the box
  // folds them back as they were.)
  const few = !!words.length && hits.size <= 3;
  for (const p of all) {
    p.hidden = !hits.has(p);
    if (!p.classList.contains('set-fold')) continue;
    p.classList.toggle('found', !!words.length && hits.has(p));
    const on = open.has(p.dataset.fold) || (few && hits.has(p));
    p.classList.toggle('open', on);
    p.querySelector(':scope > [role="button"]')?.setAttribute('aria-expanded', String(on));
  }
  let any = false;
  for (const g of document.querySelectorAll('.set-group')) {
    const shown = [...g.querySelectorAll('.set-list > *')].some((p) => hits.has(p));
    g.hidden = !shown;
    any ||= shown;
  }
  // While finding, every group with a match is open.
  document.querySelector('.set-layout')?.classList.toggle('finding', !!words.length);
  const none = document.querySelector('.set-none');
  if (none) none.hidden = any;
}

export function handleSettings(e) {
  const head = e.target.closest?.('.set-fold > [role="button"]');
  if (head && e.type === 'click') {
    // A button inside the title (a tag, a switch) does its own thing.
    if (e.target.closest('button, a, input, label') && e.target.closest('button, a, input, label') !== head) return false;
    toggle(head.parentElement);
    return true;
  }
  if (head && e.type === 'keydown' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    toggle(head.parentElement);
    return true;
  }
  const jump = e.target.closest?.('[data-act="set-jump"]');
  if (jump && e.type === 'click') {
    e.preventDefault();
    softly(() => openGroup(jump.dataset.v));
    return true;
  }
  const name = e.target.closest?.('[data-act="set-group"]');
  if (name && e.type === 'click') {
    const shut = name.dataset.v === group && !wide();
    softly(() => openGroup(shut ? '' : name.dataset.v));
    return true;
  }
  // "/" goes to the box to find a setting (not while typing somewhere); Escape there clears it.
  if (e.type === 'keydown' && e.key === '/' && !e.target.closest?.('input, textarea, select, [contenteditable]')) {
    const box = document.getElementById('setFind');
    if (box) {
      e.preventDefault();
      box.focus();
      return true;
    }
  }
  if (e.type === 'keydown' && e.key === 'Escape' && e.target.id === 'setFind' && e.target.value) {
    e.target.value = '';
    find('');
    return true;
  }
  if (e.type === 'input' && e.target.id === 'setFind') {
    find(e.target.value);
    return true;
  }
  return false;
}
