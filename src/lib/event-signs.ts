// What a calendar event's own words say about it: a deadline ("DEADLINE GenHacks", "Apply by
// 12 May"), where it stands ("APPLIED", "WATCH"), and its link. Pure, English only, no AI. For
// events from other calendars and from calendar files, where that's only in the title or the notes.
//
// Careful on purpose: a word that only might mean a deadline is left alone, since a wrong one would
// keep reminding. Nothing here changes or drops any text.

import { BY_WHATS, STATUSES, cleanUrl, isDay, type ByWhat, type Status } from './events';

const pad = (n: number) => String(n).padStart(2, '0');

// ---------- a word in capitals at the start

const WORDS: Record<string, { status?: Status; what?: ByWhat }> = {
  APPLIED: { status: 'applied' },
  GOING: { status: 'going' },
  'NOT GOING': { status: 'no' },
  MAYBE: { status: 'maybe' },
  WATCH: { status: 'maybe' },
  PICK: { status: 'maybe' }, // one of a few, not picked yet
  'APPLY NOW': { what: 'apply' },
  APPLY: { what: 'apply' },
  REGISTER: { what: 'apply' },
  PAY: { what: 'pay' },
  RSVP: { what: 'reply' },
};
const LEAD = /^\s*[[(]?(NOT GOING|APPLY NOW|APPLIED|APPLY|GOING|MAYBE|WATCH|PICK|REGISTER|RSVP|PAY)(?![\w'’])[\])]?\s*([:.–-]\s+|\s+|$)/;

export interface Lead {
  status?: Status;
  what?: ByWhat;
  sure: boolean; // set apart from the rest ("APPLIED: CityHack"), so the title can do without it
  rest: string; // the text after it
}

// The word a calendar that keeps its own statuses puts first, or null. In capitals only, and never
// in a title that's all capitals ("GOING AWAY PARTY"), unless it's set apart ("GOING: ICRA").
export function leadOf(text: string): Lead | null {
  const m = LEAD.exec(text || '');
  if (!m) return null;
  const rest = text.slice(m[0].length).trim();
  const sure = /[:.–-]/.test(m[2]) || /^\s*[[(]/.test(m[0]);
  if (!sure && rest && !/[a-z]/.test(rest)) return null;
  return { ...WORDS[m[1]], sure, rest };
}

// Words that only say where it stands on an event, not on a deadline (there "MUST" means do it):
// "MUST. Your place is confirmed" and "You are in." in the notes, "(APPROVED)" in the title.
function softStatus(title: string, notes: string): Status | undefined {
  if (/^\s*MUST\s*[.:–-]/.test(notes) || /^\s*you(?:'re|’re| are) in\b\s*[.!,:]/i.test(notes) || /\((?:approved|accepted|confirmed)\)/i.test(title)) return 'going';
  return /^\s*VISA\s*[.:–-]/.test(notes) ? 'maybe' : undefined; // needs one first
}

// ---------- days written in words

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE = new RegExp(`^(?:(?:mon|tue(?:s)?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?,?\\s+)?(?:(\\d{4}-\\d{2}-\\d{2})|(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b\\.?(?:,?\\s+(\\d{4}))?|${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?)`, 'i');

// A day at the very start of the text ("12 May 2027", "Fri 12 May", "May 12", "2027-05-12"), or ''.
// With no year, the one that puts it nearest to `near`.
export function dayAt(text: string, near: string): string {
  const m = DATE.exec(text.trim());
  if (!m) return '';
  if (m[1]) return isDay(m[1]) ? m[1] : '';
  const d = Number(m[2] || m[6]);
  const mo = MONTHS.indexOf((m[3] || m[5]).slice(0, 3).toLowerCase()) + 1;
  const on = (y: number) => `${y}-${pad(mo)}-${pad(d)}`;
  const year = Number(m[4] || m[7] || 0);
  if (year) return isDay(on(year)) ? on(year) : '';
  const y = Number(near.slice(0, 4));
  const gap = (k: string) => Math.abs(Date.parse(k) - Date.parse(near));
  return [y - 1, y, y + 1].map(on).filter(isDay).sort((a, b) => gap(a) - gap(b))[0] || '';
}

// ---------- a deadline in the title

export interface Found {
  what: ByWhat;
  day: string;
}

const GUESS = /\b(est|estimated?|about|around|last year|tb[ac]|not set|unknown)\b/i;
// Places that close for the day, which nobody has to do anything about.
const SHUTS = /\b(shops?|stores?|offices?|library|schools?|nursery|campus|gym|pool|museum|bank|restaurant|caf[eé]|pub|bar|road|street|bridge|station|park|building|clinic|surgery|market)\b/i;

// Where the words that mean a deadline end, and what's to be done, or null.
function phrase(text: string): { what: ByWhat; after: string } | null {
  const by = /\b(apply|register|sign[ -]?up|enrol|pay|cancel|reply|respond|rsvp|submit)\s+(?:free\s+)?by\b[:\s]*/i.exec(text);
  if (by) {
    const v = by[1].toLowerCase();
    const what: ByWhat = v === 'pay' || v === 'cancel' ? v : /^(reply|respond|rsvp)$/.test(v) ? 'reply' : v === 'submit' ? 'other' : 'apply';
    return { what, after: text.slice(by.index + by[0].length) };
  }
  const m =
    /\bdeadline\b(?!\s+(?:day\b|passed|missed|extended|tb[ac]))[:\s]*(?:is\s+|on\s+)?/i.exec(text) ||
    /\bdue\b(?!\s+(?:to|diligence|course|process|north|south|east|west)\b)[:\s]*(?:on\s+|by\s+)?/i.exec(text) ||
    (SHUTS.test(text) && !/\b(applications?|registrations?|entry|entries|sign[ -]?ups?)\b/i.test(text) ? null : /\bcloses\b(?!\s+(?:early|at)\b)[:\s]*(?:on\s+)?/i.exec(text));
  if (!m) return null;
  const before = text.slice(0, m.index);
  if (/\b(no|without|after|before|until|past|missed|meet|met|extended|not|baby|in|est\.?|estimated|likely|usual)\s+(?:the\s+|a\s+|any\s+)?$/i.test(before)) return null;
  return { what: whatOf(text), after: text.slice(m.index + m[0].length) };
}

function whatOf(text: string): ByWhat {
  if (/\b(cancel|cancellation)\b/i.test(text)) return 'cancel';
  if (/\b(rsvp|reply)\b/i.test(text)) return 'reply';
  if (/\b(payment|invoice|rent|fees?|deposit|bills?|tax|instal?lment)\b/i.test(text)) return 'pay';
  if (/\b(applications?|apply|registrations?|register|sign[ -]?ups?|enrolment)\b/i.test(text)) return 'apply';
  return 'other';
}

// The deadline an event's title says it is, or null. `day`: the event's own day (its last, when it
// covers several), which is the deadline unless the title names another right after the words.
export function dueInTitle(title: string, day: string): Found | null {
  const lead = leadOf(title);
  // What's in brackets is an aside ("(est deadline early Aug)").
  const main = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const p = phrase(main);
  if (p) {
    if (GUESS.test(p.after.slice(0, 12))) return null;
    return { what: lead?.what || p.what, day: dayAt(p.after, day) || day };
  }
  // "APPLY: Summer school", "APPLY NOW CityHack": the day is when to have done it.
  if (lead?.what && lead.rest && (lead.sure || /^\s*[[(]?APPLY NOW/.test(title))) return { what: lead.what, day };
  return null;
}

// ---------- a deadline in the notes

const NOTE = /^(?:(application|registration|entry|submission|abstract|paper|payment|ticket|cancellation)s?\s+)?(deadline|due|closes?|apply by|register by|sign[ -]?up by|pay by|cancel(?: free)? (?:by|until)|free cancellation (?:by|until)|reply by|rsvp by)\b[:\s]*(?:is\s+|on\s+|by\s+)?/i;

// In the notes, only a line or a sentence that starts with the words and then names the day
// ("Apply by 12 May. ..."): notes talk about other things' deadlines too.
export function dueInNotes(notes: string, day: string): Found | null {
  for (const s of (notes || '').slice(0, 4000).split(/\n+|(?<=[.!?])\s+/)) {
    const text = s.trim();
    const m = NOTE.exec(text);
    if (!m) continue;
    const after = text.slice(m[0].length);
    const on = dayAt(after, day);
    if (!on || GUESS.test(text)) continue;
    const verb = /^(apply|register|sign)/i.test(m[2]) ? 'apply' : /^pay/i.test(m[2]) ? 'pay' : /cancel/i.test(m[2]) ? 'cancel' : /^(reply|rsvp)/i.test(m[2]) ? 'reply' : null;
    return { what: verb || whatOf(m[0]), day: on };
  }
  return null;
}

// ---------- the link

const TLD = /\.(?:com|org|net|io|ai|co|uk|eu|edu|gov|dev|app|me|xyz|tech|info|so|gg|to|de|fr|ch|it|es|nl|se|jp|sg|uz)$/i;

// The first web address in the notes, or a bare one that ends them ("... luma.com/encode").
export function linkIn(notes: string): string {
  const text = (notes || '').slice(0, 8000);
  const full = /https?:\/\/[^\s"'<>`\\]{3,1500}/i.exec(text);
  if (full) return cleanUrl(full[0].replace(/[).,;:!?\]]+$/, ''));
  const last = /(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,10})((?:\/[^\s"'<>`\\]*)?)$/i.exec(text.trim());
  return last && TLD.test(last[1]) ? cleanUrl(`https://${last[1]}${last[2]}`) : '';
}

// ---------- all of it, for an event read from another calendar or a calendar file

export interface Signs {
  status?: Status;
  due?: Found;
  url?: string;
}

// `given`: the calendar's own STATUS and URL, which count first (and X-ARISE-STATUS, for a calendar
// made with Arise in mind). Only TENTATIVE says anything:
// CONFIRMED is what calendar apps write on every event.
export function signsOf(e: { title: string; notes?: string; day: string }, given: { status?: string; url?: string; stands?: string } = {}): Signs {
  const out: Signs = {};
  const title = leadOf(e.title);
  const notes = leadOf(e.notes || '');
  const stands = STATUSES.find((s) => s === given.stands?.trim().toLowerCase());
  const status = stands || title?.status || notes?.status || (/^TENTATIVE$/i.test((given.status || '').trim()) ? 'maybe' : undefined);
  if (status) out.status = status;
  const named = dueInTitle(e.title, e.day);
  const due = named ? { ...named, what: notes?.what || named.what } : dueInNotes(e.notes || '', e.day);
  if (due) out.due = due;
  if (!status && (!due || due.what === 'other')) {
    const soft = softStatus(e.title, e.notes || '');
    if (soft && !(due && soft === 'maybe')) out.status = soft;
  }
  const url = cleanUrl(given.url) || linkIn(e.notes || '');
  if (url) out.url = url;
  return out;
}

// ---------- kept with a linked event (its `meta`), since the log doesn't keep the notes

// Puts them on an event a connector just read (its title, times, `meta.allDay` and own link set).
export function addSigns(e: { title: string; at: number; end?: number; url?: string; meta?: Record<string, string | number | boolean> }, notes: unknown, given: { status?: unknown; url?: string; stands?: string } = {}): void {
  const meta = (e.meta ||= {});
  const d = new Date(meta.allDay === true && e.end && e.end > e.at ? e.end - 1 : e.at);
  const plain = typeof notes === 'string' ? notes.replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ') : '';
  const s = signsOf({ title: e.title, notes: plain, day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }, { status: typeof given.status === 'string' ? given.status : '', url: given.url, stands: given.stands });
  if (s.status) meta.status = s.status;
  if (s.due) meta.due = packDue(s.due);
  if (!e.url && s.url && /^https:/i.test(s.url)) e.url = s.url;
}

export const packDue = (f: Found) => `${f.what} ${f.day}`;
export function unpackDue(v: unknown): Found | null {
  const [what, day] = typeof v === 'string' ? v.split(' ') : [];
  return BY_WHATS.includes(what as ByWhat) && isDay(day) ? { what: what as ByWhat, day } : null;
}
