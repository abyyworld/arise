// Make a tracker with no AI (lib/tracker-templates.ts): common descriptions to a ready layout, with
// the number and period from the words.

import { describe, expect, it } from 'vitest';
import { matchTemplate, numberIn, periodIn, whoIn } from './tracker-templates';
import { trackerFrom } from './trackers';

const head = (d: string) => matchTemplate(d)?.blocks[0];

describe('ready layouts', () => {
  it('knows the examples on the screen', () => {
    expect(matchTemplate('Water I drink')).toMatchObject({ template: 'water', title: 'Water I drink', blocks: [{ kind: 'count', unit: 'glasses', goal: 8, period: 'day', step: 1 }, { kind: 'chart' }] });
    expect(matchTemplate('Books this year')).toMatchObject({ template: 'books', blocks: [{ kind: 'count', goal: 12, period: 'year' }, { kind: 'list', title: 'Want to read' }, { kind: 'chart', period: 'month' }] });
    expect(matchTemplate('How often I call mum')).toMatchObject({ template: 'calls', blocks: [{ kind: 'count', from: 'calls', who: 'Mum', goal: 1, period: 'week' }, { kind: 'chart' }] });
    expect(matchTemplate('Trip to Rome')).toMatchObject({ template: 'trip', title: 'Trip to Rome' });
    expect(matchTemplate('Trip to Rome')!.blocks[0]).toMatchObject({ kind: 'check', title: 'Before I go' });
    expect(head('Coffee a day')).toMatchObject({ kind: 'count', cap: true, goal: 3, period: 'day' });
    expect(head('Running a week')).toMatchObject({ kind: 'log', unit: 'km', period: 'week' });
    expect(head('Savings for a bike')).toMatchObject({ kind: 'log', period: 'all', goal: 1000 });
    expect(head('My mood')).toMatchObject({ kind: 'log', from: 'mood', agg: 'avg' });
  });

  it('takes the number and period from the words', () => {
    expect(head('6 glasses of water a day')).toMatchObject({ goal: 6, period: 'day' });
    expect(head('read 20 books in 2027')).toMatchObject({ goal: 20, period: 'year' });
    expect(head('save £1,500 for a holiday fund')).toMatchObject({ goal: 1500 });
    expect(head('save £1,500 for a holiday fund')?.kind).toBe('log');
    expect(head('reading 30 minutes a day')).toMatchObject({ kind: 'log', unit: 'min', goal: 30 });
    expect(head('how much I spend on coffee each month')).toMatchObject({ from: 'spend', cat: 'eating', period: 'month' });
    expect(head('screen time')).toMatchObject({ cap: true, goal: 120 });
    expect(head('steps')).toMatchObject({ from: 'steps', goal: 8000 });
    expect(head('how I sleep')).toMatchObject({ from: 'sleep' });
    expect(head('gym 4 times a week')).toMatchObject({ from: 'workouts', goal: 4, period: 'week' });
  });

  it("leaves what it doesn't know to the AI", () => {
    expect(matchTemplate('feeding the cat')).toBeNull();
    expect(matchTemplate('   ')).toBeNull();
  });

  it('makes trackers that are whole', () => {
    for (const d of ['Water I drink', 'Books this year', 'How often I call mum', 'Trip to Rome', 'Coffee a day', 'push ups', 'movies to watch', 'gift ideas', 'moving house', 'bucket list', 'weight', 'learning Spanish', 'meditation', 'meals', 'cooking at home', 'quests done', 'smoking', 'beers']) {
      const l = matchTemplate(d);
      expect(l, d).not.toBeNull();
      const t = trackerFrom(l!, 1_700_000_000_000);
      expect(t?.blocks.length, d).toBe(l!.blocks.length);
    }
  });
});

describe('words', () => {
  it('finds numbers, periods and people', () => {
    expect(numberIn('no number')).toBeUndefined();
    expect(numberIn('2.5 litres')).toBe(2.5);
    expect(periodIn('every week')).toBe('week');
    expect(periodIn('monthly')).toBe('month');
    expect(periodIn('whenever')).toBeUndefined();
    expect(whoIn('calls with Sarah')).toBe('Sarah');
    expect(whoIn('talk to my dad')).toBe('Dad');
    expect(whoIn('call people')).toBe('');
  });
});
