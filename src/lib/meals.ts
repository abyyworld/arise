// Meals in the life log: what someone wrote they ate, with a rough guess of its calories and
// protein (lib/food.ts), made on the device. A meal is an event of its own kind 'other' with
// meta.meal, so an older Arise keeps it as it is ("Lunch: chicken burrito") and nothing is lost.
//
// Pure: making a meal's event, reading one back, adding up days, and the coach's few lines.

import { guessFood, type Guess } from './food';
import type { LifeEvent, LifeTier } from '../life/types';

export type MealTime = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEAL_TIMES: readonly MealTime[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const MEAL_NAMES: Record<MealTime, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

// What people eat is everyday, like a workout (tier 2): the private AI or the AI on the device.
export const MEAL_TIER: LifeTier = 2;

// The meal for the time of day, when the words don't say.
export function mealAt(t: number | Date): MealTime {
  const h = new Date(t).getHours();
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 15) return 'lunch';
  if (h >= 17 && h < 22) return 'dinner';
  return 'snack';
}

export interface Meal {
  id: string;
  at: number;
  meal: MealTime;
  food: string; // what they wrote they ate
  kcal: number; // 0 when nothing was known
  protein: number;
  known: boolean; // something in it was in the food table
  unsure: string[]; // the words it didn't know
}

const line = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const newMealId = (now = Date.now()) => `manual:meal-${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// The life log event for a meal. `guess` is worked out from the words when not given.
export function mealEvent({ food, meal, at, id = newMealId(at), guess = guessFood(food) }: { food: string; meal?: MealTime; at: number; id?: string; guess?: Guess }): LifeEvent {
  const what = line(food, 200) || 'Something';
  const when = meal && MEAL_TIMES.includes(meal) ? meal : mealAt(at);
  const known = guess.items.length > 0;
  const meta: Record<string, string | number | boolean> = { meal: when, food: what };
  if (known) {
    meta.kcal = guess.kcal;
    meta.protein = guess.protein;
  }
  if (guess.unsure.length) meta.unsure = line(guess.unsure.join(', '), 300);
  const e: LifeEvent = { id, source: 'manual', kind: 'other', at, title: `${MEAL_NAMES[when]}: ${what}`, tier: MEAL_TIER, meta };
  if (known) {
    e.value = guess.kcal;
    e.unit = 'kcal';
  }
  return e;
}

const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : 0);

// A meal from a life log event, or null when it isn't one.
export function mealOf(e: LifeEvent): Meal | null {
  const m = e.meta;
  if (e.kind !== 'other' || !m || typeof m.meal !== 'string' || !MEAL_TIMES.includes(m.meal as MealTime)) return null;
  const food = typeof m.food === 'string' && m.food ? m.food : e.title.replace(/^[^:]*:\s*/, '');
  const kcal = num(m.kcal, 20000);
  const protein = num(m.protein, 2000);
  const known = typeof m.kcal === 'number';
  const unsure = typeof m.unsure === 'string' && m.unsure ? m.unsure.split(', ').filter(Boolean) : [];
  return { id: e.id, at: e.at, meal: m.meal as MealTime, food, kcal, protein, known, unsure };
}

export const isMeal = (e: LifeEvent) => mealOf(e) != null;

export interface MealDay {
  day: string;
  meals: number;
  kcal: number;
  protein: number;
  unsure: number; // meals with something it didn't know: the totals are lower than real
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Each day with meals, oldest first.
export function mealDays(meals: readonly Meal[], key: (t: number) => string = dayOf): MealDay[] {
  const by = new Map<string, MealDay>();
  for (const m of meals) {
    const k = key(m.at);
    const d = by.get(k) || { day: k, meals: 0, kcal: 0, protein: 0, unsure: 0 };
    d.meals++;
    d.kcal += m.kcal;
    d.protein += m.protein;
    if (!m.known || m.unsure.length) d.unsure++;
    by.set(k, d);
  }
  return [...by.values()].sort((a, b) => a.day.localeCompare(b.day));
}

// The totals of some meals, in words: "about 1,850 kcal and 92 g protein".
export function totalText(meals: readonly Meal[]): string {
  if (!meals.some((m) => m.known)) return '';
  const kcal = Math.round(meals.reduce((n, m) => n + m.kcal, 0) / 10) * 10;
  const protein = Math.round(meals.reduce((n, m) => n + m.protein, 0));
  return `about ${kcal.toLocaleString('en-GB')} kcal and ${protein} g protein`;
}

const HEAD = '## Meals they wrote down (rough guesses from a food table on the device, not measured)';
const NOTE = 'Days with nothing written are unknown, not days without food. Totals can be low when Arise did not know a food.';

// For the coach: the last 7 days' totals, only for an AI that may read tier 2. `days`: from
// mealDays, any range (the last 7 up to `today` are used).
export function mealsText(days: readonly MealDay[], cap: number, compact = false, today = days.at(-1)?.day || ''): { text: string; tier: LifeTier } {
  if (cap < MEAL_TIER || !today) return { text: '', tier: 1 };
  const from = (() => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - 6);
    return dayOf(d.getTime());
  })();
  const week = days.filter((d) => d.day >= from && d.day <= today);
  if (!week.length) return { text: '', tier: 1 };
  const round = (n: number) => (Math.round(n / 10) * 10).toLocaleString('en-GB');
  if (compact) {
    const kcal = week.reduce((n, d) => n + d.kcal, 0) / week.length;
    const protein = week.reduce((n, d) => n + d.protein, 0) / week.length;
    return { text: `${HEAD}\nOn the ${week.length} day${week.length === 1 ? '' : 's'} with meals written in the last week: about ${round(kcal)} kcal and ${Math.round(protein)} g protein a day.`, tier: MEAL_TIER };
  }
  const lines = week.map((d) => `- ${d.day}: about ${round(d.kcal)} kcal, ${Math.round(d.protein)} g protein (${d.meals} meal${d.meals === 1 ? '' : 's'}${d.unsure ? `, ${d.unsure} not fully known` : ''})`);
  return { text: [HEAD, NOTE, ...lines].join('\n'), tier: MEAL_TIER };
}
