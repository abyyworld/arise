// Under the land on Today, in the Arise look: things on offer that nobody has started (a tracker, a
// goal) wait in one quiet line at the end instead of a block each, and the left column takes the
// last blocks when it's much shorter than the right, so neither runs on alone. The blocks stay in
// the page (hidden), so everything they do still works; the line's buttons are copies of theirs.

export function tidyToday(app) {
  const cols = app.querySelectorAll(':scope > .cols.has-hero > .col');
  if (cols.length !== 2) return;
  const invites = [...app.querySelectorAll('.cols .invite[data-invite]')];
  if (invites.length) {
    const line = document.createElement('p');
    line.className = 'also-line';
    line.innerHTML = '<span class="muted">If you like:</span>';
    for (const card of invites) {
      const go = card.querySelector('[data-act]:not([data-act$="-off"])');
      if (!go) continue;
      const b = go.cloneNode(false);
      b.removeAttribute('id');
      b.className = 'link';
      b.textContent = card.dataset.invite;
      line.append(' ', b);
      card.hidden = true;
    }
    cols[1].append(line);
  }
  balance(cols);
}

// The last blocks of the right column (You lately, the level, the quote) go under the left one
// when the left would otherwise end much higher. Measured once the page has its size.
function balance([left, right]) {
  if (typeof requestAnimationFrame === 'undefined') return;
  requestAnimationFrame(() => {
    const grid = left.parentElement && getComputedStyle(left.parentElement).gridTemplateColumns.split(' ').length;
    if (!left.isConnected || !left.offsetHeight || grid < 2) return;
    // You lately and everything after it, from the end, as long as the left stays the shorter.
    const from = right.querySelector(':scope > #youLately');
    if (!from) return;
    const movable = [];
    for (let el = from; el; el = el.nextElementSibling) if (!el.classList.contains('also-line') && el.offsetHeight) movable.push(el);
    // Where each column's last block ends (the columns themselves stretch to the same height).
    const end = (col) => (col.lastElementChild ? col.lastElementChild.getBoundingClientRect().bottom - col.getBoundingClientRect().top : 0);
    let gap = end(right) - end(left);
    const moving = [];
    for (const el of movable.reverse()) {
      const h = el.offsetHeight + 32;
      if (gap - 2 * h < -80) break;
      moving.unshift(el);
      gap -= 2 * h;
    }
    for (const el of moving) left.append(el);
  });
}
