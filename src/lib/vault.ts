// Your keys, kept in your Arise account: the links of calendars added by their link and the GitHub
// key that reads a calendar file in a private repository. They sync end-to-end encrypted with the
// rest of the data (since SCHEMA 22), like the own storage's key (own-storage.ts), so a new device
// signed in to the account has them without typing anything again, and nobody else can read them.
// Never in a backup file (store.ts exportData), which isn't encrypted.
//
// Each one is merged by itself: the later change wins, and removing one is a change too (`off`).
//
// Pure: no store, no DOM.

export interface VaultFeed {
  name: string;
  named: boolean;
  url: string; // the secret link
  helper: boolean;
  added: number;
  at: number; // when it last changed
  off?: true; // removed
}

export interface VaultKey {
  token: string;
  at: number;
  off?: true;
}

export interface Vault {
  feeds: Record<string, VaultFeed>; // by the feed's own id (connect/ics-feeds.ts)
  github: VaultKey | null;
}

export const MAX = 20;
const ID = /^[a-z0-9]{4,16}$/;
// A GitHub token: fine-grained (github_pat_) or classic (ghp_ and the like).
export const GITHUB_TOKEN = /^(?:github_pat_[A-Za-z0-9_]{20,250}|gh[pousr]_[A-Za-z0-9]{30,250})$/;

const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15;
const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max && !/[\u0000-\u001f]/.test(v) ? v : '');
const link = (v: unknown) => {
  const s = str(v, 2000);
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && u.hostname && !u.username && !u.password ? s : '';
  } catch {
    return '';
  }
};

export const blank = (): Vault => ({ feeds: {}, github: null });

export function cleanVault(raw: unknown): Vault {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out = blank();
  const feeds = r.feeds && typeof r.feeds === 'object' && !Array.isArray(r.feeds) ? (r.feeds as Record<string, unknown>) : {};
  for (const [id, v] of Object.entries(feeds).slice(0, MAX * 3)) {
    const f = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
    if (!ID.test(id) || !isTime(f.at)) continue;
    if (f.off === true) {
      out.feeds[id] = { name: '', named: false, url: '', helper: false, added: 0, at: f.at, off: true };
      continue;
    }
    const url = link(f.url);
    if (!url) continue;
    out.feeds[id] = { name: str(f.name, 80).trim(), named: f.named === true, url, helper: f.helper === true, added: isTime(f.added) ? f.added : f.at, at: f.at };
  }
  const g = r.github && typeof r.github === 'object' ? (r.github as Record<string, unknown>) : null;
  if (g && isTime(g.at)) {
    if (g.off === true) out.github = { token: '', at: g.at, off: true };
    else if (typeof g.token === 'string' && GITHUB_TOKEN.test(g.token)) out.github = { token: g.token, at: g.at };
  }
  return out;
}

const later = <T extends { at: number }>(a: T | null | undefined, b: T | null | undefined): T | null => (!a ? b || null : !b ? a : b.at > a.at ? b : a);

export function mergeVault(a: Vault | null | undefined, b: Vault | null | undefined): Vault {
  const x = a || blank();
  const y = b || blank();
  const feeds: Record<string, VaultFeed> = {};
  for (const id of new Set([...Object.keys(x.feeds), ...Object.keys(y.feeds)])) feeds[id] = later(x.feeds[id], y.feeds[id])!;
  return { feeds, github: later(x.github, y.github) };
}

// The calendars that are on (not removed), by id.
export const liveFeeds = (v: Vault) => Object.entries(v.feeds).filter(([, f]) => !f.off);
export const githubToken = (v: Vault) => (v.github && !v.github.off ? v.github.token : '');
export const isEmpty = (v: Vault) => !liveFeeds(v).length && !githubToken(v);
