// "Ask first" (update-choice.ts), left where the service worker can read it. On the web the browser
// itself looks for a new service worker when a page opens, and would switch to it once every
// window is closed. A worker has no localStorage, so this is in Cache Storage: a new one then
// refuses to install (sw.ts), and the version that's running stays.

const CACHE = 'arise-update-choice';
const HOLD = './update-hold';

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
