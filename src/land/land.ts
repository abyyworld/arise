// The land on Days: what happened in the two weeks that end on a day, and its picture. Where the
// device can paint, that's the painted hills (ridges.ts, in the same hand as Today); everywhere
// else the same land in a flat picture (draw.ts). Nothing is saved: it's worked out again each time
// Arise opens.

import * as S from '../store';
import * as L from '../life/log';
import { ownSpans, spansOf, type Span } from '../life/signals';
import { hasLifeStore } from '../life/store-port';
import { lessMotion } from '../look';
import { sceneOf, showScene } from '../scene-ui.js';
import type { Land, LandInput, LightName } from './draw';
import { DAYS, daysWithSome, hoursFrom } from './hours';
import type { Ridges, Standing } from './ridges';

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

export interface LandOptions {
  end?: string; // the last day of its two weeks (today when not said)
  dark: boolean;
  onScene: (s: Standing & { live: boolean; fresh: boolean }) => void; // where things stand on the ridge, each time that changes
  onMove?: (p: number) => void; // how far the page has scrolled past it, 0 to 1
}
export const still = () => lessMotion() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let options: LandOptions | null = null;
let day = 0; // which ridge you're at, days back from the last one
let flat: { canvas: HTMLCanvasElement; key: string; scene: Standing } | null = null; // the flat picture, when it's that; no key: it's an old one
const ridges = () => (flat ? null : (sceneOf('days') as Ridges | undefined) ?? null);

// Whether it's the painted hills, that you can walk through.
export const isLive = () => !!ridges() && document.getElementById('scene')?.dataset.paint !== 'no';
export const flyTo = (n: number) => {
  day = Math.max(0, Math.min(DAYS - 1, n));
  ridges()?.fly(day);
};
// The pointer, from -1 to 1.
export const lean = (x: number) => ridges()?.lean(x);
// Which day's ridge is there on the page (from the picture's top left), or null for the sky.
export const dayAt = (x: number, y: number): number | null => ridges()?.under(x, y) ?? null;

export async function showLand(opts: LandOptions): Promise<void> {
  options = opts;
  const now = Date.now(), today = todayOf(now), end = opts.end && opts.end < today ? opts.end : today;
  const show = () => {
    const phone = window.innerWidth < 700, hour = Math.round(hourOf(now) * 4) / 4; // again each quarter of an hour, not each minute
    return showScene('days', { hours: hoursOf(end, now), now: end === today ? hour : 24, from: Math.min(phone ? 6 : 5, Math.floor(hour)), to: 24, end, today: end === today }, undefined, (scene: Ridges) => {
      scene.hooks.stand = (s, fresh) => options?.onScene({ ...s, live: true, fresh });
      scene.hooks.moved = (p) => options?.onMove?.(p);
      scene.hooks.flat = (stage) => void drawFlat(stage);
      scene.fly(day);
    });
  };
  if (weeks.get(end)?.readAt) show(); // read already: it's there at once
  await readLog(end, now);
  if (options === opts) show(); // (else the page was drawn again meanwhile, and asked for itself)
}

// The flat picture, worked out off the page (worker.ts), one at a time. The first time a rough one
// comes at once; after that the last one stays up until the new one is there.
let worker: { stop(): void } | null = null;
let wanted = ''; // what's being worked out
let place: HTMLElement | null = null;
function workOut(input: LandInput): Promise<Land | null> {
  worker?.stop();
  return new Promise((done) => {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const over = (land: Land | null) => {
      if (worker === mine) worker = null;
      w.terminate();
      done(land);
    };
    const mine = (worker = { stop: () => over(null) });
    w.onmessage = ({ data }: MessageEvent<Land>) => over(data);
    w.onerror = mine.stop;
    w.postMessage(input);
  });
}
function putFlat() {
  if (!flat || !place?.isConnected) return;
  if (flat.canvas.parentElement !== place) place.replaceChildren(flat.canvas);
  if (flat.key) options?.onScene({ ...flat.scene, day: Math.round(day), live: false, fresh: false });
}
async function drawFlat(stage: HTMLElement) {
  const opts = options, w = stage.clientWidth, h = stage.clientHeight;
  if (typeof Worker === 'undefined' || !opts || !w || !h) return;
  place = stage;
  const now = Date.now(), today = todayOf(now), end = opts.end && opts.end < today ? opts.end : today, phone = w < 700;
  const hour = Math.round(hourOf(now) * 4) / 4, from = Math.min(phone ? 6 : 5, Math.floor(hour)), to = 24, sharp = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(SHARP / (w * h)));
  const input: LandInput = { hours: hoursOf(end, now), now: end === today ? hour : 24, from, to, light: lightAt(hour, opts.dark), horizon: phone ? 0.6 : 0.56, width: w, height: h };
  const key = JSON.stringify(input);
  if (flat && flat.key !== key) flat.key = ''; // of another time or size: nothing stands on it
  putFlat();
  if (flat?.key === key || wanted === key) return;
  wanted = key;
  for (const scale of flat ? [sharp] : [0.3, sharp]) {
    const land = await workOut({ ...input, width: Math.round(w * scale), height: Math.round(h * scale) });
    const canvas = Object.assign(document.createElement('canvas'), { className: 'land', width: land?.width ?? 0, height: land?.height ?? 0 }), g = canvas.getContext('2d');
    if (wanted !== key) return;
    if (!land || !g) return void (wanted = '');
    g.putImageData(new ImageData(land.pixels as Uint8ClampedArray<ArrayBuffer>, land.width, land.height), 0, 0);
    flat = { canvas, key, scene: { width: w, height: h, day: 0, end, from, to, crest: (at) => (land.crest[Math.max(0, Math.min(land.width - 1, Math.round(((at - from) / (to - from)) * land.width)))] * h) / land.height } };
    putFlat();
  }
  wanted = '';
}

// The life log changed a lot (an import, a wipe): read it again next time.
export function forgetLand() {
  weeks.clear();
}
