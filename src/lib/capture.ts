// The box on Today: write anything, and Arise works out what it is, on the device, with no AI.
// A to-do (with its day and time if the words have one), something to keep track of (an application,
// an event: lib/tracked.ts), groceries, money owed, a meal (with a
// rough guess of its calories and protein: lib/food.ts), a question for the coach, or else a note
// for the day. The person sees what it will be before it's saved and can pick
// another kind (everyday-ui.js).

import { type Dir, line } from './everyday';
import { allFood, guessFood, type Guess } from './food';
import { mealAt, type MealTime } from './meals';
import { looksTracked, parseItem, type Area, type Stage } from './tracked';
import { findWhen, keyOf } from './when';

export { findWhen } from './when';

export type Kind = 'todo' | 'item' | 'grocery' | 'debt' | 'meal' | 'question' | 'note';

export interface Capture {
  kind: Kind;
  text: string; // what was written, tidied
  title?: string; // todo: without the day and time words
  day?: string; // todo, item, debt (due)
  time?: string; // todo, item
  area?: Area; // item: something to keep track of (lib/tracked.ts), and what's known about it
  stage?: Stage;
  next?: string;
  url?: string;
  items?: { name: string; qty?: string }[]; // grocery
  who?: string; // debt
  amount?: number;
  cur?: string;
  dir?: Dir;
  what?: string;
  meal?: MealTime; // meal: breakfast, lunch, dinner or a snack
  food?: string; // meal: what was eaten, in their words
  guess?: Guess; // meal: its rough calories and protein
  at?: number; // meal: when, if the words said a time earlier today
}

// ---------- money

const CURS: [RegExp, string][] = [
  [/^(£|gbp|pounds?|quid)$/i, 'GBP'],
  [/^(\$|usd|dollars?|bucks)$/i, 'USD'],
  [/^(€|eur|euros?)$/i, 'EUR'],
  [/^(uzs|so'?m|soum|sum)$/i, 'UZS'],
  [/^(₹|inr|rupees?)$/i, 'INR'],
  [/^(¥|jpy|yen)$/i, 'JPY'],
  [/^(rub|roubles?|rubles?)$/i, 'RUB'],
  [/^(try|lira)$/i, 'TRY'],
];
const UNIT = "(?:£|\\$|€|₹|¥|gbp|usd|eur|uzs|inr|jpy|rub|try|pounds?|quid|dollars?|bucks|euros?|so'?m|soum|sum|rupees?|yen|roubles?|rubles?|lira)";
// Groups: the unit before, the number, thousand or million, the unit after.
const AMOUNT = `(?:(${UNIT})\\s?)?(\\d[\\d,]*(?:\\.\\d{1,2})?)\\s?(k|thousand|million|m)?\\b\\s?(?:(${UNIT})(?![a-z]))?`;
const curOf = (s?: string) => (s ? CURS.find(([re]) => re.test(s.trim()))?.[1] : undefined);

function amountOf(m: RegExpExecArray, at: number): { amount: number; cur?: string } | null {
  const raw = m[at + 2].replace(/,/g, '');
  let n = Number(raw);
  const big = (m[at + 3] || '').toLowerCase();
  if (big === 'k' || big === 'thousand') n *= 1000;
  else if (big === 'm' || big === 'million') n *= 1_000_000;
  if (!(n > 0)) return null;
  return { amount: Math.round(n * 100) / 100, cur: curOf(m[at + 1]) || curOf(m[at + 4]) };
}

const NAME = "([A-Za-z\\u00C0-\\u024F][\\w\\u00C0-\\u024F'.-]*(?: [A-Z\\u00C0-\\u024F][\\w\\u00C0-\\u024F'.-]*)?)";
const FOR = '(?:\\s+(?:for|from) (.+))?';
const I_HAVE = "(?:i(?:['’]ve| have)? )?"; // people leave the "I" out: "lent Maya 15"

interface DebtFound {
  who: string;
  amount: number;
  cur?: string;
  dir: Dir;
  what?: string;
}

export function findDebt(text: string): DebtFound | null {
  const t = text.trim().replace(/[.!]+$/, '');
  const tries: [RegExp, Dir, 'name-first' | 'amount-first'][] = [
    [new RegExp(`^${NAME} owes me ${AMOUNT}${FOR}$`, 'i'), 'owed', 'name-first'],
    [new RegExp(`^(?:i )?owe ${NAME} ${AMOUNT}${FOR}$`, 'i'), 'owe', 'name-first'],
    [new RegExp(`^${I_HAVE}lent ${NAME} ${AMOUNT}${FOR}$`, 'i'), 'owed', 'name-first'],
    [new RegExp(`^${NAME} lent me ${AMOUNT}${FOR}$`, 'i'), 'owe', 'name-first'],
    [new RegExp(`^${I_HAVE}borrowed ${AMOUNT} from ${NAME}${FOR}$`, 'i'), 'owe', 'amount-first'],
    [new RegExp(`^${NAME} borrowed ${AMOUNT}(?: from me)?${FOR}$`, 'i'), 'owed', 'name-first'],
    [new RegExp(`^i paid ${AMOUNT} for ${NAME}${FOR}$`, 'i'), 'owed', 'amount-first'],
    [new RegExp(`^${NAME} paid ${AMOUNT} for me${FOR}$`, 'i'), 'owe', 'name-first'],
  ];
  for (const [re, dir, order] of tries) {
    const m = re.exec(t);
    if (!m) continue;
    const who = order === 'name-first' ? m[1] : m[5];
    const a = amountOf(m, order === 'name-first' ? 1 : 0);
    if (!who || !a || /^(i|me|you|we|they|he|she|it)$/i.test(who)) continue;
    const what = line(m[6], 120);
    return { who: who.charAt(0).toUpperCase() + who.slice(1), dir, ...a, ...(what ? { what } : {}) };
  }
  return null;
}

// Money owed in the words, with the day it's due. The day is taken out first, with its "due" and
// comma. If that leaves no debt, the "date" was the name and the amount ("lent Jan 15").
function debtIn(text: string, now: Date): (DebtFound & { day?: string }) | null {
  const when = findWhen(text, now);
  if (!when.day) return findDebt(text);
  const debt = findDebt(when.rest.replace(/[\s,]+due\b/gi, ' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, ''));
  return debt ? { ...debt, day: when.day } : findDebt(text);
}

// ---------- groceries

const GROCERY = /^(?:(?:i )?need to buy|buy|pick up|get some|groceries:?|shopping:?|grocery list:?|shopping list:?|add (.+?) to (?:the |my )?(?:groceries|grocery list|shopping(?: list)?))\s*(.*)$/i;

export function findGroceries(text: string): { name: string; qty?: string }[] | null {
  const m = GROCERY.exec(text.trim().replace(/[.!]+$/, ''));
  if (!m) return null;
  const list = (m[1] || m[2] || '').trim();
  if (!list) return null;
  const items = list
    .split(/\s*(?:,|;|\band\b|&|\+)\s*/i)
    .map((s) => s.trim().replace(/^(?:some|a|an)\s+/i, ''))
    .filter(Boolean)
    .slice(0, 30)
    .map((s) => {
      const q = /^(\d+(?:[.,]\d+)?\s?(?:x|kg|g|l|ml|lb|lbs|packs?|bottles?|cans?|bags?|boxes?|loaf|loaves|dozen)?)\s+(?:of\s+)?(.+)$/i.exec(s);
      return q ? { name: line(q[2], 80), qty: line(q[1], 20) } : { name: line(s, 80) };
    })
    .filter((x) => x.name);
  return items.length ? items : null;
}

// ---------- meals

const MEAL_WORD = '(breakfast|brekkie|brunch|lunch|dinner|supper|tea|a snack|snack)';
// At the start ("lunch: X"), where "tea" would be the drink.
const MEAL_FIRST = '(breakfast|brekkie|brunch|lunch|dinner|supper|snack)';
const mealOfWord = (w: string): MealTime => {
  const x = w.toLowerCase().replace(/^a /, '');
  if (x === 'breakfast' || x === 'brekkie') return 'breakfast';
  if (x === 'lunch' || x === 'brunch') return 'lunch';
  if (x === 'dinner' || x === 'supper' || x === 'tea') return 'dinner';
  return 'snack';
};
// Doing something about food, not eating it: a to-do.
const NOT_EATEN = /^(cook|make|bake|prep|prepare|get|grab|order|book|plan|buy|pick up|need|want|try|going to|gonna|will|should)\b/i;

interface MealFound {
  meal: MealTime;
  food: string;
  guess: Guess;
  at?: number;
}

// "had X for lunch", "ate X", "breakfast: X", "X for dinner". With "had" and no meal word, only
// when every part of it is food it knows ("had a call with Sam" is not a meal). `force`: the
// person picked Meal, so any words will do.
export function findMeal(text: string, now = new Date(), force = false): MealFound | null {
  // (From midnight, so "at 1pm" is today even once it's gone.)
  const when = findWhen(text, new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  // A meal is now or earlier today, never another day.
  if (when.day && when.day !== keyOf(now) && !force) return null;
  let t = (when.time || when.day ? when.rest : text).trim().replace(/[.!]+$/, '');
  if (/\?$/.test(t) && !force) return null;
  let meal: MealTime | undefined;
  let sure = force;
  let m = new RegExp(`^${MEAL_FIRST}(?:\\s*[:–-]\\s*|\\s+was\\s+)(.+)$`, 'i').exec(t);
  if (m) {
    meal = mealOfWord(m[1]);
    t = m[2];
    sure = true;
  }
  m = new RegExp(`^(.+?)\\s+(?:for|as)\\s+${MEAL_WORD}$`, 'i').exec(t);
  if (m) {
    meal = mealOfWord(m[2]);
    t = m[1];
    sure = true;
  }
  if (!force && (NOT_EATEN.test(t) || DOING.test(t))) return null;
  m = /^(?:i\s+)?(?:just\s+|also\s+)?(had|have had|ate|eaten|have eaten|was eating|snacked on|drank|grabbed)\s+(.+)$/i.exec(t);
  let had = false;
  if (m) {
    t = m[2];
    if (/^had$|^have had$|^grabbed$/i.test(m[1])) had = true;
    else sure = true;
    // "had lunch: X", "had dinner with X": the meal word, and the food after it.
    const w = new RegExp(`^${MEAL_WORD}(?:\\s*:\\s*|\\s+(?:of|was)\\s+)(.+)$`, 'i').exec(t);
    if (w) {
      meal = mealOfWord(w[1]);
      t = w[2];
      sure = true;
    }
  } else if (!sure) return null;
  const food = line(t.replace(/^[,.:\s]+|[,.:\s]+$/g, ''), 200);
  if (!food) return null;
  const guess = guessFood(food);
  if (!sure && !(had && allFood(guess))) return null;
  let at: number | undefined;
  if (when.time) {
    const [h, min] = when.time.split(':').map(Number);
    const x = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, min).getTime();
    if (x <= now.getTime()) at = x;
  }
  return { meal: meal || mealAt(at ?? now.getTime()), food, guess, ...(at ? { at } : {}) };
}

// ---------- the kind

const QUESTION = /^(what|whats|what's|how|why|when|where|who|which|should (?:i|we)|can (?:i|you|we)|could (?:i|you|we)|do (?:i|you|we)|does|did (?:i|you|we)|is|are|am i|will (?:i|you|we)|would|was|were|have (?:i|you|we)|has|tell me|help me|explain)\b/i;
const DOING = /^(call|ring|text|email|e-mail|message|book|pay|send|finish|fix|write|submit|clean|tidy|wash|pick up|drop off|return|renew|cancel|order|print|sign|post|reply|apply|prepare|plan|check|remember to|remind me to|don'?t forget to|go to|meet|visit|review|read|study|revise|practise|practice|do)\b/i;

export function classify(raw: string, now = new Date()): Capture {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return { kind: 'note', text };
  const when = findWhen(text, now);

  const debt = debtIn(text, now);
  if (debt) return { kind: 'debt', text, ...debt };

  const items = findGroceries(text);
  if (items) return { kind: 'grocery', text, items };

  const meal = findMeal(text, now);
  if (meal) return { kind: 'meal', text, ...meal };

  if (/\?\s*$/.test(text) || (QUESTION.test(text) && text.split(' ').length > 2)) return { kind: 'question', text };

  const item = looksTracked(text, now);
  if (item) return { kind: 'item', text, ...item, area: item.area! };

  if (when.day || DOING.test(text)) {
    const title = line((when.rest || text).replace(/^(?:remember to|remind me to|don'?t forget to)\s+/i, '').replace(/^[,.\s]+|[,.\s]+$/g, ''), 200);
    const t = title ? title.charAt(0).toUpperCase() + title.slice(1) : line(text, 200);
    return { kind: 'todo', text, title: t, ...(when.day ? { day: when.day } : {}), ...(when.time ? { time: when.time } : {}) };
  }
  return { kind: 'note', text };
}

// The same words, as another kind (the person picked it).
export function asKind(c: Capture, kind: Kind, now = new Date()): Capture {
  if (c.kind === kind) return c;
  const text = c.text;
  if (kind === 'todo') {
    const when = findWhen(text, now);
    const title = line(when.rest || text, 200);
    return { kind, text, title: title.charAt(0).toUpperCase() + title.slice(1), ...(when.day ? { day: when.day } : {}), ...(when.time ? { time: when.time } : {}) };
  }
  if (kind === 'item') {
    const { area, ...item } = parseItem(text, now);
    return { kind, text, ...item, ...(area ? { area } : {}) };
  }
  if (kind === 'grocery') return { kind, text, items: findGroceries(`buy ${text.replace(/^(?:buy|get)\s+/i, '')}`) || [{ name: line(text, 80) }] };
  if (kind === 'debt') {
    const d = debtIn(text, now);
    return d ? { kind, text, ...d } : { kind, text };
  }
  if (kind === 'meal') {
    const m = findMeal(text, now, true);
    return m ? { kind, text, ...m } : { kind, text, meal: mealAt(now), food: line(text, 200), guess: guessFood(text) };
  }
  return { kind, text };
}
