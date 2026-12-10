// Mail (and Teams chats) an AI app on the web may read, when the Player turns Mail on for that app
// (me.ts puts it in the app's web page, mcp/core.mjs offers recent_mail and search_mail,
// worker/connector serves them). On its own, with no app imports, so the connector uses the same
// code.
//
// What goes: for each email from the linked Gmail and Outlook accounts, as the life log has it
// (connect/google.ts, connect/microsoft.ts), who wrote, the subject, the date, the short preview
// and which account. Never the body: the life log never had it. With the Teams tick, also the
// Teams chat messages the Microsoft link read (who, when, a short text).
//
// Mail is too much for a page (20,000 characters), so it's packed and sealed like a bigger shared
// file (lib/me-files.ts): gzipped, then cut into parts, each a page of its own in the cloud, with a key made from
// the web page's key. The page holds only a small note of it (MeMailRef). A new pack goes up only
// when what it holds changed.

import { gunzip, gzip } from './crypto';
import { PART_BYTES } from './me-files';

export const MAIL_FORMAT = 'arise.mail/v1';
// The key the pack's parts are kept under with the shared files' parts (22 characters, like an id).
export const MAIL_ID = 'arise-mail-pack-000000';
export const MAIL_DAYS = [30, 90] as const;
export type MailDays = (typeof MAIL_DAYS)[number];
export const SKIP_MAX = 30; // senders or labels to leave out
export const MAIL_MAX = 1500; // emails in a pack, the newest first
export const CHATS_MAX = 1000; // Teams messages in a pack
export const PREVIEW_MAX = 200;
export const PACK_MAX = 600 * 1024; // bytes, before sealing (about 44 parts)

// What the Player picked for one app: how far back, what to leave out, and two ticks of their own.
export interface MailPick {
  days: MailDays;
  skip: string[]; // words: a sender (name or address), a label or an account
  health: boolean; // mail from the NHS, a GP, a pharmacy or a clinic too
  teams: boolean; // Teams chat messages too
}
export const MAIL_DEFAULT: MailPick = { days: 30, skip: [], health: false, teams: false };

// One email, as an app gets it.
export interface MeMailItem {
  at: number;
  from: string; // who wrote ("Jane Doe <jane@example.com>"), or "me" for one they sent
  to?: string; // for one they sent
  subject: string;
  preview?: string;
  account: string; // "Gmail (name@example.com)", "Outlook (name@school.ac.uk)"
  sent?: true;
  unread?: true;
  labels?: string;
}
// One Teams chat message.
export interface MeChatItem {
  at: number;
  from: string;
  chat: string; // the chat's name, or who it's with
  text: string;
  account: string;
}
export interface MailPack {
  format: typeof MAIL_FORMAT;
  days: MailDays;
  mail: MeMailItem[];
  teams: MeChatItem[];
}
// What the web page says of the pack: where its parts are, and enough for an app to know what's
// there before it asks.
export interface MeMailRef {
  v: string; // which upload
  n: number; // how many parts
  size: number; // bytes, gzipped
  days: MailDays;
  count: number; // emails
  chats?: number; // Teams messages, when Teams is ticked
  accounts: string[];
}

// ---------- checking

const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;
const line = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(CONTROL, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15;
const isDays = (v: unknown): v is MailDays => MAIL_DAYS.includes(v as MailDays);

export function cleanMailPick(raw: unknown): MailPick | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const skip = [
    ...new Set(
      (Array.isArray(r.skip) ? r.skip.slice(0, SKIP_MAX * 2) : [])
        .map((s) => line(s, 80).toLowerCase())
        .filter((s) => s.length >= 2),
    ),
  ].slice(0, SKIP_MAX);
  return { days: isDays(r.days) ? r.days : 30, skip, health: r.health === true, teams: r.teams === true };
}

// "nhs.net, Promotions; Jane" -> ['nhs.net', 'promotions', 'jane']
export const skipList = (text: string): string[] => cleanMailPick({ skip: String(text || '').split(/[,;\n]+/) })!.skip;

export function cleanMailRef(raw: unknown): MeMailRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const n = r.n;
  const size = r.size;
  if (typeof r.v !== 'string' || !/^[A-Za-z0-9_-]{8,22}$/.test(r.v) || !Number.isSafeInteger(n) || !Number.isSafeInteger(size)) return undefined;
  if ((size as number) < 1 || (size as number) > PACK_MAX || n !== Math.max(1, Math.ceil((size as number) / PART_BYTES))) return undefined;
  const count = Number.isSafeInteger(r.count) && (r.count as number) >= 0 ? Math.min(r.count as number, MAIL_MAX) : 0;
  const accounts = (Array.isArray(r.accounts) ? r.accounts.slice(0, 10) : []).map((a) => line(a, 120)).filter(Boolean);
  const out: MeMailRef = { v: r.v, n: n as number, size: size as number, days: isDays(r.days) ? r.days : 30, count, accounts };
  if (Number.isSafeInteger(r.chats) && (r.chats as number) >= 0) out.chats = Math.min(r.chats as number, CHATS_MAX);
  return out;
}

export function cleanMailPack(raw: unknown): MailPack | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.format !== MAIL_FORMAT) return null;
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
  const mail = list(r.mail, MAIL_MAX).flatMap((m): MeMailItem[] => {
    if (!isTime(m.at)) return [];
    const out: MeMailItem = { at: m.at, from: line(m.from, 300) || 'someone', subject: line(m.subject, 200) || '(no subject)', account: line(m.account, 120) || 'Email' };
    const to = line(m.to, 300);
    if (to) out.to = to;
    const preview = line(m.preview, PREVIEW_MAX);
    if (preview) out.preview = preview;
    if (m.sent === true) out.sent = true;
    if (m.unread === true) out.unread = true;
    const labels = line(m.labels, 300);
    if (labels) out.labels = labels;
    return [out];
  });
  const teams = list(r.teams, CHATS_MAX).flatMap((c): MeChatItem[] => {
    const text = line(c.text, PREVIEW_MAX);
    return isTime(c.at) && text ? [{ at: c.at, from: line(c.from, 120) || 'someone', chat: line(c.chat, 120) || 'Chat', text, account: line(c.account, 120) || 'Teams' }] : [];
  });
  return { format: MAIL_FORMAT, days: isDays(r.days) ? r.days : 30, mail, teams };
}

// ---------- from the life log

// The parts of a life event mail needs (life/types.ts LifeEvent), so this stays free of app imports.
export interface MailEvent {
  id: string;
  source: string;
  kind: string;
  at: number;
  title: string;
  detail?: string;
  meta?: Record<string, string | number | boolean>;
}
// Which account each app's mail came from: { gmail: 'name@example.com', outlook: '…' }.
export type Accounts = Partial<Record<'gmail' | 'outlook' | 'teams', string>>;
const APP_NAMES = { gmail: 'Gmail', outlook: 'Outlook', teams: 'Teams' } as const;
const accountOf = (app: keyof typeof APP_NAMES, accounts: Accounts) => (accounts[app] ? `${APP_NAMES[app]} (${accounts[app]})` : APP_NAMES[app]);

// An email in the life log (google.ts gmailEvent, microsoft.ts outlookEvent), as an app gets it.
export function mailItemOf(e: MailEvent, accounts: Accounts = {}): MeMailItem | null {
  const app = e.meta?.app;
  if (e.source !== 'email' || e.kind !== 'message' || (app !== 'gmail' && app !== 'outlook') || !isTime(e.at)) return null;
  const labels = typeof e.meta?.labels === 'string' ? e.meta.labels : '';
  const to = typeof e.meta?.to === 'string' ? e.meta.to : '';
  const sent = e.meta?.folder === 'Sent' || labels.split(', ').includes('Sent') || (app === 'gmail' && !!to);
  // The title is "Email from Jane: the subject" (or "Emailed Jane: …"): the subject is after the first ": ".
  const cut = e.title.indexOf(': ');
  const out: MeMailItem = {
    at: e.at,
    from: sent ? 'me' : line(e.meta?.from, 300) || line(cut >= 0 ? e.title.slice(0, cut).replace(/^Email from /, '') : '', 300) || 'someone',
    subject: line(cut >= 0 ? e.title.slice(cut + 2) : e.title, 200) || '(no subject)',
    account: accountOf(app, accounts),
  };
  if (sent && to) out.to = line(to, 300);
  const preview = line(e.detail, PREVIEW_MAX);
  if (preview) out.preview = preview;
  if (sent) out.sent = true;
  if (e.meta?.unread === true) out.unread = true;
  if (labels) out.labels = line(labels, 300);
  return out;
}

// A Teams chat message in the life log (microsoft.ts teamsEvent).
export function chatItemOf(e: MailEvent, accounts: Accounts = {}): MeChatItem | null {
  if (e.meta?.app !== 'teams' || e.kind !== 'message' || !isTime(e.at)) return null;
  const text = line(e.detail, PREVIEW_MAX);
  if (!text) return null;
  return { at: e.at, from: e.meta?.direction === 'out' ? 'me' : line(e.meta?.from, 120) || 'someone', chat: line(e.meta?.chat, 120) || 'Chat', text, account: accountOf('teams', accounts) };
}

// ---------- what goes

// Mail from the NHS, a GP, a pharmacy, a clinic, a dentist or an optician, by who sent it. The
// MCP server keeps the same list (mcp/core.mjs HEALTH_SENDERS; a test checks they match).
export const HEALTH_SENDERS =
  'nhs|nhs\\.net|nhs\\.uk|nhsapp|patient\\s?access|patientaccess|mygp|evergreen-life|livi|babylon\\w*|push\\s?doctor|bupa|vitality|boots|lloyds\\s?pharmacy|superdrug\\s?health|specsavers|vision\\s?express|pharmac\\w*|chemist|surgery|medical\\s?(centre|center|practice)|health\\s?(centre|center)|clinic\\w*|hospital\\w*|dental|dentist\\w*|doctors?|gp|optician\\w*|physio\\w*|therap\\w*|counsell?ing|mental\\s?health';
const healthRe = new RegExp(`(^|[^\\p{L}\\p{N}])(${HEALTH_SENDERS})(?=$|[^\\p{L}\\p{N}])`, 'iu');
export const healthSender = (from: string) => healthRe.test(from);

const skipped = (skip: readonly string[], ...fields: (string | undefined)[]) => {
  if (!skip.length) return false;
  const hay = fields.map((f) => (f || '').toLowerCase());
  return skip.some((w) => hay.some((h) => h.includes(w)));
};

// The pack for one app: within the days it picked, the newest first, without what it left out.
// `off(text)`: true for anything a "never" rule keeps from the app (its topics, lib/me.ts
// aboutTopic). Health mail goes only with its own tick, and never when a rule says never to health
// (`noHealth`).
export function packMail(src: { mail: MeMailItem[]; teams: MeChatItem[] }, pick: MailPick, now: number, off: (text: string) => boolean = () => false, noHealth = false): MailPack {
  const from = now - pick.days * 86_400_000;
  const healthy = (m: MeMailItem) => !healthSender(m.sent ? m.to || '' : m.from) || (pick.health && !noHealth);
  const mail = src.mail
    .filter((m) => m.at >= from && m.at <= now + 3_600_000)
    .filter((m) => healthy(m) && !skipped(pick.skip, m.from, m.to, m.labels, m.account) && !off(`${m.from} ${m.subject} ${m.preview || ''}`))
    .sort((a, b) => b.at - a.at)
    .slice(0, MAIL_MAX);
  const teams = pick.teams
    ? src.teams
        .filter((c) => c.at >= from && c.at <= now + 3_600_000)
        .filter((c) => !skipped(pick.skip, c.from, c.chat, c.account) && !off(`${c.from} ${c.chat} ${c.text}`) && (!healthSender(c.from) || (pick.health && !noHealth)))
        .sort((a, b) => b.at - a.at)
        .slice(0, CHATS_MAX)
    : [];
  const pack: MailPack = { format: MAIL_FORMAT, days: pick.days, mail, teams };
  // The oldest go first until it fits.
  while (bytesOf(pack).length > PACK_MAX && (pack.mail.length || pack.teams.length)) {
    const drop = (l: { at: number }[]) => l.splice(Math.max(0, l.length - Math.max(1, Math.ceil(l.length / 10))));
    const oldestMail = pack.mail.at(-1)?.at ?? Infinity;
    const oldestChat = pack.teams.at(-1)?.at ?? Infinity;
    drop(oldestMail <= oldestChat ? pack.mail : pack.teams);
  }
  return pack;
}

export const bytesOf = (pack: MailPack) => new TextEncoder().encode(JSON.stringify(pack));
// What goes into the parts: the pack, gzipped.
export const packBytes = async (pack: MailPack) => gzip(bytesOf(pack));

// The accounts a pack has mail from, for the page.
export const accountsIn = (pack: MailPack) => [...new Set([...pack.mail.map((m) => m.account), ...pack.teams.map((c) => c.account)])].slice(0, 10);

// The parts' bytes, back as a pack. Null when they aren't one.
export async function readPack(bytes: Uint8Array): Promise<MailPack | null> {
  try {
    const json = await gunzip(new Uint8Array(bytes));
    return json.length > PACK_MAX * 2 ? null : cleanMailPack(JSON.parse(new TextDecoder().decode(json)));
  } catch {
    return null;
  }
}
