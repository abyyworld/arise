// Quiet hours: where a reminder goes when it falls inside them, over midnight and on the two days
// the clocks change (these run in London time, whatever this computer's own).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inQuiet, outsideQuiet, quietOf, type Quiet, quietNudges } from './quiet';

const was = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/London';
});
afterAll(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

const NIGHT: Quiet = { from: '22:00', to: '08:00' };
const t = (day: string, hm: string) => new Date(`${day}T${hm}:00`).getTime();
const show = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

describe('quiet hours', () => {
  it('are only there when turned on for everything, with two real and different times', () => {
    expect(quietOf({ quietAll: true, quietFrom: '22:00', quietTo: '08:00' })).toEqual(NIGHT);
    expect(quietOf({ quietAll: false, quietFrom: '22:00', quietTo: '08:00' })).toBeNull();
    expect(quietOf({ quietAll: true, quietFrom: '08:00', quietTo: '08:00' })).toBeNull();
    expect(quietOf({ quietAll: true, quietFrom: '', quietTo: '08:00' })).toBeNull();
    expect(quietOf(undefined)).toBeNull();
  });

  it('know what is inside, over midnight and within a day', () => {
    expect(['21:59', '22:00', '23:30', '00:00', '07:59', '08:00'].map((x) => inQuiet(t('2026-12-14', x), NIGHT))).toEqual([false, true, true, true, true, false]);
    const nap = { from: '13:00', to: '15:00' };
    expect(['12:59', '13:00', '14:59', '15:00'].map((x) => inQuiet(t('2026-12-14', x), nap))).toEqual([false, true, true, false]);
    expect(inQuiet(t('2026-12-14', '23:00'), null)).toBe(false);
  });

  it('leave a reminder outside them alone', () => {
    const at = t('2026-12-14', '12:00');
    expect(outsideQuiet(at, at, NIGHT)).toBe(at);
    expect(outsideQuiet(t('2026-12-14', '23:00'), at, null)).toBe(t('2026-12-14', '23:00'));
  });

  it('move one to when they end, when what it is about is later', () => {
    expect(show(outsideQuiet(t('2026-12-14', '23:00'), t('2026-12-15', '12:00'), NIGHT))).toBe('2026-12-15 08:00');
    expect(show(outsideQuiet(t('2026-12-15', '06:30'), t('2026-12-15', '08:30'), NIGHT, { starts: true }))).toBe('2026-12-15 08:00');
    expect(show(outsideQuiet(t('2026-12-14', '13:30'), t('2026-12-14', '18:00'), { from: '13:00', to: '15:00' }))).toBe('2026-12-14 15:00');
  });

  it('move one to just before they start, when the end is too late for it', () => {
    expect(show(outsideQuiet(t('2026-12-14', '23:00'), t('2026-12-14', '23:00'), NIGHT))).toBe('2026-12-14 21:55');
    expect(show(outsideQuiet(t('2026-12-15', '05:00'), t('2026-12-15', '07:00'), NIGHT))).toBe('2026-12-14 21:55');
    // Two hours before a flight at 06:00: the evening before.
    expect(show(outsideQuiet(t('2026-12-15', '04:00'), t('2026-12-15', '06:00'), NIGHT, { starts: true }))).toBe('2026-12-14 21:55');
  });

  it('let the last hour before something that starts inside them come on time', () => {
    for (const [at, about] of [['23:00', '23:30'], ['22:30', '23:30'], ['23:30', '23:30']]) expect(outsideQuiet(t('2026-12-14', at), t('2026-12-14', about), NIGHT, { starts: true })).toBe(t('2026-12-14', at));
    // Only for something that starts then, and only the last hour.
    expect(show(outsideQuiet(t('2026-12-14', '23:00'), t('2026-12-14', '23:30'), NIGHT))).toBe('2026-12-14 21:55');
    expect(show(outsideQuiet(t('2026-12-14', '22:15'), t('2026-12-14', '23:30'), NIGHT, { starts: true }))).toBe('2026-12-14 21:55');
  });

  it('never lose one written down after the time it would move to', () => {
    const at = t('2026-12-14', '23:00');
    expect(outsideQuiet(at, at, NIGHT, { made: t('2026-12-14', '22:30') })).toBe(at);
    expect(show(outsideQuiet(at, at, NIGHT, { made: t('2026-12-14', '20:00') }))).toBe('2026-12-14 21:55');
  });

  it('hold on the night the clocks go forward (29 March 2026, 01:00 to 02:00 is skipped)', () => {
    expect(show(outsideQuiet(t('2026-03-28', '23:00'), t('2026-03-29', '12:00'), NIGHT))).toBe('2026-03-29 08:00');
    expect(show(outsideQuiet(t('2026-03-29', '04:00'), t('2026-03-29', '05:00'), NIGHT))).toBe('2026-03-28 21:55');
    // Hours that start or end in the skipped hour.
    const odd = { from: '01:30', to: '06:00' };
    const b = outsideQuiet(t('2026-03-29', '03:00'), t('2026-03-29', '03:30'), odd);
    expect(show(b)).toBe('2026-03-29 00:59');
    const e = outsideQuiet(t('2026-03-29', '00:30'), t('2026-03-29', '09:00'), { from: '22:00', to: '01:30' });
    expect(inQuiet(e, { from: '22:00', to: '01:30' })).toBe(false);
    expect(e).toBeGreaterThan(t('2026-03-29', '00:30'));
    expect(e).toBeLessThanOrEqual(t('2026-03-29', '03:00'));
  });

  it('hold on the night they go back (25 October 2026, 01:00 to 02:00 comes twice)', () => {
    expect(show(outsideQuiet(t('2026-10-24', '23:00'), t('2026-10-25', '12:00'), NIGHT))).toBe('2026-10-25 08:00');
    expect(show(outsideQuiet(t('2026-10-25', '03:00'), t('2026-10-25', '04:00'), NIGHT))).toBe('2026-10-24 21:55');
    // 01:10 the second time round (GMT), quiet until 01:30: the next 01:30, never one gone by.
    const second = Date.UTC(2026, 9, 25, 1, 10);
    const q = { from: '22:00', to: '01:30' };
    expect(show(second)).toBe('2026-10-25 01:10');
    expect(outsideQuiet(second, t('2026-10-25', '12:00'), q)).toBe(Date.UTC(2026, 9, 25, 1, 30));
  });
});

describe('next-step messages', () => {
  it('move away too, but not the brief or the end of a focus block', () => {
    const at = new Date(2027, 4, 5, 23).getTime();
    const list = ['plan-a', 'brief-1', 'focus-1', undefined].map((tag) => ({ at, tag }));
    const before = new Date(2027, 4, 5, 21, 55).getTime();
    expect(quietNudges(list, { from: '22:00', to: '08:00' }).map((n) => n.at)).toEqual([before, at, at, before]);
    expect(quietNudges(list, null)).toEqual(list);
  });
});
