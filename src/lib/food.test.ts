// The food table and its rough guesses: portions, how many, dishes, and "not sure".

import { describe, expect, it } from 'vitest';
import { allFood, FOODS, guessFood, guessText } from './food';

const names = (t: string) => guessFood(t).items.map((i) => `${i.food.name} x${i.count}`);

describe('the food table', () => {
  it('has about 150 everyday foods, each with a portion and sensible numbers', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(150);
    for (const f of FOODS) {
      expect(f.names.length).toBeGreaterThan(0);
      expect(f.portion).toBeTruthy();
      expect(f.g).toBeGreaterThan(0);
      expect(f.kcal).toBeGreaterThanOrEqual(0);
      expect(f.kcal).toBeLessThan(1500);
      expect(f.protein).toBeGreaterThanOrEqual(0);
      // Protein has 4 kcal a gram: never more than the whole.
      expect(f.protein * 4).toBeLessThanOrEqual(f.kcal + 1);
      expect(f.n).toBeGreaterThan(0);
    }
  });

  it('never has one name for two foods', () => {
    const seen = new Map<string, string>();
    for (const f of FOODS)
      for (const n of f.names) {
        expect(seen.get(n), n).toBeUndefined();
        seen.set(n, f.name);
      }
  });

  it('knows UK and Central Asian everyday food', () => {
    for (const t of ['plov', 'lagman', 'samsa', 'non', 'manti', 'shashlik', 'beans on toast', 'jacket potato', 'full english', 'kefir', 'chuchvara', 'shurpa'])
      expect(guessFood(t).items.length, t).toBeGreaterThan(0);
  });
});

describe('a guess from the words', () => {
  it('adds up the foods in a meal', () => {
    expect(guessFood('porridge with banana')).toMatchObject({ kcal: 360, protein: 11, unsure: [] });
    expect(names('porridge with banana')).toEqual(['porridge x1', 'banana x1']);
    expect(guessFood('2 eggs and toast')).toMatchObject({ kcal: 250, protein: 17 });
    expect(names('2 eggs and toast')).toEqual(['egg x2', 'toast x1']);
    expect(guessFood('beans on toast')).toMatchObject({ kcal: 260, protein: 13 });
    expect(guessFood('3 samsas and green tea')).toMatchObject({ kcal: 1200, protein: 36 });
    expect(guessFood('two weetabix with milk')).toMatchObject({ kcal: 260, protein: 13 });
  });

  it('counts a dish as a whole, with what was named in it', () => {
    expect(names('chicken burrito')).toEqual(['burrito x1']);
    expect(guessFood('chicken burrito')).toMatchObject({ kcal: 650, protein: 30 });
    expect(names('tuna sandwiches')).toEqual(['sandwich x1']);
    expect(names('beef plov')).toEqual(['plov x1']);
    // A name with a joining word in it stays one food.
    expect(names('fish and chips')).toEqual(['fish and chips x1']);
    expect(names('mac and cheese')).toEqual(['mac and cheese x1']);
    // A longer name wins over a shorter one.
    expect(names('egg fried rice')).toEqual(['fried rice x1']);
    expect(names('chicken curry with rice')).toEqual(['curry x1', 'rice x1']);
  });

  it('reads how much: numbers, half, sizes, containers, slices and grams', () => {
    expect(names('a bowl of plov')).toEqual(['plov x1']);
    expect(names('half a pizza')).toEqual(['pizza x0.5']);
    expect(names('2 slices of pizza')).toEqual(['pizza x0.5']);
    expect(names('a slice of toast')).toEqual(['toast x1']);
    expect(names('a big bowl of lagman')).toEqual(['lagman x1.5']);
    expect(guessFood('a big bowl of lagman')).toMatchObject({ kcal: 830, protein: 38 });
    expect(names('200g chicken breast')).toEqual(['chicken x1.33']);
    expect(guessFood('200g chicken breast')).toMatchObject({ kcal: 330, protein: 61 });
    expect(names('a couple of digestives')).toEqual(['biscuit x2']);
    // Some foods come several at a time when no number is given.
    expect(names('manti')).toEqual(['manti x5']);
    expect(names('6 manti')).toEqual(['manti x6']);
    // A big number with no unit isn't how many.
    expect(names('500 chicken nuggets')).toEqual(['nugget x6']);
  });

  it("keeps what it doesn't know apart, as not sure", () => {
    const g = guessFood('xyz stuff and an apple');
    expect(g.unsure).toEqual(['xyz stuff']);
    expect(names('xyz stuff and an apple')).toEqual(['apple x1']);
    expect(allFood(g)).toBe(false);
    const none = guessFood('a call with Sam');
    expect(none.items).toEqual([]);
    expect(none.kcal).toBe(0);
    expect(allFood(none)).toBe(false);
    expect(allFood(guessFood('2 eggs and toast'))).toBe(true);
    // Words around a food it knows are how it was made, not another food.
    expect(guessFood('spicy homemade lentil soup').unsure).toEqual([]);
  });

  it('says the guess as "about"', () => {
    expect(guessText({ kcal: 1850, protein: 92 })).toBe('about 1,850 kcal and 92 g protein');
    expect(guessText({ kcal: 0, protein: 0 }, false)).toBe('');
  });
});
