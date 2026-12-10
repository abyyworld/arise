// Do it for me, the extension's side: one task at a time, on one site, in a tab of this browser.
//
// Arise (through content.ts) starts a task, asks for the page as read, and sends one step at a
// time. The extension:
// - asks the browser for the task's site only (an optional permission), in its own window, and
//   gives it back when the task ends, is stopped, or sits for 15 minutes;
// - checks every step itself (doit.ts check), whatever Arise or the AI said;
// - asks the person in its own window before every risky step (doit.ts riskOf, worked out from
//   the thing on the page right now), and presses it only if it still says what they said yes
//   to. A web page can't open or answer that window, and nothing turns it off;
// - stops at once on Stop, from Arise or from its window, and refuses every step after.
//
// The page as read is sealed for Arise's key (like the rest of the link: seal.ts); steps come
// sealed for a key of the extension's own for this link.
//
// Protocol (Arise's page, through content.ts; each with `link`):
//   doitKey                → {ok, dkey}
//   doitStart {box}        → {ok, run, state: 'allow' | 'ready', site}; box: {v:1, task, url}
//   doitState {run}        → {ok, state, last?}   state: allow | ready | confirm | stopped
//   doitLook {run}         → {ok, box} the page as read (a Snapshot without hints)
//   doitStep {run, box}    → {ok, state: 'ran' | 'confirm', moved?} or {ok: false, error}; box: {v:1, snap, step}
//   doitStop {run?}        → {ok}
// The extension's window (doit.html, runtime messages with DOIT_NS):
//   show → what's waiting; allowed → the site was allowed; answer {ask, yes}; stop

import { fromB64url, randomId, toB64url } from './bytes';
import { type SealedBatch, isSealedBatch, openBatch, sealBatch } from './seal';
import { type Item, type Snapshot, type Step, type Why, MAX_TASK, check, cleanStep, describe, onSite, riskOf, sitePattern, siteOf } from './doit';
import type { KV } from './gemini';

export const IDLE_FOR = 15 * 60_000; // a task nobody touches ends, and its site is given back
export const STALE_ASK = 10 * 60_000; // a question nobody answers counts as "no"

const K = { run: 'doit:run', key: 'doit:key', granted: 'doit:granted' };
const ID = /^[A-Za-z0-9_-]{16,64}$/;
const isId = (s: unknown): s is string => typeof s === 'string' && ID.test(s);
const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const;

export type DoitRequest =
  | { t: 'doitKey'; link: string }
  | { t: 'doitStart'; link: string; box: SealedBatch }
  | { t: 'doitState'; link: string; run: string }
  | { t: 'doitLook'; link: string; run: string }
  | { t: 'doitStep'; link: string; run: string; box: SealedBatch }
  | { t: 'doitStop'; link: string; run?: string };

export function parseDoitRequest(x: unknown): DoitRequest | null {
  const m = x as Record<string, unknown>;
  if (!m || typeof m !== 'object' || !isId(m.link)) return null;
  const box = isSealedBatch(m.box) && m.box.ct.length <= 50_000 ? m.box : null;
  switch (m.t) {
    case 'doitKey':
      return { t: 'doitKey', link: m.link };
    case 'doitStart':
      return box ? { t: 'doitStart', link: m.link, box } : null;
    case 'doitState':
    case 'doitLook':
      return isId(m.run) ? { t: m.t, link: m.link, run: m.run } : null;
    case 'doitStep':
      return isId(m.run) && box ? { t: 'doitStep', link: m.link, run: m.run, box } : null;
    case 'doitStop':
      return m.run === undefined || isId(m.run) ? { t: 'doitStop', link: m.link, ...(isId(m.run) ? { run: m.run } : {}) } : null;
  }
  return null;
}

// The question the extension's window shows before a risky step.
export interface Pending {
  ask: string;
  step: Step;
  what: string; // what will happen, from the thing on the page (describe)
  label: string; // its words now: it's pressed only if it still says this
  why: Why[];
  say: string; // the AI's own words for the step, shown second
  title: string; // the page's title
  at: number;
}

export interface Run {
  id: string;
  link: string;
  task: string;
  site: string;
  url: string;
  tab?: number;
  state: 'allow' | 'ready' | 'confirm' | 'stopped';
  snap?: string; // the page as last read
  title?: string; // its title
  pending?: Pending;
  last?: { ask: string; result: 'ran' | 'declined' | 'failed'; error?: string; moved?: boolean };
  touched: number;
}

export interface DoitEnv {
  local: KV;
  session: KV;
  now(): number;
  link(): Promise<{ id: string; pub: string; origin: string } | null>;
  blocked: string[]; // addresses a task may never be on (Arise's own pages, Gemini's tab)
  granted(pattern: string): Promise<boolean>;
  revoke(pattern: string): Promise<void>;
  openWindow(): Promise<void>; // the extension's doit.html
  closeWindow(): Promise<void>;
  openTab(url: string): Promise<number | null>;
  tabUrl(tab: number): Promise<string | null>; // null: the tab is gone
  navigate(tab: number, url: string): Promise<void>;
  settle(tab: number): Promise<void>; // waits for the page to finish loading
  page(tab: number, msg: unknown): Promise<unknown>; // the tab's script (doit-page.ts); null when it can't be reached
}

// ---------- kept

async function getRun(env: DoitEnv): Promise<Run | null> {
  const r = (await env.session.get([K.run]))[K.run] as Run | undefined;
  return r && typeof r === 'object' && isId(r.id) ? r : null;
}
const putRun = (env: DoitEnv, r: Run) => env.session.set({ [K.run]: { ...r, touched: env.now() } });

async function keyFor(env: DoitEnv, link: string): Promise<string> {
  const got = (await env.local.get([K.key]))[K.key] as { link?: string; pub?: string; priv?: string } | undefined;
  if (got?.link === link && got.pub && got.priv) return got.pub;
  const pair = (await crypto.subtle.generateKey(CURVE, true, ['deriveBits'])) as CryptoKeyPair;
  const kept = { link, pub: toB64url(await crypto.subtle.exportKey('raw', pair.publicKey)), priv: toB64url(await crypto.subtle.exportKey('pkcs8', pair.privateKey)) };
  await env.local.set({ [K.key]: kept });
  return kept.pub;
}

async function openFor(env: DoitEnv, link: string, box: SealedBatch): Promise<unknown> {
  const got = (await env.local.get([K.key]))[K.key] as { link?: string; priv?: string } | undefined;
  if (got?.link !== link || !got.priv || box.link !== link) return null;
  try {
    const key = await crypto.subtle.importKey('pkcs8', fromB64url(got.priv), CURVE, false, ['deriveBits']);
    return await openBatch(key, box);
  } catch {
    return null;
  }
}

// Sites asked for, so each is given back even after a restart.
async function noteGranted(env: DoitEnv, pattern: string, on: boolean) {
  const list = ((await env.local.get([K.granted]))[K.granted] as string[] | undefined) || [];
  const next = on ? [...new Set([...list, pattern])] : list.filter((p) => p !== pattern);
  await env.local.set({ [K.granted]: next });
}

// Ends the task: the window closes, the site's permission goes back. The tab stays, for the person.
export async function end(env: DoitEnv): Promise<void> {
  const r = await getRun(env);
  if (r && r.state !== 'stopped') await env.session.set({ [K.run]: { ...r, state: 'stopped', pending: undefined, touched: env.now() } });
  await env.closeWindow().catch(() => {});
  const list = ((await env.local.get([K.granted]))[K.granted] as string[] | undefined) || [];
  for (const p of list) await env.revoke(p).catch(() => {});
  await env.local.set({ [K.granted]: [] });
}

// A task left alone ends (the background calls this every minute), and so does one at a start.
export async function expire(env: DoitEnv): Promise<void> {
  const r = await getRun(env);
  if (r && r.state !== 'stopped' && env.now() - r.touched > IDLE_FOR) await end(env);
  else if (!r || r.state === 'stopped') {
    const list = ((await env.local.get([K.granted]))[K.granted] as string[] | undefined) || [];
    if (list.length) await end(env);
  }
}

// ---------- Arise's requests

type Reply = Record<string, unknown>;

export async function pageRequest(env: DoitEnv, req: DoitRequest, origin: string): Promise<Reply> {
  const link = await env.link();
  if (!link || link.origin !== origin || link.id !== req.link) return { ok: false, error: 'not-linked' };
  if (req.t === 'doitKey') return { ok: true, dkey: await keyFor(env, link.id) };
  if (req.t === 'doitStart') return start(env, link.id, req.box);
  const r = await getRun(env);
  if (req.t === 'doitStop') {
    if (r && r.link === link.id && (!req.run || req.run === r.id)) await end(env);
    return { ok: true };
  }
  if (!r || r.link !== link.id || r.id !== req.run) return { ok: false, error: 'no-task' };
  if (r.state === 'stopped') return { ok: true, state: 'stopped' };
  if (req.t === 'doitState') return state(env, r);
  if (r.state === 'allow') return { ok: false, error: 'not-allowed' };
  if (r.state === 'confirm') return { ok: false, error: 'busy' };
  if (req.t === 'doitLook') return look(env, r, link.pub);
  return stepRequest(env, r, req.box);
}

async function start(env: DoitEnv, link: string, box: SealedBatch): Promise<Reply> {
  const o = (await openFor(env, link, box)) as { v?: number; task?: unknown; url?: unknown } | null;
  if (!o || o.v !== 1 || typeof o.task !== 'string' || typeof o.url !== 'string' || !o.task.trim()) return { ok: false, error: 'bad' };
  const site = siteOf(o.url);
  if (!site || env.blocked.some((b) => onSite(b, site))) return { ok: false, error: 'bad-url' };
  await end(env); // one task at a time: an older one ends here
  const run: Run = { id: randomId(16), link, task: o.task.trim().slice(0, MAX_TASK), site, url: o.url, state: 'allow', touched: env.now() };
  const pattern = sitePattern(site);
  await noteGranted(env, pattern, true);
  if (await env.granted(pattern).catch(() => false)) return ready(env, run);
  await putRun(env, run);
  await env.openWindow().catch(() => {});
  return { ok: true, run: run.id, state: 'allow', site };
}

async function ready(env: DoitEnv, run: Run): Promise<Reply> {
  const tab = await env.openTab(run.url).catch(() => null);
  if (tab == null) {
    await end(env);
    return { ok: false, error: 'tab' };
  }
  await putRun(env, { ...run, tab, state: 'ready' });
  return { ok: true, run: run.id, state: 'ready', site: run.site };
}

async function state(env: DoitEnv, r: Run): Promise<Reply> {
  // A question nobody answered for a long time is a "no".
  if (r.state === 'confirm' && r.pending && env.now() - r.pending.at > STALE_ASK) {
    const next: Run = { ...r, state: 'ready', pending: undefined, last: { ask: r.pending.ask, result: 'declined' } };
    await putRun(env, next);
    await env.closeWindow().catch(() => {});
    return { ok: true, state: 'ready', last: next.last };
  }
  await putRun(env, r);
  return { ok: true, state: r.state, ...(r.last ? { last: r.last } : {}), ...(r.pending ? { ask: r.pending.ask, what: r.pending.what } : {}) };
}

// The tab, if it's still there and still on the task's site.
async function onTab(env: DoitEnv, r: Run): Promise<{ ok: true; tab: number; url: string } | { ok: false; error: string }> {
  if (r.tab == null) return { ok: false, error: 'tab' };
  const url = await env.tabUrl(r.tab).catch(() => null);
  if (url == null) return { ok: false, error: 'tab' };
  if (!onSite(url, r.site)) return { ok: false, error: 'left-site' };
  return { ok: true, tab: r.tab, url };
}

async function look(env: DoitEnv, r: Run, pub: string): Promise<Reply> {
  const t = await onTab(env, r);
  if (!t.ok) return t;
  const id = randomId(12);
  const snap = (await env.page(t.tab, { t: 'look', id }).catch(() => null)) as Snapshot | null;
  if (!snap || snap.id !== id || !Array.isArray(snap.items)) return { ok: false, error: 'page' };
  await putRun(env, { ...r, snap: id, title: String(snap.title || '').slice(0, 200) });
  // To Arise: without the hints (names and ids on the page), which only the checks here need.
  const out: Snapshot = { ...snap, items: snap.items.map(({ hints: _h, ...i }) => i) };
  const now = env.now();
  return { ok: true, box: await sealBatch(pub, r.link, { id: randomId(16), from: now, to: now, n: 1 }, { v: 1, run: r.id, snap: out }) };
}

async function stepRequest(env: DoitEnv, r: Run, box: SealedBatch): Promise<Reply> {
  const o = (await openFor(env, r.link, box)) as { v?: number; snap?: unknown; step?: unknown } | null;
  const step = o?.v === 1 ? cleanStep(o.step) : null;
  if (!step || step.do === 'you' || step.do === 'done') return { ok: false, error: 'bad' };
  if (step.do !== 'open' && step.do !== 'scroll' && o?.snap !== r.snap) return { ok: false, error: 'stale' };
  const t = await onTab(env, r);
  if (!t.ok) return t;

  if (step.do === 'open') {
    let url = '';
    try {
      url = new URL(step.url || '', t.url).href;
    } catch {}
    const c = check({ ...step, url }, { id: '', url: t.url, title: '', text: '', items: [] }, r.site);
    if (!c.ok) return { ok: false, error: c.error };
    const s = { ...step, url };
    const risk = riskOf(s);
    if (risk.risky) return ask(env, r, s, url, describe(s, null, r.site), risk.why);
    await env.navigate(t.tab, url);
    await env.settle(t.tab).catch(() => {});
    await putRun(env, { ...r, snap: undefined });
    return { ok: true, state: 'ran', moved: true };
  }

  const p = (await env.page(t.tab, { t: 'peek', id: r.snap, step, site: r.site }).catch(() => null)) as { ok?: boolean; error?: string; item?: Item; risky?: boolean; why?: Why[] } | null;
  if (!p) return { ok: false, error: 'page' };
  if (!p.ok) return { ok: false, error: p.error || 'page' };
  // The risk again here, from what the tab said the thing is (the tab's script works it out too).
  const risk = riskOf(step, p.item);
  const why = [...new Set([...(risk.why || []), ...(Array.isArray(p.why) ? p.why : [])])] as Why[];
  if (risk.risky || p.risky) return ask(env, r, step, p.item?.label || '', describe(step, p.item, r.site), why);
  return run(env, r, t.tab, t.url, step);
}

// Does a step that needs no question, or one the person said yes to (`sure`: its words then).
async function run(env: DoitEnv, r: Run, tab: number, before: string, step: Step, sure?: string): Promise<Reply> {
  if (step.do === 'open') {
    await env.navigate(tab, step.url!);
    await env.settle(tab).catch(() => {});
    await putRun(env, { ...r, snap: undefined, state: 'ready', pending: undefined });
    return { ok: true, state: 'ran', moved: true };
  }
  const a = (await env.page(tab, { t: 'act', id: r.snap, step, site: r.site, ...(sure !== undefined ? { sure } : {}) }).catch(() => null)) as { ok?: boolean; error?: string; item?: Item } | null;
  if (!a) return { ok: false, error: 'page' };
  if (!a.ok) {
    // It became risky since it was looked at: it's asked about after all.
    if (a.error === 'needs-ok' && sure === undefined && a.item) return ask(env, r, step, a.item.label, describe(step, a.item, r.site), riskOf(step, a.item).why);
    return { ok: false, error: a.error || 'page' };
  }
  const moves = step.do === 'click' || (step.do === 'type' && step.enter);
  if (moves) await env.settle(tab).catch(() => {});
  const after = moves ? await env.tabUrl(tab).catch(() => null) : before;
  const moved = after !== before;
  await putRun(env, { ...r, state: 'ready', pending: undefined, ...(moved ? { snap: undefined } : {}) });
  return { ok: true, state: 'ran', moved };
}

async function ask(env: DoitEnv, r: Run, step: Step, label: string, what: string, why: Why[]): Promise<Reply> {
  const pending: Pending = { ask: randomId(12), step, what, label, why: why.length ? why : ['button'], say: step.say, title: r.title || '', at: env.now() };
  await putRun(env, { ...r, state: 'confirm', pending });
  await env.openWindow().catch(() => {});
  return { ok: true, state: 'confirm', ask: pending.ask, what };
}

// ---------- the extension's own window (doit.html)

// The window was closed while it asked: the step is skipped, as with "No".
export async function windowClosed(env: DoitEnv): Promise<void> {
  const r = await getRun(env);
  if (r?.state === 'confirm' && r.pending) await putRun(env, { ...r, state: 'ready', pending: undefined, last: { ask: r.pending.ask, result: 'declined' } });
}

export type WindowRequest = { t: 'show' } | { t: 'allowed' } | { t: 'answer'; ask: string; yes: boolean } | { t: 'stop' };

export function parseWindowRequest(x: unknown): WindowRequest | null {
  const m = x as Record<string, unknown>;
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'show' || m.t === 'allowed' || m.t === 'stop') return { t: m.t };
  if (m.t === 'answer' && typeof m.ask === 'string' && typeof m.yes === 'boolean') return { t: 'answer', ask: m.ask, yes: m.yes };
  return null;
}

export async function windowRequest(env: DoitEnv, req: WindowRequest): Promise<Reply> {
  const r = await getRun(env);
  if (req.t === 'stop') {
    await end(env);
    return { ok: true, state: 'stopped' };
  }
  if (!r || r.state === 'stopped') return { ok: true, state: 'none' };
  if (req.t === 'show') {
    return { ok: true, state: r.state, task: r.task, site: r.site, pattern: sitePattern(r.site), ...(r.pending ? { pending: r.pending } : {}) };
  }
  if (req.t === 'allowed') {
    if (r.state !== 'allow') return { ok: true, state: r.state };
    if (!(await env.granted(sitePattern(r.site)).catch(() => false))) return { ok: false, error: 'not-allowed' };
    return ready(env, r);
  }
  // An answer: only to the question waiting now.
  if (r.state !== 'confirm' || !r.pending || r.pending.ask !== req.ask) return { ok: false, error: 'not-asked' };
  const p = r.pending;
  if (!req.yes) {
    await putRun(env, { ...r, state: 'ready', pending: undefined, last: { ask: p.ask, result: 'declined' } });
    return { ok: true, state: 'ready' };
  }
  const t = await onTab(env, r);
  if (!t.ok) {
    await putRun(env, { ...r, state: 'ready', pending: undefined, last: { ask: p.ask, result: 'failed', error: t.error } });
    return t;
  }
  const out = await run(env, { ...r, state: 'ready', pending: undefined }, t.tab, t.url, p.step, p.step.do === 'open' ? undefined : p.label);
  const now = (await getRun(env)) || r;
  const last = out.ok ? { ask: p.ask, result: 'ran' as const, moved: !!out.moved } : { ask: p.ask, result: 'failed' as const, error: String(out.error || 'page') };
  await putRun(env, { ...now, state: now.state === 'stopped' ? 'stopped' : 'ready', pending: undefined, last });
  return out;
}

