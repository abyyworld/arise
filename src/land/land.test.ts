import { describe, expect, it } from 'vitest';
import { drawLand } from './draw';
import { daysWithSome, hoursFrom } from './hours';
import { landWords, lightAt } from './land';
import type { Span } from '../life/signals';

const H = 3_600_000;
const span = (from: number, to: number, more: Partial<Span> = {}): Span => ({ from, to, use: to - from, tier: 2, word: 'Mac', screen: true, ...more });

describe('what happened, hour by hour', () => {
  const starts = [0, 24 * H, 48 * H];
  it('puts time in its own day and hour, and nothing after now', () => {
    const out = hoursFrom([span(9 * H, 10 * H), span(24 * H + 9.5 * H, 24 * H + 10.5 * H), span(50 * H, 60 * H)], starts, 51 * H);
    expect(out).toHaveLength(72);
    expect(out[9]).toBe(1);
    expect(out[24 + 9]).toBeCloseTo(out[24 + 10]);
    expect(out[24 + 9]).toBeLessThan(1);
    expect(out[50]).toBe(1);
    expect(out.slice(51).every((v) => v === 0)).toBe(true);
    expect(daysWithSome(out)).toBe(3);
  });
  it('stays between 0 and 1, with two devices at once and time across midnight', () => {
    const out = hoursFrom([span(20 * H, 30 * H), span(20 * H, 30 * H), span(20 * H, 30 * H, { screen: false })], starts, 70 * H);
    expect(Math.max(...out)).toBe(1);
    expect(Math.min(...out)).toBe(0);
    expect(out[23]).toBeGreaterThan(0);
    expect(out[24]).toBeGreaterThan(0);
  });
  it('is flat when nothing is known', () => {
    expect(hoursFrom([], starts, 70 * H).every((v) => v === 0)).toBe(true);
  });
});

describe('the picture', () => {
  const day = Array.from({ length: 24 }, (_, h) => (h === 12 ? 1 : 0));
  const input = { width: 96, height: 60, hours: Array.from({ length: 14 }, () => day).flat(), now: 20, from: 5, to: 24, light: 'dawn' as const, horizon: 0.5 };
  it('is solid, the same each time, and higher where more happened', () => {
    const a = drawLand(input);
    expect(a.pixels).toHaveLength(96 * 60 * 4);
    expect(a.pixels.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
    expect(drawLand(input).pixels).toEqual(a.pixels);
    const at = (hour: number) => a.crest[Math.round(((hour - 5) / 19) * 96)];
    expect(at(12.5)).toBeLessThan(at(7)); // further up the picture
  });
  it('has no cliff where the day stops', () => {
    const { crest } = drawLand({ ...input, hours: input.hours.map(() => 1), now: 12 });
    const steps = [...crest].slice(1).map((v, i) => Math.abs(v - crest[i]));
    expect(Math.max(...steps)).toBeLessThan(6);
  });
  it('follows the look and the hour, and says what it shows', () => {
    expect([lightAt(9, true), lightAt(9, false), lightAt(13, false), lightAt(18, false)]).toEqual(['night', 'dawn', 'noon', 'late']);
    expect(landWords(input.hours)).toContain('14 of 14 days');
    expect(landWords(input.hours)).toContain('12:00');
    expect(landWords(Array(336).fill(0))).toContain('Nothing in them yet');
  });
});
