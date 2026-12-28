// Needs you: the few things that need the Player now, in one list on Today, worked out on this
// device with no AI. Pure: everything comes in through `NeedsInput` (src/needs.ts gathers it from
// the store and the life log), so the same input always gives the same list.
//
// What counts: replies they owe (important mail and messages left unanswered for more than a day,
// within the last 2 weeks), money due within 3 days or late, deadlines within 3 days or late
// (lib/deadlines.ts), two things at once on the calendar, the early warnings (lib/ahead.ts), loose
// ends in their notes (lib/loose.ts), decisions to check back on (lib/decisions.ts) and to-dos past
// their day. Each can be snoozed until tomorrow or dropped; both go in the `dismissed` list, so
// every device knows.

import type { Warning } from './ahead';
import type { Deadline } from './deadlines';
import type { Decision } from './decisions';
import type { Debt } from './everyday';
import type { Status } from './events';
import { leftOf, money } from './everyday';
import type { Loose } from './loose';
import type { Todo } from './todos';

export type NeedKind = 'reply' | 'money' | 'deadline' | 'clash' | 'warning' | 'loose' | 'decision' | 'todo';

// One email from the life log (connect/google.ts), as needed here.
export interface Mail {
  id: string; // Gmail's message id
  at: number;
  thread?: string; // Gmail's thread id
  from: string; // the From header
  subject: string;
  preview?: string; // Gmail's preview of the first lines
  sent: boolean; // the Player sent it
  important: boolean; // Gmail marks it important, or they starred it
}

// One message in a chat app (Messages on the Mac, texts on Android), as needed here.
export interface Chat {
  who: string; // a stable key for the person (life/signals.ts personOf)
  name: string;
  at: number;
  out: boolean; // the Player sent it
  group?: boolean;
}

// Something at a fixed time: your own events and the life log's calendars.
export interface Timed {
  id: string; // stable
  title: string;
  start: number;
  end: number;
  status?: Status; // where it stands (none: it's on)
  cancelBy?: string; // it can still be cancelled until this day (YYYY-MM-DD)
}

export interface NeedsInput {
  today: string; // YYYY-MM-DD
  now: number;
  midnight: (day: string) => number;
  mail: readonly Mail[];
  chats: readonly Chat[];
  debts: readonly Debt[];
  deadlines?: readonly Deadline[]; // the open ones, soonest first
  events: readonly Timed[];
  warnings: readonly Warning[];
  loose: readonly Loose[];
  decisions: readonly Decision[]; // the ones due to check back on
  todos: readonly Todo[];
  dismissed: Record<string, unknown>;
}

export interface Need {
  id: string; // stable for the same thing in the same state
  kind: NeedKind;
  title: string;
  why: string; // one short line under it
  score: number; // higher is more urgent
  drop: string; // the key put in `dismissed` when it's dropped
  ref: string; // the thing it's about: a debt's, to-do's or decision's id, a warning's id, a loose end's id
  body?: string; // more, for when it's opened (a warning's full text)
  mail?: { from: string; name: string; subject: string; preview: string; thread: string };
  who?: string; // money: the person, as written
  cur?: string; // money: the currency
  clash?: [Timed, Timed];
  due?: { key: string; src: Deadline['src']; id: string; url?: string }; // a deadline: which one
}

export const MAX_SHOWN = 6;
const MIN = 60_000;
const DAY_MS = 86_400_000;
export const REPLY_AFTER = DAY_MS; // a reply is owed once it has waited a day
export const REPLY_WITHIN = 14 * DAY_MS; // and no longer once it's 2 weeks old
const MONEY_AHEAD = 3; // days
const DEADLINE_AHEAD = 3; // days
const CLASH_AHEAD = 2 * DAY_MS;
const NOREPLY = /\b(no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster|bounce)\b/i;

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};
const daysFrom = (a: string, b: string) => {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS);
};
const keyOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const hhmm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
// "today", "yesterday", "3 days ago"
const ago = (day: string, today: string) => {
  const n = daysFrom(day, today);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
};

// The name in a From header: "Jane Doe" <jane@example.com> gives Jane Doe, and a bare address
// stays as it is.
export function senderName(header: string): string {
  const h = (header || '').trim();
  if (!h) return 'someone';
  const m = /^\s*(?:"((?:[^"\\]|\\.)*)"|([^<,"]*?))\s*(?:<([^>]*)>)?\s*(?:,|$)/.exec(h);
  const name = (m?.[1] ?? m?.[2] ?? '').replace(/\\(.)/g, '$1').trim();
  return (name || (m?.[3] ?? '').trim() || h.split(',')[0].trim()).slice(0, 80);
}

// ---------- replies owed

// Mail: per thread, the newest important message they got, when nothing they sent in that thread
// came after it, it's more than a day old and less than 2 weeks. Messages: per person, when the
// last message was theirs, not in a group. Automatic senders (no-reply) never count.
export function repliesOwed(mail: readonly Mail[], chats: readonly Chat[], now: number, today = keyOf(now)): Need[] {
  const out: Need[] = [];
  const threads = new Map<string, Mail[]>();
  for (const m of mail) {
    const t = m.thread || `m:${m.id}`;
    const list = threads.get(t) || [];
    list.push(m);
    threads.set(t, list);
  }
  for (const list of threads.values()) {
    const got = list.filter((m) => !m.sent).sort((a, b) => b.at - a.at)[0];
    if (!got || !got.important || NOREPLY.test(got.from)) continue;
    if (list.some((m) => m.sent && m.at > got.at)) continue;
    const age = now - got.at;
    if (age <= REPLY_AFTER || age > REPLY_WITHIN) continue;
    const name = senderName(got.from);
    const day = keyOf(got.at);
    const id = `reply:${got.id}`;
    out.push({
      id,
      kind: 'reply',
      title: `Reply to ${name}`,
      why: `${got.subject} · ${ago(day, today)}`,
      score: 65 + Math.min(10, Math.floor(age / DAY_MS)),
      drop: `need:${id}`,
      ref: got.id,
      mail: { from: got.from, name, subject: got.subject, preview: got.preview || '', thread: got.thread || '' },
    });
  }
  const people = new Map<string, Chat>();
  for (const c of chats) {
    const last = people.get(c.who);
    if (!last || c.at > last.at) people.set(c.who, c);
  }
  for (const c of people.values()) {
    if (c.out || c.group || !c.who) continue;
    const age = now - c.at;
    if (age <= REPLY_AFTER || age > REPLY_WITHIN) continue;
    const id = `chat:${hash(c.who)}:${c.at}`;
    out.push({
      id,
      kind: 'reply',
      title: `Write back to ${c.name || 'them'}`,
      why: `Their last message was ${ago(keyOf(c.at), today)}`,
      score: 62 + Math.min(10, Math.floor(age / DAY_MS)),
      drop: `need:${id}`,
      ref: c.who,
    });
  }
  return out;
}

// ---------- money due

// Money you owe, or money owed to you, due within 3 days or already late.
export function moneyDue(debts: readonly Debt[], today: string): Need[] {
  const out: Need[] = [];
  for (const d of debts) {
    if (d.gone || d.settled || !d.due) continue;
    const left = daysFrom(today, d.due);
    if (left > MONEY_AHEAD) continue;
    const amount = money(leftOf(d), d.cur);
    const when = left < 0 ? `${-left === 1 ? '1 day' : `${-left} days`} late` : left === 0 ? 'Due today' : left === 1 ? 'Due tomorrow' : `Due in ${left} days`;
    const id = `money:${d.id}:${d.due}`;
    out.push({
      id,
      kind: 'money',
      title: d.dir === 'owe' ? `Pay ${d.who} back ${amount}` : `${d.who} owes you ${amount}`,
      why: [when, d.what || ''].filter(Boolean).join(' · '),
      score: left < 0 ? 90 + Math.min(5, -left) : left === 0 ? 88 : 86 - 2 * left,
      drop: `need:${id}`,
      ref: d.id,
      who: d.who,
      cur: d.cur,
    });
  }
  return out;
}

// ---------- deadlines

// What has to be done by a day within the next 3, or should have been.
export function deadlinesDue(list: readonly Deadline[]): Need[] {
  return list
    .filter((d) => d.late || d.left <= DEADLINE_AHEAD)
    .map((d) => {
      const id = `deadline:${d.key}:${d.day}`; // (lib/deadlines.ts needId)
      const left = d.late || d.left < 2 ? '' : `${d.left} days left`;
      const sure = d.status === 'maybe' ? -10 : 0; // one they're not sure about matters less
      return {
        id,
        kind: 'deadline' as const,
        title: d.title,
        why: [d.words, left, d.next ? `Next: ${d.next}` : ''].filter(Boolean).join(' · '),
        score: sure + (d.late ? 82 + Math.max(-10, d.left) : d.left === 0 ? 92 : 88 - 4 * d.left),
        drop: `need:${id}`,
        ref: d.id,
        due: { key: d.key, src: d.src, id: d.id, ...(d.url ? { url: d.url } : {}) },
      };
    });
}

// ---------- two things at once

// Can one of them still go? One with a day to cancel by first, then one they're not sure about,
// then one they only applied for.
const loose = (e: Timed, today: string) => (e.cancelBy && e.cancelBy >= today ? 3 : e.status === 'maybe' ? 2 : e.status === 'applied' ? 1 : 0);
const dayText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

// Timed things that overlap, starting in the next 2 days (the same thing twice, from two
// calendars, doesn't count). Applying for everything and cancelling later is fine: when one of the
// two can still go, it's only a low note that says which, and nothing when neither is settled.
export function clashes(events: readonly Timed[], now: number, today = keyOf(now)): Need[] {
  const list = events.filter((e) => e.end > e.start && e.end > now && e.start < now + CLASH_AHEAD).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  const out: Need[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (b.start >= a.end) break;
      if (a.title.trim().toLowerCase() === b.title.trim().toLowerCase() && a.start === b.start) continue;
      const id = `clash:${hash(`${a.id}|${b.id}`)}:${a.start}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const [la, lb] = [loose(a, today), loose(b, today)];
      if (a.status === 'maybe' && b.status === 'maybe') continue;
      if (la || lb) {
        const x = la >= lb ? a : b;
        const how = x.cancelBy && x.cancelBy >= today ? `You can cancel ${x.title} until ${dayText(x.cancelBy)}.` : x.status === 'maybe' ? `You're not sure about ${x.title} yet.` : `You can still cancel ${x.title}.`;
        out.push({ id, kind: 'clash', title: `${a.title} and ${b.title} are on the same day`, why: how, score: 30, drop: `need:${id}`, ref: `${a.id}|${b.id}`, clash: [a, b] });
        continue;
      }
      const day = keyOf(b.start);
      const when = day === today ? 'Today' : daysFrom(today, day) === 1 ? 'Tomorrow' : day;
      out.push({
        id,
        kind: 'clash',
        title: `${a.title} and ${b.title} overlap`,
        why: `${when} at ${hhmm(b.start)}`,
        score: day === today ? 95 : 80,
        drop: `need:${id}`,
        ref: `${a.id}|${b.id}`,
        clash: [a, b],
      });
    }
  }
  return out;
}

// ---------- the rest

function fromWarnings(warns: readonly Warning[]): Need[] {
  return warns.map((w) => ({
    id: `warn:${w.id}`,
    kind: 'warning' as const,
    title: w.title,
    why: w.body,
    body: w.body,
    score: 60 + Math.min(14, w.weight),
    drop: w.id, // put away here is put away in Heads up too
    ref: w.id,
  }));
}

function fromLoose(ends: readonly Loose[], today: string): Need[] {
  return ends.map((l) => ({
    id: `loose:${l.id}`,
    kind: 'loose' as const,
    title: l.text,
    why: `From your note ${ago(keyOf(l.at), today)}`,
    score: 35,
    drop: `q:loose:${l.id}`, // the same as answering it in A quick one
    ref: l.id,
  }));
}

function fromDecisions(list: readonly Decision[]): Need[] {
  return list.map((d) => {
    const id = `decision:${d.id}:${d.checkOn || ''}`;
    return {
      id,
      kind: 'decision' as const,
      title: `How did it go? ${d.question}`,
      why: d.chose ? `You chose ${d.chose}` : 'Time to check back',
      score: 45,
      drop: `need:${id}`,
      ref: d.id,
    };
  });
}

function lateTodos(todos: readonly Todo[], today: string, now: number, midnight: (day: string) => number): Need[] {
  const out: Need[] = [];
  for (const t of todos) {
    if (t.gone || t.done || t.area || !t.day || t.day > today) continue; // (Your list's are deadlines)
    let why = '';
    if (t.day < today) why = `Was due ${ago(t.day, today)}`;
    else if (t.time) {
      const [h, m] = t.time.split(':').map(Number);
      if (midnight(t.day) + (h * 60 + m) * MIN > now) continue;
      why = `Was due at ${t.time}`;
    } else continue;
    const late = Math.max(0, daysFrom(t.day, today));
    const id = `todo:${t.id}:${t.day}`;
    out.push({ id, kind: 'todo', title: t.title, why, score: 60 + Math.min(10, late) + (t.big ? 10 : 0), drop: `need:${id}`, ref: t.id });
  }
  return out;
}

// ---------- snoozed and dropped

// Snoozed today: back tomorrow. The day is in the key, so yesterday's snooze no longer counts.
export const snoozeKey = (id: string, today: string) => `need:snooze:${today}:${id}`;

export function hidden(n: Need, dismissed: Record<string, unknown>, today: string): boolean {
  return Object.hasOwn(dismissed, n.drop) || Object.hasOwn(dismissed, snoozeKey(n.id, today));
}

// Everything that needs them now, most urgent first, without what they snoozed today or dropped:
// at most `max`.
export function needs(input: NeedsInput, max = MAX_SHOWN): Need[] {
  const { today, now } = input;
  const all = [
    ...repliesOwed(input.mail, input.chats, now, today),
    ...moneyDue(input.debts, today),
    ...deadlinesDue(input.deadlines || []),
    ...clashes(input.events, now, today),
    ...fromWarnings(input.warnings),
    ...fromLoose(input.loose, today),
    ...fromDecisions(input.decisions),
    ...lateTodos(input.todos, today, now, input.midnight),
  ];
  const seen = new Set<string>();
  return all
    .filter((n) => !hidden(n, input.dismissed, today) && !seen.has(n.id) && seen.add(n.id))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, max));
}

// ---------- a reply's draft

// Gmail's own page for a thread (the id is checked: only Gmail's hex ids).
export const gmailLink = (thread: string) => (/^[0-9a-f]{6,40}$/i.test(thread) ? `https://mail.google.com/mail/u/0/#inbox/${thread}` : 'https://mail.google.com/mail/u/0/#inbox');

// What Write it my way gets for a draft: who it's from, the subject and Gmail's preview, nothing
// else of theirs.
export function replyNotes(mail: { name: string; subject: string; preview: string }): string {
  return [`Write my reply to an email I got from ${mail.name}.`, `Subject: ${mail.subject}`, mail.preview ? `It starts: ${mail.preview}` : '', 'Answer what it asks, briefly. Where I would need to decide something, leave a short gap in [brackets] for me to fill in.']
    .filter(Boolean)
    .join('\n');
}

// ---------- a next-step message for money due

// Money they owe that's due on `day`, as one message at `at` (lib/ahead.ts nudgesFor fits it in
// with the rest). Plain words on the lock screen unless details are on.
export function moneyNudge(debts: readonly Debt[], day: string, at: number, details: boolean): { at: number; title: string; body: string; tag: string }[] {
  const due = debts.filter((d) => !d.gone && !d.settled && d.dir === 'owe' && d.due === day);
  if (!due.length) return [];
  const one = due.length === 1 ? due[0] : null;
  return [
    {
      at,
      title: !details ? 'Money due today' : one ? `Pay ${one.who} back today` : `${due.length} people to pay back today`,
      body: !details ? 'Open Arise to see it.' : due.map((d) => `${d.who}: ${money(leftOf(d), d.cur)}${d.what ? ` for ${d.what}` : ''}`).join(', '),
      tag: `money-${day}`,
    },
  ];
}
