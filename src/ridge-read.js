// Me in the Arise look: point at a number's small land and the line under it says that day and
// its value ("Tue 15: 6 h 50 min"), with a thin mark on the land; it goes back when you leave.
// The days come from the chart's own data-says (you.js), so nothing is worked out here.

function read(svg, x) {
  const says = (svg.dataset.says || '').split('|');
  const r = svg.getBoundingClientRect();
  if (!says.length || !r.width) return;
  const i = Math.max(0, Math.min(says.length - 1, Math.round(((x - r.left) / r.width) * (says.length - 1))));
  const tile = svg.parentElement;
  const line = tile?.querySelector(':scope > .s');
  if (!line) return;
  if (line.dataset.was == null) line.dataset.was = line.textContent;
  line.textContent = says[i];
  tile.classList.add('reading');
  tile.style.setProperty('--at', `${((i / (says.length - 1)) * 100).toFixed(2)}%`);
}

function leave(svg) {
  const tile = svg.parentElement;
  const line = tile?.querySelector(':scope > .s');
  if (line?.dataset.was != null) {
    line.textContent = line.dataset.was;
    delete line.dataset.was;
  }
  tile?.classList.remove('reading');
}

if (typeof document !== 'undefined') {
  let on = null;
  document.addEventListener('pointermove', (e) => {
    const svg = e.target.closest?.('svg.ridge[data-says]');
    if (on && on !== svg) leave(on);
    on = svg;
    if (svg) read(svg, e.clientX);
  });
  document.addEventListener('pointerleave', () => on && leave(on), true);
  // A finger lifted (on a phone a sideways drag reads it; up and down still scrolls the page).
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(type, (e) => {
      if (e.pointerType === 'touch' && on) {
        leave(on);
        on = null;
      }
    });
}
