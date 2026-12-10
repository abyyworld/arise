// A tracker's block filled from what Arise already has (lib/trackers.ts `from`): each day's number
// from the life log's events (steps, sleep, calls and messages with someone, meals written down,
// bank payments, workouts, quests done) or from the check-ins (mood). Worked out on this device
// with no AI; trackers.ts reads the events and keeps the result.
//
// Pure.

import type { Block, Filled, Source } from '../lib/trackers';
import { mealOf } from '../lib/meals';
import { categoryOf, txOf, type MoneyCats } from '../lib/money';
import { personName, personOf } from './signals';
import type { LifeEvent, LifeKind } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

// The kinds of life log event each source reads (none: it doesn't read the life log).
export const KINDS_FOR: Record<Source, LifeKind[]> = {
  steps: ['steps'],
  sleep: ['sleep'],
  calls: ['call', 'message'],
  meals: ['other'],
  spend: ['purchase'],
  workouts: ['workout'],
  quests: ['quest'],
  mood: [],
};

const plainName = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim();

// Is this call or message with `who` (as the Player wrote them: "Mum", "Sarah")? By the whole
// name or its first word, the way people keep contacts ("Mum", "Sarah Jones").
export function isWith(e: LifeEvent, who: string): boolean {
  const key = personOf(e);
  if (!key) return false;
  const want = plainName(who);
  if (!want) return false;
  const name = plainName(personName(e) || key);
  return name === want || name.split(/[\s@.]+/)[0] === want || key === want;
}

// Each day's number for a block from these events. `cats`: their own money categories.
export function fillFrom(b: Pick<Block, 'from' | 'who' | 'cat'>, events: readonly LifeEvent[], cats: MoneyCats = {}): Filled {
  const out: Filled = {};
  const add = (d: string, n: number) => (out[d] = r2((out[d] || 0) + n));
  switch (b.from) {
    case 'steps': {
      // A day's steps from each source (Health, an Android phone) once: the biggest of them.
      const by: Record<string, Record<string, number>> = {};
      for (const e of events) {
        if (e.kind !== 'steps' || typeof e.value !== 'number' || !(e.value > 0)) continue;
        const d = dayKey(e.at);
        const s = (by[d] ||= {});
        s[e.source] = (s[e.source] || 0) + e.value;
      }
      for (const [d, s] of Object.entries(by)) out[d] = Math.round(Math.max(...Object.values(s)));
      return out;
    }
    case 'sleep':
      // Hours asleep, on the day they woke up (naps count too).
      for (const e of events) if (e.kind === 'sleep' && e.end && e.end > e.at && e.end - e.at < 20 * 3_600_000) add(dayKey(e.end), Math.round((e.end - e.at) / 360_000) / 10);
      return out;
    case 'calls':
      for (const e of events) if ((e.kind === 'call' || e.kind === 'message') && b.who && isWith(e, b.who)) add(dayKey(e.at), 1);
      return out;
    case 'meals':
      for (const e of events) if (mealOf(e)) add(dayKey(e.at), 1);
      return out;
    case 'spend':
      for (const e of events) {
        const tx = txOf(e);
        if (!tx || tx.amount >= 0) continue;
        if (b.cat && categoryOf(tx.key, cats) !== b.cat) continue;
        add(dayKey(tx.at), -tx.amount);
      }
      return out;
    case 'workouts':
      for (const e of events) if (e.kind === 'workout') add(dayKey(e.at), 1);
      return out;
    case 'quests':
      for (const e of events) if (e.kind === 'quest' && e.source === 'arise') add(dayKey(e.at), 1);
      return out;
    default:
      return out;
  }
}

// Mood from the check-ins (1 to 5), a day each.
export function moodDays(logs: Record<string, { m?: number | null }>): Filled {
  const out: Filled = {};
  for (const [d, l] of Object.entries(logs)) if (typeof l?.m === 'number' && l.m >= 1 && l.m <= 5) out[d] = l.m;
  return out;
}
