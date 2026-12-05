// Topics for next-step messages: each message's topic from its tag, the switches per topic, and
// "Only when it matters". The brief, the weekly review and a focus block's end always stay.

import { describe, expect, it } from 'vitest';
import { cleanTopics, isUrgent, keepNudges, topicOf } from './nudge-topics';

const ALL = [
  'warn-deadline:m1:2026-12-06',
  'warn-sleep:2026-12-0',
  'warn-person:anna:2026-11-01',
  'plan-2026-12-05-q:q1',
  'decision-d1',
  'money-2026-12-05',
  'date-anna-12-06-2026-12-06-before',
  'date-anna-12-06-2026-12-06-on',
  'brief-2026-12-05',
  'review-2026-11-30',
  'focus-1',
].map((tag) => ({ tag }));
const tags = (xs: { tag: string }[]) => xs.map((x) => x.tag);

describe('topics of next-step messages', () => {
  it('knows what each one is about', () => {
    expect(ALL.map((n) => topicOf(n.tag))).toEqual(['plans', 'health', 'people', 'plans', 'plans', 'money', 'people', 'people', null, null, null]);
    expect(ALL.filter((n) => isUrgent(n.tag)).map((n) => n.tag)).toEqual(['warn-deadline:m1:2026-12-06', 'money-2026-12-05', 'date-anna-12-06-2026-12-06-on']);
  });

  it('keeps everything by default', () => {
    expect(keepNudges(ALL, { nudgeOff: [], nudgeUrgent: false })).toEqual(ALL);
    expect(keepNudges(ALL, undefined)).toEqual(ALL);
  });

  it('leaves out the topics turned off', () => {
    expect(tags(keepNudges(ALL, { nudgeOff: ['plans', 'people'], nudgeUrgent: false }))).toEqual(['warn-sleep:2026-12-0', 'money-2026-12-05', 'brief-2026-12-05', 'review-2026-11-30', 'focus-1']);
  });

  it('keeps only the urgent ones when asked, still without the topics turned off', () => {
    expect(tags(keepNudges(ALL, { nudgeOff: [], nudgeUrgent: true }))).toEqual(['warn-deadline:m1:2026-12-06', 'money-2026-12-05', 'date-anna-12-06-2026-12-06-on', 'brief-2026-12-05', 'review-2026-11-30', 'focus-1']);
    expect(tags(keepNudges(ALL, { nudgeOff: ['money'], nudgeUrgent: true }))).not.toContain('money-2026-12-05');
  });

  it('cleans the stored list: known topics only, once each, in order', () => {
    expect(cleanTopics(['people', 'nope', 'money', 'people', 3])).toEqual(['money', 'people']);
    expect(cleanTopics('money')).toEqual([]);
    expect(cleanTopics(null)).toEqual([]);
  });
});
