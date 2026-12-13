// The one next thing, for the top of Today, and what comes after it. Takes what needs the person
// (lib/needs.ts, most urgent first) and what's still to do today, says each thing once, and puts
// them in one order. Pure.

import type { Need } from './needs';
import type { Todo } from './todos';

export type NextKind = 'resume' | 'workout' | 'quest' | Need['kind'];
export interface Next {
  key: string;
  kind: NextKind;
  title: string;
  why: string;
  ref: string; // what its button needs: a need's, to-do's, quest's or workout's id
  need?: Need;
}
export interface NextInput {
  now: string; // HH:MM
  resume?: { title: string; why: string };
  needs: readonly Need[];
  workout?: { id: string; title: string; why: string };
  quests: readonly { id: string; title: string; why: string }[];
  todos: readonly Todo[]; // open ones for today
  later?: ReadonlySet<string>; // put off for now on this screen
}

const same = (s: string) => s.trim().toLowerCase().replace(/[\s.!?]+/g, ' ').trim();
const URGENT = 60; // needs under this wait until today's own things are done

export function nextList({ now, resume, needs, workout, quests, todos, later }: NextInput): Next[] {
  const fromNeed = (n: Need): Next => ({ key: n.id, kind: n.kind, title: n.title, why: n.why, ref: n.kind === 'todo' || n.kind === 'decision' ? n.ref : n.id, need: n });
  const timed = todos.filter((t) => t.time).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const plain = todos.filter((t) => !t.time).sort((a, b) => Number(!!b.big) - Number(!!a.big));
  const fromTodo = (t: Todo): Next => ({ key: `todo:${t.id}`, kind: 'todo', title: t.title, why: t.time ? `Today at ${t.time}` : t.from ? `From ${t.from}` : '', ref: t.id });
  const all: Next[] = [
    ...(resume ? [{ key: 'resume', kind: 'resume' as const, ...resume, ref: '' }] : []),
    ...needs.filter((n) => n.score >= URGENT).map(fromNeed),
    ...(workout ? [{ key: `workout:${workout.id}`, kind: 'workout' as const, title: workout.title, why: workout.why, ref: workout.id }] : []),
    ...plain.map(fromTodo),
    ...quests.map((q) => ({ key: `quest:${q.id}`, kind: 'quest' as const, title: q.title, why: q.why, ref: q.id })),
    ...timed.filter((t) => (t.time || '') > now).map(fromTodo),
    ...needs.filter((n) => n.score < URGENT).map(fromNeed),
  ];
  const keys = new Set<string>(), words = new Set<string>(), out: Next[] = [];
  for (const n of all) {
    const id = n.kind === 'todo' ? `todo:${n.ref}` : n.key, w = same(n.title);
    if (keys.has(id) || words.has(w)) continue;
    keys.add(id);
    words.add(w);
    out.push(n);
  }
  // What they put off goes to the end, still there.
  return later?.size ? [...out.filter((n) => !later.has(n.key)), ...out.filter((n) => later.has(n.key))] : out;
}

// A headline: ends like a sentence, and never runs on for lines.
export function headline(title: string, max = 72): string {
  const t = title.trim().replace(/\s+/g, ' ');
  if (t.length > max) return `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}
export const sizeOf = (line: string): 'big' | 'mid' | 'small' => (line.length <= 20 ? 'big' : line.length <= 40 ? 'mid' : 'small');

// The hours worth a mark on today's ridge, without any standing on another. `room`: how many
// hours a mark with its words needs; `tight`: one with only its time.
export interface Mark {
  hour: number;
  title: string;
}
export function marksFor(list: readonly Mark[], { now, from, to, room, tight }: { now: number; from: number; to: number; room: number; tight: number }): (Mark & { words: boolean })[] {
  const ahead = list.filter((m) => m.hour > now + tight * 0.6 && m.hour >= from && m.hour <= to - tight).sort((a, b) => a.hour - b.hour);
  const out: (Mark & { words: boolean })[] = [];
  for (const m of ahead) {
    const last = out.at(-1);
    if (last && m.hour - last.hour < tight) continue;
    if (last && m.hour - last.hour < room) last.words = false;
    out.push({ ...m, words: m.hour + room <= to });
  }
  // The soonest one always has its words, if it fits: what stands in them gives way.
  const first = out[0];
  if (first && !first.words && first.hour + room <= to) {
    first.words = true;
    return out.filter((m, i) => i === 0 || m.hour - first.hour >= room);
  }
  return out;
}
