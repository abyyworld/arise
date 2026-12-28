import { describe, expect, it } from 'vitest';
import { coming, type Coming } from './coming';

const T = (d: number, h = 0, m = 0) => new Date(2026, 10, d, h, m).getTime();
const now = T(18, 10); // Wednesday 18 November 2026, 10:00
const timed = (title: string, d: number, h: number, m = 0, mins = 60): Coming => ({ title, start: T(d, h, m), end: T(d, h, m) + mins * 60_000, allDay: false, day: `2026-11-${d}`, lastDay: `2026-11-${d}` });
const whole = (title: string, d: number, last = d): Coming => ({ title, start: T(d), end: T(last + 1), allDay: true, day: `2026-11-${d}`, lastDay: `2026-11-${last}` });

describe('what the Calendar says first', () => {
  it('says the next thing today, and what follows', () => {
    expect(coming([timed('Dinner', 18, 19), timed('Call the dentist', 18, 16, 30), timed('Run', 18, 21)], now)).toEqual({ say: 'Call the dentist at 16:30.', then: 'Then Dinner at 19:00, and 1 more.' });
    expect(coming([timed('Standup', 18, 10, 25)], now).say).toBe('Standup in 25 minutes.');
  });
  it('says what is on now, and until when', () => {
    expect(coming([timed('Standup', 18, 9, 45, 30), timed('Lunch', 18, 13)], now)).toEqual({ say: 'Standup, until 10:15.', then: 'Then Lunch at 13:00.' });
  });
  it('looks past today when the day is done or free', () => {
    expect(coming([timed('Gym', 18, 7), timed('Exam', 19, 9), timed('Pub', 19, 20), whole('Bin day', 19)], now)).toEqual({ say: 'Nothing more today.', then: 'Tomorrow: Exam at 09:00, and 2 more.' });
    expect(coming([timed('Exam', 21, 9)], now)).toEqual({ say: 'Nothing on today.', then: 'On Saturday: Exam at 09:00.' });
    expect(coming([timed('Exam', 27, 9)], now).then).toBe('On Friday 27 November: Exam at 09:00.');
  });
  it('knows whole days, and says once what goes on for several', () => {
    expect(coming([whole('Day off', 18)], now)).toEqual({ say: 'Day off, all day.', then: '' });
    expect(coming([whole('Harbour Hacks', 16, 20)], now)).toEqual({ say: 'Harbour Hacks, until Friday.', then: '' });
    expect(coming([whole('Harbour Hacks', 16, 18)], now).say).toBe('Harbour Hacks, until tonight.');
    expect(coming([whole('Harbour Hacks', 16, 20), timed('Call', 18, 12)], now).then).toBe('Nothing after it today. Ongoing: Harbour Hacks.');
    // Being somewhere is said on its own line (stay.ts), not as a thing to do.
    expect(coming([whole('In Rome', 16, 20), timed('Call', 18, 12)], now).then).toBe('Nothing after it today.');
  });

  it('calls a to-do of the day something to do, not all day', () => {
    const post = { ...whole('Post the form', 18, 18), src: 'todo' };
    const day = whole('Day off', 18);
    expect(coming([post], now)).toEqual({ say: 'Post the form, today.', then: '' });
    expect(coming([post, day], now)).toEqual({ say: 'Day off, all day.', then: 'To do: Post the form.' });
    expect(coming([post, timed('Call', 18, 12)], now).then).toBe('Nothing after it today. To do: Post the form.');
    expect(coming([post, timed('Call', 18, 12)], now, { todos: false }).then).toBe('Nothing after it today.');
  });
  it('says so when nothing is coming', () => {
    expect(coming([], now)).toEqual({ say: 'Nothing coming up.', then: 'The next two weeks are free.' });
  });
});
