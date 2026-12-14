// The buttons on a reminder, and how a tap on one reaches the app. A notification only carries
// which thing it's about (its id in Arise), never what it says, so the lock screen stays plain.
//
// On the phones the plugin hands the tap to the app (native.js). On the web the service worker gets
// it (sw.ts), and it can't read the person's data: it leaves the tap in the device's cache and
// opens Arise, which picks it up and does it. Left in the cache, not in Arise's address, so no link
// from anywhere else can tick something off.

export type ActKind = 'todo' | 'deadline' | 'event';
export interface Act {
  kind: ActKind;
  act: string; // 'done', 'later' (a to-do in an hour), 'tomorrow' (a deadline), 'open', or 'tap' for the notification itself
  ref: string;
}
export interface Button {
  id: string;
  title: string;
}

// The sets of buttons (Capacitor calls them action types).
const DONE: Button = { id: 'done', title: 'Done' };
const OPEN: Button = { id: 'open', title: 'Open' };
export const BUTTONS: Record<string, Button[]> = {
  todo: [DONE, { id: 'later', title: 'In an hour' }],
  deadline: [DONE, { id: 'tomorrow', title: 'Tomorrow' }],
  'deadline-day': [DONE], // on the day itself tomorrow is too late
  event: [OPEN],
};
// Which set a reminder gets. One about several deadlines at once can only be opened.
export const buttonsFor = (kind: ActKind, ref: string, last = false) => (kind === 'deadline' ? (!ref ? 'event' : last ? 'deadline-day' : 'deadline') : kind);

const ACTS = new Set(['tap', ...Object.values(BUTTONS).flatMap((l) => l.map((b) => b.id))]);
export function cleanAct(raw: unknown): Act | null {
  const a = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (a.kind !== 'todo' && a.kind !== 'deadline' && a.kind !== 'event') return null;
  const act = typeof a.act === 'string' && a.act ? a.act : 'tap';
  if (!ACTS.has(act) || typeof a.ref !== 'string' || a.ref.length > 300) return null;
  return { kind: a.kind, act, ref: a.ref };
}

// ---------- the web: left by the service worker, taken by the app

export const CACHE = 'arise-taps';
const address = (scope: string) => new URL('tap.json', scope).href; // only a name, never fetched

export async function leaveAct(scope: string, act: Act): Promise<void> {
  const cache = await caches.open(CACHE);
  await cache.put(address(scope), new Response(JSON.stringify({ ...act, at: Date.now() }), { headers: { 'content-type': 'application/json' } }));
}

// The tap waiting, once. One older than 5 minutes is let go: Arise didn't open then.
export async function takeAct(scope: string, now = Date.now()): Promise<Act | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(CACHE);
    const res = await cache.match(address(scope));
    if (!res) return null;
    await cache.delete(address(scope));
    const raw = await res.json();
    return typeof raw?.at === 'number' && now - raw.at < 5 * 60_000 ? cleanAct(raw) : null;
  } catch {
    return null;
  }
}

// In the service worker, for a tap on a reminder: the act in it, or null for the others.
export const tapped = (action: string, data: unknown) => cleanAct({ ...((data && typeof data === 'object' ? (data as { act?: object }).act : null) || {}), act: action || 'tap' });
