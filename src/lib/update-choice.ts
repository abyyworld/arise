// Whether this device takes updates by itself (the way it is unless its owner changes it) or asks
// first. Kept on this device only: each device's owner chooses for that device.
// The service worker's side is update-hold.ts.

const KEY = 'arise-updates';
const NO = 'arise-update-no'; // the version (its commit) they said No thanks to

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
