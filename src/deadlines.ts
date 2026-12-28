// Deadlines and the reminders for your other calendars (lib/deadlines.ts), gathered on this device:
// your own events and Your list from the store, and the life log's calendars (Google, Outlook, the phone's and
// the Mac's, calendars by link). Nothing here goes anywhere.
//
// The Calendar and Today use openDeadlines() and doneDeadline(). The reminders go to native.js
// (planned on the phone) and todo-alerts.js (while Arise is open on the web), never to the
// reminders Worker, so no server learns what's due or when.

import * as S from './store';
import * as D from './lib/deadlines';
import { occurrences, reminderText } from './lib/events';
import { cleanAct, takeAct, type Act } from './lib/notify-acts';
import { quietOf } from './lib/quiet';
import * as L from './life/log';
import { hasLifeStore } from './life/store-port';
import type { LifeEvent } from './life/types';
import * as N from './native.js';
import * as ALERTS from './todo-alerts.js';
import * as WR from './web-reminders';

const MIN = 60_000;
const DAY_MS = 86_400_000;
// How far ahead linked deadlines are read. Shorter than `dismissed` keeps a Done (120 days), so one
// done early stays done until its day.
const AHEAD = 110 * DAY_MS;

// ---------- from the life log (read now and then, kept in memory)

let linked: D.Linked[] = [];
let readAt = 0;
let reading: Promise<void> | null = null;
const listeners: (() => void)[] = [];
export const onDeadlinesChange = (fn: () => void) => listeners.push(fn);
// The events of your other calendars, as they were last read.
// Without the ones changed or called off on the Calendar (an event of your own stands in for each).
const live = () => S.notStoodIn(linked);
export const linkedEvents = (): readonly D.Linked[] => live();

// Reads them again when older than `maxAge`. Quietly does nothing in a build without the life log.
export async function refresh({ maxAge = 15 * MIN }: { maxAge?: number } = {}): Promise<void> {
  if (!hasLifeStore() || Date.now() - readAt < maxAge) return;
  if (reading) return reading;
  reading = (async () => {
    const now = Date.now();
    try {
      const list = await L.eventsBetween(now - 4 * DAY_MS, now + AHEAD, { sources: ['calendar', 'mac'], kinds: ['event'], limit: 5000 });
      linked = list.map(D.linkedOf);
      readAt = Date.now();
    } catch {}
    listeners.forEach((fn) => fn());
  })().finally(() => (reading = null));
  return reading;
}

// ---------- the list, for the screens

export interface OpenDeadline {
  key: string;
  id: string; // the event's: yours, or the life log's
  src: D.Deadline['src'];
  title: string;
  what: D.Deadline['what'];
  day: string;
  time?: string;
  left: number; // days
  words: string; // "Apply by Friday"
  url?: string;
  late: boolean;
}
export { leftWords } from './lib/deadlines';

export const fullList = (now = Date.now()): D.Deadline[] => D.deadlines(S.state.events, live(), S.keyOf(new Date(now)), { now, dismissed: S.state.dismissed, todos: S.state.todos });

// Every open deadline, soonest first (late ones at the top).
export const openDeadlines = (now = Date.now()): OpenDeadline[] =>
  fullList(now).map(({ key, id, src, title, what, day, time, left, words, url, late }) => ({ key, id, src, title, what, day, ...(time ? { time } : {}), left, words, ...(url ? { url } : {}), late }));

// Done: on your own event itself, or for a linked one in the synced `dismissed` list. False when
// there's no such deadline open.
export function doneDeadline(key: string, now = Date.now()): boolean {
  const d = fullList(now).find((x) => x.key === key);
  if (!d) return false;
  if (d.src === 'own') return S.setEventDone(d.id, true);
  if (d.src === 'item') return !!S.stepItem(d.id);
  S.dismissWarning(D.closedKey(d));
  return true;
}

// The deadline of an event from another calendar, for its sheet: in words, whether it's done, and
// whether it can be marked done here yet (one far off could come back, see AHEAD).
export function linkedDeadline(e: LifeEvent, now = Date.now()): { key: string; words: string; left: number; done: boolean; canDo: boolean } | null {
  const d = D.deadlines({}, [D.linkedOf(e)], S.keyOf(new Date(now)), { now })[0];
  if (!d) return null;
  const done = Object.hasOwn(S.state.dismissed, D.closedKey(d));
  return { key: d.key, words: d.words, left: d.left, done, canDo: !done && fullList(now).some((x) => x.key === d.key) };
}

// Not again until tomorrow: gone from Needs you today, and reminded at 9:00 tomorrow.
export function snoozeDeadline(key: string, now = Date.now()): boolean {
  const d = fullList(now).find((x) => x.key === key);
  if (!d) return false;
  S.dismissWarning(`need:snooze:${S.keyOf(new Date(now))}:${D.needId(d)}`);
  return true;
}

// ---------- the reminders

export interface Planned {
  at: number;
  title: string;
  body: string;
  tag: string;
  kind: 'deadline' | 'event';
  ref: string; // a deadline's key, or the life log's id ('' for several at once)
  last?: boolean; // a deadline on its day: tomorrow is too late
}

// For deadlines and your other calendars' events, after `now` and up to `until`, soonest first.
// With reminders for other calendars off, their deadlines don't remind either.
export function calendarReminders(now: number, until: number): Planned[] {
  const st = S.state.settings;
  const details = !!st.notifyDetails;
  const quiet = quietOf(st);
  const open = fullList(now).filter((d) => d.src !== 'linked' || st.calRemind >= 0);
  const out: Planned[] = [];
  for (const r of D.deadlineReminders(open, now, until, { dismissed: S.state.dismissed, quiet })) out.push({ at: r.at, tag: r.tag, kind: 'deadline', ref: r.list.length === 1 ? r.list[0].key : '', ...(r.last ? { last: true } : {}), ...D.deadlineText(r, details) });
  const now_ = live();
  const standing = new Map(now_.map((l) => [l.id, l.status]));
  const { single, many } = D.together(D.linkedReminders(now_, S.state.events, st.calRemind, now, until, quiet), (id) => standing.get(id));
  for (const r of single) out.push({ at: r.at, tag: r.tag, kind: 'event', ref: r.id, ...reminderText(r, details) });
  for (const t of many) out.push({ at: t.at, tag: t.tag, kind: 'event', ref: '', ...D.togetherText(t, details) });
  return out.sort((a, b) => a.at - b.at || a.tag.localeCompare(b.tag));
}

// What the web app's morning message says about each of these days (lib/deadlines.ts, dayText): it's
// the one that comes with Arise closed. The words stay on the device. Not the maybes: only what
// they're doing.
export function dayLines(days: readonly string[], now = Date.now()): Record<string, { title: string; body: string }> {
  if (!days.length) return {};
  const start = (k: string) => S.parseKey(k).getTime();
  const list = fullList(now);
  const from = start(days[0]);
  const to = start(S.addDays(days[days.length - 1], 1));
  const by: Record<string, D.DayThing[]> = {};
  const put = (at: number, title: string, allDay: boolean) => {
    const d = new Date(at);
    (by[S.keyOf(d)] ||= []).push({ title, ...(allDay ? {} : { time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }) });
  };
  const sure = (status?: string) => status !== 'no' && status !== 'maybe';
  for (const o of occurrences(S.state.events, from, to)) {
    const e = S.state.events[o.id];
    if (o.start >= from && e && !e.by && sure(e.status)) put(o.start, o.title, !!o.allDay);
  }
  if (S.state.settings.calRemind >= 0) for (const l of live()) if (l.start >= from && l.start < to && sure(l.status) && !D.dueOf(l)) put(l.start, l.title, !!l.allDay);
  const out: Record<string, { title: string; body: string }> = {};
  for (const k of days) {
    const text = D.dayText(list, by[k] || [], k, !!S.state.settings.notifyDetails);
    if (text) out[k] = text;
  }
  return out;
}

// ---------- a tap on a notification's button (native.js, todo-alerts.js)

// What it did, in a few words to show ('' when there's nothing to say), and what to open: an event
// of your own, something on Your list, a day on the Calendar, or just the Calendar ({}).
export interface Did {
  said: string;
  open?: { event?: string; day?: string; item?: string };
}
export function doAct(a: Act, now = Date.now()): Did {
  if (a.kind === 'todo') {
    const t = S.state.todos[a.ref];
    if (!t || t.gone) return { said: '' };
    if (a.act === 'done') {
      if (!t.done) S.setTodoDone(t.id, true);
      return { said: `Done: ${t.title}` };
    }
    if (a.act === 'later' && !t.done) {
      const d = new Date(now + 60 * MIN);
      const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      S.editTodo(t.id, { day: S.keyOf(d), time });
      return { said: `Moved to ${time}: ${t.title}` };
    }
    return { said: '' };
  }
  if (a.kind === 'deadline') {
    const d = fullList(now).find((x) => x.key === a.ref);
    if (a.act === 'done') return { said: d && doneDeadline(d.key, now) ? `Done: ${d.title}` : '' };
    if (a.act === 'tomorrow') return { said: d && snoozeDeadline(d.key, now) ? `Back tomorrow: ${d.title}` : '' };
    return { said: '', open: !d ? {} : d.src === 'item' ? { item: d.id } : d.src === 'own' ? { event: d.id } : { day: d.day } };
  }
  const e = S.state.events[a.ref];
  if (e && !e.gone) return { said: '', open: { event: e.id } };
  const l = linked.find((x) => x.id === a.ref);
  return { said: '', open: l ? { day: S.keyOf(new Date(l.start)) } : {} };
}

// ---------- start

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
// Soon, but not for every event of a calendar that's just coming in.
function soon() {
  timer ||= setTimeout(
    () => {
      timer = null;
      void refresh({ maxAge: 0 });
    },
    Math.max(3000, readAt + MIN - Date.now()),
  );
}

// `did`: shows what a tap on a reminder did, and opens what it's about (app.js).
export function initDeadlines({ did }: { did: (d: Did) => void }) {
  if (started) return;
  started = true;
  const run = async (raw: unknown) => {
    const a = cleanAct(raw);
    if (!a) return;
    // Opened by the tap: the other calendars aren't read yet.
    if (a.kind !== 'todo') await refresh({ maxAge: 5 * MIN });
    did(doAct(a));
  };
  globalThis.window?.addEventListener('arise:act', (e) => void run((e as CustomEvent).detail));
  if (!N.isNative && globalThis.navigator && 'serviceWorker' in navigator) {
    const waiting = async () => {
      const reg = await navigator.serviceWorker.getRegistration?.().catch(() => undefined);
      if (reg?.scope) await run(await takeAct(reg.scope));
    };
    navigator.serviceWorker.addEventListener?.('message', (e) => {
      if (e.data?.type === 'ARISE_ACT') void waiting();
    });
    void waiting();
  }
  N.useCalendar(calendarReminders);
  ALERTS.useCalendar(calendarReminders);
  WR.useDays(dayLines);
  onDeadlinesChange(() => {
    if (N.isNative) void N.syncNotifications();
    else {
      ALERTS.planAlerts();
      WR.refresh();
    }
  });
  setTimeout(() => void refresh({ maxAge: 0 }), 3500);
  L.onChange((c) => {
    if (c.type === 'clear') {
      linked = [];
      listeners.forEach((fn) => fn());
    }
    soon();
  });
}
