// What each next-step message is about, so the Player can turn topics off and keep only the
// urgent ones ("Only when it matters"). Pure. Worked out from a message's tag, which says where it
// came from (lib/ahead.ts, lib/people.ts, src/needs.ts). The morning brief, the weekly review and
// the end of a focus block have their own switches, so they always stay.

export type Topic = 'money' | 'people' | 'plans' | 'health';

export const TOPICS: readonly { key: Topic; label: string; hint: string }[] = [
  { key: 'money', label: 'Money', hint: 'Money you owe, on the day it is due' },
  { key: 'people', label: 'People', hint: 'Birthdays and dates, someone gone quiet' },
  { key: 'plans', label: 'Plans', hint: 'Your next step, deadlines, decisions to check back on' },
  { key: 'health', label: 'Health', hint: 'Sleep sliding' },
];
const KEYS = TOPICS.map((t) => t.key);

export interface TopicRules {
  nudgeOff: readonly Topic[]; // topics turned off
  nudgeUrgent: boolean; // only the urgent ones
}

export function topicOf(tag: string): Topic | null {
  if (tag.startsWith('money-')) return 'money';
  if (tag.startsWith('date-') || tag.startsWith('warn-person:')) return 'people';
  if (tag.startsWith('warn-sleep:')) return 'health';
  if (tag.startsWith('warn-') || tag.startsWith('plan-') || tag.startsWith('decision-')) return 'plans';
  return null;
}

// Urgent: a deadline coming up, money due, a person's date on the day itself.
export function isUrgent(tag: string): boolean {
  return tag.startsWith('warn-deadline:') || tag.startsWith('money-') || (tag.startsWith('date-') && tag.endsWith('-on'));
}

// The messages to keep under these rules.
export function keepNudges<T extends { tag?: string }>(list: readonly T[], rules: Partial<TopicRules> | null | undefined): T[] {
  const off = new Set(rules?.nudgeOff || []);
  const urgentOnly = !!rules?.nudgeUrgent;
  return list.filter((n) => {
    const tag = typeof n?.tag === 'string' ? n.tag : '';
    const topic = topicOf(tag);
    if (!topic) return true;
    if (off.has(topic)) return false;
    return !urgentOnly || isUrgent(tag);
  });
}

// For the settings: known topics only, each once, in a fixed order.
export function cleanTopics(raw: unknown): Topic[] {
  if (!Array.isArray(raw)) return [];
  return KEYS.filter((k) => raw.includes(k));
}
