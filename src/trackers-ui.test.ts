// @vitest-environment jsdom
// Make a tracker on screen: the card on Today, making one from ready words (and a plain count when
// no AI can help), its page with a count, a log, a checklist and a chart, a block filled from the
// life log (calls with Mum), deleting with Undo, the CSV export, and what the coach may read.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LifeEvent } from './life/types';
import { dropTimers } from './test/old-timers';

vi.mock('./lib/firebase', () => import('./test/fake-firebase'));

const NOW = new Date(2026, 11, 10, 10); // Thursday 10 December 2026, 10:00
const ago = (days: number, h = 12) => new Date(2026, 11, 10 - days, h).getTime();
const msg = (who: string, days: number, n = 0): LifeEvent => ({ id: `whatsapp:${who}${days}-${n}`, source: 'whatsapp', kind: 'message', at: ago(days), title: `Chatted with ${who}`, tier: 3, meta: { chat: who } });
const EVENTS: LifeEvent[] = [msg('Mum', 1), msg('Mum', 2), msg('Mum', 9), msg('Sam', 1)];

const added: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
for (const target of [document, window]) {
  const add = target.addEventListener.bind(target);
  target.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([target, type, fn, opts]);
    add(type, fn, opts as AddEventListenerOptions);
  }) as typeof target.addEventListener;
}

async function boot(view: string, { data = {} as Record<string, unknown> } = {}) {
  for (const [target, type, fn, opts] of added.splice(0)) target.removeEventListener(type, fn, opts as EventListenerOptions);
  dropTimers();
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  localStorage.setItem('arise-look-hint', 'seen');
  localStorage.setItem('pit-data-v1', JSON.stringify({ sessions: [], profile: { onboarded: true, skipped: true }, ...data }));
  document.body.innerHTML = '<nav id="tabs"></nav><main id="app"></main><div id="restbar" hidden></div><div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><input type="file" id="importFile" hidden>';
  history.replaceState(null, '', `#${view}`);
  const L = await import('./life/log');
  await L.addEvents(EVENTS);
  const S = await import('./store');
  await import('./app.js');
  const TR = await import('./life/trackers');
  return { S, L, TR };
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const text = (sel: string) => $(sel)?.textContent?.replace(/\s+/g, ' ').trim() || '';
const tick = () => new Promise((r) => setTimeout(r, 0));
const tap = async (sel: string) => {
  $(sel)!.click();
  await tick();
};
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(ok()).toBe(true);
};
const submit = async (sel: string, values: Record<string, string>) => {
  const form = $(sel) as HTMLFormElement;
  for (const [k, v] of Object.entries(values)) (form.elements.namedItem(k) as HTMLInputElement).value = v;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => {};
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(() => vi.useRealTimers());

// (The first boot loads the whole app cold, which can take a while.)
describe('Trackers', { timeout: 20_000 }, () => {
  it('starts from a small card on Today, which can be closed', async () => {
    await boot('today');
    expect(text('#trackersCard')).toContain('Track anything you like.');
    await tap('#trackersCard [data-act="tracker-hint-off"]');
    expect($('#trackersCard')!.hidden).toBe(true);
    await tap('[data-v="progress"]');
    await tap('.more-card [data-v="goals"]');
    await tap('.joined [data-v="trackers"]');
    expect(text('h1')).toBe('Trackers');
  });

  it('makes water from ready words, counts on its page and on Today, with Undo', async () => {
    const { S } = await boot('trackers');
    await tap('[data-act="tracker-example"][data-text="Water I drink"]');
    await until(() => text('.page-head h1') === 'Water I drink');
    expect(text('#toast')).toContain('Made "Water I drink".');
    const t = S.trackersList()[0];
    expect(t.pinned).toBe(true);
    await tap('[data-act="tracker-plus"]');
    await tap('[data-act="tracker-plus"]');
    expect(text('.tk-block .tk-big')).toBe('2 of 8 glasses today');
    await tap('[data-act="tracker-minus"]');
    expect(text('.tk-block .tk-big')).toBe('1 of 8 glasses today');
    expect($('.tk-chart')).not.toBeNull();
    expect($('.tk-chart')!.getAttribute('aria-label')).toContain('Water over the last 14 days');
    // On Today: one tap, with Undo.
    await tap('[data-v="today"]');
    expect(text('#trackersCard')).toContain('Water I drink');
    expect(text('#trackersCard')).toContain('1 of 8 glasses today');
    await tap('#trackersCard [data-act="tracker-plus"]');
    expect(text('#trackersCard')).toContain('2 of 8 glasses today');
    expect(text('#toast')).toContain('Added to Water I drink.');
    $('#toast .toast-undo')!.click();
    await tick();
    expect(text('#trackersCard')).toContain('1 of 8 glasses today');
    // Saved for sync.
    expect(Object.keys(JSON.parse(localStorage.getItem('pit-data-v1')!).trackers)).toEqual([t.id]);
  });

  it('makes a trip with checklists, a list and a log', async () => {
    const { S } = await boot('trackers');
    ($('#trackerDesc') as HTMLInputElement).value = 'Trip to Rome';
    await submit('[data-form="tracker-make"]', {});
    await until(() => text('.page-head h1') === 'Trip to Rome');
    expect(text('.tk-block[data-b="b1"]')).toContain('0 of 5 done');
    await tap('.tk-block[data-b="b1"] [data-act="tracker-tick"]');
    expect(text('.tk-block[data-b="b1"]')).toContain('1 of 5 done');
    await submit('[data-form="tracker-item"][data-b="b3"]', { text: 'Pantheon' });
    expect(text('.tk-block[data-b="b3"] .tk-items')).toBe('Pantheon');
    await submit('[data-form="tracker-entry"][data-b="b4"]', { n: '42.5', note: 'Train' });
    expect(text('.tk-block[data-b="b4"] .tk-entries')).toContain('42.5');
    expect(text('.tk-block[data-b="b4"] .tk-entries')).toContain('Train');
    // Its CSV.
    const saved: File[] = [];
    URL.createObjectURL = ((f: File) => (saved.push(f), 'blob:x')) as typeof URL.createObjectURL;
    URL.revokeObjectURL = () => {};
    await tap('[data-act="tracker-csv"]');
    await until(() => saved.length === 1);
    expect(saved[0].name).toBe('arise-tracker-trip-to-rome-2026-12-10.csv');
    const csv = await saved[0].text();
    expect(csv).toContain('Trip to Rome,Money spent,log,2026-12-10,42.5,,Train,,');
    expect(csv).toContain('Trip to Rome,Places to see,list,,,,,Pantheon,');
    // Renamed.
    await submit('[data-form="tracker-rename"]', { title: 'Rome in May' });
    expect(S.trackersList()[0].title).toBe('Rome in May');
  });

  it('fills calls with Mum from the life log, and the coach sees it only when it may', async () => {
    const { S, TR } = await boot('trackers');
    ($('#trackerDesc') as HTMLInputElement).value = 'How often I call mum';
    await submit('[data-form="tracker-make"]', {});
    await until(() => text('.page-head h1') === 'How often I call mum');
    await TR.refreshTrackers();
    // Two this week (Monday 7 December on), not the one last week or Sam's.
    await until(() => text('.tk-block[data-b="b1"] .tk-big') === '2 of 1 times this week');
    expect(text('.tk-block[data-b="b1"]')).toContain('Filled in from your calls and messages with Mum on this device.');
    expect(TR.contextFor(3).text).toContain('In touch with Mum: 2 of 1 times this week');
    expect(TR.contextFor(3).tier).toBe(3);
    expect(TR.contextFor(2).text).toBe('');
    // A block changed on its sheet.
    await tap('.tk-block[data-b="b1"] [data-act="tracker-block"]');
    await submit('[data-form="tracker-block"]', { title: 'Mum', goal: '3' });
    expect(S.trackersList()[0].blocks[0]).toMatchObject({ title: 'Mum', goal: 3, from: 'calls', who: 'Mum' });
  });

  it('makes a plain count when no AI can help, and deletes with Undo', async () => {
    const { S } = await boot('trackers');
    ($('#trackerDesc') as HTMLInputElement).value = 'feeding the cat';
    await submit('[data-form="tracker-make"]', {});
    await until(() => text('.page-head h1') === 'Feeding the cat');
    expect(text('#toast')).toContain('Made a simple count.');
    expect(S.trackersList()[0].blocks.map((b) => b.kind)).toEqual(['count', 'chart']);
    await tap('[data-act="tracker-delete"]');
    expect(S.trackersList()).toEqual([]);
    expect(text('.page-head h1')).toBe('Trackers');
    expect(text('#toast')).toContain('Deleted "Feeding the cat".');
    $('#toast .toast-undo')!.click();
    await tick();
    expect(S.trackersList().map((t) => t.title)).toEqual(['Feeding the cat']);
    expect(text('.page-head h1')).toBe('Feeding the cat');
  });
});
