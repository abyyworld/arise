import { describe, expect, it } from 'vitest';
import { makeTerrain, ridge } from './terrain';

const day = (f: (h: number) => number) => Array.from({ length: 24 }, (_, h) => f(h));
const quiet = day(() => 0);
const evening = day((h) => (h >= 18 && h < 22 ? 1 : 0));
const make = (days: number[][], now = 24) => makeTerrain({ hours: days.flat(), now, from: 5, to: 24, cols: 420, rows: 300 });
const at = (hour: number) => (hour - 5) / 19;

describe('the live land', () => {
  it('is whole: a height and two slopes at every point', () => {
    const t = make([quiet, evening, quiet]);
    expect(t.data.length).toBe(420 * 300 * 3);
    expect(t.data.every(Number.isFinite)).toBe(true);
    expect(t.days).toBe(3);
  });

  it('is the same land for the same days', () => {
    expect(make([evening, quiet]).data).toEqual(make([evening, quiet]).data);
  });

  it('stands high where the day was busy, on that day and not the others', () => {
    const t = make([quiet, evening, quiet]);
    expect(ridge(t, 1, at(20))).toBeGreaterThan(ridge(t, 1, at(10)) + 0.15);
    expect(ridge(t, 1, at(20))).toBeGreaterThan(ridge(t, 0, at(20)) + 0.15);
  });

  it('has only snow ahead of now', () => {
    const t = make([quiet, quiet], 12);
    for (const h of [14, 17, 20, 23]) expect(ridge(t, 0, at(h))).toBeLessThan(0.15);
  });
});
