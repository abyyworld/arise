// Your own trackers (lib/trackers.ts): cleaning what comes from storage, sync, a backup or an AI;
// merging two copies per entry and item with tombstones; the numbers for a period and a chart;
// what the coach may read; and the CSV export.

import { describe, expect, it } from 'vitest';
import * as TK from './trackers';
import { cleanState, type Settings } from './validate';
import { merge, type CloudCopy } from './merge';

const NOW = new Date(2026, 11, 10, 12).getTime(); // Thursday 10 December 2026
const TODAY = '2026-12-10';

function water(): TK.Tracker {
  return TK.trackerFrom({ title: 'Water I drink', blocks: [{ kind: 'count', title: 'Water', unit: 'glasses', goal: 8, period: 'day', step: 1 }, { kind: 'chart', title: 'Over time', period: 'day' }] }, NOW, 'kwater')!;
}
const entry = (id: string, b: string, day: string, n: number, at = NOW): TK.Entry => ({ id, b, day, n, at });

describe('cleaning', () => {
  it('makes a tracker from a layout, with block ids and first items', () => {
    const t = TK.trackerFrom({ title: 'Trip to Rome', blocks: [{ kind: 'check', title: 'Before I go', items: ['Passport', '', 'Tickets'] }, { kind: 'list', title: 'Places to see' }] }, NOW, 'ktrip')!;
    expect(t.blocks.map((b) => [b.id, b.kind])).toEqual([
      ['b1', 'check'],
      ['b2', 'list'],
    ]);
    expect(TK.liveItems(t, 'b1').map((i) => i.text)).toEqual(['Passport', 'Tickets']);
  });

  it('drops what it cannot trust and clamps the rest', () => {
    const t = TK.cleanTracker({
      id: 'k1',
      title: '  A\u0000 tracker  \u2014 with dashes  ',
      at: NOW,
      blocks: [
        { id: 'b1', kind: 'count', title: 'C', goal: -3, step: 2, cap: true, from: 'calls' }, // calls with nobody: no source
        { id: 'b1', kind: 'log', title: 'dupe' },
        { id: 'b2', kind: 'nope', title: 'x' },
        { id: 'b3', kind: 'log', title: 'L', goal: 5, cap: true, from: 'spend', cat: 'eating', agg: 'avg' },
        { id: 'b4', kind: 'chart', title: 'Ch', of: 'b9' },
        { id: 'b5', kind: 'list', title: 'Li', unit: 'kg', goal: 3 },
      ],
      entries: { e1: entry('e1', 'b1', TODAY, 2), e2: entry('e2', 'b5', TODAY, 1), bad: entry('e3', 'b1', TODAY, 1), e4: { id: 'e4', b: 'b3', day: 'nope', n: 1, at: NOW } },
      items: { i1: { id: 'i1', b: 'b5', text: 'x', at: NOW }, i2: { id: 'i2', b: 'b1', text: 'y', at: NOW } },
    })!;
    expect(t.title).toBe('A tracker - with dashes');
    expect(t.blocks.map((b) => b.id)).toEqual(['b1', 'b3', 'b4', 'b5']);
    expect(t.blocks[0]).toEqual({ id: 'b1', kind: 'count', title: 'C', step: 2 });
    expect(t.blocks[1]).toEqual({ id: 'b3', kind: 'log', title: 'L', goal: 5, cap: true, agg: 'avg', from: 'spend', cat: 'eating' });
    expect(t.blocks[2].of).toBeUndefined();
    expect(t.blocks[3]).toEqual({ id: 'b5', kind: 'list', title: 'Li' });
    // Entries only on counts and logs, items only on lists and checklists, each under its own id.
    expect(Object.keys(t.entries)).toEqual(['e1']);
    expect(Object.keys(t.items)).toEqual(['i1']);
  });

  it('keeps tombstones for a while, then lets them go', () => {
    const old = NOW - 200 * 86_400_000;
    const all = TK.cleanTrackers({ a: { id: 'a', at: old, gone: true }, b: { id: 'b', at: NOW - 1000, gone: true }, c: water(), wrongkey: { ...water(), id: 'other' } }, NOW);
    expect(Object.keys(all)).toEqual(['b']);
    expect(TK.cleanTrackers('nope', NOW)).toEqual({});
  });

  it('is part of the saved state', () => {
    const t = water();
    expect(cleanState({ trackers: { [t.id]: t } }, {} as Settings).trackers[t.id].title).toBe('Water I drink');
    expect(cleanState({}, {} as Settings).trackers).toEqual({});
  });
});

describe('merging two copies', () => {
  it('keeps entries and items added on both, and the later name', () => {
    const base = water();
    const a = { ...base, entries: { e1: entry('e1', 'b1', TODAY, 1, NOW + 1) } };
    const b = { ...base, title: 'Water', at: NOW + 5, entries: { e2: entry('e2', 'b1', TODAY, 1, NOW + 2) } };
    const m = TK.mergeTrackers({ [base.id]: a }, { [base.id]: b }, NOW + 10)[base.id];
    expect(m.title).toBe('Water');
    expect(Object.keys(m.entries).sort()).toEqual(['e1', 'e2']);
  });

  it('a deleted entry stays deleted, and a deleted tracker too', () => {
    const base = { ...water(), entries: { e1: entry('e1', 'b1', TODAY, 1, NOW) } };
    const gone = { ...base, entries: { e1: { ...entry('e1', 'b1', TODAY, 0, NOW + 3), gone: true as const } } };
    expect(TK.liveEntries(TK.mergeTrackers({ k: { ...base, id: 'k' } }, { k: { ...gone, id: 'k' } }, NOW + 10).k)).toEqual([]);
    const dead: TK.Tracker = { id: base.id, title: '', blocks: [], created: NOW, at: NOW + 4, gone: true, entries: {}, items: {} };
    expect(TK.mergeTrackers({ [base.id]: base }, { [base.id]: dead }, NOW + 10)[base.id].gone).toBe(true);
    expect(TK.mergeTrackers({ [base.id]: dead }, { [base.id]: base }, NOW + 10)[base.id].gone).toBe(true);
  });

  it('goes through sync merge', () => {
    const t = water();
    const copy = (over: Record<string, unknown>): CloudCopy => {
      const { active: _a, updatedAt: _u, ...rest } = cleanState(over, {} as Settings);
      return rest;
    };
    const m = merge(copy({ trackers: { [t.id]: { ...t, entries: { e1: entry('e1', 'b1', TODAY, 2) } } } }), 1, copy({ trackers: { [t.id]: { ...t, entries: { e2: entry('e2', 'b1', TODAY, 3) } } } }), 2, NOW);
    expect(TK.current(m.trackers[t.id], m.trackers[t.id].blocks[0], TODAY).value).toBe(5);
  });
});

describe('numbers', () => {
  it('finds the start of each period', () => {
    expect(TK.periodStart(TODAY, 'day')).toBe(TODAY);
    expect(TK.periodStart(TODAY, 'week')).toBe('2026-12-07');
    expect(TK.periodStart(TODAY, 'month')).toBe('2026-12-01');
    expect(TK.periodStart(TODAY, 'year')).toBe('2026-01-01');
    expect(TK.shiftPeriod('2026-12-01', 'month', 1)).toBe('2027-01-01');
    expect(TK.shiftPeriod('2026-01-01', 'month', -1)).toBe('2025-12-01');
  });

  it("counts today's glasses against the goal", () => {
    const t = { ...water(), entries: { e1: entry('e1', 'b1', TODAY, 3), e2: entry('e2', 'b1', TODAY, 2), e3: entry('e3', 'b1', '2026-12-09', 8) } };
    const n = TK.current(t, t.blocks[0], TODAY);
    expect(n).toMatchObject({ value: 5, goal: 8, met: false, period: 'day' });
    expect(TK.nowText(t.blocks[0], n)).toBe('5 of 8 glasses today');
    const cap = { ...t.blocks[0], cap: true as const, goal: 3, title: 'Coffee', unit: 'cups' };
    expect(TK.nowText(cap, TK.current(t, cap, TODAY))).toBe('5 cups today, no more than 3');
    expect(TK.current(t, cap, TODAY).met).toBe(false);
  });

  it('adds what was written to what was filled in, or puts it in place for an average', () => {
    const t = TK.trackerFrom({ title: 'Sleep', blocks: [{ kind: 'log', title: 'Sleep', from: 'sleep', agg: 'avg', period: 'week' }, { kind: 'count', title: 'Steps', from: 'steps', period: 'day' }] }, NOW, 'ks')!;
    const t2 = { ...t, entries: { e1: entry('e1', 'b1', '2026-12-08', 9), e2: entry('e2', 'b2', TODAY, 500) } };
    expect(TK.current(t2, t2.blocks[0], TODAY, { '2026-12-08': 6, '2026-12-09': 7 }).value).toBe(8);
    expect(TK.current(t2, t2.blocks[1], TODAY, { [TODAY]: 4000 }).value).toBe(4500);
  });

  it("draws the last 14 days, last 12 months", () => {
    const t = { ...water(), entries: { e1: entry('e1', 'b1', TODAY, 3), e2: entry('e2', 'b1', '2026-12-01', 2), e3: entry('e3', 'b1', '2026-11-03', 4) } };
    const days = TK.series(t, t.blocks[0], TODAY, 'day');
    expect(days).toHaveLength(14);
    expect(days[13]).toEqual({ start: TODAY, value: 3 });
    expect(days[4]).toEqual({ start: '2026-12-01', value: 2 });
    const months = TK.series(t, t.blocks[0], TODAY, 'month');
    expect(months.slice(-2)).toEqual([
      { start: '2026-11-01', value: 4 },
      { start: '2026-12-01', value: 5 },
    ]);
  });
});

describe('for the coach', () => {
  const t = TK.trackerFrom({ title: 'Mum', blocks: [{ kind: 'count', title: 'In touch with Mum', from: 'calls', who: 'Mum', period: 'week', goal: 1 }, { kind: 'check', title: 'Gifts', items: ['Scarf', 'Book'] }] }, NOW, 'km')!;
  const fill = () => ({ '2026-12-08': 2 });

  it('gives calls only to an AI that may read sensitive things', () => {
    const low = TK.trackersText([t], TODAY, fill, 2);
    expect(low.text).not.toContain('In touch');
    expect(low.text).toContain('Gifts: 0 of 2 done (left: Scarf, Book)');
    expect(low.tier).toBe(1);
    const high = TK.trackersText([t], TODAY, fill, 3);
    expect(high.text).toContain('In touch with Mum: 2 of 1 times this week');
    expect(high.tier).toBe(3);
    expect(TK.trackersText([], TODAY, fill, 3)).toEqual({ text: '', tier: 1 });
  });
});

describe('export', () => {
  it('writes entries, items and filled days as CSV, safe for a spreadsheet', () => {
    const t = TK.trackerFrom({ title: 'Trip, "Rome"', blocks: [{ kind: 'log', title: 'Spent', unit: 'EUR' }, { kind: 'check', title: 'Pack', items: ['=SUM(A1)', 'Socks'] }, { kind: 'count', title: 'Steps', from: 'steps' }] }, NOW, 'kt')!;
    const withEntry = { ...t, entries: { e1: { ...entry('e1', 'b1', TODAY, -12.5), note: 'Pizza' } } };
    const csv = TK.toCSV(withEntry, (b) => (b.from === 'steps' ? { [TODAY]: 9000 } : undefined));
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('tracker,block,kind,day,number,unit,note,item,done');
    expect(lines).toContain(`"Trip, ""Rome""",Spent,log,${TODAY},-12.5,EUR,Pizza,,`);
    expect(lines).toContain(`"Trip, ""Rome""",Pack,check,,,,,"'=SUM(A1)",no`);
    expect(lines).toContain(`"Trip, ""Rome""",Steps,count,${TODAY},9000,steps,from your steps,,`);
  });
});

describe("an AI's layout", () => {
  it('keeps known kinds, clamps the rest', () => {
    const { layout, ok } = TK.layoutFromAI(
      {
        title: 'Plants',
        blocks: [
          { kind: 'count', title: 'Watered', goal: 1e12, period: 'week' },
          { kind: 'table', title: 'x' },
          { kind: 'check', title: 'To buy', items: ['Pot', 5, 'Soil'], goal: 3 },
          { kind: 'chart', title: 'Over time', period: 'week' },
          { kind: 'log', title: 'Extra' },
          { kind: 'list', title: 'Too many' },
        ],
      },
      'my plants',
    );
    expect(ok).toBe(true);
    expect(layout.title).toBe('Plants');
    expect(layout.blocks).toEqual([
      { kind: 'count', title: 'Watered', period: 'week', step: 1 },
      { kind: 'check', title: 'To buy', items: ['Pot', 'Soil'] },
      { kind: 'chart', title: 'Over time', period: 'week' },
      { kind: 'log', title: 'Extra' },
    ]);
    expect(TK.trackerFrom(layout, NOW)).not.toBeNull();
  });

  it('falls back to a plain count when the answer is no use', () => {
    for (const bad of [null, 'text', { blocks: [] }, { blocks: [{ kind: 'chart', title: 'Only a chart' }] }]) {
      const r = TK.layoutFromAI(bad, 'feeding the cat');
      expect(r.ok).toBe(false);
      expect(r.layout.title).toBe('Feeding the cat');
      expect(r.layout.blocks[0]).toMatchObject({ kind: 'count', step: 1 });
    }
  });
});
