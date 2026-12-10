// What an app did through the web connector (worker/connector): which tools it used, when, and
// the notes it added. The connector keeps these sealed, so what it stores is only ciphertext.
//
//   web page key ──HMAC "arise-feed-key/<id>"──▶ the AES-GCM key the entries are sealed with
//   a random token, only on the Player's device ──▶ reads them back and lets them go
//
// The connector only sees the web page's key while it answers the app (which has it in its
// address). Reading the log back needs the token, which the app never has: its page holds only the
// token's SHA-256, and the connector checks against that. So the app can't read or wipe the log of
// what it did. On its own (no app imports), so the connector Worker uses the same code.

import { cleanSaved, type SavedFile } from './me-files';

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;

const b64 = (u8: Uint8Array) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (u8: Uint8Array) => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

// 'ask' is a request: the app wanted to add a note or a to-do (`want`) that the Player's rules say
// to ask them about first. Arise only adds it once they allow it. (An Arise from before rules
// doesn't know 'ask', so it leaves such an entry alone rather than add it.) 'save_file' carries the
// file the app saved, for the folder the Player shares with it.
export const FEED_TOOLS = ['about_me', 'my_goals', 'recent_days', 'search', 'fetch', 'add_note', 'add_todo', 'ask', 'list_files', 'read_file', 'save_file', 'recent_mail', 'search_mail', 'recent_teams'] as const;
export type FeedTool = (typeof FEED_TOOLS)[number];
export const ASK_WANTS = ['add_note', 'add_todo', 'save_file'] as const;
export type AskWant = (typeof ASK_WANTS)[number];

// One thing an app did. `note`: the words of a note it added (add_note only).
export interface FeedEntry {
  at: number;
  tool: FeedTool;
  ok: boolean;
  client?: string; // 'Claude', 'ChatGPT', 'Gemini' or '' when the connector couldn't tell
  note?: string; // the words of a note or a to-do it added or asked to add (add_note, add_todo, ask)
  day?: string; // the day of a to-do, if it has one
  want?: AskWant; // what a request (ask) wants to add
  file?: SavedFile | { name: string; type: string }; // a file it saved or asked to save (the bytes only until Arise keeps it)
}

// As the connector keeps it: n counts up from 1 for each link (the connector numbers them once
// they're sealed; inside, each has its own time).
export interface SealedEntry {
  n: number;
  iv: string;
  ct: string;
}

async function hmac(linkKey: string, label: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = unb64url(linkKey);
  if (raw.length !== 32) throw new Error("That link isn't complete.");
  const k = await subtle().importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle().sign('HMAC', k, enc.encode(label)));
}

export async function feedKey(id: string, linkKey: string): Promise<CryptoKey> {
  const raw = await hmac(linkKey, `arise-feed-key/${id}`);
  return subtle().importKey('raw', raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// A new token for reading an app's log back (256 random bits, base64url).
export const newFeedToken = () => b64url(globalThis.crypto.getRandomValues(new Uint8Array(32)));

export async function tokenHash(token: string): Promise<string> {
  const h = new Uint8Array(await subtle().digest('SHA-256', enc.encode(token)));
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const aad = (id: string) => enc.encode(`feed/${id}`);

export async function sealEntry(key: CryptoKey, id: string, e: FeedEntry): Promise<{ iv: string; ct: string }> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, key, enc.encode(JSON.stringify(e))));
  return { iv: b64(iv), ct: b64(ct) };
}

const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]+/g;

// An entry checked field by field. Null when it doesn't open, or isn't one.
export async function openEntry(key: CryptoKey, id: string, s: SealedEntry): Promise<FeedEntry | null> {
  let raw: unknown;
  try {
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(s.iv), additionalData: aad(id) }, key, unb64(s.ct));
    raw = JSON.parse(dec.decode(plain));
  } catch {
    return null;
  }
  return cleanEntry(raw);
}

export function cleanEntry(raw: unknown): FeedEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || r.at <= 0 || !FEED_TOOLS.includes(r.tool as FeedTool)) return null;
  const out: FeedEntry = { at: r.at, tool: r.tool as FeedTool, ok: r.ok === true };
  if (typeof r.client === 'string' && /^[A-Za-z ]{1,20}$/.test(r.client)) out.client = r.client;
  if (out.tool === 'ask') {
    if (!ASK_WANTS.includes(r.want as AskWant)) return null;
    out.want = r.want as AskWant;
  }
  if ((out.tool === 'add_note' || out.tool === 'add_todo' || out.tool === 'ask') && typeof r.note === 'string') {
    const note = r.note.replace(/\r\n?/g, '\n').replace(CONTROL, ' ').trim().slice(0, 1000);
    if (note) out.note = note;
  }
  if ((out.tool === 'add_todo' || out.want === 'add_todo') && typeof r.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.day)) out.day = r.day;
  if (out.tool === 'save_file' || out.want === 'save_file') {
    const f = r.file && typeof r.file === 'object' ? (r.file as Record<string, unknown>) : null;
    const saved = f && typeof f.data === 'string' ? cleanSaved(f) : null;
    if (saved) out.file = saved;
    else if (f) {
      // What the log keeps of it: its name and type.
      const name = cleanSaved({ ...f, data: '' })?.name;
      if (name) out.file = { name, type: cleanSaved({ ...f, data: '' })!.type };
    }
    if (out.want === 'save_file' && !out.file) return null;
  }
  return out;
}

// Who's asking, from the request's User-Agent, in a word.
export function clientName(ua: string | null | undefined): string {
  const s = String(ua || '');
  if (/claude|anthropic/i.test(s)) return 'Claude';
  if (/openai|chatgpt/i.test(s)) return 'ChatGPT';
  if (/gemini|google/i.test(s)) return 'Gemini';
  return '';
}

// What each tool means, for the access log in Arise.
export const TOOL_WORDS: Record<FeedTool, string> = {
  about_me: 'read about you',
  my_goals: 'read your goals',
  recent_days: 'read your last days',
  search: 'searched what it gets',
  fetch: 'opened one item',
  add_note: 'added a note',
  add_todo: 'added a to-do',
  ask: 'asked to add something',
  list_files: 'listed your shared files',
  read_file: 'read a file',
  save_file: 'saved a file',
  recent_mail: 'read your recent mail',
  search_mail: 'searched your mail',
  recent_teams: 'read your Teams chats',
};

// A request in a few words: "add a to-do", "save a file".
export const WANT_WORDS: Record<AskWant, string> = { add_note: 'add a note', add_todo: 'add a to-do', save_file: 'save a file' };
