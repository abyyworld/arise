// The table on Today (docs/DESIGN.md): a painting of a table by a window at the real hour. What is
// done is painted in, what is left is a pencil drawing, the next thing is drawn in blue. Scrolling
// goes in through the window and lifts the paint off, and the same title, button and blue drawing
// are the top of the list on paper. Loaded by first-ui.js once the words are on the page, which
// draws the words, the list and the buttons; this only paints, and moves what's painted.
//
// Nothing is drawn at rest, while the tab is hidden, or after Today is left (everything is given
// back then). With less motion it's the finished picture with the list under it, standing still.
// Where the device can't paint, a flat picture (plain.ts).

import { currentLook, lessMotion, schemeOf } from '../look';
import { Painter, type Brush, type Layer, type LayerSpec, type Shown, type Uniforms } from './engine';
import { isNight, lampOn, lightAt } from './light';
import { OBJECT, sameSlots, seat, type Place, type Sitter, type Slots } from './objects';
import { plainPicture } from './plain';
import { moved, NOWHERE, whereTo } from './settle';

export interface Thing extends Sitter {
  title: string;
  hue: number;
  today: boolean; // may stand on the table; the others only have their drawing in the list
}
export interface Model {
  things: readonly Thing[];
  next: string | null; // the one drawn in blue
}

const WIDE = 960; // the same width at which the menu goes to the top (first.css)
const broad = (w: number, h: number) => w >= WIDE && w / h >= 1.15;
const DOTS = 5_200_000; // at most this many for the whole picture, so a big screen isn't kept busy
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixAll = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => mix(v, b[i], k));
export const still = () => lessMotion() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const hourNow = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

// ---------- colours

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const tones = (paper: string, line: string, blue: string, words: string, on: string) => ({ paper: hex(paper), line: hex(line), blue: hex(blue), words: hex(words), on: hex(on) });
// Of the drawing by day and by night: the same as the page's paper in styles/first.css.
const DAY = tones('#eef0ec', '#22343d', '#1c39e0', '#10222e', '#ffffff');
const NIGHT = tones('#151b21', '#dfe3dc', '#a3b3ff', '#f1f0e7', '#0d1330');
const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
const pageDark = () => schemeOf(currentLook()) === 'dark';

// ---------- the things, and how they're painted

const HALF_W: Record<number, number> = { 1: 0.24, 2: 0.2, 3: 0.25, 4: 0.15, 5: 0.2, 6: 0.13, 7: 0.2, 8: 0.17, 9: 0.17, 10: 0.1, 11: 0.16, 12: 0.13 };
const TOP: Record<number, number> = { 1: 0.27, 2: 0.37, 3: 0.62, 4: 0.15, 5: 0.17, 6: 0.24, 7: 0.13, 8: 0.22, 9: 0.22, 10: 0.24, 11: 0.38, 12: 0.14 };
const TURN: Record<number, number> = { 1: -0.42, 2: 0.2, 3: 0.3, 4: 0.3, 5: 0.35, 6: 0.4, 7: -0.35, 8: -0.12, 9: 0.22, 10: -0.25, 11: 0.3, 12: -0.3 };
const ALONE: Record<number, number> = { 1: 0.215, 3: 0.33, 5: 0.185, 6: 0.135, 7: 0.18, 9: 0.165, 10: 0.135, 11: 0.2, 12: 0.12, 13: 0.122 };
// Small brushes for small things.
const SMALL: readonly Brush[] = [[13, 2.2, 3.4, 0, 0.25], [6, 2.6, 3, 0.035, 0.2], [2.6, 2.8, 2.6, 0.07, 0.12]];
const BRUSH: Record<number, readonly Brush[]> = {
  1: [[20, 2.2, 3.2, 0, 0.2], [9, 2.8, 2.8, 0.035, 0.16], [3.6, 3, 2.4, 0.08, 0.1]],
  2: [[16, 2, 3.4, 0, 0.3], [7, 2.6, 2.8, 0.035, 0.25], [2.8, 2.6, 2.4, 0.07, 0.15]],
  3: [[13, 2, 3.4, 0, 0.4], [6, 2.6, 3, 0.04, 0.3], [2.6, 2.6, 2.4, 0.08, 0.2]],
  4: [[11, 1.9, 3.4, 0, 0.35], [5, 2.4, 2.8, 0.04, 0.25], [2.4, 2.4, 2.2, 0.08, 0.2]],
  5: [[8, 2, 3.6, 0, 0.3], [3.6, 2.4, 3, 0.04, 0.2]],
  8: [[22, 2.4, 3.6, 0, 0.2], [12, 3, 3, 0, 0.15]],
};

// ---------- one whole picture

interface Frame {
  W: number;
  H: number;
  px: number;
  unit: number; // page pixels in one half-height
  page: boolean; // laid out as on a laptop, with the words on the left
  wide: boolean; // and wide enough for the wide table (a tablet held upright isn't)
  night: boolean;
  half: number; // which half hour it's lit for
  env: Uniforms;
  cam: readonly [number, number, number, number];
  back: number; // where the wall stands
  edge: readonly number[];
  fan: number;
  layers: Layer[];
  sprites: Map<string, Layer>;
}

let canvas: HTMLCanvasElement | null = null;
let P: Painter | null = null;
let cannot = false; // this device can't paint
let starting: object | null = null; // the painter being made ready
let F: Frame | null = null;
let model: Model = { things: [], next: null };
let slots: Slots = {};
const amount = new Map<string, number>(); // how much of each thing is painted in, 0 to 1
let face: string | null = null; // just ticked: it keeps its place until its paint is dry
let laid = 1; // of the paint, as it goes on the first time
let arrived = false;
let p = 0; // how far in, 0 the painting to 1 the paper
let want = 0;
let trip = 1; // how much scrolling that is, px
let rest = -1; // standing at the painting (0) or on the paper (1), or neither yet
let snap = true;
let target: { id: string; w: number; h: number; tile: number[] } | null = null;

// A phone on its side has no room for a table: the words and the list, on paper (table.css).
const LOW = '(max-width: 959px) and (max-height: 480px) and (min-aspect-ratio: 3/2)';
const low = () => !!window.matchMedia?.(LOW).matches;
const flat = () => cannot || still() || low();
const byId = (id: string) => model.things.find((x) => x.id === id);
const keyOf = (x: Thing) => `${x.id}|${x.object}|${x.object === OBJECT.card ? x.title : ''}`;
const star = () => face || model.next;

// Where everything stands, for the size of the page and the place of its words.
function compose(): Frame | null {
  const holder = $('tableStage'), top = $('tableTop'), act = top?.querySelector('.first-do');
  if (!holder || !top || !act) return null;
  const W = holder.clientWidth, H = holder.clientHeight;
  if (!W || !H) return null;
  const hour = hourNow(), night = isNight(hour);
  const page = W >= WIDE, wide = broad(W, H), unit = H / 2, A = W / H, y = (v: number) => 1 - (2 * v) / H;
  const px = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(DOTS / (W * H)));
  const menu = $('tabs')?.offsetHeight ?? 0;
  const foot = window.innerHeight - (page ? 0 : menu + writeHeight());
  const below = act.getBoundingClientRect().bottom - top.getBoundingClientRect().top;
  let cy: number, cz: number, f: number, sh: number, win: [number, number, number, number];
  if (wide) {
    [cy, cz, f] = [1.02, 2.05, 3.1];
    sh = y(Math.max(foot * 0.655, Math.min(below + 14, foot * 0.76))) - ((0.03 - cy) * f) / (cz + 0.62);
    const k = Math.max(1, A / 1.6); // a wider page, a wider window: no words on the wall
    win = [-1.36 * k, Math.max(0.93, (A * (cz + 0.62)) / f - 0.45), 1.6 * k, -0.62]; // the curtain hangs at the edge of the page
  } else {
    [cy, cz] = [0.9, 2.3];
    const a = y(below + 8), b = y(foot - 74);
    f = clamp((a - b) / ((0.51 - cy) / 2.6 + cy / 2.0), 1.4, Math.max(1.4, ((A - 0.012) * 2.02) / 0.335));
    sh = b + (cy * f) / 2.0;
    if (((0.51 - cy) * f) / 2.6 + sh > a) sh = a - ((0.51 - cy) * f) / 2.6;
    win = [-1.4, (A * 0.835 * 2.92) / f + 0.06, 3.6, -0.62];
  }
  const sill = ((0.03 - cy) * f) / (cz + 0.62) + sh, room = y(below) - sill, lowMoon = !wide && room > 0.42;
  const lamp = lampOn(hour) ? [1.05, 0.62, 0.27].map((v) => v * (wide ? 1.05 : 0.72)) : [0, 0, 0];
  const env: Uniforms = {
    uCam: [cy, cz, f, sh],
    uWin: win,
    uAsp: A,
    uNight: night ? 1 : 0,
    uWide: wide ? 1 : 0,
    uHor: [sill, wide ? 1 : clamp(room / 0.38, 0.45, 1.05), ...(wide ? [0.12, y(250)] : lowMoon ? [0.02, sill + 0.33] : [A * 0.62, y((top.firstElementChild as HTMLElement).offsetTop + 14)])],
    uMoonR: wide ? 0.075 : lowMoon ? 0.06 : 0.045,
    uLamp: wide ? [-0.35, 0.8, 0.75, 1] : [-0.42, 0.72, 0.55, 1],
    uLampC: lamp,
    ...lightAt(hour),
  };
  return { W, H, px, unit, page, wide, night, half: Math.floor(hour * 2), env, cam: [cy, cz, f, sh], back: win[3], edge: wide ? [-1.3, y(menu + 26)] : [y(foot - 14), 3], fan: wide ? 1 : clamp(((A - 0.012) * 2.02) / f / 0.335, 1, 1.45), layers: [], sprites: new Map() };
}

type Spot = Place | 'jug' | 'lemons';
const spots = ({ W, H, wide, fan }: Frame): Record<Spot, readonly [number, number]> =>
  wide
    ? { front: [-0.03, 0], side: [0.46, 0.06], back: [Math.min(0.81, (W / H - 0.2) * 0.78), -0.36], near: [-0.52, -0.1], jug: [0.27, -0.36], lemons: [0.24, 0.22] }
    : { front: [-0.13 * fan, 0.13], side: [0.185 * fan, 0.3], back: [0.17 * fan, -0.42], near: [0.12, 0.47], jug: [-0.21 * fan, -0.32], lemons: [0.03, 0.46] };

function specs(fr: Frame, on: Slots): LayerSpec[] {
  const { wide, night, W, H, back } = fr, X = (W / H) * 1.1, S = wide ? 1.15 : 0.82, at = spots(fr), [cy, cz, f, sh] = fr.cam;
  const sill = (fr.env.uHor as readonly number[])[0], dim = night ? 0.45 : 1;
  const put: { name: string; o: number; at: number[]; x?: Thing }[] = [];
  const add = (name: string, o: number, s: Spot, x?: Thing) => put.push({ name, o, x, at: [at[s][0] - (!wide && s === 'side' && o === OBJECT.parcel ? 0.03 : 0), at[s][1], TURN[o] * (s === 'side' ? -0.8 : 1), o] });
  for (const s of Object.keys(on) as Place[]) {
    const x = byId(on[s] || '');
    if (x) add(keyOf(x), x.object, s, x);
  }
  add('jug', OBJECT.jug, 'jug');
  if (!on.near) add('lemons', OBJECT.lemons, 'lemons');
  put.sort((a, b) => a.at[1] - b.at[1]);
  const all = new Float32Array(24);
  put.slice(0, 6).forEach((t, i) => all.set(t.at, i * 4));
  fr.env.uAt = { arr: all };
  const big = (n: number, ...rest: number[]): Brush => [n * S, ...rest];
  const out: LayerSpec[] = [
    { name: 'sky', kind: 0, z: -60, res: 0.5, rect: [-X, sill - 0.1, X, 1.08], hatch: 0, rel: 0.1, cal: 0.35, under: true, hold: true, brush: [big(92, 2, 2.6, 0, 0.5), big(92, 2, 3.4, 0, 0.5), big(40, 2.4, 2.6, 0.05, 0.4), big(12, 2.2, 2.8, 0.12, 0.25), ...(night ? [big(4.5, 2, 2.6, 0.16, 0.2)] : [])] },
    { name: 'far', kind: 1, z: -40, res: 0.75, rect: [-X, sill - 0.12, X, sill + (wide ? 0.85 : 0.45)], hatch: 0.2, rel: 0.12, cal: 0.5, hold: true, brush: [big(26, 2.6, 2.8, 0, 0.3), big(9, 3, 2.4, 0.05, 0.3)] },
    { name: 'hill', kind: 2, z: -9, rect: [-X, sill - 0.1, X, sill + (wide ? 0.72 : 0.42)], hatch: 0.35, rel: 0.16, hold: true, brush: [big(24, 2.2, 3, 0, 0.5), big(9, 2.6, 2.6, 0.04, 0.35), big(3.4, 2.2, 2.4, 0.08, 0.2)] },
    { name: 'wall', kind: 3, z: back, rect: [-X, sill - 0.1, X, 1.08], hatch: 0.4, rel: 0.14, cal: 0.5, over: 0.2, hold: true, brush: [big(34, 2.8, 3, 0, 0.3), big(14, 3.6, 2.6, 0.035, 0.16), big(5, 4, 2.2, 0.09, 0.1)] },
    { name: 'table', kind: 4, z: 1000, rect: [-X, -1.05, X, sh - (cy * f) / (cz - back) + 0.005], hatch: 0.5, rel: 0.15, cal: 0.6, under: true, hold: true, brush: [big(46, 2.8, 2.4, 0, 0.35), big(46, 2.8, 3, 0, 0.35), big(18, 3.4, 2.6, 0.03, 0.2), big(6, 3.6, 2.6, 0.06, 0.1)] },
  ];
  for (const { name, o, at: where, x } of put) {
    const D = cz - where[1], cx = (where[0] * f) / D, k = (HALF_W[o] * f) / D, yy = (v: number) => ((v - cy) * f) / D + sh;
    out.push({ name, kind: 5, o, put: where, hue: x?.hue, note: o === OBJECT.card && x ? () => P!.words(card(x.title)) : undefined, rect: [cx - k, yy(0) - (0.19 * f) / 2.5, cx + k, yy(TOP[o]) + 0.02], z: where[1], hold: true, hatch: o === OBJECT.plant ? 0.35 : 0.9, rel: 0.18, over: o === OBJECT.card ? 0.85 : 0.42, brush: (BRUSH[o] || SMALL).map((b) => [(b[0] * S * f) / 2.6, ...b.slice(1)]) });
  }
  return out.map((L) => ({ ...L, edge: L.put ? null : fr.edge, hatch: (L.hatch ?? 0.9) * dim }));
}

// A thing on its own, for its box in the list. (A card's words are beside it already: a dab of paint.)
function spriteSpec(fr: Frame, x: Thing): [Uniforms, LayerSpec, number] {
  const o = x.object === OBJECT.card ? OBJECT.dab : x.object, r = ALONE[o] ?? 0.2;
  const env: Uniforms = { ...fr.env, ...lightAt(fr.night ? 10 : clamp(hourNow(), 8.5, 16.5)), uLampC: [0, 0, 0], uNight: 0 };
  if (fr.night) env.uSunC = (env.uSunC as readonly number[]).map((v) => v * 0.8);
  return [env, { name: x.id, kind: 5, o, put: [0, 0, TURN[o] ?? 0, o], hue: x.hue, solo: true, rect: [-r, -r, r, r], z: -1000, hold: true, hatch: 0.5, rel: 0.16, over: 0.3, brush: o === OBJECT.dab ? [[8, 3.2, 1.7, 0, 0.16]] : [[7, 2, 3.6, 0, 0.35], [3.4, 2.6, 3, 0.035, 0.25], [1.6, 2.6, 2.6, 0.07, 0.2]] }, (fr.page ? 31 : 27) / r];
}

// The person's own words on the card, as large as they fit.
function card(title: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 540;
  c.height = 400;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 540, 400);
  const words = title.trim().replace(/[.。]$/, '').split(/\s+/), rtl = /[\u0590-\u08ff]/.test(title), solid = /[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]/; // written without spaces
  const font = (s: number) => (g.font = `700 ${s}px Geologica, system-ui, sans-serif`);
  let size = 150, lines: string[] = [];
  g.textBaseline = 'middle';
  for (; ; size -= 6) {
    font(size);
    lines = [''];
    for (const w of words) {
      const t = `${lines.at(-1)} ${w}`.trim();
      const breaks = size <= 34 || solid.test(w);
      if (g.measureText(t).width <= 440 || (!lines.at(-1) && !breaks)) lines[lines.length - 1] = t;
      else if (g.measureText(w).width <= 440 || !breaks) lines.push(w);
      else for (const ch of [...` ${w}`]) (g.measureText(lines.at(-1) + ch).width <= 440 ? (lines[lines.length - 1] += ch) : lines.push(ch));
    }
    if (size <= 34 || (lines.length * size * 1.02 < 330 && lines.every((l) => g.measureText(l).width <= 440))) break;
  }
  lines = lines.slice(0, 9);
  g.fillStyle = '#fff';
  g.textAlign = rtl ? 'right' : 'left';
  g.direction = rtl ? 'rtl' : 'ltr';
  g.transform(1, 0, -0.14, 1, 28, 0);
  lines.forEach((l, i) => g.fillText(l.trim(), rtl ? 484 : 44, 200 + (i - (lines.length - 1) / 2) * size * 1.02));
  return c;
}

// ---------- painting, a step at a time

let job = 0;
let whole = false; // the picture being painted is a new one, not only a thing moved
const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));

// Takes the steps of one layer, only as many in a frame as the device keeps up with. Null when
// something newer began meanwhile.
let pace = 1;
async function steps(gen: Generator<void, Layer, void>, mine: number): Promise<Layer | null> {
  for (;;) {
    const gl = P?.gl;
    if (!gl || mine !== job) {
      gen.return(undefined as never);
      return null;
    }
    for (let i = 0; i < pace; i++) {
      const r = gen.next();
      if (r.done) return r.value;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now();
    gl.flush();
    do await nextFrame();
    while (mine === job && sync && !gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - from < 2000);
    gl.deleteSync(sync);
    if (gl.isContextLost()) return null;
    pace = performance.now() - from < 22 ? Math.min(6, pace + 1) : 1;
  }
}

async function paint(all: boolean): Promise<void> {
  if (!P) return;
  all = all || whole || !F;
  whole = all;
  const mine = ++job, painter = P, old = F;
  const fr = all ? compose() : { ...old!, env: { ...old!.env }, layers: [] as Layer[] };
  if (!fr) {
    whole = false;
    return;
  }
  const fresh: Layer[] = [];
  const give = () => fresh.forEach((L) => painter === P && painter.drop(L));
  for (const L of specs(fr, slots)) {
    const kept = !all && L.name !== 'table' ? old!.layers.find((k) => k.name === L.name && String(k.put) === String(L.put)) : undefined;
    const made = kept || (await steps(painter.layer(fr.env, L, fr.unit, fr.px), mine));
    if (!made || mine !== job) {
      if (made && !kept) fresh.push(made);
      return give();
    }
    if (!kept) fresh.push(made);
    fr.layers.push(made);
  }
  whole = false;
  for (const L of old?.layers || []) if (!fr.layers.includes(L)) painter.drop(L);
  if (all) {
    old?.sprites.forEach((L) => painter.drop(L));
    if (canvas) [canvas.width, canvas.height] = [Math.round(fr.W * fr.px), Math.round(fr.H * fr.px)];
  }
  F = fr;
  if (!arrived) {
    // It's drawn in pencil, then painted, once, as Arise opens.
    arrived = true;
    if (!still() && p < 0.1) {
      laid = 0;
      moves.set('lay', (dt) => (laid = Math.min(1, laid + dt / 1.15)) < 1);
    }
  }
  canvas?.classList.add('in');
  aim();
  drawAll();
  ask();
  await paintSprites(mine);
}

// The small drawings in the list, after the big picture.
async function paintSprites(mine = job): Promise<void> {
  for (const x of model.things) {
    if (!P || !F || mine !== job) return;
    if (F.sprites.has(keyOf(x))) continue;
    const fr = F, [env, spec, unit] = spriteSpec(fr, x);
    const made = await steps(P.layer(env, spec, unit, fr.px), mine);
    if (!made) return;
    if (F !== fr || fr.sprites.has(keyOf(x))) {
      P?.drop(made);
      continue;
    }
    fr.sprites.set(keyOf(x), made);
    drawOne(x);
    render();
  }
  if (!F || !P) return;
  const now = new Set(model.things.map(keyOf));
  for (const [k, L] of F.sprites)
    if (!now.has(k)) {
      P.drop(L);
      F.sprites.delete(k);
    }
}

// ---------- showing it

// Where the eye is at each point of the way in: through the window, onto the paper.
function view(fr: Frame, at: number) {
  const [cy, cz, f, sh] = fr.cam, D0 = cz - fr.back, D = D0 * (0.16 / D0) ** (at ** 2.3), k = smooth(0.38, 1, at);
  return { cam: [mix(cy, fr.wide ? 1.05 : 1, k), fr.back + D, f, mix(sh, 0, k)], x: mix(0, fr.wide ? -0.05 : -0.03, k), edge: [fr.edge[0], 9] };
}

// The next thing travels with you, from its place on the table to its place by the words.
function aim() {
  const big = $('tableBig'), act = $('tableTop')?.querySelector<HTMLElement>('.first-do'), id = star();
  target = null;
  if (!F || !big || !act || flat() || !id) return;
  const x = byId(id), L = x && F.layers.find((l) => l.name === keyOf(x));
  if (!L) return;
  const { W, H, unit, page: wide } = F;
  // On a phone it stands beside the last of the words: smaller where they come that far.
  const say = wide ? null : document.querySelector('#tableTop .table-now');
  if (say) {
    const range = document.createRange();
    range.selectNodeContents(say.lastElementChild!.firstChild ? say.lastElementChild! : say);
    big.style.height = [...range.getClientRects()].some((r) => r.right > W - big.offsetWidth - 8 && r.bottom > act.getBoundingClientRect().top - 50) ? '66px' : '';
  } else big.style.height = '';
  const rw = (L.rect[2] - L.rect[0]) * unit, rh = (L.rect[3] - L.rect[1]) * unit, bw = big.offsetWidth, bh = big.offsetHeight;
  const below = act.getBoundingClientRect().bottom - $('tableTop')!.getBoundingClientRect().top, topAt = wide ? below + 34 : below - bh + 8;
  big.style.top = `${topAt}px`;
  const k = Math.min(bw / rw, bh / rh), w = rw * k, h = rh * k, left = wide ? big.offsetLeft : big.offsetLeft + bw - w, top = topAt + (wide ? 0 : bh - h);
  target = { id, w, h, tile: [(left / W) * 2 - 1, 1 - ((top + h) / H) * 2, ((left + w) / W) * 2 - 1, 1 - (top / H) * 2] };
}

function onScreen(fr: Frame, L: Layer, v: ReturnType<typeof view>) {
  const [cy, cz, f, sh] = fr.cam, A = fr.W / fr.H;
  const q = (x: number, y: number) => {
    const D = cz - L.z, wx = (x * D) / f, wy = ((y - sh) * D) / f + cy, E = v.cam[1] - L.z;
    return [(v.cam[2] * (wx - v.x)) / A / E, (v.cam[2] * (wy - v.cam[0])) / E + v.cam[3]];
  };
  return [...q(L.rect[0], L.rect[1]), ...q(L.rect[2], L.rect[3])];
}

// How much of the sky is behind the words: over it they take its colours (pale at night), and on
// the paper the page's own.
const behind = () => (low() ? 0 : cannot ? 1 : F ? smooth(0, 1, clamp(laid * 1.45)) * (flat() ? 1 : 1 - smooth(0.03, 0.24, p)) : 0);
let worn = '';
function dress() {
  const top = $('tableTop');
  if (!top) return;
  const night = F ? F.night : isNight(hourNow()), dark = pageDark(), k = night === dark ? 0 : behind();
  const now = `${night}${dark}${k.toFixed(3)}`;
  if (now === worn && top.dataset.worn) return;
  worn = now;
  top.dataset.worn = '1';
  const a = dark ? NIGHT : DAY, b = night ? NIGHT : DAY;
  for (const [name, key] of [['--words', 'words'], ['--next', 'blue'], ['--on-next', 'on']] as const) {
    if (k < 0.004) top.style.removeProperty(name);
    else top.style.setProperty(name, css(key === 'on' ? (k > 0.5 ? b.on : a.on) : mixAll(a[key], b[key], k)));
  }
}
function pencil() {
  const a = pageDark() ? NIGHT : DAY, b = F!.night ? NIGHT : DAY, k = behind();
  return { paper: mixAll(a.paper, b.paper, k), line: mixAll(a.line, b.line, k), blue: mixAll(a.blue, b.blue, k) };
}

const LEAVES: Record<string, readonly [number, number]> = { sky: [0.03, 0.28], far: [0.05, 0.32], hill: [0.07, 0.35], wall: [0.2, 0.62], table: [0.26, 0.68], jug: [0.4, 0.8], lemons: [0.34, 0.7] };
const COMES: Record<string, number> = { sky: 0, far: 0.08, hill: 0.16, wall: 0.24, table: 0.3 };

function render() {
  if (!P || !F || !canvas || document.hidden) return;
  const fr = F, at = flat() ? 0 : p, v = view(fr, at), rgb = pencil(), show: (Shown & { last?: boolean })[] = [];
  const names = new Map(model.things.map((x) => [keyOf(x), x.id])), hero = target && fr.layers.find((L) => names.get(L.name) === target!.id), go = hero ? smooth(0.03, 0.46, at) : 0;
  for (const L of fr.layers) {
    if (L !== hero && at >= 0.985) continue;
    const id = names.get(L.name), out = L.name === 'sky' || L.name === 'far' || L.name === 'hill', [a, b] = LEAVES[L.name] || [0.42, 0.82];
    const drain = L === hero ? 1 : 1 - smooth(a, b, at), on = smooth(0, 1, clamp(laid * 1.45 - (COMES[L.name] ?? 0.42)));
    const M: Shown & { last?: boolean } = {
      ...L,
      paint: Math.min(drain, on) * 1.02 * (id === undefined ? 1 : (amount.get(id) ?? 1)),
      ink: id !== undefined && id === model.next ? rgb.blue : rgb.line,
      line: out ? (L.name === 'sky' ? 0.4 : 0.55) * (1 - smooth(0.16, 0.32, at)) : L.name === 'table' ? 1 - smooth(0.76, 0.94, at) : 1,
      body: L.name === 'sky' ? 0 : out ? 1 - smooth(0.08, 0.28, at) : 1,
      over: (L.over || 0) * (fr.night ? 0.5 : 1),
    };
    if (L === hero && go > 0) {
      const s = onScreen(fr, L, view(fr, Math.min(at, 0.3))), c = target!.tile;
      const mid = (i: number) => mix((s[i] + s[i + 2]) / 2, (c[i] + c[i + 2]) / 2, go), half = (i: number) => ((s[i + 2] - s[i]) / 2) * ((c[i + 2] - c[i]) / (s[i + 2] - s[i])) ** go;
      Object.assign(M, { z: -1000, tile: [mid(0) - half(0), mid(1) - half(1), mid(0) + half(0), mid(1) + half(1)], last: true, line: 1 + 0.5 * go });
    }
    show.push(M);
  }
  show.sort((x, y) => Number(!!x.last) - Number(!!y.last));
  P.show(fr.env, show, v, canvas.width, canvas.height, rgb.paper);
}

// One thing on a small canvas of the page: drawn here, then copied.
function copy(c: HTMLCanvasElement, L: Layer, x: Thing, w: number, h: number) {
  const g = c.getContext('2d');
  if (!g || !P || !F || !canvas) return;
  if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
  const dark = pageDark() ? NIGHT : DAY, dab = L.o === OBJECT.dab;
  P.show(F.env, [{ ...L, z: -1000, body: dab ? 0 : 1, paint: (amount.get(x.id) ?? 0) * 1.02, line: dab ? 0 : L.solo ? 1 : 1.5, ink: x.id === model.next ? dark.blue : dark.line, tile: [-1, -1, -1 + (2 * w) / canvas.width, -1 + (2 * h) / canvas.height] }], { cam: F.cam, x: 0, edge: [-9, 9] }, canvas.width, canvas.height, dark.paper);
  g.clearRect(0, 0, w, h);
  g.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
}
function drawOne(x: Thing) {
  if (!F) return;
  const L = F.sprites.get(keyOf(x));
  if (L) for (const c of document.querySelectorAll<HTMLCanvasElement>('#tableList canvas[data-thing]')) if (c.dataset.thing === x.id) copy(c, L, x, L.w, L.h);
  const big = $<HTMLCanvasElement>('tableBig'), of = target?.id === x.id && F.layers.find((l) => l.name === keyOf(x));
  if (big && of) copy(big, of, x, Math.round(target!.w * F.px), Math.round(target!.h * F.px));
}
function drawAll() {
  model.things.forEach(drawOne);
  render();
}

// The page around the picture: the list comes up under it, and at the end the picture itself is
// put away and only paper is left.
function place() {
  const list = $('tableList'), stage = $('tableStage'), big = $('tableBig'), root = $('first');
  if (!list || !stage || !big || !root) return;
  dress();
  if (flat()) return;
  const at = p > 0.999 ? 1 : 0;
  if (at !== rest) {
    rest = at;
    big.style.visibility = at && target ? 'visible' : '';
    stage.style.visibility = at ? 'hidden' : '';
    document.body.classList.toggle('at-table', !at);
  }
  // Not to be pressed through the picture, but the keyboard and a screen reader still find it (the
  // page goes there with them, in listen).
  list.style.pointerEvents = p < 0.5 ? 'none' : '';
  root.style.setProperty('--fade', String(1 - smooth(0.2, 0.36, p)));
  root.classList.toggle('on-paper', p >= 0.36);
  list.style.opacity = String(smooth(0.03, 0.16, p));
  const s = mix(0.74, 1, smooth(0.05, 1, p) ** 0.8);
  list.style.transform = at ? 'none' : `translate3d(0,${(1 - s) * 40}px,0) scale(${s})`;
}

// How tall everything is, so the picture stays put for the whole way in and what comes after the
// list follows it closely.
function measure() {
  const app = $('app'), list = $('tableList'), stage = $('tableStage'), top = $('tableTop');
  if (!app || !list || !stage || !top) return;
  const say = (k: string, v: string) => app.style.getPropertyValue(k) !== v && (v ? app.style.setProperty(k, v) : app.style.removeProperty(k));
  if (flat()) {
    for (const k of ['--first-h', '--tall', '--under', '--rest', '--list-top']) say(k, '');
    want = 0;
    return;
  }
  const wide = stage.clientWidth >= WIDE, vh = stage.clientHeight, act = top.querySelector('.first-do')!;
  const below = act.getBoundingClientRect().bottom - top.getBoundingClientRect().top;
  say('--list-top', `${Math.round(wide ? (top.firstElementChild as HTMLElement).offsetTop : below)}px`);
  trip = Math.max(1, Math.round(vh * (wide ? 0.95 : 0.85)));
  const full = Math.max(list.offsetHeight, wide && target ? below + 34 + target.h : below + 24), h = Math.max(full, vh);
  say('--first-h', `${Math.round(trip + h)}px`);
  say('--tall', `${Math.round(h)}px`);
  say('--under', `${Math.round(full - h)}px`);
  say('--rest', `${Math.round(h - list.offsetHeight)}px`); // a short list leaves with the words, not after them
  want = clamp(window.scrollY / trip);
}

// ---------- moving

let raf = 0;
let last = 0;
const moves = new Map<string, (dt: number) => boolean>(); // small things under way: true while they go on
function ask() {
  if (raf || document.hidden || !$('first')) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function frame(now: number) {
  raf = 0;
  if (!$('first')) return;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  if (snap) {
    snap = false;
    want = flat() ? 0 : clamp(window.scrollY / trip);
    p = want;
    [seen, way, fromList] = [window.scrollY, NOWHERE, false];
  }
  const d = want - p;
  p = Math.abs(d) < 4e-4 ? want : p + d * (1 - Math.exp(-18 * dt));
  let busy = p !== want;
  for (const [k, fn] of moves) {
    if (fn(dt)) busy = true;
    else moves.delete(k);
  }
  place();
  render();
  if (busy) ask();
}

// Let go part of the way and it finishes the trip for you, the way you were going: on to the list,
// or back to the picture (settle.ts). The finger always wins: any touch, wheel or key stops it.
let trek = 0;
let idle: ReturnType<typeof setTimeout> | undefined;
let touching = false;
let seen = 0; // where the page was, to tell which way it's moved
let way = NOWHERE;
let fromList = false; // it came up past the top of the list
function stop() {
  cancelAnimationFrame(trek);
  trek = 0;
  clearTimeout(idle);
}
// Moved by the page itself, not by the person.
function go(y: number) {
  window.scrollTo(0, y);
  seen = window.scrollY;
}
function travel(y: number, ms: number, done?: () => void) {
  stop();
  const from = window.scrollY, t0 = performance.now();
  const step = (n: number) => {
    const k = clamp((n - t0) / ms), long = ms >= 1000;
    const e = long ? (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) : 1 - (1 - k) ** 3;
    go(mix(from, y, e));
    trek = k < 1 ? requestAnimationFrame(step) : 0;
    if (k >= 1) done?.();
  };
  trek = requestAnimationFrame(step);
}
function settle() {
  clearTimeout(idle);
  if (flat() || touching || trek) return;
  idle = setTimeout(() => {
    if (touching || trek || !$('first')) return;
    const y = window.scrollY, to = whereTo(y, trip, way.gone, fromList);
    fromList = false;
    if (to !== null) travel(to, 420 + 420 * Math.abs(to - y) / trip);
    else if ((y <= 1 && way.gone < 0) || (y >= trip - 1 && way.gone > 0)) way = NOWHERE; // there
  }, 130);
}

export const onPaper = () => !flat() && p > 0.5;
// To the list on the paper, or back up to the picture.
export function goTo(where: 'list' | 'top') {
  const list = $('tableList');
  if (!list) return;
  const there = () => where === 'list' && list.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  if (flat()) {
    window.scrollTo(0, where === 'list' ? list.getBoundingClientRect().top + window.scrollY - 90 : 0);
    there();
  } else {
    way = { gone: where === 'list' ? 1 : -1, back: 0 };
    travel(where === 'list' ? trip : 0, 1150, there);
  }
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  const here = () => !!$('first') && document.body.dataset.view === 'today';
  window.addEventListener('scroll', () => {
    if (!here() || flat()) return;
    const y = window.scrollY;
    if (y > trip + 1) way = NOWHERE;
    else way = moved(way, y - Math.min(seen, trip));
    if (seen > trip + 1 && y < trip) fromList = true;
    seen = y;
    want = clamp(y / trip);
    if (want !== p) ask();
    settle();
  }, { passive: true });
  // Stopped by hand, and then nothing came of it: it goes on.
  const hold = () => {
    stop();
    if (here()) settle();
  };
  window.addEventListener('wheel', hold, { passive: true });
  window.addEventListener('pointerdown', stop, { passive: true });
  window.addEventListener('pointerup', () => here() && settle(), { passive: true });
  window.addEventListener('touchstart', () => {
    touching = true;
    stop();
  }, { passive: true });
  for (const e of ['touchend', 'touchcancel'] as const)
    window.addEventListener(e, (ev) => {
      touching = ev.touches.length > 0;
      if (here()) settle();
    }, { passive: true });
  window.addEventListener('keydown', (e) => /Arrow|Page|Home|End|^ $/.test(e.key) && hold());
  // The keyboard goes into the list: the page goes with it.
  document.addEventListener('focusin', (e) => {
    if (here() && !flat() && !touching && want < 0.99 && (e.target as HTMLElement).closest?.('#tableList')) {
      stop();
      go(trip);
      way = NOWHERE;
    }
  });
  let soon: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener('resize', () => {
    clearTimeout(soon);
    soon = setTimeout(() => here() && resized(), 180);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !here()) return;
    tick();
    drawAll();
    ask();
  });
  for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-color-scheme: dark)'])
    try {
      window.matchMedia?.(q).addEventListener?.('change', () => {
        if (!here()) return;
        settled();
        worn = '';
        drawAll();
        ask();
      });
    } catch {}
}

// ---------- on and off the page

const writeHeight = () => ($('captureCard')?.classList.contains('open') ? 54 : ($('captureCard')?.offsetHeight ?? 54));
let size = '';
function resized() {
  const stage = $('tableStage');
  if (!stage) return;
  if ((document.body.dataset.table === 'live') === flat()) [snap, worn] = [true, settled() ?? ''];
  const now = `${stage.clientWidth}x${stage.clientHeight}`;
  // A phone's keyboard coming up isn't a new size of page.
  if (document.activeElement?.closest?.('.capture') && now.startsWith(`${stage.clientWidth}x`) && size.startsWith(`${stage.clientWidth}x`)) return;
  measure();
  if (now !== size) {
    size = now;
    if (!face) slots = seat(slots, model.things.filter((x) => x.today), model.next, seats());
    void paint(true);
  }
  aim();
  place();
  ask();
}

// How the page is laid out: `live` (it scrolls in), `flat` (the picture, then the list) or `plain`
// (a flat picture without a graphics chip).
function settled() {
  const mode = cannot ? 'plain' : flat() ? 'flat' : 'live', body = document.body, list = $('tableList'), stage = $('tableStage');
  body.dataset.table = mode;
  if (mode !== 'live') {
    body.classList.remove('at-table');
    for (const el of [list, stage]) el?.removeAttribute('style');
    const big = $('tableBig');
    if (big) big.style.visibility = '';
    $('first')?.classList.remove('on-paper');
    $('first')?.style.removeProperty('--fade');
    p = want = 0;
  }
  if (cannot && stage && !stage.querySelector('svg')) stage.innerHTML = plainPicture();
  if (cannot) stage?.classList.toggle('night', isNight(hourNow()));
  rest = -1;
  measure();
}

function begin() {
  if (P || cannot || starting) return;
  const mine = (canvas = Object.assign(document.createElement('canvas'), { className: 'table-paint' }));
  $('tableStage')?.replaceChildren(mine);
  mine.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (canvas !== mine) return;
    // The device took it back: paper until it can be painted again.
    job++;
    [P, F, whole] = [null, null, false];
    mine.classList.remove('in');
    dress();
    setTimeout(() => {
      if (canvas === mine && !P && !starting && !document.hidden) give(mine);
    }, 5000);
  });
  mine.addEventListener('webglcontextrestored', () => canvas === mine && start(mine));
  start(mine);
}
function give(mine: HTMLCanvasElement) {
  if (canvas !== mine) return;
  canvas = null;
  cannot = true;
  mine.remove();
  settled();
  place();
}
function start(mine: HTMLCanvasElement) {
  const run = (starting = {});
  void (async () => {
    // The words on the cards want their font, but not for long.
    const font = Promise.race([document.fonts?.load('700 40px Geologica') ?? null, new Promise((r) => setTimeout(r, 1500))]).catch(() => null);
    const [made] = await Promise.all([Painter.on(mine).catch(() => null), font]);
    if (starting === run) starting = null;
    if (canvas !== mine) return made?.free();
    if (!made) return mine.getContext('webgl2')?.isContextLost() ? undefined : give(mine);
    P = made;
    void paint(true);
  })();
}

function take(next: Model) {
  const was = model;
  model = next;
  $('tableStage')?.classList.toggle('free', !next.next); // (plain.ts: nothing left to draw in blue)
  const live = !flat() && !document.hidden && !!F;
  for (const x of next.things) {
    const to = x.done ? 1 : 0;
    if (!amount.has(x.id) || !live) amount.set(x.id, to);
    else if (amount.get(x.id) !== to)
      moves.set(x.id, (dt) => {
        const thing = byId(x.id), a = amount.get(x.id) ?? to, b = clamp(a + (to > a ? 1 : -1) * (dt / 0.5));
        amount.set(x.id, b);
        if (thing) drawOne(thing);
        return b !== to;
      });
  }
  // Ticked: it stays where it is until its paint is on, then the next one takes its place.
  const ticked = live && was.next && was.next !== next.next && byId(was.next)?.done ? was.next : null;
  if (ticked) {
    face = ticked;
    clearTimeout(dry);
    dry = setTimeout(() => {
      face = null;
      sitDown();
    }, 900);
  }
  if (!face) sitDown();
}
let dry: ReturnType<typeof setTimeout> | undefined;
// A phone's table has room for three, so nothing stands in front of another's words.
const seats = () => {
  const el = $('tableStage');
  return el && broad(el.clientWidth, el.clientHeight || 1) ? 4 : 3;
};
function sitDown() {
  const today = model.things.filter((x) => x.today), now = seat(slots, today, model.next, seats());
  // A title changed here or on another device: its card is written again.
  const stale = F && Object.values(now).some((id) => id && !F!.layers.some((L) => L.name === keyOf(byId(id)!)));
  if (!sameSlots(slots, now) || stale) {
    slots = now;
    if (F || whole) void paint(false);
  } else if (F) void paintSprites();
  aim();
  measure();
  rest = -1;
  if (F) drawAll();
  ask();
}

// Today was drawn: the picture goes back into its place, or is begun.
export function mount(next: Model) {
  listen();
  const stage = $('tableStage');
  if (!stage?.clientWidth) return; // nothing to draw on
  const fresh = document.body.dataset.tableOn !== '1';
  document.body.dataset.tableOn = '1';
  if (fresh) [snap, slots, face] = [true, {}, null];
  size = `${stage.clientWidth}x${stage.clientHeight}`;
  if (canvas) stage.replaceChildren(canvas);
  worn = '';
  settled();
  take(next);
  begin();
  if (!snap) place();
  ask();
}
export function update(next: Model) {
  if (!$('tableStage')?.clientWidth || document.body.dataset.tableOn !== '1') return;
  take(next);
}
// The hour moves on: new light every half hour.
export function tick() {
  if (F && !document.hidden && F.half !== Math.floor(hourNow() * 2)) void paint(true);
  else if (cannot) $('tableStage')?.classList.toggle('night', isNight(hourNow()));
}

// Off the page: everything is given back.
export function leave() {
  if (document.body.dataset.tableOn !== '1') return;
  delete document.body.dataset.tableOn;
  document.body.classList.remove('at-table');
  job++;
  stop();
  cancelAnimationFrame(raf);
  clearTimeout(dry);
  moves.clear();
  const was = P, old = canvas;
  [P, F, canvas, raf, whole, face, starting, target, laid, p, want, rest] = [null, null, null, 0, false, null, null, null, 1, 0, 0, -1];
  old?.remove();
  was?.free();
}
