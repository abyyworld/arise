// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { At } from '../table/scene';
import ridges, { type Days, lineOf, placed } from './ridges';
import { makeTerrain } from './terrain';

const at = (W: number, H: number, o: Partial<At> = {}): At => ({ W, H, A: W / H, unit: H / 2, wide: W >= 960, hour: 14, night: false, words: 300, base: 100, right: 280, y: (px) => 1 - (2 * px) / H, ...o });
const hours = (busy: number) => Array.from({ length: 14 * 24 }, (_, i) => (i % 24 === busy ? 1 : 0.04));
const days = (o: Partial<Days> = {}): Days => ({ hours: hours(13), now: 14, from: 6, to: 24, end: '2026-10-16', today: true, ...o });

describe('the hills on Days', () => {
  it('stand further and further back, one a day, and the day you leave goes over your head', () => {
    const all = Array.from({ length: 14 }, (_, r) => placed(r));
    expect(all[0]).toMatchObject({ wide: 1, tall: 1, foot: 1 });
    expect(all[0].mist).toBeCloseTo(0);
    expect(all.every((k, i) => !i || (k.foot < all[i - 1].foot && k.mist > all[i - 1].mist && k.wide < all[i - 1].wide))).toBe(true);
    expect(placed(-0.5).foot).toBeGreaterThan(1);
  });
  it('are highest where most happened', () => {
    const land = makeTerrain({ hours: hours(13), now: 24, from: 6, to: 24, cols: 240, rows: 176 }), line = lineOf(land, 0);
    const u = line.indexOf(Math.max(...line)) / (line.length - 1); // along the line, which goes on past the day on both sides
    expect(6 + (u * 1.34 - 0.17) * 18).toBeGreaterThan(11.5);
    expect(6 + (u * 1.34 - 0.17) * 18).toBeLessThan(15.5);
  });
  it('are painted with one layer a day, and what is still to come today only drawn', () => {
    for (const place of [at(390, 625), at(320, 560), at(1440, 710)]) {
      const names = ridges.compose(place, days()).layers.map((l) => l.name);
      expect(names.filter((n) => /^day\d+$/.test(n))).toHaveLength(14);
      expect(names).toContain('ahead');
      expect(names).toContain('now');
    }
    const past = ridges.compose(at(390, 625), days({ now: 24, today: false })).layers.map((l) => l.name);
    expect(past).not.toContain('now');
  });
});
