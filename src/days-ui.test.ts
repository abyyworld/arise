// @vitest-environment jsdom
// The top of Days: which two weeks a day is seen in, and what it says.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const name = () => document.querySelector('#daysSay .first-title')!.textContent;
const why = () => document.querySelector('#daysSay .first-why')!.textContent;

describe('the top of Days', () => {
  let D: typeof import('./days-ui.js');
  let LAND: typeof import('./land/land');
  beforeEach(async () => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 17, 10));
    D = await import('./days-ui.js');
    LAND = await import('./land/land');
    document.body.innerHTML = D.topHTML('2026-10-17');
  });
  afterEach(() => vi.useRealTimers());

  it('says which day, and has no way past today', () => {
    expect(name()).toBe('Today');
    expect(why()).toBe('');
    expect([...document.querySelectorAll('#daysSay button')].map((b) => b.textContent)).toEqual(['Add to it', 'Day before']);
    D.said('2026-10-17', '');
    expect(why()).toBe('It fills in as the day goes.');
  });

  it('walks to another day and says what it was, once its journal is read', () => {
    const fly = vi.spyOn(LAND, 'flyTo');
    expect(D.show('2026-10-14')).toBe(true);
    expect(name()).toBe('Wednesday');
    expect(fly).toHaveBeenLastCalledWith(3);
    D.said('2026-10-15', 'Another day.'); // read late, for a day no longer open
    expect(why()).toBe('');
    D.said('2026-10-14', 'I woke up at 07:00. I walked 4,000 steps.');
    expect(why()).toBe('I woke up at 07:00. I walked 4,000 steps.');
    expect([...document.querySelectorAll('#daysSay button')].map((b) => b.textContent)).toEqual(['Add to it', 'Day before', 'Day after', 'Today']);
  });

  it('opens any day in the two weeks around it', () => {
    const fly = vi.spyOn(LAND, 'flyTo');
    D.show('2026-10-04'); // 13 days ago: the far end of the last two weeks
    expect(fly).toHaveBeenLastCalledWith(13);
    D.show('2026-10-03'); // the day before that one starts the weeks before
    expect(fly).toHaveBeenLastCalledWith(1);
    D.show('2025-10-17');
    const at = fly.mock.lastCall![0] as number;
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThanOrEqual(13);
    expect(name()).toContain('October 17');
  });

  it('says the first sentences of a long day, and gives the journal under it the rest: nothing twice', () => {
    expect(D.said('2026-10-17', 'I woke up at 07:00.')).toBe('');
    const long = Array.from({ length: 20 }, (_, i) => `I went to place ${i} and it was good.`).join(' ');
    const rest = D.said('2026-10-17', long);
    expect(why()!.length).toBeLessThan(345);
    expect(why()!.endsWith('.')).toBe(true);
    expect(`${why()} ${rest}`).toBe(long);
    expect(D.said('2026-10-17', '')).toBe('');
  });
  it('says less where the window is short', () => {
    const text = 'I woke up at 07:00 after seven hours. I walked 4,000 steps before lunch. I read for an hour. I called Maya.';
    expect(D.short(text, 250)).toBe(text);
    expect(D.short(text, 80)).toBe('I woke up at 07:00 after seven hours. I walked 4,000 steps before lunch.');
    expect(D.short('One long sentence that goes on.', 5)).toBe('One long sentence that goes on.');
  });
});
