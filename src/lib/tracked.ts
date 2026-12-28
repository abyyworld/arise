// Your list: the things a person is keeping track of, each in an area (applications, posts, events,
// research, places to live, trials). One is a to-do (lib/todos.ts) with an area, so it's kept,
// merged and synced end-to-end encrypted the same way; what makes it different is where it stands,
// a next step, a link and notes. Its date reminds like a deadline (lib/deadlines.ts). Pure, no AI.

import type { Todo, Todos } from './todos';
import { findWhen } from './when';

export const AREA_IDS = ['apply', 'post', 'event', 'research', 'place', 'trial'] as const;
export type Area = (typeof AREA_IDS)[number];

// Where one stands, the same five steps in every area, each with that area's own words.
export const STAGES = ['idea', 'doing', 'waiting', 'yes', 'no'] as const;
export type Stage = (typeof STAGES)[number];

interface AreaInfo {
  name: string;
  one: string; // one of them, mid-sentence
  stages: readonly [string, string, string, string, string];
  verbs: readonly [string, string, string, string]; // what its date asks for, by where it stands ('' nothing: it's on that day)
  example: string;
}
export const AREAS: Record<Area, AreaInfo> = {
  apply: { name: 'Applications', one: 'application', stages: ['To apply', 'Applying', 'Applied', 'Got it', 'Didn’t get it'], verbs: ['Apply', 'Apply', 'Check back', 'Answer'], example: 'Apply to the Northwind fellowship by 12 January' },
  post: { name: 'Posts', one: 'post', stages: ['Idea', 'Writing it', 'Ready', 'Posted', 'Dropped'], verbs: ['Post', 'Post', 'Post', ''], example: 'LinkedIn post about the robot demo on Friday' },
  event: { name: 'Events', one: 'event', stages: ['Might go', 'Signing up', 'Signed up', 'Going', 'Not going'], verbs: ['Sign up', 'Sign up', 'Check back', ''], example: 'Harbour hackathon, sign up by 3 February' },
  research: { name: 'Research', one: 'piece of research', stages: ['To do', 'Working on it', 'With others', 'Done', 'Dropped'], verbs: ['Due', 'Due', 'Check back', ''], example: 'Abstract for the touch paper, 29 January' },
  place: { name: 'Places to live', one: 'place to live', stages: ['To apply', 'Talking', 'Applied', 'Got it', 'Not this one'], verbs: ['Apply', 'Reply', 'Check back', 'Move in'], example: 'Apply to Maple hacker house by Monday' },
  trial: { name: 'Trials', one: 'trial', stages: ['To invite', 'Talking', 'Invited', 'Trying it', 'Not now'], verbs: ['Invite', 'Reply', 'Check back', 'Ask for feedback'], example: 'Invite Acme to the trial by Thursday' },
};
// What other people said to them in private: only a private AI, or none, ever reads these.
export const PRIVATE_AREAS: readonly Area[] = ['trial'];

export type Item = Todo & { area: Area };
export const isItem = (t: Todo): t is Item => !!t.area;
export const items = (todos: Todos): Item[] => Object.values(todos).filter((t): t is Item => !t.gone && isItem(t));

export const stageOf = (t: Pick<Todo, 'stage'>): Stage => t.stage || 'idea';
export const stageName = (t: Pick<Item, 'area' | 'stage'>, stage: Stage = stageOf(t)): string => AREAS[t.area].stages[STAGES.indexOf(stage)];
export const verbOf = (t: Pick<Item, 'area' | 'stage'>): string => AREAS[t.area].verbs[STAGES.indexOf(stageOf(t))] ?? '';

// Nothing more to do about it: off the list, under Finished.
export const closes = (area: Area, stage: Stage): boolean => stage === 'no' || (stage === 'yes' && (area === 'post' || area === 'research'));

// What Done on its date means: the application is in, the post is out, they've checked back.
export interface Step {
  stage: Stage;
  done: boolean;
  label: string; // the button, and what's said after
}
export function step(t: Pick<Item, 'area' | 'stage'>): Step {
  const now = stageOf(t);
  const to = (stage: Stage): Step => ({ stage, done: closes(t.area, stage), label: stageName(t, stage) });
  if (now === 'idea' || now === 'doing') return to(t.area === 'post' || t.area === 'research' ? 'yes' : 'waiting');
  if (now === 'waiting') return t.area === 'post' || t.area === 'research' ? to('yes') : { stage: now, done: false, label: 'Checked' };
  if (now === 'yes' && t.area === 'trial') return { stage: now, done: false, label: 'Asked' };
  return { stage: now, done: true, label: 'Done' };
}

// ---------- the list, in order

const byDate = (a: Todo, b: Todo) => (a.day || '9999').localeCompare(b.day || '9999') || (a.time || '99').localeCompare(b.time || '99') || Number(!!b.big) - Number(!!a.big) || a.created - b.created;
export interface Grouped {
  dated: Item[]; // soonest first, the late ones at the top
  open: Item[]; // no date yet
  waiting: Item[]; // someone else's turn, with no date to check back
  finished: Item[]; // latest first
}
export function grouped(todos: Todos, area?: Area | null): Grouped {
  const all = items(todos).filter((t) => !area || t.area === area);
  const left = all.filter((t) => !t.done);
  return {
    dated: left.filter((t) => t.day).sort(byDate),
    open: left.filter((t) => !t.day && stageOf(t) !== 'waiting').sort(byDate),
    waiting: left.filter((t) => !t.day && stageOf(t) === 'waiting').sort(byDate),
    finished: all.filter((t) => t.done).sort((a, b) => b.done! - a.done!),
  };
}

// ---------- one sentence into one of these

const URL_IN = /\bhttps?:\/\/[^\s"'<>`\\]+/i;
const PLACE = /\b(hacker ?house|co-?living|residency|sublet|house ?share|flat ?share|apartment|flat|room|lease|landlord|place to (?:live|stay))\b/i;
const TRIAL = /\b((?:free|product|customer|user) trial|trials?\b(?! run)|pilot (?:with|for|at|customer|programme|program)|beta (?:testers?|users?|customers?)|feedback from)\b/i;
const POST = /\b(?:linkedin|youtube|tiktok|instagram|twitter|x|blog|substack|reddit) (?:post|video|thread|reel|short|article)\b|^(?:post|posted|draft|write|film|record|publish)\b.*\b(?:on|for|to) (?:linkedin|youtube|tiktok|instagram|twitter|x|reddit|my blog|substack)\b|^(?:a )?(?:post|video|reel|thread) (?:about|on|for)\b/i;
const EVENT = /\b(hackathon|conference|meet-?up|summit|workshop|demo day|webinar|career fair|symposium)\b/i;
const RESEARCH = /\b(abstract|camera[- ]ready|pre-?print|rebuttal|peer review|ethics (?:form|application|approval)|literature review|(?:research|journal|conference|our|my|the|[a-z]+) paper(?! (?:towels?|cups?|plates?|bags?|round))|user study|dissertation|thesis)\b/i;
const APPLY = /\b(appl(?:y|ied|ying) (?:to|for|at)|application|fellowship|scholarship|internship|accelerator|incubator|phd|grant|bursary|summer school|graduate scheme|job at|role at)\b/i;

// The area its words point to. Trials first: those are the private ones.
export function guessArea(text: string): Area | null {
  if (TRIAL.test(text)) return 'trial';
  if (POST.test(text)) return 'post';
  if (/\bappl(?:y|ied|ying) (?:to|for|at)\b/i.test(text)) return PLACE.test(text) ? 'place' : 'apply';
  if (EVENT.test(text)) return 'event';
  if (PLACE.test(text)) return 'place';
  if (APPLY.test(text)) return 'apply';
  if (RESEARCH.test(text)) return 'research';
  return null;
}

// How a sentence starts often says where the thing stands.
const STARTS: [RegExp, Stage, Area?][] = [
  [/^(?:i(?:['’]ve| have)? )?(?:just )?applied (?:to|for|at)\s+/i, 'waiting'],
  [/^(?:i(?:['’]m| am) )?waiting to hear (?:back )?(?:from|about)\s+/i, 'waiting'],
  [/^(?:i )?(?:got into|got accepted (?:to|into|by|at)|accepted (?:to|into|by|at))\s+/i, 'yes', 'apply'],
  [/^(?:i(?:['’]ve| have)? )?(?:been )?(?:just )?(?:got )?rejected (?:by|from)\s+/i, 'no', 'apply'],
  [/^(?:i(?:['’]ve| have)? )?(?:just )?signed up (?:to|for)\s+/i, 'waiting', 'event'],
  [/^(?:i(?:['’]ve| have)? )?(?:just )?invited\s+/i, 'waiting'],
  [/^(?:i(?:['’]m| am) )?applying (?:to|for|at)\s+/i, 'doing'],
  [/^(?:i(?:['’]ve| have)? )?posted\s+/i, 'yes', 'post'],
  [/^(?:remember to |remind me to |don['’]?t forget to )?(?:apply (?:to|for|at)|sign up (?:to|for)|register for|rsvp (?:to|for)|invite|ask)\s+/i, 'idea'],
];

export interface Parsed {
  title: string;
  area: Area | null;
  stage: Stage;
  day?: string;
  time?: string;
  next?: string;
  url?: string;
}
const tidy = (s: string) => s.replace(/\s+/g, ' ').replace(/\s+([,.;:!])/g, '$1').replace(/^[\s,.;:–-]+|[\s,;:–-]+[.\s]*$/g, '').replace(/([^.])\.$/, '$1');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function parseItem(text: string, now = new Date(), area: Area | null = null): Parsed {
  let rest = text.replace(/\s+/g, ' ').trim();
  const link = URL_IN.exec(rest)?.[0].replace(/[),.;!?]+$/, '');
  if (link) rest = rest.replace(link, ' ');
  const guess = area || guessArea(rest);
  // "next: ask Jo for a reference", up to the end or a comma.
  let next = '';
  const n = /[,;.]?\s*\bnext(?: step)?(?::| is)\s+([^,;]+)/i.exec(rest);
  if (n) {
    next = n[1];
    rest = rest.replace(n[0], ' ');
  }
  const when = findWhen(rest, now);
  if (next && !when.day) {
    const w = findWhen(next, now);
    if (w.day) [when.day, when.time, next] = [w.day, w.time, w.rest];
  }
  rest = when.day ? when.rest : rest;
  let stage: Stage = 'idea';
  let found = guess;
  let start = '';
  for (const [re, to, its] of STARTS) {
    const m = re.exec(rest);
    if (!m) continue;
    stage = to;
    found ||= its || null;
    start = m[0];
    rest = rest.slice(start.length);
    break;
  }
  // What's left hanging once the date is out: "sign up by", "due", "closes".
  rest = rest.replace(/[\s,]+(?:sign up|apply|due|closes|closing|deadline|on|by|for|reply|check back)\s*[,.]?$/i, '');
  // Ask and Invite are part of what it is, in an area where that isn't the first step.
  const verb = /^(ask|invite)\b/i.exec(start.trim());
  if (verb && !(verb[1].toLowerCase() === 'ask' && found === 'place') && !(verb[1].toLowerCase() === 'invite' && found === 'trial')) rest = `${start}${rest}`;
  if (found === 'trial' && start) rest = rest.replace(/\s+(?:to|on|for|with) (?:the|a|our|my) (?:\w+ )?(?:trial|pilot|beta)$/i, '');
  const title = cap(tidy(rest).replace(/^the\s+/i, '')) || cap(tidy(text));
  const out: Parsed = { title: title.slice(0, 200), area: found, stage };
  if (when.day) out.day = when.day;
  if (when.day && when.time) out.time = when.time;
  if (tidy(next)) out.next = cap(tidy(next)).slice(0, 200);
  if (link) out.url = link;
  return out;
}

// Is what they wrote anywhere (the box on Today) one of these? Only when it's plain: it starts by
// saying so, or it names the kind of thing with a date or a link. A chore about one ("email Jo about
// the internship") is a to-do, and a sentence about the day is a note.
const CHORE = /^(call|ring|text|email|e-mail|message|book|pay|send|finish|fix|submit|clean|tidy|pick up|drop off|return|renew|cancel|order|buy|print|sign (?!up)|reply|prepare|prep|plan|check|remember|remind|don'?t forget|go to|meet|visit|review|read|study|revise|practise|practice|do|get|make|dinner|lunch|coffee|breakfast)\b/i;
const TALK = /^(i|we|he|she|they|it|my|our|had|was|today|yesterday|feeling|so|this|that|really|great)\b/i;
export function looksTracked(text: string, now = new Date()): Parsed | null {
  if (/\?\s*$/.test(text) || text.split(/\s+/).length > 24) return null;
  const p = parseItem(text, now);
  if (!p.area) return null;
  const starts = STARTS.some(([re]) => re.test(text)) || (p.area === 'post' && /^(post|draft|write|film|record|publish)\b/i.test(text));
  if (starts) return p;
  if (CHORE.test(text) || TALK.test(text)) return null;
  return p.day || p.url ? p : null;
}

// ---------- for the coach

// What an AI may read of it: names, where each stands, dates and next steps. Trials, and the notes on
// anything, are for a private AI only.
export function itemsText(todos: Todos, mayRead: boolean, compact = false): string {
  const g = grouped(todos);
  const all = [...g.dated, ...g.open, ...g.waiting].filter((t) => mayRead || !PRIVATE_AREAS.includes(t.area)).slice(0, compact ? 12 : 60);
  if (!all.length) return '';
  const lines = all.map((t) => `- ${AREAS[t.area].name}: ${t.title} (${stageName(t)}${t.day ? `, ${verbOf(t) ? `${verbOf(t).toLowerCase()} by ` : 'on '}${t.day}${t.time ? ` ${t.time}` : ''}` : ''})${t.next ? `. Next: ${t.next}` : ''}${mayRead && !compact && t.notes ? `. Notes: ${t.notes.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`);
  return `## What they're keeping track of\n${lines.join('\n')}`;
}
