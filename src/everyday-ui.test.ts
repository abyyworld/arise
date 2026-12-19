// @vitest-environment jsdom
// On screen: the box on Today that works out what you wrote and saves it, money owed and
// groceries on Today, the priority grid, and Write it my way on Coach.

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

async function boot(data: object = {}, view = 'today') {
  for (const [target, type, fn, opts] of added.splice(0)) target.removeEventListener(type, fn, opts as EventListenerOptions);
  dropTimers();
  vi.resetModules();
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  localStorage.setItem('arise-look-hint', 'seen');
  localStorage.setItem('pit-data-v1', JSON.stringify({ sessions: [], profile: { onboarded: true, skipped: true }, ...data }));
  document.body.innerHTML = '<nav id="tabs"></nav><main id="app"></main><div id="restbar" hidden></div><div id="sheet" hidden><div class="sheet-panel"><button class="sheet-close"></button><div class="sheet-body"></div></div></div><div id="toast"></div><input type="file" id="importFile" hidden>';
  history.replaceState(null, '', `#${view}`);
  const S = await import('./store');
  await import('./app.js');
  return { S, AI: await import('./ai.js') };
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const text = (sel: string) => $(sel)?.textContent?.replace(/\s+/g, ' ').trim() || '';
const tick = () => new Promise((r) => setTimeout(r, 0));
const tap = async (sel: string) => {
  $(sel)!.click();
  await tick();
};
const write = async (value: string) => {
  const box = $('#captureIn') as HTMLTextAreaElement;
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
};
const submit = async (sel: string) => {
  $(sel)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await tick();
};
const NOW = new Date(2026, 10, 24, 10, 0); // Tuesday 24 November 2026, 10:00

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => {};
});
afterEach(() => vi.useRealTimers());

describe('the box on Today', () => {
  it('shows what it will save, and saves a to-do, groceries and money owed where they go', async () => {
    const { S } = await boot();
    expect($('#captureCard')).toBeTruthy();

    await write('Call mum tomorrow at 5');
    expect(text('#captureWhat')).toBe('A to-do: "Call mum", Tomorrow at 17:00.');
    await submit('[data-form="capture"]');
    const todo = Object.values(S.state.todos)[0];
    expect(todo).toMatchObject({ title: 'Call mum', day: '2026-11-25', time: '17:00' });
    expect(text('#todoCard')).toContain('Call mum');
    expect(($('#captureIn') as HTMLTextAreaElement).value).toBe('');

    await write('buy milk, 2 bread and eggs');
    expect(text('#captureWhat')).toBe('Groceries: milk, 2 bread, eggs.');
    await submit('[data-form="capture"]');
    expect(S.groceriesList().map((g) => g.name)).toEqual(['milk', 'bread', 'eggs']);
    expect(text('#everydayCard')).toContain('Groceries (3)');
    expect(text('#everydayCard')).toContain('2 bread');

    await write('Sam owes me £12.50 for lunch');
    expect(text('#captureWhat')).toBe('Sam owes you £12.50 for lunch.');
    await submit('[data-form="capture"]');
    expect(text('#everydayCard')).toContain('Sam owes you £12.50');
  });

  it('can save the words as another kind, picked by hand', async () => {
    const { S } = await boot();
    await write('milk tomorrow');
    expect(text('#captureWhat')).toContain('A to-do');
    await tap('[data-act="capture-kind"][data-v="grocery"]');
    expect(text('#captureWhat')).toBe('Groceries: milk tomorrow.');
    expect($('[data-act="capture-kind"][data-v="grocery"]')!.getAttribute('aria-pressed')).toBe('true');
    await submit('[data-form="capture"]');
    expect(S.groceriesList().map((g) => g.name)).toEqual(['milk tomorrow']);
    expect(Object.keys(S.state.todos)).toEqual([]);
  });

  it('asks money owed with no amount in a sheet', async () => {
    const { S } = await boot();
    await write('I owe Ali');
    await tap('[data-act="capture-kind"][data-v="debt"]');
    expect(text('#captureWhat')).toBe('Money owed: you fill in who and how much next.');
    await submit('[data-form="capture"]');
    expect($('.debt-sheet')).toBeTruthy();
    (document.querySelector('#debtWho') as HTMLInputElement).value = 'Ali';
    (document.querySelector('#debtAmount') as HTMLInputElement).value = '50000';
    (document.querySelector('#debtCur') as HTMLSelectElement).value = 'UZS';
    await tap('.debt-sheet [data-act="debt-dir"][data-v="owe"]');
    await submit('[data-form="debt-save"]');
    expect(S.balances()).toMatchObject([{ who: 'Ali', net: -50000, cur: 'UZS' }]);
    expect(text('#everydayCard')).toContain('You owe Ali 50,000 UZS');
    expect(S.state.settings.currency).toBe('UZS');
  });
});

describe('money owed and groceries', () => {
  it('settles what was paid back, and clears what was bought', async () => {
    const { S } = await boot();
    S.addDebt({ who: 'Sam', amount: 10, cur: 'GBP', dir: 'owed', what: 'cinema' });
    S.addDebt({ who: 'Sam', amount: 4, cur: 'GBP', dir: 'owe' });
    S.addGroceries([{ name: 'Milk' }, { name: 'Eggs' }]);
    (await import('./everyday-ui.js')).repaint();
    expect(text('#everydayCard')).toContain('Sam owes you £6');
    expect(text('#everydayCard')).toContain("In all: you're owed £6.");

    await tap('[data-act="money-person"]');
    expect(text('.person-sheet')).toContain('Sam owes you £10');
    expect(text('.person-sheet')).toContain('cinema');
    await tap('[data-act="debt-settle-all"]');
    expect(S.balances()).toEqual([]);
    expect(text('#everydayCard')).toContain('No one owes anyone');

    await tap('[data-act="everyday-tab"][data-v="groceries"]');
    await tap('[data-act="grocery-tick"]');
    expect(S.groceriesList().filter((g) => g.got).map((g) => g.name)).toEqual(['Milk']);
    await tap('[data-act="grocery-clear"]');
    expect(S.groceriesList().map((g) => g.name)).toEqual(['Eggs']);
    // The tab stays where it was left.
    await boot({ groceries: S.state.groceries });
  });
});

describe('what matters, and when', () => {
  it('puts the next 14 days in four boxes, with a to-do moved up by hand', async () => {
    const { S } = await boot();
    S.addTodo({ title: 'Revise for the maths exam', day: '2026-11-25' });
    const t = S.addTodo({ title: 'Call the bank' })!;
    S.editTodo(t.id, { big: true });
    S.addTodo({ title: 'Water the plants', day: '2026-11-24' });
    S.addDebt({ who: 'Jo', amount: 20, cur: 'GBP', dir: 'owe', due: '2026-12-01' });
    (await import('./everyday-ui.js')).repaint();
    const AHEAD = await import('./ahead-ui.js');
    AHEAD.mattersSheet();
    await tick();
    const boxes = [...document.querySelectorAll('.grid4 > section')].map((s) => s.textContent!.replace(/\s+/g, ' ').trim());
    expect(boxes[0]).toContain('Do now');
    expect(boxes[0]).toContain('Revise for the maths exam');
    expect(boxes[1]).toContain('Call the bank');
    expect(boxes[1]).toContain('Pay Jo back £20');
    expect(boxes[2]).toContain('Water the plants');
  });
});

describe('a quick one on Today', () => {
  it('asks the 3 things that matter this week, adds them as to-dos, and asks the next one', async () => {
    const { S } = await boot(); // a Tuesday, with the best time not said yet
    expect(text('#askCard')).toContain('What are the 3 things that matter most this week?');
    (document.querySelector('#askIn') as HTMLTextAreaElement).value = 'Finish the essay\nEmail Eyal';
    await submit('[data-form="q-write"]');
    const added = Object.values(S.state.todos).sort((a, b) => a.title.localeCompare(b.title));
    expect(added.map((t) => [t.title, t.day, t.big])).toEqual([
      ['Email Eyal', '2026-11-29', true],
      ['Finish the essay', '2026-11-29', true],
    ]);
    expect(S.state.dismissed['q:week:2026-11-23']).toBeTruthy();
    expect(text('#askCard')).toContain('When do you think best?');
    await tap('[data-act="q-best"][data-v="evening"]');
    expect(S.state.settings.bestTime).toBe('evening');
    // Then, with nothing else open, one question to get to know them, kept as a note.
    expect(text('#askCard')).toContain('Getting to know you.');
    const notes: { title?: string; detail?: string }[] = [];
    (await import('./life/store-port')).setLifeStore({ addEvents: async (ev) => (notes.push(...(ev as never[])), ev.length) });
    const q = $('#askCard .ask-text')!.textContent!;
    (document.querySelector('#askIn') as HTMLTextAreaElement).value = 'Football with friends, then a long call home.';
    await submit('[data-form="q-write"]');
    await vi.waitFor(() => expect(notes).toHaveLength(1));
    expect(notes[0]).toMatchObject({ title: q, detail: `${q}\nFootball with friends, then a long call home.` });
    expect(text('#askCard')).toBe(''); // one a day
  });

  it('marks money paid back from the question', async () => {
    const { S } = await boot({ settings: { bestTime: 'morning' } });
    S.addDebt({ who: 'Sam', amount: 12, cur: 'GBP', dir: 'owed', due: '2026-11-20' });
    const t = S.addTodo({ title: 'Big one' })!;
    S.editTodo(t.id, { big: true });
    (await import('./everyday-ui.js')).repaint();
    const app = await import('./everyday-ui.js');
    document.querySelector('#askCard')!.outerHTML = app.questionCard();
    expect(text('#askCard')).toContain('Did Sam pay you back?');
    await tap('#askCard [data-act="q-paid"]');
    expect(S.balances()).toEqual([]);
  });
});

describe('the morning brief', () => {
  it('shows on Today in the morning when it is on, and plans plain notifications', async () => {
    const { S } = await boot({ settings: { bestTime: 'morning', briefAt: '08:00' } });
    S.addTodo({ title: 'Email Eyal', day: '2026-11-24' });
    S.addTodo({ title: 'Pay rent', day: '2026-11-25' });
    const UI = await import('./everyday-ui.js');
    expect(UI.briefCard()).toContain('1 to-do: Email Eyal.');
    expect(UI.briefCard(new Date(2026, 10, 24, 13))).toBe('');
    const B = await import('./brief');
    const list = B.nudges(Date.now(), 3);
    expect(list.map((n) => [new Date(n.at).getDate(), new Date(n.at).getHours(), n.body])).toEqual([
      [25, 8, 'Your day: 2 to-dos.'],
      [26, 8, 'Your day: 2 to-dos.'],
    ]);
    S.state.settings.notifyDetails = true;
    expect(B.nudges(Date.now(), 2)[0].body).toContain('Pay rent');
    S.state.settings.briefAt = '';
    expect(B.nudges(Date.now(), 3)).toEqual([]);
    expect(UI.briefCard()).toBe('');
  });
});

describe('the weekly review', () => {
  it('shows on Sunday afternoon, plans a plain note at 18:00, and goes when put away', async () => {
    vi.setSystemTime(new Date(2026, 10, 29, 16, 0)); // Sunday 29 November, 16:00
    const { S } = await boot({ settings: { bestTime: 'morning' } });
    const t = S.addTodo({ title: 'Pay rent', day: '2026-11-27' })!;
    S.setTodoDone(t.id, true);
    const UI = await import('./everyday-ui.js');
    document.querySelector('#reviewCard')!.outerHTML = UI.reviewCard();
    expect(text('#reviewCard')).toContain('1 to-do done: Pay rent.');
    expect(text('#reviewCard')).toContain('One thing to try');
    const R = await import('./review');
    const n = R.nudges(Date.now(), 3);
    expect(n.map((x) => [new Date(x.at).getHours(), x.body])).toEqual([[18, 'Your week is ready to look back on, with one thing to try next week.']]);
    await tap('[data-act="review-done"]');
    expect(text('#reviewCard')).toBe('');
    expect(R.nudges(Date.now(), 3)).toEqual([]);
    expect(UI.reviewCard(new Date(2026, 10, 25, 16, 0))).toBe('<div id="reviewCard"></div>'); // a Wednesday
  });
});

describe('part paid and undo', () => {
  it('takes part of a debt back, then all of it', async () => {
    const { S } = await boot({ settings: { bestTime: 'morning' } });
    const d = S.addDebt({ who: 'Sam', amount: 20, cur: 'GBP', dir: 'owed' })!;
    (await import('./everyday-ui.js')).repaint();
    await tap('[data-act="money-person"]');
    await tap('[data-act="debt-part"]');
    (document.querySelector(`#part-${d.id}`) as HTMLInputElement).value = '5';
    await submit(`[data-form="debt-part"][data-id="${d.id}"]`);
    expect(S.state.debts[d.id].paid).toBe(5);
    expect(text('.person-sheet')).toContain('Sam owes you £15');
    expect(text('#everydayCard')).toContain('Sam owes you £15');
    await tap('[data-act="debt-part"]');
    (document.querySelector(`#part-${d.id}`) as HTMLInputElement).value = '15';
    await submit(`[data-form="debt-part"][data-id="${d.id}"]`);
    expect(S.state.debts[d.id].settled).toBeTruthy();
  });

  it('undoes what the box saved, and puts the words back', async () => {
    const { S } = await boot({ settings: { bestTime: 'morning' } });
    await write('buy milk and eggs');
    await submit('[data-form="capture"]');
    expect(S.groceriesList()).toHaveLength(2);
    await tap('#toast .toast-undo');
    expect(S.groceriesList()).toHaveLength(0);
    expect(($('#captureIn') as HTMLTextAreaElement).value).toBe('buy milk and eggs');
  });

  it('moves a to-do whose time has passed today to the next free hour', async () => {
    const { S } = await boot({ settings: { bestTime: 'morning' } }); // 10:00
    S.addTodo({ title: 'Lab meeting', day: '2026-11-24', time: '11:00' });
    await write('call mum today at 9');
    await submit('[data-form="capture"]');
    const t = Object.values(S.state.todos).find((x) => x.title === 'Call mum')!;
    expect([t.day, t.time]).toEqual(['2026-11-24', '12:00']);
    expect(text('#toast')).toContain('That time had passed');
  });
});

describe('meals', () => {
  it("saves a meal from the box with its rough guess, shows today's meals and total, and the coach reads the days", async () => {
    await boot();
    expect(text('#mealsCard')).toBe('');
    await write('had porridge with banana for breakfast');
    expect(text('#captureWhat')).toBe('A meal for breakfast: about 360 kcal and 11 g protein.');
    await submit('[data-form="capture"]');
    await vi.waitFor(() => expect(text('#mealsCard')).toContain('Breakfast: porridge with banana'));
    expect(text('#mealsCard')).toContain('In all: about 360 kcal and 11 g protein.');
    expect(text('#toast')).toContain('Added to breakfast.');

    await write('ate xyz stuff and 2 eggs');
    expect(text('#captureWhat')).toContain('Not sure about "xyz stuff", so that\'s not counted.');
    await submit('[data-form="capture"]');
    await vi.waitFor(() => expect(text('#mealsCard')).toContain('xyz stuff'));
    expect(text('#mealsCard')).toContain('In all: about 510 kcal and 24 g protein.');
    expect(text('#mealsCard')).toContain("Not counted, as Arise isn't sure what it is: xyz stuff.");

    // The coach: each day's totals, only for an AI that may read everyday activity.
    const M = await import('./life/meals');
    expect(M.contextFor(2).text).toContain('- 2026-11-24: about 510 kcal, 24 g protein (2 meals, 1 not fully known)');
    expect(M.contextFor(1).text).toBe('');

    await tap('[data-act="meal-del"]');
    await vi.waitFor(() => expect(text('#mealsCard')).not.toContain('porridge'));
    expect(text('#mealsCard')).toContain('In all: about 150 kcal and 13 g protein.');
  });

  it('can save any words as a meal, picked by hand', async () => {
    await boot();
    await write('plov with non');
    expect(text('#captureWhat')).toBe('A note for today, in your life log.');
    await tap('[data-act="capture-kind"][data-v="meal"]');
    expect(text('#captureWhat')).toBe('A meal for breakfast: about 850 kcal and 27 g protein.');
    await submit('[data-form="capture"]');
    await vi.waitFor(() => expect(text('#mealsCard')).toContain('Breakfast: plov with non'));
  });
});

describe('push to talk from outside', () => {
  it('opens Today at #talk and starts the voice box (here: says it cannot work on this device)', async () => {
    await boot({}, 'talk');
    expect(location.hash).toBe('#today');
    expect($('#captureCard')).toBeTruthy();
    expect(text('#voice-captureIn')).toContain("can't work on this device");
  });
});

describe('Write it my way', () => {
  it('writes from rough notes on Coach, keeps the sample of how you write, and copies the result', async () => {
    const { S, AI } = await boot({}, 'coach');
    const writeSpy = vi.spyOn(AI, 'writeMyWay').mockResolvedValue('Hey Sam! Can’t make Friday, sorry.');
    vi.spyOn(AI, 'ready').mockReturnValue(true);
    expect($('#writeCard')).toBeTruthy();
    await tap('[data-act="write-open"]');
    await tap('[data-act="write-kind"][data-v="email"]');
    (document.querySelector('#writeNotes') as HTMLTextAreaElement).value = 'tell sam cant make fri';
    (document.querySelector('#writeVoice') as HTMLTextAreaElement).value = 'hey!! so sorry about that lol';
    await submit('[data-form="write-go"]');
    await vi.waitFor(() => expect(text('#writeText')).toBe('Hey Sam! Can’t make Friday, sorry.'));
    expect(writeSpy).toHaveBeenCalledWith('tell sam cant make fri', 'email', expect.objectContaining({ to: '' }));
    expect(S.state.settings.voice).toBe('hey!! so sorry about that lol');
    // Their own change to the draft, copied, becomes a new sample.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
    ($('#writeText') as HTMLTextAreaElement).value = 'hey sam cant make fri sorry!!';
    await tap('[data-act="write-copy"]');
    expect(S.state.settings.voice).toBe('hey!! so sorry about that lol\n\nhey sam cant make fri sorry!!');
  });
});
