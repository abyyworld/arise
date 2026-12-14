// What Needs you (lib/needs.ts) is worked out from, gathered on this device: money owed, deadlines
// (src/deadlines.ts), your own events and the life log's calendars, the early warnings (src/ahead.ts), decisions to check back
// on, to-dos, and from the life log the last 2 weeks of mail, messages and your own notes (for
// replies owed and loose ends). Nothing here goes anywhere; a draft reply is the Player's choice
// (ai.js draftReply).

import * as S from './store';
import { fullList, linkedEvents } from './deadlines';
import * as A from './lib/ahead';
import * as NE from './lib/needs';
import { gather, logEvents } from './ahead';
import { looseEnds } from './lib/loose';
import * as L from './life/log';
import { personName, personOf } from './life/signals';
import { hasLifeStore } from './life/store-port';
import type { LifeEvent } from './life/types';

const MIN = 60_000;
const DAY_MS = 86_400_000;
const BACK = 15 * DAY_MS; // read back a day more than replies count, for the newest in a thread

// ---------- from the life log (read now and then, kept in memory)

let mail: NE.Mail[] = [];
let chats: NE.Chat[] = [];
let notes: { id: string; text: string; at: number }[] = [];
let readAt = 0;
let reading: Promise<void> | null = null;
const listeners: (() => void)[] = [];
export const onNeedsChange = (fn: () => void) => listeners.push(fn);

const LABEL = (e: LifeEvent) => (typeof e.meta?.labels === 'string' ? e.meta.labels.split(', ') : []);

// One Gmail email from the life log (connect/google.ts gmailEvent), or null.
export function mailOf(e: LifeEvent): NE.Mail | null {
  if (e.source !== 'email' || e.meta?.app !== 'gmail' || e.kind !== 'message') return null;
  const id = e.id.replace(/^email:gmail:/, '');
  const labels = LABEL(e);
  const sent = labels.includes('Sent') || typeof e.meta?.to === 'string';
  const from = typeof e.meta?.from === 'string' ? e.meta.from : '';
  // The title is "Email from Jane: the subject" (or "Emailed Jane: ..."): the subject is after the first ": ".
  const cut = e.title.indexOf(': ');
  const subject = cut >= 0 ? e.title.slice(cut + 2) : e.title;
  const out: NE.Mail = { id, at: e.at, from, subject: subject || '(no subject)', sent, important: labels.includes('Important') || labels.includes('Starred') };
  if (typeof e.meta?.thread === 'string') out.thread = e.meta.thread;
  if (e.detail) out.preview = e.detail;
  return out;
}

// One message in a chat app with its direction (Messages on the Mac, texts on Android), or null.
export function chatOf(e: LifeEvent): NE.Chat | null {
  if (e.kind !== 'message' || e.source === 'email' || e.meta?.channel === 'email') return null;
  const dir = e.meta?.direction;
  if (dir !== 'in' && dir !== 'out') return null;
  const who = personOf(e);
  if (!who) return null;
  const named = typeof e.meta?.name === 'string' ? e.meta.name.trim().slice(0, 60) : '';
  return { who, name: named || personName(e), at: e.at, out: dir === 'out', ...(e.meta?.group === true ? { group: true } : {}) };
}

// Reads them again when older than `maxAge`. Quietly does nothing in a build without the life log.
export async function refresh({ maxAge = 15 * MIN }: { maxAge?: number } = {}): Promise<void> {
  if (!hasLifeStore() || Date.now() - readAt < maxAge) return;
  if (reading) return reading;
  reading = (async () => {
    const now = Date.now();
    try {
      const msgs = await L.eventsBetween(now - BACK, now + MIN, { kinds: ['message'], limit: 20000 });
      mail = msgs.map(mailOf).filter((m): m is NE.Mail => !!m);
      chats = msgs.map(chatOf).filter((c): c is NE.Chat => !!c);
      notes = (await L.eventsBetween(now - 14 * DAY_MS, now + MIN, { sources: ['manual'] }))
        .filter((e) => e.kind === 'note' && typeof e.detail === 'string')
        .map((e) => ({ id: e.id, text: e.detail!, at: e.at }));
      readAt = Date.now();
    } catch {}
    listeners.forEach((fn) => fn());
  })().finally(() => (reading = null));
  return reading;
}

let started = false;
export function initNeeds() {
  if (started) return;
  started = true;
  setTimeout(() => void refresh({ maxAge: 0 }), 4500);
  L.onChange(() => void refresh({ maxAge: 5 * MIN }));
}

// ---------- the input

export function inputFor(now = Date.now()): NE.NeedsInput {
  const st = S.state;
  const today = S.keyOf(new Date(now));
  const todos = Object.values(st.todos);
  const events: NE.Timed[] = [];
  for (const o of S.eventsBetween(now, now + 2 * DAY_MS)) if (!o.allDay && o.end > o.start && o.status !== 'no') events.push({ id: `e:${o.id}:${o.key}`, title: o.title, start: o.start, end: o.end, ...(o.status ? { status: o.status } : {}), ...(o.by?.what === 'cancel' && !o.by.done && o.by.day >= today ? { cancelBy: o.by.day } : {}) });
  // Where one from another calendar stands, if its words say.
  const stands = new Map(linkedEvents().flatMap((l) => (l.status ? [[`${l.start}|${l.title.slice(0, 80)}`, l.status] as const] : [])));
  for (const b of logEvents(now - DAY_MS, now + 2 * DAY_MS)) {
    if (events.some((x) => x.start === b.start && x.title === b.title)) continue;
    const status = stands.get(`${b.start}|${b.title}`);
    if (status !== 'no') events.push({ id: `l:${b.start}:${b.title}`, title: b.title, start: b.start, end: b.end, ...(status ? { status } : {}) });
  }
  let deadlines: NE.NeedsInput['deadlines'] = [];
  try {
    deadlines = fullList(now);
  } catch {}
  let warnings: A.Warning[] = [];
  try {
    warnings = A.warnings(gather(now));
  } catch {}
  return {
    today,
    now,
    midnight: (day) => S.parseKey(day).getTime(),
    mail,
    chats,
    debts: Object.values(st.debts),
    deadlines,
    events,
    warnings,
    loose: looseEnds(notes, todos.filter((t) => !t.gone), st.dismissed),
    decisions: S.decisionsDue(today),
    todos,
    dismissed: st.dismissed,
  };
}

export const list = (now = Date.now()) => NE.needs(inputFor(now));

// Put away until tomorrow, or for good. Both are kept with the warnings put away, on every device.
export function snooze(n: NE.Need, now = Date.now()) {
  S.dismissWarning(NE.snoozeKey(n.id, S.keyOf(new Date(now))));
}
export function drop(n: NE.Need) {
  S.dismissWarning(n.drop);
}
