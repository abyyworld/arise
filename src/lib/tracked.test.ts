import { describe, expect, it } from 'vitest';
import { classify, asKind } from './capture';
import { deadlines, deadlineText, deadlineReminders } from './deadlines';
import { cleanTodo, cleanTodos, forDay, mergeTodos, type Todos } from './todos';
import { grouped, guessArea, itemsText, looksTracked, parseItem, step } from './tracked';

const now = new Date(2026, 11, 27, 11); // Sunday 27 December 2026
const p = (s: string) => parseItem(s, now);
const T = (id: string, x: object) => ({ id, title: id, created: 1, at: 1, ...x });
const list = (...xs: object[]) => cleanTodos(Object.fromEntries(xs.map((x) => [(x as { id: string }).id, x])), now.getTime()) as Todos;

describe('one sentence', () => {
  it('gives the name, the area, the day and the link', () => {
    expect(p('Apply to the Northwind fellowship by 12 January')).toEqual({ title: 'Northwind fellowship', area: 'apply', stage: 'idea', day: '2027-01-12' });
    expect(p('Apply for Northwind fellowship by 11 Feb 2028, 11:59pm https://example.com/a?b=1.')).toEqual({ title: 'Northwind fellowship', area: 'apply', stage: 'idea', day: '2028-02-11', time: '23:59', url: 'https://example.com/a?b=1' });
    expect(p('LinkedIn post about the robot demo on Friday')).toEqual({ title: 'LinkedIn post about the robot demo', area: 'post', stage: 'idea', day: '2027-01-01' });
    expect(p('Harbour hackathon, sign up by 3 February')).toEqual({ title: 'Harbour hackathon', area: 'event', stage: 'idea', day: '2027-02-03' });
    expect(p('Abstract for the touch paper, 29 January')).toMatchObject({ title: 'Abstract for the touch paper', area: 'research', day: '2027-01-29' });
    expect(p('Ask Maple hacker house about a room by Monday')).toMatchObject({ title: 'Maple hacker house about a room', area: 'place', stage: 'idea', day: '2026-12-28' });
    expect(p('Invite Acme to the trial by Thursday')).toMatchObject({ title: 'Acme', area: 'trial', stage: 'idea', day: '2026-12-31' });
  });
  it('knows where it stands from how it starts', () => {
    expect(p('Applied to the Fern Street grant')).toMatchObject({ title: 'Fern Street grant', area: 'apply', stage: 'waiting' });
    expect(p('Got into the Lakeside accelerator')).toMatchObject({ title: 'Lakeside accelerator', stage: 'yes' });
    expect(p('Rejected by City art scholarship')).toMatchObject({ title: 'City art scholarship', stage: 'no', area: 'apply' });
    expect(p('Signed up for the Harbour hackathon')).toMatchObject({ area: 'event', stage: 'waiting' });
  });
  it('takes the next step out, with its day', () => {
    expect(p('Northwind fellowship by 12 Jan, next: ask Jo for a reference')).toEqual({ title: 'Northwind fellowship', area: 'apply', stage: 'idea', day: '2027-01-12', next: 'Ask Jo for a reference' });
    expect(p('Northwind fellowship, next: ask Jo tomorrow')).toMatchObject({ title: 'Northwind fellowship', day: '2026-12-28', next: 'Ask Jo' });
  });
  it('says when it does not know the area', () => {
    expect(p('Something odd by Friday').area).toBeNull();
    expect(guessArea('buy milk')).toBeNull();
  });
});

describe('written anywhere', () => {
  const kind = (s: string) => classify(s, now).kind;
  it('goes on the list only when it plainly belongs there', () => {
    for (const s of ['Apply to the Northwind fellowship by 12 January', 'Harbour hackathon 3 February', 'Applied to Acme for an internship', 'Invite Acme to the trial', 'LinkedIn post about the demo on Friday']) expect(kind(s), s).toBe('item');
    for (const s of ['Email Jo about the internship tomorrow', 'Post the passport form today', 'Submit the application tomorrow', 'Finish my thesis chapter by Friday', 'Clean my room tomorrow', 'Ask Jo about dinner tomorrow']) expect(kind(s), s).toBe('todo');
    for (const s of ['Had a great time at the hackathon', 'I loved the conference', 'The hackathon was long']) expect(kind(s), s).toBe('note');
    expect(kind('Which fellowship should I pick?')).toBe('question');
    expect(kind('buy wrapping paper')).toBe('grocery');
  });
  it('can be put on the list by hand, or taken off it', () => {
    expect(asKind(classify('Acme by Friday', now), 'item', now)).toMatchObject({ kind: 'item', title: 'Acme', day: '2027-01-01' });
    expect(asKind(classify('Harbour hackathon 3 February', now), 'todo', now)).toMatchObject({ kind: 'todo', title: 'Harbour hackathon', day: '2027-02-03' });
    expect(looksTracked('x'.repeat(5), now)).toBeNull();
  });
});

describe('kept', () => {
  it('as a to-do with an area, checked field by field', () => {
    expect(cleanTodo(T('a', { area: 'apply', stage: 'waiting', next: ' x\ny ', url: 'javascript:alert(1)', notes: 'one\n\n\n\ntwo' }))).toEqual({ id: 'a', title: 'a', created: 1, at: 1, area: 'apply', stage: 'waiting', next: 'x y', notes: 'one\n\ntwo' });
    expect(cleanTodo(T('a', { area: 'nope', stage: 'waiting', notes: 'x' }))).toEqual({ id: 'a', title: 'a', created: 1, at: 1 });
  });
  it('the later change wins, and a plain to-do is never pushed out by the list', () => {
    expect(mergeTodos(list(T('a', { area: 'apply', at: 5 })), list(T('a', { area: 'apply', stage: 'waiting', at: 9 })), now.getTime()).a.stage).toBe('waiting');
    const many = Array.from({ length: 1200 }, (_, i) => T(`i${i}`, { area: 'event', at: 100 + i }));
    const out = list(T('mine', {}), ...many);
    expect(out.mine).toBeTruthy();
    expect(Object.keys(out)).toHaveLength(1001);
  });
  it("isn't among the day's to-dos", () => {
    const d = forDay(list(T('a', { area: 'apply', day: '2026-12-27' }), T('b', { day: '2026-12-27' })), '2026-12-27', () => '');
    expect(d.open.map((t) => t.id)).toEqual(['b']);
  });
});

describe('in order', () => {
  it('late first, then soonest, then no date, waiting and finished apart', () => {
    const g = grouped(list(T('b', { area: 'post', day: '2027-01-02' }), T('a', { area: 'apply', day: '2026-12-20' }), T('c', { area: 'event' }), T('w', { area: 'apply', stage: 'waiting' }), T('f', { area: 'apply', stage: 'no', done: now.getTime() })));
    expect([g.dated, g.open, g.waiting, g.finished].map((l) => l.map((t) => t.id))).toEqual([['a', 'b'], ['c'], ['w'], ['f']]);
  });
  it('Done moves it on to what comes next in its area', () => {
    expect(step({ area: 'apply', stage: 'doing' })).toEqual({ stage: 'waiting', done: false, label: 'Applied' });
    expect(step({ area: 'post' })).toEqual({ stage: 'yes', done: true, label: 'Posted' });
    expect(step({ area: 'apply', stage: 'waiting' })).toMatchObject({ stage: 'waiting', done: false });
    expect(step({ area: 'trial', stage: 'yes' })).toMatchObject({ stage: 'yes', done: false });
    expect(step({ area: 'event', stage: 'yes' })).toMatchObject({ done: true });
  });
});

describe('reminds', () => {
  const at = now.getTime();
  const due = (x: object) => deadlines({}, [], '2026-12-27', { now: at, todos: list(T('a', { title: 'Northwind', area: 'apply', ...x })) })[0];
  it('in the words of its area', () => {
    expect(due({ day: '2027-01-01' })).toMatchObject({ key: 'item:a', src: 'item', words: 'Apply by Friday', left: 5 });
    expect(due({ day: '2026-12-27', time: '17:00' }).words).toBe('Apply today by 17:00');
    expect(due({ day: '2026-12-28', stage: 'waiting' }).words).toBe('Check back tomorrow');
    expect(due({ day: '2026-12-27', area: 'event', stage: 'yes' }).words).toBe('Today');
    expect(due({ day: '2027-01-01', area: 'research' }).words).toBe('Due Friday');
    expect(due({ day: '2026-12-26' })).toMatchObject({ late: true, words: 'Was due yesterday' });
  });
  it('not once it is finished, or an event that is over', () => {
    expect(due({ day: '2027-01-01', stage: 'no', done: at })).toBeUndefined();
    expect(due({ day: '2026-12-26', area: 'event', stage: 'yes' })).toBeUndefined();
  });
  it('7, 3 and 1 days before and on the day, plain on the lock screen unless details are on', () => {
    const d = due({ day: '2027-01-05', next: 'Ask Jo' });
    const rs = deadlineReminders([d], at, at + 20 * 86_400_000);
    expect(rs.map((r) => new Date(r.at).getDate())).toEqual([29, 2, 4, 5]);
    expect(JSON.stringify(deadlineText(rs[0], false))).not.toContain('Northwind');
    expect(deadlineText(rs[1], true)).toEqual({ title: 'Northwind', body: 'Apply by Tuesday. Next: Ask Jo. 3 days left.' });
  });
});

describe('for the coach', () => {
  it('trials and notes only for an AI that may read everything', () => {
    const t = list(T('a', { title: 'Northwind', area: 'apply', day: '2027-01-12', notes: 'secret note' }), T('b', { title: 'Acme', area: 'trial' }));
    const less = itemsText(t, false);
    expect(less).toContain('Applications: Northwind (To apply, apply by 2027-01-12)');
    expect(less).not.toMatch(/Acme|secret/);
    expect(itemsText(t, true)).toMatch(/secret note[\s\S]*Acme/);
  });
});
