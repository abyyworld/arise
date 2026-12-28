import { describe, expect, it } from 'vitest';
import { dayText, type Deadline } from './deadlines';

const due = (title: string, day: string): Deadline => ({ key: `own:${title}`, id: title, src: 'own', title, what: 'apply', day, left: 0, words: '', late: false, at: new Date(`${day}T23:59`).getTime() });
const DAY = '2026-10-09';

describe('one message for a whole day', () => {
  it("says nothing on a day with nothing, or only deadlines that aren't near", () => {
    expect(dayText([due('Far', '2026-10-14')], [], DAY, true)).toBeNull();
  });
  it('puts what is due today first, then the day, then what is coming up', () => {
    const t = dayText([due('Harbour grant', '2026-10-12'), due('DEADLINE Lantern form', DAY)], [{ title: 'Dentist', time: '09:30' }], DAY, true)!;
    expect(t.title).toMatch(/^Lantern form: .*today/);
    expect(t.body).toMatch(/^09:30 Dentist\. Harbour grant: /);
  });
  it('names nothing on the lock screen unless details are on', () => {
    const t = dayText([due('Harbour grant', '2026-10-12'), due('Lantern form', DAY)], [{ title: 'Dentist', time: '09:30' }], DAY, false)!;
    expect(t).toEqual({ title: '1 deadline today', body: 'Also 1 thing on your calendar and 1 deadline coming up. Open Arise to see them.' });
  });
  it('stays short on a full day', () => {
    const t = dayText([], Array.from({ length: 9 }, (_, i) => ({ title: `Thing ${i}` })), DAY, true)!;
    expect(t.body).toBe('Thing 1. Thing 2. Thing 3. Thing 4. And 4 more.');
  });
});
