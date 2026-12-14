// What an event's own words say: a deadline, where it stands, and its link. Careful: words that
// only might mean one are left alone. All titles here are made up.

import { describe, expect, it } from 'vitest';
import { addSigns, dayAt, dueInNotes, dueInTitle, leadOf, linkIn, packDue, signsOf, unpackDue } from './event-signs';

const DAY = '2027-05-12';

describe('the first word', () => {
  it('says where it stands or what to do, in capitals only', () => {
    expect(leadOf('APPLIED: CityHack')).toEqual({ status: 'applied', sure: true, rest: 'CityHack' });
    expect(leadOf('[GOING] Robot night')).toEqual({ status: 'going', sure: true, rest: 'Robot night' });
    expect(leadOf('NOT GOING: Robot night')?.status).toBe('no');
    expect(leadOf('WATCH Summer school')).toEqual({ status: 'maybe', sure: false, rest: 'Summer school' });
    expect(leadOf('APPLY NOW. Closes soon')?.what).toBe('apply');
    expect(leadOf('GOING: ICRA')).toEqual({ status: 'going', sure: true, rest: 'ICRA' });
    for (const t of ['Applied maths lecture', 'GOING AWAY PARTY', 'PAYDAY', 'Watch the match', 'MUST: call home', 'VISA appointment', '']) expect(leadOf(t)).toBeNull();
  });
});

describe('days in words', () => {
  it('reads the usual ways, with the nearest year when there is none', () => {
    for (const t of ['12 May 2027', 'Wed 12 May', 'May 12th', '12th of May', '2027-05-12 at noon']) expect(dayAt(t, '2027-04-01')).toBe(DAY);
    expect(dayAt('3 January', '2026-12-20')).toBe('2027-01-03');
    for (const t of ['31 February 2027', 'soon', 'the 12th', '12']) expect(dayAt(t, DAY)).toBe('');
  });
});

describe('a deadline in the title', () => {
  it('counts when the title clearly says so', () => {
    expect(dueInTitle('DEADLINE CityHack (Devpost)', DAY)).toEqual({ what: 'other', day: DAY });
    expect(dueInTitle('Application deadline: Summer school', DAY)).toEqual({ what: 'apply', day: DAY });
    expect(dueInTitle('Apply by 14 May: Summer school', DAY)).toEqual({ what: 'apply', day: '2027-05-14' });
    expect(dueInTitle('Register by Friday', DAY)).toEqual({ what: 'apply', day: DAY });
    expect(dueInTitle('Rent due', DAY)).toEqual({ what: 'pay', day: DAY });
    expect(dueInTitle('Summer school applications closes', DAY)).toEqual({ what: 'apply', day: DAY });
    expect(dueInTitle('Cancel by 10 May: hotel', DAY)).toEqual({ what: 'cancel', day: '2027-05-10' });
    expect(dueInTitle('APPLY NOW CityHack', DAY)).toEqual({ what: 'apply', day: DAY });
    expect(dueInTitle('PAY: house share', DAY)).toEqual({ what: 'pay', day: DAY });
  });

  it('leaves alone what only might', () => {
    for (const t of ['CityHack (est deadline early Aug)', 'CityHack, est deadline Jul', 'Drinks after the deadline', 'No deadline day', 'Baby due', 'Moved due to rain', 'Due diligence call', 'Library closes at 5', 'Shop closes', 'Deadline TBC', 'Undue stress talk', 'Dentist', 'Overdue books', 'WATCH Summer school', 'Deadlines workshop']) expect([t, dueInTitle(t, DAY)]).toEqual([t, null]);
  });
});

describe('a deadline in the notes', () => {
  it('counts a line or sentence that starts with the words and names the day', () => {
    expect(dueInNotes('A weekend of robots.\nApply by 1 May. Free.', DAY)).toEqual({ what: 'apply', day: '2027-05-01' });
    expect(dueInNotes('Free cancellation until 9 May', DAY)).toEqual({ what: 'cancel', day: '2027-05-09' });
    expect(dueInNotes('Payment due: 2027-05-03', DAY)).toEqual({ what: 'pay', day: '2027-05-03' });
    for (const t of ['The deadline for last year was 3 May', 'Apply by email', 'Doors close at 6', 'Deadline around 3 May', '']) expect(dueInNotes(t, DAY)).toBeNull();
  });
});

describe('the link and all of it together', () => {
  it('finds a whole address, or a bare one at the end', () => {
    expect(linkIn('See https://example.com/a?b=1.')).toBe('https://example.com/a?b=1');
    expect(linkIn('A weekend of robots. example.com/spy')).toBe('https://example.com/spy');
    for (const t of ['Nothing here.', 'See notes.md for more', 'a file.pdf', 'javascript:alert(1)']) expect(linkIn(t)).toBe('');
  });

  it("takes the calendar's own status and link first, and only believes TENTATIVE", () => {
    expect(signsOf({ title: 'CityHack', notes: 'APPLIED. Heard back soon. example.com/spy', day: DAY }, { status: 'CONFIRMED', url: 'https://example.org/x' })).toEqual({ status: 'applied', url: 'https://example.org/x' });
    expect(signsOf({ title: 'CityHack', day: DAY }, { status: 'TENTATIVE' })).toEqual({ status: 'maybe' });
    // A place they have, said in the notes or the title; and a calendar made with Arise in mind.
    for (const notes of ['MUST. Doors at 9.', 'You are in. Bring a laptop.']) expect(signsOf({ title: 'CityHack', notes, day: DAY }).status).toBe('going');
    expect(signsOf({ title: 'CityHack (APPROVED)', day: DAY }).status).toBe('going');
    expect(signsOf({ title: 'CityHack', notes: 'VISA. Needs one first.', day: DAY }).status).toBe('maybe');
    expect(signsOf({ title: 'CityHack', notes: 'You must bring a laptop. MUST see.', day: DAY }).status).toBeUndefined();
    expect(signsOf({ title: 'CityHack', notes: 'WATCH. Later.', day: DAY }, { stands: 'going' }).status).toBe('going');
    // On something to apply for, MUST means do it: it still has to remind.
    expect(signsOf({ title: 'Team application due', notes: 'MUST. Send it.', day: DAY })).toEqual({ due: { what: 'apply', day: DAY } });
    expect(signsOf({ title: 'CityHack', day: DAY }, { status: 'CONFIRMED' })).toEqual({});
    expect(signsOf({ title: 'DEADLINE CityHack', notes: 'APPLY NOW. Ten places.', day: DAY })).toEqual({ due: { what: 'apply', day: DAY } });
    expect(signsOf({ title: 'CityHack', notes: 'APPLY NOW. Ten places.', day: DAY })).toEqual({}); // the event's day isn't the deadline
  });

  it('keeps only the answer with a linked event, never the notes', () => {
    const e = { title: 'Summer school', at: new Date(2027, 4, 12).getTime(), end: new Date(2027, 4, 14).getTime(), meta: { allDay: true } as Record<string, string | number | boolean> };
    addSigns(e, '<p>APPLIED. Two days.</p><p>Pay by 5 May.</p>', {});
    expect(e).toMatchObject({ meta: { allDay: true, status: 'applied', due: 'pay 2027-05-05' } });
    expect(JSON.stringify(e)).not.toContain('Two days');
    expect(unpackDue(packDue({ what: 'pay', day: DAY }))).toEqual({ what: 'pay', day: DAY });
    for (const v of ['pay', 'eat 2027-05-12', 'pay 2027-13-40', 7, undefined]) expect(unpackDue(v)).toBeNull();
  });
});
