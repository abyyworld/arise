// The painted scene at the top of a page (List, Calendar and the others; Today has table.ts). The
// same room, hand and light as Today: a few painted layers behind the page's own words, and the
// paint lifts off to the pencil drawing, then to paper, as the page scrolls.
//
// To give a page a scene:
//  1. Its page wraps its words in `painted(name, words, label)` (scene-ui.js) and calls
//     `showScene(name, model)` each time it's drawn or what's in the picture changed.
//  2. A file here says what it is, as a `Scene`: the still life it's painted from (`look`, made of the
//     parts in shaders.ts and its own), where everything stands (`compose`, given the size and how
//     far down the words come), and how the eye moves as you scroll (`view`). See shelf.ts and road.ts.
//  3. Its name goes in SCENES in scene-ui.js, its height in styles/scene.css, and a flat picture in flat.ts.
//
// Everything else is done here: painting a step at a time once the words are on the page, painting
// again only what changed (a layer with the same `name`, `key` and place is kept), the light every
// half hour, the colours of the words over it, new sizes, and nothing drawn at rest. Drawing the
// page again keeps the picture. With less motion it's the finished picture, standing still.

import type { LayerSpec, Painted, Shown, Uniforms } from './engine';
import { clamp, DOTS, dress, hourNow, pageDark, pencil, smooth, steps, still, WIDE } from './hand';
import { isNight } from './light';
import { arrive, canvas, cannot, P, rise, sit } from './studio';

export interface Spec extends LayerSpec {
  key?: string; // what's in it, besides where it stands: painted again when it changes
  leaves?: readonly [number, number]; // from where to where on the way down its paint lifts off
  pencil?: readonly [number, number]; // and its drawing after it
  comes?: number; // when its paint goes on, 0 first to 1 last
  thin?: number; // how strong its drawing is, 1 as on Today's table
  bare?: boolean; // no paper under its drawing (the sky)
  next?: boolean; // the next thing to do: drawn in blue
  done?: boolean; // false: only drawn, not painted
  move?: (p: number, see: See) => Partial<Shown> & { there?: number; drawn?: number }; // it goes its own way; how much of it is there at all, and of its drawing
}
export type LayerOn = Spec & Painted;
export type Cam = readonly [number, number, number, number]; // height, distance, focal length, shift
export interface View {
  cam: readonly number[];
  x: number;
}
export type See = (x: number, y: number, z: number) => [number, number]; // a point of the painting (left to right -A to A, -1 to 1), on the screen now

// The size of the place, and where the words are in it, all in page pixels.
export interface At {
  W: number;
  H: number;
  A: number; // W / H
  unit: number; // page pixels in one half-height
  wide: boolean; // a laptop's page
  hour: number;
  night: boolean;
  words: number; // where the words end
  base: number; // the foot of the title's letters
  right: number; // where the title ends
  y: (px: number) => number; // from page pixels to half-heights
}
export interface Plan {
  env: Uniforms;
  cam: Cam;
  layers: Spec[];
}
export interface Scene<M = unknown> {
  look: string;
  where: number; // along the menu, Today is 0
  compose(at: At, model: M): Plan;
  view(p: number, cam: Cam): View;
  // For a picture that moves by itself too, or with a hand on it (land/ridges.ts):
  step?(dt: number, still: boolean): boolean; // one picture on; true while it's still moving
  painted?(): void; // what was asked for is on the page
  flat?(stage: HTMLElement): void; // its own flat picture, instead of one in flat.ts
}

interface Frame {
  at: At;
  of: string; // what it was painted for (`wanted`)
  px: number;
  plan: Plan;
  layers: LayerOn[];
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
const LOW = '(max-height: 480px)'; // no room for a picture (scene.css)
const low = () => !!window.matchMedia?.(LOW).matches;
const flat = () => cannot || still() || low();
const FOOT = 44; // how tall the ragged end of the picture is, px
const TRIP = 0.78; // of the scene's height: scrolled this far, it's all paper
const LEAST = 0.3; // and a page that scrolls less than this has no room for it: it stays the painting

let scene: Scene | null = null;
let model: unknown;
let F: Frame | null = null;
const amount = new Map<string, number>(); // how much of a thing is painted in
const met = new Set<Scene>(); // seen since Arise was opened
let laid = 1; // of the paint, as it goes on the first time
let p = 0; // 0 the painting, 1 the paper
let snap = true;
let job = 0;
let busy = ''; // what's being painted now, for

function measure(): At | null {
  const root = $('scene'), stage = $('sceneStage'), words = $('sceneWords');
  if (!root || !stage || !words) return null;
  const W = stage.clientWidth, H = stage.clientHeight, top = stage.getBoundingClientRect().top;
  if (!W || !H) return null;
  const hour = hourNow(), title = root.querySelector('[data-title]') ?? words, base = title.querySelector('.base') ?? title;
  const ends = document.createRange();
  ends.selectNodeContents(title);
  return { W, H, A: W / H, unit: H / 2, wide: window.innerWidth >= WIDE, hour, night: isNight(hour), words: words.getBoundingClientRect().bottom - top, base: base.getBoundingClientRect().bottom - top, right: Math.max(0, ...[...(ends.getClientRects?.() ?? [])].map((r) => r.right)), y: (px) => 1 - (2 * px) / H };
}

// ---------- painting

const same = (a: Spec, b: Spec) => a.name === b.name && a.key === b.key && String(a.put) === String(b.put) && String(a.rect) === String(b.rect);
let whole = false; // the picture being painted is a new one

// The size of its place and what's in it, as the page has them now.
const wanted = () => {
  const el = $('sceneStage');
  return el?.clientWidth && el.contains(canvas) ? `${el.clientWidth}x${el.clientHeight}|${JSON.stringify(model)}` : '';
};
// Paints again when that isn't what was painted. While the first picture is on its way it isn't
// stopped: it's looked at again once that one is there.
function follow() {
  const now = wanted(), had = busy || F?.of;
  if (F && now && now !== had) void paint(now.split('|', 1)[0] !== had!.split('|', 1)[0]);
}

async function paint(all: boolean): Promise<void> {
  const painter = P, at = measure();
  if (!painter || !scene || !at || low() || !painter.wear(scene.look)) return;
  const mine = ++job, old = F, of = (busy = wanted());
  whole = all = all || whole || !old;
  const plan = scene.compose(at, model), px = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(DOTS / (at.W * at.H)));
  const fresh: LayerOn[] = [], layers: LayerOn[] = [];
  for (const L of plan.layers) {
    const kept = all ? undefined : old!.layers.find((k) => same(k, L));
    const made = kept ? { ...kept, ...L } : await steps(painter, painter.layer(plan.env, L, at.unit, px), () => P === painter && mine === job);
    if (made && !kept) fresh.push(made);
    if (!made || mine !== job) {
      if (mine === job) busy = '';
      return fresh.forEach((x) => P === painter && painter.drop(x));
    }
    layers.push(made);
  }
  whole = false;
  busy = '';
  for (const L of old?.layers || []) if (!layers.some((k) => k.c === L.c)) painter.drop(L);
  F = { at, of, px, plan, layers };
  if (all && canvas) {
    [canvas.width, canvas.height] = [Math.round(at.W * px), Math.round(at.H * px)];
    canvas.style.height = `${at.H}px`;
  }
  // The first time it's drawn in pencil, then painted; after that it's there.
  if (!met.has(scene)) {
    met.add(scene);
    if (!still() && p < 0.2) laid = 0;
  }
  colours();
  render();
  arrive();
  scene.painted?.();
  performance.mark('scene'); // for measuring
  ask();
  follow(); // it may have changed since this one was begun
}

// ---------- showing it

// How far to scroll for the whole way from paint to paper, px. A short page goes as far as it can
// scroll, so it always ends on clean paper. 0: there's no room for it.
function trip(): number {
  const H = F?.at.H ?? $('scene')?.offsetHeight ?? 1, most = document.documentElement.scrollHeight - window.innerHeight - 1;
  return most < H * LEAST ? 0 : Math.min(most, F && apart() ? clamp(gone() / LAST, H * TRIP, H) : H * TRIP);
}
// Night over a light page (or the other way round): the words change colour with what's behind them,
// so both wait until the words have scrolled away (under the menu, on a laptop). 0 when the words
// are the same on both.
const LAST = 0.82; // of the way: the latest it can begin
const apart = () => F!.at.night !== pageDark();
const gone = () => F!.at.words - (F!.at.wide ? ($('tabs')?.offsetHeight ?? 0) : 0);
const waits = () => (F && apart() ? clamp(gone() / Math.max(1, trip()), 0.2, LAST) : 0);
const behind = () => {
  const w = waits();
  return low() || cannot || !F ? 0 : smooth(0, 0.7, laid) * (flat() ? 1 : 1 - (w ? smooth(w, w + 0.14, p) : smooth(0.12, 0.5, p)));
};
function colours() {
  const el = $('scene');
  if (el) dress(el, F ? F.at.night : isNight(hourNow()), behind());
}

function render(): void {
  if (!P || !F || !scene || !canvas || document.hidden) return;
  const { at, px, plan, layers } = F, k = flat() ? 0 : p, [cy, cz, f, sh] = plan.cam, v = scene.view(k, plan.cam), rgb = pencil(at.night, behind()), wait = waits();
  const see: See = (x, y, z) => {
    const D = cz - z, E = Math.max(0.05, v.cam[1] - z);
    return [(v.cam[2] * ((x * D) / f - v.x)) / at.A / E, (v.cam[2] * (((y - sh) * D) / f + cy - v.cam[0])) / E + v.cam[3]];
  };
  const show = layers.map((L): Shown => {
    const [a0, b0] = L.leaves ?? [0.3, 0.8], a = Math.max(a0, wait), b = Math.max(b0, wait ? Math.min(1, wait + 0.28) : 0), [c, d] = L.pencil ?? [0.72, 0.98], on = smooth(0, 1, clamp(laid * 1.6 - 0.6 * (L.comes ?? 0.5)));
    const line = 1 - smooth(c, d, k), { there = 1, drawn = 1, ...way } = L.move?.(k, see) ?? {};
    return { ...L, paint: Math.min(1 - smooth(a, b, k), on) * 1.02 * (amount.get(L.name) ?? 1) * there, ink: L.next ? rgb.blue : rgb.line, line: (L.thin ?? 1) * line * there * drawn, body: L.bare ? 0 : line * there, over: (L.over || 0) * (at.night ? 0.5 : 1), ...way };
  });
  P.show(plan.env, show, { ...v, foot: [FOOT, px] }, canvas.width, canvas.height, rgb.paper);
}

// ---------- moving

let raf = 0;
let last = 0;
export function ask() {
  if (raf || document.hidden || !$('scene')) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
// What a scene shows changed in itself (`step`): paint what that needs.
export const again = () => void (F && P && paint(false));
// Where a scene is on the page now; null when it isn't, or not painted yet.
export const shown = (who: Scene<never>) => (F && (scene as unknown) === who && $('scene') && !low() ? { at: F.at, p: flat() ? 0 : p } : null);
const target = () => {
  const all = flat() ? 0 : trip();
  return all ? clamp(window.scrollY / all) : 0;
};
function frame() {
  raf = 0;
  const stage = $('sceneStage');
  if (!stage) return;
  const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000 || 0.016), want = target(), was = p;
  last = now;
  p = snap || Math.abs(want - p) < 4e-4 ? want : p + (want - p) * (1 - Math.exp(-20 * dt));
  snap = false;
  let busy = p !== want;
  if (F && laid < 1) {
    laid = Math.min(1, laid + dt / 0.7);
    busy = true;
  }
  for (const L of F?.layers || []) {
    if (L.done === undefined) continue;
    const to = L.done ? 1 : 0, a = amount.get(L.name) ?? to;
    if (a !== to) busy = true;
    amount.set(L.name, clamp(a + Math.sign(to - a) * (dt / 0.5)));
  }
  if (F && scene?.step?.(dt, flat())) busy = true;
  if (p < 1 || was < 1) {
    stage.style.visibility = p >= 1 ? 'hidden' : '';
    colours();
    render();
  }
  if (busy) raf = requestAnimationFrame(frame);
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener('scroll', () => $('scene') && !flat() && target() !== p && ask(), { passive: true });
  let soon: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(soon);
    soon = setTimeout(follow, 160);
  };
  window.addEventListener('resize', later);
  // The words got longer or shorter.
  if (typeof ResizeObserver !== 'undefined') (watch = new ResizeObserver(later));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !$('scene')) return;
    tick();
    colours();
    render();
    ask();
  });
  setInterval(tick, 60_000);
  for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-color-scheme: dark)', LOW])
    try {
      window.matchMedia?.(q).addEventListener?.('change', () => {
        if (!$('scene')) return;
        snap = true;
        mode();
        if (!F && P) void paint(true);
        ask();
      });
    } catch {}
}
let watch: ResizeObserver | null = null;
// The hour moves on: new light every half hour.
function tick() {
  if (F && !document.hidden && $('scene') && Math.floor(F.at.hour * 2) !== Math.floor(hourNow() * 2)) void paint(true);
}

// ---------- on and off the page

const mode = () => {
  const el = $('scene');
  if (el) el.dataset.paint = cannot ? 'no' : flat() ? 'still' : 'live';
  const stage = $('sceneStage'), name = el?.dataset.scene ?? '';
  if (cannot) el?.classList.toggle('dark', pageDark());
  if (cannot && stage && scene?.flat) scene.flat(stage);
  else if (cannot && stage && !stage.firstChild) void import('./flat').then(({ FLAT }) => stage.isConnected && (stage.innerHTML = FLAT[name] ?? ''));
};

const PAGE = {
  look: '',
  where: 0,
  ready: () => void paint(true),
  draw() {
    render();
    return !!F && p < 0.6;
  },
  gone() {
    job++;
    if (P) for (const L of F?.layers || []) P.drop(L);
    [F, whole, busy] = [null, false, ''];
  },
  lost() {
    job++;
    [F, whole, busy] = [null, false, ''];
    colours();
  },
  cannot() {
    mode();
    colours();
  },
};
const pages = new Map<Scene, typeof PAGE>();
const pageOf = (s: Scene) => pages.get(s) ?? pages.set(s, { ...PAGE, look: s.look, where: s.where }).get(s)!;

// The page was drawn, or what's in its picture changed.
export function mount<M>(which: Scene<M>, now: M) {
  const stage = $('sceneStage'), next = which as Scene;
  if (!stage?.clientWidth) return; // nothing to draw on
  listen();
  sit(stage, pageOf(next)); // (what was there is drawn once more, as it leaves)
  if (scene !== next) [snap, laid] = [true, 1];
  [scene, model] = [next, now];
  watch?.disconnect();
  watch?.observe(stage);
  mode();
  colours();
  follow();
  if (F) stage.style.visibility = p >= 1 ? 'hidden' : '';
  ask();
}

// Another page is open that has no scene.
export function leave() {
  if (!scene || $('scene')) return;
  const was = pageOf(scene);
  cancelAnimationFrame(raf);
  [raf, scene, model, laid, p, snap] = [0, null, undefined, 1, 0, true];
  watch?.disconnect();
  rise(was);
}
