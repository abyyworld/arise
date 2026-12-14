// @vitest-environment jsdom
// Deadlines and other calendars, put together on the device: the list the screens use and Done, the
// reminders on the phone (with their buttons, within the 64 iOS keeps) and on the web while Arise
// is open, the quiet hours for all of them, and what a tap on a button does.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./lib/firebase', () => import('./test/fake-firebase'));

const NOW = new Date(2027, 4, 5, 12); // Wednesday 5 May 2027, noon
const at = NOW.getTime();
const when = (d: number, h = 0, m = 0) => new Date(2027, 4, d, h, m).getTime();
const EVENTS = {
  a: { id: 'a', title: 'Summer school', allDay: true, start: '2027-06-20', url: 'https://example.com/s', by: { day: '2027-05-06', what: 'apply' }, created: at, at },
  b: { id: 'b', title: 'Robot fair', allDay: true, start: '2027-05-20', status: 'applied', by: { day: '2027-05-12', what: 'cancel' }, created: at, at },
};
const TODOS = { t: { id: 't', title: 'Print the form', day: '2027-05-05', time: '23:00', created: at, at } };
const LINKED = [
  { id: 'calendar:ics:1', source: 'calendar', kind: 'event', at: when(7), end: when(8), title: 'DEADLINE CityHack', tier: 2, url: 'https://example.com/spy', meta: { app: 'ics', allDay: true } },
  { id: 'calendar:g1', source: 'calendar', kind: 'event', at: when(5, 15), end: when(5, 16), title: 'Lecture', tier: 2, meta: { app: 'google-calendar', location: 'Room 4' } },
];

type Sent = { id: number; title: string; body: string; schedule: { at: Date }; actionTypeId?: string; extra?: object };
function fakePhone() {
  const calls: string[] = [];
  const types: { id: string; actions: { id: string; foreground: boolean }[] }[] = [];
  const scheduled: Sent[] = [];
  (globalThis as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true,
    PluginHeaders: [{ name: 'LocalNotifications' }],
    nativePromise: async (_p: string, method: string, o: { notifications?: Sent[]; types?: typeof types } = {}) => {
      calls.push(method);
      if (method === 'checkPermissions' || method === 'requestPermissions') return { display: 'granted' };
      if (method === 'cancelAll') return void scheduled.splice(0);
      if (method === 'registerActionTypes') return void types.push(...(o.types || []));
      if (method === 'schedule') return void scheduled.push(...(o.notifications || []));
    },
    nativeCallback: () => 'callback-1',
  };
  return { calls, types, scheduled };
}

async function load({ settings = {}, linked = LINKED as object[], events = EVENTS as object, todos = TODOS as object } = {}) {
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  localStorage.setItem('arise-push', JSON.stringify({ token: 'tok' }));
  localStorage.setItem('pit-data-v1', JSON.stringify({ sessions: [], profile: { onboarded: true, skipped: true }, settings, events, todos }));
  if (linked.length) await (await import('./life/log')).addEvents(linked as never);
  const D = await import('./deadlines');
  const S = await import('./store');
  await import('./life/screens.js'); // (sets up the life log's store, as the app does)
  await D.refresh({ maxAge: 0 });
  return { D, S, N: await import('./native.js'), A: await import('./todo-alerts.js') };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

describe('the list the screens use', () => {
  it('has your own and the linked ones, and Done closes either', async () => {
    const { D, S } = await load();
    const list = D.openDeadlines();
    expect(list.map((d) => [d.src, d.title, d.what, d.day, d.left, d.words, d.url, d.late])).toEqual([
      ['own', 'Summer school', 'apply', '2027-05-06', 1, 'Apply by tomorrow', 'https://example.com/s', false],
      ['linked', 'DEADLINE CityHack', 'other', '2027-05-07', 2, 'Due Friday', 'https://example.com/spy', false],
      ['own', 'Robot fair', 'cancel', '2027-05-12', 7, expect.stringMatching(/^Cancel by .*, or keep it$/), undefined, false],
    ]);
    expect(D.doneDeadline(list[0].key)).toBe(true);
    expect(S.state.events.a.by?.done).toBe(at);
    expect(D.doneDeadline(list[1].key)).toBe(true);
    expect(Object.keys(S.state.dismissed).some((k) => k.startsWith('need:deadline:linked:'))).toBe(true);
    expect(D.openDeadlines().map((d) => d.title)).toEqual(['Robot fair']);
    expect(D.doneDeadline('own:nothing')).toBe(false);
  });
});

describe('on the phone', () => {
  it('plans them with their buttons, plain unless details are on', async () => {
    const phone = fakePhone();
    const { D, N } = await load({ settings: { notify: true } });
    D.initDeadlines({ did: () => {} });
    await N.syncNotifications();
    await vi.waitFor(() => expect(phone.scheduled.some((n) => n.id >= 9000)).toBe(true));
    expect(phone.calls.indexOf('registerActionTypes')).toBeLessThan(phone.calls.lastIndexOf('schedule'));
    expect(phone.types.find((x) => x.id === 'todo')?.actions).toEqual([
      { id: 'done', title: 'Done', foreground: true },
      { id: 'later', title: 'In an hour', foreground: true },
    ]);
    const cal = phone.scheduled.filter((n) => n.id >= 9000);
    expect(cal.map((n) => [n.title, n.schedule.at.getTime(), n.actionTypeId]).slice(0, 4)).toEqual([
      ['Something in your calendar', when(5, 14, 30), 'event'],
      ['A deadline coming up', when(6, 9), 'deadline'],
      ['A deadline today', when(6, 9), 'deadline-day'],
      ['A deadline today', when(7, 9), 'deadline-day'],
    ]);
    expect(phone.scheduled.find((n) => n.id >= 6000 && n.id < 7000)).toMatchObject({ actionTypeId: 'todo', extra: { open: 'act', kind: 'todo', ref: 't' } });
    expect(JSON.stringify(phone.scheduled)).not.toMatch(/CityHack|Lecture|Summer school/);
  });

  it('stays within what iOS keeps with a very full calendar, soonest first', async () => {
    fakePhone();
    const many = Array.from({ length: 200 }, (_, i) => ({ ...LINKED[1], id: `calendar:m${i}`, title: `Class ${i}`, at: when(5, 13) + i * 1800_000, end: when(5, 14) + i * 1800_000 }));
    const { D, N } = await load({ linked: many });
    D.initDeadlines({ did: () => {} });
    const list = N.upcoming(NOW);
    expect(list.length).toBeLessThanOrEqual(63);
    expect(new Set(list.map((n) => n.id)).size).toBe(list.length);
    expect(list.filter((n) => n.id >= 9000).length).toBeLessThanOrEqual(40);
    expect(list.map((n) => n.at.getTime())).toEqual(list.map((n) => n.at.getTime()).sort((x, y) => x - y));
  });

  it('keeps reminders out of the quiet hours, but a to-do at the time they picked', async () => {
    fakePhone();
    // A linked event at 09:00 with its reminder 2 hours before, so inside the quiet hours.
    const linked = [{ ...LINKED[1], id: 'calendar:early', title: 'Class', at: when(6, 9), end: when(6, 10) }];
    const times = async (quietAll: boolean) => {
      const { N, D } = await load({ linked, events: {}, settings: { quietAll, quietFrom: '22:00', quietTo: '08:00', calRemind: 120 } });
      return { todo: N.todoReminders(NOW)[0].at.getTime(), event: D.calendarReminders(NOW.getTime(), when(8))[0].at };
    };
    expect(await times(false)).toEqual({ todo: when(5, 23), event: when(6, 7) });
    expect(await times(true)).toEqual({ todo: when(5, 23), event: when(6, 8) });
  });
  it('has them on from the start', async () => {
    const { S } = await load();
    expect(S.state.settings).toMatchObject({ quietAll: true, quietFrom: '22:00', quietTo: '08:00' });
  });
});

describe('on the web, while Arise is open', () => {
  it('come through the service worker with buttons, and not once done', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    const shown: [string, { tag: string; data?: object; actions?: object[] }][] = [];
    vi.stubGlobal('Notification', Object.assign(function () {}, { permission: 'granted' }));
    const reg = { showNotification: async (t: string, o: { tag: string }) => void shown.push([t, o]) };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => reg, addEventListener() {} } });
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const { D, A } = await load({ settings: { notifyDetails: true } });
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    D.initDeadlines({ did: () => {} });
    const spy = D.openDeadlines().find((d) => d.src === 'linked')!;
    A.planAlerts();
    D.doneDeadline(spy.key);
    await vi.advanceTimersByTimeAsync(22 * 3600_000);
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
    expect(shown.map(([t]) => t)).toEqual(['Lecture', 'Print the form', 'Summer school']);
    expect(shown[1][1]).toMatchObject({ tag: 'todo-t', data: { act: { kind: 'todo', ref: 't' } }, actions: [{ action: 'done', title: 'Done' }, { action: 'later', title: 'In an hour' }] });
    expect(shown[2][1]).toMatchObject({ body: 'Closes today.', data: { act: { kind: 'deadline', ref: 'own:a' } }, actions: [{ action: 'done', title: 'Done' }] });
  });
});

describe('a tap on a button', () => {
  it('does it, and says so', async () => {
    const { D, S } = await load();
    expect(D.doAct({ kind: 'todo', act: 'later', ref: 't' })).toEqual({ said: 'Moved to 13:00: Print the form' });
    expect(S.state.todos.t).toMatchObject({ day: '2027-05-05', time: '13:00' });
    expect(D.doAct({ kind: 'todo', act: 'done', ref: 't' })).toEqual({ said: 'Done: Print the form' });
    expect(S.state.todos.t.done).toBe(at);
    expect(D.doAct({ kind: 'todo', act: 'done', ref: 'gone' })).toEqual({ said: '' });

    expect(D.doAct({ kind: 'deadline', act: 'tomorrow', ref: 'own:a' })).toEqual({ said: 'Back tomorrow: Summer school' });
    expect(D.openDeadlines().some((d) => d.key === 'own:a')).toBe(true);
    expect(D.doAct({ kind: 'deadline', act: 'tap', ref: 'own:a' })).toEqual({ said: '', open: { event: 'a' } });
    expect(D.doAct({ kind: 'deadline', act: 'done', ref: 'own:a' })).toEqual({ said: 'Done: Summer school' });
    expect(D.doAct({ kind: 'deadline', act: 'open', ref: '' })).toEqual({ said: '', open: {} });
    expect(D.doAct({ kind: 'event', act: 'open', ref: 'calendar:g1' })).toEqual({ said: '', open: { day: '2027-05-05' } });
  });
});

describe('around them', () => {
  it('a calendar file read again keeps what was set here: where it stands, the link and Done', async () => {
    const { S } = await load({ linked: [] });
    S.setEventDone('a', true);
    const { by, ...a } = S.state.events.a;
    S.importEvents([{ ...a, title: 'Summer school (moved)', by: { what: by!.what, day: by!.day } }]);
    expect(S.state.events.a).toMatchObject({ title: 'Summer school (moved)', by: { done: at } });
    const { url: _u, by: _b, ...bare } = S.state.events.a;
    S.importEvents([bare]);
    expect(S.state.events.a).toMatchObject({ url: 'https://example.com/s', by: { done: at } });
  });

  it('the coach sees your own, not those of other calendars here', async () => {
    const { S } = await load();
    const AI = await import('./ai.js');
    const text = AI.buildContext();
    expect(text).toContain('## Deadlines\n- 2027-05-06: Summer school (Apply by tomorrow)');
    expect(text.split('## Deadlines')[1].split('##')[0]).not.toContain('CityHack');
    S.setEventDone('a', true);
    S.setEventDone('b', true);
    expect(AI.buildContext()).not.toContain('## Deadlines');
  });
});
