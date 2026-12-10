// Make a tracker, with no AI: common descriptions ("water I drink", "books this year", "how often
// I call mum", "trip to Rome") matched to a ready layout (lib/trackers.ts), with a number and a
// period taken from the words when they give one ("8 glasses a day", "20 books this year").
// Only when nothing here matches does the screen ask the AI the Player picked (ai.js).
//
// Pure.

import { titleFrom, type Layout, type Period } from './trackers';

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, "'").replace(/\s+/g, ' ').trim();

// The first number in the words ("8 glasses", "£1,500").
export function numberIn(text: string): number | undefined {
  const m = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)/.exec(text);
  if (!m) return undefined;
  const n = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e9 ? n : undefined;
}

export function periodIn(text: string): Period | undefined {
  const t = norm(text);
  if (/\b(a|per|each|every) (day|night)\b|\bdaily\b|\bnightly\b|\btoday\b|\beach night\b/.test(t)) return 'day';
  if (/\b(a|per|each|every|this|next) week\b|\bweekly\b/.test(t)) return 'week';
  if (/\b(a|per|each|every|this|next) month\b|\bmonthly\b/.test(t)) return 'month';
  if (/\b(a|per|each|every|this|next) year\b|\byearly\b|\bannual(ly)?\b|\bin \d{4}\b/.test(t)) return 'year';
  return undefined;
}

// Money categories (lib/money.ts) by the words people use.
const CAT_WORDS: [RegExp, string][] = [
  [/\b(coffee|cafe|takeaway|take-away|takeout|eating out|restaurants?|lunch(es)?|dinners?|food out|delivery)\b/, 'eating'],
  [/\b(groceries|grocery|supermarket|food shop)\b/, 'groceries'],
  [/\b(transport|travel card|bus|train|taxi|uber|fuel|petrol|gas)\b/, 'transport'],
  [/\b(clothes|shopping|amazon)\b/, 'shopping'],
  [/\b(apps?|subscriptions?|streaming)\b/, 'apps'],
  [/\b(fun|going out|bars?|drinks|nights out)\b/, 'fun'],
  [/\b(holidays?|trips?|flights?|hotels?)\b/, 'travel'],
];

// Words after "call" that aren't a person.
const NOT_WHO = new Set(['the', 'a', 'an', 'my', 'me', 'you', 'it', 'them', 'him', 'her', 'people', 'someone', 'anyone', 'back', 'time', 'use', 'calls', 'less', 'more', 'often', 'home', 'out', 'up', 'friends', 'family', 'work', 'with', 'to', 'i']);
const cap1 = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// The person in "call mum", "calls with Sarah", "how often I ring dad", as written.
export function whoIn(text: string): string {
  const re = /\b(?:call(?:s|ing|ed)?|ring(?:s|ing)?|phon(?:e|ing)|talk(?:s|ing)? (?:to|with)|speak(?:s|ing)? (?:to|with)|text(?:s|ing)?|catch(?:ing)? up with)\s+(?:with\s+|to\s+)?(?:my\s+)?([\p{L}][\p{L}'-]{1,30})/iu;
  const m = re.exec(text);
  if (!m) return '';
  const who = m[1];
  if (NOT_WHO.has(who.toLowerCase())) return '';
  return cap1(who);
}

type Make = (text: string, n: number | undefined, p: Period | undefined) => Layout;
interface Template {
  id: string;
  re: RegExp;
  make: Make;
}

const chart = (period: Period, title = 'Over time') => ({ kind: 'chart' as const, title, period });

export const TEMPLATES: Template[] = [
  {
    id: 'screen',
    re: /\b(screen ?time|phone (use|time)|on my phone|scrolling|social media|doomscroll)/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Screen time', blocks: [{ kind: 'log', title: 'Screen time', unit: 'min', goal: n || 120, cap: true, period: p || 'day' }, chart(p || 'day')] }),
  },
  // Money first: "save for a holiday" and "spending on holiday" are about the money.
  {
    id: 'savings',
    re: /\b(sav(e|es|ed|ing|ings)|piggy bank|emergency fund|put (aside|away)|rainy day)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Savings', blocks: [{ kind: 'log', title: 'Saved', goal: n || 1000, period: p || 'all' }, chart('month', 'By month')] }),
  },
  {
    id: 'spend',
    re: /\b(spen[dt]|spending|budget|money (on|i spend)|how much i spend)\b/,
    make: (t, n, p) => {
      const nt = norm(t);
      const cat = CAT_WORDS.find(([re]) => re.test(nt))?.[1];
      return { title: titleFrom(t) || 'Spending', blocks: [{ kind: 'log', title: 'Spent', goal: n, cap: n ? true : undefined, period: p || 'month', from: 'spend', ...(cat ? { cat } : {}) }, chart(p === 'day' ? 'day' : p === 'week' ? 'week' : 'month')] };
    },
  },
  {
    id: 'trip',
    re: /\b(trip|travel(ling|ing)?|holiday|vacation|getaway|journey|packing|pack for|visit to)\b/,
    make: (t) => ({
      title: titleFrom(t) || 'My trip',
      blocks: [
        { kind: 'check', title: 'Before I go', items: ['Book travel', 'Book a place to stay', 'Passport or ID', 'Travel insurance', 'Tell the bank'] },
        { kind: 'check', title: 'Packing', items: ['Clothes', 'Chargers', 'Toiletries', 'Medicines', 'Tickets'] },
        { kind: 'list', title: 'Places to see' },
        { kind: 'log', title: 'Money spent', period: 'all' },
      ],
    }),
  },
  {
    id: 'calls',
    re: /\b(call(s|ing|ed)?|ring(s|ing)?|phon(e|ing)|talk(s|ing)? (to|with)|speak(s|ing)? (to|with)|text(s|ing)?|catch(ing)? up with)\b/,
    make: (t, n, p) => {
      const who = whoIn(t);
      if (!who) return { title: titleFrom(t) || 'Calls', blocks: [{ kind: 'count', title: 'Calls', unit: 'times', goal: n, period: p || 'week', step: 1 }, chart(p || 'week')] };
      return { title: titleFrom(t) || `Calls with ${who}`, blocks: [{ kind: 'count', title: `In touch with ${who}`, unit: 'times', goal: n || 1, period: p || 'week', step: 1, from: 'calls', who }, chart(p || 'week')] };
    },
  },
  {
    id: 'reading',
    re: /\bread(ing)?\b.*\b(min(ute)?s?|hours?|time)\b|\b(min(ute)?s?|hours?) (of )?read/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Reading', blocks: [{ kind: 'log', title: 'Minutes read', unit: 'min', goal: n || 20, period: p || 'day' }, chart(p || 'day')] }),
  },
  {
    id: 'books',
    re: /\b(books?|novels?|reading list|audiobooks?)\b/,
    make: (t, n, p) => ({
      title: titleFrom(t) || 'Books',
      blocks: [{ kind: 'count', title: 'Books finished', unit: 'books', goal: n || 12, period: p || 'year', step: 1 }, { kind: 'list', title: 'Want to read' }, chart('month', 'Books by month')],
    }),
  },
  {
    id: 'water',
    re: /\b(water|hydrat\w*)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Water', blocks: [{ kind: 'count', title: 'Water', unit: 'glasses', goal: n || 8, period: p || 'day', step: 1 }, chart(p || 'day')] }),
  },
  {
    id: 'coffee',
    re: /\b(coffees?|espresso|lattes?|cappuccinos?|caffeine|teas?|cups of tea)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Coffee', blocks: [{ kind: 'count', title: /\btea/.test(norm(t)) ? 'Cups of tea' : 'Coffees', unit: 'cups', goal: n || 3, cap: true, period: p || 'day', step: 1 }, chart(p || 'day')] }),
  },
  {
    id: 'drinks',
    re: /\b(alcohol|beers?|wine|drinks|drinking|units)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Drinks', blocks: [{ kind: 'count', title: 'Drinks', unit: 'drinks', goal: n || 14, cap: true, period: p || 'week', step: 1 }, chart(p || 'week')] }),
  },
  {
    id: 'smoking',
    re: /\b(smok\w*|cigarettes?|vap\w*)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Smoking', blocks: [{ kind: 'count', title: 'Cigarettes', unit: '', goal: n || 5, cap: true, period: p || 'day', step: 1 }, chart(p || 'day')] }),
  },
  {
    id: 'run',
    re: /\b(run|runs|running|ran|jog|jogging|5k|10k|half marathon|marathon|cycl\w*|bike rides?|swim\w*)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Running', blocks: [{ kind: 'log', title: 'Distance', unit: 'km', goal: n || 20, period: p || 'week' }, chart(p || 'week')] }),
  },
  {
    id: 'reps',
    re: /\b(push ?-?ups?|press ?-?ups?|sit ?-?ups?|squats?|pull ?-?ups?|burpees?|plank)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Reps', blocks: [{ kind: 'log', title: 'Reps', unit: 'reps', goal: n || 100, period: p || 'day' }, chart(p || 'day')] }),
  },
  {
    id: 'steps',
    re: /\b(steps?|walk(s|ing|ed)?)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Steps', blocks: [{ kind: 'count', title: 'Steps', unit: 'steps', goal: n || 8000, period: p || 'day', from: 'steps' }, chart(p || 'day')] }),
  },
  {
    id: 'sleep',
    re: /\b(sleep\w*|slept|bed ?time|naps?)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Sleep', blocks: [{ kind: 'log', title: 'Sleep', unit: 'hours', goal: n || 8, period: p || 'day', agg: 'avg', from: 'sleep' }, chart(p || 'day')] }),
  },
  {
    id: 'workouts',
    re: /\b(workouts?|gym|exercis\w*|training|train|lift(ing)?|weights|yoga|pilates|sport)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Workouts', blocks: [{ kind: 'count', title: 'Workouts', unit: 'workouts', goal: n || 3, period: p || 'week', step: 1, from: 'workouts' }, chart(p || 'week')] }),
  },
  {
    id: 'cook',
    re: /\b(cook\w*|home ?made|meals? at home)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Cooking', blocks: [{ kind: 'count', title: 'Meals cooked', unit: 'meals', goal: n || 4, period: p || 'week', step: 1 }, { kind: 'list', title: 'Recipes to try' }, chart(p || 'week')] }),
  },
  {
    id: 'meals',
    re: /\b(meals?|eat(ing)?|ate|food|breakfasts?|lunch(es)?|dinners?|snacks?)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Meals', blocks: [{ kind: 'count', title: 'Meals', unit: 'meals', goal: n, period: p || 'day', step: 1, from: 'meals' }, chart(p || 'day')] }),
  },
  {
    id: 'mood',
    re: /\b(mood|moods|feel(ing|ings)?|happy|happiness|anxi\w*|stress\w*|energy)\b/,
    make: (t, _n, p) => ({ title: titleFrom(t) || 'Mood', blocks: [{ kind: 'log', title: 'Mood', unit: 'out of 5', period: p || 'day', agg: 'avg', from: 'mood' }, chart(p === 'week' || p === 'month' ? p : 'day')] }),
  },
  {
    id: 'meditate',
    re: /\b(meditat\w*|mindful\w*|breath(ing|work)|journal(ing|ling)?)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Meditation', blocks: [{ kind: 'log', title: 'Minutes', unit: 'min', goal: n || 10, period: p || 'day' }, chart(p || 'day')] }),
  },
  {
    id: 'weight',
    re: /\b(weigh(t|ing|s)?|kgs?|lbs?|pounds)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Weight', blocks: [{ kind: 'log', title: 'Weight', unit: /\b(lbs?|pounds)\b/.test(norm(t)) ? 'lb' : 'kg', goal: n, period: p || 'week', agg: 'last' }, chart(p || 'week')] }),
  },
  {
    id: 'practice',
    re: /\b(practi[cs]\w*|study\w*|learn\w*|revis\w*|homework|guitar|piano|violin|drums|duolingo|language|spanish|french|german|italian|japanese|chinese|arabic|coding|code)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Practice', blocks: [{ kind: 'log', title: 'Minutes', unit: 'min', goal: n || 20, period: p || 'day' }, chart(p || 'day')] }),
  },
  {
    id: 'quests',
    re: /\b(quests?|habits?)\b/,
    make: (t, n, p) => ({ title: titleFrom(t) || 'Quests', blocks: [{ kind: 'count', title: 'Quests done', unit: 'quests', goal: n, period: p || 'week', from: 'quests' }, chart(p || 'week')] }),
  },
  {
    id: 'watch',
    re: /\b(movies?|films?|shows?|series|watch ?list|to watch|anime)\b/,
    make: (t) => ({ title: titleFrom(t) || 'To watch', blocks: [{ kind: 'check', title: 'To watch' }] }),
  },
  {
    id: 'gifts',
    re: /\b(gifts?|presents?|christmas list|birthday list)\b/,
    make: (t) => ({ title: titleFrom(t) || 'Gift ideas', blocks: [{ kind: 'check', title: 'Gift ideas' }, { kind: 'log', title: 'Spent', period: 'all' }] }),
  },
  {
    id: 'checklist',
    re: /\b(checklist|check list|to ?dos?|steps to|plan for|moving|move house|wedding|party|project|launch)\b/,
    make: (t) => ({ title: titleFrom(t) || 'Checklist', blocks: [{ kind: 'check', title: 'To do' }] }),
  },
  {
    id: 'list',
    re: /\b(list|ideas|wish ?list|recipes|places|restaurants|bucket list|goals for)\b/,
    make: (t) => ({ title: titleFrom(t) || 'My list', blocks: [{ kind: 'list', title: titleFrom(t) || 'My list' }] }),
  },
];

// A ready layout for the words, or null when nothing here fits them.
export function matchTemplate(description: string): (Layout & { template: string }) | null {
  const t = norm(description);
  if (!t) return null;
  const n = numberIn(t);
  const p = periodIn(t);
  for (const tpl of TEMPLATES) {
    if (!tpl.re.test(t)) continue;
    const layout = tpl.make(description.trim(), n, p);
    // (A goal left unset by the words and the template is no goal.)
    for (const b of layout.blocks as Record<string, unknown>[]) for (const k of Object.keys(b)) if (b[k] === undefined) delete b[k];
    return { ...layout, template: tpl.id };
  }
  return null;
}

// Ideas for the box, to show what can be made.
export const EXAMPLES = ['Water I drink', 'Books this year', 'How often I call mum', 'Trip to Rome', 'Coffee a day', 'Running a week', 'Savings for a bike', 'My mood'];
