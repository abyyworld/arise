// Needs you, worked out on the device: replies owed, money due, two things at once, the early
// warnings, loose ends, decisions to check back on and late to-dos, most urgent first, at most 6,
// with what was snoozed today or dropped left out.

import { describe, expect, it } from 'vitest';
import * as NE from './needs';
import type { Deadline } from './deadlines';
import type { Debt } from './everyday';
import type { Todo } from './todos';

const NOW = new Date(2026, 11, 5, 12, 0).getTime(); // Saturday 5 December 2026, 12:00
const TODAY = '2026-12-05';
const H = 3_600_000;
const D = 24 * H;
const midnight = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

const mail = (over: Partial<NE.Mail> = {}): NE.Mail => ({ id: 'aa01', at: NOW - 2 * D, thread: 'ff01', from: '"Jane Doe" <jane@example.com>', subject: 'The contract', preview: 'Could you look at clause 4?', sent: false, important: true, ...over });
const debt = (over: Partial<Debt> = {}): Debt => ({ id: 'd1', who: 'Sam', amount: 20, cur: 'GBP', dir: 'owe', due: TODAY, created: 1, at: 1, ...over });
const todo = (over: Partial<Todo> = {}): Todo => ({ id: 't1', title: 'Send the form', day: '2026-12-03', created: 1, at: 1, ...over });
const input = (over: Partial<NE.NeedsInput> = {}): NE.NeedsInput => ({ today: TODAY, now: NOW, midnight, mail: [], chats: [], debts: [], events: [], warnings: [], loose: [], decisions: [], todos: [], dismissed: {}, ...over });

describe('replies owed', () => {
  it('counts important mail left unanswered for more than a day and less than 2 weeks', () => {
    const [n] = NE.repliesOwed([mail()], [], NOW);
    expect(n).toMatchObject({ kind: 'reply', title: 'Reply to Jane Doe', why: 'The contract · 2 days ago', mail: { name: 'Jane Doe', subject: 'The contract', preview: 'Could you look at clause 4?', thread: 'ff01' } });
    expect(NE.repliesOwed([mail({ at: NOW - 20 * H })], [], NOW)).toEqual([]); // not a day yet
    expect(NE.repliesOwed([mail({ at: NOW - 15 * D })], [], NOW)).toEqual([]); // too old
    expect(NE.repliesOwed([mail({ important: false })], [], NOW)).toEqual([]);
    expect(NE.repliesOwed([mail({ from: 'GitHub <noreply@github.com>' })], [], NOW)).toEqual([]);
  });

  it('is answered by anything they sent later in the same thread, and comes back with a newer message', () => {
    const got = mail();
    expect(NE.repliesOwed([got, mail({ id: 'aa02', at: got.at + H, sent: true })], [], NOW)).toEqual([]);
    expect(NE.repliesOwed([got, mail({ id: 'aa02', at: got.at + H, sent: true, thread: 'ff02' })], [], NOW)).toHaveLength(1);
    const again = NE.repliesOwed([got, mail({ id: 'aa02', at: got.at + H, sent: true }), mail({ id: 'aa03', at: got.at + 2 * H })], [], NOW);
    expect(again.map((n) => n.ref)).toEqual(['aa03']);
  });

  it('counts a chat whose last message was theirs, never a group', () => {
    const chats: NE.Chat[] = [
      { who: 'anna', name: 'Anna', at: NOW - 3 * D, out: false },
      { who: 'ben', name: 'Ben', at: NOW - 3 * D, out: false },
      { who: 'ben', name: 'Ben', at: NOW - 2 * D, out: true },
      { who: 'club', name: 'Club', at: NOW - 3 * D, out: false, group: true },
    ];
    const out = NE.repliesOwed([], chats, NOW);
    expect(out.map((n) => n.title)).toEqual(['Write back to Anna']);
    expect(out[0].why).toBe('Their last message was 3 days ago');
  });

  it('reads the name in a From header', () => {
    expect(NE.senderName('"Doe, Jane" <jane@example.com>')).toBe('Doe, Jane');
    expect(NE.senderName('bob@example.com')).toBe('bob@example.com');
    expect(NE.senderName('')).toBe('someone');
  });
});

describe('money due', () => {
  it('lists money due within 3 days or late, either way round', () => {
    const out = NE.moneyDue([debt(), debt({ id: 'd2', who: 'Ana', dir: 'owed', amount: 15, due: '2026-12-03', what: 'lunch' }), debt({ id: 'd3', due: '2026-12-09' }), debt({ id: 'd4', due: '2026-12-08' }), debt({ id: 'd5', settled: 1 }), debt({ id: 'd6', due: undefined })], TODAY);
    expect(out.map((n) => [n.title, n.why])).toEqual([
      ['Pay Sam back £20', 'Due today'],
      ['Ana owes you £15', '2 days late · lunch'],
      ['Pay Sam back £20', 'Due in 3 days'],
    ]);
    expect(out[1].score).toBeGreaterThan(out[0].score);
    expect(out[0]).toMatchObject({ who: 'Sam', cur: 'GBP', ref: 'd1' });
  });

  it('counts only what is left after part was paid', () => {
    expect(NE.moneyDue([debt({ paid: 5 })], TODAY)[0].title).toBe('Pay Sam back £15');
  });
});

describe('two things at once', () => {
  const at = (h: number) => midnight(TODAY) + h * H;
  it('finds overlapping times today and tomorrow, not the same thing from two calendars', () => {
    const out = NE.clashes(
      [
        { id: 'a', title: 'Dentist', start: at(14), end: at(15) },
        { id: 'b', title: 'Team call', start: at(14.5), end: at(15.5) },
        { id: 'c', title: 'Gym', start: at(18), end: at(19) },
        { id: 'd', title: 'gym', start: at(18), end: at(19) },
        { id: 'e', title: 'Lunch', start: at(24 + 13), end: at(24 + 14) },
        { id: 'f', title: 'Call Mum', start: at(24 + 13.5), end: at(24 + 14) },
        { id: 'g', title: 'Later', start: at(24 * 3), end: at(24 * 3 + 1) },
        { id: 'h', title: 'Also later', start: at(24 * 3), end: at(24 * 3 + 1) },
      ],
      NOW,
    );
    expect(out.map((n) => [n.title, n.why])).toEqual([
      ['Dentist and Team call overlap', 'Today at 14:30'],
      ['Lunch and Call Mum overlap', 'Tomorrow at 13:30'],
    ]);
    expect(out[0].score).toBeGreaterThan(out[1].score);
  });

  it('leaves out what is already over', () => {
    expect(NE.clashes([{ id: 'a', title: 'A', start: at(9), end: at(10) }, { id: 'b', title: 'B', start: at(9), end: at(11) }], NOW)).toEqual([]);
  });
});

describe('the list', () => {
  const warn = { id: 'deadline:m1:2026-12-06', kind: 'deadline' as const, title: 'Mock test is due tomorrow', body: 'Nothing was ticked off.', lock: '', weight: 9 };
  const loose = { id: 'l1', text: 'Email Eyal', from: 'n1', at: NOW - D };
  const decision = { id: 'dc1', question: 'Take the job?', options: [], chose: 'Take it', checkOn: '2026-12-01', created: 1, at: 1 };

  it('puts the most urgent first and shows at most 6', () => {
    const all = NE.needs(
      input({
        mail: [mail()],
        debts: [debt()],
        warnings: [warn],
        loose: [loose],
        decisions: [decision],
        todos: [todo(), todo({ id: 't2', title: 'Book flights', day: TODAY, time: '09:00' }), todo({ id: 't3', title: 'Later today', day: TODAY, time: '18:00' }), todo({ id: 't4', title: 'Done', done: 1 })],
      }),
    );
    expect(all.map((n) => n.kind)).toEqual(['money', 'warning', 'reply', 'todo', 'todo', 'decision']);
    expect(all.find((n) => n.ref === 't1')?.why).toBe('Was due 2 days ago');
    expect(all.find((n) => n.ref === 't2')?.why).toBe('Was due at 09:00');
    expect(NE.needs(input({ loose: [loose] }))[0]).toMatchObject({ kind: 'loose', title: 'Email Eyal', why: 'From your note yesterday', drop: 'q:loose:l1' });
    expect(NE.needs(input({ decisions: [decision] }))[0]).toMatchObject({ title: 'How did it go? Take the job?', why: 'You chose Take it' });
    expect(NE.needs(input(), 6)).toEqual([]);
  });

  it('a big to-do goes up', () => {
    const out = NE.needs(input({ todos: [todo({ id: 'small', day: '2026-12-01' }), todo({ id: 'big', day: TODAY, time: '08:00', big: true })] }));
    expect(out.map((n) => n.ref)).toEqual(['big', 'small']);
  });

  it('leaves out what was snoozed today until tomorrow, and what was dropped for good', () => {
    const [n] = NE.needs(input({ debts: [debt()] }));
    expect(NE.needs(input({ debts: [debt()], dismissed: { [NE.snoozeKey(n.id, TODAY)]: NOW } }))).toEqual([]);
    expect(NE.needs(input({ today: '2026-12-06', now: NOW + D, debts: [debt()], dismissed: { [NE.snoozeKey(n.id, TODAY)]: NOW } }))).toHaveLength(1);
    expect(NE.needs(input({ debts: [debt()], dismissed: { [n.drop]: NOW } }))).toEqual([]);
    // A warning dropped here is put away in Heads up too: the same key.
    expect(NE.needs(input({ warnings: [warn] }))[0].drop).toBe(warn.id);
  });

  it('keeps ids short enough for the dismissed list', () => {
    const long = 'x'.repeat(300);
    const out = NE.needs(input({ events: [{ id: long, title: long, start: NOW + H, end: NOW + 2 * H }, { id: `${long}2`, title: 'B', start: NOW + H, end: NOW + 2 * H }] }));
    expect(out[0].drop.length).toBeLessThan(200);
    expect(NE.snoozeKey(out[0].id, TODAY).length).toBeLessThan(200);
  });
});

describe('a draft reply', () => {
  it("sends only the sender's name, the subject and the preview", () => {
    expect(NE.replyNotes({ name: 'Jane Doe', subject: 'The contract', preview: 'Could you look at clause 4?' })).toBe(
      'Write my reply to an email I got from Jane Doe.\nSubject: The contract\nIt starts: Could you look at clause 4?\nAnswer what it asks, briefly. Where I would need to decide something, leave a short gap in [brackets] for me to fill in.',
    );
  });

  it("links to Gmail's own thread, and nothing else", () => {
    expect(NE.gmailLink('18c2f0a9b3d4e5f6')).toBe('https://mail.google.com/mail/u/0/#inbox/18c2f0a9b3d4e5f6');
    expect(NE.gmailLink('javascript:alert(1)')).toBe('https://mail.google.com/mail/u/0/#inbox');
  });
});

describe('a next-step message for money due', () => {
  it('says who and how much only with details on', () => {
    const debts = [debt(), debt({ id: 'd2', due: '2026-12-06' }), debt({ id: 'd3', dir: 'owed' })];
    expect(NE.moneyNudge(debts, TODAY, 1, true)).toEqual([{ at: 1, title: 'Pay Sam back today', body: 'Sam: £20', tag: 'money-2026-12-05' }]);
    expect(NE.moneyNudge(debts, TODAY, 1, false)).toEqual([{ at: 1, title: 'Money due today', body: 'Open Arise to see it.', tag: 'money-2026-12-05' }]);
    expect(NE.moneyNudge(debts, '2026-12-07', 1, true)).toEqual([]);
  });
});

describe('deadlines', () => {
  const due = (over: Partial<Deadline> = {}): Deadline => ({ key: 'own:a', id: 'a', src: 'own', title: 'Summer school', what: 'apply', day: '2026-12-07', left: 2, words: 'Apply by Monday', late: false, at: NOW + 2 * D, ...over });
  it('count within 3 days or late, with what Done needs', () => {
    const out = NE.deadlinesDue([due({ left: -1, late: true, words: 'Was due yesterday', day: '2026-12-04' }), due(), due({ key: 'own:b', left: 4 })]);
    expect(out.map((n) => [n.kind, n.title, n.why])).toEqual([
      ['deadline', 'Summer school', 'Was due yesterday'],
      ['deadline', 'Summer school', 'Apply by Monday · 2 days left'],
    ]);
    expect(out[1]).toMatchObject({ drop: 'need:deadline:own:a:2026-12-07', due: { key: 'own:a', src: 'own', id: 'a' } });
  });
  it('are in the list, and gone once snoozed or dropped', () => {
    const deadlines = [due()];
    const [n] = NE.needs(input({ deadlines }));
    expect(n.kind).toBe('deadline');
    expect(NE.needs(input({ deadlines, dismissed: { [n.drop]: 1 } }))).toEqual([]);
    expect(NE.needs(input({ deadlines, dismissed: { [NE.snoozeKey(n.id, TODAY)]: 1 } }))).toEqual([]);
    expect(NE.needs(input({ deadlines, dismissed: { [NE.snoozeKey(n.id, '2026-12-04')]: 1 } }))).toHaveLength(1);
  });
});

describe('two things at once, when one can still go', () => {
  const ev = (id: string, over: Partial<NE.Timed> = {}): NE.Timed => ({ id, title: id, start: NOW + 3 * H, end: NOW + 5 * H, ...over });
  const why = (a: NE.Timed, b: NE.Timed) => NE.clashes([a, b], NOW, TODAY).map((n) => [n.title, n.why]);
  it('is only a low note that says which, and nothing when neither is settled', () => {
    expect(why(ev('Expo', { status: 'maybe' }), ev('Fair', { status: 'maybe' }))).toEqual([]);
    const [[title, text]] = why(ev('Expo', { status: 'applied', cancelBy: '2026-12-05' }), ev('Fair'));
    expect(title).toBe('Expo and Fair are on the same day');
    expect(text).toMatch(/^You can cancel Expo until .*5.*\.$/);
    expect(why(ev('Expo', { status: 'applied' }), ev('Fair', { status: 'going' }))).toEqual([['Expo and Fair are on the same day', 'You can still cancel Expo.']]);
    expect(why(ev('Expo'), ev('Fair', { status: 'maybe' }))).toEqual([['Expo and Fair are on the same day', "You're not sure about Fair yet."]]);
    const [soft] = NE.clashes([ev('Expo', { status: 'applied' }), ev('Fair')], NOW, TODAY);
    const [hard] = NE.clashes([ev('Expo', { status: 'going' }), ev('Fair', { cancelBy: '2026-12-04' })], NOW, TODAY); // the day to cancel has gone
    expect(hard.title).toBe('Expo and Fair overlap');
    expect(soft.score).toBeLessThan(hard.score);
  });
});
