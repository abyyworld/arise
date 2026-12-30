// What stands on the table on Today: which drawing a thing gets from its words, and who sits where.
// Anything the words don't say becomes a folded card with the person's own words on it, so every
// to-do has a picture. All of it is worked out here, on the device. Pure.

// The numbers are the drawings in shaders.ts.
export const OBJECT = { parcel: 1, jug: 2, plant: 3, lemons: 4, headphones: 5, ball: 6, books: 7, card: 8, letter: 9, phone: 10, bag: 11, cup: 12, dab: 13 } as const;

// Whole words in any alphabet (\b only knows English letters). `start`: only as the first word, for
// words that mean something else later on ("Post the form", but not "a post about it"). "Book" is the
// other way round: "Finish the book", but not "Book the train".
const word = (s: string) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, 'u');
const start = (s: string) => new RegExp(`^(?:${s})(?![\\p{L}\\p{N}])`, 'u');

// The first that fits wins. A few common words in other languages too.
const WORDS: readonly [number, readonly RegExp[]][] = [
  [OBJECT.parcel, [word('parcels?|packages?|paquetes?|colis|pakete?|посылк\\p{L}*')]],
  [OBJECT.headphones, [word('headphones?|earphones?|earbuds|headset|auriculares|écouteurs|kopfhörer|наушник\\p{L}*')]],
  [OBJECT.phone, [word('call|phone|llamar?|appeler|anrufen|позвон\\p{L}*'), start('ring|text')]],
  [OBJECT.bag, [word('buy|shop|shopping|groceries|grocery|supermarket|bread|milk|eggs|comprar?|compras|acheter|einkaufen|kaufen|купи\\p{L}*|продукты|хлеб|молоко')]],
  [OBJECT.plant, [word('plants?|garden|gardening|flowers?|plantas?|jardín|plantes?|jardin|pflanzen?|blumen|garten|цвет(?:ы|ов|ок)|растени\\p{L}*')]],
  [OBJECT.ball, [word('(?:foot|basket|volley)?ball|soccer|tennis|fútbol|fußball|футбол\\p{L}*|мяч\\p{L}*')]],
  [OBJECT.books, [word('books|library|revise|revision|study|homework|libros?|biblioteca|estudiar|livres?|bibliothèque|bücher|bibliothek|lesen|книг\\p{L}*|библиотек\\p{L}*|читать|почитать'), start('read'), /\p{L}[^\p{L}]+book(?!\p{L})/u]],
  [OBJECT.letter, [word('e-?mails?|letters?|envelopes?|correos?|carta|courriel|lettre|briefe|письм\\p{L}*|почт\\p{L}*'), start('post|reply|write to|write back|answer|ответить')]],
  [OBJECT.cup, [word('coffee|tea|breakfast|café|té|desayuno|thé|kaffee|tee|frühstück|кофе|чай|завтрак')]],
];

// `kind`: what the thing is (lib/next.ts), when that says more than its words.
export function looksLike(title: string, kind = ''): number {
  if (kind === 'reply') return OBJECT.letter;
  const t = title.normalize('NFC').toLowerCase().trim();
  return WORDS.find(([, res]) => res.some((r) => r.test(t)))?.[0] ?? OBJECT.card;
}

// The same words always get the same colour of card, 0 to 1.
export const hueOf = (title: string): number => [...title].reduce((a, c) => (a * 31 + (c.codePointAt(0) || 0)) % 997, 7) / 997;

// ---------- who sits where

export type Place = 'front' | 'side' | 'back' | 'near';
export type Slots = Partial<Record<Place, string>>;
export interface Sitter {
  id: string;
  object: number;
  done: boolean;
}

// Tall things stand at the back, and wide ones not at the side, where the page ends.
const TALL: readonly number[] = [OBJECT.plant, OBJECT.bag];
const orderFor = (o: number, seats: number): readonly Place[] =>
  TALL.includes(o) ? ['back', 'front', 'side'] : (o === OBJECT.parcel ? (['front', 'back', 'side', 'near'] as const) : (['front', 'side', 'back', 'near'] as const)).slice(0, seats);

function sit(slots: Slots, x: Sitter, seats: number): boolean {
  const free = orderFor(x.object, seats).find((k) => !slots[k]);
  if (free) slots[free] = x.id;
  return !!free;
}

// Up to four of today's things (three on a phone), the next one first. A thing keeps its place until
// its place is needed, so ticking one off doesn't move the others.
export function seat(was: Slots, things: readonly Sitter[], next: string | null, seats = 4): Slots {
  const here = new Set(things.map((x) => x.id));
  const slots: Slots = {};
  for (const k of (['front', 'side', 'back', 'near'] as const).slice(0, seats)) if (was[k] && here.has(was[k])) slots[k] = was[k];
  const open = things.filter((x) => !x.done).sort((a, b) => Number(b.id === next) - Number(a.id === next));
  const seated = (id: string) => Object.values(slots).includes(id);
  if (!Object.keys(slots).length || (next && here.has(next) && !seated(next))) {
    const fresh: Slots = {};
    const done = things.filter((x) => x.done);
    const first = (x: Sitter) => Number(x.id === next) * 2 + Number(TALL.includes(x.object)); // the next one, then the tall ones, so the back is still free for them
    for (const x of [...open.slice(0, seats), ...done].slice(0, Math.max(3, Math.min(seats, open.length))).sort((a, b) => first(b) - first(a))) sit(fresh, x, seats);
    return fresh;
  }
  for (const x of open) if (!seated(x.id)) sit(slots, x, seats);
  // The next thing isn't left standing behind another: it changes places with the one at the front.
  if (next && slots.back === next && !TALL.includes(things.find((x) => x.id === next)!.object)) {
    const front = slots.front;
    slots.front = next;
    if (front) slots.back = front;
    else delete slots.back;
  }
  return slots;
}
export const sameSlots = (a: Slots, b: Slots): boolean => a.front === b.front && a.side === b.side && a.back === b.back && a.near === b.near;

// What the picture says, for someone who can't see it.
export function tableWords(done: number, left: number): string {
  const n = (x: number, one: string, many: string) => `${x === 1 ? 'One thing is' : `${x} things are`} ${x === 1 ? one : many}`;
  return `A painting of a table by a window.${done ? ` ${n(done, 'done, so it is painted in', 'done, so they are painted in')}.` : ''}${left ? ` ${n(left, 'still only drawn in pencil', 'still only drawn in pencil')}.` : ''}`;
}

// What stands on the List's shelf (shelf.ts), in order: the next thing, then the soonest ones, with
// one that waits for someone else among the first three when there is one, since that one is painted.
export function shelved<T extends { id: string }>(open: readonly T[], waiting: readonly T[], next: string | null | undefined, most = 5): T[] {
  const first = open.find((x) => x.id === next), rest = open.filter((x) => x !== first), out = first ? [first] : [];
  while (out.length < most && (rest.length || waiting.length)) {
    if (waiting.length && out.length === Math.min(2, open.length)) out.push(...waiting.slice(0, 1));
    else if (rest.length) out.push(rest.shift()!);
    else break;
  }
  return [...out, ...waiting.slice(1)].slice(0, most);
}
export const shelfWords = (titles: readonly string[]): string => `A painting of a shelf on the wall${titles.length ? `, with ${titles.length === 1 ? 'this from your list on it' : 'the next things on your list on it'}: ${titles.join(', ')}` : ', with a jug and a plant on it'}.`;
