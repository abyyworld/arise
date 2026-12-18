// @vitest-environment jsdom
// Needs you on Today: money due, a late to-do and two things at once, each opened with one tap,
// snoozed until tomorrow or dropped; nothing at all when nothing needs them; a reply owed by email
// drafted with Write it my way, then copied or opened in Gmail; mail and messages from the life
// log read the right way round; and the topics for next-step messages in Settings.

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
  return { S, AI: await import('./ai.js'), N: await import('./native.js'), NEEDS: await import('./needs'), UI: await import('./needs-ui.js') };
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const text = (sel: string) => $(sel)?.textContent?.replace(/\s+/g, ' ').trim() || '';
const tap = async (sel: string) => {
  $(sel)!.click();
  await new Promise((r) => setTimeout(r, 0));
};
const NOW = new Date(2026, 11, 5, 12, 0); // Saturday 5 December 2026, 12:00
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  window.scrollTo = () => {};
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const DATA = {
  debts: { d1: { id: 'd1', who: 'Sam', amount: 20, cur: 'GBP', dir: 'owe', due: '2026-12-04', created: 1, at: 1 } },
  todos: { t1: { id: 't1', title: 'Send the form', day: '2026-12-03', created: 1, at: 1 } },
};

describe('Needs you on Today', () => {
  it('shows nothing when nothing needs them', async () => {
    await boot();
    expect($('#needsCard')).not.toBeNull();
    expect($('#needsCard')!.innerHTML).toBe('');
  });

  it('lists what needs them, most urgent first, near the plan', async () => {
    const { S } = await boot(DATA);
    S.addEvent({ id: 'e1', title: 'Dentist', start: '2026-12-05T15:00', end: '2026-12-05T16:00', tz });
    S.addEvent({ id: 'e2', title: 'Team call', start: '2026-12-05T15:30', end: '2026-12-05T16:30', tz });
    const titles = [...document.querySelectorAll('#needsCard .need-title')].map((e) => e.textContent);
    expect(titles).toEqual(['Dentist and Team call overlap', 'Pay Sam back £20', 'Send the form']);
    expect(text('#needsCard')).toContain('Needs you');
    expect(text('#needsCard')).toContain('1 day late');
    expect(text('#needsCard')).toContain('Was due 2 days ago');
    // Just above the plan's cards.
    const cards = [...document.querySelectorAll('#needsCard, #aheadCards')].map((e) => e.id);
    expect(cards).toEqual(['needsCard', 'aheadCards']);
  });

  it('opens each with one tap', async () => {
    const { S } = await boot(DATA);
    await tap('#needsCard .need-row.money .need-open');
    expect(text('.person-sheet')).toContain('Sam');
    await tap('#needsCard .need-row.todo .need-open');
    expect(($('#todoEditTitle') as HTMLInputElement).value).toBe('Send the form');
    S.addEvent({ id: 'e1', title: 'Dentist', start: '2026-12-05T15:00', end: '2026-12-05T16:00', tz });
    S.addEvent({ id: 'e2', title: 'Team call', start: '2026-12-05T15:30', end: '2026-12-05T16:30', tz });
    await tap('#needsCard .need-row.clash .need-open');
    expect(text('.need-sheet')).toContain('15:00 to 16:00: Dentist');
    expect($('.need-sheet [data-act="nav"][data-v="calendar"]')).not.toBeNull();
  });

  it('snoozes until tomorrow and drops for good, on every device', async () => {
    const { S, NEEDS, UI } = await boot(DATA);
    const money = NEEDS.list().find((n) => n.kind === 'money')!;
    await tap('#needsCard .need-row.money [data-act="need-snooze"]');
    expect(S.state.dismissed[`need:snooze:2026-12-05:${money.id}`]).toBe(NOW.getTime());
    expect($('#needsCard .need-row.money')).toBeNull();
    // Tomorrow it's back.
    vi.setSystemTime(new Date(2026, 11, 6, 9, 0));
    UI.repaint();
    expect($('#needsCard .need-row.money')).not.toBeNull();
    await tap('#needsCard .need-row.money [data-act="need-drop"]');
    expect(S.state.dismissed[money.drop]).toBeTruthy();
    expect($('#needsCard .need-row.money')).toBeNull();
    // Kept through a restart (the dismissed list is cleaned like the rest).
    const V = await import('./lib/validate');
    expect(V.cleanState(JSON.parse(JSON.stringify(S.state)), S.state.settings).dismissed[money.drop]).toBeTruthy();
  });

  it('shows at most 6', async () => {
    const todos: Record<string, object> = {};
    for (let i = 0; i < 9; i++) todos[`t${i}`] = { id: `t${i}`, title: `Late thing ${i}`, day: '2026-12-01', created: 1, at: 1 };
    await boot({ todos });
    expect(document.querySelectorAll('#needsCard .need-row')).toHaveLength(6);
  });
});

describe('a reply owed, drafted', () => {
  const REPLY = {
    id: 'reply:18c2f0a1b2c3d4e5',
    kind: 'reply' as const,
    title: 'Reply to Jane Doe',
    why: 'The contract · 2 days ago',
    score: 67,
    drop: 'need:reply:18c2f0a1b2c3d4e5',
    ref: '18c2f0a1b2c3d4e5',
    mail: { from: '"Jane Doe" <jane@example.com>', name: 'Jane Doe', subject: 'The contract', preview: 'Could you look at clause 4?', thread: '18c2f0a1b2c3d4e0' },
  };

  it('drafts it with Write it my way, to copy or open in Gmail; Arise never sends it', async () => {
    const { AI, NEEDS, UI } = await boot();
    vi.spyOn(NEEDS, 'list').mockReturnValue([REPLY]);
    UI.repaint();
    expect(text('#needsCard')).toContain('Reply to Jane Doe');
    await tap('#needsCard .need-open');
    expect(text('.need-sheet')).toContain('Could you look at clause 4?');
    expect(($('.need-sheet a') as HTMLAnchorElement).href).toBe('https://mail.google.com/mail/u/0/#inbox/18c2f0a1b2c3d4e0');
    vi.spyOn(AI, 'ready').mockReturnValue(true);
    const draft = vi.spyOn(AI, 'draftReply').mockResolvedValue('Hi Jane, clause 4 looks fine to me.');
    await tap('.need-sheet [data-act="need-draft"]');
    await vi.waitFor(() => expect(($('#needDraftText') as HTMLTextAreaElement).value).toBe('Hi Jane, clause 4 looks fine to me.'));
    expect(draft).toHaveBeenCalledWith(REPLY.mail, expect.anything());
    expect(($('.need-draft a') as HTMLAnchorElement).href).toBe('https://mail.google.com/mail/u/0/#inbox/18c2f0a1b2c3d4e0');
    expect(text('.need-draft')).toContain('Arise never sends it');
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void copied.push(t) }, configurable: true });
    await tap('[data-act="need-copy"]');
    expect(copied).toEqual(['Hi Jane, clause 4 looks fine to me.']);
  });

  it('says why when the AI in use may not read mail', async () => {
    const { AI, NEEDS, UI } = await boot();
    vi.spyOn(NEEDS, 'list').mockReturnValue([REPLY]);
    UI.repaint();
    vi.spyOn(AI, 'ready').mockReturnValue(true);
    vi.spyOn(AI, 'draftReply').mockRejectedValue(new Error("The AI you use now can't read your mail."));
    await tap('#needsCard [data-act="need-draft"]');
    await vi.waitFor(() => expect(text('#needDraftOut')).toContain("can't read your mail"));
  });
});

describe('mail and messages from the life log', () => {
  it('reads a Gmail email the right way round', async () => {
    const { NEEDS } = await boot();
    const got = { id: 'email:gmail:18c2f0a1b2c3d4e5', source: 'email', kind: 'message', at: 1, title: 'Email from Jane Doe: Re: Saturday: the plan', detail: 'Hi!', tier: 3, meta: { app: 'gmail', from: '"Jane Doe" <jane@example.com>', unread: true, labels: 'Unread, Important, Primary, Inbox', thread: '18c2f0a1b2c3d4e0' } } as const;
    expect(NEEDS.mailOf(got)).toEqual({ id: '18c2f0a1b2c3d4e5', at: 1, from: '"Jane Doe" <jane@example.com>', subject: 'Re: Saturday: the plan', sent: false, important: true, thread: '18c2f0a1b2c3d4e0', preview: 'Hi!' });
    const sent = { ...got, id: 'email:gmail:18c2f0a1b2c3d4e6', title: 'Emailed Jane Doe: Re: Saturday', meta: { app: 'gmail', from: 'me@example.com', to: 'Jane Doe <jane@example.com>', unread: false, labels: 'Sent', thread: '18c2f0a1b2c3d4e0' } };
    expect(NEEDS.mailOf(sent)).toMatchObject({ sent: true, important: false });
    expect(NEEDS.mailOf({ ...got, meta: { ...got.meta, app: 'outlook' } })).toBeNull();
  });

  it('reads a text or a Messages message with its direction, and nothing else', async () => {
    const { NEEDS } = await boot();
    const text = { id: 'android:sms:1-1', source: 'android', kind: 'message', at: 5, title: 'Text from Anna', tier: 3, meta: { device: 'android', via: 'sms', direction: 'in', name: 'Anna', number: '+447700900123' } } as const;
    expect(NEEDS.chatOf(text)).toMatchObject({ name: 'Anna', at: 5, out: false });
    expect(NEEDS.chatOf({ ...text, meta: { ...text.meta, direction: 'out' } })).toMatchObject({ out: true });
    expect(NEEDS.chatOf({ ...text, meta: { device: 'android', name: 'Anna' } })).toBeNull();
    expect(NEEDS.chatOf({ id: 'mac:mail:1', source: 'mac', kind: 'message', at: 5, title: 'Email from Anna', tier: 3, meta: { channel: 'email', direction: 'in' } })).toBeNull();
  });
});

describe('topics for next-step messages', () => {
  const GOAL = {
    id: 'g1',
    title: 'Pass the exam',
    category: 'learning',
    why: '',
    by: '',
    created: '2026-11-01',
    updated: 1,
    status: 'active',
    quests: [{ id: 'q1', title: 'Study maths', schedule: { kind: 'daily' }, amount: { target: 45, unit: 'min' }, created: '2026-11-01' }],
    measures: [],
    milestones: [],
  };

  it('turns a topic off and keeps only the urgent ones, where the messages are planned', async () => {
    vi.setSystemTime(new Date(2026, 11, 5, 7, 0));
    const { S, N } = await boot({ goals: [GOAL], debts: { d1: { id: 'd1', who: 'Sam', amount: 20, cur: 'GBP', dir: 'owe', due: '2026-12-05', created: 1, at: 1 } } }, 'settings');
    S.state.settings.notifyDetails = true;
    S.state.settings.quietTo = '07:00';
    const planned = () => N.upcoming(new Date()).filter((n) => n.id >= 8000 && n.id < 9000).map((n) => n.title);
    expect(planned()).toContain('Pay Sam back today');
    expect(planned().some((t) => t.startsWith('Next: '))).toBe(true);

    const plans = $('#aheadSettings input[data-set="topic"][value="plans"]') as HTMLInputElement;
    plans.checked = false;
    plans.dispatchEvent(new Event('change', { bubbles: true }));
    expect(S.state.settings.nudgeOff).toEqual(['plans']);
    expect(planned().some((t) => t.startsWith('Next: '))).toBe(false);
    expect(planned()).toContain('Pay Sam back today');

    plans.checked = true;
    plans.dispatchEvent(new Event('change', { bubbles: true }));
    const urgent = $('#aheadSettings input[data-set="nudgeUrgent"]') as HTMLInputElement;
    urgent.checked = true;
    urgent.dispatchEvent(new Event('change', { bubbles: true }));
    expect(S.state.settings).toMatchObject({ nudgeOff: [], nudgeUrgent: true });
    // The weekly review has its own switch, so it stays.
    expect(planned()).toEqual(['Pay Sam back today', 'Your week']);

    const money = $('#aheadSettings input[data-set="topic"][value="money"]') as HTMLInputElement;
    money.checked = false;
    money.dispatchEvent(new Event('change', { bubbles: true }));
    expect(planned()).toEqual(['Your week']);
  });

  it('keeps the settings through a restart or sync, and cleans what is wrong', async () => {
    const { S } = await boot();
    const V = await import('./lib/validate');
    expect(S.state.settings).toMatchObject({ nudgeOff: [], nudgeUrgent: false });
    expect(V.cleanSettings({ nudgeOff: ['health', 'bogus', 'money'], nudgeUrgent: true }, S.DEFAULT_SETTINGS)).toMatchObject({ nudgeOff: ['money', 'health'], nudgeUrgent: true });
    expect(V.cleanSettings({ nudgeOff: 'money', nudgeUrgent: 'yes' }, S.DEFAULT_SETTINGS)).toMatchObject({ nudgeOff: [], nudgeUrgent: false });
  });
});

describe('a deadline in Needs you', () => {
  it('says what and by when, and Done ends it', async () => {
    const { S } = await boot();
    S.addEvent({ id: 'e1', title: 'Summer school', allDay: true, start: '2027-01-10', tz, url: 'https://example.com/s', by: { day: '2026-12-07', what: 'apply' } });
    expect(text('#needsCard')).toContain('Summer school');
    expect(text('#needsCard')).toContain('Apply by Monday · 2 days left');
    await tap('#needsCard [data-act="need-open"]');
    expect($('.need-sheet a[href="https://example.com/s"]')).not.toBeNull();
    await tap('.need-sheet [data-act="need-done"]');
    expect(S.state.events.e1.by?.done).toBeTruthy();
    expect(text('#needsCard')).not.toContain('Summer school');
  });
});

describe('the settings for calendar reminders', () => {
  it('are kept', async () => {
    const { S } = await boot({}, 'settings');
    const el = $('#aheadSettings [data-set="calRemind"]') as HTMLSelectElement;
    expect(el.value).toBe('30');
    el.value = '-1';
    el.dispatchEvent(new Event('change', { bubbles: true }));
    const quiet = $('#aheadSettings [data-set="quietAll"]') as HTMLInputElement;
    expect(quiet.checked).toBe(true); // on from the start
    quiet.checked = false;
    quiet.dispatchEvent(new Event('change', { bubbles: true }));
    expect(S.state.settings).toMatchObject({ calRemind: -1, quietAll: false });
  });
});
