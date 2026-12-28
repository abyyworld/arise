// How the Arise look moves (styles/motion.css): the line under the menu slides to the screen
// you're on, a new screen's headline rises once, a sheet that closes leaves softly (a copy of it,
// since the real one is shut at once), and on a phone a sheet can be pulled down to close.
// Nothing moves with reduced motion or Less motion, and nothing here changes what's on the page.

const still = () => document.documentElement.dataset.motion === 'less' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const arise = () => document.documentElement.dataset.theme === 'arise';
// Only in a real browser (one that can animate): never in tests.
const canMove = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function' && arise() && !still();

// ---------- the menu's line

let sizes; // watches the menu's words
export function markTab() {
  const tabs = document.getElementById('tabs');
  if (!tabs || !arise()) return;
  let mark = tabs.querySelector(':scope > .tab-mark');
  const on = tabs.querySelector('button.on[data-v]');
  if (!on || !on.offsetWidth) {
    mark?.classList.remove('on');
    return;
  }
  if (!mark) {
    mark = document.createElement('span');
    mark.className = 'tab-mark';
    mark.setAttribute('aria-hidden', 'true');
    tabs.append(mark);
    // The words move when their font or the page's scrollbar arrives, or with larger text: the line follows.
    sizes?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      sizes = new ResizeObserver(() => markTab());
      for (const el of [tabs, ...tabs.querySelectorAll('button')]) sizes.observe(el);
    }
  }
  const t = tabs.getBoundingClientRect();
  const b = on.getBoundingClientRect();
  const label = on.querySelector('span:not(.i)') || on;
  const l = label.getBoundingClientRect();
  const w = Math.max(12, Math.min(l.width, b.width - 8));
  const x = l.left - t.left + (l.width - w) / 2;
  const first = !mark.classList.contains('on');
  if (first) mark.style.transition = 'none';
  mark.style.transform = `translateX(${x}px) scaleX(${w})`;
  mark.classList.add('on');
  if (first) {
    void mark.offsetWidth;
    mark.style.transition = '';
  }
}

// ---------- a new screen

let last = '';
export function arrived(view, app) {
  const changed = view !== last;
  // Which way along the menu you went: the new screen comes in from that side.
  const order = [...document.querySelectorAll('#tabs [data-v]')].map((b) => b.dataset.v);
  const way = order.includes(last) ? Math.sign(order.indexOf(view) - order.indexOf(last)) : 0;
  last = view;
  markTab();
  if (!changed || !canMove() || !app) return;
  // The screen's sentence (not Today's or Days', which have the land's own opening), word by word.
  // The words stay plain text in the page, so they read the same.
  const head = app.querySelector('.cal-say, .me-say, .coach-say') || (view === 'settings' ? app.querySelector('.page-head h1.display') : null);
  if (head && !head.children.length) {
    const html = (w) => w.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    let n = 0;
    head.innerHTML = head.textContent
      .split(/(\s+)/)
      .map((w) => (!w.trim() ? w : `<span class="rise-word" style="--i:${n++}">${html(w)}</span>`))
      .join('');
  }
  app.style.setProperty('--from-x', `${order.includes(view) ? way * 18 : 0}px`);
  app.classList.remove('arrive');
  void app.offsetWidth;
  app.classList.add('arrive');
  clearTimeout(arrived.t);
  arrived.t = setTimeout(() => app.classList.remove('arrive'), 1400);
}

// ---------- sheets

// Where the last tap or click was, so a sheet can open out of it.
let tap = null;
if (typeof document !== 'undefined') document.addEventListener('pointerdown', (e) => (tap = { x: e.clientX, y: e.clientY, at: e.timeStamp }), true);

// A sheet just opened grows out of the place that opened it (on a laptop; a phone's comes up).
export function growFrom(sheet) {
  const panel = sheet.querySelector('.sheet-panel');
  if (!panel || !canMove()) return;
  const r = panel.getBoundingClientRect();
  const fresh = tap && performance.now() - tap.at < 1500;
  const x = fresh ? Math.min(Math.max(tap.x - r.left, 0), r.width) : r.width / 2;
  const y = fresh ? Math.min(Math.max(tap.y - r.top, 0), r.height) : r.height / 2;
  panel.style.transformOrigin = `${Math.round(x)}px ${Math.round(y)}px`;
}

// The sheet as it was, leaving: called just before the real one is shut.
export function leaveSheet(sheet) {
  if (!canMove() || sheet.hidden) return;
  const panel = sheet.querySelector('.sheet-panel');
  if (!panel) return;
  const ghost = document.createElement('div');
  ghost.className = 'sheet-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  const copy = panel.cloneNode(true);
  copy.removeAttribute('id');
  for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
  for (const v of copy.querySelectorAll('video, audio, iframe')) v.remove();
  // From where it was pulled to, if it was.
  const pulled = panel.style.transform;
  if (pulled) copy.style.translate = pulled.replace(/translateY\(([^)]+)\)/, '0 $1');
  copy.style.transform = '';
  copy.classList.remove('dragging', 'letgo');
  const back = document.createElement('div');
  back.className = 'sheet-backdrop';
  ghost.append(back, copy);
  document.body.append(ghost);
  const gone = () => ghost.remove();
  copy.addEventListener('animationend', (e) => e.target === copy && gone());
  setTimeout(gone, 400);
}

// On a phone: pull the sheet down from its top to close it (past a quarter of its height, or a quick
// flick). Scrolling inside it works as before. Touch events, not pointer ones: once the pull has
// started it holds the finger (touchmove's default prevented), so the page can't take it over and
// cancel it half way; a gesture the browser does cancel springs back instead of closing.
export function pullToClose(sheet, close) {
  const panel = sheet.querySelector('.sheet-panel');
  if (!panel || panel.dataset.pull) return;
  panel.dataset.pull = '1';
  let start = null;
  const back = () => {
    panel.classList.remove('dragging');
    panel.classList.add('letgo');
    panel.style.transform = '';
    setTimeout(() => panel.classList.remove('letgo'), 450);
  };
  panel.addEventListener(
    'touchstart',
    (e) => {
      start = null;
      if (e.touches.length !== 1 || !canMove() || innerWidth >= 760 || panel.scrollTop > 0) return;
      if (e.target.closest('input, textarea, select, [contenteditable], .no-pull')) return;
      const y = e.touches[0].clientY;
      start = { y, last: y, at: e.timeStamp, lastAt: e.timeStamp, dy: 0, moved: false };
    },
    { passive: true },
  );
  panel.addEventListener(
    'touchmove',
    (e) => {
      if (!start) return;
      const y = e.touches[0].clientY;
      const dy = y - start.y;
      if (!start.moved) {
        if (dy < -4 || panel.scrollTop > 0) start = null; // scrolling inside it
        if (!start || dy < 6) return;
        start.moved = true;
      }
      e.preventDefault(); // the pull holds the finger
      start.v = (y - start.last) / Math.max(1, e.timeStamp - start.lastAt); // px a ms, just now
      start.last = y;
      start.lastAt = e.timeStamp;
      start.dy = Math.max(0, dy);
      panel.classList.add('dragging');
      panel.style.transform = `translateY(${start.dy}px)`;
    },
    { passive: false },
  );
  panel.addEventListener('touchend', () => {
    const s = start;
    start = null;
    if (!s?.moved) return;
    panel.classList.remove('dragging');
    if (s.dy > panel.offsetHeight * 0.25 || (s.dy > 40 && (s.v || 0) > 0.5)) {
      close();
      panel.style.transform = '';
      return;
    }
    back();
  });
  panel.addEventListener('touchcancel', () => {
    const s = start;
    start = null;
    if (s?.moved) back();
  });
}

// The line under the menu follows the window's size.
if (typeof window !== 'undefined') {
  let t;
  window.addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(markTab, 120);
  });
  document.fonts?.ready?.then(markTab, () => {});
}

// ---------- lists

// Redraws a list and lets each row glide from where it was to where it is now (by its `key`
// attribute), so a ticked to-do is seen going to its new place instead of jumping there.
// The rest of the card glides too (known by its words), or rows slide over parts that jumped.
function pieces(selector, key) {
  const out = new Map();
  for (const el of document.querySelectorAll(`${selector} [${key}], ${selector} > :not(ul, ol, [${key}])`)) {
    const k = el.hasAttribute(key) ? `k:${el.getAttribute(key)}` : `${el.tagName}:${el.textContent.trim().slice(0, 60)}`;
    if (!out.has(k)) out.set(k, el);
  }
  return out;
}
export function glide(selector, key, change) {
  const before = new Map();
  if (canMove()) for (const [k, el] of pieces(selector, key)) before.set(k, el.getBoundingClientRect().top);
  change();
  if (!before.size) return;
  for (const [k, el] of pieces(selector, key)) {
    const was = before.get(k);
    if (was == null) {
      el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      continue;
    }
    const dy = was - el.getBoundingClientRect().top;
    if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
  }
}

// The row just ticked gets its moment (motion.css: the circle fills with a ring, the line draws).
export function justTicked(el) {
  if (!el || !canMove()) return;
  el.classList.add('just');
  setTimeout(() => el.classList.remove('just'), 900);
}

// ---------- choices side by side (.seg: Month, Week, Day; Who owes whom, Groceries...)

// The line under the chosen one slides from the one chosen before, even when the click redraws
// the whole row: where the old line was is noted before the click is handled.
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (e) => {
      const b = e.target.closest?.('.seg > button');
      if (!b || !canMove()) return;
      const was = b.parentElement.querySelector(':scope > [aria-pressed="true"], :scope > .on');
      if (!was || was === b) return;
      const from = was.getBoundingClientRect();
      const act = b.dataset.act;
      const v = b.dataset.v;
      requestAnimationFrame(() => {
        const now = [...document.querySelectorAll(`.seg > button[data-act="${act}"]`)].find((x) => x.dataset.v === v && (x.getAttribute('aria-pressed') === 'true' || x.classList.contains('on')));
        if (!now) return;
        const to = now.getBoundingClientRect();
        if (!to.width || Math.abs(to.top - from.top) > 4) return;
        try {
          now.animate(
            [
              { transformOrigin: 'left center', transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
              { transformOrigin: 'left center', transform: 'none' },
            ],
            { duration: 340, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', pseudoElement: '::after' },
          );
        } catch {}
      });
    },
    true,
  );
}
