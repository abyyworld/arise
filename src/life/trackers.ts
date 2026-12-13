// Trackers' blocks filled from what Arise has (lib/trackers.ts `from`), kept ready: the life log's
// events for the sources in use over the last 400 days, read on this device a little after the app
// opens, after the log changes and when a tracker starts using a new source, and kept in memory
// only (life/tracker-fill.ts works out each day's number). Mood comes from the check-ins as they
// are. The coach gets each tracker's numbers now, each block only for an AI that may read its source
// (lib/trackers.ts SOURCES), through useMore in ai.js.

import * as AI from '../ai.js';
import * as S from '../store';
import * as TK from '../lib/trackers';
import * as F from './tracker-fill';
import * as L from './log';
import { hasLifeStore } from './store-port';

const DAY = 86_400_000;
export const WINDOW = 400; // days read back

let cache: Map<string, TK.Filled> | null = null;
let running: Promise<void> | null = null;
let gen = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;
const listeners = new Set<() => void>();

const logHere = () => hasLifeStore() && L.hasLifeDB();
const keyOf = (b: Pick<TK.Block, 'from' | 'who' | 'cat'>) => `${b.from}|${(b.who || '').toLowerCase()}|${b.cat || ''}`;

// The blocks that read the life log, in every tracker.
function wanted(): TK.Block[] {
  return S.trackersList().flatMap((t) => t.blocks.filter((b) => b.from && b.from !== 'mood'));
}

function work(): Promise<void> {
  if (running) return running;
  const g = gen;
  const p = (async () => {
    const blocks = wanted();
    const out = new Map<string, TK.Filled>();
    if (blocks.length && logHere()) {
      const now = Date.now();
      const from = now - WINDOW * DAY;
      const kinds = [...new Set(blocks.flatMap((b) => F.KINDS_FOR[b.from!]))];
      let events: Awaited<ReturnType<typeof L.eventsBetween>> = [];
      try {
        events = await L.eventsBetween(from, now + DAY, { kinds, limit: 50000 });
      } catch {
        events = [];
      }
      const cats = S.moneyCats();
      for (const b of blocks) {
        const k = keyOf(b);
        if (!out.has(k)) out.set(k, F.fillFrom(b, events, cats));
      }
    }
    if (g !== gen) return;
    cache = out;
    for (const fn of listeners) {
      try {
        fn();
      } catch {}
    }
  })().finally(() => {
    if (running === p) running = null;
  });
  running = p;
  return p;
}

// Read again now (a tracker started using a source, or the screen opened).
export const refreshTrackers = () => {
  gen++;
  running = null;
  return work();
};

// A block's numbers by day from Arise's data, or undefined when it has no source (or before the
// first read).
export function filledFor(b: TK.Block): TK.Filled | undefined {
  if (!b.from) return undefined;
  if (b.from === 'mood') return F.moodDays(S.state.logs);
  return cache?.get(keyOf(b));
}

// Has this source been read yet (for "Looking at your data..." on the page).
export const ready = () => !!cache;

export function onTrackers(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function forgetTrackers() {
  gen++;
  cache = null;
  running = null;
  clearTimeout(timer);
}

function later(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (running) later(1000);
    else work().catch(() => {});
  }, ms);
}

// For the coach: each tracker's numbers now, and its lists.
export function contextFor(cap: number, compact = false) {
  const list = S.trackersList();
  if (!list.length) return { text: '', tier: 1 as const };
  if (started && !cache && wanted().length) later(0);
  return TK.trackersText(list, S.todayKey(), (_t, b) => filledFor(b), cap, compact);
}

export function initTrackers({ delay = 4000 }: { delay?: number } = {}) {
  if (started) return;
  started = true;
  AI.useMore('trackers', (cap: number, compact: boolean) => contextFor(cap, compact));
  L.onChange(() => later(2000));
  L.onClearing(forgetTrackers);
  S.onReset(forgetTrackers);
  if (delay >= 0) later(delay);
}
