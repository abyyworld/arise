// Meals in the life log: the event, reading it back (also after the life log cleans it), each day's
// totals, and what the coach may read.

import { describe, expect, it } from 'vitest';
import { cleanLifeEvent } from './validate';
import { isMeal, mealAt, mealDays, mealEvent, mealOf, mealsText, totalText } from './meals';

const at = (d: number, h: number) => new Date(2026, 10, d, h, 0).getTime();

describe('a meal', () => {
  it('is an everyday event in the life log, kept as it is by the life log', () => {
    const e = mealEvent({ food: 'porridge with banana', meal: 'breakfast', at: at(24, 8), id: 'manual:meal-1' });
    expect(e).toMatchObject({ id: 'manual:meal-1', source: 'manual', kind: 'other', title: 'Breakfast: porridge with banana', tier: 2, value: 360, unit: 'kcal' });
    expect(e.meta).toEqual({ meal: 'breakfast', food: 'porridge with banana', kcal: 360, protein: 11 });
    const clean = cleanLifeEvent(JSON.parse(JSON.stringify(e)));
    expect(clean).toEqual(e);
    expect(mealOf(clean!)).toEqual({ id: 'manual:meal-1', at: at(24, 8), meal: 'breakfast', food: 'porridge with banana', kcal: 360, protein: 11, known: true, unsure: [] });
    expect(isMeal(clean!)).toBe(true);
  });

  it('keeps what it did not know, and has no guess when it knew nothing', () => {
    const some = mealOf(mealEvent({ food: 'xyz stuff and an apple', at: at(24, 13) }))!;
    expect(some).toMatchObject({ meal: 'lunch', kcal: 100, known: true, unsure: ['xyz stuff'] });
    const none = mealEvent({ food: 'something weird', at: at(24, 20) });
    expect(none.value).toBeUndefined();
    expect(none.meta).toEqual({ meal: 'dinner', food: 'something weird', unsure: 'something weird' });
    expect(mealOf(none)).toMatchObject({ meal: 'dinner', kcal: 0, protein: 0, known: false });
    expect(none.id).toMatch(/^manual:meal-/);
  });

  it('picks the meal from the time of day', () => {
    expect([7, 12, 16, 19, 23, 3].map((h) => mealAt(new Date(2026, 10, 24, h)))).toEqual(['breakfast', 'lunch', 'snack', 'dinner', 'snack', 'snack']);
  });

  it('is only a meal with a meal in its meta', () => {
    expect(mealOf({ id: 'manual:x', source: 'manual', kind: 'note', at: 1, title: 'Lunch: plov', tier: 2, meta: { meal: 'lunch' } })).toBeNull();
    expect(mealOf({ id: 'manual:x', source: 'manual', kind: 'other', at: 1, title: 'Lunch: plov', tier: 2, meta: { meal: 'elevenses' } })).toBeNull();
    expect(mealOf({ id: 'manual:x', source: 'manual', kind: 'other', at: 1, title: 'Lunch: plov', tier: 2 })).toBeNull();
    // Numbers that make no sense count as nothing.
    expect(mealOf({ id: 'manual:x', source: 'manual', kind: 'other', at: 1, title: 'Lunch: plov', tier: 2, meta: { meal: 'lunch', kcal: -5, protein: 1e9 } })).toMatchObject({ food: 'plov', kcal: 0, protein: 0 });
  });
});

describe('days and the coach', () => {
  const meals = [
    mealEvent({ food: 'porridge with banana', meal: 'breakfast', at: at(23, 8) }),
    mealEvent({ food: 'plov', meal: 'lunch', at: at(23, 13) }),
    mealEvent({ food: '2 eggs and toast', meal: 'breakfast', at: at(24, 8) }),
    mealEvent({ food: 'mystery bake', meal: 'dinner', at: at(24, 19) }),
    mealEvent({ food: 'chicken burrito', meal: 'lunch', at: at(10, 13) }),
  ].map((e) => mealOf(e)!);

  it('adds up each day, oldest first', () => {
    expect(mealDays(meals)).toEqual([
      { day: '2026-11-10', meals: 1, kcal: 650, protein: 30, unsure: 0 },
      { day: '2026-11-23', meals: 2, kcal: 1010, protein: 31, unsure: 0 },
      { day: '2026-11-24', meals: 2, kcal: 250, protein: 17, unsure: 1 },
    ]);
    expect(totalText(meals.slice(0, 2))).toBe('about 1,010 kcal and 31 g protein');
    expect(totalText([meals[3]])).toBe('');
  });

  it('gives the last 7 days only to an AI that may read everyday activity', () => {
    const days = mealDays(meals);
    expect(mealsText(days, 1, false, '2026-11-24')).toEqual({ text: '', tier: 1 });
    const full = mealsText(days, 2, false, '2026-11-24');
    expect(full.tier).toBe(2);
    expect(full.text).toContain('rough guesses');
    expect(full.text).toContain('- 2026-11-23: about 1,010 kcal, 31 g protein (2 meals)');
    expect(full.text).toContain('- 2026-11-24: about 250 kcal, 17 g protein (2 meals, 1 not fully known)');
    expect(full.text).not.toContain('2026-11-10');
    expect(mealsText(days, 3, true, '2026-11-24').text).toContain('On the 2 days with meals written in the last week: about 630 kcal and 24 g protein a day.');
    expect(mealsText(days, 3, false, '2026-12-20')).toEqual({ text: '', tier: 1 });
  });
});
