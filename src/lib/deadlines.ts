// Deadlines: the things to do BY a day, from your own events (the `by` of an event, lib/events.ts)
// from what's on Your list with a date (lib/tracked.ts), and from calendars linked to Arise whose
// title or notes say so (lib/event-signs.ts). One keeps
// reminding until it's done, until where it stands answers it, or until it has passed. Pure: the
// same input always gives the same list (src/deadlines.ts gathers it).
//
// Done: on your own event it's `by.done`. A linked one can't be changed here, so its Done goes in
// the synced `dismissed` list, under the same key Needs you uses when it's dropped. Its key is made
// from its words and its day, the same on every device and in every calendar it's in.

import { dueInTitle, leadOf, unpackDue, type Found } from './event-signs';
import { liveEvents, occurrences, reminders, type By, type ByWhat, type CalEvents, type Reminder, type Status } from './events';
import { snoozeKey } from './needs';
import { outsideQuiet, type Quiet } from './quiet';
import type { Todos } from './todos';
import { items, stageOf, verbOf } from './tracked';

const MIN = 60_000;
const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const addDays = (k: string, n: number) => {
  const [y, m, d] = k.split('-').map(Number);
  return keyOf(new Date(y, m - 1, d + n, 12).getTime());
};
const at = (k: string, h: number, min = 0) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
};
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
const same = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

// ---------- events from other calendars, as needed here

export interface Linked {
  id: string; // the life log's
  title: string;
  start: number;
  end: number; // the same as the start when it has none
  allDay: boolean;
  url?: string;
  status?: Status;
  due?: Found; // what its notes said (the log doesn't keep them)
  location?: string;
}

// An event of the life log as one of these (source and kind already checked).
export function linkedOf(e: { id: string; title: string; at: number; end?: number; url?: string; meta?: Record<string, unknown> }): Linked {
  const out: Linked = { id: e.id, title: e.title, start: e.at, end: e.end && e.end > e.at ? e.end : e.at, allDay: e.meta?.allDay === true };
  if (e.url) out.url = e.url;
  const given = e.meta?.status;
  const status = given === 'maybe' || given === 'applied' || given === 'going' || given === 'no' ? given : leadOf(e.title)?.status;
  if (status) out.status = status;
  const due = unpackDue(e.meta?.due);
  if (due) out.due = due;
  if (typeof e.meta?.location === 'string' && e.meta.location) out.location = e.meta.location;
  return out;
}

// The day a linked one has to be done by: its own day, or the last of several.
const lastDay = (e: Linked) => keyOf(e.allDay && e.end > e.start ? e.end - 1 : e.start);
export function dueOf(e: Linked): (Found & { time?: string }) | null {
  const day = lastDay(e);
  const f = e.due || dueInTitle(e.title, day);
  if (!f) return null;
  if (e.allDay || f.day !== day) return f;
  const d = new Date(e.start);
  return { ...f, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

// ---------- the list

export interface Deadline {
  key: string; // stable: 'own:<event>', 'item:<to-do>' or 'linked:<hash>'
  id: string; // the event's, the thing on Your list's, or the life log's
  src: 'own' | 'item' | 'linked';
  title: string;
  what: ByWhat;
  day: string; // YYYY-MM-DD
  time?: string; // HH:MM
  left: number; // whole days from today (0 today, below 0 late)
  words: string; // "Apply by Friday"
  url?: string;
  late: boolean;
  status?: Status;
  verb?: string; // on Your list: what its date asks for ('' : it's on that day)
  next?: string; // and the next step
  at: number; // the last moment for it
}

export const LATE_OWN = 14; // days a late one of your own stays on the list
export const LATE_LINKED = 2; // and one from another calendar
// The key in `dismissed` that closes one: what Done puts there for a linked one, and Drop in Needs
// you for either. The day is in it, so a date that moves opens it again.
export const closedKey = (d: Pick<Deadline, 'key' | 'day'>) => `need:${needId(d)}`;
export const needId = (d: Pick<Deadline, 'key' | 'day'>) => `deadline:${d.key}:${d.day}`;

// Where it stands already answers it: they applied, they're going (so nothing to cancel), or
// they're not going at all. Not going still leaves something to cancel.
export function answered(what: ByWhat, status: Status | undefined): boolean {
  if (status === 'no') return what !== 'cancel';
  if (status === 'applied') return what === 'apply';
  if (status === 'going') return what === 'apply' || what === 'reply' || what === 'cancel';
  return false;
}

const last = (day: string, time?: string) => (time ? at(day, Number(time.slice(0, 2)), Number(time.slice(3))) : at(addDays(day, 1), 0) - MIN);

// Every open one, soonest first. `today` is the day it's worked out for; `now` the moment (none:
// the start of today, so nothing today is late yet).
export function deadlines(events: CalEvents, linked: readonly Linked[], today: string, { now = at(today, 0), dismissed = {}, todos = {} }: { now?: number; dismissed?: Record<string, unknown>; todos?: Todos } = {}): Deadline[] {
  const out: Deadline[] = [];
  const make = (d: Omit<Deadline, 'left' | 'late' | 'words' | 'at'>): Deadline => {
    const left = daysFrom(today, d.day);
    const end = last(d.day, d.time);
    return { ...d, left, at: end, late: end < now, words: wordsFor(d, today, end < now) };
  };
  const open = (d: Deadline, keep: number) => {
    if (answered(d.what, d.status) || Object.hasOwn(dismissed, closedKey(d))) return;
    // Past: a place not cancelled was kept, and one they weren't sure about was let go.
    if (d.late && (d.left < -keep || d.what === 'cancel' || (d.src === 'linked' && d.status === 'maybe'))) return;
    out.push(d);
  };
  const mine = new Set<string>(); // your own say what's left to do, even once done
  for (const e of liveEvents(events)) {
    if (!e.by) continue;
    mine.add(`${same(e.title)}|${e.by.day}`);
    if (e.by.done) continue;
    open(make({ key: `own:${e.id}`, id: e.id, src: 'own', title: e.title, what: e.by.what, day: e.by.day, ...(e.by.time ? { time: e.by.time } : {}), ...(e.url ? { url: e.url } : {}), ...(e.status ? { status: e.status } : {}) }), LATE_OWN);
  }
  for (const t of items(todos)) {
    if (!t.day) continue;
    mine.add(`${same(t.title)}|${t.day}`);
    if (t.done) continue;
    const verb = verbOf(t);
    const d = make({ key: `item:${t.id}`, id: t.id, src: 'item', title: t.title, what: 'other', day: t.day, ...(t.time ? { time: t.time } : {}), ...(t.url ? { url: t.url } : {}), verb, ...(t.next ? { next: t.next } : {}) });
    // One they went to is over, not late.
    if (!(d.late && !verb && stageOf(t) === 'yes')) open(d, LATE_OWN);
  }
  const seen = new Set<string>();
  for (const l of linked) {
    const due = dueOf(l);
    if (!due) continue;
    const id = `${same(l.title)}|${due.day}`;
    if (mine.has(id) || seen.has(id)) continue;
    seen.add(id);
    open(make({ key: `linked:${hash(id)}`, id: l.id, src: 'linked', title: l.title, what: due.what, day: due.day, ...(due.time ? { time: due.time } : {}), ...(l.url ? { url: l.url } : {}), ...(l.status ? { status: l.status } : {}) }), LATE_LINKED);
  }
  return out.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

// ---------- in words

const DO: Record<Exclude<ByWhat, 'other'>, string> = { apply: 'Apply', pay: 'Pay', cancel: 'Cancel', reply: 'Reply' };

export function dateWords(day: string, today: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const far = Math.abs(daysFrom(today, day)) > 300;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(far ? { year: 'numeric' } : {}) });
}
// "today", "tomorrow", "Friday", "12 May"
function dayWords(day: string, today: string): string {
  const left = daysFrom(today, day);
  if (left === 0) return 'today';
  if (left === 1) return 'tomorrow';
  const [y, m, d] = day.split('-').map(Number);
  return left > 1 && left < 7 ? new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long' }) : dateWords(day, today);
}

// What to do and by when, as seen on the day `today`.
export function wordsFor(d: Pick<By, 'what' | 'day' | 'time'> & { status?: Status; verb?: string }, today: string, late = daysFrom(today, d.day) < 0): string {
  const left = daysFrom(today, d.day);
  const time = d.time ? ` at ${d.time}` : '';
  if (late) return left >= 0 ? `Was due${time || ' today'}` : left === -1 ? 'Was due yesterday' : `Was due ${-left} days ago`;
  // On Your list, in that area's words ("Sign up by Friday", "Check back today").
  if (d.verb !== undefined) {
    const day = dayWords(d.day, today);
    if (left < 2) return d.verb ? `${d.verb} ${day}${d.time ? ` by ${d.time}` : ''}` : `${day.charAt(0).toUpperCase()}${day.slice(1)}${time}`;
    return d.verb ? `${d.verb} ${d.verb === 'Due' ? '' : 'by '}${day}${time}` : `On ${day}${time}`;
  }
  // Not going: cancelling is the only thing left to do about it.
  const orKeep = d.what === 'cancel' && d.status !== 'no' ? ', or keep it' : '';
  if (left === 0) {
    if (d.what === 'apply') return `Closes today${time}`;
    if (d.what === 'cancel') return `Last day to cancel${d.time ? ` (until ${d.time})` : ''}${orKeep}`;
    return `${d.what === 'other' ? 'Due' : DO[d.what]} today${d.time ? ` by ${d.time}` : ''}`;
  }
  const by = `${dayWords(d.day, today)}${time}`;
  return d.what === 'other' ? `Due ${by}` : `${DO[d.what]} by ${by}${orKeep}`;
}
export const leftWords = (left: number) => (left < 0 ? `${-left} ${left === -1 ? 'day' : 'days'} late` : left === 0 ? 'Today' : left === 1 ? '1 day left' : `${left} days left`);

// ---------- when to remind

export const BEFORE_DAYS = [7, 3, 1];
const HOUR_OF_DAY = 9;

export interface DeadlineReminder {
  at: number;
  tag: string; // one per reminder, the same every time it's planned
  list: Deadline[]; // the ones it's about: one, or 3 and more that would come at the same moment
  last: boolean; // on the day itself: tomorrow is too late
}

// 9:00 on 7, 3 and 1 days before and on the day, and 2 hours before when it has a time. Snoozed in
// Needs you or with "Tomorrow": nothing more that day, and again at 9:00 the next.
export function deadlineReminders(list: readonly Deadline[], now: number, until: number, { dismissed = {}, quiet = null }: { dismissed?: Record<string, unknown>; quiet?: Quiet | null } = {}): DeadlineReminder[] {
  const single: DeadlineReminder[] = [];
  for (const d of list) {
    if (d.late) continue;
    const times: number[] = [];
    if (d.time) times.push(d.at - 120 * MIN);
    for (const n of [0, ...BEFORE_DAYS]) {
      const t = at(addDays(d.day, -n), HOUR_OF_DAY);
      if (!times.some((x) => Math.abs(x - t) < 90 * MIN)) times.push(t);
    }
    const snoozed = (t: number) => Object.hasOwn(dismissed, snoozeKey(needId(d), keyOf(t)));
    for (let k = keyOf(now - DAY_MS), i = 0; i < 2; i++, k = addDays(k, 1)) {
      const t = at(addDays(k, 1), HOUR_OF_DAY);
      if (Object.hasOwn(dismissed, snoozeKey(needId(d), k)) && !times.includes(t)) times.push(t);
    }
    const when: number[] = [];
    for (const t of times) {
      if (t >= d.at || snoozed(t)) continue;
      const moved = outsideQuiet(t, d.at, quiet);
      if (moved <= now || moved > until || when.some((x) => Math.abs(x - moved) < 60 * MIN + 1)) continue;
      when.push(moved);
      single.push({ at: moved, tag: `due-${d.key}-${moved.toString(36)}`, list: [d], last: keyOf(moved) === d.day });
    }
  }
  // Three and more at one moment come as one.
  const by = new Map<number, DeadlineReminder[]>();
  for (const r of single) by.set(r.at, [...(by.get(r.at) || []), r]);
  const out: DeadlineReminder[] = [];
  for (const [t, rs] of by) {
    if (rs.length < 3) out.push(...rs);
    else out.push({ at: t, tag: `due-all-${t.toString(36)}`, list: rs.map((r) => r.list[0]).sort((a, b) => a.at - b.at), last: false });
  }
  return out.sort((a, b) => a.at - b.at || a.tag.localeCompare(b.tag));
}

// What it says, as seen on the day it comes. Plain on the lock screen unless details are on.
export function deadlineText(r: DeadlineReminder, details: boolean): { title: string; body: string } {
  const today = keyOf(r.at);
  const n = r.list.length;
  if (!details) return { title: r.last ? 'A deadline today' : n > 1 ? `${n} deadlines coming up` : 'A deadline coming up', body: 'Open Arise to see it.' };
  if (n > 1) return { title: `${n} deadlines coming up`, body: `${r.list.slice(0, 4).map((d) => `${d.title}: ${daysFrom(today, d.day) === 0 ? 'today' : dayWords(d.day, today)}`).join('. ')}${n > 4 ? `. And ${n - 4} more` : ''}.` };
  const d = r.list[0];
  const left = daysFrom(today, d.day);
  return { title: d.title, body: `${wordsFor(d, today, false)}.${d.next ? ` Next: ${d.next}.` : ''}${left > 1 ? ` ${leftWords(left)}.` : ''}` };
}

// ---------- one message for a whole day
//
// For the web app's morning reminder, the one that comes with Arise closed (web-reminders.ts):
// what's on that day, and the deadlines 7, 3 and 1 days off. Null when there's nothing to say.

export interface DayThing {
  title: string;
  time?: string; // '' or none: all day
}
export function dayText(list: readonly Deadline[], events: readonly DayThing[], day: string, details: boolean): { title: string; body: string } | null {
  const plain = (t: string) => t.replace(/^DEADLINE\b[:\s]*(?=\S)/, '');
  const due = list.filter((d) => !d.late && [0, ...BEFORE_DAYS].includes(daysFrom(day, d.day))).sort((a, b) => a.at - b.at);
  const now = due.filter((d) => d.day === day);
  const n = due.length + events.length;
  if (!n) return null;
  if (!details) {
    const count = (k: number, one: string, many: string) => (k ? [`${k} ${k === 1 ? one : many}`] : []);
    const words = [...count(now.length, 'deadline today', 'deadlines today'), ...count(events.length, 'thing on your calendar', 'things on your calendar'), ...count(due.length - now.length, 'deadline coming up', 'deadlines coming up')];
    return { title: words[0], body: `${words.length > 1 ? `Also ${words.slice(1).join(' and ')}. ` : ''}Open Arise to see ${n === 1 ? 'it' : 'them'}.` };
  }
  const lines = [
    ...now.map((d) => `${plain(d.title)}: ${wordsFor(d, day, false).toLowerCase()}`),
    ...events.map((e) => (e.time ? `${e.time} ${e.title}` : e.title)),
    ...due.filter((d) => d.day !== day).map((d) => `${plain(d.title)}: ${dayWords(d.day, day)}`),
  ];
  return { title: lines[0], body: lines.length > 1 ? `${lines.slice(1, 5).join('. ')}.${lines.length > 5 ? ` And ${lines.length - 5} more.` : ''}` : 'Open Arise to see it.' };
}

// ---------- reminders for what's in other calendars

// `min` minutes before one with a time; a whole-day one the evening before at 19:00 (one that
// covers several days, only before its first). Not for one that's among your own events too, one
// that's in two calendars (once is enough), one they're not going to, or a deadline, which has its
// own reminders.
export function linkedReminders(linked: readonly Linked[], events: CalEvents, min: number, now: number, until: number, quiet: Quiet | null = null): Reminder[] {
  if (min < 0) return [];
  const id = (title: string, start: number) => `${same(title)}|${start}`;
  const seen = new Set(occurrences(events, now - DAY_MS, until + 2 * DAY_MS).map((o) => id(o.title, o.start)));
  const days = new Set(linked.filter((l) => l.allDay).map((l) => `${same(l.title)}|${keyOf(l.start)}`));
  const out: Reminder[] = [];
  for (const l of [...linked].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))) {
    if (l.status === 'no' || seen.has(id(l.title, l.start)) || dueOf(l)) continue;
    seen.add(id(l.title, l.start));
    // Some calendars give each day of a long one on its own.
    if (l.allDay && days.has(`${same(l.title)}|${addDays(keyOf(l.start), -1)}`)) continue;
    const t = l.allDay ? at(addDays(keyOf(l.start), -1), 19) : l.start - min * MIN;
    const when = outsideQuiet(t, l.allDay ? l.start + DAY_MS - MIN : l.start, quiet, { starts: !l.allDay });
    if (when <= now || when > until) continue;
    out.push({ id: l.id, key: '', min: l.allDay ? 0 : min, at: when, title: l.title, start: l.start, allDay: l.allDay, ...(l.location ? { location: l.location } : {}), tag: `cal-${hash(id(l.title, l.start))}` });
  }
  // Something to go to (where it stands is set, like a hackathon) needs a plan for getting there:
  // the evening before too, even with a time.
  for (const l of linked) {
    if (l.allDay || !l.status || l.status === 'no' || dueOf(l)) continue;
    const tag = `cal-eve-${hash(id(l.title, l.start))}`;
    const eve = at(addDays(keyOf(l.start), -1), 19);
    const own = out.find((r) => r.id === l.id);
    if (eve <= now || eve > until || !seen.has(id(l.title, l.start)) || out.some((r) => r.tag === tag) || (own && Math.abs(own.at - eve) < 60 * MIN)) continue;
    if (occurrences(events, l.start - MIN, l.start + MIN).some((o) => id(o.title, o.start) === id(l.title, l.start))) continue;
    out.push({ id: l.id, key: 'eve', min: Math.round((l.start - eve) / MIN), at: eve, title: l.title, start: l.start, allDay: false, ...(l.location ? { location: l.location } : {}), tag });
  }
  return out.sort((a, b) => a.at - b.at || a.tag.localeCompare(b.tag));
}

// Three and more at one moment (the evening before a full day) come as one, the ones
// they're going to first.
const RANK: Record<string, number> = { going: 0, '': 1, applied: 2, maybe: 3 };
const PENDING: Record<string, string> = { applied: ' (not confirmed)', maybe: ' (maybe)' };
export interface Together {
  at: number;
  tag: string;
  list: { title: string; status?: Status; start: number; time?: string }[];
}
export function together(list: readonly Reminder[], statusOf: (id: string) => Status | undefined): { single: Reminder[]; many: Together[] } {
  const by = new Map<number, Reminder[]>();
  for (const r of list) by.set(r.at, [...(by.get(r.at) || []), r]);
  const full = new Set([...by].filter(([, rs]) => rs.length >= 3).map(([t]) => t));
  const many = [...full].map((t) => ({
    at: t,
    tag: `cal-all-${t.toString(36)}`,
    list: by
      .get(t)!
      .map((r) => ({ title: r.title, start: r.start, status: statusOf(r.id), ...(r.allDay ? {} : { time: new Date(r.start).toTimeString().slice(0, 5) }) }))
      .sort((a, b) => RANK[a.status || ''] - RANK[b.status || ''] || a.title.localeCompare(b.title)),
  }));
  return { single: list.filter((r) => !full.has(r.at)), many };
}
// Its name up to the first comma or bracket, with the time it starts when that's known.
const short = (x: { title: string; time?: string }, clock = true) => {
  const name = x.title.split(/\s*(?:, |\(|: )/)[0] || x.title;
  const time = x.time || /\b([01]?\d|2[0-3]):[0-5]\d\b/.exec(x.title)?.[0];
  return `${name.length > 44 ? `${name.slice(0, 42).replace(/[\s,;:.-]+$/, '')}…` : name}${clock && time ? ` ${time}` : ''}`;
};
export function togetherText(t: Together, details: boolean): { title: string; body: string } {
  const n = t.list.length;
  // Just before several that start together: the time says it, not the day.
  const at = t.list[0].time;
  if (at && t.list.every((x) => x.start === t.list[0].start) && keyOf(t.at) === keyOf(t.list[0].start)) {
    if (!details) return { title: `${n} things on your calendar at ${at}`, body: 'Open Arise to see them.' };
    return { title: `${n} things at ${at}`, body: `${t.list.slice(0, 4).map((x) => `${short(x, false)}${PENDING[x.status || ''] || ''}`).join('. ')}.${n > 4 ? ` And ${n - 4} more.` : ''}` };
  }
  const day = t.list.every((x) => keyOf(x.start) === keyOf(t.at)) ? 'today' : 'tomorrow';
  if (!details) return { title: `${n} things on your calendar ${day}`, body: 'Open Arise to see them.' };
  const sure = t.list.filter((x) => !x.status || x.status === 'going').length;
  return {
    title: `${n} things on your calendar ${day}${sure && sure < n ? `, ${sure} for sure` : ''}`,
    body: `${t.list.slice(0, 4).map((x) => `${short(x)}${PENDING[x.status || ''] || ''}`).join('. ')}.${n > 4 ? ` And ${n - 4} more.` : ''}`,
  };
}

// ---------- your own events' reminders, outside the quiet hours

export function ownReminders(events: CalEvents, now: number, until: number, quiet: Quiet | null = null): Reminder[] {
  // Not going: no reminders for it.
  const going = Object.values(events).some((e) => e.status === 'no') ? Object.fromEntries(Object.entries(events).filter(([, e]) => e.status !== 'no')) : events;
  if (!quiet) return reminders(going, now, until);
  return reminders(going, now - DAY_MS, until + DAY_MS)
    .map((r) => ({ ...r, at: outsideQuiet(r.at, r.allDay ? r.start + DAY_MS - MIN : r.start, quiet, { starts: !r.allDay, made: events[r.id]?.at || 0 }) }))
    .filter((r) => r.at > now && r.at <= until)
    .sort((a, b) => a.at - b.at || a.tag.localeCompare(b.tag));
}
