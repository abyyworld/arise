// A tracker's block filled from the life log (life/tracker-fill.ts): each day's number for steps,
// sleep, calls and messages with someone, meals, spending, workouts and quests, and mood from the
// check-ins.

import { describe, expect, it } from 'vitest';
import { fillFrom, moodDays } from './tracker-fill';
import type { LifeEvent } from './types';

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
const ev = (e: Partial<LifeEvent> & Pick<LifeEvent, 'id' | 'source' | 'kind' | 'at'>): LifeEvent => ({ title: 'x', tier: 2, ...e });

describe('filled from the life log', () => {
  it('steps: one number a day, the biggest source', () => {
    const events = [ev({ id: 'health:steps:1', source: 'health', kind: 'steps', at: at(8), value: 6000 }), ev({ id: 'android:steps:1', source: 'android', kind: 'steps', at: at(8), value: 5500 }), ev({ id: 'health:steps:2', source: 'health', kind: 'steps', at: at(9), value: 3000 }), ev({ id: 'health:steps:3', source: 'health', kind: 'steps', at: at(9, 18), value: 1000 })];
    expect(fillFrom({ from: 'steps' }, events)).toEqual({ '2026-12-08': 6000, '2026-12-09': 4000 });
  });

  it('sleep: hours, on the day they woke up', () => {
    const events = [ev({ id: 'health:sleep:1', source: 'health', kind: 'sleep', at: at(8, 23), end: at(9, 7) + 30 * 60_000, tier: 3 })];
    expect(fillFrom({ from: 'sleep' }, events)).toEqual({ '2026-12-09': 8.5 });
  });

  it('calls and messages with one person', () => {
    const msg = (id: string, chat: string, d: number): LifeEvent => ev({ id: `whatsapp:${id}`, source: 'whatsapp', kind: 'message', at: at(d), title: `Chatted with ${chat}`, tier: 3, meta: { chat } });
    const events = [msg('a', 'Mum', 8), msg('b', 'Mum', 8), msg('c', 'Sam', 8), msg('d', 'Sarah Jones', 9)];
    expect(fillFrom({ from: 'calls', who: 'mum' }, events)).toEqual({ '2026-12-08': 2 });
    expect(fillFrom({ from: 'calls', who: 'Sarah' }, events)).toEqual({ '2026-12-09': 1 });
    expect(fillFrom({ from: 'calls' }, events)).toEqual({});
  });

  it('meals, workouts and quests: how many a day', () => {
    const events = [
      ev({ id: 'manual:meal1', source: 'manual', kind: 'other', at: at(8, 8), title: 'Breakfast: porridge', meta: { meal: 'breakfast', food: 'porridge' } }),
      ev({ id: 'manual:note', source: 'manual', kind: 'other', at: at(8, 9) }),
      ev({ id: 'arise:workout:1', source: 'arise', kind: 'workout', at: at(8), tier: 1 }),
      ev({ id: 'health:hc-workout:1', source: 'health', kind: 'workout', at: at(8, 18) }),
      ev({ id: 'arise:quest:1', source: 'arise', kind: 'quest', at: at(9), tier: 1 }),
    ];
    expect(fillFrom({ from: 'meals' }, events)).toEqual({ '2026-12-08': 1 });
    expect(fillFrom({ from: 'workouts' }, events)).toEqual({ '2026-12-08': 2 });
    expect(fillFrom({ from: 'quests' }, events)).toEqual({ '2026-12-09': 1 });
  });

  it('spending: money out, all of it or one kind', () => {
    const tx = (id: string, d: number, value: number, title: string) => ev({ id: `bank:${id}`, source: 'bank', kind: 'purchase', at: at(d), value, unit: 'GBP', title, tier: 3 });
    const events = [tx('1', 8, -3.2, 'Spent 3.20 GBP at PRET A MANGER'), tx('2', 8, -40, 'Spent 40.00 GBP at TESCO'), tx('3', 9, 1500, 'Received 1,500.00 GBP: SALARY')];
    expect(fillFrom({ from: 'spend' }, events)).toEqual({ '2026-12-08': 43.2 });
    expect(fillFrom({ from: 'spend', cat: 'fun' }, events, { tesco: { cat: 'fun', at: 1 } })).toEqual({ '2026-12-08': 40 });
  });
});

describe('mood from the check-ins', () => {
  it('takes each day that has one', () => {
    expect(moodDays({ '2026-12-08': { m: 4 }, '2026-12-09': { m: null }, '2026-12-10': {} })).toEqual({ '2026-12-08': 4 });
  });
});
