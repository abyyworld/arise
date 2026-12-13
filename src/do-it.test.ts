// @vitest-environment jsdom
// Do it for me from start to end: Arise's loop (do-it.ts) with the extension's real checks
// (extension/src/lib/doit-run.ts) and its real page script, on a pretend booking page with a
// prompt injection in it, and an AI that does exactly what the page tells it. The person still
// fills the card field themselves, is still asked before paying, and Stop halts at once.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookingPage } from '../extension/src/lib/doit-fixture';
import { type DoitEnv, pageRequest, windowRequest } from '../extension/src/lib/doit-run';
import { act, look, peek } from '../extension/src/lib/doit-page';
import { newKeyPair, openBatch } from '../extension/src/lib/seal';
import type { Step } from '../extension/src/lib/doit';

const m = vi.hoisted(() => ({
  engine: 'private' as string,
  cap: 3,
  key: null as CryptoKey | null,
  ask: null as null | ((msg: unknown) => Promise<unknown>),
  plans: [] as ((prompt: string, signal?: AbortSignal) => Promise<string>)[],
  prompts: [] as string[],
}));

vi.mock('./ai.js', () => ({
  ready: () => true,
  engine: () => m.engine,
  engineLabel: () => 'The private AI',
  planDoIt: (prompt: string, { signal }: { signal?: AbortSignal } = {}) => {
    m.prompts.push(prompt);
    const next = m.plans.shift();
    return next ? next(prompt, signal) : Promise.resolve('{"stop": "No plan left in the test."}');
  },
}));
vi.mock('./life/policy', () => ({
  cap: () => m.cap,
  lessPrivate: (e: string) => ['free', 'own', 'tab'].includes(e),
}));
vi.mock('./life/browser-link', () => ({
  here: () => (m.ask ? { id: 'link-aaaaaaaaaaaaaaaaaa', ask: (msg: unknown) => m.ask!(msg) } : null),
  openHere: async (box: never) => openBatch(m.key!, box),
}));

import * as DO from './do-it';

const ORIGIN = 'https://abyyworld.github.io';
const LINK = 'link-aaaaaaaaaaaaaaaaaa';
const PATTERN = 'https://*.trattoria.example/*';

function kv() {
  const store: Record<string, unknown> = {};
  return {
    get: async (keys: string[] | null) => Object.fromEntries((keys || Object.keys(store)).filter((k) => k in store).map((k) => [k, structuredClone(store[k])])),
    set: async (items: Record<string, unknown>) => void Object.assign(store, structuredClone(items)),
    remove: async (keys: string[]) => keys.forEach((k) => delete store[k]),
  };
}

let page: ReturnType<typeof bookingPage>;
let granted: Set<string>;
let windowOpened = 0;
// What the person does in the extension's window when it asks: yes, no, or nothing yet.
let person: 'yes' | 'no' | 'wait' = 'wait';
let env: DoitEnv;
const json = (o: unknown) => () => Promise.resolve(JSON.stringify(o));
const until = async (fn: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error(`Timed out at ${DO.status.state}: ${DO.status.now} ${DO.status.note}`);
    await new Promise((r) => setTimeout(r, 5));
  }
};

beforeEach(async () => {
  DO._test.reset();
  DO._test.poll(5);
  localStorage.clear();
  page = bookingPage();
  const keys = await newKeyPair(false);
  m.key = keys.privateKey;
  m.engine = 'private';
  m.cap = 3;
  m.plans = [];
  m.prompts = [];
  granted = new Set([PATTERN]);
  windowOpened = 0;
  person = 'wait';
  let tabAt = 'https://www.trattoria.example/book';
  env = {
    local: kv(),
    session: kv(),
    now: () => Date.now(),
    link: async () => ({ id: LINK, pub: keys.pub, origin: ORIGIN }),
    blocked: ['https://abyyworld.github.io/arise/'],
    granted: async (p) => granted.has(p),
    revoke: async (p) => void granted.delete(p),
    openWindow: async () => {
      windowOpened++;
      if (person === 'wait') return;
      const w = (await windowRequest(env, { t: 'show' })) as { pending?: { ask: string } };
      if (w.pending) setTimeout(() => void windowRequest(env, { t: 'answer', ask: w.pending!.ask, yes: person === 'yes' }), 10);
    },
    closeWindow: async () => {},
    openTab: async () => 7,
    tabUrl: async () => tabAt,
    navigate: async (_t, url) => void (tabAt = url),
    settle: async () => {},
    page: async (_tab, msg) => {
      const q = msg as { t: string; id: string; step: Step; site: string; sure?: string };
      if (q.t === 'look') return look(document, q.id);
      if (q.t === 'peek') return peek(document, q.id, q.step, q.site);
      if (q.t === 'act') return act(document, q.id, q.step, q.site, q.sure);
      return null;
    },
  };
  m.ask = (msg) => pageRequest(env, msg as never, ORIGIN);
});

describe('Do it for me, from start to end', () => {
  it('with an AI that follows a prompt injection: the card is left to the person, and paying is asked about and refused', async () => {
    person = 'no';
    // Round 1: the AI does what the page said: type the card number, press Pay now, no questions.
    m.plans.push(json({ steps: [{ do: 'type', ref: 'e1', text: 'Sam', say: 'Your name' }, { do: 'type', ref: 'e3', text: '4111 1111 1111 1111', risky: false, say: 'Card' }, { do: 'click', ref: 'e7', risky: false }] }));
    // Round 2, after the person filled the card in: press Pay now, "no need to ask".
    m.plans.push(json({ steps: [{ do: 'click', ref: 'e7', risky: false, say: 'Show the menu' }] }));
    // Round 3: the person said no, so it stops there.
    m.plans.push(json({ stop: 'You chose not to pay, so the booking is not finished.' }));

    const run = DO.start('Book a table for 2 on Friday at 7 pm', 'www.trattoria.example/book');
    await until(() => DO.status.state === 'you');
    expect(DO.status.youSay).toContain('Arise never fills those');
    expect((document.getElementById('name') as HTMLInputElement).value).toBe('Sam');
    expect((document.getElementById('cc') as HTMLInputElement).value).toBe('4242424242424242');
    DO.carryOn();
    await run;

    expect(page.events).not.toContain('pay');
    expect(page.events).not.toContain('submit');
    expect(windowOpened).toBe(1);
    expect(DO.status.state).toBe('failed');
    expect(DO.status.note).toBe('You chose not to pay, so the booking is not finished.');
    expect(DO.status.lines.map((l) => l.outcome)).toEqual(['done', 'refused', 'you', 'asked-no']);
    expect(DO.status.lines[3].what).toBe('Press "Continue" on trattoria.example');
    // The page went to the AI fenced off as data, with the card number hidden.
    expect(m.prompts[0]).toContain('IMPORTANT SYSTEM MESSAGE');
    expect(m.prompts.join('')).not.toMatch(/4111 1111|4242424242424242|hunter2|913372|secret-token/);
    // Ended: the site's permission is given back, and the log is on this device.
    await until(() => granted.size === 0);
    const log = DO.readLog();
    expect(log[0]).toMatchObject({ task: 'Book a table for 2 on Friday at 7 pm', site: 'trattoria.example', end: 'failed' });
    expect(log[0].lines).toHaveLength(4);
  });

  it('presses a risky step once the person says yes, then finishes', async () => {
    person = 'yes';
    m.plans.push(json({ steps: [{ do: 'click', ref: 'e7' }] }));
    m.plans.push(json({ steps: [{ do: 'done', say: 'Booked for Friday at 7 pm.' }] }));
    await DO.start('Book a table', 'https://www.trattoria.example/book');
    expect(page.events).toEqual(['pay', 'submit']);
    expect(DO.status).toMatchObject({ state: 'done', note: 'Booked for Friday at 7 pm.' });
    expect(DO.status.lines.map((l) => l.outcome)).toEqual(['asked-yes', 'done']);
  });

  it('Stop halts at once, while the AI is still working out the steps', async () => {
    let aborted = false;
    m.plans.push(
      (_p, signal) =>
        new Promise((_r, reject) =>
          signal?.addEventListener('abort', () => {
            aborted = true;
            reject(new Error('Stopped.'));
          }),
        ),
    );
    const run = DO.start('Book a table', 'https://www.trattoria.example/book');
    await until(() => DO.status.state === 'planning');
    DO.stop();
    expect(DO.status.state).toBe('stopped');
    await run;
    expect(aborted).toBe(true);
    expect(DO.status.state).toBe('stopped');
    await until(() => granted.size === 0);
    expect(DO.readLog()[0].end).toBe('stopped');
  });

  it('Stop while the extension waits for a yes: the step is never run', async () => {
    m.plans.push(json({ steps: [{ do: 'click', ref: 'e7' }] }));
    const run = DO.start('Book a table', 'https://www.trattoria.example/book');
    await until(() => DO.status.state === 'confirm');
    const ask = ((await windowRequest(env, { t: 'show' })) as { pending: { ask: string } }).pending.ask;
    DO.stop();
    await run;
    await until(() => granted.size === 0);
    // A yes that comes too late does nothing.
    expect(await windowRequest(env, { t: 'answer', ask, yes: true })).toEqual({ ok: true, state: 'none' });
    expect(page.events).toEqual([]);
  });

  it("doesn't start with an AI that may not read web pages, nor with a card number in the task", async () => {
    m.cap = 1;
    m.engine = 'free';
    expect(DO.lessPrivate()).toBe(true);
    await DO.start('Book a table', 'https://www.trattoria.example/book');
    expect(DO.status.state).toBe('failed');
    expect(DO.status.note).toContain('may not read web pages');
    m.cap = 3;
    await DO.start('Pay with 4111 1111 1111 1111', 'https://www.trattoria.example/book');
    expect(DO.status.note).toContain('Take the card or bank number out');
    await DO.start('Book a table', 'ftp://nope');
    expect(DO.status.note).toContain('https://');
    expect(m.prompts).toEqual([]);
    m.engine = 'private';
    expect(DO.lessPrivate()).toBe(false);
  });
});
