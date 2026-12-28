// Things for Your list out of a file someone already keeps: a table or a list in a notes file
// (Markdown), a spreadsheet saved as CSV, or JSON. Read on the device with no AI. Nothing is added
// by itself: the screen shows what was found first (list-import-ui.js).
//
// Left out: what's past, what's on the list already (or was, and was dropped), finished lines, and
// anything that looks like health, a password, a booking or a bank card, notes included.

import { cleanUrl } from './events';
import type { Todos } from './todos';
import { closes, guessArea, parseItem, type Area, type Stage } from './tracked';
import { findWhen, keyOf } from './when';

export interface Found {
  id: string; // the same for the same thing every time, so it's never added twice
  title: string;
  area: Area | null; // null: the person picks
  stage?: Stage;
  day?: string;
  time?: string;
  url?: string;
  notes?: string;
}
export interface Reading {
  found: Found[];
  past: number;
  known: number; // on the list already, or dropped before
  kept: number; // left out: looked private
}

const MAX_TEXT = 3_000_000;

const PRIVATE =
  /\b(passwords?|passcode|pass ?phrase|pin (?:code|number)|api key|secret key|token|2fa|one[- ]time code|recovery code|sort code|account number|iban|cvv|(?:visa|mastercard|amex|card) ending|passport|booking (?:ref|reference|code|number)|confirmation (?:code|number)|pnr|e-?ticket|boarding pass|check[- ]?in (?:online|opens)|doctors?|gp|nhs|clinic|hospital|dentist|prescription|medication|medicine|tablets|therapy|therapist|diagnos\w+|symptoms?|blood test|vaccin\w+|surgery|counsell?ing)\b/i;
export const looksPrivate = (s: string) => PRIVATE.test(s) || /\b(?:\d[ -]?){13,19}\b/.test(s);

const hash = (s: string) => {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < s.length; i++) {
    a = (Math.imul(a, 33) ^ s.charCodeAt(i)) >>> 0;
    b = (Math.imul(b, 33) + s.charCodeAt(i)) >>> 0;
  }
  return a.toString(36) + b.toString(36);
};
const same = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// The page, without what only says where the link was found.
const page = (u?: string) => {
  if (!u) return '';
  try {
    const x = new URL(u);
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref$|si$)/i.test(k)) x.searchParams.delete(k);
    return `${x.host.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`.toLowerCase();
  } catch {
    return '';
  }
};
export const idOf = (title: string) => `imp-${hash(same(title))}`;

// ---------- plain words out of Markdown

const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/;
const URL_IN = /https?:\/\/[^\s"'<>`\\)|\]]+/i;
const plain = (s: string) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s"'<>`\\)|\]]+/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/(\*\*|__|`|~~)/g, '')
    .replace(/(^|\s)[*_](\S[^*_]*\S)[*_](?=\s|[.,;:!?]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
const linkIn = (s: string) => cleanUrl((LINK.exec(s)?.[2] || URL_IN.exec(s)?.[0] || '').replace(/[.,;:!?]+$/, ''));

interface Row {
  title: string;
  when: string; // the words its day is in
  url?: string;
  notes?: string;
  hint: string; // the heading or the column that says what kind of thing it is
  done?: boolean;
  stage?: Stage;
}

// ---------- tables

const IS_DATE = /^(date|day|when|deadline|due|by|closes|closing|apply by|dates?|start|starts)\b/i;
const IS_TITLE = /^(what|name|title|event|programme|program|opportunity|opportunities|company|role|project|post|paper|place|item|thing|topic)\b/i;
const IS_NOTES = /^(details?|notes?|fit|why|about|description|comment|summary)\b/i;
const IS_KIND = /^(type|area|kind|category)\b/i;
const IS_URL = /^(link|url|page|website|apply link|source)\b/i;
const IS_STATE = /^(status|state|done|stage)\b/i;
const FINISHED = /^(done|x|closed|dropped|rejected|declined|cancelled|canceled|finished|no|not going|skip(ped)?|missed)\b/i;
const STATES: [RegExp, Stage][] = [
  [/^(applied|submitted|sent|requested|waitlist(ed)?|waiting|pending|asked|invited)\b/i, 'waiting'],
  [/^(going|accepted|approved|confirmed|got it|offer|yes)\b/i, 'yes'],
  [/^(applying|started|in progress|writing|draft|talking|doing)\b/i, 'doing'],
];
const stageIn = (s: string) => STATES.find(([re]) => re.test(s))?.[1];

function fromTable(head: string[], rows: string[][], hint: string): Row[] {
  const at = (re: RegExp, not: number[] = []) => head.findIndex((h, i) => re.test(plain(h)) && !not.includes(i));
  const date = at(IS_DATE);
  let title = at(IS_TITLE);
  if (title < 0) title = head.findIndex((_, i) => i !== date);
  if (title < 0) return [];
  const [notes, kind, url, state] = [at(IS_NOTES), at(IS_KIND), at(IS_URL), at(IS_STATE)];
  return rows.map((c) => {
    const cell = (i: number) => (i >= 0 ? c[i] || '' : '');
    return {
      title: cell(title),
      when: cell(date),
      url: linkIn(cell(url)) || (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(cell(url).trim()) ? cleanUrl(cell(url)) : '') || linkIn(cell(title)) || linkIn(c.join(' ')) || undefined,
      notes: plain(cell(notes)),
      hint: `${plain(cell(kind))} ${hint}`,
      done: FINISHED.test(plain(cell(state))) || (/^done$/i.test(plain(head[state] || '')) && /^(yes|true|1)$/i.test(plain(cell(state)))),
      stage: stageIn(plain(cell(state))),
    };
  });
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((s) => s.replace(/\\\|/g, '|').trim());

// "Founders drinks, London, Thu 14 Jan, 18:00": the name without its day at the end.
const undated = (s: string) => s.replace(/^[\s,.;:–-]+/, '').replace(/,?\s*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,? )?\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?: 20\d\d)?(?:,? \d{1,2}[:.]\d\d(?: ?(?:to|-|–) ?\d{1,2}[:.]\d\d)?)?$/i, '') || s;

// What a line starts with when it's about the thing above, not a thing itself.
const LABEL = /^\W*(?:(?:why|how|waste|still|what|where|when|who)(?: \w+){0,2}|notes?|cost|price|links?|sources?|places|papers?|code|crowding|checked|coverage|updates?)\W*$/i;

function fromMarkdown(text: string): Row[] {
  const out: Row[] = [];
  const lines = text.split(/\r?\n/);
  const heads: string[] = [];
  let code = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) code = !code;
    if (code) continue;
    const h = /^(#{1,6})\s+(.+)/.exec(line);
    if (h) {
      heads.length = h[1].length - 1;
      heads[h[1].length - 1] = plain(h[2]);
      continue;
    }
    const hint = heads.filter(Boolean).reverse().join(' ');
    if (line.includes('|') && /^[\s|:-]+$/.test(lines[i + 1] || '') && (lines[i + 1] || '').includes('-')) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
      i--;
      out.push(...fromTable(head, rows, hint));
      continue;
    }
    // A line of a list: "- Something, 12 Jan https://…". The bold words, or the words before the
    // first stop, are its name; only one with a day or a link is a thing to keep track of.
    const b = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.+)/.exec(line);
    if (!b) continue;
    const body = b[2];
    const url = linkIn(body) || undefined;
    const bold = /^\*\*(.+?)\*\*|^__(.+?)__/.exec(body);
    const name = plain((bold?.[1] || bold?.[2] || LINK.exec(body)?.[1] || plain(body).split(/(?<=[\p{Ll}\d)])[.:;] /u)[0]).replace(/[.:;,]+$/, ''));
    const words = plain(body);
    if (!url && !dayIn(words)) continue;
    // "**Why it fits:** …" is a label, not a thing.
    if (bold && /^\s*:|:\s*$/.test((bold[1] || bold[2]).slice(-1) + body.slice(bold[0].length, bold[0].length + 1)) && !dayIn(name) && name.split(' ').length < 5 && !LINK.test(bold[0])) continue;
    if (LABEL.test(name)) continue;
    out.push({ title: undated(name), when: words, url, notes: words === name ? '' : words, hint, done: /x/i.test(b[1] || '') });
  }
  return out;
}

// ---------- spreadsheets

export function csvRows(text: string): string[][] {
  const first = text.slice(0, text.indexOf('\n') + 1 || undefined);
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && !cell) q = true;
    else if (c === sep) row.push(cell), (cell = '');
    else if (c === '\n') row.push(cell.replace(/\r$/, '')), rows.push(row), (row = []), (cell = '');
    else cell += c;
  }
  if (cell || row.length) row.push(cell.replace(/\r$/, '')), rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

// ---------- JSON: a list of { title, area, day, url, notes }, on its own or under "items"

function fromJson(text: string): Row[] {
  const raw = JSON.parse(text) as unknown;
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? (raw as { items?: unknown }).items : null;
  if (!Array.isArray(list)) return [];
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return list
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x) => ({ title: s(x.title) || s(x.name), when: s(x.day) || s(x.date) || s(x.deadline), url: linkIn(s(x.url) || s(x.link)) || undefined, notes: s(x.notes), hint: s(x.area) || s(x.type), done: x.done === true }));
}

// ---------- all together

// The day in some words. Only a real date: "tomorrow" in an old file isn't tomorrow any more.
function dayIn(text: string, now = new Date()): { day: string; time?: string } | null {
  const t = text.replace(/\b(today|tonight|tomorrow|tmrw|tmr|next week|day after tomorrow|this (?:morning|afternoon|evening))\b/gi, ' ').replace(/\b(?:on|by|this|next|for )?\s*(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/gi, ' ');
  // "12 to 17 Sep 2027": the first day.
  const w = findWhen(t.replace(/\b(\d{1,2})(?:st|nd|rd|th)? ?(?:to|-|–|and) ?\d{1,2}(?:st|nd|rd|th)? (?=[A-Z][a-z]{2})/g, '$1 '), now);
  // (Only a time on its own gives today.)
  if (!w.day || !(/\d{4}-\d{2}-\d{2}/.test(t) || /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(t))) return null;
  return { day: w.day, ...(w.time ? { time: w.time } : {}) };
}
// A date with no year that has just gone reads as next year's: in a file it's a past one.
const justGone = (text: string, day: string, now: Date) => !/\b20\d\d\b/.test(text) && Date.parse(day) - now.getTime() > 300 * 86_400_000;

const HINT: [RegExp, Area][] = [
  [/\btrials?\b|\bpilots?\b/i, 'trial'],
  [/\bposts?\b|\bposting\b|\bvideos?\b/i, 'post'],
  [/\bevents?\b|\bhackathons?\b|\bmeetups?\b/i, 'event'],
  [/\bplaces?\b|\bhous(?:e|es|ing)\b|\bresidenc(?:y|ies)\b/i, 'place'],
  [/\bresearch\b|\bpapers?\b|\bconferences?\b/i, 'research'],
  [/\bappl(?:y|ications?)\b|\bopportunit(?:y|ies)\b|\bprogrammes?\b|\bfellowships?\b|\bgrants?\b|\bjobs?\b/i, 'apply'],
];
const areaOf = (title: string, hint: string, file: string): Area | null => guessArea(title) || HINT.find(([re]) => re.test(hint))?.[1] || HINT.find(([re]) => re.test(file))?.[1] || null;

// The ones not on the list already (by name, by page or by id), and not dropped before.
export function stillNew(found: readonly Found[], todos: Todos, dismissed: Record<string, unknown> = {}): Found[] {
  const have = Object.values(todos).filter((t) => !t.gone);
  const ids = new Set(have.map((t) => t.id));
  const titles = new Set(have.map((t) => same(t.title)));
  const pages = new Set(have.map((t) => page(t.url)).filter(Boolean));
  return found.filter((f) => !ids.has(f.id) && !Object.hasOwn(dismissed, `find:${f.id}`) && !titles.has(same(f.title)) && !(f.url && pages.has(page(f.url))));
}

export function readList(text: string, file: string, todos: Todos, { now = new Date(), dismissed = {} }: { now?: Date; dismissed?: Record<string, unknown> } = {}): Reading {
  const src = text.slice(0, MAX_TEXT).replace(/^\ufeff/, '');
  let rows: Row[] = [];
  if (/\.json$/i.test(file)) {
    try {
      rows = fromJson(src);
    } catch {}
  } else if (/\.(csv|tsv)$/i.test(file)) {
    const [head, ...rest] = csvRows(src);
    if (head) rows = fromTable(head, rest, '');
  } else rows = fromMarkdown(src);

  const today = keyOf(now);
  const name = file.replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ');
  const out: Reading = { found: [], past: 0, known: 0, kept: 0 };
  const ids = new Set<string>();
  for (const r of rows) {
    let title = plain(r.title).slice(0, 200);
    if (title.length < 3 || r.done) continue;
    if (looksPrivate(`${title} ${r.notes || ''} ${r.when}`)) {
      out.kept++;
      continue;
    }
    const words = plain(r.when) || title;
    const when = dayIn(words, now);
    if (when && (when.day < today || justGone(words, when.day, now))) {
      out.past++;
      continue;
    }
    if (!plain(r.when) && when) title = parseItem(title, now).title;
    const id = idOf(title);
    if (ids.has(id)) continue;
    ids.add(id);
    const f: Found = { id, title, area: areaOf(title, r.hint, name) };
    if (when) f.day = when.day;
    if (when?.time) f.time = when.time;
    if (r.stage && !(f.area && closes(f.area, r.stage))) f.stage = r.stage;
    if (r.url) f.url = r.url;
    // The words around its day say more than the day ("Forum 12 to 17 Sep").
    const more = [plain(r.when).length > 14 && plain(r.when) !== r.notes ? plain(r.when) : '', r.notes || ''].filter(Boolean).join('\n');
    if (more) f.notes = more.slice(0, 2000);
    out.found.push(f);
  }
  const fresh = stillNew(out.found, todos, dismissed);
  out.known = out.found.length - fresh.length;
  out.found = fresh;
  out.found.sort((a, b) => (a.day || '9999').localeCompare(b.day || '9999'));
  return out;
}
