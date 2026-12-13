// Your own trackers (docs/MUSE-GAPS.md row 3): small pages the Player makes by describing them
// ("water I drink", "books this year", "trip to Rome"), built from a few kinds of block:
//
//   count  a number with a goal for a day, week, month or year, one tap adds to it
//   log    entries with a number and a note (minutes read, km run, money saved)
//   list   things written down (books to read, places to see)
//   check  a checklist with ticks
//   chart  another block's numbers over time
//
// A count or log can also be filled from what Arise already has on this device (`from`: steps,
// sleep, calls with someone, meals, spending, workouts, check-ins, quests), worked out with no AI
// (life/tracker-fill.ts, trackers.ts). Synced end-to-end encrypted with the rest (since SCHEMA 20).
//
// Like to-dos, each tracker, entry and list item keeps the time it last changed (`at`); a deleted
// one stays as a tombstone (`gone`) for a while, so a copy on another device that still has it
// can't bring it back. Two copies merge per item: the later change wins. A tracker's name, blocks
// and pin are one item; its entries and list items are each their own, so adding on two devices at
// once keeps both.
//
// Pure.

export type Period = 'day' | 'week' | 'month' | 'year' | 'all';
export type Kind = 'count' | 'log' | 'list' | 'check' | 'chart';
export type Agg = 'sum' | 'avg' | 'last';
export type Source = 'steps' | 'sleep' | 'calls' | 'meals' | 'spend' | 'workouts' | 'mood' | 'quests';
export type Tier = 1 | 2 | 3;

export const PERIODS: readonly Period[] = ['day', 'week', 'month', 'year', 'all'];
export const KINDS: readonly Kind[] = ['count', 'log', 'list', 'check', 'chart'];
const AGGS: readonly Agg[] = ['sum', 'avg', 'last'];

export const KIND_NAMES: Record<Kind, string> = { count: 'Count', log: 'Log', list: 'List', check: 'Checklist', chart: 'Chart' };
export const PERIOD_WORDS: Record<Period, string> = { day: 'today', week: 'this week', month: 'this month', year: 'this year', all: 'in all' };
export const PERIOD_NAMES: Record<Period, string> = { day: 'A day', week: 'A week', month: 'A month', year: 'A year', all: 'In all' };

// What a block can be filled from, how its days add up, and how private it is for the coach (the
// life log's tiers, life/policy.ts): steps, meals and workouts are everyday activity (2); sleep,
// calls and payments are sensitive (3); check-ins and quests are Arise's own (1).
export const SOURCES: Record<Source, { name: string; unit: string; agg: Agg; tier: Tier }> = {
  steps: { name: 'your steps', unit: 'steps', agg: 'sum', tier: 2 },
  sleep: { name: 'your sleep', unit: 'hours', agg: 'avg', tier: 3 },
  calls: { name: 'your calls and messages', unit: 'times', agg: 'sum', tier: 3 },
  meals: { name: 'the meals you wrote down', unit: 'meals', agg: 'sum', tier: 2 },
  spend: { name: 'your bank payments', unit: '', agg: 'sum', tier: 3 },
  workouts: { name: 'your workouts', unit: 'workouts', agg: 'sum', tier: 2 },
  mood: { name: 'your check-ins', unit: 'out of 5', agg: 'avg', tier: 1 },
  quests: { name: 'your quests', unit: 'quests', agg: 'sum', tier: 1 },
};
export const isSource = (v: unknown): v is Source => typeof v === 'string' && Object.hasOwn(SOURCES, v);

export interface Block {
  id: string;
  kind: Kind;
  title: string;
  unit?: string; // "glasses", "km"
  goal?: number; // count and log: the goal for each period
  period?: Period; // count, log and chart (default: a day)
  cap?: true; // the goal is "no more than" (coffee, screen time)
  step?: number; // count: what one tap adds (none: no tap, like steps)
  agg?: Agg; // how a period's days add up (default: sum)
  from?: Source; // filled from what Arise has
  who?: string; // calls: the person
  cat?: string; // spend: a money category (lib/money.ts), none for all spending
  of?: string; // chart: the block it draws (default: the first count or log)
}

export interface Entry {
  id: string;
  b: string; // the block
  day: string; // YYYY-MM-DD
  n: number;
  note?: string;
  at: number;
  gone?: true;
}

export interface Item {
  id: string;
  b: string; // the block
  text: string;
  done?: number; // ticked, when
  created: number;
  at: number;
  gone?: true;
}

export interface Tracker {
  id: string;
  title: string;
  blocks: Block[];
  pinned?: true; // on Today
  created: number;
  at: number; // the name, blocks and pin last changed
  gone?: true;
  entries: Record<string, Entry>;
  items: Record<string, Item>;
}
export type Trackers = Record<string, Tracker>;

export const MAX_TRACKERS = 60;
export const MAX_BLOCKS = 8;
export const MAX_ENTRIES = 3000; // a tracker's, and as many deleted ones
export const MAX_ITEMS = 300;
export const TITLE_MAX = 60;
export const ITEM_MAX = 120;
export const NOTE_MAX = 200;
const KEEP_GONE = 180 * 86_400_000;
const BIG = 1e9;

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const BID = /^[A-Za-z0-9]{1,12}$/;
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15;
export const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').replace(/[\u2014\u2013]/g, '-').trim().slice(0, max) : '');
const num = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 100) / 100 : undefined);

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------- cleaning (everything from storage, sync, a backup or an AI goes through these)

export function cleanBlock(raw: unknown): Block | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !BID.test(r.id) || !KINDS.includes(r.kind as Kind)) return null;
  const kind = r.kind as Kind;
  const title = line(r.title, TITLE_MAX) || KIND_NAMES[kind];
  const out: Block = { id: r.id, kind, title };
  const unit = line(r.unit, 20);
  if (unit && kind !== 'list' && kind !== 'check') out.unit = unit;
  if (kind === 'count' || kind === 'log' || kind === 'chart') {
    if (PERIODS.includes(r.period as Period)) out.period = r.period as Period;
  }
  if (kind === 'count' || kind === 'log') {
    const goal = num(r.goal, 0.01, BIG);
    if (goal) out.goal = goal;
    if (goal && r.cap === true) out.cap = true;
    if (AGGS.includes(r.agg as Agg) && r.agg !== 'sum') out.agg = r.agg as Agg;
    if (isSource(r.from)) {
      out.from = r.from;
      if (r.from === 'calls') {
        const who = line(r.who, 60);
        if (!who) delete out.from;
        else out.who = who;
      }
      if (r.from === 'spend' && typeof r.cat === 'string' && /^[a-z]{1,20}$/.test(r.cat)) out.cat = r.cat;
    }
  }
  if (kind === 'count') {
    const step = num(r.step, 0.01, 1e6);
    if (step) out.step = step;
  }
  if (kind === 'chart' && typeof r.of === 'string' && BID.test(r.of)) out.of = r.of;
  return out;
}

export function cleanEntry(raw: unknown): Entry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !ID.test(r.id) || typeof r.b !== 'string' || !BID.test(r.b) || !isTime(r.at) || typeof r.day !== 'string' || !DAY.test(r.day)) return null;
  if (r.gone === true) return { id: r.id, b: r.b, day: r.day, n: 0, at: r.at, gone: true };
  const n = num(r.n, -BIG, BIG);
  if (n == null) return null;
  const out: Entry = { id: r.id, b: r.b, day: r.day, n, at: r.at };
  const note = line(r.note, NOTE_MAX);
  if (note) out.note = note;
  return out;
}

export function cleanItem(raw: unknown): Item | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !ID.test(r.id) || typeof r.b !== 'string' || !BID.test(r.b) || !isTime(r.at)) return null;
  const created = isTime(r.created) ? r.created : r.at;
  if (r.gone === true) return { id: r.id, b: r.b, text: '', created, at: r.at, gone: true };
  const text = line(r.text, ITEM_MAX);
  if (!text) return null;
  const out: Item = { id: r.id, b: r.b, text, created, at: r.at };
  if (isTime(r.done)) out.done = r.done;
  return out;
}

type Kept = { id: string; at: number; gone?: true };

// Old tombstones go; then, past the most kept, the oldest changes go first (live ones and
// deletions each on their own). In a fixed order (by id), so the same data always saves the same.
function keepSome<T extends Kept>(raw: unknown, clean: (v: unknown) => T | null, max: number, now: number, ok: (t: T) => boolean = () => true): Record<string, T> {
  const out: T[] = [];
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const t = clean(v);
      if (!t || t.id !== k || !ok(t)) continue;
      if (t.gone && now - t.at > KEEP_GONE) continue;
      out.push(t);
    }
  }
  const newest = (list: T[]) => list.sort((a, b) => b.at - a.at).slice(0, max);
  const kept = [...newest(out.filter((t) => !t.gone)), ...newest(out.filter((t) => t.gone))];
  kept.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return Object.fromEntries(kept.map((t) => [t.id, t]));
}

export function cleanTracker(raw: unknown, now = Date.now()): Tracker | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !ID.test(r.id) || !isTime(r.at)) return null;
  const created = isTime(r.created) ? r.created : r.at;
  if (r.gone === true) return { id: r.id, title: '', blocks: [], created, at: r.at, gone: true, entries: {}, items: {} };
  const title = line(r.title, TITLE_MAX);
  if (!title) return null;
  const seen = new Set<string>();
  const blocks = (Array.isArray(r.blocks) ? r.blocks : [])
    .map(cleanBlock)
    .filter((b): b is Block => !!b && !seen.has(b.id) && !!seen.add(b.id))
    .slice(0, MAX_BLOCKS);
  // A chart draws a block that is there and has numbers.
  for (const b of blocks) if (b.of && !blocks.some((x) => x.id === b.of && (x.kind === 'count' || x.kind === 'log'))) delete b.of;
  const ids = new Set(blocks.map((b) => b.id));
  const numbers = new Set(blocks.filter((b) => b.kind === 'count' || b.kind === 'log').map((b) => b.id));
  const lists = new Set(blocks.filter((b) => b.kind === 'list' || b.kind === 'check').map((b) => b.id));
  const out: Tracker = {
    id: r.id,
    title,
    blocks,
    created,
    at: r.at,
    // A block taken away takes its entries and items with it (tombstones stay while it's there).
    entries: keepSome(r.entries, cleanEntry, MAX_ENTRIES, now, (e) => ids.has(e.b) && (!!e.gone || numbers.has(e.b))),
    items: keepSome(r.items, cleanItem, MAX_ITEMS, now, (i) => ids.has(i.b) && (!!i.gone || lists.has(i.b))),
  };
  if (r.pinned === true) out.pinned = true;
  return out;
}

export const cleanTrackers = (raw: unknown, now = Date.now()): Trackers => keepSome(raw, (v) => cleanTracker(v, now), MAX_TRACKERS, now);

// ---------- merging two copies

function mergeAll<T extends Kept>(a: Record<string, T>, b: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [id, t] of Object.entries(b || {})) if (!out[id] || t.at > out[id].at) out[id] = t;
  return out;
}

export function mergeTrackers(a: Trackers, b: Trackers, now = Date.now()): Trackers {
  const out: Record<string, Tracker> = { ...a };
  for (const [id, t] of Object.entries(b || {})) {
    const have = out[id];
    if (!have) {
      out[id] = t;
      continue;
    }
    const win = t.at > have.at ? t : have;
    out[id] = win.gone ? win : { ...win, entries: mergeAll(have.entries, t.entries), items: mergeAll(have.items, t.items) };
  }
  return cleanTrackers(out, now);
}

export const liveTrackers = (t: Trackers) =>
  Object.values(t)
    .filter((x) => !x.gone)
    .sort((a, b) => (a.pinned ? 0 : 1) - (b.pinned ? 0 : 1) || a.created - b.created);
export const liveEntries = (t: Tracker, b?: string) =>
  Object.values(t.entries)
    .filter((e) => !e.gone && (!b || e.b === b))
    .sort((x, y) => (x.day === y.day ? x.at - y.at : x.day < y.day ? -1 : 1));
export const liveItems = (t: Tracker, b?: string) =>
  Object.values(t.items)
    .filter((i) => !i.gone && (!b || i.b === b))
    .sort((x, y) => x.created - y.created || (x.id < y.id ? -1 : 1));

// ---------- making one

// What a template, an AI or the Player gives to make a tracker: its name and blocks, a list's
// first items with it.
export interface Layout {
  title: string;
  blocks: (Omit<Block, 'id'> & { items?: string[] })[];
}

export function trackerFrom(layout: Layout, now = Date.now(), id = `k${newId()}`): Tracker | null {
  const blocks: Block[] = [];
  const items: Record<string, Item> = {};
  let n = 0;
  for (const [i, raw] of layout.blocks.slice(0, MAX_BLOCKS).entries()) {
    const { items: first, ...rest } = raw;
    const b = cleanBlock({ ...rest, id: `b${i + 1}` });
    if (!b) continue;
    blocks.push(b);
    if ((b.kind === 'list' || b.kind === 'check') && Array.isArray(first)) {
      for (const text of first.slice(0, 30)) {
        const item = cleanItem({ id: `i${newId()}${n}`, b: b.id, text, created: now + n, at: now });
        if (item) items[item.id] = item;
        n++;
      }
    }
  }
  // A chart's block is given by its place: the first count or log.
  return cleanTracker({ id, title: layout.title, blocks, created: now, at: now, entries: {}, items }, now);
}

// Plain words for a block on the edit sheet and the page.
export const blockLabel = (b: Block) => b.title || KIND_NAMES[b.kind];

// ---------- days and periods

const pad = (n: number) => String(n).padStart(2, '0');
const parse = (k: string) => new Date(`${k}T12:00:00`);
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(k: string, n: number) {
  const d = parse(k);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}

// The first day of the period `day` is in (weeks start on Monday).
export function periodStart(day: string, period: Period): string {
  if (period === 'day') return day;
  if (period === 'week') return addDays(day, -((parse(day).getDay() + 6) % 7));
  if (period === 'month') return `${day.slice(0, 7)}-01`;
  if (period === 'year') return `${day.slice(0, 4)}-01-01`;
  return '0000-01-01';
}

// The first day of the period `n` periods after the one starting on `start`.
export function shiftPeriod(start: string, period: Period, n: number): string {
  if (period === 'day') return addDays(start, n);
  if (period === 'week') return addDays(start, 7 * n);
  if (period === 'month') {
    const [y, m] = start.split('-').map(Number);
    const t = y * 12 + (m - 1) + n;
    return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}-01`;
  }
  if (period === 'year') return `${Number(start.slice(0, 4)) + n}-01-01`;
  return start;
}

// ---------- numbers

// Day -> number, worked out from data Arise has (life/tracker-fill.ts).
export type Filled = Record<string, number>;

export const aggOf = (b: Block): Agg => b.agg || (b.from ? SOURCES[b.from].agg : 'sum');
const round = (n: number) => Math.round(n * 100) / 100;

// Each day's number: the entries written that day (added up, averaged or the last, by the block)
// and, for a block filled from Arise's data, that day's number from there. Something written down
// counts on top of what was filled in for a sum, and in place of it otherwise.
export function dayValues(t: Tracker, b: Block, filled?: Filled): Map<string, number> {
  const agg = aggOf(b);
  const by = new Map<string, number[]>();
  for (const e of liveEntries(t, b.id)) {
    const l = by.get(e.day) || [];
    l.push(e.n);
    by.set(e.day, l);
  }
  const out = new Map<string, number>();
  for (const [d, l] of by) out.set(d, round(agg === 'sum' ? l.reduce((a, x) => a + x, 0) : agg === 'avg' ? l.reduce((a, x) => a + x, 0) / l.length : l[l.length - 1]));
  if (b.from && filled) {
    for (const [d, v] of Object.entries(filled)) {
      if (!DAY.test(d) || !Number.isFinite(v)) continue;
      if (!out.has(d)) out.set(d, round(v));
      else if (agg === 'sum') out.set(d, round(out.get(d)! + v));
    }
  }
  return out;
}

// The number for the days from `from` to `to` (both in), or null when there's none.
export function valueBetween(days: Map<string, number>, agg: Agg, from: string, to: string): number | null {
  const got = [...days].filter(([d]) => d >= from && d <= to).sort((x, y) => (x[0] < y[0] ? -1 : 1));
  if (!got.length) return null;
  if (agg === 'last') return got[got.length - 1][1];
  const sum = got.reduce((a, [, v]) => a + v, 0);
  return round(agg === 'avg' ? sum / got.length : sum);
}

export interface Now {
  value: number | null;
  goal?: number;
  period: Period;
  cap: boolean;
  met: boolean; // the goal is reached (for a cap: still within it)
  share: number; // 0..1 of the goal, for the bar
}

// A count's or log's number for the period `today` is in.
export function current(t: Tracker, b: Block, today: string, filled?: Filled): Now {
  const period = b.period || 'day';
  const value = valueBetween(dayValues(t, b, filled), aggOf(b), periodStart(today, period), today);
  const goal = b.goal;
  const cap = !!b.cap;
  const v = value || 0;
  return { value, ...(goal ? { goal } : {}), period, cap, met: goal ? (cap ? v <= goal : v >= goal) : false, share: goal ? Math.max(0, Math.min(1, v / goal)) : 0 };
}

const NUM = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
export const numText = (n: number) => NUM.format(n);

// "5 of 8 glasses today", "12 km this week", "No more than 3 cups today: 1 so far".
export function nowText(b: Block, n: Now): string {
  const unit = b.unit || (b.from ? SOURCES[b.from].unit : '');
  const u = unit ? ` ${unit}` : '';
  const when = PERIOD_WORDS[n.period];
  const v = numText(n.value || 0);
  if (n.goal && n.cap) return `${v}${u} ${when}, no more than ${numText(n.goal)}`;
  if (n.goal) return `${v} of ${numText(n.goal)}${u} ${when}`;
  if (n.value == null) return `Nothing yet ${when}`;
  return `${v}${u} ${when}`;
}

// A checklist's "2 of 5 done", a list's "4 things".
export function listText(t: Tracker, b: Block): string {
  const items = liveItems(t, b.id);
  if (b.kind === 'check') return `${items.filter((i) => i.done).length} of ${items.length} done`;
  return `${items.length} ${items.length === 1 ? 'thing' : 'things'}`;
}

// The block a chart draws: its own `of`, or the first count or log.
export const chartTarget = (t: Tracker, chart: Block) => t.blocks.find((x) => x.id === chart.of && (x.kind === 'count' || x.kind === 'log')) || t.blocks.find((x) => x.kind === 'count' || x.kind === 'log') || null;

// How many periods a chart shows.
export const CHART_LEN: Record<Period, number> = { day: 14, week: 12, month: 12, year: 5, all: 12 };

// A chart's bars: the last few periods up to the one `today` is in, oldest first.
export function series(t: Tracker, b: Block, today: string, period: Period, filled?: Filled): { start: string; value: number | null }[] {
  const p: Period = period === 'all' ? 'month' : period;
  const days = dayValues(t, b, filled);
  const agg = aggOf(b);
  const last = periodStart(today, p);
  const n = CHART_LEN[p];
  const out: { start: string; value: number | null }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const start = shiftPeriod(last, p, -i);
    const end = i === 0 ? today : addDays(shiftPeriod(start, p, 1), -1);
    out.push({ start, value: valueBetween(days, agg, start, end) });
  }
  return out;
}

// The block shown on Today's card and in the list: the first count or log, or else the first list.
export const headBlock = (t: Tracker) => t.blocks.find((b) => b.kind === 'count' || b.kind === 'log') || t.blocks.find((b) => b.kind === 'check' || b.kind === 'list') || null;

// The most private source a tracker reads (1 when it reads none).
export const trackerTier = (t: Tracker): Tier => t.blocks.reduce<Tier>((m, b) => (b.from && SOURCES[b.from].tier > m ? SOURCES[b.from].tier : m), 1);

// ---------- for the coach (trackers.ts, through useMore in ai.js)

// Each tracker's numbers now, and what's on its lists. A block filled from a source this AI may not
// read (`cap`) is left out; the tier is the most private part given.
export function trackersText(list: readonly Tracker[], today: string, fill: (t: Tracker, b: Block) => Filled | undefined, cap: number, compact = false): { text: string; tier: Tier } {
  let tier: Tier = 1;
  const lines: string[] = [];
  for (const t of list.slice(0, compact ? 6 : 20)) {
    const parts: string[] = [];
    for (const b of t.blocks) {
      if (b.kind === 'chart') continue;
      if (b.from && SOURCES[b.from].tier > cap) continue;
      if (b.kind === 'count' || b.kind === 'log') {
        parts.push(`${b.title}: ${nowText(b, current(t, b, today, fill(t, b)))}`);
        if (b.from) tier = Math.max(tier, SOURCES[b.from].tier) as Tier;
      } else {
        const items = liveItems(t, b.id);
        if (!items.length) continue;
        const open = b.kind === 'check' ? items.filter((i) => !i.done) : items;
        const show = open.slice(0, compact ? 3 : 8).map((i) => i.text);
        parts.push(`${b.title}: ${listText(t, b)}${show.length ? ` (${b.kind === 'check' ? 'left: ' : ''}${show.join(', ')}${open.length > show.length ? ', ...' : ''})` : ''}`);
      }
    }
    if (parts.length) lines.push(`- ${t.title}: ${parts.join('; ')}`);
  }
  if (!lines.length) return { text: '', tier: 1 };
  return { text: ['## Trackers the Player made (their own numbers and lists)', ...lines].join('\n'), tier };
}

// ---------- export as CSV

// (A text starting with = + - @ gets a ' first, so a spreadsheet doesn't run it as a formula.)
const cell = (v: unknown) => {
  if (typeof v === 'number') return String(v);
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s;
};

// One row per entry and per list item; for a block filled from Arise's data, one row per day of it.
export function toCSV(t: Tracker, fill?: (b: Block) => Filled | undefined): string {
  const rows: unknown[][] = [['tracker', 'block', 'kind', 'day', 'number', 'unit', 'note', 'item', 'done']];
  for (const b of t.blocks) {
    if (b.kind === 'count' || b.kind === 'log') {
      const unit = b.unit || (b.from ? SOURCES[b.from].unit : '');
      for (const e of liveEntries(t, b.id)) rows.push([t.title, b.title, b.kind, e.day, e.n, unit, e.note || '', '', '']);
      const filled = b.from ? fill?.(b) : undefined;
      if (filled) for (const d of Object.keys(filled).sort()) rows.push([t.title, b.title, b.kind, d, filled[d], unit, `from ${SOURCES[b.from!].name}`, '', '']);
    } else if (b.kind === 'list' || b.kind === 'check') {
      for (const i of liveItems(t, b.id)) rows.push([t.title, b.title, b.kind, '', '', '', '', i.text, b.kind === 'check' ? (i.done ? 'yes' : 'no') : '']);
    }
  }
  return `${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

// ---------- an AI's layout, checked

// What an AI is asked for (ai.js trackerLayout): a small JSON with the name and the blocks.
export const LAYOUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'blocks'],
  properties: {
    title: { type: 'string', description: 'A short name for the tracker, in the words of the description.' },
    blocks: {
      type: 'array',
      description: '1 to 4 blocks.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'title'],
        properties: {
          kind: { type: 'string', enum: ['count', 'log', 'list', 'check', 'chart'] },
          title: { type: 'string' },
          unit: { type: 'string' },
          goal: { type: 'number' },
          period: { type: 'string', enum: ['day', 'week', 'month', 'year', 'all'] },
          cap: { type: 'boolean' },
          items: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const;

// A plain count, when nothing better can be made: the description as its name, +1 a tap.
export function plainCount(description: string, period: Period = 'day'): Layout {
  const title = titleFrom(description) || 'My tracker';
  return { title, blocks: [{ kind: 'count', title: 'Count', period, step: 1 }, { kind: 'chart', title: 'Over time', period }] };
}

export function titleFrom(description: string): string {
  const t = line(description, TITLE_MAX).replace(/^(track(ing)?|a tracker for|tracker for|keep track of|count(ing)?|log(ging)?)\s+/i, '').replace(/[.!?]+$/, '');
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

// An AI's answer made safe: known kinds only, short words, goals in range, at most 4 blocks and 20
// items each. Anything it couldn't use gives a plain count.
export function layoutFromAI(json: unknown, description: string): { layout: Layout; ok: boolean } {
  const r = json && typeof json === 'object' ? (json as Record<string, unknown>) : {};
  const blocks: Layout['blocks'] = [];
  for (const raw of Array.isArray(r.blocks) ? r.blocks.slice(0, 6) : []) {
    if (!raw || typeof raw !== 'object') continue;
    const x = raw as Record<string, unknown>;
    if (!KINDS.includes(x.kind as Kind)) continue;
    const kind = x.kind as Kind;
    const b: Layout['blocks'][number] = { kind, title: line(x.title, TITLE_MAX) || KIND_NAMES[kind] };
    const unit = line(x.unit, 20);
    if (unit && kind !== 'list' && kind !== 'check') b.unit = unit;
    if ((kind === 'count' || kind === 'log' || kind === 'chart') && PERIODS.includes(x.period as Period)) b.period = x.period as Period;
    if (kind === 'count' || kind === 'log') {
      const goal = num(x.goal, 0.01, BIG);
      if (goal) b.goal = goal;
      if (goal && x.cap === true) b.cap = true;
    }
    if (kind === 'count') b.step = 1;
    if ((kind === 'list' || kind === 'check') && Array.isArray(x.items)) b.items = x.items.map((s) => line(s, ITEM_MAX)).filter(Boolean).slice(0, 20);
    blocks.push(b);
    if (blocks.length >= 4) break;
  }
  // A chart alone has nothing to draw.
  const hasNumbers = blocks.some((b) => b.kind === 'count' || b.kind === 'log');
  const kept = blocks.filter((b) => b.kind !== 'chart' || hasNumbers);
  if (!kept.length) return { layout: plainCount(description), ok: false };
  return { layout: { title: line(r.title, TITLE_MAX) || titleFrom(description) || 'My tracker', blocks: kept }, ok: true };
}
