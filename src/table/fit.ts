// The size of the one big line on Today: as big as it can be, on two or three lines, and never
// taller than two big ones. Words too long for a line break anywhere, and scripts written without
// spaces do too. Pure: `measure` says how wide some words are at a size.

export interface Room {
  big: number; // the biggest size, px
  room: number; // how wide the line may be
  tall: number; // how tall all of it may be
  leading: number; // line height, times the size
  least?: number;
}

const lines = (text: string, size: number, room: number, measure: (s: string, size: number) => number): number => {
  let n = 1, line = '';
  for (const w of text.split(' ')) {
    const next = line ? `${line} ${w}` : w;
    if (measure(next, size) <= room) {
      line = next;
      continue;
    }
    if (line) n++;
    line = w;
    if (measure(w, size) <= room) continue;
    // A word wider than the line: as many letters as fit, line after line.
    line = '';
    for (const c of w) {
      if (line && measure(line + c, size) > room) {
        n++;
        line = '';
      }
      line += c;
    }
  }
  return n;
};

export function fitTitle(text: string, { big, room, tall, leading, least = 22 }: Room, measure: (s: string, size: number) => number): number {
  const whole = (size: number) => text.split(' ').every((w) => measure(w, size) <= room);
  // First without breaking a word; only if that would make it tiny, breaking the long ones.
  for (const [floor, may] of [[Math.min(big, 26), false], [least, true]] as const)
    for (let size = Math.floor(big); size >= floor; size--) if ((may || whole(size)) && lines(text, size, room, measure) * size * leading <= tall) return size;
  return least;
}

// Letters that stand taller than Latin and Cyrillic ones need more room between the lines.
export const needsAir = (text: string): boolean => /[^\u0000-\u024f\u0300-\u052f\u1e00-\u1eff\u2000-\u20cf\u2190-\u22ff]/.test(text);
