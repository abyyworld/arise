// Keeps this device's calendar links and GitHub key in step with the account (lib/vault.ts), so
// they're end-to-end encrypted in the account and come to every device signed in to it.
//
//   - added, renamed or removed here: kept in the account (ics-feeds.ts calls `kept`);
//   - added on another device: added here with the same id, and read;
//   - removed on another device: removed here, with its events;
//   - from before 1.44: kept in the account the first time, so nothing has to be added again.
//
// Without an account they're saved in this device's data only, as before.

import * as S from '../store';
import * as SYNC from '../sync';
import { esc } from '../ui.js';
import * as VV from '../lib/vault';
import * as FEEDS from './ics-feeds';
import * as STATE from './state';

const keep = (id: string, f: FEEDS.Feed | null) => S.keepFeed(id, f && { name: f.name, named: f.named, url: f.url, helper: f.helper, added: f.added || Date.now() });

// The GitHub key in this device's linked account, or else the one kept in the account.
export const githubKey = () => STATE.load('github').auth.token || VV.githubToken(S.vault());
export const keptGithub = (token: string) => S.keepGithubKey(token);

export function reconcile() {
  const v = S.vault();
  const here = FEEDS.feeds();
  for (const f of here) {
    const k = v.feeds[f.id];
    if (k?.off) void FEEDS.removeFeed(f.id, { here: true });
    else if (!k) keep(f.id, f); // from before: into the account
  }
  for (const [id, k] of VV.liveFeeds(v)) {
    if (here.some((f) => f.id === id)) continue;
    if (FEEDS.restoreFeed(id, k)) void FEEDS.syncFeed(id);
  }
  const mine = STATE.load('github').auth.token;
  if (mine && !v.github) S.keepGithubKey(mine);
}

export function initVault() {
  FEEDS.initFeeds({ kept: keep, token: () => VV.githubToken(S.vault()) });
  reconcile();
  S.onOutsideChange(reconcile); // another tab, or the account's copy came in
}

// Where a link or key is kept, in plain words, for the sheets that ask for one.
export function whereKept(what = 'It'): string {
  if (!SYNC.configured) return `${what} stays on this device.`;
  if (!SYNC.status.user) return `${what} stays on this device only. <button class="link" data-act="go-account">Make an account</button> to keep it safe in it, end-to-end encrypted, and have it on your other devices.`;
  if (SYNC.status.way === 'email') return `${esc(what)} is kept in your Arise account too, so your other devices have it. Your account uses Email reset, so Google and Arise could read it.`;
  return `${esc(what)} is kept in your Arise account too, end-to-end encrypted: nobody else can read it, and your other devices have it.`;
}
