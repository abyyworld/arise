// Saved data, date helpers and the numbers behind streaks and progress.
// Everything lives in localStorage on this device; sync.ts keeps an encrypted copy in the cloud.

import { TEMPLATES as TEMPLATES_JS, EXERCISES as EXERCISES_JS, BAR_SWAPS as BAR_SWAPS_JS } from './program.js';
import { cleanBodyEntry, cleanState, type BodyEntry, type Item, type Session, type Settings, type State } from './lib/validate';
import type { Plan, Slot, Workout } from './lib/clean';
import * as G from './lib/goals';
import * as LC from './lib/life-check';
import type { Goal, Quest } from './lib/goals';
import { mergeChat, mergeDaily, neverPlanned, planOn, splicePlanDays, withoutPlan } from './lib/merge';
import * as ST from './lib/study';
import * as TD from './lib/todos';
import * as TRK from './lib/tracked';
import * as EV2 from './lib/everyday';
import * as EV from './lib/events';
import * as DC from './lib/decisions';
import * as OS from './lib/own-storage';
import * as VV from './lib/vault';
import * as PN from './lib/place-names';
import { mergePeople } from './lib/people';
import { cleanSite, mergeSite, type Site } from './lib/site';
import * as MN from './lib/money';
import * as TK from './lib/trackers';
import * as CH from './lib/chats';

export type { Goal, Quest };

export type { State, Session, Settings };

interface Template {
  id: string;
  label: string;
  mode: 'rotation' | 'week';
  workouts: Record<string, Workout>;
  order?: string[];
  week?: string[];
  rules?: string[];
  perWeek?: number;
}
interface Exercise {
  name: string;
  kind: 'big' | 'small';
  stat: 'str' | 'agi' | 'vit';
  timed?: boolean;
  unit?: string;
}
const TEMPLATES = TEMPLATES_JS as unknown as Record<string, Template>;
const EXERCISES = EXERCISES_JS as unknown as Record<string, Exercise>;
const BAR_SWAPS = BAR_SWAPS_JS as unknown as Record<string, { ex: string; min: number; max: number; note: string }>;

const KEY = 'pit-data-v1';

export const DEFAULT_SETTINGS: Settings = { restBig: 120, restSmall: 60, sound: true, vibrate: true, name: '', remindAt: '07:00', aiDaily: true, template: 'ab', perWeek: 5, notify: false, evening: true, eveningAt: '20:30', aiProvider: '', aiModel: '', aiBase: '', aiEngine: '', bar: 'home', dayOff: true, privateModel: '', freeModel: '', look: 'auto', checkin: true, checkinAt: '21:30', recap: true, recapAt: '', notifyDetails: false, journalVoice: 'first', nudges: 2, quietFrom: '22:00', quietTo: '08:00', nudgeOff: [], nudgeUrgent: false, quietAll: true, calRemind: 30, bestTime: '', currency: '', voice: '', briefAt: '' };

export const blank = (): State => cleanState({}, DEFAULT_SETTINGS);
export const clean = (data: unknown): State => migrate(cleanState(data, DEFAULT_SETTINGS));

// Data from before goals: the workouts become a fitness goal (with the same id on every device,
// so two devices upgrading at once end up with one goal). Not again if the Player deleted it.
function migrate(s: State): State {
  const hasFitness = s.sessions.length || s.football.length || s.customPlan || s.body.entries.length || (s.profile?.goal && !s.profile?.skipped);
  // Data that has ever had a goal (any goal stamp) is past this, even with every goal deleted.
  if (s.goals.length || !hasFitness || Object.keys(s.stamps.goals || {}).length) return s;
  const p = s.profile || {};
  const by = typeof p.deadline === 'string' && p.deadline !== 'No deadline' ? p.deadline : '';
  const first = [...s.sessions.map((x) => x.date), ...s.football].sort()[0];
  const now = new Date(); // (runs while the store is loading, before the date helpers below exist)
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // A long goal from the old intro becomes a short title (the whole text stays in the profile).
  let title = String(p.goal || '').trim() || 'Get fit with home workouts';
  if (title.length > 120) title = `${title.slice(0, 119).replace(/\s+\S*$/, '')}…`;
  const goal = G.cleanGoal({ id: 'fitness', title, category: 'fitness', why: p.why || '', by, created: first, updated: 0, workouts: true }, today);
  return goal ? { ...s, goals: [goal] } : s;
}

let fresh = false;
let problem: '' | 'corrupt' | 'full' = '';
export let state: State = load();

// True when this device had no saved data at start (the iOS app then checks its backup file).
export const freshStart = () => fresh;
// Something went wrong reading or writing this device's storage; the app tells the Player once.
export const storageProblem = () => problem;

function load(): State {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return blank();
  }
  if (!raw) {
    fresh = true;
    return blank();
  }
  try {
    return clean(JSON.parse(raw));
  } catch {
    // Unreadable: keep it under another name instead of writing over it, so it can still be rescued.
    problem = 'corrupt';
    try {
      localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, raw);
    } catch {}
    return blank();
  }
}

const listeners: (() => void)[] = [];
export const onSave = (fn: () => void) => listeners.push(fn);


// Another tab or window of the app saved: take its copy, so this one never saves (or syncs) an
// old copy over it. `onOutsideChange` lets the screen redraw.
const outside: (() => void)[] = [];
export const onOutsideChange = (fn: () => void) => outside.push(fn);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try {
      state = clean(JSON.parse(e.newValue));
    } catch {
      return;
    }
    for (const fn of outside) fn();
  });
}

// Every change is stamped with the time, so account sync can tell which copy is newer.
// `touch: false` saves without counting as a change (used when taking in synced data).
export function save({ touch = true } = {}): boolean {
  if (touch) state.updatedAt = Date.now();
  let ok = true;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    if (problem === 'full') problem = '';
  } catch {
    ok = false;
    problem = 'full';
  }
  for (const fn of listeners) fn();
  return ok;
}

export const snapshot = () => JSON.stringify(state);

// The iOS app keeps a copy of the data in a file. If the phone ever clears the app's web
// storage, this puts the copy back (the page then reloads). The file sits where the Player can
// edit it, so it's checked like any import.
export function restoreSnapshot(text: string): boolean {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return false;
  }
  if (!data || typeof data !== 'object' || !Array.isArray((data as { sessions?: unknown }).sessions)) return false;
  localStorage.setItem(KEY, JSON.stringify(clean(data)));
  return true;
}

// Take in data from the cloud. `keep` lists fields that stay as they are on this device.
export function adoptState(data: object, { keep = {} }: { keep?: Partial<State> } = {}) {
  state = clean({ ...data, ...keep });
  save({ touch: false });
}

// ---------- change stamps (so sync can tell a delete from an add; see lib/merge.ts)

// Always later than the stamp it replaces, which can be ahead of this device's clock (set by `used`,
// or on a device whose clock is ahead): what's done here, knowing that one, comes after it.
export function stamp(collection: string, key: string, present: boolean) {
  const m = (state.stamps[collection] ||= {});
  const at = Math.max(Date.now(), Math.abs(m[key] || 0) + 1);
  m[key] = present ? at : -at;
}

// ---------- the coach's chats (lib/chats.ts)

// A name the Player gave a chat. An empty one goes back to the name made from its first question.
export function renameChat(id: string, title: string) {
  if (!CH.isChatId(id)) return;
  state.ai.chatNames[id] = { title: title.replace(/\s+/g, ' ').trim().slice(0, 80), at: Date.now() };
  save();
}

// One chat goes, on every device: its stamp keeps another device's copy from bringing it back.
export function deleteChat(id: string) {
  if (!CH.isChatId(id)) return;
  stamp('chat', id, false);
  state.ai.chat = state.ai.chat.filter((m) => !CH.gone(state.stamps, m));
  delete state.ai.chatNames[id];
  save();
}

// "Forget every chat": every chat goes, on every device (as "New chat" did before chats).
export function forgetChats() {
  state.ai.chat = [];
  state.ai.chatNames = {};
  stamp('chat', 'cleared', true);
  save();
}

// ---------- dates (all local time, keys look like 2026-09-29)

const pad = (n: number) => String(n).padStart(2, '0');
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayKey = () => keyOf(new Date());
export function parseKey(k: string) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(k: string, n: number) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}
export const daysBetween = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86400000);
export const weekdayIdx = (k: string) => (parseKey(k).getDay() + 6) % 7; // Monday = 0
export const mondayOf = (k: string) => addDays(k, -weekdayIdx(k));

// ---------- the plan (a template, or the one personalised by the AI coach)
// 'rotation' plans (like A/B/C) are done in order on any day; 'week' plans use fixed weekdays.

export const plan = (): Template | Plan => state.customPlan || TEMPLATES[state.settings.template] || TEMPLATES.ab;
export const planMode = () => (plan().mode === 'rotation' ? 'rotation' : 'week');
export const workouts = () => plan().workouts;
export const workoutOrder = () => plan().order || Object.keys(plan().workouts);
export const week = () => plan().week || null;
export const planRules = () => (plan() as Template).rules || TEMPLATES[planMode() === 'rotation' ? 'ab' : 'weekly'].rules || [];
export const isCustomPlan = () => !!state.customPlan;

// Training sessions per week: the user's target on a rotation, the plan's training days on a weekly plan.
export function perWeek() {
  if (planMode() === 'week') return week()!.filter((w) => w !== 'rest' && workouts()[w]).length;
  return Math.min(7, Math.max(3, Math.round(Number(state.settings.perWeek)) || 5));
}

// Names and targets survive plan changes: sessions keep a copy of what was prescribed.
const knownWorkout = (id: string) => workouts()[id] || TEMPLATES.ab.workouts[id] || TEMPLATES.weekly.workouts[id];
export const workoutName = (id: string, session?: { name?: string }) => session?.name || knownWorkout(id)?.name || id;
export const sessionSlots = (s: { workout: string; slots?: Slot[] }) => s.slots || TEMPLATES.weekly.workouts[s.workout]?.slots || TEMPLATES.ab.workouts[s.workout]?.slots || null;

export function setTemplate(id: string) {
  if (!Object.hasOwn(TEMPLATES, id)) return;
  state.settings.template = id;
  if (state.customPlan) stamp('plan', 'custom', false);
  state.customPlan = null;
  save();
}

export function applyPlan(p: Plan) {
  state.customPlan = { ...p, created: Date.now() };
  stamp('plan', 'custom', true);
  if (p.mode === 'rotation' && p.perWeek) state.settings.perWeek = p.perWeek;
  save();
}

export function resetPlan() {
  state.customPlan = null;
  stamp('plan', 'custom', false);
  save();
}

// ---------- profile (the long-term goal from the intro)

export function saveProfile(p: Record<string, unknown>) {
  state.profile = { ...(state.profile || {}), ...p, onboarded: true, updated: Date.now() };
  if (typeof p.name === 'string') state.settings.name = p.name.slice(0, 24);
  save();
}

// ---------- schedule

// The next session in the rotation (A, B, C, A...). Only a session done in its turn moves the rotation
// on; a session done out of turn (a football swap, or picking another one) leaves the owed one next.
export function nextWorkout() {
  const order = workoutOrder();
  let pointer = 0;
  for (const s of state.sessions) {
    if (s.workout === order[pointer]) pointer = (pointer + 1) % order.length;
  }
  return order[pointer];
}

export function isRestDay(k: string) {
  if (planMode() === 'rotation') return state.rests.includes(k);
  const w = week()![weekdayIdx(k)];
  return !w || w === 'rest' || !workouts()[w];
}

// What the plan asks for on a day: 'rest' or a workout id. On a rotation plan every non-rest day
// asks for the next session in order.
export function plannedFor(k: string): string {
  if (isRestDay(k)) return 'rest';
  return planMode() === 'rotation' ? nextWorkout() : week()![weekdayIdx(k)];
}

export const isFootball = (k: string) => state.football.includes(k);

// Football on a leg day means doing the next non-leg session instead. On a rotation the leg session
// stays next for another day. Leg exercises inside other sessions are dropped (see startWorkout).
export function suggestedFor(k: string): string {
  const planned = plannedFor(k);
  if (planned === 'rest' || !isFootball(k) || !workouts()[planned].legs) return planned;
  if (planMode() === 'rotation') {
    const order = workoutOrder();
    const at = order.indexOf(planned);
    for (let n = 1; n < order.length; n++) {
      const w = order[(at + n) % order.length];
      if (!workouts()[w].legs) return w;
    }
    return planned;
  }
  for (let i = 1; i < 7; i++) {
    const w = plannedFor(addDays(k, i));
    if (w !== 'rest' && !workouts()[w].legs) return w;
  }
  return planned;
}

export function toggleFootball(k: string) {
  const on = !isFootball(k);
  state.football = on ? [...state.football, k].sort() : state.football.filter((d) => d !== k);
  stamp('football', k, on);
  save();
}

// Rest days on a rotation plan: 7 minus the weekly target, per Monday-to-Sunday week.
export const restAllowance = () => Math.max(0, 7 - perWeek());
export const restsUsed = (k = todayKey()) => state.rests.filter((d) => mondayOf(d) === mondayOf(k)).length;
export const restsLeft = (k = todayKey()) => restAllowance() - restsUsed(k);

export function toggleRest(k = todayKey()) {
  if (state.rests.includes(k)) {
    state.rests = state.rests.filter((d) => d !== k);
    stamp('rests', k, false);
  } else if (restsLeft(k) > 0) {
    state.rests = [...state.rests, k].sort();
    stamp('rests', k, true);
  } else return false;
  save();
  return true;
}

// Indexed by date and rebuilt only when the list changes, so streaks over years of history stay quick.
let byDate: { list: Session[]; len: number; map: Map<string, Session[]> } | null = null;
export function sessionsOn(k: string): Session[] {
  if (!byDate || byDate.list !== state.sessions || byDate.len !== state.sessions.length) {
    const map = new Map<string, Session[]>();
    for (const s of state.sessions) map.set(s.date, [...(map.get(s.date) || []), s]);
    byDate = { list: state.sessions, len: state.sessions.length, map };
  }
  return byDate.map.get(k) || [];
}

// The first day of training (workouts or football). Kept between calls, like the index above,
// because streaks ask for it a lot.
let startMemo: { s: Session[]; sl: number; f: string[]; fl: number; first: string | null } | null = null;
export function trainingStart(): string | null {
  const m = startMemo;
  if (m && m.s === state.sessions && m.sl === state.sessions.length && m.f === state.football && m.fl === state.football.length) return m.first;
  let first: string | null = null;
  for (const d of [...state.sessions.map((s) => s.date), ...state.football]) if (!first || d < first) first = d;
  startMemo = { s: state.sessions, sl: state.sessions.length, f: state.football, fl: state.football.length, first };
  return first;
}

// The first day anything counted: training, or the first quest (from the day it was added).
export function firstDay(): string | null {
  const days = [trainingStart(), ...activeQuests().map(({ quest }) => quest.created)].filter((d): d is string => !!d).sort();
  return days[0] || null;
}

export function programWeek(k = todayKey()) {
  const start = trainingStart();
  if (!start) return 1;
  return Math.floor(daysBetween(start, k) / 7) + 1;
}

// ---------- easy weeks

export function easyWeekStart(k = todayKey()) {
  return (
    state.easyWeeks.find((s) => {
      const d = daysBetween(s, k);
      return d >= 0 && d < 7;
    }) || null
  );
}
export const isEasy = (k = todayKey()) => !!easyWeekStart(k);

export function startEasyWeek() {
  const k = todayKey();
  if (!isEasy(k)) {
    state.easyWeeks = [...state.easyWeeks, k].sort();
    stamp('easyWeeks', k, true);
  }
  save();
}
// Ending early keeps the easy week on record (so the next one isn't due straight away) by moving
// its start back so the 7 days are over. Any overlapping ones (two devices both started one) end too.
export function endEasyWeek() {
  const k = todayKey();
  const ended = addDays(k, -7);
  for (const s of state.easyWeeks.filter((d) => daysBetween(d, k) >= 0 && daysBetween(d, k) < 7)) {
    state.easyWeeks = state.easyWeeks.filter((d) => d !== s);
    stamp('easyWeeks', s, false);
  }
  if (!state.easyWeeks.includes(ended)) {
    state.easyWeeks = [...state.easyWeeks, ended].sort();
    stamp('easyWeeks', ended, true);
  }
  save();
}

export function snoozeEasyWeek(days = 7) {
  state.easySnooze = addDays(todayKey(), days);
  save();
}

// Weeks trained since the last easy week (or since starting).
export function weeksSinceEasy(k = todayKey()) {
  const past = state.easyWeeks.filter((s) => s <= k).sort();
  const from = past.length ? addDays(past[past.length - 1], 7) : trainingStart();
  if (!from) return 0;
  return Math.max(0, Math.floor(daysBetween(from, k) / 7));
}

export function easyWeekDue(k = todayKey()) {
  if (isEasy(k)) return false;
  if (state.easySnooze && k < state.easySnooze) return false;
  return weeksSinceEasy(k) >= 6;
}

// ---------- consistency

// When the workout plan was on. Every switch on or off (a plan goal added, paused, resumed,
// deleted, its plan toggled) is noted by day in stamps.planDays: date -> +time for on, -time for
// off, the last switch of a day counting. The first note also records how things were the day
// before. With no notes the plan has been as it is now all along. So pausing or moving the plan
// never rewrites the days before, and those keep the rules they had (planned rest days included).
interface PlanDays {
  start: string; // training is never asked before the first training (or today, before any)
  notes: [string, boolean][];
  now: boolean;
}
function planDays(): PlanDays {
  const notes = Object.entries(state.stamps.planDays || {})
    .map(([d, t]) => [d, t > 0] as [string, boolean])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { start: trainingStart() || todayKey(), notes, now: workoutsOn() };
}
export function trainingAsked(k: string, p = planDays()) {
  if (k < p.start) return false;
  if (!p.notes.length || k >= todayKey()) return p.now;
  let on = p.notes[0][1];
  for (const [d, v] of p.notes) {
    if (d > k) break;
    on = v;
  }
  return on;
}

// Notes a switch of the workout plan (see above). Only on a device with days behind it: a new
// device's "it was off" says nothing about an account's history. The note for the day before
// gets the smallest time, so a real switch made that day on another device wins over it.
function notePlan(wasOn: boolean, first = firstDay()) {
  const on = workoutsOn();
  if (on === wasOn) return;
  const today = todayKey();
  const notes = (state.stamps.planDays ||= {});
  if (!Object.keys(notes).length) {
    if (!first || first >= today) return;
    notes[addDays(today, -1)] = wasOn ? 1 : -1;
  }
  stamp('planDays', today, on);
}

// After taking in synced data, the plan may be on or off because the other device's copy of a
// goal won, with no note for that switch. Note it, so later days follow it. Data with no notes
// at all says the plan has been as it is now all along, so there's nothing to add (and this
// device's own state from before has nothing to say about the account's history).
export function notePlanAfterSync() {
  const notes = Object.entries(state.stamps.planDays || {}).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!notes.length) return;
  const last = notes[notes.length - 1][1] > 0;
  if (last === workoutsOn()) return;
  stamp('planDays', todayKey(), workoutsOn());
  save({ touch: false });
}

// Training counts for a day if you trained, played football, or it was a rest day (or if no
// training was asked of that day).
export function trainingCovered(k: string, p = planDays()) {
  return !trainingAsked(k, p) || sessionsOn(k).length > 0 || isFootball(k) || isRestDay(k);
}

// How a day counts for the streak:
//   done:   everything asked of it was done (the training with the workout plan, every quest due
//           that day), or nothing was asked and something got done anyway, or it's in a week
//           whose weekly targets were all met;
//   missed: something asked wasn't done, a past week's weekly target wasn't met (a quest added
//           partway through a week starts with the next one), or nothing was asked and nothing
//           was done;
//   off:    a planned day off, which neither breaks a streak nor adds to it: a day a quest on set
//           days doesn't run, or a day of this week while its weekly targets can still be met.
export type DayStatus = 'done' | 'missed' | 'off';
export function dayStatus(k: string, p = planDays()): DayStatus {
  return checkDay(k, p).status;
}

// dayStatus, plus `short`: for a day missed only because its finished week fell short of weekly
// targets, by how many times in all (the weekly day off counts one short as one missed day).
function checkDay(k: string, p: PlanDays): { status: DayStatus; short: number } {
  const quests = activeQuests()
    .map(({ quest }) => quest)
    .filter((q) => G.live(q, k));
  const due = quests.filter((q) => G.dueOn(q, k));
  if (!trainingCovered(k, p) || due.some((q) => !G.isDone(state.checks, k, q.id))) return { status: 'missed', short: 0 };
  if (trainingAsked(k, p) || due.length || active(k) || state.rests.includes(k)) return { status: 'done', short: 0 };
  const weekly = quests.flatMap((q) => (q.schedule.kind === 'weekly' ? [{ times: q.schedule.times, created: q.created, n: weekCount(q.id, k) }] : []));
  if (weekly.length) {
    if (weekly.every((q) => q.n >= q.times)) return { status: 'done', short: 0 };
    // Only once the week is over, and not for a quest added partway through it (as in consistency()).
    const mon = mondayOf(k);
    const short = mon < mondayOf(todayKey()) ? weekly.reduce((n, q) => n + (q.created <= mon ? Math.max(0, q.times - q.n) : 0), 0) : 0;
    return { status: short ? 'missed' : 'off', short };
  }
  return { status: quests.some((q) => q.schedule.kind === 'days') ? 'off' : 'missed', short: 0 };
}

export const covered = (k: string) => dayStatus(k) === 'done';

// Did anything happen on this day (a workout, football, a ticked quest or a study round)?
export const active = (k: string) => sessionsOn(k).length > 0 || isFootball(k) || Object.values(state.checks[k] || {}).some((c) => c.done) || ST.roundsOn(state.study, k) > 0;

// The weekly day off (settings.dayOff): in each Monday-to-Sunday week, the first missed day that's
// over counts as a day off for the streak ('free'), so one bad day doesn't undo weeks of work. A
// second miss that week still breaks it, and today is never forgiven while it's still going.
// It's worked out from the history, so there's nothing more to store or sync. Consistency and XP
// don't use it: a forgiven day still wasn't done.
export type StreakDay = DayStatus | 'free';
// One walk over the history: each day's status and each week's free day are worked out once,
// so streaks over years of days stay quick.
export function streakDays(p = planDays()) {
  const on = state.settings.dayOff;
  const today = todayKey();
  const start = firstDay() || today;
  const seen = new Map<string, ReturnType<typeof checkDay>>();
  const check = (k: string) => {
    let c = seen.get(k);
    if (!c) seen.set(k, (c = checkDay(k, p)));
    return c;
  };
  // A week one short of its weekly targets is one missed day, not every idle day of it: the
  // first idle day is the miss (and so can be the free day), the others are days off.
  const firstShort = (k: string) => {
    const mon = mondayOf(k);
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i);
      if (d >= start && check(d).short) return d;
    }
    return null;
  };
  const status = (k: string): DayStatus => {
    const c = check(k);
    return on && c.short === 1 && firstShort(k) !== k ? 'off' : c.status;
  };
  const frees = new Map<string, string | null>(); // Monday -> that week's free day
  const freeIn = (k: string) => {
    const mon = mondayOf(k);
    let free = frees.get(mon);
    if (free === undefined) {
      free = null;
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i);
        if (d >= today) break;
        if (d >= start && status(d) === 'missed') {
          free = d;
          break;
        }
      }
      frees.set(mon, free);
    }
    return free;
  };
  return {
    day: (k: string): StreakDay => {
      const s = status(k);
      return s === 'missed' && on && k < today && freeIn(k) === k ? 'free' : s;
    },
    // The free day used so far in k's week, or null.
    freeIn: (k: string) => (on ? freeIn(k) : null),
  };
}
export const streakDay = (k: string) => streakDays().day(k);
export const freeDayIn = (k = todayKey()) => streakDays().freeIn(k);

// Days done in a row, stepping over days off. Today only adds once done; it isn't over yet.
export function currentStreak() {
  const start = firstDay();
  if (!start) return 0;
  const day = streakDays().day;
  const today = todayKey();
  let n = day(today) === 'done' ? 1 : 0;
  for (let k = addDays(today, -1); k >= start; k = addDays(k, -1)) {
    const s = day(k);
    if (s === 'missed') break;
    if (s === 'done') n++;
  }
  return n;
}

export function bestStreak() {
  const start = firstDay();
  if (!start) return 0;
  const day = streakDays().day;
  const end = todayKey();
  let best = 0;
  let run = 0;
  for (let k = start; k <= end; k = addDays(k, 1)) {
    const s = day(k);
    if (s === 'done') best = Math.max(best, ++run);
    else if (s === 'missed' && k !== end) run = 0;
  }
  return best;
}

// Share of what was due in the last 28 days (or since starting) that got done: training
// sessions against the plan, and quests against their schedules. Today only counts once done.
export function consistency(k = todayKey()) {
  const start = firstDay();
  if (!start) return null;
  let from = addDays(k, -27);
  if (from < start) from = start;
  let due = 0;
  let done = 0;
  const p = planDays();
  if (trainingStart()) {
    if (planMode() === 'rotation') {
      let days = 0;
      let trainedDays = 0;
      for (let d = from; d <= k; d = addDays(d, 1)) {
        if (!trainingAsked(d, p)) continue;
        const trained = sessionsOn(d).length > 0 || isFootball(d);
        if (d === k && !trained) continue; // today isn't over yet
        days++;
        if (trained) trainedDays++;
      }
      const expected = (perWeek() * days) / 7;
      due += expected;
      done += Math.min(expected, trainedDays);
    } else {
      for (let d = from; d <= k; d = addDays(d, 1)) {
        if (!trainingAsked(d, p) || isRestDay(d)) continue;
        const trained = sessionsOn(d).length > 0 || isFootball(d);
        if (d === k && !trained) continue;
        due++;
        if (trained) done++;
      }
    }
  }
  for (const { quest } of activeQuests()) {
    if (quest.schedule.kind === 'weekly') {
      // Whole weeks count against the target; this week only counts what's done so far.
      for (let mon = mondayOf(from); mon <= k; mon = addDays(mon, 7)) {
        const n = weekCount(quest.id, mon);
        const thisWeek = addDays(mon, 6) >= k;
        if (mon < quest.created && !thisWeek) continue;
        const target = quest.schedule.times;
        due += thisWeek ? Math.min(n, target) : target;
        done += Math.min(n, target);
      }
      continue;
    }
    for (let d = from; d <= k; d = addDays(d, 1)) {
      if (!G.dueOn(quest, d)) continue;
      const ok = G.isDone(state.checks, d, quest.id);
      if (d === k && !ok) continue;
      due++;
      if (ok) done++;
    }
  }
  return due > 0 ? Math.min(100, Math.round((done / due) * 100)) : null;
}

export function weekSummary(k = todayKey()) {
  const mon = mondayOf(k);
  const days = [];
  let done = 0;
  // A rotation's target counts sessions (two in a day are two); a weekly plan's counts days.
  const rotation = planMode() === 'rotation';
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i);
    const n = sessionsOn(d).length;
    const trained = n > 0;
    done += rotation ? n : trained ? 1 : 0;
    days.push({
      key: d,
      planned: planMode() === 'week' ? plannedFor(d) : null,
      rest: isRestDay(d),
      trained,
      sessions: sessionsOn(d),
      football: isFootball(d),
    });
  }
  return { days, done, target: perWeek() };
}

// ---------- exercise history

const doneSets = (item: Item) => item.sets.filter((s) => s.done);
export const itemTotal = (item: Item) => doneSets(item).reduce((t, s) => t + (Number(s.r) || 0), 0);

// Most recent logged entry for an exercise, preferring the same workout
// (targets differ between days). Returns { session, item } or null.
export function lastEntry(exId: string, workoutId: string, { skipEasy = false } = {}) {
  let fallback: { session: Session; item: Item } | null = null;
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (skipEasy && s.easy) continue;
    const item = s.items.find((it) => it.ex === exId && doneSets(it).length);
    if (!item) continue;
    if (s.workout === workoutId) return { session: s, item };
    if (!fallback) fallback = { session: s, item };
  }
  return fallback;
}

// Did this entry hit the top of the range on every prescribed set?
export function hitTop(item: Item | null | undefined, slot: Slot) {
  if (!item || slot.amrap) return false;
  const sets = doneSets(item);
  return sets.length >= slot.sets && sets.every((s) => Number(s.r) >= (slot.max ?? Infinity));
}

export function levelUpDue(slot: Slot, workoutId: string) {
  if (slot.amrap) return false;
  const last = lastEntry(slot.ex, workoutId, { skipEasy: true });
  return !!last && last.session.workout === workoutId && hitTop(last.item, slot);
}

// All entries for one exercise, oldest first.
export function exerciseHistory(exId: string) {
  const out: { session: Session; item: Item }[] = [];
  for (const s of state.sessions) {
    for (const item of s.items) {
      if (item.ex === exId && doneSets(item).length) out.push({ session: s, item });
    }
  }
  return out;
}

export const exercisesWithData = () => Object.keys(EXERCISES).filter((id) => state.sessions.some((s) => s.items.some((it) => it.ex === id && doneSets(it).length)));

// ---------- player level (XP is always recomputed from the log)

export function sessionXP(s: Session) {
  const sets = s.items.reduce((n, it) => n + doneSets(it).length, 0);
  if (!sets) return 0;
  const slots = sessionSlots(s);
  // Saved targets already hold the sets asked for at the time, so a later bulk/cut switch never
  // changes the XP of old workouts.
  const full = !!slots && slots.every((slot, i) => s.items[i] && doneSets(s.items[i]).length >= (s.easy ? Math.ceil(slot.sets / 2) : slot.sets));
  return sets * 10 + 50 + (full ? 50 : 0); // 10 per set, 50 for showing up, 50 for finishing everything
}

export const FOOTBALL_XP = 30;
export const LOG_XP = 5;
export const BODY_XP = 10;
const loggedDays = () => Object.values(state.logs).filter(LC.hasCheckin).length;
// Up to two workouts a day earn XP, so a row of one-set workouts can't farm levels. Workouts from
// before 2.0, which had no such limit, keep the XP they earned then.
const XP_SESSIONS_A_DAY = 2;
const XP_CAP_FROM = Date.UTC(2026, 10, 1); // a few weeks after 2.0, so no 1.x workout is caught
function workoutXP() {
  const perDay = new Map<string, number>();
  let t = 0;
  for (const s of state.sessions) {
    const n = (perDay.get(s.date) || 0) + 1;
    perDay.set(s.date, n);
    if (n <= XP_SESSIONS_A_DAY || (s.finished || 0) < XP_CAP_FROM) t += sessionXP(s);
  }
  return t;
}
export const CHECK_XP = 10;
export const MILESTONE_XP = 100;
export const VALUE_XP = 5;
export const GOAL_XP = 300;

// 10 XP a ticked quest (+5 for reaching its amount), 100 a milestone, 5 a measure logged, 300 a goal done.
function goalXP() {
  const quests = new Map(state.goals.flatMap((g) => g.quests.map((q) => [q.id, q] as const)));
  let t = 0;
  for (const day of Object.values(state.checks)) {
    for (const [qid, c] of Object.entries(day)) {
      if (!c.done) continue;
      const target = quests.get(qid)?.amount?.target;
      t += CHECK_XP + (target && (c.amount ?? 0) >= target ? 5 : 0);
    }
  }
  for (const g of state.goals) {
    t += g.milestones.filter((m) => m.done).length * MILESTONE_XP;
    if (g.status === 'done') t += GOAL_XP;
  }
  for (const days of Object.values(state.values)) t += Object.keys(days).length * VALUE_XP;
  return t;
}

export const totalXP = () => workoutXP() + goalXP() + state.football.length * FOOTBALL_XP + loggedDays() * LOG_XP + state.body.entries.length * BODY_XP + ST.studyXP(state.study);

const RANKS: [number, string, string][] = [
  [50, 'S', 'Shadow Monarch'],
  [35, 'A', 'National Level'],
  [20, 'B', 'Elite Hunter'],
  [10, 'C', 'Relentless'],
  [5, 'D', 'Rising Hunter'],
  [1, 'E', 'Awakened'],
];

export function levelInfo(xp = totalXP()) {
  const level = Math.floor(Math.sqrt(xp / 100)) + 1;
  const base = 100 * (level - 1) ** 2;
  const next = 100 * level ** 2;
  const [, rank, title] = RANKS.find(([min]) => level >= min)!;
  return { xp, level, rank, title, into: xp - base, need: next - base, pct: Math.round(((xp - base) / (next - base)) * 100) };
}

// STR = push & pull reps, AGI = leg reps, VIT = core (holds count 1 per 3 s).
export function stats() {
  const reps = { str: 0, agi: 0, vit: 0 };
  for (const s of state.sessions) {
    for (const it of s.items) {
      const ex = EXERCISES[it.ex];
      if (!ex) continue;
      const v = itemTotal(it);
      reps[ex.stat] += ex.timed ? Math.floor(v / 3) : v;
    }
  }
  // Quests feed the stat of their goal's area: INT for learning, career, money and creative work,
  // SEN for health, mind, people and habits, VIT for fitness.
  const ticks = { int: 0, sen: 0, vit: 0 };
  const statOf = new Map(state.goals.flatMap((g) => g.quests.map((q) => [q.id, G.CATEGORIES[g.category].stat] as const)));
  for (const day of Object.values(state.checks)) for (const [qid, c] of Object.entries(day)) if (c.done && statOf.has(qid)) ticks[statOf.get(qid)!]++;
  return {
    str: 10 + Math.floor(reps.str / 50),
    agi: 10 + Math.floor(reps.agi / 40),
    vit: 10 + Math.floor(reps.vit / 25) + Math.floor(ticks.vit / 5),
    // Study rounds feed INT too, one point every five.
    int: 10 + Math.floor((ticks.int + Object.values(state.study.rounds).reduce((n, d) => n + d.n, 0)) / 5),
    sen: 10 + Math.floor(ticks.sen / 5),
  };
}

// ---------- workouts

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Plans can have a cut version: slots with `cut` use that many sets while the phase is Cut.
export const onCut = () => state.body.phase === 'cut';
export const hasCutVersion = () => Object.values(workouts()).some((w) => w.slots.some((slot) => slot.cut != null));

export function targetSets(slot: Slot, easy?: boolean) {
  const n = onCut() && slot.cut != null ? slot.cut : slot.sets;
  return easy ? Math.ceil(n / 2) : n;
}

// Pull-up bar: 'home' (always there), 'nearby' (some sessions at the bar, some at home) or 'none'.
export const needsBar = (workoutId: string) => !!workouts()[workoutId]?.slots.some((slot) => BAR_SWAPS[slot.ex]);
export const noBarByDefault = () => state.settings.bar === 'none';

// The home version of a slot: same sets, a band or floor exercise instead of the bar.
export function swapForBar(slot: Slot): Slot {
  const sw = BAR_SWAPS[slot.ex];
  if (!sw) return slot;
  const { amrap: _amrap, ...rest } = slot;
  return { ...rest, ex: sw.ex, min: sw.min, max: sw.max, note: sw.note, from: slot.ex };
}

// The slots to show for a session: the home versions when there's no bar.
export const viewSlots = (workoutId: string, noBar = noBarByDefault()) => workouts()[workoutId].slots.map((slot) => (noBar ? swapForBar(slot) : slot));

export function startWorkout(workoutId: string, { noBar = noBarByDefault() } = {}) {
  const easy = isEasy();
  const w = workouts()[workoutId];
  if (!w) return;
  // The saved copy records the sets actually asked for, so a later phase change never rewrites history.
  let slots = w.slots.map(({ cut, ...slot }) => ({ ...slot, sets: onCut() && cut != null ? cut : slot.sets })).map((slot) => (noBar ? swapForBar(slot) : slot));
  let skippedLegs = false;
  if (planMode() === 'rotation' && isFootball(todayKey())) {
    const upper = slots.filter((slot) => EXERCISES[slot.ex]?.stat !== 'agi');
    if (upper.length && upper.length < slots.length) {
      slots = upper;
      skippedLegs = true;
    }
  }
  state.active = {
    id: uid(),
    workout: workoutId,
    name: w.name,
    slots,
    skippedLegs,
    atHome: noBar && slots.some((slot) => slot.from),
    date: todayKey(),
    started: Date.now(),
    easy,
    focus: 0,
    timer: null,
    items: slots.map((slot) => {
      const last = lastEntry(slot.ex, workoutId);
      const prev = last ? doneSets(last.item) : [];
      const n = targetSets(slot, easy);
      const fallback = slot.amrap ? (prev[0]?.r ?? 5) : (slot.min ?? 8);
      return {
        ex: slot.ex,
        setup: last?.item.setup || '',
        sets: Array.from({ length: n }, (_, i) => ({ r: prev[i]?.r ?? prev[prev.length - 1]?.r ?? fallback, done: false })),
      };
    }),
  };
  save();
}

const bySessionTime = (x: Session, y: Session) => (x.date === y.date ? x.started - y.started : x.date < y.date ? -1 : 1);

export function finishWorkout(): Session | null {
  const a = state.active;
  if (!a) return null;
  const session: Session = {
    id: a.id,
    workout: a.workout,
    name: a.name,
    // The targets as asked for, without the setup notes (they're in the plan, and repeating them
    // in every past workout fills up the phone's storage over the years).
    slots: a.slots.map(({ note: _note, ...slot }) => slot),
    date: a.date,
    started: a.started,
    finished: Date.now(),
    easy: a.easy,
    ...(a.atHome ? { atHome: true as const } : {}),
    items: a.items.map((it) => ({ ex: it.ex, setup: it.setup.trim(), sets: it.sets.filter((s) => s.done).map((s) => ({ r: Number(s.r) || 0, done: true })) })),
  };
  state.sessions.push(session);
  state.sessions.sort(bySessionTime);
  state.active = null;
  used(state.goals.find((g) => g.workouts && g.status === 'active'));
  save();
  return session;
}

export function discardWorkout() {
  state.active = null;
  save();
}

export function deleteSession(id: string) {
  state.sessions = state.sessions.filter((s) => s.id !== id);
  stamp('sessions', id, false);
  save();
}

// ---------- the daily check-in: sleep (s), energy (e) and mood (m) from 1 to 5, and a few words (t)

export function setLog(k: string, patch: { s?: number | null; e?: number | null; m?: number | null; t?: string; ai?: string }) {
  const cur = state.logs[k] || {};
  state.logs[k] = { ...cur, ...patch, at: Date.now() };
  save();
}

export const recentLogs = (n = 10) =>
  Object.entries(state.logs)
    .filter(([, l]) => LC.hasCheckin(l))
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, n);

// Days in a row with a check-in: from today once there is one, else from yesterday (today isn't
// over yet).
export function checkinStreak(k = todayKey()) {
  let n = 0;
  for (let d = LC.hasCheckin(state.logs[k]) ? k : addDays(k, -1); LC.hasCheckin(state.logs[d]); d = addDays(d, -1)) n++;
  return n;
}

// ---------- body: bulk / cut phase and weigh-ins

export const PHASES: Record<string, { label: string; lo: number; hi: number; text: string }> = {
  bulk: { label: 'Bulk', lo: 0.25, hi: 0.5, text: 'gain about 0.25-0.5% of your bodyweight a week' },
  cut: { label: 'Cut', lo: -0.75, hi: -0.4, text: 'lose about 0.4-0.75% of your bodyweight a week' },
  maintain: { label: 'Maintain', lo: -0.25, hi: 0.25, text: 'stay within about 0.25% a week' },
};

export function setPhase(phase: string | null) {
  const next = phase && Object.hasOwn(PHASES, phase) ? phase : null;
  if (next === state.body.phase) return;
  state.body.phase = next;
  state.body.phaseSince = next ? todayKey() : null;
  save();
}

const num = (v: unknown, lo: number, hi: number) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10) / 10 : null;
};

export const BODY_RANGES = { weight: [25, 400], waist: [40, 250], shoulders: [60, 250] } as const;

// 'saved', 'empty' (nothing typed) or the name of the first number that's out of range.
export function addBodyEntry({ weight, waist, shoulders }: { weight?: unknown; waist?: unknown; shoulders?: unknown }, k = todayKey()): 'saved' | 'empty' | keyof typeof BODY_RANGES {
  const typed = { weight, waist, shoulders };
  const fresh = {
    weight: num(weight, ...BODY_RANGES.weight),
    waist: num(waist, ...BODY_RANGES.waist),
    shoulders: num(shoulders, ...BODY_RANGES.shoulders),
  };
  for (const f of ['weight', 'waist', 'shoulders'] as const) {
    if (String(typed[f] ?? '').trim() !== '' && fresh[f] == null) return f;
  }
  if (fresh.weight == null && fresh.waist == null && fresh.shoulders == null) return 'empty';
  // A second weigh-in on the same day only overwrites the numbers that were entered.
  const prev: Partial<BodyEntry> = state.body.entries.find((e) => e.date === k) || {};
  const entry: BodyEntry = { date: k, weight: fresh.weight ?? prev.weight ?? null, waist: fresh.waist ?? prev.waist ?? null, shoulders: fresh.shoulders ?? prev.shoulders ?? null, at: Date.now() };
  state.body.entries = state.body.entries.filter((e) => e.date !== k);
  state.body.entries.push(entry);
  state.body.entries.sort((a, b) => (a.date < b.date ? -1 : 1));
  stamp('body', k, true);
  save();
  return 'saved';
}

// Latest numbers, weekly weight trend (least squares over the last 4 weeks) and the V-taper ratio.
export function bodyStats(k = todayKey()) {
  const entries = state.body.entries;
  if (!entries.length) return { due: true } as const;
  const last = entries[entries.length - 1];
  const latest = (field: 'weight' | 'waist' | 'shoulders') => [...entries].reverse().find((e) => e[field] != null) || null;
  const w = latest('weight');
  const recent = entries.filter((e) => e.weight != null && w && daysBetween(e.date, w.date) <= 28);
  let ratePerWeek: number | null = null;
  if (recent.length >= 2 && daysBetween(recent[0].date, recent[recent.length - 1].date) >= 6) {
    const xs = recent.map((e) => daysBetween(recent[0].date, e.date));
    const ys = recent.map((e) => e.weight as number);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const slope = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0) / xs.reduce((t, x) => t + (x - mx) ** 2, 0);
    ratePerWeek = Math.round(slope * 7 * 100) / 100;
  }
  const ratePct = ratePerWeek != null && w?.weight ? Math.round((ratePerWeek / w.weight) * 1000) / 10 : null;
  const both = [...entries].reverse().find((e) => e.waist != null && e.shoulders != null);
  const phase = state.body.phase ? PHASES[state.body.phase] : null;
  // 'slow' and 'fast' are about progress toward the phase's goal: on a cut, dropping weight
  // faster than the range is "fast" even though the number is below it.
  let verdict: 'slow' | 'fast' | 'ok' | null = null;
  if (phase && ratePct != null) {
    const below = ratePct < phase.lo;
    const above = ratePct > phase.hi;
    const cut = state.body.phase === 'cut';
    verdict = below ? (cut ? 'fast' : 'slow') : above ? (cut ? 'slow' : 'fast') : 'ok';
  }
  return {
    last,
    weight: w?.weight ?? null,
    waist: latest('waist')?.waist ?? null,
    shoulders: latest('shoulders')?.shoulders ?? null,
    ratio: both ? Math.round((both.shoulders! / both.waist!) * 100) / 100 : null,
    ratePerWeek,
    ratePct,
    verdict,
    due: daysBetween(last.date, k) >= 7,
  };
}

// ---------- goals

// The goal the intro made on this device (remembered here only). On a first sign-in to an
// account that has goals already, an untouched one gives way to them (see sync.ts).
const INTRO_GOAL = 'arise-intro-goal';
export function markIntroGoal(g: Goal) {
  try {
    localStorage.setItem(INTRO_GOAL, JSON.stringify({ id: g.id, updated: g.updated }));
  } catch {}
}
// True for the intro's goal as the intro left it (any edit since changes `updated`).
export function untouchedIntroGoal(g: Goal) {
  try {
    const m = JSON.parse(localStorage.getItem(INTRO_GOAL) || 'null');
    return !!m && m.id === g.id && m.updated === g.updated;
  } catch {
    return false;
  }
}

export const goalById = (id: string) => state.goals.find((g) => g.id === id) || null;
export const activeGoals = () => state.goals.filter((g) => g.status === 'active');
export const workoutsOn = () => state.goals.some((g) => g.workouts && g.status === 'active');
export const activeQuests = () => activeGoals().flatMap((goal) => goal.quests.map((quest) => ({ goal, quest })));

// Adds or replaces a goal. Only one goal uses the workout plan at a time.
export function saveGoal(raw: unknown): Goal | null {
  const goal = G.cleanGoal({ ...(raw as object), updated: Date.now() }, todayKey());
  if (!goal) return null;
  const at = state.goals.findIndex((g) => g.id === goal.id);
  const wasOn = workoutsOn();
  if (goal.workouts) {
    state.goals = state.goals.map((g) => (g.id === goal.id || !g.workouts ? g : withoutPlan(g)));
  }
  if (at >= 0) state.goals[at] = goal;
  else state.goals.push(goal);
  stamp('goals', goal.id, true);
  notePlan(wasOn);
  save();
  return goal;
}

export function deleteGoal(id: string) {
  const wasOn = workoutsOn();
  state.goals = state.goals.filter((g) => g.id !== id);
  stamp('goals', id, false);
  notePlan(wasOn);
  save();
}

export function setGoalStatus(id: string, status: Goal['status']) {
  const g = goalById(id);
  if (g) saveGoal({ ...g, status });
}

// A goal in use (a quest ticked, a measure logged, a workout done with the plan it holds) is noted
// as there for sync, just later than the delete a backup loaded over an untouched intro notes for
// the intro's goal (see importData): that one can't take it away on the devices using it. Not
// as there now, though: a delete the Player made, always later than that, still wins over it.
function used(goal: Goal | undefined) {
  if (!goal) return;
  const m = (state.stamps.goals ||= {});
  m[goal.id] = Math.max(Math.abs(m[goal.id] || 0), goal.updated || 0) + 2;
}

// Tick a quest off (or not) for a day. `amount` for quests with one, like 30 min.
export function tick(qid: string, { done, amount }: { done: boolean; amount?: number }, k = todayKey()) {
  const day = (state.checks[k] ||= {});
  const c: G.Check = { done, at: Date.now() };
  if (amount != null && Number.isFinite(amount)) c.amount = Math.max(0, Math.min(1e6, Math.round(amount * 100) / 100));
  day[qid] = c;
  used(state.goals.find((g) => g.quests.some((q) => q.id === qid)));
  save();
}

// How many times a quest was done in the Monday-to-Sunday week of `k`.
export function weekCount(qid: string, k = todayKey()) {
  const mon = mondayOf(k);
  let n = 0;
  for (let i = 0; i < 7; i++) if (G.isDone(state.checks, addDays(mon, i), qid)) n++;
  return n;
}

// The day's list: due quests, plus weekly ones that still need doing (or were done today).
export function questsFor(k = todayKey()) {
  return activeQuests()
    .map(({ goal, quest }) => {
      const check = state.checks[k]?.[quest.id] || null;
      const week = weekCount(quest.id, k);
      return { goal, quest, check, done: !!check?.done, week };
    })
    .filter(({ quest, done, week }) => G.showOn(quest, k, week, done));
}

// How many times in a row a quest has been done when due (days), or met its weekly target (weeks).
export function questStreak(q: Quest, k = todayKey()) {
  let n = 0;
  if (q.schedule.kind === 'weekly') {
    let mon = mondayOf(k);
    if (weekCount(q.id, mon) < q.schedule.times) mon = addDays(mon, -7); // this week isn't over yet
    while (mon >= mondayOf(q.created) && weekCount(q.id, mon) >= q.schedule.times) {
      n++;
      mon = addDays(mon, -7);
    }
    return n;
  }
  let d = G.isDone(state.checks, k, q.id) || !G.dueOn(q, k) ? k : addDays(k, -1);
  for (let guard = 0; d >= q.created && guard < 3660; guard++, d = addDays(d, -1)) {
    if (!G.dueOn(q, d)) continue;
    if (!G.isDone(state.checks, d, q.id)) break;
    n++;
  }
  return n;
}

export function logValue(mid: string, v: number, k = todayKey()) {
  if (!Number.isFinite(v)) return false;
  (state.values[mid] ||= {})[k] = { v: Math.round(v * 100) / 100, at: Date.now() };
  used(state.goals.find((g) => g.measures.some((m) => m.id === mid)));
  save();
  return true;
}

export const measureSeries = (mid: string) =>
  Object.entries(state.values[mid] || {})
    .map(([date, e]) => ({ date, v: e.v }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

export function toggleMilestone(goalId: string, mid: string) {
  const g = goalById(goalId);
  if (!g) return;
  saveGoal({ ...g, milestones: g.milestones.map((m) => (m.id === mid ? { ...m, done: m.done ? undefined : todayKey() } : m)) });
}

// ---------- backup

// The saved data only: the app lock (lib/lock.ts) is kept apart and never goes in a backup.
export function exportData() {
  // Not the own storage's key, calendar links or the GitHub key: a backup file isn't encrypted
  // (lib/own-storage.ts, lib/vault.ts).
  const { active: _active, storage: _storage, vault: _vault, ...rest } = state;
  return { app: 'physical-improvement-tracker', exported: new Date().toISOString(), ...rest };
}

// Nothing of the Player's own yet: no history and no real goal (an intro that was skipped
// doesn't count). A backup loaded into a device like this is a full restore.
export const isEmpty = (s: State = state) => !s.sessions.length && !Object.keys(s.logs).length && !s.body.entries.length && !s.profile?.goal && !s.goals.length && !Object.keys(s.checks).length && !ST.hasStudy(s.study) && !Object.keys(s.todos).length && !Object.keys(s.events).length && !Object.keys(s.decisions).length && !Object.keys(s.debts).length && !Object.keys(s.groceries).length && !Object.keys(s.trackers).length;

// Anything at all of the Player's own: history of any kind, a workout in progress, a goal, a
// plan, the coach's chat, reminder texts asked for, an answer in the profile. Not what a device
// has before anyone uses it (the intro skipped at most, settings) or what the app writes by itself
// (the System's message of the day). Another account signing in asks first when there is any of
// it (see sync.ts), so one person's data never goes into another's account without a word.
export function hasOwnData(s: State = state) {
  const answered = Object.entries(s.profile || {}).some(([k, v]) => !['onboarded', 'skipped', 'updated'].includes(k) && v !== '' && !(Array.isArray(v) && !v.length));
  return !isEmpty(s) || !nothingDone(s) || answered || !!s.easySnooze || !!s.ai.nudges || !!s.active;
}

// Only what the intro set up on this device (its goal untouched, a profile, settings) and
// nothing done yet. Signing in to an account that has goals then takes the account's copy as it
// is (see sync.ts), and a backup with goals loaded here is a full restore, instead of adding the
// intro's goal next to the real ones.
export function introOnly(s: State = state) {
  return nothingDone(s) && s.goals.every((g) => untouchedIntroGoal(g));
}
// Nothing done yet: no history of any kind (goals, a profile and settings may be set up, and the
// weigh-in the intro saves with them).
export function nothingDone(s: Omit<State, 'active' | 'updatedAt'>) {
  return !s.sessions.length && !Object.keys(s.logs).length && (!s.body.entries.length || introWeighIn(s)) && !Object.keys(s.checks).length && !Object.keys(s.values).length && !s.football.length && !s.rests.length && !s.easyWeeks.length && !s.customPlan && !s.ai.chat.length && !ST.hasStudy(s.study) && !Object.keys(s.todos).length && !Object.keys(s.events).length && !Object.keys(s.decisions).length && !Object.keys(s.debts).length && !Object.keys(s.groceries).length && !Object.keys(s.trackers).length;
}
// The intro saves the weight it asks for as a weigh-in, just before its goal (system.js): the only
// one, on the day a goal was made, from before that goal was last saved.
function introWeighIn(s: Pick<State, 'body' | 'goals'>) {
  const [e, ...more] = s.body.entries;
  return !!e && !more.length && typeof e.at === 'number' && s.goals.some((g) => g.created === e.date && e.at! <= g.updated);
}
// When a copy takes the place of this device's intro (a backup's, or the account's on signing
// in), the intro's weigh-in stays: added to that copy, unless it has one that day or deleted it since.
export function withIntroWeighIn<T extends Pick<State, 'body' | 'stamps'>>(into: T, from: Pick<State, 'body' | 'stamps'> = state): T {
  const own = from.stamps.body || {};
  const at = (e: BodyEntry) => (own[e.date] > 0 ? own[e.date] : e.at || Date.now());
  const extra = from.body.entries.filter((e) => !into.body.entries.some((x) => x.date === e.date) && Math.abs(into.stamps.body?.[e.date] || 0) < at(e));
  if (!extra.length) return into;
  return {
    ...into,
    body: { ...into.body, entries: [...into.body.entries, ...extra].sort((a, b) => (a.date < b.date ? -1 : 1)) },
    stamps: { ...into.stamps, body: { ...into.stamps.body, ...Object.fromEntries(extra.map((e) => [e.date, at(e)])) } },
  };
}

// Load a backup. On an empty device (or one with only the intro done, for a backup with goals,
// as in sync.ts) it's a full restore (plan, settings and profile included); otherwise it's merged
// in, so phone + tablet histories combine and this device keeps its own plan and settings.
// Returns how many new workouts it added.
export function importData(raw: unknown): number {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { sessions?: unknown }).sessions)) throw new Error('This file is not an Arise backup.');
  const data = clean(raw);
  const before = new Set(state.sessions.map((s) => s.id));
  const firstHere = firstDay(); // this device's own days, before the backup's join them
  const added = data.sessions.filter((s) => !before.has(s.id)).length;
  // A backup from before goals gets a fitness goal made up for it on loading (see migrate). It
  // has no goals of its own to take the intro's place, so it's merged in.
  const madeUp = !Array.isArray((raw as { goals?: unknown }).goals);
  if (isEmpty() || (introOnly() && !madeUp && data.goals.length > 0)) {
    // The intro's goal gives way, also on the devices it reached already. Noted as deleted just
    // after it was made, not now: this device only knows it untouched, and any change to it on
    // another device since then wins, as does using it there (see `used`).
    const dropped = state.goals.filter((g) => !data.goals.some((x) => x.id === g.id)).map((g) => [g.id, Math.max(Math.abs(state.stamps.goals?.[g.id] || 0), g.updated || 0) + 1] as const);
    // Settings that belong to this device stay as they are, and so does the intro's weigh-in.
    const { notify, aiProvider, aiModel, aiBase, aiEngine } = state.settings;
    state = withIntroWeighIn(clean({ ...data, settings: { ...data.settings, notify, aiProvider, aiModel, aiBase, aiEngine }, active: state.active, updatedAt: state.updatedAt }), state);
    for (const s of data.sessions) stamp('sessions', s.id, true);
    for (const [id, at] of dropped) (state.stamps.goals ||= {})[id] = -at;
    // The backup's profile is this device's now, as its settings are: newer than the one it
    // replaced (the intro's, or the skipped one), which another device may still have.
    if (state.profile) state.profile = { ...state.profile, updated: Date.now() };
    save();
    return added;
  }
  const wasOn = workoutsOn();
  // A device that never had the workout plan takes the backup's plan settings with its plan.
  if (neverPlanned(state) && !neverPlanned(data)) {
    state.settings.template = data.settings.template;
    state.settings.perWeek = data.settings.perWeek;
  }
  const byId = new Map(state.sessions.map((s) => [s.id, s]));
  for (const s of data.sessions) {
    if (byId.has(s.id)) continue; // the copy on this device wins
    byId.set(s.id, s);
    stamp('sessions', s.id, true);
  }
  state.sessions = [...byId.values()].sort(bySessionTime);
  for (const c of ['football', 'easyWeeks', 'rests'] as const) {
    for (const d of data[c]) if (!state[c].includes(d)) stamp(c, d, true);
    state[c] = [...new Set([...state[c], ...data[c]])].sort();
  }
  for (const [k, l] of Object.entries(data.logs)) {
    if (!state.logs[k] || (l.at || 0) > (state.logs[k].at || 0)) state.logs[k] = l;
  }
  if (!state.profile?.goal && data.profile?.goal) state.profile = data.profile;
  const have = new Set(state.body.entries.map((e) => e.date));
  for (const e of data.body.entries) {
    if (have.has(e.date)) continue;
    const entry = cleanBodyEntry(e);
    if (entry) {
      state.body.entries.push(entry);
      stamp('body', e.date, true);
    }
  }
  state.body.entries.sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!state.body.phase && data.body.phase) {
    state.body.phase = data.body.phase;
    state.body.phaseSince = data.body.phaseSince;
  }
  if (!state.customPlan && data.customPlan) state.customPlan = data.customPlan;
  // The fitness goal made up for a backup from before goals only comes in if this device has no
  // workout goal and never deleted it; real goals always come back.
  for (const g of data.goals) {
    if (state.goals.some((x) => x.id === g.id)) continue;
    const planGoal = state.goals.some((x) => x.workouts);
    if (madeUp && g.id === 'fitness' && (planGoal || (state.stamps.goals?.fitness ?? 0) < 0)) continue;
    // Only one goal uses the workout plan.
    const { workouts: _w, ...rest } = g;
    state.goals.push(g.workouts && planGoal ? rest : g);
    stamp('goals', g.id, true);
  }
  for (const [k, day] of Object.entries(data.checks)) {
    const d = (state.checks[k] ||= {});
    for (const [qid, c] of Object.entries(day)) if (!d[qid] || c.at > d[qid].at) d[qid] = c;
  }
  for (const [mid, days] of Object.entries(data.values)) {
    const m = (state.values[mid] ||= {});
    for (const [k, v] of Object.entries(days)) if (!m[k] || v.at > m[k].at) m[k] = v;
  }
  state.study = ST.mergeStudy(state.study, data.study);
  state.todos = TD.mergeTodos(state.todos, data.todos);
  state.debts = EV2.mergeDebts(state.debts, data.debts);
  state.groceries = EV2.mergeGroceries(state.groceries, data.groceries);
  state.placeNames = PN.mergePlaceNames(state.placeNames, data.placeNames);
  state.people = mergePeople(state.people, data.people);
  state.moneyCats = MN.mergeMoneyCats(state.moneyCats, data.moneyCats);
  state.site = mergeSite(state.site, data.site);
  state.trackers = TK.mergeTrackers(state.trackers, data.trackers);
  state.events = EV.mergeEvents(state.events, data.events);
  state.decisions = DC.mergeDecisions(state.decisions, data.decisions);
  state.dismissed = DC.mergeDismissed(state.dismissed, data.dismissed);
  // The coach, as sync combines it (lib/merge.ts): every chat message from both, minus anything
  // deleted (lib/chats.ts); each day's System message and the nudges, the later ones; and
  // the easy week snoozed as long as either says.
  // A chat deleted in either goes, as does everything from before a "Forget every chat".
  const marks = (state.stamps.chat ||= {});
  for (const [k, v] of Object.entries(data.stamps.chat || {})) if (k === 'cleared' ? v > (marks.cleared || 0) : Math.abs(v) > Math.abs(marks[k] || 0)) marks[k] = v;
  state.ai.chat = mergeChat(data.ai.chat, state.ai.chat, state.stamps);
  state.ai.chatNames = CH.mergeChatNames(state.ai.chatNames, data.ai.chatNames, state.stamps);
  state.ai.daily = mergeDaily(data.ai.daily, state.ai.daily);
  if (data.ai.nudges && (!state.ai.nudges || data.ai.nudges.at > state.ai.nudges.at)) state.ai.nudges = data.ai.nudges;
  if (data.easySnooze && (!state.easySnooze || data.easySnooze > state.easySnooze)) state.easySnooze = data.easySnooze;
  // When the plan was on: the backup's record for the days before this device's own, this
  // device's from then on, and today's switch if the backup's goals turned the plan on.
  const today = todayKey();
  const from = firstHere && firstHere < today ? firstHere : today;
  if (!neverPlanned(data)) state.stamps.planDays = splicePlanDays(data.stamps.planDays || {}, planOn(data), state.stamps.planDays || {}, wasOn, from);
  if (workoutsOn() !== wasOn) stamp('planDays', today, workoutsOn());
  save();
  return added;
}

// The data on this device is going ("Erase all data", signing out with the data removed, or
// another account's data taking its place): what this device keeps beside it for the person it
// belonged to (the life log in src/life, linked accounts' sign-ins) goes too. Told before the
// data goes. `keepsDevice`: another account's data takes its place, and this device's own
// settings (notifications, which AI) stay.
const resets: ((keepsDevice: boolean) => void)[] = [];
export const onReset = (fn: (keepsDevice: boolean) => void) => resets.push(fn);
const reset = (keepsDevice = false) => {
  for (const fn of resets) {
    try {
      fn(keepsDevice);
    } catch {}
  }
};

export function resetAll() {
  reset();
  state = blank();
  save();
}

// A fresh start for another account's data (the Player chose to replace what's on this device).
// This device's own settings (notifications, which AI) stay.
export function resetKeepingDevice() {
  const { notify, aiProvider, aiModel, aiBase, aiEngine } = state.settings;
  reset(true);
  state = blank();
  Object.assign(state.settings, { notify, aiProvider, aiModel, aiBase, aiEngine });
  save();
}

// ---------- to-dos (lib/todos.ts): one-off things to do, with a day if they have one

const todoId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const todosFor = (k: string) => TD.forDay(state.todos, k, (t) => keyOf(new Date(t)));

// Adds one; `id` keeps one from the web connector from being added twice. The new to-do, or null
// when there's nothing to add (or that id is there already).
export function addTodo({ title, day, time, from, id }: { title: string; day?: string; time?: string; from?: string; id?: string }): TD.Todo | null {
  const key = id || todoId();
  if (state.todos[key]) return null;
  const now = Date.now();
  const t = TD.cleanTodo({ id: key, title, day, time, from, created: now, at: now });
  if (!t) return null;
  state.todos = TD.cleanTodos({ ...state.todos, [key]: t }); // (in their saved order)
  save();
  return t;
}

export function setTodoDone(id: string, done: boolean) {
  const t = state.todos[id];
  if (!t || t.gone) return;
  const now = Date.now();
  const { done: _d, ...rest } = t;
  // On Your list: one that's opened again is being worked on again.
  if (!done && t.area && TRK.closes(t.area, TRK.stageOf(t))) rest.stage = 'doing';
  state.todos = TD.cleanTodos({ ...state.todos, [id]: { ...rest, ...(done ? { done: now } : {}), at: now } });
  save();
}

export function editTodo(id: string, patch: { title?: string; day?: string | null; time?: string | null; big?: boolean }) {
  const t = state.todos[id];
  if (!t || t.gone) return;
  const next = TD.cleanTodo({ ...t, ...(patch.title != null ? { title: patch.title } : {}), day: patch.day === null ? undefined : (patch.day ?? t.day), time: patch.time === null ? undefined : (patch.time ?? t.time), big: patch.big == null ? t.big : patch.big || undefined, at: Date.now() });
  if (!next) return;
  state.todos = TD.cleanTodos({ ...state.todos, [id]: next });
  save();
}

// ---------- Your list (lib/tracked.ts): to-dos with an area

type ItemFields = { title?: string; area?: TRK.Area; stage?: TRK.Stage; day?: string | null; time?: string | null; next?: string | null; url?: string | null; notes?: string | null; big?: boolean };
const putTodo = (t: TD.Todo | null) => {
  if (!t) return null;
  state.todos = TD.cleanTodos({ ...state.todos, [t.id]: t });
  save();
  return t;
};
// Closed when where it stands says so, and open again when it's moved back.
const doneFor = (t: { area?: TRK.Area; stage?: TRK.Stage; done?: number }, was: TRK.Stage | null) => {
  const stage = t.stage || 'idea';
  if (stage === was) return t.done;
  return TRK.closes(t.area!, stage) ? t.done || Date.now() : undefined;
};

export function addItem(f: ItemFields & { title: string; area: TRK.Area; id?: string; from?: string }): TD.Todo | null {
  const id = f.id || todoId();
  if (state.todos[id] && !state.todos[id].gone) return null;
  const now = Date.now();
  return putTodo(TD.cleanTodo({ ...f, id, done: doneFor(f, null), created: now, at: now }));
}

export function editItem(id: string, f: ItemFields): TD.Todo | null {
  const t = state.todos[id];
  if (!t || t.gone || !t.area) return null;
  const next = { ...t, ...f, at: Date.now() } as Record<string, unknown>;
  next.done = doneFor(next as never, TRK.stageOf(t));
  return putTodo(TD.cleanTodo(next));
}

// Done on its date (lib/tracked.ts step): it moves on, and the date and next step are used up.
// Gives what was done, and how to take it back.
export function stepItem(id: string): { label: string; undo: () => void } | null {
  const t = state.todos[id];
  if (!t || t.gone || t.done || !TRK.isItem(t)) return null;
  const s = TRK.step(t);
  const { day: _d, time: _t, next: _n, ...rest } = t;
  putTodo(TD.cleanTodo({ ...rest, stage: s.stage, ...(s.done ? { done: Date.now() } : {}), at: Date.now() }));
  return { label: s.label, undo: () => putBack(t) };
}
// As it was, for Undo.
export const putBack = (t: TD.Todo) => void putTodo(TD.cleanTodo({ ...t, at: Date.now() }));

export function removeTodo(id: string) {
  const t = state.todos[id];
  if (!t || t.gone) return;
  state.todos = TD.cleanTodos({ ...state.todos, [id]: { id, title: '', created: t.created, at: Date.now(), gone: true } });
  save();
}

// ---------- names for places (lib/place-names.ts): "Home", "Lab", synced with the rest

export const placeNames = () => state.placeNames;

// Names the place kept under `key` (no name: takes its name away). False if the key isn't a place.
export function namePlace(key: string, name: string): boolean {
  const next = PN.setPlaceName(state.placeNames, key, name);
  if (!next) return false;
  if (next === state.placeNames) return true;
  state.placeNames = next;
  save();
  return true;
}

// ---------- their own categories on the Money screen (lib/money.ts), synced with the rest

export const moneyCats = () => state.moneyCats;

// Puts a merchant in a category (null: back to Arise's own guess). False if either isn't one.
export function setMoneyCat(key: string, cat: MN.Cat | null): boolean {
  const next = MN.setMoneyCat(state.moneyCats, key, cat);
  if (!next) return false;
  if (next === state.moneyCats) return true;
  state.moneyCats = next;
  save();
  return true;
}

// ---------- Your website (lib/site.ts), synced with the rest

export const site = () => state.site;
export function saveSite(next: Site) {
  if (next === state.site) return;
  state.site = cleanSite(next);
  save();
}

// ---------- your own trackers (lib/trackers.ts), synced with the rest

export const trackersList = () => TK.liveTrackers(state.trackers);
export const tracker = (id: string): TK.Tracker | null => (state.trackers[id] && !state.trackers[id].gone ? state.trackers[id] : null);

function putTracker(t: TK.Tracker | null): TK.Tracker | null {
  if (!t) return null;
  state.trackers = TK.cleanTrackers({ ...state.trackers, [t.id]: t });
  save();
  return state.trackers[t.id] || null;
}

// A new tracker from a layout (a template's, an AI's or a plain count). Null if it couldn't be made.
export function addTracker(layout: TK.Layout, { pinned = false } = {}): TK.Tracker | null {
  if (TK.liveTrackers(state.trackers).length >= TK.MAX_TRACKERS) return null;
  const t = TK.trackerFrom(layout);
  if (!t) return null;
  return putTracker(pinned ? { ...t, pinned: true } : t);
}

// Its name, blocks or pin changed.
export function editTracker(id: string, patch: { title?: string; blocks?: TK.Block[]; pinned?: boolean }): TK.Tracker | null {
  const t = tracker(id);
  if (!t) return null;
  const { pinned: _p, ...rest } = t;
  const pinned = patch.pinned ?? !!t.pinned;
  return putTracker(TK.cleanTracker({ ...rest, ...(patch.title != null ? { title: patch.title } : {}), ...(patch.blocks ? { blocks: patch.blocks } : {}), ...(pinned ? { pinned: true } : {}), at: Date.now() }));
}

// Deletes it; gives back what was there, for Undo (restoreTracker).
export function removeTracker(id: string): TK.Tracker | null {
  const t = tracker(id);
  if (!t) return null;
  state.trackers = TK.cleanTrackers({ ...state.trackers, [id]: { id, title: '', blocks: [], created: t.created, at: Date.now(), gone: true, entries: {}, items: {} } });
  save();
  return t;
}
export const restoreTracker = (t: TK.Tracker) => putTracker({ ...t, at: Date.now() });

export function addTrackerEntry(id: string, b: string, n: number, { day = todayKey(), note = '' }: { day?: string; note?: string } = {}): TK.Entry | null {
  const t = tracker(id);
  if (!t || !t.blocks.some((x) => x.id === b && (x.kind === 'count' || x.kind === 'log'))) return null;
  const e = TK.cleanEntry({ id: `e${TK.newId()}`, b, day, n, note, at: Date.now() });
  if (!e) return null;
  putTracker({ ...t, entries: { ...t.entries, [e.id]: e } });
  return e;
}

// Takes an entry away; gives it back, for Undo (restoreTrackerEntry).
export function removeTrackerEntry(id: string, eid: string): TK.Entry | null {
  const t = tracker(id);
  const e = t?.entries[eid];
  if (!t || !e || e.gone) return null;
  putTracker({ ...t, entries: { ...t.entries, [eid]: { id: eid, b: e.b, day: e.day, n: 0, at: Date.now(), gone: true } } });
  return e;
}
export function restoreTrackerEntry(id: string, e: TK.Entry) {
  const t = tracker(id);
  if (t) putTracker({ ...t, entries: { ...t.entries, [e.id]: { ...e, at: Date.now() } } });
}

// Adds to a list or checklist; how many were added.
export function addTrackerItems(id: string, b: string, texts: string[]): number {
  const t = tracker(id);
  if (!t || !t.blocks.some((x) => x.id === b && (x.kind === 'list' || x.kind === 'check'))) return 0;
  const now = Date.now();
  const items = { ...t.items };
  let n = 0;
  for (const text of texts) {
    const item = TK.cleanItem({ id: `i${TK.newId()}${n}`, b, text, created: now + n, at: now });
    if (!item) continue;
    items[item.id] = item;
    n++;
  }
  if (n) putTracker({ ...t, items });
  return n;
}

export function tickTrackerItem(id: string, iid: string, done: boolean) {
  const t = tracker(id);
  const i = t?.items[iid];
  if (!t || !i || i.gone) return;
  const now = Date.now();
  const { done: _d, ...rest } = i;
  putTracker({ ...t, items: { ...t.items, [iid]: { ...rest, ...(done ? { done: now } : {}), at: now } } });
}

export function removeTrackerItem(id: string, iid: string): TK.Item | null {
  const t = tracker(id);
  const i = t?.items[iid];
  if (!t || !i || i.gone) return null;
  putTracker({ ...t, items: { ...t.items, [iid]: { id: iid, b: i.b, text: '', created: i.created, at: Date.now(), gone: true } } });
  return i;
}
export function restoreTrackerItem(id: string, i: TK.Item) {
  const t = tracker(id);
  if (t) putTracker({ ...t, items: { ...t.items, [i.id]: { ...i, at: Date.now() } } });
}

// ---------- money owed and groceries (lib/everyday.ts)

export type { Debt, Grocery, Balance, Dir } from './lib/everyday';
export const currency = () => state.settings.currency || EV2.currencyFor(globalThis.navigator?.language || '');
export const balances = () => EV2.balances(state.debts);
export const groceriesList = () => EV2.liveGroceries(state.groceries).sort((a, b) => (a.got ? 1 : 0) - (b.got ? 1 : 0) || (a.got || 0) - (b.got || 0) || a.created - b.created);

export function addDebt(input: { who: string; amount: number; cur?: string; dir: EV2.Dir; what?: string; due?: string }): EV2.Debt | null {
  const now = Date.now();
  const id = `d${EV2.newId()}`;
  const d = EV2.cleanDebt({ ...input, cur: input.cur || currency(), id, created: now, at: now });
  if (!d) return null;
  state.debts = EV2.cleanDebts({ ...state.debts, [id]: d });
  save();
  return d;
}

// Part of a debt paid back: what's left stays owed; all of it settles it.
export function payDebt(id: string, amount: number) {
  const d = state.debts[id];
  if (!d || d.gone || d.settled || !(amount > 0)) return;
  const paid = Math.round(((d.paid || 0) + amount) * 100) / 100;
  if (paid >= d.amount) return settleDebt(id);
  state.debts = EV2.cleanDebts({ ...state.debts, [id]: { ...d, paid, at: Date.now() } });
  save();
}

export function settleDebt(id: string, settled = true) {
  const d = state.debts[id];
  if (!d || d.gone) return;
  const now = Date.now();
  const { settled: _s, ...rest } = d;
  state.debts = EV2.cleanDebts({ ...state.debts, [id]: { ...rest, ...(settled ? { settled: now } : {}), at: now } });
  save();
}

export function removeDebt(id: string) {
  const d = state.debts[id];
  if (!d || d.gone) return;
  state.debts = EV2.cleanDebts({ ...state.debts, [id]: { id, gone: true, created: d.created, at: Date.now() } });
  save();
}

// Adds what isn't on the list yet (by name); one bought already goes back on the list. How many.
export function addGroceries(items: { name: string; qty?: string }[]): number {
  const now = Date.now();
  const next: Record<string, unknown> = { ...state.groceries };
  const have = new Map(EV2.liveGroceries(state.groceries).map((g) => [g.name.toLowerCase(), g]));
  let n = 0;
  for (const it of items) {
    const name = EV2.line(it.name, 80);
    if (!name) continue;
    const was = have.get(name.toLowerCase());
    if (was && !was.got) continue;
    const id = was ? was.id : `g${EV2.newId()}${n}`;
    // (A millisecond apart, so they keep the order they were written in.)
    next[id] = { id, name, ...(it.qty ? { qty: it.qty } : {}), created: was ? was.created : now + n, at: now };
    n++;
  }
  if (!n) return 0;
  state.groceries = EV2.cleanGroceries(next);
  save();
  return n;
}

export function setGot(id: string, got: boolean) {
  const g = state.groceries[id];
  if (!g || g.gone) return;
  const now = Date.now();
  const { got: _g, ...rest } = g;
  state.groceries = EV2.cleanGroceries({ ...state.groceries, [id]: { ...rest, ...(got ? { got: now } : {}), at: now } });
  save();
}

export function removeGroceries(ids: string[]) {
  const now = Date.now();
  const next: Record<string, unknown> = { ...state.groceries };
  for (const id of ids) {
    const g = state.groceries[id];
    if (g && !g.gone) next[id] = { id, gone: true, created: g.created, at: now };
  }
  state.groceries = EV2.cleanGroceries(next);
  save();
}

// To-dos read from a calendar file (lib/events-ics.ts): new ones added, ones read before changed
// to what the file says now. One ticked off here stays done, and one deleted here stays deleted.
// How many came in.
export function importTodos(list: TD.Todo[]): number {
  const now = Date.now();
  const next: Record<string, unknown> = { ...state.todos };
  let n = 0;
  for (const t of list) {
    const was = state.todos[t.id];
    if (was?.gone) continue;
    next[t.id] = { ...t, created: was ? was.created : now, at: now, ...(was?.done && !t.done ? { done: was.done } : {}) };
    n++;
  }
  state.todos = TD.cleanTodos(next);
  save();
  return n;
}

// ---------- your own calendar events (lib/events.ts)

export type { CalEvent, Change, Occurrence } from './lib/events';

// The times of your events that overlap from..to (moments).
export const eventsBetween = (from: number, to: number) => EV.occurrences(state.events, from, to);
export const eventsOn = (k: string) => EV.onDay(state.events, k);

function putEvent(raw: Record<string, unknown>): EV.CalEvent | null {
  const e = EV.cleanEvent(raw);
  if (!e) return null;
  state.events = EV.cleanEvents({ ...state.events, [e.id]: e });
  save();
  return state.events[e.id] || null;
}

// Adds one; `id` keeps one from being added twice. The new event, or null when it isn't right.
export function addEvent(input: Omit<Partial<EV.CalEvent>, 'created' | 'at' | 'gone'>): EV.CalEvent | null {
  const id = input.id || EV.newEventId();
  if (state.events[id] && !state.events[id].gone) return null;
  const now = Date.now();
  return putEvent({ ...input, id, created: now, at: now });
}

// Changes every time of it: what's given replaces what was (a field left out is cleared).
export function updateEvent(id: string, next: Omit<Partial<EV.CalEvent>, 'id' | 'created' | 'at' | 'gone'>): EV.CalEvent | null {
  const e = state.events[id];
  if (!e || e.gone) return null;
  // A plan with someone (lib/plans.ts) stays, unless `next` says otherwise.
  return putEvent({ plan: e.plan, ...next, id, created: e.created, from: e.from, of: e.of, at: Date.now() });
}

// The plan an event has with someone (lib/plan-link.ts), set or taken off. Nothing else changes.
export function setEventPlan(id: string, plan: EV.CalEvent['plan']): EV.CalEvent | null {
  const e = state.events[id];
  if (!e || e.gone) return null;
  return putEvent({ ...e, plan, at: Date.now() });
}

// The other calendars' events, without the ones changed or called off here (they're your own now).
export function notStoodIn<T extends { id: string }>(list: T[]): T[] {
  const s = EV.standIns(state.events);
  return s.size ? list.filter((e) => !s.has(e.id)) : list;
}
export const standInFor = (linkedId: string) => Object.values(state.events).find((e) => !e.gone && e.of === linkedId) || null;

export function removeEvent(id: string) {
  const e = state.events[id];
  if (!e || e.gone) return;
  state.events = EV.cleanEvents({ ...state.events, [id]: { id, title: '', start: '', created: e.created, at: Date.now(), gone: true } });
  save();
}

// The deadline of an event, done or not done after all. Nothing else changes. False when it has none.
export function setEventDone(id: string, done: boolean): boolean {
  const e = state.events[id];
  if (!e || e.gone || !e.by) return false;
  const { done: _d, ...by } = e.by;
  return !!putEvent({ ...e, by: { ...by, ...(done ? { done: Date.now() } : {}) }, at: Date.now() });
}

// One time of a repeating event: left out, or changed on its own.
export function skipEventTime(id: string, key: string) {
  const e = state.events[id];
  if (!e || e.gone || !e.repeat) return;
  const changes = { ...(e.changes || {}) };
  delete changes[key];
  putEvent({ ...e, skip: [...(e.skip || []), key], changes, at: Date.now() });
}
export function changeEventTime(id: string, key: string, change: EV.Change) {
  const e = state.events[id];
  if (!e || e.gone || !e.repeat) return null;
  return putEvent({ ...e, changes: { ...(e.changes || {}), [key]: change }, at: Date.now() });
}

// Events read from a calendar file: new ones added, ones read before changed. How many came in.
export function importEvents(list: EV.CalEvent[]): number {
  const now = Date.now();
  const next: Record<string, unknown> = { ...state.events };
  for (const e of list) {
    const was = state.events[e.id];
    const here = was && !was.gone ? was : null;
    // What they set here stays when the file doesn't say: where it stands, the link, the deadline
    // and that it was done.
    const by = !e.by ? here?.by : here?.by?.done && !e.by.done && here.by.day === e.by.day && here.by.what === e.by.what ? here.by : e.by;
    next[e.id] = { ...(here?.url ? { url: here.url } : {}), ...(here?.status ? { status: here.status } : {}), ...e, ...(by ? { by } : {}), created: here ? here.created : now, at: now };
  }
  state.events = EV.cleanEvents(next);
  save();
  return list.length;
}

// ---------- the Player's own storage for photos and files (lib/own-storage.ts)

export const ownStorage = () => (OS.isOn(state.storage) ? state.storage : null);
export function setOwnStorage(s: OS.OwnStorage) {
  state.storage = OS.cleanOwnStorage({ ...s, at: Math.max(Date.now(), (state.storage?.at || 0) + 1) });
  save();
}
export function removeOwnStorage() {
  state.storage = { account: '', bucket: '', keyId: '', secret: '', at: Math.max(Date.now(), (state.storage?.at || 0) + 1), off: true };
  save();
}

// ---------- calendar links and the GitHub key, kept in the account (lib/vault.ts)

export const vault = () => state.vault;
const next = (old?: { at: number } | null) => Math.max(Date.now(), (old?.at || 0) + 1);
// Saves a calendar added by its link (or its new name), or takes it out with `null`.
export function keepFeed(id: string, f: Omit<VV.VaultFeed, 'at' | 'off'> | null) {
  const old = state.vault.feeds[id];
  const now = next(old);
  if (!f && (!old || old.off)) return;
  if (f && old && !old.off && old.url === f.url && old.name === f.name && old.named === f.named && old.helper === f.helper) return;
  const v = VV.cleanVault({ ...state.vault, feeds: { ...state.vault.feeds, [id]: f ? { ...f, at: now } : { at: now, off: true } } });
  if (!v.feeds[id]) return; // not a link that can be kept
  state.vault = v;
  save();
}
export function keepGithubKey(token: string) {
  const now = next(state.vault.github);
  if (token ? VV.githubToken(state.vault) === token : !VV.githubToken(state.vault)) return;
  state.vault = { ...state.vault, github: token ? { token, at: now } : { token: '', at: now, off: true } };
  save();
}

// ---------- decisions (lib/decisions.ts) and early warnings put away (lib/ahead.ts)

export type { Decision, Option as DecisionOption, Outcome } from './lib/decisions';
export const decisionsList = () => DC.liveDecisions(state.decisions);
export const decisionsDue = (k = todayKey()) => DC.dueBack(state.decisions, k);

function putDecision(raw: Record<string, unknown>): DC.Decision | null {
  const d = DC.cleanDecision(raw);
  if (!d) return null;
  state.decisions = DC.cleanDecisions({ ...state.decisions, [d.id]: d });
  save();
  return state.decisions[d.id] || null;
}

// Saves a new one; `id` keeps one from being saved twice.
export function addDecision(input: Omit<Partial<DC.Decision>, 'created' | 'at' | 'gone'>): DC.Decision | null {
  const id = input.id || DC.newDecisionId();
  if (state.decisions[id] && !state.decisions[id].gone) return null;
  const now = Date.now();
  return putDecision({ ...input, id, created: now, at: now });
}

// Changes some of it (a field set to null is cleared).
export function updateDecision(id: string, patch: Partial<Record<keyof DC.Decision, unknown>>): DC.Decision | null {
  const d = state.decisions[id];
  if (!d || d.gone) return null;
  const next: Record<string, unknown> = { ...d };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return putDecision({ ...next, id, created: d.created, at: Date.now() });
}

export function removeDecision(id: string) {
  const d = state.decisions[id];
  if (!d || d.gone) return;
  state.decisions = DC.cleanDecisions({ ...state.decisions, [id]: { id, question: '', options: [], created: d.created, at: Date.now(), gone: true } });
  save();
}

export function dismissWarning(id: string) {
  state.dismissed = DC.cleanDismissed({ ...state.dismissed, [id]: Date.now() });
  save();
}

export function dismissAll(ids: readonly string[]) {
  const now = Date.now();
  state.dismissed = DC.cleanDismissed({ ...state.dismissed, ...Object.fromEntries(ids.map((id) => [id, now])) });
  save();
}

export function undismiss(ids: readonly string[]) {
  const gone = new Set(ids);
  state.dismissed = Object.fromEntries(Object.entries(state.dismissed).filter(([k]) => !gone.has(k)));
  save();
}

// ---------- study (lib/study.ts): the link to the Player's study pack, and how it's going

export function setStudyLink(link: string) {
  state.study.link = link;
  state.study.linkAt = Date.now();
  save();
}

// One answer to a card: right or not. The first answer in a round is the one that counts.
export function studyAnswer(cardId: string, right: boolean) {
  const at = Date.now();
  state.study.cards[cardId] = ST.answer(state.study.cards[cardId], right, todayKey(), at);
  save();
}

// A finished round: one more for today, with its first answers right out of all.
export function studyRound(right: number, total: number) {
  const k = todayKey();
  const d = state.study.rounds[k] || { n: 0, right: 0, total: 0, at: 0 };
  state.study.rounds[k] = { n: d.n + 1, right: d.right + right, total: d.total + total, at: Date.now() };
  save();
}
