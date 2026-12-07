// Meals (lib/meals.ts), kept ready: the meals in the life log over the last 8 days, read on this
// device a little after the app opens and after the log changes, and kept in memory only. Today's
// card shows today's (meals-ui.js), and the coach gets each day's rough totals for the last 7 days,
// only an AI that may read everyday activity (tier 2, like workouts).

import * as AI from '../ai.js';
import * as S from '../store';
import * as M from '../lib/meals';
import * as L from './log';
import { hasLifeStore } from './store-port';

const DAY = 86_400_000;

interface Kept {
  at: number;
  meals: M.Meal[];
}

let cache: Kept | null = null;
let running: Promise<Kept | null> | null = null;
let gen = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;
const listeners = new Set<() => void>();

const logHere = () => hasLifeStore() && L.hasLifeDB();

// The meals from `from` on, oldest first.
export async function readMeals(from: number, to = Date.now() + DAY): Promise<M.Meal[]> {
  if (!logHere()) return [];
  const events = await L.eventsBetween(from, to, { sources: ['manual'], kinds: ['other'], limit: 5000 });
  return events
    .map(M.mealOf)
    .filter((m): m is M.Meal => !!m)
    .sort((a, b) => a.at - b.at);
}

const since = () => S.parseKey(S.addDays(S.todayKey(), -7)).getTime();

function work(): Promise<Kept | null> {
  if (running) return running;
  const g = gen;
  const p: Promise<Kept | null> = (async () => {
    let meals: M.Meal[] = [];
    try {
      meals = await readMeals(since());
    } catch {
      meals = [];
    }
    if (g !== gen) return null;
    cache = { at: Date.now(), meals };
    for (const fn of listeners) {
      try {
        fn();
      } catch {}
    }
    return cache;
  })().finally(() => {
    if (running === p) running = null;
  });
  running = p;
  return p;
}

// Read again now (after a meal is added or taken away here).
export const refreshMeals = () => {
  gen++;
  running = null;
  return work();
};

// The meals as read last, or null before the first read.
export const peekMeals = () => cache?.meals ?? null;

// Today's meals, as read last.
export function todaysMeals(): M.Meal[] {
  const from = S.parseKey(S.todayKey()).getTime();
  return (cache?.meals || []).filter((m) => m.at >= from && m.at < from + DAY + 3_600_000);
}

// Called after each read.
export function onMeals(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function forgetMeals() {
  gen++;
  cache = null;
  running = null;
  clearTimeout(timer);
}

function later(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (running) later(1000);
    else work().catch(() => {});
  }, ms);
}

// For the coach: each day's totals over the last 7 days, only for an AI that may read tier 2.
export function contextFor(cap: number, compact = false) {
  if (cap < M.MEAL_TIER) return { text: '', tier: 1 as const };
  if (started && !cache) later(0);
  return M.mealsText(M.mealDays(cache?.meals || [], (t) => S.keyOf(new Date(t))), cap, compact, S.todayKey());
}

export function initMeals({ delay = 3000 }: { delay?: number } = {}) {
  if (started) return;
  started = true;
  AI.useMore('meals', (cap: number, compact: boolean) => contextFor(cap, compact));
  L.onChange(() => later(2000));
  L.onClearing(forgetMeals);
  S.onReset(forgetMeals);
  if (delay >= 0) later(delay);
}
