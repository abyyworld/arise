// Quiet hours for reminders: no to-do, event, deadline or next-step message inside them. Pure.
// The hours are the same pair the next-step messages always had (settings.quietFrom, quietTo);
// settings.quietAll makes the other reminders keep them too (on unless the Player turns it off).
//
// A reminder that falls inside moves to when they end, if what it's about is later than that.
// Otherwise it comes a little before they start. One thing always comes on time: the last hour's
// notice of something that really starts inside them (a night train, a call at 23:30).

export interface Quiet {
  from: string; // HH:MM
  to: string; // HH:MM, the next morning when it's before `from`
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const BEFORE = 5 * MIN; // how long before they start the moved ones come
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

const real = (q: Quiet | null | undefined): q is Quiet => !!q && TIME.test(q.from) && TIME.test(q.to) && q.from !== q.to;

// The quiet hours every reminder keeps, or null when there are none.
export function quietOf(s: { quietAll?: boolean; quietFrom?: string; quietTo?: string } | null | undefined): Quiet | null {
  const q = { from: s?.quietFrom || '', to: s?.quietTo || '' };
  return s?.quietAll && real(q) ? q : null;
}

export function inQuiet(t: number, quiet: Quiet | null): boolean {
  if (!real(quiet)) return false;
  const d = new Date(t);
  const m = d.getHours() * 60 + d.getMinutes();
  const a = mins(quiet.from);
  const b = mins(quiet.to);
  return a < b ? m >= a && m < b : m >= a || m < b;
}

// A clock time on the day of `t` or `off` days from it.
function clockOn(t: number, hhmm: string, off: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + off, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5))).getTime();
}
// On a day the clocks change, a clock time can come twice or never, so it's nudged by a minute at
// a time until it's really outside.
function settle(t: number, step: number, ok: (t: number) => boolean): number {
  for (let i = 0; i < 240 && !ok(t); i++) t += step;
  return t;
}

export interface QuietOpts {
  starts?: boolean; // `about` is the moment something starts (an event with a time)
  made?: number; // when it was written down: moved to before then, it would never come, so it stays
}

// When a reminder at `at` about something at `about` really comes.
export function outsideQuiet(at: number, about: number, quiet: Quiet | null, { starts = false, made = 0 }: QuietOpts = {}): number {
  if (!real(quiet) || !inQuiet(at, quiet)) return at;
  if (starts && inQuiet(about, quiet) && about >= at && about - at <= HOUR) return at;
  const d = new Date(at);
  const m = d.getHours() * 60 + d.getMinutes();
  const overnight = mins(quiet.from) > mins(quiet.to);
  const end = settle(clockOn(at, quiet.to, overnight && m >= mins(quiet.from) ? 1 : 0), MIN, (t) => t > at && !inQuiet(t, quiet));
  if (about > end) return end;
  const before = settle(clockOn(at, quiet.from, overnight && m < mins(quiet.to) ? -1 : 0) - BEFORE, -MIN, (t) => t < at && !inQuiet(t, quiet));
  return before <= made && at > made ? at : before;
}

// Next-step messages keep away too, moved to a little before. Most already do by themselves
// (lib/ahead.ts, lib/people.ts). The morning brief comes at the time the Player picked, and the end
// of a focus block when it ends.
export function quietNudges<T extends { at: number; tag?: string }>(list: readonly T[], quiet: Quiet | null): T[] {
  if (!quiet) return [...list];
  return list.map((n) => (/^(brief|focus)-/.test(n.tag || '') ? n : { ...n, at: outsideQuiet(n.at, n.at, quiet) }));
}
