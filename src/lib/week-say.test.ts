import { describe, expect, it } from 'vitest';
import { weekSay } from './week-say';

const x = (avg: number, usual: number | null) => ({ avg, usual, n: 7 }) as never;

describe('Me, in one sentence', () => {
  it('says the biggest change first, then one more', () => {
    expect(weekSay({ sleepMin: x(400, 440), steps: x(9000, 6000), people: x(3, 3) })).toEqual({ say: 'You walked 3,000 more steps a day.', then: 'You slept 40 min less a night, too. The rest was like usual.' });
  });
  it('says so when nothing moved, and when there is no usual yet', () => {
    expect(weekSay({ sleepMin: x(440, 445), steps: x(6100, 6000) })!.say).toBe('A week like your usual.');
    expect(weekSay({ sleepMin: x(440, null) })!.say).toBe('Your first week.');
  });
  it('says nothing when nothing is known', () => {
    expect(weekSay({})).toBeNull();
  });
});
