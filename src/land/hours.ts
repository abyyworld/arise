// How much happened in each hour of the last two weeks, for the land on Today (draw.ts): from the
// times the Player was up and doing something (life/signals.ts Span). Pure.

import type { Span } from '../life/signals';

export const DAYS = 14;
const HOUR = 3_600_000;
const SLOT = 6; // ten-minute slots, so two devices at once don't count twice

// `starts`: each day's first moment, oldest first, with today last. `spans`: any order.
// 24 numbers a day, 0 to 1, compared with the person's own busy hours (not anyone else's).
export function hoursFrom(spans: readonly Span[], starts: readonly number[], now: number): number[] {
  const n = starts.length, slots = new Float32Array(n * 24 * SLOT), size = HOUR / SLOT;
  for (const s of spans) {
    const end = Math.min(s.to, now);
    if (!(end > s.from)) continue;
    const share = Math.min(1, s.use / (s.to - s.from)), weight = s.screen || s.own ? 1 : 1.5; // out and moving counts for more
    for (let d = 0; d < n; d++) {
      const a = Math.max(s.from, starts[d]), b = Math.min(end, d + 1 < n ? starts[d + 1] : starts[d] + 25 * HOUR);
      if (b <= a) continue;
      for (let i = Math.floor((a - starts[d]) / size); i * size + starts[d] < b; i++) {
        const from = starts[d] + i * size, part = (Math.min(b, from + size) - Math.max(a, from)) / size;
        const at = (d * 24 + Math.min(23, Math.floor(i / SLOT))) * SLOT + (i % SLOT);
        slots[at] = Math.min(1.5, slots[at] + part * share * weight);
      }
    }
  }
  const out = Array.from({ length: n * 24 }, (_, h) => {
    let sum = 0;
    for (let i = 0; i < SLOT; i++) sum += slots[h * SLOT + i];
    return sum / SLOT;
  });
  const some = out.filter((v) => v > 0.01).sort((a, b) => a - b);
  if (!some.length) return out;
  const busy = Math.max(0.3, some[Math.floor((some.length - 1) * 0.9)]);
  return out.map((v) => (v > 0.01 ? Math.round(Math.min(1, (v / busy) ** 0.7) * 100) / 100 : 0));
}

// How many of those days have anything in them.
export const daysWithSome = (hours: readonly number[]) => {
  let n = 0;
  for (let d = 0; d * 24 < hours.length; d++) if (hours.slice(d * 24, d * 24 + 24).some((v) => v > 0)) n++;
  return n;
};
