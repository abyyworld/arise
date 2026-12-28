// Files Arise looks at every day for new things for Your list: a notes file, spreadsheet or JSON in
// one of the person's own GitHub repositories (a scan of theirs may write it there). Read straight
// from GitHub on this device with the key they already gave it (connect/github.ts), taken apart
// with no AI (lib/list-import.ts), and only ever suggested: nothing goes on the list until they
// keep it. Which files is on this device only; what was dropped is in `dismissed`, so it stays
// dropped on every device.

import * as S from './store';
import { request } from './connect/http';
import { githubKey } from './connect/vault-link';
import { readList, stillNew, type Found } from './lib/list-import';

const KEY = 'arise-list-files';
const EVERY = 3 * 3_600_000;
export const MAX_FILES = 10;

export interface Watched {
  repo: string; // owner/name
  path: string;
  branch?: string;
  sha?: string; // the version last read
  at?: number; // when it was last looked at
  error?: string;
  found: Found[];
}
export type Find = Found & { file: string };

const REPO = /^[\w.-]{1,39}\/[\w.-]{1,100}$/;
const KINDS = /\.(md|markdown|txt|csv|tsv|json)$/i;

function load(): Watched[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as Watched[];
    return Array.isArray(raw) ? raw.filter((w) => w && REPO.test(w.repo) && typeof w.path === 'string' && KINDS.test(w.path) && Array.isArray(w.found)).slice(0, MAX_FILES) : [];
  } catch {
    return [];
  }
}
function keep(list: Watched[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {}
}
export const watched = load;
export const nameOf = (w: Pick<Watched, 'path'>) => w.path.split('/').pop() || w.path;
const same = (a: Watched, b: Watched) => a.repo.toLowerCase() === b.repo.toLowerCase() && a.path === b.path;

const listeners = new Set<() => void>();
export const onFinds = (fn: () => void) => (listeners.add(fn), () => listeners.delete(fn));
const changed = () => listeners.forEach((fn) => fn());

// "https://github.com/sam/notes/blob/main/finds/new.md", or "sam/notes/finds/new.md".
export function fileFrom(input: string): Watched | null {
  const t = input.trim().replace(/[?#].*$/, '');
  const link = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+\/[^/\s]+)\/(?:blob|raw|edit)\/([^/\s]+)\/(.+)$/i.exec(t);
  const plain = link ? null : /^([\w.-]+\/[\w.-]+)\/([^:]+)$/.exec(t);
  const [repo, path] = link ? [link[1], link[3]] : plain ? [plain[1], plain[2]] : ['', ''];
  let clean = path;
  try {
    clean = decodeURIComponent(path);
  } catch {}
  if (!REPO.test(repo) || !KINDS.test(clean) || clean.length > 400 || clean.split('/').some((p) => !p || p === '.' || p === '..')) return null;
  return { repo, path: clean, ...(link ? { branch: decodeURIComponent(link[2]) } : {}), found: [] };
}

const decode = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s+/g, '')), (c) => c.charCodeAt(0)));

async function read(w: Watched): Promise<Watched> {
  const out: Watched = { ...w, at: Date.now() };
  delete out.error;
  const token = githubKey();
  if (!token) return { ...out, error: 'Connect GitHub first: Me, Setup and connections.' };
  const path = w.path.split('/').map(encodeURIComponent).join('/');
  try {
    const res = await request({ url: `https://api.github.com/repos/${w.repo}/contents/${path}${w.branch ? `?ref=${encodeURIComponent(w.branch)}` : ''}`, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' } });
    if (res.status === 401) return { ...out, error: 'GitHub no longer takes your key. Connect GitHub again.' };
    if (res.status === 403 || res.status === 404) return { ...out, error: "That file isn't there, or your GitHub key can't read that repository (it needs Contents: Read-only)." };
    if (res.status !== 200) return { ...out, error: "GitHub didn't answer. Arise will try again later." };
    const d = (res.data || {}) as { sha?: unknown; content?: unknown };
    if (typeof d.sha !== 'string' || typeof d.content !== 'string' || !d.content) return { ...out, error: 'That file is too big to read (1 MB at most).' };
    // (The days in it are read again each time, as they pass.)
    return { ...out, sha: d.sha, found: readList(decode(d.content), nameOf(w), {}).found };
  } catch {
    return { ...out, error: "GitHub didn't answer. Arise will try again later." };
  }
}

// Adds a file to look at. What went wrong, or ''.
export async function add(input: string): Promise<string> {
  const w = fileFrom(input);
  if (!w) return "That doesn't look like a file on GitHub. Open the file there and copy its address. It ends in .md, .txt, .csv or .json.";
  const list = load();
  if (list.some((x) => same(x, w))) return 'Arise already looks at that file.';
  if (list.length >= MAX_FILES) return `Arise looks at ${MAX_FILES} files at most. Remove one first.`;
  const got = await read(w);
  if (got.error) return got.error;
  keep([...load().filter((x) => !same(x, w)), got]);
  changed();
  return '';
}
export const forget = () => (keep([]), changed());
export function remove(i: number) {
  keep(load().filter((_, n) => n !== i));
  changed();
}

// Looks again at the files not looked at in the last few hours.
let busy: Promise<void> | null = null;
export function check(force = false): Promise<void> {
  return (busy ??= (async () => {
    const due = load().filter((w) => force || Date.now() - (w.at || 0) > EVERY);
    if (!due.length || (!force && globalThis.navigator?.onLine === false)) return;
    const got = await Promise.all(due.map(read));
    // (One removed meanwhile stays removed.)
    keep(load().map((w) => got.find((g) => same(g, w)) || w));
    changed();
  })().finally(() => (busy = null)));
}

// What's still to decide on: not on the list, not dropped, not past.
export function finds(): Find[] {
  const seen = new Set<string>();
  const today = S.todayKey();
  return load().flatMap((w) => stillNew(w.found, S.state.todos, S.state.dismissed).filter((f) => !(f.day && f.day < today) && !seen.has(f.id) && seen.add(f.id)).map((f) => ({ ...f, file: nameOf(w) })));
}
