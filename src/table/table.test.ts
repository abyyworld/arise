// The parts of the table on Today that are only sums and words: what a thing is drawn as, who sits
// where, the light by the hour and the size of the title. (The painting itself needs a graphics chip.)

import { describe, expect, it } from 'vitest';
import { fitTitle, needsAir } from './fit';
import { isNight, lampOn, lightAt } from './light';
import { moved, NOWHERE, whereTo, type Way } from './settle';
import { hueOf, looksLike, OBJECT, sameSlots, seat, tableWords, type Sitter } from './objects';

describe('what a thing looks like', () => {
  it.each([
    ['Post the parcel.', OBJECT.parcel],
    ['Pack the headphones', OBJECT.headphones],
    ['Water the plants', OBJECT.plant],
    ['Football with Leo', OBJECT.ball],
    ['Take the books back', OBJECT.books],
    ['Finish my book', OBJECT.books],
    ['Read 10 pages', OBJECT.books],
    ['Email the landlord about the kitchen window', OBJECT.letter],
    ['Post the passport form', OBJECT.letter],
    ['Call the dentist', OBJECT.phone],
    ['Buy bread and pears', OBJECT.bag],
    ['Coffee with Jo', OBJECT.cup],
    ['Позвонить маме', OBJECT.phone],
    ['Купить хлеб', OBJECT.bag],
    ['Regar las plantas', OBJECT.plant],
    ['Écouteurs à réparer', OBJECT.headphones],
  ])('%s', (title, object) => expect(looksLike(title)).toBe(object));

  it.each(['Fix the gate', 'Book the train to Leeds', 'LinkedIn post about the robot demo', 'Recall the notes', 'Bring the ring', '買い物に行く', 'اتصل بأمي', ''])('a card with its own words: %s', (title) => expect(looksLike(title)).toBe(OBJECT.card));

  it('draws a reply you owe as a letter, whatever it says', () => expect(looksLike('Maya: the plant', 'reply')).toBe(OBJECT.letter));

  it('keeps the same colour for the same words', () => {
    expect(hueOf('Fix the gate')).toBe(hueOf('Fix the gate'));
    for (const t of ['', 'a', '買い物', '🙂']) expect(hueOf(t)).toBeGreaterThanOrEqual(0);
    expect(hueOf('🙂🙂🙂')).toBeLessThan(1);
  });
});

describe('who sits where', () => {
  const t = (id: string, object: number = OBJECT.card, done = false): Sitter => ({ id, object, done });

  it('puts the next one at the front and tall things at the back', () => {
    expect(seat({}, [t('a'), t('b', OBJECT.plant), t('c')], 'a')).toEqual({ front: 'a', back: 'b', side: 'c' });
  });

  it('seats four at most, open ones before done ones', () => {
    const slots = seat({}, [t('d', OBJECT.card, true), t('1'), t('2'), t('3'), t('4'), t('5')], '1');
    expect(Object.values(slots).sort()).toEqual(['1', '2', '3', '4']);
    expect(Object.values(seat({}, [t('d', OBJECT.card, true), t('1')], '1')).sort()).toEqual(['1', 'd']);
    expect(seat({}, [], null)).toEqual({});
  });

  it('leaves everyone where they were when one is ticked, and moves only when the next one has no place', () => {
    const was = seat({}, [t('a'), t('b'), t('c')], 'a');
    const now = seat(was, [t('a', OBJECT.card, true), t('b'), t('c')], 'b');
    expect(sameSlots(was, now)).toBe(true);
    const more = [t('a', OBJECT.card, true), t('b', OBJECT.card, true), t('c', OBJECT.card, true), t('x'), t('y')];
    expect(seat({ front: 'a', side: 'b', back: 'c', near: 'x' }, more, 'y')).toEqual({ front: 'y', side: 'x', back: 'a' });
  });

  it('seats three on a phone, and nobody in front of another one\'s words', () => {
    const five = [t('1'), t('2'), t('3'), t('4'), t('5')];
    expect(seat({}, five, '1', 3)).toEqual({ front: '1', side: '2', back: '3' });
    expect(seat({ front: '1', side: '2', back: '3', near: '4' }, five, '4', 3)).toEqual({ front: '4', side: '1', back: '2' });
    expect(seat({}, [t('a', OBJECT.bag), t('p', OBJECT.plant), t('c')], 'a', 3)).toEqual({ back: 'a', front: 'p', side: 'c' });
    expect(seat({}, [t('w'), t('b', OBJECT.parcel), t('p', OBJECT.plant)], 'w', 3)).toEqual({ front: 'w', back: 'p', side: 'b' });
  });

  it('brings the next one out from behind another, but leaves a tall one where it is', () => {
    const was = { front: 'a', side: 'b', back: 'c' };
    expect(seat(was, [t('a'), t('b'), t('c')], 'c')).toEqual({ front: 'c', side: 'b', back: 'a' });
    expect(seat(was, [t('a', OBJECT.card, true), t('b'), t('c', OBJECT.plant)], 'c')).toEqual(was);
    expect(seat(was, [t('a'), t('b'), t('c')], 'b')).toEqual(was);
  });

  it('gives the place of something that is gone to the next one waiting', () => {
    expect(seat({ front: 'gone', side: 'b' }, [t('b'), t('c')], 'b')).toEqual({ side: 'b', front: 'c' });
  });

  it('says it in words too', () => {
    expect(tableWords(0, 0)).toBe('A painting of a table by a window.');
    expect(tableWords(1, 2)).toBe('A painting of a table by a window. One thing is done, so it is painted in. 2 things are still only drawn in pencil.');
  });
});

describe('where the page goes once it stops', () => {
  const trip = 800;
  // Small steps with a rest after each: the page moves by `by`, stops, and goes where it's sent.
  const steps = (from: number, by: number, n = 60): number[] => {
    let y = from, way: Way = NOWHERE;
    const seen: number[] = [];
    for (let i = 0; i < n && y !== trip - from; i++) {
      y = Math.max(0, Math.min(trip, y + by));
      way = moved(way, by);
      y = whereTo(y, trip, way.gone) ?? y;
      seen.push(y);
    }
    return seen;
  };

  it('goes on the way it was moved, however short the way was', () => {
    expect(whereTo(100, trip, 100)).toBe(trip);
    expect(whereTo(40, trip, 40)).toBe(trip);
    expect(whereTo(760, trip, -40)).toBe(0);
    expect(whereTo(500, trip, -30)).toBe(0); // on, then back a little: back
    expect(whereTo(0, trip, -5)).toBeNull();
    expect(whereTo(trip, trip, 5)).toBeNull();
  });

  it.each([100, 53, 40, 10, 3])('steps of %i px get to the list and back, never undone', (by) => {
    expect(steps(0, by).at(-1)).toBe(trip);
    expect(steps(trip, -by).at(-1)).toBe(0);
    expect(steps(0, by).length).toBeLessThanOrEqual(Math.ceil(24 / by));
  });

  it('leaves a slip of the finger at the painting, and puts the list back in its place', () => {
    expect(whereTo(9, trip, 9)).toBeNull();
    expect(whereTo(trip - 9, trip, -9)).toBe(trip);
  });

  it('stops at the list when it came up from further down and ran a little past', () => {
    expect(whereTo(trip - 100, trip, -100, true)).toBe(trip);
    expect(whereTo(trip - 300, trip, -300, true)).toBe(0);
  });

  it('only turns when it is moved back by more than a tremble', () => {
    const down = moved(moved(NOWHERE, 60), -5);
    expect(down.gone).toBe(60);
    expect(moved(down, -4).gone).toBe(-9);
    expect(moved(down, 10)).toEqual({ gone: 70, back: 0 });
  });
});

describe('the light of the hour', () => {
  it('is night until 6 and from 19:42, with the lamp on', () => {
    expect([0, 5.9, 6, 12, 19.6, 19.7, 23.9].map(isNight)).toEqual([true, true, false, false, false, true, true]);
    expect([5, 12, 19.5, 23].map(lampOn)).toEqual([true, false, true, true]);
  });

  it('has a sun by day only, low on the left in the morning and on the right in the evening', () => {
    for (let h = 0; h <= 24; h += 0.25) {
      const l = lightAt(h);
      expect(l.uSunC[0] > 0, String(h)).toBe(!isNight(h));
      expect(Math.hypot(...l.uSun)).toBeCloseTo(1);
      for (const c of [...l.uSkyT, ...l.uSkyL]) expect(c >= 0 && c <= 1).toBe(true);
    }
    expect(lightAt(8).uSun[0]).toBeLessThan(0);
    expect(lightAt(17).uSun[0]).toBeGreaterThan(0);
  });
});

describe('the size of the title', () => {
  // Every letter half as wide as it is tall.
  const m = (s: string, size: number) => [...s].length * size * 0.5;
  const room = { big: 80, room: 330, tall: 152, leading: 0.92 };

  it('is as big as it can be, and smaller for more words', () => {
    expect(fitTitle('Post the parcel.', room, m)).toBe(80);
    const long = fitTitle('Email the landlord about the kitchen window.', room, m);
    expect(long).toBeLessThan(60);
    expect(long).toBeGreaterThan(30);
  });

  it('keeps words whole where it can, and still fits a line with no spaces', () => {
    expect(fitTitle('Rechtsschutzversicherung kündigen.', room, m)).toBe(27);
    expect(fitTitle('来週の水曜日までに大学の図書館へ本を返しに行ってから薬局に寄る', room, m)).toBeGreaterThanOrEqual(22);
    expect(fitTitle('a'.repeat(300), room, m)).toBe(22);
  });

  it('gives tall scripts air between the lines', () => {
    expect(needsAir('Post the parcel. Déjà vu, Łódź, Позвонить')).toBe(false);
    expect(needsAir('اتصل بأمي')).toBe(true);
    expect(needsAir('買い物')).toBe(true);
  });
});
