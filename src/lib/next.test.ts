import { describe, expect, it } from 'vitest';
import { headline, marksFor, nextList, sizeOf } from './next';
import type { Need } from './needs';
import type { Todo } from './todos';

const need = (id: string, score: number, title: string, kind: Need['kind'] = 'reply', ref = id): Need => ({ id, kind, title, why: 'why', score, drop: `need:${id}`, ref });
const todo = (id: string, title: string, more: Partial<Todo> = {}): Todo => ({ id, title, created: 1, at: 1, ...more });
const base = { now: '09:00', needs: [], quests: [], todos: [] };

describe('the next thing', () => {
  it('puts what is urgent first, then today, then what can wait', () => {
    const out = nextList({
      ...base,
      needs: [need('r', 70, 'Reply to Anna'), need('l', 35, 'Ring the bank', 'loose')],
      workout: { id: 'a', title: 'Legs', why: '' },
      quests: [{ id: 'q', title: 'Read', why: '' }],
      todos: [todo('t', 'Post it'), todo('b', 'Passport', { big: true }), todo('late', 'Dentist', { day: '2026-12-13', time: '16:30' })],
    });
    expect(out.map((n) => n.title)).toEqual(['Reply to Anna', 'Legs', 'Passport', 'Post it', 'Read', 'Dentist', 'Ring the bank']);
  });

  it('says each thing once: a late to-do that also needs them, and the same words twice', () => {
    const out = nextList({ ...base, needs: [need('todo:t:2026-12-12', 66, 'Post it', 'todo', 't')], quests: [{ id: 'q', title: 'post it.', why: '' }], todos: [todo('t', 'Post it, please')] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: 'todo', ref: 't' });
  });

  it('a workout under way leads, and what was put off goes last', () => {
    const out = nextList({ ...base, resume: { title: 'Legs', why: '1 of 9 sets done' }, todos: [todo('a', 'One'), todo('b', 'Two')], later: new Set(['todo:a']) });
    expect(out.map((n) => n.title)).toEqual(['Legs', 'Two', 'One']);
  });

  it('makes a headline that ends well and never runs on', () => {
    expect(headline('Call mum')).toBe('Call mum.');
    expect(headline('Ready?')).toBe('Ready?');
    const long = headline('word '.repeat(40));
    expect(long.length).toBeLessThanOrEqual(72);
    expect(long.endsWith('…')).toBe(true);
    expect(sizeOf('Call mum.')).toBe('big');
  });
});

describe('the hours on the ridge', () => {
  const at = { now: 8, from: 5, to: 24, room: 3, tight: 1 };
  it('keeps words where there is room, and only the time where there is not', () => {
    const out = marksFor([{ hour: 10, title: 'a' }, { hour: 11.5, title: 'b' }, { hour: 19, title: 'c' }], at);
    expect(out.map((m) => [m.title, m.words])).toEqual([['a', true], ['c', true]]);
  });
  it('leaves out what is over, and what would run off the edge', () => {
    expect(marksFor([{ hour: 7, title: 'past' }, { hour: 23.8, title: 'late' }], at)).toEqual([]);
    expect(marksFor([{ hour: 22, title: 'x' }], at)[0].words).toBe(false);
  });
});
