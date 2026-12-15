// The land behind the top of Today: one canvas, kept while the page around it is drawn again and
// again. Live where the device can (scene.ts): the ridges of the last two weeks come up when Arise
// opens, the view leans with the pointer, and flies back from day to day. Everywhere else, and
// with less motion, it's the same land standing still. It rests when nobody is touching it, so it
// doesn't use the battery. Nothing is saved: it's worked out again each time Arise opens.

import * as S from '../store';
import * as L from '../life/log';
import { ownSpans, spansOf, type Span } from '../life/signals';
import { hasLifeStore } from '../life/store-port';
import { lessMotion } from '../look';
import { HALF, NEAR, type Land, type LandInput, type LightName } from './draw';
import { DAYS, daysWithSome, hoursFrom } from './hours';
import { LandScene, litOf, type View } from './scene';
import type { Terrain, TerrainInput } from './terrain';

const MIN = 60_000;
const SHARP = 3_400_000; // at most this many dots, so an older phone isn't kept busy

// ---------- what happened, hour by hour

// The two weeks that end on a day, by that day: today's for Today, any for Days.
interface Weeks {
  spans: Span[];
  readAt: number;
  reading: Promise<void> | null;
}
const weeks = new Map<string, Weeks>();
const todayOf = (now: number) => S.keyOf(new Date(now));
const startsOf = (end: string) => Array.from({ length: DAYS }, (_, i) => S.parseKey(S.addDays(end, i - DAYS + 1)).getTime());

async function readLog(end: string, now: number) {
  let w = weeks.get(end);
  if (!w) {
    if (weeks.size > 8) weeks.clear();
    weeks.set(end, (w = { spans: [], readAt: 0, reading: null }));
  }
  if (!hasLifeStore() || now - w.readAt < 10 * MIN) return;
  const mine = w;
  mine.reading ||= (async () => {
    try {
      const from = startsOf(end)[0], to = Math.min(now, S.parseKey(S.addDays(end, 1)).getTime());
      const list = await L.eventsBetween(from, to, { kinds: ['app', 'visit', 'search', 'message', 'call', 'steps', 'trip', 'workout', 'play', 'watch', 'place'], limit: 30_000, newest: true });
      mine.spans = list.flatMap(spansOf);
      mine.readAt = now;
    } catch {
    } finally {
      mine.reading = null;
    }
  })();
  return mine.reading;
}

export const hoursOf = (end: string, now = Date.now()) => hoursFrom([...(weeks.get(end)?.spans ?? []), ...ownSpans(S.state)], startsOf(end), now);
export const hoursNow = (now = Date.now()) => hoursOf(todayOf(now), now);
export const hourOf = (t: number) => {
  const d = new Date(t);
  return d.getHours() + d.getMinutes() / 60;
};
export const lightAt = (hour: number, dark: boolean): LightName => (dark ? 'night' : hour < 11 ? 'dawn' : hour < 16 ? 'noon' : 'late');

// What the picture says, for someone who can't see it.
export function landWords(hours: readonly number[]): string {
  const some = daysWithSome(hours);
  if (!some) return 'Your last two weeks, as hills. Nothing in them yet.';
  const today = hours.slice(-24), top = today.indexOf(Math.max(...today)), hh = `${String(top).padStart(2, '0')}:00`;
  return `Your last two weeks, as hills: one ridge a day, higher where more happened. ${some} of ${DAYS} days have something in them.${today.some((v) => v > 0) ? ` Your busiest hour today was around ${hh}.` : ''}`;
}

// ---------- the picture

export interface Scene {
  width: number; // of the slot, in page pixels
  height: number;
  from: number; // the hours across the nearest ridge
  to: number;
  live: boolean;
  fresh: boolean; // just come up, or just flown to: what stands on the ridge arrives too
  horizon: number;
  day: number; // which ridge is nearest, in days back from the last one
  end: string; // that last day
  crest: (hour: number, day?: number) => number; // how far down that day's ridge is there
}
export interface LandOptions {
  dark: boolean;
  horizon?: number; // how far down the eye's height is, 0 to 1
  end?: string; // the last day of its two weeks (today when not said)
  onScene: (s: Scene) => void;
  onMove?: (transform: string) => void; // the view moved: what stands on the ridge moves with it
}

const LIVE = 2_100_000; // dots, while it moves
const RISE = 1500; // ms, all the ridges, the oldest first
const FAR_VIEW = { phone: 0.54, laptop: 0.5 };
let canvas: HTMLCanvasElement | null = null;
let live: LandScene | null = null;
let noLive = false;
let options: LandOptions | null = null;
let scene: Scene | null = null;
let drawn = ''; // what the canvas shows
let wanted = '';
let worker: Worker | null | undefined;
let id = 0;
const waiting = new Map<number, (made: unknown) => void>();

function ask<T>(what: { still: LandInput } | { terrain: TerrainInput }): Promise<T | null> {
  if (worker === undefined) {
    try {
      worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      worker = null;
    }
    if (worker) {
      worker.onmessage = ({ data }: MessageEvent<{ id: number; made: unknown }>) => {
        waiting.get(data.id)?.(data.made);
        waiting.delete(data.id);
      };
      worker.onerror = () => stop();
    }
  }
  const w = worker;
  if (!w) return Promise.resolve(null);
  return new Promise((done) => {
    waiting.set(++id, (made) => done(made as T | null));
    w.postMessage({ id, ...what });
  });
}

// A newer picture is wanted: what's being worked out is thrown away.
function stop() {
  worker?.terminate();
  worker = undefined;
  for (const done of waiting.values()) done(null);
  waiting.clear();
}

export const still = () => lessMotion() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- moving

const view: View = { day: 0, rise: 0, x: 0, y: 0, push: 0, light: litOf('dawn'), horizon: 0.5, time: 0, snow: 0 };
const aim = { day: 0, x: 0, y: 0, push: 0, light: litOf('dawn') };
let shown = ''; // the last day of the weeks on show
let risen = 0; // when the ridges began to come up
let told = false; // the page knows they're up
let speed = 0; // of the flight, days a second
let flying = false;
let lit = false;
let frame = 0;
let last = 0;
let touched = 0; // the last time they moved or flew: the snow falls a little longer, then rests
let slow = 0;
let best = 40; // ms between two pictures
const REST = 12_000;

function tick(now: number) {
  frame = 0;
  // Nobody can see it: it stops until the page comes back to it.
  if (!live || !options || document.hidden || !canvas?.isConnected || window.scrollY > live.height) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60, calm = still();
  const gap = last ? now - last : 16;
  last = now;
  const ease = (k: 'x' | 'y' | 'push', rate: number) => {
    const d = aim[k] - view[k];
    view[k] = calm || Math.abs(d) < 1e-4 ? aim[k] : view[k] + d * (1 - Math.exp(-rate * dt));
    return view[k] !== aim[k];
  };
  // From day to day with a soft start and a soft stop, from wherever it is now.
  if (calm) [view.day, speed] = [aim.day, 0];
  else {
    speed += (15 * (aim.day - view.day) - 7.75 * speed) * dt;
    view.day += speed * dt;
    if (Math.abs(aim.day - view.day) < 1e-3 && Math.abs(speed) < 1e-2) [view.day, speed] = [aim.day, 0];
  }
  let moving = view.day !== aim.day;
  moving = ease('x', 4) || moving;
  moving = ease('y', 4) || moving;
  moving = ease('push', 9) || moving;
  for (const k of Object.keys(view.light))
    view.light[k].forEach((v, i) => {
      const d = aim.light[k][i] - v;
      view.light[k][i] = calm || Math.abs(d) < 1e-3 ? aim.light[k][i] : v + d * (1 - Math.exp(-1.9 * dt));
      if (view.light[k][i] !== aim.light[k][i]) moving = true;
    });
  risen ||= now;
  view.rise = calm ? 1 : Math.min(1, (now - risen) / RISE);
  if (view.rise < 1) moving = true;
  if (moving) touched = Math.max(touched, now - REST + 2500);
  const snowing = !calm && now - touched < REST;
  view.snow += ((snowing ? 1 : 0) - view.snow) * (calm ? 1 : 1 - Math.exp(-1.2 * dt));
  if (!calm) view.time += dt * Math.min(1, view.snow * 1.5);
  live.draw(view);
  // An older device: fewer dots before fewer pictures a second. (Low power mode holds every page at
  // 30 a second, which isn't slow: it's judged against the best this screen has done.)
  if (gap > 5) best = Math.min(best, gap);
  slow = gap > Math.max(24, best * 1.4) && gap < 200 ? slow + 1 : Math.max(0, slow - 0.25);
  if (slow > 14 && live.scale > 0.8) {
    live.resize(live.width, live.height, Math.max(0.8, live.scale * 0.8));
    slow = 0;
  }
  const { width: w, height: h } = live, near = NEAR / (NEAR - view.push), fy = Math.max((w * 0.5 * NEAR) / HALF, h * 0.62);
  options.onMove?.(`translate(${((-view.x / NEAR) * ((w * 0.5 * NEAR) / HALF)).toFixed(2)}px,${((view.y / NEAR) * fy).toFixed(2)}px) scale(${near.toFixed(4)})`);
  if (flying && Number.isInteger(aim.day) && Math.abs(aim.day - view.day) < 0.02) {
    flying = false;
    if (told) tell(true);
  }
  if (!told && view.rise >= 0.86) {
    told = true;
    tell(true);
  }
  if (moving || view.snow > 0.01) frame = requestAnimationFrame(tick);
  else last = 0;
}
export function wake(touch = false) {
  if (touch) touched = performance.now();
  if (!live || frame) return;
  last = 0;
  frame = requestAnimationFrame(tick);
}

// The pointer, from -1 to 1 each way, and how far the page has been scrolled past it, 0 to 1.
export function lean(x: number, y: number) {
  if (still()) return;
  aim.x = x * 0.05;
  aim.y = y * -0.022;
  wake(true);
}
export function pushIn(part: number) {
  aim.push = still() ? 0 : part * 0.42;
  wake();
}
// Stand before the ridge of `day` days ago (parts of a day while it's being dragged).
export function flyTo(day: number) {
  aim.day = Math.max(0, Math.min(DAYS - 1, day));
  if (!live) return;
  flying = true;
  wake(true);
}
export const isLive = () => !!live;
// Which day's ridge is there on the page (from the slot's top left), or null for the sky.
export const dayAt = (x: number, y: number): number | null => live?.dayAt(x, y, view) ?? null;

function tell(fresh = false) {
  if (scene && options && !flying) options.onScene({ ...scene, fresh, day: Math.round(aim.day) });
}

// ---------- putting it on the page

async function showLive(slot: HTMLElement, end: string, input: TerrainInput & { light: LightName; horizon: number }): Promise<boolean> {
  if (noLive) return false;
  const w = slot.clientWidth, h = slot.clientHeight;
  if (!live) {
    const c = Object.assign(document.createElement('canvas'), { className: 'land' });
    try {
      live = new LandScene(c, w < 700);
    } catch {
      noLive = true;
      return false;
    }
    canvas?.remove();
    canvas = c;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      noLive = true;
      live = null;
      canvas?.remove();
      canvas = null;
      scene = null;
      drawn = wanted = '';
      if (slot.isConnected && options) void showLand(slot, options);
    });
  }
  const scene3 = live;
  if (canvas && canvas.parentElement !== slot) slot.append(canvas);
  if (canvas?.width === 300 || scene3.width !== w || scene3.height !== h) scene3.resize(w, h, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(LIVE / (w * h))));
  const { light, horizon, ...land } = input;
  aim.light = litOf(light);
  view.horizon = horizon;
  if (!lit) {
    // The day begins a little before it is: the sun comes up with the ridges.
    lit = true;
    view.light = litOf(light);
    view.light.sun = view.light.sun.map((v) => v * 0.25);
    view.light.lamp[1] *= 0.35;
  }
  const put = () => {
    scene = { width: w, height: h, from: land.from, to: land.to, live: true, fresh: false, horizon, day: 0, end, crest: (hour, day = 0) => scene3.crest(day, (hour - land.from) / (land.to - land.from), horizon) };
    canvas?.classList.add('in');
    if (told) tell();
    wake();
  };
  const key = JSON.stringify(land);
  if (key === drawn) {
    put();
    return true;
  }
  if (key === wanted) return true;
  wanted = key;
  if (waiting.size) stop();
  const made = await ask<Terrain>({ terrain: land });
  if (!made || wanted !== key || !live) return true;
  live.setTerrain(made);
  drawn = key;
  if (shown && shown !== end) {
    // Other weeks: their ridges come up too, with the view already where it should be.
    [view.day, speed, flying, risen, told] = [aim.day, 0, false, 0, false];
    view.rise = 0;
  }
  shown = end;
  if (still()) told = true;
  put();
  return true;
}

function paint(land: Land, end: string, horizon: number, w: number, h: number, from: number, to: number) {
  canvas ||= Object.assign(document.createElement('canvas'), { className: 'land' });
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = land.width;
  canvas.height = land.height;
  ctx.putImageData(new ImageData(land.pixels as Uint8ClampedArray<ArrayBuffer>, land.width, land.height), 0, 0);
  canvas.classList.add('in');
  const { crest, width, height } = land;
  scene = { width: w, height: h, from, to, live: false, fresh: false, horizon, day: 0, end, crest: (hour) => (crest[Math.max(0, Math.min(width - 1, Math.round(((hour - from) / (to - from)) * width)))] * h) / height };
}

// Puts the land in `slot` and draws what it needs. `onScene`: where things stand, each time that
// changes (so the marks can go on the ridge).
export async function showLand(slot: HTMLElement, opts: LandOptions): Promise<void> {
  const w = slot.clientWidth, h = slot.clientHeight;
  if (typeof Worker === 'undefined' || !w || !h) return; // nothing to draw on
  options = opts;
  const now = Date.now(), today = todayOf(now), end = opts.end && opts.end < today ? opts.end : today;
  if (canvas && canvas.parentElement !== slot) slot.append(canvas);
  if (scene && scene.end === end && scene.width === w && scene.height === h && (told || !live)) tell();
  view.horizon = opts.horizon ?? (w < 700 ? FAR_VIEW.phone : FAR_VIEW.laptop);
  if (live && (live.width !== w || live.height !== h)) live.resize(w, h, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(LIVE / (w * h))));
  wake();
  await readLog(end, now);
  if (!slot.isConnected || options !== opts) return; // the page was drawn again meanwhile, and asked for itself
  const hour = Math.round(hourOf(now) * 4) / 4; // a new picture each quarter of an hour, not each minute
  const phone = w < 700, from = Math.min(phone ? 6 : 5, Math.floor(hour)), to = 24;
  const horizon = opts.horizon ?? (phone ? FAR_VIEW.phone : FAR_VIEW.laptop), light = lightAt(hour, opts.dark), hours = hoursOf(end, now), until = end === today ? hour : 24;
  if (await showLive(slot, end, { hours, now: until, from, to, cols: phone ? 1152 : 2048, rows: phone ? 896 : 1152, light, horizon })) return;

  const input = { hours, now: until, from, to, light, horizon };
  const key = JSON.stringify([w, h, input]);
  if (key === drawn || key === wanted) return;
  wanted = key;
  if (waiting.size) stop();
  const sharp = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(SHARP / (w * h)));
  for (const scale of drawn ? [sharp] : [0.3, sharp]) {
    const land = await ask<Land>({ still: { ...input, width: Math.round(w * scale), height: Math.round(h * scale) } });
    if (!land || wanted !== key) return;
    paint(land, end, horizon, w, h, from, to);
    if (canvas && canvas.parentElement !== slot && slot.isConnected) slot.append(canvas);
    tell();
  }
  drawn = key;
}

// The life log changed a lot (an import, a wipe): read it again next time.
export function forgetLand() {
  weeks.clear();
}
