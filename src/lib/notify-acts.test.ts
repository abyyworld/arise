// The buttons on reminders: what a tap carries (only which thing, never its words), and how the
// service worker leaves it for the app, once.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buttonsFor, cleanAct, leaveAct, takeAct, tapped } from './notify-acts';

const SCOPE = 'https://example.com/arise/';
function fakeCaches() {
  const kept = new Map<string, Response>();
  vi.stubGlobal('caches', { open: async () => ({ put: async (k: string, r: Response) => void kept.set(k, r), match: async (k: string) => kept.get(k)?.clone(), delete: async (k: string) => kept.delete(k) }) });
  return kept;
}
afterEach(() => vi.unstubAllGlobals());

describe('buttons', () => {
  it('suit what it is about', () => {
    expect([buttonsFor('todo', 'a'), buttonsFor('deadline', 'a'), buttonsFor('deadline', 'a', true), buttonsFor('deadline', ''), buttonsFor('event', 'a')]).toEqual(['todo', 'deadline', 'deadline-day', 'event', 'event']);
  });
  it('only known taps count', () => {
    expect(tapped('done', { act: { kind: 'todo', ref: 'a' } })).toEqual({ kind: 'todo', act: 'done', ref: 'a' });
    expect(tapped('', { act: { kind: 'deadline', ref: 'own:a' } })).toEqual({ kind: 'deadline', act: 'tap', ref: 'own:a' });
    for (const d of [undefined, { date: '2027-05-05' }, { act: { kind: 'all', ref: 'a' } }, { act: { kind: 'todo' } }]) expect(tapped('done', d)).toBeNull();
    expect(cleanAct({ kind: 'todo', act: 'delete', ref: 'a' })).toBeNull();
  });
});

describe('from the service worker to the app', () => {
  it('is taken once, and let go when old', async () => {
    const kept = fakeCaches();
    await leaveAct(SCOPE, { kind: 'todo', act: 'done', ref: 'a' });
    expect([...kept.keys()]).toEqual(['https://example.com/arise/tap.json']);
    expect(await takeAct(SCOPE)).toEqual({ kind: 'todo', act: 'done', ref: 'a' });
    expect(await takeAct(SCOPE)).toBeNull();
    await leaveAct(SCOPE, { kind: 'todo', act: 'done', ref: 'a' });
    expect(await takeAct(SCOPE, Date.now() + 10 * 60_000)).toBeNull();
    expect(kept.size).toBe(0);
  });
  it('is quiet without a cache', async () => expect(await takeAct(SCOPE)).toBeNull());
});
