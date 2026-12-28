// Whether this device takes updates by itself (the way it is unless its owner changes it) or asks
// first. Kept on this device only: each device's owner chooses for that device.
//
// On the web the browser itself looks for a new service worker when a page opens, and would switch
// to it once every window is closed. So "ask first" is also left where the new worker can read it
// (Cache Storage; a worker has no localStorage): it then refuses to install (sw.ts), and the
// version that's running stays.

const KEY = 'arise-updates';
const NO = 'arise-update-no'; // the version (its commit) they said No thanks to
const CACHE = 'arise-update-choice';
const HOLD = './update-hold';

export const asksFirst = () => {
  try {
    return localStorage.getItem(KEY) === 'ask';
  } catch {
    return false;
  }
};
export function setAsksFirst(ask: boolean) {
  try {
    if (ask) localStorage.setItem(KEY, 'ask');
    else localStorage.removeItem(KEY);
    localStorage.removeItem(NO);
  } catch {}
}
export const declined = (commit: string) => {
  try {
    return !!commit && localStorage.getItem(NO) === commit;
  } catch {
    return false;
  }
};
export function decline(commit: string) {
  try {
    localStorage.setItem(NO, commit);
  } catch {}
}

export async function hold(on: boolean) {
  if (typeof caches === 'undefined') return;
  if (on) await (await caches.open(CACHE)).put(HOLD, new Response('1'));
  else await caches.delete(CACHE);
}
export async function held(): Promise<boolean> {
  try {
    return (await caches.has(CACHE)) && !!(await (await caches.open(CACHE)).match(HOLD));
  } catch {
    return false; // can't tell: update, as usual
  }
}
