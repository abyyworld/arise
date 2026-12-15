import { describe, expect, it } from 'vitest';
import { cleanLifeEvent, cleanLifeFact, cleanLifePrefs, cleanLifeSummary, cleanLocalAI, cleanState, type Settings } from './validate';

const DEFAULTS: Settings = { restBig: 120, restSmall: 60, sound: true, vibrate: true, name: '', remindAt: '07:00', aiDaily: true, template: 'ab', perWeek: 5, notify: false, evening: true, eveningAt: '20:30', aiProvider: '', aiModel: '', aiBase: '', aiEngine: '', bar: 'home', dayOff: true, privateModel: '', freeModel: '', look: 'auto', checkin: true, checkinAt: '21:30', recap: true, recapAt: '', notifyDetails: false, journalVoice: 'first', nudges: 2, quietFrom: '22:00', quietTo: '08:00', nudgeOff: [], nudgeUrgent: false, quietAll: false, calRemind: 30, bestTime: '', currency: '', voice: '', briefAt: '' };
const XSS = '"><img src=x onerror=alert(1)>';

const goodSession = (over = {}) => ({
  id: 'abc123',
  workout: 'a',
  date: '2026-10-01',
  started: 1000,
  finished: 2000,
  easy: false,
  items: [{ ex: 'band_row', setup: 'green band', sets: [{ r: 12, done: true }] }],
  ...over,
});

const clean = (raw: unknown) => cleanState(raw, DEFAULTS);

describe('backup and cloud data', () => {
  it('keeps a normal session as it is', () => {
    const s = clean({ sessions: [goodSession()] });
    expect(s.sessions).toEqual([goodSession()]);
  });

  it('drops sessions whose id could carry HTML into an attribute (the backup XSS from the audit)', () => {
    const s = clean({ sessions: [goodSession({ id: XSS }), goodSession({ id: 'ok1' })] });
    expect(s.sessions.map((x) => x.id)).toEqual(['ok1']);
  });

  it('turns rep values into plain numbers', () => {
    const s = clean({ sessions: [goodSession({ items: [{ ex: 'band_row', setup: '', sets: [{ r: XSS, done: true }, { r: '12', done: true }, { r: -5, done: true }, { r: 1e9, done: true }] }] })] });
    expect(s.sessions[0].items[0].sets.map((x) => x.r)).toEqual([0, 12, 0, 999]);
  });

  it("drops sessions with exercises the app doesn't know, instead of breaking every screen", () => {
    expect(clean({ sessions: [goodSession({ items: [{ ex: 'nope', sets: [] }] })] }).sessions).toEqual([]);
    expect(clean({ sessions: [goodSession({ items: [{ ex: '__proto__', sets: [] }] })] }).sessions).toEqual([]);
  });

  it('survives null and junk sets (the malformed backup that blanked the app)', () => {
    const s = clean({ sessions: [goodSession({ items: [{ ex: 'band_row', sets: [null, 'x', 7, { r: 10, done: true }] }] })] });
    expect(s.sessions[0].items[0].sets).toEqual([{ r: 10, done: true }]);
  });

  it('only keeps energy 1-5 and string notes in the daily log', () => {
    const s = clean({ logs: { '2026-10-01': { e: XSS, t: 'ok', at: 5 }, '2026-10-02': { e: 3, t: 42 }, 'not-a-date': { e: 2 }, [XSS]: { e: 1 } } });
    expect(s.logs).toEqual({ '2026-10-01': { e: null, t: 'ok', at: 5 }, '2026-10-02': { e: 3, at: 0 } });
  });

  it("keeps sleep and mood in a day's check-in by energy's rules: 1-5, else null", () => {
    const s = clean({ logs: { '2026-10-01': { s: 2, e: 3, m: 5, at: 5 }, '2026-10-02': { s: 0, m: XSS, at: 6 }, '2026-10-03': { s: 2.5, m: '4', e: 6 }, '2026-10-04': { s: null, m: undefined, t: 'ok' } } });
    expect(s.logs).toEqual({
      '2026-10-01': { s: 2, e: 3, m: 5, at: 5 },
      '2026-10-02': { s: null, m: null, at: 6 },
      '2026-10-03': { s: null, m: null, e: null, at: 0 },
      '2026-10-04': { t: 'ok', at: 0 },
    });
  });

  it('keeps the life check-in and the one before it, in their exact shape', () => {
    const life = { at: '2026-10-17', areas: { sleep: 2, body: 0, mind: 6, people: 2.5, work: 4, money: '3', evil: 3 }, grow: ['sleep', XSS, 'sleep', 'money', 'meaning'], values: ['Family', 'Health', 'Faith', 'Fun'], hope: 'x'.repeat(3000), extra: XSS };
    const lifeBefore = { at: '2026-09-15', areas: { sleep: 1, fun: 9 }, grow: ['fun'] };
    expect(clean({ profile: { name: 'Sam', life, lifeBefore } }).profile).toEqual({
      name: 'Sam',
      life: { at: '2026-10-17', areas: { sleep: 2, work: 4 }, grow: ['sleep', 'money'], values: ['Family', 'Health', 'Faith'], hope: 'x'.repeat(2000) },
      lifeBefore: { at: '2026-09-15', areas: { sleep: 1 } },
    });
    // Only where they want to grow, or only what matters, still counts as answered.
    expect(clean({ profile: { life: { at: '2026-10-17', values: [' Calm '] } } }).profile).toEqual({ life: { at: '2026-10-17', areas: {}, grow: [], values: ['Calm'], hope: '' } });
    // Without a date, or with nothing answered, there's nothing to keep.
    expect(clean({ profile: { life: { ...life, at: undefined }, lifeBefore: { areas: { sleep: 1 } } } }).profile).toEqual({});
    expect(clean({ profile: { life: { at: 'yesterday', grow: ['sleep'] }, lifeBefore: { at: '2026-09-15', areas: { sleep: 0 } } } }).profile).toEqual({});
    expect(clean({ profile: { life: { at: '2026-10-17', areas: { sleep: 7 }, grow: [XSS], values: [' ', 5], hope: '  ' } } }).profile).toEqual({});
    for (const junk of [XSS, 5, [], null]) expect(clean({ profile: { life: junk, lifeBefore: junk } }).profile).toEqual({});
  });

  it('keeps the life log tier of a daily message only when it is 2 or 3', () => {
    const daily = {
      '2026-10-01': { message: 'From your sleep…', focus: 'Bed by 11', at: 1, tier: 2 },
      '2026-10-02': { message: 'From your searches…', focus: '', at: 2, tier: 3 },
      '2026-10-03': { message: 'From your quests…', at: 3, tier: 1 },
      '2026-10-04': { message: 'Odd', at: 4, tier: '3' },
      '2026-10-05': { message: 'Odder', at: 5, tier: 4 },
    };
    const got = clean({ ai: { daily } }).ai.daily;
    expect(Object.keys(got).map((k) => got[k].tier)).toEqual([2, 3, undefined, undefined, undefined]);
    expect(got['2026-10-01']).toEqual({ message: 'From your sleep…', focus: 'Bed by 11', at: 1, tier: 2 });
    expect(got['2026-10-03']).toEqual({ message: 'From your quests…', focus: '', at: 3 });
  });

  it('only keeps real dates in day lists, sorted and without repeats', () => {
    const s = clean({ football: ['2026-10-02', '2026-10-01', '2026-10-01', XSS, '2026-13-01', 7], rests: 'nope' });
    expect(s.football).toEqual(['2026-10-01', '2026-10-02']);
    expect(s.rests).toEqual([]);
  });

  it('keeps body numbers numeric and in range', () => {
    const s = clean({ body: { phase: 'cut', phaseSince: '2026-09-01', entries: [{ date: '2026-10-01', weight: XSS, waist: '80,5', shoulders: 500 }, { date: '2026-10-02', weight: 75 }] } });
    expect(s.body.entries).toEqual([
      { date: '2026-10-01', weight: null, waist: 80.5, shoulders: null },
      { date: '2026-10-02', weight: 75, waist: null, shoulders: null },
    ]);
    expect(clean({ body: { phase: '__proto__' } }).body.phase).toBeNull();
  });

  it('keeps only known profile fields, with numbers as numbers', () => {
    const p = clean({ profile: { goal: 'Get strong', pullups: XSS, pushups: '20', tone: ['Calm', 5], evil: XSS, onboarded: 'yes' } }).profile;
    expect(p).toEqual({ goal: 'Get strong', pushups: 20, tone: ['Calm'] });
  });

  it('only accepts known settings values (a bad plan type used to crash every screen)', () => {
    const s = clean({ settings: { template: '__proto__', bar: XSS, perWeek: 99, restBig: 'x', remindAt: '25:00', aiProvider: 'constructor', aiBase: 'javascript:alert(1)', aiModel: '<b>', name: 'x'.repeat(50) } }).settings;
    expect(s).toMatchObject({ template: 'ab', bar: 'home', perWeek: 7, restBig: 120, remindAt: '07:00', aiProvider: '', aiBase: '', aiModel: '' });
    expect(s.name).toHaveLength(24);
    expect(clean({ settings: { aiBase: 'https://api.example.com/v1' } }).settings.aiBase).toBe('https://api.example.com/v1');
    expect(clean({ settings: { aiBase: 'http://localhost:11434/v1' } }).settings.aiBase).toBe('http://localhost:11434/v1');
    expect(clean({ settings: { aiBase: 'http://example.com/v1' } }).settings.aiBase).toBe('');
  });

  it('keeps the look only when it is one the app has, and starts everyone on the Arise look', () => {
    for (const look of ['auto', 'light', 'dark', 'system']) expect(clean({ settings: { look } }).settings.look).toBe(look);
    for (const look of [XSS, 'System', '', 5, null, ['dark'], { dark: true }, '__proto__']) expect(clean({ settings: { look } }).settings.look).toBe('auto');
    expect(clean({ settings: { name: 'Sam' } }).settings.look).toBe('auto'); // saved before there was a look
  });

  it('keeps a picked private or free AI model only when it looks like a model name', () => {
    expect(clean({ settings: { privateModel: 'llama3-3-70b', freeModel: '@cf/openai/gpt-oss-20b' } }).settings).toMatchObject({ privateModel: 'llama3-3-70b', freeModel: '@cf/openai/gpt-oss-20b' });
    expect(clean({ settings: { privateModel: XSS, freeModel: 'x'.repeat(200) } }).settings).toMatchObject({ privateModel: '', freeModel: '' });
    expect(clean({ settings: { privateModel: 5, freeModel: ['@cf/openai/gpt-oss-20b'] } }).settings).toMatchObject({ privateModel: '', freeModel: '' });
  });

  it("keeps the AI picked on this device only when it's one Arise has, the computer's own AI too", () => {
    for (const aiEngine of ['', 'private', 'device', 'local', 'free', 'own']) expect(clean({ settings: { aiEngine } }).settings.aiEngine).toBe(aiEngine);
    for (const aiEngine of [XSS, 'cloud', 'Local', 5, null]) expect(clean({ settings: { aiEngine } }).settings.aiEngine).toBe('');
  });

  it("keeps the computer's own AI choices only as Arise knows them (on this device only)", () => {
    expect(cleanLocalAI({ on: true, server: 'ollama', model: 'qwen2.5:14b', trust: ['house-model', 'house-model', 'llama3.3:latest'] })).toEqual({ on: true, server: 'ollama', model: 'qwen2.5:14b', trust: ['house-model', 'llama3.3:latest'] });
    expect(cleanLocalAI({ on: 'true', server: 'openai', model: 'qwen2.5:14b', trust: [XSS, 5, '', 'ok'] })).toEqual({ on: false, server: '', model: '', trust: ['ok'] });
    expect(cleanLocalAI({ on: true, server: 'lmstudio', model: XSS })).toEqual({ on: true, server: 'lmstudio', model: '', trust: [] });
    for (const junk of [null, 'x', 5, [], JSON.parse('{"__proto__": {"on": true}}')]) expect(cleanLocalAI(junk)).toEqual({ on: false, server: '', model: '', trust: [] });
    expect(cleanLocalAI({ trust: Array.from({ length: 50 }, (_, i) => `m${i}`) }).trust).toHaveLength(20);
  });

  it('turns usage counts into numbers (the custom AI service XSS from the audit)', () => {
    const u = clean({ ai: { usage: { input: XSS, output: 5, calls: '7' } } }).ai.usage;
    expect(u).toEqual({ input: 0, output: 5, cacheWrite: 0, cacheRead: 0, otherIn: 0, otherOut: 0, calls: 0 });
  });

  it('cleans a saved custom plan, and drops one that is unusable', () => {
    const plan = { mode: 'rotation', order: ['x'], perWeek: 4, workouts: { x: { name: 'X', tag: 't', legs: false, slots: [{ ex: 'band_row', sets: 3, min: 8, max: 12 }] } } };
    expect(clean({ customPlan: plan }).customPlan).toMatchObject({ mode: 'rotation', order: ['x'], perWeek: 4 });
    expect(clean({ customPlan: { workouts: { [XSS]: { slots: [{ ex: 'band_row' }] } }, mode: 'rotation' } }).customPlan?.order[0]).toMatch(/^[a-z0-9_]{1,24}$/);
    expect(clean({ customPlan: { workouts: { x: { slots: [{ ex: 'nope' }] } } } }).customPlan).toBeNull();
  });

  it('drops a broken workout in progress instead of refusing to open', () => {
    expect(clean({ active: { id: 'a1', workout: 'a', date: '2026-10-01', slots: [{ ex: 'band_row', sets: 3 }], items: [] } }).active).toBeNull();
    const ok = clean({ active: { id: 'a1', workout: 'a', date: '2026-10-01', slots: [{ ex: 'band_row', sets: 3, min: 8, max: 12 }], items: [{ ex: 'band_row', setup: '', sets: [{ r: '', done: false }] }], timer: { mode: 'rest', end: 5, total: 60 } } }).active;
    expect(ok?.items[0].sets).toEqual([{ r: 0, done: false }]);
    expect(ok?.timer).toEqual({ mode: 'rest', end: 5, total: 60 });
  });

  it('gives a complete, blank state for junk', () => {
    for (const junk of [null, 5, 'x', [], { sessions: 'no', logs: [], body: 7, ai: null }]) {
      const s = clean(junk);
      expect(s.sessions).toEqual([]);
      expect(s.settings).toEqual(DEFAULTS);
      expect(s.ai.chat).toEqual([]);
    }
  });

  it("keeps a goal's share link only in its exact shape", () => {
    const goal = (share: unknown) => ({ id: 'g1', title: 'Learn Spanish', category: 'learning', share });
    const good = { id: 'A1_b-'.repeat(4) + 'xy', key: 'k'.repeat(43), at: 1760000000000 };
    expect(clean({ goals: [goal({ ...good, name: true, evil: XSS })] }).goals[0].share).toEqual({ ...good, name: true });
    expect(clean({ goals: [goal({ ...good, name: 'yes' })] }).goals[0].share).toEqual(good);
    for (const bad of [{ ...good, id: XSS }, { ...good, id: 'short' }, { ...good, key: `${'k'.repeat(42)}=` }, { ...good, key: 'k'.repeat(44) }, { ...good, at: 'now' }, { id: good.id, key: good.key }, 'link', null]) {
      expect(clean({ goals: [goal(bad)] }).goals[0]).not.toHaveProperty('share');
    }
  });

  it('caps chat history and long text', () => {
    const chat = Array.from({ length: 500 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: 'x'.repeat(30000), at: i }));
    const s = clean({ ai: { chat } });
    expect(s.ai.chat).toHaveLength(400); // every chat together (lib/chats.ts)
    expect(s.ai.chat[0].text).toHaveLength(20000);
  });

  it("keeps the life log tier of a coach's reply, or of a question about a pattern, and nothing else in its place", () => {
    const chat = [
      { role: 'assistant', text: 'From your searches…', at: 1, tier: 3 },
      { role: 'assistant', text: 'From your notes…', at: 2, tier: 2 },
      { role: 'assistant', text: 'From your quests…', at: 3, tier: 1 },
      { role: 'assistant', text: 'Odd', at: 4, tier: '3' },
      { role: 'user', text: 'Arise noticed: you sleep less after late nights.', at: 5, tier: 3 },
      { role: 'user', text: 'Mine', at: 6, tier: 1 },
      { role: 'user', text: 'Odd', at: 7, tier: 4 },
    ];
    expect(clean({ ai: { chat } }).ai.chat.map((m) => (m as { tier?: number }).tier)).toEqual([3, 2, undefined, undefined, 3, undefined, undefined]);
  });
});

describe('the life log', () => {
  const ev = (over = {}) => ({ id: 'spotify:abc', source: 'spotify', kind: 'listen', at: 1792231200000, title: 'Listened to a song', tier: 2, ...over });

  it('keeps a good event, and only the fields it knows', () => {
    const full = { ...ev(), end: 1792231380000, detail: 'From the album.', url: 'https://open.spotify.com/track/1', value: 180, unit: 'sec', meta: { artist: 'Daft Punk', plays: 3, liked: true } };
    expect(cleanLifeEvent({ ...full, extra: 'no' })).toEqual(full);
  });

  it('drops events with a bad id, source, kind, time or title', () => {
    expect(cleanLifeEvent(ev({ id: 'netflix:abc' }))).toBeNull(); // not its source's id
    expect(cleanLifeEvent(ev({ id: 'spotify:has space' }))).toBeNull();
    expect(cleanLifeEvent(ev({ id: `spotify:${'x'.repeat(241)}` }))).toBeNull();
    expect(cleanLifeEvent(ev({ source: 'myspace', id: 'myspace:1' }))).toBeNull();
    expect(cleanLifeEvent(ev({ kind: 'dance' }))).toBeNull();
    expect(cleanLifeEvent(ev({ at: -1 }))).toBeNull();
    expect(cleanLifeEvent(ev({ at: Date.UTC(2300, 0, 1) }))).toBeNull();
    expect(cleanLifeEvent(ev({ title: ' \u0000 ' }))).toBeNull();
    expect(cleanLifeEvent('nope')).toBeNull();
  });

  it('cleans text, links and extras, and never lets a tier fall below its kind', () => {
    const e = cleanLifeEvent(
      ev({ title: `  Song\nwith\ttabs ${XSS} `, detail: 'a\u0007b\r\n\n\n\nc', url: 'javascript:alert(1)', value: Infinity, unit: '', end: 1, meta: { 'bad key': 1, ok: { nested: true }, fine: 'x'.repeat(600) } }),
    )!;
    expect(e.title).toBe(`Song with tabs ${XSS}`); // escaped on screen, like all text
    expect(e.detail).toBe('a b\n\nc');
    expect(e).not.toHaveProperty('url');
    expect(e).not.toHaveProperty('value');
    expect(e).not.toHaveProperty('unit');
    expect(e).not.toHaveProperty('end'); // before it started
    expect(e.meta).toEqual({ fine: 'x'.repeat(500) });
    expect(cleanLifeEvent(ev({ kind: 'search', tier: 1 }))!.tier).toBe(3);
    expect(cleanLifeEvent(ev({ tier: 1 }))!.tier).toBe(2);
    expect(cleanLifeEvent(ev({ tier: 7 }))!.tier).toBe(3); // unknown: the most private
    expect(cleanLifeEvent({ ...ev(), source: 'arise', id: 'arise:x', kind: 'note', tier: 1 })!.tier).toBe(1);
  });

  it('checks facts, summaries and the switches', () => {
    expect(cleanLifeFact({ id: 'f1', text: 'You run.', since: '2026-10-01', from: 'ai', tier: 1, sources: ['2026-10-03', 'x', '2026-10-01', '2026-10-01'], at: 5, pinned: true, until: '2026-09-01' })).toEqual({
      id: 'f1',
      text: 'You run.',
      since: '2026-10-01',
      from: 'ai',
      tier: 1,
      sources: ['2026-10-01', '2026-10-03'],
      at: 5,
      pinned: true,
    });
    expect(cleanLifeFact({ id: 'f1', text: 'x', since: '2026-10-01', from: 'someone' })).toMatchObject({ from: 'ai', tier: 3 });
    expect(cleanLifeFact({ id: '<b>', text: 'x', since: '2026-10-01' })).toBeNull();
    expect(cleanLifeFact({ id: 'f1', text: '', since: '2026-10-01' })).toBeNull();
    expect(cleanLifeSummary({ id: 'd:2026-10-16', kind: 'day', key: '2026-10-16', text: 'A day.', tier: 3, cap: 1, sig: 'x', n: 2, at: 1 })).toMatchObject({ tier: 3, cap: 3 });
    expect(cleanLifeSummary({ id: 'w:2026-10-16', kind: 'day', key: '2026-10-16', text: 'A day.' })).toBeNull();
    expect(cleanLifeSummary({ id: 'm:2026-10', kind: 'month', key: '2026-10', text: 'A month.' })).toMatchObject({ tier: 3 });
    expect(cleanLifePrefs({ lessPrivate: 'true', paused: true })).toEqual({ lessPrivate: false, paused: true });
  });
});

describe('settings for calendar reminders and quiet hours', () => {
  it('are kept when right, and the usual ones otherwise', () => {
    const s = (settings: object) => clean({ settings }).settings;
    expect(s({ quietAll: true, calRemind: -1 })).toMatchObject({ quietAll: true, calRemind: -1 });
    expect(s({ calRemind: 120 }).calRemind).toBe(120);
    for (const calRemind of [-2, 1441, 'soon', 1.5]) expect(s({ quietAll: 'yes', calRemind })).toMatchObject({ quietAll: false, calRemind: 30 });
  });
});
