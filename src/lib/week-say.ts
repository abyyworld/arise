// Me, in one sentence: what's different about the last 7 days next to the person's own usual, from
// the same numbers as Your week. Says the biggest difference first, then one more if there is one.
// No judging: more or less, never better or worse. Pure.

import type { WeekCompare, WeekField } from '../life/areas';

type Say = (d: number, up: boolean) => string;
const num = (n: number) => n.toLocaleString('en-GB');
const mins = (min: number) => {
  const r = min < 60 ? Math.max(5, Math.round(min / 5) * 5) : Math.round(min / 10) * 10;
  const h = Math.floor(r / 60);
  const m = r % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
};

// Each number: the least change worth saying, and how to say it. (`d` is the size of the change.)
const WAYS: [WeekField, number, Say][] = [
  ['sleepMin', 20, (d, up) => `You slept ${mins(d)} ${up ? 'more' : 'less'} a night`],
  ['steps', 1000, (d, up) => `You walked ${num(Math.round(d / 100) * 100)} ${up ? 'more' : 'fewer'} steps a day`],
  ['people', 1, (_, up) => `You were in touch with ${up ? 'more' : 'fewer'} people`],
  ['focusMin', 30, (d, up) => `You focused ${mins(d)} ${up ? 'more' : 'less'} a day`],
  ['screenMin', 45, (d, up) => `You spent ${mins(d)} ${up ? 'more' : 'less'} a day on screens`],
  ['socialMin', 20, (d, up) => `You spent ${mins(d)} ${up ? 'more' : 'less'} a day on social feeds`],
  ['funMin', 30, (d, up) => `You had ${mins(d)} ${up ? 'more' : 'less'} fun a day`],
];

export function weekSay(c: Partial<Record<WeekField, WeekCompare>>): { say: string; then: string } | null {
  const known = WAYS.filter(([f]) => c[f]);
  if (!known.length) return null;
  const usual = known.filter(([f]) => c[f]!.usual != null);
  if (!usual.length) return { say: 'Your first week.', then: 'Once there are a few more, this says what changed.' };
  const changed = usual
    .map(([f, least, say]) => {
      const d = c[f]!.avg - c[f]!.usual!;
      return { size: Math.abs(d) / least, text: say(Math.abs(d), d > 0) };
    })
    .filter((x) => x.size >= 1)
    .sort((a, b) => b.size - a.size);
  if (!changed.length) return { say: 'A week like your usual.', then: 'Nothing moved far from how you normally live.' };
  const rest = usual.length - changed.length;
  const more = changed[1] ? `${changed[1].text}, too.` : '';
  return { say: `${changed[0].text}.`, then: [more, rest > 0 && changed.length <= 2 ? 'The rest was like usual.' : ''].filter(Boolean).join(' ') };
}
