// The land behind the top of Today: one canvas, kept while the page around it is drawn again and
// again. A small, soft picture comes first (a fraction of a second) and the sharp one takes its
// place. Nothing is saved: it's drawn again from the life log each time Arise opens.

import * as S from '../store';
import * as L from '../life/log';
import { ownSpans, spansOf, type Span } from '../life/signals';
import { hasLifeStore } from '../life/store-port';
import type { Land, LandInput, LightName } from './draw';
import { DAYS, daysWithSome, hoursFrom } from './hours';

const MIN = 60_000;
const SHARP = 3_400_000; // at most this many dots, so an older phone isn't kept busy

// ---------- what happened, hour by hour

let logSpans: Span[] = [];
let readAt = 0;
let reading: Promise<void> | null = null;
const startsOf = (today: string) => Array.from({ length: DAYS }, (_, i) => S.parseKey(S.addDays(today, i - DAYS + 1)).getTime());

async function readLog(now: number) {
  if (!hasLifeStore() || now - readAt < 10 * MIN) return;
  reading ||= (async () => {
    try {
      const from = startsOf(S.keyOf(new Date(now)))[0];
      const list = await L.eventsBetween(from, now, { kinds: ['app', 'visit', 'search', 'message', 'call', 'steps', 'trip', 'workout', 'play', 'watch', 'place'], limit: 30_000, newest: true });
      logSpans = list.flatMap(spansOf);
      readAt = now;
    } catch {
    } finally {
      reading = null;
    }
  })();
  return reading;
}

export const hoursNow = (now = Date.now()) => hoursFrom([...logSpans, ...ownSpans(S.state)], startsOf(S.keyOf(new Date(now))), now);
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
  from: number;
  to: number;
  crest: (hour: number) => number; // how far down today's ridge is there
}

let canvas: HTMLCanvasElement | null = null;
let scene: Scene | null = null;
let drawn = ''; // what the canvas shows
let wanted = '';
let worker: Worker | null | undefined;
let id = 0;
const waiting = new Map<number, (l: Land | null) => void>();

function ask(input: LandInput): Promise<Land | null> {
  if (worker === undefined) {
    try {
      worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      worker = null;
    }
    if (worker) {
      worker.onmessage = ({ data }: MessageEvent<{ id: number; land: Land }>) => {
        waiting.get(data.id)?.(data.land);
        waiting.delete(data.id);
      };
      worker.onerror = () => stop();
    }
  }
  const w = worker;
  if (!w) return Promise.resolve(null);
  return new Promise((done) => {
    waiting.set(++id, done);
    w.postMessage({ id, input });
  });
}

// A newer picture is wanted: what's being drawn is thrown away.
function stop() {
  worker?.terminate();
  worker = undefined;
  for (const done of waiting.values()) done(null);
  waiting.clear();
}

function paint(land: Land, w: number, h: number, from: number, to: number, soft: boolean) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  canvas.width = land.width;
  canvas.height = land.height;
  ctx.putImageData(new ImageData(land.pixels as Uint8ClampedArray<ArrayBuffer>, land.width, land.height), 0, 0);
  canvas.classList.toggle('soft', soft);
  canvas.classList.add('in');
  const { crest, width, height } = land;
  scene = { width: w, height: h, from, to, crest: (hour) => (crest[Math.max(0, Math.min(width - 1, Math.round(((hour - from) / (to - from)) * width)))] * h) / height };
}

// Puts the land in `slot` and draws what it needs. `onScene`: where things stand, each time that
// changes (so the marks can go on the ridge).
export async function showLand(slot: HTMLElement, { dark, onScene }: { dark: boolean; onScene: (s: Scene) => void }): Promise<void> {
  const w = slot.clientWidth, h = slot.clientHeight;
  if (typeof Worker === 'undefined' || !w || !h) return; // nothing to draw on
  canvas ||= Object.assign(document.createElement('canvas'), { className: 'land' });
  if (canvas.parentElement !== slot) slot.append(canvas);
  if (scene && scene.width === w && scene.height === h) onScene(scene);
  const now = Date.now();
  await readLog(now);
  const hour = Math.round(hourOf(now) * 4) / 4; // a new picture each quarter of an hour, not each minute
  const phone = w < 700, from = Math.min(phone ? 6 : 5, Math.floor(hour)), to = 24;
  const input = { hours: hoursNow(now), now: hour, from, to, light: lightAt(hour, dark), horizon: phone ? 0.54 : 0.5 };
  const key = JSON.stringify([w, h, input]);
  if (key === drawn || key === wanted) return;
  wanted = key;
  if (waiting.size) stop();
  const dpr = Math.min(2, window.devicePixelRatio || 1), sharp = Math.min(dpr, Math.sqrt(SHARP / (w * h)));
  for (const scale of drawn ? [sharp] : [0.3, sharp]) {
    const land = await ask({ ...input, width: Math.round(w * scale), height: Math.round(h * scale) });
    if (!land || wanted !== key) return;
    paint(land, w, h, from, to, scale < 0.5);
    if (scene) onScene(scene);
  }
  drawn = key;
}

// The life log changed a lot (an import, a wipe): read it again next time.
export function forgetLand() {
  readAt = 0;
  logSpans = [];
}
