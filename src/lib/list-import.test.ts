import { describe, expect, it } from 'vitest';
import { looksPrivate, readList } from './list-import';

const now = new Date(2026, 11, 27, 11);
const read = (text: string, file = 'notes.md', todos = {}, dismissed = {}) => readList(text, file, todos as never, { now, dismissed });

const TABLE = `# Opportunities from the channels

## 26 Dec 2026 (covers 26 Nov to 26 Dec)

| What | When | Fit |
|---|---|---|
| [Lakeside Forum 2027](https://www.example.org/forum/?utm_source=x) | Apply by 11 Feb 2027, 11:59pm Berlin time. Forum 12 to 17 Sep 2027 | Good: a week of talks |
| [Fern office](https://t.example/fern/2492) | No date, nothing to apply to yet | Watch |
| [Old grant](https://example.com/old) | 1 Dec 2026 | Gone |
`;

describe('a file they already keep', () => {
  it('a table: the name, its link, the day, and what it said', () => {
    const r = read(TABLE, 'opportunities.md');
    expect(r).toMatchObject({ past: 1, known: 0, kept: 0 });
    expect(r.found).toHaveLength(2);
    expect(r.found[0]).toMatchObject({ title: 'Lakeside Forum 2027', area: 'apply', day: '2027-02-11', time: '23:59', url: 'https://www.example.org/forum/?utm_source=x' });
    expect(r.found[0].notes).toContain('Forum 12 to 17 Sep 2027\nGood: a week of talks');
    expect(r.found[1].day).toBeUndefined();
  });

  it('a calendar table with ISO days, and columns in any order', () => {
    const r = read('| Date | What | Remind me | Details |\n|---|---|---|---|\n| 2027-01-29 | Abstract for the touch paper | 7, 2 | Nothing yet |\n| 2027-03-01 | Harbour hackathon | 7 | |', 'CALENDAR.md');
    expect(r.found.map((f) => [f.title, f.area, f.day])).toEqual([['Abstract for the touch paper', 'research', '2027-01-29'], ['Harbour hackathon', 'event', '2027-03-01']]);
  });

  it('lines of a list, with a day or a link; the rest is only talk', () => {
    const r = read('## New events\n\n- **Paper Club #9**, Thu 14 Jan, 18:00, a hall in town. Approval.\n- **Robot walk** https://example.com/walk\n- Coverage is partial.\n- [x] **Done one**, 20 Jan\n- **Why it fits:** see https://example.com/why\n- Founders drinks, Hilltown, Thu 14 Jan, 19:00\n1. **Breakfast talk**, Fri 15 Jan, 09:30 to 12:30');
    expect(r.found.map((f) => [f.title, f.area, f.day, f.time])).toEqual([['Paper Club #9', 'event', '2027-01-14', '18:00'], ['Founders drinks, Hilltown', 'event', '2027-01-14', '19:00'], ['Breakfast talk', 'event', '2027-01-15', '09:30'], ['Robot walk', 'event', undefined, undefined]]);
  });

  it('a spreadsheet and JSON', () => {
    expect(read('Company;Deadline;Link;Status\n"Acme; Ltd";12/01;https://example.com;\nOld;2027-01-02;;done\nBirch;2027-02-03;;', 'applications.csv').found).toMatchObject([{ title: 'Birch', area: 'apply', day: '2027-02-03' }, { title: 'Acme; Ltd', url: 'https://example.com' }]);
    expect(read('{"items":[{"title":"Maple house","area":"place","day":"2027-02-01","url":"javascript:x"}]}', 'finds.json').found).toEqual([{ id: expect.any(String), title: 'Maple house', area: 'place', day: '2027-02-01' }]);
    expect(read('{broken', 'finds.json').found).toEqual([]);
  });

  it('where each one stands, when a column says', () => {
    const r = read('start,title,status,url\n2027-01-21,"Voice hackathon, Hilltown",APPLIED,luma.example/abc\n2027-01-22,Fair,going,\n2027-01-23,Gone,not going,', 'events.csv');
    expect(r.found.map((f) => [f.title, f.stage, f.url])).toEqual([['Voice hackathon, Hilltown', 'waiting', 'https://luma.example/abc'], ['Fair', 'yes', undefined]]);
  });

  it("isn't added twice: by name, by page, or once dropped", () => {
    const one = (t: object) => ({ a: { id: 'a', title: 'x', created: 1, at: 1, ...t } });
    expect(read(TABLE, 'o.md', one({ title: 'lakeside forum, 2027' }))).toMatchObject({ known: 1, found: [{ title: 'Fern office' }] });
    expect(read(TABLE, 'o.md', one({ url: 'https://example.org/forum' })).known).toBe(1);
    const id = read(TABLE).found[0].id;
    expect(read(TABLE, 'o.md', { [id]: { id, title: 'Renamed', created: 1, at: 1 } }).known).toBe(1);
    // Taken back with Undo, it can be found again.
    expect(read(TABLE, 'o.md', { [id]: { id, title: '', created: 1, at: 1, gone: true } }).known).toBe(0);
    expect(read(TABLE, 'o.md', {}, { [`find:${id}`]: 1 }).known).toBe(1);
  });

  it('leaves out health, passwords, bookings and cards, whole', () => {
    const r = read('| Date | What | Details |\n|---|---|---|\n| 2027-01-10 | Check in online for the flight | |\n| 2027-01-11 | Dentist | |\n| 2027-01-12 | Cancel a subscription | It bills Visa ending 1234 |\n| 2027-01-13 | Portal | password is hunter2 |\n| 2027-01-14 | Robot fair | |');
    expect(r.kept).toBe(4);
    expect(r.found.map((f) => f.title)).toEqual(['Robot fair']);
    expect(looksPrivate('pay with 4242 4242 4242 4242')).toBe(true);
    expect(looksPrivate('Harbour hackathon, 200 places')).toBe(false);
  });

  it('a day with no year that has gone is past, and "tomorrow" in a file is no day', () => {
    expect(read('- **Meetup**, Fri 18 Dec, 12:00')).toMatchObject({ past: 1, found: [] });
    expect(read('- **Cafe day is tomorrow** https://example.com/c').found[0].day).toBeUndefined();
  });
});
