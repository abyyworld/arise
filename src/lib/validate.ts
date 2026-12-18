// One gate for all data that comes from outside this running app: a backup file, the cloud copy,
// the iPhone app's data file, and even this device's own storage (which an older version or a
// browser extension could have left in a bad state).
//
// Everything is rebuilt from a whitelist: each field is type-checked, numbers are clamped, text is
// capped in length, ids must match a strict pattern, and anything unknown is dropped. Screens can
// then rely on numbers being numbers and ids being plain, so imported data can't inject HTML into
// the page or leave the app unable to start.

import { TEMPLATES } from '../program.js';
import { cleanSlot, int, isDate, isExercise, normalizePlan, str, type Plan, type Slot } from './clean';
import { cleanChecks, cleanGoal, cleanValues, type Checks, type Goal, type Values } from './goals';
import type { LifeEvent, LifeKind, LifeSource, LifeTier } from '../life/types';
import { LIFE_KINDS, LIFE_SOURCES, floorTier } from '../life/tiers';
import { cleanPauses, type Pause } from './pause';
import { cleanBy } from '../life/strength';
import { ABOUT_DEFAULT, cleanChoice, cleanRules, LINK_DEFAULT, type MeChoice, type MeRules } from './me';
import { ASK_WANTS, cleanEntry, type AskWant, type FeedEntry } from './feed';
import type { SavedFile } from './me-files';
import { cleanLife, cleanLifeBefore, isArea, type AreaId } from './life-check';
import { cleanStudy, type Study } from './study';
import { cleanTodos, type Todos } from './todos';
import { cleanDebts, cleanGroceries, type Debts, type Groceries } from './everyday';
import { cleanEvents, type CalEvents } from './events';
import { cleanDecisions, cleanDismissed, type Decisions, type Dismissed } from './decisions';
import { cleanTopics, type Topic } from './nudge-topics';
import { cleanOwnStorage, type OwnStorage } from './own-storage';
import { cleanVault, type Vault } from './vault';
import { cleanPlaceNames, type PlaceNames } from './place-names';
import { cleanPeople, type People } from './people';
import { cleanMoneyCats, type MoneyCats } from './money';
import { cleanSite, type Site } from './site';
import { cleanTrackers, type Trackers } from './trackers';
import { CHAT_MAX, FIRST, cleanChatNames, isChatId, type ChatMsg } from './chats';
import { cleanMailPick, type MailPick } from './me-mail';

export { DATE, isDate } from './clean';
const ID = /^[a-z0-9]{1,32}$/i;
const WORKOUT_ID = /^[A-Za-z0-9_]{1,24}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Kept in step with PROVIDERS in ai.js; an unknown one falls back to "work it out from the key".
export const AI_PROVIDERS = ['', 'anthropic', 'google', 'openai', 'openrouter', 'groq', 'cerebras', 'mistral', 'github', 'sambanova', 'nvidia', 'huggingface', 'cohere', 'custom'];
const AI_BASE = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$))[^\s"'<>`]{0,300}$/;
const AI_MODEL = /^[\w.:/@+-]{0,120}$/;
const PHASES = ['bulk', 'cut', 'maintain'];
// How the app looks (src/look.ts): the Arise look following the device, always light or always
// dark, or 'system', the original Solo Leveling look.
export const LOOKS = ['auto', 'light', 'dark', 'system'] as const;
export type Look = (typeof LOOKS)[number];
const MAX_SESSIONS = 20000;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, lo: number, hi: number): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * 10) / 10 : null;
};
const time = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 8.64e15 ? v : 0);
const bool = (v: unknown) => v === true;
const dates = (v: unknown) => [...new Set(arr(v).filter(isDate))].sort();
const strList = (v: unknown, n: number, max: number) =>
  arr(v)
    .filter((x): x is string => typeof x === 'string')
    .slice(0, n)
    .map((x) => x.slice(0, max));

export interface Settings {
  restBig: number;
  restSmall: number;
  sound: boolean;
  vibrate: boolean;
  name: string;
  remindAt: string;
  aiDaily: boolean;
  template: string;
  perWeek: number;
  notify: boolean;
  evening: boolean;
  eveningAt: string;
  aiProvider: string;
  aiModel: string;
  aiBase: string;
  aiEngine: '' | 'private' | 'device' | 'local' | 'free' | 'own' | 'tab'; // on this device only (never synced)
  bar: 'home' | 'nearby' | 'none';
  dayOff: boolean;
  privateModel: string; // the private AI's model, picked by the Player; '' is the recommended one
  freeModel: string; // the same for the free AI
  look: Look;
  // The journal and its notifications (src/life/diary.ts, src/reminders.js).
  checkin: boolean; // the evening check-in: "How was today?"
  checkinAt: string;
  recap: boolean; // the morning "Yesterday": a line from yesterday's journal
  recapAt: string; // '' = at the morning reminder's time
  notifyDetails: boolean; // what the journal says may show on the lock screen (off: plain words only)
  journalVoice: 'first' | 'you'; // the AI journal says "I" (like a real journal) or "you"
  // Next-step messages (lib/ahead.ts): how many a day, and the hours Arise stays quiet.
  nudges: number; // 0 to 5
  quietFrom: string;
  quietTo: string;
  nudgeOff: Topic[]; // topics of next-step messages turned off (lib/nudge-topics.ts)
  nudgeUrgent: boolean; // only the urgent next-step messages
  quietAll: boolean; // the quiet hours hold for to-dos, events, deadlines and next steps (lib/quiet.ts)
  calRemind: number; // events in other calendars: minutes before one with a time (-1: off)
  bestTime: '' | 'morning' | 'afternoon' | 'evening'; // when they think best ('' = worked out)
  currency: string; // for money owed: ISO code ('' = from the device's region)
  voice: string; // a sample of how they write, for Write it my way ('' = none)
  briefAt: string; // the morning brief's time, HH:MM ('' = off)
  // Pause everything (src/life/pause.ts): when nothing was noted, on any device. Left out when none.
  pauses?: Pause[];
}

export function cleanSettings(raw: unknown, d: Settings): Settings {
  const s = obj(raw);
  const pick = <T>(v: unknown, ok: (x: unknown) => boolean, dflt: T): T => (ok(v) ? (v as T) : dflt);
  const isBool = (x: unknown) => typeof x === 'boolean';
  const isModel = (x: unknown) => typeof x === 'string' && AI_MODEL.test(x);
  return {
    restBig: int(s.restBig ?? d.restBig, 15, 600, d.restBig),
    restSmall: int(s.restSmall ?? d.restSmall, 15, 600, d.restSmall),
    sound: pick(s.sound, isBool, d.sound),
    vibrate: pick(s.vibrate, isBool, d.vibrate),
    name: str(s.name ?? d.name, 24),
    remindAt: pick(s.remindAt, (x) => typeof x === 'string' && TIME.test(x), d.remindAt),
    aiDaily: pick(s.aiDaily, isBool, d.aiDaily),
    template: pick(s.template, (x) => typeof x === 'string' && Object.hasOwn(TEMPLATES, x), d.template),
    perWeek: int(s.perWeek ?? d.perWeek, 3, 7, d.perWeek),
    notify: pick(s.notify, isBool, d.notify),
    evening: pick(s.evening, isBool, d.evening),
    eveningAt: pick(s.eveningAt, (x) => typeof x === 'string' && TIME.test(x), d.eveningAt),
    aiProvider: pick(s.aiProvider, (x) => AI_PROVIDERS.includes(x as string), d.aiProvider),
    aiModel: pick(s.aiModel, isModel, d.aiModel),
    aiBase: pick(s.aiBase, (x) => typeof x === 'string' && (x === '' || AI_BASE.test(x)), d.aiBase),
    aiEngine: pick(s.aiEngine, (x) => ['', 'private', 'device', 'local', 'free', 'own', 'tab'].includes(x as string), d.aiEngine),
    bar: pick(s.bar, (x) => ['home', 'nearby', 'none'].includes(x as string), d.bar),
    dayOff: pick(s.dayOff, isBool, d.dayOff),
    privateModel: pick(s.privateModel, isModel, d.privateModel),
    freeModel: pick(s.freeModel, isModel, d.freeModel),
    look: pick(s.look, (x) => LOOKS.includes(x as Look), d.look),
    checkin: pick(s.checkin, isBool, d.checkin),
    checkinAt: pick(s.checkinAt, (x) => typeof x === 'string' && TIME.test(x), d.checkinAt),
    recap: pick(s.recap, isBool, d.recap),
    recapAt: pick(s.recapAt, (x) => typeof x === 'string' && (x === '' || TIME.test(x)), d.recapAt),
    notifyDetails: pick(s.notifyDetails, isBool, d.notifyDetails),
    journalVoice: pick(s.journalVoice, (x) => x === 'first' || x === 'you', d.journalVoice),
    nudges: int(s.nudges ?? d.nudges, 0, 5, d.nudges),
    quietFrom: pick(s.quietFrom, (x) => typeof x === 'string' && TIME.test(x), d.quietFrom),
    quietTo: pick(s.quietTo, (x) => typeof x === 'string' && TIME.test(x), d.quietTo),
    nudgeOff: s.nudgeOff === undefined ? cleanTopics(d.nudgeOff) : cleanTopics(s.nudgeOff),
    nudgeUrgent: pick(s.nudgeUrgent, isBool, d.nudgeUrgent),
    quietAll: pick(s.quietAll, isBool, d.quietAll),
    calRemind: pick(s.calRemind, (x) => Number.isInteger(x) && (x as number) >= -1 && (x as number) <= 1440, d.calRemind),
    bestTime: pick(s.bestTime, (x) => ['', 'morning', 'afternoon', 'evening'].includes(x as string), d.bestTime),
    currency: pick(s.currency, (x) => x === '' || (typeof x === 'string' && /^[A-Z]{3}$/.test(x)), d.currency),
    briefAt: pick(s.briefAt, (x) => x === '' || (typeof x === 'string' && TIME.test(x)), d.briefAt),
    voice: typeof s.voice === 'string' ? s.voice.replace(/\u0000/g, '').trim().slice(0, 3000) : d.voice,
    ...withPauses(s.pauses),
  };
}

function withPauses(raw: unknown): { pauses?: Pause[] } {
  const pauses = cleanPauses(raw);
  return pauses.length ? { pauses } : {};
}

// The Player's AI keys, kept on this device only (never synced or in backups). A field left out
// follows the old single-key settings (aiProvider, aiModel, aiBase), so a key saved before there
// could be many keeps working exactly as it did.
export interface AIKey {
  id: string;
  key: string;
  provider?: string;
  model?: string;
  base?: string;
  label?: string;
}
export const MAX_AI_KEYS = 20;

export function cleanAIKeys(raw: unknown): AIKey[] {
  const out: AIKey[] = [];
  for (const x of arr(raw)) {
    const k = obj(x);
    const key = typeof k.key === 'string' ? k.key.trim() : '';
    // Keys are plain tokens: no spaces, quotes or angle brackets, and not absurdly long.
    if (typeof k.id !== 'string' || !ID.test(k.id) || !/^[\x21-\x7e]{1,400}$/.test(key) || /["'<>`\\]/.test(key)) continue;
    if (out.some((o) => o.id === k.id)) continue;
    const e: AIKey = { id: k.id, key };
    if (typeof k.provider === 'string' && AI_PROVIDERS.includes(k.provider)) e.provider = k.provider;
    if (typeof k.model === 'string' && AI_MODEL.test(k.model)) e.model = k.model;
    if (typeof k.base === 'string' && (k.base === '' || AI_BASE.test(k.base))) e.base = k.base;
    if (typeof k.label === 'string' && k.label.trim()) e.label = k.label.trim().slice(0, 40);
    out.push(e);
    if (out.length >= MAX_AI_KEYS) break;
  }
  return out;
}

// Why a key is resting, and until when (see lib/free-ai.ts). `until` is 0 for a key that waits
// until the Player edits or tests it.
export type CoolWhy = 'minute' | 'day' | 'week' | 'month' | 'busy' | 'model' | 'key' | 'credit';
export interface AICool {
  why: CoolWhy;
  until: number;
  at: number;
  note?: string;
}
const COOL_WHY: CoolWhy[] = ['minute', 'day', 'week', 'month', 'busy', 'model', 'key', 'credit'];

export function cleanAICools(raw: unknown): Record<string, AICool> {
  const out: Record<string, AICool> = {};
  for (const [id, x] of Object.entries(obj(raw)).slice(0, MAX_AI_KEYS * 2)) {
    const c = obj(x);
    if (!ID.test(id) || !COOL_WHY.includes(c.why as CoolWhy)) continue;
    const cool: AICool = { why: c.why as CoolWhy, until: time(c.until), at: time(c.at) };
    if (typeof c.note === 'string' && /^[a-z-]{1,24}$/.test(c.note)) cool.note = c.note;
    out[id] = cool;
  }
  return out;
}

// "Your computer's AI" (lib/local-ai.ts), on this device only (never synced or in backups): whether
// the Player turned it on, the app and model they picked ('' is the best one found), and the models
// they trust to write the memory.
export type LocalServer = 'ollama' | 'lmstudio';
export interface LocalAIPrefs {
  on: boolean;
  server: '' | LocalServer;
  model: string;
  trust: string[];
}

export function cleanLocalAI(raw: unknown): LocalAIPrefs {
  const o = obj(raw);
  const server = o.server === 'ollama' || o.server === 'lmstudio' ? o.server : '';
  const model = (x: unknown): x is string => typeof x === 'string' && x !== '' && AI_MODEL.test(x);
  return {
    on: o.on === true,
    server,
    model: server && model(o.model) ? o.model : '',
    trust: [...new Set(arr(o.trust).filter(model))].slice(0, 20),
  };
}

export interface SetEntry {
  r: number;
  done: boolean;
}
export interface Item {
  ex: string;
  setup: string;
  sets: SetEntry[];
}
export interface Session {
  id: string;
  workout: string;
  name?: string;
  slots?: Slot[];
  date: string;
  started: number;
  finished: number;
  easy: boolean;
  atHome?: true;
  items: Item[];
}

const reps = (v: unknown) => int(v, 0, 999, 0);

function cleanItem(raw: unknown, { done }: { done: boolean }): Item | null {
  const it = obj(raw);
  if (!isExercise(it.ex)) return null;
  const sets = arr(it.sets)
    .slice(0, 20)
    .filter((s) => s && typeof s === 'object')
    .map((s) => {
      const x = s as Record<string, unknown>;
      return { r: reps(x.r), done: done ? true : bool(x.done) };
    })
    .filter((s) => !done || s.done);
  return { ex: it.ex, setup: str(it.setup, 500), sets };
}

export function cleanSession(raw: unknown): Session | null {
  const s = obj(raw);
  if (typeof s.id !== 'string' || !ID.test(s.id) || !isDate(s.date) || typeof s.workout !== 'string' || !WORKOUT_ID.test(s.workout)) return null;
  const items = arr(s.items)
    .slice(0, 20)
    .map((it) => cleanItem(it, { done: true }));
  if (items.some((it) => !it)) return null;
  const started = time(s.started);
  const out: Session = {
    id: s.id,
    workout: s.workout,
    date: s.date,
    started,
    finished: Math.max(started, time(s.finished)),
    easy: bool(s.easy),
    items: items as Item[],
  };
  if (typeof s.name === 'string' && s.name.trim()) out.name = s.name.slice(0, 40);
  if (Array.isArray(s.slots)) {
    const slots = s.slots.slice(0, 20).map((sl) => cleanSlot(sl, { keepCut: false }));
    // The saved targets must line up with the items, or they're dropped and the plan's are used.
    if (slots.every(Boolean) && slots.length === items.length) out.slots = slots as Slot[];
  }
  if (s.atHome === true) out.atHome = true;
  return out;
}

// A day's check-in: sleep last night, energy and mood (1 to 5), and the Player's own words.
export interface Log {
  s?: number | null;
  e?: number | null;
  m?: number | null;
  t?: string;
  ai?: string;
  at: number;
}

function cleanLogs(raw: unknown): Record<string, Log> {
  const out: Record<string, Log> = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    if (!isDate(k)) continue;
    const l = obj(v);
    const log: Log = { at: time(l.at) };
    for (const f of ['s', 'e', 'm'] as const) if (l[f] != null) log[f] = Number.isInteger(l[f]) && (l[f] as number) >= 1 && (l[f] as number) <= 5 ? (l[f] as number) : null;
    if (typeof l.t === 'string') log.t = l.t.slice(0, 20000);
    if (typeof l.ai === 'string') log.ai = l.ai.slice(0, 4000);
    out[k] = log;
  }
  return out;
}

export interface BodyEntry {
  date: string;
  weight: number | null;
  waist: number | null;
  shoulders: number | null;
  at?: number;
}

export const cleanBodyEntry = (raw: unknown): BodyEntry | null => {
  const e = obj(raw);
  if (!isDate(e.date)) return null;
  const entry: BodyEntry = { date: e.date, weight: num(e.weight, 25, 400), waist: num(e.waist, 40, 250), shoulders: num(e.shoulders, 60, 250) };
  if (entry.weight == null && entry.waist == null && entry.shoulders == null) return null;
  if (time(e.at)) entry.at = time(e.at);
  return entry;
};

function cleanBody(raw: unknown) {
  const b = obj(raw);
  const byDate = new Map<string, BodyEntry>();
  for (const e of arr(b.entries).map(cleanBodyEntry)) if (e) byDate.set(e.date, e);
  const phase = PHASES.includes(b.phase as string) ? (b.phase as string) : null;
  return {
    phase,
    phaseSince: phase && isDate(b.phaseSince) ? b.phaseSince : null,
    entries: [...byDate.values()].sort((x, y) => (x.date < y.date ? -1 : 1)),
  };
}

function cleanProfile(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const p = obj(raw);
  const out: Record<string, unknown> = {};
  // Well above what the screens allow, so longer answers from before those limits are kept.
  for (const [k, max] of [
    ['name', 24],
    ['goal', 5000],
    ['deadline', 40],
    ['why', 5000],
    ['pistol', 30],
    ['time', 30],
    ['travel', 30],
    ['obstaclesNote', 5000],
  ] as const) {
    if (typeof p[k] === 'string') out[k] = (p[k] as string).slice(0, max);
  }
  for (const k of ['pullups', 'pushups'] as const) if (p[k] != null && Number.isFinite(Number(p[k]))) out[k] = int(p[k], 0, 999, 0);
  for (const k of ['equipment', 'obstacles', 'tone'] as const) if (Array.isArray(p[k])) out[k] = strList(p[k], 20, 60);
  for (const k of ['onboarded', 'skipped'] as const) if (p[k] === true) out[k] = true;
  // The life check-in, and the one before it (lib/life-check.ts).
  const life = cleanLife(p.life);
  if (life) out.life = life;
  const lifeBefore = cleanLifeBefore(p.lifeBefore);
  if (lifeBefore) out.lifeBefore = lifeBefore;
  if (time(p.updated)) out.updated = time(p.updated);
  return out;
}

export function cleanPlan(raw: unknown): Plan | null {
  if (!raw || typeof raw !== 'object') return null;
  try {
    return normalizePlan(raw);
  } catch {
    return null;
  }
}

function cleanAI(raw: unknown) {
  const a = obj(raw);
  // tier: the highest tier of the life log a daily message was made from (see ai.js, dailyBriefing).
  const daily: Record<string, { message: string; focus: string; at: number; tier?: 2 | 3 }> = {};
  for (const [k, v] of Object.entries(obj(a.daily))) {
    const d = obj(v);
    if (isDate(k) && typeof d.message === 'string') daily[k] = { message: d.message.slice(0, 1500), focus: str(d.focus, 300), at: time(d.at), ...(d.tier === 2 || d.tier === 3 ? { tier: d.tier } : {}) };
  }
  const chat: ChatMsg[] = arr(a.chat)
    .slice(-CHAT_MAX)
    .map(obj)
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
    // tier: the highest tier of the life log a reply was made from, or a question has in it (see
    // ai.js, chat). c: its chat (lib/chats.ts), none for the first one.
    .map((m) => ({ role: m.role as 'user' | 'assistant', text: (m.text as string).slice(0, 20000), at: time(m.at), ...(m.error === true ? { error: true } : {}), ...(m.tier === 2 || m.tier === 3 ? { tier: m.tier as 2 | 3 } : {}), ...(isChatId(m.c) && m.c !== FIRST ? { c: m.c } : {}) }));
  const chatNames = cleanChatNames(a.chatNames);
  const n = obj(a.nudges);
  const nudges = Array.isArray(n.messages) ? { messages: strList(n.messages, 60, 140), at: time(n.at) } : null;
  const u = obj(a.usage);
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const usage = { input: count(u.input), output: count(u.output), cacheWrite: count(u.cacheWrite), cacheRead: count(u.cacheRead), otherIn: count(u.otherIn), otherOut: count(u.otherOut), calls: count(u.calls) };
  return { daily, chat, chatNames, nudges: nudges?.messages.length ? nudges : null, usage };
}

// The workout in progress. Only ever read from this device's own storage, but a bad one would
// stop the app from opening, so it gets the same care.
function cleanActive(raw: unknown) {
  if (!raw || typeof raw !== 'object') return null;
  const a = obj(raw);
  if (typeof a.id !== 'string' || !ID.test(a.id) || typeof a.workout !== 'string' || !WORKOUT_ID.test(a.workout) || !isDate(a.date)) return null;
  const slots = arr(a.slots).map((sl) => cleanSlot(sl, { keepCut: false }));
  const items = arr(a.items).map((it) => cleanItem(it, { done: false }));
  if (!slots.length || slots.length !== items.length || slots.some((s) => !s) || items.some((i) => !i)) return null;
  const t = obj(a.timer);
  const timer =
    (t.mode === 'rest' || t.mode === 'hold') && time(t.end)
      ? { mode: t.mode, end: time(t.end), total: int(t.total, 1, 3600, 60), ...(t.mode === 'hold' ? { i: int(t.i, 0, items.length - 1, 0), j: int(t.j, 0, 19, 0) } : {}) }
      : null;
  return {
    id: a.id,
    workout: a.workout,
    name: str(a.name, 40),
    slots: slots as Slot[],
    skippedLegs: bool(a.skippedLegs),
    atHome: bool(a.atHome),
    date: a.date,
    started: time(a.started) || Date.now(),
    easy: bool(a.easy),
    focus: int(a.focus, 0, items.length - 1, 0),
    timer,
    items: items as Item[],
  };
}

// Change stamps used by sync to tell an add from a delete (see lib/merge.ts):
// collection -> key -> time, positive when the item was added, negative when it was removed.
export type Stamps = Record<string, Record<string, number>>;
const STAMPED = ['sessions', 'football', 'rests', 'easyWeeks', 'body', 'plan', 'chat', 'goals', 'planDays'];

function cleanStamps(raw: unknown): Stamps {
  const out: Stamps = {};
  for (const c of STAMPED) {
    const m: Record<string, number> = {};
    for (const [k, v] of Object.entries(obj(obj(raw)[c]))) {
      if ((isDate(k) || ID.test(k)) && typeof v === 'number' && Number.isFinite(v) && v !== 0) m[k] = v;
    }
    out[c] = m;
  }
  return out;
}

// Each goal as lib/goals.ts cleans it, its share link included: kept only as a 22-character id,
// a 43-character key and a time, all checked (lib/share.ts), or dropped.
function cleanGoals(raw: unknown): Goal[] {
  const today = localToday();
  const seen = new Set<string>();
  return arr(raw)
    .slice(0, 50)
    .map((g) => cleanGoal(g, today))
    .filter((g): g is Goal => !!g && !seen.has(g.id) && !!seen.add(g.id));
}

export interface State {
  v: 1;
  settings: Settings;
  sessions: Session[];
  football: string[];
  easyWeeks: string[];
  easySnooze: string | null;
  logs: Record<string, Log>;
  rests: string[];
  body: ReturnType<typeof cleanBody>;
  profile: ReturnType<typeof cleanProfile>;
  customPlan: Plan | null;
  ai: ReturnType<typeof cleanAI>;
  active: ReturnType<typeof cleanActive>;
  goals: Goal[];
  checks: Checks;
  values: Values;
  study: Study;
  todos: Todos;
  debts: Debts; // money owed between them and other people (lib/everyday.ts)
  groceries: Groceries; // the grocery list (lib/everyday.ts)
  events: CalEvents; // your own calendar events (lib/events.ts)
  decisions: Decisions; // choices asked about, and how they went (lib/decisions.ts)
  dismissed: Dismissed; // early warnings put away (lib/ahead.ts)
  storage: OwnStorage | null; // the Player's own storage for photos and files (lib/own-storage.ts)
  vault: Vault; // calendar links and the GitHub key, kept in the account (lib/vault.ts)
  placeNames: PlaceNames; // their names for places, by a rounded spot (lib/place-names.ts)
  people: People; // who to keep in touch with, their dates, who to hide (lib/people.ts)
  moneyCats: MoneyCats; // their own categories for merchants on the Money screen (lib/money.ts)
  site: Site; // Your website: its pages and look (lib/site.ts)
  trackers: Trackers; // their own trackers: counts, logs, lists, checklists (lib/trackers.ts)
  stamps: Stamps;
  updatedAt?: number;
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Only the fields below are kept. The app lock (lib/lock.ts) is never one of them: it lives
// under its own key on each device, so a backup or the cloud copy can't carry one in or out.
export function cleanState(raw: unknown, defaults: Settings): State {
  const d = obj(raw);
  const byId = new Map<string, Session>();
  for (const s of arr(d.sessions).slice(-MAX_SESSIONS)) {
    const c = cleanSession(s);
    if (c) byId.set(c.id, c);
  }
  const state: State = {
    v: 1,
    settings: cleanSettings(d.settings, defaults),
    sessions: [...byId.values()].sort((x, y) => (x.date === y.date ? x.started - y.started : x.date < y.date ? -1 : 1)),
    football: dates(d.football),
    easyWeeks: dates(d.easyWeeks),
    easySnooze: isDate(d.easySnooze) ? d.easySnooze : null,
    logs: cleanLogs(d.logs),
    rests: dates(d.rests),
    body: cleanBody(d.body),
    profile: cleanProfile(d.profile),
    customPlan: cleanPlan(d.customPlan),
    ai: cleanAI(d.ai),
    active: cleanActive(d.active),
    goals: cleanGoals(d.goals),
    checks: cleanChecks(d.checks),
    values: cleanValues(d.values),
    study: cleanStudy(d.study),
    todos: cleanTodos(d.todos),
    debts: cleanDebts(d.debts),
    groceries: cleanGroceries(d.groceries),
    events: cleanEvents(d.events),
    decisions: cleanDecisions(d.decisions),
    dismissed: cleanDismissed(d.dismissed),
    storage: cleanOwnStorage(d.storage),
    vault: cleanVault(d.vault),
    placeNames: cleanPlaceNames(d.placeNames),
    people: cleanPeople(d.people),
    moneyCats: cleanMoneyCats(d.moneyCats),
    site: cleanSite(d.site),
    trackers: cleanTrackers(d.trackers),
    stamps: cleanStamps(d.stamps),
  };
  if (time(d.updatedAt)) state.updatedAt = time(d.updatedAt);
  return state;
}

// ---------- the life log (src/life): events, and what Arise learns from them

// `${source}:` and then the source's own id or a hash: printable ASCII, no spaces. Anything that
// isn't safe in a key is the importer's to hash.
const LIFE_ID = /^[a-z]{2,12}:[\x21-\x7e]{1,240}$/;
const META_KEY = /^[A-Za-z0-9_.-]{1,40}$/;
const LIFE_MAX_TIME = Date.UTC(2200, 0, 1);
// Text from an export can hold anything: control characters go, runs of spaces become one.
const oneLine = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
const manyLines = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, max)
    : '';
const lifeTime = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v < LIFE_MAX_TIME ? Math.round(v) : 0);
const isTier = (v: unknown): v is LifeTier => v === 1 || v === 2 || v === 3;

// One event for the life log, or null when it can't be used. The tier is never lower than its
// kind allows (life/tiers.ts), whatever the importer said; with no tier, it's the most private.
export function cleanLifeEvent(raw: unknown): LifeEvent | null {
  const e = obj(raw);
  const source = e.source as LifeSource;
  const kind = e.kind as LifeKind;
  if (!LIFE_SOURCES.includes(source) || !LIFE_KINDS.includes(kind)) return null;
  if (typeof e.id !== 'string' || !LIFE_ID.test(e.id) || !e.id.startsWith(`${source}:`)) return null;
  const at = lifeTime(e.at);
  const title = oneLine(e.title, 300);
  if (!at || !title) return null;
  const given = isTier(e.tier) ? e.tier : 3;
  const tier = Math.max(given, floorTier(source, kind)) as LifeTier;
  const out: LifeEvent = { id: e.id, source, kind, at, title, tier };
  const end = lifeTime(e.end);
  if (end >= at) out.end = end;
  const detail = manyLines(e.detail, 4000);
  if (detail) out.detail = detail;
  if (typeof e.url === 'string' && /^https?:\/\/[^\s"'<>`]{1,2000}$/i.test(e.url)) out.url = e.url;
  if (typeof e.value === 'number' && Number.isFinite(e.value) && Math.abs(e.value) < 1e12) out.value = e.value;
  const unit = oneLine(e.unit, 24);
  if (unit) out.unit = unit;
  const meta: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(obj(e.meta)).slice(0, 30)) {
    if (!META_KEY.test(k)) continue;
    if (typeof v === 'string') meta[k] = oneLine(v, 500);
    else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) meta[k] = v;
  }
  if (Object.keys(meta).length) out.meta = meta;
  return out;
}

// Something Arise knows about the Player: learned by the AI from their days, or added by them.
export interface LifeFact {
  id: string;
  text: string;
  since: string; // the day it was learned or added
  until?: string; // the day it stopped being true (retired), if it has
  from: 'ai' | 'you';
  pinned?: true;
  tier: LifeTier; // the highest tier of what it came from
  // The same for sharing with another app (life/tiers.ts shareTier). Missing on facts learned
  // before it was noted, which count as sensitive (life/memory.ts shareOf).
  share?: LifeTier;
  sources: string[]; // the days it came from or was confirmed by, oldest first
  at: number; // last changed
  by?: string; // the AI that last wrote or vouched for it (life/strength.ts); none for the Player's own
  imp?: true; // learned from a day that came mostly from imports: "Imported, not confirmed" until they say it's right
}

const FACT_ID = /^f[a-z0-9]{1,24}$/;
export const FACT_MAX = 240;

export function cleanLifeFact(raw: unknown): LifeFact | null {
  const f = obj(raw);
  const text = oneLine(f.text, FACT_MAX);
  if (typeof f.id !== 'string' || !FACT_ID.test(f.id) || !text || !isDate(f.since)) return null;
  const from = f.from === 'you' ? 'you' : 'ai';
  const sources = [...new Set(arr(f.sources).filter(isDate))].sort().slice(-60);
  const out: LifeFact = { id: f.id, text, since: f.since, from, tier: isTier(f.tier) ? f.tier : 3, sources, at: time(f.at) };
  if (isDate(f.until) && f.until >= f.since) out.until = f.until;
  if (f.pinned === true) out.pinned = true;
  if (isTier(f.share)) out.share = Math.max(f.share, out.tier) as LifeTier;
  const by = from === 'ai' ? cleanBy(f.by) : '';
  if (by) out.by = by;
  if (f.imp === true) out.imp = true;
  return out;
}

// A summary of a day, a week (key: its Monday) or a month (key: 2026-10), or a day's journal as
// the AI wrote it (key: the day; src/life/diary.ts), which the Player may have edited.
export interface LifeSummary {
  id: string; // 'd:2026-10-16', 'w:2026-10-12', 'm:2026-10' or 'j:2026-10-16'
  kind: 'day' | 'week' | 'month' | 'journal';
  key: string;
  text: string;
  tier: LifeTier; // the highest tier of what it came from
  share?: LifeTier; // the same for sharing with another app (see LifeFact)
  cap: LifeTier; // the highest tier the AI that wrote it was allowed to see
  sig: string; // a fingerprint of what it came from, to tell when it's out of date
  n: number; // how many things it came from
  at: number;
  by?: string; // the AI that wrote it (life/strength.ts); none when the Player wrote it, or from before
  edited?: true; // a journal the Player changed: never written over by the AI
  voice?: 'first' | 'you'; // a journal: whether it says "I" or "you"
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const SUMMARY_KINDS = { day: 'd', week: 'w', month: 'm', journal: 'j' } as const;
export const JOURNAL_MAX = 8000;

export function cleanLifeSummary(raw: unknown): LifeSummary | null {
  const s = obj(raw);
  const kind = typeof s.kind === 'string' && Object.hasOwn(SUMMARY_KINDS, s.kind) ? (s.kind as LifeSummary['kind']) : null;
  const key = s.key;
  if (!kind || typeof key !== 'string' || !(kind === 'month' ? MONTH.test(key) : isDate(key))) return null;
  const id = `${SUMMARY_KINDS[kind]}:${key}`;
  if (s.id !== id) return null;
  const text = manyLines(s.text, kind === 'journal' ? JOURNAL_MAX : 1500);
  if (!text) return null;
  const tier = isTier(s.tier) ? s.tier : 3;
  const out: LifeSummary = { id, kind, key, text, tier, cap: isTier(s.cap) ? (Math.max(s.cap, tier) as LifeTier) : tier, sig: str(s.sig, 40), n: int(s.n, 0, 1e7, 0), at: time(s.at) };
  if (isTier(s.share)) out.share = Math.max(s.share, tier) as LifeTier;
  const by = cleanBy(s.by);
  if (by) out.by = by;
  if (kind === 'journal') {
    if (s.edited === true) out.edited = true;
    if (s.voice === 'first' || s.voice === 'you') out.voice = s.voice;
  }
  return out;
}

// The life log's switches. "Stop learning" syncs between the Player's devices (with when it was
// last changed, so the newest choice wins); letting less private AIs read the log stays on each
// device, like the choice of AI.
export interface LifePrefs {
  lessPrivate: boolean; // less private AIs (the free AI, your own service) may read tiers 2 and 3
  paused: boolean; // "Stop learning": no new summaries or facts
  pausedAt?: number; // when `paused` last changed (none: never)
}

export function cleanLifePrefs(raw: unknown): LifePrefs {
  const p = obj(raw);
  const out: LifePrefs = { lessPrivate: p.lessPrivate === true, paused: p.paused === true };
  if (time(p.pausedAt)) out.pausedAt = time(p.pausedAt);
  return out;
}

// ---------- the life log's sync (src/life/packs.ts)

// Something the Player deleted from the life log in one go, kept so every device deletes it too:
// everything ('all'), the log only ('events': all of it, one source, a span of time, or both), or
// what Arise learned ('memory'). It covers what was there at `at`, never what came later.
export interface LifeWipe {
  at: number;
  what: 'all' | 'events' | 'memory';
  source?: LifeSource;
  from?: number;
  to?: number;
}

export function cleanLifeWipe(raw: unknown): LifeWipe | null {
  const w = obj(raw);
  const at = time(w.at);
  if (!at || (w.what !== 'all' && w.what !== 'events' && w.what !== 'memory')) return null;
  const out: LifeWipe = { at, what: w.what };
  if (w.what !== 'events') return out;
  if (w.source !== undefined) {
    if (!LIFE_SOURCES.includes(w.source as LifeSource)) return null;
    out.source = w.source as LifeSource;
  }
  // A span of time. An end that isn't a number drops the whole wipe, rather than let it stand
  // for "all of it".
  for (const k of ['from', 'to'] as const) {
    if (w[k] === undefined) continue;
    if (typeof w[k] !== 'number' || !Number.isFinite(w[k])) return null;
    out[k] = w[k] as number;
  }
  return out;
}

// A pack's name (src/life/packs.ts): a month of events, a year of summaries, or the memory.
const LIFE_PACK = /^(mem|e:\d{4}-(0[1-9]|1[0-2])|s:\d{4}|r:[0-9a-f])$/;
const LIFE_REV = /^[A-Za-z0-9_-]{1,40}$/;
const LIFE_MAX_PARTS = 12;

export interface LifePackInfo {
  r: string; // its version
  n: number; // how many parts
}
// Which packs the cloud has (the sealed index). `seq` goes up by one with each version, so an
// older one put back in the cloud is told apart (life/cloud.ts).
export interface LifeIndex {
  schema: number;
  seq: number;
  packs: Record<string, LifePackInfo>;
}

const packInfos = (raw: unknown, extra: (v: Record<string, unknown>) => Record<string, unknown> = () => ({})) => {
  const out: Record<string, LifePackInfo & Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(obj(raw)).slice(0, 5000)) {
    const p = obj(v);
    if (!LIFE_PACK.test(k) || typeof p.r !== 'string' || !LIFE_REV.test(p.r)) continue;
    if (!Number.isInteger(p.n) || (p.n as number) < 1 || (p.n as number) > LIFE_MAX_PARTS) continue;
    out[k] = { r: p.r, n: p.n as number, ...extra(p) };
  }
  return out;
};

export function cleanLifeIndex(raw: unknown): LifeIndex {
  const d = obj(raw);
  return { schema: int(d.schema, 1, 1000, 1), seq: int(d.seq, 0, Number.MAX_SAFE_INTEGER, 0), packs: packInfos(d.packs) };
}

// What this device knows of an account's life log in the cloud (src/life/local.ts).
export interface LifeSyncState {
  uid: string;
  idx: string; // the index version (its IV) last seen
  seq: number; // and the highest `seq` of it seen
  packs: Record<string, LifePackInfo & { h: string; at: number }>; // h: fingerprint of its content; at: when synced
  big: Record<string, string>; // packs too big to sync, with their change mark then (journal.ts)
}

export function cleanLifeSyncState(raw: unknown): LifeSyncState | null {
  const d = obj(raw);
  if (typeof d.uid !== 'string' || !d.uid || d.uid.length > 128) return null;
  const packs = packInfos(d.packs, (p) => ({ h: str(p.h, 64), at: time(p.at) })) as unknown as LifeSyncState['packs'];
  const big: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj(d.big)).slice(0, 5000)) if (LIFE_PACK.test(k) && typeof v === 'string' && v && v.length <= 64) big[k] = v;
  return { uid: d.uid, idx: str(d.idx, 40), seq: int(d.seq, 0, Number.MAX_SAFE_INTEGER, 0), packs, big };
}

// What was deleted one by one: id -> when. The ids are the items' own (an event's, a fact's or a
// summary's), within the same limits.
const TOMB_ID = /^[\x21-\x7e]{1,260}$/;
export function cleanLifeTombs(raw: unknown, max = 200000): Record<string, number> {
  const out: Record<string, number> = {};
  let n = 0;
  for (const [id, m] of Object.entries(obj(raw))) {
    if (n >= max) break;
    if (!TOMB_ID.test(id) || !time(m)) continue;
    out[id] = time(m);
    n++;
  }
  return out;
}

// A correction the Player made ("Not quite? Fix it", "This isn't right"), kept so it wins: over an
// importer bringing the same thing in again, over another device's older copy, and over the memory
// learning it again (life/fixes.ts). Synced in the memory's pack.
export interface LifeFix {
  id: string; // an event's id; 'fact:' and a fact's id; or 'area:' and a part of life
  at: number; // when they made it
  gone?: true; // an event: deleted for good. Something Arise knew: not true at all.
  title?: string; // an event's new title
  kind?: LifeKind; // its new kind
  start?: number; // its new time
  wrong?: string; // something Arise knew: the words that weren't right
  right?: string; // and what's true, in their words
  tier?: LifeTier; // how private those words are (for which AI may read them)
}

const FIX_ID = /^(fact:f[a-z0-9]{1,24}|area:[a-z]{2,20}|[a-z]{2,12}:[\x21-\x7e]{1,240})$/;

export function cleanLifeFix(raw: unknown): LifeFix | null {
  const f = obj(raw);
  const at = time(f.at);
  if (typeof f.id !== 'string' || !FIX_ID.test(f.id) || !at) return null;
  const event = !/^(fact|area):/.test(f.id);
  if (!event && !/^(fact:f[a-z0-9]{1,24}|area:[a-z]{2,20})$/.test(f.id)) return null;
  if (event && !LIFE_SOURCES.includes(f.id.slice(0, f.id.indexOf(':')) as LifeSource)) return null;
  const out: LifeFix = { id: f.id, at };
  if (f.gone === true) out.gone = true;
  if (event) {
    const title = oneLine(f.title, 300);
    if (title) out.title = title;
    if (LIFE_KINDS.includes(f.kind as LifeKind)) out.kind = f.kind as LifeKind;
    if (lifeTime(f.start)) out.start = lifeTime(f.start);
    return out.gone || out.title || out.kind || out.start ? out : null;
  }
  const wrong = oneLine(f.wrong, 600);
  const right = oneLine(f.right, FACT_MAX);
  if (wrong) out.wrong = wrong;
  if (right) out.right = right;
  if (isTier(f.tier)) out.tier = f.tier;
  return out.wrong || out.right ? out : null;
}

// What Arise knew about the Player on one day: its facts then, the best first (life/knew.ts).
// Synced in the memory's pack, thinned to one a month once they're old.
export interface LifeKnew {
  day: string;
  at: number;
  facts: { id: string; text: string }[];
}

export function cleanLifeKnew(raw: unknown): LifeKnew | null {
  const k = obj(raw);
  if (!isDate(k.day)) return null;
  const facts: LifeKnew['facts'] = [];
  for (const x of arr(k.facts).slice(0, 200)) {
    const f = obj(x);
    const text = oneLine(f.text, FACT_MAX);
    if (typeof f.id === 'string' && FACT_ID.test(f.id) && text) facts.push({ id: f.id, text });
  }
  return { day: k.day, at: time(k.at), facts };
}

// What the Player said about one fact on What Arise knows (life/know.ts). Synced in the memory's
// pack. Each part has its own time, so changing one on a device never undoes another made
// elsewhere: `ta` for noAI, `tc` for check, `to` for ok.
export interface LifeFactFlag {
  id: string; // the fact's id
  at: number; // last changed
  noAI?: true; // never sent to any AI, whatever the settings
  check?: string; // the day to ask whether it's still true
  ok?: true; // they said it's right (one that came from imports, or one they were asked about)
  apart?: string[]; // facts they said aren't the same as this one and don't disagree with it
  ta?: number;
  tc?: number;
  to?: number;
}

export function cleanLifeFactFlag(raw: unknown): LifeFactFlag | null {
  const f = obj(raw);
  const at = time(f.at);
  if (typeof f.id !== 'string' || !FACT_ID.test(f.id) || !at) return null;
  const out: LifeFactFlag = { id: f.id, at };
  if (f.noAI === true) out.noAI = true;
  if (isDate(f.check)) out.check = f.check;
  if (f.ok === true) out.ok = true;
  const apart = [...new Set(arr(f.apart).filter((x): x is string => typeof x === 'string' && FACT_ID.test(x) && x !== f.id))].sort().slice(0, 50);
  if (apart.length) out.apart = apart;
  for (const k of ['ta', 'tc', 'to'] as const) if (time(f[k])) out[k] = Math.min(time(f[k]), at);
  return out;
}

// A note or a sub-branch the Player added under a part of their life ("Add here",
// life/area-notes.ts), like Work > Drone EduTrain. Synced in the memory's pack. A deleted one
// stays as a tombstone (its id and when), so it stays deleted on every device.
export interface LifeAreaNote {
  id: string;
  at: number; // last changed
  gone?: true;
  areas: AreaId[]; // where it shows: one or more parts of life
  title: string;
  text?: string;
  branch?: true; // a sub-branch, which holds notes
  parent?: string; // the sub-branch it's under
  day: string; // when it was written ('' for a tombstone)
  from?: string; // the dates it covers, if they gave them
  to?: string;
  key?: true; // listed first, and given to the coach first
  labels?: string[];
  links?: string[]; // notes that go with it ("these go together"), shown on both
  more?: { day: string; text: string }[]; // what they added to it later, oldest first
  tier: LifeTier;
}

const NOTE_ID = /^n[a-z0-9]{1,24}$/;
export const AREA_NOTE_MAX = 4000;
export const AREA_LABEL_MAX = 30;

export function cleanLifeAreaNote(raw: unknown): LifeAreaNote | null {
  const n = obj(raw);
  const at = time(n.at);
  if (typeof n.id !== 'string' || !NOTE_ID.test(n.id) || !at) return null;
  if (n.gone === true) return { id: n.id, at, gone: true, areas: [], title: '', day: '', tier: 2 };
  const areas = [...new Set(arr(n.areas).filter(isArea))];
  const title = oneLine(n.title, 120);
  const text = manyLines(n.text, AREA_NOTE_MAX);
  if (!areas.length || !isDate(n.day) || (!title && !text) || (n.branch === true && !title)) return null;
  const out: LifeAreaNote = { id: n.id, at, areas, title, day: n.day, tier: isTier(n.tier) ? (Math.max(n.tier, 2) as LifeTier) : 2 };
  if (text) out.text = text;
  if (n.branch === true) out.branch = true;
  if (typeof n.parent === 'string' && NOTE_ID.test(n.parent) && n.parent !== n.id) out.parent = n.parent;
  if (isDate(n.from)) out.from = n.from;
  if (isDate(n.to) && (!out.from || n.to >= out.from)) out.to = n.to;
  if (n.key === true) out.key = true;
  const labels = [...new Set(arr(n.labels).map((x) => oneLine(x, AREA_LABEL_MAX)).filter(Boolean))].slice(0, 8);
  if (labels.length) out.labels = labels;
  const links = [...new Set(arr(n.links).filter((x): x is string => typeof x === 'string' && NOTE_ID.test(x) && x !== n.id))].slice(0, 20);
  if (links.length) out.links = links;
  const more: { day: string; text: string }[] = [];
  for (const x of arr(n.more).slice(0, 50)) {
    const m = obj(x);
    const t = manyLines(m.text, AREA_NOTE_MAX);
    if (isDate(m.day) && t) more.push({ day: m.day, text: t });
  }
  if (more.length) out.more = more;
  return out;
}

// ---------- Arise as "me" for other apps (me.ts, lib/me.ts). On this device only, like the
// memory they're made from.

// What goes in the About me text.
export const cleanAboutChoice = (raw: unknown): MeChoice => cleanChoice(raw, ABOUT_DEFAULT);

// One app's me link.
export interface MeLink {
  id: string; // 128 random bits, base64url (22 characters)
  key: string; // the 256-bit key, base64url (43 characters)
  app: string; // the name the Player gave it
  at: number; // when the link was made
  choice: MeChoice; // what the app gets
  owner?: string; // the account whose page it is (only that account can change it or turn it off)
  sig?: string; // a fingerprint of what its page says, as last sent from here
  sent?: number; // when its page was last updated
  web?: LinkWeb; // on for AI apps on the web (worker/connector)
  rules?: MeRules; // what it may just do, must ask about first, or may never do; house rules
}

// An app's web page: a page of its own, apart from its link, so turning the web off empties it
// for good without touching the link. `tok` reads back what the app did (only this device has
// it; the page holds `fh`, its SHA-256). `off`: its page was emptied (it ended). `fed`: the last
// entry taken from the connector.
// What the app may do there, each its own switch: read about the Player (unless `read: false`),
// add notes and to-dos (`notes`), read the files in the folder `dir` they share with it (`fread`)
// and save files there (`fwrite`). `parts`: the bigger shared files sent as sealed parts, by file
// id: which upload, how many parts, and the file's SHA-256, so a file is sent again only when it
// changes (lib/me-files.ts). `mail`: it may read their recent mail, as picked (lib/me-mail.ts);
// the mail pack's parts are kept in `parts` too, under MAIL_ID.
export interface LinkWeb {
  notes: boolean;
  read?: false;
  dir?: string;
  fread?: true;
  fwrite?: true;
  mail?: MailPick;
  parts?: Record<string, SharedParts>;
  until?: number;
  id: string;
  key: string;
  tok: string;
  fh: string;
  sig?: string;
  sent?: number;
  off?: boolean;
  fed?: number;
}
function cleanLinkWeb(raw: unknown): LinkWeb | undefined {
  const w = obj(raw);
  if (typeof w.id !== 'string' || !LINK_ID.test(w.id) || typeof w.key !== 'string' || !LINK_KEY.test(w.key) || typeof w.tok !== 'string' || !LINK_KEY.test(w.tok) || typeof w.fh !== 'string' || !/^[0-9a-f]{64}$/.test(w.fh)) return undefined;
  const out: LinkWeb = { notes: w.notes === true, id: w.id, key: w.key, tok: w.tok, fh: w.fh };
  if (w.read === false) out.read = false;
  if (typeof w.dir === 'string' && LINK_ID.test(w.dir)) {
    out.dir = w.dir;
    if (w.fread === true) out.fread = true;
    if (w.fwrite === true) out.fwrite = true;
  }
  const mail = cleanMailPick(w.mail);
  if (mail) out.mail = mail;
  const parts = Object.entries(obj(w.parts))
    .slice(0, 100)
    .flatMap(([id, p]): [string, SharedParts][] => {
      const x = obj(p);
      const ids = arr(x.ids).filter((i): i is string => typeof i === 'string' && LINK_ID.test(i));
      return LINK_ID.test(id) && typeof x.v === 'string' && /^[A-Za-z0-9_-]{8,22}$/.test(x.v) && Number.isSafeInteger(x.n) && (x.n as number) >= 1 && (x.n as number) <= 200 && ids.length === x.n && typeof x.h === 'string' && HEX_64.test(x.h) ? [[id, { v: x.v, n: x.n as number, h: x.h, ids }]] : [];
    });
  if (parts.length) out.parts = Object.fromEntries(parts);
  if (time(w.until)) out.until = time(w.until);
  const sig = oneLine(w.sig, 40);
  if (sig) out.sig = sig;
  if (time(w.sent)) out.sent = time(w.sent);
  if (w.off === true) out.off = true;
  if (typeof w.fed === 'number' && Number.isSafeInteger(w.fed) && w.fed > 0) out.fed = w.fed;
  return out;
}

export interface SharedParts {
  v: string;
  n: number;
  h: string;
  ids: string[]; // the parts' pages, to turn off once they're not needed
}
const HEX_64 = /^[0-9a-f]{64}$/;
const LINK_ID = /^[A-Za-z0-9_-]{22}$/;
const LINK_KEY = /^[A-Za-z0-9_-]{43}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
export const MAX_ME_LINKS = 30;

export function cleanMeLinks(raw: unknown): MeLink[] {
  const seen = new Set<string>();
  return arr(raw)
    .slice(0, MAX_ME_LINKS)
    .flatMap((x) => {
      const l = obj(x);
      if (typeof l.id !== 'string' || !LINK_ID.test(l.id) || typeof l.key !== 'string' || !LINK_KEY.test(l.key) || !time(l.at) || seen.has(l.id)) return [];
      seen.add(l.id);
      const out: MeLink = { id: l.id, key: l.key, app: oneLine(l.app, 40) || 'An app', at: time(l.at), choice: cleanChoice(l.choice, LINK_DEFAULT) };
      if (typeof l.owner === 'string' && UID.test(l.owner)) out.owner = l.owner;
      const sig = oneLine(l.sig, 40);
      if (sig) out.sig = sig;
      if (time(l.sent)) out.sent = time(l.sent);
      const web = cleanLinkWeb(l.web);
      if (web) out.web = web;
      const rules = cleanRules(l.rules);
      if (rules) out.rules = rules;
      return [out];
    });
}

// What each app did through the web connector, as this device read it (me.ts): per link, the
// newest last, at most MAX_FEED_SHOWN.
export const MAX_FEED_SHOWN = 50;
export type FeedLog = Record<string, FeedEntry[]>;
export function cleanFeedLog(raw: unknown): FeedLog {
  const out: FeedLog = {};
  for (const [id, list] of Object.entries(obj(raw)).slice(0, MAX_ME_LINKS * 2)) {
    if (!LINK_ID.test(id)) continue;
    const entries = arr(list).flatMap((e) => {
      const c = cleanEntry(e);
      return c ? [c] : [];
    });
    if (entries.length) out[id] = entries.slice(-MAX_FEED_SHOWN);
  }
  return out;
}

// What apps on the web asked to add, waiting for the Player to allow it or not (me.ts): which
// link and web page, the connector's number for it and when, what it wants to add and its words.
export interface MeAsk {
  link: string;
  web: string;
  n: number;
  at: number;
  want: AskWant;
  text: string;
  day?: string;
  client?: string;
  file?: SavedFile; // a file it asked to save, kept here until the Player says yes or no
}
export const MAX_ASKS = 100;
export const MAX_FILE_ASKS = 5;
export function cleanMeAsks(raw: unknown): MeAsk[] {
  const seen = new Set<string>();
  let files = 0;
  return arr(raw)
    .slice(-MAX_ASKS)
    .flatMap((x) => {
      const a = obj(x);
      if (typeof a.link !== 'string' || !LINK_ID.test(a.link) || typeof a.web !== 'string' || !LINK_ID.test(a.web)) return [];
      if (typeof a.n !== 'number' || !Number.isSafeInteger(a.n) || a.n < 1 || !time(a.at) || !ASK_WANTS.includes(a.want as AskWant)) return [];
      const c = cleanEntry({ at: a.at, tool: 'ask', ok: true, want: a.want, note: a.text, day: a.day, client: a.client, file: a.file });
      if (!c?.note) return [];
      // A file waits here with its bytes, so only a few at once.
      if (c.want === 'save_file' && (!c.file || !('data' in c.file) || ++files > MAX_FILE_ASKS)) return [];
      const k = `${a.web}/${a.n}/${a.at}`;
      if (seen.has(k)) return [];
      seen.add(k);
      const out: MeAsk = { link: a.link, web: a.web, n: a.n, at: c.at, want: c.want!, text: c.note };
      if (c.day) out.day = c.day;
      if (c.client) out.client = c.client;
      if (c.file && 'data' in c.file) out.file = c.file;
      return [out];
    });
}

// Pages still to turn off, and whose they are ('' when that isn't known yet): this device's data
// was erased or replaced while that account couldn't, so they go off once it's signed in here
// again. One entry per page, the latest last; an owner once known stays known.
export interface OffLater {
  id: string;
  owner: string;
}
export function cleanOffLater(raw: unknown): OffLater[] {
  const by = new Map<string, string>();
  for (const x of arr(raw)) {
    const o = typeof x === 'string' ? { id: x } : obj(x); // (an id alone: whose isn't known)
    if (typeof o.id !== 'string' || !LINK_ID.test(o.id)) continue;
    const owner = (typeof o.owner === 'string' && UID.test(o.owner) ? o.owner : '') || by.get(o.id) || '';
    by.delete(o.id);
    by.set(o.id, owner);
  }
  // (Room for every link's pages and the parts of their shared files: lib/me-files.ts.)
  return [...by].slice(-1000).map(([id, owner]) => ({ id, owner }));
}

// ---------- photos and files (life/files.ts), and search by meaning (life/embed/)

// A kept photo or file: its details, as this device stores them and as they sync, sealed
// (life/files-sync.ts). `thumb` is a small JPEG made on the device (base64 in the cloud).
export interface FileMeta {
  id: string;
  name: string;
  type: string;
  size: number;
  at: number; // when it was added
  day: string; // the day it belongs to (2026-10-16)
  note?: string; // the id of a note in the life log it was added with
  w?: number; // a photo's width and height
  h?: number;
  thumb?: Uint8Array;
  sync: boolean; // goes to the Player's other devices with their account
  // Its parts are in the Player's own storage, not the database: 'own' their R2 bucket
  // (lib/own-storage.ts), 'gh' one of their GitHub repositories (life/files-github.ts).
  where?: 'own' | 'gh';
  // Where it sits (life/files-tree.ts), synced in the files index's tree, never in its details:
  dir?: string; // the folder it's in (none: the top)
  bin?: number; // when it went to the trash
  moved?: number; // when it was last moved, put in the trash or taken out
  hash?: string; // SHA-256 of its bytes, in hex: how copies are found
  // Also synced in the tree, never in its details (life/files-versions.ts, files-names.ts):
  renamed?: number; // when the Player gave it the name it has (then the tree carries the name)
  upkeep?: string; // how to keep it up to date, in their words ("Update the CV after each new job")
  vg?: string; // the file whose versions it's one of (none: its own id)
  cur?: number; // when it became the current version (none: when it was added)
  edited?: number; // when its name, note or versions last changed here or on another device
}
export const MAX_FILE_BYTES = 200 * 1024 * 1024;
const FILE_ID = /^[A-Za-z0-9_-]{22}$/;
const MIME = /^[a-z0-9][a-z0-9.+-]{0,60}\/[a-z0-9][a-z0-9.+-]{0,80}$/;
const THUMB_MAX = 96 * 1024;
const bytesOf = (v: unknown): Uint8Array | undefined => {
  // (Typed arrays from another realm too, as jsdom and some stored copies give.)
  if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
  if (Object.prototype.toString.call(v) === '[object ArrayBuffer]') return new Uint8Array((v as ArrayBuffer).slice(0));
  if (typeof v === 'string' && v.length <= (THUMB_MAX * 4) / 3 + 4 && /^[A-Za-z0-9+/]*={0,2}$/.test(v)) {
    try {
      return Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
    } catch {}
  }
  return undefined;
};
export function cleanFileMeta(raw: unknown): FileMeta | null {
  const d = obj(raw);
  if (typeof d.id !== 'string' || !FILE_ID.test(d.id) || !isDate(d.day)) return null;
  const size = typeof d.size === 'number' && Number.isInteger(d.size) && d.size >= 0 && d.size <= MAX_FILE_BYTES ? d.size : -1;
  const at = time(d.at);
  if (size < 0 || !at) return null;
  const name = fileName(d.name) || 'File';
  const type = typeof d.type === 'string' && MIME.test(d.type.toLowerCase()) ? d.type.toLowerCase() : 'application/octet-stream';
  const out: FileMeta = { id: d.id, name, type, size, at, day: d.day as string, sync: d.sync !== false };
  if (typeof d.note === 'string' && d.note.length > 0 && d.note.length <= 120) out.note = d.note;
  const w = int(d.w, 0, 100000, 0);
  const h = int(d.h, 0, 100000, 0);
  if (w && h) Object.assign(out, { w, h });
  const thumb = bytesOf(d.thumb);
  if (thumb && thumb.length > 0 && thumb.length <= THUMB_MAX) out.thumb = thumb;
  if (d.where === 'own' || d.where === 'gh') out.where = d.where;
  if (typeof d.dir === 'string' && FILE_ID.test(d.dir)) out.dir = d.dir;
  if (time(d.bin)) out.bin = time(d.bin);
  if (time(d.moved)) out.moved = time(d.moved);
  if (typeof d.hash === 'string' && HASH.test(d.hash)) out.hash = d.hash;
  if (time(d.renamed)) out.renamed = time(d.renamed);
  const upkeep = upkeepText(d.upkeep);
  if (upkeep) out.upkeep = upkeep;
  if (typeof d.vg === 'string' && FILE_ID.test(d.vg) && d.vg !== d.id) out.vg = d.vg;
  if (time(d.cur)) out.cur = time(d.cur);
  if (time(d.edited)) out.edited = time(d.edited);
  return out;
}
// A file's name as it's kept: no slashes or control characters, at most 200 characters.
export const fileName = (v: unknown) => str(v, 200).replace(/[\u0000-\u001f\u007f/\\]/g, ' ').trim();
export const UPKEEP_MAX = 200;
export const upkeepText = (v: unknown) =>
  str(v, UPKEEP_MAX * 2)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, UPKEEP_MAX);
const HASH = /^[0-9a-f]{64}$/;

// The list of synced files (life/files-sync.ts): each file's number of parts and size, and the
// files deleted, with when, kept a while so a device that still has one deletes it too.
// Where a file's parts are: the database (no `o`), o: 1 the Player's own R2 bucket, o: 2 one of
// their GitHub repositories (`repos[r]`, in the folder for month `m`: life/files-github.ts).
export interface FileSpot {
  o?: 1 | 2;
  r?: number;
  m?: string; // 2026-11
}
export interface FilesIndex {
  schema: number;
  seq: number;
  files: Record<string, { n: number; size: number } & FileSpot>;
  gone: Record<string, { at: number; n: number } & FileSpot>;
  // The GitHub repositories o: 2 points into (owner/name). One that doesn't read right is '', so
  // the others keep their places.
  repos?: string[];
}
const GH_REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
function spotOf(x: Record<string, unknown>, repos: readonly string[]): FileSpot {
  if (x.o === 1) return { o: 1 };
  if (x.o !== 2) return {};
  const r = int(x.r, 0, 99, -1);
  return { o: 2, ...(r >= 0 && r < repos.length && repos[r] ? { r } : {}), ...(typeof x.m === 'string' && MONTH.test(x.m) ? { m: x.m } : {}) };
}
export function cleanFilesIndex(raw: unknown): FilesIndex {
  const d = obj(raw);
  const files: FilesIndex['files'] = {};
  const gone: FilesIndex['gone'] = {};
  const repos = (Array.isArray(d.repos) ? d.repos : []).slice(0, 100).map((v: unknown) => (typeof v === 'string' && GH_REPO.test(v) ? v : ''));
  for (const [id, v] of Object.entries(obj(d.files)).slice(0, 100000)) {
    const x = obj(v);
    const n = int(x.n, 1, 1000, 0);
    const size = int(x.size, 0, MAX_FILE_BYTES, -1);
    if (FILE_ID.test(id) && n && size >= 0) files[id] = { n, size, ...spotOf(x, repos) };
  }
  for (const [id, v] of Object.entries(obj(d.gone)).slice(0, 100000)) {
    const x = obj(v);
    const at = time(x.at);
    if (FILE_ID.test(id) && at && !files[id]) gone[id] = { at, n: int(x.n, 0, 1000, 0), ...spotOf(x, repos) };
  }
  return { schema: int(d.schema, 1, 1000, 1), seq: int(d.seq, 0, Number.MAX_SAFE_INTEGER, 0), files, gone, ...(repos.length ? { repos } : {}) };
}

// The files index's tree (life/files-tree.ts): folders, folders deleted and when, and where each
// listed file sits. Apps from before it ignore it; an index they write back comes without it.
export interface FolderRec {
  name: string;
  p?: string; // the folder it's in (none: the top)
  g?: string; // the goal it's the project folder of
  s?: 'w' | 'f'; // "Working on" or "Finished"
  e: number; // when it was made or last changed
}
export interface FilePlaceRec {
  d?: string; // folder
  t?: number; // in the trash since
  m?: number; // when it was last moved or changed
  h?: string; // SHA-256 of its bytes
  // Apps from before these ignore them (and write the record back without them, with the same m):
  n?: string; // the name the Player gave it
  u?: string; // how to keep it up to date
  v?: string; // the file whose versions it's one of
  c?: number; // when it became the current version
  k?: number; // when n, u, v or c last changed: the later k wins them (none of them then means none)
}
export interface FilesTree {
  dirs: Record<string, FolderRec>;
  gone: Record<string, number>;
  files: Record<string, FilePlaceRec>;
}
export const folderName = (v: unknown) =>
  str(v, 200)
    .replace(/[\u0000-\u001f\u007f/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
const GOAL_ID = /^[a-z0-9]{1,32}$/i;
export function cleanFilesTree(raw: unknown): FilesTree {
  const d = obj(raw);
  const dirs: FilesTree['dirs'] = {};
  const gone: FilesTree['gone'] = {};
  const files: FilesTree['files'] = {};
  for (const [id, v] of Object.entries(obj(d.dirs)).slice(0, 5000)) {
    const x = obj(v);
    const name = folderName(x.name);
    const e = time(x.e);
    if (!FILE_ID.test(id) || !name || !e) continue;
    const rec: FolderRec = { name, e };
    if (typeof x.p === 'string' && FILE_ID.test(x.p) && x.p !== id) rec.p = x.p;
    if (typeof x.g === 'string' && GOAL_ID.test(x.g)) rec.g = x.g;
    if (x.s === 'w' || x.s === 'f') rec.s = x.s;
    dirs[id] = rec;
  }
  for (const [id, v] of Object.entries(obj(d.gone)).slice(0, 5000)) if (FILE_ID.test(id) && time(v)) gone[id] = time(v);
  for (const [id, v] of Object.entries(obj(d.files)).slice(0, 100000)) {
    const x = obj(v);
    if (!FILE_ID.test(id)) continue;
    const rec: FilePlaceRec = {};
    if (typeof x.d === 'string' && FILE_ID.test(x.d)) rec.d = x.d;
    if (time(x.t)) rec.t = time(x.t);
    if (time(x.m)) rec.m = time(x.m);
    if (typeof x.h === 'string' && HASH.test(x.h)) rec.h = x.h;
    const n = fileName(x.n);
    if (n) rec.n = n;
    const u = upkeepText(x.u);
    if (u) rec.u = u;
    if (typeof x.v === 'string' && FILE_ID.test(x.v) && x.v !== id) rec.v = x.v;
    if (time(x.c)) rec.c = time(x.c);
    if (time(x.k)) rec.k = time(x.k);
    if (Object.keys(rec).length) files[id] = rec;
  }
  return { dirs, gone, files };
}

// Search by meaning with the model on this device (life/embed/model.ts): on, and when it was
// downloaded. Kept on this device only.
export interface MeaningPrefs {
  on: boolean;
  at: number;
}
export function cleanMeaningPrefs(raw: unknown): MeaningPrefs {
  const d = obj(raw);
  return { on: d.on === true, at: time(d.at) };
}

// Voice notes with the model on this device (voice/model.ts): on, when it was downloaded, the
// language to listen for ('auto' or a code like 'uz'), and whether a recording is kept with its
// note (off unless the person turns it on). Kept on this device only.
export interface VoicePrefs {
  on: boolean;
  at: number;
  lang: string;
  keep: boolean;
}
export function cleanVoicePrefs(raw: unknown): VoicePrefs {
  const d = obj(raw);
  const lang = typeof d.lang === 'string' && /^(auto|[a-z]{2,3})$/.test(d.lang) ? d.lang : 'auto';
  return { on: d.on === true, at: time(d.at), lang, keep: d.keep === true };
}

// ---------- Arise reads it for you (life/reads.ts)

// What an AI wrote about one note or file, or what the Player put right: a one-line description,
// their own note tidied (never with anything added), and a few tags. Synced with the life log,
// sealed, in its 'r:' packs (life/packs.ts).
export interface LifeRead {
  id: string; // 'e:' and a note's id in the life log, or 'f:' and a file's id
  at: number; // when it last changed
  tier: LifeTier; // the record's: only an AI that may read the record may read this
  desc: string;
  tidy?: string;
  tags: string[];
  src: string; // a fingerprint of the words it was made from, so it's made again when they change
  by?: string; // which AI wrote it (life/strength.ts)
  from: 'ai' | 'you'; // 'you': the Player put it right, and no AI writes over it
  rat?: number; // when the record itself was (for deleting a span of time)
  source?: LifeSource; // and where it came from (for deleting one source)
}
export const READ_ID = /^(e:[a-z]{2,12}:[\x21-\x7e]{1,240}|f:[A-Za-z0-9_-]{22})$/;
export const READ_DESC_MAX = 200;
export const READ_TIDY_MAX = 4000;
export const READ_TAGS = 5;
const READ_TAG_MAX = 32;
const READ_SRC = /^[a-z0-9]{1,16}$/;

// Tags: short, lower case, no '#', each once, at most READ_TAGS.
export function cleanReadTags(v: unknown): string[] {
  const out: string[] = [];
  for (const x of arr(v)) {
    const t = oneLine(x, 80).replace(/^#+/, '').toLowerCase().trim().slice(0, READ_TAG_MAX).trim();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= READ_TAGS) break;
  }
  return out;
}

export function cleanLifeRead(raw: unknown): LifeRead | null {
  const d = obj(raw);
  const at = time(d.at);
  if (typeof d.id !== 'string' || !READ_ID.test(d.id) || !at || !isTier(d.tier)) return null;
  const desc = oneLine(d.desc, READ_DESC_MAX);
  if (!desc || typeof d.src !== 'string' || !READ_SRC.test(d.src)) return null;
  const out: LifeRead = { id: d.id, at, tier: d.tier, desc, tags: cleanReadTags(d.tags), src: d.src, from: d.from === 'you' ? 'you' : 'ai' };
  const tidy = manyLines(d.tidy, READ_TIDY_MAX);
  if (tidy) out.tidy = tidy;
  const by = cleanBy(d.by);
  if (by) out.by = by;
  if (lifeTime(d.rat)) out.rat = lifeTime(d.rat);
  if (LIFE_SOURCES.includes(d.source as LifeSource)) out.source = d.source as LifeSource;
  return out;
}

// The Player's choices for it, and its queue, kept on this device only (life/reads.ts).
export interface ReadPrefs {
  on: boolean; // "Describe new notes and files"
  perDay: number; // at most this many a day
  health: boolean; // and records that look like they're about health, money or ID papers
  money: boolean;
  id: boolean;
  since: number; // when it was turned on
}
export const READ_PER_DAY = [5, 10, 20, 50];
export function cleanReadPrefs(raw: unknown): ReadPrefs {
  const d = obj(raw);
  const n = typeof d.perDay === 'number' && READ_PER_DAY.includes(d.perDay) ? d.perDay : 20;
  return { on: d.on === true, perDay: n, health: d.health === true, money: d.money === true, id: d.id === true, since: time(d.since) };
}

export interface ReadJob {
  id: string; // a read's id (READ_ID)
  added: number; // when it was noticed
  n: number; // tries that failed
  next: number; // not before then (0: now)
  failed?: true; // gave up after too many tries, until "Describe again"
  again?: true; // asked for again: written over even when the words didn't change
}
export interface ReadQueue {
  jobs: ReadJob[];
  day: string; // the day `done` counts
  done: number; // asked of the AI that day
}
export const READ_QUEUE_MAX = 3000;
export function cleanReadQueue(raw: unknown): ReadQueue {
  const d = obj(raw);
  const jobs: ReadJob[] = [];
  const seen = new Set<string>();
  for (const x of arr(d.jobs)) {
    const j = obj(x);
    if (typeof j.id !== 'string' || !READ_ID.test(j.id) || seen.has(j.id)) continue;
    seen.add(j.id);
    const job: ReadJob = { id: j.id, added: time(j.added) || 1, n: int(j.n, 0, 100, 0), next: time(j.next) };
    if (j.failed === true) job.failed = true;
    if (j.again === true) job.again = true;
    jobs.push(job);
    if (jobs.length >= READ_QUEUE_MAX) break;
  }
  return { jobs, day: isDate(d.day) ? (d.day as string) : '', done: int(d.done, 0, 100000, 0) };
}
