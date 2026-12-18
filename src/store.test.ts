// @vitest-environment jsdom
// Goals, quests, streaks and XP in the store.

import { beforeEach, describe, expect, it, vi } from 'vitest';

type Store = typeof import('./store');

async function fresh(data?: object): Promise<Store> {
  localStorage.clear();
  if (data) localStorage.setItem('pit-data-v1', JSON.stringify(data));
  vi.resetModules();
  return import('./store');
}

const session = (id: string, date: string) => ({ id, workout: 'a', date, started: 1, finished: 2, easy: false, items: [{ ex: 'band_row', setup: '', sets: [{ r: 10, done: true }] }] });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 8, 12)); // Thursday 8 October 2026
});

describe('moving older data onto goals', () => {
  it('turns existing workouts into a fitness goal that uses the workout plan', async () => {
    const S = await fresh({ sessions: [session('s1', '2026-10-01')], profile: { goal: 'V-taper', why: 'confidence', deadline: '1 year', onboarded: true } });
    expect(S.state.goals).toHaveLength(1);
    expect(S.state.goals[0]).toMatchObject({ id: 'fitness', title: 'V-taper', category: 'fitness', why: 'confidence', by: '1 year', workouts: true, created: '2026-10-01' });
    expect(S.workoutsOn()).toBe(true);
  });

  it('leaves a new device without goals, and a deleted fitness goal deleted', async () => {
    expect((await fresh()).state.goals).toEqual([]);
    const S = await fresh({ sessions: [session('s1', '2026-10-01')], stamps: { goals: { fitness: -5 } } });
    expect(S.state.goals).toEqual([]);
    expect(S.workoutsOn()).toBe(false);
  });
});

describe('quests and the streak', () => {
  async function withSpanish() {
    const S = await fresh();
    const g = S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [
      { id: 'q1', title: 'Study', schedule: { kind: 'daily' }, amount: { target: 30, unit: 'min' }, created: '2026-10-05' },
      { id: 'q2', title: 'Conversation class', schedule: { kind: 'days', days: [1, 3] }, created: '2026-10-05' }, // Tue, Thu
      { id: 'q3', title: 'Practice test', schedule: { kind: 'weekly', times: 2 }, created: '2026-10-05' },
    ] })!;
    return { S, g };
  }

  it("lists today's quests: daily, today's weekday, and weekly ones still open", async () => {
    const { S } = await withSpanish();
    expect(S.questsFor('2026-10-08').map((x) => x.quest.id)).toEqual(['q1', 'q2', 'q3']);
    expect(S.questsFor('2026-10-07').map((x) => x.quest.id)).toEqual(['q1', 'q3']); // Wednesday: no class
    S.tick('q3', { done: true }, '2026-10-06');
    S.tick('q3', { done: true }, '2026-10-07');
    expect(S.questsFor('2026-10-08').map((x) => x.quest.id)).toEqual(['q1', 'q2']); // weekly target met
  });

  it('counts a day for the streak only when every quest due that day is done', async () => {
    const { S } = await withSpanish();
    for (const d of ['2026-10-05', '2026-10-06', '2026-10-07']) S.tick('q1', { done: true, amount: 30 }, d);
    S.tick('q2', { done: true }, '2026-10-06');
    expect(S.covered('2026-10-05')).toBe(true);
    expect(S.covered('2026-10-06')).toBe(true);
    expect(S.currentStreak()).toBe(3); // today isn't over yet, so it doesn't break the streak
    S.tick('q1', { done: true, amount: 30 }, '2026-10-08');
    expect(S.covered('2026-10-08')).toBe(false); // the class is still due today
    S.tick('q2', { done: true }, '2026-10-08');
    expect(S.currentStreak()).toBe(4);
  });

  it('breaks the streak on a missed day, and unticking counts', async () => {
    const { S } = await withSpanish();
    S.state.settings.dayOff = false; // (the weekly day off has its own tests)
    S.tick('q1', { done: true }, '2026-10-05');
    S.tick('q1', { done: true }, '2026-10-07');
    expect(S.currentStreak()).toBe(1);
    S.tick('q1', { done: false }, '2026-10-07');
    expect(S.currentStreak()).toBe(0);
  });

  it('works out each quest’s own streak, by day or by week', async () => {
    const { S, g } = await withSpanish();
    for (const d of ['2026-10-05', '2026-10-06', '2026-10-07']) S.tick('q1', { done: true }, d);
    expect(S.questStreak(g.quests[0])).toBe(3);
    S.tick('q3', { done: true }, '2026-09-29');
    expect(S.questStreak(g.quests[2])).toBe(0);
  });

  it('measures consistency against what was due', async () => {
    const { S } = await withSpanish();
    S.tick('q1', { done: true }, '2026-10-05');
    S.tick('q1', { done: true }, '2026-10-06');
    // Due Mon and Tue: q1 twice, q2 on Tue = 3 (Wednesday is "today" here and not done yet, so it
    // doesn't count; this week's weekly quest counts only what's done). Done: 2.
    expect(S.consistency('2026-10-07')).toBe(67);
  });

  it('gives XP for quests and their amounts, milestones and measures', async () => {
    const { S } = await withSpanish();
    const before = S.totalXP();
    S.tick('q1', { done: true, amount: 30 });
    expect(S.totalXP() - before).toBe(15);
    S.tick('q2', { done: true });
    expect(S.totalXP() - before).toBe(25);
    const g = S.saveGoal({ ...S.goalById('g1')!, milestones: [{ id: 'm1', title: 'A2 exam' }], measures: [{ id: 'v1', name: 'Words', unit: '' }] })!;
    S.toggleMilestone(g.id, 'm1');
    S.logValue('v1', 500);
    expect(S.totalXP() - before).toBe(25 + 100 + 5);
    expect(S.stats().int).toBe(10); // 2 ticks: not yet 5
  });

  it("doesn't ask for quests from before they existed, or from paused goals", async () => {
    const { S } = await withSpanish();
    expect(S.covered('2026-10-01')).toBe(false); // nothing asked, but nothing done either
    S.tick('q1', { done: true, amount: 30 }, '2026-10-07');
    S.setGoalStatus('g1', 'paused');
    expect(S.questsFor()).toEqual([]);
    expect(S.covered('2026-10-07')).toBe(true); // something was done
    expect(S.covered('2026-10-06')).toBe(false);
  });

  it("doesn't grow the streak on days nothing was done (no workout plan, or only weekly quests)", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'People', category: 'relationships', quests: [{ id: 'w1', title: 'Reach out', schedule: { kind: 'weekly', times: 3 }, created: '2026-09-14' }] });
    expect(S.currentStreak()).toBe(0);
    expect(S.bestStreak()).toBe(0);
    // A week whose target was met counts whole, days off included.
    for (const k of ['2026-09-21', '2026-09-23', '2026-09-25']) S.tick('w1', { done: true }, k);
    expect(S.covered('2026-09-22')).toBe(true);
    expect(S.covered('2026-09-27')).toBe(true);
    expect(S.covered('2026-09-28')).toBe(false);
    expect(S.bestStreak()).toBe(7);
  });

  it("keeps the streak when the workout plan is turned on, and doesn't inflate it when turned off", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'q1', title: 'Study', schedule: { kind: 'daily' }, created: '2026-10-01' }] });
    for (let d = 1; d <= 7; d++) S.tick('q1', { done: true }, `2026-10-0${d}`);
    expect(S.currentStreak()).toBe(7);
    S.saveGoal({ id: 'g2', title: 'Get fit', category: 'fitness', workouts: true });
    expect(S.currentStreak()).toBe(7);
    expect(S.bestStreak()).toBe(7);

    const T = await fresh();
    T.importData({ sessions: [{ id: 's1', workout: 'a', date: '2026-06-01', started: 1, finished: 2, easy: false, items: [] }, { id: 's2', workout: 'b', date: '2026-10-07', started: 1, finished: 2, easy: false, items: [] }] });
    expect(T.currentStreak()).toBe(1);
    T.setGoalStatus('fitness', 'paused');
    expect(T.currentStreak()).toBe(1);
    expect(T.bestStreak()).toBe(1);
  });
});

describe('goals', () => {
  it('lets only one goal use the workout plan', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Physique', category: 'fitness', workouts: true });
    S.saveGoal({ id: 'g2', title: 'Run', category: 'fitness', workouts: true });
    expect(S.state.goals.map((g) => [g.id, !!g.workouts])).toEqual([['g1', false], ['g2', true]]);
  });

  it('remembers a deleted goal as deleted, for sync', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'X', category: 'other' });
    S.deleteGoal('g1');
    expect(S.state.goals).toEqual([]);
    expect(S.state.stamps.goals.g1).toBeLessThan(0);
  });

  it('notes a goal as there when it is used (a quest ticked, a measure logged, a workout done with its plan), for sync', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'q1', title: 'Study', schedule: { kind: 'daily' } }], measures: [{ id: 'v1', name: 'Words', unit: '' }] });
    S.saveGoal({ id: 'g2', title: 'Get strong', category: 'fitness', workouts: true });
    const made = S.goalById('g1')!.updated;
    // What a backup loaded over the intro notes for an untouched intro goal (see importData).
    const gaveWay = (id: string) => Math.max(S.state.stamps.goals[id], S.goalById(id)!.updated) + 1;
    const [g1Gone, g2Gone] = [gaveWay('g1'), gaveWay('g2')];
    vi.advanceTimersByTime(1000);
    S.tick('q1', { done: true });
    const ticked = S.state.stamps.goals.g1;
    vi.advanceTimersByTime(1000);
    S.logValue('v1', 500);
    S.startWorkout(S.nextWorkout(), { noBar: true });
    for (const it of S.state.active!.items) for (const set of it.sets) set.done = true;
    S.finishWorkout();
    // Later than that, so using a goal keeps it; but not as late as now, so a delete the Player
    // made meanwhile on another device (always later than that) still wins.
    expect(ticked).toBeGreaterThan(g1Gone);
    expect(S.state.stamps.goals.g1).toBeGreaterThan(ticked);
    expect(S.state.stamps.goals.g2).toBeGreaterThan(g2Gone);
    for (const id of ['g1', 'g2']) expect(S.state.stamps.goals[id]).toBeLessThan(made + 1000);
    expect(S.goalById('g1')?.updated).toBe(made); // the goal itself didn't change
  });

  it('training still counts the old way for workout users', async () => {
    const S = await fresh({ sessions: [session('s1', '2026-10-06'), session('s2', '2026-10-07')] });
    expect(S.workoutsOn()).toBe(true);
    expect(S.currentStreak()).toBe(2);
  });
});

describe('what a change to a goal is stamped with, for sync', () => {
  it('is always later than the stamp it replaces, so a delete wins over the copy it was made from', async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'q1', title: 'Study', schedule: { kind: 'daily' } }] })!;
    // Each tick puts the stamp a little later than the goal; so does a device whose clock is ahead.
    for (let i = 0; i < 5; i++) S.tick('q1', { done: true });
    const before = S.state.stamps.goals[g.id];
    expect(before).toBeGreaterThan(Date.now());
    S.saveGoal({ ...g, title: 'Speak Spanish' });
    const saved = S.state.stamps.goals[g.id];
    expect(saved).toBeGreaterThan(before);
    S.deleteGoal(g.id);
    expect(S.state.stamps.goals[g.id]).toBeLessThan(-saved);
  });

  it("doesn't make the goal the workout plan moved away from look edited just now", async () => {
    const S = await fresh();
    const a = S.saveGoal({ id: 'a', title: 'Get strong', category: 'fitness', workouts: true })!;
    vi.setSystemTime(Date.now() + 60_000);
    S.saveGoal({ id: 'b', title: 'Run', category: 'fitness', workouts: true });
    expect(S.goalById('a')).toMatchObject({ title: 'Get strong', updated: a.updated + 1 });
    expect(S.goalById('a')!.workouts).toBeUndefined();
  });
});

describe('XP', () => {
  it('caps workouts at two a day from 2.0 on, and leaves older history as it was', async () => {
    const at = (id: string, date: string, finished: number) => ({ ...session(id, date), finished });
    const before = Date.UTC(2026, 8, 1);
    const after = Date.UTC(2026, 10, 2);
    const S = await fresh({ sessions: [at('o1', '2026-09-01', before), at('o2', '2026-09-01', before), at('o3', '2026-09-01', before)] });
    const old = S.totalXP();
    const one = old / 3;
    expect(old).toBeGreaterThan(0);
    const T = await fresh({ sessions: [at('n1', '2026-11-02', after), at('n2', '2026-11-02', after), at('n3', '2026-11-02', after)] });
    expect(T.totalXP()).toBe(one * 2);
  });
});

describe('the daily check-in', () => {
  it('gives 5 XP a day for a check-in with only sleep or mood, once a day', async () => {
    const S = await fresh();
    const before = S.totalXP();
    S.setLog('2026-10-08', { s: 2 });
    expect(S.totalXP()).toBe(before + S.LOG_XP);
    S.setLog('2026-10-08', { e: 3, m: 4, t: 'Slow start.' }); // the rest of the same day's check-in
    expect(S.totalXP()).toBe(before + S.LOG_XP);
    S.setLog('2026-10-07', { m: 1 });
    expect(S.totalXP()).toBe(before + 2 * S.LOG_XP);
    S.setLog('2026-10-07', { m: null }); // tapped again: cleared
    expect(S.totalXP()).toBe(before + S.LOG_XP);
    expect(S.recentLogs().map(([k]) => k)).toEqual(['2026-10-08']);
  });

  it('counts check-ins in a row from today, or from yesterday while today has none', async () => {
    const S = await fresh();
    expect(S.checkinStreak()).toBe(0);
    for (const k of ['2026-10-04', '2026-10-06', '2026-10-07']) S.setLog(k, { e: 3 });
    S.setLog('2026-10-05', { t: '  ' }); // nothing in it
    expect(S.checkinStreak()).toBe(2); // yesterday and the day before: today isn't over yet
    S.setLog('2026-10-08', { s: 4 });
    expect(S.checkinStreak()).toBe(3);
    S.setLog('2026-10-05', { m: 3 });
    expect(S.checkinStreak()).toBe(5);
    expect(S.checkinStreak('2026-10-05')).toBe(2);
    expect(S.checkinStreak('2026-10-03')).toBe(0);
  });
});

describe('loading a backup', () => {
  it("doesn't bring back a fitness goal deleted on this device", async () => {
    const S = await fresh({ sessions: [session('s1', '2026-10-01')] });
    expect(S.state.goals.map((g) => g.id)).toEqual(['fitness']);
    S.deleteGoal('fitness');
    S.importData({ sessions: [session('old1', '2026-09-01')] }); // a 1.x backup
    expect(S.state.goals).toEqual([]);
    expect(S.state.sessions.map((s) => s.id)).toEqual(['old1', 's1']);
  });
});

describe('streak rules', () => {
  const daily = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = new Date(`${from}T12:00`); d <= new Date(`${to}T12:00`); d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    return out;
  };

  it('steps over the days off of a quest on set days', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Career', category: 'career', quests: [{ id: 'q1', title: 'Deep work', schedule: { kind: 'days', days: [0, 1, 2, 3, 4] }, created: '2026-09-21' }] });
    for (const k of daily('2026-09-21', '2026-10-08')) if (S.dayStatus(k) !== 'off') S.tick('q1', { done: true }, k);
    expect(S.dayStatus('2026-10-04')).toBe('off'); // a Sunday
    expect(S.currentStreak()).toBe(14); // the 14 weekdays, weekends in between don't break it
    expect(S.bestStreak()).toBe(14);
  });

  it("doesn't judge this week's weekly targets before the week is over", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'People', category: 'relationships', quests: [{ id: 'w1', title: 'Reach out', schedule: { kind: 'weekly', times: 3 }, created: '2026-09-28' }] });
    for (const k of ['2026-09-28', '2026-09-30', '2026-10-02', '2026-10-05', '2026-10-07']) S.tick('w1', { done: true }, k);
    expect(S.dayStatus('2026-10-06')).toBe('off'); // 2 of 3 this week: still on track
    expect(S.dayStatus('2026-10-03')).toBe('done'); // last week's target was met
    expect(S.currentStreak()).toBe(9); // last week (7) + the two days ticked this week
  });

  it("doesn't hold a weekly quest to the target of the week it was added in", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Career', category: 'career', quests: [
      { id: 'q1', title: 'Deep work', schedule: { kind: 'days', days: [0, 2, 4] }, created: '2026-09-14' },
      { id: 'w1', title: 'Run', schedule: { kind: 'weekly', times: 3 }, created: '2026-10-03' }, // a Saturday
    ] });
    for (const k of daily('2026-09-14', '2026-10-07')) if (S.questsFor(k).some((x) => x.quest.id === 'q1')) S.tick('q1', { done: true }, k);
    expect(S.dayStatus('2026-10-03')).toBe('off');
    expect(S.dayStatus('2026-10-04')).toBe('off');
    expect([S.currentStreak(), S.bestStreak()]).toEqual([11, 11]);
    S.state.settings.dayOff = false;
    expect([S.currentStreak(), S.bestStreak()]).toEqual([11, 11]);
    vi.setSystemTime(new Date(2026, 9, 12, 12)); // its first whole week is over, and short: that counts
    S.tick('q1', { done: true }, '2026-10-09');
    expect(S.dayStatus('2026-10-10')).toBe('missed');
  });

  it('keeps the streak when the plan is paused and resumed, even with workouts long before', async () => {
    const session2 = (id: string, date: string) => ({ ...session(id, date), finished: Date.UTC(2026, 5, 1) });
    const S = await fresh({ sessions: [session2('s1', '2026-06-01'), session2('s2', '2026-06-03'), session2('s3', '2026-08-31')] });
    vi.setSystemTime(new Date(2026, 8, 1, 12));
    S.setGoalStatus('fitness', 'paused');
    S.saveGoal({ id: 'g2', title: 'Flexibility', category: 'health', quests: [{ id: 'q1', title: 'Stretch', schedule: { kind: 'daily' }, created: '2026-09-01' }] });
    for (const k of daily('2026-09-01', '2026-10-07')) S.tick('q1', { done: true }, k);
    vi.setSystemTime(new Date(2026, 9, 8, 12));
    expect(S.currentStreak()).toBe(38); // the workout on 31 August, then 37 days of stretching
    S.setGoalStatus('fitness', 'active'); // asks for training from today on, not before
    expect(S.currentStreak()).toBe(38);
    expect(S.bestStreak()).toBe(38);
  });

  it("keeps logged rest days counting when the plan is paused", async () => {
    const S = await fresh({ sessions: [session('s1', '2026-10-05'), session('s2', '2026-10-07')], rests: ['2026-10-06'] });
    expect(S.currentStreak()).toBe(3);
    S.setGoalStatus('fitness', 'paused');
    expect(S.currentStreak()).toBe(3);
  });

  it('asks a new plan user for training today, so ticking a quest alone doesn\'t clear the day', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Get fit', category: 'fitness', workouts: true, quests: [{ id: 'q1', title: 'Walk', schedule: { kind: 'daily' }, created: '2026-10-08' }] });
    S.tick('q1', { done: true });
    expect(S.trainingCovered('2026-10-08')).toBe(false);
    expect(S.covered('2026-10-08')).toBe(false);
  });

  it("doesn't make up a fitness goal again after the Player deletes their only goal", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning' });
    S.saveProfile({ goal: 'Learn Spanish', onboarded: true });
    S.deleteGoal('g1');
    const again = await fresh(JSON.parse(localStorage.getItem('pit-data-v1')!));
    expect(again.state.goals).toEqual([]);
  });
});

describe('the weekly day off', () => {
  const days = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = new Date(`${from}T12:00`); d <= new Date(`${to}T12:00`); d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    return out;
  };
  // A daily quest from `from`, done every day up to yesterday except the `missed` ones.
  async function studying(from: string, missed: string[]) {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'q1', title: 'Study', schedule: { kind: 'daily' }, created: from }] });
    for (const k of days(from, '2026-10-07')) if (!missed.includes(k)) S.tick('q1', { done: true }, k);
    return S;
  }

  it('keeps the streak over one missed day in a week, without counting that day', async () => {
    const S = await studying('2026-09-28', ['2026-10-01']);
    expect(S.state.settings.dayOff).toBe(true); // on by default
    expect(S.dayStatus('2026-10-01')).toBe('missed'); // still a miss, honestly
    expect(S.streakDay('2026-10-01')).toBe('free');
    expect(S.freeDayIn('2026-10-03')).toBe('2026-10-01');
    expect(S.currentStreak()).toBe(9); // the 10 days up to yesterday, minus the day off
    expect(S.bestStreak()).toBe(9);
  });

  it('breaks the streak on a second missed day in the same week', async () => {
    const S = await studying('2026-09-28', ['2026-10-01', '2026-10-03']);
    expect(S.streakDay('2026-10-03')).toBe('missed');
    expect(S.currentStreak()).toBe(4); // Sunday to Wednesday
    expect(S.bestStreak()).toBe(4); // and 28 Sep to 2 Oct before it, day off not counted
  });

  it("doesn't forgive today while it's still going, or let it take the week's free day", async () => {
    const S = await studying('2026-09-28', ['2026-10-05']);
    expect(S.streakDay('2026-10-08')).toBe('missed'); // not done yet
    expect(S.freeDayIn()).toBe('2026-10-05');
    expect(S.currentStreak()).toBe(9);

    const T = await studying('2026-10-05', []);
    expect(T.streakDay('2026-10-08')).toBe('missed');
    expect(T.freeDayIn()).toBeNull();
    expect(T.currentStreak()).toBe(3);
    vi.setSystemTime(new Date(2026, 9, 9, 12)); // the next day: yesterday is over, and forgiven
    expect(T.streakDay('2026-10-08')).toBe('free');
    expect(T.freeDayIn()).toBe('2026-10-08');
    expect(T.currentStreak()).toBe(3);
  });

  it('forgives one missed day in each week', async () => {
    const S = await studying('2026-09-21', ['2026-09-24', '2026-10-01', '2026-10-06']);
    expect(S.currentStreak()).toBe(14); // 17 days, 3 of them days off
  });

  it('works as before with the setting off, and leaves consistency as it is', async () => {
    const S = await studying('2026-09-28', ['2026-10-01']);
    const consistency = S.consistency();
    expect(consistency).toBeLessThan(100);
    S.state.settings.dayOff = false;
    expect(S.streakDay('2026-10-01')).toBe('missed');
    expect(S.freeDayIn('2026-10-03')).toBeNull();
    expect(S.currentStreak()).toBe(6);
    expect(S.bestStreak()).toBe(6);
    expect(S.consistency()).toBe(consistency);
  });

  it('lifts the best streak too', async () => {
    // One miss a week for three weeks, then two in a week.
    const S = await studying('2026-09-07', ['2026-09-10', '2026-09-17', '2026-09-28', '2026-09-29']);
    expect(S.currentStreak()).toBe(8);
    expect(S.bestStreak()).toBe(19);
    S.state.settings.dayOff = false;
    expect(S.bestStreak()).toBe(10);
  });

  it('counts a finished week one session short of a weekly target as one missed day', async () => {
    const gym = async (done: string[]) => {
      const S = await fresh();
      S.saveGoal({ id: 'g1', title: 'Get fit', category: 'fitness', quests: [{ id: 'w1', title: 'Gym session', schedule: { kind: 'weekly', times: 3 }, created: '2026-09-14' }] });
      // Three a week from 14 September, then only `done` in the week of 5 October.
      for (const k of ['2026-09-14', '2026-09-16', '2026-09-18', '2026-09-21', '2026-09-23', '2026-09-25', '2026-09-28', '2026-09-30', '2026-10-02', ...done]) S.tick('w1', { done: true }, k);
      return S;
    };
    const S = await gym(['2026-10-05', '2026-10-07']);
    expect(S.freeDayIn()).toBeNull(); // Thursday: two done, the week isn't over
    expect(S.currentStreak()).toBe(23);
    vi.setSystemTime(new Date(2026, 9, 12, 12)); // Monday: it's over, one session short
    expect(S.streakDay('2026-10-06')).toBe('free');
    expect(['2026-10-08', '2026-10-09', '2026-10-10', '2026-10-11'].map((k) => S.streakDay(k))).toEqual(['off', 'off', 'off', 'off']);
    expect(S.dayStatus('2026-10-08')).toBe('missed'); // still short, honestly
    expect(S.currentStreak()).toBe(23);
    expect(S.bestStreak()).toBe(23);
    S.state.settings.dayOff = false;
    expect(S.currentStreak()).toBe(0);

    // Two sessions short is two missed days.
    const T = await gym(['2026-10-05']);
    expect(T.streakDay('2026-10-06')).toBe('free');
    expect(T.streakDay('2026-10-07')).toBe('missed');
    expect(T.currentStreak()).toBe(0);
  });

  it("doesn't let one session short and another missed day both pass in a week", async () => {
    vi.setSystemTime(new Date(2026, 9, 12, 12)); // Monday 12 October
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Career', category: 'career', quests: [
      { id: 'q1', title: 'Deep work', schedule: { kind: 'days', days: [0, 2, 4] }, created: '2026-09-28' },
      { id: 'w1', title: 'Run', schedule: { kind: 'weekly', times: 2 }, created: '2026-09-28' },
    ] });
    for (const k of ['2026-09-28', '2026-09-30', '2026-10-02', '2026-10-07', '2026-10-09']) S.tick('q1', { done: true }, k); // not Monday 5th
    for (const k of ['2026-09-29', '2026-10-01', '2026-10-06']) S.tick('w1', { done: true }, k); // one run short
    expect(S.streakDay('2026-10-05')).toBe('free');
    expect(S.streakDay('2026-10-08')).toBe('missed'); // the run, the week's second miss
    expect(S.currentStreak()).toBe(1); // Friday
  });

  it('only counts days from the first one, so the days before it never take the free day', async () => {
    const S = await studying('2026-10-01', ['2026-10-03']); // a Thursday start
    expect(S.freeDayIn('2026-10-03')).toBe('2026-10-03');
    expect(S.currentStreak()).toBe(6);
  });

  it('keeps the setting in a backup, and only takes true or false', async () => {
    const S = await studying('2026-09-28', []);
    S.state.settings.dayOff = false;
    S.save();
    const backup = JSON.parse(JSON.stringify(S.exportData()));
    const T = await fresh();
    T.importData(backup);
    expect(T.state.settings.dayOff).toBe(false);
    expect(S.clean({ settings: { dayOff: 'no' } }).settings.dayOff).toBe(true);
    expect(S.clean({ settings: { dayOff: 0 } }).settings.dayOff).toBe(true);
    expect(S.clean({ settings: { dayOff: false } }).settings.dayOff).toBe(false);
  });
});

describe('loading a backup (goals)', () => {
  it('brings back a real goal deleted on this device', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning' });
    const backup = JSON.parse(S.snapshot());
    S.saveGoal({ id: 'g2', title: 'Save money', category: 'money' });
    S.deleteGoal('g1');
    S.importData(backup);
    expect(S.state.goals.map((g) => g.id).sort()).toEqual(['g1', 'g2']);
    expect(S.state.stamps.goals.g1).toBeGreaterThan(0);
  });
});

describe('the workout plan switched on and off', () => {
  const at = (id: string, date: string) => ({ ...session(id.replace(/-/g, ''), date), finished: Date.UTC(2026, 5, 1) });
  const days = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = new Date(`${from}T12:00`); d <= new Date(`${to}T12:00`); d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    return out;
  };
  // A weekly-split user from 1.x: trains every planned day, Thursdays are rest days.
  const weeklyUser = () => fresh({ settings: { template: 'weekly' }, sessions: days('2026-09-01', '2026-10-07').filter((k) => new Date(`${k}T12:00`).getDay() !== 4).map((k) => at(`s${k}`, k)) });

  it('keeps every past day as it was after a pause and resume, planned rest days included', async () => {
    const S = await weeklyUser();
    expect(S.dayStatus('2026-09-10')).toBe('done'); // a Thursday: planned rest
    expect([S.currentStreak(), S.bestStreak()]).toEqual([38, 38]); // today is a planned rest day too
    S.setGoalStatus('fitness', 'paused');
    expect([S.currentStreak(), S.bestStreak()]).toEqual([37, 37]); // paused, today asks nothing
    S.setGoalStatus('fitness', 'active');
    expect([S.currentStreak(), S.bestStreak()]).toEqual([38, 38]);
    expect(S.consistency()).toBe(100);
  });

  it('judges a real pause without the plan, and the days around it with it', async () => {
    const S = await fresh({ settings: { template: 'weekly' }, sessions: days('2026-09-01', '2026-09-19').filter((k) => new Date(`${k}T12:00`).getDay() !== 4).map((k) => at(`s${k}`, k)) });
    vi.setSystemTime(new Date(2026, 8, 20, 12));
    S.setGoalStatus('fitness', 'paused'); // travelling: no training, a daily walk instead
    S.saveGoal({ id: 'g2', title: 'Walk', category: 'health', quests: [{ id: 'q1', title: 'Walk', schedule: { kind: 'daily' }, created: '2026-09-20' }] });
    for (const k of days('2026-09-20', '2026-10-07')) S.tick('q1', { done: true }, k);
    vi.setSystemTime(new Date(2026, 8, 27, 12));
    S.setGoalStatus('fitness', 'active');
    for (const k of days('2026-09-27', '2026-10-07')) if (new Date(`${k}T12:00`).getDay() !== 4) S.importData({ sessions: [at(`t${k}`, k)] });
    vi.setSystemTime(new Date(2026, 9, 8, 12));
    expect(S.dayStatus('2026-09-10')).toBe('done'); // planned rest before the pause
    expect(S.dayStatus('2026-09-22')).toBe('done'); // paused: the walk was enough
    expect(S.dayStatus('2026-10-01')).toBe('done'); // planned rest after it
    expect(S.currentStreak()).toBe(37);
  });

  it("doesn't forgive missed training after a pause and resume", async () => {
    const S = await fresh({ settings: { dayOff: false }, sessions: days('2026-09-01', '2026-10-07').filter((k) => k !== '2026-10-05').map((k) => at(`s${k}`, k)) });
    const before = [S.currentStreak(), S.bestStreak(), S.consistency()];
    expect(before[0]).toBe(2);
    S.setGoalStatus('fitness', 'paused');
    S.setGoalStatus('fitness', 'active');
    expect([S.currentStreak(), S.bestStreak(), S.consistency()]).toEqual(before);
    expect(S.dayStatus('2026-10-05')).toBe('missed');
  });

  it('keeps the history when the plan moves to a new goal, or its goal is deleted', async () => {
    const S = await weeklyUser();
    S.saveGoal({ id: 'g2', title: 'Physique', category: 'fitness', workouts: true });
    expect(S.state.goals.filter((g) => g.workouts).map((g) => g.id)).toEqual(['g2']);
    expect([S.currentStreak(), S.bestStreak()]).toEqual([38, 38]);
    S.deleteGoal('g2');
    expect(S.workoutsOn()).toBe(false);
    expect(S.dayStatus('2026-09-10')).toBe('done');
    expect(S.bestStreak()).toBe(37);
  });

  it("doesn't let an old backup's workouts rewrite a quest streak", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'q1', title: 'Study', schedule: { kind: 'daily' }, created: '2026-09-01' }] });
    for (const k of days('2026-09-01', '2026-10-07')) S.tick('q1', { done: true }, k);
    const before = [S.currentStreak(), S.bestStreak()];
    S.importData({ sessions: [at('o1', '2026-09-29'), at('o2', '2026-09-30')] }); // a 1.x backup
    expect(S.workoutsOn()).toBe(true);
    expect([S.currentStreak(), S.bestStreak()]).toEqual(before);
  });
});

describe('loading a 1.x backup right after the intro', () => {
  const weekly = () => {
    const out: ReturnType<typeof session>[] = [];
    for (let d = new Date('2026-09-01T12:00'); d <= new Date('2026-10-03T12:00'); d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 4) continue; // Thursdays are the plan's rest day
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push(session(`o${k.replace(/-/g, '')}`, k));
    }
    return { settings: { template: 'weekly' }, sessions: out };
  };

  it("keeps the backup's workout history as it was (the device's own days only start today)", async () => {
    const alone = await fresh(weekly());
    const best = alone.bestStreak();
    const S = await fresh({ settings: { template: 'weekly' } }); // (a device keeps its own plan settings)
    S.saveGoal({ id: 'g1', title: 'Read more', category: 'learning', quests: [{ id: 'q1', title: 'Read', schedule: { kind: 'daily' }, created: '2026-10-08' }] });
    S.importData(weekly());
    expect(S.workoutsOn()).toBe(true);
    expect(S.bestStreak()).toBe(best);
    expect(S.dayStatus('2026-09-10')).toBe('done'); // a Thursday: the plan's rest day
  });

  it('keeps it too when the intro was a day earlier, and the days since follow this device', async () => {
    const alone = await fresh(weekly());
    const best = alone.bestStreak();
    vi.setSystemTime(new Date(2026, 9, 7, 20));
    const S = await fresh({ settings: { template: 'weekly' } });
    S.saveGoal({ id: 'g1', title: 'Walk', category: 'health', quests: [{ id: 'q1', title: 'Walk', schedule: { kind: 'daily' }, created: '2026-10-07' }] });
    S.tick('q1', { done: true }, '2026-10-07');
    vi.setSystemTime(new Date(2026, 9, 8, 12));
    S.importData(weekly());
    expect(S.bestStreak()).toBe(best);
    expect(S.dayStatus('2026-10-07')).toBe('done'); // the walk, with no plan that day
  });
});

describe('last sweep (store)', () => {
  it("takes a backup's workout plan settings on a device that never had the plan", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Read more', category: 'learning', quests: [{ id: 'q1', title: 'Read', schedule: { kind: 'daily' }, created: '2026-10-08' }] });
    S.importData({ settings: { template: 'weekly', perWeek: 4 }, sessions: [session('o1', '2026-09-01')] });
    expect(S.state.settings.template).toBe('weekly');
    expect(S.state.settings.perWeek).toBe(4);
  });

  it('writes quest reminders without workout-only lines', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'People', category: 'relationships', quests: [{ id: 'w1', title: 'Reach out to someone', schedule: { kind: 'weekly', times: 3 }, created: '2026-10-01' }] });
    const R = await import('./reminders.js');
    const lines: string[] = [];
    for (let i = 0; i < 40; i++) {
      const k = S.addDays('2026-10-08', i);
      lines.push(R.morningLine(k, 'Reach out to someone'), R.eveningLine(k, 'Reach out to someone'));
    }
    expect(lines.join(' ')).not.toMatch(/exercise|Twenty minutes|One session|body you want|Hotel room|numbers are there|Small reps|rest day/);
  });
});

describe('loading a backup onto a device with its own data', () => {
  it('combines the coach chat, System messages, nudges and easy-week snooze the way sync does', async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Read more', category: 'learning' });
    const t = Date.now();
    // This device: its chat was cleared 3 seconds ago, and it has messages since.
    S.state.stamps.chat = { cleared: t - 3000 };
    S.state.ai.chat = [
      { role: 'user', text: 'both have this', at: t - 1000 },
      { role: 'user', text: 'only here', at: t - 200 },
    ];
    S.state.ai.daily = { '2026-10-07': { message: 'here, newer', focus: '', at: t - 100 } };
    S.state.ai.nudges = { messages: ['older nudges'], at: t - 5000 };
    S.state.easySnooze = '2026-10-10';
    S.save();
    S.importData({
      sessions: [],
      ai: {
        chat: [
          { role: 'user', text: 'from before the clear', at: t - 5000 },
          { role: 'user', text: 'both have this', at: t - 1000 },
          { role: 'assistant', text: 'only in the backup', at: t - 500 },
        ],
        daily: { '2026-10-07': { message: 'backup, older', focus: '', at: t - 9000 }, '2026-10-06': { message: 'only in the backup', focus: 'x', at: t - 9000 } },
        nudges: { messages: ['newer nudges'], at: t - 100 },
      },
      easySnooze: '2026-10-20',
    });
    expect(S.state.ai.chat.map((m) => m.text)).toEqual(['both have this', 'only in the backup', 'only here']);
    expect(S.state.ai.daily).toEqual({ '2026-10-07': { message: 'here, newer', focus: '', at: t - 100 }, '2026-10-06': { message: 'only in the backup', focus: 'x', at: t - 9000 } });
    expect(S.state.ai.nudges).toEqual({ messages: ['newer nudges'], at: t - 100 });
    expect(S.state.easySnooze).toBe('2026-10-20');
    expect(S.state.stamps.chat.cleared).toBe(t - 3000);
  });

  it("drops this device's messages from before a clear the backup knows of, and keeps the last 400", async () => {
    const S = await fresh();
    S.saveGoal({ id: 'g1', title: 'Read more', category: 'learning' });
    const t = Date.now();
    S.state.ai.chat = Array.from({ length: 150 }, (_, i) => ({ role: 'user' as const, text: `here ${i}`, at: t - 100_000 + i }));
    S.state.easySnooze = '2026-10-20';
    S.save();
    S.importData({ sessions: [], stamps: { chat: { cleared: t - 100_000 + 50 } }, ai: { chat: Array.from({ length: 400 }, (_, i) => ({ role: 'assistant', text: `backup ${i}`, at: t - 50_000 + i })) }, easySnooze: '2026-10-12' });
    // 99 of this device's are after the clear, 400 in the backup: the last 400 of those (every chat together).
    expect(S.state.ai.chat).toHaveLength(400);
    expect(S.state.ai.chat.some((m) => m.text === 'here 50')).toBe(false); // from before the clear
    expect(S.state.ai.chat[0].text).toBe('backup 0');
    expect(S.state.ai.chat[399].text).toBe('backup 399');
    expect(S.state.stamps.chat.cleared).toBe(t - 100_000 + 50);
    expect(S.state.easySnooze).toBe('2026-10-20'); // the later snooze stays
  });
});

describe('loading a backup right after the intro', () => {
  const backup = { settings: { template: 'weekly', perWeek: 4, restBig: 90 }, sessions: [session('o1', '2026-09-01')], goals: [{ id: 'g9', title: 'Get strong', category: 'fitness', workouts: true }], profile: { goal: 'Get strong', why: 'For my kids', onboarded: true } };

  it("is a full restore when the intro is all there is: the intro's goal, profile and settings give way", async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'intro1', title: 'Get fit', category: 'fitness', workouts: true })!;
    S.markIntroGoal(g);
    S.saveProfile({ goal: 'Get fit', name: 'Me' });
    S.state.settings.perWeek = 3;
    S.state.settings.notify = true; // this device's own: stays
    S.save();
    expect(S.isEmpty()).toBe(false);
    expect(S.introOnly()).toBe(true);
    const intro = S.state.profile!.updated as number;
    vi.advanceTimersByTime(1000);
    S.importData({ ...backup, profile: { ...backup.profile, updated: 5 } });
    expect(S.state.goals.map((x) => x.id)).toEqual(['g9']);
    expect(S.goalById('g9')?.workouts).toBe(true);
    expect(S.state.stamps.goals.intro1).toBeLessThan(0); // gone wherever it synced to as well
    expect(S.state.settings).toMatchObject({ template: 'weekly', perWeek: 4, restBig: 90, notify: true });
    expect(S.state.profile).toMatchObject({ goal: 'Get strong', why: 'For my kids' });
    // Newer than the intro's profile, which other devices may have: it doesn't come back from there.
    expect(S.state.profile!.updated).toBe(intro + 1000);
  });

  it('merges a backup without goals in: the goal, profile and settings the intro just made stay', async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'intro1', title: 'Run a 5k', category: 'fitness', workouts: true })!;
    S.markIntroGoal(g);
    S.saveProfile({ goal: 'Run a 5k', name: 'Me', why: 'Feel fit' });
    S.state.settings.perWeek = 3;
    S.save();
    expect(S.introOnly()).toBe(true);
    // From a phone where every goal had been deleted: the workout history only.
    S.importData({ settings: { perWeek: 5 }, sessions: [session('o1', '2026-09-01')], goals: [], stamps: { goals: { fitness: -5 } }, profile: { onboarded: true, skipped: true } });
    expect(S.state.goals.map((x) => x.id)).toEqual(['intro1']);
    expect(S.goalById('intro1')?.workouts).toBe(true);
    expect(S.state.sessions.map((s) => s.id)).toEqual(['o1']);
    expect(S.state.profile).toMatchObject({ goal: 'Run a 5k', name: 'Me', why: 'Feel fit' });
    expect(S.state.settings.perWeek).toBe(3);
  });

  it('is a full restore after a fitness intro with a weight entered too, and that weigh-in stays', async () => {
    const S = await fresh();
    // As the intro saves it (system.js, saveIntro): the weight first, then the goal.
    S.state.settings.perWeek = 5;
    S.addBodyEntry({ weight: 81 });
    vi.advanceTimersByTime(5);
    const g = S.saveGoal({ id: 'intro1', title: 'Get strong again', category: 'fitness', workouts: true })!;
    S.markIntroGoal(g);
    S.saveProfile({ goal: 'Get strong again', name: 'Me' });
    expect(S.introOnly()).toBe(true);
    S.importData({ ...backup, body: { entries: [{ date: '2026-09-01', weight: 84, at: 1 }] } });
    expect(S.state.goals.map((x) => x.id)).toEqual(['g9']);
    expect(S.goalById('g9')?.workouts).toBe(true);
    expect(S.state.settings).toMatchObject({ template: 'weekly', perWeek: 4, restBig: 90 });
    expect(S.state.profile).toMatchObject({ goal: 'Get strong', why: 'For my kids' });
    expect(S.state.body.entries.map((e) => [e.date, e.weight])).toEqual([['2026-09-01', 84], ['2026-10-08', 81]]);
    expect(S.state.stamps.body['2026-10-08']).toBeGreaterThan(0);
  });

  it('merges in a backup from before goals: the goal, profile and settings the intro just made stay', async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'intro1', title: 'Learn Spanish', category: 'learning', quests: [{ id: 'qs', title: 'Study', schedule: { kind: 'daily' } }] })!;
    S.markIntroGoal(g);
    S.saveProfile({ name: 'Me', goal: 'Learn Spanish', why: 'Talk to my in-laws' });
    S.state.settings.perWeek = 3;
    S.save();
    expect(S.introOnly()).toBe(true);
    // An Arise 1.x backup: no goals at all (one is made up for it on loading).
    S.importData({ app: 'physical-improvement-tracker', sessions: [session('w1', '2026-09-01'), session('w2', '2026-09-02')], profile: { goal: 'Get fit', why: 'Old reason' }, settings: { perWeek: 5 } });
    expect(S.state.goals.map((x) => x.id)).toEqual(['intro1', 'fitness']);
    expect(S.goalById('intro1')?.quests.map((q) => q.title)).toEqual(['Study']);
    expect(S.state.stamps.goals.intro1).toBeGreaterThan(0);
    expect(S.state.profile).toMatchObject({ name: 'Me', goal: 'Learn Spanish', why: 'Talk to my in-laws' });
    expect(S.state.settings.perWeek).toBe(5); // this device never had the workout plan: it comes with its settings
    expect(S.state.sessions.map((s) => s.id)).toEqual(['w1', 'w2']);
  });

  it("doesn't let the made-up goal of a backup from before goals take the intro's workout goal's place", async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'intro1', title: 'Run a 5k', category: 'fitness', workouts: true })!;
    S.markIntroGoal(g);
    S.saveProfile({ goal: 'Run a 5k', name: 'Me' });
    S.importData({ sessions: [session('w1', '2026-09-01')], profile: { goal: 'Get fit' } });
    expect(S.state.goals.map((x) => x.id)).toEqual(['intro1']);
    expect(S.goalById('intro1')?.workouts).toBe(true);
    expect(S.state.profile?.goal).toBe('Run a 5k');
  });

  it('merges it in once the intro goal was edited, or anything was done', async () => {
    const S = await fresh();
    const g = S.saveGoal({ id: 'intro1', title: 'Get fit', category: 'fitness', workouts: true })!;
    S.markIntroGoal(g);
    vi.advanceTimersByTime(1000);
    S.saveGoal({ ...g, title: 'Get fit and strong' });
    S.state.settings.perWeek = 3;
    S.save();
    expect(S.introOnly()).toBe(false);
    S.importData(backup);
    expect(S.state.goals.map((x) => x.id)).toEqual(['intro1', 'g9']);
    expect(S.goalById('intro1')?.workouts).toBe(true); // only one goal uses the workout plan: this device's
    expect(S.state.settings.perWeek).toBe(3);
  });
});

describe("the Player's own data", () => {
  it('is anything chosen or done, not what a device has before anyone uses it', async () => {
    const S = await fresh();
    expect(S.hasOwnData()).toBe(false);
    S.saveProfile({ skipped: true, name: '', obstacles: [] });
    S.state.settings.perWeek = 3;
    const day = '2026-10-04';
    // The app writes the System's message of the day by itself.
    S.state.ai.daily[day] = { message: 'Go', focus: '', at: 1 };
    S.save();
    expect(S.hasOwnData()).toBe(false);
    const owned: [string, (s: Store['state']) => void][] = [
      ['a chat', (s) => s.ai.chat.push({ role: 'user', text: 'hi', at: 1 })],
      ['reminder texts', (s) => (s.ai.nudges = { messages: ['Move'], at: 1 })],
      ['a measure value', (s) => (s.values.m1 = { [day]: { v: 80, at: 1 } })],
      ['a football day', (s) => s.football.push(day)],
      ['a rest day', (s) => s.rests.push(day)],
      ['an easy week', (s) => s.easyWeeks.push(day)],
      ['a snooze', (s) => (s.easySnooze = day)],
      ['a profile answer', (s) => (s.profile = { ...s.profile, why: 'For my kids' })],
      ['a workout', (s) => s.sessions.push(S.clean({ sessions: [session('w1', day)] }).sessions[0])],
    ];
    for (const [what, add] of owned) {
      const s = S.clean(JSON.parse(S.snapshot()));
      add(s);
      expect(S.hasOwnData(s), what).toBe(true);
    }
    expect(S.hasOwnData()).toBe(false);
    S.startWorkout('a');
    expect(S.hasOwnData(), 'a workout in progress').toBe(true);
    S.discardWorkout();
    expect(S.hasOwnData()).toBe(false);
  });

  it('counts a life check-in as their own, though nothing is done yet', async () => {
    const S = await fresh();
    S.saveProfile({ name: '', life: { at: '2026-10-08', areas: { sleep: 2 }, grow: ['sleep'], values: [], hope: '' } });
    expect(S.isEmpty()).toBe(true);
    expect(S.nothingDone(S.state)).toBe(true);
    expect(S.introOnly()).toBe(true);
    expect(S.hasOwnData()).toBe(true);
    // As the clean rules keep it, so it's still there after the app opens again.
    const T = await fresh(JSON.parse(S.snapshot()));
    expect(T.state.profile?.life).toEqual({ at: '2026-10-08', areas: { sleep: 2 }, grow: ['sleep'], values: [], hope: '' });
    expect(T.hasOwnData()).toBe(true);
  });
});

describe('to-dos from a calendar file', () => {
  it('adds new ones, changes ones read before, and keeps what was ticked off or deleted here', async () => {
    const S = await fresh();
    const t = (id: string, o: object = {}) => ({ id, title: id, created: 1, at: 1, from: 'Events', ...o });
    expect(S.importTodos([t('a', { day: '2026-11-24' }), t('b'), t('c')] as never)).toBe(3);
    S.setTodoDone('b', true);
    S.removeTodo('c');
    expect(S.importTodos([t('a', { title: 'a, renamed', day: '2026-11-25' }), t('b'), t('c')] as never)).toBe(2);
    expect(S.state.todos.a).toMatchObject({ title: 'a, renamed', day: '2026-11-25', from: 'Events' });
    expect(S.state.todos.b.done).toBeTruthy();
    expect(S.state.todos.c.gone).toBe(true);
  });
});
