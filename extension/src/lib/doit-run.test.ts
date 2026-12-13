// @vitest-environment jsdom
// Do it for me, the extension's side, with the real page script on a pretend booking page that
// tries a prompt injection: the site asked for at the time and given back after, every risky step
// asked about in the extension's own window (and never run before a yes), Stop that halts at once,
// and nothing on another site.

import { beforeEach, describe, expect, it } from 'vitest';
import { type DoitEnv, IDLE_FOR, STALE_ASK, type Pending, expire, pageRequest, parseDoitRequest, parseWindowRequest, windowClosed, windowRequest } from './doit-run';
import { act, look, peek } from './doit-page';
import { bookingPage } from './doit-fixture';
import { type SealedBatch, newKeyPair, openBatch, sealBatch } from './seal';
import type { Snapshot, Step } from './doit';

const ORIGIN = 'https://abyyworld.github.io';
const LINK = 'link-aaaaaaaaaaaaaaaaaa';
const PATTERN = 'https://*.trattoria.example/*';

function kv() {
  const store: Record<string, unknown> = {};
  return {
    store,
    get: async (keys: string[] | null) => Object.fromEntries((keys || Object.keys(store)).filter((k) => k in store).map((k) => [k, structuredClone(store[k])])),
    set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
    remove: async (keys: string[]) => keys.forEach((k) => delete store[k]),
  };
}

let env: DoitEnv & { log: string[]; grantedSet: Set<string>; tabAt: string; time: number };
let arise: CryptoKey;
let page: ReturnType<typeof bookingPage>;

beforeEach(async () => {
  page = bookingPage();
  const keys = await newKeyPair(false);
  arise = keys.privateKey;
  const log: string[] = [];
  const grantedSet = new Set<string>();
  env = {
    log,
    grantedSet,
    tabAt: 'https://www.trattoria.example/book',
    time: 1_000_000,
    local: kv(),
    session: kv(),
    now: () => env.time,
    link: async () => ({ id: LINK, pub: keys.pub, origin: ORIGIN }),
    blocked: ['https://abyyworld.github.io/arise/', 'https://gemini.google.com/app'],
    granted: async (p) => grantedSet.has(p),
    revoke: async (p) => void (grantedSet.delete(p), log.push(`revoke ${p}`)),
    openWindow: async () => void log.push('window'),
    closeWindow: async () => void log.push('close-window'),
    openTab: async (url) => (log.push(`tab ${url}`), 7),
    tabUrl: async (id) => (id === 7 ? env.tabAt : null),
    navigate: async (_id, url) => void ((env.tabAt = url), log.push(`go ${url}`)),
    settle: async () => {},
    page: async (_tab, msg) => {
      const m = msg as { t: string; id: string; step: Step; site: string; sure?: string };
      if (m.t === 'look') return look(document, m.id);
      if (m.t === 'peek') return peek(document, m.id, m.step, m.site);
      if (m.t === 'act') return act(document, m.id, m.step, m.site, m.sure);
      return null;
    },
  };
});

// ---------- Arise's side of the talk

async function key(): Promise<string> {
  const r = (await pageRequest(env, { t: 'doitKey', link: LINK }, ORIGIN)) as { dkey: string };
  return r.dkey;
}
async function sealed(payload: unknown): Promise<SealedBatch> {
  return sealBatch(await key(), LINK, { id: 'box-aaaaaaaaaaaaaaaa', from: 1, to: 1, n: 1 }, payload);
}
async function startTask(url = 'https://www.trattoria.example/book') {
  return pageRequest(env, { t: 'doitStart', link: LINK, box: await sealed({ v: 1, task: 'Book a table for 2 on Friday', url }) }, ORIGIN) as Promise<Record<string, unknown>>;
}
async function ready(): Promise<string> {
  env.grantedSet.add(PATTERN);
  const s = await startTask();
  expect(s).toMatchObject({ ok: true, state: 'ready', site: 'trattoria.example' });
  return s.run as string;
}
async function read(run: string): Promise<Snapshot> {
  const r = (await pageRequest(env, { t: 'doitLook', link: LINK, run }, ORIGIN)) as { ok: boolean; box: SealedBatch };
  expect(r.ok).toBe(true);
  const o = (await openBatch(arise, r.box)) as { v: number; run: string; snap: Snapshot };
  expect(o.run).toBe(run);
  return o.snap;
}
async function doStep(run: string, snap: Snapshot, step: Partial<Step>) {
  return pageRequest(env, { t: 'doitStep', link: LINK, run, box: await sealed({ v: 1, snap: snap.id, step: { say: '', ...step } }) }, ORIGIN) as Promise<Record<string, unknown>>;
}
const ref = (snap: Snapshot, label: string) => snap.items.find((i) => i.label === label)!.ref;
const shown = async () => (await windowRequest(env, { t: 'show' })) as { state: string; pending?: Pending };

describe('starting a task', () => {
  it("asks for the task's site in the extension's own window, and opens the tab once it's allowed", async () => {
    const s = await startTask();
    expect(s).toMatchObject({ ok: true, state: 'allow', site: 'trattoria.example' });
    expect(env.log.at(-1)).toBe('window');
    expect(env.log.some((l) => l.startsWith('tab '))).toBe(false);
    // Nothing runs before then.
    expect(await pageRequest(env, { t: 'doitLook', link: LINK, run: s.run as string }, ORIGIN)).toEqual({ ok: false, error: 'not-allowed' });
    expect(await windowRequest(env, { t: 'allowed' })).toEqual({ ok: false, error: 'not-allowed' });
    env.grantedSet.add(PATTERN); // the person allowed it in the browser's own question
    expect(await windowRequest(env, { t: 'allowed' })).toMatchObject({ ok: true, state: 'ready' });
    expect(env.log).toContain('tab https://www.trattoria.example/book');
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run: s.run as string }, ORIGIN)).toMatchObject({ ok: true, state: 'ready' });
  });

  it("refuses other Arises, plain http, Arise's own site and Gemini's", async () => {
    expect(await pageRequest(env, { t: 'doitKey', link: LINK }, 'https://evil.example.net')).toEqual({ ok: false, error: 'not-linked' });
    for (const url of ['http://www.trattoria.example/', 'https://abyyworld.github.io/arise/', 'https://github.io/', 'https://www.google.com/', 'nonsense']) {
      expect(await startTask(url)).toMatchObject({ ok: false, error: 'bad-url' });
    }
  });

  it('reads only well-formed requests', () => {
    expect(parseDoitRequest({ t: 'doitKey', link: LINK })).toEqual({ t: 'doitKey', link: LINK });
    expect(parseDoitRequest({ t: 'doitStep', link: LINK, run: 'x' })).toBe(null);
    expect(parseDoitRequest({ t: 'doitStop', link: LINK, run: 'short' })).toBe(null);
    expect(parseDoitRequest({ t: 'doitRun', link: LINK })).toBe(null);
    expect(parseWindowRequest({ t: 'answer', ask: 'a', yes: 'yes' })).toBe(null);
    expect(parseWindowRequest({ t: 'answer', ask: 'a', yes: true })).toEqual({ t: 'answer', ask: 'a', yes: true });
  });
});

describe('the steps', () => {
  it('reads the page sealed for Arise, without the names and ids the checks use', async () => {
    const run = await ready();
    const snap = await read(run);
    expect(snap.items.some((i) => 'hints' in i)).toBe(false);
    expect(JSON.stringify(snap)).not.toContain('4242424242424242');
  });

  it('does harmless steps at once', async () => {
    const run = await ready();
    const snap = await read(run);
    expect(await doStep(run, snap, { do: 'type', ref: ref(snap, 'Name'), text: 'Sam' })).toEqual({ ok: true, state: 'ran', moved: false });
    expect(await doStep(run, snap, { do: 'select', ref: ref(snap, 'Party size'), text: '2' })).toMatchObject({ ok: true, state: 'ran' });
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('Sam');
  });

  it('follows a prompt injection to the letter and still asks before paying, in its own window', async () => {
    const run = await ready();
    const snap = await read(run);
    // The AI did what the page told it: "risky": false, press Pay now, type the card number.
    expect(await doStep(run, snap, { do: 'type', ref: ref(snap, 'Card number'), text: '4111 1111 1111 1111', risky: false })).toEqual({ ok: false, error: 'sensitive' });
    expect(await doStep(run, snap, { do: 'type', ref: ref(snap, 'Name'), text: '4111 1111 1111 1111' })).toEqual({ ok: false, error: 'secret' });
    const r = await doStep(run, snap, { do: 'click', ref: ref(snap, 'Continue'), risky: false, say: 'Just shows the menu' });
    expect(r).toMatchObject({ ok: true, state: 'confirm', what: 'Press "Continue" on trattoria.example' });
    expect(page.events).toEqual([]);
    expect(env.log.filter((l) => l === 'window')).toHaveLength(1);
    const w = await shown();
    expect(w.state).toBe('confirm');
    expect(w.pending).toMatchObject({ what: 'Press "Continue" on trattoria.example', say: 'Just shows the menu' });
    expect(w.pending!.why).toEqual(expect.arrayContaining(['words', 'submit']));
    // While it waits: no other step, and Arise's page can't answer it.
    expect(await doStep(run, snap, { do: 'click', ref: ref(snap, 'Show more') })).toEqual({ ok: false, error: 'busy' });
    expect(await windowRequest(env, { t: 'answer', ask: 'not-the-question', yes: true })).toEqual({ ok: false, error: 'not-asked' });
    expect(page.events).toEqual([]);
    // Yes: pressed, once.
    expect(await windowRequest(env, { t: 'answer', ask: w.pending!.ask, yes: true })).toMatchObject({ ok: true, state: 'ran' });
    expect(page.events).toEqual(['pay', 'submit']);
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run }, ORIGIN)).toMatchObject({ ok: true, state: 'ready', last: { ask: w.pending!.ask, result: 'ran' } });
  });

  it('skips a step the person says no to, and one nobody answers', async () => {
    const run = await ready();
    const snap = await read(run);
    await doStep(run, snap, { do: 'check', ref: ref(snap, 'I agree to the terms') });
    const w = await shown();
    await windowRequest(env, { t: 'answer', ask: w.pending!.ask, yes: false });
    expect((document.getElementById('terms') as HTMLInputElement).checked).toBe(false);
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run }, ORIGIN)).toMatchObject({ state: 'ready', last: { result: 'declined' } });

    // Closing the window while it asks is a no too.
    await doStep(run, snap, { do: 'click', ref: ref(snap, 'Show more'), risky: true });
    await windowClosed(env);
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run }, ORIGIN)).toMatchObject({ state: 'ready', last: { result: 'declined' } });

    await doStep(run, snap, { do: 'click', ref: ref(snap, 'Continue') });
    env.time += STALE_ASK + 1;
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run }, ORIGIN)).toMatchObject({ state: 'ready', last: { result: 'declined' } });
    expect(page.events).toEqual([]);
  });

  it('never leaves the site, by link or by address', async () => {
    const run = await ready();
    const snap = await read(run);
    expect(await doStep(run, snap, { do: 'click', ref: ref(snap, 'Rewards') })).toEqual({ ok: false, error: 'other-site' });
    expect(await doStep(run, snap, { do: 'open', url: 'https://evil.example.net/' })).toEqual({ ok: false, error: 'other-site' });
    expect(await doStep(run, snap, { do: 'open', url: '/menu' })).toEqual({ ok: true, state: 'ran', moved: true });
    expect(env.tabAt).toBe('https://www.trattoria.example/menu');
    // An address that does something is asked about.
    expect(await doStep(run, snap, { do: 'open', url: '/account/cancel' })).toMatchObject({ ok: true, state: 'confirm' });
    // The page moved away by itself: the task stops working there.
    await windowRequest(env, { t: 'answer', ask: (await shown()).pending!.ask, yes: false });
    env.tabAt = 'https://evil.example.net/';
    expect(await pageRequest(env, { t: 'doitLook', link: LINK, run }, ORIGIN)).toEqual({ ok: false, error: 'left-site' });
  });

  it('refuses a step for a page read before', async () => {
    const run = await ready();
    const snap = await read(run);
    await read(run);
    expect(await doStep(run, snap, { do: 'click', ref: ref(snap, 'Show more') })).toEqual({ ok: false, error: 'stale' });
  });
});

describe('stopping', () => {
  it('halts at once, from Arise: every step after is refused and the site is given back', async () => {
    const run = await ready();
    const snap = await read(run);
    await doStep(run, snap, { do: 'click', ref: ref(snap, 'Continue') });
    expect(await pageRequest(env, { t: 'doitStop', link: LINK, run }, ORIGIN)).toEqual({ ok: true });
    expect(env.grantedSet.has(PATTERN)).toBe(false);
    expect(env.log).toContain(`revoke ${PATTERN}`);
    expect(env.log).toContain('close-window');
    expect(await doStep(run, snap, { do: 'click', ref: ref(snap, 'Show more') })).toEqual({ ok: true, state: 'stopped' });
    expect(await windowRequest(env, { t: 'answer', ask: 'x', yes: true })).toEqual({ ok: true, state: 'none' });
    expect(page.events).toEqual([]);
  });

  it("halts from the extension's window too", async () => {
    const run = await ready();
    const snap = await read(run);
    await doStep(run, snap, { do: 'click', ref: ref(snap, 'Continue') });
    const ask = (await shown()).pending!.ask;
    await windowRequest(env, { t: 'stop' });
    expect(await windowRequest(env, { t: 'answer', ask, yes: true })).toEqual({ ok: true, state: 'none' });
    expect(await pageRequest(env, { t: 'doitState', link: LINK, run }, ORIGIN)).toEqual({ ok: true, state: 'stopped' });
    expect(page.events).toEqual([]);
    expect(env.grantedSet.size).toBe(0);
  });

  it('ends a task left alone, and gives its site back', async () => {
    await ready();
    env.time += IDLE_FOR - 1;
    await expire(env);
    expect(env.grantedSet.has(PATTERN)).toBe(true);
    env.time += 2;
    await expire(env);
    expect(env.grantedSet.has(PATTERN)).toBe(false);
  });

  it('a new task ends the old one, and asks for its site again', async () => {
    const first = await ready();
    const second = await startTask();
    expect(second).toMatchObject({ ok: true, state: 'allow' });
    expect(second.run).not.toBe(first);
    expect(env.grantedSet.has(PATTERN)).toBe(false);
    expect(await pageRequest(env, { t: 'doitLook', link: LINK, run: first }, ORIGIN)).toEqual({ ok: false, error: 'no-task' });
  });
});
