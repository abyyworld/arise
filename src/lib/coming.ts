// What the Calendar says first: the next thing, and what follows it, in plain words. Worked out
// here from what's on the calendar (no AI, nothing sent). Pure. What goes on for days isn't "all day"
// each day: it's ongoing, until its last day. Being somewhere (lib/stay.ts) is left to the Calendar.

import { stayOf } from './stay';

export interface Coming {
  title: string;
  start: number; // moments
  end: number;
  allDay: boolean;
  day: string; // YYYY-MM-DD on this device
  lastDay: string;
  src?: string; // 'todo': something to do that day, not something that lasts all day
}

const MIN = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const keyOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const nth = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return keyOf(new Date(y, m - 1, d + n).getTime());
};
const short = (s: string) => (s.length > 60 ? `${s.slice(0, 58).replace(/[\s,;:.-]+$/, '')}…` : s).replace(/[.!]+$/, '');
const things = (n: number) => (n === 1 ? '1 thing' : `${n} things`);

function dayWord(day: string, today: string): string {
  if (day === nth(today, 1)) return 'tomorrow';
  const [y, m, d] = day.split('-').map(Number);
  const when = new Date(y, m - 1, d);
  const near = day < nth(today, 7);
  return `on ${when.toLocaleDateString('en-GB', near ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'long' })}`;
}

// `say` is the headline, `then` the line under it. `items` are those of today and the days after.
// `todos: false` leaves today's to-dos out of the line, for a page that lists them under it.
export function coming(items: readonly Coming[], now: number, { todos = true } = {}): { say: string; then: string } {
  const today = keyOf(now);
  const timed = items.filter((i) => !i.allDay).sort((a, b) => a.start - b.start);
  const running = timed.filter((i) => i.start <= now && i.end > now).sort((a, b) => a.end - b.end)[0];
  const ahead = timed.filter((i) => i.start > now);
  const left = ahead.filter((i) => i.day === today);
  const onToday = items.filter((i) => i.allDay && i.day <= today && i.lastDay >= today);
  const long = onToday.filter((i) => i.src !== 'todo' && i.lastDay > i.day && !stayOf(i)).sort((a, b) => (a.lastDay < b.lastDay ? -1 : a.lastDay > b.lastDay ? 1 : 0));
  const whole = onToday.filter((i) => i.src !== 'todo' && i.lastDay === i.day);
  const todo = onToday.filter((i) => i.src === 'todo');
  const next = left[0];
  const at = (i: Coming) => {
    const min = Math.round((i.start - now) / MIN);
    return min < 60 ? `${short(i.title)} in ${min <= 1 ? 'a minute' : `${min} minutes`}` : `${short(i.title)} at ${clock(i.start)}`;
  };
  // The first thing after today, and how much is on that day.
  const later = [...ahead.filter((i) => i.day > today), ...items.filter((i) => i.allDay && i.day > today)].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : Number(a.allDay) - Number(b.allDay) || a.start - b.start));
  const after = () => {
    const l = later[0];
    if (!l) return '';
    const n = later.filter((i) => i.day === l.day).length;
    const word = dayWord(l.day, today);
    const first = l.allDay ? short(l.title) : `${short(l.title)} at ${clock(l.start)}`;
    return `${word[0].toUpperCase()}${word.slice(1)}: ${first}${n > 1 ? `, and ${things(n - 1)} more` : ''}.`.replace(/(\d+) things? more/, '$1 more');
  };
  const names = (list: Coming[]) => `${list.slice(0, 2).map((i) => short(i.title)).join(list.length > 2 ? ', ' : ' and ')}${list.length > 2 ? ` and ${list.length - 2} more` : ''}.`;
  const toDo = todos && todo.length ? `To do: ${names(todo)}` : '';
  const all = [whole.length ? `All day: ${names(whole)}` : '', long.length ? `Ongoing: ${names(long)}` : '', toDo].filter(Boolean).join(' ');
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ');

  if (running) return { say: `${short(running.title)}, until ${clock(running.end)}.`, then: join(next ? `Then ${at(next)}.` : 'Nothing after it today.', next ? '' : after(), all) };
  if (next) {
    const rest = left.length - 2;
    const then = left[1] ? `Then ${at(left[1])}${rest > 0 ? `, and ${rest} more` : ''}.` : join('Nothing after it today.', after());
    return { say: `${at(next)}.`, then: join(then, all) };
  }
  if (whole.length) return { say: `${short(whole[0].title)}, all day.`, then: join(whole[1] ? `Also ${short(whole[1].title)}.` : '', long.length ? `Ongoing: ${names(long)}` : '', toDo, after()) };
  if (todo.length) return { say: `${short(todo[0].title)}, today.`, then: join(todo[1] ? `Also ${names(todo.slice(1))}` : '', long.length ? `Ongoing: ${names(long)}` : '', after()) };
  const until = (day: string) => dayWord(day, today).replace(/^on /, '');
  if (long.length) return { say: `${short(long[0].title)}, until ${long[0].lastDay === today ? 'tonight' : until(long[0].lastDay)}.`, then: join(long[1] ? `Also ${names(long.slice(1))}` : '', after()) };
  const had = timed.some((i) => i.day === today);
  if (later.length) return { say: had ? 'Nothing more today.' : 'Nothing on today.', then: after() };
  return { say: had ? 'Nothing more today.' : 'Nothing coming up.', then: 'The next two weeks are free.' };
}
