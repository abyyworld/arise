import { describe, expect, it } from 'vitest';
import { stayOf, timeIn, zoneOf } from './stay';

const days = (title: string, lastDay = '2026-11-20') => ({ title, allDay: true, day: '2026-11-16', lastDay });

describe('being somewhere for a while', () => {
  it('knows the place from the words, only over several days', () => {
    expect(stayOf(days('In Uzbekistan (home)'))).toBe('Uzbekistan');
    expect(stayOf(days('Trip to New York'))).toBe('New York');
    expect(stayOf(days('In Rome', '2026-11-16'))).toBe('');
    expect(stayOf({ ...days('In Rome'), allDay: false })).toBe('');
  });
  it("leaves things to do alone", () => {
    for (const t of ['Harbour Hacks 2026 (online)', 'In progress: thesis', 'Interview week', 'Insurance runs out']) expect(stayOf(days(t))).toBe('');
  });
  it('says the time there, and nothing for a place it does not know', () => {
    const now = Date.UTC(2026, 10, 18, 2, 5);
    expect(timeIn('Uzbekistan', now)).toBe('07:05');
    expect(timeIn('Rome', now)).toBe('03:05');
    expect(zoneOf('New York')).toBe('America/New_York');
    expect(timeIn('Narnia', now)).toBe('');
  });
});
