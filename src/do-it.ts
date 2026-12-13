// Do it for me: a task on a website, done in the person's own browser by the Arise extension,
// one step at a time. Here: the loop. Read the page (sealed for this Arise), ask the AI they
// picked for the next few steps (lib/do-it.ts), send each step to the extension, which checks it
// and asks the person in its own window before anything risky (extension/src/lib/doit-run.ts).
//
// - Only an AI that may read sensitive notes plans (the page is browsing, tier 3: life/policy.ts).
//   The free AI, their own key and Gemini in a tab are marked Less private, as everywhere.
// - Stop halts at once: the AI's question is dropped, the extension refuses every step after and
//   gives the site's permission back.
// - What was done is logged on this device only (localStorage), never synced, never in backups.
// - Nothing runs while this page is closed: no cloud browser, no server.

import * as AI from './ai.js';
import * as BL from './life/browser-link';
import * as P from './life/policy';
import { type Entry, type Line, type Outcome, BUDGET, MAX_LINES, MAX_TASK, addEntry, buildPrompt, cleanLog, fenceName, parsePlan } from './lib/do-it';
import { type Snapshot, MAX_ROUNDS, REFUSAL_WORDS, type Refusal, describe, looksSecret, redact, siteOf } from '../extension/src/lib/doit';
import { isSealedBatch, sealBatch } from '../extension/src/lib/seal';
import { randomId } from '../extension/src/lib/bytes';

export const LOG_KEY = 'arise-doit-log';
const ALLOW_FOR = 3 * 60_000; // waiting for "Allow" in the extension's window
const ASK_FOR = 10 * 60_000; // waiting for yes or no there
const STEP_WAIT = 25_000; // one step, with the page loading after it

export type State = 'idle' | 'allow' | 'reading' | 'planning' | 'step' | 'confirm' | 'you' | 'done' | 'stopped' | 'failed';

export const status = {
  state: 'idle' as State,
  task: '',
  site: '',
  lines: [] as Line[],
  now: '', // what's happening, in plain words
  youSay: '', // a "you" step: what the person does before Continue
  note: '', // why it ended
};

let hooks = { render: () => {} };
export function initDoIt(h: Partial<typeof hooks> = {}) {
  hooks = { ...hooks, ...h };
}
const draw = () => {
  try {
    hooks.render();
  } catch {}
};

// ---------- the log

export function readLog(): Entry[] {
  try {
    return cleanLog(JSON.parse(localStorage.getItem(LOG_KEY) || '[]'));
  } catch {
    return [];
  }
}
function writeLog(list: Entry[]) {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(list));
  } catch {}
}
export function forgetDoItLog() {
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {}
}

// ---------- may it run here

export const busy = () => !['idle', 'done', 'stopped', 'failed'].includes(status.state);

// Why it can't start now, in plain words, or '' when it can.
export function blocker(): string {
  if (!BL.here()) return 'This needs the Arise extension in this browser, linked to Arise (Settings, Your life: browser).';
  if (!AI.ready()) return 'Turn on the AI coach in Settings first.';
  if (P.cap() < 3) return "The AI you use now may not read web pages for you. The private AI can, the AI on your computer can, or you can let less private AIs read your life log in What Arise knows.";
  return '';
}

// Less private: the AI that plans reads the page and is a company that can read what it's sent.
export const lessPrivate = () => P.lessPrivate(AI.engine() as P.Engine | null);

// ---------- one task

let current: { run: string; id: string; stop: boolean; ai: AbortController | null; resume: ((go: boolean) => void) | null } | null = null;
let POLL = 1000; // asking the extension how it's going
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function note(what: string, outcome: Outcome, extra = '') {
  // (A card or bank number the AI tried to type never goes in the log, nor back to the AI.)
  status.lines = [...status.lines, { at: Date.now(), what: redact(what), outcome, ...(extra ? { note: redact(extra) } : {}) }].slice(-MAX_LINES);
  save('running');
  draw();
}

function save(end: Entry['end']) {
  if (!current) return;
  writeLog(addEntry(readLog(), { id: current.id, at: Date.now(), task: status.task, site: status.site, lines: status.lines, end, ...(status.note ? { note: status.note } : {}) }));
}

function finish(state: 'done' | 'stopped' | 'failed', why = '') {
  if (!current) return;
  status.state = state;
  status.note = why;
  status.now = '';
  status.youSay = '';
  save(state);
  const h = BL.here();
  if (h) void h.ask({ t: 'doitStop', link: h.id, run: current.run }).catch(() => null);
  current = null;
  draw();
}

const stopped = () => !current || current.stop;

// Stop: at once. The AI's question is dropped and the extension refuses every step after.
export function stop() {
  if (!current) return;
  current.stop = true;
  current.ai?.abort();
  current.resume?.(false);
  finish('stopped', 'You stopped it.');
}

// The person did their part (a "you" step) and tapped Continue.
export function carryOn() {
  current?.resume?.(true);
}

type Reply = Record<string, unknown> | null;

const ERRORS: Record<string, string> = {
  'left-site': 'The page moved to another site. Arise only works on the site you started on. Finish it yourself there, or start again.',
  tab: 'The tab for the task was closed.',
  page: "Arise couldn't read or use the page. Try again, or do it yourself.",
  'bad-url': 'Use a full website address that starts with https://. Arise does tasks on other sites, not on its own or on Gemini.',
  'not-linked': 'Link this browser to Arise first.',
  'not-allowed': "The site wasn't allowed in the Arise window.",
  'no-task': 'The extension ended the task.',
  gone: "The Arise extension didn't answer. Reload this page and try again.",
};

export async function start(taskIn: string, urlIn: string): Promise<void> {
  if (busy()) return;
  const task = String(taskIn || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TASK);
  let url = String(urlIn || '').trim();
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  Object.assign(status, { state: 'idle', task, site: siteOf(url), lines: [], now: '', youSay: '', note: '' });
  const no = !task ? 'Say what to do first.' : !status.site ? ERRORS['bad-url'] : looksSecret(task) ? 'Take the card or bank number out of the task. Arise never sends those: you type them on the page yourself.' : blocker();
  if (no) {
    status.state = 'failed';
    status.note = no;
    draw();
    return;
  }
  const h = BL.here()!;
  current = { run: '', id: randomId(12), stop: false, ai: null, resume: null };
  status.state = 'allow';
  status.now = 'Asking the Arise extension…';
  draw();
  try {
    await loop(h, task, url);
  } catch (err) {
    if (!stopped()) finish('failed', (err as Error)?.message || 'Something went wrong.');
  }
}

async function loop(h: NonNullable<ReturnType<typeof BL.here>>, task: string, url: string) {
  const k = (await h.ask({ t: 'doitKey', link: h.id })) as Reply;
  if (stopped()) return;
  if (!k?.ok || typeof k.dkey !== 'string') return finish('failed', ERRORS[String(k?.error)] || ERRORS.gone);
  const dkey = k.dkey;
  const seal = (payload: unknown) => {
    const now = Date.now();
    return sealBatch(dkey, h.id, { id: randomId(16), from: now, to: now, n: 1 }, payload);
  };
  const s = (await h.ask({ t: 'doitStart', link: h.id, box: await seal({ v: 1, task, url }) }, 15_000)) as Reply;
  if (stopped()) return;
  if (!s?.ok || typeof s.run !== 'string') return finish('failed', ERRORS[String(s?.error)] || ERRORS.gone);
  current!.run = s.run;
  status.site = String(s.site || status.site);

  // The site: allowed in the extension's window.
  if (s.state === 'allow') {
    status.now = `Allow ${status.site} in the Arise window that opened.`;
    draw();
    const from = Date.now();
    for (;;) {
      await wait(POLL);
      if (stopped()) return;
      const r = (await h.ask({ t: 'doitState', link: h.id, run: s.run })) as Reply;
      if (r?.ok && r.state === 'ready') break;
      if (!r?.ok || r.state === 'stopped') return finish('stopped', 'It was stopped in the Arise window.');
      if (Date.now() - from > ALLOW_FOR) return finish('failed', ERRORS['not-allowed']);
    }
  }

  const ai = AI.engine();
  const budget = ai === 'device' ? BUDGET.small : BUDGET.full;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    if (stopped()) return;
    // The page as it is now.
    status.state = 'reading';
    status.now = 'Reading the page…';
    draw();
    const l = (await h.ask({ t: 'doitLook', link: h.id, run: s.run }, STEP_WAIT)) as Reply;
    if (stopped()) return;
    if (!l?.ok) return end(l);
    const opened = isSealedBatch(l.box) && l.box.link === h.id ? ((await BL.openHere(l.box)) as { v?: number; run?: string; snap?: Snapshot } | null) : null;
    const snap = opened?.v === 1 && opened.run === s.run ? opened.snap : null;
    if (!snap || !Array.isArray(snap.items)) return finish('failed', ERRORS.page);

    // The next steps, from the AI they picked.
    status.state = 'planning';
    status.now = 'Working out the next steps…';
    draw();
    const prompt = buildPrompt({ task, snap, site: status.site, history: status.lines, fence: fenceName(), budget });
    let plan = null;
    for (let t = 0; t < 2 && !plan; t++) {
      current!.ai = new AbortController();
      const text = await AI.planDoIt(prompt, { signal: current!.ai.signal }).catch((err: Error) => {
        if (!stopped()) finish('failed', err?.message || 'The AI didn\'t answer.');
        return null;
      });
      if (stopped() || text === null) return;
      plan = parsePlan(text);
    }
    if (!plan) return finish('failed', "The AI's plan didn't make sense. Try again, or try another AI.");
    if (plan.stop) return finish('failed', plan.stop);

    let again = false;
    for (const step of plan.steps) {
      if (stopped()) return;
      if (step.do === 'done') {
        note(step.say || 'Done', 'done');
        return finish('done', step.say || 'Done.');
      }
      if (step.do === 'you') {
        if (!(await yourTurn(step.say || 'Do this part yourself in the tab.'))) return;
        note(step.say || 'Your part', 'you');
        again = true;
        break;
      }
      const item = step.ref ? snap.items.find((i) => i.ref === step.ref) : undefined;
      const what = redact(describe(step, item, status.site));
      status.state = 'step';
      status.now = what;
      draw();
      const r = (await h.ask({ t: 'doitStep', link: h.id, run: s.run, box: await seal({ v: 1, snap: snap.id, step }) }, STEP_WAIT)) as Reply;
      if (stopped()) return;
      if (!r) return finish('failed', ERRORS.page);
      if (!r.ok) {
        const error = String(r.error || 'page');
        if (error === 'stale') {
          again = true;
          break;
        }
        if (error === 'sensitive' || error === 'secret') {
          // Never filled by Arise: the person does it.
          note(what, 'refused', REFUSAL_WORDS[error as Refusal]);
          if (!(await yourTurn(`${REFUSAL_WORDS[error as Refusal]} Fill it in yourself in the tab, then tap Continue.`))) return;
          note('You filled it in', 'you');
          again = true;
          break;
        }
        if (error in REFUSAL_WORDS) {
          note(what, 'refused', REFUSAL_WORDS[error as Refusal]);
          continue;
        }
        return end(r);
      }
      if (r.state === 'confirm') {
        const answer = await confirmed(h, s.run, String(r.ask || ''), what);
        if (answer === 'stopped') return;
        if (answer === 'no') {
          note(what, 'asked-no');
          again = true;
          break;
        }
        if (answer === 'failed') {
          note(what, 'failed');
          again = true;
          break;
        }
        note(what, 'asked-yes');
        again = true; // the page may have changed after a step like that
        break;
      }
      note(what, 'done');
      if (r.moved) {
        again = true;
        break;
      }
    }
    if (plan.done && !again) return finish('done', 'Done.');
  }
  finish('failed', 'That took too many steps, so Arise stopped. Finish it yourself in the tab.');
}

function end(r: Reply) {
  const e = String(r?.error || 'page');
  if (e === 'no-task' || r?.state === 'stopped') return finish('stopped', 'It was stopped in the Arise window.');
  finish('failed', ERRORS[e] || ERRORS.page);
}

// A step the person does: Continue goes on, Stop ends it.
function yourTurn(say: string): Promise<boolean> {
  if (!current) return Promise.resolve(false);
  status.state = 'you';
  status.youSay = say;
  status.now = '';
  draw();
  return new Promise((resolve) => {
    current!.resume = (go) => {
      if (current) current.resume = null;
      status.youSay = '';
      resolve(go && !stopped());
    };
  });
}

// Waits for the person's answer in the extension's window.
async function confirmed(h: NonNullable<ReturnType<typeof BL.here>>, run: string, ask: string, what: string): Promise<'yes' | 'no' | 'failed' | 'stopped'> {
  status.state = 'confirm';
  status.now = `Waiting for you in the Arise window: ${what}`;
  draw();
  const from = Date.now();
  for (;;) {
    await wait(POLL);
    if (stopped()) return 'stopped';
    const r = (await h.ask({ t: 'doitState', link: h.id, run })) as Reply;
    if (stopped()) return 'stopped';
    if (!r?.ok || r.state === 'stopped') {
      finish('stopped', 'It was stopped in the Arise window.');
      return 'stopped';
    }
    const last = r.last as { ask?: string; result?: string } | undefined;
    if (r.state !== 'confirm' && last?.ask === ask) return last.result === 'ran' ? 'yes' : last.result === 'declined' ? 'no' : 'failed';
    if (Date.now() - from > ASK_FOR + 60_000) return 'no';
  }
}

// For the tests.
export const _test = {
  poll(ms: number) {
    POLL = ms;
  },
  reset() {
    current = null;
    Object.assign(status, { state: 'idle', task: '', site: '', lines: [], now: '', youSay: '', note: '' });
  },
};
