// What every painted page shares: the colours of the drawing by day and by night, the size and the
// brushes of each thing, the words on a card, and painting a step at a time so the page never
// waits. Used by table.ts (Today) and scene.ts (the other pages).

import { currentLook, lessMotion, schemeOf } from '../look';
import type { Brush, Painter } from './engine';

export const WIDE = 960; // the same width at which the menu goes to the top (first.css)
export const broad = (w: number, h: number) => w >= WIDE && w / h >= 1.15;
export const DOTS = 5_200_000; // at most this many for the whole picture, so a big screen isn't kept busy
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const mixAll = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => mix(v, b[i], k));
export const still = () => lessMotion() || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const hourNow = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

// ---------- colours

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const tones = (paper: string, line: string, blue: string, words: string, on: string) => ({ paper: hex(paper), line: hex(line), blue: hex(blue), words: hex(words), on: hex(on) });
// Of the drawing by day and by night: the same as the page's paper in styles/first.css.
export const DAY = tones('#eef0ec', '#22343d', '#1c39e0', '#10222e', '#ffffff');
export const NIGHT = tones('#151b21', '#dfe3dc', '#a3b3ff', '#f1f0e7', '#0d1330');
const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
export const pageDark = () => schemeOf(currentLook()) === 'dark';

// ---------- the things, and how they're painted

export const HALF_W: Record<number, number> = { 1: 0.24, 2: 0.2, 3: 0.25, 4: 0.15, 5: 0.2, 6: 0.13, 7: 0.2, 8: 0.17, 9: 0.17, 10: 0.1, 11: 0.16, 12: 0.13 };
export const TOP: Record<number, number> = { 1: 0.27, 2: 0.37, 3: 0.62, 4: 0.15, 5: 0.17, 6: 0.24, 7: 0.13, 8: 0.22, 9: 0.22, 10: 0.24, 11: 0.38, 12: 0.14 };
export const TURN: Record<number, number> = { 1: -0.42, 2: 0.2, 3: 0.3, 4: 0.3, 5: 0.35, 6: 0.4, 7: -0.35, 8: -0.12, 9: 0.22, 10: -0.25, 11: 0.3, 12: -0.3 };
export const ALONE: Record<number, number> = { 1: 0.215, 3: 0.33, 5: 0.185, 6: 0.135, 7: 0.18, 9: 0.165, 10: 0.135, 11: 0.2, 12: 0.12, 13: 0.122 };
// Small brushes for small things.
export const SMALL: readonly Brush[] = [[13, 2.2, 3.4, 0, 0.25], [6, 2.6, 3, 0.035, 0.2], [2.6, 2.8, 2.6, 0.07, 0.12]];
export const BRUSH: Record<number, readonly Brush[]> = {
  1: [[20, 2.2, 3.2, 0, 0.2], [9, 2.8, 2.8, 0.035, 0.16], [3.6, 3, 2.4, 0.08, 0.1]],
  2: [[16, 2, 3.4, 0, 0.3], [7, 2.6, 2.8, 0.035, 0.25], [2.8, 2.6, 2.4, 0.07, 0.15]],
  3: [[13, 2, 3.4, 0, 0.4], [6, 2.6, 3, 0.04, 0.3], [2.6, 2.6, 2.4, 0.08, 0.2]],
  4: [[11, 1.9, 3.4, 0, 0.35], [5, 2.4, 2.8, 0.04, 0.25], [2.4, 2.4, 2.2, 0.08, 0.2]],
  5: [[8, 2, 3.6, 0, 0.3], [3.6, 2.4, 3, 0.04, 0.2]],
  8: [[22, 2.4, 3.6, 0, 0.2], [12, 3, 3, 0, 0.15]],
};

// The person's own words on the card, as large as they fit.
export function card(title: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = 540;
  c.height = 400;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 540, 400);
  const words = title.trim().replace(/[.。]$/, '').split(/\s+/), rtl = /[\u0590-\u08ff]/.test(title), solid = /[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]/; // written without spaces
  const font = (s: number) => (g.font = `700 ${s}px Geologica, system-ui, sans-serif`);
  let size = 150, lines: string[] = [];
  g.textBaseline = 'middle';
  for (; ; size -= 6) {
    font(size);
    lines = [''];
    for (const w of words) {
      const t = `${lines.at(-1)} ${w}`.trim();
      const breaks = size <= 34 || solid.test(w);
      if (g.measureText(t).width <= 440 || (!lines.at(-1) && !breaks)) lines[lines.length - 1] = t;
      else if (g.measureText(w).width <= 440 || !breaks) lines.push(w);
      else for (const ch of [...` ${w}`]) (g.measureText(lines.at(-1) + ch).width <= 440 ? (lines[lines.length - 1] += ch) : lines.push(ch));
    }
    if (size <= 34 || (lines.length * size * 1.02 < 330 && lines.every((l) => g.measureText(l).width <= 440))) break;
  }
  lines = lines.slice(0, 9);
  g.fillStyle = '#fff';
  g.textAlign = rtl ? 'right' : 'left';
  g.direction = rtl ? 'rtl' : 'ltr';
  g.transform(1, 0, -0.14, 1, 28, 0);
  lines.forEach((l, i) => g.fillText(l.trim(), rtl ? 484 : 44, 200 + (i - (lines.length - 1) / 2) * size * 1.02));
  return c;
}

// ---------- painting, a step at a time

const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));

// Takes the steps of one layer, only as many in a frame as the device keeps up with. Null when
// something newer began meanwhile (`on` says no).
let pace = 1;
export async function steps<T>(painter: Painter, gen: Generator<void, T, void>, on: () => boolean): Promise<T | null> {
  const { gl } = painter;
  for (;;) {
    if (!on()) {
      gen.return(undefined as never);
      return null;
    }
    for (let i = 0; i < pace; i++) {
      const r = gen.next();
      if (r.done) return r.value;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), from = performance.now();
    gl.flush();
    do await nextFrame();
    while (on() && sync && !gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - from < 2000);
    gl.deleteSync(sync);
    if (gl.isContextLost()) return null;
    pace = performance.now() - from < 22 ? Math.min(12, pace + 2) : Math.max(1, pace >> 1);
  }
}

// ---------- the words over the picture

// The words take the colours of the sky or the wall behind them (pale at night), and on the paper
// the page's own. `k`: how much of the picture is behind them.
export function dress(el: HTMLElement, night: boolean, k: number) {
  const dark = pageDark(), a = dark ? NIGHT : DAY, b = night ? NIGHT : DAY;
  if (night === dark) k = 0;
  const now = `${night}${dark}${k.toFixed(3)}`;
  if (now === el.dataset.worn) return;
  el.dataset.worn = now;
  for (const [name, key] of [['--words', 'words'], ['--on-words', 'paper'], ['--next', 'blue'], ['--on-next', 'on']] as const) {
    if (k < 0.004) el.style.removeProperty(name);
    else el.style.setProperty(name, css(key === 'on' || key === 'paper' ? (k > 0.5 ? b.on : a.on) : mixAll(a[key], b[key], k)));
  }
}
export function pencil(night: boolean, k: number) {
  const a = pageDark() ? NIGHT : DAY, b = night ? NIGHT : DAY;
  return { paper: mixAll(a.paper, b.paper, k), line: mixAll(a.line, b.line, k), blue: mixAll(a.blue, b.blue, k) };
}
