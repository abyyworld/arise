// Deadlines from your own events and linked calendars: which are open, in what words, when they
// remind, and the reminders for other calendars. Made-up events; times are this machine's.

import { describe, expect, it } from 'vitest';
import { answered, closedKey, dateWords, deadlineReminders, deadlines, deadlineText, leftWords, linkedOf, linkedReminders, needId, together, togetherText, ownReminders, wordsFor, type Linked } from './deadlines';
import { cleanEvents, type CalEvents } from './events';
import { snoozeKey } from './needs';

const TODAY = '2027-05-05'; // a Wednesday
const t = (day: string, h = 0, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m).getTime();
};
const NOW = t(TODAY, 12);
const at = t('2027-05-01');
const own = (list: object[]): CalEvents => cleanEvents(Object.fromEntries(list.map((e) => [(e as { id: string }).id, { created: at, at, ...e }])), NOW);
const ev = (id: string, by: object, over: object = {}) => ({ id, title: `Event ${id}`, allDay: true, start: '2027-06-01', by, ...over });
const link = (title: string, day: string, over: Partial<Linked> = {}): Linked => ({ id: `l-${title}`, title, start: t(day), end: t(day) + 24 * 3600_000, allDay: true, ...over });
const iso = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const list = (events: CalEvents, linked: Linked[] = [], dismissed = {}) => deadlines(events, linked, TODAY, { now: NOW, dismissed });

describe('the open ones', () => {
  it('come soonest first, from both, without the done ones', () => {
    const out = list(own([ev('a', { day: '2027-05-12', what: 'apply' }), ev('b', { day: TODAY, time: '17:00', what: 'pay' }), ev('c', { day: '2027-05-06', what: 'pay', done: at }), ev('d', {})]), [link('DEADLINE CityHack', '2027-05-07', { url: 'https://example.com' }), link('Dentist', '2027-05-07')]);
    expect(out.map((d) => [d.title, d.src, d.left, d.late, d.words])).toEqual([
      ['Event b', 'own', 0, false, 'Pay today by 17:00'],
      ['DEADLINE CityHack', 'linked', 2, false, 'Due Friday'],
      ['Event a', 'own', 7, false, `Apply by ${dateWords('2027-05-12', TODAY)}`],
    ]);
    expect(out[1].url).toBe('https://example.com');
  });

  it('are answered by where it stands', () => {
    expect([answered('apply', 'applied'), answered('apply', 'going'), answered('apply', 'no'), answered('apply', 'maybe'), answered('apply', undefined)]).toEqual([true, true, true, false, false]);
    expect([answered('reply', 'applied'), answered('reply', 'going'), answered('pay', 'going'), answered('pay', 'no')]).toEqual([false, true, false, true]);
    expect([answered('cancel', 'going'), answered('cancel', 'no'), answered('other', 'applied'), answered('other', 'no')]).toEqual([true, false, false, true]);
    expect(list(own([ev('a', { day: '2027-05-12', what: 'apply' }, { status: 'applied' })]))).toEqual([]);
  });

  it('stay a while when late, never a place to cancel, and not long from another calendar', () => {
    const late = (day: string, what = 'apply') => list(own([ev('a', { day, what })])).map((d) => d.words);
    expect(late('2027-05-04')).toEqual(['Was due yesterday']);
    expect(late('2027-04-21')).toEqual(['Was due 14 days ago']);
    expect(late('2027-04-20')).toEqual([]);
    expect(late('2027-05-04', 'cancel')).toEqual([]);
    expect(list(own([ev('a', { day: TODAY, time: '11:00', what: 'apply' })]))[0]).toMatchObject({ late: true, left: 0, words: 'Was due at 11:00' });
    expect(list({}, [link('DEADLINE A', '2027-05-03'), link('DEADLINE B', '2027-05-02'), link('DEADLINE C', '2027-05-04', { status: 'maybe' })]).map((d) => d.title)).toEqual(['DEADLINE A']);
  });

  it('count once when two calendars have it, and your own one wins, done or not', () => {
    const two = [link('DEADLINE CityHack', '2027-05-07'), link('Deadline  cityhack', '2027-05-07', { id: 'other' })];
    expect(list({}, two)).toHaveLength(1);
    expect(list(own([ev('a', { day: '2027-05-07', what: 'apply' }, { title: 'DEADLINE CityHack' })]), two).map((d) => d.src)).toEqual(['own']);
    expect(list(own([ev('a', { day: '2027-05-07', what: 'apply', done: at }, { title: 'DEADLINE CityHack' })]), two)).toEqual([]);
  });

  it('close with their key in the dismissed list, and open again when the day moves', () => {
    const one = link('DEADLINE CityHack', '2027-05-07');
    const [d] = list({}, [one]);
    expect(closedKey(d)).toBe(`need:${needId(d)}`);
    const dismissed = { [closedKey(d)]: 1 };
    expect(list({}, [one], dismissed)).toEqual([]);
    expect(list({}, [link('DEADLINE CityHack', '2027-05-09')], dismissed)).toHaveLength(1);
    // The same key on another device, where the log gave it another id.
    expect(list({}, [{ ...one, id: 'x' }])[0].key).toBe(d.key);
  });

  it('read the time of a timed one, the last day of a long one, and what the notes said', () => {
    expect(list({}, [link('DEADLINE CityHack', TODAY, { allDay: false, start: t(TODAY, 17), end: t(TODAY, 17) })])[0]).toMatchObject({ time: '17:00', late: false });
    expect(list({}, [link('Applications closes', '2027-05-06', { end: t('2027-05-09') })])[0].day).toBe('2027-05-08');
    const l = linkedOf({ id: 'x', title: 'Summer school', at: t('2027-06-01'), meta: { allDay: true, due: 'apply 2027-05-08', status: 'maybe' } });
    expect(list({}, [l])[0]).toMatchObject({ what: 'apply', day: '2027-05-08', status: 'maybe' });
    expect(linkedOf({ id: 'x', title: 'APPLIED: A', at: 1, meta: { status: 'nonsense' } }).status).toBe('applied');
  });
});

describe('the words', () => {
  const w = (what: 'apply' | 'pay' | 'cancel' | 'reply' | 'other', day: string, over = {}) => wordsFor({ what, day, ...over }, TODAY);
  it('are plain', () => {
    expect([w('apply', TODAY), w('apply', TODAY, { time: '23:59' }), w('apply', '2027-05-06'), w('apply', '2027-05-07')]).toEqual(['Closes today', 'Closes today at 23:59', 'Apply by tomorrow', 'Apply by Friday']);
    expect([w('cancel', TODAY), w('cancel', '2027-05-07'), w('cancel', '2027-05-07', { status: 'no' })]).toEqual(['Last day to cancel, or keep it', 'Cancel by Friday, or keep it', 'Cancel by Friday']);
    expect([w('reply', TODAY), w('other', TODAY), w('other', '2027-05-06', { time: '09:00' })]).toEqual(['Reply today', 'Due today', 'Due tomorrow at 09:00']);
    expect([leftWords(3), leftWords(1), leftWords(0), leftWords(-1), leftWords(-2)]).toEqual(['3 days left', '1 day left', 'Today', '1 day late', '2 days late']);
  });
});

describe('when they remind', () => {
  const times = (by: object, opts = {}, over = {}) => deadlineReminders(list(own([ev('a', by, over)])), t('2027-05-05', 8), t('2027-06-30'), opts).map((r) => iso(r.at));
  it('7, 3 and 1 days before and on the day at 9:00, and 2 hours before one with a time', () => {
    expect(times({ day: '2027-05-12', what: 'apply' })).toEqual(['2027-05-05 09:00', '2027-05-09 09:00', '2027-05-11 09:00', '2027-05-12 09:00']);
    expect(times({ day: '2027-05-06', time: '17:00', what: 'apply' })).toEqual(['2027-05-05 09:00', '2027-05-06 09:00', '2027-05-06 15:00']);
    expect(times({ day: '2027-05-06', time: '11:30', what: 'apply' })).toEqual(['2027-05-05 09:00', '2027-05-06 09:30']); // not two close together
    expect(times({ day: '2027-05-06', time: '08:00', what: 'apply' })).toEqual(['2027-05-05 09:00', '2027-05-06 06:00']); // never after it
  });

  it('stop once done or answered', () => {
    expect(times({ day: '2027-05-12', what: 'apply', done: at })).toEqual([]);
    expect(times({ day: '2027-05-12', what: 'apply' }, {}, { status: 'going' })).toEqual([]);
  });

  it('snoozed: nothing more that day, and again at 9:00 the next', () => {
    const [d] = list(own([ev('a', { day: '2027-05-09', what: 'apply' })]));
    const out = deadlineReminders([d], t(TODAY, 12), t('2027-06-01'), { dismissed: { [snoozeKey(needId(d), TODAY)]: 1 } });
    expect(out.map((r) => iso(r.at))).toEqual(['2027-05-06 09:00', '2027-05-08 09:00', '2027-05-09 09:00']);
  });

  it('keep the quiet hours, and still come before it closes', () => {
    expect(times({ day: '2027-05-06', time: '09:30', what: 'apply' }, { quiet: { from: '22:00', to: '08:00' } })).toEqual(['2027-05-05 09:00', '2027-05-06 08:00']);
    expect(times({ day: '2027-05-06', time: '07:00', what: 'apply' }, { quiet: { from: '22:00', to: '08:00' } })).toEqual(['2027-05-05 09:00', '2027-05-05 21:55']);
  });

  it('come as one when three or more fall together, and say it plainly', () => {
    const all = list(own(['a', 'b', 'c'].map((id) => ev(id, { day: '2027-05-06', what: 'apply' }))));
    const out = deadlineReminders(all, t(TODAY, 8), t(TODAY, 23));
    expect(out).toHaveLength(1);
    expect(deadlineText(out[0], false)).toEqual({ title: '3 deadlines coming up', body: 'Open Arise to see it.' });
    expect(deadlineText(out[0], true).body).toBe('Event a: tomorrow. Event b: tomorrow. Event c: tomorrow.');
    const [one] = deadlineReminders(all.slice(0, 1), t(TODAY, 8), t(TODAY, 23));
    expect(deadlineText(one, false)).toEqual({ title: 'A deadline coming up', body: 'Open Arise to see it.' });
    expect(deadlineText(one, true)).toEqual({ title: 'Event a', body: 'Apply by tomorrow.' });
    const day = deadlineReminders(all.slice(0, 1), t('2027-05-06', 8), t('2027-05-06', 23))[0];
    expect([day.last, deadlineText(day, true).body, deadlineText(day, false).title]).toEqual([true, 'Closes today.', 'A deadline today']);
  });
});

describe('reminders for other calendars', () => {
  const timed = (title: string, day: string, h: number, over: Partial<Linked> = {}) => link(title, day, { allDay: false, start: t(day, h), end: t(day, h + 1), ...over });
  const go = (linked: Linked[], events: CalEvents = {}, min = 30, quiet: { from: string; to: string } | null = null) => linkedReminders(linked, events, min, t(TODAY, 8), t('2027-05-30'), quiet).map((r) => [r.title, iso(r.at)]);

  it('come before a timed one, and the evening before a whole day', () => {
    expect(go([timed('Lecture', TODAY, 14), link('Robot fair', '2027-05-08', { end: t('2027-05-13') })])).toEqual([
      ['Lecture', '2027-05-05 13:30'],
      ['Robot fair', '2027-05-07 19:00'],
    ]);
    expect(go([timed('Lecture', TODAY, 14)], {}, -1)).toEqual([]);
    expect(go([timed('Lecture', TODAY, 14)], {}, 0)).toEqual([['Lecture', '2027-05-05 14:00']]);
  });

  it("skip your own, the same in two calendars, each day of a long one, ones you're not going to, and deadlines", () => {
    const mine = own([{ id: 'a', title: 'lecture', start: '2027-05-05T14:00', end: '2027-05-05T15:00' }]);
    expect(go([timed('Lecture', TODAY, 14)], mine)).toEqual([]);
    expect(go([timed('Lab', TODAY, 14), timed('Lab', TODAY, 14, { id: 'b' })])).toHaveLength(1);
    expect(go([link('Camp', '2027-05-08'), link('Camp', '2027-05-09', { id: 'b' }), link('Camp', '2027-05-10', { id: 'c' })])).toEqual([['Camp', '2027-05-07 19:00']]);
    expect(go([timed('Talk', TODAY, 14, { status: 'no' }), link('DEADLINE CityHack', '2027-05-08')])).toEqual([]);
  });

  it('keep the quiet hours', () => {
    const q = { from: '22:00', to: '08:00' };
    expect(go([timed('Flight', '2027-05-06', 6)], {}, 30, q)).toEqual([['Flight', '2027-05-06 05:30']]); // starts inside: on time
    expect(go([timed('Flight', '2027-05-06', 6)], {}, 120, q)).toEqual([['Flight', '2027-05-05 21:55']]);
    expect(go([timed('Class', '2027-05-06', 9)], {}, 120, q)).toEqual([['Class', '2027-05-06 08:00']]);
  });
});

describe("your own events' reminders", () => {
  it('are as they were without quiet hours, and outside them with', () => {
    const events = own([{ id: 'a', title: 'Class', start: '2027-05-06T09:00', end: '2027-05-06T10:00', remind: [120, 10] }]);
    const go = (q: { from: string; to: string } | null) => ownReminders(events, NOW, t('2027-05-07'), q).map((r) => iso(r.at));
    expect(go(null)).toEqual(['2027-05-06 07:00', '2027-05-06 08:50']);
    expect(go({ from: '22:00', to: '08:00' })).toEqual(['2027-05-06 08:00', '2027-05-06 08:50']);
  });
});

describe('a full day tomorrow', () => {
  const one = (title: string, status?: Linked['status'], day = '2026-11-20'): Linked => ({ id: title, title, start: new Date(`${day}T00:00`).getTime(), end: new Date(`${day}T00:00`).getTime() + 86_400_000, allDay: true, ...(status ? { status } : {}) });
  const run = (list: Linked[]) => {
    const now = new Date('2026-11-18T08:00').getTime();
    return together(linkedReminders(list, {}, 30, now, now + 10 * 86_400_000), (id) => list.find((l) => l.id === id)?.status);
  };
  it('is one message, what they are going to first', () => {
    const { single, many } = run([one('Maybe party', 'maybe'), one('Asked talk', 'applied'), one('Hack day', 'going'), one('Lunch'), one('Zoo', 'maybe'), one('Alone', undefined, '2026-11-22')]);
    expect(single.map((r) => r.title)).toEqual(['Alone']);
    expect(many).toHaveLength(1);
    expect(togetherText(many[0], true)).toEqual({ title: '5 things on your calendar tomorrow, 2 for sure', body: 'Hack day. Lunch. Asked talk (not confirmed). Maybe party (maybe). And 1 more.' });
    expect(togetherText(many[0], false)).toEqual({ title: '5 things on your calendar tomorrow', body: 'Open Arise to see them.' });
  });
  it('keeps names short, with the time they start', () => {
    const list = [one('Build night, Some Hall, 18:30 to 21:00, London', 'going'), one('A very long name for an evening of talks and drinks by the river', 'going'), { ...one('Hack day', 'going'), allDay: false, start: new Date('2026-11-20T09:30').getTime() }];
    const { many } = run(list);
    expect(togetherText(many[0], true)).toEqual({ title: '3 things on your calendar tomorrow', body: 'A very long name for an evening of talks a…. Build night 18:30. Hack day 09:30.' });
  });
  it('says one with a time the evening before too, when it has a place in their plans', () => {
    const at = (h: number, status?: Linked['status']): Linked => ({ ...one(`Meet ${h}`, status), allDay: false, start: new Date(`2026-11-20T${h}:00`).getTime(), end: new Date(`2026-11-20T${h}:30`).getTime() });
    const now = new Date('2026-11-18T08:00').getTime();
    const when = (l: Linked) => linkedReminders([l], {}, 30, now, now + 10 * 86_400_000).map((r) => iso(r.at));
    expect(when(at(18, 'applied'))).toEqual(['2026-11-19 19:00', '2026-11-20 17:30']);
    expect(when(at(18))).toEqual(['2026-11-20 17:30']);
    expect(when(at(18, 'no'))).toEqual([]);
  });
  it('is one message just before several that start together too', () => {
    const at = (title: string, status?: Linked['status']): Linked => ({ ...one(title, status), allDay: false, start: new Date('2026-11-20T18:00').getTime(), end: new Date('2026-11-20T21:00').getTime() });
    const { single, many } = run([at('Meet, 18:00', 'applied'), at('Talk', 'going'), at('Party', 'maybe')]);
    expect(single).toEqual([]);
    expect(many.map((m) => [iso(m.at), togetherText(m, true)])).toEqual([
      ['2026-11-19 19:00', { title: '3 things on your calendar tomorrow, 1 for sure', body: 'Talk 18:00. Meet 18:00 (not confirmed). Party 18:00 (maybe).' }],
      ['2026-11-20 17:30', { title: '3 things at 18:00', body: 'Talk. Meet (not confirmed). Party (maybe).' }],
    ]);
    expect(togetherText(many[1], false)).toEqual({ title: '3 things on your calendar at 18:00', body: 'Open Arise to see them.' });
  });
  it('stays separate for one or two', () => {
    const { single, many } = run([one('Hack day', 'going'), one('Lunch')]);
    expect([many, single.map((r) => r.title).sort()]).toEqual([[], ['Hack day', 'Lunch']]);
  });
});
