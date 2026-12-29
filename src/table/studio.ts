// The one canvas and the one painter that every painted page takes turns with: Today's table
// (table.ts) and the scenes of the other pages (scene.ts). A page sits down (`sit`) when its place is
// on the page, and is told when it can paint. When another page sits down, what the last one was
// showing slips away to the side as the new one comes in, so it's like looking elsewhere in the same
// room. When a page is left and no other sits down, everything goes back to the device.

import { Painter } from './engine';
import { still } from './hand';

export interface Page {
  look: string; // its still life (shaders.ts)
  where: number; // its place along the menu, to know which way you look
  ready(): void; // the painter is here: paint
  draw(): boolean; // draws its picture now; false when there's none to see
  gone(): void; // another page has the canvas: let go of what was painted
  lost(): void; // the device took the painter back; `ready` comes again
  cannot(): void; // this device can't paint
}

export let P: Painter | null = null;
export let canvas: HTMLCanvasElement | null = null;
export let cannot = false; // this device can't paint
let page: Page | null = null;
let starting: object | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
export let from = 0; // which way the last page went: 1 it was further along the menu, -1 before, 0 there was none

const KEEP = 900; // the next page may still be on its way, ms

export function sit(stage: HTMLElement, who: Page) {
  clearTimeout(closing);
  const last = page, fresh = last !== who;
  if (cannot) {
    page = who;
    return;
  }
  if (fresh && canvas) {
    from = last ? Math.sign(last.where - who.where) : 0;
    if (last) slip(stage, last);
    last?.gone();
    canvas.classList.remove('in');
    canvas.width = canvas.width; // wiped
    canvas.style.height = ''; // each page says its own
  }
  page = who;
  if (canvas) {
    if (canvas.parentNode !== stage) stage.prepend(canvas);
    if (fresh && P) begin(who);
    else if (fresh && !starting) start(canvas);
    return;
  }
  from = 0;
  const mine = (canvas = Object.assign(document.createElement('canvas'), { className: 'table-paint' }));
  stage.prepend(mine);
  mine.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (canvas !== mine) return;
    // Paper until it can be painted again.
    P = null;
    mine.classList.remove('in');
    page?.lost();
    setTimeout(() => wait(mine), 5000);
  });
  mine.addEventListener('webglcontextrestored', () => canvas === mine && start(mine));
  start(mine);
}

function begin(who: Page) {
  const painter = P!;
  void painter.look(who.look).then((ok) => {
    if (page !== who || P !== painter) return;
    if (ok) who.ready();
    else if (canvas && !painter.gl.isContextLost()) giveUp(canvas);
  });
}
function start(mine: HTMLCanvasElement) {
  const run = (starting = {}), look = page!.look;
  void (async () => {
    // The words on the cards want their font, but not for long.
    const font = Promise.race([document.fonts?.load('700 40px Geologica') ?? null, new Promise((r) => setTimeout(r, 1500))]).catch(() => null);
    const [made] = await Promise.all([Painter.on(mine, look).catch(() => null), font]);
    if (starting === run) starting = null;
    if (canvas !== mine) return made?.free();
    if (!made) return mine.getContext('webgl2')?.isContextLost() ? undefined : giveUp(mine);
    P = made;
    if (page) begin(page);
  })();
}
// It isn't coming back: the flat picture then. Out of sight it's asked again once the page is seen,
// with a moment for the device to give it back.
function wait(mine: HTMLCanvasElement) {
  if (canvas !== mine || P || starting) return;
  if (document.hidden) document.addEventListener('visibilitychange', () => setTimeout(() => wait(mine), 1500), { once: true });
  else giveUp(mine);
}
function giveUp(mine: HTMLCanvasElement) {
  if (canvas !== mine) return;
  canvas = P = null;
  cannot = true;
  mine.remove();
  page?.cannot();
}

// The picture that was there, as a still that slips away. The words of the new page are over it, so
// it goes at once.
function slip(stage: HTMLElement, last: Page) {
  if (!P || !canvas || still() || document.hidden || !stage.animate || !canvas.classList.contains('in') || !last.draw()) return;
  const ghost = document.createElement('canvas'), g = ghost.getContext('2d'), w = canvas.width / 2, h = canvas.height / 2;
  if (!g || !w || !h) return;
  [ghost.width, ghost.height] = [w, h];
  g.drawImage(canvas, 0, 0, w, h);
  ghost.className = 'table-was';
  ghost.style.height = `${(stage.clientWidth * h) / w}px`;
  stage.append(ghost);
  // Faint from the start, and gone soon, so it's never read through.
  ghost.animate([{ opacity: 0.4 }, { opacity: 0, transform: `translateX(${from * 14}%)` }], { duration: 200, easing: 'cubic-bezier(.3,.3,.6,1)', fill: 'forwards' }).onfinish = () => ghost.remove();
}

// The page's first picture is drawn: it comes in from the side you're looking to.
export function arrive() {
  if (!canvas || canvas.classList.contains('in')) return;
  canvas.classList.add('in');
  if (from && !still()) canvas.animate?.([{ transform: `translateX(${-from * 7}%)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' });
}

// Off the page. Everything is given back, unless another page sits down first.
export function rise(who: Page) {
  if (page !== who) return;
  who.gone();
  page = null;
  canvas?.remove();
  clearTimeout(closing);
  closing = setTimeout(() => {
    if (page) return;
    const was = P;
    [P, canvas, starting] = [null, null, null];
    was?.free();
  }, KEEP);
}
