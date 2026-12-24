// Money owed and groceries (lib/everyday.ts), and the box on Today that works out what you wrote
// (lib/capture.ts).

import { describe, expect, it } from 'vitest';
import * as E from './everyday';
import { classify, asKind, findWhen } from './capture';

const T = 1_700_000_000_000;

describe('money owed', () => {
  it('keeps only what makes sense, and a deletion as a tombstone', () => {
    expect(E.cleanDebt({ id: 'a', who: ' Sam ', amount: 12.345, cur: 'GBP', dir: 'owed', at: T })).toEqual({ id: 'a', who: 'Sam', amount: 12.35, cur: 'GBP', dir: 'owed', created: T, at: T });
    expect(E.cleanDebt({ id: 'a', who: 'Sam', amount: -1, at: T })).toBeNull();
    expect(E.cleanDebt({ id: 'a', who: '', amount: 5, at: T })).toBeNull();
    expect(E.cleanDebt({ id: 'a', who: 'Sam', amount: 5, cur: 'pounds', dir: 'x', due: '2026-13-01', at: T })).toEqual({ id: 'a', who: 'Sam', amount: 5, cur: 'GBP', dir: 'owed', created: T, at: T });
    expect(E.cleanDebt({ id: 'a', gone: true, at: T })?.gone).toBe(true);
  });

  it('adds up who owes whom per person and currency, settled ones left out', () => {
    const d = E.cleanDebts(
      {
        a: { id: 'a', who: 'Sam', amount: 20, cur: 'GBP', dir: 'owed', at: T },
        b: { id: 'b', who: 'sam', amount: 5, cur: 'GBP', dir: 'owe', at: T + 1, due: '2026-12-01' },
        c: { id: 'c', who: 'Ali', amount: 100000, cur: 'UZS', dir: 'owe', at: T },
        d: { id: 'd', who: 'Ali', amount: 50, cur: 'UZS', dir: 'owe', at: T, settled: T + 5 },
      },
      T,
    );
    const b = E.balances(d);
    expect(b.map((x) => [x.who, x.net, x.cur])).toEqual([
      ['Sam', 15, 'GBP'],
      ['Ali', -100000, 'UZS'],
    ]);
    expect(E.balanceText(b[0])).toBe('Sam owes you £15');
    expect(E.balanceText(b[1])).toBe('You owe Ali 100,000 UZS');
    expect(E.totals(d)).toEqual([
      { cur: 'GBP', owed: 15, owe: 0 },
      { cur: 'UZS', owed: 0, owe: 100000 },
    ]);
    expect(E.money(12.5, 'GBP')).toBe('£12.50');
    expect(E.everydayText(d, {}, '2026-12-02')).toContain('Sam owes the Player £15 (was due 2026-12-01)');
  });

  it('merges per item: the later change wins, and a deletion stays deleted', () => {
    const a = E.cleanDebts({ x: { id: 'x', who: 'Sam', amount: 5, at: T } }, T);
    const b = E.cleanDebts({ x: { id: 'x', gone: true, at: T + 10 }, y: { id: 'y', who: 'Jo', amount: 3, at: T } }, T);
    const m = E.mergeDebts(a, b, T);
    expect(m.x.gone).toBe(true);
    expect(m.y.who).toBe('Jo');
    expect(E.mergeDebts(b, a, T).x.gone).toBe(true);
  });

  it('drops old tombstones, long-settled debts and long-bought groceries', () => {
    const later = T + 500 * 86_400_000;
    expect(E.cleanDebts({ x: { id: 'x', gone: true, at: T }, y: { id: 'y', who: 'Jo', amount: 3, at: T, settled: T } }, later)).toEqual({});
    expect(E.cleanGroceries({ m: { id: 'm', name: 'Milk', at: T, got: T } }, T + 40 * 86_400_000)).toEqual({});
  });

  it('picks a first currency from the device region', () => {
    expect(E.currencyFor('en-GB')).toBe('GBP');
    expect(E.currencyFor('uz-UZ')).toBe('UZS');
    expect(E.currencyFor('de-DE')).toBe('EUR');
    expect(E.currencyFor('en')).toBe('GBP');
  });
});

describe('the box on Today', () => {
  // A Tuesday, 10:00.
  const now = new Date(2026, 10, 24, 10, 0);

  it('finds a day and a time and takes them out of the words', () => {
    expect(findWhen('call mum tomorrow at 5', now)).toEqual({ day: '2026-11-25', time: '17:00', rest: 'call mum' });
    expect(findWhen('dentist on friday 9:30am', now)).toEqual({ day: '2026-11-27', time: '09:30', rest: 'dentist' });
    expect(findWhen('pay rent by 1 dec', now)).toEqual({ day: '2026-12-01', rest: 'pay rent' });
    expect(findWhen('gym at 7am', now)).toEqual({ day: '2026-11-25', time: '07:00', rest: 'gym' }); // 7am has gone today
    expect(findWhen('submit essay 2026-12-03', now).day).toBe('2026-12-03');
    expect(findWhen('just a thought', now)).toEqual({ rest: 'just a thought' });
  });

  it('works out a to-do, groceries, money owed, a question or a note', () => {
    expect(classify('Call mum tomorrow at 5', now)).toMatchObject({ kind: 'todo', title: 'Call mum', day: '2026-11-25', time: '17:00' });
    expect(classify('remind me to book the flights', now)).toMatchObject({ kind: 'todo', title: 'Book the flights' });
    expect(classify('buy milk, 2 bread and eggs', now)).toMatchObject({ kind: 'grocery', items: [{ name: 'milk' }, { name: 'bread', qty: '2' }, { name: 'eggs' }] });
    expect(classify('add oat milk to the shopping list', now)).toMatchObject({ kind: 'grocery', items: [{ name: 'oat milk' }] });
    expect(classify('Sam owes me £12.50 for lunch', now)).toMatchObject({ kind: 'debt', who: 'Sam', amount: 12.5, cur: 'GBP', dir: 'owed', what: 'lunch' });
    expect(classify('I owe Ali 50k sum by friday', now)).toMatchObject({ kind: 'debt', who: 'Ali', amount: 50000, cur: 'UZS', dir: 'owe', day: '2026-11-27' });
    expect(classify('Sam owes me 12.50 for lunch by friday', now)).toMatchObject({ kind: 'debt', who: 'Sam', amount: 12.5, what: 'lunch', day: '2026-11-27' });
    expect(findWhen('gym at 6.30pm', now)).toEqual({ day: '2026-11-24', time: '18:30', rest: 'gym' });
    expect(classify('I borrowed 20 dollars from jo', now)).toMatchObject({ kind: 'debt', who: 'Jo', amount: 20, cur: 'USD', dir: 'owe' });
    expect(classify('Jo lent me 15', now)).toMatchObject({ kind: 'debt', who: 'Jo', amount: 15, dir: 'owe' });
    expect(classify('how did I sleep this week?', now).kind).toBe('question');
    expect(classify('what should I focus on today', now).kind).toBe('question');
    expect(classify('Had a lovely walk by the river with Sam', now).kind).toBe('note');
  });

  it('works out a meal: "had X for lunch", "ate X", "breakfast: X"', () => {
    const two = new Date(2026, 10, 24, 14, 0);
    expect(classify('had porridge with banana for breakfast', two)).toMatchObject({ kind: 'meal', meal: 'breakfast', food: 'porridge with banana', guess: { kcal: 360, protein: 11 } });
    expect(classify('ate a chicken burrito', two)).toMatchObject({ kind: 'meal', meal: 'lunch', food: 'a chicken burrito', guess: { kcal: 650 } });
    expect(classify('Breakfast: 2 eggs and toast', two)).toMatchObject({ kind: 'meal', meal: 'breakfast', food: '2 eggs and toast' });
    expect(classify('Lunch - plov', two)).toMatchObject({ kind: 'meal', meal: 'lunch', food: 'plov' });
    expect(classify('had pie for tea', two)).toMatchObject({ kind: 'meal', meal: 'dinner', food: 'pie' });
    expect(classify('just had 2 eggs', two)).toMatchObject({ kind: 'meal', meal: 'lunch', food: '2 eggs' });
    // A time earlier today is when it was eaten.
    const sushi = classify('had sushi at 1pm', two);
    expect(sushi).toMatchObject({ kind: 'meal', meal: 'lunch', food: 'sushi', at: new Date(2026, 10, 24, 13, 0).getTime() });
    // Eaten, even when Arise doesn't know the food: no guess, and it says so.
    expect(classify('ate something weird', two)).toMatchObject({ kind: 'meal', food: 'something weird', guess: { items: [], unsure: ['something weird'] } });
    // "had" with things that aren't food, doing something about food, another day, or a question.
    expect(classify('had a call with Sam', two).kind).toBe('note');
    expect(classify('Had lunch', two).kind).toBe('note');
    expect(classify('book a table for dinner', two).kind).toBe('todo');
    expect(classify('Call mum for dinner', two).kind).toBe('todo');
    expect(classify('cook pasta for dinner', two).kind).not.toBe('meal');
    expect(classify('pizza for dinner tomorrow', two).kind).toBe('todo');
    expect(classify('what should I have for dinner?', two).kind).toBe('question');
    expect(classify('buy chicken for dinner', two).kind).toBe('grocery');
    expect(classify('Sam owes me 12 for lunch', two).kind).toBe('debt');
  });

  it('can save any words as a meal when picked', () => {
    const c = asKind(classify('porridge and a banana', now), 'meal', now);
    expect(c).toMatchObject({ kind: 'meal', meal: 'breakfast', food: 'porridge and a banana', guess: { kcal: 360 } });
    expect(asKind(classify('Had lunch', now), 'meal', now)).toMatchObject({ kind: 'meal', food: 'lunch' });
  });

  it('reads money lent to someone whose name starts like a month', () => {
    const maya = { kind: 'debt', who: 'Maya', amount: 15, dir: 'owed', what: 'the cab' };
    for (const words of ['lent maya 15 for the cab', 'lent maya £15 for the cab', 'I lent Maya 15 for the cab', "I've lent maya 15 for the cab"]) {
      const c = classify(words, now);
      expect(c, words).toMatchObject(maya);
      expect(c.day, words).toBeUndefined();
    }
    expect(classify('i owe marcus 20', now)).toMatchObject({ kind: 'debt', who: 'Marcus', amount: 20, dir: 'owe' });
    expect(classify('borrowed 10 from julia', now)).toMatchObject({ kind: 'debt', who: 'Julia', amount: 10, dir: 'owe' });
    // A name that is a month: the money comes first.
    expect(classify('lent jan 15 for the cab', now)).toMatchObject({ kind: 'debt', who: 'Jan', amount: 15, what: 'the cab' });
    // Real dates still count, short or in full.
    expect(classify('lent maya 15 for the cab by 3 december', now)).toMatchObject({ ...maya, day: '2026-12-03' });
    expect(findWhen('dentist on dec 3', now).day).toBe('2026-12-03');
    expect(findWhen('dentist 3 sept', now).day).toBe('2027-09-03');
    expect(findWhen('text maya 15 photos', now).day).toBeUndefined();
    // "lent" about something else isn't money.
    expect(classify('lent maya my bike', now).kind).toBe('note');
  });

  it('leaves "due" and its comma out of what the money was for', () => {
    const maya = { kind: 'debt', who: 'Maya', amount: 15, what: 'the cab', day: '2026-11-24' };
    for (const words of ['maya owes me £15 for the cab, due today', 'maya owes me £15 for the cab due today', 'maya owes me £15 for the cab, today', 'maya owes me £15 due today for the cab'])
      expect(classify(words, now), words).toMatchObject(maya);
    expect(classify('maya owes me £15, due friday', now)).toMatchObject({ kind: 'debt', who: 'Maya', amount: 15, day: '2026-11-27' });
    expect(classify('maya owes me £15, due friday', now).what).toBeUndefined();
    // Picked by hand, it keeps the day too.
    expect(asKind({ kind: 'note', text: 'maya owes me £15 for the cab, due today' }, 'debt', now)).toMatchObject(maya);
    // With no day, the words stay as they were written.
    expect(classify('maya owes me £15 for the amount due', now)).toMatchObject({ what: 'the amount due' });
  });

  it('can be turned into another kind', () => {
    const c = classify('milk tomorrow', now);
    expect(c.kind).toBe('todo');
    expect(asKind(c, 'grocery', now)).toMatchObject({ kind: 'grocery', items: [{ name: 'milk tomorrow' }] });
    expect(asKind(c, 'note', now)).toEqual({ kind: 'note', text: 'milk tomorrow' });
    expect(asKind(classify('Had lunch', now), 'todo', now)).toMatchObject({ kind: 'todo', title: 'Had lunch' });
  });
});

describe('part paid and due later', () => {
  it('keeps what is still owed after part of it came back, and folds far-off days', () => {
    const d = E.cleanDebts({ a: { id: 'a', who: 'Sam', amount: 20, cur: 'GBP', dir: 'owed', paid: 7.5, due: '2026-12-10', at: T } }, T);
    expect(E.leftOf(d.a)).toBe(12.5);
    const b = E.balances(d);
    expect(E.balanceText(b[0])).toBe('Sam owes you £12.50');
    expect(E.later(b[0], '2026-11-25')).toBe(true);
    expect(E.later(b[0], '2026-12-07')).toBe(false); // 3 days before
    // Nonsense paid amounts are dropped.
    expect(E.cleanDebt({ id: 'a', who: 'Sam', amount: 20, paid: 25, at: T })!.paid).toBeUndefined();
  });
});
