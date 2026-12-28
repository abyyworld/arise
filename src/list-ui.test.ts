// @vitest-environment jsdom
// Your list: writing one, where it stands, its date and reminders, on Today and in the Calendar.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dropTimers } from './test/old-timers';

vi.mock('./lib/firebase', () => import('./test/fake-firebase'));

const added: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
for (const target of [document, window]) {
  const add = target.addEventListener.bind(target);
  target.addEventListener = ((type: string, fn: EventListenerOrEventListenerObject, opts?: unknown) => {
    added.push([target, type, fn, opts]);
    add(type, fn, opts as AddEventListenerOptions);
  }) as typeof target.addEventListener;
}

const NOW = new Date(2026, 10, 13, 10); // Friday 13 November 2026
const T = (id: string, x: object) => ({ [id]: { id, title: id, created: 1, at: 1, ...x } });
async function boot(todos: object = {}, view = 'list', settings: object = {}) {
  for (const [target, type, fn, opts] of added.splice(0)) target.removeEventListener(type, fn, opts as EventListenerOptions);
  dropTimers();
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  localStorage.setItem('arise-look-hint', 'seen');
  localStorage.setItem('pit-data-v1', JSON.stringify({ sessions: [], profile: { onboarded: true, skipped: true }, todos, settings }));
  document.body.innerHTML = '<nav id="tabs"></nav><main id="app"></main><div id="restbar" hidden></div><div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><input type="file" id="importFile" hidden>';
  history.replaceState(null, '', `#${view}`);
  const S = await import('./store');
  await import('./app.js');
  return { S, AI: await import('./ai.js') };
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const val = (sel: string, v: string, type = 'input') => {
  const el = $(sel) as HTMLInputElement;
  el.value = v;
  el.dispatchEvent(new Event(type, { bubbles: true }));
};
const text = (sel: string) => $(sel)?.textContent?.replace(/\s+/g, ' ').trim() || '';
const names = (sel = '#lsBody .ls-group') => [...document.querySelectorAll(`${sel} .ls-open b`)].map((x) => x.textContent);
const submit = (name: string) => $(`form[data-form="${name}"]`)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const one = (S: typeof import('./store')) => Object.values(S.state.todos).filter((t) => !t.gone)[0];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => {};
});
afterEach(() => vi.useRealTimers());

describe('Your list', () => {
  it('starts with what to write, and adds a sentence in its area with its day', async () => {
    const { S } = await boot();
    expect(document.querySelectorAll('.ls-empty li')).toHaveLength(6);
    val('#lsIn', 'Apply to the Northwind fellowship by 20 November');
    expect(text('#lsWhat')).toMatch(/^Applications: "Northwind fellowship", apply by /);
    submit('ls-add');
    expect(one(S)).toMatchObject({ title: 'Northwind fellowship', area: 'apply', day: '2026-11-20' });
    expect(names()).toEqual(['Northwind fellowship']);
    expect(text('.ls-row .ls-when')).toBe('7 days');
    $('.toast-undo')!.click();
    expect(names()).toEqual([]);
  });

  it('asks for the area when the words do not say', async () => {
    const { S } = await boot();
    val('#lsIn', 'Something odd by Friday');
    submit('ls-add');
    expect(one(S)).toBeUndefined();
    $('#lsPick [data-v="event"]')!.click();
    submit('ls-add');
    expect(one(S)).toMatchObject({ area: 'event', title: 'Something odd', day: '2026-11-20' });
  });

  it('changes where it stands in the row: applied uses up the date, and Undo brings it back', async () => {
    const { S } = await boot(T('a', { area: 'apply', day: '2026-11-20', next: 'Ask Jo' }));
    val('[data-ls-stage="a"]', 'waiting', 'change');
    expect(S.state.todos.a).toMatchObject({ stage: 'waiting' });
    expect(S.state.todos.a.day).toBeUndefined();
    expect(text('.ls-group h2')).toBe('Waiting to hear');
    $('.toast-undo')!.click();
    expect(S.state.todos.a).toMatchObject({ day: '2026-11-20', next: 'Ask Jo' });
    val('[data-ls-stage="a"]', 'no', 'change');
    expect(S.state.todos.a.done).toBeTruthy();
    expect(names()).toEqual([]);
    expect(text('.more-box summary')).toBe('Finished (1)');
    val('[data-ls-stage="a"]', 'doing', 'change');
    expect(S.state.todos.a.done).toBeUndefined();
  });

  it('opens one to change everything, refuses a bad link, and deletes with Undo', async () => {
    const { S } = await boot(T('a', { area: 'place' }));
    $('[data-act="ls-open"]')!.click();
    val('#lsUrl', 'not a link');
    submit('ls-save');
    expect(S.state.todos.a.url).toBeUndefined();
    val('#lsUrl', 'https://example.com/house');
    val('#lsDay', '2026-11-16');
    val('#lsNotes', '<b>two rooms</b>');
    submit('ls-save');
    expect(S.state.todos.a).toMatchObject({ url: 'https://example.com/house', day: '2026-11-16', notes: '<b>two rooms</b>' });
    $('[data-act="ls-open"]')!.click();
    expect($('.ls-sheet b')).toBeNull();
    $('[data-act="ls-del"]')!.click();
    expect(S.state.todos.a.gone).toBe(true);
    $('.toast-undo')!.click();
    expect(S.state.todos.a.title).toBe('a');
  });

  it('shows one area at a time', async () => {
    await boot({ ...T('a', { area: 'apply' }), ...T('b', { area: 'event' }) });
    $('.ls-areas [data-v="event"]')!.click();
    expect(names()).toEqual(['b']);
    $('.ls-areas [data-v=""]')!.click();
    expect(names()).toHaveLength(2);
  });
});

describe('Your list elsewhere', () => {
  it('on Today: due soon in the list, not among the to-dos, first when it is close, and said once', async () => {
    const { S } = await boot({ ...T('Northwind', { area: 'apply', day: '2026-11-14' }), ...T('Far', { area: 'event', day: '2027-03-01' }), ...T('Milk', { day: '2026-11-13' }) }, 'today');
    expect(text('#first')).toContain('Northwind');
    expect(names('.cols #listCard')).toEqual([]);
    expect(names('.more-box #listCard')).toEqual(['Northwind']);
    expect([...document.querySelectorAll('#todoCard .qtitle')].map((x) => x.textContent)).toEqual(['Milk']);
    expect(text('#firstSay')).toContain('Northwind');
    expect(text('#needsCard')).toContain('Apply tomorrow');
    $('#needsCard [data-act="need-done"]')!.click();
    expect(S.state.todos.Northwind.stage).toBe('waiting');
    expect(text('#toast')).toContain('Applied: Northwind');
  });

  it('the box on Today puts an application on it, with Undo', async () => {
    const { S } = await boot({}, 'today');
    val('#captureIn', 'Apply to the Northwind fellowship by 20 November');
    expect(text('#captureWhat')).toContain('Applications: "Northwind fellowship"');
    submit('capture');
    await vi.waitFor(() => expect(one(S)).toMatchObject({ area: 'apply', day: '2026-11-20' }));
    $('.toast-undo')!.click();
    expect(one(S)).toBeUndefined();
  });

  it('in the Calendar on its day, opening the same sheet', async () => {
    await boot(T('Northwind', { area: 'apply', day: '2026-11-13' }), 'calendar');
    expect(names('#calDay')).toEqual(['Northwind']);
    $('#calDay [data-act="ls-open"]')!.click();
    expect(text('.ls-sheet h2')).toBe('Northwind');
  });

  it('reminds before the day, plain unless details are on, and never through a to-do time', async () => {
    const { S } = await boot(T('Northwind', { area: 'apply', day: '2026-11-20', time: '17:00' }));
    const { calendarReminders } = await import('./deadlines');
    const list = calendarReminders(NOW.getTime(), NOW.getTime() + 9 * 86_400_000);
    expect(list.map((r) => new Date(r.at).getDate())).toEqual([17, 19, 20, 20]);
    expect(JSON.stringify(list.map((r) => [r.title, r.body]))).not.toContain('Northwind');
    S.state.settings.notifyDetails = true;
    expect(calendarReminders(NOW.getTime(), NOW.getTime() + 9 * 86_400_000)[0].title).toBe('Northwind');
    const { todoReminders } = await import('./native.js');
    expect(todoReminders(NOW)).toEqual([]);
  });

  it('the coach knows it, without the trials for an AI that may not read everything', async () => {
    const { AI } = await boot({ ...T('Northwind', { area: 'apply', day: '2026-11-14' }), ...T('Acme', { area: 'trial', day: '2026-11-13', notes: 'said no' }) });
    const less = AI.buildContext({ e: 'free' });
    expect(less).toContain('Northwind (To apply');
    expect(less).not.toMatch(/Acme|said no/);
    expect(AI.buildContext({ e: 'private' })).toContain('Trials: Acme');
  });
});
